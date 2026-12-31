'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Bad, errorText, fieldErrors, useApi, useLoad, useT } from './client';
import { shrink } from './shrink';
import { categoryName } from './text';
import type { Category, OwnerProduct } from './types';
import { Icon, Photo } from './ui';

/** Used by the seller and the admin. Without an id it adds a product; the admin also says to which store. */
export function ProductForm({ area, id, storeId }: { area: 'owner' | 'admin' | 'pazar'; id?: string; storeId?: string }) {
  const { t } = useT(), product = useLoad<OwnerProduct>(id ? `/api/${area}/products/${id}` : null);
  return <>
    <h1>{id ? t('تعديل منتج') : t('إضافة منتج')}</h1>
    <Bad text={product.error} />
    {(!id || product.data) && <Form key={product.data?.id ?? 'new'} product={product.data} stock={area === 'pazar' || product.data?.quantity !== undefined} base={`/api/${area}/products`} storeId={storeId} />}
  </>;
}

const NOTE = 'bulut.product-note';
/** A message left by the "add" page for the edit page that follows it. */
function takeNote() {
  if (typeof window === 'undefined') return '';
  const note = sessionStorage.getItem(NOTE) ?? '';
  sessionStorage.removeItem(NOTE);
  return note;
}

function usePreviews(files: File[]) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => { const all = files.map(f => URL.createObjectURL(f)); setUrls(all); return () => all.forEach(u => URL.revokeObjectURL(u)); }, [files]);
  return urls;
}

