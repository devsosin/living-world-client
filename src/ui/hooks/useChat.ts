import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useStore } from 'zustand';
import { CHAT_KEEP, type ChatChannel, type ChatMessage, type WritableChannel } from '@/domain/chat';
import { appendChat } from '@/domain/chatView';
import { chatStore, totalUnread, type ChatState } from '@/state/chatStore';
import { useApi } from './apiContext';

/** Query key of one channel's lines (oldest first). The socket handler extends the same entry. */
export const chatKey = (channel: ChatChannel) => ['chat', channel] as const;
export const ALL_CHAT = ['chat'] as const;
const BLOCKS_KEY = ['chat-blocks'] as const;

export function useChatStore<T>(selector: (s: ChatState) => T): T {
  return useStore(chatStore, selector);
}

/** Unread lines over all channels (the tab badge). */
export const useChatUnread = (): number => useStore(chatStore, totalUnread);

/**
 * Lines of one channel: fetched once when opened (the server keeps 200, without blocked senders),
 * then extended by the socket. No polling; `useRealtime` refetches after a reconnect.
 */
export function useChatMessages(channel: ChatChannel) {
  const api = useApi();
  return useQuery({
    queryKey: chatKey(channel),
    queryFn: async (): Promise<readonly ChatMessage[]> =>
      (await api.getChat(channel, CHAT_KEEP)).messages,
    staleTime: Infinity,
  });
}

/** Sends a line. It is drawn only from the server's answer (no optimistic line). */
export function useSendChat() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ channel, text }: { channel: WritableChannel; text: string }) =>
      api.sendChat(channel, text),
    onSuccess: (message) =>
      queryClient.setQueryData<readonly ChatMessage[]>(chatKey(message.channel), (list) =>
        list ? appendChat(list, message) : [message],
      ),
  });
}

/** Character ids this player blocks. */
export function useBlocked(): readonly number[] {
  const api = useApi();
  return (
    useQuery({ queryKey: BLOCKS_KEY, queryFn: () => api.getBlocked(), staleTime: Infinity }).data ??
    NONE
  );
}
const NONE: readonly number[] = [];

/** Block or unblock; the server answers with the new list and filters the lines, which are refetched. */
export function useSetBlocked() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ characterId, blocked }: { characterId: number; blocked: boolean }) =>
      blocked ? api.blockCharacter(characterId) : api.unblockCharacter(characterId),
    onSuccess: (list) => {
      queryClient.setQueryData(BLOCKS_KEY, list);
      return queryClient.invalidateQueries({ queryKey: ALL_CHAT });
    },
  });
}

/** Records a report (nothing happens to the target until an operator acts). */
export function useReportChat() {
  const api = useApi();
  return useMutation({
    mutationFn: ({ message, reason }: { message: ChatMessage; reason: string }) =>
      api.reportChat(message.channel, message.id, reason),
  });
}
