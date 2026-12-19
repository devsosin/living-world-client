import type { AssetManifest, SpriteSheet } from '@/domain/assets';
import {
  attackRangeOf,
  BattleFocus,
  EFFECT_WINDOW_MS,
  MAX_CROWD_POPS,
  MAX_SKILL_BUBBLES,
  partnerUnits,
  playerUnitOf,
  SKILL_BUBBLE_MS,
  pickTop,
  skillLabeler,
  type SkillLabel,
  fleeZoneWidth,
  STATE_CODE,
  findUnitSheet,
  findWeaponSheet,
  fxFrame,
  tameFx,
  type FxId,
  type HitRec,
  pickCell,
  pickOverlayCell,
  type SpriteCell,
  sheetSize,
  stateOfCode,
  type BattleStartInfo,
  type CrowdTimeline,
  type Vec2,
} from '@/domain/battle';
import type { EntityId } from '@/domain/types';
import { variantView, type VariantRarity } from '@/domain/variant';
import { insideFieldAt } from '../fieldFit';
import type { TameFlash } from '../fieldView';
import { BODY_UNITS, LOD_UNITS, PAD, backgroundOf, fieldScale } from '../fieldMetrics';

/**
 * Canvas drawing of a big battle (the SVG `BattleField` stays for small ones). It looks like the
 * SVG field: painted background, flee zone, unit sprites (or the circle/triangle glyph), HP bars,
 * rings, hit sparks, critical numbers. It reads a `CrowdTimeline` and draws from numbers; React is
 * not involved per frame. With many units it simplifies (LOD): bars only for the wounded, no
 * names except the player's, a cap on sparks.
 */

const R = BODY_UNITS;
/** HP bar size in map units (scaled by the glyph scale like the SVG one). */
const BAR_W = 2.2;
const BAR_H = 0.3;
/** Above this many units the HP bar is drawn only for wounded units, without its frame. */
const FULL_BARS_MAX = 150;
/** Newest hit sparks and critical numbers drawn at most. */
const MAX_SPARKS = 150;
/** Newest floating damage/crit/miss texts drawn at most (a 1000 v 1000 fight reports hundreds a tick). */
const MAX_POPS = 24;
const SKY = '#bae6fd';
/** Where the spark's centre sits above the unit position, in art pixels (about mid-body). */
const SPARK_LIFT_ART_PX = 12;

const RARITY_COLOR: Record<VariantRarity, string> = {
  uncommon: '#7dd3fc',
  rare: '#f0abfc',
  legendary: '#fcd34d',
};
const AMBER = '#fcd34d';
const TEAL = '#5eead4';
const POP_STYLE = {
  hit: { size: 0.8, bold: true, color: '#fda4af' },
  crit: { size: 1, bold: true, color: AMBER },
  miss: { size: 0.7, bold: false, color: '#d4d4d4' },
  heal: { size: 0.8, bold: true, color: '#6ee7b7' },
  skill: { size: 0.9, bold: true, color: '#7dd3fc' },
} as const;

interface Slot {
  sheet: SpriteSheet | null;
  /** Weapon overlay on the same grid as `sheet`. */
  weapon: SpriteSheet | null;
  /** The sheet is drawn the other way round (hostile units face left). */
  flip: boolean;
  hostile: boolean;
  player: boolean;
  /** Another member's player unit in a joint battle: its own ring, name always drawn. */
  partner: boolean;
  maxHp: number;
  rarity: VariantRarity | null;
}

export interface PainterOptions {
  canvas: HTMLCanvasElement;
  start: BattleStartInfo;
  timeline: CrowdTimeline;
  manifest: AssetManifest | null;
  /** The viewing character (joint battle): their unit is "the player", the other members' get a partner ring and name. */
  me?: EntityId | null;
}

