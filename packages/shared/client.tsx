'use client';
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { LANG_COOKIE, translator, type Lang, type T } from './text';

// ---- language ----

const LangContext = createContext<Lang>('ar');
export const LangProvider = ({ lang, children }: { lang: Lang; children: ReactNode }) => <LangContext value={lang}>{children}</LangContext>;
export function useT() {
  const lang = useContext(LangContext);
  return useMemo(() => ({ lang, t: translator(lang) }), [lang]);
}

export function LangSwitch() {
  const { lang } = useT(), router = useRouter(), other = lang === 'ar' ? 'tr' : 'ar';
  function change() {
    document.cookie = `${LANG_COOKIE}=${other}; Path=/; Max-Age=31536000; SameSite=Lax`;
    router.refresh(); // the layout reads the cookie and renders everything in the new language
  }
  return <button className="link lang" type="button" lang={other} onClick={change}>{other === 'tr' ? 'Türkçe' : <Arabic />}</button>;
}
const Arabic = () => <>{'\u0627\u0644\u0639\u0631\u0628\u064a\u0629'}</>;

// ---- calling the API ----

export class ApiError extends Error {
  readonly status: number; readonly detail?: string; readonly errors: Record<string, string[]>;
  constructor(status: number, body?: { detail?: string; errors?: Record<string, string[]> }) { super(`API ${status}`); this.status = status; this.detail = body?.detail; this.errors = body?.errors ?? {}; }
}
export type Api = <R = void>(method: string, url: string, body?: unknown) => Promise<R>;

async function call<R>(lang: Lang, method: string, url: string, body?: unknown, signal?: AbortSignal): Promise<R> {
  const form = body instanceof FormData;
  const headers: Record<string, string> = { 'X-Requested-With': 'web', 'X-Lang': lang, ...(!form && body !== undefined && { 'Content-Type': 'application/json' }) };
  let r: Response;
  try { r = await fetch(url, { method, headers, signal, body: form ? body : body === undefined ? undefined : JSON.stringify(body) }); }
  catch (e) { if (signal?.aborted) throw e; throw new ApiError(0); }
  const text = await r.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { /* an error page, not from the API */ }
  if (!r.ok) throw new ApiError(r.status, (data ?? undefined) as { detail?: string } | undefined);
  return data as R;
}
export function useApi(): Api {
  const { lang } = useT();
  return useCallback((method, url, body) => call(lang, method, url, body), [lang]);
}

export function errorText(t: T, e: unknown): string {
  if (!(e instanceof ApiError)) return t('حدث خطأ. حاول مرة ثانية.');
  if (e.status === 0 || e.status >= 500) return t('تعذّر الاتصال بالخادم. حاول بعد قليل.');
  if (e.status === 429) return t('محاولات كثيرة. انتظر دقيقة ثم حاول.');
  const errors = Object.values(e.errors).flat();
  if (errors.length) return errors.join('\n');
  if (e.detail) return e.detail;
  if (e.status === 401) return t('انتهت الجلسة. سجّل الدخول من جديد.');
  if (e.status === 404) return t('غير موجود.');
  return t('حدث خطأ. حاول مرة ثانية.');
}
/** Field name to message, for showing errors next to inputs. */
export const fieldErrors = (e: unknown): Record<string, string> => (e instanceof ApiError ? Object.fromEntries(Object.entries(e.errors).map(([k, v]) => [k, v[0]])) : {});

/** GETs a URL, and again when it changes or after reload(). A null URL loads nothing. */
export function useLoad<R>(url: string | null) {
  const { lang, t } = useT(), [tick, setTick] = useState(0);
  const [state, setState] = useState<{ data: R | null; error: unknown; loading: boolean }>({ data: null, error: null, loading: url !== null });
  useEffect(() => {
    if (url === null) return;
    const stop = new AbortController();
    call<R>(lang, 'GET', url, undefined, stop.signal).then(
      data => { if (!stop.signal.aborted) setState({ data, error: null, loading: false }); },
      error => { if (!stop.signal.aborted) setState({ data: null, error, loading: false }); });
    return () => stop.abort();
  }, [url, tick, lang]);
  return { ...state, error: state.error ? errorText(t, state.error) : '', setData: (data: R) => setState({ data, error: null, loading: false }), reload: () => setTick(n => n + 1) };
}

// ---- small parts ----

export function Pager({ page, count, go }: { page: number; count: number; go: (page: number) => void }) {
  const { t } = useT();
  if (count <= 1) return null;
  return (
    <nav className="pager" aria-label={t('الصفحات')}>
      <button className="btn" type="button" disabled={page <= 1} onClick={() => go(page - 1)}>{t('السابق')}</button>
      <span>{t('صفحة')} {page} {t('من')} {count}</span>
      <button className="btn" type="button" disabled={page >= count} onClick={() => go(page + 1)}>{t('التالي')}</button>
    </nav>);
}
export const Bad = ({ text }: { text: string }) => (text ? <p className="note bad pre" role="alert">{text}</p> : null);
