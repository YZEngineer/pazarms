import Link from 'next/link';
import { translator, type Lang } from '@bulut/shared/text';
import type { StoreCard } from '@bulut/shared/types';
import { Icon, shopColour, sized } from '@bulut/shared/ui';

export const Awning = ({ n = 9 }: { n?: number }) => <div className="awning" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} />)}</div>;
export const colour = (slug: string) => ({ '--c': shopColour(slug) }) as React.CSSProperties;

const HEIGHTS = [132, 74, 188, 104, 74, 160];
/** A shop as you see it from the street: its sign, its awning, and its own products in the window. */
export function Front({ s, lang, street }: { s: StoreCard; lang: Lang; street?: number }) {
  const t = translator(lang), h = HEIGHTS[(street ?? 0) % HEIGHTS.length];
  return (
    <Link className="front" href={`/stores/${encodeURIComponent(s.slug)}`} style={{ ...colour(s.slug), '--h': `${h}px`, '--i': street } as React.CSSProperties}>
      {street !== undefined && <div className="house" aria-hidden="true">{Array.from({ length: h > 150 ? 8 : h > 90 ? 4 : 4 }, (_, i) => <i key={i} />)}</div>}
      <span className="name">{s.name}</span>
      <Awning />
      <div className="glass" aria-hidden="true">
        {[0, 1].map(i => (s.imageUrls[i] ? <img key={i} src={sized(s.imageUrls[i], 480)} alt="" loading={street === undefined ? 'lazy' : 'eager'} decoding="async" /> : <span key={i} />))}
        <span className="door" />
      </div>
      <div className="base">
        <span><Icon name="pin" size={16} />{s.city}</span><span><Icon name="box" size={16} />{t('المنتجات:')} {s.productCount}</span>
        {s.distanceKm !== null && <span>{t('يبعد')} {s.distanceKm} {t('كم')}</span>}
      </div>
    </Link>);
}
