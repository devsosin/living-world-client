import { act, render, screen, waitFor } from '@testing-library/react';
import { HttpResponse, http } from 'msw';
import { createWrapper } from '@/test/queryWrapper';
import { server } from '@/infrastructure/mocks/server';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import type { WorldEvent } from '@/domain/events';
import { PlayLog } from '@/ui/features/play-log/PlayLog';
import { EVENT_LOG_KEY, useEventHistory } from '@/ui/hooks/useEventLog';
import { mergeEvents } from '@/domain/eventLog';
import { uiStore } from '@/state/uiStore';
import { useStagingRefresh } from '@/ui/hooks/useStagingRefresh';

const incident = {
  id: 'inc_1',
  template_id: 'scout_patrol',
  region_id: 'north_woods',
  phase: 'active',
} as never;

const started = (staging: WorldEvent['staging']): WorldEvent =>
  ({
    seq: 30,
    state_version: 130,
    text: '국경 너머에서 북소리가 들려왔다.',
    kind: 'world_event_updated',
    payload: { event: incident },
    ...(staging ? { staging } : {}),
  }) as unknown as WorldEvent;

function Probe() {
  useEventHistory();
  useStagingRefresh();
  return <PlayLog />;
}

const page = (e: WorldEvent) =>
  HttpResponse.json({ events: [e], next_before_seq: null, state_version: 130 });

describe('event staging display (CLT-40)', () => {
  afterEach(() => mockWorld.reset());

  it('shows the template text without a mark and no degraded note', async () => {
    server.use(
      http.get('/api/worlds/:id/events', () =>
        page(started({ text: '북소리가 들렸다.', source: 'template' })),
      ),
    );
    const { Wrapper } = createWrapper();
    render(<Probe />, { wrapper: Wrapper });
    await screen.findByText('북소리가 들렸다.');
    expect(document.querySelector('[data-staging-source]')).toBeNull();
    expect(document.querySelector('[data-ai-degraded]')).toBeNull();
  });

  it('marks an AI text quietly, with words for screen readers', async () => {
    server.use(
      http.get('/api/worlds/:id/events', () =>
        page(started({ text: '멀리서 북소리가 낮게 울렸다.', source: 'ai' })),
      ),
    );
    const { Wrapper } = createWrapper();
    render(<Probe />, { wrapper: Wrapper });
    await screen.findByText('멀리서 북소리가 낮게 울렸다.');
    expect(document.querySelector('[data-staging-source="ai"]')).not.toBeNull();
    expect(screen.getByText(/AI 연출/)).toBeInTheDocument();
  });

  it('shows a calm note when the AI is degraded', async () => {
    mockWorld.setAi({ mode: 'mock', degraded: true });
    const { Wrapper } = createWrapper();
    render(<Probe />, { wrapper: Wrapper });
    await screen.findByText(/기본 문구로 이어 갑니다/);
  });

  it('applies a live staging_updated to the line in place, without a re-read', async () => {
    let calls = 0;
    server.use(
      http.get('/api/worlds/:id/events', () => {
        calls += 1;
        return page(started({ text: '국경 너머에서 북소리가 들려왔다.', source: 'template' }));
      }),
    );
    const { Wrapper, queryClient } = createWrapper();
    render(<Probe />, { wrapper: Wrapper });
    await screen.findByText('국경 너머에서 북소리가 들려왔다.');
    act(() =>
      queryClient.setQueryData<WorldEvent[]>(EVENT_LOG_KEY, (cur = []) =>
        mergeEvents(cur, [
          {
            seq: 31,
            state_version: 130,
            text: '연출 서술이 갱신됐다.',
            kind: 'staging_updated',
            payload: { event_seq: 30, staging: { text: '늦게 온 AI 문장.', source: 'ai' } },
          },
        ]),
      ),
    );
    await waitFor(() => expect(screen.getByText('늦게 온 AI 문장.')).toBeInTheDocument());
    expect(screen.queryByText('연출 서술이 갱신됐다.')).toBeNull();
    expect(calls).toBe(1);
  });

  it('re-reads the page once when the connection comes back', async () => {
    let calls = 0;
    server.use(
      http.get('/api/worlds/:id/events', () => {
        calls += 1;
        return page(
          calls === 1
            ? started({ text: '국경 너머에서 북소리가 들려왔다.', source: 'template' })
            : started({ text: '늦게 온 AI 문장.', source: 'ai' }),
        );
      }),
    );
    const { Wrapper } = createWrapper();
    render(<Probe />, { wrapper: Wrapper });
    await screen.findByText('국경 너머에서 북소리가 들려왔다.');
    act(() => uiStore.setState({ connection: 'reconnecting' }));
    act(() => uiStore.setState({ connection: 'open' }));
    await waitFor(() => expect(screen.getByText('늦게 온 AI 문장.')).toBeInTheDocument());
    expect(calls).toBe(2);
  });
});
