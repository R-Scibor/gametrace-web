import enSeo from '../i18n/locales/en/seo.json';
import enFaq from '../i18n/locales/en/faq.json';
import enPrivacy from '../i18n/locales/en/privacy.json';
import type { FaqQuestionData, FaqSectionData } from '../types/faq';
import { PRIVACY_POLICY_EFFECTIVE_DATE } from './privacyPolicy';
import { buildCanonicalUrl, DEFAULT_OG_IMAGE, SITE_NAME, SITE_ORIGIN } from './seo';

export type JsonLdGraph = Record<string, unknown>;

const AUTHOR_ID = `${SITE_ORIGIN}/#author`;
const WEBSITE_ID = `${SITE_ORIGIN}/#website`;

const AUTHOR = {
  '@type': 'Person',
  '@id': AUTHOR_ID,
  name: 'Rafał Ścibor',
  url: 'https://rscibor.dev',
  sameAs: ['https://github.com/R-Scibor'],
} as const;

const FREE_OFFER = {
  '@type': 'Offer',
  price: '0',
  priceCurrency: 'USD',
} as const;

function buildBreadcrumbs(items: Array<{ name: string; path: string }>): JsonLdGraph {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: buildCanonicalUrl(item.path),
    })),
  };
}

function stripInlineBackticks(text: string): string {
  return text.replace(/`([^`]+)`/g, '$1');
}

function formatFaqAnswer(q: FaqQuestionData): string {
  const parts: string[] = q.answer.map(stripInlineBackticks);
  if (q.steps && q.steps.length > 0) {
    parts.push(
      q.steps
        .map((rawStep, i) => {
          const step = stripInlineBackticks(rawStep).trim();
          return /^(?:step\s+\d+[:.]|\d+[.)]\s)/i.test(step) ? step : `${i + 1}. ${step}`;
        })
        .join(' '),
    );
  }
  if (q.callout?.text) {
    const text = stripInlineBackticks(q.callout.text);
    parts.push(q.callout.title ? `${q.callout.title}: ${text}` : text);
  }
  return parts.join('\n\n').trim();
}

export function buildWelcomeJsonLd(): JsonLdGraph {
  const welcomeUrl = buildCanonicalUrl('/welcome');
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': WEBSITE_ID,
        name: SITE_NAME,
        url: welcomeUrl,
        description: enSeo.welcome.description,
        inLanguage: ['en', 'pl'],
        publisher: { '@id': AUTHOR_ID },
      },
      {
        '@type': 'SoftwareApplication',
        '@id': `${SITE_ORIGIN}/#app`,
        name: SITE_NAME,
        applicationCategory: 'GameApplication',
        operatingSystem: 'Web, Android',
        url: welcomeUrl,
        downloadUrl: buildCanonicalUrl('/download/'),
        description: enSeo.welcome.description,
        inLanguage: ['en', 'pl'],
        image: DEFAULT_OG_IMAGE,
        screenshot: `${SITE_ORIGIN}/landing/app-dashboard-en.webp`,
        offers: FREE_OFFER,
        author: { '@id': AUTHOR_ID },
        featureList: [
          'Automatic game session tracking via Discord Rich Presence',
          'Voice-to-session logging with speech transcription',
          'IGDB game library catalog with covers, genres, themes, and studios',
          'Activity heatmaps, daily streaks, weekly trends, and decade breakdowns',
          'Android mobile app synced with the desktop web analytics dashboard',
        ],
      },
      AUTHOR,
    ],
  };
}

export function buildDownloadJsonLd(): JsonLdGraph {
  const downloadUrl = buildCanonicalUrl('/download/');
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'SoftwareApplication',
        '@id': `${SITE_ORIGIN}/#android-app`,
        name: `${SITE_NAME} for Android`,
        applicationCategory: 'GameApplication',
        operatingSystem: 'Android',
        url: downloadUrl,
        downloadUrl: `${SITE_ORIGIN}/download/gametrace.apk`,
        description: enSeo.download.description,
        inLanguage: ['en', 'pl'],
        image: DEFAULT_OG_IMAGE,
        screenshot: `${SITE_ORIGIN}/landing/app-mobile-en.webp`,
        offers: FREE_OFFER,
        author: AUTHOR,
      },
      buildBreadcrumbs([
        { name: SITE_NAME, path: '/welcome' },
        { name: 'Download Android App', path: '/download/' },
      ]),
    ],
  };
}

export function buildFaqJsonLd(
  sections: FaqSectionData[] = enFaq.sections as FaqSectionData[],
): JsonLdGraph {
  const faqUrl = buildCanonicalUrl('/faq');
  const mainEntity = sections.flatMap((section) =>
    section.questions.map((q) => ({
      '@type': 'Question',
      name: q.question,
      url: `${faqUrl}#q-${q.id}`,
      acceptedAnswer: {
        '@type': 'Answer',
        text: formatFaqAnswer(q),
      },
    })),
  );

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'FAQPage',
        '@id': `${faqUrl}#faq`,
        name: enFaq.documentTitle,
        url: faqUrl,
        inLanguage: 'en',
        isPartOf: { '@id': WEBSITE_ID },
        mainEntity,
      },
      buildBreadcrumbs([
        { name: SITE_NAME, path: '/welcome' },
        { name: 'Frequently Asked Questions', path: '/faq' },
      ]),
    ],
  };
}

export function buildPrivacyJsonLd(): JsonLdGraph {
  const privacyUrl = buildCanonicalUrl('/privacy');
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': `${privacyUrl}#webpage`,
        name: enPrivacy.documentTitle,
        url: privacyUrl,
        description: enSeo.privacy.description,
        inLanguage: ['en', 'pl'],
        dateModified: PRIVACY_POLICY_EFFECTIVE_DATE,
        isPartOf: { '@id': WEBSITE_ID },
      },
      buildBreadcrumbs([
        { name: SITE_NAME, path: '/welcome' },
        { name: 'Privacy Policy', path: '/privacy' },
      ]),
    ],
  };
}

/**
 * Serializes a JSON-LD object safely for embedding inside `<script type="application/ld+json">`.
 * Escapes `<`, `>`, `&`, and Unicode line separators so data can never break out of the script tag.
 */
export function serializeJsonLd(data: JsonLdGraph): string {
  return JSON.stringify(data)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
}