function Form({ product, stock, base, storeId }: { stock: boolean; product: OwnerProduct | null; base: string; storeId?: string }) {
  const { t, lang } = useT(), api = useApi(), router = useRouter(), categories = useLoad<Category[]>('/api/public/categories');
  const [picked, setPicked] = useState(product?.categoryIds ?? []), [images, setImages] = useState(product?.images ?? []), [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({}), [error, setError] = useState(() => (product ? takeNote() : '')), [busy, setBusy] = useState(false);
  const previews = usePreviews(files);
  const flip = (c: number) => setPicked(picked.includes(c) ? picked.filter(x => x !== c) : [...picked, c]);

  async function add(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget, chosen = [...(input.files ?? [])];
    input.value = ''; setBusy(true); // saving now would leave these pictures out
    const small: File[] = [];
    for (const f of chosen) small.push(await shrink(f)); // one at a time: a phone has little memory
    setFiles(x => [...x, ...small]); setBusy(false);
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget), price = String(f.get('price')).trim();
    const body = { name: f.get('name'), description: f.get('description'), price: price ? Number(price) : null, categoryIds: picked, storeId,
      // Only a quantity the seller changed is sent, so saving a new price can't undo a sale made meanwhile.
      ...(stock ? { barcode: f.get('barcode'), quantity: Number(f.get('quantity')) === product?.quantity ? undefined : Number(f.get('quantity')) } : { isAvailable: f.has('available') }) };
    setBusy(true); setErrors({}); setError('');
    let id = product?.id;
    try { id = (await api<OwnerProduct>(id ? 'PUT' : 'POST', base + (id ? '/' + id : ''), body)).id; }
    catch (x) { setErrors(fieldErrors(x)); setError(errorText(t, x)); setBusy(false); return; }
    for (const [i, file] of files.entries()) {
      const form = new FormData();
      form.append('file', file);
      try { const img = await api<{ id: string; url: string }>('POST', `${base}/${id}/images`, form); setImages(x => [...x, img]); }
      catch (x) {
        // The product itself is saved: move to its edit page so a retry can't create a second copy.
        const text = t('تم حفظ المنتج، لكن لم تُرفع الصورة "{0}".', file.name) + '\n' + errorText(t, x);
        if (product) { setFiles(files.slice(i + 1)); setError(text); setBusy(false); }
        else { sessionStorage.setItem(NOTE, text); router.replace('/products/' + id); }
        return;
      }
    }
    router.push('/products');
  }
  async function removeImage(imageId: string) {
    try { await api('DELETE', `${base}/${product!.id}/images/${imageId}`); setImages(images.filter(i => i.id !== imageId)); }
    catch (x) { setError(errorText(t, x)); }
  }

  const optional = <span className="muted">{t('(اختياري)')}</span>;
  return (
    <form className="panel stack" onSubmit={save}>
      <div className="cols">
        <label>{t('اسم المنتج')}<input name="name" defaultValue={product?.name} maxLength={200} required /><span className="err">{errors.name}</span></label>
        <label><span>{t('السعر')} {optional}</span><input name="price" type="number" min="0" step="0.01" inputMode="decimal" defaultValue={product?.price ?? ''} /><span className="err">{errors.price}</span></label>
      </div>
      {stock && <div className="cols">
        <label>{t('الكمية')}<input name="quantity" type="number" min="0" max="1000000" step="1" inputMode="numeric" defaultValue={product?.quantity ?? 0} required /><span className="muted small">{t('لا تظهر للزوار. عندما تصبح صفراً يظهر المنتج غير متوفر.')}</span><span className="err">{errors.quantity}</span></label>
        {/* A barcode reader types the code and then Enter, which must not save the form. */}
        <label><span>{t('الباركود')} {optional}</span><input name="barcode" className="ltr" defaultValue={product?.barcode ?? ''} maxLength={50} autoComplete="off" onKeyDown={e => { if (e.key === 'Enter') e.preventDefault(); }} /><span className="err">{errors.barcode}</span></label>
      </div>}
      <label><span>{t('الوصف')} {optional}</span><textarea name="description" defaultValue={product?.description ?? ''} maxLength={4000} /></label>
      <div className="stack" role="group" aria-label={t('التصنيفات')} style={{ gap: 6 }}><b className="small">{t('التصنيفات')}</b>
        <div className="row">{categories.data?.map(c => <button key={c.id} type="button" className={picked.includes(c.id) ? 'chip on' : 'chip'} aria-pressed={picked.includes(c.id)} onClick={() => flip(c.id)}>{categoryName(lang, c)}</button>)}
          {categories.data?.length === 0 && <span className="muted small">{t('لا توجد تصنيفات بعد.')}</span>}</div>
        <span className="err">{errors.categoryIds}</span></div>
      {!stock && <label className="check switch"><input name="available" type="checkbox" defaultChecked={product?.isAvailable ?? true} />{t('متوفر الآن')}</label>}
      <section className="stack" style={{ gap: 8 }}>
        <b className="small">{t('الصور')}</b>
        {/* Two fields: a phone that is asked for several pictures opens the gallery, often without a camera. */}
        <div className="pick">
          <label className="drop snap"><Icon name="camera" size={32} />{t('التقط صورة')}<input type="file" accept="image/*" capture="environment" disabled={busy} onChange={add} /></label>
          <label className="drop"><Icon name="plus" size={32} />{t('اختر صوراً')}<input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={add} /></label>
        </div>
        <span className="muted small">{t('حتى 8 صور. الصورة الأولى هي الرئيسية.')}</span>
        {(images.length > 0 || files.length > 0) && <div className="shots">
          {images.map(i => <div key={i.id}><Photo src={i.url} name={product?.name ?? ''} /><button type="button" aria-label={t('حذف الصورة')} onClick={() => removeImage(i.id)}><Icon name="close" size={16} /></button></div>)}
          {files.map((f, i) => <div key={i}><Photo src={previews[i]} name={f.name} /><span className="new">{t('جديدة')}</span><button type="button" aria-label={t('حذف الصورة')} onClick={() => setFiles(files.filter(x => x !== f))}><Icon name="close" size={16} /></button></div>)}
        </div>}
      </section>
      <Bad text={error} />
      <div className="row"><button className="btn main" disabled={busy}>{busy ? t('جارٍ الحفظ…') : t('حفظ')}</button><Link className="btn" href="/products">{t('رجوع')}</Link></div>
    </form>);
}
