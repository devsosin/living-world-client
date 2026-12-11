interface Props {
  className?: string;
}

export function WorldMap({ className }: Props) {
  return (
    <section
      aria-label="지도"
      className={`flex items-center justify-center p-4 ${className ?? ''}`}
    >
      <p className="text-neutral-400">지도 (준비 중)</p>
    </section>
  );
}
