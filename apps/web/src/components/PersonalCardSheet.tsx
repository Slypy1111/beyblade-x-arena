import { useEffect, useMemo, useState, type JSX } from 'react';
import {
  ChatCircle,
  Check,
  Copy,
  DeviceMobile,
  DownloadSimple,
  Image,
  PaperPlaneTilt,
  ShareNetwork,
  Sparkle,
  Ticket,
  Trophy,
  UserCircle,
  X,
} from '@phosphor-icons/react';
import { useAuth } from '../lib/auth.tsx';
import { useI18n } from '../lib/i18n.tsx';
import {
  downloadDataUrlPng,
  generatePersonalFlexCardDataUrl,
  type PosterAspect,
} from '../lib/posterGenerator.ts';
import {
  LOCALE_SHARE_CONFIG,
  buildAttributedUrl,
  buildLineShareUrl,
  buildWhatsAppShareUrl,
  buildXShareUrl,
  dataUrlToPngFile,
  isLikelyDesktopBrowser,
  resolveActiveLocale,
  shareNativePosterFile,
  type ShareLocale,
} from '../lib/shareChannels.ts';

export interface PersonalCardSheetProps {
  open: boolean;
  onClose: () => void;
  mode: 'TICKET' | 'RESULT' | 'PROFILE';
  bladerName: string;
  bladerHandle?: string;
  tournamentName?: string;
  placementLabel?: string;
  recordLabel?: string;
  pointDiffLabel?: string;
  deckLines?: string[];
  shareUrl: string;
  locale?: 'zh-HK' | 'zh-CN' | 'en' | 'ja' | 'th';
}

