import { serverLang } from '@bulut/shared/server';
import { Categories } from '@/components/categories';

export const generateMetadata = async () => ({ title: (await serverLang()).t('التصنيفات') });
export default function Page() { return <Categories />; }
