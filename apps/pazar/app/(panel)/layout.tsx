import { Area } from '@bulut/shared/login';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Area base="/api/pazar" title="Pazar" menu={[['/products', 'المخزون', 'box'], ['/store', 'معلومات المتجر', 'shop']]}>{children}</Area>;
}
