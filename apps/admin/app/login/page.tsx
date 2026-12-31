import { serverLang } from '@bulut/shared/server';
import { LoginForm } from '@bulut/shared/login';

export const generateMetadata = async () => ({ title: (await serverLang()).t('دخول الإدارة') });
export default function Login() { return <LoginForm base="/api/admin" title={'دخول الإدارة'} home="/" />; }
