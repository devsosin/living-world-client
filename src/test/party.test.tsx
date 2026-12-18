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
