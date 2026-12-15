import { AtlasIcon } from '@/ui/common/AtlasIcon';

/**
 * An amount of food with the `icon_food` drumstick (ui atlas) before it. The number stays text;
 * without the atlas (or frame) only the number shows. `small` draws the icon at 16 px.
 */
export function Food({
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
      <AtlasIcon group="ui" name="icon_food" scale={small ? 0.5 : 1} fallback={null} />
      <span>{amount}</span>
    </span>
  );
}
