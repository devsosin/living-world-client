/**
 * Skill icon fallback (design/25 `skill_generic`). Real icons are hashed file names the server
 * sends per discovered skill (`catalog.skills[].icon`); until the assets exist this draws a plain glyph,
 * so no skill id or name is ever baked into the bundle.
 */
export function SkillIcon({ kind, className }: { kind: string; className?: string }) {
  const glyph =
    kind === 'passive' ? '◈' : kind === 'exploration' ? '◉' : kind === 'support' ? '❖' : '✸';
  return (
    <span
      aria-hidden="true"
      className={`inline-block w-5 text-center leading-none ${className ?? ''}`}
    >
      {glyph}
    </span>
  );
}
