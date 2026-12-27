import fs from 'node:fs';
import { renderAsync } from '@resvg/resvg-js';
import type { SupportedLocale } from '@beyblade-x/domain';
import type { JoinPreviewResponse, TournamentDetailResponse, TournamentStatus } from './types.js';

export type OgLocale = SupportedLocale;

const SUPPORTED_OG_LOCALES: readonly OgLocale[] = ['zh-HK', 'zh-TW', 'zh-CN', 'en', 'ja', 'th'];

export function normalizeOgLocale(raw?: string | null): OgLocale {
  if (!raw) return 'zh-HK';
  const trimmed = raw.trim();
  const exact = SUPPORTED_OG_LOCALES.find((l) => l.toLowerCase() === trimmed.toLowerCase());
  if (exact) return exact;
  const lower = trimmed.toLowerCase().replace(/_/g, '-');
  if (lower === 'zh-tw' || lower.startsWith('zh-tw-') || lower === 'zh-hant-tw') {
    return 'zh-TW';
  }
  if (lower.startsWith('zh-hk') || lower.startsWith('zh-mo') || lower.startsWith('zh-hant')) {
    return 'zh-HK';
  }
  if (lower.startsWith('zh')) return 'zh-CN';
  if (lower.startsWith('ja')) return 'ja';
  if (lower.startsWith('th')) return 'th';
  if (lower.startsWith('en')) return 'en';
  return 'zh-HK';
}

export function resolvePublicAppOrigin(): string {
  const configured = process.env.PUBLIC_APP_ORIGIN?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  return 'http://localhost:5173';
}

export function escapeXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function truncateText(input: string, maxLen: number): string {
  if (input.length <= maxLen) return input;
  return `${input.slice(0, Math.max(0, maxLen - 1))}…`;
}

interface OgCopy {
  inviteEyebrow: string;
  tournamentEyebrow: string;
  hostedBy: string;
  formatAndCapacity: string;
  joinCodeLabel: string;
  scanHint: string;
  seatsLeft: (reg: number, cap: number, left: number) => string;
  seatsFull: (reg: number, cap: number, wl: number) => string;
  stadiumsUnit: string;
  playersUnit: string;
  defaultFee: string;
  podiumHeader: string;
  liveArenaHeader: string;
  roundLabel: (current: number, total: number) => string;
  statuses: Record<TournamentStatus, string>;
  fontFamily: string;
  defaultFontFamily: string;
}

