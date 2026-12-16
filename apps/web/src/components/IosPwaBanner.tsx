import { useEffect, useState } from 'react';
import { Export, PlusSquare, X } from '@phosphor-icons/react';
import { useI18n } from '../lib/i18n.tsx';
import { isNativeCapacitor } from '../lib/runtimeConfig.ts';

export const IOS_PWA_BANNER_DISMISS_KEY = 'bxa_ios_pwa_banner_dismissed';

export function isIosSafariNonStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  if (isNativeCapacitor()) {
    return false;
  }

  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) {
    return false;
  }
  try {
    if (window.matchMedia('(display-mode: standalone)').matches) {
      return false;
    }
  } catch {
    // Ignore matchMedia errors in restricted WebViews
  }

  const ua = nav.userAgent ?? '';
  const isIosDevice =
    /iPhone|iPad|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && typeof nav.maxTouchPoints === 'number' && nav.maxTouchPoints > 1);
  if (!isIosDevice) {
    return false;
  }

  const isWebKit = /WebKit/i.test(ua);
  const isSafari = /Safari/i.test(ua);
  const isNonSafariIosBrowser =
    /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|MicroMessenger|FBAN|FBAV|Instagram|Line\//i.test(ua);

  return isWebKit && isSafari && !isNonSafariIosBrowser;
}

function readDismissed(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(IOS_PWA_BANNER_DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

export interface IosPwaBannerProps {
  onOpenMobileHub?: () => void;
}

export function IosPwaBanner({ onOpenMobileHub }: IosPwaBannerProps) {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isIosSafariNonStandalone() && !readDismissed()) {
      setVisible(true);
    }
  }, []);

  if (!visible) {
    return null;
  }

  const handleDismiss = () => {
    try {
      window.localStorage.setItem(IOS_PWA_BANNER_DISMISS_KEY, '1');
    } catch {
      // Ignore private browsing storage restrictions
    }
    setVisible(false);
  };

  return (
    <aside
      data-testid="ios-pwa-banner"
      role="region"
      aria-label={t('iosBanner.title')}
      className="no-print fixed inset-x-3 bottom-[calc(4.6rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md lg:bottom-5 lg:left-auto lg:right-5"
    >
      <div className="bezel-card-elevated flex items-start gap-3 rounded-2xl border-[#00D4FF]/35 px-3.5 py-3 shadow-[0_16px_42px_rgba(3,8,20,0.58)]">
        <img
          src="/icons/apple-touch-icon.png"
          alt="Beyblade X Arena"
          className="mt-0.5 h-10 w-10 shrink-0 rounded-xl border border-white/14 bg-[#0E1525]"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-xs font-extrabold tracking-wide text-[#F4F7FA]">
              {t('iosBanner.title')}
            </span>
            {onOpenMobileHub && (
              <button
                type="button"
                onClick={onOpenMobileHub}
                className="shrink-0 text-[11px] font-bold text-[#00D4FF] underline-offset-2 hover:underline"
              >
                {t('iosBanner.guideCta')}
              </button>
            )}
          </div>
          <p className="text-[11px] leading-relaxed text-[#A6B4C8]">
            <span className="mr-1 inline-flex translate-y-[2px] items-center text-[#00D4FF]">
              <Export size={13} weight="bold" aria-hidden="true" />
            </span>
            {t('iosBanner.guide')}
            <span className="ml-1 inline-flex translate-y-[2px] items-center text-[#10B981]">
              <PlusSquare size={13} weight="bold" aria-hidden="true" />
            </span>
          </p>
        </div>
        <button
          type="button"
          data-testid="ios-pwa-banner-dismiss"
          aria-label={t('iosBanner.dismissAria')}
          onClick={handleDismiss}
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/12 bg-[#05070B]/70 text-[#8B97A8] transition hover:border-white/25 hover:text-[#F4F7FA]"
        >
          <X size={13} weight="bold" />
        </button>
      </div>
    </aside>
  );
}
