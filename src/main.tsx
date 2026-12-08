import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/queryClient';
import './theme/global.css';
import './i18n';
import App from './App.tsx';

// A data router (not <BrowserRouter>) because `useBlocker` guards unsaved edits and only
// works under one. The single splat route keeps the route tree in <App />.
const router = createBrowserRouter([{ path: '*', element: <App /> }]);

// Intentionally uses `createRoot` rather than `hydrateRoot`: public routes are
// prerendered in English for crawlers/unfurlers, while the browser resolves
// client-only language (PL/EN), localStorage auth, and runtime `/env-config.js`.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      {/* No router transitions: they keep the old page on screen while a lazy chunk loads */}
      <RouterProvider router={router} useTransitions={false} />
    </QueryClientProvider>
  </StrictMode>,
);