import { serverLang } from '@bulut/shared/server';
import { StoreForm } from '@bulut/shared/store-form';

export const generateMetadata = async () => ({ title: (await serverLang()).t('معلومات المتجر') });
export default function Page() { return <StoreForm base="/api/pazar" />; }
