import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import type { Vec2 } from '@/domain/battle';
import type { BattleFieldView, UnitMarker } from './fieldView';
import { UnitGlyph } from './UnitGlyph';
import { HitFx } from './HitFx';
import { CritFx } from './CritFx';
import { findUnitSheet, integerZoom } from '@/domain/battle';
import type { AssetManifest } from '@/domain/assets';
import { useAssetManifest } from '@/ui/hooks/assetsContext';
import { layoutLabels } from './labelLayout';

import { pointToMap } from './pointToMap';

const PAD = 1;
/** Smallest label size on screen; on a phone the field is scaled down, so map-unit text is enlarged. */
const MIN_LABEL_PX = 11;
const BASE_LABEL_UNITS = 0.75;
/** Smallest unit body radius on screen: the 48×32 field is shrunk on a phone, so glyphs are enlarged. */
const MIN_BODY_PX = 7;
const BODY_UNITS = 0.65;
/** A 32×32 sprite frame should be about this many battlefield cells (map units) tall (the figure inside is ~60% of it), in whole zoom steps. */
const FRAME_UNITS = 4;
const FRAME_ART_PX = 32;
/** Never below 2× for a few units: on a phone (about 7 px per unit) a 1× sprite is a speck. */
const MIN_ZOOM = 2;
/** From this many units on, 2× sprites on a small field pile up (a 2× frame is a quarter of a phone field): allow 1×. */
const CROWD = 7;
/** Half the width of a sprite's figure in art pixels, and the HP bar's extent above the sprite top / around the glyph, for keeping units inside the field. */
const FIGURE_HALF_ART_PX = 12;

/** The painted background of the server's `setting.terrain`, or null (no field, unknown key, no manifest): plain field. */
function backgroundOf(manifest: AssetManifest | null | undefined, terrain: string | undefined) {
  return terrain && manifest?.battlefields && Object.hasOwn(manifest.battlefields, terrain)
    ? manifest.battlefields[terrain]!
    : null;
}

/**
 * Display-only shift that keeps a unit's drawing (sprite + HP bar above it, or glyph) inside the field:
 * a unit near an edge would otherwise stick out over the border. The server position is untouched.
 */
function insideField(
  u: UnitMarker,
  width: number,
  height: number,
  {
    glyphScale,
    sprite,
    unitsPerArtPx,
  }: { glyphScale: number; sprite: boolean; unitsPerArtPx: number },
): Vec2 {
  if (u.defeated) return [0, 0];
  const barUp = 0.85 * glyphScale;
  const up = (sprite ? 28 * unitsPerArtPx : 1.1 * glyphScale) + barUp;
  const half = Math.max(
    sprite ? FIGURE_HALF_ART_PX * unitsPerArtPx : 0.9 * glyphScale,
    1.1 * glyphScale,
  );
  const [x, y] = u.pos;
  const dx = Math.max(0, half - x) - Math.max(0, x + half - width);
  const dy = Math.max(0, up - y);
  return [dx, Math.min(dy, Math.max(0, height - y - 1))];
}

/** Rendered pixels per map unit (the SVG keeps its aspect ratio); 0 until measured. */
function usePxPerUnit(width: number, height: number) {
  const ref = useRef<SVGSVGElement>(null);
  const [px, setPx] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setPx(Math.min(r.width / (width + PAD * 2), r.height / (height + PAD * 2)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, height]);
  return { ref, px };
}

/** SVG renderer of a `BattleFieldView`: map rectangle, flee zone, units, tame feedback. */
interface Props {
  view: BattleFieldView;
  className?: string;
  /** Where the player ordered a manual move (shown until arrival or "자동"). */
  moveTarget?: Vec2 | null;
  /** A tap/click on the field, in map units. Omit to make the field read-only. */
  onMoveTo?: (to: Vec2) => void;
}

