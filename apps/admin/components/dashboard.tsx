'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Bad, errorText, useApi, useLoad, useT } from '@bulut/shared/client';
import { categoryName } from '@bulut/shared/text';
import type { Page } from '@bulut/shared/types';
import { Icon, shopColour } from '@bulut/shared/ui';
import { AutoApprove } from './auto-approve';

interface Stats { stores: number; pendingStores: number; activeStores: number; inactiveStores: number; products: number; availableProducts: number; categories: number; waitingChanges: number; topCategories: { name: string; nameTr: string | null; products: number }[] }

interface Waiting { id: string; name: string; slug: string; city: string; phone: string | null; ownerName: string | null; source: string; productCount: number; createdAt: string }

/** First what needs a decision, then the numbers. */
export function Dashboard() {
  const { t, lang } = useT(), api = useApi(), stats = useLoad<Stats>('/api/admin/stats'), wait = useLoad<Page<Waiting>>('/api/admin/stores?status=Pending&size=5'), [bad, setBad] = useState(''), s = stats.data;
  async function approve(x: Waiting) {
    setBad('');
    try { await api('PUT', `/api/admin/stores/${x.id}/status`, { status: 'Active' }); wait.reload(); stats.reload(); } catch (e) { setBad(errorText(t, e)); }
  }
  return <>
    <div className="row between"><h1>{t('الإحصائيات')}</h1><a className="btn" href="/" target="_blank"><Icon name="eye" />{t('افتح موقع العرض')}</a></div>
    <Bad text={bad || stats.error || wait.error} />
    {wait.data && <section className="panel stack"><h2>{t('بانتظار موافقتك')}</h2><AutoApprove />
      {wait.data.items.length > 0 ? <ul className="list">{wait.data.items.map(x => <li key={x.id}>
        <span className="photo sq" style={{ background: shopColour(x.slug), color: '#fff' }} aria-hidden="true">{[...x.name][0]}</span>
        <div className="grow"><b>{x.name}</b><p className="muted small">{x.city}{t('،')} {t('المنتجات:')} {x.productCount}</p></div>
        <div className="muted small">{x.ownerName ?? <span className="ltr">{x.source}</span>}<br /><span className="ltr">{x.phone}</span></div>
        <button className="btn main tiny" type="button" onClick={() => approve(x)}>{t('موافقة')}</button></li>)}</ul> : <p className="muted">{t('لا يوجد شيء ينتظر. كل المتاجر الجديدة تمت مراجعتها.')}</p>}
      {wait.data.total > wait.data.items.length && <div><Link className="more" href="/stores?status=Pending">{t('كل المتاجر المنتظرة')} ({wait.data.total})</Link></div>}
    </section>}
    {s && <>
      {s.waitingChanges > 0 && <p className="note">{t('تغييرات بانتظار الوصول لموقع العرض:')} {s.waitingChanges}. {t('تُرسل تلقائياً.')}</p>}
      <div className="stats">
        <Link className="stat" href="/stores?status=Active"><b>{s.activeStores}</b><span>{t('المتاجر المفعّلة')}</span><span className="muted small">{t('من أصل')} {s.stores}</span></Link>
        <Link className="stat" href="/products"><b>{s.products}</b><span>{t('المنتجات')}</span><span className="muted small">{t('المتوفر منها:')} {s.availableProducts}</span></Link>
        <Link className="stat" href="/categories"><b>{s.categories}</b><span>{t('التصنيفات')}</span></Link>
        <Link className="stat" href="/stores?status=Inactive"><b>{s.inactiveStores}</b><span>{t('المتاجر المتوقفة')}</span></Link>
      </div>
      <section className="panel stack"><h2>{t('أكثر التصنيفات استخداماً')}</h2>
        {s.topCategories.map(c => <div key={c.name} style={{ '--c': '#2256b8' } as React.CSSProperties}><div className="row between"><span>{categoryName(lang, c)}</span><b>{c.products}</b></div><div className="bar"><i style={{ width: `${100 * c.products / s.topCategories[0].products}%` }} /></div></div>)}
        {!s.topCategories.length && <p className="muted">{t('لا توجد منتجات مصنّفة بعد.')}</p>}
      </section>
    </>}
  </>;
}
