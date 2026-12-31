export interface Page<T> { items: T[]; total: number; pageNumber: number; pageSize: number }
export interface Category { id: number; name: string; nameTr: string | null; slug: string; sortOrder: number }
export interface PublicCategory extends Category { productCount: number; imageUrl: string | null }
export type StoreStatus = 'Pending' | 'Active' | 'Inactive';

export interface StoreCard { name: string; slug: string; description: string | null; city: string; logoUrl: string | null; imageUrls: string[]; productCount: number; distanceKm: number | null }
export interface StoreProfile { name: string; slug: string; description: string | null; phone: string | null; city: string; address: string | null; latitude: number | null; longitude: number | null; logoUrl: string | null }
export interface ProductCard { id: string; name: string; price: number | null; isAvailable: boolean; isPromoted: boolean; imageUrl: string | null; storeName: string; storeSlug: string; city: string; address: string | null; phone: string | null; latitude: number | null; longitude: number | null; distanceKm: number | null }
export interface ProductDetail { id: string; name: string; description: string | null; price: number | null; isAvailable: boolean; imageUrls: string[]; categories: Category[]; store: StoreProfile }

/** slug is null until the store reaches the catalog. */
export interface OwnerStore extends Omit<StoreProfile, 'slug'> { slug: string | null; status: StoreStatus }
/** barcode and quantity: only for products of Pazar, which counts stock. */
export interface OwnerProduct { barcode?: string | null; quantity?: number; id: string; name: string; description: string | null; price: number | null; isAvailable: boolean; categoryIds: number[]; images: { id: string; url: string }[] }
/** The store's last promotion: one product for 24 hours, once in seven days. */
export interface Promotion { productId: string | null; productName: string | null; until: string; nextAt: string }

export const pageCount = (p: Page<unknown>) => Math.max(1, Math.ceil(p.total / p.pageSize));
export function qs(params: Record<string, string | number | boolean | null | undefined>): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined && v !== '' && v !== false) p.set(k, String(v));
  const s = p.toString();
  return s ? '?' + s : '';
}
