import { describe, it, expect, beforeEach } from 'vitest';
import i18n from '../i18n';
import { renderWithProviders } from '../../test/utils';
import { PageMeta } from './PageMeta';

function getMeta(attr: 'name' | 'property', key: string): string | null {
  return document.head.querySelector(`meta[${attr}="${key}"]`)?.getAttribute('content') ?? null;
}

describe('PageMeta', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
    document.title = 'GameTrace';
    void i18n.changeLanguage('en');
  });

  it('sets title, description, canonical, and full social tags for an indexable page', () => {
    renderWithProviders(
      <PageMeta
        title="Frequently Asked Questions | GameTrace"
        description="Answers about Discord tracking, voice sessions, and analytics."
        canonicalPath="/faq"
        ogImageAlt="GameTrace dashboard preview"
      />,
    );

    expect(document.title).toBe('Frequently Asked Questions | GameTrace');
    expect(getMeta('name', 'description')).toBe(
      'Answers about Discord tracking, voice sessions, and analytics.',
    );
    expect(getMeta('name', 'robots')).toBe('index, follow');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://gametrace.rscibor.dev/faq',
    );
    expect(getMeta('property', 'og:type')).toBe('website');
    expect(getMeta('property', 'og:site_name')).toBe('GameTrace');
    expect(getMeta('property', 'og:url')).toBe('https://gametrace.rscibor.dev/faq');
    expect(getMeta('property', 'og:title')).toBe('Frequently Asked Questions | GameTrace');
    expect(getMeta('property', 'og:description')).toBe(
      'Answers about Discord tracking, voice sessions, and analytics.',
    );
    expect(getMeta('property', 'og:image')).toBe('https://gametrace.rscibor.dev/og-image.png');
    expect(getMeta('property', 'og:image:type')).toBe('image/png');
    expect(getMeta('property', 'og:image:width')).toBe('1200');
    expect(getMeta('property', 'og:image:height')).toBe('630');
    expect(getMeta('property', 'og:image:alt')).toBe('GameTrace dashboard preview');
    expect(getMeta('property', 'og:locale')).toBe('en_US');
    expect(getMeta('property', 'og:locale:alternate')).toBe('pl_PL');
    expect(getMeta('name', 'twitter:card')).toBe('summary_large_image');
    expect(getMeta('name', 'twitter:title')).toBe('Frequently Asked Questions | GameTrace');
    expect(getMeta('name', 'twitter:description')).toBe(
      'Answers about Discord tracking, voice sessions, and analytics.',
    );
    expect(getMeta('name', 'twitter:image')).toBe('https://gametrace.rscibor.dev/og-image.png');
    expect(getMeta('name', 'twitter:image:alt')).toBe('GameTrace dashboard preview');
  });

  it('sets Polish og:locale when active language is Polish', async () => {
    await i18n.changeLanguage('pl');
    renderWithProviders(
      <PageMeta
        title="Często zadawane pytania | GameTrace"
        description="Odpowiedzi na pytania o GameTrace."
        canonicalPath="/faq"
      />,
    );

    expect(getMeta('property', 'og:locale')).toBe('pl_PL');
    expect(getMeta('property', 'og:locale:alternate')).toBe('en_US');
  });

  it('sets noindex, nofollow and strips stale canonical, social tags, and omitted description', () => {
    const { rerender, unmount } = renderWithProviders(
      <PageMeta title="Welcome | GameTrace" description="Landing desc" canonicalPath="/welcome" />,
    );

    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://gametrace.rscibor.dev/welcome',
    );
    expect(getMeta('property', 'og:url')).toBe('https://gametrace.rscibor.dev/welcome');

    const staleJsonLd = document.createElement('script');
    staleJsonLd.type = 'application/ld+json';
    staleJsonLd.textContent = '{"@context":"https://schema.org"}';
    document.head.appendChild(staleJsonLd);

    rerender(<PageMeta title="Dashboard | GameTrace" noIndex />);

    expect(getMeta('name', 'robots')).toBe('noindex, nofollow');
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
    expect(getMeta('name', 'description')).toBeNull();
    expect(getMeta('property', 'og:url')).toBeNull();
    expect(getMeta('property', 'og:title')).toBeNull();
    expect(getMeta('name', 'twitter:card')).toBeNull();
    expect(document.head.querySelector('script[type="application/ld+json"]')).toBeNull();

    unmount();

    expect(document.title).toBe('GameTrace');
    expect(getMeta('name', 'robots')).toBeNull();
  });

  it('updates existing meta tags in place instead of duplicating them', () => {
    const { rerender } = renderWithProviders(
      <PageMeta title="First | GameTrace" description="First desc" canonicalPath="/welcome" />,
    );

    rerender(
      <PageMeta title="Second | GameTrace" description="Second desc" canonicalPath="/faq" />,
    );

    expect(document.head.querySelectorAll('meta[name="description"]')).toHaveLength(1);
    expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
    expect(getMeta('name', 'description')).toBe('Second desc');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://gametrace.rscibor.dev/faq',
    );
  });
});
