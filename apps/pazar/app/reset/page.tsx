import { serverLang } from '@bulut/shared/server';
import { ResetForm } from '@bulut/shared/reset-form';

export const generateMetadata = async () => ({ title: (await serverLang()).t('كلمة مرور جديدة') });
export default function Reset() { return <ResetForm base="/api/pazar" brand="Pazar" />; }
