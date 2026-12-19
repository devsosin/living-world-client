import { ACTION_IDS, type ActionRequest, type PathPreviewResponse } from '@/domain/actions';
import { ARMY_SLOT_LIMIT } from '@/domain/army';
import type { TamedInfo } from '@/domain/battle';
import type { MapPoint } from '@/domain/map';
import type { Nearby } from '@/domain/nearby';
import type { WorldSnapshot } from '@/domain/snapshot';
import type { AllocationPreview } from '@/domain/stats';
import type { MockResponse } from './idempotency';
import { cancelMove, settleArrival, startMove } from './moveActions';
import { setMoveMode } from './runMode';
import type { MoveMode } from '@/domain/path';
import { previewPath, startPointMove, withProgress } from './pointMoves';
import { MOCK_MAP, TIME_SCALE } from './seed';
import { settleTamed, tamedFromEncounter } from './tamedSettle';
import { approachNearby } from './nearbyActions';
import { nearbyAt, strangersView, type MockCrowd } from './nearbyWorld';
import { advanceWorld, contributeEvent, joinSkirmish } from './worldEvents';
import { MOCK_ITEMS, MOCK_UNIT_SKILLS, skillForWeapon } from './phase2/catalog';
import { MOCK_UNIT_TRAITS, MOCK_VARIANT_UNITS } from './phase2/variants';
import { activeSpecials, advanceDiscovery, investigate, offerSpecial } from './discovery';
import type { AiState, AiStatus } from '@/domain/ai';
import type { ClassOffer } from '@/domain/dialogue';
import type { SpecialAction } from '@/domain/specialActions';
import { mockCodexRev } from './codex';
import { growTamed } from './growth';
import { addMercenary, settleUpkeep, upkeepPreview } from './upkeep';
import {
  chooseRoom,
  enterDungeon,
  entrances,
  leaveDungeon,
  resolveTrap,
  restInRoom,
} from './phase2/dungeonActions';
import {
  chooseClass,
  chooseStartingWeapon,
  claimLoot,
  discardItem,
  expireKeyItems,
  grantKeyItem,
  discoverSkill,
  learnSkill,
  seeSkill,
  grantItem,
  effectiveStats,
  equipItem,
  trainSkill,
  trainWeapon,
  unequipItem,
  consumeItem,
} from './phase2/itemActions';
import { atShop, MOCK_SHOP, buyItem, sellBulk, sellItem } from './phase2/shopActions';
import {
  dialogueChoose,
  dialogueEnd,
  npcsHere,
  offerClass,
  talkNpc,
  withdrawOffer,
} from './phase2/dialogue';
import { atTavern, dismissUnit, recruitMercenary, tavernView } from './phase2/tavernActions';
import { battleReady } from './upkeep';
import {
  acceptInvite,
  answerInvite,
  answerMove,
  proposeMove,
  readyForMove,
  splitOff,
  createPartyAction,
  declineInvite,
  disband as disbandParty,
  invite as inviteToParty,
  kick,
  leave as leaveParty,
  partyView,
  playersView,
  receivedView,
  receiveInvite,
  seedParty as seedPartyBook,
  setMemberOnline,
  settleParty,
  transfer,
} from './partyActions';
import type { Scenario } from './phase2/state';
import { formationView, setFormation } from './formationActions';
import {
  allocateStat,
  allocationPreview,
  attributesView,
  passivesView,
  gainLevels,
  trainDummy,
  startTraining,
  stopTraining,
  tickAutoTraining,
} from './statActions';
import { setLeadershipTier } from './leadership';
import { promoteUnit, refreshJobs, setUnitService, type MockService } from './unitJobs';
import { allocateUnitStat } from './unitStats';
import { canFeed, enlistUnit, feedUnit, releaseUnit, replaceUnit, setTactic } from './unitActions';
import {
  endRest,
  pauseMove,
  rest,
  resumeMove,
  settleRest,
  winBattleDuringMove,
} from './restActions';
import type { PauseReason } from '@/domain/rest';
import {
  availableActions,
  createState,
  gameSecondsAt,
  reject,
  trainingSpecials,
  type Ctx,
  type WorldState,
} from './worldState';

export interface MockWorldOptions {
  /** Wall-clock source in ms; tests control it with fake timers. */
  now?: () => number;
  slotLimit?: number;
  /** `fresh`: a new character who has not chosen a starting weapon yet. */
  scenario?: Scenario;
}