const OG_COPY: Record<OgLocale, OgCopy> = {
  'zh-HK': {
    inviteEyebrow: 'BEYBLADE X ARENA · 官方賽事邀請卡',
    tournamentEyebrow: 'BEYBLADE X ARENA · 賽事戰報',
    hostedBy: '主辦方',
    formatAndCapacity: '賽制與名額',
    joinCodeLabel: '參賽代碼 JOIN CODE',
    scanHint: '掃描 QR 或前往 /join/',
    seatsLeft: (reg, cap, left) => `${reg} / ${cap} 席 · 尚餘 ${left} 名額`,
    seatsFull: (reg, cap, wl) => `已滿 (${reg}/${cap}) · 候補順位 #${wl}`,
    stadiumsUnit: '對戰盤',
    playersUnit: '名選手',
    defaultFee: '現場免費 / 店鋪報到',
    podiumHeader: '最終三甲 PODIUM',
    liveArenaHeader: '現場賽況 LIVE ARENA',
    roundLabel: (cur, total) => (total > 0 ? `第 ${cur} / ${total} 輪` : '即時進行中'),
    statuses: {
      REGISTRATION_OPEN: '現正接受報名',
      CHECK_IN: '現場報到中',
      SWISS: '瑞士輪進行中',
      PHASE_2_UNLOCK_WINDOW: '決賽換陣窗口',
      TOPCUT: '決賽淘汰進行中',
      COMPLETED: '賽事已完賽',
    },
    fontFamily: 'Microsoft JhengHei, PingFang HK, Noto Sans CJK TC, Segoe UI, sans-serif',
    defaultFontFamily: 'Microsoft JhengHei',
  },
  'zh-TW': {
    inviteEyebrow: 'BEYBLADE X ARENA · 官方賽事邀請卡',
    tournamentEyebrow: 'BEYBLADE X ARENA · 賽事戰報',
    hostedBy: '主辦單位',
    formatAndCapacity: '賽制與名額',
    joinCodeLabel: '參賽代碼 JOIN CODE',
    scanHint: '掃描 QR Code 或前往 /join/',
    seatsLeft: (reg, cap, left) => `${reg} / ${cap} 席 · 尚餘 ${left} 名額`,
    seatsFull: (reg, cap, wl) => `已額滿 (${reg}/${cap}) · 候補順位 #${wl}`,
    stadiumsUnit: '對戰盤',
    playersUnit: '名選手',
    defaultFee: '現場免費 / 店家報到',
    podiumHeader: '最終三甲 PODIUM',
    liveArenaHeader: '現場賽況 LIVE ARENA',
    roundLabel: (cur, total) => (total > 0 ? `第 ${cur} / ${total} 輪` : '即時進行中'),
    statuses: {
      REGISTRATION_OPEN: '現正開放報名',
      CHECK_IN: '現場報到中',
      SWISS: '瑞士輪進行中',
      PHASE_2_UNLOCK_WINDOW: '決賽換陣窗口',
      TOPCUT: '決賽淘汰進行中',
      COMPLETED: '賽事已結束',
    },
    fontFamily: 'Microsoft JhengHei, PingFang TC, Noto Sans CJK TC, Segoe UI, sans-serif',
    defaultFontFamily: 'Microsoft JhengHei',
  },
  'zh-CN': {
    inviteEyebrow: 'BEYBLADE X ARENA · 官方赛事邀请卡',
    tournamentEyebrow: 'BEYBLADE X ARENA · 赛事战报',
    hostedBy: '主办方',
    formatAndCapacity: '赛制与名额',
    joinCodeLabel: '参赛代码 JOIN CODE',
    scanHint: '扫描 QR 或访问 /join/',
    seatsLeft: (reg, cap, left) => `${reg} / ${cap} 席 · 剩余 ${left} 名额`,
    seatsFull: (reg, cap, wl) => `已满 (${reg}/${cap}) · 候补顺位 #${wl}`,
    stadiumsUnit: '对战盘',
    playersUnit: '名选手',
    defaultFee: '现场免费 / 店铺签到',
    podiumHeader: '最终三甲 PODIUM',
    liveArenaHeader: '现场赛况 LIVE ARENA',
    roundLabel: (cur, total) => (total > 0 ? `第 ${cur} / ${total} 轮` : '实时进行中'),
    statuses: {
      REGISTRATION_OPEN: '正在接受报名',
      CHECK_IN: '现场签到中',
      SWISS: '瑞士轮进行中',
      PHASE_2_UNLOCK_WINDOW: '决赛换阵窗口',
      TOPCUT: '决赛淘汰进行中',
      COMPLETED: '赛事已完赛',
    },
    fontFamily: 'Microsoft YaHei, PingFang SC, Noto Sans CJK SC, Segoe UI, sans-serif',
    defaultFontFamily: 'Microsoft YaHei',
  },
  en: {
    inviteEyebrow: 'BEYBLADE X ARENA · OFFICIAL INVITE',
    tournamentEyebrow: 'BEYBLADE X ARENA · TOURNAMENT',
    hostedBy: 'Hosted by',
    formatAndCapacity: 'FORMAT & CAPACITY',
    joinCodeLabel: 'JOIN CODE',
    scanHint: 'Scan QR or open /join/',
    seatsLeft: (reg, cap, left) => `${reg} / ${cap} SEATS · ${left} LEFT`,
    seatsFull: (reg, cap, wl) => `FULL (${reg}/${cap}) · WAITLIST #${wl}`,
    stadiumsUnit: 'STADIUMS',
    playersUnit: 'BLADERS',
    defaultFee: 'Free / On-site shop check-in',
    podiumHeader: 'FINAL PODIUM',
    liveArenaHeader: 'LIVE ARENA STATUS',
    roundLabel: (cur, total) => (total > 0 ? `ROUND ${cur} / ${total}` : 'LIVE IN PROGRESS'),
    statuses: {
      REGISTRATION_OPEN: 'REGISTRATION OPEN',
      CHECK_IN: 'CHECK-IN OPEN',
      SWISS: 'SWISS LIVE',
      PHASE_2_UNLOCK_WINDOW: 'TOP CUT DECK SWAP',
      TOPCUT: 'TOP CUT LIVE',
      COMPLETED: 'COMPLETED',
    },
    fontFamily: 'Segoe UI, Microsoft JhengHei, Arial, sans-serif',
    defaultFontFamily: 'Segoe UI',
  },
  ja: {
    inviteEyebrow: 'BEYBLADE X ARENA · 公式大会招待',
    tournamentEyebrow: 'BEYBLADE X ARENA · 大会レポート',
    hostedBy: '主催',
    formatAndCapacity: 'フォーマット＆定員',
    joinCodeLabel: '参加コード JOIN CODE',
    scanHint: 'QRまたは /join/',
    seatsLeft: (reg, cap, left) => `${reg} / ${cap} 枠 · 残り ${left} 枠`,
    seatsFull: (reg, cap, wl) => `満員 (${reg}/${cap}) · キャンセル待ち #${wl}`,
    stadiumsUnit: 'スタジアム',
    playersUnit: '名参加',
    defaultFee: '無料 / 現地受付',
    podiumHeader: '最終表彰台 TOP 3',
    liveArenaHeader: 'ライブ開催状況',
    roundLabel: (cur, total) => (total > 0 ? `第 ${cur} / ${total} ラウンド` : '開催中'),
    statuses: {
      REGISTRATION_OPEN: 'エントリー受付中',
      CHECK_IN: 'チェックイン中',
      SWISS: 'スイスドロー進行中',
      PHASE_2_UNLOCK_WINDOW: '決勝デッキ変更中',
      TOPCUT: '決勝トーナメント中',
      COMPLETED: '大会終了',
    },
    fontFamily: 'Yu Gothic, Yu Gothic UI, Meiryo, Noto Sans CJK JP, Microsoft JhengHei, sans-serif',
    defaultFontFamily: 'Yu Gothic',
  },
  th: {
    inviteEyebrow: 'BEYBLADE X ARENA · บัตรเชิญการแข่งขัน',
    tournamentEyebrow: 'BEYBLADE X ARENA · รายงานการแข่งขัน',
    hostedBy: 'ผู้จัดงาน',
    formatAndCapacity: 'รูปแบบและจำนวนที่นั่ง',
    joinCodeLabel: 'รหัสเข้าร่วม JOIN CODE',
    scanHint: 'สแกน QR หรือเข้า /join/',
    seatsLeft: (reg, cap, left) => `${reg} / ${cap} ที่นั่ง · ว่าง ${left}`,
    seatsFull: (reg, cap, wl) => `เต็มแล้ว (${reg}/${cap}) · คิวสำรอง #${wl}`,
    stadiumsUnit: 'สนามแข่ง',
    playersUnit: 'ผู้เข้าแข่งขัน',
    defaultFee: 'ฟรี / ลงทะเบียนหน้างาน',
    podiumHeader: 'ผู้ชนะ 3 อันดับแรก PODIUM',
    liveArenaHeader: 'สถานะสนามแข่ง LIVE',
    roundLabel: (cur, total) => (total > 0 ? `รอบที่ ${cur} / ${total}` : 'กำลังแข่งขัน'),
    statuses: {
      REGISTRATION_OPEN: 'เปิดรับสมัคร',
      CHECK_IN: 'เปิดเช็กอินหน้างาน',
      SWISS: 'กำลังแข่งรอบ Swiss',
      PHASE_2_UNLOCK_WINDOW: 'ช่วงสลับเด็กรอบชิง',
      TOPCUT: 'กำลังแข่งรอบ Top Cut',
      COMPLETED: 'จบการแข่งขันแล้ว',
    },
    fontFamily: 'Leelawadee UI, Tahoma, Noto Sans Thai, Microsoft JhengHei, sans-serif',
    defaultFontFamily: 'Leelawadee UI',
  },
};

