import { getClientSurface, isNativeCapacitor } from './lib/runtimeConfig.ts';

export { isNativeCapacitor };

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
  prompt: () => Promise<void>;
}

export interface PwaInstallState {
  canInstall: boolean;
  dismissed: boolean;
  isInstalled: boolean;
  updateAvailable: boolean;
}

const DISMISS_STORAGE_KEY = 'bxa_pwa_install_dismissed';

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null;
let waitingWorker: ServiceWorker | null = null;
let listenersBound = false;
let swRefreshing = false;
let controllerChangeBound = false;
let userRequestedUpdate = false;

function readInitialDismissed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(DISMISS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function detectStandaloneInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  if (isNativeCapacitor()) return true;
  const nav = navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  try {
    return window.matchMedia('(display-mode: standalone)').matches;
  } catch {
    return false;
  }
}

let currentState: PwaInstallState = {
  canInstall: false,
  dismissed: readInitialDismissed(),
  isInstalled: detectStandaloneInstalled(),
  updateAvailable: false,
};

const subscribers = new Set<(state: PwaInstallState) => void>();

function emitState(patch: Partial<PwaInstallState>): void {
  currentState = { ...currentState, ...patch };
  for (const listener of subscribers) {
    listener(currentState);
  }
}

function bindInstallListeners(): void {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;

  if (isNativeCapacitor()) {
    emitState({ canInstall: false, isInstalled: true });
    return;
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    const promptEvent = event as BeforeInstallPromptEvent;
    promptEvent.preventDefault();
    deferredInstallPrompt = promptEvent;
    emitState({
      canInstall: !currentState.isInstalled,
    });
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    emitState({
      canInstall: false,
      isInstalled: true,
    });
  });
}

export function getPwaInstallState(): PwaInstallState {
  bindInstallListeners();
  return currentState;
}

export function subscribePwaInstall(listener: (state: PwaInstallState) => void): () => void {
  bindInstallListeners();
  subscribers.add(listener);
  listener(currentState);
  return () => {
    subscribers.delete(listener);
  };
}

export async function triggerPwaInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredInstallPrompt || isNativeCapacitor()) {
    return 'unavailable';
  }
  const promptEvent = deferredInstallPrompt;
  deferredInstallPrompt = null;
  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === 'accepted') {
      emitState({ canInstall: false, isInstalled: true });
      return 'accepted';
    }
    emitState({ canInstall: false });
    return 'dismissed';
  } catch {
    emitState({ canInstall: false });
    return 'unavailable';
  }
}

export function dismissPwaInstall(): void {
  try {
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(DISMISS_STORAGE_KEY, '1');
    }
  } catch {
    // Ignore storage errors in private browsing
  }
  emitState({ dismissed: true });
}

export function applyPwaUpdate(): void {
  if (!waitingWorker) return;
  userRequestedUpdate = true;
  waitingWorker.postMessage({ type: 'SKIP_WAITING' });
}

function wireRegistrationUpdates(
  reg: ServiceWorkerRegistration,
  hadControllerBeforeRegister: boolean,
): void {
  if (reg.waiting && navigator.serviceWorker.controller) {
    waitingWorker = reg.waiting;
    emitState({ updateAvailable: true });
  }

  reg.addEventListener('updatefound', () => {
    const installing = reg.installing;
    if (!installing) return;
    installing.addEventListener('statechange', () => {
      if (installing.state === 'installed' && navigator.serviceWorker.controller) {
        waitingWorker = installing;
        emitState({ updateAvailable: true });
      }
    });
  });

  if (!controllerChangeBound) {
    controllerChangeBound = true;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // Never reload on first-visit initial SW activation (when there was no previous controller);
      // only reload when replacing an existing controller or after the user explicitly applied an update.
      if ((!hadControllerBeforeRegister && !userRequestedUpdate) || swRefreshing) return;
      swRefreshing = true;
      window.location.reload();
    });
  }
}

export function registerServiceWorker(): void {
  if (typeof window === 'undefined') {
    return;
  }

  bindInstallListeners();

  if (!('serviceWorker' in navigator)) {
    return;
  }

  // Skip Service Worker registration inside Capacitor WKWebView / Android WebView
  // to avoid asset caching conflicts with bundled native webDir assets.
  if (isNativeCapacitor()) {
    return;
  }

  // Never cache Vite dev modules/chunks via SW: unregister stale dev SW & purge caches cleanly
  if (import.meta.env.DEV) {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => Promise.all(regs.map((r) => r.unregister())))
      .catch(() => {});
    if ('caches' in window) {
      void caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
        .catch(() => {});
    }
    return;
  }

  const doRegister = () => {
    const hadControllerBeforeRegister = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        wireRegistrationUpdates(reg, hadControllerBeforeRegister);
      })
      .catch(() => {
        // Non-fatal in sandboxed WebViews
      });
  };

  if (document.readyState === 'complete') {
    doRegister();
  } else {
    window.addEventListener('load', doRegister, { once: true });
  }
}

export function detectClientSurface(): 'WEB' | 'APK_CAPACITOR' | 'IOS_CAPACITOR' {
  const surface = getClientSurface();
  if (surface === 'CAPACITOR_ANDROID') return 'APK_CAPACITOR';
  if (surface === 'CAPACITOR_IOS') return 'IOS_CAPACITOR';
  return 'WEB';
}
