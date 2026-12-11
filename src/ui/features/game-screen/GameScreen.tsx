interface Props {
  className?: string;
}

export function GameScreen({ className }: Props) {
  return (
    <section
      aria-label="게임 화면"
      className={`flex items-center justify-center p-4 ${className ?? ''}`}
    >
      <p className="text-neutral-400">게임 화면 (준비 중)</p>
    </section>
  );
}
