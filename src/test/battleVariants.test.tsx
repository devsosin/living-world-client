import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  battleNames,
  damagePops,
  hitEffects,
  MAX_POPS,
  type BattleEnd,
  type BattleFrame,
  type BattleStartInfo,
} from '@/domain/battle';
import { createWrapper } from '@/test/queryWrapper';
import { isNotable } from '@/domain/variant';
import started from '@/infrastructure/mocks/battle/fixtures/battle_started_with_variants_event.json';
import endedVariant from '@/infrastructure/mocks/battle/fixtures/battle_ended_with_variant_event.json';
import critFrame from '@/infrastructure/mocks/battle/fixtures/battle_frame_critical.json';
import nearbyView from '@/infrastructure/mocks/nearby/fixtures/nearby_view.json';
import { MOCK_UNIT_TRAITS } from '@/infrastructure/mocks/phase2/variants';
import { decodeBattleEnd, decodeFrame } from '@/infrastructure/realtime/decodeBattle';
import { BattleResult } from '@/ui/features/battle/BattleResult';
import { BattleField } from '@/ui/features/battle/BattleField';
import { buildBattleView } from '@/ui/features/battle/fieldView';
import { describeFrame } from '@/ui/features/battle/logLines';
import { VariantLegend } from '@/ui/features/battle/VariantLegend';
import { NearbyItem } from '@/ui/features/surroundings/NearbyItem';
import type { NearbyEntry } from '@/domain/nearby';

const start = started.payload as unknown as BattleStartInfo;
const frame = decodeFrame(critFrame) as BattleFrame;
const end = decodeBattleEnd(endedVariant.payload) as BattleEnd;
const names = battleNames(start);

