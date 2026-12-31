import { Area } from '@bulut/shared/login';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Area base="/api/owner" title={'لوحة المتجر'} menu={[['/products', 'منتجاتي', 'box'], ['/store', 'معلومات المتجر', 'shop']]}>{children}</Area>;
}
