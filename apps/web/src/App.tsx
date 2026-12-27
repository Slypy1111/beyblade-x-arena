import { useCallback, useEffect, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style as StatusBarStyle } from '@capacitor/status-bar';
import { MotionConfig } from 'motion/react';
import {
  ArrowClockwise,
  CalendarCheck,
  Camera,
  CaretDown,
  Check,
  Compass,
  DeviceMobile,
  DotsThreeOutline,
  DownloadSimple,
  Globe,
  Lightning,
  Monitor,
  Moon,
  PlusCircle,
  ShieldCheck,
  SignIn,
  Storefront,
  Sun,
  Trophy,
  UserCircle,
  UsersThree,
  Wrench,
  X,
} from '@phosphor-icons/react';
import { isNativeCapacitor } from './lib/runtimeConfig.ts';
import { AuthProvider, useAuth } from './lib/auth.tsx';
import { ThemeProvider, useTheme, type ThemeMode } from './lib/theme.tsx';
import { WorkspaceModeProvider, useWorkspaceMode } from './lib/workspaceMode.tsx';
import {
  applyPwaUpdate,
  dismissPwaInstall,
  getPwaInstallState,
  subscribePwaInstall,
  triggerPwaInstall,
  type PwaInstallState,
} from './pwa.ts';
import {
  I18nProvider,
  LOCALE_META,
  SUPPORTED_LOCALES,
  useI18n,
  type AppLocale,
  type TranslationKey,
} from './lib/i18n.tsx';
import {
  captureReferralFromLocation,
  navigatePath,
  parseLocation,
  resolveLegacyHashRedirect,
  type RouteMatch,
} from './lib/router.ts';
import { HomeView } from './views/HomeView.tsx';
import { LiteHomeView } from './views/LiteHomeView.tsx';
import { MyEventsView } from './views/MyEventsView.tsx';
import { ClubsView } from './views/ClubsView.tsx';
import { StoresView } from './views/StoresView.tsx';
import { LeaderboardView } from './views/LeaderboardView.tsx';
import { RefereesView } from './views/RefereesView.tsx';
import { CreateTournamentView } from './views/CreateTournamentView.tsx';
import { TournamentView } from './views/TournamentView.tsx';
import { JoinTournamentView } from './views/JoinTournamentView.tsx';
import { MetaView } from './views/MetaView.tsx';
import { ProfileView } from './views/ProfileView.tsx';
import { IosPwaBanner } from './components/IosPwaBanner.tsx';
import { MobileHubView } from './components/MobileHubView.tsx';
import { LegalSupportView } from './views/LegalSupportView.tsx';
import { QrCameraScannerModal, extractRouteFromQrPayload } from './components/QrCameraScannerModal.tsx';
import { ClientVersionGate } from './components/ClientVersionGate.tsx';

const CENTER_NAV: Array<{
  key: 'home' | 'events' | 'clubs' | 'stores' | 'leaderboard' | 'referees';
  path: string;
  labelKey: TranslationKey;
  icon: typeof Compass;
}> = [
  { key: 'home', path: '/', labelKey: 'nav.explore', icon: Compass },
  { key: 'events', path: '/events', labelKey: 'nav.events', icon: CalendarCheck },
  { key: 'clubs', path: '/clubs', labelKey: 'nav.clubs', icon: UsersThree },
  { key: 'stores', path: '/stores', labelKey: 'nav.stores', icon: Storefront },
  { key: 'leaderboard', path: '/leaderboard', labelKey: 'nav.leaderboard', icon: Trophy },
  { key: 'referees', path: '/referees', labelKey: 'nav.referees', icon: ShieldCheck },
];

const SHELL_EXTRA_COPY: Record<
  AppLocale,
  {
    scanQr: string;
    camera: string;
    privacy: string;
    privacyShort: string;
    support: string;
    hostFooter: string;
    metaFooter: string;
    liteHomeNav: string;
    switchToFullPill: string;
    switchToLitePill: string;
    switchToFullFull: string;
    switchToLiteFull: string;
    switchModeAria: string;
  }
