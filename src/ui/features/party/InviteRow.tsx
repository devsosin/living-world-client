import type { PartyInvite } from '@/domain/party';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { Countdown } from './Countdown';

const btn =
  'min-h-11 rounded border px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50';

/**
 * A received invite: who, the 60 s countdown, 수락 / 거절. Both are server actions; the row goes
 * away when the next snapshot no longer lists the invite (answered, expired or cancelled).
 */
export function InviteRow({ invite, canAccept }: { invite: PartyInvite; canAccept: boolean }) {
  const { submit, pending, rejection } = useGuardedSubmit();
  const id = String(invite.invite_id);
  return (
    <li className="flex flex-col gap-1 border-b border-amber-300/40 bg-amber-950/30 px-3 py-1 text-sm">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1">
          <span className="font-semibold text-amber-200">{invite.from_name}</span>
          <span className="text-neutral-300">의 파티 초대 · </span>
          <Countdown expiresAtMs={invite.expires_at_ms} className="text-amber-200" />
        </span>
        <button
          type="button"
          disabled={pending || !canAccept}
          onClick={() => submit({ action_id: 'party_accept', target_id: id })}
          className={`${btn} border-amber-300/70 text-amber-200 hover:bg-neutral-800`}
        >
          수락
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => submit({ action_id: 'party_decline', target_id: id })}
          className={`${btn} border-neutral-500 hover:bg-neutral-800`}
        >
          거절
        </button>
      </div>
      {rejection && (
        <p role="alert" className="text-xs text-rose-300">
          {rejection}
        </p>
      )}
    </li>
  );
}
