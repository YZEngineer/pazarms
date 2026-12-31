'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Bad, errorText, Pager, useApi, useLoad, useT } from '@bulut/shared/client';
import { priceText } from '@bulut/shared/text';
import { pageCount, qs, type OwnerProduct, type OwnerStore, type Page, type Promotion } from '@bulut/shared/types';
import { Icon, Photo } from '@bulut/shared/ui';
import { ExcelImport } from '@bulut/shared/excel-import';

interface Summary { products: number; available: number; noPrice: number; noImage: number }

export function ProductList() {
  const { t, lang } = useT(), api = useApi();
  const [q, setQ] = useState(''), [page, setPage] = useState(1), [only, setOnly] = useState(''), [message, setMessage] = useState({ text: '', ok: true });
  const store = useLoad<OwnerStore | null>('/api/owner/store'), list = useLoad<Page<OwnerProduct>>('/api/owner/products' + qs({ q, only, page })), sum = useLoad<Summary>('/api/owner/summary'), promo = useLoad<Promotion | null>('/api/owner/promotion');
  const say = (text: string, ok: boolean) => setMessage({ text, ok });

  async function toggle(p: OwnerProduct) {
    try {
      await api('PATCH', `/api/owner/products/${p.id}/availability`, { isAvailable: !p.isAvailable });
      if (list.data) list.setData({ ...list.data, items: list.data.items.map(x => (x.id === p.id ? { ...x, isAvailable: !p.isAvailable } : x)) });
      sum.reload();
    } catch (e) { say(errorText(t, e), false); }
  }
  async function promote(p: OwnerProduct) {
    if (!confirm(t('ترويج "{0}" لمدة 24 ساعة؟ يمكنك ترويج منتج واحد كل 7 أيام.', p.name))) return;
    try { promo.setData(await api<Promotion>('POST', `/api/owner/products/${p.id}/promote`)); }
    catch (e) { say(errorText(t, e), false); promo.reload(); }
  }
  async function remove(p: OwnerProduct) {
    if (!confirm(t('حذف "{0}" نهائياً؟', p.name))) return;
    try {
      await api('DELETE', `/api/owner/products/${p.id}`);
      say(t('تم حذف "{0}".', p.name), true);
      if (list.data?.items.length === 1 && page > 1) setPage(page - 1); else list.reload();
      sum.reload();
    } catch (e) { say(errorText(t, e), false); }
  }

  const s = store.data, d = list.data, last = promo.data, now = Date.now();
  const ready = !promo.loading && !promo.error && (!last || Date.parse(last.nextAt) <= now), running = last?.productId && Date.parse(last.until) > now ? last : null;
  const when = (x: string) => new Date(x).toLocaleString(lang === 'tr' ? 'tr-TR' : 'ar-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  return <>
    <div className="row between"><h1>{t('منتجاتي')}</h1><div className="row">{s?.status === 'Active' && s.slug && <a className="btn" target="_blank" href={`/stores/${encodeURIComponent(s.slug)}`}><Icon name="eye" />{t('شوف متجرك')}</a>}{s && <Link className="btn main" href="/products/new"><Icon name="plus" />{t('إضافة منتج')}</Link>}</div></div>
    <Bad text={store.error} />
    {!store.loading && !store.error && !s && <p className="note">{t('أضف')} <Link href="/store">{t('معلومات متجرك')}</Link> {t('أولاً، ثم أضف المنتجات.')}</p>}
    {s?.status === 'Pending' && <p className="note">{t('متجرك بانتظار الموافقة. منتجاتك محفوظة وستظهر للزوار بعدها.')}</p>}
    {s?.status === 'Inactive' && <p className="note bad">{t('متجرك متوقف حالياً ولا يظهر للزوار. تواصل مع إدارة المنصة.')}</p>}
    {message.text && <p className={`note pre ${message.ok ? 'good' : 'bad'}`} role="status">{message.text}</p>}
    {s && sum.data && sum.data.products > 0 && <div className="stats">{([['', 'كل المنتجات', sum.data.products], ['off', 'غير متوفر', sum.data.products - sum.data.available], ['noImage', 'بدون صورة', sum.data.noImage], ['noPrice', 'بدون سعر', sum.data.noPrice]] as const).map(([key, label, n]) =>
      <button key={key} type="button" className={key === 'noImage' && n > 0 ? 'stat todo' : 'stat'} aria-pressed={only === key} onClick={() => { setOnly(key); setPage(1); }}><b>{n}</b><span>{t(label)}</span></button>)}</div>}
    {s && <>
      <ExcelImport base="/api/owner" say={say} done={() => { setPage(1); list.reload(); sum.reload(); }} />
      <form className="row" role="search" onSubmit={e => { e.preventDefault(); setQ(String(new FormData(e.currentTarget).get('q')).trim()); setPage(1); }}>
        <input name="q" type="search" aria-label={t('ابحث في منتجاتك')} placeholder={t('ابحث في منتجاتك')} style={{ flex: '1 1 220px', width: 'auto' }} /><button className="btn">{t('بحث')}</button>
      </form>
    </>}
    {s?.status === 'Active' && d && d.items.length > 0 && !promo.loading && !promo.error && <p className="note">{ready ? t('يمكنك الآن ترويج منتج واحد لمدة 24 ساعة. سيظهر في الصفحة الرئيسية.') : <>{running && t('"{0}" مُروَّج حتى {1}.', running.productName ?? '', when(running.until))} {t('الترويج القادم متاح من {0}.', when(last!.nextAt))}</>}</p>}
    <Bad text={list.error} />
    {d && (d.items.length > 0
      ? <div className="scroll panel" style={{ padding: 0 }}><table className="cards">
          <thead><tr><th>{t('المنتج')}</th><th>{t('السعر')}</th><th>{t('متوفر')}</th><th>{t('إجراءات')}</th></tr></thead>
          <tbody>{d.items.map(p => <tr key={p.id}>
            <td><div className="row" style={{ flexWrap: 'nowrap' }}><Photo small src={p.images[0]?.url} name={p.name} /><Link href={`/products/${p.id}`}>{p.name}</Link></div></td>
            <td>{p.price === null ? t('بدون سعر') : priceText(lang, p.price)}</td>
            <td><label className="check switch"><input type="checkbox" checked={p.isAvailable} aria-label={`${t('متوفر:')} ${p.name}`} onChange={() => toggle(p)} />{p.isAvailable ? t('متوفر') : t('غير متوفر')}</label></td>
            <td>{ready && s?.status === 'Active' && p.isAvailable && <button className="link" type="button" onClick={() => promote(p)}>{t('روّج 24 ساعة')}</button>} <button className="link danger" type="button" onClick={() => remove(p)}>{t('حذف')}</button></td></tr>)}</tbody></table></div>
      : s && <p className="empty">{q || only ? t('لا توجد نتائج.') : t('لا توجد منتجات بعد. أضف أول منتج، أو ارفع ملف Excel.')}</p>)}
    {d && <Pager page={d.pageNumber} count={pageCount(d)} go={setPage} />}
  </>;
}
