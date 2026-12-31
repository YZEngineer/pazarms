'use client';
import { useT } from '@bulut/shared/client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  const { t } = useT();
  return <main className="wrap"><div className="empty"><p>{t('تعذّر الاتصال بالخادم. حاول بعد قليل.')}</p><button className="btn" type="button" onClick={reset}>{t('حاول مرة ثانية')}</button></div></main>;
}
