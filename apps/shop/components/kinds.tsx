import Link from 'next/link';
import { categoryName, type Lang } from '@bulut/shared/text';
import type { PublicCategory } from '@bulut/shared/types';
import { Photo } from '@bulut/shared/ui';

/** Kinds of products, each with its own fixed picture. Kinds nobody sells yet are left out. */
export const Kinds = ({ lang, items, href, picked, label }: { lang: Lang; items: PublicCategory[]; href: (slug: string) => string; picked?: string; label: string }) => (
  <nav className="kinds" aria-label={label}>{items.filter(c => c.productCount > 0 || c.slug === picked).map(c => (
    <Link key={c.id} href={href(c.slug === picked ? '' : c.slug)} scroll={!picked && picked !== ''} aria-current={c.slug === picked ? 'true' : undefined}><Photo src={c.imageUrl} name={c.name} />{categoryName(lang, c)}</Link>))}</nav>);
