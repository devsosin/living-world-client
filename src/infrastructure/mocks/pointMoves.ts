import type { Location, MapPoint } from '@/domain/map';
import { placePlayer } from '@/domain/mapPosition';
import type { Movement } from '@/domain/movement';
import type { PathPreviewResponse } from '@/domain/actions';
import { sampleAt, type MoveMode, type PathView } from '@/domain/path';
import { narrateTravel } from './travelNarration';
import { findPath } from './path/findPath';
import { TerrainGrid } from './path/terrainGrid';
import type { MockResponse } from './idempotency';
import { ENCOUNTER_AT, MOCK_MAP, SPECIES, TIME_SCALE } from './seed';
import { arrivedText, encounterText, moveStartedText, moveStoppedText } from './narration';
import { accept, confirm, reject, type Ctx, type WorldState } from './worldState';

const GRID = new TerrainGrid(MOCK_MAP);
/** Encounter check every 10 game minutes (design/04). */
/** Mock place phrase for points without a named node. */
const PLACE = '아르덴 성문 근처';

const CHECK_SECONDS = 600;
/** Mock rule instead of the server's seeded dice: the first check made on slow ground (forest/hills) meets a wolf. */
const ENCOUNTER_SPECIES = ENCOUNTER_AT.north_forest ?? 'wolf';
const FOREST_SPEED = 0.5;

const inBounds = (p: MapPoint | undefined): p is MapPoint =>
  !!p &&
  Number.isFinite(p.x) &&
  Number.isFinite(p.y) &&
  p.x >= 0 &&
  p.y >= 0 &&
  p.x <= 100 &&
  p.y <= 100;

function currentPoint({ state, gameSeconds }: Ctx): MapPoint | null {
  return placePlayer(MOCK_MAP, state.character.position, gameSeconds())?.point ?? null;
}

type Plan = { path: PathView } | { error: MockResponse };

/** Same pathfinding for the preview and the move; touches no state. */
function plan(ctx: Ctx, target: MapPoint | undefined): Plan {
  const { state } = ctx;
  if (!inBounds(target)) return { error: reject(state, 'INVALID_ACTION', '지도 밖의 좌표입니다.') };
  if (state.movement) return { error: reject(state, 'ALREADY_MOVING', '이미 이동 중입니다.') };
  const from = currentPoint(ctx);
  const path = from && findPath(GRID, from, target);
  if (!path) return { error: reject(state, 'UNREACHABLE', '그곳에는 갈 수 없습니다.') };
  return { path };
}

/** Mock assumption: running is this much faster and costs this much stamina per move. */
const RUN_SPEEDUP = 1.5;
const RUN_STAMINA_COST = 10;

function asRun(path: PathView): PathView {
  const segments = path.segments.map((s) => ({
    ...s,
    seconds: Math.max(1, Math.round(s.seconds / RUN_SPEEDUP)),
  }));
  return {
    ...path,
    mode: 'run',
    segments,
    total_seconds: segments.reduce((sum, s) => sum + s.seconds, 0),
  };
}

/** `GET path_preview`: read-only; the world state is not touched (not even `state_version`). */
export function previewPath(
  ctx: Ctx,
  target: MapPoint | undefined,
): { status: number; body: PathPreviewResponse } {
  const planned = plan(ctx, target);
  if ('error' in planned) return planned.error as { status: number; body: PathPreviewResponse };
  return {
    status: 200,
    body: { status: 'ok', path: planned.path, state_version: ctx.state.version },
  };
}

/** move_to_point: same pathfinding as the preview, then the move starts. */
export function startPointMove(
  ctx: Ctx,
  target: MapPoint | undefined,
  mode: MoveMode = 'walk',
): MockResponse {
  if (mode !== 'walk' && mode !== 'run') {
    return reject(ctx.state, 'INVALID_ACTION', '알 수 없는 이동 수단입니다.');
  }
  const { state, gameSeconds } = ctx;
  const planned = plan(ctx, target);
  if ('error' in planned) return planned.error;
  const path = mode === 'run' ? asRun(planned.path) : planned.path;
  const stamina = state.character.stamina;
  if (mode === 'run' && stamina) stamina.current = Math.max(0, stamina.current - RUN_STAMINA_COST);
  const start = gameSeconds();
  const end = start + path.total_seconds;
  state.narrated = new Set();
  state.narratedUntil = start;
  state.movement = {
    path,
    started_at_seconds: start,
    arrives_at_seconds: end,
    progress: 0,
    point: path.points[0],
  };
  state.character.position = { type: 'on_path', departed_at: start, to: path.points.at(-1)! };
  state.encounter = null;
  confirm(state, { kind: 'move_started', payload: state.movement }, moveStartedText(PLACE));
  return accept(state, { start, end }, (end - start) / TIME_SCALE);
}

