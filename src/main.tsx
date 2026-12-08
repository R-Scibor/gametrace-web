import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './lib/queryClient';
import './theme/global.css';
import './i18n';
import App from './App.tsx';

// Intentionally uses `createRoot` rather than `hydrateRoot`: public routes are
// prerendered in English for crawlers/unfurlers, while the browser resolves
// client-only language (PL/EN), localStorage auth, and runtime `/env-config.js`.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter useTransitions={false}>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);