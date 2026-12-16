import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WorldSnapshot } from '@/domain/snapshot';
import type { RecruitBlock, TavernCandidate } from '@/domain/places';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { ArmyPanel } from '@/ui/features/character/ArmyPanel';
import { ArmySummary } from '@/ui/features/character/ArmySummary';
import { PlaceCard } from '@/ui/features/place/PlaceCard';
import { TavernBody, TavernSheet } from '@/ui/features/tavern/TavernSheet';

const candidate = (id: string, name: string, blocked?: RecruitBlock): TavernCandidate => ({
  id,
  name,
  stats: { max_hp: 80, max_mp: 0, attack: 6, defense: 8, accuracy: 4, evasion: 2 },
  wage: 8,
  signing_fee: 60,
  required_level: 2,
  ...(blocked ? { blocked } : {}),
});

function panel(candidates: TavernCandidate[]) {
  const data: WorldSnapshot = {
    ...mockWorld.snapshot(),
    tavern: { tavern_id: 'gate_tavern', candidates },
  };
  const { Wrapper } = createWrapper();
  render(<TavernBody data={data} />, { wrapper: Wrapper });
}

describe('tavern panel states (CLT-105)', () => {
  beforeEach(() => {
    mockWorld.reset();
    uiStore.setState({ tavernOpen: true });
  });

  it('a recruitable candidate shows stats, fee and wage with an enabled 고용 button and no reason', () => {
    panel([candidate('shield_soldier', '방패병')]);
    const row = screen.getByRole('listitem');
    expect(row).toHaveTextContent('방패병');
    expect(row).toHaveTextContent('계약금');
    expect(row).toHaveTextContent('60 G');
    expect(row).toHaveTextContent('일급');
    expect(row).toHaveTextContent('8 G');
    expect(row).toHaveTextContent('필요 레벨 2');
    expect(within(row).getByRole('button', { name: /고용/ })).toBeEnabled();
    expect(within(row).queryByText(/가득|모자라|부터/)).toBeNull();
  });

  it.each([
    ['level_too_low', '레벨 2부터 고용할 수 있어요'],
    ['squad_full', '지휘 슬롯이 가득 찼어요'],
    ['not_enough_gold', '골드가 모자라요'],
  ] as const)('%s disables the button and says why in Korean', (blocked, text) => {
    panel([candidate('shield_soldier', '방패병', blocked)]);
    const row = screen.getByRole('listitem');
    const button = within(row).getByRole('button', { name: /고용/ });
    expect(button).toBeDisabled();
    expect(within(row).getByText(text)).toBeInTheDocument();
    expect(button).toHaveAccessibleDescription(text);
  });

  it('an empty list says nobody is hiring', () => {
    panel([]);
    expect(screen.getByText('지금 모집 중인 용병이 없어요.')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: '용병 후보' })).toBeNull();
  });
});

describe('tavern in the live mock (CLT-105)', () => {
  beforeEach(() => {
    mockWorld.reset();
    uiStore.setState({ tavernOpen: false, placeCardFolded: false });
  });

  it('the place card opens it; hiring shows the unit only after the server confirms, and 해고 asks first', async () => {
    mockWorld.setProgress(2, 100);
    const user = userEvent.setup();
    const { Wrapper } = createWrapper();
    render(
      <>
        <PlaceCard />
        <TavernSheet />
      </>,
      { wrapper: Wrapper },
    );
    await user.click(await screen.findByRole('button', { name: '주점' }));
    const dialog = await screen.findByRole('dialog', { name: '주점' });
    // Level 2, 100 G: the shield soldier is open, the raider (level 4) is not; the server said so.
    expect(within(dialog).getByText('레벨 4부터 고용할 수 있어요')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /고용.*방패병/ }));
    await waitFor(() => expect(mockWorld.snapshot().army.units).toHaveLength(1));
    const hired = mockWorld.snapshot().army.units[0]!;
    expect(hired.kind.type).toBe('mercenary');
    expect(mockWorld.snapshot().character.gold).toBe(40);
    expect(mockWorld.snapshot().available_actions).toContain('dismiss_unit');
    // The same candidate again: 40 G is not enough now, and the server says so.
    expect(await within(dialog).findByText('골드가 모자라요')).toBeInTheDocument();
  });

  it('is absent away from a tavern', async () => {
    mockWorld.submit({
      action_id: 'move_to_location',
      target_id: 'north_forest',
      expected_state_version: mockWorld.snapshot().state_version,
      idempotency_key: 'away-tavern',
    });
    const { Wrapper } = createWrapper();
    render(<PlaceCard />, { wrapper: Wrapper });
    await waitFor(() => expect(screen.queryByRole('region', { name: '장소' })).toBeNull());
    expect(screen.queryByRole('button', { name: '주점' })).toBeNull();
  });

  it('dismiss sits in the army list for mercenaries only, with 취소 / 확인', async () => {
    mockWorld.setProgress(2, 100);
    mockWorld.submit({
      action_id: 'recruit_mercenary',
      target_id: 'shield_soldier',
      expected_state_version: mockWorld.snapshot().state_version,
      idempotency_key: 'hire-1',
    });
    const user = userEvent.setup();
    const { Wrapper } = createWrapper();
    render(<ArmyPanel />, { wrapper: Wrapper });
    expect(await screen.findByRole('button', { name: /해고 방패병/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /방생/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: /해고 방패병/ }));
    await user.click(screen.getByRole('button', { name: '취소' }));
    expect(screen.getByRole('button', { name: /해고 방패병/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /해고 방패병/ }));
    await user.click(screen.getByRole('button', { name: '해고 확인' }));
    await waitFor(() => expect(mockWorld.snapshot().army.units).toHaveLength(0));
    await waitFor(() => expect(screen.queryByRole('button', { name: /해고/ })).toBeNull());
    const after = mockWorld.snapshot();
    expect(after.character.gold).toBe(40); // no refund
  });

  it('marks units without battle_ready (missing counts as false) in the army list', () => {
    const snap = mockWorld.snapshot();
    const unit = (id: number, battle_ready?: boolean) => ({
      id,
      name: `유닛${id}`,
      kind: { type: 'mercenary' as const },
      stats: { max_hp: 10, max_mp: 0, attack: 1, defense: 1, accuracy: 1, evasion: 1 },
      hp: 10,
      status: 'ready' as const,
      ...(battle_ready === undefined ? {} : { battle_ready }),
    });
    const { Wrapper } = createWrapper();
    render(
      <ArmySummary army={{ ...snap.army, units: [unit(1, true), unit(2, false), unit(3)] }} />,
      { wrapper: Wrapper },
    );
    const rows = screen.getAllByRole('listitem');
    expect(within(rows[0]!).queryByText('준비 안 됨')).toBeNull();
    expect(within(rows[1]!).getByText('준비 안 됨')).toBeInTheDocument();
    expect(within(rows[2]!).getByText('준비 안 됨')).toBeInTheDocument();
  });
});
