import type { Movement } from './movement';
import { movementFraction } from './mapPosition';
import { modeSwitchText, moveModeToggle } from './moveMode';
import { pointAtFraction } from './path';
/** Same shape as the server fixture `path/movement_running.json`. */
const running: Movement = {
  path: {
    mode: 'walk',
    points: [
      { x: 50, y: 50 },
      { x: 62.5, y: 41 },
    ],
    segments: [{ distance_km: 15.4, seconds: 20000 }],
    total_seconds: 20000,
    total_distance_km: 15.4,
  },
  started_at_seconds: 1000,
  arrives_at_seconds: 15500,
  progress: 0.3,
  point: { x: 53.8, y: 47.3 },
  mode: 'run',
  mode_switch: { at_seconds: 4600, mode: 'walk' },
};

describe('movement mode helpers', () => {
  it('names the switch to walking with its game time, only while one is planned', () => {
    expect(modeSwitchText(running)).toMatch(/^스태미나가 떨어지면 걷기로 바뀜 \(제국력 .*\)$/);
    expect(modeSwitchText({ ...running, mode_switch: undefined })).toBeNull();
    expect(modeSwitchText(null)).toBeNull();
  });

  it('the toggle exists only while moving and offered, and names the other mode', () => {
    const actions = ['cancel_move', 'set_move_mode'] as never;
    expect(moveModeToggle({ available_actions: actions, movement: running })?.label).toBe(
      '걷기로 전환',
    );
    expect(
      moveModeToggle({ available_actions: actions, movement: { ...running, mode: 'walk' } })?.next,
    ).toBe('run');
    expect(moveModeToggle({ available_actions: actions, movement: null })).toBeNull();
    expect(moveModeToggle({ available_actions: [], movement: running })).toBeNull();
  });

  it('follows progress/arrives_at, not the walking segment seconds, once running', () => {
    // fixture: started 1000, arrives 15500, progress 0.3, path walks 20000 s
    expect(movementFraction(running, 1000, 1000)).toBeCloseTo(0.3);
    expect(movementFraction(running, 8250, 1000)).toBeCloseTo(0.3 + 0.7 * 0.5);
    expect(movementFraction(running, 15500, 1000)).toBe(1);
    // a plain walk keeps the path's own timetable
    const walk = {
      ...running,
      mode: 'walk' as const,
      mode_switch: undefined,
      arrives_at_seconds: 21000,
    };
    expect(movementFraction(walk, 5000, 1000)).toBeNull();
  });

  it('places the marker by distance along the polyline', () => {
    expect(pointAtFraction(running.path, 0)).toEqual({ x: 50, y: 50 });
    expect(pointAtFraction(running.path, 1)).toEqual({ x: 62.5, y: 41 });
    expect(pointAtFraction(running.path, 0.5).x).toBeCloseTo(56.25);
  });
});