export class CrowdPainter {
  /** Where the player ordered a manual move, in map units. */
  moveTarget: Vec2 | null = null;
  /** Text above the field for a tame attempt (set by the caller from confirmed attempts). */
  flash: TameFlash | null = null;
  /** Display names by slot; only the player's is drawn. */
  playerLabel = '나';
  /** Names of the other members' units, by unit id; set by the owner. */
  partnerLabels: ReadonlyMap<EntityId, string> = new Map();
  /** Names for skill bubbles (the snapshot catalog's); set by the owning component. */
  skillLabel: SkillLabel = skillLabeler();

  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly start: BattleStartInfo;
  private tl: CrowdTimeline;
  private manifest: AssetManifest | null;
  private readonly slots: Slot[];
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly flipped = new Map<string, HTMLCanvasElement>();
  private layer: HTMLCanvasElement | null = null;
  private layerKey = '';
  private cssW = 0;
  private cssH = 0;
  private dpr = 1;
  private px = 0;
  private ox = 0;
  private oy = 0;
  private scale: ReturnType<typeof fieldScale>;
  /** Who gets a bubble or a number when the fight is too big to show everything. */
  private readonly focus: BattleFocus;
  private readonly playerSlot: number;
  private readonly mineId: EntityId | undefined;
  private readonly partnerIds: ReadonlySet<EntityId>;

  constructor({ canvas, start, timeline, manifest, me }: PainterOptions) {
    this.mineId = playerUnitOf(start, me)?.id;
    this.partnerIds = new Set(partnerUnits(start, me).map((u) => u.id));
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.start = start;
    this.focus = new BattleFocus(start, me);
    this.playerSlot = start.units.findIndex((u) => u.id === this.mineId);
    this.tl = timeline;
    this.manifest = manifest;
    this.scale = fieldScale(0, start.units.length, manifest?.artPxPerUnit ?? 16, this.maxZoom());
    this.slots = this.buildSlots();
  }

  /** Draw from another timeline (a replay seek builds a new one). */
  setTimeline(timeline: CrowdTimeline) {
    this.tl = timeline;
  }

  setManifest(manifest: AssetManifest | null) {
    this.manifest = manifest;
    const slots = this.buildSlots();
    this.slots.length = 0;
    this.slots.push(...slots);
    this.layerKey = '';
    this.scale = fieldScale(
      this.px,
      this.start.units.length,
      manifest?.artPxPerUnit ?? 16,
      this.maxZoom(),
    );
  }

  private maxZoom(): number {
    return this.start.units.length >= LOD_UNITS ? 1 : Infinity;
  }

  private buildSlots(): Slot[] {
    return this.start.units.map((u) => {
      const sheet = findUnitSheet(this.manifest, u.appearance, u.is_player);
      const view = variantView(u.variant ?? undefined);
      return {
        sheet,
        weapon: sheet ? findWeaponSheet(this.manifest, u.appearance) : null,
        flip: !!sheet && (u.side === 'hostile' ? 'left' : 'right') !== sheet.facing,
        hostile: u.side === 'hostile',
        player: u.id === this.mineId,
        partner: this.partnerIds.has(u.id),
        maxHp: u.max_hp,
        rarity: view?.notable ? (view.rarity ?? null) : null,
      };
    });
  }

