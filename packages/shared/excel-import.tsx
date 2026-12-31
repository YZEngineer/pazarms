'use client';
import { useState, type ChangeEvent } from 'react';
import { errorText, useApi, useT } from './client';
import { Icon } from './ui';

type Columns = Record<'name' | 'description' | 'price' | 'category' | 'available' | 'barcode' | 'quantity', number>;
interface Result { added: number; updated: number; warnings: string[]; headers: string[] | null; columns: Columns | null }
const FIELDS: [keyof Columns, string][] = [['name', 'اسم المنتج'], ['description', 'الوصف'], ['price', 'السعر'], ['category', 'التصنيف']];
const LAST: Record<'stock' | 'simple', [keyof Columns, string][]> = { stock: [['quantity', 'الكمية'], ['barcode', 'الباركود']], simple: [['available', 'متوفر']] };

export function ExcelImport({ base, stock, say, done }: { base: string; stock?: boolean; say: (text: string, ok: boolean) => void; done: () => void }) {
  const { t, lang } = useT(), api = useApi();
  const [busy, setBusy] = useState(false), [mapping, setMapping] = useState<{ file: File; headers: string[]; columns: Columns } | null>(null);

  async function upload(file: File, columns?: Columns) {
    if (columns && !columns.name) { say(t('اختر عمود اسم المنتج.'), false); return; }
    const body = new FormData();
    body.append('file', file);
    for (const [k, v] of Object.entries(columns ?? {})) body.append(k, String(v));
    setBusy(true);
    try {
      const r = await api<Result>('POST', base + '/products/import', body);
      if (r.headers && r.columns) { say('', true); setMapping({ file, headers: r.headers, columns: r.columns }); }
      else { setMapping(null); say([t('تمت الإضافة: {0}. تم التحديث: {1}.', r.added, r.updated), ...r.warnings].join('\n'), true); done(); }
    } catch (e) { say(errorText(t, e), false); }
    setBusy(false);
  }
  function pick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // so the same file can be chosen again after fixing it
    setMapping(null);
    if (file) void upload(file);
  }

  return (
    <details className="panel"><summary><Icon name="sheet" />{t('إضافة منتجات من ملف Excel')}</summary>
      <div className="stack" style={{ paddingTop: 12 }}>
        <p>{t('ارفع ملفك كما هو. يكفي أن يكون فيه عمود لأسماء المنتجات، والباقي اختياري.')}</p>
        <label className="drop"><Icon name="sheet" size={32} />{t('ملف Excel (xlsx)')}<input type="file" accept=".xlsx" disabled={busy} onChange={pick} /></label>
        <p>{t('ما عندك ملف؟')} <a href={base + '/products/import-template?lang=' + lang} download="products.xlsx">{t('نزّل الملف الجاهز')}</a> {t('واكتب منتجاتك فيه.')}</p>
        <p className="muted small">{stock ? t('المنتج الجديد يُضاف، والموجود بنفس الباركود أو الاسم يتحدّث. الكمية في الملف تحل مكان القديمة، والخانات الفارغة لا تمسح شيئاً.') : t('المنتج الجديد يُضاف، والموجود بنفس الاسم يتحدّث. الخانات الفارغة لا تمسح شيئاً.')}</p>
        {mapping && <form className="stack" onSubmit={e => { e.preventDefault(); void upload(mapping.file, mapping.columns); }}>
          <p className="note">{t('لم نتعرف على عمود اسم المنتج. اختر أعمدة ملفك:')}</p>
          <div className="cols">{[...FIELDS, ...LAST[stock ? 'stock' : 'simple']].map(([field, label]) => <label key={field}>{t(label)}
            <select value={mapping.columns[field]} onChange={e => setMapping({ ...mapping, columns: { ...mapping.columns, [field]: Number(e.target.value) } })}>
              <option value={0}>{t('غير موجود في الملف')}</option>{mapping.headers.map((h, i) => <option key={i} value={i + 1}>{h}</option>)}</select></label>)}</div>
          <div><button className="btn main" disabled={busy}>{t('إضافة')}</button></div>
        </form>}
      </div></details>);
}
