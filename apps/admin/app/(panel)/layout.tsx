import { Area } from '@bulut/shared/login';

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Area base="/api/admin" title={'إدارة المنصة'} menu={[['/', 'الإحصائيات', 'chart'], ['/stores', 'المتاجر', 'shop'], ['/products', 'المنتجات', 'box'], ['/categories', 'التصنيفات', 'tag'], ['/keys', 'ربط البرامج', 'key']]} count={{ href: '/stores', url: '/api/admin/stats', field: 'pendingStores' }}>{children}</Area>;
}
