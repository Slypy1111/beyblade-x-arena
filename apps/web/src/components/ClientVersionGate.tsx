import { useCallback, useEffect, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { ArrowClockwise, DownloadSimple, ShieldWarning, Sparkle, X } from '@phosphor-icons/react';
import { api } from '../lib/api.ts';
import { useI18n, type AppLocale } from '../lib/i18n.tsx';
import {
  getBundledClientVersion,
  getClientSurface,
  isNativeCapacitor,
} from '../lib/runtimeConfig.ts';
import {
  applyPwaUpdate,
  canAutoReloadForBuild,
  checkWebBundleFreshness,
} from '../pwa.ts';

interface GateState {
  mode: 'none' | 'soft-native' | 'force-native' | 'soft-web';
  installedLabel: string;
  targetLabel: string;
  downloadUrl: string;
  platform: 'android' | 'ios' | 'web';
}

const COPY: Record<
  AppLocale,
  {
    forceBadge: string;
    forceTitle: string;
    forceDescAndroid: string;
    forceDescIos: string;
    currentVer: string;
    requiredVer: string;
    ctaAndroid: string;
    ctaIos: string;
    softNativePrefix: string;
    softNativeAction: string;
    softWebTitle: string;
    softWebAction: string;
    recheck: string;
  }
> = {
  'zh-HK': {
    forceBadge: '版本已過舊 · 必須更新',
    forceTitle: '請更新 BX Arena 至最新版本',
    forceDescAndroid:
      '你目前的 Android 版本已低於線上賽事最低要求。覆蓋安裝最新簽名 APK 不會清除你的登入狀態，即可繼續即時記分與參賽。',
    forceDescIos:
      '你目前的 iOS 測試版已低於線上賽事最低要求。請打開 TestFlight 更新至最新版本，原有登入狀態會自動保留。',
    currentVer: '目前版本',
    requiredVer: '最低要求',
    ctaAndroid: '立即下載最新 Android APK',
    ctaIos: '前往 TestFlight 更新',
    softNativePrefix: '發現新版本',
    softNativeAction: '立即更新',
    softWebTitle: '已發布新版 BX Arena，刷新即可載入最新介面與資料',
    softWebAction: '立即刷新',
    recheck: '已更新？重新檢查',
  },
  'zh-TW': {
    forceBadge: '版本已過舊 · 必須更新',
    forceTitle: '請更新 BX Arena 至最新版本',
    forceDescAndroid:
      '你目前的 Android 版本低於線上賽事最低需求。直接覆蓋安裝最新簽名 APK 不會清除登入狀態，更新後即可繼續使用。',
    forceDescIos:
      '你目前的 iOS 測試版低於線上賽事最低需求。請開啟 TestFlight 更新至最新版本，登入狀態會自動保留。',
    currentVer: '目前版本',
    requiredVer: '最低需求',
    ctaAndroid: '立即下載最新 Android APK',
    ctaIos: '前往 TestFlight 更新',
    softNativePrefix: '發現新版本',
    softNativeAction: '立即更新',
    softWebTitle: '已發布新版 BX Arena，重新整理即可載入最新功能',
    softWebAction: '立即重新整理',
    recheck: '已更新？重新檢查',
  },
  'zh-CN': {
    forceBadge: '版本过旧 · 必须更新',
    forceTitle: '请更新 BX Arena 至最新版本',
    forceDescAndroid:
      '你当前的 Android 版本低于线上赛事最低要求。直接覆盖安装最新签名 APK 不会丢失登录状态，更新后即可继续参赛与记分。',
    forceDescIos:
      '你当前的 iOS 测试版低于线上赛事最低要求。请打开 TestFlight 更新至最新版本，原有登录状态会自动保留。',
    currentVer: '当前版本',
    requiredVer: '最低要求',
    ctaAndroid: '立即下载最新 Android APK',
    ctaIos: '前往 TestFlight 更新',
    softNativePrefix: '发现新版本',
    softNativeAction: '立即更新',
    softWebTitle: 'BX Arena 已发布新版，刷新即可加载最新页面与数据',
    softWebAction: '立即刷新',
    recheck: '已更新？重新检查',
  },
  en: {
    forceBadge: 'Update Required',
    forceTitle: 'Update BX Arena to Continue',
    forceDescAndroid:
      'Your installed Android build is below the minimum supported tournament version. Install the latest signed APK in-place — your login session stays preserved.',
    forceDescIos:
      'Your installed iOS build is below the minimum supported tournament version. Open TestFlight to install the latest build while keeping your login session.',
    currentVer: 'Installed',
    requiredVer: 'Required',
    ctaAndroid: 'Download Latest Android APK',
    ctaIos: 'Update via TestFlight',
    softNativePrefix: 'New version available',
    softNativeAction: 'Update',
    softWebTitle: 'A newer version of BX Arena is ready.',
    softWebAction: 'Reload now',
    recheck: 'Re-check version',
  },
  ja: {
    forceBadge: '必須アップデート',
    forceTitle: '最新版の BX Arena に更新してください',
    forceDescAndroid:
      '現在の Android バージョンは大会システムの最低要件を下回っています。最新の署名済み APK を上書きインストールしてもログイン状態は保持されます。',
    forceDescIos:
      '現在の iOS ビルドは最低要件を下回っています。TestFlight から最新版へアップデートしてください（ログイン状態は維持されます）。',
    currentVer: '現在',
    requiredVer: '必須',
    ctaAndroid: '最新 Android APK をダウンロード',
    ctaIos: 'TestFlight で更新',
    softNativePrefix: '新しいバージョンがあります',
    softNativeAction: '更新する',
    softWebTitle: '新しいバージョンの BX Arena が利用可能です。',
    softWebAction: '今すぐ再読み込み',
    recheck: '再確認',
  },
  th: {
    forceBadge: 'จำเป็นต้องอัปเดต',
    forceTitle: 'กรุณาอัปเดต BX Arena เป็นเวอร์ชันล่าสุด',
    forceDescAndroid:
      'เวอร์ชัน Android ของคุณต่ำกว่าที่ระบบการแข่งขันรองรับ ติดตั้งไฟล์ APK ล่าสุดทับได้ทันทีโดยไม่หลุดจากระบบล็อกอิน',
    forceDescIos:
      'เวอร์ชัน iOS ของคุณต่ำกว่าที่ระบบรองรับ กรุณาเปิด TestFlight เพื่ออัปเดตเป็นเวอร์ชันล่าสุด (คงสถานะล็อกอินเดิมไว้)',
    currentVer: 'เวอร์ชันปัจจุบัน',
    requiredVer: 'ขั้นต่ำที่รองรับ',
    ctaAndroid: 'ดาวน์โหลด Android APK ล่าสุด',
    ctaIos: 'อัปเดตผ่าน TestFlight',
    softNativePrefix: 'มีเวอร์ชันใหม่พร้อมใช้งาน',
    softNativeAction: 'อัปเดตเลย',
    softWebTitle: 'BX Arena มีเวอร์ชันใหม่พร้อมใช้งานแล้ว',
    softWebAction: 'รีเฟรชทันที',
    recheck: 'ตรวจสอบอีกครั้ง',
  },
};

export function ClientVersionGate({ pwaUpdateAvailable = false }: { pwaUpdateAvailable?: boolean }) {
  const { locale } = useI18n();
  const copy = COPY[locale] ?? COPY['zh-HK'];
  const [gate, setGate] = useState<GateState>({
    mode: 'none',
    installedLabel: '',
    targetLabel: '',
    downloadUrl: '',
    platform: 'web',
  });
  const [dismissedSoft, setDismissedSoft] = useState(false);

  const checkVersion = useCallback(async () => {
    const surface = getClientSurface();
    const bundled = getBundledClientVersion();

    if (surface === 'CAPACITOR_ANDROID' || surface === 'CAPACITOR_IOS') {
      try {
        const [health, nativeInfo] = await Promise.all([
          api.health(),
          Promise.race([
            CapApp.getInfo().catch(() => null),
            new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1200)),
          ]),
        ]);
        const policy =
          surface === 'CAPACITOR_ANDROID'
            ? health.clientReleases?.android
            : health.clientReleases?.ios;
        if (!policy) return;

        const parsedNativeBuild = nativeInfo?.build
          ? Number.parseInt(String(nativeInfo.build), 10)
          : Number.NaN;
        const installedBuild =
          Number.isFinite(parsedNativeBuild) && parsedNativeBuild > 0
            ? parsedNativeBuild
            : bundled.buildNumber;
        const installedVersion = nativeInfo?.version?.trim() || bundled.version;
        const platform = surface === 'CAPACITOR_ANDROID' ? 'android' : 'ios';

        if (installedBuild < policy.minBuild) {
          setGate({
            mode: 'force-native',
            installedLabel: `v${installedVersion} (#${installedBuild})`,
            targetLabel: `v${policy.minVersion} (#${policy.minBuild})`,
            downloadUrl: policy.downloadUrl,
            platform,
          });
          return;
        }
        if (installedBuild < policy.latestBuild) {
          setGate({
            mode: 'soft-native',
            installedLabel: `v${installedVersion} (#${installedBuild})`,
            targetLabel: `v${policy.latestVersion} (#${policy.latestBuild})`,
            downloadUrl: policy.downloadUrl,
            platform,
          });
          return;
        }
        setGate((prev) => (prev.mode === 'none' ? prev : { ...prev, mode: 'none' }));
      } catch {
        // Offline or transient network error must never lock out an offline tournament venue
      }
      return;
    }

    // Web PWA: compare bundled __WEB_BUILD_ID__ against uncached /version.json
    const freshness = await checkWebBundleFreshness();
    if (freshness.stale) {
      // Auto-reload once if user is idle and not typing in an input
      const activeTag = document.activeElement?.tagName?.toUpperCase() ?? '';
      const isEditing =
        activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
      if (!isEditing && freshness.latestBuildId && canAutoReloadForBuild(freshness.latestBuildId)) {
        applyPwaUpdate();
        return;
      }
      setGate({
        mode: 'soft-web',
        installedLabel: `v${bundled.version}`,
        targetLabel: freshness.latestVersion ? `v${freshness.latestVersion}` : 'Latest',
        downloadUrl: '',
        platform: 'web',
      });
    }
  }, []);

  useEffect(() => {
    void checkVersion();

    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void checkVersion();
      }
    };
    document.addEventListener('visibilitychange', onVisible);

    let capHandle: { remove: () => Promise<void> } | null = null;
    if (isNativeCapacitor()) {
      void CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          void checkVersion();
        }
      })
        .then((h) => {
          capHandle = h;
        })
        .catch(() => {});
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      void capHandle?.remove();
    };
  }, [checkVersion]);

  // Blocking Force-Update Gate for outdated native APK / TestFlight builds
  if (gate.mode === 'force-native') {
    const isAndroid = gate.platform === 'android';
    return (
      <div
        data-testid="force-update-gate"
        role="alertdialog"
        aria-modal="true"
        className="fixed inset-0 z-[100] flex items-center justify-center bg-[#05070B]/95 p-5 backdrop-blur-xl"
      >
        <div className="bezel-outer w-full max-w-md">
          <div className="bezel-inner space-y-5 p-6 text-center sm:p-7">
            <div className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-[#FFB020]/45 bg-[#FFB020]/14 px-3 py-1 text-xs font-extrabold text-[#FFB020]">
              <ShieldWarning size={15} weight="fill" />
              <span>{copy.forceBadge}</span>
            </div>

            <div className="space-y-2">
              <h2 className="font-display text-xl font-extrabold text-[#F4F7FA]">
                {copy.forceTitle}
              </h2>
              <p className="text-xs leading-relaxed text-[#A6B4C8]">
                {isAndroid ? copy.forceDescAndroid : copy.forceDescIos}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-white/10 bg-[#05070B]/80 p-3 text-xs">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#6E7E94]">
                  {copy.currentVer}
                </div>
                <div className="font-mono-num mt-1 font-bold text-[#FF8CA0]">
                  {gate.installedLabel}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#6E7E94]">
                  {copy.requiredVer}
                </div>
                <div className="font-mono-num mt-1 font-bold text-[#10B981]">
                  {gate.targetLabel}
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              <a
                href={gate.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-full bg-[#00D4FF] px-5 py-3 text-sm font-extrabold text-[#05070B] shadow-[0_8px_24px_rgba(0,212,255,0.3)] transition hover:bg-[#3CE0FF] active:scale-[0.98]"
              >
                <DownloadSimple size={17} weight="bold" />
                <span>{isAndroid ? copy.ctaAndroid : copy.ctaIos}</span>
              </a>
              <button
                type="button"
                onClick={() => void checkVersion()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-white/14 px-4 py-2 text-xs font-semibold text-[#A6B4C8] transition hover:border-white/30 hover:text-white"
              >
                <ArrowClockwise size={14} weight="bold" />
                <span>{copy.recheck}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Soft update banner (native newer build OR Web PWA fresh deploy)
  const showWebSoft = !isNativeCapacitor() && (gate.mode === 'soft-web' || pwaUpdateAvailable);
  const showNativeSoft = gate.mode === 'soft-native';

  if (dismissedSoft || (!showWebSoft && !showNativeSoft)) {
    return null;
  }

  return (
    <div
      data-testid="client-update-banner"
      className="fixed bottom-[calc(76px+env(safe-area-inset-bottom))] left-1/2 z-50 w-[calc(100%-24px)] max-w-md -translate-x-1/2 lg:bottom-5"
    >
      <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-[#00D4FF]/45 bg-[#0B1220]/95 px-3.5 py-2.5 text-xs shadow-[0_14px_36px_rgba(0,0,0,0.5)] backdrop-blur-xl">
        <div className="flex min-w-0 items-center gap-2 text-[#F4F7FA]">
          <Sparkle size={16} weight="fill" className="shrink-0 text-[#00D4FF]" />
          <span className="truncate font-semibold">
            {showNativeSoft
              ? `${copy.softNativePrefix} ${gate.targetLabel}`
              : copy.softWebTitle}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {showNativeSoft ? (
            <a
              href={gate.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-full bg-[#00D4FF] px-3 py-1.5 text-[11px] font-extrabold text-[#05070B] transition hover:bg-[#3CE0FF]"
            >
              <DownloadSimple size={13} weight="bold" />
              <span>{copy.softNativeAction}</span>
            </a>
          ) : (
            <button
              type="button"
              data-testid="pwa-apply-update-btn"
              onClick={() => applyPwaUpdate()}
              className="inline-flex items-center gap-1 rounded-full bg-[#00D4FF] px-3 py-1.5 text-[11px] font-extrabold text-[#05070B] transition hover:bg-[#3CE0FF]"
            >
              <ArrowClockwise size={13} weight="bold" />
              <span>{copy.softWebAction}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setDismissedSoft(true)}
            aria-label="Dismiss update banner"
            className="rounded-full p-1 text-[#8B97A8] transition hover:bg-white/10 hover:text-white"
          >
            <X size={14} weight="bold" />
          </button>
        </div>
      </div>
    </div>
  );
}
