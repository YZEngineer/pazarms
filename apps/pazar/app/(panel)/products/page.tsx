import { serverLang } from '@bulut/shared/server';
import { StockList } from '@/components/stock-list';

export const generateMetadata = async () => ({ title: (await serverLang()).t('المخزون') });
export default function Page() { return <StockList />; }
