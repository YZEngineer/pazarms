/** Same for the five apps. */
export const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // Keep a preview out of search engines; decided when the apps are built.
  ...(process.env.BULUT_PREVIEW ? [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] : []),
];
export const API_URL = process.env.API_URL ?? 'http://127.0.0.1:4400';
export const zones = { owner: process.env.OWNER_URL ?? 'http://127.0.0.1:4402', admin: process.env.ADMIN_URL ?? 'http://127.0.0.1:4403', pazar: process.env.PAZAR_URL ?? 'http://127.0.0.1:4404' };

/** Owner, admin and Pazar apps live under their own path, and reach the API through their own address so cookies stay first-party. */
export const zoneConfig = (basePath: '/owner' | '/admin' | '/pazar') => ({
  basePath, poweredByHeader: false, transpilePackages: ['@bulut/shared'],
  headers: async () => [{ source: '/:path*', basePath: false as const, headers: securityHeaders }],
  rewrites: async () => ['api', 'media'].map(p => ({ source: `/${p}/:path*`, destination: `${API_URL}/${p}/:path*`, basePath: false as const })),
  redirects: async () => [{ source: '/', destination: basePath, basePath: false as const, permanent: false }],
});
