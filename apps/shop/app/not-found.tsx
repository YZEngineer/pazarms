import Link from 'next/link';
import { serverLang } from '@bulut/shared/server';

export default async function NotFound() {
  const { t } = await serverLang();
  return <main className="wrap"><div className="empty"><p>{t('الصفحة غير موجودة.')}</p><Link href="/">{t('الصفحة الرئيسية')}</Link></div></main>;
}
