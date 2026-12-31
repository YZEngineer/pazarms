'use client';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

/** Changes some filters in the address and goes back to the first page. target: the page that shows the results, when it is not this one. */
export function useChange(target?: string) {
  const router = useRouter(), path = usePathname(), current = useSearchParams();
  return (changes: Record<string, string | null>, scroll = !!target) => {
    const q = new URLSearchParams(target ? '' : current);
    q.delete('page');
    for (const [k, v] of Object.entries(changes)) if (v) q.set(k, v); else q.delete(k);
    router.push((target ?? path) + (q.size ? '?' + q : ''), { scroll });
  };
}
