'use client';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Bad, errorText, fieldErrors, useApi, useLoad, useT } from './client';
import { shrink } from './shrink';
import type { OwnerStore } from './types';
import { Icon, Photo } from './ui';

/** base: the seller's part of the API, /api/owner or /api/pazar. */
export function StoreForm({ base }: { base: string }) {
  const { t } = useT(), store = useLoad<OwnerStore | null>(base + '/store'), s = store.data;
  return <>
    <h1>{t('معلومات المتجر')}</h1>
    <Bad text={store.error} />
    {!store.loading && !store.error && <>
      {!s && <p className="note">{t('أضف معلومات متجرك لتتمكن من إضافة المنتجات.')}</p>}
      {s?.status === 'Pending' && <p className="note">{t('متجرك بانتظار موافقة إدارة المنصة. يمكنك إضافة منتجاتك من الآن، وستظهر للزوار بعد الموافقة.')}</p>}
      {s?.status === 'Inactive' && <p className="note bad">{t('متجرك متوقف حالياً ولا يظهر للزوار. تواصل مع إدارة المنصة.')}</p>}
      {s?.status === 'Active' && <p className="note good">{t('متجرك ظاهر للزوار.')}</p>}
      <Form base={base} store={s} saved={store.setData} />
    </>}
  </>;
}

function Form({ base, store, saved }: { base: string; store: OwnerStore | null; saved: (s: OwnerStore) => void }) {
  const { t } = useT(), api = useApi();
  const [place, setPlace] = useState({ lat: String(store?.latitude ?? ''), lng: String(store?.longitude ?? '') });
  const [errors, setErrors] = useState<Record<string, string>>({}), [message, setMessage] = useState({ text: '', ok: true }), [busy, setBusy] = useState(false);
  const say = (text: string, ok: boolean) => setMessage({ text, ok });

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), number = (x: string) => (x.trim() ? Number(x) : null);
    setBusy(true); setErrors({}); say('', true);
    try {
      saved(await api<OwnerStore>('PUT', base + '/store', { name: f.get('name'), phone: f.get('phone'), city: f.get('city'), address: f.get('address'), description: f.get('description'), latitude: number(place.lat), longitude: number(place.lng) }));
      say(t('تم الحفظ.'), true);
    } catch (x) { setErrors(fieldErrors(x)); say(errorText(t, x), false); }
    setBusy(false);
  }
  function locate() {
    const failed = () => say(t('لم نتمكن من تحديد الموقع. اكتبه يدوياً أو اتركه فارغاً.'), false);
    if (!navigator.geolocation) { failed(); return; }
    navigator.geolocation.getCurrentPosition(p => { setPlace({ lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6) }); say(t('تم تحديد الموقع. اضغط حفظ.'), true); }, failed, { timeout: 10_000 });
  }

  return <>
    <form className="panel stack" onSubmit={save}>
      <div className="cols">
        <label>{t('اسم المتجر')}<input name="name" defaultValue={store?.name} maxLength={120} required /><span className="err">{errors.name}</span></label>
        <label>{t('رقم الهاتف')}<input name="phone" type="tel" className="ltr" defaultValue={store?.phone ?? ''} maxLength={30} /><span className="err">{errors.phone}</span></label>
        <label>{t('المدينة')}<input name="city" defaultValue={store?.city} maxLength={80} required /><span className="err">{errors.city}</span></label>
        <label>{t('العنوان')}<input name="address" defaultValue={store?.address ?? ''} maxLength={300} /></label>
      </div>
      <label>{t('وصف المتجر')}<textarea name="description" defaultValue={store?.description ?? ''} maxLength={2000} /></label>
      <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend style={{ fontWeight: 600, fontSize: '.94rem' }}>{t('الموقع على الخريطة')} <span className="muted">{t('(ليجدك الزوار القريبون)')}</span></legend>
        <div className="row">
          {([['lat', 'خط العرض'], ['lng', 'خط الطول']] as const).map(([k, label]) =>
            <input key={k} name={k} type="number" step="any" className="ltr" style={{ width: 150 }} aria-label={t(label)} placeholder={t(label)} value={place[k]} onChange={e => setPlace({ ...place, [k]: e.target.value })} />)}
          <button className="btn" type="button" onClick={locate}>{t('أنا في المتجر الآن، حدّد موقعي')}</button>
        </div>
        <span className="err">{errors.location}</span>
      </fieldset>
      {message.text && <p className={`note pre ${message.ok ? 'good' : 'bad'}`} role="status">{message.text}</p>}
      <div><button className="btn main" disabled={busy}>{t('حفظ')}</button></div>
    </form>
    {store && <LogoForm base={base} store={store} saved={saved} />}
  </>;
}

/** The logo has its own save button and its own message: it is sent apart from the rest of the form. */
function LogoForm({ base, store, saved }: { base: string; store: OwnerStore; saved: (s: OwnerStore) => void }) {
  const { t } = useT(), api = useApi();
  const [file, setFile] = useState<File | null>(null), [preview, setPreview] = useState(''), [message, setMessage] = useState({ text: '', ok: true }), [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!file) { setPreview(''); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget, chosen = input.files?.[0];
    input.value = '';
    if (!chosen) return;
    setBusy(true); setMessage({ text: '', ok: true });
    setFile(await shrink(chosen)); setBusy(false);
  }
  async function save() {
    if (!file) return;
    const body = new FormData();
    body.append('file', file); setBusy(true);
    try { saved(await api<OwnerStore>('POST', base + '/store/logo', body)); setFile(null); setMessage({ text: t('تم حفظ الشعار.'), ok: true }); } catch (x) { setMessage({ text: errorText(t, x), ok: false }); }
    setBusy(false);
  }
  return <section className="panel stack">
    <div className="row"><Photo small src={preview || store.logoUrl} name={store.name} />
      <div><b>{t('شعار المتجر')}</b><br /><span className="muted small">{t('اختياري. أي صورة واضحة تكفي، مثلاً صورة لافتة المحل.')}</span></div></div>
    <label className="drop"><Icon name="camera" size={32} />{t('اختر صورة الشعار')}<input type="file" accept="image/*" disabled={busy} onChange={pick} /></label>
    {file && <p className="note">{t('هذه معاينة. اضغط "حفظ الشعار" ليظهر للزوار.')}</p>}
    {message.text && <p className={`note ${message.ok ? 'good' : 'bad'}`} role="status">{message.text}</p>}
    <div><button className="btn main" type="button" disabled={busy || !file} onClick={save}>{t('حفظ الشعار')}</button></div>
  </section>;
}