// Bounded in-memory LRU cache for rasterized 1200x630 PNG OG buffers
const MAX_OG_PNG_CACHE = 128;
const ogPngCache = new Map<string, Buffer>();

function getCachedPng(key: string): Buffer | null {
  const hit = ogPngCache.get(key);
  if (!hit) return null;
  ogPngCache.delete(key);
  ogPngCache.set(key, hit);
  return hit;
}

function setCachedPng(key: string, png: Buffer): void {
  if (ogPngCache.has(key)) {
    ogPngCache.delete(key);
  } else if (ogPngCache.size >= MAX_OG_PNG_CACHE) {
    const oldest = ogPngCache.keys().next().value;
    if (oldest !== undefined) {
      ogPngCache.delete(oldest);
    }
  }
  ogPngCache.set(key, png);
}

export function clearOgPngCache(): void {
  ogPngCache.clear();
}

const LOCALE_FONT_CANDIDATES: Record<OgLocale, readonly string[]> = {
  'zh-HK': [
    'C:/Windows/Fonts/msjhbd.ttc',
    'C:/Windows/Fonts/consolab.ttf',
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',
    '/usr/share/fonts/truetype/noto/NotoSansTC-Bold.ttf',
    '/System/Library/Fonts/PingFang.ttc',
  ],
  'zh-TW': [
    'C:/Windows/Fonts/msjhbd.ttc',
    'C:/Windows/Fonts/consolab.ttf',
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',
    '/usr/share/fonts/truetype/noto/NotoSansTC-Bold.ttf',
    '/System/Library/Fonts/PingFang.ttc',
  ],
  'zh-CN': [
    'C:/Windows/Fonts/msyhbd.ttc',
    'C:/Windows/Fonts/consolab.ttf',
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',
    '/usr/share/fonts/truetype/noto/NotoSansSC-Bold.ttf',
    '/System/Library/Fonts/PingFang.ttc',
  ],
  en: [
    'C:/Windows/Fonts/segoeuib.ttf',
    'C:/Windows/Fonts/msjhbd.ttc',
    'C:/Windows/Fonts/consolab.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',
    '/System/Library/Fonts/Helvetica.ttc',
  ],
  ja: [
    'C:/Windows/Fonts/YuGothB.ttc',
    'C:/Windows/Fonts/msjhbd.ttc',
    'C:/Windows/Fonts/consolab.ttf',
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',
    '/usr/share/fonts/truetype/noto/NotoSansJP-Bold.ttf',
    '/System/Library/Fonts/Hiragino Sans GB.ttc',
  ],
  th: [
    'C:/Windows/Fonts/LeelawUI.ttf',
    'C:/Windows/Fonts/msjhbd.ttc',
    'C:/Windows/Fonts/consolab.ttf',
    '/usr/share/fonts/truetype/noto/NotoSansThai-Bold.ttf',
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',
    '/System/Library/Fonts/Thonburi.ttc',
  ],
};

