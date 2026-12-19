import { useEffect, useMemo, useRef, type MouseEvent } from 'react';
import { CrowdTimeline, playerUnitOf, type BattleStartInfo, type Vec2 } from '@/domain/battle';
import type { EntityId } from '@/domain/types';
import { battleStore } from '@/state/battleStore';
import { useAssetManifest } from '@/ui/hooks/assetsContext';
import { useSkillLabel } from '@/ui/hooks/skillLabelContext';
import { CrowdPainter } from './canvas/CrowdPainter';
import { LOD_UNITS, PAD } from './fieldMetrics';
import { tameFlash, unitLabels } from './fieldView';
import { pointToMap } from './pointToMap';

/**
 * Canvas version of the battle field for big fights. React renders this once; after that a
 * requestAnimationFrame loop reads new server frames from the battle store, feeds the typed-array
 * timeline and paints. No React state changes per frame or per unit.
 */
export function CanvasField({
  start,
  names,
  moveTarget,
  onMoveTo,
  className,
  me,
}: {
  start: BattleStartInfo;
  names: ReadonlyMap<EntityId, string>;
  /** The viewing character, to tell their unit from other members' in a joint battle. */
  me?: EntityId | null;
  moveTarget?: Vec2 | null;
  onMoveTo?: (to: Vec2) => void;
  className?: string;
}) {
  const manifest = useAssetManifest();
  const skillLabel = useSkillLabel();
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const painter = useRef<CrowdPainter | null>(null);
  const labels = useMemo(() => unitLabels(start, names), [start, names]);
  const playerId = playerUnitOf(start, me)?.id;
  const latest = useRef({ moveTarget, labels, playerId, skillLabel });
  useEffect(() => {
    latest.current = { moveTarget, labels, playerId, skillLabel };
  });

  useEffect(() => {
    const el = canvas.current;
    const holder = box.current;
    if (!el || !holder) return;
    const timeline = new CrowdTimeline(start);
    const p = new CrowdPainter({ canvas: el, start, timeline, manifest: null, me });
    painter.current = p;
    const fit = () => {
      const r = holder.getBoundingClientRect();
      // A crowd is painted at 1 canvas pixel per CSS pixel: 2-3x the pixels on a phone for a blob of tiny sprites is the main paint cost.
      const dpr = start.units.length >= LOD_UNITS ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      p.resize(Math.max(1, r.width), Math.max(1, r.height), dpr);
    };
    fit();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    ro?.observe(holder);
    let id = 0;
    const loop = () => {
      id = requestAnimationFrame(loop);
      const { frames, tameAttempts } = battleStore.getState();
      for (const f of frames) timeline.ingest(f.frame, f.at); // older ticks are ignored
      const {
        moveTarget: target,
        labels: names,
        playerId: mine,
        skillLabel: label,
      } = latest.current;
      p.skillLabel = label;
      p.moveTarget = target ?? null;
      p.playerLabel = (mine !== undefined && names.get(mine)) || '나';
      p.partnerLabels = names;
      const last = frames.at(-1);
      p.flash = last
        ? tameFlash(tameAttempts, frames.at(-2)?.frame ?? null, last.frame, names)
        : null;
      p.draw(performance.now());
    };
    id = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(id);
      ro?.disconnect();
      painter.current = null;
    };
  }, [start, me]);

  useEffect(() => {
    painter.current?.setManifest(manifest ?? null);
  }, [manifest]);

  const onClick = (e: MouseEvent<HTMLCanvasElement>) => {
    if (!onMoveTo) return;
    const to = pointToMap(
      e.currentTarget.getBoundingClientRect(),
      start.map,
      PAD,
      e.clientX,
      e.clientY,
    );
    if (to) onMoveTo(to);
  };

  return (
    <div ref={box} className={`relative h-full w-full ${className ?? ''}`}>
      <canvas
        ref={canvas}
        role="img"
        aria-label={`전투 필드 ${start.map.width}×${start.map.height}. 유닛 ${start.units.length}`}
        data-testid="battle-canvas"
        onClick={onClick}
        className={`absolute inset-0 h-full w-full touch-manipulation ${onMoveTo ? 'cursor-crosshair' : ''}`}
      />
    </div>
  );
}
