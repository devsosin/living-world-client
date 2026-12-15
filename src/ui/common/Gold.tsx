import { AtlasIcon } from '@/ui/common/AtlasIcon';

/**
 * An amount of gold with the `icon_gold` coin (ui atlas) before it. The number and "G" stay as
 * text, so screen readers and the layout do not depend on the art; without the atlas (or frame)
 * only the text shows. `small` draws the coin at half size (16 px) for rows of text.
 */
export function Gold({
  amount,
  small = false,
  className,
}: {
  amount: number;
  small?: boolean;
  className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-1 ${className ?? ''}`}>
      <AtlasIcon group="ui" name="icon_gold" scale={small ? 0.5 : 1} fallback={null} />
      <span>{amount} G</span>
    </span>
  );
}