  /** Match the canvas to its box (CSS px) and the device pixel ratio. */
  resize(cssW: number, cssH: number, dpr: number) {
    this.cssW = cssW;
    this.cssH = cssH;
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(cssW * dpr));
    this.canvas.height = Math.max(1, Math.round(cssH * dpr));
    const { width, height } = this.start.map;
    this.px = Math.min(cssW / (width + PAD * 2), cssH / (height + PAD * 2));
    this.ox = (cssW - (width + PAD * 2) * this.px) / 2 + PAD * this.px;
    this.oy = (cssH - (height + PAD * 2) * this.px) / 2 + PAD * this.px;
    this.scale = fieldScale(
      this.px,
      this.start.units.length,
      this.manifest?.artPxPerUnit ?? 16,
      this.maxZoom(),
    );
    this.layerKey = '';
  }

  private image(src: string): HTMLImageElement | null {
    let img = this.images.get(src);
    if (!img) {
      img = new Image();
      img.onload = () => {
        if (src.includes('battlefields')) this.layerKey = '';
      };
      img.src = `/assets/${src}`;
      this.images.set(src, img);
    }
    return img.complete && img.naturalWidth > 0 ? img : null;
  }

  /** One cell of a sheet anchored on (X, Y); mirrored when the unit faces the other way. */
  private drawCell(
    ctx: CanvasRenderingContext2D,
    sheet: SpriteSheet,
    img: HTMLImageElement,
    cell: SpriteCell,
    flip: boolean,
    X: number,
    Y: number,
    zoom: number,
  ): void {
    const [fw, fh] = sheet.frame;
    const [ax, ay] = sheet.anchor;
    if (flip) {
      const [sw] = sheetSize(sheet);
      ctx.drawImage(
        this.mirrored(sheet.src, img),
        sw - (cell.col + 1) * fw,
        cell.row * fh,
        fw,
        fh,
        X - (fw - ax) * zoom,
        Y - ay * zoom,
        fw * zoom,
        fh * zoom,
      );
    } else {
      ctx.drawImage(
        img,
        cell.col * fw,
        cell.row * fh,
        fw,
        fh,
        X - ax * zoom,
        Y - ay * zoom,
        fw * zoom,
        fh * zoom,
      );
    }
  }

  /** A sheet drawn mirrored, made once. */
  private mirrored(src: string, img: HTMLImageElement): HTMLCanvasElement {
    let c = this.flipped.get(src);
    if (!c) {
      c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const g = c.getContext('2d')!;
      g.translate(c.width, 0);
      g.scale(-1, 1);
      g.drawImage(img, 0, 0);
      this.flipped.set(src, c);
    }
    return c;
  }

  /** Background, border and flee zone: static between resizes, so they are blitted from a cached layer. */
  private fieldLayer(): HTMLCanvasElement {
    const bg = backgroundOf(this.manifest, this.start.setting?.terrain);
    const bgImg = bg ? this.image(bg.src) : null;
    const key = `${this.cssW}x${this.cssH}@${this.dpr}:${bgImg ? 'bg' : 'plain'}`;
    if (this.layer && this.layerKey === key) return this.layer;
    const layer = this.layer ?? document.createElement('canvas');
    layer.width = this.canvas.width;
    layer.height = this.canvas.height;
    const g = layer.getContext('2d')!;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = '#0a0a0a';
    g.fillRect(0, 0, this.cssW, this.cssH);
    const { width, height } = this.start.map;
    const { px, ox, oy } = this;
    g.fillStyle = '#171717';
    g.fillRect(ox, oy, width * px, height * px);
    if (bgImg) {
      g.imageSmoothingEnabled = false;
      g.drawImage(bgImg, ox, oy, width * px, height * px);
    }
    g.strokeStyle = '#737373';
    g.lineWidth = 0.08 * px;
    g.strokeRect(ox, oy, width * px, height * px);
    // Flee zone: the band along the edge, dashed outline so it is not colour-only.
    const z = fleeZoneWidth(this.start);
    g.fillStyle = 'rgba(251,191,36,0.15)';
    g.beginPath();
    g.rect(ox, oy, width * px, height * px);
    g.rect(ox + z * px, oy + z * px, (width - 2 * z) * px, (height - 2 * z) * px);
    g.fill('evenodd');
    g.strokeStyle = 'rgba(252,211,77,0.7)';
    g.lineWidth = 0.07 * px;
    g.setLineDash([0.4 * px, 0.3 * px]);
    g.strokeRect(ox + z * px, oy + z * px, (width - 2 * z) * px, (height - 2 * z) * px);
    g.setLineDash([]);
    g.fillStyle = 'rgba(253,230,138,0.8)';
    g.font = `${0.7 * px}px sans-serif`;
    g.textAlign = 'center';
    g.fillText('도주 구역', ox + (width / 2) * px, oy + z * 0.7 * px);
    this.layer = layer;
    this.layerKey = key;
    return layer;
  }

  /** Draw the field at local time `now`. Does nothing before the first frame or without a 2D context. */
  draw(now: number) {
    const { ctx } = this;
    if (!ctx || this.px <= 0 || !this.tl.sample(now)) return;
    const tl = this.tl;
    const cur = tl.cur!;
    const { px, ox, oy, scale } = this;
    const n = this.slots.length;
    const { width, height } = this.start.map;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.fieldLayer(), 0, 0);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const bars = n <= FULL_BARS_MAX ? 'full' : 'wounded';
    const s = px * scale.glyphScale; // one map unit of a glyph-scaled part, in CSS px
    const nudge = {
      glyphScale: scale.glyphScale,
      unitsPerArtPx: scale.unitsPerArtPx,
      sprite: true,
    };
    const noSprite = { ...nudge, sprite: false };
    const zoom = scale.zoom;
    this.rangeRing(cur);
    // Pass 0: the fallen; 1: the living; 2: the player (never hidden).
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < n; i++) {
        if (!cur.present[i]) continue;
        const slot = this.slots[i]!;
        const dead = cur.state[i] === STATE_CODE.defeated || cur.hp[i]! <= 0;
        if ((slot.player || slot.partner ? 2 : dead ? 0 : 1) !== pass) continue;
        const fleeing = !dead && cur.state[i] === STATE_CODE.fleeing;
        const alpha = dead ? 0.4 : fleeing ? 0.75 : 1;
        if (ctx.globalAlpha !== alpha) ctx.globalAlpha = alpha;
        const casting = cur.state[i] === STATE_CODE.casting;
        const img = slot.sheet ? this.image(slot.sheet.src) : null;
        const sheet = img ? slot.sheet : null;
        const mapPos: Vec2 = [tl.x[i]!, tl.y[i]!];
        const [dx, dy] = insideFieldAt(mapPos, dead, width, height, sheet ? nudge : noSprite);
        const X = ox + (mapPos[0] + dx) * px;
        const Y = oy + (mapPos[1] + dy) * px;
        if (X < -64 || Y < -64 || X > this.cssW + 64 || Y > this.cssH + 64) continue;
        let top = 1.7 * R * s;
        if (sheet && img) {
          const anim = {
            state: stateOfCode(cur.state[i]!),
            sinceMs: tl.sinceMs(i),
            ...(tl.hitSinceMs(i) === undefined ? {} : { hitSinceMs: tl.hitSinceMs(i)! }),
          };
          const cell = pickCell(sheet, anim);
          if (cell) {
            this.drawCell(ctx, sheet, img, cell, slot.flip, X, Y, zoom);
            const wImg = slot.weapon ? this.image(slot.weapon.src) : null;
            const wCell = slot.weapon && wImg ? pickOverlayCell(slot.weapon, anim) : null;
            if (slot.weapon && wImg && wCell) {
              this.drawCell(ctx, slot.weapon, wImg, wCell, slot.flip, X, Y, zoom);
            }
          }
          top = sheet.anchor[1] * zoom;
        } else {
          this.glyph(X, Y, s, slot.hostile, casting, dead);
        }
        this.rings(X, Y, s, slot, casting, fleeing);
        if (!dead) this.bar(X, Y - top - 0.55 * s, s, cur.hp[i]! / (slot.maxHp || 1), bars);
        if (slot.player) this.label(X, Y - top - 0.9 * s, this.playerLabel);
        else if (slot.partner)
          this.label(
            X,
            Y - top - 0.9 * s,
            this.partnerLabels.get(this.start.units[i]!.id) ?? '동료',
            TEAL,
          );
      }
    }
    ctx.globalAlpha = 1;
    this.effects(zoom);
    this.overlays();
  }

  /** The player's attack range under the units (the SVG field's ring), centred on its true map position. */
  private rangeRing(cur: NonNullable<CrowdTimeline['cur']>) {
    const i = this.playerSlot;
    const ctx = this.ctx;
    if (!ctx || i < 0 || !cur.present[i] || cur.hp[i]! <= 0) return;
    const range = attackRangeOf(this.start.units[i]!);
    const x = this.ox + this.tl.x[i]! * this.px;
    const y = this.oy + this.tl.y[i]! * this.px;
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(x, y, range * this.px, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(125, 211, 252, 0.05)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.4)';
    ctx.lineWidth = 0.08 * this.px;
    ctx.setLineDash([0.35 * this.px, 0.3 * this.px]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private glyph(
    X: number,
    Y: number,
    s: number,
    hostile: boolean,
    casting: boolean,
    dead: boolean,
  ) {
    const ctx = this.ctx!;
    ctx.fillStyle = hostile ? '#f43f5e' : '#38bdf8';
    ctx.strokeStyle = casting ? AMBER : '#0a0a0a';
    ctx.lineWidth = 0.15 * s;
    ctx.beginPath();
    if (!hostile) ctx.arc(X, Y, R * s, 0, Math.PI * 2);
    else {
      const d = R * 1.25 * s;
      ctx.moveTo(X, Y - d);
      ctx.lineTo(X + d, Y + d * 0.8);
      ctx.lineTo(X - d, Y + d * 0.8);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    if (dead) {
      ctx.fillStyle = '#fff';
      ctx.font = `${0.9 * s}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('✕', X, Y + 0.25 * s);
    }
  }

  private rings(X: number, Y: number, s: number, slot: Slot, casting: boolean, fleeing: boolean) {
    if (!slot.player && !slot.partner && !slot.rarity && !casting && !fleeing) return;
    const ctx = this.ctx!;
    const ring = (r: number, color: string, w: number, dash?: number[]) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = w * s;
      ctx.setLineDash(dash ? dash.map((d) => d * s) : []);
      ctx.beginPath();
      ctx.arc(X, Y, r * R * s, 0, Math.PI * 2);
      ctx.stroke();
    };
    if (slot.player) ring(1.7, AMBER, 0.12);
    if (slot.partner) ring(1.7, TEAL, 0.12);
    if (slot.rarity) ring(1.45, RARITY_COLOR[slot.rarity], 0.14);
    if (casting) ring(1.35, AMBER, 0.12, [0.3, 0.25]);
    if (fleeing) ring(1.35, '#fdba74', 0.12, [0.2, 0.2]);
    ctx.setLineDash([]);
  }

  private bar(X: number, Y: number, s: number, ratio: number, mode: 'full' | 'wounded') {
    const r = Math.min(1, Math.max(0, ratio));
    if (mode === 'wounded' && r >= 1) return;
    const ctx = this.ctx!;
    const w = BAR_W * s;
    const h = Math.max(1, BAR_H * s);
    ctx.fillStyle = '#262626';
    ctx.fillRect(X - w / 2, Y, w, h);
    ctx.fillStyle = r <= 0.3 ? '#fb7185' : '#34d399';
    ctx.fillRect(X - w / 2, Y, w * r, h);
    if (mode === 'full') {
      ctx.strokeStyle = '#d4d4d4';
      ctx.lineWidth = 0.05 * s;
      ctx.strokeRect(X - w / 2, Y, w, h);
    }
  }

  private text(text: string, x: number, y: number, size: number, color: string, bold = false) {
    const ctx = this.ctx!;
    ctx.font = `${bold ? 'bold ' : ''}${size}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.24;
    ctx.strokeStyle = '#0a0a0a';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }

  private label(X: number, Y: number, text: string, color = '#f5f5f5') {
    this.text(text, X, Y, this.scale.fontSize * this.px, color);
  }

  /** A one-shot effect over the unit of `rec`, while the unit is on the field. */
  private fxOver(id: FxId, rec: HitRec, zoom: number) {
    const tl = this.tl;
    if (!tl.cur?.present[rec.slot]) return;
    this.fxAt(
      id,
      tl.x[rec.slot]!,
      tl.y[rec.slot]!,
      (tl.renderTick - rec.startTick) * tl.tickMs,
      zoom,
    );
  }

  /** Frame of effect `id` `elapsedMs` after it started, centred above map point (x, y). */
  private fxAt(id: FxId, x: number, y: number, elapsedMs: number, zoom: number) {
    const fx = this.manifest?.fx?.[id];
    const img = fx ? this.image(fx.src) : null;
    if (!fx || !img) return;
    const f = fxFrame(fx, elapsedMs);
    if (f === null) return;
    const [fw, fh] = fx.frame;
    this.ctx!.drawImage(
      img,
      f * fw,
      0,
      fw,
      fh,
      this.ox + x * this.px - (fw / 2) * zoom,
      this.oy + y * this.px - (fh / 2 + SPARK_LIFT_ART_PX) * zoom,
      fw * zoom,
      fh * zoom,
    );
  }

  /** Hit sparks over their targets and floating critical numbers (newest only, in a big fight). */
  private effects(zoom: number) {
    const tl = this.tl;
    const ctx = this.ctx!;
    const { px, ox, oy } = this;
    // Hit sparks (`attacked` that hit), the heal glow (`healed`), skill effects and the tame verdict:
    // the same one-shot sheet drawing.
    for (const h of tl.hits.slice(-MAX_SPARKS)) this.fxOver('fx_hit', h, zoom);
    for (const h of tl.heals.slice(-MAX_SPARKS)) this.fxOver('fx_heal', h, zoom);
    for (const h of tl.skillFx.slice(-MAX_SPARKS)) this.fxOver(h.id, h, zoom);
    const flash = this.flash;
    if (flash) {
      const [x, y] = flash.pos;
      this.fxAt(tameFx(flash.success), x, y, (tl.renderTick - flash.startTick) * tl.tickMs, zoom);
    }
    const units = this.start.units;
    const pops = pickTop(
      tl.pops,
      (c) => this.focus.popRank(units[c.slot]!.id, c.kind),
      this.focus.crowd ? MAX_CROWD_POPS : MAX_POPS,
    );
    for (const c of pops) {
      if (!tl.cur?.present[c.slot]) continue;
      const k = Math.min(1, ((tl.renderTick - c.startTick) * tl.tickMs) / EFFECT_WINDOW_MS);
      const st = POP_STYLE[c.kind];
      ctx.globalAlpha = 1 - k * k;
      this.text(
        c.text,
        ox + (tl.x[c.slot]! + c.dx) * px,
        oy + (tl.y[c.slot]! - 1.6 - 1.6 * k) * px,
        st.size * px,
        st.color,
        st.bold,
      );
    }
    const me: Vec2 | undefined =
      this.playerSlot >= 0 ? [tl.x[this.playerSlot]!, tl.y[this.playerSlot]!] : undefined;
    const bubbles = pickTop(
      tl.skills,
      (b) => this.focus.bubbleRank(units[b.slot]!.id, [tl.x[b.slot]!, tl.y[b.slot]!], me),
      MAX_SKILL_BUBBLES,
    );
    for (const b of bubbles) {
      if (!tl.cur?.present[b.slot]) continue;
      const k = Math.min(1, ((tl.renderTick - b.startTick) * tl.tickMs) / SKILL_BUBBLE_MS);
      ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      const size = 0.9 * px;
      const name = this.skillLabel(b.skill);
      ctx.font = `bold ${size}px sans-serif`;
      const w = ctx.measureText(name).width + size;
      const X = ox + tl.x[b.slot]! * px;
      const Y = oy + (tl.y[b.slot]! - 2.9 - 0.8 * k) * px;
      ctx.fillStyle = '#171717';
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 0.1 * px;
      ctx.fillRect(X - w / 2, Y - size * 1.05, w, size * 1.5);
      ctx.strokeRect(X - w / 2, Y - size * 1.05, w, size * 1.5);
      ctx.fillStyle = SKY;
      ctx.textAlign = 'center';
      ctx.fillText(name, X, Y);
    }
    ctx.globalAlpha = 1;
  }

  private overlays() {
    const ctx = this.ctx!;
    const { px, ox, oy } = this;
    if (this.moveTarget) {
      const x = ox + this.moveTarget[0] * px;
      const y = oy + this.moveTarget[1] * px;
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 0.12 * px;
      ctx.beginPath();
      ctx.arc(x, y, 0.7 * px, 0, Math.PI * 2);
      ctx.moveTo(x - 0.4 * px, y);
      ctx.lineTo(x + 0.4 * px, y);
      ctx.moveTo(x, y - 0.4 * px);
      ctx.lineTo(x, y + 0.4 * px);
      ctx.stroke();
    }
    if (this.flash) {
      const f = this.flash;
      this.text(
        `${f.success ? '✔ ' : '✘ '}${f.text}`,
        ox + f.pos[0] * px,
        oy + (f.pos[1] - 2.4) * px,
        px,
        f.success ? '#6ee7b7' : '#fda4af',
        true,
      );
    }
  }
}
