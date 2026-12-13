import { describe, it, expect } from 'vitest';
import enFaq from '../i18n/locales/en/faq.json';
import type { FaqSectionData } from '../types/faq';
import { PRIVACY_POLICY_EFFECTIVE_DATE } from './privacyPolicy';
import {
  buildDownloadJsonLd,
  buildFaqJsonLd,
  buildPrivacyJsonLd,
  buildWelcomeJsonLd,
  serializeJsonLd,
} from './structuredData';

describe('structuredData', () => {
  it('builds valid WebSite + SoftwareApplication + Person JSON-LD for /welcome', () => {
    const graph = buildWelcomeJsonLd();
    const nodes = graph['@graph'] as Array<Record<string, unknown>>;

    expect(graph['@context']).toBe('https://schema.org');
    expect(nodes.map((n) => n['@type'])).toEqual(['WebSite', 'SoftwareApplication', 'Person']);
    expect(nodes[1].operatingSystem).toBe('Web, Android');
    expect((nodes[1].offers as Record<string, unknown>).price).toBe('0');
    expect(nodes[2]).toMatchObject({
      '@type': 'Person',
      name: 'Rafał Ścibor',
      url: 'https://rscibor.dev',
      sameAs: ['https://github.com/R-Scibor'],
    });
  });

  it('builds valid Android SoftwareApplication + BreadcrumbList for /download/', () => {
    const graph = buildDownloadJsonLd();
    const nodes = graph['@graph'] as Array<Record<string, unknown>>;

    expect(nodes.map((n) => n['@type'])).toEqual(['SoftwareApplication', 'BreadcrumbList']);
    expect(nodes[0].operatingSystem).toBe('Android');
    expect(nodes[0].downloadUrl).toBe('https://gametrace.rscibor.dev/download/gametrace.apk');

    const crumbs = nodes[1].itemListElement as Array<{ position: number; item: string }>;
    expect(crumbs.map((c) => [c.position, c.item])).toEqual([
      [1, 'https://gametrace.rscibor.dev/welcome'],
      [2, 'https://gametrace.rscibor.dev/download/'],
    ]);
  });

  it('auto-generates clean FAQPage JSON-LD containing every question in en/faq.json', () => {
    const sections = enFaq.sections as FaqSectionData[];
    const expectedCount = sections.reduce((sum, s) => sum + s.questions.length, 0);

    const graph = buildFaqJsonLd();
    const nodes = graph['@graph'] as Array<Record<string, unknown>>;
    const faqPage = nodes[0];
    const mainEntity = faqPage.mainEntity as Array<{
      '@type': string;
      name: string;
      url: string;
      acceptedAnswer: { '@type': string; text: string };
    }>;

    expect(nodes.map((n) => n['@type'])).toEqual(['FAQPage', 'BreadcrumbList']);
    expect(mainEntity).toHaveLength(expectedCount);
    expect(expectedCount).toBeGreaterThan(15);

    for (const entry of mainEntity) {
      expect(entry['@type']).toBe('Question');
      expect(entry.name.length).toBeGreaterThan(5);
      expect(entry.url).toMatch(/^https:\/\/gametrace\.rscibor\.dev\/faq#q-/);
      expect(entry.acceptedAnswer['@type']).toBe('Answer');
      expect(entry.acceptedAnswer.text.length).toBeGreaterThan(20);
      expect(entry.acceptedAnswer.text).not.toMatch(/\{\{[^}]+\}\}/);
      expect(entry.acceptedAnswer.text).not.toContain('`');
      expect(entry.acceptedAnswer.text).not.toMatch(/\b1\.\s+Step\s+1:/i);
    }
  });

  it('builds valid WebPage + BreadcrumbList for /privacy synced with PRIVACY_POLICY_EFFECTIVE_DATE', () => {
    const graph = buildPrivacyJsonLd();
    const nodes = graph['@graph'] as Array<Record<string, unknown>>;

    expect(nodes.map((n) => n['@type'])).toEqual(['WebPage', 'BreadcrumbList']);
    expect(nodes[0].url).toBe('https://gametrace.rscibor.dev/privacy');
    expect(nodes[0].dateModified).toBe(PRIVACY_POLICY_EFFECTIVE_DATE);
  });

  it('escapes script-breaking characters in serializeJsonLd while remaining valid JSON', () => {
    const serialized = serializeJsonLd({
      '@context': 'https://schema.org',
      text: '</script><!-- & \u2028 \u2029 -->',
    });

    expect(serialized).not.toContain('</script>');
    expect(serialized).not.toContain('<!--');
    expect(serialized).not.toContain('\u2028');
    expect(serialized).not.toContain('\u2029');
    expect(JSON.parse(serialized)).toEqual({
      '@context': 'https://schema.org',
      text: '</script><!-- & \u2028 \u2029 -->',
    });
  });
});