/**
 * In-memory stand-in for the server's world (move, encounter, enlist flow). The client never
 * runs this in production; it exists so screens and tests work without a server.
 */
export class MockWorld {
  private readonly now: () => number;
  private readonly slotLimit: number;
  private scenario: Scenario;
  private readonly ctx: Ctx;
  /** AI health shown in the snapshot; `off` = field omitted (old-server shape). */
  private ai: AiState = { mode: 'off', degraded: false };

  constructor(options: MockWorldOptions = {}) {
    this.now = options.now ?? Date.now;
    this.slotLimit = options.slotLimit ?? ARMY_SLOT_LIMIT;
    this.scenario = options.scenario ?? 'default';
    this.ctx = {
      state: this.newState(),
      gameSeconds: () => gameSecondsAt(this.ctx.state, this.now()),
    };
    this.ctx.state.clock = this.ctx.gameSeconds;
  }

  get events(): WorldState['events'] {
    return this.ctx.state.events;
  }

  /** Test/dev switch for the PHASE 3 `ai` field and `GET /api/ai/status` (no AI runs in the mock). */
  setAi(ai: AiState): void {
    this.ai = { ...ai };
  }

  aiStatus(): AiStatus {
    return {
      mode: this.ai.mode,
      breaker: this.ai.degraded ? 'open' : 'closed',
      budget: { used: 0, limit: 0 },
      by_layer: Object.fromEntries(
        (['world', 'chief', 'individual'] as const).map((l) => [
          l,
          { calls: 0, tokens_in: 0, tokens_out: 0, fallbacks: 0, p95_ms: 0 },
        ]),
      ),
    };
  }

  /** Back to the starting state; a scenario name switches the starting character for the next resets too. */
  reset(scenario?: Scenario): void {
    this.ai = { mode: 'off', degraded: false };
    if (scenario) this.scenario = scenario;
    this.ctx.state = this.newState();
    this.ctx.state.clock = this.ctx.gameSeconds;
  }

  private newState(): WorldState {
    return createState(this.now(), this.slotLimit, this.scenario);
  }

  /**
   * What the server does with `battle_ended.tamed`: enlist while there is a slot, otherwise keep
   * them waiting (max 3, the oldest auto-released). Mock stand-in until battles feed this world.
   */
  settleTamed(tamed: TamedInfo[]): void {
    settleTamed(this.ctx, tamed);
  }

  /** Dev/test shortcut for "the encountered monster was captured in battle". */
  captureEncounter(): boolean {
    const tamed = tamedFromEncounter(this.ctx.state);
    if (!tamed) return false;
    this.ctx.state.encounter = null;
    this.settleTamed([tamed]);
    return true;
  }

  /**
   * The `nearby_updated` frame the server would push now (the mock has no socket; the dev app
   * gets the same list from the next snapshot).
   */
  nearbyUpdated(): { kind: 'nearby_updated'; payload: Nearby } {
    return { kind: 'nearby_updated', payload: nearbyAt(this.ctx) };
  }

  /** Dev/test shortcut: one step of the world scenario (event starts, war report, territory change). */
  advanceWorld(): boolean {
    return advanceWorld(this.ctx);
  }

  /** Dev/test shortcut: a battle ended and the server stopped the move in progress (`move_paused`). */
  pauseMove(reason: PauseReason): boolean {
    settleArrival(this.ctx);
    return pauseMove(this.ctx, reason);
  }

  /** Dev/test shortcut: a battle was won during a move (continues, or stops when `continue_after_battle` was off). */
  winBattle(): boolean {
    settleArrival(this.ctx);
    return winBattleDuringMove(this.ctx);
  }

  /** Dev/test shortcut: the army's tamed monsters settle a won battle (XP, level up, skill, bond). */
  growTamed(amount?: number): boolean {
    return growTamed(this.ctx, amount);
  }

  /** Dev/test shortcut: the army becomes the server fixture's four wolves and boar (ordinary, uncommon, rare, legendary). */
  seedVariantUnits(): void {
    const s = this.ctx.state;
    s.units = structuredClone(MOCK_VARIANT_UNITS);
    s.slotLimit = Math.max(s.slotLimit, s.units.length);
    s.nextEntityId = Math.max(s.nextEntityId, ...s.units.map((u) => u.id + 1));
  }

