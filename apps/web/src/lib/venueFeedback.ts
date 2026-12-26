import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { isNativeCapacitor } from './runtimeConfig.ts';

let sharedAudioCtx: AudioContext | null = null;

/**
 * Triggers native iOS Taptic Engine / Android haptic impact for live score taps.
 * Falls back gracefully to navigator.vibrate on Web PWA and never throws.
 */
export function triggerScoreHaptic(finishType: 'SPIN' | 'OVER' | 'BURST' | 'XTREME'): void {
  if (isNativeCapacitor()) {
    const style =
      finishType === 'XTREME'
        ? ImpactStyle.Heavy
        : finishType === 'BURST' || finishType === 'OVER'
          ? ImpactStyle.Medium
          : ImpactStyle.Light;
    void Haptics.impact({ style }).catch(() => {});
    return;
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(finishType === 'XTREME' ? [45, 30, 60] : 25);
    }
  } catch {
    // ignore
  }
}

export function triggerSuccessHaptic(): void {
  if (isNativeCapacitor()) {
    void Haptics.notification({ type: NotificationType.Success }).catch(() => {});
    return;
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([30, 40, 30]);
    }
  } catch {
    // ignore
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

/**
 * Plays a crisp 2-note arena table-call chime (880Hz -> 1175Hz) using Web Audio
 * and triggers mobile haptic vibration when supported. Never throws if blocked
 * by browser autoplay policies.
 */
export function playTableCallChime(): boolean {
  let feedbackTriggered = false;

  if (isNativeCapacitor()) {
    void Haptics.notification({ type: NotificationType.Warning }).catch(() => {});
    feedbackTriggered = true;
  } else {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate([120, 60, 120]);
        feedbackTriggered = true;
      }
    } catch {
      // Vibration unavailable or blocked
    }
  }

  try {
    const ctx = getAudioContext();
    if (!ctx) return feedbackTriggered;

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes: ReadonlyArray<{ freq: number; start: number; duration: number }> = [
      { freq: 880, start: now + 0.01, duration: 0.16 },
      { freq: 1175, start: now + 0.19, duration: 0.24 },
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(note.freq, note.start);

      gain.gain.setValueAtTime(0.0001, note.start);
      gain.gain.exponentialRampToValueAtTime(0.18, note.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, note.start + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(note.start);
      osc.stop(note.start + note.duration + 0.02);
    }

    feedbackTriggered = true;
  } catch {
    // Web Audio unavailable or blocked by autoplay policy
  }

  return feedbackTriggered;
}

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
}

/**
 * Requests a Screen Wake Lock so judges and scorekeepers do not lose screen
 * visibility mid-match. Automatically re-acquires when returning to the tab
 * until the returned cleanup function is called.
 */
export async function requestScreenWakeLock(): Promise<(() => void) | null> {
  if (typeof navigator === 'undefined') return null;
  const wakeLockApi = navigator.wakeLock as
    | { request?: (type: 'screen') => Promise<WakeLockSentinelLike> }
    | undefined;
  if (!wakeLockApi || typeof wakeLockApi.request !== 'function') {
    return null;
  }

  let sentinel: WakeLockSentinelLike | null = null;
  let releasedByCaller = false;

  const acquire = async () => {
    if (releasedByCaller) return false;
    try {
      sentinel = await wakeLockApi.request!('screen');
      return true;
    } catch {
      return false;
    }
  };

  const ok = await acquire();
  if (!ok) return null;

  const onVisibilityChange = () => {
    if (!releasedByCaller && document.visibilityState === 'visible') {
      void acquire();
    }
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  return () => {
    releasedByCaller = true;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    }
    if (sentinel && !sentinel.released) {
      void sentinel.release().catch(() => {});
    }
    sentinel = null;
  };
}
