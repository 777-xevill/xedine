import { Archivo, Hanken_Grotesk } from 'next/font/google';

/**
 * The home page's two typefaces (ADR 0073), only inside `.home`: the app keeps Inter (ADR 0063). The
 * founder's reference (nory.ai) uses Sharp Grotesk 20 and Graphik, both paid; these are their closest free
 * cousins: Archivo stretched wide and heavy for titles, Hanken Grotesk for reading. Bangla falls back to
 * Noto Sans Bengali (the root layout's `--font-bengali`).
 */
export const homeDisplay = Archivo({
  subsets: ['latin'],
  axes: ['wdth'],
  variable: '--font-home-display',
  display: 'swap',
});

export const homeText = Hanken_Grotesk({
  subsets: ['latin'],
  variable: '--font-home-text',
  display: 'swap',
});
