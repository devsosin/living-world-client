import { describe, expect, it } from 'vitest';
import type { LocationId } from '@/domain/types';
import { placeLabels } from './labelLayout';
import type { NodeMarker } from './mapView';

const node = (id: string, x: number, y: number, extra: Partial<NodeMarker> = {}): NodeMarker => ({
  id: id as LocationId,
  name: id,
  point: { x, y },
  shape: 'explore',
  danger: 1,
  current: false,
  selected: false,
  ...extra,
});

describe('placeLabels', () => {
  const crowded = [
    node('아르덴 성문', 30, 70, { shape: 'stronghold', current: true }),
    node('북쪽 숲', 30, 60),
    node('무너진 망루', 24, 53),
    node('회색 협곡', 32, 55),
    node('붉은엄니 야영지', 34, 52, { shape: 'contested' }),
  ];

  it('never draws two labels on top of each other', () => {
    const out = placeLabels(crowded, { x: 30, y: 70 }, 3.3, 1);
    expect(out.length).toBeLessThan(crowded.length);
    // x/y are text anchors; same anchor point twice would mean a stacked pair.
    const keys = out.map((l) => `${l.x.toFixed(1)},${l.y.toFixed(1)}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('always labels the current and selected nodes, first', () => {
    const ns = [...crowded.slice(0, 4), node('목적지', 33, 54, { selected: true })];
    const out = placeLabels(ns, null, 3.3, 1);
    const ids = out.map((l) => l.id as string);
    expect(ids).toContain('아르덴 성문');
    expect(ids).toContain('목적지');
  });

  it('reveals more labels as the map is zoomed in', () => {
    // 3x3 grid, 7 units apart: glyphs clear each other, labels collide until zoomed in.
    const row = Array.from({ length: 9 }, (_, i) =>
      node(`지역 이름 ${i}`, 30 + (i % 3) * 7, 50 + Math.floor(i / 3) * 7),
    );
    const far = placeLabels(row, null, 3.3, 1).length;
    const near = placeLabels(row, null, 3.3, 6).length;
    expect(far).toBeLessThan(row.length);
    expect(near).toBeGreaterThan(far);
  });

  it('keeps on-screen font size constant across zoom', () => {
    const [a] = placeLabels([node('a', 50, 50)], null, 3, 1);
    const [b] = placeLabels([node('a', 50, 50)], null, 3, 4);
    expect(a!.fontSize / b!.fontSize).toBeCloseTo(4);
  });
});
