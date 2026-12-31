import ExcelJS from 'exceljs';
import { inflateRawSync } from 'node:zlib';
import { HttpError, MAX_FILE, MAX_QUANTITY } from './http.ts';
import { T, isTurkish } from './lang.ts';
import { clean, fold } from './text.ts';

/** Which column holds what; 0 means "not in this file". */
export interface Columns { name: number; description: number; price: number; category: number; available: number; barcode: number; quantity: number }
export const FIELDS = ['name', 'description', 'price', 'category', 'available', 'barcode', 'quantity'] as const;
/** Files with quantities say nothing else about availability, and the app without them has no use for the last two. */
const wanted = (stock: boolean) => FIELDS.filter(f => (stock ? f !== 'available' : f !== 'barcode' && f !== 'quantity'));
export interface SheetRow { name: string; description: string | null; price: number | null; categoryId: number | null; available: boolean | null; barcode: string | null; quantity: number | null }
/** Without rows, the user must first pick the name column from headers. */
export interface Sheet { rows: SheetRow[] | null; warnings: string[]; headers: string[]; columns: Columns }

const MAX_ROWS = 5000, MAX_COLUMNS = 50, HEADER_SEARCH_ROWS = 10, MAX_WARNINGS = 20, MAX_UNPACKED = 60 * 1024 * 1024;

// Column titles seen in shop files, compared after key(). Order matters: the first match wins.
const TITLES: Record<keyof Columns, string[]> = {
  name: ['الاسم', 'اسم المنتج', 'اسم الصنف', 'اسم المادة', 'المنتج', 'الصنف', 'المادة', 'البيان', 'ad', 'adı', 'ürün adı', 'ürün', 'ürün ismi', 'stok adı', 'malzeme adı', 'malzeme', 'isim', 'name', 'product name', 'product', 'item name', 'item', 'title'],
  description: ['الوصف', 'وصف المنتج', 'التفاصيل', 'ملاحظات', 'açıklama', 'ürün açıklaması', 'detay', 'description', 'details', 'notes'],
  price: ['السعر', 'سعر البيع', 'سعر المبيع', 'سعر المستهلك', 'سعر المفرق', 'fiyat', 'satış fiyatı', 'birim fiyat', 'perakende fiyatı', 'price', 'sale price', 'unit price', 'retail price'],
  category: ['التصنيف', 'القسم', 'الفئة', 'المجموعة', 'النوع', 'kategori', 'ürün grubu', 'grup', 'category', 'group', 'department'],
  available: ['متوفر', 'التوفر', 'الحالة', 'mevcut', 'durum', 'available', 'availability', 'in stock'],
  barcode: ['الباركود', 'باركود', 'الرمز', 'barkod', 'barkod no', 'ürün barkodu', 'barcode', 'ean', 'gtin', 'upc'],
  quantity: ['الكمية', 'كمية', 'المخزون', 'الرصيد', 'العدد', 'stok', 'stok miktarı', 'miktar', 'adet', 'mevcut', 'mevcut stok', 'kalan', 'quantity', 'qty', 'stock', 'in stock', 'on hand'],
};

/** Folds spelling variants and drops punctuation, so "Ürün Adı:" equals "ürün adi". */
export const key = (s: string) => fold(s).toLowerCase().replace(/[^\p{L}\p{Nd}]+/gu, ' ').trim();
const YES = new Set(['نعم', 'متوفر', 'موجود', 'evet', 'var', 'mevcut', 'yes', 'true', '1', 'available'].map(key));
const NO = new Set(['لا', 'غير متوفر', 'غير موجود', 'hayır', 'yok', 'mevcut değil', 'no', 'false', '0', 'unavailable'].map(key));

export async function template(categories: string[], stock: boolean): Promise<ArrayBuffer> {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet(T('المنتجات', 'Ürünler'), { views: [{ rightToLeft: !isTurkish() }] });
  const last = stock ? isTurkish() ? ['Stok', 'Barkod'] : ['الكمية', 'الباركود'] : isTurkish() ? ['Mevcut'] : ['متوفر'];
  sheet.columns = [...(isTurkish() ? ['Ad', 'Açıklama', 'Fiyat', 'Kategori'] : ['الاسم', 'الوصف', 'السعر', 'التصنيف']), ...last].map(header => ({ header, width: 22 }));
  sheet.getRow(1).font = { bold: true };
  if (categories.length) {
    const list = book.addWorksheet(T('التصنيفات', 'Kategoriler'));
    categories.forEach(c => list.addRow([c]));
  }
  for (let r = 2; r <= 1001; r++) {
    if (!stock) sheet.getCell(r, 5).dataValidation = { type: 'list', allowBlank: true, formulae: [T('"نعم,لا"', '"Evet,Hayır"')] };
    if (categories.length) sheet.getCell(r, 4).dataValidation = { type: 'list', allowBlank: true, formulae: [`'${T('التصنيفات', 'Kategoriler')}'!$A$1:$A$${categories.length}`] };
  }
  return book.xlsx.writeBuffer();
}

