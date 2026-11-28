import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const SSR_DIR = path.join(ROOT_DIR, 'dist-ssr');
const SSR_ENTRY = path.join(SSR_DIR, 'entry-prerender.js');

async function main() {
  try {
    const templateHtml = await fs.readFile(path.join(DIST_DIR, 'index.html'), 'utf8');
    const ssrModule = await import(pathToFileURL(SSR_ENTRY).href);
    const { PRERENDER_ROUTES, renderRoute, injectPrerenderedPage } = ssrModule;

    for (const route of PRERENDER_ROUTES) {
      const appHtml = await renderRoute(route.path);
      if (!appHtml || !appHtml.includes('<h1')) {
        throw new Error(`Prerendered output for ${route.path} is missing expected <h1> content`);
      }

      const html = injectPrerenderedPage(templateHtml, {
        appHtml,
        meta: route.meta,
        jsonLd: route.jsonLd,
      });

      const outPath = path.join(DIST_DIR, route.outputFile);
      await fs.mkdir(path.dirname(outPath), { recursive: true });
      await fs.writeFile(outPath, html, 'utf8');
      console.log(`prerendered ${route.path} -> dist/${route.outputFile} (${html.length} bytes)`);
    }
  } finally {
    await fs.rm(SSR_DIR, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
