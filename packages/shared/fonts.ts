import { Lalezar, Readex_Pro } from 'next/font/google';

// Downloaded when the apps are built and served from our own address.
const sign = Lalezar({ weight: '400', subsets: ['arabic', 'latin', 'latin-ext'], variable: '--f-sign', display: 'swap' });
const text = Readex_Pro({ subsets: ['arabic', 'latin', 'latin-ext'], variable: '--f-text', display: 'swap' });
/** Lalezar, like painted shop signs, for headings and names of shops; Readex Pro for everything else. */
export const fonts = `${sign.variable} ${text.variable}`;