/** Really unpacks every part with a limit: the sizes written inside a zip can lie. */
function checkUnpackedSize(zip: Buffer) {
  const end = zip.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1'));
  if (end < 0) throw new Error('Not a zip file');
  let at = zip.readUInt32LE(end + 16), left = MAX_UNPACKED;
  for (let i = zip.readUInt16LE(end + 10); i > 0; i--) {
    if (zip.readUInt32LE(at) !== 0x02014b50) throw new Error('Broken zip file');
    const method = zip.readUInt16LE(at + 10), packed = zip.readUInt32LE(at + 20), start = zip.readUInt32LE(at + 42);
    const data = start + 30 + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28);
    left -= method === 0 ? packed : inflateRawSync(zip.subarray(data, data + packed), { maxOutputLength: Math.max(left, 1) }).length;
    if (left <= 0) throw new Error('Too big');
    at += 46 + zip.readUInt16LE(at + 28) + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
}

const bad = (ar: string, tr: string) => new HttpError(400, T(ar, tr));

/** Reads sellers' own Excel files: any column order, with a heading or not, and only the product name needed. */
export async function readSheet(bytes: Buffer, categories: Map<string, number>, chosen: Columns | null, stock: boolean): Promise<Sheet> {
  if (!bytes.length || bytes.length > MAX_FILE) throw bad('الملف فارغ أو أكبر من 5 ميغابايت', 'Dosya boş veya 5 MB’den büyük');
  let sheet: ExcelJS.Worksheet | undefined;
  try {
    checkUnpackedSize(bytes);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(bytes as unknown as ExcelJS.Buffer);
    sheet = book.worksheets.find(s => s.actualRowCount > 0);
  } catch { throw bad('تعذّر فتح الملف. استخدم ملف Excel بصيغة xlsx', 'Dosya açılamadı. xlsx biçiminde bir Excel dosyası kullan'); }
  if (!sheet) throw bad('لا توجد منتجات في الملف', 'Dosyada ürün yok');
  return readRows(sheet, categories, chosen, stock);
}

function readRows(sheet: ExcelJS.Worksheet, categories: Map<string, number>, chosen: Columns | null, stock: boolean): Sheet {
  // Rows and columns that only carry formatting don't count.
  let last = 0, first = 0, width = 0;
  sheet.eachRow((row, n) => row.eachCell((cell, c) => {
    if (cell.value === null || cell.value === '') return;
    first ||= n; last = n; width = Math.max(width, c);
  }));
  if (!first) throw bad('لا توجد منتجات في الملف', 'Dosyada ürün yok');
  width = Math.min(width, MAX_COLUMNS);
  const text = (r: number, c: number) => (c < 1 || c > width ? '' : cellText(sheet.getCell(r, c)));

  // The title row is the one that matches the most known titles; shop files often have a heading above it.
  let headerRow = first, columns: Columns = { name: 0, description: 0, price: 0, category: 0, available: 0, barcode: 0, quantity: 0 }, score = 0;
  for (let r = first; r <= Math.min(last, first + HEADER_SEARCH_ROWS); r++) {
    const found = match(Array.from({ length: width }, (_, i) => key(text(r, i + 1))), stock), n = Object.values(found).filter(x => x > 0).length;
    if (n > score) [headerRow, columns, score] = [r, found, n];
  }
  const headers = Array.from({ length: width }, (_, i) => text(headerRow, i + 1).slice(0, 60) || sheet.getColumn(i + 1).letter);
  if (chosen) columns = chosen;
  if (columns.name < 1 || columns.name > width) return { rows: null, warnings: [], headers, columns };
  if (last - headerRow > MAX_ROWS) throw bad(`الحد الأقصى ${MAX_ROWS} منتج في الملف`, `Dosyada en fazla ${MAX_ROWS} ürün olabilir`);

  const rows: SheetRow[] = [], warnings: string[] = [];
  for (let r = headerRow + 1; r <= last; r++) {
    const warn = (ar: string, tr: string) => warnings.push(T(`السطر ${r}: ${ar}`, `Satır ${r}: ${tr}`));
    let name = text(r, columns.name);
    if (!name) { if (text(r, columns.price) || text(r, columns.description)) warn('بدون اسم، لم يُضف', 'adı yok, eklenmedi'); continue; }
    if (name.length > 200) { name = name.slice(0, 200).trim(); warn('الاسم طويل وتم اختصاره', 'ad uzun olduğu için kısaltıldı'); }

    let price: number | null = null;
    const raw = text(r, columns.price);
    if (raw) {
      const value = plainValue(sheet.getCell(r, columns.price));
      price = typeof value === 'number' ? toPrice(value) : parsePrice(raw);
      if (price === null) warn(`السعر "${short(raw)}" غير مفهوم، تُرك فارغاً`, `"${short(raw)}" fiyatı anlaşılamadı, boş bırakıldı`);
    }
    const category = text(r, columns.category), categoryId = category ? categories.get(key(category)) ?? null : null;
    if (category && categoryId === null) warn(`التصنيف "${short(category)}" غير موجود بالمنصة، تُرك فارغاً`, `"${short(category)}" kategorisi platformda yok, boş bırakıldı`);
    let quantity: number | null = null;
    const count = text(r, columns.quantity);
    if (count) {
      const value = plainValue(sheet.getCell(r, columns.quantity)), n = typeof value === 'number' ? value : parsePrice(count);
      if (n !== null && Number.isInteger(n) && n >= 0 && n <= MAX_QUANTITY) quantity = n;
      else warn(`الكمية "${short(count)}" غير مفهومة، لم تتغير`, `"${short(count)}" miktarı anlaşılamadı, değiştirilmedi`);
    }
    let barcode: string | null = text(r, columns.barcode) || null;
    if (barcode && barcode.length > 50) { barcode = null; warn('الباركود طويل، تُرك فارغاً', 'barkod çok uzun, boş bırakıldı'); }
    const state = key(text(r, columns.available));
    rows.push({ name, description: text(r, columns.description).slice(0, 4000) || null, price, categoryId, available: YES.has(state) ? true : NO.has(state) ? false : null, barcode, quantity });
  }
  if (!rows.length) throw bad('لا توجد منتجات في الملف', 'Dosyada ürün yok');
  if (warnings.length > MAX_WARNINGS) {
    const more = warnings.length - MAX_WARNINGS;
    warnings.splice(MAX_WARNINGS, more, T(`وملاحظات أخرى عددها ${more}`, `ve ${more} not daha`));
  }
  return { rows, warnings, headers, columns };
}

