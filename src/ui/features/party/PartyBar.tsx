import { PARTY_MAX_MEMBERS } from '@/domain/party';
import { onlineCount, receivedInvites } from '@/domain/partyView';
import { AtlasIcon } from '@/ui/common/AtlasIcon';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { InviteRow } from './InviteRow';
import { PartyMoveCard } from './PartyMoveCard';

/**
 * Party line of the play column: received invites with their countdown (수락 / 거절 right here, no
 * sheet needed) and one row that shows the party's size and opens the party sheet. Hidden for
 * servers that do not offer a party (`party_create` not listed and no party / invite).
 */
export function PartyBar({ className }: { className?: string }) {
  const { data } = useSnapshot();
  const setOpen = useUiStore((s) => s.setPartyOpen);
  if (!data) return null;
  const invites = receivedInvites(data);
  const party = data.party ?? null;
  if (!party && invites.length === 0 && !data.available_actions.includes('party_create')) {
    return null;
  }
  const canAccept = data.available_actions.includes('party_accept');
  return (
    <div className={`flex shrink-0 flex-col ${className ?? ''}`}>
      {invites.length > 0 && (
        <ul aria-label="받은 파티 초대">
          {invites.map((i) => (
            <InviteRow key={i.invite_id} invite={i} canAccept={canAccept} />
          ))}
        </ul>
      )}
      {party?.move && <PartyMoveCard party={party} me={data.character.id} className="mx-2 my-1" />}
      <div className="flex items-center gap-2 border-b border-neutral-700 px-3 text-sm">
        <span className="min-w-0 flex-1 truncate">
          <span className="font-semibold">
            <AtlasIcon group="ui" name="icon_party" scale={0.5} fallback={null} className="mr-1" />
            파티
          </span>
          <span className="text-neutral-300">
            {party
              ? ` · ${party.members.length}/${PARTY_MAX_MEMBERS}명, 접속 ${onlineCount(party)}명`
              : ' · 없음'}
          </span>
        </span>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="min-h-11 rounded border border-neutral-500 px-3 hover:bg-neutral-800"
        >
          {party ? '파티 열기' : '파티'}
        </button>
      </div>
    </div>
  );
}
