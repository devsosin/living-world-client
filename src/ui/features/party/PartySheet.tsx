import { useState } from 'react';
import { PARTY_MAX_MEMBERS, type Party } from '@/domain/party';
import { hasRoom, inviteName, memberRows, receivedInvites } from '@/domain/partyView';
import type { WorldSnapshot } from '@/domain/snapshot';
import { AtlasIcon } from '@/ui/common/AtlasIcon';
import { Meter } from '@/ui/common/Meter';
import { Sheet } from '@/ui/common/Sheet';
import { ConfirmToggle } from '@/ui/common/ConfirmToggle';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { InviteRow } from './InviteRow';
import { PartyMoveCard } from './PartyMoveCard';

const btn =
  'min-h-11 rounded border border-neutral-500 bg-neutral-800 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50';

/**
 * 파티 시트 (design/12 D-186): members with online state, leader actions (invite, hand over the
 * lead, remove) and leaving. Every change is a server action; the list changes only when the next
 * snapshot confirms it. Phone: bottom sheet; desktop: floating card at the bottom-left.
 */
export function PartySheet() {
  const { data } = useSnapshot();
  const open = useUiStore((s) => s.partyOpen);
  // Mounted per opening, so the confirm step and the name field start fresh each time.
  return open && data ? <PartyBody data={data} /> : null;
}

function PartyBody({ data }: { data: WorldSnapshot }) {
  const setOpen = useUiStore((s) => s.setPartyOpen);
  const close = () => setOpen(false);
  const { submit, pending, rejection } = useGuardedSubmit();
  // One confirm step at a time (leave / hand over / remove), keyed by what it applies to.
  const [ask, setAsk] = useState<string | null>(null);
  const party = data.party ?? null;
  const offered = data.available_actions;
  const invites = receivedInvites(data);
  const send = (draft: Parameters<typeof submit>[0]) => submit(draft, () => setAsk(null));
  return (
    <Sheet
      title={`파티${party ? ` (${party.members.length}/${PARTY_MAX_MEMBERS})` : ''}`}
      onClose={close}
    >
      {!party && invites.length > 0 && (
        <ul aria-label="받은 파티 초대" className="-mx-4">
          {invites.map((i) => (
            <InviteRow key={i.invite_id} invite={i} canAccept={offered.includes('party_accept')} />
          ))}
        </ul>
      )}
      {party ? (
        <>
          {party.move && <PartyMoveCard party={party} me={data.character.id} />}
          <Members
            party={party}
            snapshot={data}
            offered={offered}
            ask={ask}
            setAsk={setAsk}
            pending={pending}
            send={send}
          />
          {offered.includes('party_invite') && (
            <InviteForm full={!hasRoom(party)} pending={pending} send={send} />
          )}
          {offered.includes('party_leave') && (
            <ConfirmToggle
              className="self-end"
              label="파티 나가기"
              confirmLabel="나가기 확인"
              asking={ask === 'leave'}
              disabled={pending}
              onAsk={() => setAsk('leave')}
              onCancel={() => setAsk(null)}
              onConfirm={() => send({ action_id: 'party_leave' })}
            />
          )}
          {offered.includes('party_disband') && (
            <ConfirmToggle
              className="self-end"
              label="파티 해산"
              confirmLabel="해산 확인"
              asking={ask === 'disband'}
              disabled={pending}
              onAsk={() => setAsk('disband')}
              onCancel={() => setAsk(null)}
              onConfirm={() => send({ action_id: 'party_disband' })}
            />
          )}
        </>
      ) : (
        <>
          <p className="text-sm text-neutral-300">
            파티를 만들면 최대 {PARTY_MAX_MEMBERS}명까지 초대해 함께 움직일 수 있습니다.
          </p>
          <button
            type="button"
            disabled={pending || !offered.includes('party_create')}
            onClick={() => send({ action_id: 'party_create' })}
            className={`${btn} border-amber-300/70 font-semibold text-amber-200`}
          >
            파티 만들기
          </button>
        </>
      )}
      {pending && (
        <p role="status" className="text-sm text-neutral-400">
          서버 확인을 기다리는 중…
        </p>
      )}
      {rejection && (
        <p role="alert" className="text-sm text-rose-300">
          {rejection}
        </p>
      )}
    </Sheet>
  );
}

type Send = (draft: Parameters<ReturnType<typeof useGuardedSubmit>['submit']>[0]) => void;

