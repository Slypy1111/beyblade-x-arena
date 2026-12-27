import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { zhHK, type LocaleDictionary, type TranslationKey } from './locales/zh-HK.ts';
import { zhTW } from './locales/zh-TW.ts';
import { zhCN } from './locales/zh-CN.ts';
import { en } from './locales/en.ts';
import { ja } from './locales/ja.ts';
import { th } from './locales/th.ts';

export type AppLocale = 'zh-HK' | 'zh-TW' | 'zh-CN' | 'en' | 'ja' | 'th';

export const SUPPORTED_LOCALES: readonly AppLocale[] = ['zh-HK', 'zh-TW', 'zh-CN', 'en', 'ja', 'th'] as const;

export const LOCALE_STORAGE_KEY = 'bxa_locale';

export interface LocaleMeta {
  code: AppLocale;
  shortLabel: '繁港' | '繁台' | '简' | 'EN' | '日' | 'ไทย';
  nativeName: string;
}

export const LOCALE_META: Record<AppLocale, LocaleMeta> = {
  'zh-HK': { code: 'zh-HK', shortLabel: '繁港', nativeName: '繁體中文 (香港)' },
  'zh-TW': { code: 'zh-TW', shortLabel: '繁台', nativeName: '繁體中文 (台灣)' },
  'zh-CN': { code: 'zh-CN', shortLabel: '简', nativeName: '简体中文' },
  en: { code: 'en', shortLabel: 'EN', nativeName: 'English' },
  ja: { code: 'ja', shortLabel: '日', nativeName: '日本語' },
  th: { code: 'th', shortLabel: 'ไทย', nativeName: 'ภาษาไทย' },
};

const DICTIONARIES: Record<AppLocale, LocaleDictionary> = {
  'zh-HK': zhHK,
  'zh-TW': zhTW,
  'zh-CN': zhCN,
  en,
  ja,
  th,
};

export type { TranslationKey, LocaleDictionary };

export function resolveLocale(raw: string | null | undefined): AppLocale | null {
  if (!raw) return null;
  const norm = raw.trim().toLowerCase().replace(/_/g, '-');
  if (!norm) return null;
  if (norm === 'zh-tw' || norm.startsWith('zh-tw-') || norm === 'zh-hant-tw') {
    return 'zh-TW';
  }
  if (norm === 'zh-hk' || norm === 'zh-mo' || norm.startsWith('zh-hant')) {
    return 'zh-HK';
  }
  if (norm === 'zh-cn' || norm === 'zh-sg' || norm.startsWith('zh-hans') || norm === 'zh') {
    return 'zh-CN';
  }
  if (norm === 'en' || norm.startsWith('en-')) return 'en';
  if (norm === 'ja' || norm.startsWith('ja-')) return 'ja';
  if (norm === 'th' || norm.startsWith('th-')) return 'th';
  return null;
}

export function detectInitialLocale(): AppLocale {
  if (typeof window === 'undefined') return 'zh-HK';

  try {
    const urlLang = new URLSearchParams(window.location.search).get('lang');
    const resolvedUrl = resolveLocale(urlLang);
    if (resolvedUrl) {
      try {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, resolvedUrl);
      } catch {
        // ignore private browsing storage errors
      }
      return resolvedUrl;
    }
  } catch {
    // ignore malformed URL
  }

  try {
    const saved = resolveLocale(window.localStorage.getItem(LOCALE_STORAGE_KEY));
    if (saved) return saved;
  } catch {
    // ignore storage errors
  }

  if (typeof navigator !== 'undefined') {
    const candidates = [
      ...(Array.isArray(navigator.languages) ? navigator.languages : []),
      navigator.language,
    ];
    for (const lang of candidates) {
      const resolved = resolveLocale(lang);
      if (resolved) return resolved;
    }
  }

  return 'zh-HK';
}

function interpolate(
  template: string,
  vars?: Record<string, string | number>,
): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match,
  );
}

function translateForLocale(
  locale: AppLocale,
  key: TranslationKey,
  vars?: Record<string, string | number>,
): string {
  const dict = DICTIONARIES[locale] ?? zhHK;
  const raw = dict[key] ?? zhHK[key];
  return interpolate(raw, vars);
}

function formatDateForLocale(
  locale: AppLocale,
  iso: string | Date | null | undefined,
  opts?: Intl.DateTimeFormatOptions,
): string {
  if (!iso) return '';
  const date = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(date.getTime())) return typeof iso === 'string' ? iso : '';
  try {
    return new Intl.DateTimeFormat(locale, opts).format(date);
  } catch {
    return date.toISOString();
  }
}

function formatNumberForLocale(
  locale: AppLocale,
  n: number,
  opts?: Intl.NumberFormatOptions,
): string {
  try {
    return new Intl.NumberFormat(locale, opts).format(n);
  } catch {
    return String(n);
  }
}

export interface I18nContextValue {
  locale: AppLocale;
  meta: LocaleMeta;
  setLocale: (next: AppLocale) => void;
  cycleLocale: () => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  formatDate: (
    iso: string | Date | null | undefined,
    opts?: Intl.DateTimeFormatOptions,
  ) => string;
  formatNumber: (n: number, opts?: Intl.NumberFormatOptions) => string;
}

const DEFAULT_CONTEXT: I18nContextValue = {
  locale: 'zh-HK',
  meta: LOCALE_META['zh-HK'],
  setLocale: () => {},
  cycleLocale: () => {},
  t: (key, vars) => translateForLocale('zh-HK', key, vars),
  formatDate: (iso, opts) => formatDateForLocale('zh-HK', iso, opts),
  formatNumber: (n, opts) => formatNumberForLocale('zh-HK', n, opts),
};

const I18nContext = createContext<I18nContextValue>(DEFAULT_CONTEXT);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>(() => {
    const initial = detectInitialLocale();
    if (typeof document !== 'undefined') {
      document.documentElement.lang = initial;
    }
    return initial;
  });

  const setLocale = useCallback((next: AppLocale) => {
    setLocaleState(next);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next;
    }
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  const cycleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const idx = SUPPORTED_LOCALES.indexOf(prev);
      const next = SUPPORTED_LOCALES[(idx + 1) % SUPPORTED_LOCALES.length] ?? 'zh-HK';
      if (typeof document !== 'undefined') {
        document.documentElement.lang = next;
      }
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
        } catch {
          // ignore
        }
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
    }
  }, [locale]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      const urlLang = resolveLocale(new URLSearchParams(window.location.search).get('lang'));
      if (urlLang && urlLang !== locale) {
        setLocale(urlLang);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [locale, setLocale]);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      meta: LOCALE_META[locale],
      setLocale,
      cycleLocale,
      t: (key, vars) => translateForLocale(locale, key, vars),
      formatDate: (iso, opts) => formatDateForLocale(locale, iso, opts),
      formatNumber: (n, opts) => formatNumberForLocale(locale, n, opts),
    }),
    [locale, setLocale, cycleLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
