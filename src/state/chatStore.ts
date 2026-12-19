import { createStore } from 'zustand/vanilla';
import type { ChatChannel } from '@/domain/chat';

/**
 * UI-only chat state: which channel is open, whether the panel is on screen, and how many lines
 * arrived unseen per channel (the badge). The lines themselves live in the query cache (a stream
 * from the server), never here, so a message re-renders the list and the badge only.
 */
export interface ChatState {
  channel: ChatChannel;
  setChannel(channel: ChatChannel): void;
  /** The panel is on screen showing `channel`: arrivals there count as read. */
  visible: boolean;
  setVisible(visible: boolean): void;
  unread: Readonly<Partial<Record<ChatChannel, number>>>;
  /** A line arrived over the socket. */
  noteArrival(channel: ChatChannel): void;
  markRead(channel: ChatChannel): void;
}

export const chatStore = createStore<ChatState>()((set, get) => ({
  channel: 'region',
  setChannel: (channel) =>
    set((s) => ({
      channel,
      unread: { ...s.unread, [channel]: s.visible ? 0 : s.unread[channel] },
    })),
  visible: false,
  setVisible: (visible) =>
    set((s) => ({ visible, unread: visible ? { ...s.unread, [s.channel]: 0 } : s.unread })),
  unread: {},
  noteArrival: (channel) => {
    const { visible, channel: open, unread } = get();
    if (visible && open === channel) return;
    set({ unread: { ...unread, [channel]: (unread[channel] ?? 0) + 1 } });
  },
  markRead: (channel) =>
    set((s) => (s.unread[channel] ? { unread: { ...s.unread, [channel]: 0 } } : s)),
}));

/** Total unread over every channel (the tab badge). */
export const totalUnread = (s: ChatState): number =>
  Object.values(s.unread).reduce((sum, n) => sum + (n ?? 0), 0);
