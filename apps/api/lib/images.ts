import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { HttpError, MAX_FILE } from './http.ts';
import { T } from './lang.ts';

// The databases keep only the file name, so this can become S3 later.
const root = () => path.resolve(/* turbopackIgnore: true */ process.env.STORAGE_ROOT ?? 'storage', 'media');
const file = (name: string) => path.join(/* turbopackIgnore: true */ root(), name);
const TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const NAME = /^[0-9a-f]{32}\.(jpg|png|webp)$/;

function detect(b: Buffer) {
  if (b.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp';
  return null;
}

/** Saves the file under a name of our own; name and extension never come from the upload. */
export async function saveImage(bytes: Buffer): Promise<string> {
  const ext = bytes.length > MAX_FILE ? null : detect(bytes);
  if (!ext) throw new HttpError(400, T('الصورة لازم تكون JPG أو PNG أو WebP وأقل من 5 ميغابايت', 'Görsel JPG, PNG veya WebP olmalı ve 5 MB’den küçük olmalı'));
  const name = `${randomUUID().replaceAll('-', '')}.${ext}`;
  await mkdir(root(), { recursive: true });
  await writeFile(file(name), bytes);
  return name;
}
export async function deleteImages(names: string[]) {
  for (const n of names) if (NAME.test(n)) for (const f of [n, ...WIDTHS.map(w => small(n, w))]) await rm(file(f), { force: true }).catch(e => console.warn('Could not delete image', n, e.message));
}

const WIDTHS = [480, 960], small = (name: string, width: number) => `w${width}-${name}.webp`;
sharp.cache(false); sharp.concurrency(1); // a small server: memory matters more than speed here
/** A smaller copy for lists, made the first time someone asks for it. Without one, the original is served. */
export async function readSmall(name: string, width: number) {
  if (!NAME.test(name) || !WIDTHS.includes(width)) return null;
  const copy = file(small(name, width));
  try { return { type: 'image/webp', bytes: await readFile(copy) }; } catch { /* not made yet */ }
  try {
    const bytes = await sharp(file(name), { limitInputPixels: 50_000_000 }).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
    const part = `${copy}.${randomUUID()}`; // whole or not at all, even when two people ask at once
    await writeFile(part, bytes).then(() => rename(part, copy)).catch(() => rm(part, { force: true })); // someone else saved it first
    return { type: 'image/webp', bytes };
  } catch { return null; }
}
export async function readImage(name: string) {
  const ext = name.match(NAME)?.[1];
  if (!ext) return null;
  try { return { type: TYPES[ext], bytes: await readFile(file(name)) }; } catch { return null; }
}
export const imageUrl = (name: string | null) => (name ? `/media/${name}` : null);
