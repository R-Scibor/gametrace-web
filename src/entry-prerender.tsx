/* eslint-disable react-refresh/only-export-components */
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from './i18n';
import { qk } from './lib/queryKeys';
import App from './App';

export { PRERENDER_ROUTES, injectPrerenderedPage } from './lib/prerenderRoutes';

const DEFAULT_SSR_GRACE_DAYS = 7;

/**
 * Renders a public route to static HTML in English (crawler-first default).
 * Uses an isolated QueryClient with retries disabled so no network/timers run.
 */
export async function renderRoute(url: string): Promise<string> {
  const prevLanguage = i18n.language;
  await i18n.changeLanguage('en');

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: Infinity,
      },
    },
  });

  // Seed documented grace-period default so /privacy does not bake "- days" during SSR.
  queryClient.setQueryData(qk.health, { grace_days: DEFAULT_SSR_GRACE_DAYS });

  try {
    return renderToString(
      <QueryClientProvider client={queryClient}>
        <StaticRouter location={url}>
          <App />
        </StaticRouter>
      </QueryClientProvider>,
    );
  } finally {
    queryClient.clear();
    if (prevLanguage && prevLanguage !== i18n.language) {
      await i18n.changeLanguage(prevLanguage);
    }
  }
}