  /** Dev/test shortcut: the midnight settlement (wages, food, morale, desertion). */
  settleUpkeep(): boolean {
    return settleUpkeep(this.ctx);
  }

  /** Dev/test shortcut: a mercenary on the payroll. */
  addMercenary(name: string, wage: number, morale?: number): void {
    addMercenary(this.ctx, name, wage, morale);
  }

  /** Dev/test shortcut: the character's level and gold (tavern requirements). */
  setProgress(level: number, gold: number): void {
    this.ctx.state.character.level = level;
    this.ctx.state.character.gold = gold;
  }

  /** Dev/test shortcut: the character gains levels at once; one `stat_points_gained` covers them (design/33). */
  gainLevels(levels: number): boolean {
    return gainLevels(this.ctx.state, levels);
  }

  /** Dev/test shortcut: another player's fight holds these roamers ("조우 중"; approaching them answers `ENCOUNTER_LOCKED`). */
  setEngaged(ids: string[]): void {
    this.ctx.state.crowd.engaged = [...ids];
  }

  /** Dev/test shortcut: non-party players standing around (the snapshot shows them coarsely, D-191). */
  setStrangers(strangers: MockCrowd['strangers']): void {
    this.ctx.state.crowd.strangers = structuredClone(strangers);
  }

  /** Dev/test shortcut: the gold and food the settlement draws on. */
  setSupplies(gold: number, food: number): void {
    this.ctx.state.supplies = { gold, food };
  }

  /** Dev/test shortcut: the world reveals a skill the player has not known (`skill_discovered`). */
  discoverSkill(id: string): boolean {
    return discoverSkill(this.ctx.state, id);
  }

  /** Dev/test shortcut: an enemy used a skill on the player (`skill_seen`, not yet usable). */
  seeSkill(id: string): boolean {
    return seeSkill(this.ctx.state, id);
  }

  /** Dev/test shortcut: a seen skill is learned (`skill_learned`). */
  learnSkill(id: string): boolean {
    return learnSkill(this.ctx.state, id);
  }

  /** Dev/test shortcut: 통솔 moves to `tier` (0..4), sending `leadership_tier_changed` (up or down). */
  setLeadershipTier(tier: number): void {
    setLeadershipTier(this.ctx.state, tier);
  }

  /** Dev/test shortcut: a unit's service counters (wins, days, line count, lapse) for the promotion conditions. */
  setUnitService(unitId: number | string, service: Partial<MockService>): boolean {
    const unit = this.ctx.state.units.find((u) => String(u.id) === String(unitId));
    if (!unit) return false;
    setUnitService(unit, service);
    return true;
  }

  /** Dev/test shortcut: the running auto training makes `hits` more dummy hits (or stops when the stamina is out). */
  tickAutoTraining(hits: number): void {
    tickAutoTraining(this.ctx, hits);
  }

  /** Dev/test shortcut: one visible step of a discovered skill's mastery bar. */
  trainSkill(id: string): boolean {
    return trainSkill(this.ctx.state, id);
  }

  /** Dev/test shortcut: a weapon family gains a proficiency level (may make a class selectable). */
  trainWeapon(type: Parameters<typeof trainWeapon>[1]): boolean {
    return trainWeapon(this.ctx.state, type);
  }

  /** Dev/test shortcut: loot dropped with a full bag (`loot_pending`). */
  dropLoot(item: string, count: number): void {
    grantItem(this.ctx.state, item, count, 'battle');
  }

  /** Dev/test shortcut: a quest item into the key pouch (`item_gained`, source quest). */
  grantKeyItem(item: string, count = 1): void {
    grantKeyItem(this.ctx.state, item, count);
  }

  /** Dev/test shortcut: the quest ends; its key items go (`key_item_removed`) and it leaves the list. */
  endQuest(questId: string): void {
    const s = this.ctx.state;
    s.p2.quests = s.p2.quests.filter((q) => q.quest_id !== questId);
    expireKeyItems(s, questId);
  }

  /** Dev/test shortcut: the server marks a special action (`special_action_offered`, no `state_version` bump). */
  offerSpecialAction(action: SpecialAction): void {
    offerSpecial(this.ctx.state, action);
  }

