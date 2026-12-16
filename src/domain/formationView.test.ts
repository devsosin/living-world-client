import type { FormationGrid, FormationPlacement } from './formation';
import { formationRoster, placeUnit, placementsOf, removeUnit, sameCells } from './formationView';
import type { Unit } from './army';

const grid: FormationGrid = {
  cols: 12,
  rows: 8,
  cell: 4,
  allowed: [
    { col: 1, row: 1 },
    { col: 1, row: 2 },
    { col: 2, row: 1 },
  ],
};
const at = (unit_id: number, col: number, row: number): FormationPlacement => ({
  unit_id,
  col,
  row,
});
const unit = (id: number, over: Partial<Unit> = {}): Unit =>
  ({
    id,
    name: `u${id}`,
    kind: { type: 'mercenary' },
    hp: 10,
    status: 'ready',
    battle_ready: true,
    ...over,
  }) as Unit;

describe('formation draft rules', () => {
  it('places on a free allowed cell and moves a placed unit', () => {
    const one = placeUnit([], grid, 1, { col: 1, row: 1 });
    expect(one).toEqual([at(1, 1, 1)]);
    expect(placeUnit(one, grid, 1, { col: 2, row: 1 })).toEqual([at(1, 2, 1)]);
  });

  it('ignores cells the server did not allow', () => {
    expect(placeUnit([], grid, 1, { col: 5, row: 1 })).toEqual([]);
    expect(placeUnit([], grid, 1, { col: 0, row: 0 })).toEqual([]);
  });

  it('swaps two placed units, and unplaces the occupant when the mover had no cell', () => {
    const two = [at(1, 1, 1), at(2, 2, 1)];
    expect(sameCells(placeUnit(two, grid, 1, { col: 2, row: 1 }), [at(1, 2, 1), at(2, 1, 1)])).toBe(
      true,
    );
    expect(placeUnit([at(2, 2, 1)], grid, 3, { col: 2, row: 1 })).toEqual([at(3, 2, 1)]);
  });

  it('removes one unit', () => {
    expect(removeUnit([at(1, 1, 1), at(2, 2, 1)], 1)).toEqual([at(2, 2, 1)]);
  });

  it('lists the player first and blocks injured and sitting-out units', () => {
    const roster = formationRoster({ id: 9, name: '나' }, [
      unit(1),
      unit(2, { morale: 10, battle_ready: false }),
      unit(3, { status: 'injured', battle_ready: false }),
      unit(4, { battle_ready: undefined }),
    ]);
    expect(roster.map((r) => [r.id, r.blocked])).toEqual([
      [9, undefined],
      [1, undefined],
      [2, 'sitting_out'],
      [3, 'injured'],
      [4, 'not_ready'],
    ]);
  });

  it('drops saved cells of units that left or cannot fight', () => {
    const roster = formationRoster({ id: 9, name: '나' }, [
      unit(1),
      unit(2, { morale: 5, battle_ready: false }),
    ]);
    const formation = { grid, cells: [at(9, 1, 1), at(1, 1, 2), at(2, 2, 1), at(77, 2, 1)] };
    expect(placementsOf(formation, roster)).toEqual([at(9, 1, 1), at(1, 1, 2)]);
  });
});