const resolvedLocaleFonts = new Map<OgLocale, string[]>();

function resolveLocaleFontFiles(locale: OgLocale): string[] {
  const cached = resolvedLocaleFonts.get(locale);
  if (cached) return cached;
  const found: string[] = [];
  for (const candidate of LOCALE_FONT_CANDIDATES[locale]) {
    if (fs.existsSync(candidate)) {
      found.push(candidate);
      if (found.length >= 3) break;
    }
  }
  resolvedLocaleFonts.set(locale, found);
  return found;
}

async function rasterizeSvgToPng(svg: string, locale: OgLocale): Promise<Buffer> {
  const copy = OG_COPY[locale];
  const fontFiles = resolveLocaleFontFiles(locale);
  const rendered = await renderAsync(svg, {
    fitTo: { mode: 'width', value: 1200 },
    font:
      fontFiles.length > 0
        ? {
            loadSystemFonts: false,
            fontFiles,
            defaultFontFamily: copy.defaultFontFamily,
            sansSerifFamily: copy.defaultFontFamily,
            monospaceFamily: 'Consolas',
          }
        : {
            loadSystemFonts: true,
            defaultFontFamily: copy.defaultFontFamily,
            sansSerifFamily: copy.defaultFontFamily,
            monospaceFamily: 'Consolas',
          },
  });
  return Buffer.from(rendered.asPng());
}