/** Snapshot view of a point move: `progress` and `point` as of now (server PR #34 fields). */
export function withProgress(m: Movement | null, now: number): Movement | null {
  if (!m) return m;
  const elapsed = now - m.started_at_seconds;
  const total = m.arrives_at_seconds - m.started_at_seconds;
  return {
    ...m,
    progress: total > 0 ? Math.min(1, Math.max(0, elapsed / total)) : 1,
    point: sampleAt(m.path, elapsed),
  };
}

/** cancel_move of a point move: stop where the marker is. */
export function cancelPointMove({ state, gameSeconds }: Ctx, m: Movement): void {
  const point = sampleAt(m.path, gameSeconds() - m.started_at_seconds);
  state.character.position = { type: 'at_point', point };
  state.movement = null;
  confirm(state, { kind: 'move_cancelled', payload: { point } }, moveStoppedText(PLACE));
}

/** Ends the move at `point`: on a location's coordinates the character is at that node. */
function settleAt(state: WorldState, point: MapPoint): Location | undefined {
  const node = MOCK_MAP.locations.find((l) => l.point.x === point.x && l.point.y === point.y);
  state.character.position = node
    ? { type: 'at_node', location: node.id }
    : { type: 'at_point', point };
  state.movement = null;
  return node;
}

/** Mock rule: a wolf/orc waits at some locations (old arrival encounter). */
function meetAtNode(state: WorldState, node: Location): void {
  const speciesId = ENCOUNTER_AT[node.id];
  const species = speciesId ? SPECIES[speciesId] : undefined;
  if (!speciesId || !species) return;
  state.encounter = {
    id: state.nextEntityId++,
    species: speciesId,
    name: species.name,
    tameable: species.capturable,
  };
  confirm(
    state,
    { kind: 'encounter_started', payload: { encounter: state.encounter } },
    encounterText(species.name),
  );
}

/** Lazy tick of a point move: encounter checks every 10 game minutes, then arrival. */
export function settlePointMove({ state, gameSeconds }: Ctx, m: Movement): void {
  const path = m.path;
  const now = gameSeconds();
  const last = Math.min(now, m.arrives_at_seconds);
  let wasSlow = GRID.speedAt(path.points[0]!) === FOREST_SPEED;
  for (let t = m.started_at_seconds + CHECK_SECONDS; t <= last; t += CHECK_SECONDS) {
    const point = sampleAt(path, t - m.started_at_seconds);
    const slow = GRID.speedAt(point) === FOREST_SPEED;
    if (t > state.narratedUntil) {
      narrateTravel({ state, movement: m, t, point, slow, wasSlow });
      state.narratedUntil = t;
    }
    wasSlow = slow;
    if (!slow) continue;
    const species = SPECIES[ENCOUNTER_SPECIES];
    if (!species) return;
    settleAt(state, point);
    state.character.position = { type: 'at_point', point };
    state.encounter = {
      id: state.nextEntityId++,
      species: ENCOUNTER_SPECIES,
      name: species.name,
      tameable: species.capturable,
    };
    confirm(
      state,
      { kind: 'encounter_started', payload: { encounter: state.encounter, point } },
      encounterText(species.name),
    );
    return;
  }
  if (now < m.arrives_at_seconds) return;
  const end = path.points[path.points.length - 1];
  if (!end) return;
  const node = settleAt(state, end);
  const payload = node ? { location: node.id } : { point: end };
  confirm(state, { kind: 'move_completed', payload }, arrivedText(node ? node.name : PLACE));
  if (node) meetAtNode(state, node);
}
