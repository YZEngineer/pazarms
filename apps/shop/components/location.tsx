'use client';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useT } from '@bulut/shared/client';
import { Icon } from '@bulut/shared/ui';
import { useChange } from './change';

/** Asks the browser where the visitor is. Three decimals is about 100 m: enough to search, without putting an exact address in the link. */
export function useLocate() {
  const { t } = useT(), [busy, setBusy] = useState(false), [error, setError] = useState('');
  function locate(found: (at: { lat: string; lng: string }) => void) {
    const stop = (text: string) => { setBusy(false); setError(text); };
    setError('');
    if (!navigator.geolocation) { stop(t('متصفحك لا يدعم تحديد الموقع. اختر المدينة.')); return; }
    setBusy(true);
    navigator.geolocation.getCurrentPosition(p => { setBusy(false); found({ lat: p.coords.latitude.toFixed(3), lng: p.coords.longitude.toFixed(3) }); },
      e => stop(e.code === e.PERMISSION_DENIED ? t('المتصفح يمنع تحديد موقعك. اضغط الرمز بجانب عنوان الصفحة واسمح بالموقع، وتأكد أنه مفعّل في جهازك، ثم جرّب مرة ثانية.')
        : t('لم نتمكن من تحديد موقعك. فعّل الموقع (GPS) في جهازك ثم جرّب مرة ثانية.')), { timeout: 10_000, maximumAge: 300_000 });
  }
  return { busy, error, locate };
}

/** How far "near me" reaches until the visitor chooses another distance. */
export const NEAR_KM = '5';

/** One request for the whole results page: the sort bar, the message and the table cells share its state. */
const Shared = createContext<{ busy: boolean; error: string; nearest: () => void }>({ busy: false, error: '', nearest: () => {} });
export const useNearest = () => useContext(Shared);
export function Located({ children }: { children: ReactNode }) {
  const { busy, error, locate } = useLocate(), change = useChange();
  return <Shared value={{ busy, error, nearest: () => locate(at => change({ ...at, km: NEAR_KM, sort: 'near' })) }}>{children}</Shared>;
}

/** Shown above the results until we know where the visitor is. */
export function LocationNote() {
  const { t } = useT(), { busy, error, nearest } = useNearest(), box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (error) box.current?.scrollIntoView({ block: 'center' }); }, [error]); // the button may be far down in the table
  return <div ref={box} className={error ? 'note bad locate' : 'note locate'}><p role="status">{error || t('فعّل الموقع لترى الأقرب إليك وكم يبعد كل متجر.')}</p>
    <button type="button" className="btn dark tiny" disabled={busy} onClick={nearest}><Icon name="pin" />{busy ? t('جارٍ التحديد…') : t('تفعيل الموقع')}</button></div>;
}

/** In place of the distance while it is unknown. */
export function TurnOn() {
  const { t } = useT(), { busy, nearest } = useNearest();
  return <button type="button" className="link turn-on" disabled={busy} onClick={nearest}>{t('فعّل الموقع')}</button>;
}
