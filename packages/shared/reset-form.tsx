'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Bad, errorText, useApi, useT } from './client';
import { Door } from './login';

/** Opened from the link the admin sent. The token stays after the #. */
export function ResetForm({ base, brand }: { base: string; brand?: string }) {
  const { t } = useT(), api = useApi(), router = useRouter(), [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError('');
    try { await api('POST', base + '/reset', { token: location.hash.slice(1), password: new FormData(e.currentTarget).get('password') }); router.replace('/products'); }
    catch (x) { setError(errorText(t, x)); setBusy(false); }
  }
  return <Door brand={brand} title={t('كلمة مرور جديدة')}><form className="stack" onSubmit={submit}>
    <label>{t('كلمة المرور الجديدة')}<input name="password" type="password" className="ltr" autoComplete="new-password" minLength={8} maxLength={128} required /><span className="muted small">{t('8 أحرف على الأقل')}</span></label>
    <Bad text={error} />
    <button className="btn main" disabled={busy}>{t('حفظ والدخول')}</button>
    <Link className="link" href="/login">{t('رجوع')}</Link>
  </form></Door>;
}
