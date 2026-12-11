interface Props {
  className?: string;
}

export function WorldNews({ className }: Props) {
  return (
    <section
      aria-label="세계 소식"
      className={`flex items-center justify-center p-4 ${className ?? ''}`}
    >
      <p className="text-neutral-400">세계 소식 (준비 중)</p>
    </section>
  );
}
