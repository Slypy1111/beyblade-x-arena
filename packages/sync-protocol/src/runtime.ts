/**
 * Runtime-neutral primitives compatible across Browser, Capacitor, Node, and WeChat Mini Program
 * without importing DOM (`window`/`document`) or Node-only globals.
 */

interface TimerGlobal {
  setTimeout?: (cb: () => void, ms: number) => unknown;
  performance?: { now(): number };
}

export function highResNowMs(): number {
  const perf = (globalThis as unknown as TimerGlobal).performance;
  if (perf && typeof perf.now === 'function') {
    return perf.now();
  }
  return Date.now();
}

export function delayMs(ms: number): Promise<void> {
  const setTimer = (globalThis as unknown as TimerGlobal).setTimeout;
  if (!setTimer || ms <= 0) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    setTimer(resolve, ms);
  });
}

export function scheduleMicrotask(cb: () => void): void {
  void Promise.resolve().then(cb);
}

export function deepCloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function utf8ByteLength(str: string): number {
  let bytes = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code <= 0x7f) {
      bytes += 1;
    } else if (code <= 0x7ff) {
      bytes += 2;
    } else if (code >= 0xd800 && code <= 0xdbff) {
      // Surrogate pair (4 UTF-8 bytes across 2 UTF-16 code units)
      bytes += 4;
      i += 1;
    } else {
      bytes += 3;
    }
  }
  return bytes;
}
