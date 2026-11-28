import { describe, it, expect, beforeEach } from 'vitest';
import { renderWithProviders } from '../../test/utils';
import { PageMeta } from './PageMeta';

function getMeta(attr: 'name' | 'property', key: string): string | null {
  return document.head.querySelector(`meta[${attr}="${key}"]`)?.getAttribute('content') ?? null;
}

describe('PageMeta', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
    document.title = 'GameTrace';
  });

  it('sets title, description, canonical, and social tags for an indexable page', () => {
    renderWithProviders(
      <PageMeta
        title="Frequently Asked Questions | GameTrace"
        description="Answers about Discord tracking, voice sessions, and analytics."
        canonicalPath="/faq"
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
    expect(getMeta('property', 'og:url')).toBe('https://gametrace.rscibor.dev/faq');
    expect(getMeta('property', 'og:title')).toBe('Frequently Asked Questions | GameTrace');
    expect(getMeta('property', 'og:image')).toBe('https://gametrace.rscibor.dev/og-image.png');
    expect(getMeta('name', 'twitter:card')).toBe('summary_large_image');
  });

  it('sets noindex, nofollow and strips stale canonical and og:url when noIndex is true', () => {
    const { rerender, unmount } = renderWithProviders(
      <PageMeta title="Welcome | GameTrace" canonicalPath="/welcome" />,
    );

    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://gametrace.rscibor.dev/welcome',
    );
    expect(getMeta('property', 'og:url')).toBe('https://gametrace.rscibor.dev/welcome');

    rerender(<PageMeta title="Log in | GameTrace" canonicalPath="/login" noIndex />);

    expect(getMeta('name', 'robots')).toBe('noindex, nofollow');
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull();
    expect(getMeta('property', 'og:url')).toBeNull();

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
