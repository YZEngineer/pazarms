import { serverLang } from '@bulut/shared/server';
import { ProductList } from '@/components/product-list';

export const generateMetadata = async () => ({ title: (await serverLang()).t('منتجاتي') });
export default function Page() { return <ProductList />; }
