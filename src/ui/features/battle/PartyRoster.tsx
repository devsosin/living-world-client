import { memo } from 'react';
import { ACTION_LABEL, type RosterMember } from '@/domain/battle';
import { Meter } from '@/ui/common/Meter';
import { useSkillLabel } from '@/ui/hooks/skillLabelContext';

/**
 * Joint battle: every player character's name, HP and what they are doing, from the newest server
 * frame (about 5 a second, never per display frame). My own row comes first with an amber frame and
 * the word "나"; the others carry the teal of their ring on the field. A phone shows two columns, so
 * four members take two short rows and stay out of the field's way.
 */
export const PartyRoster = memo(function PartyRoster({ members }: { members: RosterMember[] }) {
  const skillLabel = useSkillLabel();
  return (
    <ul aria-label="파티원 상태" className="grid grid-cols-2 gap-1 px-2 pb-1 lg:grid-cols-4">
      {members.map((m) => {
        const action = m.skill ? `${skillLabel(m.skill)} 사용` : ACTION_LABEL[m.state];
        return (
          <li
            key={m.unitId}
            data-testid={`roster-${m.unitId}`}
            aria-label={`${m.mine ? '나' : '동료'} ${m.name}: HP ${m.hp}/${m.maxHp}, ${action}${m.autopilot ? ', 자동 조종' : ''}`}
            className={`flex min-w-0 flex-col gap-0.5 rounded border px-1.5 py-1 text-xs ${
              m.mine ? 'border-amber-300 bg-neutral-800' : 'border-teal-700 bg-neutral-900'
            } ${m.out ? 'opacity-60' : ''}`}
          >
            <span className="flex items-baseline gap-1">
              {m.mine && (
                <span className="shrink-0 rounded bg-amber-300 px-1 font-semibold text-neutral-900">
                  나
                </span>
              )}
              <strong className="min-w-0 flex-1 truncate">{m.name}</strong>
              {m.autopilot && (
                <span
                  data-testid={`autopilot-${m.unitId}`}
                  className="shrink-0 rounded border border-teal-500 px-1 text-teal-200"
                >
                  자동
                </span>
              )}
              <span
                className={`shrink-0 ${m.out ? 'text-rose-300' : m.state === 'idle' ? 'text-neutral-400' : 'text-neutral-100'}`}
              >
                {action}
              </span>
            </span>
            <span className="flex items-center gap-1.5">
              <Meter
                layout="bar"
                label={`${m.name} HP`}
                value={m.hp}
                max={m.maxHp}
                barClass={m.hp / (m.maxHp || 1) <= 0.3 ? 'bg-rose-400' : 'bg-emerald-400'}
              />
              <span className="shrink-0 tabular-nums text-neutral-300">
                {m.hp}/{m.maxHp}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
});
