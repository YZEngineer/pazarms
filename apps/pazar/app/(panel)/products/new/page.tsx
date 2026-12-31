import { serverLang } from '@bulut/shared/server';
import { ProductForm } from '@bulut/shared/product-form';

export const generateMetadata = async () => ({ title: (await serverLang()).t('إضافة منتج') });
export default function Page() { return <ProductForm area="pazar" />; }
