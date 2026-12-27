import { useEffect, useMemo, useState } from 'react';
import {
  ChartBar,
  ChatCircle,
  Check,
  Copy,
  DeviceMobile,
  DownloadSimple,
  Image,
  Medal,
  PaperPlaneTilt,
  QrCode,
  ShareNetwork,
  Sparkle,
  Trophy,
  X,
} from '@phosphor-icons/react';
import { api } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';
import { useI18n } from '../lib/i18n.tsx';
import { buildMetaReportPosterInput } from '../lib/metaPosterHelper.ts';
import { makeZhText } from '../lib/zhText.ts';
import {
  downloadDataUrlPng,
  generateMetaReportPoster,
  generateTournamentResultPoster,
  type MetaReportPosterInput,
  type PosterAspect,
  type TournamentResultPosterInput,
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

export interface ResultPosterSheetProps {
  open: boolean;
  posterInput?: TournamentResultPosterInput | null;
  metaPosterInput?: MetaReportPosterInput | null;
  initialStyle?: 'result' | 'meta';
  tournamentId?: string;
  locale?: ShareLocale;
  onClose: () => void;
}

export function ResultPosterSheet({
  open,
  posterInput = null,
  metaPosterInput = null,
  initialStyle,
  tournamentId,
  locale,
  onClose,
}: ResultPosterSheetProps) {
  const { user } = useAuth();
  const { locale: i18nLocale } = useI18n();
  const activeLocale: ShareLocale = resolveActiveLocale(
    locale ?? posterInput?.locale ?? metaPosterInput?.locale ?? i18nLocale,
  );
  const copy = LOCALE_SHARE_CONFIG[activeLocale];
  const zh = makeZhText(activeLocale);
  const tab45Label =
    activeLocale === 'zh-CN'
      ? '4:5 群聊海报'
      : activeLocale === 'en'
        ? '4:5 Feed Poster'
        : activeLocale === 'ja'
          ? '4:5 投稿ポスター'
          : activeLocale === 'th'
            ? '4:5 โปสเตอร์กลุ่ม'
            : '4:5 群聊海報';
  const tab916Label =
    activeLocale === 'zh-CN'
      ? '9:16 竖屏动态'
      : activeLocale === 'en'
        ? '9:16 Story'
        : activeLocale === 'ja'
          ? '9:16 ストーリーズ'
          : activeLocale === 'th'
            ? '9:16 สตอรี่'
            : '9:16 限時動態';

  const [posterStyle, setPosterStyle] = useState<'result' | 'meta'>(
    initialStyle ?? (posterInput ? 'result' : 'meta'),
  );
  const [lazyMetaInput, setLazyMetaInput] = useState<MetaReportPosterInput | null>(null);
  const [loadingLazyMeta, setLoadingLazyMeta] = useState(false);

  const [previewMode, setPreviewMode] = useState<'4:5' | '9:16' | 'qr'>('4:5');
  const [posterDataUrl, setPosterDataUrl] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [pngFile, setPngFile] = useState<File | null>(null);
  const [generating, setGenerating] = useState(false);
  const [copiedMode, setCopiedMode] = useState<'summary' | 'link' | null>(null);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialStyle) {
      setPosterStyle(initialStyle);
    } else if (!posterInput && metaPosterInput) {
      setPosterStyle('meta');
    } else if (posterInput && !metaPosterInput) {
      setPosterStyle('result');
    }
  }, [open, initialStyle, posterInput, metaPosterInput]);

  // Lazily fetch /api/meta when opened from TournamentView so the 1-tap Meta Photo Poster works automatically
  useEffect(() => {
    if (!open || metaPosterInput || !tournamentId || !posterInput) {
      setLazyMetaInput(null);
      return;
    }
    let active = true;
    setLoadingLazyMeta(true);
    void api
      .getMeta({ tournamentId, segment: 'ALL' })
      .then((res) => {
        if (!active) return;
        const built = buildMetaReportPosterInput({
          meta: res,
          segment: 'ALL',
          title: posterInput.tournamentName,
          subtitle: `${posterInput.city}${posterInput.venueAddress ? ` · ${posterInput.venueAddress}` : ''} ｜ ${posterInput.formatLabel}`,
          scopeBadge: zh('賽事環境實拍報告', 'EVENT META REPORT'),
          shareUrl: posterInput.shareUrl,
          joinCode: posterInput.joinCode,
          locale: i18nLocale,
        });
        setLazyMetaInput(built);
      })
      .catch(() => {
        if (active) setLazyMetaInput(null);
      })
      .finally(() => {
        if (active) setLoadingLazyMeta(false);
      });
    return () => {
      active = false;
    };
  }, [open, metaPosterInput, tournamentId, posterInput, i18nLocale]);

  const effectiveMetaInput = metaPosterInput ?? lazyMetaInput;
  const effectiveStyle: 'result' | 'meta' =
    posterStyle === 'meta' && effectiveMetaInput
      ? 'meta'
      : posterInput
        ? 'result'
        : 'meta';
  const canSwitchStyle = Boolean(posterInput && (effectiveMetaInput || loadingLazyMeta || tournamentId));

  const activeTitle =
    effectiveStyle === 'meta'
      ? effectiveMetaInput?.title ?? posterInput?.tournamentName ?? 'BX Arena Meta'
      : posterInput?.tournamentName ?? effectiveMetaInput?.title ?? 'BX Arena';
  const activeShareUrl =
    effectiveStyle === 'meta'
      ? effectiveMetaInput?.shareUrl ?? posterInput?.shareUrl ?? 'https://bxarena.com/meta'
      : posterInput?.shareUrl ?? effectiveMetaInput?.shareUrl ?? 'https://bxarena.com/meta';
  const activeJoinCode =
    effectiveStyle === 'meta'
      ? effectiveMetaInput?.joinCode ?? posterInput?.joinCode
      : posterInput?.joinCode ?? effectiveMetaInput?.joinCode;

  const aspect: PosterAspect = previewMode === '9:16' ? '9:16' : '4:5';
  const refHandle = user?.handle;

  const attributedPosterUrl = useMemo(() => {
    if (!activeShareUrl) return '';
    return buildAttributedUrl(activeShareUrl, {
      refHandle,
      channel: effectiveStyle === 'meta' ? 'meta_poster' : 'result_poster',
      locale: activeLocale,
    });
  }, [activeShareUrl, refHandle, activeLocale, effectiveStyle]);

  const safeSlug = useMemo(() => {
    return (activeJoinCode || tournamentId || 'report')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-');
  }, [activeJoinCode, tournamentId]);

  const filename = `beyblade-x-${effectiveStyle === 'meta' ? 'meta' : 'report'}-${safeSlug}-${aspect === '9:16' ? '9x16' : '4x5'}.png`;

  useEffect(() => {
    if (!open) return;
    if (effectiveStyle === 'meta' && !effectiveMetaInput) return;
    if (effectiveStyle === 'result' && !posterInput) return;

    let active = true;
    setGenerating(true);
    setPngFile(null);

    const promise =
      effectiveStyle === 'meta' && effectiveMetaInput
        ? generateMetaReportPoster({
            ...effectiveMetaInput,
            shareUrl: attributedPosterUrl || effectiveMetaInput.shareUrl,
            aspect,
            locale: activeLocale,
          })
        : generateTournamentResultPoster({
            ...posterInput!,
            shareUrl: attributedPosterUrl || posterInput!.shareUrl,
            aspect,
            locale: activeLocale,
          });

    void promise
      .then(async (res) => {
        if (!active) return;
        setPosterDataUrl(res.posterDataUrl);
        setQrDataUrl(res.qrDataUrl);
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
  }, [open, effectiveStyle, effectiveMetaInput, posterInput, attributedPosterUrl, aspect, activeLocale, filename]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || (!posterInput && !effectiveMetaInput)) return null;

  const top8 = posterInput?.rankings.slice(0, 8) ?? [];
  const podiumRows = posterInput
    ? [
        {
          medal: copy.posterPodiumLabels[0],
          badge: '1ST',
          name: posterInput.championName || copy.posterPendingLabel,
          cardClass: 'border-[#FFB020]/50 bg-[#FFB020]/10',
          labelClass: 'text-[#FFB020]',
        },
        {
          medal: copy.posterPodiumLabels[1],
          badge: '2ND',
          name: posterInput.runnerUpName || copy.posterPendingLabel,
          cardClass: 'border-[#00D4FF]/45 bg-[#00D4FF]/10',
          labelClass: 'text-[#00D4FF]',
        },
        {
          medal: copy.posterPodiumLabels[2],
          badge: '3RD',
          name: posterInput.thirdPlaceName || copy.posterPendingLabel,
          cardClass: 'border-[#10B981]/45 bg-[#10B981]/10',
          labelClass: 'text-[#10B981]',
        },
        {
          medal: copy.posterPodiumLabels[3],
          badge: '4TH',
          name: posterInput.fourthPlaceName || copy.posterPendingLabel,
          cardClass: 'border-[#D97706]/45 bg-[#D97706]/10',
          labelClass: 'text-[#F59E0B]',
        },
      ]
    : [];

  const buildSummaryText = (channel: string) => {
    const url = buildAttributedUrl(activeShareUrl, {
      refHandle,
      channel,
      locale: activeLocale,
    });

    if (effectiveStyle === 'meta' && effectiveMetaInput) {
      const m = effectiveMetaInput;
      const lines = [
        `【${m.title}｜${zh('冠軍 3on3 與環境數據戰報', 'Champion 3on3 & Meta Report')}】`,
        `${m.subtitle}`,
        `${m.totalSnapshots} ${zh('份配置快照', 'decks')} · ${m.totalMatches} ${zh('場對局', 'matches')} · ${m.totalBouts} ${zh('實盤小局', 'verified bouts')}`,
      ];
      if (m.championDeckSlots && m.championDeckSlots.length > 0) {
        lines.push('', `👑 ${zh('冠軍', 'Champion')}: ${m.championName || 'TBD'}`);
        m.championDeckSlots.forEach((s) => lines.push(`  #${s.slotIndex} ${s.displayName}`));
      }
      if (m.topParts.length > 0) {
        lines.push('', `🔥 ${zh('出場率 Top 5 零件', 'Top 5 Picked Parts')}:`);
        m.topParts.slice(0, 5).forEach((p, idx) =>
          lines.push(
            `  ${idx + 1}. ${p.displayName} (${(p.usageShare * 100).toFixed(1)}% · WR ${(p.matchWinRate * 100).toFixed(0)}%)`,
          ),
        );
      }
      lines.push('', `${zh('完整環境圖表', 'Full Meta Analytics')}: ${url}`);
      return lines.join('\n');
    }

    if (!posterInput) return url;
    const venue = posterInput.venueAddress
      ? `${posterInput.city} · ${posterInput.venueAddress}`
      : posterInput.city;

    if (activeLocale === 'en') {
      return [
        `[${posterInput.tournamentName} | Battle Report]`,
        `Venue: ${venue}`,
        `Format: ${posterInput.formatLabel} (${posterInput.playerCount} bladers · ${posterInput.totalMatches} matches | ${posterInput.statusLabel})`,
        `1ST: ${posterInput.championName || 'TBD'}`,
        `2ND: ${posterInput.runnerUpName || 'TBD'}`,
        `3RD: ${posterInput.thirdPlaceName || 'TBD'}`,
        ...(posterInput.fourthPlaceName ? [`4TH: ${posterInput.fourthPlaceName}`] : []),
        '',
        'Top 8 Standings:',
        ...top8.map((r) => `• ${r.rankLabel} ${r.playerName} (${r.stageLabel} | ${r.recordLabel})`),
        '',
        `Full bracket & ledger: ${url}`,
      ].join('\n');
    }

    if (activeLocale === 'ja') {
      return [
        `【${posterInput.tournamentName}｜大会リザルト】`,
        `会場：${venue}`,
        `形式：${posterInput.formatLabel}（参加 ${posterInput.playerCount} 名 · 全 ${posterInput.totalMatches} 試合｜${posterInput.statusLabel}）`,
        `優勝：${posterInput.championName || '未定'}`,
        `準優勝：${posterInput.runnerUpName || '未定'}`,
        `第3位：${posterInput.thirdPlaceName || '未定'}`,
        ...(posterInput.fourthPlaceName ? [`第4位：${posterInput.fourthPlaceName}`] : []),
        '',
        '最終トップ8：',
        ...top8.map((r) => `・${r.rankLabel} ${r.playerName}（${r.stageLabel}｜${r.recordLabel}）`),
        '',
        `全トーナメント表＆戦績：${url}`,
      ].join('\n');
    }

    if (activeLocale === 'th') {
      return [
        `[${posterInput.tournamentName} | สรุปผลการแข่งขัน]`,
        `สถานที่: ${venue}`,
        `รูปแบบ: ${posterInput.formatLabel} (${posterInput.playerCount} คน · ${posterInput.totalMatches} แมตช์ | ${posterInput.statusLabel})`,
        `แชมป์: ${posterInput.championName || 'รอผล'}`,
        `รองอันดับ 1: ${posterInput.runnerUpName || 'รอผล'}`,
        `อันดับ 3: ${posterInput.thirdPlaceName || 'รอผล'}`,
        ...(posterInput.fourthPlaceName ? [`อันดับ 4: ${posterInput.fourthPlaceName}`] : []),
        '',
        'อันดับท็อป 8:',
        ...top8.map((r) => `• ${r.rankLabel} ${r.playerName} (${r.stageLabel} | ${r.recordLabel})`),
        '',
        `ดูสายแข่งและประวัติเต็ม: ${url}`,
      ].join('\n');
    }

    if (activeLocale === 'zh-CN') {
      return [
        `【${posterInput.tournamentName}｜赛事战报】`,
        `地点：${venue}`,
        `赛制：${posterInput.formatLabel}（共 ${posterInput.playerCount} 位陀螺手 · ${posterInput.totalMatches} 场对局｜${posterInput.statusLabel}）`,
        `冠军：${posterInput.championName || '待决出'}`,
        `亚军：${posterInput.runnerUpName || '待决出'}`,
        `季军：${posterInput.thirdPlaceName || '待决出'}`,
        ...(posterInput.fourthPlaceName ? [`殿军：${posterInput.fourthPlaceName}`] : []),
        '',
        '前八名最终战绩：',
        ...top8.map((r) => `・${r.rankLabel} ${r.playerName}（${r.stageLabel}｜${r.recordLabel}）`),
        '',
        `完整淘汰树与对局记录：${url}`,
      ].join('\n');
    }

    return [
      `【${posterInput.tournamentName}｜賽事戰報】`,
      `地點：${venue}`,
      `賽制：${posterInput.formatLabel}（共 ${posterInput.playerCount} 位陀螺手 · ${posterInput.totalMatches} 場對局｜${posterInput.statusLabel}）`,
      `冠軍：${posterInput.championName || '待決出'}`,
      `亞軍：${posterInput.runnerUpName || '待決出'}`,
      `季軍：${posterInput.thirdPlaceName || '待決出'}`,
      ...(posterInput.fourthPlaceName ? [`殿軍：${posterInput.fourthPlaceName}`] : []),
      '',
      '前八名最終戰績：',
      ...top8.map((r) => `・${r.rankLabel} ${r.playerName}（${r.stageLabel}｜${r.recordLabel}）`),
      '',
      `完整淘汰樹與對戰紀錄：${url}`,
    ].join('\n');
  };

  const shareSummaryText = buildSummaryText('group_copy');
  const directCopyUrl = buildAttributedUrl(activeShareUrl, {
    refHandle,
    channel: 'copy_link',
    locale: activeLocale,
  });
  const whatsappUrl = buildWhatsAppShareUrl(buildSummaryText('whatsapp'));
  const lineText = buildSummaryText('line');
  const lineUrl = buildLineShareUrl(lineText);
  const xShareUrl = buildXShareUrl({
    text:
      effectiveStyle === 'meta' && effectiveMetaInput
        ? `${effectiveMetaInput.title} · Meta Report (${effectiveMetaInput.totalMatches} matches)`
        : `${activeTitle} · 1ST ${posterInput?.championName || 'TBD'} / 2ND ${posterInput?.runnerUpName || 'TBD'} / 3RD ${posterInput?.thirdPlaceName || 'TBD'}`,
    url: buildAttributedUrl(activeShareUrl, {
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

  const copyToClipboard = async (text: string, mode: 'summary' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMode(mode);
      window.setTimeout(() => setCopiedMode(null), 2400);
    } catch {
      // Clipboard unavailable in restricted browser context
    }
  };

  const handleNativeShare = async () => {
    const result = await shareNativePosterFile({
      pngFile,
      title: `${activeTitle} · ${effectiveStyle === 'meta' ? 'Meta Report' : copy.posterResultHeader}`,
      text: buildSummaryText('native_share'),
      url: buildAttributedUrl(activeShareUrl, {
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
      await copyToClipboard(shareSummaryText, 'summary');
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
      aria-label={zh('賽事戰報與環境海報', 'Tournament Result & Meta Poster')}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bezel-outer my-auto w-full max-w-4xl">
        <div className="bezel-inner p-5 sm:p-7">
          <div className="flex items-start justify-between gap-3 border-b border-white/8 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FFB020]/40 bg-[#FFB020]/12 px-2.5 py-0.5 text-[11px] font-bold text-[#FFB020]">
                  {effectiveStyle === 'meta' ? (
                    <Sparkle size={14} weight="fill" />
                  ) : (
                    <Trophy size={14} weight="fill" />
                  )}
                  <span>
                    {effectiveStyle === 'meta'
                      ? zh('冠軍 3on3 ＋ 環境實拍海報', 'Champion 3on3 + Meta Photo Poster')
                      : copy.resultBadge}
                  </span>
                </div>

                {canSwitchStyle && (
                  <div className="inline-flex rounded-full border border-white/12 bg-[#05070B] p-0.5">
                    <button
                      type="button"
                      onClick={() => setPosterStyle('result')}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold transition ${
                        effectiveStyle === 'result'
                          ? 'bg-[#FFB020] text-[#05070B]'
                          : 'text-[#A6B4C8] hover:text-white'
                      }`}
                    >
                      <Trophy size={12} weight="bold" />
                      <span>{zh('名次戰報', 'Podium')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!effectiveMetaInput && loadingLazyMeta}
                      onClick={() => setPosterStyle('meta')}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold transition disabled:opacity-50 ${
                        effectiveStyle === 'meta'
                          ? 'bg-[#00D4FF] text-[#05070B]'
                          : 'text-[#A6B4C8] hover:text-white'
                      }`}
                    >
                      <ChartBar size={12} weight="bold" />
                      <span>
                        {loadingLazyMeta
                          ? zh('載入環境中…', 'Loading Meta…')
                          : zh('冠軍 3on3 ＋ 環境實拍', '3on3 + Meta Photo')}
                      </span>
                    </button>
                  </div>
                )}
              </div>
              <h2 className="font-display mt-2 text-lg font-bold text-[#F4F7FA] sm:text-xl">
                {activeTitle}
              </h2>
              <p className="mt-0.5 text-xs text-[#A6B4C8]">
                {effectiveStyle === 'meta'
                  ? zh(
                      '自動合成實拍零件圖與出場率統計，一鍵保存發社群／WhatsApp／IG 動態',
                      'Auto-rendered with real photographed part images & pick-rate telemetry for group sharing',
                    )
                  : copy.posterResultFooterTitle}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={zh('關閉戰報海報視窗', 'Close result poster modal')}
              className="rounded-full border border-white/10 bg-[#0B0F17] p-2 text-[#A6B4C8] transition hover:text-white"
            >
              <X size={16} />
            </button>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-12">
            {/* Left: 4:5 / 9:16 Canvas Poster Preview */}
            <div className="flex flex-col items-center md:col-span-5">
              <div className="mb-3 inline-flex flex-wrap justify-center gap-1 rounded-full border border-white/10 bg-[#05070B] p-1">
                <button
                  type="button"
                  onClick={() => setPreviewMode('4:5')}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                    previewMode === '4:5'
                      ? 'bg-[#FFB020] text-[#05070B]'
                      : 'text-[#A6B4C8] hover:text-white'
                  }`}
                >
                  <Image size={13} weight="bold" />
                  <span>{tab45Label}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('9:16')}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                    previewMode === '9:16'
                      ? 'bg-[#FFB020] text-[#05070B]'
                      : 'text-[#A6B4C8] hover:text-white'
                  }`}
                >
                  <DeviceMobile size={13} weight="bold" />
                  <span>{tab916Label}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('qr')}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                    previewMode === 'qr'
                      ? 'bg-[#FFB020] text-[#05070B]'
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
                  alt={`${activeTitle} ${effectiveStyle === 'meta' ? zh('環境實拍海報', 'Meta Photo Poster') : zh('戰報海報', 'Result Poster')}`}
                  data-testid={effectiveStyle === 'meta' ? 'meta-poster-img' : 'result-poster-img'}
                  className={`rounded-2xl border border-white/12 shadow-[0_20px_50px_rgba(0,0,0,0.65)] ${
                    previewMode === '9:16' ? 'w-full max-w-[240px]' : 'w-full max-w-[310px]'
                  }`}
                />
              ) : (
                <div className="flex flex-col items-center rounded-3xl bg-white p-6 shadow-[0_20px_50px_rgba(0,0,0,0.5)]">
                  {qrDataUrl && (
                    <img
                      src={qrDataUrl}
                      alt={`${zh('賽事戰報二維碼', 'Result QR')} ${activeTitle}`}
                      className="h-52 w-52"
                    />
                  )}
                  <div className="mt-3 flex items-center gap-1.5 text-xs font-bold text-[#05070B]">
                    <QrCode size={15} weight="bold" />
                    <span>{copy.posterResultFooterTitle}</span>
                  </div>
                  {activeJoinCode && (
                    <div className="mt-1 font-mono-num text-sm font-bold tracking-wider text-slate-700">
                      {activeJoinCode}
                    </div>
                  )}
                </div>
              )}

              {previewMode !== 'qr' && (
                <div className="mt-2 font-mono-num text-[10px] text-[#6E7E94]">
                  {aspect === '9:16' ? copy.aspect916Label : copy.aspect45Label}
                </div>
              )}
            </div>

            {/* Right: Podium OR Meta Photo Breakdown & Viral Export Controls */}
            <div className="flex flex-col justify-between space-y-4 md:col-span-7">
              {effectiveStyle === 'meta' && effectiveMetaInput ? (
                <div className="space-y-4">
                  {/* Champion 3on3 Photo Summary or Top 3 Combos */}
                  {effectiveMetaInput.championDeckSlots &&
                  effectiveMetaInput.championDeckSlots.length > 0 ? (
                    <div className="rounded-2xl border border-[#FFB020]/35 bg-[#FFB020]/8 p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 font-bold text-[#FFB020]">
                          <Trophy size={15} weight="fill" />
                          <span>
                            {zh('冠軍 3on3 實拍配置', 'Champion 3on3')} ·{' '}
                            {effectiveMetaInput.championName || 'TBD'}
                          </span>
                        </span>
                        <span className="font-mono-num text-[10px] text-[#A6B4C8]">
                          {effectiveMetaInput.totalSnapshots} {zh('份配置', 'decks')}
                        </span>
                      </div>
                      <div className="space-y-2">
                        {effectiveMetaInput.championDeckSlots.map((slot) => (
                          <div
                            key={slot.slotIndex}
                            className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#05070B]/90 px-3 py-2"
                          >
                            <span className="rounded-lg bg-[#FFB020]/15 px-2 py-0.5 font-mono-num text-[11px] font-black text-[#FFB020]">
                              #{slot.slotIndex}
                            </span>
                            <div className="flex shrink-0 items-center gap-1">
                              {slot.imageUrls.slice(0, 4).map((u, i) => (
                                <img
                                  key={`${u}-${i}`}
                                  src={u}
                                  alt=""
                                  className="h-8 w-8 rounded-lg border border-white/10 bg-[#0B0F17] object-contain p-0.5"
                                />
                              ))}
                            </div>
                            <span className="min-w-0 truncate text-xs font-bold text-[#F4F7FA]">
                              {slot.displayName}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {/* Top-5 Pick-Rate Parts Preview */}
                  <div className="rounded-2xl border border-white/10 bg-[#05070B] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#00D4FF]">
                        <ChartBar size={14} weight="bold" />
                        <span>{zh('出場率 TOP 5 零件實拍榜', 'Top 5 Pick-Rate Parts')}</span>
                      </span>
                      <span className="font-mono-num text-[10px] text-[#8B97A8]">
                        {effectiveMetaInput.totalMatches} matches · {effectiveMetaInput.totalBouts} bouts
                      </span>
                    </div>
                    {effectiveMetaInput.topParts.length === 0 ? (
                      <div className="py-4 text-center text-xs text-[#6E7E94]">
                        {zh('尚無足夠公開賽事數據', 'No public tournament part stats yet')}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {effectiveMetaInput.topParts.slice(0, 5).map((p, idx) => (
                          <div
                            key={p.canonicalMoldId}
                            className="flex items-center gap-2.5 rounded-xl border border-white/8 bg-[#0B0F17] px-2.5 py-2"
                          >
                            <span className="w-5 shrink-0 font-mono-num text-[11px] font-bold text-[#FFB020]">
                              #{idx + 1}
                            </span>
                            {p.imageUrl ? (
                              <img
                                src={p.imageUrl}
                                alt={p.displayName}
                                className="h-9 w-9 shrink-0 rounded-lg border border-white/10 bg-[#05070B] object-contain p-0.5"
                              />
                            ) : null}
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-bold text-[#F4F7FA]">
                                {p.displayName}
                              </div>
                              <div className="font-mono-num text-[10px] text-[#8B97A8]">
                                <span className="font-bold text-[#00D4FF]">
                                  {(p.usageShare * 100).toFixed(1)}%
                                </span>{' '}
                                · WR {(p.matchWinRate * 100).toFixed(0)}% · ×{p.usageCount}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Podium 4-Card Grid */}
                  <div>
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold text-[#F4F7FA]">
                        <Medal size={15} weight="fill" className="text-[#FFB020]" />
                        <span>{zh('前四名榮譽榜 (TOP 4)', 'Top 4 Podium')}</span>
                      </span>
                      <span className="font-mono-num text-[11px] text-[#8B97A8]">
                        {posterInput?.playerCount ?? 0} · {posterInput?.totalMatches ?? 0} matches
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {podiumRows.map((item) => (
                        <div
                          key={item.badge}
                          className={`rounded-2xl border px-3.5 py-2.5 ${item.cardClass}`}
                        >
                          <div className={`flex items-center justify-between text-[11px] font-bold ${item.labelClass}`}>
                            <span className="truncate">{item.medal}</span>
                            <span className="font-mono-num">{item.badge}</span>
                          </div>
                          <div className="mt-1 truncate text-sm font-bold text-[#F4F7FA]">
                            {item.name}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Top 8 Unified Rankings Preview */}
                  <div className="rounded-2xl border border-white/10 bg-[#05070B] p-3.5">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="font-bold text-[#F4F7FA]">TOP 8</span>
                      <span className="rounded-full border border-[#FFB020]/35 bg-[#FFB020]/10 px-2 py-0.5 text-[10px] font-bold text-[#FFB020]">
                        {posterInput?.statusLabel ?? ''}
                      </span>
                    </div>
                    {top8.length === 0 ? (
                      <div className="py-4 text-center text-xs text-[#6E7E94]">—</div>
                    ) : (
                      <div className="divide-y divide-white/6">
                        {top8.map((row, idx) => {
                          const isTopCut = row.stageTag
                            ? row.stageTag === 'TOPCUT'
                            : row.stageLabel === '淘汰賽' || row.stageLabel === '淘汰赛';
                          return (
                            <div
                              key={`${row.rankLabel}-${row.playerName}-${idx}`}
                              className="flex items-center justify-between gap-2 py-1.5 text-xs"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <span
                                  className={`min-w-[58px] shrink-0 whitespace-nowrap font-mono-num font-bold ${
                                    idx === 0
                                      ? 'text-[#FFB020]'
                                      : idx <= 2
                                        ? 'text-[#00D4FF]'
                                        : idx === 3
                                          ? 'text-[#F59E0B]'
                                          : 'text-[#8B97A8]'
                                  }`}
                                >
                                  {row.rankLabel}
                                </span>
                                <span className="truncate font-semibold text-[#F4F7FA]">
                                  {row.playerName}
                                </span>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    isTopCut
                                      ? 'bg-[#00D4FF]/15 text-[#00D4FF]'
                                      : 'bg-white/8 text-[#CBD5E1]'
                                  }`}
                                >
                                  {row.stageLabel}
                                </span>
                                <span className="font-mono-num text-[11px] text-[#A6B4C8]">
                                  {row.recordLabel}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="space-y-2.5 border-t border-white/8 pt-4">
                <button
                  type="button"
                  disabled={generating || !posterDataUrl}
                  onClick={() => void handleNativeShare()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#00D4FF] px-4 py-2.5 text-xs font-extrabold text-[#05070B] transition hover:bg-[#3CE0FF] active:scale-[0.98] disabled:opacity-50"
                >
                  <ShareNetwork size={16} weight="bold" />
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

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <button
                    type="button"
                    disabled={!posterDataUrl}
                    onClick={() => posterDataUrl && downloadDataUrlPng(posterDataUrl, filename)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#FFB020] px-3.5 py-2.5 text-xs font-bold text-[#05070B] transition hover:bg-[#FFC24D] active:scale-[0.98] disabled:opacity-50"
                  >
                    <DownloadSimple size={15} weight="bold" />
                    <span>{copy.downloadPngLabel}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void copyToClipboard(shareSummaryText, 'summary')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/14 bg-[#0B0F17] px-3.5 py-2.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                  >
                    {copiedMode === 'summary' ? (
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
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