/** The value behind formulas, links and formatted text. */
function plainValue(cell: ExcelJS.Cell): string | number | boolean | Date | null {
  let v: unknown = cell.value;
  if (v && typeof v === 'object' && 'result' in v) v = v.result;
  else if (v && typeof v === 'object' && ('formula' in v || 'sharedFormula' in v)) v = null; // a formula that was never calculated
  if (v && typeof v === 'object' && 'text' in v) v = v.text;
  if (v && typeof v === 'object' && 'richText' in v) v = (v.richText as { text: string }[]).map(x => x.text).join('');
  if (v && typeof v === 'object' && 'error' in v) v = null;
  return (v ?? null) as string | number | boolean | Date | null;
}
function cellText(cell: ExcelJS.Cell): string {
  const v = plainValue(cell);
  return v === null ? '' : clean(v instanceof Date ? v.toISOString().slice(0, 10) : String(v)) ?? '';
}
const short = (s: string) => (s.length > 40 ? s.slice(0, 40) + '…' : s);

function match(titles: string[], stock: boolean): Columns {
  const used = new Set<number>();
  const find = (names: string[]) => {
    for (const n of names) { const i = titles.indexOf(key(n)); if (i >= 0 && !used.has(i)) { used.add(i); return i + 1; } }
    return 0;
  };
  return { available: 0, barcode: 0, quantity: 0, ...Object.fromEntries(wanted(stock).map(f => [f, find(TITLES[f])])) } as unknown as Columns;
}

const toPrice = (n: number) => (n >= 0 && n <= 999_999_999 ? Math.round(n * 100) / 100 : null);

/** Reads "12,50 TL", "₺1.250,00" and "1,250.00". The last separator is the decimal one, unless exactly three digits follow it. */
export function parsePrice(s: string): number | null {
  const text = s.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6f0)).replaceAll('٫', ',').replaceAll('٬', '');
  if (/[-−]/.test(text)) return null;
  const found = text.match(/\d[\d.,]*/g);
  if (found?.length !== 1) return null; // nothing, or two numbers such as a range
  const n = found[0].replace(/[.,]+$/, ''), at = Math.max(n.lastIndexOf('.'), n.lastIndexOf(','));
  const decimal = at >= 0 && (n.length - at - 1 !== 3 || n.slice(0, at).includes(n[at] === '.' ? ',' : '.'));
  const digits = (x: string) => x.replace(/\D/g, '');
  return toPrice(Number(decimal ? `${digits(n.slice(0, at))}.${n.slice(at + 1)}` : digits(n)));
}
