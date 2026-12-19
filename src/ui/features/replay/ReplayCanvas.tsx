import { useEffect, useRef } from 'react';
import type { ReplayPlayer } from '@/domain/battle';
import { playerUnitOf } from '@/domain/battle';
import type { EntityId } from '@/domain/types';
import { useAssetManifest } from '@/ui/hooks/assetsContext';
import { useSkillLabel } from '@/ui/hooks/skillLabelContext';
import { CrowdPainter } from '@/ui/features/battle/canvas/CrowdPainter';
import { LOD_UNITS } from '@/ui/features/battle/fieldMetrics';

/**
 * The replay's canvas: the same `CrowdPainter` as a live big fight, fed by a `ReplayPlayer`
 * instead of the battle store. One rAF loop advances the player by real time and paints at its
 * virtual clock; `onProgress` is called when the whole tick or the play state changes (not per frame).
 */
export function ReplayCanvas({
  player,
  onProgress,
  me,
  names,
}: {
  player: ReplayPlayer;
  onProgress: () => void;
  /** Joint battle: the viewing character and the units' display names, to tell the members apart. */
  me?: EntityId;
  names?: ReadonlyMap<EntityId, string>;
}) {
  const manifest = useAssetManifest();
  const skillLabel = useSkillLabel();
  const label = useRef(skillLabel);
  useEffect(() => {
    label.current = skillLabel;
  });
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const painter = useRef<CrowdPainter | null>(null);
  const progress = useRef(onProgress);
  useEffect(() => {
    progress.current = onProgress;
  });
  const { start } = player.replay;
  const mineId = playerUnitOf(start, me)?.id;

  useEffect(() => {
    const el = canvas.current;
    const holder = box.current;
    if (!el || !holder) return;
    const p = new CrowdPainter({
      canvas: el,
      start,
      timeline: player.timeline,
      manifest: null,
      me,
    });
    painter.current = p;
    const fit = () => {
      const r = holder.getBoundingClientRect();
      const dpr = start.units.length >= LOD_UNITS ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      p.resize(Math.max(1, r.width), Math.max(1, r.height), dpr);
    };
    fit();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit);
    ro?.observe(holder);
    let id = 0;
    let last = performance.now();
    let shownTick = -1;
    let wasPlaying = player.playing;
    const loop = (now: number) => {
      id = requestAnimationFrame(loop);
      const dt = Math.min(250, now - last);
      last = now;
      player.advance(dt);
      p.setTimeline(player.timeline);
      p.playerLabel = (mineId !== undefined && names?.get(mineId)) || '나';
      if (names) p.partnerLabels = names;
      p.skillLabel = label.current;
      p.draw(player.timeMs);
      const tick = Math.floor(player.tick);
      if (tick !== shownTick || player.playing !== wasPlaying) {
        shownTick = tick;
        wasPlaying = player.playing;
        progress.current();
      }
    };
    id = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(id);
      ro?.disconnect();
      painter.current = null;
    };
  }, [player, start, me, names, mineId]);

  useEffect(() => {
    painter.current?.setManifest(manifest ?? null);
  }, [manifest]);

  return (
    <div ref={box} className="relative h-full w-full">
      <canvas
        ref={canvas}
        role="img"
        aria-label={`다시 보기 전투 필드 ${start.map.width}×${start.map.height}. 유닛 ${start.units.length}`}
        data-testid="replay-canvas"
        className="absolute inset-0 h-full w-full"
      />
    </div>
  );
}
