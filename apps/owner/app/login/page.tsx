import { serverLang } from '@bulut/shared/server';
import { LoginForm } from '@bulut/shared/login';

export const generateMetadata = async () => ({ title: (await serverLang()).t('دخول أصحاب المتاجر') });
export default function Login() { return <LoginForm base="/api/owner" title={'دخول أصحاب المتاجر'} registerTitle={'افتح متجرك'} home="/products" registerHome="/store" />; }
