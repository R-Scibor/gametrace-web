/* eslint-disable react-refresh/only-export-components */
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import i18n from './i18n';
import App from './App';

export { PRERENDER_ROUTES, injectPrerenderedPage } from './lib/prerenderRoutes';

/**
 * Renders a public route to static HTML in English (crawler-first default).
 * Uses an isolated QueryClient with retries disabled so no network/timers run.
 */
export async function renderRoute(url: string): Promise<string> {
  await i18n.changeLanguage('en');

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: Infinity,
      },
    },
  });

  const html = renderToString(
    <QueryClientProvider client={queryClient}>
      <StaticRouter location={url}>
        <App />
      </StaticRouter>
    </QueryClientProvider>,
  );

  queryClient.clear();
  return html;
}
