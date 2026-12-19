import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import type { Vec2 } from '@/domain/battle';
import type { BattleFieldView, UnitMarker } from './fieldView';
import { UnitGlyph } from './UnitGlyph';
import { HitFx } from './HitFx';
import { DamageFx } from './DamageFx';
import { SkillBubbleFx } from './SkillBubbleFx';
import { findUnitSheet, findWeaponSheet } from '@/domain/battle';
import { useAssetManifest } from '@/ui/hooks/assetsContext';
import { layoutLabels } from './labelLayout';
import { insideFieldAt } from './fieldFit';
import { PAD, backgroundOf, fieldScale } from './fieldMetrics';
import { pointToMap } from './pointToMap';

function insideField(
  u: UnitMarker,
  width: number,
  height: number,
  opts: { glyphScale: number; sprite: boolean; unitsPerArtPx: number },
): Vec2 {
  return insideFieldAt(u.pos, u.defeated, width, height, opts);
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
  // Touch has no hover: a tapped unit stays selected (its ring and 사거리 stay) until it is tapped again.
  const [selected, setSelected] = useState<number | null>(null);
  const toggleSelected = useCallback(
    (id: number) => setSelected((cur) => (cur === id ? null : id)),
    [],
  );
  const manifest = useAssetManifest();
  const background = backgroundOf(manifest, view.terrain);
  // A background that fails to load falls back to the plain field (remembered per file, so a retry is a reload).
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  const showBackground = background && !broken.has(background.src) ? background : null;
  const artPx = manifest?.artPxPerUnit ?? 16;
  const { unitsPerArtPx, fontSize, glyphScale } = fieldScale(px, view.units.length, artPx);
  const hasSprites =
    !!manifest &&
    view.units.some((u) => findUnitSheet(manifest, u.appearance, u.isPlayer || u.partner));
  const spriteTopUnits = 28 * unitsPerArtPx;
  const labels = useMemo(
    () =>
      layoutLabels(
        view.units.map((u) => ({
          id: u.id,
          x: u.pos[0],
          y: u.pos[1],
          text: `${u.level !== undefined ? `Lv${u.level} ` : ''}${u.label}`,
          rank: u.isPlayer || u.partner ? 0 : u.side === 'allied' ? 1 : 2,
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
            sprite: hasSprites && !!findUnitSheet(manifest, u.appearance, u.isPlayer || u.partner),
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
      {view.units
        .filter((u) => !u.defeated && (u.isPlayer || u.id === hover || u.id === selected))
        .map((u) => (
          <circle
            key={`range-${u.id}`}
            data-testid={`attack-range-${u.id}`}
            cx={u.pos[0] + (nudges.get(u.id)?.[0] ?? 0)}
            cy={u.pos[1] + (nudges.get(u.id)?.[1] ?? 0)}
            r={u.attackRange}
            strokeWidth={0.08}
            strokeDasharray="0.35 0.3"
            pointerEvents="none"
            className={
              u.side === 'allied'
                ? 'fill-sky-300/5 stroke-sky-300/40'
                : 'fill-rose-300/5 stroke-rose-300/40'
            }
          />
        ))}
      {view.units
        .filter((u) => u.id === selected && !u.defeated)
        .map((u) => (
          <text
            key={`range-detail-${u.id}`}
            data-testid="range-detail"
            x={u.pos[0] + (nudges.get(u.id)?.[0] ?? 0)}
            y={Math.max(
              fontSize * 1.2,
              u.pos[1] + (nudges.get(u.id)?.[1] ?? 0) - u.attackRange - 0.4,
            )}
            textAnchor="middle"
            fontSize={fontSize}
            pointerEvents="none"
            paintOrder="stroke"
            stroke="#0a0a0a"
            strokeWidth={fontSize * 0.24}
            className={u.side === 'allied' ? 'fill-sky-200' : 'fill-rose-200'}
          >
            {u.label} · 사거리 {u.attackRange}
          </text>
        ))}
      {view.units.map((u) => (
        <UnitGlyph
          key={u.id}
          unit={u}
          nudge={nudges.get(u.id)}
          onHover={setHover}
          onSelect={toggleSelected}
          sprite={(() => {
            const sheet = findUnitSheet(manifest, u.appearance, u.isPlayer || u.partner);
            return sheet
              ? { sheet, weapon: findWeaponSheet(manifest, u.appearance), unitsPerArtPx }
              : null;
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
      {view.pops.map((c) => (
        <DamageFx
          key={c.key}
          pop={c}
          at={view.units.find((u) => u.id === c.target)?.pos ?? c.pos}
        />
      ))}
      {view.skills.map((b) => (
        <SkillBubbleFx
          key={b.key}
          bubble={b}
          at={view.units.find((u) => u.id === b.unit)?.pos ?? b.pos}
        />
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
