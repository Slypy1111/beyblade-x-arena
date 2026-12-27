import QRCode from 'qrcode';
import { isNativeCapacitor } from './runtimeConfig.ts';
import {
  LOCALE_SHARE_CONFIG,
  resolveActiveLocale,
  type ShareLocale,
} from './shareChannels.ts';

export type PosterAspect = '4:5' | '9:16';

export interface InvitePosterInput {
  tournamentName: string;
  joinCode: string;
  joinUrl: string;
  city: string;
  venueAddress?: string | null;
  startsAt?: string | null;
  entryStageLabel: string;
  formatLabel: string;
  stadiumCount: number;
  seatCap: number;
  durationLabel?: string | null;
  onSiteFeeNote?: string | null;
  checkInDeadline?: string | null;
  organizerName?: string | null;
  aspect?: PosterAspect;
  locale?: ShareLocale;
}

export interface ResultPosterRankingRow {
  rankLabel: string;
  playerName: string;
  stageLabel: string;
  stageTag?: 'TOPCUT' | 'SWISS' | 'TIMED_RANKED' | 'ROUND_ROBIN' | string;
  recordLabel: string;
}

export interface TournamentResultPosterInput {
  tournamentName: string;
  city: string;
  venueAddress?: string | null;
  formatLabel: string;
  statusLabel: string;
  playerCount: number;
  totalMatches: number;
  championName: string | null;
  runnerUpName: string | null;
  thirdPlaceName: string | null;
  fourthPlaceName?: string | null;
  rankings: ResultPosterRankingRow[];
  shareUrl: string;
  joinCode?: string;
  aspect?: PosterAspect;
  locale?: ShareLocale;
}

export interface PersonalFlexCardInput {
  mode: 'TICKET' | 'RESULT' | 'PROFILE';
  bladerName: string;
  bladerHandle?: string;
  tournamentName?: string;
  placementLabel?: string;
  recordLabel?: string;
  pointDiffLabel?: string;
  deckLines?: string[];
  shareUrl: string;
  aspect?: PosterAspect;
  locale?: ShareLocale;
}

export interface MetaPosterDeckSlot {
  slotIndex: number;
  displayName: string;
  partIds: string[];
  imageUrls: string[];
}

export interface MetaPosterPartStat {
  canonicalMoldId: string;
  displayName: string;
  categoryLabel: string;
  imageUrl: string | null;
  usageShare: number;
  matchWinRate: number;
  topCutConversionRate: number;
  usageCount: number;
  lowSample?: boolean;
}

export interface MetaPosterComboStat {
  displayName: string;
  imageUrls: string[];
  usageShare: number;
  matchWinRate: number;
  boutWinRate: number;
  totalBouts: number;
  totalMatches: number;
}

export interface MetaReportPosterInput {
  title: string;
  subtitle: string;
  scopeBadge: string;
  totalSnapshots: number;
  totalMatches: number;
  verifiedBoutMatches: number;
  scoreOnlyMatches: number;
  totalBouts: number;
  finishShares?: { SPIN: number; OVER: number; BURST: number; XTREME: number };
  championName?: string | null;
  championHandle?: string | null;
  championDeckSlots?: MetaPosterDeckSlot[];
  topParts: MetaPosterPartStat[];
  topCombos: MetaPosterComboStat[];
  shareUrl: string;
  joinCode?: string;
  aspect?: PosterAspect;
  locale?: ShareLocale;
}

function getPosterDimensions(aspect: PosterAspect): { width: number; height: number } {
  return aspect === '9:16'
    ? { width: 1080, height: 1920 }
    : { width: 1080, height: 1350 };
}

function getCanvasFontStack(
  locale: ShareLocale,
  variant: 'display' | 'body' | 'mono' = 'body',
): string {
  if (variant === 'mono') {
    return '"JetBrains Mono", "Space Grotesk", "Noto Sans Thai", "Noto Sans JP", "Noto Sans SC", "Noto Sans TC", monospace';
  }
  switch (locale) {
    case 'th':
      return '"Noto Sans Thai", "Space Grotesk", "Noto Sans TC", sans-serif';
    case 'ja':
      return '"Noto Sans JP", "Space Grotesk", "Noto Sans TC", sans-serif';
    case 'zh-CN':
      return '"Noto Sans SC", "Space Grotesk", "Noto Sans TC", sans-serif';
    case 'en':
      return variant === 'display'
        ? '"Space Grotesk", "Outfit", "Noto Sans TC", sans-serif'
        : '"Space Grotesk", "Noto Sans TC", sans-serif';
    case 'zh-HK':
    case 'zh-TW':
    default:
      return variant === 'display'
        ? '"Space Grotesk", "Outfit", "Noto Sans TC", "Noto Sans SC", sans-serif'
        : '"Noto Sans TC", "Space Grotesk", "Noto Sans SC", sans-serif';
  }
}

function getLineHeightMultiplier(locale: ShareLocale): number {
  return locale === 'th' ? 1.45 : 1.24;
}

async function waitForCanvasFonts(timeoutMs = 800): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts?.ready) {
    return;
  }
  await Promise.race([
    document.fonts.ready.then(() => undefined).catch(() => undefined),
    new Promise<void>((resolve) => {
      setTimeout(resolve, timeoutMs);
    }),
  ]);
}

function segmentString(
  text: string,
  locale: ShareLocale,
  granularity: 'word' | 'grapheme',
): string[] {
  if (!text) return [];
  const intlWithSegmenter = Intl as typeof Intl & {
    Segmenter?: new (
      locales?: string | string[],
      options?: { granularity?: 'grapheme' | 'word' | 'sentence' },
    ) => { segment: (input: string) => Iterable<{ segment: string }> };
  };
  if (typeof intlWithSegmenter.Segmenter === 'function') {
    try {
      const seg = new intlWithSegmenter.Segmenter(locale, { granularity });
      return Array.from(seg.segment(text), (part) => part.segment);
    } catch {
      // Fallback below
    }
  }
  if (granularity === 'word') {
    return text.match(/\S+|\s+/g) ?? Array.from(text);
  }
  return Array.from(text);
}

function fitWithEllipsis(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  locale: ShareLocale,
): string {
  const trimmed = text.trimEnd();
  if (ctx.measureText(`${trimmed}…`).width <= maxWidth) {
    return `${trimmed}…`;
  }
  const graphemes = segmentString(trimmed, locale, 'grapheme');
  let out = '';
  for (const g of graphemes) {
    const candidate = out + g;
    if (ctx.measureText(`${candidate}…`).width > maxWidth) {
      break;
    }
    out = candidate;
  }
  return out.length > 0 ? `${out.trimEnd()}…` : '…';
}

/**
 * Locale-aware text wrapper using `Intl.Segmenter(locale, { granularity: 'word' })`
 * with `granularity: 'grapheme'` fallback for ultra-long unspaced tokens and safe
 * grapheme-cluster ellipsis truncation (preserves English word boundaries and never
 * detaches Thai combining vowels or tone marks).
 */
export function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2,
  locale: ShareLocale = resolveActiveLocale(),
): string[] {
  const cleanText = text.trim();
  if (!cleanText || maxLines <= 0) return [];

  const paragraphs = cleanText.split(/\r?\n/);
  const lines: string[] = [];
  let overflowed = false;

  const pushLine = (line: string): boolean => {
    lines.push(line.trimEnd());
    if (lines.length >= maxLines) {
      return false;
    }
    return true;
  };

  for (let pIdx = 0; pIdx < paragraphs.length; pIdx += 1) {
    const para = paragraphs[pIdx] ?? '';
    if (!para.trim()) continue;
    const tokens = segmentString(para, locale, 'word');
    let current = '';

    for (let tIdx = 0; tIdx < tokens.length; tIdx += 1) {
      const token = tokens[tIdx] ?? '';
      if (!token) continue;
      if (current.length === 0 && /^\s+$/.test(token)) {
        continue;
      }

      const candidate = current + token;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
        continue;
      }

      // If we already have content on the current line, commit it first.
      if (current.trim().length > 0) {
        if (lines.length === maxLines - 1) {
          const rest = current + tokens.slice(tIdx).join('');
          lines.push(fitWithEllipsis(ctx, rest, maxWidth, locale));
          overflowed = true;
          break;
        }
        pushLine(current);
        current = '';
        if (/^\s+$/.test(token)) {
          continue;
        }
      }

      // Check if the single token fits cleanly on a fresh line.
      if (ctx.measureText(token).width <= maxWidth) {
        current = token;
        continue;
      }

      // Ultra-long token with no spaces: split safely by grapheme clusters!
      const graphemes = segmentString(token, locale, 'grapheme');
      let chunk = '';
      for (let gIdx = 0; gIdx < graphemes.length; gIdx += 1) {
        const g = graphemes[gIdx] ?? '';
        const testChunk = chunk + g;
        if (ctx.measureText(testChunk).width > maxWidth && chunk.length > 0) {
          if (lines.length === maxLines - 1) {
            const remainder =
              chunk + graphemes.slice(gIdx).join('') + tokens.slice(tIdx + 1).join('');
            lines.push(fitWithEllipsis(ctx, remainder, maxWidth, locale));
            overflowed = true;
            break;
          }
          pushLine(chunk);
          chunk = g;
        } else {
          chunk = testChunk;
        }
      }
      if (overflowed) break;
      current = chunk;
    }

    if (overflowed) break;

    if (current.trim().length > 0) {
      if (lines.length === maxLines - 1 && pIdx < paragraphs.length - 1) {
        lines.push(fitWithEllipsis(ctx, current, maxWidth, locale));
        overflowed = true;
        break;
      }
      if (!pushLine(current)) {
        if (pIdx < paragraphs.length - 1) overflowed = true;
        break;
      }
    }
  }

  return lines.slice(0, maxLines);
}