export function renderJoinOgSvg(
  preview: JoinPreviewResponse,
  lang: OgLocale = 'zh-HK',
): string {
  const copy = OG_COPY[lang];
  const font = copy.fontFamily;
  const title = escapeXml(truncateText(preview.name, 42));
  const cityVenue = escapeXml(
    truncateText(
      preview.venueAddress ? `${preview.city} · ${preview.venueAddress}` : preview.city,
      58,
    ),
  );
  const organizer = escapeXml(truncateText(`${copy.hostedBy}: ${preview.organizerName}`, 48));
  const code = escapeXml(preview.joinCode);
  const statusLabel = escapeXml(copy.statuses[preview.status]);
  const seatsLabel = escapeXml(
    preview.seatsRemaining > 0
      ? copy.seatsLeft(preview.registeredCount, preview.seatCap, preview.seatsRemaining)
      : copy.seatsFull(preview.registeredCount, preview.seatCap, preview.waitlistCount + 1),
  );
  const formatSummary = escapeXml(
    `${preview.matchFormat} · ${preview.stadiumCount} ${copy.stadiumsUnit} · ${preview.topCutConfig.format}`,
  );
  const feeLine = escapeXml(truncateText(preview.onSiteFeeNote ?? copy.defaultFee, 44));
  const scanLine = escapeXml(`${copy.scanHint}${preview.joinCode}`);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${title}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#090D16" />
      <stop offset="55%" stop-color="#11182A" />
      <stop offset="100%" stop-color="#0B1220" />
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#38BDF8" />
      <stop offset="55%" stop-color="#818CF8" />
      <stop offset="100%" stop-color="#F59E0B" />
    </linearGradient>
    <radialGradient id="orb" cx="85%" cy="18%" r="48%">
      <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.28" />
      <stop offset="100%" stop-color="#38BDF8" stop-opacity="0" />
    </radialGradient>
  </defs>

  <rect width="1200" height="630" fill="url(#bg)" />
  <rect width="1200" height="630" fill="url(#orb)" />
  <rect x="0" y="0" width="1200" height="8" fill="url(#accent)" />

  <circle cx="1010" cy="145" r="195" fill="none" stroke="#38BDF8" stroke-opacity="0.16" stroke-width="2" />
  <circle cx="1010" cy="145" r="135" fill="none" stroke="#F59E0B" stroke-opacity="0.22" stroke-width="1.5" stroke-dasharray="6 8" />

  <text x="64" y="84" fill="#38BDF8" font-family="${font}" font-size="22" font-weight="700" letter-spacing="3">${escapeXml(copy.inviteEyebrow)}</text>
  <rect x="64" y="108" width="320" height="42" rx="21" fill="#1E293B" stroke="#38BDF8" stroke-opacity="0.6" />
  <text x="86" y="136" fill="#E0F2FE" font-family="${font}" font-size="18" font-weight="700">${statusLabel}</text>

  <text x="64" y="228" fill="#F8FAFC" font-family="${font}" font-size="44" font-weight="800">${title}</text>
  <text x="64" y="282" fill="#CBD5E1" font-family="${font}" font-size="24" font-weight="500">${cityVenue}</text>
  <text x="64" y="324" fill="#94A3B8" font-family="${font}" font-size="21">${organizer}</text>

  <rect x="64" y="376" width="660" height="184" rx="20" fill="#0F172A" fill-opacity="0.92" stroke="#334155" stroke-width="1.5" />
  <text x="92" y="422" fill="#38BDF8" font-family="${font}" font-size="18" font-weight="700">${escapeXml(copy.formatAndCapacity)}</text>
  <text x="92" y="464" fill="#F8FAFC" font-family="${font}" font-size="23" font-weight="700">${formatSummary}</text>
  <text x="92" y="504" fill="#FBBF24" font-family="${font}" font-size="22" font-weight="700">${seatsLabel}</text>
  <text x="92" y="540" fill="#94A3B8" font-family="${font}" font-size="18">${feeLine}</text>

  <rect x="758" y="376" width="378" height="184" rx="20" fill="#FFFFFF" />
  <text x="790" y="424" fill="#0F172A" font-family="${font}" font-size="18" font-weight="700">${escapeXml(copy.joinCodeLabel)}</text>
  <text x="790" y="492" fill="#0F172A" font-family="Consolas, Menlo, monospace" font-size="44" font-weight="800" letter-spacing="3">${code}</text>
  <text x="790" y="534" fill="#475569" font-family="${font}" font-size="17" font-weight="600">${scanLine}</text>
</svg>`;
}

export async function renderJoinOgPng(
  preview: JoinPreviewResponse,
  updatedAt: string,
  rawLang?: string | null,
): Promise<Buffer> {
  const lang = normalizeOgLocale(rawLang);
  const cacheKey = `join:${preview.joinCode}:${updatedAt}:${lang}`;
  const cached = getCachedPng(cacheKey);
  if (cached) return cached;

  const svg = renderJoinOgSvg(preview, lang);
  const png = await rasterizeSvgToPng(svg, lang);
  setCachedPng(cacheKey, png);
  return png;
}

export function renderTournamentOgSvg(
  detail: TournamentDetailResponse,
  lang: OgLocale = 'zh-HK',
): string {
  const copy = OG_COPY[lang];
  const font = copy.fontFamily;
  const t = detail.tournament;
  const title = escapeXml(truncateText(t.name, 42));
  const cityVenue = escapeXml(
    truncateText(t.venueAddress ? `${t.city} · ${t.venueAddress}` : t.city, 58),
  );
  const organizer = escapeXml(truncateText(`${copy.hostedBy}: ${t.organizerName}`, 48));
  const statusLabel = escapeXml(copy.statuses[t.status]);
  const roundText = escapeXml(copy.roundLabel(t.currentSwissRound, t.swissRounds));
  const formatSummary = escapeXml(
    `${t.matchFormat ?? '3ON3_4_7'} · ${t.playerCount} ${copy.playersUnit} · ${t.stadiumCount} ${copy.stadiumsUnit}`,
  );
  const code = escapeXml(t.joinCode);

  const isCompleted = t.status === 'COMPLETED' && detail.unifiedFinalRankings.length > 0;
  const top3 = detail.unifiedFinalRankings.slice(0, 3);

  let rightCard = '';
  if (isCompleted) {
    const medalColors = ['#F59E0B', '#CBD5E1', '#D97706'];
    const medalLabels = ['1ST', '2ND', '3RD'];
    const rows = top3
      .map((row, idx) => {
        const y = 456 + idx * 36;
        const pName = escapeXml(truncateText(row.playerName, 18));
        return `<text x="790" y="${y}" fill="${medalColors[idx]}" font-family="${font}" font-size="18" font-weight="800">${medalLabels[idx]}</text>
  <text x="854" y="${y}" fill="#F8FAFC" font-family="${font}" font-size="20" font-weight="700">${pName}</text>`;
      })
      .join('\n  ');
    rightCard = `<rect x="758" y="376" width="378" height="184" rx="20" fill="#0F172A" stroke="#F59E0B" stroke-opacity="0.7" stroke-width="2" />
  <text x="790" y="418" fill="#FBBF24" font-family="${font}" font-size="18" font-weight="700">${escapeXml(copy.podiumHeader)}</text>
  ${rows}`;
  } else {
    const activeLine = escapeXml(
      `${t.activeStadiumCount} / ${t.stadiumCount} ${copy.stadiumsUnit} · ${t.playerCount} / ${t.seatCap}`,
    );
    rightCard = `<rect x="758" y="376" width="378" height="184" rx="20" fill="#0F172A" stroke="#38BDF8" stroke-opacity="0.7" stroke-width="2" />
  <text x="790" y="420" fill="#38BDF8" font-family="${font}" font-size="18" font-weight="700">${escapeXml(copy.liveArenaHeader)}</text>
  <text x="790" y="468" fill="#F8FAFC" font-family="${font}" font-size="24" font-weight="800">${roundText}</text>
  <text x="790" y="508" fill="#FBBF24" font-family="${font}" font-size="20" font-weight="700">${activeLine}</text>
  <text x="790" y="542" fill="#94A3B8" font-family="Consolas, Menlo, monospace" font-size="18" font-weight="700">CODE: ${code}</text>`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-label="${title}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#090D16" />
      <stop offset="55%" stop-color="#11182A" />
      <stop offset="100%" stop-color="#0B1220" />
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#38BDF8" />
      <stop offset="50%" stop-color="#818CF8" />
      <stop offset="100%" stop-color="#F59E0B" />
    </linearGradient>
    <radialGradient id="orb" cx="85%" cy="18%" r="48%">
      <stop offset="0%" stop-color="#818CF8" stop-opacity="0.28" />
      <stop offset="100%" stop-color="#818CF8" stop-opacity="0" />
    </radialGradient>
  </defs>

  <rect width="1200" height="630" fill="url(#bg)" />
  <rect width="1200" height="630" fill="url(#orb)" />
  <rect x="0" y="0" width="1200" height="8" fill="url(#accent)" />

  <circle cx="1010" cy="145" r="195" fill="none" stroke="#818CF8" stroke-opacity="0.18" stroke-width="2" />
  <circle cx="1010" cy="145" r="135" fill="none" stroke="#F59E0B" stroke-opacity="0.22" stroke-width="1.5" stroke-dasharray="6 8" />

  <text x="64" y="84" fill="#38BDF8" font-family="${font}" font-size="22" font-weight="700" letter-spacing="3">${escapeXml(copy.tournamentEyebrow)}</text>
  <rect x="64" y="108" width="320" height="42" rx="21" fill="#1E293B" stroke="#818CF8" stroke-opacity="0.7" />
  <text x="86" y="136" fill="#E0F2FE" font-family="${font}" font-size="18" font-weight="700">${statusLabel}</text>

  <text x="64" y="228" fill="#F8FAFC" font-family="${font}" font-size="44" font-weight="800">${title}</text>
  <text x="64" y="282" fill="#CBD5E1" font-family="${font}" font-size="24" font-weight="500">${cityVenue}</text>
  <text x="64" y="324" fill="#94A3B8" font-family="${font}" font-size="21">${organizer}</text>

  <rect x="64" y="376" width="660" height="184" rx="20" fill="#0F172A" fill-opacity="0.92" stroke="#334155" stroke-width="1.5" />
  <text x="92" y="422" fill="#38BDF8" font-family="${font}" font-size="18" font-weight="700">${escapeXml(copy.formatAndCapacity)}</text>
  <text x="92" y="464" fill="#F8FAFC" font-family="${font}" font-size="23" font-weight="700">${formatSummary}</text>
  <text x="92" y="506" fill="#FBBF24" font-family="${font}" font-size="21" font-weight="700">${escapeXml(t.topCutConfig.format)} · ${roundText}</text>
  <text x="92" y="540" fill="#94A3B8" font-family="${font}" font-size="18">${escapeXml(truncateText(t.onSiteFeeNote ?? copy.defaultFee, 44))}</text>

  ${rightCard}
</svg>`;
}

