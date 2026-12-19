import { chatStore, totalUnread } from './chatStore';

beforeEach(() => chatStore.setState(chatStore.getInitialState()));

describe('chatStore unread', () => {
  it('counts arrivals while hidden, per channel, and clears the open one when shown', () => {
    const s = chatStore.getState();
    s.noteArrival('region');
    s.noteArrival('region');
    s.noteArrival('party');
    expect(totalUnread(chatStore.getState())).toBe(3);
    chatStore.getState().setVisible(true); // region is the open channel
    expect(chatStore.getState().unread).toEqual({ region: 0, party: 1 });
    chatStore.getState().noteArrival('region');
    expect(chatStore.getState().unread.region).toBe(0);
  });

  it('switching channel reads that channel only while the panel is shown', () => {
    chatStore.getState().noteArrival('party');
    chatStore.getState().setChannel('party');
    expect(chatStore.getState().unread.party).toBe(1);
    chatStore.getState().setVisible(true);
    expect(chatStore.getState().unread.party).toBe(1 - 1);
  });
});
