import { serverLang } from '@bulut/shared/server';
import { ProductForm } from '@bulut/shared/product-form';

export const generateMetadata = async () => ({ title: (await serverLang()).t('تعديل منتج') });
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <ProductForm area="pazar" id={(await params).id} />; }
