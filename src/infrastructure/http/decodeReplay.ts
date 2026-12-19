import { decompress } from 'fzstd';
import {
  SUPPORTED_REPLAY_FORMAT,
  type BattleRecord,
  type BattleRecordList,
  type BattleReplay,
  type ReplayResult,
} from '@/domain/battle';
import { decodeDelta, isBattleStart } from '@/infrastructure/realtime/decodeBattle';

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function decodeRecord(r: unknown): BattleRecord | null {
  if (!isObject(r) || !isNum(r.battle_id) || !isNum(r.ended_at_ms) || !isObject(r.result))
    return null;
  if (typeof r.summary !== 'string' || typeof r.result.type !== 'string') return null;
  if (!isNum(r.units) || !isNum(r.ticks) || !isNum(r.rule_version) || !isNum(r.format_version))
    return null;
  return {
    battle_id: r.battle_id,
    ended_at_ms: r.ended_at_ms,
    result: r.result as unknown as BattleRecord['result'],
    summary: r.summary,
    units: r.units,
    ticks: r.ticks,
    highlight: r.highlight === true,
    size_bytes: isNum(r.size_bytes) ? r.size_bytes : 0,
    rule_version: r.rule_version,
    format_version: r.format_version,
    rule_outdated: r.rule_outdated === true,
    ...(r.joint === true ? { joint: true as const } : {}),
    ...(Array.isArray(r.members) && r.members.every(isNum)
      ? { members: r.members as number[] }
      : {}),
    ...(isObject(r.place) && isNum(r.place.x) && isNum(r.place.y)
      ? { place: r.place as unknown as BattleRecord['place'] }
      : {}),
  };
}

/** `GET /api/characters/{id}/battles`; a malformed row is dropped (the rest of the list stays usable). */
export function decodeBattleRecords(body: unknown): BattleRecordList {
  if (!isObject(body) || !Array.isArray(body.battles))
    return { battles: [], current_rule_version: 0 };
  const battles = body.battles.flatMap((r) => decodeRecord(r) ?? []);
  return {
    battles,
    current_rule_version: isNum(body.current_rule_version) ? body.current_rule_version : 0,
    ...(isNum(body.next_before) ? { next_before: body.next_before } : {}),
  };
}

/** zstd frame magic (little-endian 0xFD2FB528). The test server's mock sends plain JSON instead. */
const ZSTD_MAGIC = [0x28, 0xb5, 0x2f, 0xfd];

/** The record's JSON text from the response bytes (zstd-compressed, or plain JSON in mocks). */
export function replayText(bytes: Uint8Array): string {
  const packed = ZSTD_MAGIC.every((b, i) => bytes[i] === b);
  return new TextDecoder().decode(packed ? decompress(bytes) : bytes);
}

/**
 * The record body. Deltas are validated like live `battle_delta`s (a bad row rejects the record:
 * a half-applied tick would put units in wrong places). Returns null when the shape is wrong.
 */
export function decodeReplayBody(body: unknown): BattleReplay | null {
  if (!isObject(body) || !isBattleStart(body.start)) return null;
  if (!Array.isArray(body.keyframes) || !Array.isArray(body.deltas)) return null;
  const keyframes = [];
  for (const k of body.keyframes) {
    const d = isObject(k) ? decodeDelta(k) : null;
    if (!d) return null;
    keyframes.push(d);
  }
  const deltas = [];
  for (const k of body.deltas) {
    const d = isObject(k) ? decodeDelta(k) : null;
    if (!d) return null;
    deltas.push(d);
  }
  return { start: body.start, keyframes, deltas };
}

/**
 * Turns the replay response into a result. A format this client does not know is `unsupported`
 * without reading the body (its layout is unknown); `ruleOutdated` comes from `X-Rule-Outdated`.
 */
export function decodeReplayResponse(
  headers: { get(name: string): string | null },
  bytes: Uint8Array,
): ReplayResult {
  const formatVersion = Number(headers.get('X-Format-Version') ?? SUPPORTED_REPLAY_FORMAT);
  if (formatVersion !== SUPPORTED_REPLAY_FORMAT) return { kind: 'unsupported', formatVersion };
  let body: unknown;
  try {
    body = JSON.parse(replayText(bytes));
  } catch {
    return { kind: 'unsupported', formatVersion };
  }
  const replay = decodeReplayBody(body);
  if (!replay) return { kind: 'unsupported', formatVersion };
  return {
    kind: 'ok',
    replay,
    formatVersion,
    ruleOutdated: headers.get('X-Rule-Outdated') === 'true',
  };
}