  /** Dev/test shortcut: the server opens a class offer (`class_offer_available`, no time limit). */
  offerClass(
    classId: string,
    source: ClassOffer['source'] = 'realization',
    text = '전직이 가능합니다.',
  ): string {
    return offerClass(this.ctx.state, classId, source, text).offer_id;
  }

  /** Dev/test shortcut: the server takes an offer back (`class_offer_withdrawn`). */
  withdrawClassOffer(offerId: string): boolean {
    return withdrawOffer(this.ctx.state, offerId);
  }

  /** Dev/test shortcut: another player invites this character (`party_invite_received`, 60 s). */
  receivePartyInvite(fromName: string): boolean {
    this.settle();
    return receiveInvite(this.ctx.state, this.now(), fromName);
  }

  /** Dev/test shortcut: the invited player accepts (joins) or declines this character's invite. */
  answerPartyInvite(name: string, accepts: boolean): boolean {
    this.settle();
    return answerInvite(this.ctx.state, name, accepts);
  }

  /** Dev/test shortcut: a party member answers the joint move's ready check. */
  answerPartyMove(name: string, ready: boolean): boolean {
    this.settle();
    return answerMove(this.ctx, name, ready);
  }

  /** Dev/test shortcut: a party led by this character with the first `others` mock players (joint battle preview). */
  seedParty(others: number): boolean {
    return seedPartyBook(this.ctx.state, others);
  }

  /** Dev/test shortcut: a party member's connection drops or returns. */
  setPartyMemberOnline(name: string, online: boolean): boolean {
    return setMemberOnline(this.ctx.state, name, online);
  }

  /** Dev/test shortcut: one step of the server's automatic discovery (hint → bearing → trace → reached). */
  advanceDiscovery(): boolean {
    return advanceDiscovery(this.ctx.state);
  }

  /** `GET allocation_preview`: read-only, the world is unchanged. */
  allocationPreview(): AllocationPreview {
    return allocationPreview(this.ctx);
  }

  /** `GET path_preview`: read-only, the world is unchanged. */
  previewPath(
    target: MapPoint | undefined,
    mode?: MoveMode,
  ): { status: number; body: PathPreviewResponse } {
    settleArrival(this.ctx);
    return previewPath(this.ctx, target, mode);
  }

  snapshot(): WorldSnapshot {
    this.settle();
    const s = this.ctx.state;
    refreshJobs(s);
    const players = [...playersView(s), ...strangersView(this.ctx)];
    const specials = [...activeSpecials(s), ...trainingSpecials(s)];
    const weaponId = s.character.equipment?.weapon;
    const weapon = MOCK_ITEMS.find((i) => i.id === weaponId)?.weapon_type ?? null;
    const catalog = {
      items: structuredClone(MOCK_ITEMS),
      unit_skills: structuredClone(MOCK_UNIT_SKILLS),
      unit_traits: structuredClone(MOCK_UNIT_TRAITS),
      skills: structuredClone(s.p2.discoveredSkills.map((d) => skillForWeapon(d, weapon))),
    };
    return {
      seq: s.seq,
      state_version: s.version,
      clock: {
        game_time_seconds: this.ctx.gameSeconds(),
        time_scale: TIME_SCALE,
        server_time_ms: this.now(),
      },
      map: MOCK_MAP,
      character: {
        ...structuredClone({ ...s.character, training: undefined }),
        ...(s.character.equipment ? { effective_stats: effectiveStats(s.character) } : {}),
        attributes: attributesView(s.character, effectiveStats(s.character)),
        ...(s.character.passives ? { passives: passivesView(s.character) } : {}),
        ...(s.character.stamina
          ? {
              stamina: {
                current: Math.round(s.character.stamina.current),
                max: s.character.stamina.max,
              },
            }
          : {}),
      },
      army: {
        units: s.units.map((u) =>
          structuredClone({
            ...u,
            battle_ready: battleReady(u),
            ...(u.kind.type === 'captured_monster' ? { can_feed: canFeed(s, u) } : {}),
          }),
        ),
        slots_cap: s.slotLimit,
        ...(s.leadershipTier !== undefined ? { leadership_tier: s.leadershipTier } : {}),
        ...(upkeepPreview(s) ? { upkeep_preview: upkeepPreview(s) } : {}),
      },
      pending_tamed: { units: structuredClone(s.pending) },
      tactic: s.tactic,
      formation: formationView(s),
      movement: withProgress(s, this.ctx.gameSeconds()),
      encounter: s.encounter,
      ...(s.rest ? { rest: { ...s.rest } } : {}),
      ...(s.pausedMove ? { paused_move: { ...s.pausedMove } } : {}),
      available_actions: availableActions(s),
      world: structuredClone(s.world),
      nearby: nearbyAt(this.ctx),
      catalog,
      pending_loot: structuredClone(s.p2.pendingLoot),
      codex_rev: mockCodexRev({ catalog }),
      dungeon: s.p2.dungeon ? structuredClone(s.p2.dungeon) : null,
      dungeon_entrances: entrances(this.ctx),
      shop: atShop(this.ctx) ? structuredClone(MOCK_SHOP) : null,
      ...(atTavern(this.ctx) ? { tavern: tavernView(s) } : {}),
      ...(npcsHere(this.ctx).length > 0 ? { npcs_here: npcsHere(this.ctx) } : {}),
      ...(this.ai.mode !== 'off' || this.ai.degraded ? { ai: { ...this.ai } } : {}),
      ...(partyView(s) ? { party: partyView(s) } : {}),
      ...(players.length > 0 ? { players } : {}),
      ...(s.party.received.length > 0 ? { party_invites: receivedView(s) } : {}),
      ...(s.p2.quests.length > 0 ? { quests: structuredClone(s.p2.quests) } : {}),
      ...(s.p2.offers.length > 0 ? { class_offers: structuredClone(s.p2.offers) } : {}),
      ...(s.discovery.hint ? { exploration: { hint: { ...s.discovery.hint } } } : {}),
      ...(specials.length > 0 ? { special_actions: structuredClone(specials) } : {}),
    };
  }

