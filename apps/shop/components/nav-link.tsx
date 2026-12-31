'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  const path = usePathname(), on = href === '/' ? path === '/' : path.startsWith(href);
  return <Link href={href} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined}>{children}</Link>;
}
