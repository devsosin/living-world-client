import { useId, type ReactNode } from 'react';

interface Props {
  title: string;
  /** One line under the title: what the section is for / where it is wired. */
  hint?: string;
  children: ReactNode;
}

/** Frame of one operations section: a labelled region with a heading. */
export function AdminSection({ title, hint, children }: Props) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-2 rounded border border-neutral-700 bg-neutral-800 p-3"
    >
      <header>
        <h2 id={headingId} className="font-semibold">
          {title}
        </h2>
        {hint ? <p className="text-xs text-neutral-400">{hint}</p> : null}
      </header>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-neutral-400">{children}</p>;
}

export function LoadFailed() {
  return (
    <p role="alert" className="text-sm text-red-300">
      불러오지 못했다. 잠시 뒤 다시 시도한다.
    </p>
  );
}
