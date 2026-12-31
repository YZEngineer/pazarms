import type { NextConfig } from 'next';
import { API_URL, securityHeaders, zones } from '@bulut/shared/config';

// The public address of the whole platform: the shop itself, plus the owner and admin apps and the API behind it.
export default {
  poweredByHeader: false, transpilePackages: ['@bulut/shared'],
  headers: async () => [{ source: '/:path*', headers: securityHeaders }],
  rewrites: async () => [
    ...['api', 'media'].map(p => ({ source: `/${p}/:path*`, destination: `${API_URL}/${p}/:path*` })),
    ...Object.entries(zones).flatMap(([p, url]) => [{ source: `/${p}`, destination: `${url}/${p}` }, { source: `/${p}/:path*`, destination: `${url}/${p}/:path*` }]),
  ],
} satisfies NextConfig;
