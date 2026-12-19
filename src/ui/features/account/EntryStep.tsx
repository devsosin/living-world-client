import { useEffect, useId, useRef, useState, type ReactNode, type SubmitEvent } from 'react';
import { ApiError } from '@/application/errors';
import {
  accountErrorText,
  characterNameProblem,
  CHARACTER_NAME_MAX,
  formatRecoveryCode,
  type EntryStep as Step,
} from '@/domain/account';
import { useAccountServices } from '@/ui/hooks/accountContext';
import {
  useCreateCharacter,
  useCreateGuest,
  useMe,
  useRecover,
  useSessionState,
} from '@/ui/hooks/useAccount';
import { useCopy } from './useCopy';

const primary =
  'min-h-11 rounded bg-sky-700 px-3 font-semibold hover:bg-sky-600 disabled:opacity-50';
const secondary =
  'min-h-11 rounded border border-neutral-500 bg-neutral-800 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50';
const input =
  'min-h-11 rounded border border-neutral-600 bg-neutral-900 px-3 text-base focus:border-sky-400';

/** One screen of the entry flow: a centered card, the same on phone and desktop. */
function EntryCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <section
        aria-labelledby="entry-title"
        className="flex w-full max-w-sm flex-col gap-3 rounded-xl border border-neutral-700 bg-neutral-800 p-5"
      >
        <h1 id="entry-title" className="text-xl font-semibold">
          {title}
        </h1>
        {children}
      </section>
    </main>
  );
}

const errorOf = (action: 'guest' | 'recover' | 'character', e: unknown): string =>
  accountErrorText(
    action,
    e instanceof ApiError ? e.status : null,
    e instanceof ApiError ? e.code : null,
  );

function ErrorLine({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="text-sm text-red-300">
      {text}
    </p>
  ) : null;
}

interface Props {
  step: Step;
  meFailed: boolean;
  onRetryMe: () => void;
}

export function EntryStep({ step, meFailed, onRetryMe }: Props) {
  switch (step) {
    case 'start':
      return <StartStep />;
    case 'recover':
      return <RecoverStep />;
    case 'save-code':
      return <SaveCodeStep />;
    case 'create-character':
      return <CreateCharacterStep />;
    case 'closed':
      return <ClosedStep />;
    case 'loading':
    case 'play':
      return meFailed ? (
        <EntryCard title="연결하지 못했어요">
          <p className="text-sm text-neutral-300">
            서버에 닿지 않았어요. 잠시 뒤에 다시 해 보세요.
          </p>
          <button type="button" onClick={onRetryMe} className={primary}>
            다시 시도
          </button>
        </EntryCard>
      ) : (
        <p role="status" className="p-6 text-neutral-400">
          불러오는 중…
        </p>
      );
  }
}

/** First visit: the guest account is made at once (no sign-up form); only a failure asks for a tap. */
function StartStep() {
  const guest = useCreateGuest();
  const asked = useRef(false);
  const { mutate } = guest;
  useEffect(() => {
    // One request per page: a render twice (StrictMode) must not spend two of the hourly guest accounts.
    if (asked.current) return;
    asked.current = true;
    mutate();
  }, [mutate]);
  if (guest.isError)
    return (
      <EntryCard title="시작하지 못했어요">
        <ErrorLine text={errorOf('guest', guest.error)} />
        <button type="button" onClick={() => guest.mutate()} className={primary}>
          다시 시도
        </button>
      </EntryCard>
    );
  return (
    <p role="status" className="p-6 text-neutral-400">
      계정을 만드는 중…
    </p>
  );
}

/** The recovery code, once. The step ends only after the player says it is saved. */
function SaveCodeStep() {
  const { session } = useAccountServices();
  const { pendingCode } = useSessionState();
  const { copied, copy } = useCopy();
  const [saved, setSaved] = useState(false);
  const checkId = useId();
  const code = formatRecoveryCode(pendingCode ?? '');
  return (
    <EntryCard title="복구 코드를 저장해 두세요">
      <p className="text-sm text-neutral-300">
        이 코드는 <strong className="text-neutral-100">지금 한 번만</strong> 보여 드려요. 기기를
        바꾸거나 로그인이 풀렸을 때 이 코드가 있어야 같은 캐릭터로 돌아올 수 있어요.
      </p>
      <p
        aria-label="복구 코드"
        className="rounded border border-amber-300/40 bg-neutral-900 p-3 text-center font-mono text-lg leading-relaxed [letter-spacing:0.06em] break-all select-all"
      >
        {code}
      </p>
      <button type="button" onClick={() => void copy(code)} className={secondary}>
        {copied ? '복사했어요' : '코드 복사'}
      </button>
      <label htmlFor={checkId} className="flex min-h-11 items-center gap-2 text-sm">
        <input
          id={checkId}
          type="checkbox"
          checked={saved}
          onChange={(e) => setSaved(e.target.checked)}
          className="size-5"
        />
        안전한 곳에 저장했어요
      </label>
      <button
        type="button"
        disabled={!saved}
        onClick={() => session.setPendingRecoveryCode(null)}
        className={primary}
      >
        다음
      </button>
    </EntryCard>
  );
}

