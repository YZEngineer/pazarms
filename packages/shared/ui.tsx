import { translator, type Lang } from './text';

// Usable on the server and in the browser.

/** Our own uploads can be served smaller; pictures on other sites can't. */
export const sized = (url: string, w: 480 | 960) => (url.startsWith('/media/') ? `${url}?w=${w}` : url);

export function Photo({ src, name, small, big, style }: { src?: string | null; name: string; small?: boolean; big?: boolean; style?: React.CSSProperties }) {
  return <div className={small ? 'photo sq' : 'photo'} style={style}>
    {src ? <img src={sized(src, big ? 960 : 480)} alt={name} loading={big ? 'eager' : 'lazy'} decoding="async" /> : small ? <span aria-hidden="true">{[...name.trim()][0]}</span> : <Icon name="box" size={44} />}
  </div>;
}
export const Sign = ({ lang, available }: { lang: Lang; available: boolean }) => {
  const t = translator(lang);
  return <span className={available ? 'sign' : 'sign off'}>{available ? t('متوفر') : t('غير متوفر')}</span>;
};

/** A cloud (bulut) whose lower edge is a shop awning. */
export const Logo = ({ size = 40 }: { size?: number }) => (
  <svg className="mark" width={size * 1.25} height={size} viewBox="0 0 50 40" aria-hidden="true">
    <path fill="currentColor" d="M12 25a9 9 0 0 1-1.500-17.800A12.500 12.500 0 0 1 33.500 6 9.700 9.700 0 0 1 40 25z" />
    {['#e2452f', '#fff', '#e2452f', '#fff', '#e2452f'].map((c, i) => <path key={i} fill={c} stroke="currentColor" strokeWidth="1.500" d={`M${5 + i * 8} 24h8v7a4 4 0 0 1-8 0z`} />)}
  </svg>);

/** Awning colour of a shop: always the same for the same shop. */
const COLOURS = ['#e2452f', '#1f7a4d', '#2256b8', '#c9860a', '#7a3b86', '#0f7c86', '#b8336a', '#8a4b22', '#4d5bb0', '#5c7a1e'];
export const shopColour = (key: string) => COLOURS[[...key].reduce((n, c) => (n * 31 + c.codePointAt(0)!) >>> 0, 7) % COLOURS.length];

const PATHS = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm5 12 4.500 4.500', pin: 'M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21zm0-9a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  phone: 'M6 3h3l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z',
  sms: 'M4 5h16v11H11l-5 4v-4H4zM8.500 10.500h.01M12 10.500h.01M15.500 10.500h.01',
  shop: 'M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0zM10 20v-5h4v5', box: 'M12 3 4 7v10l8 4 8-4V7zM4 7l8 4 8-4M12 11v10',
  chart: 'M4 20h16M7 16v-5M12 16V6M17 16v-8', tag: 'M3 12V4h8l10 10-7 7zM7.500 8.500h.01', key: 'M14 10a4.500 4.500 0 1 0-3.500 4.400L13 17h3v3h4v-3.500l-6.300-5.300zM8.500 9h.01', out: 'M14 4h6v16h-6M4 12h11M8 8l-4 4 4 4',
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', eye: 'M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', close: 'M6 6l12 12M18 6 6 18', filter: 'M4 6h16M7 12h10M10 18h4', sheet: 'M5 3h14v18H5zM5 9h14M5 15h14M11 9v12', star: 'M12 3.500l2.600 5.300 5.900.900-4.300 4.100 1 5.800-5.200-2.700-5.200 2.700 1-5.800L3.500 9.700l5.900-.900z', camera: 'M3 8h4l2-3h6l2 3h4v11H3zM12 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ name, size = 20 }: { name: IconName; size?: number }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>);
/** WhatsApp's own logo, in its own green, so people recognise it. */
export const WhatsApp = ({ size = 22 }: { size?: number }) => <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="#25d366" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" /></svg>;
