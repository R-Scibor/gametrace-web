import { describe, it, expect } from 'vitest';
import { injectPrerenderedPage, PRERENDER_ROUTES } from './prerenderRoutes';
import { renderRoute } from '../entry-prerender';

const SAMPLE_TEMPLATE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/png" href="/favicon.png" />
    <title>GameTrace | Default</title>
    <meta name="description" content="Default desc" />
    <meta property="og:title" content="Default OG" />
    <meta property="og:url" content="https://gametrace.rscibor.dev/welcome" />
    <meta name="twitter:card" content="summary_large_image" />
    <script type="module" crossorigin src="/assets/index.js"></script>
  </head>
  <body>
    <div id="root"></div>
    <script src="/env-config.js"></script>
  </body>
</html>`;

describe('prerenderRoutes', () => {
  it('defines the 4 canonical indexable public routes with clean output paths', () => {
    expect(PRERENDER_ROUTES.map((r) => [r.path, r.outputFile, r.meta.canonicalUrl])).toEqual([
      ['/welcome', 'welcome.html', 'https://gametrace.rscibor.dev/welcome'],
      ['/download/', 'download/index.html', 'https://gametrace.rscibor.dev/download/'],
      ['/faq', 'faq.html', 'https://gametrace.rscibor.dev/faq'],
      ['/privacy', 'privacy.html', 'https://gametrace.rscibor.dev/privacy'],
    ]);

    for (const route of PRERENDER_ROUTES) {
      expect(route.meta.title.length).toBeGreaterThan(10);
      expect(route.meta.description.length).toBeGreaterThan(50);
      expect(route.meta.description.length).toBeLessThanOrEqual(155);
    }
  });

  it('injects per-route metadata and app HTML without duplicating SEO tags', () => {
    const faqRoute = PRERENDER_ROUTES.find((r) => r.path === '/faq')!;
    const out = injectPrerenderedPage(SAMPLE_TEMPLATE, {
      appHtml: '<main><h1>Frequently Asked Questions</h1></main>',
      meta: faqRoute.meta,
    });

    expect(out.match(/<title>/g)).toHaveLength(1);
    expect(out.match(/name="description"/g)).toHaveLength(1);
    expect(out.match(/rel="canonical"/g)).toHaveLength(1);
    expect(out.match(/property="og:url"/g)).toHaveLength(1);
    expect(out.match(/name="twitter:card"/g)).toHaveLength(1);

    expect(out).toContain(`<title>${faqRoute.meta.title}</title>`);
    expect(out).toContain(`<link rel="canonical" href="https://gametrace.rscibor.dev/faq" />`);
    expect(out).toContain(`<meta name="robots" content="index, follow" />`);
    expect(out).toContain(`<meta property="og:url" content="https://gametrace.rscibor.dev/faq" />`);
    expect(out).toContain('<div id="root"><main><h1>Frequently Asked Questions</h1></main></div>');
    // Preserves non-SEO head assets
    expect(out).toContain('<script type="module" crossorigin src="/assets/index.js"></script>');
  });

  it('renders all 4 public routes to English static HTML with headings', async () => {
    const expectations: Array<[string, RegExp]> = [
      ['/welcome', /Every hour you play, tracked for you/i],
      ['/download/', /Download the app/i],
      ['/faq', /Frequently Asked Questions/i],
      ['/privacy', /Privacy policy/i],
    ];

    for (const [routePath, expectedText] of expectations) {
      const html = await renderRoute(routePath);
      expect(html).toContain('<h1');
      expect(html).toMatch(expectedText);
    }
  });
});
