'use client';
import { useSearchParams } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Pager, useT } from '@bulut/shared/client';
import { Icon } from '@bulut/shared/ui';
import { useChange } from './change';
import { NEAR_KM, useLocate, useNearest } from './location';

/** Always visible above the results. Shops with a known location are sorted by distance anyway, so there "nearest" only asks for it. */
export function SortBar({ of }: { of: 'products' | 'shops' | 'one shop' }) {
  const { t } = useT(), change = useChange(), current = useSearchParams(), { busy, nearest } = useNearest();
  const here = !!current.get('lat') && !!current.get('lng'), sort = current.get('sort') ?? '', shops = of === 'shops';
  const byDistance = here && (shops || sort === 'near');
  const chip = (on: boolean, text: string, act: () => void, icon?: ReactNode) => <button type="button" className={on ? 'chip on' : 'chip'} aria-pressed={on} disabled={busy} onClick={act}>{icon}{text}</button>;
  return <div className="sortbar" role="group" aria-label={t('الترتيب')}>
    {of !== 'one shop' && chip(byDistance, busy ? t('جارٍ التحديد…') : t('الأقرب'), () => (here ? change({ sort: shops ? null : 'near' }) : nearest()), <Icon name="pin" size={17} />)}
    {!shops && chip(sort === 'price', t('الأرخص'), () => change({ sort: 'price' }), <Icon name="tag" size={17} />)}
    {chip(shops ? !here : !byDistance && !sort.endsWith('price'), t('الأحدث'), () => change(shops ? { lat: null, lng: null, km: null, sort: null } : { sort: null }))}
    {!shops && <label className="check switch"><input type="checkbox" checked={!!current.get('available')} onChange={e => change({ available: e.target.checked ? '1' : null })} />{t('المتوفر فقط')}</label>}
    {of !== 'one shop' && here && <select className="far" aria-label={t('المسافة')} value={current.get('km') ?? ''} onChange={e => change({ km: e.target.value })}>
      <option value="">{t('أي مسافة')}</option>{['5', '10', '25', '50', '100'].map(k => <option key={k} value={k}>{t('حتى {0} كم', k)}</option>)}</select>}
  </div>;
}

/** The less used filters. Lists apply at once, typed text with the button. On a phone they open with a button. */
export function FilterForm({ children, used }: { children: ReactNode; used: number }) {
  const { t } = useT(), change = useChange(), current = useSearchParams(), [open, setOpen] = useState(false);
  const read = (form: HTMLFormElement) => Object.fromEntries([...form.elements].flatMap(e => ((e instanceof HTMLInputElement || e instanceof HTMLSelectElement) && e.name ? [[e.name, e.value.trim() || null]] : [])));
  return <div>
    <button type="button" className="btn filter-toggle" aria-expanded={open} onClick={() => setOpen(!open)}><Icon name="filter" />{t('المدينة والسعر والمزيد')}{used > 0 && <b> ({used})</b>}</button>
    <div className={open ? 'filters open' : 'filters'} style={open ? { marginTop: 16 } : undefined}>
      <form key={current.toString()} onSubmit={(e: FormEvent<HTMLFormElement>) => { e.preventDefault(); setOpen(false); change(read(e.currentTarget)); }}
        onChange={e => { if ((e.target as unknown) instanceof HTMLSelectElement) change(read(e.currentTarget)); }}>{children}</form>
    </div>
  </div>;
}

/** The filters in use, each removable with one click. */
export function InUse({ items }: { items: [keys: string, label: string][] }) {
  const { t } = useT(), change = useChange();
  const drop = (keys: string[]) => change(Object.fromEntries(keys.map(k => [k, null])));
  if (!items.length) return null;
  return <div className="row">{items.map(([keys, label]) => <button key={keys} type="button" className="chip use" aria-label={t('إزالة الفلتر: {0}', label)} onClick={() => drop(keys.split(' '))}>{label}<Icon name="close" size={15} /></button>)}
    {items.length > 1 && <button type="button" className="link" onClick={() => drop(items.flatMap(x => x[0].split(' ')))}>{t('إزالة الكل')}</button>}</div>;
}

export function PageLinks({ page, count }: { page: number; count: number }) {
  const change = useChange();
  return <Pager page={page} count={count} go={p => change({ page: String(p) }, true)} />;
}

/** Nothing close enough: one tap looks further. */
export function LookFurther({ km }: { km: string }) {
  const { t } = useT(), change = useChange();
  return <div className="empty"><p>{t('لا توجد نتائج ضمن {0} كم منك.', km)}</p><button type="button" className="btn dark" onClick={() => change({ km: null })}>{t('اعرض كل المسافات')}</button></div>;
}

/** On the home page: goes to the shops around the visitor. */
export function NearMe({ target }: { target: string }) {
  const { t } = useT(), change = useChange(target), { busy, error, locate } = useLocate();
  return <div className="row" style={{ justifyContent: 'center' }}><button type="button" className="btn" disabled={busy} onClick={() => locate(at => change({ ...at, km: NEAR_KM }))}><Icon name="pin" />{busy ? t('جارٍ التحديد…') : t('القريب مني')}</button>{error && <span className="err" role="alert">{error}</span>}</div>;
}
