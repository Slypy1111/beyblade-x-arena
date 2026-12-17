import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AndroidLogo,
  AppleLogo,
  ArrowLeft,
  ArrowSquareOut,
  Broadcast,
  Check,
  Copy,
  DownloadSimple,
  Export,
  PlusSquare,
  QrCode,
  ShieldCheck,
  WechatLogo,
} from '@phosphor-icons/react';
import { useI18n } from '../lib/i18n.tsx';
import { getClientSurface } from '../lib/runtimeConfig.ts';

export const PRODUCTION_PUBLIC_URL = 'https://beyblade.xtradereverse.com';
export const ANDROID_APK_RELEASE_URL =
  'https://github.com/Slypy1111/beyblade-x-arena/releases/latest/download/BeybladeXArena-release.apk';
export const LIVE_DEMO_INVITE_CODE = 'MK35-X9A2';
export const API_ENDPOINT_HOST = 'beyblade.xtradereverse.com';
export const LIVE_DEMO_JOIN_URL = `${PRODUCTION_PUBLIC_URL}/join/${LIVE_DEMO_INVITE_CODE}`;

interface QrSet {
  ios: string;
  android: string;
  wechat: string;
}

async function renderCrispQr(content: string): Promise<string> {
  return QRCode.toDataURL(content, {
    errorCorrectionLevel: 'Q',
    margin: 4,
    width: 280,
    color: {
      dark: '#05070B',
      light: '#FFFFFF',
    },
  });
}

