'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Icon, Logo, type IconName } from './ui';
import { Bad, errorText, LangSwitch, useApi, useLoad, useT } from './client';

interface Me { fullName: string; email: string }
const MeContext = createContext<Me | null>(null);
export const useMe = () => useContext(MeContext);

export type MenuItem = [href: string, label: string, icon: IconName];
/** Menu for a signed-in area: beside the page, or along the bottom on a phone. Without a session it goes to the login page. The API checks every request itself. */
export function Area({ base, title, menu, count, children }: { base: string; title: string; menu: MenuItem[]; count?: { href: string; url: string; field: string }; children: ReactNode }) {
  const { t } = useT(), api = useApi(), router = useRouter(), path = usePathname(), me = useLoad<Me>(`${base}/me`), counts = useLoad<Record<string, number>>(count && me.data ? `${count.url}?at=${encodeURIComponent(path)}` : null);
  const out = !me.loading && !me.data;
  useEffect(() => { if (out) router.replace('/login'); }, [out, router]);
  if (!me.data) return null;
  async function logout() { await api('POST', `${base}/logout`).catch(() => {}); router.replace('/login'); }
  const on = (href: string) => (href === '/' ? path === '/' : path.startsWith(href)), waiting = count ? counts.data?.[count.field] ?? 0 : 0;
  return (
    <MeContext value={me.data}><div className="area">
      <header className="side">
        <a className="brand" href="/" title={t('افتح موقع العرض')}><Logo size={30} />{t(title)}</a>
        <nav aria-label={t('القائمة')}>{menu.map(([href, label, icon]) => <Link key={href} href={href} className={on(href) ? 'on' : ''} aria-current={on(href) ? 'page' : undefined}><Icon name={icon} />{t(label)}{count?.href === href && waiting > 0 && <span className="count">{waiting}</span>}</Link>)}</nav>
        <div className="who"><span className="me">{me.data.fullName}</span><LangSwitch /><button className="link" type="button" onClick={logout} style={{ textAlign: 'start' }}>{t('خروج')}</button></div>
      </header>
      <main className="wrap">{children}</main>
    </div></MeContext>);
}

/** The login is the door of a shop. */
export function Door({ title, brand = 'Bulut', children }: { title: string; brand?: string; children: ReactNode }) {
  return (
    <main className="door-in">
      <div className="wrap row between" style={{ paddingBlock: 18 }}><a className="brand" href="/"><Logo />{brand}</a><LangSwitch /></div>
      <div className="auth">
        <div className="face"><h1>{title}</h1></div>
        <div className="awning" aria-hidden="true">{Array.from({ length: 13 }, (_, i) => <i key={i} />)}</div>
        {children}
      </div>
      <div className="pavement" aria-hidden="true" />
    </main>);
}

export function LoginForm({ base, title, brand, home, registerTitle, registerHome = home }: { base: string; brand?: string; title: string; home: string; registerTitle?: string; registerHome?: string }) {
  const { t } = useT(), api = useApi(), router = useRouter();
  const [isNew, setNew] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setError('');
    try { await api('POST', `${base}/${isNew ? 'register' : 'login'}`, Object.fromEntries(new FormData(e.currentTarget))); router.replace(isNew ? registerHome : home); }
    catch (x) { setError(errorText(t, x)); setBusy(false); }
  }
  return <Door brand={brand} title={t(isNew && registerTitle ? registerTitle : title)}>
        <form className="stack" onSubmit={submit}>
          {isNew && <label>{t('الاسم الكامل')}<input name="fullName" autoComplete="name" maxLength={120} required /></label>}
          <label>{t('البريد الإلكتروني')}<input name="email" type="email" className="ltr" autoComplete="email" required /></label>
          <label>{t('كلمة المرور')}<input name="password" type="password" className="ltr" autoComplete={isNew ? 'new-password' : 'current-password'} required />
            {isNew && <span className="muted small">{t('8 أحرف على الأقل')}</span>}</label>
          <Bad text={error} />
          <button className="btn main" disabled={busy}>{isNew ? t('إنشاء الحساب') : t('دخول')}</button>
          {registerTitle && !isNew && <details className="forgot"><summary>{t('نسيت كلمة المرور؟')}</summary><p className="note">{t('تواصل مع إدارة المنصة، وسترسل لك رابطاً تختار منه كلمة مرور جديدة.')}</p></details>}
          {registerTitle && <button className="link" type="button" onClick={() => { setNew(!isNew); setError(''); }}>{isNew ? t('عندي حساب') : t('ما عندي حساب، أريد فتح متجر')}</button>}
        </form>
  </Door>;
}
