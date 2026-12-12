import { useSnapshot } from '@/ui/hooks/useSnapshot';

/** Tells whether the server kept captures waiting (army full); reads the confirmed snapshot. */
export function PendingNotice() {
  const { data } = useSnapshot();
  const count = data?.pending_tamed.units.length ?? 0;
  if (count === 0) return null;
  return (
    <p role="note" className="rounded bg-amber-900/40 px-2 py-1 text-sm">
      부대가 가득 차 {count}마리가 보류 중입니다. 부대 패널에서 편입·교체·방생을 고르세요.
    </p>
  );
}
