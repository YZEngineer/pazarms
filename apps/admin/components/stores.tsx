'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Bad, errorText, Pager, useApi, useLoad, useT } from '@bulut/shared/client';
import { pageCount, qs, type Page, type StoreStatus } from '@bulut/shared/types';
import { AutoApprove } from './auto-approve';
import { STATUS } from './status';

interface AdminStore { id: string; sellerStoreId: string | null; source: string; name: string; slug: string; city: string; phone: string | null; status: StoreStatus; ownerName: string | null; ownerEmail: string | null; productCount: number; createdAt: string }

/** The status filter lives in the address, so the dashboard can link to it. */
export function Stores({ status }: { status: string }) {
  const { t } = useT(), api = useApi(), router = useRouter();
  const [q, setQ] = useState(''), [page, setPage] = useState(1), [error, setError] = useState(''), [link, setLink] = useState<{ store: string; url: string; copied?: boolean } | null>(null);
  const list = useLoad<Page<AdminStore>>('/api/admin/stores' + qs({ status, q, page })), d = list.data;
  async function set(x: AdminStore, to: StoreStatus) {
    if (to === 'Inactive' && !confirm(t('إيقاف "{0}"؟ لن يظهر المتجر ولا منتجاته للزوار.', x.name))) return;
    setError('');
    try { await api('PUT', `/api/admin/stores/${x.id}/status`, { status: to }); list.reload(); } catch (e) { setError(errorText(t, e)); }
  }
  async function newPassword(x: AdminStore) {
    setError(''); setLink(null);
    try { const { path } = await api<{ path: string }>('POST', `/api/admin/stores/${x.id}/password-link`, {}); setLink({ store: x.name, url: location.origin + path }); scrollTo({ top: 0 }); } catch (e) { setError(errorText(t, e)); }
  }
  async function remove(x: AdminStore) {
    if (!confirm(t('حذف متجر "{0}" وكل منتجاته ({1}) نهائياً؟ لا يمكن التراجع عن الحذف.', x.name, x.productCount))) return;
    setError('');
    try { await api('DELETE', `/api/admin/stores/${x.id}`); list.reload(); } catch (e) { setError(errorText(t, e)); }
  }
  return <>
    <h1>{t('المتاجر')}</h1>
    <AutoApprove />
    <div className="row">
      {[['', 'الكل'], ...Object.entries(STATUS)].map(([value, label]) => <button key={value} type="button" className={status === value ? 'chip on' : 'chip'} aria-pressed={status === value} onClick={() => { setPage(1); router.push('/stores' + qs({ status: value })); }}>{t(label)}</button>)}
      <form className="row" role="search" style={{ marginInlineStart: 'auto' }} onSubmit={e => { e.preventDefault(); setQ(String(new FormData(e.currentTarget).get('q')).trim()); setPage(1); }}>
        <input name="q" type="search" aria-label={t('ابحث باسم المتجر أو البريد')} placeholder={t('اسم المتجر أو البريد')} style={{ width: 220 }} /><button className="btn">{t('بحث')}</button></form>
    </div>
    <Bad text={error || list.error} />
    {link && <div className="note good stack" role="status"><p>{t('أرسل هذا الرابط لصاحب متجر "{0}" فقط. يعمل مرة واحدة خلال 24 ساعة، ويختار منه كلمة مرور جديدة.', link.store)}</p><code className="key ltr">{link.url}</code>
      <div className="row"><button type="button" className="btn" onClick={() => navigator.clipboard.writeText(link.url).then(() => setLink({ ...link, copied: true }), () => {})}>{link.copied ? t('تم النسخ') : t('نسخ الرابط')}</button><button type="button" className="link" onClick={() => setLink(null)}>{t('إخفاء')}</button></div></div>}
    {d && (d.items.length > 0
      ? <div className="scroll panel" style={{ padding: 0 }}><table className="cards">
          <thead><tr><th>{t('المتجر')}</th><th>{t('صاحب المتجر')}</th><th>{t('المنتجات')}</th><th>{t('التسجيل')}</th><th>{t('الحالة')}</th><th>{t('إجراءات')}</th></tr></thead>
          <tbody>{d.items.map(x => <tr key={x.id}>
            <td><b>{x.name}</b><br /><span className="muted small">{x.city}{x.source === 'pazar' && ' · Pazar'}</span></td>
            <td>{x.ownerEmail ? <>{x.ownerName}<br /><span className="muted small ltr">{x.ownerEmail}</span><br /><button type="button" className="link small" onClick={() => newPassword(x)}>{t('رابط كلمة مرور جديدة')}</button></> : <span className="muted small">{t('التطبيق:')} <span className="ltr">{x.source}</span></span>}</td>
            <td>{x.productCount}{x.sellerStoreId && x.source !== 'pazar' && <> <Link className="small" href={'/products/new' + qs({ store: x.sellerStoreId })}>{t('إضافة منتج')}</Link></>}</td><td className="small">{x.createdAt.slice(0, 10)}</td><td><span className={x.status === 'Active' ? 'sign' : 'sign off'}>{t(STATUS[x.status])}</span></td>
            <td><div className="row" style={{ flexWrap: 'nowrap' }}>{x.status !== 'Active' && <button className="btn main" type="button" onClick={() => set(x, 'Active')}>{x.source === 'pazar' ? t('إظهار في Bulut') : x.status === 'Pending' ? t('موافقة') : t('تفعيل')}</button>}
              {x.status !== 'Inactive' && <button className="btn danger" type="button" onClick={() => set(x, 'Inactive')}>{x.source === 'pazar' ? t('إخفاء من Bulut') : t('إيقاف')}</button>}
              <button className="link danger" type="button" aria-label={`${t('حذف')}: ${x.name}`} onClick={() => remove(x)}>{t('حذف')}</button></div></td></tr>)}</tbody></table></div>
      : <p className="empty">{t('لا توجد متاجر هنا.')}</p>)}
    {d && <Pager page={d.pageNumber} count={pageCount(d)} go={setPage} />}
  </>;
}