export async function renderTournamentOgPng(
  detail: TournamentDetailResponse,
  rawLang?: string | null,
): Promise<Buffer> {
  const lang = normalizeOgLocale(rawLang);
  const cacheKey = `tournament:${detail.tournament.id}:${detail.tournament.updatedAt}:${lang}`;
  const cached = getCachedPng(cacheKey);
  if (cached) return cached;

  const svg = renderTournamentOgSvg(detail, lang);
  const png = await rasterizeSvgToPng(svg, lang);
  setCachedPng(cacheKey, png);
  return png;
}

export function renderJoinOgHtml(
  preview: JoinPreviewResponse,
  origin: string = resolvePublicAppOrigin(),
  rawLang?: string | null,
): string {
  const lang = normalizeOgLocale(rawLang);
  const safeOrigin = origin.replace(/\/+$/, '');
  const title = escapeXml(`${preview.name} | Beyblade X Arena`);
  const description = escapeXml(
    `${preview.city} · ${preview.registeredCount}/${preview.seatCap} seats · ${preview.stadiumCount} stadiums · Join Code ${preview.joinCode}${
      preview.onSiteFeeNote ? ` · ${preview.onSiteFeeNote}` : ''
    }`,
  );
  const canonicalUrl = escapeXml(`${safeOrigin}/join/${preview.joinCode}`);
  const ogImageUrl = escapeXml(`${safeOrigin}/og/join/${preview.joinCode}.png?lang=${lang}`);
  const safeName = escapeXml(preview.name);
  const safeCode = escapeXml(preview.joinCode);
  const safeCity = escapeXml(preview.city);
  const safeFee = escapeXml(preview.onSiteFeeNote ?? OG_COPY[lang].defaultFee);

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <meta name="description" content="${description}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Beyblade X Arena" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${description}" />
  <meta property="og:url" content="${canonicalUrl}" />
  <meta property="og:image" content="${ogImageUrl}" />
  <meta property="og:image:type" content="image/png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${title}" />
  <meta name="twitter:description" content="${description}" />
  <meta name="twitter:image" content="${ogImageUrl}" />
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #090d16; color: #f8fafc; display: grid; place-items: center; min-height: 100vh; padding: 24px; }
    .card { max-width: 560px; width: 100%; background: #11182a; border: 1px solid #334155; border-radius: 20px; padding: 28px; box-shadow: 0 24px 60px rgba(0,0,0,0.45); }
    .eyebrow { color: #38bdf8; font-size: 12px; letter-spacing: 0.18em; font-weight: 700; text-transform: uppercase; }
    h1 { margin: 12px 0 8px; font-size: 26px; line-height: 1.25; }
    .meta { color: #cbd5e1; font-size: 15px; line-height: 1.6; }
    .code { display: inline-block; margin-top: 16px; background: #ffffff; color: #0f172a; padding: 10px 18px; border-radius: 12px; font-family: ui-monospace, SFMono-Regular, monospace; font-size: 24px; font-weight: 800; letter-spacing: 0.1em; }
    .preview-img { width: 100%; height: auto; border-radius: 12px; margin-top: 18px; border: 1px solid #1e293b; }
  </style>
</head>
<body>
  <main class="card">
    <div class="eyebrow">${escapeXml(OG_COPY[lang].inviteEyebrow)}</div>
    <h1>${safeName}</h1>
    <p class="meta">${safeCity} · ${preview.registeredCount}/${preview.seatCap} (${preview.seatsRemaining} left) · ${safeFee}</p>
    <div class="code">${safeCode}</div>
    <img class="preview-img" src="${ogImageUrl}" alt="${safeName}" width="1200" height="630" />
  </main>
</body>
</html>`;
}

export function renderTournamentOgHtml(
  detail: TournamentDetailResponse,
  origin: string = resolvePublicAppOrigin(),
  rawLang?: string | null,
): string {
  const lang = normalizeOgLocale(rawLang);
  const copy = OG_COPY[lang];
  const t = detail.tournament;
  const safeOrigin = origin.replace(/\/+$/, '');
  const title = escapeXml(`${t.name} | Beyblade X Arena`);
  const top3Text =
    t.status === 'COMPLETED' && detail.unifiedFinalRankings.length > 0
      ? ` · Top 3: ${detail.unifiedFinalRankings
          .slice(0, 3)
          .map((r, i) => `#${i + 1} ${r.playerName}`)
          .join(', ')}`
      : '';
  const description = escapeXml(
    `${t.city} · ${copy.statuses[t.status]} · ${t.playerCount} players · ${t.stadiumCount} stadiums${top3Text}`,
  );
  const canonicalUrl = escapeXml(`${safeOrigin}/tournaments/${t.id}`);
  const ogImageUrl = escapeXml(`${safeOrigin}/og/tournaments/${t.id}.png?lang=${lang}`);
  const safeName = escapeXml(t.name);
  const safeCity = escapeXml(t.city);

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <meta name="description" content="${description}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Beyblade X Arena" />
  <meta property="og:title" content="${title}" />
  <meta property="og:description" content="${description}" />
  <meta property="og:url" content="${canonicalUrl}" />
  <meta property="og:image" content="${ogImageUrl}" />
  <meta property="og:image:type" content="image/png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${title}" />
  <meta name="twitter:description" content="${description}" />
  <meta name="twitter:image" content="${ogImageUrl}" />
  <style>
    body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #090d16; color: #f8fafc; display: grid; place-items: center; min-height: 100vh; padding: 24px; }
    .card { max-width: 600px; width: 100%; background: #11182a; border: 1px solid #334155; border-radius: 20px; padding: 28px; box-shadow: 0 24px 60px rgba(0,0,0,0.45); }
    .eyebrow { color: #38bdf8; font-size: 12px; letter-spacing: 0.18em; font-weight: 700; text-transform: uppercase; }
    h1 { margin: 12px 0 8px; font-size: 26px; line-height: 1.25; }
    .meta { color: #cbd5e1; font-size: 15px; line-height: 1.6; }
    .preview-img { width: 100%; height: auto; border-radius: 12px; margin-top: 18px; border: 1px solid #1e293b; }
  </style>
</head>
<body>
  <main class="card">
    <div class="eyebrow">${escapeXml(copy.tournamentEyebrow)}</div>
    <h1>${safeName}</h1>
    <p class="meta">${safeCity} · ${escapeXml(copy.statuses[t.status])} · ${t.playerCount}/${t.seatCap}</p>
    <img class="preview-img" src="${ogImageUrl}" alt="${safeName}" width="1200" height="630" />
  </main>
</body>
</html>`;
}
