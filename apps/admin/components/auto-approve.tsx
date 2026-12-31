'use client';
import { useState } from 'react';
import { Bad, errorText, useApi, useLoad, useT } from '@bulut/shared/client';

interface Settings { autoApprove: boolean }

export function AutoApprove() {
  const { t } = useT(), api = useApi(), { data, error, setData } = useLoad<Settings>('/api/admin/settings'), [bad, setBad] = useState('');
  async function change(autoApprove: boolean) {
    setBad('');
    try { setData(await api<Settings>('PUT', '/api/admin/settings', { autoApprove })); } catch (e) { setBad(errorText(t, e)); }
  }
  return <>
    {data && <div><label className="check switch"><input type="checkbox" checked={data.autoApprove} onChange={e => change(e.target.checked)} />{t('القبول التلقائي للمتاجر الجديدة')}</label>
      <p className="muted small">{data.autoApprove ? t('كل متجر جديد يظهر للزوار فوراً. المتاجر المنتظرة من قبل تحتاج موافقتك.') : t('كل متجر جديد ينتظر موافقتك قبل أن يظهر للزوار.')}</p></div>}
    <Bad text={bad || error} />
  </>;
}
