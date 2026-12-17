import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { createServices, type Services } from '@/app/composition';
import '@/styles/index.css';

async function loadServices(): Promise<Services> {
  // `pnpm dev:mock` only. Both conditions are build-time constants, so a production build drops the branch and msw with it.
  if (import.meta.env.DEV && import.meta.env.MODE === 'mock') {
    return (await import('@/app/mockComposition')).createMockServices();
  }
  return createServices();
}

void loadServices().then((services) => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App services={services} />
    </StrictMode>,
  );
});
