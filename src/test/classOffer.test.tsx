import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { classCandidates, offerSourceLabel, type ClassOffer } from '@/domain/dialogue';
import fixtureOffers from '@/infrastructure/mocks/phase2/fixtures/dialogue/class_offers.json';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { ClassOfferNotice } from '@/ui/features/character/ClassOfferNotice';
import { ClassSheet } from '@/ui/features/character/ClassSheet';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';

describe('classCandidates', () => {
  it('one row per class; an offer wins over the plain option and carries its source', () => {
    const offer = { offer_id: 'o1', class_id: 'warrior', source: 'npc' };
    const rows = classCandidates(
      [{ job: 'warrior' }, { job: 'mage' }],
      [offer, { ...offer, offer_id: 'o2', class_id: 'rogue' }],
    );
    expect(rows.map((r) => r.job)).toEqual(['warrior', 'mage', 'rogue']);
    expect(rows[0]?.offer?.offer_id).toBe('o1');
    expect(rows[1]?.offer).toBeUndefined();
  });
});

describe('server fixture class_offers (SRV-171)', () => {
  it('become one row each with their source label', () => {
    const rows = classCandidates([], fixtureOffers as ClassOffer[]);
    expect(rows.map((r) => r.job)).toEqual(['warrior', 'merchant']);
    expect(rows.map((r) => offerSourceLabel(r.offer!.source))).toEqual([
      '직업 NPC의 제안',
      '스스로 깨달음',
    ]);
  });
});

describe('class offer notice and job sheet (CLT-135)', () => {
  beforeEach(() => mockWorld.reset());

  function mount() {
    const { Wrapper, queryClient } = createWrapper();
    render(
      <Wrapper>
        <ClassOfferNotice />
        <ClassSheet />
      </Wrapper>,
    );
    const refetch = () => queryClient.invalidateQueries({ queryKey: SNAPSHOT_KEY });
    return { refetch };
  }

  it('shows nothing without offers', async () => {
    mount();
    await screen.findByText(/새로 열린 길이 없다/);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('an offer shows the notice with a link to the job sheet and lists it with its source', async () => {
    const user = userEvent.setup();
    mockWorld.offerClass('warrior', 'npc');
    mount();
    const notice = await screen.findByRole('status');
    expect(notice).toHaveTextContent('직업 제안 1건');
    expect(notice).toHaveTextContent('전사');
    await user.click(within(notice).getByRole('button', { name: '직업 시트 보기' }));
    expect(uiStore.getState().sheetTab).toBe('class');
    expect(uiStore.getState().mobileTab).toBe('character');
    const row = within(screen.getByRole('list', { name: '선택할 수 있는 직업' })).getByRole(
      'button',
    );
    expect(row).toHaveTextContent('직업 NPC의 제안');
  });

  it('has no time limit: still there after later snapshots, gone only on withdrawal', async () => {
    const user = userEvent.setup();
    const id = mockWorld.offerClass('warrior', 'realization');
    const { refetch } = mount();
    await screen.findByRole('status');
    await refetch();
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByText(/남은 시간|만료/)).toBeNull();
    // The player had picked it when the server withdrew it: the pick goes with it.
    await user.click(screen.getByRole('button', { name: /전사/ }));
    expect(screen.getByRole('group', { name: '전사 확인' })).toBeInTheDocument();
    mockWorld.withdrawClassOffer(id);
    await refetch();
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
    expect(screen.queryByRole('group', { name: '전사 확인' })).toBeNull();
    expect(screen.getByText(/새로 열린 길이 없다/)).toBeInTheDocument();
  });

  it('confirming sends choose_class for the offered class and the offer is gone afterwards', async () => {
    const user = userEvent.setup();
    mockWorld.offerClass('warrior', 'event');
    mount();
    await user.click(await screen.findByRole('button', { name: /전사/ }));
    await user.click(screen.getByRole('button', { name: /확정/ }));
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
    expect(await screen.findByText('전사')).toBeInTheDocument();
  });
});

describe('locked class offers (CLT-226)', () => {
  beforeEach(() => mockWorld.reset());

  it('lists locked slots as "???" without name or conditions, and they cannot be picked', async () => {
    mockWorld.setLockedClassOffers([
      { offer_id: 'locked_basic_0', kind: 'basic', name: '???' },
      { offer_id: 'locked_advanced_0', kind: 'advanced', name: '???' },
    ]);
    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <ClassSheet />
      </Wrapper>,
    );
    const list = await screen.findByRole('list', { name: '아직 열리지 않은 직업' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(r).toHaveTextContent('???');
      expect(within(r).queryByRole('button')).toBeNull();
    }
    expect(list).not.toHaveTextContent('locked_');
  });

  it('shows nothing when the field is absent', async () => {
    const { Wrapper } = createWrapper();
    render(
      <Wrapper>
        <ClassSheet />
      </Wrapper>,
    );
    await screen.findByText(/현재 직업/);
    expect(screen.queryByRole('list', { name: '아직 열리지 않은 직업' })).toBeNull();
  });
});