describe('battle start: variants (CLT-75)', () => {
  it('names notable units by title; an ordinary enemy keeps its species name', () => {
    expect(names.get(22)).toBe('외눈 늑대');
    expect(names.get(1000002)).toBe('척후대장 오크 정찰병');
    expect(names.get(1000001)).toBe('오크 정찰병');
  });

  it('the legend lists only notable units, with side, rarity word and trait text; no deviations', async () => {
    render(<VariantLegend start={start} names={names} traitDefs={MOCK_UNIT_TRAITS} />);
    await userEvent.click(screen.getByText(/특이한 개체 2/));
    const rows = within(screen.getByRole('list', { name: '특이한 개체' })).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('아군');
    expect(rows[0]).toHaveTextContent('특이');
    expect(rows[1]).toHaveTextContent('전설');
    expect(rows[1]).toHaveTextContent('처치하면 골드를 60% 더 준다.');
    expect(document.body).not.toHaveTextContent('편차');
  });

  it('draws nothing for a battle of ordinary individuals', () => {
    const plain = { ...start, units: start.units.map((u) => ({ ...u, variant: undefined })) };
    const { container } = render(<VariantLegend start={plain} names={names} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('the field marks a notable unit with a ring, a mark before its name and a description', () => {
    const view = buildBattleView(
      start,
      null,
      {
        ...frame,
        units: [
          { id: 22, pos: [10, 8], hp: 41, mp: 0, cd: [], state: 'idle' },
          { id: 1000001, pos: [14, 8], hp: 64, mp: 0, cd: [], state: 'idle' },
          { id: 1000002, pos: [20, 8], hp: 86, mp: 0, cd: [], state: 'idle' },
        ],
      },
      1,
      [],
      names,
    );
    render(
      <svg>
        <BattleFieldHost view={view} />
      </svg>,
    );
    const legend = view.units.find((u) => u.id === 1000002)!;
    expect(legend.description).toContain('특이한 개체 ★ 전설 척후대장 오크 정찰병');
    expect(view.units.find((u) => u.id === 1000001)!.variant).toBeUndefined();
    expect(screen.getAllByTestId('rarity-ring')).toHaveLength(2);
  });
});

function BattleFieldHost({ view }: { view: ReturnType<typeof buildBattleView> }) {
  return <BattleField view={view} moveTarget={null} />;
}

describe('floating combat text', () => {
  it('the log no longer carries a line per hit', () => {
    expect(describeFrame(start, frame, names)).toEqual([]);
  });

  it('every attack pops one text: damage, crit word, or miss; and it expires', () => {
    const pops = damagePops([], frame, frame.tick, 200);
    expect(pops.map((p) => [p.kind, p.text])).toEqual([
      ['crit', '치명타 -27'],
      ['miss', '빗나감'],
    ]);
    expect(damagePops([], frame, frame.tick + 10, 200)).toEqual([]);
  });

  it('a confirmed heal floats a green 힐 text and plays fx_heal; the log stays quiet', () => {
    const healed = {
      ...frame,
      events: [{ type: 'healed', unit: 22, target: 1000001, amount: 3, target_hp: 40 }],
    } as BattleFrame;
    expect(damagePops([], healed, healed.tick, 200).map((p) => [p.kind, p.text])).toEqual([
      ['heal', '힐 +3'],
    ]);
    expect(hitEffects([], healed, healed.tick, 200).map((e) => e.id)).toEqual(['fx_heal']);
    expect(describeFrame(start, healed, names)).toEqual([]);
  });

  it('a plain hit prints just the damage and never more than the cap at once', () => {
    const hit = (damage: number) =>
      ({
        type: 'attacked',
        attacker: 22,
        target: 1000001,
        hit: true,
        damage,
        target_hp: 50,
      }) as const;
    const many = { ...frame, events: Array.from({ length: 100 }, (_, i) => hit(i)) };
    const pops = damagePops([], many, many.tick, 200);
    expect(pops).toHaveLength(MAX_POPS);
    expect(pops.at(-1)).toMatchObject({ kind: 'hit', text: '-99' });
  });

  it('the field draws the floating text', () => {
    const view = buildBattleView(start, null, frame, 1, [], names, { history: [], tickMs: 200 });
    render(
      <svg>
        <BattleFieldHost view={view} />
      </svg>,
    );
    const fx = screen.getAllByTestId('damage-fx');
    expect(fx.map((n) => n.textContent)).toEqual(['치명타 -27', '빗나감']);
    expect(fx[0]).toHaveAttribute('data-kind', 'crit');
  });
});

describe('result of a capture', () => {
  const renderEnd = (e: BattleEnd) =>
    render(
      <BattleResult
        end={e}
        onDismiss={() => {}}
        catalog={{ items: [], skills: [], unit_traits: MOCK_UNIT_TRAITS }}
      />,
      { wrapper: createWrapper().Wrapper },
    );

  it('announces a notable capture with rarity, title and traits', () => {
    renderEnd(end);
    const tamed = screen.getByRole('region', { name: '포획한 몬스터' });
    expect(within(tamed).getByRole('status')).toHaveTextContent('특이한 개체를 포획했다!');
    expect(tamed).toHaveTextContent('특이');
    expect(tamed).toHaveTextContent('날쌘 늑대');
    expect(tamed).toHaveTextContent('이동 속도가 10% 빠르다.');
  });

  it('rolls alone make an ordinary capture: no notice', () => {
    renderEnd({
      ...end,
      tamed: end.tamed.map((t) => ({ ...t, variant: { stat_rolls: { attack: 2 } } })),
    });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('a response without variant shows no notice', () => {
    renderEnd({ ...end, tamed: end.tamed.map((t) => ({ ...t, variant: undefined })) });
    expect(screen.queryByText(/특이한 개체를 포획/)).not.toBeInTheDocument();
  });
});

describe('nearby hint', () => {
  const entries = nearbyView.entries as unknown as NearbyEntry[];
  const near = entries[0]!;

  it('only a near monster group the server marked shows the hint', () => {
    expect(isNotable(near)).toBe(true);
    expect(isNotable({ ...near, notable: undefined })).toBe(false);
    expect(isNotable({ ...near, tier: 'far' })).toBe(false);
    expect(isNotable({ ...near, kind: 'traveller' })).toBe(false);
  });

  it('item shows the chip and names it in the accessible label', () => {
    render(
      <ul>
        <NearbyItem entry={near} onOpen={() => {}} />
      </ul>,
    );
    expect(screen.getByText('특이한 개체')).toBeInTheDocument();
    expect(screen.getByRole('button')).toHaveAccessibleName(/특이한 개체/);
  });

  it('an entry without notable is unchanged', () => {
    render(
      <ul>
        <NearbyItem entry={{ ...near, notable: undefined }} onOpen={() => {}} />
      </ul>,
    );
    expect(screen.queryByText('특이한 개체')).not.toBeInTheDocument();
  });
});

describe('skill damage floats (#283)', () => {
  it('a skill with damage floats its number over the target', () => {
    const f = {
      battle_id: 1,
      tick: 9,
      units: [{ id: 1000001, pos: [5, 5], hp: 10, mp: 0, cd: [], state: 'idle' }],
      events: [
        { type: 'skill_used', unit: 1, skill: 'fireball', target: 1000001, damage: 21 },
        { type: 'skill_used', unit: 1, skill: 'guard' },
      ],
    } as unknown as BattleFrame;
    expect(damagePops([], f, f.tick, 200).map((p) => [p.kind, p.text])).toEqual([['skill', '-21']]);
    expect(describeFrame(start, f, names)).toEqual([]);
  });
});
