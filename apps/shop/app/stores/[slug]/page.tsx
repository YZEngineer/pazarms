import type { Metadata } from 'next';
import { serverLang } from '@bulut/shared/server';
import type { StoreProfile } from '@bulut/shared/types';
import { Photo } from '@bulut/shared/ui';
import { Awning, colour } from '@/components/front';
import { ProductResults } from '@/components/product-results';
import { Contact, Place } from '@/components/seller';
import { get, type Search } from '@/lib/api';

type Props = { params: Promise<{ slug: string }>; searchParams: Search };
// Next gives the address part still encoded, exactly as the API expects it.
const load = async ({ params }: Props) => get<StoreProfile>(`/stores/${encodeURIComponent(decodeURIComponent((await params).slug))}`);
export async function generateMetadata(props: Props): Promise<Metadata> {
  const s = await load(props);
  return { title: s.name, description: s.description?.slice(0, 160) ?? `${s.name} · ${s.city}` };
}

export default async function Store(props: Props) {
  const { lang } = await serverLang(), s = await load(props);
  return <>
    <header className="shopface" style={colour(s.slug)}><div className="wrap">{s.logoUrl && <Photo small src={s.logoUrl} name={s.name} />}<h1>{s.name}</h1></div></header>
    <div className="edge" style={colour(s.slug)}><Awning n={25} /></div>
    <main className="wrap">
      <section className="about"><div className="stack">{s.description && <p className="pre" style={{ fontSize: '1.1rem', maxWidth: '65ch' }}>{s.description}</p>}<Place s={s} lang={lang} /></div><Contact s={s} lang={lang} /></section>
      <ProductResults search={props.searchParams} store={s.slug} />
    </main>
  </>;
}
