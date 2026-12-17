import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act } from 'react';
import { BattleStream } from '@/infrastructure/mocks/battle/BattleStream';
import { MockBattle } from '@/infrastructure/mocks/battle/MockBattle';
import { rejected } from '@/infrastructure/mocks/battle/battleInput';
import { mockBattles } from '@/infrastructure/mocks/handlers';
import { battleStore } from '@/state/battleStore';
import { createWrapper } from '@/test/queryWrapper';
import { createRealtimeHandlers } from '@/ui/hooks/realtimeHandlers';
import { AppShell } from '@/ui/layout/AppShell';

function setup() {
  const { Wrapper, queryClient } = createWrapper();
  render(<AppShell />, { wrapper: Wrapper });
  const handlers = createRealtimeHandlers({ queryClient, sink: () => {}, setConnection: () => {} });
  const stream = new BattleStream({ handlers, battle: new MockBattle(7, 1) });
  mockBattles.add(stream.battle);
  act(() => {
    stream.start();
    stream.stop();
  });
  const tick = (n = 1) =>
    act(() => {
      for (let i = 0; i < n && !stream.battle.ended; i++) stream.tick();
    });
  return { stream, tick, submit: vi.spyOn(mockBattles, 'submit') };
}

const button = (name: RegExp) => screen.getByRole('button', { name });
const field = () => screen.getByRole('img', { name: /전투 필드/ });

/** jsdom has no layout: pretend the SVG is 1 px per map unit plus the 1-unit padding. */
function sizeField() {
  field().getBoundingClientRect = () => ({ left: 0, top: 0, width: 26, height: 18 }) as DOMRect;
}

afterEach(() => {
  mockBattles.clear();
  battleStore.getState().reset();
  vi.restoreAllMocks();
});

describe('battle controls', () => {
  it('lists skills with the server verdict; the tame button is off while the wolf is far', () => {
    const { tick } = setup();
    tick();
    expect(button(/화염구/)).toBeDisabled(); // out of range at the start
    expect(button(/포획/)).toBeDisabled();
    expect(button(/포획/)).toHaveTextContent('거리가 멀다');
    expect(button(/방패 방어/)).toBeEnabled();
  });

  it('sends nothing when a disabled button is clicked', async () => {
    const { tick, submit } = setup();
    tick();
    await userEvent.click(button(/포획/));
    await userEvent.keyboard('3');
    expect(submit).not.toHaveBeenCalled();
  });

  it('enables tame once the server says the player is close, then shows the attempt', async () => {
    const { tick, submit } = setup();
    tick();
    expect(button(/포획/)).toBeDisabled();
    tick(10); // the auto player walks up to the wolf
    expect(button(/포획/)).toBeEnabled();
    await userEvent.click(button(/포획/));
    expect(submit).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ action_id: 'tame', target_id: 2 }),
    );
    tick();
    expect(screen.getByText(/포획 시도: (성공|실패)/)).toBeInTheDocument();
  });

  it('casts a skill, then shows the server cooldown and the spent MP', async () => {
    const { tick, submit } = setup();
    tick(8);
    expect(button(/화염구/)).toBeEnabled();
    await userEvent.click(button(/화염구/));
    expect(submit).toHaveBeenCalledWith(
      7,
      expect.objectContaining({
        action_id: 'use_skill',
        skill_id: 'fireball',
        target_id: 2,
      }),
    );
    tick();
    expect(button(/화염구/)).toBeDisabled();
    expect(button(/화염구/)).toHaveTextContent('⏱');
    // The field and meters trail the newest frame by a small render delay (smooth motion).
    await waitFor(() =>
      expect(screen.getByRole('meter', { name: 'MP' })).toHaveAttribute('aria-valuenow', '8'),
    );
  });

  it('locks the buttons while a request is pending (no double submit)', async () => {
    const { tick, submit } = setup();
    tick();
    const guard = button(/방패 방어/);
    fireEvent.click(guard);
    fireEvent.click(guard); // same event turn, before React re-renders it disabled
    await screen.findByText(/맵을 눌러/);
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('shows the server rejection and changes nothing', async () => {
    const { tick, submit } = setup();
    tick();
    submit.mockReturnValueOnce(rejected('OUT_OF_RANGE', 'x', 0));
    await userEvent.click(button(/방패 방어/));
    expect(await screen.findByRole('alert')).toHaveTextContent('거리가 멀다');
  });

  it('moves by tap: sends the map point, marks the target, and returns to auto', async () => {
    const { tick, submit } = setup();
    tick();
    sizeField();
    expect(button(/자동/)).toBeDisabled();
    fireEvent.click(field(), { clientX: 1 + 10, clientY: 1 + 12 });
    await screen.findByTestId('move-target');
    expect(submit).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ action_id: 'move_unit', to: { x: 10, y: 12 } }),
    );
    expect(button(/자동/)).toHaveTextContent('직접 이동 중');
    tick(3);
    expect(screen.getByTestId('unit-1')).toHaveAttribute('data-state', 'moving');
    await userEvent.click(button(/자동/));
    await vi.waitFor(() => expect(screen.queryByTestId('move-target')).toBeNull());
    expect(submit).toHaveBeenLastCalledWith(7, expect.objectContaining({ action_id: 'set_auto' }));
  });

  it('flees by moving into the edge zone; the result comes from the server', async () => {
    const { tick, stream } = setup();
    tick();
    sizeField();
    fireEvent.click(field(), { clientX: 1 + 0.5, clientY: 1 + 8 });
    await screen.findByTestId('move-target');
    tick(30);
    expect(stream.battle.ended).toBe(true);
    expect(within(screen.getByRole('dialog')).getByText('도주 성공')).toBeInTheDocument();
  });

  it('has no way to command anyone but the player, and no flee button', () => {
    const { tick } = setup();
    tick();
    expect(screen.queryByRole('button', { name: /도주/ })).toBeNull();
    expect(
      screen.getAllByRole('button').filter((b) => /아군|적/.test(b.textContent ?? '')),
    ).toEqual([]);
  });

  it('ends without any input and shows the result', () => {
    const { tick, stream } = setup();
    tick(200);
    expect(stream.battle.ended).toBe(true);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});
