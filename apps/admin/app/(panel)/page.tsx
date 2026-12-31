import { serverLang } from '@bulut/shared/server';
import { Dashboard } from '@/components/dashboard';

export const generateMetadata = async () => ({ title: (await serverLang()).t('الإحصائيات') });
export default function Page() { return <Dashboard />; }
