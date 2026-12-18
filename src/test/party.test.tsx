import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { PartyBar } from '@/ui/features/party/PartyBar';
import { PartySheet } from '@/ui/features/party/PartySheet';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';

describe('party bar and sheet (CLT-44)', () => {
  beforeEach(() => {
    mockWorld.reset();
    uiStore.setState({ partyOpen: false });
  });

  function mount() {
    const { Wrapper, queryClient } = createWrapper();
    render(
      <Wrapper>
        <PartyBar />
        <PartySheet />
      </Wrapper>,
    );
    return { refetch: () => queryClient.invalidateQueries({ queryKey: SNAPSHOT_KEY }) };
  }

  it('a received invite shows its countdown and 수락 joins the party', async () => {
    const user = userEvent.setup();
    mockWorld.receivePartyInvite('하린');
    mount();
    const invites = await screen.findByRole('list', { name: '받은 파티 초대' });
    expect(invites).toHaveTextContent('하린의 파티 초대');
    expect(within(invites).getByLabelText(/초 남음/)).toHaveTextContent(/^[01]:\d\d$/);
    await user.click(within(invites).getByRole('button', { name: '수락' }));
    await waitFor(() => expect(screen.queryByRole('list', { name: '받은 파티 초대' })).toBeNull());
    expect(screen.getByText(/2\/4명, 접속 2명/)).toBeInTheDocument();
  });

  it('거절 drops the invite and the character stays out of a party', async () => {
    const user = userEvent.setup();
    mockWorld.receivePartyInvite('도윤');
    mount();
    await user.click(await screen.findByRole('button', { name: '거절' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: '거절' })).toBeNull());
    expect(screen.getByText(/없음/)).toBeInTheDocument();
  });

  it('creates a party, invites by name, lists members with online state and hands over the lead', async () => {
    const user = userEvent.setup();
    const { refetch } = mount();
    await user.click(await screen.findByRole('button', { name: '파티' }));
    await user.click(await screen.findByRole('button', { name: '파티 만들기' }));
    await user.type(await screen.findByLabelText(/초대할 모험가 이름/), '하린');
    await user.click(screen.getByRole('button', { name: '초대' }));
    const waiting = await screen.findByRole('list', { name: '보낸 초대' });
    expect(waiting).toHaveTextContent('하린 · 초대 중');

    mockWorld.answerPartyInvite('하린', true);
    mockWorld.setPartyMemberOnline('하린', false);
    await refetch();
    const members = await screen.findByRole('list', { name: '파티원' });
    await waitFor(() => expect(members).toHaveTextContent('오프라인'));
    expect(members).toHaveTextContent('파티장');

    // Hand over: a confirm step first, then the server's answer.
    await user.click(screen.getByRole('button', { name: '파티장 넘기기' }));
    await user.click(screen.getByRole('button', { name: '넘기기 확인' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: '내보내기' })).toBeNull());
  });

  it('shows the server refusal for an unknown name', async () => {
    const user = userEvent.setup();
    mount();
    await user.click(await screen.findByRole('button', { name: '파티' }));
    await user.click(await screen.findByRole('button', { name: '파티 만들기' }));
    await user.type(await screen.findByLabelText(/초대할 모험가 이름/), '누구');
    await user.click(screen.getByRole('button', { name: '초대' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('찾지 못했습니다');
  });
});

describe('joint move card (CLT-45)', () => {
  beforeEach(() => {
    mockWorld.reset();
    uiStore.setState({ partyOpen: false });
  });

  async function partyOfThree() {
    const send = async (draft: Parameters<typeof mockWorld.submit>[0]) => mockWorld.submit(draft);
    const base = () => ({
      expected_state_version: mockWorld.snapshot().state_version,
      idempotency_key: crypto.randomUUID(),
    });
    await send({ action_id: 'party_create', ...base() });
    for (const name of ['하린', '도윤']) {
      await send({ action_id: 'party_invite', target_id: name, ...base() });
      mockWorld.answerPartyInvite(name, true);
    }
    await send({ action_id: 'party_propose_move', target: { x: 40, y: 40 }, ...base() });
  }

  function mount() {
    const { Wrapper, queryClient } = createWrapper();
    render(
      <Wrapper>
        <PartyBar />
      </Wrapper>,
    );
    return { refetch: () => queryClient.invalidateQueries({ queryKey: SNAPSHOT_KEY }) };
  }

  it('shows the ready check with each answer, the shared pace and 준비 취소 for a ready leader', async () => {
    const user = userEvent.setup();
    await partyOfThree();
    const { refetch } = mount();
    const card = await screen.findByRole('region', { name: '파티 이동' });
    expect(card).toHaveTextContent('레온의 이동 제안');
    expect(card).toHaveTextContent('3.2 km/h · 도윤 기준');
    const answers = within(card).getByRole('list', { name: '준비 상태' });
    expect(answers).toHaveTextContent('레온 준비');
    expect(answers).toHaveTextContent('하린 대기 중');
    expect(within(card).getByLabelText(/초 남음/)).toHaveTextContent(/^0:(2\d|30)$/);

    await user.click(within(card).getByRole('button', { name: '준비 취소' }));
    await waitFor(() =>
      expect(within(card).getByRole('button', { name: '준비' })).toBeInTheDocument(),
    );
    expect(answers).toHaveTextContent('레온 대기 중');

    mockWorld.answerPartyMove('하린', true);
    await refetch();
    await waitFor(() => expect(answers).toHaveTextContent('하린 준비'));
  });

  it('after departure shows the pace and 따로 가기 behind a confirm step', async () => {
    const user = userEvent.setup();
    await partyOfThree();
    mockWorld.answerPartyMove('하린', true);
    mockWorld.answerPartyMove('도윤', true);
    mount();
    const card = await screen.findByRole('region', { name: '파티 이동' });
    expect(card).toHaveTextContent('파티 이동 중');
    expect(card).toHaveTextContent('3.2 km/h · 도윤 기준');
    await user.click(within(card).getByRole('button', { name: '따로 가기' }));
    await user.click(within(card).getByRole('button', { name: '따로 가기 확인' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: '파티 이동' })).toBeNull());
  });
});