  submit(req: ActionRequest): MockResponse {
    const s = this.ctx.state;
    const fingerprint = JSON.stringify([
      req.action_id,
      req.target_id ?? null,
      req.replace_target_id ?? null,
      req.target ?? null,
      req.mode ?? null,
      req.kind ?? null,
      req.amount ?? null,
      req.continue_after_battle ?? null,
      req.slot ?? null,
      req.count ?? null,
      req.choice ?? null,
      req.filter ?? null,
      req.formation ?? null,
      req.choice_id ?? null,
      req.ready ?? null,
      req.expected_state_version,
    ]);
    const replay = s.idempotency.check(req.idempotency_key, fingerprint);
    if (replay) {
      return (
        replay.response ??
        reject(s, 'IDEMPOTENCY_KEY_CONFLICT', '같은 멱등 키로 다른 요청을 보냈습니다.')
      );
    }

    this.settle();
    const response = this.execute(req);
    if (response.status !== 409) s.idempotency.remember(req.idempotency_key, fingerprint, response);
    return response;
  }

  /** The rest and the arrival are brought up to date before every read or action. */
  private settle(): void {
    settleArrival(this.ctx);
    settleRest(this.ctx);
    settleParty(this.ctx, this.now());
  }

  /** A move that started ends the rest and replaces a stopped move; `continue_after_battle` is kept for it. */
  private moving(req: ActionRequest, res: MockResponse): MockResponse {
    const s = this.ctx.state;
    if (res.status !== 200) return res;
    endRest(this.ctx, 'moved');
    s.pausedMove = null;
    s.continueAfterBattle = req.continue_after_battle !== false;
    return res;
  }

