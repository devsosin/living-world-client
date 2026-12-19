import { MUTE_KIND_LABEL, muteSummary } from '@/domain/chatMute';
import { AtlasIcon } from '@/ui/common/AtlasIcon';
import { ConfirmToggle } from '@/ui/common/ConfirmToggle';
import { useAdminMutation, useAdminQuery } from '@/ui/hooks/useAdmin';
import { useState } from 'react';
import { useNow } from '@/ui/hooks/useNow';
import { AdminSection, Empty, LoadFailed } from './AdminSection';

/** Restrictions on record (also those whose period ran out, until lifted): who, what, why, 해제. */
export function ChatMutesSection() {
  const mutes = useAdminQuery(['chat', 'mutes'], (admin) => admin.getChatMutes(), 30_000);
  const lift = useAdminMutation((admin, id: number) => admin.liftChatMute(id));
  const [asking, setAsking] = useState<number | null>(null);
  const now = useNow(30_000);
  const rows = mutes.data ?? [];
  return (
    <AdminSection title="채팅 제한 중" hint="기간이 지난 것도 해제할 때까지 남는다.">
      {mutes.isError ? <LoadFailed /> : null}
      {mutes.isSuccess && rows.length === 0 ? <Empty>제한 중인 캐릭터가 없다.</Empty> : null}
      {rows.length > 0 ? (
        <ul aria-label="제한 목록" className="flex flex-col gap-1 text-sm">
          {rows.map((m) => (
            <li key={m.character_id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1">
                <AtlasIcon
                  group="ui"
                  name="icon_mute"
                  scale={0.5}
                  fallback={null}
                  className="mr-1"
                />
                #{m.character_id} · {MUTE_KIND_LABEL[m.kind]} · {muteSummary(m, now)} · {m.reason}
              </span>
              <ConfirmToggle
                label="해제"
                confirmLabel="해제 확인"
                asking={asking === m.character_id}
                disabled={lift.isPending}
                onAsk={() => setAsking(m.character_id)}
                onCancel={() => setAsking(null)}
                onConfirm={() => lift.mutate(m.character_id, { onSettled: () => setAsking(null) })}
                className="w-28"
              />
            </li>
          ))}
        </ul>
      ) : null}
    </AdminSection>
  );
}
