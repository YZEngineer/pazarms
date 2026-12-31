/** Links that reach a shop, or null when it didn't give what the link needs. wa.me wants the number in international form: 05xx is a Turkish mobile. */
export function reach(s: { phone: string | null; latitude: number | null; longitude: number | null }, text: string) {
  const phone = s.phone?.trim() ?? '', digits = phone.replace(/\D/g, ''), number = phone.replace(/[^\d+]/g, '');
  const wa = /^05\d{9}$/.test(digits) ? '9' + digits : /^5\d{9}$/.test(digits) ? '90' + digits : /^(00|\+)/.test(phone) ? digits.replace(/^00/, '') : '';
  return {
    call: digits ? `tel:${number}` : null, sms: digits ? `sms:${number}` : null,
    whatsapp: wa ? `https://wa.me/${wa}?text=${encodeURIComponent(text)}` : null,
    map: s.latitude !== null ? `https://www.google.com/maps/dir/?api=1&destination=${s.latitude},${s.longitude}` : null, // opens the maps app on a phone
  };
}
