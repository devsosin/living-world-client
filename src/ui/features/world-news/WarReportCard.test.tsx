import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { War } from '@/domain/warView';
import type { Faction } from '@/domain/world';
import { WarReportCard } from './WarReportCard';

const faction = (id: string, name: string): Faction => ({
  id,
  name,
  food: 0,
  troops: 0,
  diplomacy: {},
});

const side = (faction: string, troops: number) => ({ faction, troops, morale: 80, losses: 0 });

function warWith(sides: ReturnType<typeof side>[]): War {
  const latest = {
    seq: 1,
    text: '',
    event_id: 'w1',
    phase: 1,
    region_id: 'r1',
    sides,
    front: 0.5,
    status: 'ongoing',
  } as unknown as War['latest'];
  return { eventId: 'w1', phases: [latest], latest, ended: false };
}

afterEach(() => vi.restoreAllMocks());

describe('WarReportCard', () => {
  it('renders both sides without a duplicate-key warning when the same faction is on both sides', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <ul>
        <WarReportCard
          war={warWith([side('redfang_orcs', 10), side('redfang_orcs', 7)])}
          title="내전"
          factions={[faction('redfang_orcs', '붉은송곳니')]}
          regionName={(id) => id}
        />
      </ul>,
    );
    expect(screen.getByLabelText('양측 전황').children).toHaveLength(2);
    const dup = error.mock.calls.filter((c) => String(c[0]).includes('same key'));
    expect(dup).toEqual([]);
  });
});
