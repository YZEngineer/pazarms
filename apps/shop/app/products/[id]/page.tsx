import type { Metadata } from 'next';
import Link from 'next/link';
import { serverLang } from '@bulut/shared/server';
import { categoryName } from '@bulut/shared/text';
import { qs, type Page, type ProductCard, type ProductDetail } from '@bulut/shared/types';
import { Sign } from '@bulut/shared/ui';
import { Price, ProductGrid } from '@/components/cards';
import { Gallery } from '@/components/gallery';
import { Seller } from '@/components/seller';
import { get } from '@/lib/api';

type Props = { params: Promise<{ id: string }> };
const load = async ({ params }: Props) => get<ProductDetail>(`/products/${(await params).id}`);
export async function generateMetadata(props: Props): Promise<Metadata> {
  const p = await load(props);
  return { title: p.name, description: p.description?.slice(0, 160) ?? `${p.name} · ${p.store.name} · ${p.store.city}` };
}

export default async function Product(props: Props) {
  const { lang, t } = await serverLang(), p = await load(props), s = p.store, first = p.categories[0];
  const [more, alike] = await Promise.all([get<Page<ProductCard>>('/products' + qs({ store: s.slug, size: 9 })), first ? get<Page<ProductCard>>('/products' + qs({ category: first.slug, available: true, size: 12 })) : null]);
  const here = more.items.filter(x => x.id !== p.id).slice(0, 8), others = alike?.items.filter(x => x.storeSlug !== s.slug).slice(0, 8) ?? [];
  return <main className="wrap" style={{ gap: 56 }}>
    <article className="detail">
      <Gallery name={p.name} urls={p.imageUrls} />
      <div className="stack" style={{ gap: 20 }}>
        {p.categories.length > 0 && <div className="row">{p.categories.map(c => <Link key={c.id} className="chip" href={'/products' + qs({ category: c.slug })}>{categoryName(lang, c)}</Link>)}</div>}
        <h1>{p.name}</h1>
        <div className="row" style={{ gap: 20 }}><Price large lang={lang} value={p.price} /><Sign lang={lang} available={p.isAvailable} /></div>
        {p.description && <p className="pre" style={{ maxWidth: '62ch' }}>{p.description}</p>}
        <Seller s={s} lang={lang} about={p.name} />
      </div>
    </article>
    {here.length > 0 && <section className="stack"><h2>{t('من نفس المتجر')}</h2><ProductGrid shelf lang={lang} items={here} showStore={false} /></section>}
    {others.length > 0 && <section className="stack"><h2>{t('مشابه في متاجر ثانية')}</h2><ProductGrid shelf lang={lang} items={others} /></section>}
  </main>;
}
