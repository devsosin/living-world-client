import { http, HttpResponse } from 'msw';
import { aiActive, aiState, eventDisplayText } from '@/domain/ai';
import { server } from '@/infrastructure/mocks/server';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { decodeEvent } from '@/infrastructure/realtime/decode';
import { createHttpApi } from './api';

const api = createHttpApi('dev');

describe('PHASE 3 AI contract (design/15, server #297)', () => {
  afterEach(() => mockWorld.reset());

  it('an old server snapshot without `ai` means AI off', async () => {
    const s = await api.getSnapshot();
    expect(s.ai).toBeUndefined();
    expect(aiState(s)).toEqual({ mode: 'off', degraded: false });
    expect(aiActive(s)).toBe(false);
  });

  it('reads `ai` from the snapshot and the status endpoint', async () => {
    mockWorld.setAi({ mode: 'mock', degraded: true });
    const s = await api.getSnapshot();
    expect(s.ai).toEqual({ mode: 'mock', degraded: true });
    expect(aiActive(s)).toBe(false);
    const st = await api.getAiStatus();
    expect(st).toMatchObject({ mode: 'mock', breaker: 'open' });
  });

  it('rejects a malformed `ai` field', async () => {
    server.use(
      http.get('/api/worlds/dev/snapshot', async () => {
        const base = mockWorld.snapshot();
        return HttpResponse.json({ ...base, ai: { mode: 3 } });
      }),
    );
    await expect(api.getSnapshot()).rejects.toThrow(/snapshot\.ai/);
  });

  it('keeps `narration` on events and prefers it for display', () => {
    const ev = decodeEvent({
      seq: 5,
      state_version: 9,
      kind: 'state_changed',
      text: '사실 문구',
      payload: { cause: { type: 'tactic_set', tactic: 'balanced' } },
      narration: { text: '연출 문구', source: 'ai' },
    });
    expect(ev?.narration).toEqual({ text: '연출 문구', source: 'ai' });
    expect(ev && eventDisplayText(ev)).toBe('연출 문구');
    expect(eventDisplayText({ text: '사실 문구' })).toBe('사실 문구');
    expect(eventDisplayText({ text: '사실', narration: { text: ' ', source: 'template' } })).toBe(
      '사실',
    );
  });

  it('dialogue_line keeps line.source ai vs template (server fixture shape)', () => {
    const base = {
      seq: 320,
      state_version: 1401,
      text: '말을 건다.',
      kind: 'dialogue_line',
      payload: {
        dialogue_id: 'dlg_1',
        npc_id: 'class_instructor',
        choices: [{ choice_id: 'bye', label: '그럼 이만.' }],
      },
    };
    for (const source of ['template', 'ai']) {
      const ev = decodeEvent({
        ...base,
        payload: { ...base.payload, line: { text: '안녕', source } },
      });
      expect(ev?.kind === 'dialogue_line' && ev.payload.line.source).toBe(source);
    }
  });
});
