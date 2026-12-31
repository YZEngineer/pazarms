'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Bad, errorText, Pager, useApi, useLoad, useT } from '@bulut/shared/client';
import { priceText } from '@bulut/shared/text';
import { pageCount, qs, type Page, type StoreStatus } from '@bulut/shared/types';
import { Icon, Photo, Sign } from '@bulut/shared/ui';
import { STATUS } from './status';

/** sellerProductId is null when another program sent the product: it changes there. */
interface AdminProduct { id: string; sellerProductId: string | null; source: string; name: string; price: number | null; isAvailable: boolean; storeName: string; storeStatus: StoreStatus; imageUrl: string | null }

export function Products() {
  const { t, lang } = useT(), api = useApi(), [q, setQ] = useState(''), [page, setPage] = useState(1), [bad, setBad] = useState('');
  const { data: d, error, reload } = useLoad<Page<AdminProduct>>('/api/admin/products' + qs({ q, page }));
  async function remove(x: AdminProduct) {
    if (!confirm(t('حذف "{0}" من متجر "{1}" نهائياً؟', x.name, x.storeName))) return;
    setBad('');
    try { await api('DELETE', '/api/admin/products/' + x.sellerProductId); if (d?.items.length === 1 && page > 1) setPage(page - 1); else reload(); } catch (e) { setBad(errorText(t, e)); }
  }
  return <>
    <div className="row between"><h1>{t('المنتجات')}</h1><Link className="btn main" href="/products/new"><Icon name="plus" />{t('إضافة منتج')}</Link></div>
    <form className="row" role="search" onSubmit={e => { e.preventDefault(); setQ(String(new FormData(e.currentTarget).get('q')).trim()); setPage(1); }}>
      <input name="q" type="search" aria-label={t('ابحث باسم المنتج أو المتجر')} placeholder={t('اسم المنتج أو المتجر')} style={{ flex: '1 1 220px', width: 'auto' }} /><button className="btn">{t('بحث')}</button></form>
    <Bad text={bad || error} />
    {d && (d.items.length > 0
      ? <div className="scroll panel" style={{ padding: 0 }}><table className="cards">
          <thead><tr><th>{t('المنتج')}</th><th>{t('المتجر')}</th><th>{t('السعر')}</th><th>{t('التوفر')}</th><th>{t('إجراءات')}</th></tr></thead>
          <tbody>{d.items.map(x => <tr key={x.id}>
            <td><div className="row" style={{ flexWrap: 'nowrap' }}><Photo small src={x.imageUrl} name={x.name} />{x.sellerProductId ? <Link href={'/products/' + x.sellerProductId}>{x.name}</Link> : x.name}</div></td>
            <td>{x.storeName}{x.storeStatus !== 'Active' && <><br /><span className="muted small">{t(STATUS[x.storeStatus])}</span></>}</td>
            <td>{x.price === null ? t('بدون سعر') : priceText(lang, x.price)}</td><td><Sign lang={lang} available={x.isAvailable} /></td>
            <td>{x.sellerProductId ? <div className="row" style={{ flexWrap: 'nowrap' }}><Link className="btn" href={'/products/' + x.sellerProductId}>{t('تعديل')}</Link><button className="link danger" type="button" onClick={() => remove(x)}>{t('حذف')}</button></div> : <span className="muted small">{t('يُعدّل من التطبيق:')} <span className="ltr">{x.source}</span></span>}</td></tr>)}</tbody></table></div>
      : <p className="empty">{t('لا توجد منتجات.')}</p>)}
    {d && <Pager page={d.pageNumber} count={pageCount(d)} go={setPage} />}
  </>;
}
