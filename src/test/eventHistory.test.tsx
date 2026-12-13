import { useEffect } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { createWrapper } from '@/test/queryWrapper';
import { server } from '@/infrastructure/mocks/server';
import type { WorldEvent } from '@/domain/events';
import { PlayLog } from '@/ui/features/play-log/PlayLog';
import { EVENT_LOG_KEY, useEventHistory, useEventSink } from '@/ui/hooks/useEventLog';
import { createHttpApi } from '@/infrastructure/http/api';

const ev = (seq: number, text: string): WorldEvent => ({
  seq,
  state_version: seq + 100,
  text,
  kind: 'move_completed',
  payload: { point: { x: 1, y: 2 } },
});

const grabbed: { sink?: (e: WorldEvent) => void } = {};

function Probe() {
  useEventHistory();
  const sink = useEventSink();
  useEffect(() => {
    grabbed.sink = sink;
  }, [sink]);
  return <PlayLog />;
}

const texts = () =>
  within(screen.getByRole('log'))
    .getAllByRole('listitem')
    .map((li) => li.textContent);

describe('play log restore', () => {
  it('fetches the newest page, oldest first, and merges a stream replay without duplicates', async () => {
    const urls: string[] = [];
    server.use(
      http.get('/api/worlds/:id/events', ({ request }) => {
        urls.push(new URL(request.url).search);
        return HttpResponse.json({
          events: [ev(23, '셋'), ev(22, '둘')],
          next_before_seq: 22,
          state_version: 1252,
        });
      }),
    );
    const { Wrapper, queryClient } = createWrapper();
    render(<Probe />, { wrapper: Wrapper });
    await screen.findByRole('log');
    expect(texts()).toEqual(['도착둘', '도착셋']);
    expect(urls).toEqual(['?limit=50']);
    // A replayed/live event with a known seq does not duplicate; a new one is appended.
    act(() => {
      grabbed.sink?.(ev(23, '셋'));
      grabbed.sink?.(ev(24, '넷'));
    });
    expect(queryClient.getQueryData<WorldEvent[]>(EVENT_LOG_KEY)?.map((e) => e.seq)).toEqual([
      22, 23, 24,
    ]);
  });

  it('keeps the stream event that arrived before the page', async () => {
    const { Wrapper, queryClient } = createWrapper();
    queryClient.setQueryData(EVENT_LOG_KEY, [ev(30, '실시간')]);
    server.use(
      http.get('/api/worlds/:id/events', () =>
        HttpResponse.json({
          events: [ev(30, '실시간'), ev(29, '이전')],
          next_before_seq: 29,
          state_version: 5,
        }),
      ),
    );
    render(<Probe />, { wrapper: Wrapper });
    await screen.findByText('이전');
    expect(queryClient.getQueryData<WorldEvent[]>(EVENT_LOG_KEY)?.map((e) => e.seq)).toEqual([
      29, 30,
    ]);
  });

  it('decodes the server fixture shape and an empty page', async () => {
    server.use(
      http.get('/api/worlds/:id/events', () =>
        HttpResponse.json({ events: [], next_before_seq: null, state_version: 1 }),
      ),
    );
    await expect(createHttpApi('dev').getEvents({ beforeSeq: 5, limit: 10 })).resolves.toEqual({
      events: [],
      next_before_seq: null,
      state_version: 1,
    });
  });

  it('rejects a malformed event item', async () => {
    server.use(
      http.get('/api/worlds/:id/events', () =>
        HttpResponse.json({ events: [{ seq: 1 }], next_before_seq: null, state_version: 1 }),
      ),
    );
    await expect(createHttpApi('dev').getEvents()).rejects.toThrow(/Unexpected server response/);
  });
});

describe('narration lines', () => {
  it('restores narration from history in seq order as quiet lines', async () => {
    server.use(
      http.get('/api/worlds/:id/events', () =>
        HttpResponse.json({
          events: [
            {
              seq: 31,
              state_version: 5,
              kind: 'narration',
              text: '숲이 깊어졌다.',
              payload: { trigger: 'new_trigger', text: '숲이 깊어졌다.' },
            },
            ev(30, '출발'),
          ],
          next_before_seq: null,
          state_version: 5,
        }),
      ),
    );
    const { Wrapper } = createWrapper();
    render(<Probe />, { wrapper: Wrapper });
    await screen.findByRole('log');
    expect(texts()).toEqual(['도착출발', '·여정: 숲이 깊어졌다.']);
    expect(document.querySelectorAll('[data-narration]')).toHaveLength(1);
  });
});