async function copyTextSafe(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export interface MobileHubViewProps {
  onNavigate: (path: string) => void;
}

export function MobileHubView({ onNavigate }: MobileHubViewProps) {
  const { t } = useI18n();
  const [qrSet, setQrSet] = useState<QrSet>({ ios: '', android: '', wechat: '' });
  const [copiedKey, setCopiedKey] = useState<'ios' | 'code' | null>(null);

  const clientSurface = getClientSurface();
  const isStandaloneWeb =
    typeof window !== 'undefined' &&
    (((window.navigator as Navigator & { standalone?: boolean }).standalone === true) ||
      (() => {
        try {
          return window.matchMedia('(display-mode: standalone)').matches;
        } catch {
          return false;
        }
      })());

  const activeAppSurfaceLabel =
    clientSurface === 'CAPACITOR_ANDROID'
      ? 'Android APK'
      : clientSurface === 'CAPACITOR_IOS'
        ? 'iOS Native'
        : isStandaloneWeb
          ? 'PWA Standalone'
          : null;

  useEffect(() => {
    let active = true;
    void Promise.all([
      renderCrispQr(PRODUCTION_PUBLIC_URL),
      renderCrispQr(ANDROID_APK_RELEASE_URL),
      renderCrispQr(LIVE_DEMO_JOIN_URL),
    ]).then(([ios, android, wechat]) => {
      if (active) {
        setQrSet({ ios, android, wechat });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleCopy = async (key: 'ios' | 'code', value: string) => {
    const ok = await copyTextSafe(value);
    if (!ok) return;
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2000);
  };

  return (
    <section
      data-testid="mobile-hub-view"
      className="mx-auto max-w-[1280px] space-y-6 px-4 pb-12 sm:px-6 lg:px-8"
    >
      {/* Top Breadcrumb + Hero Header */}
      <div className="bezel-card relative overflow-hidden rounded-3xl p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-[#05070B]/70 px-3 py-1.5 text-xs font-bold text-[#A6B4C8] transition hover:border-[#00D4FF]/55 hover:text-[#00D4FF]"
          >
            <ArrowLeft size={14} weight="bold" />
            <span>{t('common.backHome')}</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {activeAppSurfaceLabel && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/40 bg-[#10B981]/12 px-3 py-1 text-[11px] font-bold text-[#10B981]">
                <ShieldCheck size={14} weight="fill" />
                <span>{t('mobile.installedBadge', { surface: activeAppSurfaceLabel })}</span>
              </span>
            )}
            <span
              data-testid="mobile-api-endpoint-badge"
              className="inline-flex items-center gap-2 rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-3 py-1 text-[11px] font-bold text-[#00D4FF]"
            >
              <span className="h-2 w-2 rounded-full bg-[#10B981]" />
              <span>{t('mobile.liveEndpointLabel')}:</span>
              <span className="font-mono-num">{API_ENDPOINT_HOST}</span>
            </span>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-4 sm:flex-row sm:items-center">
          <img
            src="/icons/icon-192.png"
            alt="Beyblade X Arena"
            className="h-16 w-16 shrink-0 rounded-2xl border border-white/14 bg-[#0E1525] shadow-[0_12px_30px_rgba(0,212,255,0.18)]"
          />
          <div className="space-y-1.5">
            <div className="font-mono-num text-[11px] font-bold tracking-[0.14em] text-[#00D4FF] uppercase">
              {t('mobile.eyebrow')}
            </div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#F4F7FA] sm:text-3xl">
              {t('mobile.title')}
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-[#A6B4C8]">
              {t('mobile.sub')}
            </p>
          </div>
        </div>
      </div>

      {/* 3 Crisp High-Contrast Scannable QR Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Card (a): iPhone Full-Screen Standalone App (Safari Home Screen) */}
        <article
          data-testid="mobile-card-ios"
          className="bezel-card flex flex-col justify-between rounded-3xl p-5 sm:p-6"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/12 px-2.5 py-1 text-[11px] font-extrabold text-[#00D4FF]">
                <AppleLogo size={14} weight="fill" />
                <span>{t('mobile.iosBadge')}</span>
              </span>
              <span className="font-mono-num text-[11px] font-bold text-[#8B97A8]">01 / iOS</span>
            </div>

            <div className="space-y-1.5">
              <h2 className="font-display text-lg font-extrabold leading-snug text-[#F4F7FA]">
                {t('mobile.iosTitle')}
              </h2>
              <p className="text-xs leading-relaxed text-[#A6B4C8]">{t('mobile.iosSub')}</p>
            </div>

            {/* High-Contrast Scannable White QR Frame */}
            <div className="flex flex-col items-center rounded-2xl border border-white/10 bg-[#05070B]/70 p-4">
              <div className="flex h-[204px] w-[204px] items-center justify-center rounded-2xl bg-white p-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
                {qrSet.ios ? (
                  <img
                    src={qrSet.ios}
                    alt={PRODUCTION_PUBLIC_URL}
                    width={184}
                    height={184}
                    className="h-[184px] w-[184px] rounded-lg"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 text-[#05070B]">
                    <QrCode size={32} weight="bold" />
                    <span className="text-[11px] font-bold">{t('mobile.qrLoading')}</span>
                  </div>
                )}
              </div>
              <span className="mt-2.5 text-center text-[11px] font-semibold text-[#A6B4C8]">
                {t('mobile.iosQrCaption')}
              </span>
              <span className="font-mono-num mt-0.5 text-[11px] font-bold text-[#00D4FF]">
                {API_ENDPOINT_HOST}
              </span>
            </div>

            {/* 3-Step Visual Illustrated Safari Guide */}
            <div
              data-testid="ios-visual-3step-guide"
              className="rounded-2xl border border-[#00D4FF]/28 bg-[#05070B]/75 p-3"
            >
              <div className="mb-2.5 flex items-center justify-between text-[11px] font-extrabold text-[#00D4FF]">
                <span>{t('mobile.iosVisualTitle')}</span>
                <span className="font-mono-num text-[10px] text-[#8B97A8]">SAFARI · 3 TAPS</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {/* Step 1 SVG: Safari Address Bar */}
                <div className="flex flex-col items-center rounded-xl border border-white/10 bg-[#0E1525] p-2 text-center">
                  <svg viewBox="0 0 92 64" className="h-[54px] w-full" aria-hidden="true">
                    <rect x="6" y="4" width="80" height="56" rx="10" fill="#070B14" stroke="#2A3950" strokeWidth="1.5" />
                    <rect x="13" y="16" width="66" height="16" rx="6" fill="#13223A" stroke="#00D4FF" strokeWidth="1.5" />
                    <circle cx="22" cy="24" r="4" fill="none" stroke="#00D4FF" strokeWidth="1.4" />
                    <line x1="22" y1="21" x2="24" y2="24" stroke="#00D4FF" strokeWidth="1.4" />
                    <text x="50" y="27" textAnchor="middle" fill="#E6F4FF" fontSize="6.5" fontWeight="700" fontFamily="monospace">
                      beyblade...
                    </text>
                    <rect x="20" y="39" width="52" height="10" rx="4" fill="#172338" />
                    <circle cx="46" cy="44" r="2.2" fill="#10B981" />
                  </svg>
                  <span className="mt-1 text-[10px] font-bold leading-tight text-[#D8E2EE]">
                    {t('mobile.iosVisualCap1')}
                  </span>
                </div>

                {/* Step 2 SVG: Safari Bottom Center Share Icon Highlighted */}
                <div className="flex flex-col items-center rounded-xl border border-[#FF3B5C]/40 bg-[#0E1525] p-2 text-center">
                  <svg viewBox="0 0 92 64" className="h-[54px] w-full" aria-hidden="true">
                    <rect x="6" y="4" width="80" height="56" rx="10" fill="#070B14" stroke="#2A3950" strokeWidth="1.5" />
                    <rect x="12" y="38" width="68" height="18" rx="5" fill="#121C2E" />
                    <path d="M22 47 L18 47 M20 44 L17 47 L20 50" stroke="#6E7E94" strokeWidth="1.4" fill="none" strokeLinecap="round" />
                    <path d="M31 44 L34 47 L31 50" stroke="#6E7E94" strokeWidth="1.4" fill="none" strokeLinecap="round" />
                    {/* Highlighted Share Icon */}
                    <circle cx="46" cy="47" r="10.5" fill="#FF3B5C" fillOpacity="0.22" stroke="#FF3B5C" strokeWidth="1.8" />
                    <rect x="41.5" y="45" width="9" height="8" rx="1.5" fill="none" stroke="#FFFFFF" strokeWidth="1.5" />
                    <path d="M46 48.5 L46 40.5 M43.2 43.2 L46 40.2 L48.8 43.2" stroke="#FFFFFF" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                    {/* Downward Callout Arrow */}
                    <path d="M46 14 L46 31 M42 27 L46 32 L50 27" stroke="#FF3B5C" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                    <rect x="62" y="44" width="6" height="6" rx="1" fill="none" stroke="#6E7E94" strokeWidth="1.3" />
                    <rect x="71" y="44" width="6" height="6" rx="1" fill="none" stroke="#6E7E94" strokeWidth="1.3" />
                  </svg>
                  <span className="mt-1 text-[10px] font-extrabold leading-tight text-[#FF8CA0]">
                    {t('mobile.iosVisualCap2')}
                  </span>
                </div>

                {/* Step 3 SVG: Add to Home Screen Row Highlighted */}
                <div className="flex flex-col items-center rounded-xl border border-[#10B981]/40 bg-[#0E1525] p-2 text-center">
                  <svg viewBox="0 0 92 64" className="h-[54px] w-full" aria-hidden="true">
                    <rect x="6" y="4" width="80" height="56" rx="10" fill="#070B14" stroke="#2A3950" strokeWidth="1.5" />
                    <rect x="13" y="13" width="66" height="12" rx="4" fill="#131E30" />
                    <rect x="13" y="30" width="66" height="20" rx="5" fill="#10B981" fillOpacity="0.2" stroke="#10B981" strokeWidth="1.6" />
                    <rect x="19" y="35" width="10" height="10" rx="2.5" fill="none" stroke="#10B981" strokeWidth="1.5" />
                    <path d="M24 37.5 L24 42.5 M21.5 40 L26.5 40" stroke="#10B981" strokeWidth="1.5" strokeLinecap="round" />
                    <line x1="34" y1="38" x2="71" y2="38" stroke="#E6F4FF" strokeWidth="2" strokeLinecap="round" />
                    <line x1="34" y1="43" x2="58" y2="43" stroke="#8FB8A8" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                  <span className="mt-1 text-[10px] font-extrabold leading-tight text-[#6EE7B7]">
                    {t('mobile.iosVisualCap3')}
                  </span>
                </div>
              </div>
            </div>

            {/* 3-Step Safari Guide */}
            <ol className="space-y-2 text-xs leading-relaxed text-[#D8E2EE]">
              <li className="flex items-start gap-2.5 rounded-xl border border-white/8 bg-[#05070B]/55 px-3 py-2">
                <span className="font-mono-num mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#00D4FF]/18 text-[11px] font-extrabold text-[#00D4FF]">
                  1
                </span>
                <span>{t('mobile.iosStep1')}</span>
              </li>
              <li className="flex items-start gap-2.5 rounded-xl border border-[#FF3B5C]/25 bg-[#05070B]/55 px-3 py-2">
                <span className="font-mono-num mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF3B5C]/20 text-[11px] font-extrabold text-[#FF8CA0]">
                  2
                </span>
                <span>
                  <Export size={13} weight="bold" className="mr-1 inline -translate-y-[1px] text-[#FF8CA0]" />
                  {t('mobile.iosStep2')}
                </span>
              </li>
              <li className="flex items-start gap-2.5 rounded-xl border border-[#10B981]/25 bg-[#05070B]/55 px-3 py-2">
                <span className="font-mono-num mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#10B981]/18 text-[11px] font-extrabold text-[#10B981]">
                  3
                </span>
                <span>
                  <PlusSquare size={13} weight="bold" className="mr-1 inline -translate-y-[1px] text-[#10B981]" />
                  {t('mobile.iosStep3')}
                </span>
              </li>
            </ol>
          </div>

          <div className="mt-5 flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => void handleCopy('ios', PRODUCTION_PUBLIC_URL)}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#00D4FF]/45 bg-[#00D4FF]/12 px-3.5 py-2 text-xs font-extrabold text-[#00D4FF] transition hover:bg-[#00D4FF]/20"
            >
              {copiedKey === 'ios' ? (
                <>
                  <Check size={15} weight="bold" />
                  <span>{t('common.copied')}</span>
                </>
              ) : (
                <>
                  <Copy size={15} weight="bold" />
                  <span>{t('mobile.iosCopyUrl')}</span>
                </>
              )}
            </button>
            <a
              href={PRODUCTION_PUBLIC_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={PRODUCTION_PUBLIC_URL}
              className="inline-flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-xl border border-white/14 bg-[#05070B]/70 text-[#A6B4C8] transition hover:border-[#00D4FF]/55 hover:text-[#00D4FF]"
            >
              <ArrowSquareOut size={16} weight="bold" />
            </a>
          </div>
        </article>

        {/* Card (b): Android .apk Direct Scan & Install */}
        <article
          data-testid="mobile-card-android"
          className="bezel-card flex flex-col justify-between rounded-3xl border-[#10B981]/30 p-5 sm:p-6"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/40 bg-[#10B981]/12 px-2.5 py-1 text-[11px] font-extrabold text-[#10B981]">
                <AndroidLogo size={14} weight="fill" />
                <span>{t('mobile.androidBadge')}</span>
              </span>
              <span className="font-mono-num text-[11px] font-bold text-[#8B97A8]">02 / APK</span>
            </div>

            <div className="space-y-1.5">
              <h2 className="font-display text-lg font-extrabold leading-snug text-[#F4F7FA]">
                {t('mobile.androidTitle')}
              </h2>
              <p className="text-xs leading-relaxed text-[#A6B4C8]">{t('mobile.androidSub')}</p>
            </div>

            {/* High-Contrast Scannable White QR Frame */}
            <div className="flex flex-col items-center rounded-2xl border border-white/10 bg-[#05070B]/70 p-4">
              <div className="flex h-[204px] w-[204px] items-center justify-center rounded-2xl bg-white p-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
                {qrSet.android ? (
                  <img
                    src={qrSet.android}
                    alt={ANDROID_APK_RELEASE_URL}
                    width={184}
                    height={184}
                    className="h-[184px] w-[184px] rounded-lg"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 text-[#05070B]">
                    <QrCode size={32} weight="bold" />
                    <span className="text-[11px] font-bold">{t('mobile.qrLoading')}</span>
                  </div>
                )}
              </div>
              <span className="mt-2.5 text-center text-[11px] font-semibold text-[#A6B4C8]">
                {t('mobile.androidQrCaption')}
              </span>
              <span className="font-mono-num mt-0.5 text-[11px] font-bold text-[#10B981]">
                BeybladeXArena-release.apk
              </span>
            </div>

            {/* 2-Step APK Guide */}
            <ol className="space-y-2.5 text-xs leading-relaxed text-[#D8E2EE]">
              <li className="flex items-start gap-2.5 rounded-xl border border-white/8 bg-[#05070B]/55 px-3 py-2.5">
                <span className="font-mono-num mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#10B981]/18 text-[11px] font-extrabold text-[#10B981]">
                  1
                </span>
                <span>{t('mobile.androidStep1')}</span>
              </li>
              <li className="flex items-start gap-2.5 rounded-xl border border-white/8 bg-[#05070B]/55 px-3 py-2.5">
                <span className="font-mono-num mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#10B981]/18 text-[11px] font-extrabold text-[#10B981]">
                  2
                </span>
                <span>{t('mobile.androidStep2')}</span>
              </li>
            </ol>
          </div>

          <div className="mt-5 pt-2">
            <a
              data-testid="android-apk-download-btn"
              href={ANDROID_APK_RELEASE_URL}
              download="BeybladeXArena-release.apk"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#00D4FF] px-4 py-2.5 text-xs font-extrabold text-[#05070B] shadow-[0_8px_24px_rgba(0,212,255,0.28)] transition hover:bg-[#3CE0FF] active:scale-[0.99]"
            >
              <DownloadSimple size={16} weight="bold" />
              <span>{t('mobile.androidDownloadBtn')}</span>
            </a>
          </div>
        </article>

        {/* Card (c): WeChat Mini Program (On-Device Experience) */}
        <article
          data-testid="mobile-card-wechat"
          className="bezel-card flex flex-col justify-between rounded-3xl p-5 sm:p-6"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFB020]/40 bg-[#FFB020]/12 px-2.5 py-1 text-[11px] font-extrabold text-[#FFB020]">
                <WechatLogo size={14} weight="fill" />
                <span>{t('mobile.wechatBadge')}</span>
              </span>
              <span className="font-mono-num text-[11px] font-bold text-[#8B97A8]">03 / WECHAT</span>
            </div>

            <div className="space-y-1.5">
              <h2 className="font-display text-lg font-extrabold leading-snug text-[#F4F7FA]">
                {t('mobile.wechatTitle')}
              </h2>
              <p className="text-xs leading-relaxed text-[#A6B4C8]">{t('mobile.wechatSub')}</p>
            </div>

            {/* High-Contrast Scannable White QR Frame */}
            <div className="flex flex-col items-center rounded-2xl border border-white/10 bg-[#05070B]/70 p-4">
              <div className="flex h-[204px] w-[204px] items-center justify-center rounded-2xl bg-white p-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.35)]">
                {qrSet.wechat ? (
                  <img
                    src={qrSet.wechat}
                    alt={LIVE_DEMO_JOIN_URL}
                    width={184}
                    height={184}
                    className="h-[184px] w-[184px] rounded-lg"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-2 text-[#05070B]">
                    <QrCode size={32} weight="bold" />
                    <span className="text-[11px] font-bold">{t('mobile.qrLoading')}</span>
                  </div>
                )}
              </div>
              <span className="mt-2.5 text-center text-[11px] font-semibold text-[#A6B4C8]">
                {t('mobile.wechatQrCaption')}
              </span>
              {/* Live API Endpoint & HK Overseas Entity Badge */}
              <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#10B981]">
                  <Broadcast size={12} weight="bold" />
                  <span className="font-mono-num">{API_ENDPOINT_HOST}</span>
                </div>
                <span className="inline-flex items-center rounded-full border border-[#FFB020]/35 bg-[#FFB020]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#FFB020]">
                  {t('mobile.wechatHkBadge')}
                </span>
              </div>
            </div>

            {/* 3-Step WeChat Guide */}
            <ol className="space-y-2 text-xs leading-relaxed text-[#D8E2EE]">
              <li className="flex items-start gap-2.5 rounded-xl border border-white/8 bg-[#05070B]/55 px-3 py-2">
                <span className="font-mono-num mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFB020]/18 text-[11px] font-extrabold text-[#FFB020]">
                  1
                </span>
                <span>{t('mobile.wechatStep1')}</span>
              </li>
              <li className="flex items-start gap-2.5 rounded-xl border border-white/8 bg-[#05070B]/55 px-3 py-2">
                <span className="font-mono-num mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFB020]/18 text-[11px] font-extrabold text-[#FFB020]">
                  2
                </span>
                <span>{t('mobile.wechatStep2')}</span>
              </li>
              <li className="flex items-start gap-2.5 rounded-xl border border-white/8 bg-[#05070B]/55 px-3 py-2">
                <span className="font-mono-num mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FFB020]/18 text-[11px] font-extrabold text-[#FFB020]">
                  3
                </span>
                <span>{t('mobile.wechatStep3')}</span>
              </li>
            </ol>
          </div>

          {/* Copyable Live Demo Invite Code + Quick Preview */}
          <div className="mt-5 space-y-2 pt-2">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#FFB020]/35 bg-[#05070B]/75 px-3 py-2">
              <div className="min-w-0">
                <div className="text-[10px] font-bold tracking-wider text-[#8B97A8] uppercase">
                  {t('mobile.demoCodeLabel')}
                </div>
                <div
                  data-testid="wechat-demo-invite-code"
                  className="font-mono-num text-sm font-extrabold tracking-widest text-[#FFB020]"
                >
                  {LIVE_DEMO_INVITE_CODE}
                </div>
              </div>
              <button
                type="button"
                data-testid="copy-demo-code-btn"
                onClick={() => void handleCopy('code', LIVE_DEMO_INVITE_CODE)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#FFB020]/45 bg-[#FFB020]/15 px-3 py-1.5 text-xs font-extrabold text-[#FFB020] transition hover:bg-[#FFB020]/25"
              >
                {copiedKey === 'code' ? (
                  <>
                    <Check size={14} weight="bold" />
                    <span>{t('common.copied')}</span>
                  </>
                ) : (
                  <>
                    <Copy size={14} weight="bold" />
                    <span>{t('mobile.copyCode')}</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => onNavigate(`/join/${LIVE_DEMO_INVITE_CODE}`)}
              className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/14 bg-[#05070B]/60 px-3 py-2 text-xs font-bold text-[#A6B4C8] transition hover:border-[#00D4FF]/55 hover:text-[#00D4FF]"
            >
              <ArrowSquareOut size={14} weight="bold" />
              <span>{t('mobile.tryJoinNow')}</span>
            </button>
          </div>
        </article>
      </div>
    </section>
  );
}
