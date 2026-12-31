'use client';
import { useState, type FormEvent } from 'react';
import { Bad, errorText, useApi, useLoad, useT } from '@bulut/shared/client';
import type { Category } from '@bulut/shared/types';

export function Categories() {
  const { t } = useT(), api = useApi(), list = useLoad<Category[]>('/api/public/categories'), [error, setError] = useState('');
  async function run(method: string, url: string, body?: object) {
    setError('');
    try { await api(method, '/api/admin/categories' + url, body); list.reload(); return true; } catch (e) { setError(errorText(t, e)); return false; }
  }
  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget, sortOrder = Math.max(-1, ...(list.data ?? []).map(c => c.sortOrder)) + 1;
    if (await run('POST', '', { ...Object.fromEntries(new FormData(form)), sortOrder })) form.reset();
  }
  return <>
    <h1>{t('التصنيفات')}</h1>
    <form className="panel row" onSubmit={add} style={{ alignItems: 'end' }}>
      <h2 style={{ flexBasis: '100%' }}>{t('تصنيف جديد')}</h2>
      <label style={{ flex: '1 1 180px' }}>{t('الاسم بالعربي')}<input name="name" dir="rtl" maxLength={80} required /></label>
      <label style={{ flex: '1 1 180px' }}>{t('الاسم بالتركي')}<input name="nameTr" dir="ltr" maxLength={80} /></label><button className="btn main">{t('إضافة')}</button></form>
    <Bad text={error || list.error} />
    {list.data && (list.data.length > 0
      ? <div className="scroll panel" style={{ padding: 0 }}><table>
          <thead><tr><th>{t('الاسم بالعربي')}</th><th>{t('الاسم بالتركي')}</th><th>{t('الترتيب')}</th><th>{t('إجراءات')}</th></tr></thead>
          <tbody>{list.data.map(c => <Row key={c.id} c={c} save={body => run('PUT', '/' + c.id, body)} remove={() => { if (confirm(t('حذف تصنيف "{0}"؟', c.name))) void run('DELETE', '/' + c.id); }} />)}</tbody></table></div>
      : <p className="empty">{t('لا توجد تصنيفات بعد. أضف أول تصنيف.')}</p>)}
  </>;
}

function Row({ c, save, remove }: { c: Category; save: (body: object) => void; remove: () => void }) {
  const { t } = useT(), [v, setV] = useState({ name: c.name, nameTr: c.nameTr ?? '', sortOrder: String(c.sortOrder) });
  return <tr>
    <td><input dir="rtl" style={{ minWidth: 130 }} value={v.name} maxLength={80} aria-label={t('الاسم بالعربي')} onChange={e => setV({ ...v, name: e.target.value })} /></td>
    <td><input dir="ltr" style={{ minWidth: 130 }} value={v.nameTr} maxLength={80} aria-label={t('الاسم بالتركي')} onChange={e => setV({ ...v, nameTr: e.target.value })} /></td>
    <td><input type="number" style={{ width: 90 }} value={v.sortOrder} aria-label={t('الترتيب')} onChange={e => setV({ ...v, sortOrder: e.target.value })} /></td>
    <td style={{ whiteSpace: 'nowrap' }}><button className="btn" type="button" onClick={() => save({ ...v, sortOrder: Number(v.sortOrder) })}>{t('حفظ')}</button> <button className="link danger" type="button" onClick={remove}>{t('حذف')}</button></td></tr>;
}
