'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Bad, errorText, Pager, useApi, useLoad, useT } from '@bulut/shared/client';
import { ExcelImport } from '@bulut/shared/excel-import';
import { priceText } from '@bulut/shared/text';
import { pageCount, qs, type OwnerProduct, type OwnerStore, type Page } from '@bulut/shared/types';
import { Icon, Photo, Sign } from '@bulut/shared/ui';

interface Summary { products: number; available: number; noPrice: number; noImage: number }

/** Every product with its quantity. Selling or receiving one piece is one press; larger changes are on the product's page. */
export function StockList() {
  const { t, lang } = useT(), api = useApi();
  const [q, setQ] = useState(''), [page, setPage] = useState(1), [only, setOnly] = useState(''), [message, setMessage] = useState({ text: '', ok: true }), [busy, setBusy] = useState('');
  const store = useLoad<OwnerStore | null>('/api/pazar/store'), list = useLoad<Page<OwnerProduct>>('/api/pazar/products' + qs({ q, only, page })), sum = useLoad<Summary>('/api/pazar/summary');
  const say = (text: string, ok: boolean) => setMessage({ text, ok });

  async function move(p: OwnerProduct, change: number) {
    setBusy(p.id); say('', true);
    try {
      const now = await api<OwnerProduct>('PATCH', `/api/pazar/products/${p.id}/quantity`, { change });
      if (list.data) list.setData({ ...list.data, items: list.data.items.map(x => (x.id === p.id ? now : x)) });
      if (now.isAvailable !== p.isAvailable) sum.reload();
    } catch (e) { say(errorText(t, e), false); list.reload(); }
    setBusy('');
  }
  async function remove(p: OwnerProduct) {
    if (!confirm(t('حذف "{0}" نهائياً؟', p.name))) return;
    try {
      await api('DELETE', `/api/pazar/products/${p.id}`);
      say(t('تم حذف "{0}".', p.name), true);
      if (list.data?.items.length === 1 && page > 1) setPage(page - 1); else list.reload();
      sum.reload();
    } catch (e) { say(errorText(t, e), false); }
  }

  const s = store.data, d = list.data;
  return <>
    <div className="row between"><h1>{t('المخزون')}</h1><div className="row">{s?.status === 'Active' && s.slug && <a className="btn" target="_blank" href={`/stores/${encodeURIComponent(s.slug)}`}><Icon name="eye" />{t('متجرك على Bulut')}</a>}{s && <Link className="btn main" href="/products/new"><Icon name="plus" />{t('إضافة منتج')}</Link>}</div></div>
    <Bad text={store.error} />
    {!store.loading && !store.error && !s && <p className="note">{t('أضف')} <Link href="/store">{t('معلومات متجرك')}</Link> {t('أولاً، ثم أضف المنتجات.')}</p>}
    {s && s.status !== 'Active' && <p className="note">{t('منتجاتك لا تظهر على Bulut حالياً. إدارة المنصة هي التي تختار ذلك، ومخزونك يعمل كالمعتاد.')}</p>}
    {message.text && <p className={`note pre ${message.ok ? 'good' : 'bad'}`} role="status">{message.text}</p>}
    {s && sum.data && sum.data.products > 0 && <div className="stats">{([['', 'كل المنتجات', sum.data.products], ['off', 'نفد من المخزون', sum.data.products - sum.data.available], ['noImage', 'بدون صورة', sum.data.noImage], ['noPrice', 'بدون سعر', sum.data.noPrice]] as const).map(([key, label, n]) =>
      <button key={key} type="button" className={key === 'off' && n > 0 ? 'stat todo' : 'stat'} aria-pressed={only === key} onClick={() => { setOnly(key); setPage(1); }}><b>{n}</b><span>{t(label)}</span></button>)}</div>}
    {s && <>
      <ExcelImport stock base="/api/pazar" say={say} done={() => { setPage(1); list.reload(); sum.reload(); }} />
      {/* A barcode reader types the code and then Enter; the text is selected so the next scan replaces it. */}
      <form className="row" role="search" onSubmit={e => { e.preventDefault(); const f = e.currentTarget.elements.namedItem('q') as HTMLInputElement; setQ(f.value.trim()); setPage(1); f.select(); }}>
        <input name="q" type="search" autoComplete="off" aria-label={t('ابحث بالاسم أو الباركود')} placeholder={t('ابحث بالاسم أو الباركود')} style={{ flex: '1 1 220px', width: 'auto' }} /><button className="btn">{t('بحث')}</button>
      </form>
    </>}
    <Bad text={list.error} />
    {d && (d.items.length > 0
      ? <div className="scroll panel" style={{ padding: 0 }}><table className="cards">
          <thead><tr><th>{t('المنتج')}</th><th>{t('السعر')}</th><th>{t('الكمية')}</th><th>{t('على Bulut')}</th><th>{t('إجراءات')}</th></tr></thead>
          <tbody>{d.items.map(p => <tr key={p.id}>
            <td><div className="row" style={{ flexWrap: 'nowrap' }}><Photo small src={p.images[0]?.url} name={p.name} /><div><Link href={`/products/${p.id}`}>{p.name}</Link>{p.barcode && <><br /><span className="muted small ltr">{p.barcode}</span></>}</div></div></td>
            <td>{p.price === null ? t('بدون سعر') : priceText(lang, p.price)}</td>
            <td><div className="row count-it" role="group" aria-label={`${t('الكمية')}: ${p.name}`}>
              <button className="round" type="button" disabled={busy === p.id || !p.quantity} aria-label={`${t('بيع قطعة')}: ${p.name}`} title={t('بيع قطعة')} onClick={() => move(p, -1)}><Icon name="minus" /></button>
              <b aria-live="polite">{p.quantity}</b>
              <button className="round" type="button" disabled={busy === p.id} aria-label={`${t('إضافة قطعة')}: ${p.name}`} title={t('إضافة قطعة')} onClick={() => move(p, 1)}><Icon name="plus" /></button></div></td>
            <td><Sign lang={lang} available={p.isAvailable} /></td>
            <td><div className="row" style={{ flexWrap: 'nowrap' }}><Link className="btn tiny" href={`/products/${p.id}`}>{t('تعديل')}</Link><button className="link danger" type="button" onClick={() => remove(p)}>{t('حذف')}</button></div></td></tr>)}</tbody></table></div>
      : s && <p className="empty">{q || only ? t('لا توجد نتائج.') : t('لا توجد منتجات بعد. أضف أول منتج، أو ارفع ملف Excel.')}</p>)}
    {d && <Pager page={d.pageNumber} count={pageCount(d)} go={setPage} />}
  </>;
}
