import { roomKindGlyph } from '@/domain/dungeonView';
import { AtlasIcon } from '@/ui/common/AtlasIcon';

/** Dungeon room kind icon (`rooms` atlas); kinds without a frame (treasure, trap) keep the glyph. */
export function RoomIcon({ kind }: { kind: string }) {
  return (
    <AtlasIcon
      group="rooms"
      name={`room_${kind}`}
      fallback={<span aria-hidden>{roomKindGlyph(kind)}</span>}
    />
  );
}
