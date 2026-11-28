import enSeo from '../i18n/locales/en/seo.json';
import enFaq from '../i18n/locales/en/faq.json';
import enPrivacy from '../i18n/locales/en/privacy.json';
import {
  buildCanonicalUrl,
  DEFAULT_OG_IMAGE,
  DEFAULT_OG_IMAGE_HEIGHT,
  DEFAULT_OG_IMAGE_TYPE,
  DEFAULT_OG_IMAGE_WIDTH,
  SITE_NAME,
} from './seo';
import {
  buildDownloadJsonLd,
  buildFaqJsonLd,
  buildPrivacyJsonLd,
  buildWelcomeJsonLd,
  serializeJsonLd,
  type JsonLdGraph,
} from './structuredData';

export interface PrerenderRoute {
  /** Route path passed to StaticRouter (e.g. "/welcome", "/download/"). */
  path: string;
  /** Output file path relative to `dist/` (matches nginx `try_files $uri $uri.html $uri/`). */
  outputFile: string;
  /** Per-route English SEO metadata baked into the prerendered HTML `<head>`. */
  meta: {
    title: string;
    description: string;
    canonicalUrl: string;
    ogImageAlt: string;
  };
  /** Route-specific Schema.org JSON-LD graph embedded in `<head>`. */
  jsonLd: JsonLdGraph;
}

export const PRERENDER_ROUTES: readonly PrerenderRoute[] = [
  {
    path: '/welcome',
    outputFile: 'welcome.html',
    meta: {
      title: enSeo.welcome.title,
      description: enSeo.welcome.description,
      canonicalUrl: buildCanonicalUrl('/welcome'),
      ogImageAlt: enSeo.ogImageAlt,
    },
    jsonLd: buildWelcomeJsonLd(),
  },
  {
    path: '/download/',
    outputFile: 'download/index.html',
    meta: {
      title: enSeo.download.title,
      description: enSeo.download.description,
      canonicalUrl: buildCanonicalUrl('/download/'),
      ogImageAlt: enSeo.ogImageAlt,
    },
    jsonLd: buildDownloadJsonLd(),
  },
  {
    path: '/faq',
    outputFile: 'faq.html',
    meta: {
      title: enFaq.documentTitle,
      description: enSeo.faq.description,
      canonicalUrl: buildCanonicalUrl('/faq'),
      ogImageAlt: enSeo.ogImageAlt,
    },
    jsonLd: buildFaqJsonLd(),
  },
  {
    path: '/privacy',
    outputFile: 'privacy.html',
    meta: {
      title: enPrivacy.documentTitle,
      description: enSeo.privacy.description,
      canonicalUrl: buildCanonicalUrl('/privacy'),
      ogImageAlt: enSeo.ogImageAlt,
    },
    jsonLd: buildPrivacyJsonLd(),
  },
];

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function buildHeadTags(meta: PrerenderRoute['meta'], jsonLd?: JsonLdGraph): string {
  const title = escapeHtml(meta.title);
  const description = escapeHtml(meta.description);
  const canonical = escapeHtml(meta.canonicalUrl);
  const ogAlt = escapeHtml(meta.ogImageAlt);

  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta name="robots" content="index, follow" />`,
    `<link rel="canonical" href="${canonical}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />`,
    `<meta property="og:url" content="${canonical}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:image" content="${escapeHtml(DEFAULT_OG_IMAGE)}" />`,
    `<meta property="og:image:type" content="${escapeHtml(DEFAULT_OG_IMAGE_TYPE)}" />`,
    `<meta property="og:image:width" content="${escapeHtml(DEFAULT_OG_IMAGE_WIDTH)}" />`,
    `<meta property="og:image:height" content="${escapeHtml(DEFAULT_OG_IMAGE_HEIGHT)}" />`,
    `<meta property="og:image:alt" content="${ogAlt}" />`,
    `<meta property="og:locale" content="en_US" />`,
    `<meta property="og:locale:alternate" content="pl_PL" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
    `<meta name="twitter:image" content="${escapeHtml(DEFAULT_OG_IMAGE)}" />`,
    `<meta name="twitter:image:alt" content="${ogAlt}" />`,
  ];

  if (jsonLd) {
    tags.push(`<script type="application/ld+json">${serializeJsonLd(jsonLd)}</script>`);
  }

  return tags.join('\n    ');
}

const STRIP_SEO_PATTERNS: RegExp[] = [
  /<title\b[^>]*>[\s\S]*?<\/title>\s*/gi,
  /<meta\s+[^>]*name=["']?(?:description|robots|twitter:[^"'\s>]+)["']?[^>]*\/?>\s*/gi,
  /<meta\s+[^>]*property=["']?og:[^"'\s>]+["']?[^>]*\/?>\s*/gi,
  /<link\s+[^>]*rel=["']?canonical["']?[^>]*\/?>\s*/gi,
  /<script\s+[^>]*type=["']?application\/ld\+json["']?[^>]*>[\s\S]*?<\/script>\s*/gi,
];

/**
 * Produces a complete prerendered HTML document from the built `dist/index.html`
 * template by replacing SEO head tags with route-specific values and injecting
 * the SSR-rendered React markup into `#root`.
 */
export function injectPrerenderedPage(
  templateHtml: string,
  input: { appHtml: string; meta: PrerenderRoute['meta']; jsonLd?: JsonLdGraph },
): string {
  const headCloseIdx = templateHtml.indexOf('</head>');
  if (headCloseIdx === -1) {
    throw new Error('Prerender template is missing </head>');
  }

  let head = templateHtml.slice(0, headCloseIdx);
  const rest = templateHtml.slice(headCloseIdx);

  for (const pattern of STRIP_SEO_PATTERNS) {
    head = head.replace(pattern, '');
  }

  const headTags = buildHeadTags(input.meta, input.jsonLd);
  const firstAssetMatch = head.match(/<(?:script\b|link\s+[^>]*rel=["']?(?:modulepreload|stylesheet)["']?)/i);
  const headWithMeta =
    firstAssetMatch && firstAssetMatch.index !== undefined
      ? `${head.slice(0, firstAssetMatch.index).trimEnd()}\n    ${headTags}\n    ${head.slice(firstAssetMatch.index).trimStart()}`
      : `${head.trimEnd()}\n    ${headTags}\n  `;

  const merged = headWithMeta + rest;

  const rootMarker = '<div id="root"></div>';
  if (!merged.includes(rootMarker)) {
    throw new Error('Prerender template is missing <div id="root"></div>');
  }

  // Use a replacer callback so `$&`, `$$`, `` $` ``, `$'` in appHtml are treated literally.
  return merged.replace(rootMarker, () => `<div id="root">${input.appHtml}</div>`);
}
