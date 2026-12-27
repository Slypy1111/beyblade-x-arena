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
