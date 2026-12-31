import { serverLang } from '@bulut/shared/server';
import { NewProduct } from '@/components/new-product';

export const generateMetadata = async () => ({ title: (await serverLang()).t('إضافة منتج') });
export default async function Page({ searchParams }: { searchParams: Promise<{ store?: string }> }) { return <NewProduct store={(await searchParams).store ?? ''} />; }
