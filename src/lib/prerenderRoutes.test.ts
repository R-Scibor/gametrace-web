import { describe, it, expect } from 'vitest';
import { injectPrerenderedPage, PRERENDER_ROUTES } from './prerenderRoutes';
import { renderRoute } from '../entry-prerender';

const SAMPLE_TEMPLATE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/png" href="/favicon.png" />
    <title>GameTrace | Default</title>
    <meta
      name="description"
      content="Default multiline desc"
    />
    <meta name="robots" content="index, follow" />
    <link rel="canonical" href="https://gametrace.rscibor.dev/welcome" />
    <meta property="og:title" content="Default OG" />
    <meta property="og:url" content="https://gametrace.rscibor.dev/welcome" />
    <meta
      property="og:image:alt"
      content="Default alt"
    />
    <meta name="twitter:card" content="summary_large_image" />
    <script type="module" crossorigin src="/assets/index.js"></script>
    <link rel="stylesheet" crossorigin href="/assets/index.css" />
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

  it('injects per-route metadata and JSON-LD before asset tags without duplicating SEO tags', () => {
    const faqRoute = PRERENDER_ROUTES.find((r) => r.path === '/faq')!;
    const out = injectPrerenderedPage(SAMPLE_TEMPLATE, {
      appHtml: '<main><h1>Frequently Asked Questions</h1></main>',
      meta: faqRoute.meta,
      jsonLd: faqRoute.jsonLd,
    });

    expect(out.match(/<title>/g)).toHaveLength(1);
    expect(out.match(/name="description"/g)).toHaveLength(1);
    expect(out.match(/name="robots"/g)).toHaveLength(1);
    expect(out.match(/rel="canonical"/g)).toHaveLength(1);
    expect(out.match(/property="og:url"/g)).toHaveLength(1);
    expect(out.match(/property="og:image:alt"/g)).toHaveLength(1);
    expect(out.match(/name="twitter:card"/g)).toHaveLength(1);
    expect(out.match(/type="application\/ld\+json"/g)).toHaveLength(1);

    expect(out.indexOf('<title>')).toBeLessThan(out.indexOf('<script type="module"'));
    expect(out).toContain(`<title>${faqRoute.meta.title}</title>`);
    expect(out).toContain(`<link rel="canonical" href="https://gametrace.rscibor.dev/faq" />`);
    expect(out).toContain('<script type="application/ld+json">');
    expect(out).toContain('"@type":"FAQPage"');
    expect(out).toContain('<div id="root"><main><h1>Frequently Asked Questions</h1></main></div>');
    expect(out).toContain('<script type="module" crossorigin src="/assets/index.js"></script>');
  });

  it('preserves literal $ replacement patterns in appHtml and escapes meta attributes', () => {
    const out = injectPrerenderedPage(SAMPLE_TEMPLATE, {
      appHtml: '<main><p>Price $&amp; $$ $` $\' ok</p></main>',
      meta: {
        title: 'A & B <"test">',
        description: 'Desc with "quotes" & <tags>',
        canonicalUrl: 'https://gametrace.rscibor.dev/welcome',
        ogImageAlt: 'Alt "quoted" & <safe>',
      },
    });

    expect(out).toContain('<div id="root"><main><p>Price $&amp; $$ $` $\' ok</p></main></div>');
    expect(out).toContain('<title>A &amp; B &lt;&quot;test&quot;&gt;</title>');
    expect(out).toContain('content="Desc with &quot;quotes&quot; &amp; &lt;tags&gt;"');
    expect(out).toContain('content="Alt &quot;quoted&quot; &amp; &lt;safe&gt;"');
  });

  it('throws when template is missing </head> or #root marker', () => {
    const meta = PRERENDER_ROUTES[0].meta;
    expect(() => injectPrerenderedPage('<html><body><div id="root"></div></body></html>', { appHtml: '', meta })).toThrow(
      'missing </head>',
    );
    expect(() => injectPrerenderedPage('<html><head></head><body></body></html>', { appHtml: '', meta })).toThrow(
      'missing <div id="root"></div>',
    );
  });

  it('renders all 4 public routes to English static HTML without SSR placeholder regressions', async () => {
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

    const privacyHtml = await renderRoute('/privacy');
    expect(privacyHtml).toContain('7 days');
    expect(privacyHtml).not.toContain('- days');
  });
});
