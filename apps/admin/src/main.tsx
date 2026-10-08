import '@fontsource-variable/manrope';
import './styles.css';
import { QueryClient } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { AdminRuntimeConfig } from '@vichitra/shared';
import { createAdapters } from './adapters';
import { App } from './App';
import { BootError } from './screens/BootError';
import { createServices } from './data/services';

/**
 * Boot: /config.json (written at deploy time, or served by devkit in local mode) →
 * validate → build adapters → render. A missing or broken config shows a clear screen
 * instead of a blank page.
 */
async function boot() {
  const root = createRoot(document.getElementById('root') as HTMLElement);
  try {
    const res = await fetch('/config.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`/config.json returned ${res.status}`);
    const config = AdminRuntimeConfig.parse(await res.json());
    const adapters = await createAdapters(config);
    const queryClient = new QueryClient({
      defaultOptions: { queries: { refetchOnWindowFocus: true }, mutations: { retry: false } },
    });
    const services = createServices(adapters, queryClient);
    root.render(
      <StrictMode>
        <App services={services} />
      </StrictMode>,
    );
  } catch (error) {
    root.render(<BootError error={error} />);
  }
}

void boot();
