import type { CapacitorConfig } from '@capacitor/cli';
import { KeyboardResize, KeyboardStyle } from '@capacitor/keyboard';

/**
 * Capacitor Project Configuration — Ready for Android APK & iOS App Store Packaging.
 *
 * Runtime & Networking Contract:
 * - `server.androidScheme = 'https'` keeps Android WebView on a secure origin (`https://localhost`)
 *   so IndexedDB outbox persistence, WebCrypto, and Share APIs work reliably.
 * - `server.iosScheme = 'bxarena'` registers the custom iOS WKWebView scheme paired with
 *   Universal Links (`public/.well-known/apple-app-site-association`).
 * - Because native bundles load static assets from `webDir: 'dist'` instead of the API origin,
 *   production APK/iOS builds MUST set `VITE_API_BASE_URL` (e.g. `https://bxarena.com`)
 *   before running `npm --workspace apps/web run build && npm --workspace apps/web run cap:sync`.
 *   `src/lib/runtimeConfig.ts` automatically routes REST, SSE, CSV exports, and WSS streams to
 *   `VITE_API_BASE_URL` and attaches `X-Client-Surface` + `Authorization: Bearer <token>` inside
 *   Capacitor while keeping browser Web PWA strictly HttpOnly cookie-only.
 * - Keeps iOS 3.1.1 (IAP) vs 3.1.3(e) (External Offline Fees) boundaries intact via
 *   `@beyblade-x-arena/sync-protocol` compliance guards.
 */
const DEEP_MIDNIGHT_NAVY = '#0E1525';

const config: CapacitorConfig = {
  appId: 'com.bxarena.app',
  appName: 'BX Arena',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    iosScheme: 'bxarena',
    cleartext: false,
  },
  ios: {
    contentInset: 'automatic',
    preferredContentMode: 'mobile',
    backgroundColor: DEEP_MIDNIGHT_NAVY,
  },
  android: {
    backgroundColor: DEEP_MIDNIGHT_NAVY,
    allowMixedContent: false,
    captureInput: true,
    adjustMarginsForEdgeToEdge: 'auto',
  },
  plugins: {
    Keyboard: {
      resize: KeyboardResize.Body,
      style: KeyboardStyle.Dark,
      resizeOnFullScreen: true,
    },
    SplashScreen: {
      launchAutoHide: true,
      backgroundColor: DEEP_MIDNIGHT_NAVY,
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: DEEP_MIDNIGHT_NAVY,
    },
  },
};

export default config;
