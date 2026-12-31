import { serverLang } from '@bulut/shared/server';
import { LoginForm } from '@bulut/shared/login';

export const generateMetadata = async () => ({ title: (await serverLang()).t('إدارة المخزون') });
export default function Login() { return <LoginForm base="/api/pazar" brand="Pazar" title={'إدارة المخزون'} registerTitle={'افتح متجرك'} home="/products" registerHome="/store" />; }
