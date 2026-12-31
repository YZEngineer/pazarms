import { notFound } from 'next/navigation';
import { cache } from 'react';
import { API_URL } from '@bulut/shared/config';

/** Reads from the public API. A missing item shows the "not found" page; anything else the error page. */
export const get = cache(async <T>(url: string): Promise<T> => {
  const r = await fetch(`${API_URL}/api/public${url}`, { cache: 'no-store' });
  if (r.status === 404) notFound();
  if (!r.ok) throw new Error(`API ${r.status} for ${url}`);
  return r.json() as Promise<T>;
});

export type Search = Promise<Record<string, string | string[] | undefined>>;
/** Filters live in the address, so a search can be shared and the back button works. */
export async function filters(search: Search) {
  const all = await search;
  const f = (k: string) => { const v = all[k]; return (Array.isArray(v) ? v[0] : v) ?? ''; };
  // A half or broken location is dropped, instead of failing the page.
  const at = [f('lat'), f('lng'), f('km')].map(x => (x ? Number(x) : NaN)), ok = Math.abs(at[0]) <= 90 && Math.abs(at[1]) <= 180;
  return { f, place: ok ? { lat: at[0], lng: at[1], km: at[2] > 0 && at[2] <= 500 ? at[2] : undefined } : {} };
}
