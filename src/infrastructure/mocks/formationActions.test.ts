import { decodeSnapshot } from '@/infrastructure/http/decode';
import type { ActionDraft } from '@/domain/actions';
import { MockWorld } from './mockWorld';

function setup() {
  const world = new MockWorld({ slotLimit: 4 });
  world.settleTamed([{ id: 1, species: 'wolf', hp: 40, max_hp: 40 }]);
  let n = 0;
  const send = (draft: ActionDraft) =>
    world.submit({
      ...draft,
      expected_state_version: world.snapshot().state_version,
      idempotency_key: `f${n++}`,
    });
  const me = world.snapshot().character.id;
  const wolf = world.snapshot().army.units[0]!.id;
  return { world, send, me, wolf };
}
const set = (cells: { unit_id: number; col: number; row: number }[]): ActionDraft => ({
  action_id: 'set_formation',
  formation: { cells },
});

describe('mock set_formation (contract: server SRV-126, design/28)', () => {
  it('snapshot carries grid {cols,rows,cell,allowed} and empty cells; the action is offered', () => {
    const s = setup().world.snapshot();
    expect(s.formation).toMatchObject({ grid: { cols: 12, rows: 8, cell: 4 }, cells: [] });
    expect(s.formation!.grid.allowed).toHaveLength(24);
    expect(s.available_actions).toContain('set_formation');
    expect(() => decodeSnapshot(JSON.parse(JSON.stringify(s)))).not.toThrow();
  });

  it('replaces the whole formation and clears with empty cells', () => {
    const { world, send, me, wolf } = setup();
    const ok = send(
      set([
        { unit_id: me, col: 1, row: 1 },
        { unit_id: wolf, col: 2, row: 1 },
      ]),
    );
    expect(ok.body).toMatchObject({
      status: 'accepted',
      game_start_seconds: null,
      game_end_seconds: null,
    });
    expect(world.snapshot().formation!.cells).toHaveLength(2);
    send(set([{ unit_id: me, col: 4, row: 6 }]));
    expect(world.snapshot().formation!.cells).toEqual([{ unit_id: me, col: 4, row: 6 }]);
    send(set([]));
    expect(world.snapshot().formation!.cells).toEqual([]);
  });

  it.each([
    [
      'unknown unit',
      (me: number) => [
        { unit_id: 999, col: 1, row: 1 },
        { unit_id: me, col: 2, row: 1 },
      ],
    ],
    ['cell outside allowed', (me: number) => [{ unit_id: me, col: 0, row: 1 }]],
    ['cell beyond the grid', (me: number) => [{ unit_id: me, col: 5, row: 1 }]],
    [
      'same cell twice',
      (me: number, wolf: number) => [
        { unit_id: me, col: 1, row: 1 },
        { unit_id: wolf, col: 1, row: 1 },
      ],
    ],
    [
      'same unit twice',
      (me: number) => [
        { unit_id: me, col: 1, row: 1 },
        { unit_id: me, col: 2, row: 1 },
      ],
    ],
  ])('rejects %s with INVALID_ACTION and applies nothing', (_n, cells) => {
    const { world, send, me, wolf } = setup();
    const before = world.snapshot().state_version;
    const res = send(set(cells(me, wolf)));
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({ status: 'rejected', code: 'INVALID_ACTION' });
    expect(world.snapshot().formation!.cells).toEqual([]);
    expect(world.snapshot().state_version).toBe(before);
  });
});