export function BattleField({ view, className, moveTarget, onMoveTo }: Props) {
  const { width, height, fleeZoneWidth: z } = view;
  const { ref, px } = usePxPerUnit(width, height);
  const [hover, setHover] = useState<number | null>(null);
  const manifest = useAssetManifest();
  const background = backgroundOf(manifest, view.terrain);
  // A background that fails to load falls back to the plain field (remembered per file, so a retry is a reload).
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  const showBackground = background && !broken.has(background.src) ? background : null;
  const artPx = manifest?.artPxPerUnit ?? 16;
  // Whole screen pixels per art pixel (crisp, square pixels), as map units per art pixel.
  const crowded = view.units.length >= CROWD;
  const zoom = Math.max(crowded ? 1 : MIN_ZOOM, integerZoom(px, FRAME_ART_PX / FRAME_UNITS));
  const unitsPerArtPx = zoom / (px > 0 ? px : artPx);
  const fontSize = px > 0 ? Math.max(BASE_LABEL_UNITS, MIN_LABEL_PX / px) : BASE_LABEL_UNITS;
  const glyphScale = px > 0 ? Math.max(1, MIN_BODY_PX / (BODY_UNITS * px)) : 1;
  const hasSprites =
    !!manifest && view.units.some((u) => findUnitSheet(manifest, u.appearance, u.isPlayer));
  const spriteTopUnits = 28 * unitsPerArtPx;
  const labels = useMemo(
    () =>
      layoutLabels(
        view.units.map((u) => ({
          id: u.id,
          x: u.pos[0],
          y: u.pos[1],
          text: `${u.level !== undefined ? `Lv${u.level} ` : ''}${u.label}`,
          rank: u.isPlayer ? 0 : u.side === 'allied' ? 1 : 2,
        })),
        {
          fontSize,
          scale: glyphScale,
          bounds: { width, height },
          spriteTop: hasSprites ? spriteTopUnits : 0,
        },
      ),
    [view.units, fontSize, glyphScale, width, height, hasSprites, spriteTopUnits],
  );
  const nudges = useMemo(
    () =>
      new Map(
        view.units.map((u) => [
          u.id,
          insideField(u, width, height, {
            glyphScale,
            sprite: hasSprites && !!findUnitSheet(manifest, u.appearance, u.isPlayer),
            unitsPerArtPx,
          }),
        ]),
      ),
    [view.units, width, height, glyphScale, hasSprites, unitsPerArtPx, manifest],
  );
  const onClick = (e: MouseEvent<SVGSVGElement>) => {
    if (!onMoveTo) return;
    const to = pointToMap(e.currentTarget.getBoundingClientRect(), view, PAD, e.clientX, e.clientY);
    if (to) onMoveTo(to);
  };
  return (
    <svg
      ref={ref}
      role="img"
      aria-label={`전투 필드 ${width}×${height}. 유닛 ${view.units.length}`}
      viewBox={`${-PAD} ${-PAD} ${width + PAD * 2} ${height + PAD * 2}`}
      preserveAspectRatio="xMidYMid meet"
      onClick={onClick}
      className={`block h-full w-full touch-manipulation ${onMoveTo ? 'cursor-crosshair' : ''} ${className ?? ''}`}
    >
      <rect width={width} height={height} className="fill-neutral-900" />
      {showBackground && (
        <image
          data-testid="battle-background"
          data-terrain={view.terrain}
          href={`/assets/${showBackground.src}`}
          width={width}
          height={height}
          preserveAspectRatio="none"
          style={{ imageRendering: 'pixelated' }}
          pointerEvents="none"
          onError={() => setBroken((s) => new Set(s).add(showBackground.src))}
        />
      )}
      <rect
        width={width}
        height={height}
        fill="none"
        className="stroke-neutral-500"
        strokeWidth={0.08}
      />
      {/* Flee zone: the band along the edge, hatched outline so it is not colour-only. */}
      <path
        data-testid="flee-zone"
        fillRule="evenodd"
        d={`M0 0H${width}V${height}H0Z M${z} ${z}V${height - z}H${width - z}V${z}Z`}
        className="fill-amber-400/15"
      />
      <rect
        x={z}
        y={z}
        width={width - z * 2}
        height={height - z * 2}
        fill="none"
        strokeWidth={0.07}
        strokeDasharray="0.4 0.3"
        className="stroke-amber-300/70"
      />
      <text
        x={width / 2}
        y={z * 0.7}
        textAnchor="middle"
        fontSize={0.7}
        className="fill-amber-200/80"
      >
        도주 구역
      </text>
      {moveTarget && (
        <g data-testid="move-target" transform={`translate(${moveTarget[0]} ${moveTarget[1]})`}>
          <circle r={0.7} fill="none" strokeWidth={0.12} className="stroke-sky-300" />
          <path d="M-0.4 0H0.4M0 -0.4V0.4" strokeWidth={0.12} className="stroke-sky-300" />
        </g>
      )}
      {view.units.map((u) => (
        <UnitGlyph
          key={u.id}
          unit={u}
          nudge={nudges.get(u.id)}
          onHover={setHover}
          sprite={(() => {
            const sheet = findUnitSheet(manifest, u.appearance, u.isPlayer);
            return sheet ? { sheet, unitsPerArtPx } : null;
          })()}
          label={{
            dy: labels.get(u.id)?.dy ?? 0,
            dx: labels.get(u.id)?.dx ?? 0,
            scale: glyphScale,
            fontSize,
            visible: !labels.get(u.id)?.hidden || hover === u.id,
          }}
        />
      ))}
      {view.effects.map((e) => {
        const sheet = manifest?.fx?.[e.id];
        if (!sheet) return null;
        const at = view.units.find((u) => u.id === e.target)?.pos ?? e.pos;
        return <HitFx key={e.key} effect={e} sheet={sheet} at={at} unitsPerArtPx={unitsPerArtPx} />;
      })}
      {view.crits.map((c) => (
        <CritFx key={c.key} pop={c} at={view.units.find((u) => u.id === c.target)?.pos ?? c.pos} />
      ))}
      {view.flash && (
        <text
          role="presentation"
          x={view.flash.pos[0]}
          y={view.flash.pos[1] - 2.4}
          textAnchor="middle"
          fontSize={1}
          fontWeight="bold"
          paintOrder="stroke"
          stroke="#0a0a0a"
          strokeWidth={0.22}
          className={view.flash.success ? 'fill-emerald-300' : 'fill-rose-300'}
        >
          {view.flash.success ? '✔ ' : '✘ '}
          {view.flash.text}
        </text>
      )}
    </svg>
  );
}
