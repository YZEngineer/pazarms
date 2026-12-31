'use client';
import { useState, type FormEvent } from 'react';
import { Bad, errorText, useApi, useLoad, useT } from '@bulut/shared/client';

interface Key { id: string; name: string; source: string | null; prefix: string; createdAt: string; lastUsedAt: string | null; revokedAt: string | null }

export function Keys() {
  const { t } = useT(), api = useApi(), list = useLoad<Key[]>('/api/admin/keys');
  const [write, setWrite] = useState(false), [made, setMade] = useState(''), [error, setError] = useState('');
  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setError(''); setMade('');
    try { setMade((await api<{ key: string }>('POST', '/api/admin/keys', Object.fromEntries(new FormData(form)))).key); form.reset(); setWrite(false); list.reload(); }
    catch (x) { setError(errorText(t, x)); }
  }
  async function stop(k: Key) {
    if (!confirm(t('إيقاف المفتاح "{0}"؟ البرنامج الذي يستخدمه سيتوقف عن الاتصال.', k.name))) return;
    setError('');
    try { await api('DELETE', `/api/admin/keys/${k.id}`); list.reload(); } catch (x) { setError(errorText(t, x)); }
  }
  return <>
    <h1>{t('ربط البرامج')}</h1>
    <p>{t('كل برنامج خارجي يأخذ مفتاحاً خاصاً به. المفتاح يظهر مرة واحدة فقط عند إنشائه.')} <a href="/api/v1/openapi.json" target="_blank">{t('وصف الـ API للمبرمجين (OpenAPI)')}</a></p>
    <form className="panel stack" onSubmit={add}><h2>{t('مفتاح جديد')}</h2>
      <div className="cols">
        <label>{t('اسم البرنامج')}<input name="name" maxLength={80} required /></label>
        <label>{t('الصلاحية')}<select value={write ? 'w' : 'r'} onChange={e => setWrite(e.target.value === 'w')}><option value="r">{t('قراءة فقط')}</option><option value="w">{t('قراءة وإرسال منتجات')}</option></select></label>
        {write && <label>{t('رمز التطبيق')}<input name="source" className="ltr" pattern="[a-z][a-z0-9\-]*" maxLength={40} required /><span className="muted small">{t('مثل inventory أو erp، بأحرف إنجليزية صغيرة')}</span></label>}
      </div>
      {write && <p className="muted small">{t('المفتاح يعدّل متاجر تطبيقه فقط، والمتجر الجديد ينتظر موافقتك.')}</p>}
      <div><button className="btn main">{t('إنشاء المفتاح')}</button></div></form>
    {made && <div className="note good stack" role="status"><p>{t('انسخ المفتاح الآن، لن يظهر مرة ثانية:')}</p><code className="key ltr">{made}</code></div>}
    <Bad text={error || list.error} />
    {list.data && (list.data.length > 0
      ? <div className="scroll panel" style={{ padding: 0 }}><table>
          <thead><tr><th>{t('اسم البرنامج')}</th><th>{t('المفتاح')}</th><th>{t('الصلاحية')}</th><th>{t('آخر استخدام')}</th><th>{t('إجراءات')}</th></tr></thead>
          <tbody>{list.data.map(k => <tr key={k.id}><td>{k.name}</td><td><span className="ltr small">{k.prefix}…</span></td>
            <td>{k.source ? <>{t('قراءة وإرسال منتجات')} <span className="ltr muted">({k.source})</span></> : t('قراءة فقط')}</td><td className="small">{k.lastUsedAt?.slice(0, 10) ?? t('لم يُستخدم بعد')}</td>
            <td>{k.revokedAt ? <span className="sign off">{t('متوقف')}</span> : <button className="link danger" type="button" onClick={() => stop(k)}>{t('إيقاف')}</button>}</td></tr>)}</tbody></table></div>
      : <p className="empty">{t('لا توجد مفاتيح بعد.')}</p>)}
  </>;
}
