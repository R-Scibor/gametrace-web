import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { Language } from '../i18n/resolve';
import {
  buildCanonicalUrl,
  DEFAULT_OG_IMAGE,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_WIDTH,
  DEFAULT_SEO,
  ogLocaleFor,
  SITE_NAME,
} from '../lib/seo';

export interface PageMetaProps {
  /** Full document title (e.g. "FAQ | GameTrace"). */
  title: string;
  /** Meta description for search engines and social cards. */
  description?: string;
  /** Route path used to build the canonical and og:url tags (e.g. "/faq"). */
  canonicalPath?: string;
  /** Marks utility, auth, and error pages as non-indexable. */
  noIndex?: boolean;
  /** Optional custom OG image URL (absolute). Defaults to site OG card. */
  ogImage?: string;
  /** Alt text for the OG image. */
  ogImageAlt?: string;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function removeMeta(attr: 'name' | 'property', key: string): void {
  document.head.querySelector(`meta[${attr}="${key}"]`)?.remove();
}

function upsertLink(rel: string, href: string): void {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function removeLink(rel: string): void {
  document.head.querySelector(`link[rel="${rel}"]`)?.remove();
}

/**
 * Synchronizes document head metadata (title, description, robots, canonical,
 * Open Graph, Twitter Card) for the active route without duplicating tags
 * already present in `index.html`.
 */
export function PageMeta({
  title,
  description,
  canonicalPath,
  noIndex = false,
  ogImage = DEFAULT_OG_IMAGE,
  ogImageAlt = DEFAULT_SEO.ogImageAlt,
}: PageMetaProps) {
  const { i18n } = useTranslation();
  const language: Language = i18n.language?.startsWith('pl') ? 'pl' : 'en';

  useEffect(() => {
    const prevTitle = document.title;
    document.title = title;

    const effectiveDescription = description ?? DEFAULT_SEO.description;
    const canonicalUrl = canonicalPath ? buildCanonicalUrl(canonicalPath) : null;
    const { primary: ogLocale, alternate: ogLocaleAlt } = ogLocaleFor(language);

    upsertMeta('name', 'description', effectiveDescription);
    upsertMeta('name', 'robots', noIndex ? 'noindex, nofollow' : 'index, follow');

    if (!noIndex && canonicalUrl) {
      upsertLink('canonical', canonicalUrl);
      upsertMeta('property', 'og:url', canonicalUrl);
    } else {
      removeLink('canonical');
      removeMeta('property', 'og:url');
    }

    upsertMeta('property', 'og:type', 'website');
    upsertMeta('property', 'og:site_name', SITE_NAME);
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', effectiveDescription);
    upsertMeta('property', 'og:image', ogImage);
    upsertMeta('property', 'og:image:width', DEFAULT_OG_IMAGE_WIDTH);
    upsertMeta('property', 'og:image:height', DEFAULT_OG_IMAGE_HEIGHT);
    upsertMeta('property', 'og:image:alt', ogImageAlt);
    upsertMeta('property', 'og:locale', ogLocale);
    upsertMeta('property', 'og:locale:alternate', ogLocaleAlt);

    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', effectiveDescription);
    upsertMeta('name', 'twitter:image', ogImage);

    return () => {
      document.title = prevTitle;
      if (noIndex) {
        removeMeta('name', 'robots');
      }
    };
  }, [title, description, canonicalPath, noIndex, ogImage, ogImageAlt, language]);

  return null;
}
