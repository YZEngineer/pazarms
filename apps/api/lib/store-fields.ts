import { Fields } from './http.ts';
import { T } from './lang.ts';

/** The store details an owner or another program may set. Call check() on the fields afterwards. */
export function storeFields(f: Fields) {
  const s = {
    name: f.required('name', 120), city: f.required('city', 80), description: f.text('description', 2000), phone: f.text('phone', 30), address: f.text('address', 300),
    latitude: f.number('latitude', -90, 90, T('الموقع غير صحيح', 'Konum geçersiz'), 'location'), longitude: f.number('longitude', -180, 180, T('الموقع غير صحيح', 'Konum geçersiz'), 'location'),
  };
  if (s.phone && !/^[\d+\-() ]+$/.test(s.phone)) f.fail('phone', T('رقم الهاتف غير صحيح', 'Telefon numarası geçersiz'));
  if ((s.latitude === null) !== (s.longitude === null)) f.fail('location', T('الموقع غير صحيح', 'Konum geçersiz'));
  return s;
}
