import { describe, it, expect } from 'vitest';
import { buildCanonicalUrl, ogLocaleFor, SITE_ORIGIN } from './seo';

describe('seo helpers', () => {
  it('builds canonical URLs with leading slash and preserves trailing slashes', () => {
    expect(buildCanonicalUrl('/welcome')).toBe(`${SITE_ORIGIN}/welcome`);
    expect(buildCanonicalUrl('/download/')).toBe(`${SITE_ORIGIN}/download/`);
    expect(buildCanonicalUrl('faq')).toBe(`${SITE_ORIGIN}/faq`);
    expect(buildCanonicalUrl('/')).toBe(`${SITE_ORIGIN}/`);
    expect(buildCanonicalUrl('')).toBe(`${SITE_ORIGIN}/`);
  });

  it('strips query strings and hash fragments from canonical paths', () => {
    expect(buildCanonicalUrl('/faq?q=discord#q-bot')).toBe(`${SITE_ORIGIN}/faq`);
    expect(buildCanonicalUrl('/welcome?onboarding=1')).toBe(`${SITE_ORIGIN}/welcome`);
    expect(buildCanonicalUrl('/#top')).toBe(`${SITE_ORIGIN}/`);
  });

  it('returns primary and alternate Open Graph locales', () => {
    expect(ogLocaleFor('en')).toEqual({ primary: 'en_US', alternate: 'pl_PL' });
    expect(ogLocaleFor('pl')).toEqual({ primary: 'pl_PL', alternate: 'en_US' });
  });
});
