import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { Language } from '../i18n/resolve';
import {
  buildCanonicalUrl,
  DEFAULT_OG_IMAGE,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_TYPE,
  DEFAULT_OG_IMAGE_WIDTH,
  DEFAULT_SEO,
  ogLocaleFor,
  SITE_NAME,
} from '../lib/seo';

interface BasePageMetaProps {
  /** Full document title (e.g. "FAQ | GameTrace"). */
  title: string;
  /** Optional meta description for search engines and social cards. */
  description?: string;
}

interface IndexablePageMetaProps extends BasePageMetaProps {
  noIndex?: false;
  /** Route path used to build the canonical and og:url tags (e.g. "/faq"). */
  canonicalPath: string;
  /** Alt text for the OG image. */
  ogImageAlt?: string;
}

interface NoIndexPageMetaProps extends BasePageMetaProps {
  /** Marks utility, auth, protected, and error pages as non-indexable. */
  noIndex: true;
  canonicalPath?: never;
  ogImageAlt?: never;
}

export type PageMetaProps = IndexablePageMetaProps | NoIndexPageMetaProps;

const SOCIAL_META_KEYS: Array<['name' | 'property', string]> = [
  ['property', 'og:type'],
  ['property', 'og:site_name'],
  ['property', 'og:url'],
  ['property', 'og:title'],
  ['property', 'og:description'],
  ['property', 'og:image'],
  ['property', 'og:image:type'],
  ['property', 'og:image:width'],
  ['property', 'og:image:height'],
  ['property', 'og:image:alt'],
  ['property', 'og:locale'],
  ['property', 'og:locale:alternate'],
  ['name', 'twitter:card'],
  ['name', 'twitter:title'],
  ['name', 'twitter:description'],
  ['name', 'twitter:image'],
  ['name', 'twitter:image:alt'],
];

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
export function PageMeta(props: PageMetaProps) {
  const { title, description, noIndex = false } = props;
  const canonicalPath = noIndex ? undefined : props.canonicalPath;
  const ogImageAlt = noIndex ? undefined : props.ogImageAlt;

  const { i18n } = useTranslation();
  const language: Language = i18n.language?.startsWith('pl') ? 'pl' : 'en';

  useEffect(() => {
    const prevTitle = document.title;
    document.title = title;

    if (noIndex) {
      upsertMeta('name', 'robots', 'noindex, nofollow');
      if (description) {
        upsertMeta('name', 'description', description);
      } else {
        removeMeta('name', 'description');
      }
      removeLink('canonical');
      for (const [attr, key] of SOCIAL_META_KEYS) {
        removeMeta(attr, key);
      }
      document.head
        .querySelectorAll('script[type="application/ld+json"]')
        .forEach((node) => node.remove());

      return () => {
        document.title = prevTitle;
        removeMeta('name', 'robots');
      };
    }

    const effectiveDescription = description ?? DEFAULT_SEO.description;
    const effectiveAlt = ogImageAlt ?? DEFAULT_SEO.ogImageAlt;
    const canonicalUrl = buildCanonicalUrl(canonicalPath!);
    const { primary: ogLocale, alternate: ogLocaleAlt } = ogLocaleFor(language);

    upsertMeta('name', 'description', effectiveDescription);
    upsertMeta('name', 'robots', 'index, follow');
    upsertLink('canonical', canonicalUrl);

    upsertMeta('property', 'og:type', 'website');
    upsertMeta('property', 'og:site_name', SITE_NAME);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', effectiveDescription);
    upsertMeta('property', 'og:image', DEFAULT_OG_IMAGE);
    upsertMeta('property', 'og:image:type', DEFAULT_OG_IMAGE_TYPE);
    upsertMeta('property', 'og:image:width', DEFAULT_OG_IMAGE_WIDTH);
    upsertMeta('property', 'og:image:height', DEFAULT_OG_IMAGE_HEIGHT);
    upsertMeta('property', 'og:image:alt', effectiveAlt);
    upsertMeta('property', 'og:locale', ogLocale);
    upsertMeta('property', 'og:locale:alternate', ogLocaleAlt);

    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', effectiveDescription);
    upsertMeta('name', 'twitter:image', DEFAULT_OG_IMAGE);
    upsertMeta('name', 'twitter:image:alt', effectiveAlt);

    return () => {
      document.title = prevTitle;
    };
  }, [title, description, canonicalPath, noIndex, ogImageAlt, language]);

  return null;
}
