import type { NextConfig } from 'next';
import { zoneConfig } from '@bulut/shared/config';

export default zoneConfig('/owner') satisfies NextConfig;
