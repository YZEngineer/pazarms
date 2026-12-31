'use client';
import Link from 'next/link';
import { useState } from 'react';
import { Bad, useLoad, useT } from '@bulut/shared/client';
import { ProductForm } from '@bulut/shared/product-form';
import { qs, type Page } from '@bulut/shared/types';

interface Store { id: string; source: string; sellerStoreId: string | null; name: string; city: string }

/** First the store, then the same form the seller uses. */
export function NewProduct({ store }: { store: string }) {
  const { t } = useT(), [q, setQ] = useState(''), list = useLoad<Page<Store>>(store ? null : '/api/admin/stores' + qs({ q, size: 60 }));
  if (store) return <ProductForm area="admin" storeId={store} />;
  const mine = list.data?.items.filter(s => s.sellerStoreId && s.source !== 'pazar');
  return <>
    <h1>{t('إضافة منتج')}</h1>
    <section className="panel stack"><h2>{t('لأي متجر؟')}</h2>
      <form className="row" role="search" onSubmit={e => { e.preventDefault(); setQ(String(new FormData(e.currentTarget).get('q')).trim()); }}>
        <input name="q" type="search" aria-label={t('ابحث باسم المتجر أو البريد')} placeholder={t('اسم المتجر أو البريد')} style={{ flex: '1 1 220px', width: 'auto' }} /><button className="btn">{t('بحث')}</button></form>
      <Bad text={list.error} />
      {mine && (mine.length > 0 ? <div className="row">{mine.map(s => <Link key={s.id} className="btn" href={'/products/new' + qs({ store: s.sellerStoreId })}>{s.name} <span className="muted small">{s.city}</span></Link>)}</div> : <p className="muted">{t('لا توجد متاجر هنا.')}</p>)}
    </section>
  </>;
}
