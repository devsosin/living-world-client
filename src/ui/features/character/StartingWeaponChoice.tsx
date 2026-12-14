import { useState } from 'react';
import { itemById } from '@/domain/bagView';
import { weaponBlurb, weaponTypeLabel } from '@/domain/labels';
import type { StartingWeaponOption } from '@/domain/items';
import type { Catalog } from '@/domain/items';
import { ItemIcon } from '@/ui/common/ItemIcon';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';

/** Four weapon cards; the choice is once only and does not decide a class (D-029 correction). */
export function StartingWeaponChoice() {
  const { data } = useSnapshot();
  const { submit, pending, rejection } = useGuardedSubmit();
  const [picked, setPicked] = useState<string | null>(null);
  const options: StartingWeaponOption[] | undefined = data?.character.starting_weapon_options;
  if (
    !data ||
    data.character.starting_weapon_chosen !== false ||
    !options?.length ||
    !data.available_actions.includes('choose_starting_weapon')
  ) {
    return null;
  }
  const catalog: Catalog | undefined = data.catalog;
  const veteran = data.character.level > 1;
  const pickedName = itemById(catalog, picked)?.name ?? '';

  return (
    <section
      aria-label="시작 무기 선택"
      className="flex flex-col gap-2 rounded border border-amber-300 bg-neutral-800 p-3"
    >
      <h2 className="font-semibold">시작 무기를 고르세요</h2>
      <p className="text-sm text-neutral-300">
        한 번만 고를 수 있다. 이후 무기는 자유롭게 바꿀 수 있다.
        {veteran && ' 지금까지의 레벨·장비·스킬은 그대로 유지된다.'}
      </p>
      <ul className="grid grid-cols-2 gap-2">
        {options.map((o) => {
          const def = itemById(catalog, o.item);
          return (
            <li key={o.item}>
              <button
                type="button"
                aria-pressed={picked === o.item}
                onClick={() => setPicked(o.item)}
                className={`flex min-h-11 w-full flex-col items-start gap-1 rounded border p-2 text-left ${picked === o.item ? 'border-amber-300 bg-neutral-700' : 'border-neutral-600'}`}
              >
                <span className="flex items-center gap-1 font-semibold">
                  <ItemIcon def={def} />
                  {def?.name ?? '알 수 없는 무기'}
                </span>
                <span className="text-xs text-neutral-400">
                  {weaponTypeLabel(o.weapon_type)} 계열
                </span>
                <span className="text-xs">{weaponBlurb(o.weapon_type)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        disabled={!picked || pending}
        onClick={() => picked && submit({ action_id: 'choose_starting_weapon', target_id: picked })}
        className="min-h-11 rounded border border-amber-300 px-3 font-semibold disabled:opacity-50"
      >
        {picked ? `${pickedName}(으)로 시작` : '무기를 고르세요'}
      </button>
      {rejection && (
        <p role="alert" className="text-sm text-red-300">
          {rejection}
        </p>
      )}
    </section>
  );
}