export async function generateWhiteBackedQrDataUrl(
  content: string,
  width = 360,
): Promise<string> {
  return QRCode.toDataURL(content, {
    errorCorrectionLevel: 'Q',
    margin: 4,
    width,
    color: {
      dark: '#05070B',
      light: '#FFFFFF',
    },
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawDiagonalArenaTexture(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  accentRgba: string,
) {
  ctx.save();
  ctx.strokeStyle = accentRgba;
  ctx.lineWidth = 1.5;
  for (let offset = -height; offset < width + height; offset += 96) {
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset + 280, height);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Generates a high-contrast 4:5 (1080×1350) or 9:16 Story (1080×1920)
 * group invite poster with a strict pure-white (#FFFFFF) QR pad and quiet zone.
 */
export async function generateGroupInvitePoster(input: InvitePosterInput): Promise<{
  qrDataUrl: string;
  posterDataUrl: string;
}> {
  const aspect: PosterAspect = input.aspect ?? '4:5';
  const locale: ShareLocale = resolveActiveLocale(input.locale);
  const copy = LOCALE_SHARE_CONFIG[locale];
  const { width, height } = getPosterDimensions(aspect);
  const isStory = aspect === '9:16';
  const displayFont = getCanvasFontStack(locale, 'display');
  const bodyFont = getCanvasFontStack(locale, 'body');
  const monoFont = getCanvasFontStack(locale, 'mono');
  const lineHeightMult = getLineHeightMultiplier(locale);

  const [qrDataUrl] = await Promise.all([
    generateWhiteBackedQrDataUrl(input.joinUrl, isStory ? 520 : 440),
    waitForCanvasFonts(),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { qrDataUrl, posterDataUrl: qrDataUrl };
  }

  // 1. Deep OLED midnight navy space background
  ctx.fillStyle = '#05070B';
  ctx.fillRect(0, 0, width, height);

  const topGlow = ctx.createRadialGradient(860, isStory ? 240 : 140, 40, 860, isStory ? 240 : 140, 680);
  topGlow.addColorStop(0, 'rgba(0, 212, 255, 0.22)');
  topGlow.addColorStop(0.55, 'rgba(29, 78, 216, 0.09)');
  topGlow.addColorStop(1, 'rgba(5, 7, 11, 0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, width, height);

  const bottomGlow = ctx.createRadialGradient(180, height - 180, 20, 180, height - 180, 560);
  bottomGlow.addColorStop(0, 'rgba(255, 176, 32, 0.14)');
  bottomGlow.addColorStop(1, 'rgba(5, 7, 11, 0)');
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, width, height);

  drawDiagonalArenaTexture(ctx, width, height, 'rgba(255, 255, 255, 0.018)');

  // 2. Outer & inner machined Double-Bezel frame (Story safe-zone aware)
  const frameTop = isStory ? 112 : 44;
  const frameBottomMargin = isStory ? 124 : 44;
  const frameH = height - frameTop - frameBottomMargin;

  drawRoundedRect(ctx, 44, frameTop, 992, frameH, 44);
  ctx.fillStyle = 'rgba(11, 15, 23, 0.94)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  drawRoundedRect(ctx, 58, frameTop + 14, 964, frameH - 28, 34);
  ctx.fillStyle = '#111722';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const innerTop = frameTop + 14;
  const innerBottom = frameTop + frameH - 14;

  // 3. Brand Header Strip
  const headerY = innerTop + 72;
  ctx.fillStyle = '#00D4FF';
  ctx.font = `700 25px ${displayFont}`;
  ctx.fillText(copy.posterInviteHeader, 102, headerY);

  // Status badge top right
  const badgeW = 264;
  const badgeX = 978 - badgeW;
  drawRoundedRect(ctx, badgeX, headerY - 34, badgeW, 48, 24);
  ctx.fillStyle = 'rgba(0, 212, 255, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 212, 255, 0.48)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#00D4FF';
  ctx.font = `700 21px ${bodyFont}`;
  ctx.textAlign = 'center';
  const statusBadgeText =
    wrapTextLines(ctx, copy.posterInviteStatus, badgeW - 28, 1, locale)[0] ??
    copy.posterInviteStatus;
  ctx.fillText(statusBadgeText, badgeX + badgeW / 2, headerY - 2);
  ctx.textAlign = 'left';

  // 4. Tournament Title
  const titleFontSize = isStory ? 56 : 50;
  ctx.fillStyle = '#F4F7FA';
  ctx.font = `800 ${titleFontSize}px ${displayFont}`;
  const titleLines = wrapTextLines(ctx, input.tournamentName, 876, isStory ? 3 : 2, locale);
  let cursorY = headerY + (isStory ? 96 : 80);
  const titleStep = Math.round(titleFontSize * lineHeightMult);
  for (const line of titleLines) {
    ctx.fillText(line, 102, cursorY);
    cursorY += titleStep;
  }

  // Venue & City
  ctx.fillStyle = '#A6B4C8';
  ctx.font = `500 ${isStory ? 28 : 26}px ${bodyFont}`;
  const venueRaw = input.venueAddress
    ? `${input.city} · ${input.venueAddress}`
    : input.city;
  const venueLines = wrapTextLines(ctx, venueRaw, 876, isStory ? 2 : 1, locale);
  cursorY += 4;
  for (const vLine of venueLines) {
    ctx.fillText(vLine, 102, cursorY);
    cursorY += Math.round((isStory ? 28 : 26) * lineHeightMult);
  }

  // 5. Key Specs 2x2 Grid Cards
  const specs = [
    {
      label: copy.posterSpecFormat,
      value: `${input.entryStageLabel} · ${input.formatLabel}`,
    },
    {
      label: copy.posterSpecCapacity,
      value:
        locale === 'en'
          ? `Cap ${input.seatCap} · ${input.stadiumCount} Stadiums`
          : locale === 'ja'
            ? `定員 ${input.seatCap} 名 · ${input.stadiumCount} 台`
            : locale === 'th'
              ? `รับ ${input.seatCap} คน · ${input.stadiumCount} สนาม`
              : `上限 ${input.seatCap} 人 · ${input.stadiumCount} 座賽道`,
    },
    {
      label: copy.posterSpecDuration,
      value:
        input.durationLabel ||
        (locale === 'en'
          ? 'Flexible on-site schedule'
          : locale === 'ja'
            ? '会場進行に準拠'
            : locale === 'th'
              ? 'จัดตารางยืดหยุ่นหน้างาน'
              : '現場彈性排賽'),
    },
    {
      label: copy.posterSpecVenueNote,
      value:
        input.onSiteFeeNote ||
        input.checkInDeadline ||
        (locale === 'en'
          ? 'Check-in opens 30 min prior'
          : locale === 'ja'
            ? '開始30分前より受付'
            : locale === 'th'
              ? 'เช็คอินก่อนแข่ง 30 นาที'
              : '開賽前 30 分鐘檢錄'),
    },
  ];

  const cardW = 424;
  const cardH = isStory ? 132 : 108;
  const gap = 28;
  const rowGap = isStory ? 24 : 18;
  const gridTop = cursorY + (isStory ? 28 : 10);

  specs.forEach((item, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 102 + col * (cardW + gap);
    const y = gridTop + row * (cardH + rowGap);

    drawRoundedRect(ctx, x, y, cardW, cardH, 22);
    ctx.fillStyle = '#0B0F17';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#6E7E94';
    ctx.font = `600 ${isStory ? 22 : 19}px ${bodyFont}`;
    ctx.fillText(item.label, x + 26, y + (isStory ? 44 : 38));

    ctx.fillStyle = '#F4F7FA';
    ctx.font = `700 ${isStory ? 26 : 23}px ${bodyFont}`;
    const valLines = wrapTextLines(ctx, item.value, cardW - 52, isStory ? 2 : 1, locale);
    valLines.forEach((vl, vIdx) => {
      ctx.fillText(
        vl,
        x + 26,
        y + (isStory ? 84 : 80) + vIdx * Math.round(25 * lineHeightMult),
      );
    });
  });

  const gridBottom = gridTop + cardH * 2 + rowGap;

  // 6. Strict Pure-White (#FFFFFF) QR Quiet-Zone Card
  const footerReserved = isStory ? 280 : 210;
  const availableQrSpace = Math.max(280, innerBottom - footerReserved - (gridBottom + 24));
  const qrCardSize = Math.min(isStory ? 536 : 436, availableQrSpace);
  const qrCardY =
    gridBottom +
    Math.max(22, Math.round((innerBottom - footerReserved - gridBottom - qrCardSize) / 2));
  const qrCardX = Math.round((width - qrCardSize) / 2);

  drawRoundedRect(ctx, qrCardX, qrCardY, qrCardSize, qrCardSize, 32);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  const qrImg = await loadImage(qrDataUrl);
  const qrPad = Math.round(qrCardSize * 0.055);
  ctx.drawImage(
    qrImg,
    qrCardX + qrPad,
    qrCardY + qrPad,
    qrCardSize - qrPad * 2,
    qrCardSize - qrPad * 2,
  );

  // 7. Crockford Join Code Pill + Attributed URL
  const codeY = qrCardY + qrCardSize + (isStory ? 62 : 44);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#A6B4C8';
  ctx.font = `600 ${isStory ? 24 : 20}px ${bodyFont}`;
  ctx.fillText(copy.posterInviteCodeLabel, width / 2, codeY);

  ctx.fillStyle = '#00D4FF';
  ctx.font = `700 ${isStory ? 60 : 50}px ${monoFont}`;
  ctx.fillText(input.joinCode, width / 2, codeY + (isStory ? 72 : 56));

  ctx.fillStyle = '#A6B4C8';
  ctx.font = `500 ${isStory ? 22 : 20}px ${monoFont}`;
  const cleanUrl = input.joinUrl.replace(/^https?:\/\//, '');
  const urlLine = wrapTextLines(ctx, cleanUrl, 860, 1, locale)[0] ?? cleanUrl;
  ctx.fillText(urlLine, width / 2, codeY + (isStory ? 116 : 92));

  // Footer helper line
  ctx.fillStyle = '#6E7E94';
  ctx.font = `500 ${isStory ? 22 : 19}px ${bodyFont}`;
  const footerLine =
    wrapTextLines(ctx, copy.posterInviteFooter, 880, 1, locale)[0] ?? copy.posterInviteFooter;
  ctx.fillText(footerLine, width / 2, innerBottom - (isStory ? 34 : 24));
  ctx.textAlign = 'left';

  const posterDataUrl = canvas.toDataURL('image/png');
  return { qrDataUrl, posterDataUrl };
}

export async function generateQrPosterDataUrl(input: InvitePosterInput): Promise<string> {
  const { posterDataUrl } = await generateGroupInvitePoster(input);
  return posterDataUrl;
}

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx < 0) return null;
    const header = dataUrl.slice(0, commaIdx);
    const payload = dataUrl.slice(commaIdx + 1);
    const mimeMatch = header.match(/data:([^;]+);base64/i);
    const mime = mimeMatch?.[1] ?? 'image/png';
    const binary = atob(payload);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

async function savePngInNativeWebView(dataUrl: string, filename: string): Promise<void> {
  const blob = dataUrlToBlob(dataUrl);
  if (blob) {
    try {
      const nav = navigator as Navigator & {
        canShare?: (data?: ShareData) => boolean;
      };
      if (typeof nav.share === 'function' && typeof File !== 'undefined') {
        const file = new File([blob], filename, { type: 'image/png' });
        const canShareFile =
          typeof nav.canShare !== 'function' || nav.canShare({ files: [file] });
        if (canShareFile) {
          await nav.share({
            files: [file],
            title: filename,
          });
          return;
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
    }

    const blobUrl = URL.createObjectURL(blob);
    const opened = window.open(blobUrl, '_blank', 'noopener,noreferrer');
    if (!opened) {
      const link = document.createElement('a');
      link.href = blobUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    return;
  }

  window.open(dataUrl, '_blank', 'noopener,noreferrer');
}

export function downloadDataUrlPng(dataUrl: string, filename: string): void {
  if (isNativeCapacitor()) {
    void savePngInNativeWebView(dataUrl, filename);
    return;
  }

  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function isTopCutRankingRow(row: ResultPosterRankingRow): boolean {
  if (row.stageTag) {
    return row.stageTag === 'TOPCUT';
  }
  return row.stageLabel === '淘汰賽';
}

/**
 * Generates a 4:5 (1080×1350) or 9:16 Story (1080×1920) championship standings /
 * battle-report poster with podium honors (including 4th place cleanly when present),
 * top rankings table, and a pure-white QR card.
 */
export async function generateTournamentResultPoster(
  input: TournamentResultPosterInput,
): Promise<{ posterDataUrl: string; qrDataUrl: string }> {
  const aspect: PosterAspect = input.aspect ?? '4:5';
  const locale: ShareLocale = resolveActiveLocale(input.locale);
  const copy = LOCALE_SHARE_CONFIG[locale];
  const { width, height } = getPosterDimensions(aspect);
  const isStory = aspect === '9:16';
  const displayFont = getCanvasFontStack(locale, 'display');
  const bodyFont = getCanvasFontStack(locale, 'body');
  const monoFont = getCanvasFontStack(locale, 'mono');
  const lineHeightMult = getLineHeightMultiplier(locale);

  const [qrDataUrl] = await Promise.all([
    generateWhiteBackedQrDataUrl(input.shareUrl, isStory ? 300 : 240),
    waitForCanvasFonts(),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { posterDataUrl: qrDataUrl, qrDataUrl };
  }

  // Deep space background
  ctx.fillStyle = '#05070B';
  ctx.fillRect(0, 0, width, height);

  const goldGlow = ctx.createRadialGradient(540, isStory ? 260 : 180, 30, 540, isStory ? 260 : 180, 680);
  goldGlow.addColorStop(0, 'rgba(255, 176, 32, 0.24)');
  goldGlow.addColorStop(0.5, 'rgba(0, 212, 255, 0.10)');
  goldGlow.addColorStop(1, 'rgba(5, 7, 11, 0)');
  ctx.fillStyle = goldGlow;
  ctx.fillRect(0, 0, width, height);

  drawDiagonalArenaTexture(ctx, width, height, 'rgba(255, 176, 32, 0.02)');

  const frameTop = isStory ? 104 : 40;
  const frameBottomMargin = isStory ? 116 : 40;
  const frameH = height - frameTop - frameBottomMargin;

  // Double-bezel frame
  drawRoundedRect(ctx, 40, frameTop, 1000, frameH, 42);
  ctx.fillStyle = 'rgba(11, 15, 23, 0.96)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  drawRoundedRect(ctx, 56, frameTop + 16, 968, frameH - 32, 32);
  ctx.fillStyle = '#0D131E';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 176, 32, 0.18)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const innerTop = frameTop + 16;
  const innerBottom = frameTop + frameH - 16;

  // Header
  const headerY = innerTop + 66;
  ctx.fillStyle = '#00D4FF';
  ctx.font = `700 23px ${displayFont}`;
  ctx.fillText(copy.posterResultHeader, 96, headerY);

  const statusW = 240;
  const statusX = 984 - statusW;
  drawRoundedRect(ctx, statusX, headerY - 32, statusW, 44, 22);
  ctx.fillStyle = 'rgba(255, 176, 32, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 176, 32, 0.48)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#FFB020';
  ctx.font = `700 19px ${bodyFont}`;
  ctx.textAlign = 'center';
  const statusText =
    wrapTextLines(ctx, input.statusLabel, statusW - 24, 1, locale)[0] ?? input.statusLabel;
  ctx.fillText(statusText, statusX + statusW / 2, headerY - 3);
  ctx.textAlign = 'left';

  // Title
  const titleFontSize = isStory ? 50 : 44;
  ctx.fillStyle = '#F4F7FA';
  ctx.font = `800 ${titleFontSize}px ${displayFont}`;
  const titleLines = wrapTextLines(ctx, input.tournamentName, 888, 2, locale);
  let y = headerY + (isStory ? 84 : 68);
  const titleStep = Math.round(titleFontSize * lineHeightMult);
  for (const line of titleLines) {
    ctx.fillText(line, 96, y);
    y += titleStep;
  }

  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 ${isStory ? 25 : 22}px ${bodyFont}`;
  const subtitle = `${input.city}${input.venueAddress ? ` · ${input.venueAddress}` : ''} ｜ ${input.formatLabel}`;
  ctx.fillText(wrapTextLines(ctx, subtitle, 888, 1, locale)[0] ?? subtitle, 96, y + 6);
  y += Math.round((isStory ? 34 : 30) * lineHeightMult);

  // Podium Showcase (includes 4th place cleanly when present!)
  const hasFourth = Boolean(input.fourthPlaceName && input.fourthPlaceName.trim().length > 0);
  const podiumY = y + 4;
  const podiumItems = [
    {
      medal: copy.posterPodiumLabels[0],
      name: input.championName || copy.posterPendingLabel,
      border: 'rgba(255, 176, 32, 0.68)',
      bg: 'rgba(255, 176, 32, 0.13)',
      accent: '#FFB020',
    },
    {
      medal: copy.posterPodiumLabels[1],
      name: input.runnerUpName || copy.posterPendingLabel,
      border: 'rgba(0, 212, 255, 0.50)',
      bg: 'rgba(0, 212, 255, 0.09)',
      accent: '#00D4FF',
    },
    {
      medal: copy.posterPodiumLabels[2],
      name: input.thirdPlaceName || copy.posterPendingLabel,
      border: 'rgba(16, 185, 129, 0.48)',
      bg: 'rgba(16, 185, 129, 0.09)',
      accent: '#10B981',
    },
    ...(hasFourth || isStory
      ? [
          {
            medal: copy.posterPodiumLabels[3],
            name: input.fourthPlaceName || copy.posterPendingLabel,
            border: 'rgba(245, 158, 11, 0.46)',
            bg: 'rgba(217, 119, 6, 0.10)',
            accent: '#F59E0B',
          },
        ]
      : []),
  ];

  let podiumBottom = podiumY;
  if (isStory) {
    // 2x2 large podium grid for 9:16 Story
    const cardW = 432;
    const cardH = 128;
    const gapX = 24;
    const gapY = 20;
    podiumItems.forEach((p, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const px = 96 + col * (cardW + gapX);
      const py = podiumY + row * (cardH + gapY);

      drawRoundedRect(ctx, px, py, cardW, cardH, 22);
      ctx.fillStyle = p.bg;
      ctx.fill();
      ctx.strokeStyle = p.border;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = p.accent;
      ctx.font = `800 20px ${monoFont}`;
      ctx.fillText(p.medal, px + 24, py + 42);

      ctx.fillStyle = '#F4F7FA';
      ctx.font = `800 30px ${bodyFont}`;
      const nameLine = wrapTextLines(ctx, p.name, cardW - 48, 1, locale)[0] ?? p.name;
      ctx.fillText(nameLine, px + 24, py + 94);
    });
    podiumBottom = podiumY + cardH * 2 + gapY;
  } else {
    // 4-column (when 4th place present) or 3-column podium strip for 4:5
    const cols = podiumItems.length;
    const pGap = cols === 4 ? 16 : 21;
    const pW = Math.floor((888 - pGap * (cols - 1)) / cols);
    const pH = 118;
    podiumItems.forEach((p, idx) => {
      const px = 96 + idx * (pW + pGap);
      drawRoundedRect(ctx, px, podiumY, pW, pH, 20);
      ctx.fillStyle = p.bg;
      ctx.fill();
      ctx.strokeStyle = p.border;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = p.accent;
      ctx.font = `800 ${cols === 4 ? 17 : 19}px ${monoFont}`;
      const medalLine = wrapTextLines(ctx, p.medal, pW - 32, 1, locale)[0] ?? p.medal;
      ctx.fillText(medalLine, px + 18, podiumY + 38);

      ctx.fillStyle = '#F4F7FA';
      ctx.font = `800 ${cols === 4 ? 24 : 28}px ${bodyFont}`;
      const nameLine = wrapTextLines(ctx, p.name, pW - 36, 1, locale)[0] ?? p.name;
      ctx.fillText(nameLine, px + 18, podiumY + 88);
    });
    podiumBottom = podiumY + pH;
  }

  // Footer geometry computed first so rankings rows NEVER overlap footer QR
  const footerH = isStory ? 214 : 152;
  const footerY = innerBottom - footerH - (isStory ? 34 : 24);

  // Top Rankings Table
  const tableHeaderY = podiumBottom + (isStory ? 48 : 34);
  ctx.fillStyle = '#A6B4C8';
  ctx.font = `700 ${isStory ? 23 : 20}px ${bodyFont}`;
  const tableHeading = copy.posterRankingsTitle(input.playerCount, input.totalMatches);
  ctx.fillText(
    wrapTextLines(ctx, tableHeading, 888, 1, locale)[0] ?? tableHeading,
    96,
    tableHeaderY,
  );

  const rowH = isStory ? 68 : 56;
  const rowStride = isStory ? 78 : 63;
  const rowStartY = tableHeaderY + (isStory ? 22 : 18);
  const maxFittingRows = Math.max(
    4,
    Math.min(8, Math.floor((footerY - 18 - rowStartY) / rowStride)),
  );
  const visibleRows = input.rankings.slice(0, maxFittingRows);

  let rowY = rowStartY;
  visibleRows.forEach((row, idx) => {
    const isTopCut = isTopCutRankingRow(row);
    drawRoundedRect(ctx, 96, rowY, 888, rowH, 14);
    ctx.fillStyle =
      idx % 2 === 0 ? 'rgba(17, 23, 34, 0.92)' : 'rgba(11, 15, 23, 0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const textMidY = rowY + Math.round(rowH * 0.64);

    ctx.fillStyle =
      idx === 0 ? '#FFB020' : idx <= 2 ? '#00D4FF' : idx === 3 ? '#F59E0B' : '#94A3B8';
    ctx.font = `700 ${isStory ? 22 : 20}px ${monoFont}`;
    const rankLine = wrapTextLines(ctx, row.rankLabel, 114, 1, locale)[0] ?? row.rankLabel;
    ctx.fillText(rankLine, 116, textMidY);

    ctx.fillStyle = '#F4F7FA';
    ctx.font = `700 ${isStory ? 25 : 22}px ${bodyFont}`;
    const pLine = wrapTextLines(ctx, row.playerName, 360, 1, locale)[0] ?? row.playerName;
    ctx.fillText(pLine, 240, textMidY);

    // Stage pill decoupled via stageTag === 'TOPCUT'
    const pillW = 122;
    const pillH = isStory ? 34 : 30;
    const pillX = 618;
    const pillY = rowY + Math.round((rowH - pillH) / 2);
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
    ctx.fillStyle = isTopCut ? 'rgba(0, 212, 255, 0.16)' : 'rgba(255, 255, 255, 0.07)';
    ctx.fill();
    ctx.fillStyle = isTopCut ? '#00D4FF' : '#CBD5E1';
    ctx.font = `700 17px ${bodyFont}`;
    ctx.textAlign = 'center';
    const stageLine = wrapTextLines(ctx, row.stageLabel, pillW - 18, 1, locale)[0] ?? row.stageLabel;
    ctx.fillText(stageLine, pillX + pillW / 2, pillY + Math.round(pillH * 0.69));

    ctx.textAlign = 'right';
    ctx.fillStyle = '#A6B4C8';
    ctx.font = `600 ${isStory ? 20 : 19}px ${monoFont}`;
    const recLine = wrapTextLines(ctx, row.recordLabel, 214, 1, locale)[0] ?? row.recordLabel;
    ctx.fillText(recLine, 962, textMidY);
    ctx.textAlign = 'left';

    rowY += rowStride;
  });

  // Footer with pure-white QR code
  drawRoundedRect(ctx, 96, footerY, 888, footerH, 26);
  ctx.fillStyle = '#080C13';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const qrPadBox = isStory ? 174 : 122;
  const qrBoxOffset = Math.round((footerH - qrPadBox) / 2);
  drawRoundedRect(ctx, 114, footerY + qrBoxOffset, qrPadBox, qrPadBox, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  const qrImg = await loadImage(qrDataUrl);
  const qrInset = 8;
  ctx.drawImage(
    qrImg,
    114 + qrInset,
    footerY + qrBoxOffset + qrInset,
    qrPadBox - qrInset * 2,
    qrPadBox - qrInset * 2,
  );

  const textX = 114 + qrPadBox + 28;
  const textMaxW = 964 - textX;
  ctx.fillStyle = '#F4F7FA';
  ctx.font = `700 ${isStory ? 27 : 24}px ${bodyFont}`;
  const ftTitle =
    wrapTextLines(ctx, copy.posterResultFooterTitle, textMaxW, 1, locale)[0] ??
    copy.posterResultFooterTitle;
  ctx.fillText(ftTitle, textX, footerY + (isStory ? 74 : 58));

  ctx.fillStyle = '#00D4FF';
  ctx.font = `700 ${isStory ? 22 : 20}px ${monoFont}`;
  const cleanShareUrl = input.shareUrl.replace(/^https?:\/\//, '');
  const codeUrlText = input.joinCode
    ? `${input.joinCode} · ${cleanShareUrl}`
    : cleanShareUrl;
  const ftUrl = wrapTextLines(ctx, codeUrlText, textMaxW, 1, locale)[0] ?? codeUrlText;
  ctx.fillText(ftUrl, textX, footerY + (isStory ? 122 : 98));

  ctx.fillStyle = '#6E7E94';
  ctx.font = `500 ${isStory ? 19 : 17}px ${bodyFont}`;
  const ftSub =
    wrapTextLines(ctx, copy.posterResultFooterSub, textMaxW, 1, locale)[0] ??
    copy.posterResultFooterSub;
  ctx.fillText(ftSub, textX, footerY + (isStory ? 168 : 132));

  return { posterDataUrl: canvas.toDataURL('image/png'), qrDataUrl };
}

export async function generateResultPosterDataUrl(
  input: TournamentResultPosterInput,
): Promise<string> {
  const { posterDataUrl } = await generateTournamentResultPoster(input);
  return posterDataUrl;
}

/**
 * Generates a high-impact dark Midnight Navy + Warm Gold/Cyan sports flex card
 * (`4:5` 1080×1350 or `9:16` 1080×1920 Story) for Entry Tickets, Tournament Honor
 * Cards, and Blader Profiles, complete with pure-text 3on3 loadout and white-pad QR.
 */
export async function generatePersonalFlexCardDataUrl(
  opts: PersonalFlexCardInput,
): Promise<string> {
  const aspect: PosterAspect = opts.aspect ?? '4:5';
  const locale: ShareLocale = resolveActiveLocale(opts.locale);
  const copy = LOCALE_SHARE_CONFIG[locale];
  const { width, height } = getPosterDimensions(aspect);
  const isStory = aspect === '9:16';
  const displayFont = getCanvasFontStack(locale, 'display');
  const bodyFont = getCanvasFontStack(locale, 'body');
  const monoFont = getCanvasFontStack(locale, 'mono');
  const lineHeightMult = getLineHeightMultiplier(locale);

  const [qrDataUrl] = await Promise.all([
    generateWhiteBackedQrDataUrl(opts.shareUrl, isStory ? 360 : 280),
    waitForCanvasFonts(),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return qrDataUrl;

  const palette =
    opts.mode === 'TICKET'
      ? {
          primary: '#00D4FF',
          secondary: '#10B981',
          glowPrimary: 'rgba(0, 212, 255, 0.25)',
          glowSecondary: 'rgba(16, 185, 129, 0.16)',
          ribbonTitle: copy.posterCardTicketTitle,
          ribbonBorder: 'rgba(0, 212, 255, 0.55)',
          ribbonBg: 'rgba(0, 212, 255, 0.14)',
        }
      : opts.mode === 'PROFILE'
        ? {
            primary: '#00D4FF',
            secondary: '#FFB020',
            glowPrimary: 'rgba(0, 212, 255, 0.22)',
            glowSecondary: 'rgba(255, 176, 32, 0.18)',
            ribbonTitle: copy.posterCardProfileTitle,
            ribbonBorder: 'rgba(0, 212, 255, 0.50)',
            ribbonBg: 'rgba(0, 212, 255, 0.12)',
          }
        : {
            primary: '#FFB020',
            secondary: '#00D4FF',
            glowPrimary: 'rgba(255, 176, 32, 0.26)',
            glowSecondary: 'rgba(0, 212, 255, 0.16)',
            ribbonTitle: copy.posterCardResultTitle,
            ribbonBorder: 'rgba(255, 176, 32, 0.62)',
            ribbonBg: 'rgba(255, 176, 32, 0.14)',
          };

  // 1. Midnight Navy metallic backdrop
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, '#04070E');
  bgGrad.addColorStop(0.5, '#091122');
  bgGrad.addColorStop(1, '#050810');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  const glowA = ctx.createRadialGradient(840, isStory ? 280 : 180, 30, 840, isStory ? 280 : 180, 660);
  glowA.addColorStop(0, palette.glowPrimary);
  glowA.addColorStop(1, 'rgba(5, 8, 16, 0)');
  ctx.fillStyle = glowA;
  ctx.fillRect(0, 0, width, height);

  const glowB = ctx.createRadialGradient(200, height - 240, 20, 200, height - 240, 560);
  glowB.addColorStop(0, palette.glowSecondary);
  glowB.addColorStop(1, 'rgba(5, 8, 16, 0)');
  ctx.fillStyle = glowB;
  ctx.fillRect(0, 0, width, height);

  drawDiagonalArenaTexture(ctx, width, height, 'rgba(255, 255, 255, 0.022)');

  // 2. Machined sports card double-bezel frame
  const frameTop = isStory ? 110 : 44;
  const frameBottomMargin = isStory ? 120 : 44;
  const frameH = height - frameTop - frameBottomMargin;

  drawRoundedRect(ctx, 42, frameTop, 996, frameH, 44);
  ctx.fillStyle = 'rgba(10, 16, 28, 0.94)';
  ctx.fill();
  ctx.strokeStyle = palette.ribbonBorder;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  drawRoundedRect(ctx, 58, frameTop + 16, 964, frameH - 32, 34);
  ctx.fillStyle = '#0D1526';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const innerTop = frameTop + 16;
  const innerBottom = frameTop + frameH - 16;

  // Top metallic accent stripe
  const stripeGrad = ctx.createLinearGradient(96, 0, 984, 0);
  stripeGrad.addColorStop(0, palette.primary);
  stripeGrad.addColorStop(1, palette.secondary);
  drawRoundedRect(ctx, 96, innerTop + 34, 888, 6, 3);
  ctx.fillStyle = stripeGrad;
  ctx.fill();

  // 3. Mode Ribbon + Brand
  const ribbonY = innerTop + 72;
  drawRoundedRect(ctx, 96, ribbonY, 540, 46, 23);
  ctx.fillStyle = palette.ribbonBg;
  ctx.fill();
  ctx.strokeStyle = palette.ribbonBorder;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = palette.primary;
  ctx.font = `800 20px ${monoFont}`;
  const ribbonText =
    wrapTextLines(ctx, palette.ribbonTitle, 504, 1, locale)[0] ?? palette.ribbonTitle;
  ctx.fillText(ribbonText, 120, ribbonY + 30);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#94A3B8';
  ctx.font = `700 21px ${displayFont}`;
  ctx.fillText('BEYBLADE X ARENA', 984, ribbonY + 30);
  ctx.textAlign = 'left';

  // 4. Giant Blader Identity Block
  let y = ribbonY + (isStory ? 128 : 104);
  const nameSize = isStory ? 72 : 62;
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `900 ${nameSize}px ${displayFont}`;
  const nameLines = wrapTextLines(ctx, opts.bladerName, 888, 2, locale);
  const nameStep = Math.round(nameSize * lineHeightMult);
  for (const line of nameLines) {
    ctx.fillText(line, 96, y);
    y += nameStep;
  }

  // Handle + Tournament Name subtitle
  const metaParts: string[] = [];
  if (opts.bladerHandle) {
    const cleanHandle = opts.bladerHandle.startsWith('@')
      ? opts.bladerHandle
      : `@${opts.bladerHandle}`;
    metaParts.push(cleanHandle);
  }
  if (opts.tournamentName) {
    metaParts.push(opts.tournamentName);
  }
  if (metaParts.length > 0) {
    ctx.fillStyle = palette.secondary;
    ctx.font = `700 ${isStory ? 30 : 26}px ${bodyFont}`;
    const subLines = wrapTextLines(ctx, metaParts.join('  ·  '), 888, 2, locale);
    for (const sLine of subLines) {
      ctx.fillText(sLine, 96, y + 6);
      y += Math.round((isStory ? 32 : 28) * lineHeightMult);
    }
  }

  // 5. Telemetry Stat Pills Row (Placement / Record / Point Diff)
  const pills: Array<{ label: string; value: string; accent: string }> = [];
  if (opts.placementLabel) {
    pills.push({
      label: copy.posterCardPlacementLabel,
      value: opts.placementLabel,
      accent: '#FFB020',
    });
  }
  if (opts.recordLabel) {
    pills.push({
      label: copy.posterCardRecordLabel,
      value: opts.recordLabel,
      accent: '#10B981',
    });
  }
  if (opts.pointDiffLabel) {
    pills.push({
      label: copy.posterCardPointDiffLabel,
      value: opts.pointDiffLabel,
      accent: '#00D4FF',
    });
  }

  if (pills.length > 0) {
    const pillTop = y + (isStory ? 28 : 16);
    const pillGap = 20;
    const pillW = Math.floor((888 - pillGap * (pills.length - 1)) / pills.length);
    const pillH = isStory ? 148 : 124;

    pills.forEach((pill, idx) => {
      const px = 96 + idx * (pillW + pillGap);
      drawRoundedRect(ctx, px, pillTop, pillW, pillH, 24);
      ctx.fillStyle = '#070C16';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Top colored accent bar inside pill
      drawRoundedRect(ctx, px + 22, pillTop + 18, 48, 5, 3);
      ctx.fillStyle = pill.accent;
      ctx.fill();

      ctx.fillStyle = '#8B97A8';
      ctx.font = `600 ${isStory ? 21 : 19}px ${bodyFont}`;
      ctx.fillText(pill.label, px + 22, pillTop + (isStory ? 58 : 50));

      ctx.fillStyle = pill.accent;
      ctx.font = `800 ${isStory ? 38 : 32}px ${monoFont}`;
      const valLine = wrapTextLines(ctx, pill.value, pillW - 44, 1, locale)[0] ?? pill.value;
      ctx.fillText(valLine, px + 22, pillTop + (isStory ? 114 : 98));
    });

    y = pillTop + pillH + (isStory ? 40 : 28);
  } else {
    y += 24;
  }

  // 6. Pure-Text 3on3 Loadout Section
  const deckItems = (opts.deckLines ?? [])
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 3);

  const footerH = isStory ? 290 : 212;
  const footerY = innerBottom - footerH - (isStory ? 34 : 24);

  if (deckItems.length > 0 && y + 120 < footerY) {
    ctx.fillStyle = '#A6B4C8';
    ctx.font = `700 ${isStory ? 23 : 20}px ${monoFont}`;
    ctx.fillText(copy.posterCardDeckHeading, 96, y + 18);

    const slotTop = y + 36;
    const slotH = isStory ? 96 : 74;
    const slotGap = isStory ? 18 : 14;

    deckItems.forEach((comboText, idx) => {
      const sy = slotTop + idx * (slotH + slotGap);
      if (sy + slotH > footerY - 18) return;

      drawRoundedRect(ctx, 96, sy, 888, slotH, 20);
      ctx.fillStyle = 'rgba(7, 12, 22, 0.92)';
      ctx.fill();
      ctx.strokeStyle =
        idx === 0
          ? 'rgba(255, 176, 32, 0.40)'
          : idx === 1
            ? 'rgba(0, 212, 255, 0.35)'
            : 'rgba(16, 185, 129, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Slot number badge
      drawRoundedRect(ctx, 118, sy + Math.round((slotH - 42) / 2), 62, 42, 12);
      ctx.fillStyle =
        idx === 0
          ? 'rgba(255, 176, 32, 0.16)'
          : idx === 1
            ? 'rgba(0, 212, 255, 0.16)'
            : 'rgba(16, 185, 129, 0.16)';
      ctx.fill();

      ctx.fillStyle = idx === 0 ? '#FFB020' : idx === 1 ? '#00D4FF' : '#10B981';
      ctx.font = `800 22px ${monoFont}`;
      ctx.textAlign = 'center';
      ctx.fillText(`#${idx + 1}`, 149, sy + Math.round(slotH / 2) + 8);
      ctx.textAlign = 'left';

      ctx.fillStyle = '#F8FAFC';
      ctx.font = `700 ${isStory ? 28 : 24}px ${bodyFont}`;
      const comboLine = wrapTextLines(ctx, comboText, 754, 1, locale)[0] ?? comboText;
      ctx.fillText(comboLine, 202, sy + Math.round(slotH / 2) + 9);
    });
  }

  // 7. Bottom Pure-White Quiet-Zone Scannable QR Dock
  drawRoundedRect(ctx, 96, footerY, 888, footerH, 28);
  ctx.fillStyle = '#070B14';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const qrBoxSize = isStory ? 236 : 172;
  const qrOffset = Math.round((footerH - qrBoxSize) / 2);
  drawRoundedRect(ctx, 118, footerY + qrOffset, qrBoxSize, qrBoxSize, 22);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  const qrImg = await loadImage(qrDataUrl);
  const qrPad = 10;
  ctx.drawImage(
    qrImg,
    118 + qrPad,
    footerY + qrOffset + qrPad,
    qrBoxSize - qrPad * 2,
    qrBoxSize - qrPad * 2,
  );

  const infoX = 118 + qrBoxSize + 32;
  const infoW = 960 - infoX;

  ctx.fillStyle = palette.primary;
  ctx.font = `800 ${isStory ? 24 : 21}px ${monoFont}`;
  ctx.fillText('SCAN & VERIFY', infoX, footerY + (isStory ? 76 : 56));

  ctx.fillStyle = '#F8FAFC';
  ctx.font = `700 ${isStory ? 30 : 25}px ${bodyFont}`;
  const hintLines = wrapTextLines(ctx, copy.posterCardScanHint, infoW, 2, locale);
  let hy = footerY + (isStory ? 124 : 96);
  for (const hLine of hintLines) {
    ctx.fillText(hLine, infoX, hy);
    hy += Math.round((isStory ? 32 : 26) * lineHeightMult);
  }

  ctx.fillStyle = '#8B97A8';
  ctx.font = `500 ${isStory ? 21 : 18}px ${monoFont}`;
  const cleanShareUrl = opts.shareUrl.replace(/^https?:\/\//, '');
  const shortUrl = wrapTextLines(ctx, cleanShareUrl, infoW, 1, locale)[0] ?? cleanShareUrl;
  ctx.fillText(shortUrl, infoX, footerY + footerH - (isStory ? 36 : 24));

  return canvas.toDataURL('image/png');
}

function loadImageSafe(src: string | null | undefined, timeoutMs = 2500): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (img: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(img);
    };
    const timer = window.setTimeout(() => finish(null), timeoutMs);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => finish(img);
    img.onerror = () => finish(null);
    img.src = src;
  });
}

function drawImageContain(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
): void {
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const scale = Math.min(boxW / iw, boxH / ih);
  const drawW = iw * scale;
  const drawH = ih * scale;
  const dx = boxX + (boxW - drawW) / 2;
  const dy = boxY + (boxH - drawH) / 2;
  ctx.drawImage(img, dx, dy, drawW, drawH);
}

/**
 * Generates a high-impact 4:5 (1080×1350) or 9:16 Story (1080×1920)
 * Post-Event Champion 3on3 + Top-5 Parts Photo Meta Report poster using real
 * photographed Beyblade X part sprites (/parts/*.webp) and a pure-white QR dock.
 */
export async function generateMetaReportPoster(
  input: MetaReportPosterInput,
): Promise<{ posterDataUrl: string; qrDataUrl: string }> {
  const aspect: PosterAspect = input.aspect ?? '4:5';
  const locale: ShareLocale = resolveActiveLocale(input.locale);
  const { width, height } = getPosterDimensions(aspect);
  const isStory = aspect === '9:16';
  const displayFont = getCanvasFontStack(locale, 'display');
  const bodyFont = getCanvasFontStack(locale, 'body');
  const monoFont = getCanvasFontStack(locale, 'mono');
  const lineHeightMult = getLineHeightMultiplier(locale);

  const isCN = locale === 'zh-CN';
  const isEN = locale === 'en';
  const isJA = locale === 'ja';
  const isTH = locale === 'th';

  const txt = {
    headerBrand: 'BX ARENA · META TELEMETRY',
    champHeading: isEN
      ? 'CHAMPION 3ON3 LOADOUT'
      : isJA
        ? '優勝 3on3 デッキ実写'
        : isTH
          ? 'เด็ค 3on3 แชมป์เปี้ยน'
          : isCN
            ? '冠军 3on3 实拍配置'
            : '冠軍 3on3 實拍配置',
    topCombosHeading: isEN
      ? 'TOP 3 META COMBOS'
      : isJA
        ? '環境 TOP 3 コンボ'
        : isTH
          ? 'ท็อป 3 คอมโบเมต้า'
          : isCN
            ? '环境胜率 TOP 3 组合'
            : '環境勝率 TOP 3 組合',
    topPartsHeading: isEN
      ? 'TOP 5 MOST PICKED PARTS'
      : isJA
        ? '採用率 TOP 5 パーツ実写'
        : isTH
          ? 'ท็อป 5 ชิ้นส่วนยอดนิยม'
          : isCN
            ? '出场率 TOP 5 零件实拍榜'
            : '出場率 TOP 5 零件實拍榜',
    finishHeading: isEN
      ? 'VERIFIED BOUT FINISH DISTRIBUTION'
      : isJA
        ? '実盤バウト決着内訳'
        : isTH
          ? 'สัดส่วนการปิดเกม (实盤)'
          : isCN
            ? '实盘小局决胜分布'
            : '實盤小局決勝分佈',
    scoreOnlyNote: isEN
      ? 'Score-only event: pick rate & match WR tracked; bout finish splits excluded'
      : isCN
        ? '本场采用快速计分：仅统计配置出场率与场胜率，未混入虚拟小局'
        : '本場採用快速計分：僅統計配置出場率與場勝率，未混入虛擬小局',
    pickLabel: isEN ? 'PICK' : isJA ? '採用' : isCN ? '出场' : '出場',
    wrLabel: isEN ? 'WR' : isCN ? '胜率' : '勝率',
    scanTitle: isEN
      ? 'SCAN FOR FULL META & BRACKET'
      : isJA
        ? '全データ＆トーナメント表を見る'
        : isTH
          ? 'สแกนดูเมต้าและสายแข่งเต็ม'
          : isCN
            ? '扫码查看完整环境统计与淘汰树'
            : '掃碼查看完整環境統計與淘汰樹',
    scanSub: isEN
      ? 'Live pick rate, Wilson 95% win rate & 3on3 telemetry on bxarena.com'
      : isCN
        ? '实时出场率 · Wilson 95% 胜率 · 3on3 零件协同分析'
        : '即時出場率 · Wilson 95% 勝率 · 3on3 零件協同分析',
  };

  // Preload QR + all unique part WebP sprites concurrently
  const uniqueUrls = new Set<string>();
  for (const slot of input.championDeckSlots ?? []) {
    for (const u of slot.imageUrls) if (u) uniqueUrls.add(u);
  }
  for (const p of input.topParts.slice(0, 5)) {
    if (p.imageUrl) uniqueUrls.add(p.imageUrl);
  }
  for (const c of input.topCombos.slice(0, 3)) {
    for (const u of c.imageUrls) if (u) uniqueUrls.add(u);
  }

  const urlList = Array.from(uniqueUrls);
  const [qrDataUrl, ...loadedImgs] = await Promise.all([
    generateWhiteBackedQrDataUrl(input.shareUrl, isStory ? 280 : 220),
    ...urlList.map((u) => loadImageSafe(u)),
    waitForCanvasFonts().then(() => null),
  ]);

  const imgMap = new Map<string, HTMLImageElement>();
  urlList.forEach((u, idx) => {
    const img = loadedImgs[idx];
    if (img) imgMap.set(u, img);
  });

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { posterDataUrl: qrDataUrl, qrDataUrl };
  }

  // 1. Deep Obsidian-Gold Space Canvas
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#04060C');
  bg.addColorStop(0.45, '#091020');
  bg.addColorStop(1, '#05070D');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const goldGlow = ctx.createRadialGradient(840, isStory ? 260 : 170, 30, 840, isStory ? 260 : 170, 720);
  goldGlow.addColorStop(0, 'rgba(255, 176, 32, 0.24)');
  goldGlow.addColorStop(0.5, 'rgba(0, 212, 255, 0.08)');
  goldGlow.addColorStop(1, 'rgba(5, 7, 11, 0)');
  ctx.fillStyle = goldGlow;
  ctx.fillRect(0, 0, width, height);

  const cyanGlow = ctx.createRadialGradient(200, height - 260, 20, 200, height - 260, 580);
  cyanGlow.addColorStop(0, 'rgba(0, 212, 255, 0.16)');
  cyanGlow.addColorStop(1, 'rgba(5, 7, 11, 0)');
  ctx.fillStyle = cyanGlow;
  ctx.fillRect(0, 0, width, height);

  drawDiagonalArenaTexture(ctx, width, height, 'rgba(255, 176, 32, 0.022)');

  // 2. Machined Double-Bezel Frame
  const frameTop = isStory ? 96 : 36;
  const frameBottomMargin = isStory ? 104 : 36;
  const frameH = height - frameTop - frameBottomMargin;

  drawRoundedRect(ctx, 38, frameTop, 1004, frameH, 42);
  ctx.fillStyle = 'rgba(10, 15, 25, 0.96)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 176, 32, 0.34)';
  ctx.lineWidth = 2;
  ctx.stroke();

  drawRoundedRect(ctx, 54, frameTop + 16, 972, frameH - 32, 32);
  ctx.fillStyle = '#0C121E';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const innerTop = frameTop + 16;
  const innerBottom = frameTop + frameH - 16;

  // Top metallic bar
  const barGrad = ctx.createLinearGradient(96, 0, 984, 0);
  barGrad.addColorStop(0, '#FFB020');
  barGrad.addColorStop(0.55, '#00D4FF');
  barGrad.addColorStop(1, '#10B981');
  drawRoundedRect(ctx, 96, innerTop + 26, 888, 5, 3);
  ctx.fillStyle = barGrad;
  ctx.fill();

  // 3. Header Brand & Scope Pill
  const headerY = innerTop + 68;
  ctx.fillStyle = '#00D4FF';
  ctx.font = `800 21px ${monoFont}`;
  ctx.fillText(txt.headerBrand, 96, headerY);

  const scopeW = 290;
  const scopeX = 984 - scopeW;
  drawRoundedRect(ctx, scopeX, headerY - 30, scopeW, 40, 20);
  ctx.fillStyle = 'rgba(255, 176, 32, 0.14)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 176, 32, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#FFB020';
  ctx.font = `700 18px ${bodyFont}`;
  ctx.textAlign = 'center';
  const scopeLabel = wrapTextLines(ctx, input.scopeBadge, scopeW - 24, 1, locale)[0] ?? input.scopeBadge;
  ctx.fillText(scopeLabel, scopeX + scopeW / 2, headerY - 3);
  ctx.textAlign = 'left';

  // Title + Subtitle
  const titleSize = isStory ? 48 : 40;
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `800 ${titleSize}px ${displayFont}`;
  const titleLines = wrapTextLines(ctx, input.title, 888, isStory ? 2 : 1, locale);
  let y = headerY + (isStory ? 66 : 56);
  for (const line of titleLines) {
    ctx.fillText(line, 96, y);
    y += Math.round(titleSize * lineHeightMult);
  }

  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 ${isStory ? 23 : 20}px ${bodyFont}`;
  const subText = wrapTextLines(ctx, input.subtitle, 888, 1, locale)[0] ?? input.subtitle;
  ctx.fillText(subText, 96, y + 2);
  y += isStory ? 34 : 26;

  // Compact Data-Lineage Metric Chips
  const statLine = isEN
    ? `${input.totalSnapshots} Deck Snapshots · ${input.totalMatches} Matches (${input.verifiedBoutMatches} Verified Bout · ${input.totalBouts} Bouts)`
    : isCN
      ? `${input.totalSnapshots} 份配置快照 · ${input.totalMatches} 场对局（实盘 ${input.verifiedBoutMatches} 场 / ${input.totalBouts} 小局）`
      : `${input.totalSnapshots} 份配置快照 · ${input.totalMatches} 場對局（實盤 ${input.verifiedBoutMatches} 場 / ${input.totalBouts} 小局）`;
  drawRoundedRect(ctx, 96, y, 888, 40, 14);
  ctx.fillStyle = 'rgba(5, 7, 11, 0.85)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 212, 255, 0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#A6B4C8';
  ctx.font = `600 18px ${monoFont}`;
  ctx.fillText(wrapTextLines(ctx, statLine, 848, 1, locale)[0] ?? statLine, 114, y + 26);
  y += 58;

  // 4. Hero Showcase: Champion 3on3 Photo Cards OR Top-3 Combos Photo Cards
  const hasChampionDeck = Boolean(input.championDeckSlots && input.championDeckSlots.length > 0);
  ctx.fillStyle = hasChampionDeck ? '#FFB020' : '#00D4FF';
  ctx.font = `800 ${isStory ? 24 : 21}px ${bodyFont}`;
  const heroHeading = hasChampionDeck
    ? `${txt.champHeading}${input.championName ? `  ·  👑 ${input.championName}` : ''}`
    : txt.topCombosHeading;
  ctx.fillText(wrapTextLines(ctx, heroHeading, 888, 1, locale)[0] ?? heroHeading, 96, y + 4);
  y += isStory ? 24 : 18;

  const slotCardH = isStory ? 108 : 96;
  const slotGap = isStory ? 12 : 12;

  if (hasChampionDeck && input.championDeckSlots) {
    const slotsToDraw = input.championDeckSlots.slice(0, 3);
    slotsToDraw.forEach((slot, idx) => {
      const sy = y + idx * (slotCardH + slotGap);
      drawRoundedRect(ctx, 96, sy, 888, slotCardH, 20);
      const cardBg = ctx.createLinearGradient(96, sy, 984, sy + slotCardH);
      cardBg.addColorStop(0, 'rgba(255, 176, 32, 0.12)');
      cardBg.addColorStop(0.45, 'rgba(13, 20, 34, 0.95)');
      cardBg.addColorStop(1, 'rgba(7, 11, 20, 0.96)');
      ctx.fillStyle = cardBg;
      ctx.fill();
      ctx.strokeStyle = idx === 0 ? 'rgba(255, 176, 32, 0.55)' : 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Slot number badge
      const badgeSize = isStory ? 54 : 44;
      drawRoundedRect(ctx, 114, sy + Math.round((slotCardH - badgeSize) / 2), badgeSize, badgeSize, 14);
      ctx.fillStyle = idx === 0 ? '#FFB020' : idx === 1 ? '#00D4FF' : '#10B981';
      ctx.fill();
      ctx.fillStyle = '#05070B';
      ctx.font = `900 ${isStory ? 24 : 20}px ${monoFont}`;
      ctx.textAlign = 'center';
      ctx.fillText(`#${slot.slotIndex || idx + 1}`, 114 + badgeSize / 2, sy + Math.round(slotCardH / 2) + 8);
      ctx.textAlign = 'left';

      // Draw photographed parts strip (up to 5 sprites cleanly)
      const urls = slot.imageUrls.filter(Boolean).slice(0, 5);
      const spriteBox = isStory ? 84 : 68;
      const spriteGap = 8;
      let sx = 114 + badgeSize + 16;
      const spriteY = sy + Math.round((slotCardH - spriteBox) / 2);

      urls.forEach((u) => {
        drawRoundedRect(ctx, sx, spriteY, spriteBox, spriteBox, 14);
        ctx.fillStyle = '#070B14';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
        ctx.lineWidth = 1;
        ctx.stroke();
        const img = imgMap.get(u);
        if (img) {
          drawImageContain(ctx, img, sx + 5, spriteY + 5, spriteBox - 10, spriteBox - 10);
        }
        sx += spriteBox + spriteGap;
      });

      const textX = Math.max(sx + 10, 114 + badgeSize + 24);
      const textMaxW = Math.max(180, 964 - textX);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = `700 ${isStory ? 26 : 22}px ${bodyFont}`;
      const nameLines = wrapTextLines(ctx, slot.displayName, textMaxW, 2, locale);
      const textStartY =
        nameLines.length > 1
          ? sy + Math.round(slotCardH / 2) - 4
          : sy + Math.round(slotCardH / 2) + 8;
      nameLines.forEach((nl, nIdx) => {
        ctx.fillText(nl, textX, textStartY + nIdx * Math.round((isStory ? 26 : 22) * 1.18));
      });
    });
    y += slotsToDraw.length * (slotCardH + slotGap) + (isStory ? 26 : 16);
  } else {
    const combosToDraw = input.topCombos.slice(0, 3);
    combosToDraw.forEach((combo, idx) => {
      const sy = y + idx * (slotCardH + slotGap);
      drawRoundedRect(ctx, 96, sy, 888, slotCardH, 20);
      ctx.fillStyle = 'rgba(7, 12, 22, 0.94)';
      ctx.fill();
      ctx.strokeStyle = idx === 0 ? 'rgba(0, 212, 255, 0.48)' : 'rgba(255, 255, 255, 0.10)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const badgeSize = isStory ? 52 : 42;
      drawRoundedRect(ctx, 114, sy + Math.round((slotCardH - badgeSize) / 2), badgeSize, badgeSize, 13);
      ctx.fillStyle = idx === 0 ? '#FFB020' : idx === 1 ? '#00D4FF' : '#10B981';
      ctx.fill();
      ctx.fillStyle = '#05070B';
      ctx.font = `900 ${isStory ? 22 : 19}px ${monoFont}`;
      ctx.textAlign = 'center';
      ctx.fillText(`#${idx + 1}`, 114 + badgeSize / 2, sy + Math.round(slotCardH / 2) + 7);
      ctx.textAlign = 'left';

      const urls = combo.imageUrls.filter(Boolean).slice(0, 4);
      const spriteBox = isStory ? 80 : 66;
      let sx = 114 + badgeSize + 14;
      const spriteY = sy + Math.round((slotCardH - spriteBox) / 2);
      urls.forEach((u) => {
        drawRoundedRect(ctx, sx, spriteY, spriteBox, spriteBox, 14);
        ctx.fillStyle = '#050811';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 1;
        ctx.stroke();
        const img = imgMap.get(u);
        if (img) {
          drawImageContain(ctx, img, sx + 5, spriteY + 5, spriteBox - 10, spriteBox - 10);
        }
        sx += spriteBox + 8;
      });

      const rightStatW = 190;
      const textX = sx + 10;
      const textMaxW = Math.max(160, 964 - rightStatW - textX);
      ctx.fillStyle = '#F8FAFC';
      ctx.font = `700 ${isStory ? 24 : 21}px ${bodyFont}`;
      const cLines = wrapTextLines(ctx, combo.displayName, textMaxW, 2, locale);
      const startY =
        cLines.length > 1
          ? sy + Math.round(slotCardH / 2) - 4
          : sy + Math.round(slotCardH / 2) + 7;
      cLines.forEach((cl, nIdx) => {
        ctx.fillText(cl, textX, startY + nIdx * Math.round((isStory ? 24 : 21) * 1.18));
      });

      ctx.textAlign = 'right';
      const wrPct = ((combo.totalBouts > 0 ? combo.boutWinRate : combo.matchWinRate) * 100).toFixed(1);
      ctx.fillStyle = '#00D4FF';
      ctx.font = `800 ${isStory ? 28 : 24}px ${monoFont}`;
      ctx.fillText(`${wrPct}% ${txt.wrLabel}`, 964, sy + Math.round(slotCardH / 2) + 2);
      ctx.fillStyle = '#94A3B8';
      ctx.font = `600 17px ${monoFont}`;
      ctx.fillText(`${txt.pickLabel} ${(combo.usageShare * 100).toFixed(1)}%`, 964, sy + Math.round(slotCardH / 2) + 28);
      ctx.textAlign = 'left';
    });
    y += Math.max(1, combosToDraw.length) * (slotCardH + slotGap) + (isStory ? 26 : 16);
  }

  // 5. Top-5 Most Picked Parts Photographed Showcase Row
  ctx.fillStyle = '#00D4FF';
  ctx.font = `800 ${isStory ? 24 : 21}px ${bodyFont}`;
  ctx.fillText(txt.topPartsHeading, 96, y + 4);
  y += isStory ? 24 : 18;

  const top5 = input.topParts.slice(0, 5);
  const partGap = 12;
  const partCols = Math.max(1, Math.min(5, top5.length || 5));
  const partCardW = Math.floor((888 - partGap * (partCols - 1)) / partCols);
  const partCardH = isStory ? 276 : 262;

  top5.forEach((part, idx) => {
    const px = 96 + idx * (partCardW + partGap);
    drawRoundedRect(ctx, px, y, partCardW, partCardH, 20);
    ctx.fillStyle = '#070C16';
    ctx.fill();
    ctx.strokeStyle = idx === 0 ? 'rgba(255, 176, 32, 0.55)' : 'rgba(255, 255, 255, 0.11)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Rank pill top-left
    drawRoundedRect(ctx, px + 10, y + 10, 42, 24, 10);
    ctx.fillStyle = idx === 0 ? '#FFB020' : idx === 1 ? '#00D4FF' : 'rgba(255, 255, 255, 0.14)';
    ctx.fill();
    ctx.fillStyle = idx <= 1 ? '#05070B' : '#F8FAFC';
    ctx.font = `800 14px ${monoFont}`;
    ctx.textAlign = 'center';
    ctx.fillText(`#${idx + 1}`, px + 31, y + 27);
    ctx.textAlign = 'left';

    // Real photographed part sprite on radial metallic spotlight
    const spriteSize = isStory ? 110 : 102;
    const spX = px + Math.round((partCardW - spriteSize) / 2);
    const spY = y + (isStory ? 38 : 38);

    const spot = ctx.createRadialGradient(
      spX + spriteSize / 2,
      spY + spriteSize / 2,
      8,
      spX + spriteSize / 2,
      spY + spriteSize / 2,
      spriteSize * 0.62,
    );
    spot.addColorStop(0, idx === 0 ? 'rgba(255, 176, 32, 0.24)' : 'rgba(0, 212, 255, 0.18)');
    spot.addColorStop(1, 'rgba(7, 12, 22, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(spX - 8, spY - 8, spriteSize + 16, spriteSize + 16);

    const pImg = part.imageUrl ? imgMap.get(part.imageUrl) : null;
    if (pImg) {
      drawImageContain(ctx, pImg, spX, spY, spriteSize, spriteSize);
    } else {
      drawRoundedRect(ctx, spX + 12, spY + 12, spriteSize - 24, spriteSize - 24, 18);
      ctx.fillStyle = '#111827';
      ctx.fill();
      ctx.fillStyle = '#94A3B8';
      ctx.font = `800 22px ${monoFont}`;
      ctx.textAlign = 'center';
      ctx.fillText(part.displayName.slice(0, 3).toUpperCase(), px + partCardW / 2, spY + spriteSize / 2 + 8);
      ctx.textAlign = 'left';
    }

    // Localized Part Name
    ctx.textAlign = 'center';
    ctx.fillStyle = '#F8FAFC';
    ctx.font = `700 ${isStory ? 20 : 17}px ${bodyFont}`;
    const pLines = wrapTextLines(ctx, part.displayName, partCardW - 18, 2, locale);
    const nameBaseY = spY + spriteSize + (isStory ? 26 : 20);
    pLines.forEach((pl, pIdx) => {
      ctx.fillText(pl, px + partCardW / 2, nameBaseY + pIdx * Math.round((isStory ? 20 : 17) * 1.18));
    });

    // Pick Share + Match WR%
    const statBaseY = y + partCardH - (isStory ? 54 : 44);
    ctx.fillStyle = '#00D4FF';
    ctx.font = `800 ${isStory ? 24 : 21}px ${monoFont}`;
    ctx.fillText(`${(part.usageShare * 100).toFixed(1)}%`, px + partCardW / 2, statBaseY);

    ctx.fillStyle = '#10B981';
    ctx.font = `700 ${isStory ? 16 : 14}px ${monoFont}`;
    const subMetric = `${txt.wrLabel} ${(part.matchWinRate * 100).toFixed(0)}% · ×${part.usageCount}`;
    ctx.fillText(subMetric, px + partCardW / 2, statBaseY + (isStory ? 26 : 22));
    ctx.textAlign = 'left';
  });

  y += partCardH + (isStory ? 22 : 18);

  // 6. On 9:16 Story mode with Champion Deck, also render Top-3 Combos Leaderboard!
  const footerH = isStory ? 236 : 176;
  const footerY = innerBottom - footerH - (isStory ? 22 : 18);

  if (isStory && hasChampionDeck && input.topCombos.length > 0 && y + 210 < footerY) {
    ctx.fillStyle = '#10B981';
    ctx.font = `800 21px ${bodyFont}`;
    ctx.fillText(txt.topCombosHeading, 96, y + 6);
    y += 22;

    let drawnComboRows = 0;
    input.topCombos.slice(0, 3).forEach((combo, idx) => {
      const rowH = 56;
      const ry = y + idx * (rowH + 8);
      if (ry + rowH > footerY - 96) return;
      drawnComboRows += 1;
      drawRoundedRect(ctx, 96, ry, 888, rowH, 15);
      ctx.fillStyle = 'rgba(7, 11, 20, 0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = idx === 0 ? '#FFB020' : '#00D4FF';
      ctx.font = `800 19px ${monoFont}`;
      ctx.fillText(`#${idx + 1}`, 116, ry + 35);

      ctx.fillStyle = '#F8FAFC';
      ctx.font = `700 20px ${bodyFont}`;
      ctx.fillText(wrapTextLines(ctx, combo.displayName, 540, 1, locale)[0] ?? combo.displayName, 164, ry + 35);

      ctx.textAlign = 'right';
      const wrVal = ((combo.totalBouts > 0 ? combo.boutWinRate : combo.matchWinRate) * 100).toFixed(1);
      ctx.fillStyle = '#10B981';
      ctx.font = `800 20px ${monoFont}`;
      ctx.fillText(`${wrVal}% ${txt.wrLabel} · ${(combo.usageShare * 100).toFixed(1)}% ${txt.pickLabel}`, 964, ry + 35);
      ctx.textAlign = 'left';
    });
    y += drawnComboRows * 64 + 14;
  }

  // 7. Verified Bout Finish Share Bar (or honest Score-Only Lineage Banner)
  if (y + 68 <= footerY - 12) {
    drawRoundedRect(ctx, 96, y, 888, isStory ? 84 : 68, 18);
    ctx.fillStyle = 'rgba(5, 7, 11, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (input.totalBouts > 0 && input.finishShares) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = `700 16px ${monoFont}`;
      ctx.fillText(txt.finishHeading, 118, y + 25);

      const fs = input.finishShares;
      ctx.textAlign = 'right';
      ctx.font = `700 16px ${monoFont}`;
      const legendText = `SPIN ${(fs.SPIN * 100).toFixed(0)}%  ·  OVER ${(fs.OVER * 100).toFixed(0)}%  ·  BURST ${(fs.BURST * 100).toFixed(0)}%  ·  XTREME ${(fs.XTREME * 100).toFixed(0)}%`;
      ctx.fillStyle = '#CBD5E1';
      ctx.fillText(legendText, 964, y + 25);
      ctx.textAlign = 'left';

      const barX = 118;
      const barY = y + (isStory ? 44 : 38);
      const barW = 846;
      const barH = 14;
      drawRoundedRect(ctx, barX, barY, barW, barH, 7);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fill();

      const segs = [
        { share: fs.SPIN, color: '#10B981' },
        { share: fs.OVER, color: '#00D4FF' },
        { share: fs.BURST, color: '#FF3B5C' },
        { share: fs.XTREME, color: '#FFB020' },
      ];
      let curX = barX;
      ctx.save();
      drawRoundedRect(ctx, barX, barY, barW, barH, 7);
      ctx.clip();
      for (const s of segs) {
        const sw = Math.max(0, Math.round(barW * s.share));
        if (sw > 0) {
          ctx.fillStyle = s.color;
          ctx.fillRect(curX, barY, sw, barH);
          curX += sw;
        }
      }
      ctx.restore();
    } else {
      ctx.fillStyle = '#FFB020';
      ctx.font = `600 18px ${bodyFont}`;
      const noteLine = wrapTextLines(ctx, txt.scoreOnlyNote, 844, 2, locale)[0] ?? txt.scoreOnlyNote;
      ctx.fillText(noteLine, 118, y + (isStory ? 48 : 41));
    }
  }

  // 8. Bottom Pure-White Quiet-Zone QR Dock + bxarena.com Watermark
  drawRoundedRect(ctx, 96, footerY, 888, footerH, 26);
  ctx.fillStyle = '#060A13';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const qrSize = isStory ? 204 : 144;
  const qrPadOuter = Math.round((footerH - qrSize) / 2);
  drawRoundedRect(ctx, 116, footerY + qrPadOuter, qrSize, qrSize, 18);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  const qrImg = await loadImage(qrDataUrl);
  ctx.drawImage(qrImg, 124, footerY + qrPadOuter + 8, qrSize - 16, qrSize - 16);

  const fInfoX = 116 + qrSize + 28;
  const fInfoW = 964 - fInfoX;
  ctx.fillStyle = '#FFB020';
  ctx.font = `800 ${isStory ? 22 : 19}px ${monoFont}`;
  ctx.fillText('BXARENA.COM · VERIFIED META', fInfoX, footerY + (isStory ? 68 : 48));

  ctx.fillStyle = '#F8FAFC';
  ctx.font = `700 ${isStory ? 28 : 23}px ${bodyFont}`;
  const scanLines = wrapTextLines(ctx, txt.scanTitle, fInfoW, 2, locale);
  let fy = footerY + (isStory ? 112 : 84);
  for (const sl of scanLines) {
    ctx.fillText(sl, fInfoX, fy);
    fy += Math.round((isStory ? 28 : 23) * lineHeightMult);
  }

  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 ${isStory ? 20 : 17}px ${bodyFont}`;
  ctx.fillText(wrapTextLines(ctx, txt.scanSub, fInfoW, 1, locale)[0] ?? txt.scanSub, fInfoX, fy + 6);

  ctx.fillStyle = '#6E7E94';
  ctx.font = `600 ${isStory ? 18 : 16}px ${monoFont}`;
  const cleanUrl = input.shareUrl.replace(/^https?:\/\//, '');
  ctx.fillText(wrapTextLines(ctx, cleanUrl, fInfoW, 1, locale)[0] ?? cleanUrl, fInfoX, footerY + footerH - 22);

  return { posterDataUrl: canvas.toDataURL('image/png'), qrDataUrl };
}
