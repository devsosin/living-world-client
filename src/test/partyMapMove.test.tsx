import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { createWrapper } from '@/test/queryWrapper';
import { WorldMap } from '@/ui/features/map/WorldMap';

/** jsdom has no layout: an identity screen matrix makes client coordinates = map coordinates. */
beforeAll(() => {
  const identity = { inverse: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) };
  Object.defineProperty(SVGElement.prototype, 'getScreenCTM', { value: () => identity });
});

const send = (draft: Parameters<typeof mockWorld.submit>[0]) => mockWorld.submit(draft);
const base = () => ({
  expected_state_version: mockWorld.snapshot().state_version,
  idempotency_key: crypto.randomUUID(),
});

function formParty() {
  send({ action_id: 'party_create', ...base() });
  send({ action_id: 'party_invite', target_id: '하린', ...base() });
  mockWorld.answerPartyInvite('하린', true);
}

describe('party on the map (CLT-45)', () => {
  beforeEach(() => mockWorld.reset());

  it('draws the other members and offers 파티와 함께 to the leader only', async () => {
    formParty();
    const { Wrapper } = createWrapper();
    render(<WorldMap />, { wrapper: Wrapper });
    expect(
      await screen.findByRole('img', { name: /^파티원 하린, HP \d+\/\d+$/u }),
    ).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('group', { name: '월드 지도' }), {
      clientX: 36,
      clientY: 74,
    });
    const popup = await screen.findByRole('dialog', { name: '이동 정보' });
    await waitFor(() => expect(within(popup).getByRole('button', { name: '이동' })).toBeEnabled());
    fireEvent.click(within(popup).getByRole('button', { name: '파티와 함께' }));
    await waitFor(() => expect(mockWorld.snapshot().party?.move?.state).toBe('ready_check'));
    // Nothing moved on its own: the character waits for the ready check.
    expect(mockWorld.snapshot().movement).toBeNull();
  });

  it('a member who is not the leader gets no party proposal', async () => {
    mockWorld.receivePartyInvite('하린');
    send({
      action_id: 'party_accept',
      target_id: String(mockWorld.snapshot().party_invites![0]!.invite_id),
      ...base(),
    });
    const { Wrapper } = createWrapper();
    render(<WorldMap />, { wrapper: Wrapper });
    fireEvent.click(await screen.findByRole('group', { name: '월드 지도' }), {
      clientX: 36,
      clientY: 74,
    });
    const popup = await screen.findByRole('dialog', { name: '이동 정보' });
    await waitFor(() => expect(within(popup).getByRole('button', { name: '이동' })).toBeEnabled());
    expect(within(popup).queryByRole('button', { name: '파티와 함께' })).toBeNull();
  });
});
