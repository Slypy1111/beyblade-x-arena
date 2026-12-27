import { useEffect, useMemo, useState } from 'react';
import {
  ArrowSquareOut,
  ChatCircle,
  Check,
  Copy,
  DeviceMobile,
  DownloadSimple,
  Image,
  PaperPlaneTilt,
  QrCode,
  ShareNetwork,
  UsersThree,
  X,
} from '@phosphor-icons/react';
import { useAuth } from '../lib/auth.tsx';
import { useI18n } from '../lib/i18n.tsx';
import {
  downloadDataUrlPng,
  generateGroupInvitePoster,
  type InvitePosterInput,
  type PosterAspect,
} from '../lib/posterGenerator.ts';
import {
  LOCALE_SHARE_CONFIG,
  buildAttributedUrl,
  buildLineShareUrl,
  buildWeChatJielongCopy,
  buildWhatsAppShareUrl,
  buildXShareUrl,
  dataUrlToPngFile,
  isLikelyDesktopBrowser,
  resolveActiveLocale,
  shareNativePosterFile,
  type ShareLocale,
} from '../lib/shareChannels.ts';

export interface QrPosterSheetProps {
  open: boolean;
  posterInput: InvitePosterInput | null;
  tournamentId?: string;
  locale?: ShareLocale;
  onClose: () => void;
  onOpenTournamentControl?: (tournamentId: string) => void;
  onOpenJoinPage?: (joinCode: string) => void;
}

const QR_SHEET_UI: Record<
  ShareLocale,
  {
    dialogAria: string;
    closeAria: string;
    tab45: string;
    tab916: string;
    previewJoinBtn: (code: string) => string;
    openControlBtn: string;
  }
> = {
  'zh-HK': {
    dialogAria: '賽事群組邀請海報與二維碼',
    closeAria: '關閉海報視窗',
    tab45: '4:5 群聊海報',
    tab916: '9:16 限時動態',
    previewJoinBtn: (code) => `預覽選手報名頁 (/join/${code})`,
    openControlBtn: '前往組織者檢錄與賽事控制台',
  },
  'zh-TW': {
    dialogAria: '賽事群組邀請海報與 QR Code',
    closeAria: '關閉海報視窗',
    tab45: '4:5 群組海報',
    tab916: '9:16 限時動態',
    previewJoinBtn: (code) => `預覽選手報名頁 (/join/${code})`,
    openControlBtn: '前往主辦方報到與賽事控制台',
  },
  'zh-CN': {
    dialogAria: '赛事群聊邀请海报与二维码',
    closeAria: '关闭海报窗口',
    tab45: '4:5 群聊海报',
    tab916: '9:16 竖屏动态',
    previewJoinBtn: (code) => `预览选手报名页 (/join/${code})`,
    openControlBtn: '前往组织者检录与赛事控制台',
  },
  en: {
    dialogAria: 'Tournament Invite Poster & QR',
    closeAria: 'Close poster modal',
    tab45: '4:5 Feed Poster',
    tab916: '9:16 Story',
    previewJoinBtn: (code) => `Preview Player Join Page (/join/${code})`,
    openControlBtn: 'Open Organizer Check-In & Control Panel',
  },
  ja: {
    dialogAria: '大会招待ポスター＆QRコード',
    closeAria: 'ポスターを閉じる',
    tab45: '4:5 投稿ポスター',
    tab916: '9:16 ストーリーズ',
    previewJoinBtn: (code) => `エントリー画面を確認 (/join/${code})`,
    openControlBtn: '主催者チェックイン・大会管理画面へ',
  },
  th: {
    dialogAria: 'โปสเตอร์เชิญแข่งและคิวอาร์โค้ด',
    closeAria: 'ปิดหน้าต่างโปสเตอร์',
    tab45: '4:5 โปสเตอร์กลุ่ม',
    tab916: '9:16 สตอรี่',
    previewJoinBtn: (code) => `ดูหน้าลงทะเบียนผู้เล่น (/join/${code})`,
    openControlBtn: 'ไปที่หน้าเช็กอินและควบคุมการแข่งขัน',
  },
};

