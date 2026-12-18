import { reasonText } from './battle/candidates';
import { codexDetails, codexSummary } from './codexView';
import { unusableReason } from './skillView';
import type { SkillDef } from './skills';
import { weaponNeededText } from './labels';

const strike: SkillDef = {
  id: 'power_strike',
  name: '강타',
  kind: 'active',
  usable: false,
  requires_weapon: 'sword',
};

describe('weapon technique usability', () => {
  it('names the missing weapon family, with the right particle', () => {
    expect(weaponNeededText('bow')).toBe('활이 필요해요');
    expect(weaponNeededText('staff')).toBe('지팡이가 필요해요');
    expect(weaponNeededText(undefined)).toBe('맞는 무기가 필요해요');
    expect(weaponNeededText('constructor')).toBe('맞는 무기가 필요해요');
  });

  it('is off only when the server sent usable:false; spells and held weapons stay on', () => {
    expect(unusableReason(strike)).toBe('검이 필요해요');
    expect(unusableReason({ ...strike, usable: undefined })).toBeNull();
    expect(unusableReason({ id: 'fireball', name: '화염구', kind: 'active' })).toBeNull();
  });

  it('maps SKILL_WEAPON_REQUIRED to the same message', () => {
    expect(reasonText('SKILL_WEAPON_REQUIRED', 'bow')).toBe('활이 필요해요');
    expect(reasonText('SKILL_WEAPON_REQUIRED')).toBe('맞는 무기가 필요해요');
    expect(reasonText('ON_COOLDOWN')).toBe('재사용 대기 중');
  });

  it('shows the reason in the codex summary and detail', () => {
    const entry = {
      id: strike.id,
      name: strike.name,
      discovered_rev: 1,
      table: 'skill',
      def: strike,
    } as const;
    expect(codexSummary(entry)).toBe('액티브 · 검이 필요해요');
    expect(codexDetails(entry)).toContain('지금은 쓸 수 없다 · 검이 필요해요');
  });
});
