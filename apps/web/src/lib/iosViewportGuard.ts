import { Keyboard } from '@capacitor/keyboard';
import { isNativeCapacitor } from './runtimeConfig.ts';

const EDITABLE_SELECTOR =
  'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="range"]):not([type="color"]):not([type="file"]), textarea, select, [contenteditable="true"]';

function isEditableElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return el.matches(EDITABLE_SELECTOR);
}

/**
 * Prevents iOS Safari / Capacitor WKWebView viewport zoom-lock & scroll offset drift:
 * 1. Marks native Capacitor shell with `html.cap-native` and locks native viewport scale=1.0
 *    (web browsers keep pinch-zoom accessible per WCAG 1.4.4, protected by 16px input font floor).
 * 2. Listens to `focusin` / `focusout`, `window.visualViewport`, and `@capacitor/keyboard`
 *    hide events to snap stuck `scrollX`, `offsetLeft`, and `offsetTop` back to clean alignment.
 */
export function installIosViewportGuard(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const native = isNativeCapacitor();
  if (native) {
    document.documentElement.classList.add('cap-native');
    const meta = document.querySelector('meta[name="viewport"]');
    if (meta) {
      meta.setAttribute(
        'content',
        'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover, interactive-widget=resizes-content',
      );
    }
  }

  let savedScrollY = 0;
  let editingActive = false;
  let recoveryTimers: number[] = [];

  const clearTimers = () => {
    for (const id of recoveryTimers) window.clearTimeout(id);
    recoveryTimers = [];
  };

  const syncVisualViewportVars = () => {
    const vv = window.visualViewport;
    if (!vv) return;
    document.documentElement.style.setProperty('--vvh', `${Math.round(vv.height)}px`);
    // Immediately cancel any horizontal drift caused by iOS input focus or rubber-banding
    if (window.scrollX !== 0 || vv.offsetLeft > 1) {
      window.scrollTo({ left: 0, top: window.scrollY, behavior: 'instant' as ScrollBehavior });
    }
  };

  const snapViewportRecovery = () => {
    if (isEditableElement(document.activeElement)) return;
    editingActive = false;
    const vv = window.visualViewport;
    const modalOpen = Boolean(document.querySelector('.safe-modal-backdrop'));
    const maxScrollY = Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight,
    );
    const targetY = modalOpen
      ? Math.min(Math.max(0, savedScrollY), maxScrollY)
      : Math.min(Math.max(0, window.scrollY), maxScrollY);

    // If WKWebView left offsetTop/offsetLeft/scrollX stranded after keyboard hide,
    // perform a clean synchronous snap to restore UIScrollView.contentOffset.
    if (
      window.scrollX !== 0 ||
      modalOpen ||
      (vv && (Math.abs(vv.offsetTop) > 1 || Math.abs(vv.offsetLeft) > 1))
    ) {
      window.scrollTo({ left: 0, top: targetY, behavior: 'instant' as ScrollBehavior });
      if (document.documentElement.scrollLeft !== 0) document.documentElement.scrollLeft = 0;
      if (document.body.scrollLeft !== 0) document.body.scrollLeft = 0;
    }
    syncVisualViewportVars();
  };

  const scheduleRecovery = () => {
    clearTimers();
    recoveryTimers.push(window.setTimeout(snapViewportRecovery, 60));
    recoveryTimers.push(window.setTimeout(snapViewportRecovery, 220));
    recoveryTimers.push(window.setTimeout(snapViewportRecovery, 450));
  };

  document.addEventListener(
    'focusin',
    (e) => {
      if (!isEditableElement(e.target)) return;
      clearTimers();
      if (!editingActive) {
        savedScrollY = window.scrollY;
        editingActive = true;
      }
    },
    true,
  );

  document.addEventListener(
    'focusout',
    (e) => {
      if (!isEditableElement(e.target)) return;
      scheduleRecovery();
    },
    true,
  );

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => {
      syncVisualViewportVars();
      if (!isEditableElement(document.activeElement)) {
        scheduleRecovery();
      }
    });
    window.visualViewport.addEventListener('scroll', syncVisualViewportVars);
    syncVisualViewportVars();
  }

  if (native) {
    try {
      void Keyboard.addListener('keyboardWillHide', scheduleRecovery);
      void Keyboard.addListener('keyboardDidHide', snapViewportRecovery);
    } catch {
      // ignore if native keyboard bridge is unavailable
    }
  }
}
