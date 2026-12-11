interface Props {
  className?: string;
}

export function Bestiary({ className }: Props) {
  return (
    <section
      aria-label="도감"
      className={`flex items-center justify-center p-4 ${className ?? ''}`}
    >
      <p className="text-neutral-400">도감 (준비 중)</p>
    </section>
  );
}
