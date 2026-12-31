import { serverLang } from '@bulut/shared/server';
import { Keys } from '@/components/keys';

export const generateMetadata = async () => ({ title: (await serverLang()).t('ربط البرامج') });
export default function Page() { return <Keys />; }