export function QrPosterSheet({
  open,
  posterInput,
  tournamentId,
  locale,
  onClose,
  onOpenTournamentControl,
  onOpenJoinPage,
}: QrPosterSheetProps) {
  const { user } = useAuth();
  const { locale: i18nLocale } = useI18n();
  const activeLocale: ShareLocale = resolveActiveLocale(locale ?? posterInput?.locale ?? i18nLocale);
  const copy = LOCALE_SHARE_CONFIG[activeLocale];
  const ui = QR_SHEET_UI[activeLocale];

  const [previewMode, setPreviewMode] = useState<'4:5' | '9:16' | 'qr'>('4:5');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [posterDataUrl, setPosterDataUrl] = useState<string>('');
  const [pngFile, setPngFile] = useState<File | null>(null);
  const [generating, setGenerating] = useState(false);
  const [copiedMode, setCopiedMode] = useState<'link' | 'text' | 'jielong' | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const aspect: PosterAspect = previewMode === '9:16' ? '9:16' : '4:5';
  const refHandle = user?.handle;

  const attributedPosterUrl = useMemo(() => {
    if (!posterInput) return '';
    return buildAttributedUrl(posterInput.joinUrl, {
      refHandle,
      channel: 'poster_qr',
      locale: activeLocale,
    });
  }, [posterInput, refHandle, activeLocale]);

  const filename = posterInput
    ? `beyblade-x-${posterInput.joinCode.toLowerCase()}-${aspect === '9:16' ? '9x16' : '4x5'}.png`
    : 'beyblade-x-invite.png';

  useEffect(() => {
    if (!open || !posterInput) return;
    let active = true;
    setGenerating(true);
    setPngFile(null);

    void generateGroupInvitePoster({
      ...posterInput,
      joinUrl: attributedPosterUrl || posterInput.joinUrl,
      aspect,
      locale: activeLocale,
    })
      .then(async (res) => {
        if (!active) return;
        setQrDataUrl(res.qrDataUrl);
        setPosterDataUrl(res.posterDataUrl);
        try {
          const file = await dataUrlToPngFile(res.posterDataUrl, filename);
          if (active) setPngFile(file);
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
  }, [open, posterInput, attributedPosterUrl, aspect, activeLocale, filename]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || !posterInput) return null;

  const buildChannelCopy = (channel: string) => {
    const attributedUrl = buildAttributedUrl(posterInput.joinUrl, {
      refHandle,
      channel,
      locale: activeLocale,
    });
    const venue = posterInput.venueAddress
      ? `${posterInput.city} · ${posterInput.venueAddress}`
      : posterInput.city;
    if (activeLocale === 'en') {
      return `[${posterInput.tournamentName}] Open for Entry!\nVenue: ${venue}\nFormat: ${posterInput.entryStageLabel} · ${posterInput.formatLabel} (Cap ${posterInput.seatCap} / ${posterInput.stadiumCount} stadiums)\nJoin Code: ${posterInput.joinCode}\nRegister online now: ${attributedUrl}`;
    }
    if (activeLocale === 'ja') {
      return `【${posterInput.tournamentName}】エントリー受付中！\n会場：${venue}\n形式：${posterInput.entryStageLabel} · ${posterInput.formatLabel}（定員 ${posterInput.seatCap} 名 / ${posterInput.stadiumCount} 台）\n参加コード：${posterInput.joinCode}\nアプリ不要で参加登録：${attributedUrl}`;
    }
    if (activeLocale === 'th') {
      return `[${posterInput.tournamentName}] เปิดรับสมัครแล้ว!\nสถานที่: ${venue}\nรูปแบบ: ${posterInput.entryStageLabel} · ${posterInput.formatLabel} (รับ ${posterInput.seatCap} คน / ${posterInput.stadiumCount} สนาม)\nรหัสเข้าร่วม: ${posterInput.joinCode}\nลงทะเบียนและล็อกเด็คทันที: ${attributedUrl}`;
    }
    if (activeLocale === 'zh-CN') {
      return `【${posterInput.tournamentName}】开放报名！\n场地：${venue}\n赛制：${posterInput.entryStageLabel} · ${posterInput.formatLabel}（上限 ${posterInput.seatCap} 人 / ${posterInput.stadiumCount} 盘）\n报到邀请码：${posterInput.joinCode}\n立即免下载扫码报名：${attributedUrl}`;
    }
    return `【${posterInput.tournamentName}】開放報名！\n場地：${venue}\n賽制：${posterInput.entryStageLabel} · ${posterInput.formatLabel}（上限 ${posterInput.seatCap} 人 / ${posterInput.stadiumCount} 盤）\n報到邀請碼：${posterInput.joinCode}\n立即免下載掃碼報名：${attributedUrl}`;
  };

  const directCopyUrl = buildAttributedUrl(posterInput.joinUrl, {
    refHandle,
    channel: 'copy_link',
    locale: activeLocale,
  });
  const shareText = buildChannelCopy('group_copy');
  const jielongText = buildWeChatJielongCopy({
    tournamentName: posterInput.tournamentName,
    city: posterInput.city,
    venueAddress: posterInput.venueAddress,
    formatLabel: `${posterInput.entryStageLabel} · ${posterInput.formatLabel}`,
    joinCode: posterInput.joinCode,
    joinUrl: buildAttributedUrl(posterInput.joinUrl, {
      refHandle,
      channel: 'wechat',
      locale: activeLocale,
    }),
    seatCap: posterInput.seatCap,
    locale: activeLocale,
  });
  const whatsappUrl = buildWhatsAppShareUrl(buildChannelCopy('whatsapp'));
  const lineText = buildChannelCopy('line');
  const lineUrl = buildLineShareUrl(lineText);
  const xShareUrl = buildXShareUrl({
    text: `${posterInput.tournamentName} (${posterInput.city}) · ${posterInput.joinCode}`,
    url: buildAttributedUrl(posterInput.joinUrl, {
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

  const copyToClipboard = async (text: string, mode: 'link' | 'text' | 'jielong') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMode(mode);
      window.setTimeout(() => setCopiedMode(null), 2400);
    } catch {
      // Fallback ignored
    }
  };

  const handleNativeShare = async () => {
    const result = await shareNativePosterFile({
      pngFile,
      title: posterInput.tournamentName,
      text: buildChannelCopy('native_share'),
      url: buildAttributedUrl(posterInput.joinUrl, {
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
      await copyToClipboard(shareText, 'text');
      flashFeedback(copy.unsupportedShareToast);
    }
  };

  const handleLineClick = () => {
    if (isLikelyDesktopBrowser()) {
      void navigator.clipboard?.writeText(lineText).catch(() => {});
      flashFeedback(copy.lineDesktopHint);
    }
  };

  return (
    <div
      className="safe-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={ui.dialogAria}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bezel-outer my-auto w-full max-w-4xl">
        <div className="bezel-inner p-5 sm:p-7">
          <div className="flex items-start justify-between gap-3 border-b border-white/8 pb-4">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#10B981]">
                <QrCode size={14} weight="bold" />
                <span>{copy.inviteBadge}</span>
              </div>
              <h2 className="font-display mt-2 text-lg font-bold text-[#F4F7FA] sm:text-xl">
                {posterInput.tournamentName}
              </h2>
              <p className="mt-0.5 text-xs text-[#A6B4C8]">
                {copy.posterInviteFooter}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={ui.closeAria}
              className="rounded-full border border-white/10 bg-[#0B0F17] p-2 text-[#A6B4C8] hover:text-white"
            >
              <X size={16} />
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-12">
            {/* Left: Visual Poster (4:5 / 9:16) or Pure-White QR Preview */}
            <div className="flex flex-col items-center md:col-span-6">
              <div className="mb-3 inline-flex flex-wrap justify-center gap-1 rounded-full border border-white/10 bg-[#05070B] p-1">
                <button
                  type="button"
                  onClick={() => setPreviewMode('4:5')}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                    previewMode === '4:5'
                      ? 'bg-[#00D4FF] text-[#05070B]'
                      : 'text-[#A6B4C8] hover:text-white'
                  }`}
                >
                  <Image size={13} weight="bold" />
                  <span>{ui.tab45}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('9:16')}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                    previewMode === '9:16'
                      ? 'bg-[#00D4FF] text-[#05070B]'
                      : 'text-[#A6B4C8] hover:text-white'
                  }`}
                >
                  <DeviceMobile size={13} weight="bold" />
                  <span>{ui.tab916}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('qr')}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                    previewMode === 'qr'
                      ? 'bg-[#00D4FF] text-[#05070B]'
                      : 'text-[#A6B4C8] hover:text-white'
                  }`}
                >
                  {copy.qrOnlyLabel}
                </button>
              </div>

              {generating ? (
                <div
                  className={`flex w-full items-center justify-center rounded-2xl border border-white/10 bg-[#05070B] text-xs text-[#A6B4C8] ${
                    previewMode === '9:16'
                      ? 'aspect-[9/16] max-w-[235px]'
                      : 'aspect-[4/5] max-w-[300px]'
                  }`}
                >
                  {copy.renderingLabel}
                </div>
              ) : previewMode !== 'qr' && posterDataUrl ? (
                <img
                  src={posterDataUrl}
                  alt={`${posterInput.tournamentName} ${ui.tab45}`}
                  className={`rounded-2xl border border-white/12 shadow-[0_20px_50px_rgba(0,0,0,0.65)] ${
                    previewMode === '9:16' ? 'w-full max-w-[240px]' : 'w-full max-w-[310px]'
                  }`}
                />
              ) : (
                <div className="flex flex-col items-center rounded-3xl bg-white p-6 shadow-[0_20px_50px_rgba(0,0,0,0.5)]">
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt={`${copy.qrOnlyLabel} ${posterInput.joinCode}`}
                      className="h-56 w-56"
                    />
                  )}
                  <div className="mt-3 font-mono-num text-xl font-bold tracking-wider text-[#05070B]">
                    {posterInput.joinCode}
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-slate-600">
                    ECC Q · Pure-White Quiet Zone
                  </div>
                </div>
              )}

              {previewMode !== 'qr' && (
                <div className="mt-2 font-mono-num text-[10px] text-[#6E7E94]">
                  {aspect === '9:16' ? copy.aspect916Label : copy.aspect45Label}
                </div>
              )}
            </div>

            {/* Right: Share & Organizer Actions */}
            <div className="flex flex-col justify-between space-y-4 md:col-span-6">
              <div className="space-y-3">
                <div className="rounded-2xl border border-white/10 bg-[#05070B] p-4">
                  <div className="text-[11px] font-medium text-[#6E7E94]">
                    {copy.posterInviteCodeLabel}
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="font-mono-num text-2xl font-bold tracking-wider text-[#00D4FF]">
                      {posterInput.joinCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyToClipboard(directCopyUrl, 'link')}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-[#111722] px-3 py-1.5 text-xs font-semibold text-[#F4F7FA] hover:border-[#00D4FF]/50"
                    >
                      {copiedMode === 'link' ? (
                        <>
                          <Check size={14} className="text-[#10B981]" />
                          <span className="text-[#10B981]">{copy.copiedLinkLabel}</span>
                        </>
                      ) : (
                        <>
                          <Copy size={14} />
                          <span>{copy.copyLinkLabel}</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="mt-2 truncate font-mono-num text-xs text-[#A6B4C8]">
                    {directCopyUrl}
                  </div>
                </div>

                {/* Primary Mobile Native Image Share */}
                <button
                  type="button"
                  disabled={generating || !posterDataUrl}
                  onClick={() => void handleNativeShare()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#00D4FF] px-4 py-3 text-xs font-extrabold text-[#05070B] transition hover:bg-[#3CE0FF] active:scale-[0.98] disabled:opacity-50"
                >
                  <ShareNetwork size={17} weight="bold" />
                  <span>{copy.nativeShareImageLabel}</span>
                </button>

                {/* One-Click APAC Channel Row */}
                <div className="grid grid-cols-3 gap-2">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#10B981]/45 bg-[#10B981]/12 px-2.5 py-2 text-xs font-bold text-[#10B981] transition hover:bg-[#10B981]/22"
                  >
                    <ChatCircle size={15} weight="fill" />
                    <span>{copy.whatsappLabel}</span>
                  </a>
                  <a
                    href={lineUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleLineClick}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#22C55E]/45 bg-[#22C55E]/12 px-2.5 py-2 text-xs font-bold text-[#4ADE80] transition hover:bg-[#22C55E]/22"
                  >
                    <PaperPlaneTilt size={15} weight="fill" />
                    <span>{copy.lineLabel}</span>
                  </a>
                  <a
                    href={xShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/18 bg-[#0B0F17] px-2.5 py-2 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                  >
                    <ShareNetwork size={14} weight="bold" />
                    <span>{copy.xLabel}</span>
                  </a>
                </div>

                {/* Copy Group Copy / WeChat Jielong / Download PNG */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    disabled={!posterDataUrl}
                    onClick={() => posterDataUrl && downloadDataUrlPng(posterDataUrl, filename)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#FFB020]/45 bg-[#FFB020]/14 px-3 py-2.5 text-xs font-bold text-[#FFB020] transition hover:bg-[#FFB020]/24 disabled:opacity-50"
                  >
                    <DownloadSimple size={15} weight="bold" />
                    <span>{copy.downloadPngLabel}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void copyToClipboard(shareText, 'text')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/14 bg-[#0B0F17] px-3 py-2.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                  >
                    {copiedMode === 'text' ? (
                      <>
                        <Check size={14} className="text-[#10B981]" />
                        <span className="text-[#10B981]">{copy.copiedTextLabel}</span>
                      </>
                    ) : (
                      <>
                        <Copy size={14} />
                        <span>{copy.copyTextLabel}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void copyToClipboard(jielongText, 'jielong')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/14 bg-[#0B0F17] px-3 py-2.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#10B981]/50 hover:text-[#10B981]"
                  >
                    {copiedMode === 'jielong' ? (
                      <>
                        <Check size={14} className="text-[#10B981]" />
                        <span className="text-[#10B981]">{copy.copiedJielongLabel}</span>
                      </>
                    ) : (
                      <>
                        <Copy size={14} />
                        <span>{copy.wechatJielongLabel}</span>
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

              <div className="space-y-2.5 border-t border-white/8 pt-4">
                {onOpenJoinPage && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenJoinPage(posterInput.joinCode);
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/15 bg-[#0B0F17] px-4 py-2.5 text-xs font-bold text-[#F4F7FA] transition hover:border-white/30"
                  >
                    <ArrowSquareOut size={16} />
                    <span>{ui.previewJoinBtn(posterInput.joinCode)}</span>
                  </button>
                )}

                {tournamentId && onOpenTournamentControl && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenTournamentControl(tournamentId);
                    }}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#10B981] px-5 py-3 text-sm font-bold text-[#05070B] transition hover:bg-[#34D399] active:scale-[0.98]"
                  >
                    <UsersThree size={18} weight="bold" />
                    <span>{ui.openControlBtn}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
