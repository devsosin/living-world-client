import { act, render, screen } from '@testing-library/react';
import { Profiler, type ProfilerOnRenderCallback } from 'react';
import type { BattleActionCandidate, BattleFrame, BattleStartInfo } from '@/domain/battle';
import { battleStore } from '@/state/battleStore';
import { createWrapper } from '@/test/queryWrapper';
import { BattleScreen } from '@/ui/features/battle/BattleScreen';

/**
 * Render-cost measurement of a big battle (Lv10 player + 8 tamed vs a 12-enemy pack, 5 frames/s).
 * Not a pass/fail test: run `BATTLE_PERF=1 pnpm vitest run src/test/battlePerf.test.tsx` to print
 * commits per second, React render time per second, skill buttons and bytes per frame (jsdom, so
 * compare runs with each other, not with a phone).
 */
const ALLIES = 9;
const FOES = 12;
const TICK_MS = 200;
const SECONDS = 4;

const start: BattleStartInfo = {
  battle_id: 9,
  map: { width: 48, height: 32 },
  tick_ms: TICK_MS,
  max_ticks: 600,
  units: [
    ...Array.from({ length: ALLIES }, (_, i) => ({
      id: i + 1,
      side: 'allied' as const,
      is_player: i === 0,
      max_hp: 100,
      max_mp: 30,
    })),
    ...Array.from({ length: FOES }, (_, i) => ({
      id: 100 + i,
      side: 'hostile' as const,
      is_player: false,
      max_hp: 60,
      max_mp: 0,
    })),
  ],
};

const foeIds = start.units.filter((u) => u.side === 'hostile').map((u) => u.id);

function candidates(): BattleActionCandidate[] {
  const strikes = ['fireball', 'power_strike', 'aimed_shot'];
  return [
    { action_id: 'use_skill', skill_id: 'guard', enabled: true },
    ...strikes.map((skill_id) => ({
      action_id: 'use_skill' as const,
      skill_id,
      targets: foeIds,
      enabled: true,
    })),
    { action_id: 'tame', targets: foeIds, enabled: true },
  ] as BattleActionCandidate[];
}

function frame(tick: number): BattleFrame {
  return {
    battle_id: 9,
    tick,
    units: start.units.map((u, i) => ({
      id: u.id,
      pos: [4 + ((i * 7 + tick * 0.3) % 40), 3 + ((i * 5 + tick * 0.2) % 26)] as [number, number],
      hp: 50 + ((i + tick) % 10),
      mp: 10,
      cd: [],
      state: i % 3 === 0 ? 'moving' : 'idle',
    })),
    events: [],
    available_actions: candidates(),
  };
}

describe.skipIf(!import.meta.env.VITE_BATTLE_PERF)('battle render cost', () => {
  it('big battle', async () => {
    const { Wrapper } = createWrapper();
    // A virtual 60 Hz display: animation frames and performance.now() advance only when this test says so,
    // so every run sees the same number of paints whatever the machine's speed.
    let virtualNow = 1000;
    let nextId = 1;
    const queue = new Map<number, FrameRequestCallback>();
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      queue.set(nextId, cb);
      return nextId++;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => queue.delete(id));
    const realNow = performance.now.bind(performance);
    vi.spyOn(performance, 'now').mockImplementation(() => virtualNow);
    let commits = 0;
    let renderMs: number;
    const onRender: ProfilerOnRenderCallback = () => {
      commits += 1;
    };
    battleStore.getState().startBattle(start);
    act(() => battleStore.getState().receive({ kind: 'battle_frame', ...frame(1) }));
    render(
      <Profiler id="battle" onRender={onRender}>
        <BattleScreen />
      </Profiler>,
      { wrapper: Wrapper },
    );
    commits = 0;
    renderMs = 0;
    const buttons = screen
      .getByRole('region', { name: '전투 입력' })
      .querySelectorAll('button').length;
    const seconds = SECONDS;
    let tick = 2;
    for (let step = 0; step < SECONDS * 60; step++) {
      virtualNow += 1000 / 60;
      const began = realNow();
      act(() => {
        if (step % ((TICK_MS * 60) / 1000) === 0) {
          battleStore.getState().receive({ kind: 'battle_frame', ...frame(tick++) });
        }
        const due = [...queue.values()];
        queue.clear();
        for (const cb of due) cb(virtualNow);
      });
      renderMs += realNow() - began;
    }
    const bytes = JSON.stringify(frame(3)).length;
    console.log(
      `PERF ${ALLIES}v${FOES} | ` +
        `skill buttons ${buttons} | commits/s ${(commits / seconds).toFixed(1)} | ` +
        `render ms/s ${(renderMs / seconds).toFixed(1)} | ms/commit ${(renderMs / commits).toFixed(2)} | frame JSON ${bytes} B`,
    );
    expect(commits).toBeGreaterThan(0);
  }, 30000);
});