  private execute(req: ActionRequest): MockResponse {
    const s = this.ctx.state;
    // Auto training toggles are idempotent and never stale (design/34 C).
    const versionFree = req.action_id === 'start_training' || req.action_id === 'stop_training';
    if (!versionFree && req.expected_state_version !== s.version) {
      return reject(
        s,
        'STALE_STATE_VERSION',
        '상태 버전이 달라졌습니다. 최신 상태를 다시 받으세요.',
      );
    }
    if (!ACTION_IDS.includes(req.action_id)) {
      return reject(s, 'INVALID_ACTION', `알 수 없는 행동: ${String(req.action_id)}`);
    }
    switch (req.action_id) {
      case 'move_to_location':
        return this.moving(req, startMove(this.ctx, req.target_id, req.mode));
      case 'move_to_point':
        return this.moving(req, startPointMove(this.ctx, req.target, req.mode));
      case 'resume_move':
        return this.moving(req, resumeMove(this.ctx));
      case 'set_move_mode':
        return setMoveMode(this.ctx, req.mode);
      case 'cancel_move':
        return cancelMove(this.ctx);
      case 'enlist_unit':
        return enlistUnit(this.ctx, req.target_id);
      case 'release_unit':
        return releaseUnit(this.ctx, req.target_id);
      case 'replace_unit':
        return replaceUnit(this.ctx, req.target_id, req.replace_target_id);
      case 'feed_unit':
        return feedUnit(this.ctx, req.target_id);
      case 'set_formation':
        return setFormation(this.ctx, req.formation);
      case 'allocate_stat':
        return allocateStat(this.ctx, req.target_id, req.amount);
      case 'allocate_unit_stat':
        return allocateUnitStat(this.ctx, req.target_id, req.choice_id);
      case 'promote_unit':
        return promoteUnit(this.ctx, req.target_id);
      case 'train_dummy':
        return trainDummy(this.ctx);
      case 'start_training':
        return startTraining(this.ctx);
      case 'stop_training':
        return stopTraining(this.ctx);
      case 'set_tactic':
        return setTactic(this.ctx, req.target_id);
      case 'rest':
        return rest(this.ctx);
      case 'approach_nearby':
        return approachNearby(this.ctx, req.target_id, req.mode);
      case 'join_skirmish':
        return joinSkirmish(this.ctx, req.target_id);
      case 'contribute_event':
        return contributeEvent(this.ctx, req.target_id, req.amount);
      case 'equip_item':
        return equipItem(this.ctx, req.target_id, req.slot);
      case 'unequip_item':
        return unequipItem(this.ctx, req.slot);
      case 'use_item':
        return consumeItem(this.ctx, req.target_id);
      case 'discard_item':
        return discardItem(this.ctx, req.target_id, req.count);
      case 'claim_loot':
        return claimLoot(this.ctx, req.target_id);
      case 'choose_starting_weapon':
        return chooseStartingWeapon(this.ctx, req.target_id);
      case 'choose_class':
        return chooseClass(this.ctx, req.target_id, false);
      case 'advance_class':
        return chooseClass(this.ctx, req.target_id, true);
      case 'enter_dungeon':
        return enterDungeon(this.ctx, req.target_id);
      case 'choose_room':
        return chooseRoom(this.ctx, req.target_id);
      case 'resolve_trap':
        return resolveTrap(this.ctx, req.choice);
      case 'use_rest_room':
        return restInRoom(this.ctx);
      case 'leave_dungeon':
        return leaveDungeon(this.ctx);
      case 'buy_item':
        return buyItem(this.ctx, req.target_id, req.count);
      case 'sell_item':
        return sellItem(this.ctx, req.target_id, req.count);
      case 'sell_bulk':
        return sellBulk(this.ctx, req.filter);
      case 'recruit_mercenary':
        return recruitMercenary(this.ctx, req.target_id);
      case 'dismiss_unit':
        return dismissUnit(this.ctx, req.target_id);
      case 'talk_npc':
        return talkNpc(this.ctx, req.target_id);
      case 'dialogue_choose':
        return dialogueChoose(this.ctx, req.target_id, req.choice_id);
      case 'dialogue_end':
        return dialogueEnd(this.ctx, req.target_id);
      case 'party_create':
        return createPartyAction(this.ctx);
      case 'party_invite':
        return inviteToParty(this.ctx, this.now(), req.target_id);
      case 'party_accept':
        return acceptInvite(this.ctx, this.now(), req.target_id);
      case 'party_decline':
        return declineInvite(this.ctx, this.now(), req.target_id);
      case 'party_leave':
        return leaveParty(this.ctx);
      case 'party_kick':
        return kick(this.ctx, req.target_id);
      case 'party_disband':
        return disbandParty(this.ctx);
      case 'party_transfer':
        return transfer(this.ctx, req.target_id);
      case 'party_propose_move':
        return proposeMove(this.ctx, this.now(), req.target, req.mode);
      case 'party_ready':
        return readyForMove(this.ctx, req.target_id, req.ready);
      case 'party_split':
        return splitOff(this.ctx, req.target_id);
      case 'investigate_sign':
        return investigate(this.ctx, req.target_id);
    }
  }
}
