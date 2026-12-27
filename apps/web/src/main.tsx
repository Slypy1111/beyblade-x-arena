import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App.tsx';
import { registerServiceWorker } from './pwa.ts';
import { installIosViewportGuard } from './lib/iosViewportGuard.ts';
import { hydrateNativeAuthStorage } from './lib/runtimeConfig.ts';

installIosViewportGuard();
registerServiceWorker();

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found');
}

async function bootstrap(): Promise<void> {
  // Hydrate native @capacitor/preferences bearer token before AuthProvider calls /api/auth/me
  await Promise.race([
    hydrateNativeAuthStorage(),
    new Promise<void>((resolve) => window.setTimeout(resolve, 1500)),
  ]);

  createRoot(rootEl!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void bootstrap();