function CreateCharacterStep() {
  const create = useCreateCharacter();
  const [name, setName] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus(), []);

  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (create.isPending) return;
    const bad = characterNameProblem(name);
    setProblem(bad);
    if (!bad) create.mutate(name.trim());
  }
  const shown = problem ?? (create.isError ? errorOf('character', create.error) : null);
  return (
    <EntryCard title="이름을 정해 주세요">
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <label htmlFor={id} className="text-sm text-neutral-300">
          캐릭터 이름 (1~{CHARACTER_NAME_MAX}자, 다른 사람과 겹치지 않게)
        </label>
        <input
          ref={field}
          id={id}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setProblem(null);
            create.reset();
          }}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-invalid={shown !== null}
          aria-describedby={shown ? `${id}-error` : undefined}
          className={input}
        />
        <div id={`${id}-error`}>
          <ErrorLine text={shown} />
        </div>
        <button type="submit" disabled={create.isPending} className={primary}>
          {create.isPending ? '만드는 중…' : '세계로 들어가기'}
        </button>
      </form>
    </EntryCard>
  );
}

/** The server takes no new character now (sign-up closed or the world is full). */
function ClosedStep() {
  const me = useMe(true);
  return (
    <EntryCard title="지금은 들어갈 수 없어요">
      <p className="text-sm text-neutral-300">
        새 캐릭터를 받지 않거나 세계가 가득 찼어요. 계정은 만들어 두었으니 나중에 다시 와 주세요.
      </p>
      <button
        type="button"
        disabled={me.isFetching}
        onClick={() => void me.refetch()}
        className={primary}
      >
        다시 확인
      </button>
    </EntryCard>
  );
}

/** The session is gone (expired or closed): the recovery code brings the same account back. */
function RecoverStep() {
  const recover = useRecover();
  const guest = useCreateGuest();
  const [code, setCode] = useState('');
  const [confirmNew, setConfirmNew] = useState(false);
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus(), []);

  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!recover.isPending && code.trim() !== '') recover.mutate(code.trim());
  }
  const busy = recover.isPending || guest.isPending;
  const error = recover.isError
    ? errorOf('recover', recover.error)
    : guest.isError
      ? errorOf('guest', guest.error)
      : null;
  return (
    <EntryCard title="다시 만나서 반가워요">
      <p className="text-sm text-neutral-300">
        로그인이 풀렸어요. 처음에 저장해 둔 복구 코드를 입력하면 같은 캐릭터로 이어서 해요.
      </p>
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <label htmlFor={id} className="text-sm text-neutral-300">
          복구 코드
        </label>
        <input
          ref={field}
          id={id}
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            recover.reset();
          }}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX"
          aria-describedby={error ? `${id}-error` : undefined}
          className={`${input} font-mono`}
        />
        <div id={`${id}-error`}>
          <ErrorLine text={error} />
        </div>
        <button type="submit" disabled={busy || code.trim() === ''} className={primary}>
          {recover.isPending ? '확인하는 중…' : '이어서 하기'}
        </button>
      </form>
      {confirmNew ? (
        <div
          role="group"
          aria-label="새로 시작 확인"
          className="flex flex-col gap-2 rounded border border-red-300/40 p-3 text-sm"
        >
          <p>
            새 계정으로 시작하면 이전 캐릭터로는 <strong>돌아올 수 없어요</strong> (복구 코드가
            있으면 나중에도 가능해요).
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => guest.mutate()}
              className={secondary}
            >
              새로 시작
            </button>
            <button type="button" onClick={() => setConfirmNew(false)} className={secondary}>
              취소
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirmNew(true)}
          className="min-h-11 text-sm text-neutral-400 underline"
        >
          코드가 없어요. 새로 시작하기
        </button>
      )}
    </EntryCard>
  );
}
