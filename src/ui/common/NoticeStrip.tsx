import type { ElementType, ReactNode } from 'react';

/** Full tailwind class names (the scanner cannot see built-up ones). */
const TONE = {
  amber: 'border-amber-300/40 bg-amber-950/30',
  emerald: 'border-emerald-300/40 bg-emerald-950/30',
  sky: 'border-sky-300/40 bg-sky-950/30',
} as const;

/**
 * The tinted strip of the play tab's notices (스탯 포인트, 성장, 직업 제안, 파티 초대, 첫 안내):
 * a bottom-bordered row, or a column with `column`. Content and buttons are the caller's.
 */
export function NoticeStrip({
  tone,
  as: Tag = 'div',
  column = false,
  className,
  children,
  ...aria
}: {
  tone: keyof typeof TONE;
  as?: ElementType;
  /** Stack the children (title row, then actions) instead of one centered row. */
  column?: boolean;
  className?: string;
  children: ReactNode;
  role?: string;
  'aria-label'?: string;
}) {
  const layout = column ? 'flex-col gap-1' : 'items-center gap-2';
  return (
    <Tag
      {...aria}
      className={`flex shrink-0 ${layout} border-b ${TONE[tone]} px-3 py-1 text-sm ${className ?? ''}`}
    >
      {children}
    </Tag>
  );
}
