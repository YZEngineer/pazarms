import type { NextConfig } from 'next';
import { zoneConfig } from '@bulut/shared/config';

export default zoneConfig('/admin') satisfies NextConfig;
