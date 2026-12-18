import type { CodexEntry } from './codex';
import { itemKindLabel, rarityLabel, slotLabel, statLabel, weaponTypeLabel } from './labels';
import { unusableReason } from './skillView';
import type { Stats } from './stats';

const SKILL_KIND: Record<string, string> = {
  active: '액티브',
  passive: '패시브',
  exploration: '탐험',
  support: '지원',
};

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

/** Stat bonuses that are not zero, e.g. `공격 +2`. */
export function bonusText(bonus: Stats | undefined): string[] {
  return Object.entries(bonus ?? {})
    .filter(([, v]) => typeof v === 'number' && v !== 0)
    .map(([k, v]) => `${statLabel(k)} ${signed(v)}`);
}

/** One-line summary under the name in the list. */
export function codexSummary(e: CodexEntry): string {
  switch (e.table) {
    case 'species':
      return e.capturable ? '포획 가능' : '포획 불가';
    case 'item':
      return [itemKindLabel(e.def.kind), e.def.rarity ? rarityLabel(e.def.rarity) : null]
        .filter(Boolean)
        .join(' · ');
    case 'skill':
      return [
        SKILL_KIND[e.def.kind] ?? '기술',
        e.def.learned === false ? '아직 익히지 못함' : null,
        unusableReason(e.def),
      ]
        .filter(Boolean)
        .join(' · ');
    case 'class':
      return e.advanced ? '상위 직업' : '직업';
    case 'dungeon':
      return `권장 레벨 ${e.recommended_level}`;
  }
}

/** Detail lines shown when a row is opened. Only values the server sent; nothing computed here. */
export function codexDetails(e: CodexEntry): string[] {
  switch (e.table) {
    case 'item': {
      const d = e.def;
      const lines: string[] = [];
      if (d.slot) lines.push(`장비 칸 ${slotLabel(d.slot)}`);
      if (d.weapon_type) lines.push(`무기 ${weaponTypeLabel(d.weapon_type)}`);
      if (d.required_level) lines.push(`필요 레벨 ${d.required_level}`);
      const bonus = bonusText(d.bonus);
      if (bonus.length > 0) lines.push(bonus.join(', '));
      lines.push(`가치 ${d.value}`);
      return lines;
    }
    case 'skill': {
      const d = e.def;
      const lines: string[] = [];
      if (d.description) lines.push(d.description);
      if (d.learned === false) lines.push(d.hint ? `단서: ${d.hint}` : '아직 익히지 못했다.');
      const blocked = unusableReason(d);
      if (blocked) lines.push(`지금은 쓸 수 없다 · ${blocked}`);
      const reqs = Object.entries(d.requirements ?? {});
      if (reqs.length > 0) {
        lines.push(`요건 ${reqs.map(([k, v]) => `${statLabel(k)} ${v}`).join(', ')}`);
      }
      for (const m of d.mastery_effects ?? []) lines.push(`· ${m}`);
      return lines;
    }
    default:
      return [];
  }
}
