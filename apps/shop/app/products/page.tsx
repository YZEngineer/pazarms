import { serverLang } from '@bulut/shared/server';
import { ProductResults } from '@/components/product-results';
import type { Search } from '@/lib/api';

export const generateMetadata = async () => ({ title: (await serverLang()).t('المنتجات') });
export default function Products({ searchParams }: { searchParams: Search }) { return <main className="wrap"><ProductResults search={searchParams} /></main>; }