export function PersonalCardSheet({
  open,
  onClose,
  mode,
  bladerName,
  bladerHandle,
  tournamentName,
  placementLabel,
  recordLabel,
  pointDiffLabel,
  deckLines,
  shareUrl,
  locale,
}: PersonalCardSheetProps): JSX.Element | null {
  const { user } = useAuth();
  const { locale: i18nLocale } = useI18n();
  const activeLocale: ShareLocale = resolveActiveLocale(locale ?? i18nLocale);
  const copy = LOCALE_SHARE_CONFIG[activeLocale];

  const [aspect, setAspect] = useState<PosterAspect>('4:5');
  const [posterDataUrl, setPosterDataUrl] = useState<string>('');
  const [pngFile, setPngFile] = useState<File | null>(null);
  const [generating, setGenerating] = useState(false);
  const [copiedMode, setCopiedMode] = useState<'text' | 'link' | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const refHandle = user?.handle ?? bladerHandle;
  const deckKey = (deckLines ?? []).join('|');

  const qrAttributedUrl = useMemo(
    () =>
      buildAttributedUrl(shareUrl, {
        refHandle,
        channel: 'personal_card',
        locale: activeLocale,
      }),
    [shareUrl, refHandle, activeLocale],
  );

  const safeSlug = useMemo(() => {
    const raw = bladerHandle || bladerName || 'blader';
    return raw.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'blader';
  }, [bladerHandle, bladerName]);

  const filename = `beyblade-x-${mode.toLowerCase()}-${safeSlug}-${aspect === '9:16' ? '9x16' : '4x5'}.png`;

  useEffect(() => {
    if (!open) return;
    let active = true;
    setGenerating(true);
    setPngFile(null);

    void generatePersonalFlexCardDataUrl({
      mode,
      bladerName,
      bladerHandle,
      tournamentName,
      placementLabel,
      recordLabel,
      pointDiffLabel,
      deckLines,
      shareUrl: qrAttributedUrl,
      aspect,
      locale: activeLocale,
    })
      .then(async (dataUrl) => {
        if (!active) return;
        setPosterDataUrl(dataUrl);
        try {
          const prebuiltFile = await dataUrlToPngFile(dataUrl, filename);
          if (active) setPngFile(prebuiltFile);
        } catch {
          if (active) setPngFile(null);
        }
      })
      .finally(() => {
        if (active) setGenerating(false);
      });

    return () => {
      active = false;
    };
  }, [
    open,
    mode,
    bladerName,
    bladerHandle,
    tournamentName,
    placementLabel,
    recordLabel,
    pointDiffLabel,
    deckKey,
    qrAttributedUrl,
    aspect,
    activeLocale,
    filename,
  ]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const buildShareText = (channel: string) => {
    const url = buildAttributedUrl(shareUrl, {
      refHandle,
      channel,
      locale: activeLocale,
    });
    const cleanHandle = bladerHandle ? ` (@${bladerHandle.replace(/^@+/, '')})` : '';
    const stats = [placementLabel, recordLabel, pointDiffLabel].filter(Boolean).join(' · ');
    const deckText =
      deckLines && deckLines.length > 0
        ? `\n3on3: ${deckLines.slice(0, 3).join(' / ')}`
        : '';

    if (activeLocale === 'en') {
      const headline =
        mode === 'TICKET'
          ? `Registered for ${tournamentName || 'Beyblade X Arena'}! — ${bladerName}${cleanHandle}`
          : mode === 'PROFILE'
            ? `${bladerName}${cleanHandle} · Beyblade X Blader Card`
            : `${bladerName}${cleanHandle} @ ${tournamentName || 'Beyblade X Arena'}`;
      return `${headline}${stats ? `\n${stats}` : ''}${deckText}\n${url}`;
    }
    if (activeLocale === 'ja') {
      const headline =
        mode === 'TICKET'
          ? `【エントリー完了】${tournamentName || 'Beyblade X 大会'}｜${bladerName}${cleanHandle}`
          : mode === 'PROFILE'
            ? `【ブレーダーカード】${bladerName}${cleanHandle}`
            : `【大会戦績】${bladerName}${cleanHandle}｜${tournamentName || 'Beyblade X 大会'}`;
      return `${headline}${stats ? `\n${stats}` : ''}${deckText}\n${url}`;
    }
    if (activeLocale === 'th') {
      const headline =
        mode === 'TICKET'
          ? `ลงทะเบียนสำเร็จ! ${tournamentName || 'Beyblade X Arena'} · ${bladerName}${cleanHandle}`
          : mode === 'PROFILE'
            ? `การ์ดโปรไฟล์เบลดเดอร์ ${bladerName}${cleanHandle}`
            : `ผลงานแข่ง ${bladerName}${cleanHandle} · ${tournamentName || 'Beyblade X Arena'}`;
      return `${headline}${stats ? `\n${stats}` : ''}${deckText}\n${url}`;
    }
    if (activeLocale === 'zh-CN') {
      const headline =
        mode === 'TICKET'
          ? `【我已报名！】${tournamentName || '爆旋陀螺X 赛事'} · ${bladerName}${cleanHandle}`
          : mode === 'PROFILE'
            ? `【陀螺手荣誉名片】${bladerName}${cleanHandle}`
            : `【赛事荣誉卡】${bladerName}${cleanHandle} · ${tournamentName || '爆旋陀螺X 赛事'}`;
      return `${headline}${stats ? `\n${stats}` : ''}${deckText}\n${url}`;
    }
    const headline =
      mode === 'TICKET'
        ? `【我已報名！】${tournamentName || '爆旋陀螺X 賽事'} · ${bladerName}${cleanHandle}`
        : mode === 'PROFILE'
          ? `【陀螺手榮譽名片】${bladerName}${cleanHandle}`
          : `【賽事榮譽卡】${bladerName}${cleanHandle} · ${tournamentName || '爆旋陀螺X 賽事'}`;
    return `${headline}${stats ? `\n${stats}` : ''}${deckText}\n${url}`;
  };

  const groupCopyText = buildShareText('wechat');
  const directCopyUrl = buildAttributedUrl(shareUrl, {
    refHandle,
    channel: 'copy_link',
    locale: activeLocale,
  });
  const whatsappUrl = buildWhatsAppShareUrl(buildShareText('whatsapp'));
  const lineText = buildShareText('line');
  const lineUrl = buildLineShareUrl(lineText);
  const xShareUrl = buildXShareUrl({
    text: [
      bladerName,
      tournamentName,
      placementLabel,
      recordLabel,
    ]
      .filter(Boolean)
      .join(' · '),
    url: buildAttributedUrl(shareUrl, {
      refHandle,
      channel: 'x',
      locale: activeLocale,
    }),
    hashtags: copy.hashtags,
  });

  const flashFeedback = (msg: string) => {
    setShareFeedback(msg);
    window.setTimeout(() => {
      setShareFeedback((cur) => (cur === msg ? null : cur));
    }, 3400);
  };

  const copyToClipboard = async (text: string, target: 'text' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMode(target);
      window.setTimeout(() => setCopiedMode(null), 2400);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleNativeShare = async () => {
    const shareTitle = tournamentName
      ? `${bladerName} · ${tournamentName}`
      : `${bladerName} · Beyblade X Arena`;
    const result = await shareNativePosterFile({
      pngFile,
      title: shareTitle,
      text: buildShareText('native_share'),
      url: buildAttributedUrl(shareUrl, {
        refHandle,
        channel: 'native_share',
        locale: activeLocale,
      }),
    });

    if (result === 'SHARED_FILE') {
      flashFeedback(copy.sharedFileToast);
    } else if (result === 'SHARED_LINK') {
      flashFeedback(copy.sharedLinkToast);
    } else if (result === 'UNSUPPORTED') {
      await copyToClipboard(groupCopyText, 'text');
      flashFeedback(copy.unsupportedShareToast);
    }
  };

  const handleLineClick = () => {
    if (isLikelyDesktopBrowser()) {
      void navigator.clipboard?.writeText(lineText).catch(() => {});
      flashFeedback(copy.lineDesktopHint);
    }
  };

  const modeBadge =
    mode === 'TICKET'
      ? {
          icon: Ticket,
          label: copy.ticketBadge,
          cls: 'border-[#00D4FF]/40 bg-[#00D4FF]/12 text-[#00D4FF]',
        }
      : mode === 'PROFILE'
        ? {
            icon: UserCircle,
            label: copy.profileBadge,
            cls: 'border-[#00D4FF]/40 bg-[#00D4FF]/12 text-[#00D4FF]',
          }
        : {
            icon: Trophy,
            label: copy.profileBadge,
            cls: 'border-[#FFB020]/45 bg-[#FFB020]/12 text-[#FFB020]',
          };

  const BadgeIcon = modeBadge.icon;

  return (
    <div
      className="safe-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={modeBadge.label}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bezel-outer my-auto w-full max-w-4xl">
        <div className="bezel-inner p-5 sm:p-7">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-white/8 pb-4">
            <div>
              <div
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${modeBadge.cls}`}
              >
                <BadgeIcon size={14} weight="fill" />
                <span>{modeBadge.label}</span>
              </div>
              <h2 className="font-display mt-2 text-lg font-bold text-[#F4F7FA] sm:text-xl">
                {bladerName}
                {bladerHandle && (
                  <span className="ml-2 font-mono-num text-sm font-medium text-[#8B97A8]">
                    @{bladerHandle.replace(/^@+/, '')}
                  </span>
                )}
              </h2>
              {tournamentName && (
                <p className="mt-0.5 text-xs text-[#A6B4C8]">{tournamentName}</p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close card preview"
              className="rounded-full border border-white/10 bg-[#0B0F17] p-2 text-[#A6B4C8] transition hover:text-white"
            >
              <X size={16} />
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-12">
            {/* Left: 4:5 / 9:16 Aspect Preview */}
            <div className="flex flex-col items-center md:col-span-5">
              <div className="mb-3 inline-flex rounded-full border border-white/10 bg-[#05070B] p-1">
                <button
                  type="button"
                  onClick={() => setAspect('4:5')}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                    aspect === '4:5'
                      ? 'bg-[#FFB020] text-[#05070B]'
                      : 'text-[#A6B4C8] hover:text-white'
                  }`}
                >
                  <Image size={13} weight="bold" />
                  <span>4:5</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAspect('9:16')}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                    aspect === '9:16'
                      ? 'bg-[#FFB020] text-[#05070B]'
                      : 'text-[#A6B4C8] hover:text-white'
                  }`}
                >
                  <DeviceMobile size={13} weight="bold" />
                  <span>9:16 Story</span>
                </button>
              </div>

              {generating ? (
                <div
                  className={`flex w-full items-center justify-center rounded-2xl border border-white/10 bg-[#05070B] text-xs text-[#A6B4C8] ${
                    aspect === '9:16' ? 'aspect-[9/16] max-w-[235px]' : 'aspect-[4/5] max-w-[300px]'
                  }`}
                >
                  {copy.renderingLabel}
                </div>
              ) : posterDataUrl ? (
                <img
                  src={posterDataUrl}
                  alt={`${bladerName} ${mode}`}
                  className={`rounded-2xl border border-white/12 shadow-[0_20px_50px_rgba(0,0,0,0.65)] ${
                    aspect === '9:16' ? 'w-full max-w-[240px]' : 'w-full max-w-[305px]'
                  }`}
                />
              ) : null}

              <div className="mt-2 font-mono-num text-[10px] text-[#6E7E94]">
                {aspect === '9:16' ? copy.aspect916Label : copy.aspect45Label}
              </div>
            </div>

            {/* Right: Telemetry Preview + Viral Share Controls */}
            <div className="flex flex-col justify-between space-y-4 md:col-span-7">
              <div className="space-y-3">
                {/* Summary Pills */}
                {(placementLabel || recordLabel || pointDiffLabel) && (
                  <div className="grid grid-cols-3 gap-2">
                    {placementLabel && (
                      <div className="rounded-2xl border border-[#FFB020]/35 bg-[#FFB020]/10 p-3">
                        <div className="text-[10px] font-semibold text-[#A6B4C8]">
                          {copy.posterCardPlacementLabel}
                        </div>
                        <div className="mt-1 truncate font-mono-num text-sm font-extrabold text-[#FFB020]">
                          {placementLabel}
                        </div>
                      </div>
                    )}
                    {recordLabel && (
                      <div className="rounded-2xl border border-[#10B981]/35 bg-[#10B981]/10 p-3">
                        <div className="text-[10px] font-semibold text-[#A6B4C8]">
                          {copy.posterCardRecordLabel}
                        </div>
                        <div className="mt-1 truncate font-mono-num text-sm font-extrabold text-[#10B981]">
                          {recordLabel}
                        </div>
                      </div>
                    )}
                    {pointDiffLabel && (
                      <div className="rounded-2xl border border-[#00D4FF]/35 bg-[#00D4FF]/10 p-3">
                        <div className="text-[10px] font-semibold text-[#A6B4C8]">
                          {copy.posterCardPointDiffLabel}
                        </div>
                        <div className="mt-1 truncate font-mono-num text-sm font-extrabold text-[#00D4FF]">
                          {pointDiffLabel}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 3on3 Loadout Preview */}
                {deckLines && deckLines.length > 0 && (
                  <div className="rounded-2xl border border-white/10 bg-[#05070B] p-3.5">
                    <div className="mb-2 flex items-center gap-1.5 font-mono-num text-[11px] font-bold text-[#A6B4C8]">
                      <Sparkle size={13} weight="fill" className="text-[#FFB020]" />
                      <span>{copy.posterCardDeckHeading}</span>
                    </div>
                    <div className="space-y-1.5">
                      {deckLines.slice(0, 3).map((line, idx) => (
                        <div
                          key={`${line}-${idx}`}
                          className="flex items-center gap-2 rounded-xl border border-white/8 bg-[#111722] px-3 py-1.5 text-xs"
                        >
                          <span className="font-mono-num font-bold text-[#00D4FF]">#{idx + 1}</span>
                          <span className="truncate font-semibold text-[#F4F7FA]">{line}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Primary Native Image Share CTA */}
                <button
                  type="button"
                  disabled={generating || !posterDataUrl}
                  onClick={() => void handleNativeShare()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#00D4FF] px-5 py-3 text-sm font-extrabold text-[#05070B] transition hover:bg-[#3CE0FF] active:scale-[0.98] disabled:opacity-50"
                >
                  <ShareNetwork size={18} weight="bold" />
                  <span>{copy.nativeShareImageLabel}</span>
                </button>

                {/* One-Click APAC Channel Row */}
                <div className="grid grid-cols-3 gap-2">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#10B981]/45 bg-[#10B981]/12 px-3 py-2 text-xs font-bold text-[#10B981] transition hover:bg-[#10B981]/22"
                  >
                    <ChatCircle size={15} weight="fill" />
                    <span>{copy.whatsappLabel}</span>
                  </a>
                  <a
                    href={lineUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleLineClick}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#22C55E]/45 bg-[#22C55E]/12 px-3 py-2 text-xs font-bold text-[#4ADE80] transition hover:bg-[#22C55E]/22"
                  >
                    <PaperPlaneTilt size={15} weight="fill" />
                    <span>{copy.lineLabel}</span>
                  </a>
                  <a
                    href={xShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/18 bg-[#0B0F17] px-3 py-2 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                  >
                    <ShareNetwork size={14} weight="bold" />
                    <span>{copy.xLabel}</span>
                  </a>
                </div>

                {/* Copy / Download Row */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    disabled={!posterDataUrl}
                    onClick={() => posterDataUrl && downloadDataUrlPng(posterDataUrl, filename)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FFB020] px-4 py-2.5 text-xs font-extrabold text-[#05070B] transition hover:bg-[#FFC24D] disabled:opacity-50"
                  >
                    <DownloadSimple size={15} weight="bold" />
                    <span>{copy.downloadPngLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyToClipboard(groupCopyText, 'text')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/14 bg-[#0B0F17] px-3.5 py-2.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                  >
                    {copiedMode === 'text' ? (
                      <>
                        <Check size={14} weight="bold" className="text-[#10B981]" />
                        <span className="text-[#10B981]">{copy.copiedTextLabel}</span>
                      </>
                    ) : (
                      <>
                        <Copy size={14} weight="bold" />
                        <span>{copy.copyTextLabel}</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyToClipboard(directCopyUrl, 'link')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/12 bg-[#05070B] px-3.5 py-2.5 text-xs font-semibold text-[#A6B4C8] transition hover:border-white/25 hover:text-white"
                  >
                    {copiedMode === 'link' ? (
                      <>
                        <Check size={14} weight="bold" className="text-[#10B981]" />
                        <span className="text-[#10B981]">{copy.copiedLinkLabel}</span>
                      </>
                    ) : (
                      <>
                        <Copy size={14} weight="bold" />
                        <span>{copy.copyLinkLabel}</span>
                      </>
                    )}
                  </button>
                </div>

                {shareFeedback && (
                  <div className="rounded-xl border border-[#00D4FF]/40 bg-[#00D4FF]/10 px-3 py-2 text-xs text-[#00D4FF]">
                    {shareFeedback}
                  </div>
                )}
              </div>

              <div className="truncate border-t border-white/8 pt-3 font-mono-num text-[11px] text-[#6E7E94]">
                {directCopyUrl}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
