'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { useApi, useT } from '@bulut/shared/client';
import { priceText } from '@bulut/shared/text';
import { qs, type Page, type ProductCard, type StoreCard } from '@bulut/shared/types';
import { Photo } from '@bulut/shared/ui';

interface Hit { href: string; name: string; more: string; image: string | null }

/** Search with suggestions while typing: matching shops and products. Works as a plain form before the script loads. */
export function SearchBox({ big }: { big?: boolean }) {
  const { t, lang } = useT(), api = useApi(), router = useRouter(), path = usePathname(), id = useId(), box = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState(''), [hits, setHits] = useState<Hit[]>([]), [open, setOpen] = useState(false), [at, setAt] = useState(-1);
  const text = q.trim();
  useEffect(() => {
    if (text.length < 2) return;
    let old = false;
    const wait = setTimeout(async () => {
      try {
        const [stores, products] = await Promise.all([api<Page<StoreCard>>('GET', '/api/public/stores' + qs({ q: text, size: 2 })), api<Page<ProductCard>>('GET', '/api/public/products' + qs({ q: text, size: 5 }))]);
        if (old) return;
        setHits([...stores.items.map(s => ({ href: `/stores/${encodeURIComponent(s.slug)}`, name: s.name, more: s.city, image: s.logoUrl ?? s.imageUrls[0] ?? null })),
          ...products.items.map(p => ({ href: `/products/${p.id}`, name: p.name, more: `${priceText(lang, p.price)}${t('،')} ${p.storeName}`, image: p.imageUrl }))]);
        setAt(-1);
      } catch { /* suggestions are a help; the search itself still works */ }
    }, 180);
    return () => { old = true; clearTimeout(wait); };
  }, [text, api, lang, t]);
  useEffect(() => { setOpen(false); }, [path]);
  const shown = open && text.length >= 2 ? hits : [];
  function go(e: React.FormEvent) { e.preventDefault(); setOpen(false); 
    // A new search keeps the visitor's location and the chosen order.
    const now = new URLSearchParams(location.search), keep = Object.fromEntries(['lat', 'lng', 'km', 'sort'].map(k => [k, now.get(k) ?? '']));
    router.push(shown[at]?.href ?? '/products' + qs({ q: text, ...keep, sort: keep.sort || (keep.lat && 'near') }));
  }
  function keys(e: React.KeyboardEvent) {
    if (e.key === 'Escape') setOpen(false);
    if (!shown.length || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
    e.preventDefault();
    const n = shown.length + 1;
    setAt((at + 1 + (e.key === 'ArrowDown' ? 1 : n - 1)) % n - 1);
  }
  return (
    <div ref={box} className={big ? 'find big' : 'find'} onBlur={e => { if (!box.current?.contains(e.relatedTarget as Node)) setOpen(false); }}>
      <form role="search" action="/products" onSubmit={go}>
        <input name="q" type="search" autoComplete="off" role="combobox" aria-expanded={shown.length > 0} aria-controls={id} aria-autocomplete="list" aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined}
          aria-label={t('ابحث عن منتج أو متجر')} placeholder={big ? t('مثلاً: زيت زيتون') : t('ابحث عن منتج أو متجر')} value={q} onChange={e => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={keys} />
        <button className="btn main">{t('بحث')}</button>
      </form>
      {shown.length > 0 && <ul className="hits" id={id} role="listbox" aria-label={t('اقتراحات')}>{shown.map((h, i) => (
        <li key={h.href} id={`${id}-${i}`} role="option" aria-selected={i === at}><Link href={h.href} tabIndex={-1} className={i === at ? 'on' : ''}><Photo small src={h.image} name={h.name} /><span className="grow"><b>{h.name}</b><br /><span className="muted small">{h.more}</span></span></Link></li>))}</ul>}
    </div>);
}
/** In the header everywhere except on the home page, which has its own. */
export function HeaderSearch() { return usePathname() === '/' ? null : <SearchBox />; }
