'use client';
import { useState } from 'react';
import { useT } from '@bulut/shared/client';
import { Photo } from '@bulut/shared/ui';

export function Gallery({ name, urls }: { name: string; urls: string[] }) {
  const { t } = useT(), [picked, setPicked] = useState(0);
  return <div className="stack">
    <Photo big src={urls[picked]} name={name} style={{ borderRadius: 24 }} />
    {urls.length > 1 && <div className="thumbs">{urls.map((u, i) => <button key={u} type="button" aria-pressed={i === picked} aria-label={`${t('صورة')} ${i + 1}`} onClick={() => setPicked(i)}><Photo small src={u} name={name} /></button>)}</div>}
  </div>;
}
