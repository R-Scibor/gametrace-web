import type { Language } from '../i18n/resolve';

export const SITE_ORIGIN = 'https://gametrace.rscibor.dev';
export const SITE_NAME = 'GameTrace';
export const DEFAULT_OG_IMAGE = `${SITE_ORIGIN}/og-image.png`;
export const DEFAULT_OG_IMAGE_TYPE = 'image/png';
export const DEFAULT_OG_IMAGE_WIDTH = '1200';
export const DEFAULT_OG_IMAGE_HEIGHT = '630';

export const DEFAULT_SEO = {
  title: 'GameTrace | Automatic Game Session Tracker & Analytics',
  description:
    'Track gaming sessions automatically via Discord Rich Presence. Voice logging, IGDB library, activity heatmaps, and analytics on Web and Android.',
  canonicalPath: '/welcome',
  ogImageAlt: 'GameTrace web dashboard showing gaming session analytics and activity heatmap',
} as const;

export function buildCanonicalUrl(path: string): string {
  const clean = path.replace(/[?#].*$/, '');
  if (!clean || clean === '/') return `${SITE_ORIGIN}/`;
  const normalized = clean.startsWith('/') ? clean : `/${clean}`;
  return `${SITE_ORIGIN}${normalized}`;
}

export function ogLocaleFor(language: Language): { primary: string; alternate: string } {
  return language === 'pl'
    ? { primary: 'pl_PL', alternate: 'en_US' }
    : { primary: 'en_US', alternate: 'pl_PL' };
}