> = {
  'zh-HK': {
    scanQr: '掃碼報名賽事',
    camera: '相機',
    privacy: '私隱政策',
    privacyShort: '私隱政策',
    support: '技術支援',
    hostFooter: '60 秒防踩坑開賽',
    metaFooter: '環境分析與排位',
    liteHomeNav: '快開台',
    switchToFullPill: '完整版',
    switchToLitePill: '極簡版',
    switchToFullFull: '切換至完整版（3D 地球 / 門店 / 俱樂部）',
    switchToLiteFull: '切回極簡開賽版（純淨開賽與記分）',
    switchModeAria: '切換極簡開賽版與完整競技版',
  },
  'zh-TW': {
    scanQr: '掃描 QR Code 報名',
    camera: '相機',
    privacy: '隱私權政策',
    privacyShort: '隱私權',
    support: '技術支援',
    hostFooter: '60 秒防踩坑開賽',
    metaFooter: '環境分析與排位',
    liteHomeNav: '快開台',
    switchToFullPill: '完整版',
    switchToLitePill: '極簡版',
    switchToFullFull: '切換至完整版（3D 地球 / 門市 / 俱樂部）',
    switchToLiteFull: '切回極簡開賽版（純淨開賽與記分）',
    switchModeAria: '切換極簡開賽版與完整競技版',
  },
  'zh-CN': {
    scanQr: '扫码报名赛事',
    camera: '相机',
    privacy: '隐私政策',
    privacyShort: '隐私政策',
    support: '技术支持',
    hostFooter: '60 秒防踩坑开赛',
    metaFooter: '环境分析与排位',
    liteHomeNav: '快开台',
    switchToFullPill: '完整版',
    switchToLitePill: '极简版',
    switchToFullFull: '切换至完整版（3D 地球 / 门店 / 俱乐部）',
    switchToLiteFull: '切回极简开赛版（纯净开赛与记分）',
    switchModeAria: '切换极简开赛版与完整竞技版',
  },
  en: {
    scanQr: 'Scan Tournament QR',
    camera: 'Camera',
    privacy: 'Privacy Policy',
    privacyShort: 'Privacy',
    support: 'Support',
    hostFooter: 'Host Tournament',
    metaFooter: 'Meta Analytics',
    liteHomeNav: 'Quick Hub',
    switchToFullPill: 'Full',
    switchToLitePill: 'Lite',
    switchToFullFull: 'Switch to Full Edition (Globe / Shops / Clubs)',
    switchToLiteFull: 'Switch to Lite Match Mode (Pure Hosting)',
    switchModeAria: 'Toggle between Lite and Full mode',
  },
  ja: {
    scanQr: '大会QRをスキャン',
    camera: 'カメラ',
    privacy: 'プライバシーポリシー',
    privacyShort: 'プライバシー',
    support: 'サポート',
    hostFooter: '大会を開催',
    metaFooter: '環境分析・ティア表',
    liteHomeNav: 'クイック',
    switchToFullPill: 'フル版',
    switchToLitePill: '簡易版',
    switchToFullFull: 'フル版へ切替（3D 地球儀・店舗・クラブ）',
    switchToLiteFull: 'シンプル開催版へ切替（開催・進行専用）',
    switchModeAria: '簡易版とフル版を切替',
  },
  th: {
    scanQr: 'สแกน QR สมัครแข่ง',
    camera: 'กล้อง',
    privacy: 'นโยบายความเป็นส่วนตัว',
    privacyShort: 'ความเป็นส่วนตัว',
    support: 'ช่วยเหลือ',
    hostFooter: 'สร้างการแข่งขัน',
    metaFooter: 'วิเคราะห์เมต้า',
    liteHomeNav: 'เปิดไว',
    switchToFullPill: 'เต็ม',
    switchToLitePill: 'ย่อ',
    switchToFullFull: 'สลับเป็นเวอร์ชันเต็ม (โลก 3D / ร้านค้า / คลับ)',
    switchToLiteFull: 'กลับโหมดย่อ (เน้นจัดแข่งและเช็กอิน)',
    switchModeAria: 'สลับโหมดย่อและเวอร์ชันเต็ม',
  },
};

const THEME_LABEL_KEYS: Record<ThemeMode, TranslationKey> = {
  dark: 'nav.themeDark',
  light: 'nav.themeLight',
  system: 'nav.themeSystem',
};

function getInitialRoute(): RouteMatch {
  if (typeof window === 'undefined') return { name: 'home' };
  captureReferralFromLocation(window.location.search);
  const legacy = resolveLegacyHashRedirect(window.location.hash);
  if (legacy) {
    try {
      window.history.replaceState(null, '', legacy);
    } catch {
      // Ignore restricted WebView history errors
    }
    return parseLocation(legacy, '');
  }
  if (window.location.pathname === '/index.html') {
    try {
      window.history.replaceState(null, '', `/${window.location.search}`);
    } catch {
      // Ignore restricted WebView history errors
    }
    return { name: 'home' };
  }
  return parseLocation(window.location.pathname, window.location.search);
}

