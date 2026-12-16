export type ClientSurface = 'WEB_PWA' | 'CAPACITOR_IOS' | 'CAPACITOR_ANDROID';

interface CapacitorWindowBridge {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
}

const NATIVE_BEARER_STORAGE_KEY = 'bxa_native_bearer_token';

function readCapacitorBridge(): CapacitorWindowBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { Capacitor?: CapacitorWindowBridge }).Capacitor;
}

function normalizeBaseUrl(raw: string | undefined): string {
  if (!raw) return '';
  return raw.trim().replace(/\/+$/, '');
}

function normalizePath(path: string): string {
  if (!path) return '/';
  return path.startsWith('/') ? path : `/${path}`;
}

export function getApiBaseUrl(): string {
  return normalizeBaseUrl(import.meta.env.VITE_API_BASE_URL);
}

/**
 * Resolves an API or download path against `VITE_API_BASE_URL` when configured
 * (Capacitor APK/iOS or split-origin CDN deploys), or keeps same-origin relative
 * paths when unset (Web PWA / Vite dev proxy).
 */
export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }
  const normalized = normalizePath(path);
  const base = getApiBaseUrl();
  return base ? `${base}${normalized}` : normalized;
}

/**
 * Resolves a WebSocket path (`ws://` or `wss://`) derived from `VITE_API_BASE_URL`
 * when configured, falling back to the current `window.location.host`.
 */
export function resolveWsUrl(path: string): string {
  if (/^wss?:\/\//i.test(path)) {
    return path;
  }
  const normalized = normalizePath(path);
  const base = getApiBaseUrl();
  if (base) {
    try {
      const parsed = new URL(base);
      const wsProtocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
      const basePath = parsed.pathname.replace(/\/+$/, '');
      return `${wsProtocol}//${parsed.host}${basePath}${normalized}`;
    } catch {
      // Fall through to window.location if VITE_API_BASE_URL is malformed
    }
  }
  if (typeof window !== 'undefined') {
    const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProtocol}//${window.location.host}${normalized}`;
  }
  return `ws://127.0.0.1:4000${normalized}`;
}

export function getClientSurface(): ClientSurface {
  const cap = readCapacitorBridge();
  if (!cap) return 'WEB_PWA';

  const platform = cap.getPlatform?.().toLowerCase();
  if (typeof cap.isNativePlatform === 'function' && !cap.isNativePlatform()) {
    return 'WEB_PWA';
  }
  if (platform === 'ios') return 'CAPACITOR_IOS';
  if (platform === 'android') return 'CAPACITOR_ANDROID';
  return 'WEB_PWA';
}

export function isNativeCapacitor(): boolean {
  return getClientSurface() !== 'WEB_PWA';
}

/**
 * Native-only session bearer token reader.
 * Browser Web PWA remains strictly HttpOnly cookie-only and always returns `null`.
 */
export function getNativeBearerToken(): string | null {
  if (!isNativeCapacitor() || typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(NATIVE_BEARER_STORAGE_KEY);
    const trimmed = raw?.trim();
    return trimmed ? trimmed : null;
  } catch {
    return null;
  }
}

/**
 * Persists or clears the session bearer token ONLY inside Capacitor native runtimes.
 * On browser Web PWA this is strictly a no-op so tokens never touch Web localStorage.
 */
export function setNativeBearerToken(token: string | null): void {
  if (!isNativeCapacitor() || typeof window === 'undefined') {
    return;
  }
  try {
    const cleaned = token?.trim() ?? '';
    if (cleaned) {
      window.localStorage.setItem(NATIVE_BEARER_STORAGE_KEY, cleaned);
    } else {
      window.localStorage.removeItem(NATIVE_BEARER_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or WebView sandbox errors
  }
}

/**
 * Builds standard cross-surface request headers (`X-Client-Surface` everywhere,
 * plus `Authorization: Bearer <token>` exclusively inside Capacitor when signed in).
 */
export function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    'X-Client-Surface': getClientSurface(),
    ...(extra ?? {}),
  };

  if (isNativeCapacitor()) {
    const token = getNativeBearerToken();
    const hasAuthHeader = Object.keys(headers).some(
      (key) => key.toLowerCase() === 'authorization',
    );
    if (token && !hasAuthHeader) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  return headers;
}
