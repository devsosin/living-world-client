import { baseStatLabel } from '@/domain/labels';
import {
  PASSIVE_MAX_LEVEL,
  passiveLabel,
  passiveProgressText,
  passiveRatio,
  trainingBlock,
  trainingCapText,
  trainingPercent,
  trainingRatio,
} from '@/domain/trainingView';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';

function Bar({ label, ratio, text }: { label: string; ratio: number; text: string }) {
  const pct = Math.round(ratio * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-valuetext={text}
      className="h-2 w-full overflow-hidden rounded bg-neutral-800"
    >
      <div className="h-full bg-amber-400" style={{ width: `${pct}%` }} />
    </div>
  );
}

/**
 * 수련 (design/33): activity fills one bar per stat; a full bar is +1 the server grants (the
 * client never raises it). Shows the bar toward the next +1, the level cap and today's turns
 * left, and the dummy hit (`train_dummy`) while the server offers it.
 */
export function TrainingPanel() {
  const { data } = useSnapshot();
  const { submit, pending, rejection } = useGuardedSubmit();
  const training = data?.character.training ?? [];
  if (!data || training.length === 0) return null;
  const offered = data.available_actions.includes('train_dummy');
  const stamina = data.character.stamina;
  return (
    <section aria-label="수련" className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">수련</h3>
      <p className="text-xs text-neutral-400">
        훈련장이 있는 정착지에서 허수아비를 치거나 싸우고 걸으면 막대가 차고, 가득 차면 스탯이 +1
        오른다.
      </p>
      <ul aria-label="수련 진행" className="flex flex-col gap-2">
        {training.map((t) => {
          const block = trainingBlock(t);
          return (
            <li key={t.stat} className="flex flex-col gap-1">
              <p className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-semibold">{baseStatLabel(t.stat)}</span>
                <span className="text-xs text-neutral-300 tabular-nums">
                  +1 까지 {trainingPercent(t)}%
                </span>
              </p>
              <Bar
                label={`${baseStatLabel(t.stat)} 수련`}
                ratio={trainingRatio(t)}
                text={`+1 까지 ${trainingPercent(t)}%`}
              />
              <p className="text-xs break-words text-neutral-400">{trainingCapText(t)}</p>
              {block && <p className="text-xs break-words text-amber-200">{block}</p>}
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        disabled={!offered || pending}
        onClick={() => submit({ action_id: 'train_dummy' })}
        className="min-h-11 rounded border border-amber-300/70 px-3 font-semibold hover:bg-neutral-800 disabled:border-neutral-700 disabled:text-neutral-500"
      >
        {pending ? '서버 확인을 기다리는 중…' : '허수아비 치기 (스태미나 2)'}
      </button>
      {!offered && (
        <p className="text-xs text-neutral-400">
          훈련장이 있는 정착지에 가만히 서 있고, 전투 중이 아닐 때만 할 수 있다. 활은 쓸 수 없다.
          {stamina && stamina.current < 2 ? ' 스태미나도 모자란다.' : ''}
        </p>
      )}
      {rejection && (
        <p role="alert" className="text-sm text-red-300">
          {rejection}
        </p>
      )}
    </section>
  );
}

/** 단련 (design/33): passive tiers 1..5 that activity raises; the numbers are the server's counters. */
export function PassivePanel() {
  const { data } = useSnapshot();
  const passives = data?.character.passives ?? [];
  if (passives.length === 0) return null;
  return (
    <section aria-label="단련" className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">단련</h3>
      <ul aria-label="단련 단계" className="flex flex-col gap-2">
        {passives.map((p) => (
          <li key={p.id} className="flex flex-col gap-1">
            <p className="flex items-baseline justify-between gap-2 text-sm">
              <span>{passiveLabel(p)}</span>
              <span className="text-xs text-neutral-300 tabular-nums">
                {p.level}/{PASSIVE_MAX_LEVEL}단계
              </span>
            </p>
            <Bar
              label={`${passiveLabel(p)} 단련`}
              ratio={passiveRatio(p)}
              text={passiveProgressText(p)}
            />
            <p className="text-xs text-neutral-400 tabular-nums">{passiveProgressText(p)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