function ArenaShell() {
  const { user, openAuthModal } = useAuth();
  const { mode, resolvedTheme, cycleMode } = useTheme();
  const { isLiteMode, toggleWorkspaceMode } = useWorkspaceMode();
  const { locale, meta: localeMeta, setLocale, t } = useI18n();
  const [route, setRoute] = useState<RouteMatch>(getInitialRoute);
  const [activeTournamentId, setActiveTournamentId] = useState<string>('hk-mk-gp-35');
  const [moreDrawerOpen, setMoreDrawerOpen] = useState(false);
  const [localeMenuOpen, setLocaleMenuOpen] = useState(false);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);
  const [pwaState, setPwaState] = useState<PwaInstallState>(getPwaInstallState);
  const localeMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => subscribePwaInstall(setPwaState), []);

  // Native Capacitor iOS/Android shell hooks: Universal Links, foreground resume catch-up, StatusBar & SplashScreen
  useEffect(() => {
    if (!isNativeCapacitor()) return;
    void StatusBar.setStyle({ style: StatusBarStyle.Dark }).catch(() => {});
    void SplashScreen.hide().catch(() => {});

    let urlHandle: { remove: () => Promise<void> } | null = null;
    let stateHandle: { remove: () => Promise<void> } | null = null;

    void CapApp.addListener('appUrlOpen', ({ url }) => {
      const target = extractRouteFromQrPayload(url);
      if (target) {
        navigatePath(target);
      }
    }).then((h) => {
      urlHandle = h;
    });

    void CapApp.addListener('appStateChange', ({ isActive }) => {
      if (isActive && typeof window !== 'undefined') {
        window.dispatchEvent(new Event('online'));
      }
    }).then((h) => {
      stateHandle = h;
    });

    return () => {
      void urlHandle?.remove();
      void stateHandle?.remove();
    };
  }, []);

  useEffect(() => {
    if (!isNativeCapacitor()) return;
    void StatusBar.setStyle({
      style: resolvedTheme === 'light' ? StatusBarStyle.Light : StatusBarStyle.Dark,
    }).catch(() => {});
  }, [resolvedTheme]);

  const showPwaInstall = pwaState.canInstall && !pwaState.dismissed && !pwaState.isInstalled;

  const navigate = useCallback((path: string) => {
    setMoreDrawerOpen(false);
    setLocaleMenuOpen(false);
    navigatePath(path);
  }, []);

  useEffect(() => {
    const syncFromWindow = () => {
      captureReferralFromLocation(window.location.search);
      const legacy = resolveLegacyHashRedirect(window.location.hash);
      if (legacy) {
        window.history.replaceState(null, '', legacy);
      }
      const next = parseLocation(window.location.pathname, window.location.search);
      setRoute(next);
      setMoreDrawerOpen(false);
      setLocaleMenuOpen(false);
      if (next.name === 'tournament') {
        setActiveTournamentId(next.id);
      } else if (next.name === 'meta' && next.tournamentId) {
        setActiveTournamentId(next.tournamentId);
      }
    };

    window.addEventListener('popstate', syncFromWindow);
    window.addEventListener('hashchange', syncFromWindow);
    return () => {
      window.removeEventListener('popstate', syncFromWindow);
      window.removeEventListener('hashchange', syncFromWindow);
    };
  }, []);

  useEffect(() => {
    if (!moreDrawerOpen && !localeMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreDrawerOpen(false);
        setLocaleMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moreDrawerOpen, localeMenuOpen]);

  useEffect(() => {
    if (!localeMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (localeMenuRef.current && !localeMenuRef.current.contains(e.target as Node)) {
        setLocaleMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [localeMenuOpen]);

  const isHome = route.name === 'home';
  const isFullHomeHero = isHome && !isLiteMode;
  const moreActive =
    moreDrawerOpen ||
    route.name === 'stores' ||
    route.name === 'leaderboard' ||
    route.name === 'referees' ||
    route.name === 'me' ||
    route.name === 'mobile';

  const ThemeIcon = mode === 'light' ? Sun : mode === 'system' ? Monitor : Moon;
  const currentThemeLabel = t(THEME_LABEL_KEYS[mode]);
  const shellCopy = SHELL_EXTRA_COPY[locale] ?? SHELL_EXTRA_COPY['zh-HK'];

  return (
    <div className="space-canvas safe-shell-pb min-h-[100dvh] text-[#F4F7FA]">
      {/* Subtle Top Safe-Area Backdrop Scrim so scrolled content never clashes with iOS Status Bar / Dynamic Island */}
      <div
        className="safe-top-scrim no-print pointer-events-none fixed inset-x-0 top-0 z-30"
        aria-hidden="true"
      />

      {/* Strict Single-Row Floating Pill Header (56px height, safe-area aware for iOS Dynamic Island & Notch) */}
      <header className="safe-header-bar pointer-events-none fixed inset-x-0 z-40">
        <div
          data-testid="desktop-header-pill"
          className="nav-island-glass pointer-events-auto mx-auto flex h-[56px] max-w-[1280px] items-center justify-between gap-1.5 rounded-full px-2.5 sm:px-3.5 xl:gap-2"
        >
          {/* Far Left: Solid-Cyan Host CTA + Divider + Brand Wordmark */}
          <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => navigate('/host')}
              className={`hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#00D4FF] px-2.5 py-1.5 text-xs font-extrabold text-[#05070B] shadow-[0_6px_20px_rgba(0,212,255,0.28)] transition-all duration-300 ease-kinetic hover:bg-[#3CE0FF] active:scale-[0.98] sm:inline-flex xl:px-3 ${
                route.name === 'host' ? 'ring-2 ring-white/80 ring-offset-1 ring-offset-[#05070B]' : ''
              }`}
            >
              <PlusCircle size={15} weight="fill" className="shrink-0" />
              <span>{t('nav.host')}</span>
            </button>

            <div className="hidden h-5 w-px shrink-0 bg-white/14 xl:block" aria-hidden="true" />

            <button
              type="button"
              onClick={() => navigate('/')}
              className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-left sm:gap-2"
            >
              <img
                src="/icons/icon-192.png"
                alt="BX Arena"
                className="h-6 w-6 shrink-0 rounded-full ring-1 ring-[#F5B942]/45 sm:h-7 sm:w-7"
              />
              <span className="font-display text-xs font-extrabold tracking-wide text-[#F4F7FA] sm:text-sm">
                BX <span className="text-[#00D4FF]">ARENA</span>
              </span>
            </button>
          </div>

          {/* Center: 3 Focused Destinations in Lite Mode, or Full 6 Destinations in Full Mode */}
          <nav
            className="hidden items-center gap-0.5 lg:flex xl:gap-1"
            aria-label={t('nav.mainNavAria')}
          >
            {isLiteMode ? (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/')}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-all duration-300 ease-kinetic ${
                    route.name === 'home'
                      ? 'bg-white/14 text-[#00D4FF] ring-1 ring-[#00D4FF]/45'
                      : 'text-[#A6B4C8] hover:bg-white/[0.06] hover:text-[#F4F7FA]'
                  }`}
                >
                  <Lightning size={15} weight={route.name === 'home' ? 'fill' : 'regular'} />
                  <span>{shellCopy.liteHomeNav}</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/events')}
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-bold transition-all duration-300 ease-kinetic ${
                    route.name === 'events'
                      ? 'bg-white/14 text-[#00D4FF] ring-1 ring-[#00D4FF]/45'
                      : 'text-[#A6B4C8] hover:bg-white/[0.06] hover:text-[#F4F7FA]'
                  }`}
                >
                  <CalendarCheck size={15} weight={route.name === 'events' ? 'fill' : 'regular'} />
                  <span>{t('nav.events')}</span>
                </button>
              </>
            ) : (
              CENTER_NAV.map((item) => {
                const Icon = item.icon;
                const active = route.name === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => navigate(item.path)}
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-1.5 text-xs font-bold transition-all duration-300 ease-kinetic xl:px-3 ${
                      active
                        ? 'bg-white/14 text-[#00D4FF] ring-1 ring-[#00D4FF]/45'
                        : 'text-[#A6B4C8] hover:bg-white/[0.06] hover:text-[#F4F7FA]'
                    }`}
                  >
                    <Icon
                      size={15}
                      weight={active ? 'fill' : 'regular'}
                      className="shrink-0 lg:hidden xl:inline"
                    />
                    <span>{t(item.labelKey)}</span>
                  </button>
                );
              })
            )}
          </nav>

          {/* Far Right: 1-Tap Lite/Full Toggle + 5-Locale Switcher + Theme + Auth */}
          <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              data-testid="workspace-mode-toggle"
              aria-label={shellCopy.switchModeAria}
              title={isLiteMode ? shellCopy.switchToFullFull : shellCopy.switchToLiteFull}
              onClick={toggleWorkspaceMode}
              className={`inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 text-[11px] font-extrabold transition sm:px-2.5 sm:text-xs ${
                isLiteMode
                  ? 'border-[#F5B942]/50 bg-[#F5B942]/14 text-[#F5B942] hover:bg-[#F5B942] hover:text-[#05070B]'
                  : 'border-[#00D4FF]/45 bg-[#00D4FF]/14 text-[#00D4FF] hover:bg-[#00D4FF] hover:text-[#05070B]'
              }`}
            >
              {isLiteMode ? (
                <Compass size={13} weight="fill" className="shrink-0" />
              ) : (
                <Lightning size={13} weight="fill" className="shrink-0" />
              )}
              <span>{isLiteMode ? shellCopy.switchToFullPill : shellCopy.switchToLitePill}</span>
            </button>
            <div ref={localeMenuRef} className="relative">
              <button
                type="button"
                data-testid="locale-switcher"
                aria-label={t('nav.localeSwitcherAria')}
                aria-haspopup="listbox"
                aria-expanded={localeMenuOpen}
                onClick={() => setLocaleMenuOpen((prev) => !prev)}
                className={`inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 text-xs font-bold transition sm:px-2.5 ${
                  localeMenuOpen
                    ? 'border-[#00D4FF] bg-[#00D4FF]/16 text-[#00D4FF]'
                    : 'border-white/14 bg-[#05070B]/70 text-[#F4F7FA] hover:border-[#00D4FF]/60 hover:text-[#00D4FF]'
                }`}
              >
                <Globe size={14} weight="bold" className="shrink-0 text-[#00D4FF]" />
                <span>{localeMeta.shortLabel}</span>
                <CaretDown
                  size={11}
                  weight="bold"
                  className={`hidden shrink-0 transition-transform sm:inline ${
                    localeMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {localeMenuOpen && (
                <div
                  role="listbox"
                  aria-label={t('nav.localeLabel')}
                  className="bezel-card-elevated absolute right-0 top-[calc(100%+10px)] z-50 w-52 overflow-hidden rounded-2xl p-1.5"
                >
                  {SUPPORTED_LOCALES.map((code) => {
                    const item = LOCALE_META[code];
                    const selected = code === locale;
                    return (
                      <button
                        key={code}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        data-testid={`locale-option-${code}`}
                        onClick={() => {
                          setLocale(code);
                          setLocaleMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-semibold transition ${
                          selected
                            ? 'bg-[#00D4FF]/16 text-[#00D4FF]'
                            : 'text-[#F4F7FA] hover:bg-white/[0.06]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <span className="font-mono-num inline-flex h-5 min-w-[26px] items-center justify-center rounded-md border border-white/14 bg-[#05070B]/70 px-1 text-[10px] font-bold">
                            {item.shortLabel}
                          </span>
                          <span>{item.nativeName}</span>
                        </span>
                        {selected && <Check size={14} weight="bold" className="shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              data-testid="theme-toggle"
              aria-label={t('nav.themeToggleAria')}
              title={t('nav.themeCurrentTooltip', { label: currentThemeLabel })}
              onClick={cycleMode}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/14 bg-[#05070B]/70 text-[#F4F7FA] transition hover:border-[#00D4FF]/60 hover:text-[#00D4FF]"
            >
              <ThemeIcon
                size={16}
                weight={mode === 'system' ? 'bold' : 'fill'}
                className={
                  mode === 'light'
                    ? 'text-[#FFB020]'
                    : mode === 'dark'
                      ? 'text-[#00D4FF]'
                      : undefined
                }
              />
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => navigate('/me')}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-xs font-bold transition xl:px-3 ${
                  route.name === 'me'
                    ? 'border-[#00D4FF] bg-[#00D4FF]/16 text-[#00D4FF]'
                    : 'border-white/14 bg-[#05070B]/70 text-[#F4F7FA] hover:border-[#00D4FF]/55 hover:text-[#00D4FF]'
                }`}
              >
                <UserCircle size={16} weight="fill" className="shrink-0 text-[#00D4FF]" />
                <span className="font-mono-num hidden max-w-[68px] truncate min-[430px]:inline sm:max-w-[84px] xl:max-w-[116px]">
                  @{user.handle}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal()}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/16 bg-[#05070B]/70 px-2.5 py-1.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/60 hover:text-[#00D4FF] xl:px-3"
              >
                <SignIn size={15} weight="bold" className="shrink-0" />
                <span>{t('nav.login')}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className={isFullHomeHero ? 'w-full' : 'safe-main-offset pb-10'}>
        {route.name === 'home' &&
          (isLiteMode ? (
            <LiteHomeView
              onNavigate={navigate}
              onOpenScanner={() => setQrScannerOpen(true)}
            />
          ) : (
            <HomeView onNavigate={navigate} />
          ))}

        {route.name === 'events' && <MyEventsView onNavigate={navigate} />}

        {route.name === 'clubs' && (
          <ClubsView initialClubId={route.clubId} onNavigate={navigate} />
        )}

        {route.name === 'stores' && <StoresView />}

        {route.name === 'leaderboard' && (
          <LeaderboardView initialTab={route.tab} onNavigate={navigate} />
        )}

        {route.name === 'referees' && (
          <RefereesView initialTab={route.tab} onNavigate={navigate} />
        )}

        {route.name === 'host' && (
          <CreateTournamentView initialMode={route.mode} onNavigate={navigate} />
        )}

        {route.name === 'tournament' && (
          <TournamentView
            tournamentId={route.id}
            onSelectTournament={(id) => {
              setActiveTournamentId(id);
              navigate(`/tournaments/${encodeURIComponent(id)}`);
            }}
            onOpenFullMeta={(tId) =>
              navigate(
                `/meta?tournament=${encodeURIComponent(tId)}&targetType=TOURNAMENT&targetId=${encodeURIComponent(tId)}`,
              )
            }
            onNavigate={navigate}
          />
        )}

        {route.name === 'join' && (
          <JoinTournamentView code={route.code} onNavigate={navigate} />
        )}

        {route.name === 'meta' && (
          <MetaView
            tournamentId={route.tournamentId ?? activeTournamentId}
            initialDiscussionFilter={
              route.targetType && route.targetId
                ? { targetType: route.targetType, targetId: route.targetId }
                : null
            }
            onSelectTournament={(id) => {
              setActiveTournamentId(id);
              navigate(`/meta?tournament=${encodeURIComponent(id)}`);
            }}
            onNavigate={navigate}
          />
        )}

        {route.name === 'me' && <ProfileView mode="me" onNavigate={navigate} />}

        {route.name === 'profile' && (
          <ProfileView mode="public" handle={route.handle} onNavigate={navigate} />
        )}

        {route.name === 'mobile' && <MobileHubView onNavigate={navigate} />}

        {route.name === 'privacy' && <LegalSupportView mode="privacy" onNavigate={navigate} />}

        {route.name === 'support' && <LegalSupportView mode="support" onNavigate={navigate} />}
      </main>

      <QrCameraScannerModal
        open={qrScannerOpen}
        onClose={() => setQrScannerOpen(false)}
        onDetectedPath={(path) => navigate(path)}
      />

      <ClientVersionGate pwaUpdateAvailable={pwaState.updateAvailable} />

      {/* Clean Minimal Footer */}
      <footer className="border-t border-white/6 bg-[#05070B]/90">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-4 px-5 py-8 text-xs text-[#6E7E94] sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <div className="flex items-center gap-2.5">
            <img src="/icons/icon-192.png" alt="BX Arena" className="h-5 w-5 rounded-full ring-1 ring-[#F5B942]/40" />
            <span className="font-display font-bold text-[#A6B4C8]">BX ARENA</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 sm:gap-5">
            <button
              type="button"
              onClick={toggleWorkspaceMode}
              className="font-bold text-[#F5B942] hover:text-[#FFD166] transition"
            >
              {isLiteMode ? shellCopy.switchToFullPill : shellCopy.switchToLitePill}
            </button>
            {!isLiteMode && (
              <>
                <button
                  type="button"
                  onClick={() => navigate('/events')}
                  className="hover:text-[#00D4FF] transition"
                >
                  {t('nav.footerEvents')}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/clubs')}
                  className="hover:text-[#00D4FF] transition"
                >
                  {t('nav.footerClubs')}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/host')}
                  className="hover:text-[#00D4FF] transition"
                >
                  {shellCopy.hostFooter}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/meta')}
                  className="hover:text-[#00D4FF] transition"
                >
                  {shellCopy.metaFooter}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/leaderboard')}
                  className="hover:text-[#00D4FF] transition"
                >
                  {t('nav.footerRanks')}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/referees')}
                  className="hover:text-[#00D4FF] transition"
                >
                  {t('nav.footerRefs')}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/stores')}
                  className="hover:text-[#00D4FF] transition"
                >
                  {t('nav.footerStores')}
                </button>
                <button
                  type="button"
                  data-testid="footer-mobile-app-link"
                  onClick={() => navigate('/mobile')}
                  className="inline-flex items-center gap-1 hover:text-[#00D4FF] transition"
                >
                  <DeviceMobile size={13} weight="bold" className="shrink-0" />
                  <span>{t('nav.footerMobileApp')}</span>
                </button>
              </>
            )}
            <button
              type="button"
              data-testid="footer-privacy-link"
              onClick={() => navigate('/privacy')}
              className="hover:text-[#00D4FF] transition"
            >
              {shellCopy.privacyShort}
            </button>
            <button
              type="button"
              data-testid="footer-support-link"
              onClick={() => navigate('/support')}
              className="hover:text-[#00D4FF] transition"
            >
              {shellCopy.support}
            </button>
            {showPwaInstall && (
              <span
                data-testid="pwa-install-footer-pill"
                className="inline-flex items-center gap-1 rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/10 pl-2.5 pr-1 py-0.5 text-[#00D4FF]"
              >
                <button
                  type="button"
                  data-testid="pwa-install-footer-btn"
                  onClick={() => {
                    void triggerPwaInstall();
                  }}
                  className="inline-flex items-center gap-1.5 font-bold hover:text-white transition"
                >
                  <DownloadSimple size={13} weight="bold" className="shrink-0" />
                  <span>{t('nav.pwaInstallTitle')}</span>
                </button>
                <button
                  type="button"
                  aria-label={t('nav.pwaInstallDismissAria')}
                  onClick={dismissPwaInstall}
                  className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[#8B97A8] hover:bg-white/10 hover:text-white transition"
                >
                  <X size={11} weight="bold" />
                </button>
              </span>
            )}
            {pwaState.updateAvailable && (
              <button
                type="button"
                data-testid="pwa-update-footer-btn"
                onClick={applyPwaUpdate}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/40 bg-[#10B981]/12 px-2.5 py-0.5 font-bold text-[#10B981] hover:bg-[#10B981]/20 transition"
              >
                <ArrowClockwise size={13} weight="bold" className="shrink-0" />
                <span>{t('nav.pwaUpdateAction')}</span>
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* Mobile Slide-Up More Drawer (includes 5-Locale Switcher) */}
      {moreDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-sm lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t('nav.moreAria')}
          onClick={() => setMoreDrawerOpen(false)}
        >
          <div
            data-testid="mobile-more-drawer"
            className="safe-pb bezel-card-elevated max-h-[calc(100dvh-var(--safe-top)-1rem)] w-full overflow-y-auto rounded-t-3xl border-x-0 border-b-0 p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="font-display text-base font-extrabold text-[#F4F7FA]">
                {t('nav.moreTitle')}
              </div>
              <button
                type="button"
                aria-label={t('nav.closeMore')}
                onClick={() => setMoreDrawerOpen(false)}
                className="rounded-full border border-white/12 bg-[#05070B] p-2 text-[#A6B4C8]"
              >
                <X size={16} weight="bold" />
              </button>
            </div>

            {/* Mobile 5-Locale Quick Selector */}
            <div className="rounded-2xl border border-white/10 bg-[#05070B] p-3 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-[#A6B4C8]">
                <span className="inline-flex items-center gap-1.5">
                  <Globe size={15} weight="bold" className="text-[#00D4FF]" />
                  <span>{t('nav.localeLabel')}</span>
                </span>
                <span className="text-[11px] text-[#00D4FF]">{localeMeta.nativeName}</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {SUPPORTED_LOCALES.map((code) => {
                  const item = LOCALE_META[code];
                  const active = code === locale;
                  return (
                    <button
                      key={code}
                      type="button"
                      data-testid={`mobile-locale-${code}`}
                      onClick={() => setLocale(code)}
                      className={`min-h-[38px] rounded-xl border text-xs font-extrabold transition ${
                        active
                          ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                          : 'border-white/12 bg-[#0B0F17] text-[#F4F7FA] hover:border-[#00D4FF]/50'
                      }`}
                    >
                      {item.shortLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => navigate('/stores')}
                className="flex min-h-[48px] items-center justify-between rounded-2xl border border-white/10 bg-[#05070B] px-4 py-3 text-sm font-bold text-[#F4F7FA]"
              >
                <span className="inline-flex items-center gap-3">
                  <Storefront size={18} weight="bold" className="text-[#00D4FF]" />
                  <span>{t('nav.stores')}</span>
                </span>
                <span className="text-xs text-[#8B97A8]">{t('nav.drawerStoresSub')}</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/leaderboard')}
                className="flex min-h-[48px] items-center justify-between rounded-2xl border border-white/10 bg-[#05070B] px-4 py-3 text-sm font-bold text-[#F4F7FA]"
              >
                <span className="inline-flex items-center gap-3">
                  <Trophy size={18} weight="fill" className="text-[#FFB020]" />
                  <span>{t('nav.drawerRanksTitle')}</span>
                </span>
                <span className="text-xs text-[#8B97A8]">{t('nav.drawerRanksSub')}</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/referees')}
                className="flex min-h-[48px] items-center justify-between rounded-2xl border border-white/10 bg-[#05070B] px-4 py-3 text-sm font-bold text-[#F4F7FA]"
              >
                <span className="inline-flex items-center gap-3">
                  <ShieldCheck size={18} weight="fill" className="text-[#10B981]" />
                  <span>{t('nav.drawerRefsTitle')}</span>
                </span>
                <span className="text-xs text-[#8B97A8]">{t('nav.drawerRefsSub')}</span>
              </button>

              <button
                type="button"
                onClick={() => navigate('/referees?tab=tools')}
                className="flex min-h-[48px] items-center justify-between rounded-2xl border border-white/10 bg-[#05070B] px-4 py-3 text-sm font-bold text-[#F4F7FA]"
              >
                <span className="inline-flex items-center gap-3">
                  <Wrench size={18} weight="bold" className="text-[#00D4FF]" />
                  <span>{t('nav.drawerToolsTitle')}</span>
                </span>
                <span className="text-xs text-[#8B97A8]">{t('nav.drawerToolsSub')}</span>
              </button>

              <button
                type="button"
                onClick={cycleMode}
                className="flex min-h-[48px] items-center justify-between rounded-2xl border border-white/10 bg-[#05070B] px-4 py-3 text-sm font-bold text-[#F4F7FA]"
              >
                <span className="inline-flex items-center gap-3">
                  <ThemeIcon size={18} weight="bold" className="text-[#FFB020]" />
                  <span>{t('nav.drawerThemeTitle')}</span>
                </span>
                <span className="rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/12 px-2.5 py-0.5 text-xs font-bold text-[#00D4FF]">
                  {currentThemeLabel} (
                  {resolvedTheme === 'light' ? t('nav.themeLightShort') : t('nav.themeDarkShort')})
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (user) {
                    navigate('/me');
                  } else {
                    setMoreDrawerOpen(false);
                    openAuthModal({ returnTo: '/me' });
                  }
                }}
                className="flex min-h-[48px] items-center justify-between rounded-2xl border border-white/10 bg-[#05070B] px-4 py-3 text-sm font-bold text-[#F4F7FA]"
              >
                <span className="inline-flex items-center gap-3">
                  <UserCircle size={18} weight="fill" className="text-[#00D4FF]" />
                  <span>{t('nav.drawerProfileTitle')}</span>
                </span>
                <span className="font-mono-num text-xs text-[#8B97A8]">
                  {user ? `@${user.handle}` : t('nav.drawerProfileGuest')}
                </span>
              </button>

              <button
                type="button"
                data-testid="drawer-scan-qr-btn"
                onClick={() => {
                  setMoreDrawerOpen(false);
                  setQrScannerOpen(true);
                }}
                className="flex min-h-[48px] items-center justify-between rounded-2xl border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-4 py-3 text-sm font-bold text-[#00D4FF]"
              >
                <span className="inline-flex items-center gap-3">
                  <Camera size={18} weight="bold" />
                  <span>{shellCopy.scanQr}</span>
                </span>
                <span className="text-xs text-[#A6B4C8]">{shellCopy.camera}</span>
              </button>

              <button
                type="button"
                data-testid="drawer-mobile-app-link"
                onClick={() => navigate('/mobile')}
                className="flex min-h-[48px] items-center justify-between rounded-2xl border border-white/10 bg-[#05070B] px-4 py-3 text-sm font-bold text-[#F4F7FA]"
              >
                <span className="inline-flex items-center gap-3">
                  <DeviceMobile size={18} weight="bold" className="text-[#00D4FF]" />
                  <span>{t('nav.drawerMobileTitle')}</span>
                </span>
                <span className="text-xs text-[#8B97A8]">{t('nav.drawerMobileSub')}</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/privacy')}
                  className="rounded-xl border border-white/10 bg-[#05070B] px-3 py-2.5 text-xs font-bold text-[#A6B4C8]"
                >
                  {shellCopy.privacy}
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/support')}
                  className="rounded-xl border border-white/10 bg-[#05070B] px-3 py-2.5 text-xs font-bold text-[#A6B4C8]"
                >
                  {shellCopy.support}
                </button>
              </div>

              {showPwaInstall && (
                <div
                  data-testid="pwa-install-drawer-card"
                  className="flex min-h-[48px] items-center justify-between gap-2 rounded-2xl border border-[#00D4FF]/35 bg-[#00D4FF]/10 pl-4 pr-2 py-2"
                >
                  <button
                    type="button"
                    data-testid="pwa-install-drawer-btn"
                    onClick={() => {
                      void triggerPwaInstall().then((outcome) => {
                        if (outcome === 'accepted') {
                          setMoreDrawerOpen(false);
                        }
                      });
                    }}
                    className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left"
                  >
                    <span className="inline-flex min-w-0 items-center gap-3 text-sm font-bold text-[#00D4FF]">
                      <DownloadSimple size={18} weight="bold" className="shrink-0" />
                      <span className="truncate">{t('nav.pwaInstallTitle')}</span>
                    </span>
                    <span className="shrink-0 text-[11px] font-medium text-[#A6B4C8]">
                      {t('nav.pwaInstallSub')}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={t('nav.pwaInstallDismissAria')}
                    onClick={dismissPwaInstall}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/12 bg-[#05070B]/70 text-[#8B97A8] hover:text-white transition"
                  >
                    <X size={14} weight="bold" />
                  </button>
                </div>
              )}

              {pwaState.updateAvailable && (
                <button
                  type="button"
                  data-testid="pwa-update-drawer-btn"
                  onClick={applyPwaUpdate}
                  className="flex min-h-[48px] items-center justify-between rounded-2xl border border-[#10B981]/40 bg-[#10B981]/12 px-4 py-3 text-sm font-bold text-[#10B981]"
                >
                  <span className="inline-flex items-center gap-3">
                    <ArrowClockwise size={18} weight="bold" />
                    <span>{t('nav.pwaUpdateAction')}</span>
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Subtle Dismissible iOS Safari Add-to-Home-Screen Banner */}
      <IosPwaBanner onOpenMobileHub={() => navigate('/mobile')} />

      {/* Mobile Bottom Navigation Bar — 3 clean thumb tabs in Lite Mode, 5 tabs in Full Mode */}
      <nav
        data-testid="mobile-bottom-nav"
        className={`safe-pb nav-island-glass fixed inset-x-0 bottom-0 z-40 grid rounded-none border-x-0 border-b-0 px-1.5 pt-1.5 lg:hidden ${
          isLiteMode ? 'grid-cols-3 gap-1.5' : 'grid-cols-5'
        }`}
        aria-label={t('nav.mobileNavAria')}
      >
        {isLiteMode ? (
          <>
            <button
              type="button"
              onClick={() => navigate('/')}
              className={`flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-bold transition ${
                route.name === 'home' ? 'text-[#00D4FF]' : 'text-[#8B97A8]'
              }`}
            >
              <Lightning size={20} weight={route.name === 'home' ? 'fill' : 'regular'} />
              <span className="max-w-full truncate whitespace-nowrap">{shellCopy.liteHomeNav}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/host')}
              className={`flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-extrabold transition ${
                route.name === 'host'
                  ? 'bg-[#00D4FF] text-[#05070B] shadow-[0_4px_14px_rgba(0,212,255,0.35)]'
                  : 'bg-[#00D4FF]/18 text-[#00D4FF] ring-1 ring-[#00D4FF]/45'
              }`}
            >
              <PlusCircle size={20} weight="fill" />
              <span className="max-w-full truncate whitespace-nowrap">{t('nav.mobileHost')}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/events')}
              className={`flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[11px] font-bold transition ${
                route.name === 'events' ? 'text-[#00D4FF]' : 'text-[#8B97A8]'
              }`}
            >
              <CalendarCheck size={20} weight={route.name === 'events' ? 'fill' : 'regular'} />
              <span className="max-w-full truncate whitespace-nowrap">{t('nav.mobileEvents')}</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => navigate('/')}
              className={`flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1 text-[10px] font-bold transition ${
                route.name === 'home' ? 'text-[#00D4FF]' : 'text-[#8B97A8]'
              }`}
            >
              <Compass size={19} weight={route.name === 'home' ? 'fill' : 'regular'} />
              <span className="max-w-full truncate whitespace-nowrap">{t('nav.mobileExplore')}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/events')}
              className={`flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1 text-[10px] font-bold transition ${
                route.name === 'events' ? 'text-[#00D4FF]' : 'text-[#8B97A8]'
              }`}
            >
              <CalendarCheck size={19} weight={route.name === 'events' ? 'fill' : 'regular'} />
              <span className="max-w-full truncate whitespace-nowrap">{t('nav.mobileEvents')}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/host')}
              className={`flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1 text-[10px] font-extrabold transition ${
                route.name === 'host'
                  ? 'bg-[#00D4FF] text-[#05070B] shadow-[0_4px_14px_rgba(0,212,255,0.35)]'
                  : 'bg-[#00D4FF]/18 text-[#00D4FF] ring-1 ring-[#00D4FF]/45'
              }`}
            >
              <PlusCircle size={19} weight="fill" />
              <span className="max-w-full truncate whitespace-nowrap">{t('nav.mobileHost')}</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('/clubs')}
              className={`flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1 text-[10px] font-bold transition ${
                route.name === 'clubs' ? 'text-[#00D4FF]' : 'text-[#8B97A8]'
              }`}
            >
              <UsersThree size={19} weight={route.name === 'clubs' ? 'fill' : 'regular'} />
              <span className="max-w-full truncate whitespace-nowrap">{t('nav.mobileClubs')}</span>
            </button>

            <button
              type="button"
              data-testid="mobile-more-btn"
              aria-expanded={moreDrawerOpen}
              onClick={() => setMoreDrawerOpen((prev) => !prev)}
              className={`flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl px-0.5 py-1 text-[10px] font-bold transition ${
                moreActive ? 'text-[#00D4FF]' : 'text-[#8B97A8]'
              }`}
            >
              <DotsThreeOutline size={19} weight={moreActive ? 'fill' : 'regular'} />
              <span className="max-w-full truncate whitespace-nowrap">{t('nav.mobileMore')}</span>
            </button>
          </>
        )}
      </nav>
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <I18nProvider>
        <ThemeProvider>
          <WorkspaceModeProvider>
            <AuthProvider>
              <ArenaShell />
            </AuthProvider>
          </WorkspaceModeProvider>
        </ThemeProvider>
      </I18nProvider>
    </MotionConfig>
  );
}

export default App;
