import type { NextConfig } from 'next';
import { securityHeaders } from '@bulut/shared/config';

export default {
  poweredByHeader: false,
  serverExternalPackages: ['pg', 'exceljs', 'sharp'],
  headers: async () => [{ source: '/:path*', headers: securityHeaders }],
} satisfies NextConfig;
