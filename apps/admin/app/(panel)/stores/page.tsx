import { serverLang } from '@bulut/shared/server';
import { Stores } from '@/components/stores';

export const generateMetadata = async () => ({ title: (await serverLang()).t('المتاجر') });
export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) { return <Stores status={(await searchParams).status ?? ''} />; }
