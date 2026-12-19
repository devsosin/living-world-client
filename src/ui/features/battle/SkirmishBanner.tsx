import { bannerOf } from '@/domain/assets';
import { skirmishResult } from '@/domain/warFront';
import { useAssetManifest } from '@/ui/hooks/assetsContext';

/** Result banner of a border-war skirmish with what it added (shown inside the battle result). */
export function SkirmishBanner({ type }: { type: string }) {
  const r = skirmishResult(type);
  const banner = bannerOf(useAssetManifest(), r.banner);
  return (
    <section aria-label="접전 결과" data-testid="skirmish-banner" className="flex flex-col gap-1">
      {banner && (
        <img
          src={`/assets/${banner.src}`}
          width={banner.size[0]}
          height={banner.size[1]}
          alt=""
          className="w-full rounded border border-neutral-600 [image-rendering:pixelated]"
        />
      )}
      <h3 className="font-semibold">{r.title}</h3>
      <p className="text-sm text-neutral-300">{r.note}</p>
    </section>
  );
}