function Members({
  party,
  snapshot,
  offered,
  ask,
  setAsk,
  pending,
  send,
}: {
  party: Party;
  snapshot: WorldSnapshot;
  offered: WorldSnapshot['available_actions'];
  ask: string | null;
  setAsk: (key: string | null) => void;
  pending: boolean;
  send: Send;
}) {
  return (
    <ul aria-label="파티원" className="flex flex-col gap-2">
      {memberRows(party, snapshot).map(({ member, isLeader, isMe, presence, vitals }) => {
        const id = String(member.character_ref);
        return (
          <li
            key={id}
            className={`flex flex-col gap-1 rounded border border-neutral-700 p-2 ${member.online ? '' : 'opacity-70'}`}
          >
            <div className="flex flex-wrap items-center gap-x-2 text-sm">
              <span className="font-semibold">{member.name}</span>
              {isLeader && (
                <span className="rounded bg-amber-300/20 px-1 text-xs text-amber-200">
                  <AtlasIcon
                    group="ui"
                    name="icon_party_leader"
                    scale={0.5}
                    fallback={null}
                    className="mr-0.5"
                  />
                  파티장
                </span>
              )}
              {isMe && <span className="text-xs text-neutral-400">나</span>}
              <span
                className={`ml-auto flex items-center gap-1 text-xs ${member.online ? 'text-emerald-300' : 'text-neutral-400'}`}
              >
                {member.online ? (
                  <span aria-hidden className="size-2 rounded-full bg-emerald-400" />
                ) : (
                  <AtlasIcon
                    group="ui"
                    name="icon_offline"
                    scale={0.5}
                    fallback={<span aria-hidden className="size-2 rounded-full bg-neutral-500" />}
                  />
                )}
                {presence}
              </span>
            </div>
            {vitals && (
              <div className="flex items-center gap-2 text-xs text-neutral-400">
                <span>HP</span>
                <Meter
                  layout="bar"
                  label={`${member.name} HP`}
                  value={vitals.hp}
                  max={vitals.max_hp}
                  barClass="bg-rose-500"
                />
                <span>MP</span>
                <Meter
                  layout="bar"
                  label={`${member.name} MP`}
                  value={vitals.mp}
                  max={vitals.max_mp}
                  barClass="bg-sky-500"
                />
              </div>
            )}
            {!isMe && (offered.includes('party_transfer') || offered.includes('party_kick')) && (
              <div className="flex gap-2">
                {offered.includes('party_transfer') && (
                  <ConfirmToggle
                    className="flex-1"
                    label="파티장 넘기기"
                    confirmLabel="넘기기 확인"
                    asking={ask === `transfer:${id}`}
                    disabled={pending}
                    onAsk={() => setAsk(`transfer:${id}`)}
                    onCancel={() => setAsk(null)}
                    onConfirm={() => send({ action_id: 'party_transfer', target_id: id })}
                  />
                )}
                {offered.includes('party_kick') && (
                  <ConfirmToggle
                    className="flex-1"
                    label="내보내기"
                    confirmLabel="내보내기 확인"
                    asking={ask === `kick:${id}`}
                    disabled={pending}
                    onAsk={() => setAsk(`kick:${id}`)}
                    onCancel={() => setAsk(null)}
                    onConfirm={() => send({ action_id: 'party_kick', target_id: id })}
                  />
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function InviteForm({ full, pending, send }: { full: boolean; pending: boolean; send: Send }) {
  const [name, setName] = useState('');
  const trimmed = inviteName(name);
  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (!trimmed || full) return;
        send({ action_id: 'party_invite', target_id: trimmed });
        setName('');
      }}
    >
      <label htmlFor="party-invite-name" className="text-xs text-neutral-400">
        초대할 모험가 이름 (이름 또는 캐릭터 번호)
      </label>
      <div className="flex gap-2">
        <input
          id="party-invite-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={20}
          autoComplete="off"
          disabled={full}
          className="min-h-11 min-w-0 flex-1 rounded border border-neutral-500 bg-neutral-950 px-2 text-sm disabled:opacity-50"
        />
        <button type="submit" disabled={pending || !trimmed || full} className={`${btn} shrink-0`}>
          <AtlasIcon group="ui" name="icon_invite" scale={0.5} fallback={null} className="mr-1" />
          초대
        </button>
      </div>
    </form>
  );
}
