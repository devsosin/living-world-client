import { AtlasIcon } from '@/ui/common/AtlasIcon';

/**
 * Skill icon fallback (design/25 `skill_generic`). Real icons are hashed file names the server
 * sends per discovered skill (`catalog.skills[].icon`); until the assets exist this draws a plain glyph,
 * so no skill id or name is ever baked into the bundle.
 */
export function SkillIcon({
  kind,
  icon,
  className,
}: {
  kind: string;
  /** Hashed frame name from `catalog.skills[].icon` (discovered skills only). */
  icon?: string;
  className?: string;
}) {
  const glyph =
    kind === 'passive' ? '◈' : kind === 'exploration' ? '◉' : kind === 'support' ? '❖' : '✸';
  const fallback = (
    <span
      aria-hidden="true"
      className={`inline-block w-5 text-center leading-none ${className ?? ''}`}
    >
      {glyph}
    </span>
  );
  // Atlas frame by the server's hash; no `icon` or no such frame -> the generic skill frame, then the glyph.
  return (
    <AtlasIcon
      group="skills"
      name={icon}
      className={className}
      fallback={
        <AtlasIcon group="skills" name="skill_generic" className={className} fallback={fallback} />
      }
    />
  );
}
