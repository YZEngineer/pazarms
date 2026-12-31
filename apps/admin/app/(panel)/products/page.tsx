import { serverLang } from '@bulut/shared/server';
import { Products } from '@/components/products';

export const generateMetadata = async () => ({ title: (await serverLang()).t('المنتجات') });
export default function Page() { return <Products />; }
