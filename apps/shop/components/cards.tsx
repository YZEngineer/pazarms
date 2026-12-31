import Link from 'next/link';
import { priceText, translator, type Lang } from '@bulut/shared/text';
import type { ProductCard, StoreCard } from '@bulut/shared/types';
import { Icon, Photo, Sign } from '@bulut/shared/ui';
import { colour, Front } from './front';

export const StoreGrid = ({ lang, items }: { lang: Lang; items: StoreCard[] }) => <div className="fronts">{items.map(s => <Front key={s.slug} s={s} lang={lang} />)}</div>;

export const Price = ({ lang, value, large }: { lang: Lang; value: number | null; large?: boolean }) => <span className={`price${value === null ? ' ask' : ''}${large ? ' large' : ''}`}>{priceText(lang, value)}</span>;

export function ProductGrid({ lang, items, showStore = true, shelf }: { lang: Lang; items: ProductCard[]; showStore?: boolean; shelf?: boolean }) {
  const t = translator(lang);
  return <div className={shelf ? 'shelf' : 'grid'}>{items.map(p => (
    <Link key={p.id} className={p.isAvailable ? 'item' : 'item gone'} href={`/products/${p.id}`}>
      <div className="shot">{p.isPromoted && <span className="promo"><Icon name="star" size={14} />{t('مُروَّج')}</span>}<Photo src={p.imageUrl} name={p.name} /><Price lang={lang} value={p.price} /></div>
      <div className="in">
        <h3>{p.name}</h3>
        {showStore && <span className="from" style={colour(p.storeSlug)}>{p.storeName}</span>}
        {showStore && p.distanceKm !== null && <span className="muted small">{t('يبعد')} {p.distanceKm} {t('كم')}</span>}
        <Sign lang={lang} available={p.isAvailable} />
      </div>
    </Link>))}</div>;
}
