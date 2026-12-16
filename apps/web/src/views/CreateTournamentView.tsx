import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  Buildings,
  CalendarBlank,
  CaretDown,
  CheckCircle,
  Clock,
  GitBranch,
  GlobeHemisphereEast,
  Lightning,
  LockKey,
  MagnifyingGlass,
  MapPin,
  Medal,
  QrCode,
  RocketLaunch,
  Shield,
  ShieldCheck,
  Skull,
  SlidersHorizontal,
  Sparkle,
  Storefront,
  Trophy,
  Warning,
  X,
} from '@phosphor-icons/react';
import {
  buildWizardRecommendation,
  computeRoundRobinSummary,
  createDefaultWizardAnswers,
  estimateTournamentMakespan,
  getLegalFormatsForCut,
  getLegalTopCutOptions,
  getPlayerCountChips,
  getWizardActiveSteps,
  normalizeWizardAnswers,
  wizardAnswersToTopCutConfig,
  type CommunityEventTier,
  type DeckVisibilityPolicy,
  type GrandFinalsPolicy,
  type MakespanEstimate,
  type MakespanMitigation,
  type WizardAdjustment,
  type WizardAnswers,
  type WizardDiscoveryMode,
  type WizardEntryStage,
  type WizardMatchFormat,
  type WizardRecommendationResult,
  type WizardSeedingMode,
  type WizardStepId,
  type WizardTopCutFormat,
} from '@beyblade-x/domain';
import { api } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';
import { useI18n, type AppLocale } from '../lib/i18n.tsx';
import type { InvitePosterInput } from '../lib/posterGenerator.ts';
import type { ClubSummaryLite, StoreListing, WizardAdviseResponse } from '../lib/types.ts';
import { QrPosterSheet } from '../components/QrPosterSheet.tsx';

interface CreateTournamentViewProps {
  initialMode?: 'custom' | 'wizard';
  onNavigate: (path: string) => void;
}

const COMMUNITY_TIERS: CommunityEventTier[] = ['GP', 'G1', 'G2', 'G3', 'S1'];

const REGION_TIMEZONE_MAP: Record<string, string> = {
  HK: 'Asia/Hong_Kong',
  TW: 'Asia/Taipei',
  JP: 'Asia/Tokyo',
  TH: 'Asia/Bangkok',
  SG: 'Asia/Singapore',
  KR: 'Asia/Seoul',
  MY: 'Asia/Kuala_Lumpur',
  CN: 'Asia/Shanghai',
  UK: 'Europe/London',
  GB: 'Europe/London',
  US: 'America/New_York',
  AU: 'Australia/Sydney',
};

const CITY_GEO_FALLBACKS: Array<{
  keywords: string[];
  city: string;
  countryCode: string;
  timezone: string;
  lat: number;
  lng: number;
}> = [
  { keywords: ['hong kong', '香港', '旺角', '觀塘', '深水埗', '灣仔'], city: 'Hong Kong', countryCode: 'HK', timezone: 'Asia/Hong_Kong', lat: 22.3193, lng: 114.1694 },
  { keywords: ['tokyo', '東京', '秋葉原', 'akiba', 'shinjuku', '涉谷'], city: 'Tokyo', countryCode: 'JP', timezone: 'Asia/Tokyo', lat: 35.6984, lng: 139.7731 },
  { keywords: ['osaka', '大阪', '難波'], city: 'Osaka', countryCode: 'JP', timezone: 'Asia/Tokyo', lat: 34.6655, lng: 135.5023 },
  { keywords: ['taipei', '台北', '臺北', '新北'], city: 'Taipei', countryCode: 'TW', timezone: 'Asia/Taipei', lat: 25.033, lng: 121.5654 },
  { keywords: ['taichung', '台中', '臺中'], city: 'Taichung', countryCode: 'TW', timezone: 'Asia/Taipei', lat: 24.1477, lng: 120.6736 },
  { keywords: ['kaohsiung', '高雄'], city: 'Kaohsiung', countryCode: 'TW', timezone: 'Asia/Taipei', lat: 22.6273, lng: 120.3014 },
  { keywords: ['bangkok', '曼谷'], city: 'Bangkok', countryCode: 'TH', timezone: 'Asia/Bangkok', lat: 13.7563, lng: 100.5018 },
  { keywords: ['singapore', '新加坡'], city: 'Singapore', countryCode: 'SG', timezone: 'Asia/Singapore', lat: 1.3521, lng: 103.8198 },
  { keywords: ['seoul', '首爾', '弘大'], city: 'Seoul', countryCode: 'KR', timezone: 'Asia/Seoul', lat: 37.5665, lng: 126.978 },
  { keywords: ['kuala lumpur', '吉隆坡'], city: 'Kuala Lumpur', countryCode: 'MY', timezone: 'Asia/Kuala_Lumpur', lat: 3.139, lng: 101.6869 },
  { keywords: ['shenzhen', '深圳'], city: 'Shenzhen', countryCode: 'CN', timezone: 'Asia/Shanghai', lat: 22.5431, lng: 114.0579 },
  { keywords: ['shanghai', '上海'], city: 'Shanghai', countryCode: 'CN', timezone: 'Asia/Shanghai', lat: 31.2304, lng: 121.4737 },
  { keywords: ['guangzhou', '廣州'], city: 'Guangzhou', countryCode: 'CN', timezone: 'Asia/Shanghai', lat: 23.1291, lng: 113.2644 },
  { keywords: ['london', '倫敦'], city: 'London', countryCode: 'GB', timezone: 'Europe/London', lat: 51.5072, lng: -0.1276 },
  { keywords: ['sydney', '雪梨', '悉尼'], city: 'Sydney', countryCode: 'AU', timezone: 'Australia/Sydney', lat: -33.8688, lng: 151.2093 },
];

function inferTimezoneFromStore(region?: string, countryCode?: string): string {
  const r = (region ?? '').toUpperCase();
  const cc = (countryCode ?? '').toUpperCase();
  return REGION_TIMEZONE_MAP[r] ?? REGION_TIMEZONE_MAP[cc] ?? 'Asia/Hong_Kong';
}

function getDefaultLocalDateTimeValue(): string {
  const now = new Date();
  const target = new Date(now.getTime());
  const daysUntilSat = (6 - target.getDay() + 7) % 7 || 7;
  target.setDate(target.getDate() + daysUntilSat);
  target.setHours(14, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T${pad(target.getHours())}:${pad(target.getMinutes())}`;
}

function localDateTimeToIso(localVal: string): string | null {
  const trimmed = localVal.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function formatReadableStartTime(
  isoOrLocal: string | null,
  locale: AppLocale = 'zh-HK',
): string | null {
  if (!isoOrLocal) return null;
  const d = new Date(isoOrLocal);
  if (Number.isNaN(d.getTime())) return isoOrLocal;
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

const ENTRY_STAGE_LABELS: Record<WizardEntryStage, { title: string; desc: string }> = {
  SWISS_TO_TOPCUT: {
    title: '瑞士輪晉級淘汰賽',
    desc: '標準多輪瑞士積分，取上位種子晉級淘汰賽決出冠軍。',
  },
  TIMED_RANKED_TO_TOPCUT: {
    title: '限時積分排位賽',
    desc: '於限定時間內自由配對累計 ELO 積分，取前段班進入淘汰賽。',
  },
  DIRECT_ELIM: {
    title: '直接單敗 / 雙敗淘汰',
    desc: '免預賽立即開打淘汰樹，建議使用 2 的次方人數以達零輪空。',
  },
  ROUND_ROBIN: {
    title: '單循環賽 (3–16 人 · 每人互打一次)',
    desc: '3–16 人門店交流與親友聚會首選，Berger 循環配對保證每人互打一次、零重複對局。',
  },
};

const FORMAT_LABELS: Record<WizardTopCutFormat, string> = {
  SPLIT_START_DE: '分層雙敗復活甲（上位復活甲 + 下位單敗）',
  DOUBLE_ELIM: '標準雙敗淘汰（全員復活甲）',
  SINGLE_ELIM: '單敗淘汰',
  AFL_FINAL_EIGHT: '澳洲 AFL 八強賽制（4上4下無重賽）',
  NONE: '純循環積分賽（無淘汰樹）',
};

const FORMAT_SHORT_LABELS: Record<WizardTopCutFormat, string> = {
  SPLIT_START_DE: '分層雙敗復活甲',
  DOUBLE_ELIM: '標準雙敗淘汰',
  SINGLE_ELIM: '單敗淘汰',
  AFL_FINAL_EIGHT: '澳洲 AFL 八強',
  NONE: '純循環積分賽',
};

const GRAND_FINALS_LABELS: Record<GrandFinalsPolicy, string> = {
  BRACKET_RESET: '完整復活甲重置戰（下位勝者需贏兩盤）',
  SINGLE_SET_ADVANTAGE: '單局總決賽（上位冠軍先手 +1 分優勢）',
};

const SEEDING_LABELS: Record<WizardSeedingMode, string> = {
  STANDINGS: '依預賽排名自動排種',
  RANDOM: '隨機抽籤排種',
  GLICKO2: '依 Glicko-2 實力分排種',
};

const MATCH_FORMAT_OPTIONS: Array<{
  value: WizardMatchFormat;
  label: string;
  desc: string;
}> = [
  { value: '3ON3_4_7', label: '3on3 預賽 4 分 / 淘汰賽 7 分', desc: '官方大賽標準節奏' },
  { value: '3ON3_4_4', label: '3on3 全程 4 分制', desc: '緊湊快速，節省場地時間' },
  { value: '1ON1_4', label: '1on1 單顆 4 分制', desc: '新手友好，高週轉率' },
  { value: 'TEAM_2HP_RELAY', label: '團隊接力賽 (2HP)', desc: '社群團戰娛樂賽制' },
];

const MATCH_FORMAT_SHORT: Record<WizardMatchFormat, string> = {
  '3ON3_4_7': '3on3（4分 / 7分）',
  '3ON3_4_4': '3on3 全程 4 分',
  '1ON1_4': '1on1 單顆 4 分',
  TEAM_2HP_RELAY: '團隊接力賽',
};

interface OrganizerPreset {
  id: string;
  label: string;
  badge: string;
  defaultName: string;
  patch: Partial<WizardAnswers>;
}

const ORGANIZER_PRESETS: ReadonlyArray<OrganizerPreset> = [
  {
    id: 'rr-6',
    label: '6人 門店單循環 (5R · 15場)',
    badge: '單循環',
    defaultName: '觀塘 6 人單循環交流賽',
    patch: {
      entryStage: 'ROUND_ROBIN',
      playerCount: 6,
      seatCap: 6,
      topCutSize: 0,
      topCutFormat: 'NONE',
      stadiumCount: 2,
      matchFormat: '3ON3_4_4',
    },
  },
  {
    id: 'shop-16',
    label: '16人 門店快打 (4R→8強)',
    badge: '4上+4下',
    defaultName: '週末 16 人門店快打賽',
    patch: {
      entryStage: 'SWISS_TO_TOPCUT',
      playerCount: 16,
      seatCap: 16,
      swissRounds: 4,
      topCutSize: 8,
      topCutFormat: 'SPLIT_START_DE',
      grandFinalsPolicy: 'BRACKET_RESET',
      includeAdvancedCuts: false,
      stadiumCount: 4,
      matchFormat: '3ON3_4_7',
    },
  },
  {
    id: 'flagship-32',
    label: '32人 旗艦復活甲 (5R→16強 8U+8L)',
    badge: '旗艦推薦',
    defaultName: '32 人旗艦復活甲公開賽',
    patch: {
      entryStage: 'SWISS_TO_TOPCUT',
      playerCount: 32,
      seatCap: 32,
      swissRounds: 5,
      topCutSize: 16,
      topCutFormat: 'SPLIT_START_DE',
      grandFinalsPolicy: 'BRACKET_RESET',
      includeAdvancedCuts: false,
      stadiumCount: 6,
      matchFormat: '3ON3_4_7',
    },
  },
  {
    id: 'classic-35',
    label: '35人 經典公開賽 (5R→8強 4U+4L)',
    badge: '經典標準',
    defaultName: '旺角週六 35 人公開賽',
    patch: {
      entryStage: 'SWISS_TO_TOPCUT',
      playerCount: 35,
      seatCap: 35,
      swissRounds: 5,
      topCutSize: 8,
      topCutFormat: 'SPLIT_START_DE',
      grandFinalsPolicy: 'BRACKET_RESET',
      includeAdvancedCuts: false,
      stadiumCount: 4,
      matchFormat: '3ON3_4_7',
    },
  },
  {
    id: 'regional-64',
    label: '64人 區域大賽 (5R→16強 8U+8L)',
    badge: '大型錦標',
    defaultName: '64 人區域錦標大賽',
    patch: {
      entryStage: 'SWISS_TO_TOPCUT',
      playerCount: 64,
      seatCap: 64,
      swissRounds: 5,
      topCutSize: 16,
      topCutFormat: 'SPLIT_START_DE',
      grandFinalsPolicy: 'BRACKET_RESET',
      includeAdvancedCuts: false,
      stadiumCount: 8,
      matchFormat: '3ON3_4_7',
    },
  },
];

const DIFF_FIELD_LABELS_ZH: Partial<Record<keyof WizardAnswers, string>> = {
  entryStage: '初賽賽程結構',
  swissRounds: '瑞士輪數',
  timedMinutes: '限時排位時長',
  minMatchesToQualify: '最低晉級完賽場數',
  topCutSize: '晉級淘汰人數',
  topCutFormat: '淘汰樹賽制',
  grandFinalsPolicy: '總決賽復活甲政策',
  matchFormat: '單場計分制',
  seedingMode: '初始排種方式',
  allowPhase2Resubmit: '淘汰賽第二階段換裝',
  includeThirdPlace: '季軍賽設定',
};

function formatFieldValueZh(field: keyof WizardAnswers, value: unknown): string {
  if (field === 'entryStage' && typeof value === 'string' && value in ENTRY_STAGE_LABELS) {
    return ENTRY_STAGE_LABELS[value as WizardEntryStage].title;
  }
  if (field === 'topCutFormat' && typeof value === 'string' && value in FORMAT_SHORT_LABELS) {
    return FORMAT_SHORT_LABELS[value as WizardTopCutFormat];
  }
  if (field === 'grandFinalsPolicy' && typeof value === 'string' && value in GRAND_FINALS_LABELS) {
    return GRAND_FINALS_LABELS[value as GrandFinalsPolicy];
  }
  if (field === 'matchFormat' && typeof value === 'string' && value in MATCH_FORMAT_SHORT) {
    return MATCH_FORMAT_SHORT[value as WizardMatchFormat];
  }
  if (field === 'seedingMode' && typeof value === 'string' && value in SEEDING_LABELS) {
    return SEEDING_LABELS[value as WizardSeedingMode];
  }
  if (field === 'swissRounds' && typeof value === 'number') {
    return `${value} 輪`;
  }
  if (field === 'topCutSize' && typeof value === 'number') {
    return value === 0 ? '無淘汰賽' : `${value} 強`;
  }
  if (field === 'timedMinutes' && typeof value === 'number') {
    return `${value} 分鐘`;
  }
  if (field === 'minMatchesToQualify' && typeof value === 'number') {
    return `至少 ${value} 場`;
  }
  if (typeof value === 'boolean') {
    return value ? '開啟' : '關閉';
  }
  return String(value ?? '—');
}

function formatFormatDisplayWithSplit(answers: WizardAnswers): string {
  if (answers.topCutFormat === 'NONE' || answers.topCutSize === 0) {
    return '純循環積分賽';
  }
  const formatName = FORMAT_SHORT_LABELS[answers.topCutFormat];
  if (answers.topCutFormat === 'SPLIT_START_DE') {
    const split =
      answers.topCutSize === 16
        ? '8上+8下'
        : answers.topCutSize === 12
          ? '4上+8下'
          : answers.topCutSize === 8
            ? '4上+4下'
            : '2上+2下';
    return `${answers.topCutSize} 強${formatName} (${split})`;
  }
  if (answers.topCutFormat === 'SINGLE_ELIM' && answers.topCutSize >= 4 && answers.includeThirdPlace) {
    return `${answers.topCutSize} 強${formatName}（含季軍賽）`;
  }
  if (answers.topCutFormat === 'AFL_FINAL_EIGHT') {
    return '8 強澳洲 AFL 賽制（4上+4下）';
  }
  return `${answers.topCutSize} 強${formatName}`;
}

function formatAdjustmentZh(adj: WizardAdjustment): string {
  const label = DIFF_FIELD_LABELS_ZH[adj.field] ?? '賽事參數';
  const toText = formatFieldValueZh(adj.field, adj.to);
  return `已自動將「${label}」對齊為 ${toText}，以維持合法賽制結構。`;
}

function formatPhaseLabelZh(
  key: 'prelim' | 'phase2Unlock' | 'topCut',
  answers: WizardAnswers,
): string {
  if (key === 'prelim') {
    if (answers.entryStage === 'SWISS_TO_TOPCUT') {
      return `預賽階段 · ${answers.swissRounds} 輪瑞士積分（${answers.stadiumCount} 座賽道）`;
    }
    if (answers.entryStage === 'TIMED_RANKED_TO_TOPCUT') {
      return `預賽階段 · ${answers.timedMinutes} 分鐘限時排位（滿 ${answers.minMatchesToQualify} 場有效）`;
    }
    if (answers.entryStage === 'ROUND_ROBIN') {
      return `循環賽階段 · ${answers.playerCount} 人單循環積分`;
    }
    return '無預賽（直接進入淘汰樹）';
  }
  if (key === 'phase2Unlock') {
    return '淘汰賽前第二階段換裝與牌表鎖定窗口';
  }
  return `淘汰決賽 · ${formatFormatDisplayWithSplit(answers)}`;
}

function formatMakespanWarningsZh(answers: WizardAnswers, makespan: MakespanEstimate): string[] {
  const out: string[] = [];
  if (answers.entryStage === 'ROUND_ROBIN' && answers.playerCount > 12) {
    const total = Math.floor((answers.playerCount * (answers.playerCount - 1)) / 2);
    out.push(
      `${answers.playerCount} 人單循環將產生高達 ${total} 場預賽，極易嚴重超時；建議改用瑞士輪晉級淘汰賽。`,
    );
  }
  if (answers.entryStage === 'TIMED_RANKED_TO_TOPCUT' && answers.minMatchesToQualify < 4) {
    out.push(
      `最低完賽場數僅設 ${answers.minMatchesToQualify} 場，容易出現小樣本守分現象；建議設為 4 場以上。`,
    );
  }
  if (makespan.overtimeSeverity === 'RED') {
    out.push(
      makespan.venueTimeCapMinutes !== null
        ? `預估完賽時間（${makespan.minMinutes}–${makespan.maxMinutes} 分鐘）大幅超出 ${makespan.venueTimeCapMinutes} 分鐘場地時限，建議加開賽道或精簡賽制。`
        : `預估完賽時間（${makespan.minMinutes}–${makespan.maxMinutes} 分鐘）超過 5 小時單日上限，建議增加對戰盤或調整淘汰賽制。`,
    );
  } else if (makespan.overtimeSeverity === 'AMBER') {
    out.push(
      makespan.venueTimeCapMinutes !== null
        ? `高標完賽時間（${makespan.maxMinutes} 分鐘）可能逼近 ${makespan.venueTimeCapMinutes} 分鐘場地時限，建議保留緩衝或套用省時方案。`
        : `高標完賽時間（${makespan.maxMinutes} 分鐘）超過 4 小時，可考慮加開對戰盤或取消總決賽重置戰。`,
    );
  }
  return out;
}

function formatMitigationZh(m: MakespanMitigation): { title: string; desc: string } {
  if (m.id === 'switch-rr-to-swiss') {
    return {
      title: '改採瑞士輪晉級淘汰賽',
      desc: '大幅減少預賽總場數，避免單循環人數過多導致嚴重超時。',
    };
  }
  if (m.id.startsWith('add-stadiums-to-')) {
    const targetS = m.patch.stadiumCount ?? 6;
    return {
      title: `增加對戰盤至 ${targetS} 座賽道`,
      desc: `提升同時開打場次，顯著壓縮每輪波次等待時間。`,
    };
  }
  if (m.id === 'switch-top8-to-afl') {
    return {
      title: '八強改採澳洲 AFL 賽制（4上+4下）',
      desc: '固定 9 場 4 波次完賽，保留首輪上位復活甲且無總決賽加賽超時風險。',
    };
  }
  if (m.id === 'remove-gf-reset') {
    return {
      title: '總決賽改用單局優勢制（不打重置戰）',
      desc: '上位冠軍於總決賽直接獲得 +1 分領先優勢，省去額外加賽輪次。',
    };
  }
  if (m.id === 'switch-topcut-to-4pt') {
    return {
      title: '全程改用 3on3 四分制',
      desc: '將淘汰賽單場耗時從 8–10 分鐘縮短至 4.5–6 分鐘。',
    };
  }
  if (m.id.startsWith('switch-to-timed-')) {
    const mins = m.patch.timedMinutes ?? 60;
    return {
      title: `預賽改用 ${mins} 分鐘限時排位賽`,
      desc: `將預賽總時長鎖定在 ${mins} 分鐘內，搭配最低 4 場有效門檻防刷分。`,
    };
  }
  return { title: '套用省時優化方案', desc: '縮短整體完賽時間以符合現場場地節奏。' };
}

function formatRecommendationRationaleZh(rec: WizardRecommendationResult): string {
  const a = rec.recommendedAnswers;
  const ms = rec.recommendedMakespan;
  if (a.entryStage === 'ROUND_ROBIN') {
    const matches = Math.floor((a.playerCount * (a.playerCount - 1)) / 2);
    return `${a.playerCount} 人精巧規模非常適合單循環賽（共 ${matches} 場交手），預估 ${ms.minMinutes}–${ms.maxMinutes} 分鐘完賽。`;
  }
  if (a.entryStage === 'DIRECT_ELIM') {
    return `${a.playerCount} 人正好為 2 的次方直接淘汰樹（零首輪輪空），建議採 ${SEEDING_LABELS[a.seedingMode]}，預估 ${ms.minMinutes}–${ms.maxMinutes} 分鐘完賽。`;
  }
  if (a.entryStage === 'TIMED_RANKED_TO_TOPCUT') {
    return `建議採 ${a.timedMinutes} 分鐘限時排位（滿 ${a.minMatchesToQualify} 場防守分）取 ${formatFormatDisplayWithSplit(a)}，預估 ${ms.minMinutes}–${ms.maxMinutes} 分鐘完賽。`;
  }
  return `針對 ${a.playerCount} 人規模與 ${a.stadiumCount} 座賽道，推薦「${a.swissRounds} 輪瑞士積分 → ${formatFormatDisplayWithSplit(a)}」，兼顧同分篩選公平性與 ${ms.minMinutes}–${ms.maxMinutes} 分鐘現場節奏。`;
}

function formatDiffReasonZh(
  field: keyof WizardAnswers,
  rec: WizardRecommendationResult,
): string {
  if (field === 'swissRounds' && rec.manualAdvisorReport && rec.recommendedAdvisorReport) {
    const fromMax = rec.manualAdvisorReport.cutAnalysis.oneLossOrBetterCutMax;
    const toMax = rec.recommendedAdvisorReport.cutAnalysis.oneLossOrBetterCutMax;
    return `將一敗以上卻被小分淘汰的同分風險人數上限由 ${fromMax} 人降至 ${toMax} 人，晉級名單更具說服力。`;
  }
  if (field === 'topCutFormat' || field === 'grandFinalsPolicy' || field === 'matchFormat') {
    return `預估總時長將由 ${rec.manualMakespan.minMinutes}–${rec.manualMakespan.maxMinutes} 分鐘調整為 ${rec.recommendedMakespan.minMinutes}–${rec.recommendedMakespan.maxMinutes} 分鐘。`;
  }
  if (field === 'minMatchesToQualify') {
    return '避免選手僅打 1–2 場勝局後停手守分，保障限時排位公平性。';
  }
  if (field === 'entryStage') {
    return '改採更符合此人數規模的初賽結構，避免嚴重超時或過多首輪輪空。';
  }
  if (field === 'topCutSize') {
    return '對齊標準 2 的次方晉級名額，讓淘汰樹對陣完全對稱且無輪空。';
  }
  return '符合官方大賽與門店實戰的最佳平衡配置。';
}

export function CreateTournamentView({ initialMode, onNavigate }: CreateTournamentViewProps) {
  const { requireAuth } = useAuth();
  const { locale, t } = useI18n();

  const [hostMode, setHostMode] = useState<'custom' | 'wizard'>(() =>
    initialMode === 'wizard' ? 'wizard' : 'custom',
  );

  useEffect(() => {
    if (initialMode === 'custom' || initialMode === 'wizard') {
      setHostMode(initialMode);
    }
  }, [initialMode]);

  const switchHostMode = (nextMode: 'custom' | 'wizard') => {
    setHostMode(nextMode);
    if (typeof window !== 'undefined') {
      const targetUrl = `/host?mode=${nextMode}`;
      if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
        window.history.replaceState(null, '', targetUrl);
      }
    }
  };

  const [answers, setAnswers] = useState<WizardAnswers>(() =>
    createDefaultWizardAnswers({
      entryStage: 'SWISS_TO_TOPCUT',
      playerCount: 35,
      swissRounds: 5,
      topCutSize: 8,
      topCutFormat: 'SPLIT_START_DE',
      stadiumCount: 4,
      matchFormat: '3ON3_4_7',
      seatCap: 35,
      includeThirdPlace: true,
    }),
  );

  const [customPlayerInput, setCustomPlayerInput] = useState<string>('35');
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [showSummary, setShowSummary] = useState(false);

  // Event logistics & venue metadata (shared across BOTH Custom and Wizard modes!)
  const [name, setName] = useState('旺角週六 35 人公開賽');
  const [registrationMode, setRegistrationMode] = useState<'ADVANCE_SIGNUP' | 'ONSITE_WALKIN'>(
    'ADVANCE_SIGNUP',
  );
  const [city, setCity] = useState('Hong Kong');
  const [countryCode, setCountryCode] = useState('HK');
  const [timezone, setTimezone] = useState('Asia/Hong_Kong');
  const [venueAddress, setVenueAddress] = useState('旺角信和中心對戰卡店');
  const [lat, setLat] = useState<number>(22.3193);
  const [lng, setLng] = useState<number>(114.1694);
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [selectedStoreName, setSelectedStoreName] = useState<string | null>(null);
  const [startsAtLocal, setStartsAtLocal] = useState<string>(getDefaultLocalDateTimeValue);

  // Optional Club & Community Tier link
  const [clubs, setClubs] = useState<ClubSummaryLite[]>([]);
  const [clubId, setClubId] = useState<string>('');
  const [eventTier, setEventTier] = useState<CommunityEventTier | ''>('');

  // Certified Store Venue Picker state
  const [storeQuery, setStoreQuery] = useState('');
  const [storeOptions, setStoreOptions] = useState<StoreListing[]>([]);
  const [storesLoading, setStoresLoading] = useState(false);
  const [storeDropdownOpen, setStoreDropdownOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void api
      .listClubsForHost()
      .then((res) => {
        if (active) setClubs(res.clubs);
      })
      .catch(() => {
        // Club linking is optional
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setStoresLoading(true);
    const timer = window.setTimeout(() => {
      void api
        .listStores({ q: storeQuery.trim() || undefined, limit: 15 })
        .then((res) => {
          if (active) setStoreOptions(res.stores);
        })
        .catch(() => {
          // Keep previous options
        })
        .finally(() => {
          if (active) setStoresLoading(false);
        });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [storeQuery]);

  // Auto-Sync Toast & Server parity
  const [autoSyncToast, setAutoSyncToast] = useState<string | null>(null);
  const [lastAdjustments, setLastAdjustments] = useState<string[]>([]);
  const [serverAdviseState, setServerAdviseState] = useState<{
    key: string;
    data: WizardAdviseResponse;
  } | null>(null);
  const lastRawAdviseRef = useRef<{
    raw: Partial<WizardAnswers>;
    changedField?: keyof WizardAnswers;
  }>({ raw: answers });

  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Created Poster Modal State
  const [createdPoster, setCreatedPoster] = useState<{
    tournamentId: string;
    posterInput: InvitePosterInput;
  } | null>(null);

  useEffect(() => {
    setCustomPlayerInput(String(answers.playerCount));
  }, [answers.playerCount]);

  // Local instantaneous domain FSM computations (0ms latency)
  const answersKey = useMemo(() => JSON.stringify(answers), [answers]);
  const localActiveSteps = useMemo(() => getWizardActiveSteps(answers), [answers]);
  const localLegalCuts = useMemo(
    () =>
      getLegalTopCutOptions(answers.entryStage, answers.playerCount, {
        includeAdvancedCuts: answers.includeAdvancedCuts,
      }),
    [answers.entryStage, answers.playerCount, answers.includeAdvancedCuts],
  );
  const localLegalFormats = useMemo(
    () => getLegalFormatsForCut(answers.entryStage, answers.playerCount, answers.topCutSize),
    [answers.entryStage, answers.playerCount, answers.topCutSize],
  );
  const localMakespan = useMemo(() => estimateTournamentMakespan(answers), [answers]);
  const localRecommendation = useMemo(() => buildWizardRecommendation(answers), [answers]);

  // Sync with live POST /api/wizard/advise in background for parity
  useEffect(() => {
    let active = true;
    const { raw, changedField } = lastRawAdviseRef.current;
    const timer = setTimeout(() => {
      void api
        .adviseWizard(raw, changedField)
        .then((res) => {
          if (!active) return;
          setServerAdviseState({ key: answersKey, data: res });
          if (changedField === 'playerCount' && res.autoSyncedNote) {
            setAutoSyncToast(res.autoSyncedNote);
          }
        })
        .catch(() => {
          // Local domain engine remains authoritative seamlessly
        });
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [answersKey]);

  const syncedServerAdvise =
    serverAdviseState && serverAdviseState.key === answersKey ? serverAdviseState.data : null;

  const activeSteps = syncedServerAdvise?.activeSteps ?? localActiveSteps;
  const legalCuts = syncedServerAdvise?.legalTopCutOptions ?? localLegalCuts;
  const legalFormats = syncedServerAdvise?.legalFormats ?? localLegalFormats;
  const makespan = syncedServerAdvise?.makespan ?? localMakespan;
  const recommendation = syncedServerAdvise?.recommendation ?? localRecommendation;
  const directElimByeWarning =
    syncedServerAdvise?.directElimByeWarning ?? localRecommendation.directElimByeWarning ?? null;

  const clampedStepIdx = Math.min(activeStepIdx, Math.max(0, activeSteps.steps.length - 1));
  const currentStep = activeSteps.steps[clampedStepIdx];

  const updateAnswers = (
    patch: Partial<WizardAnswers>,
    changedField?: keyof WizardAnswers,
  ) => {
    const merged: WizardAnswers = { ...answers, ...patch };
    if (patch.playerCount !== undefined && patch.seatCap === undefined) {
      merged.seatCap = patch.playerCount;
    }

    // Canonical illegal-combo normalization shared identically by BOTH Custom and Wizard modes:
    // Round Robin only supports 3..16 players; raising N > 16 auto-routes to Swiss -> Top Cut!
    let customNormalizationNote: string | null = null;
    if (merged.entryStage === 'ROUND_ROBIN' && merged.playerCount > 16) {
      if (changedField === 'entryStage') {
        merged.playerCount = 6;
        merged.seatCap = 6;
        customNormalizationNote =
          '單循環賽上限為 16 人，已自動將預設人數調整為 6 人（可於 3–16 人間自由微調）。';
      } else {
        merged.entryStage = 'SWISS_TO_TOPCUT';
        customNormalizationNote = `單循環僅支援 3–16 人（已設為 ${merged.playerCount} 人），已自動切換為「瑞士輪晉級淘汰賽」並對齊標準輪數與淘汰名額。`;
      }
    }

    lastRawAdviseRef.current = { raw: merged, changedField };

    const norm = normalizeWizardAnswers(merged, changedField);
    setAnswers(norm.answers);

    if (customNormalizationNote) {
      setAutoSyncToast(customNormalizationNote);
    } else if (changedField === 'playerCount' && norm.autoSyncedNote) {
      setAutoSyncToast(norm.autoSyncedNote);
    } else if (changedField && changedField !== 'playerCount') {
      setAutoSyncToast(null);
    }

    if (norm.adjustments.length > 0 && !(changedField === 'playerCount' && norm.autoSyncedNote)) {
      setLastAdjustments(norm.adjustments.map(formatAdjustmentZh));
    } else {
      setLastAdjustments([]);
    }
  };

  const handleCityManualChange = (nextCity: string) => {
    setCity(nextCity);
    setSelectedStoreId(null);
    setSelectedStoreName(null);
    const lower = nextCity.trim().toLowerCase();
    if (!lower) return;
    const matched = CITY_GEO_FALLBACKS.find((entry) =>
      entry.keywords.some((kw) => lower.includes(kw)),
    );
    if (matched) {
      setCountryCode(matched.countryCode);
      setTimezone(matched.timezone);
      setLat(matched.lat);
      setLng(matched.lng);
    }
  };

  const handleSelectCertifiedStore = (store: StoreListing) => {
    setSelectedStoreId(store.storeId);
    setSelectedStoreName(store.name);
    setVenueAddress(`${store.name} · ${store.address}`);
    setCity(store.city);
    setCountryCode(store.countryCode || store.region);
    setTimezone(inferTimezoneFromStore(store.region, store.countryCode));
    setLat(store.lat);
    setLng(store.lng);
    setStoreQuery(store.name);
    setStoreDropdownOpen(false);
    if (store.stadiumCount > 0) {
      const clampedStadiums = Math.max(1, Math.min(32, store.stadiumCount));
      updateAnswers({ stadiumCount: clampedStadiums }, 'stadiumCount');
    }
    setAutoSyncToast(
      `已套用認證門店「${store.name}」（${store.city} · ${store.stadiumCount > 0 ? `${store.stadiumCount} 座賽道 · ` : ''}${store.lat.toFixed(4)}, ${store.lng.toFixed(4)}）`,
    );
  };

  const applyOrganizerPreset = (preset: OrganizerPreset) => {
    const next = createDefaultWizardAnswers({ ...answers, ...preset.patch });
    lastRawAdviseRef.current = { raw: next, changedField: undefined };
    setAnswers(next);
    setAutoSyncToast(`已套用主辦範本：${preset.label}`);
    setLastAdjustments([]);
    const isDefaultPresetTitle = ORGANIZER_PRESETS.some((p) => p.defaultName === name);
    if (isDefaultPresetTitle || !name.trim()) {
      setName(preset.defaultName);
    }
  };

  const handleLaunchTournament = (useRecommended: boolean) => {
    requireAuth(
      async () => {
        setCreating(true);
        setError(null);
        try {
          const finalAnswers = useRecommended ? recommendation.recommendedAnswers : answers;
          const isRoundRobin = finalAnswers.entryStage === 'ROUND_ROBIN';
          const finalTopCut = wizardAnswersToTopCutConfig(finalAnswers) ?? {
            format: 'SINGLE_ELIM' as const,
            upperCount: isRoundRobin ? 0 : Math.min(4, finalAnswers.playerCount),
            lowerCount: 0,
            grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE' as const,
            advantageType: 'POINT_PLUS_ONE' as const,
            includeThirdPlace: finalAnswers.includeThirdPlace,
          };
          const finalMakespan = estimateTournamentMakespan(finalAnswers);
          const isoStartsAt = localDateTimeToIso(startsAtLocal);

          const res = await api.createTournament({
            name: name.trim() || `${city} Beyblade X 公開賽`,
            city: city.trim() || 'Hong Kong',
            countryCode: countryCode.trim() || 'HK',
            timezone: timezone.trim() || 'Asia/Hong_Kong',
            venueAddress: venueAddress.trim() || undefined,
            lat,
            lng,
            stadiumCount: finalAnswers.stadiumCount,
            playerCount: finalAnswers.playerCount,
            seatCap: finalAnswers.seatCap,
            swissRounds: isRoundRobin ? 0 : finalAnswers.swissRounds,
            topCutFormat: finalTopCut.format,
            topCutUpperCount: finalTopCut.upperCount,
            topCutLowerCount: finalTopCut.lowerCount,
            grandFinalsPolicy: finalTopCut.grandFinalsPolicy,
            advantageType: finalTopCut.advantageType,
            includeThirdPlace:
              finalTopCut.format === 'SINGLE_ELIM' ? finalAnswers.includeThirdPlace : undefined,
            deckVisibility: finalAnswers.deckVisibility,
            startMode: 'REGISTRATION_OPEN',
            visibility:
              finalAnswers.discoveryMode === 'PUBLIC_GLOBE'
                ? 'PUBLIC_GLOBE'
                : 'PRIVATE_INVITE_ONLY',
            checkInDeadline: `開賽前 ${finalAnswers.checkInLeadMinutes} 分鐘停止檢錄`,
            onSiteFeeNote: finalAnswers.onSiteFeeNote.trim() || null,
            startsAt: isoStartsAt,
            creationMode: hostMode === 'custom' ? 'CUSTOM' : 'WIZARD',
            registrationMode,
            clubId: clubId || null,
            eventTier: eventTier || null,
            storeId: selectedStoreId,
            entryStage: finalAnswers.entryStage,
            matchFormat: finalAnswers.matchFormat,
            wizardConfig: finalAnswers as unknown as Record<string, unknown>,
            makespanEstimate: finalMakespan as unknown as Record<string, unknown>,
          });

          const created = res.tournament;
          const joinCode = created.joinCode ?? 'BX26-OPEN';
          const origin =
            typeof window !== 'undefined' ? window.location.origin : 'https://arena.beybladex.app';

          setCreatedPoster({
            tournamentId: created.id,
            posterInput: {
              tournamentName: created.name,
              joinCode,
              joinUrl: `${origin}/join/${joinCode}`,
              city: created.city,
              venueAddress: created.venueAddress ?? venueAddress,
              startsAt: formatReadableStartTime(created.startsAt ?? isoStartsAt, locale),
              entryStageLabel: ENTRY_STAGE_LABELS[finalAnswers.entryStage].title,
              formatLabel: formatFormatDisplayWithSplit(finalAnswers),
              stadiumCount: finalAnswers.stadiumCount,
              seatCap: finalAnswers.seatCap,
              durationLabel: `${finalMakespan.minMinutes}-${finalMakespan.maxMinutes} 分鐘`,
              onSiteFeeNote: finalAnswers.onSiteFeeNote || null,
              checkInDeadline: `開賽前 ${finalAnswers.checkInLeadMinutes} 分鐘檢錄`,
            },
          });
        } catch (err) {
          setError(err instanceof Error ? err.message : '建立賽事失敗');
        } finally {
          setCreating(false);
        }
      },
      {
        title: '驗證身份並發佈賽事',
        subtitle: '請完成一次 6 位數電郵驗證，立即開啟賽事報名並生成純白底 QR 海報。',
        returnTo: '/host',
      },
    );
  };

  const severityStyle =
    makespan.overtimeSeverity === 'RED'
      ? 'border-[#FF3B5C]/50 bg-[#FF3B5C]/14 text-[#FF8CA0]'
      : makespan.overtimeSeverity === 'AMBER'
        ? 'border-[#FFB020]/50 bg-[#FFB020]/14 text-[#FFB020]'
        : 'border-[#10B981]/45 bg-[#10B981]/12 text-[#10B981]';

  const makespanWarningsZh = useMemo(
    () => formatMakespanWarningsZh(answers, makespan),
    [answers, makespan],
  );

  const renderSplitStartSchematic = () => {
    const selectedOpt = legalFormats.legalFormats.find((f) => f.format === 'SPLIT_START_DE');
    const upper = selectedOpt?.upperCount ?? (answers.topCutSize === 16 ? 8 : answers.topCutSize === 4 ? 2 : 4);
    const lower = selectedOpt?.lowerCount ?? (answers.topCutSize === 12 ? 8 : upper);
    const total = upper + lower;
    const is8U8L = upper === 8 && lower === 8;
    const is4U4L = upper === 4 && lower === 4;
    const is4U8L = upper === 4 && lower === 8;

    return (
      <div className="rounded-2xl border border-[#00D4FF]/30 bg-[#070B12] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#00D4FF]">
            <GitBranch size={15} weight="bold" />
            <span>
              {total} 強分層雙敗復活甲結構示意圖（{upper} 上位 + {lower} 下位）
            </span>
          </div>
          <span className="rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#10B981]">
            {is8U8L ? '單次交叉反轉 · 零重賽保證' : '種子均衡對陣 · 零輪空'}
          </span>
        </div>

        {/* Upper vs Lower Visual Split */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="rounded-xl border border-[#00D4FF]/35 bg-[#00D4FF]/8 p-3">
            <div className="flex items-center justify-between text-xs font-bold text-[#00D4FF]">
              <span className="inline-flex items-center gap-1.5">
                <Shield size={14} weight="fill" />
                <span>上位區 (U · 復活甲護盾)</span>
              </span>
              <span className="font-mono-num">種子 #1–#{upper}</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#CBD5E1]">
              開局持有復活甲，首敗不會淘汰，將轉入下位區爭奪復活晉級機會。
            </p>
          </div>

          <div className="rounded-xl border border-[#FF3B5C]/35 bg-[#FF3B5C]/8 p-3">
            <div className="flex items-center justify-between text-xs font-bold text-[#FF8CA0]">
              <span className="inline-flex items-center gap-1.5">
                <Skull size={14} weight="fill" />
                <span>下位區 (L · 單敗淘汰)</span>
              </span>
              <span className="font-mono-num">種子 #{upper + 1}–#{total}</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#CBD5E1]">
              無復活甲保護，首輪起每戰皆為背水一戰，勝者迎戰上位區墜落選手。
            </p>
          </div>
        </div>

        {/* Cross-Zone Drop Routing Flow */}
        <div className="rounded-xl border border-white/8 bg-[#0B101A] p-3 space-y-2">
          <div className="text-[11px] font-bold text-[#FFB020]">跨區墜落對陣路徑</div>
          {is8U8L ? (
            <div className="space-y-1.5 text-[11px] text-[#CBD5E1]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-[#00D4FF]/15 px-2 py-0.5 font-mono-num font-bold text-[#00D4FF]">
                  UQF1–4 敗者
                </span>
                <ArrowDownRight size={13} className="text-[#FFB020]" />
                <span className="rounded bg-[#FFB020]/15 px-2 py-0.5 font-mono-num font-bold text-[#FFB020]">
                  LR2-1..4
                </span>
                <span className="text-[#8B97A8]">直落對陣下位首輪勝者（均衡配對）</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-[#00D4FF]/15 px-2 py-0.5 font-mono-num font-bold text-[#00D4FF]">
                  US1 / US2 敗者交叉
                </span>
                <ArrowDownRight size={13} className="text-[#FFB020]" />
                <span className="rounded bg-[#FFB020]/15 px-2 py-0.5 font-mono-num font-bold text-[#FFB020]">
                  LR4-2 / LR4-1
                </span>
                <span className="text-[#10B981]">單次反轉交叉 · 零重賽保證</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-[#00D4FF]/15 px-2 py-0.5 font-mono-num font-bold text-[#00D4FF]">
                  上位決賽 UF 敗者
                </span>
                <ArrowDownRight size={13} className="text-[#FFB020]" />
                <span className="rounded bg-[#FFB020]/15 px-2 py-0.5 font-mono-num font-bold text-[#FFB020]">
                  下位決賽 LF
                </span>
                <span className="text-[#8B97A8]">勝者晉級總決賽</span>
              </div>
            </div>
          ) : is4U4L ? (
            <div className="space-y-1.5 text-[11px] text-[#CBD5E1]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-[#00D4FF]/15 px-2 py-0.5 font-mono-num font-bold text-[#00D4FF]">
                  US1 / US2 敗者
                </span>
                <ArrowDownRight size={13} className="text-[#FFB020]" />
                <span className="rounded bg-[#FFB020]/15 px-2 py-0.5 font-mono-num font-bold text-[#FFB020]">
                  LR2-1 / LR2-2
                </span>
                <span className="text-[#8B97A8]">對陣下位首輪勝者（#4v#5、#3v#6 均衡對陣）</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-[#00D4FF]/15 px-2 py-0.5 font-mono-num font-bold text-[#00D4FF]">
                  上位決賽 UF 敗者
                </span>
                <ArrowDownRight size={13} className="text-[#FFB020]" />
                <span className="rounded bg-[#FFB020]/15 px-2 py-0.5 font-mono-num font-bold text-[#FFB020]">
                  下位決賽 LF
                </span>
                <span className="text-[#8B97A8]">勝者進入總決賽挑戰上位冠軍</span>
              </div>
            </div>
          ) : is4U8L ? (
            <div className="space-y-1.5 text-[11px] text-[#CBD5E1]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-[#00D4FF]/15 px-2 py-0.5 font-mono-num font-bold text-[#00D4FF]">
                  US1 / US2 敗者交叉
                </span>
                <ArrowDownRight size={13} className="text-[#FFB020]" />
                <span className="rounded bg-[#FFB020]/15 px-2 py-0.5 font-mono-num font-bold text-[#FFB020]">
                  LR3-2 / LR3-1
                </span>
                <span className="text-[#8B97A8]">迎戰下位前兩輪突圍勝者</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-[#00D4FF]/15 px-2 py-0.5 font-mono-num font-bold text-[#00D4FF]">
                  上位決賽 UF 敗者
                </span>
                <ArrowDownRight size={13} className="text-[#FFB020]" />
                <span className="rounded bg-[#FFB020]/15 px-2 py-0.5 font-mono-num font-bold text-[#FFB020]">
                  下位決賽 LF
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#CBD5E1]">
              <span className="rounded bg-[#00D4FF]/15 px-2 py-0.5 font-mono-num font-bold text-[#00D4FF]">
                上位決賽 UF (#1 vs #2) 敗者
              </span>
              <ArrowDownRight size={13} className="text-[#FFB020]" />
              <span className="rounded bg-[#FFB020]/15 px-2 py-0.5 font-mono-num font-bold text-[#FFB020]">
                下位決賽 LF
              </span>
              <span className="text-[#8B97A8]">迎戰下位首輪 (#3 vs #4) 勝者</span>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderVenueAndLogisticsFields = (prefix: 'custom' | 'wizard') => (
    <div className="space-y-4">
      {/* Visibility Selector */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {(
          [
            {
              val: 'PUBLIC_GLOBE',
              label: t('host.pubGlobeTitle'),
              desc: t('host.pubGlobeDesc'),
              icon: GlobeHemisphereEast,
            },
            {
              val: 'PRIVATE_QR_ONLY',
              label: t('host.privQrTitle'),
              desc: t('host.privQrDesc'),
              icon: LockKey,
            },
          ] as Array<{
            val: WizardDiscoveryMode;
            label: string;
            desc: string;
            icon: typeof GlobeHemisphereEast;
          }>
        ).map((d) => {
          const Icon = d.icon;
          const active = answers.discoveryMode === d.val;
          return (
            <button
              key={d.val}
              type="button"
              onClick={() => updateAnswers({ discoveryMode: d.val }, 'discoveryMode')}
              className={`rounded-2xl border p-3.5 text-left transition ${
                active
                  ? 'border-[#00D4FF] bg-[#00D4FF]/12'
                  : 'border-white/10 bg-[#05070B] hover:border-white/25'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#F4F7FA]">
                <Icon size={15} weight="bold" className={active ? 'text-[#00D4FF]' : 'text-[#8B97A8]'} />
                <span>{d.label}</span>
              </div>
              <div className="mt-1 text-[11px] leading-relaxed text-[#8B97A8]">{d.desc}</div>
            </button>
          );
        })}
      </div>

      {/* Event Name + Start DateTime (Real ISO datetime-local) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor={`${prefix}-event-name`} className="block text-xs font-semibold text-[#F4F7FA]">
            {t('host.eventNameLabel')}
          </label>
          <input
            id={`${prefix}-event-name`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Beyblade X Open"
            className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white focus:border-[#00D4FF] focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${prefix}-starts-at`} className="block text-xs font-semibold text-[#F4F7FA]">
            {t('host.startTimeLabel')}
          </label>
          <div className="relative">
            <CalendarBlank
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#00D4FF]"
            />
            <input
              id={`${prefix}-starts-at`}
              data-testid="host-starts-at-input"
              type="datetime-local"
              value={startsAtLocal}
              onChange={(e) => setStartsAtLocal(e.target.value)}
              className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] py-2.5 pl-9 pr-3 text-sm text-white focus:border-[#00D4FF] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Registration Mode Pills */}
      <div className="space-y-1.5">
        <div className="text-xs font-semibold text-[#F4F7FA]">報名模式</div>
        <div className="grid grid-cols-2 gap-2.5">
          {(
            [
              {
                value: 'ADVANCE_SIGNUP' as const,
                label: '提前報名賽',
                desc: '開放線上掃碼預報、候補隊列與開賽前檢錄',
              },
              {
                value: 'ONSITE_WALKIN' as const,
                label: '現場開賽',
                desc: '適合門店即時集合、即報即打快節奏交流',
              },
            ] as const
          ).map((rm) => {
            const active = registrationMode === rm.value;
            return (
              <button
                key={rm.value}
                type="button"
                onClick={() => setRegistrationMode(rm.value)}
                className={`rounded-2xl border p-3 text-left transition ${
                  active
                    ? 'border-[#00D4FF] bg-[#00D4FF]/12'
                    : 'border-white/10 bg-[#05070B] hover:border-white/25'
                }`}
              >
                <div className="text-xs font-bold text-[#F4F7FA]">{rm.label}</div>
                <div className="mt-0.5 text-[11px] text-[#8B97A8]">{rm.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Certified Store Venue Picker */}
      <div className="space-y-2 rounded-2xl border border-[#00D4FF]/30 bg-[#05070B]/80 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor={`${prefix}-store-picker`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#00D4FF]"
          >
            <Storefront size={15} weight="bold" />
            <span>認證門店場地快選（自動帶入座標、城市、時區與賽道數）</span>
          </label>
          {selectedStoreName && (
            <button
              type="button"
              onClick={() => {
                setSelectedStoreId(null);
                setSelectedStoreName(null);
                setStoreQuery('');
              }}
              className="text-[11px] font-semibold text-[#A6B4C8] hover:text-[#F4F7FA]"
            >
              清除已選門店
            </button>
          )}
        </div>

        <div className="relative">
          <MagnifyingGlass
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6E7E94]"
          />
          <input
            id={`${prefix}-store-picker`}
            data-testid="host-store-picker-input"
            type="text"
            value={storeQuery}
            onFocus={() => setStoreDropdownOpen(true)}
            onChange={(e) => {
              setStoreQuery(e.target.value);
              setStoreDropdownOpen(true);
            }}
            placeholder="搜尋 630+ 認證門店（例如：旺角、秋葉原、台北、觀塘、深水埗）..."
            className="w-full rounded-xl border border-white/14 bg-[#0B0F17] py-2.5 pl-9 pr-9 text-xs text-white placeholder-[#6E7E94] focus:border-[#00D4FF] focus:outline-none"
          />
          {storeDropdownOpen && (
            <button
              type="button"
              onClick={() => setStoreDropdownOpen(false)}
              aria-label="關閉門店選單"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#8B97A8] hover:text-white"
            >
              <X size={13} />
            </button>
          )}

          {storeDropdownOpen && (
            <div
              data-testid="host-store-picker-dropdown"
              className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-56 overflow-y-auto rounded-2xl border border-white/16 bg-[#0B0F17] p-1.5 shadow-2xl"
            >
              {storesLoading && storeOptions.length === 0 ? (
                <div className="px-3 py-3 text-center text-xs text-[#8B97A8]">正在搜尋認證門店...</div>
              ) : storeOptions.length === 0 ? (
                <div className="px-3 py-3 text-center text-xs text-[#8B97A8]">
                  查無符合關鍵字的門店，可直接於下方手動輸入場地地址。
                </div>
              ) : (
                storeOptions.map((store) => (
                  <button
                    key={store.storeId}
                    type="button"
                    onClick={() => handleSelectCertifiedStore(store)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition hover:bg-[#00D4FF]/14"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-bold text-[#F4F7FA]">{store.name}</div>
                      <div className="truncate text-[11px] text-[#8B97A8]">
                        {store.city} · {store.district} · {store.address}
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono-num">
                      <div className="text-[11px] font-bold text-[#00D4FF]">
                        {store.stadiumCount > 0 ? `${store.stadiumCount} 盤` : store.region}
                      </div>
                      <div className="text-[10px] text-[#10B981]">
                        {store.verificationTier === 'VERIFIED_ARENA' ? '認證館' : '零售點'}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-[#A6B4C8]">城市</label>
            <input
              value={city}
              onChange={(e) => handleCityManualChange(e.target.value)}
              placeholder="Hong Kong / Tokyo / Taipei"
              className="w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-[#A6B4C8]">場地地址 / 門店</label>
            <input
              value={venueAddress}
              onChange={(e) => setVenueAddress(e.target.value)}
              className="w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8B97A8]">
          <span className="inline-flex items-center gap-1 font-mono-num">
            <MapPin size={12} className="text-[#FFB020]" />
            <span>
              座標 {lat.toFixed(4)}, {lng.toFixed(4)} · {countryCode} · {timezone}
            </span>
          </span>
          {selectedStoreName && (
            <span className="rounded-full border border-[#10B981]/35 bg-[#10B981]/12 px-2 py-0.5 text-[10px] font-bold text-[#10B981]">
              已鎖定認證門店：{selectedStoreName}
            </span>
          )}
        </div>
      </div>

      {/* Optional Club Link, Community Tier & On-site Fee Note */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <label
            htmlFor={`${prefix}-club-select`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#F4F7FA]"
          >
            <Buildings size={13} className="text-[#00D4FF]" />
            <span>主辦俱樂部（選填）</span>
          </label>
          <select
            id={`${prefix}-club-select`}
            value={clubId}
            onChange={(e) => setClubId(e.target.value)}
            className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2.5 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
          >
            <option value="">不關聯俱樂部（獨立賽事）</option>
            {clubs.map((c) => (
              <option key={c.clubId} value={c.clubId}>
                [{c.tag}] {c.name} ({c.city})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor={`${prefix}-tier-select`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#F4F7FA]"
          >
            <Trophy size={13} className="text-[#FFB020]" />
            <span>積分賽等級（選填）</span>
          </label>
          <select
            id={`${prefix}-tier-select`}
            value={eventTier}
            onChange={(e) => setEventTier((e.target.value as CommunityEventTier | '') || '')}
            className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2.5 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
          >
            <option value="">不計入民間積分等級</option>
            {COMMUNITY_TIERS.map((tier) => (
              <option key={tier} value={tier}>
                {tier} 級賽事
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor={`${prefix}-fee-note`} className="block text-xs font-semibold text-[#F4F7FA]">
            現場報名費備註（選填）
          </label>
          <input
            id={`${prefix}-fee-note`}
            value={answers.onSiteFeeNote}
            onChange={(e) => updateAnswers({ onSiteFeeNote: e.target.value }, 'onSiteFeeNote')}
            placeholder="例如：現場現金 HK$60"
            className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2.5 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
          />
        </div>
      </div>
    </div>
  );

  const renderStepBody = (stepId: WizardStepId) => {
    switch (stepId) {
      case 'Q1':
        return (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F4F7FA]">
              Q1. 選擇初賽與賽程結構
            </h2>
            <p className="text-xs text-[#A6B4C8]">
              後續步驟會依你的選擇自動剪枝，確保不會出現無法開賽的非法組合。
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(Object.keys(ENTRY_STAGE_LABELS) as WizardEntryStage[]).map((stage) => {
                const info = ENTRY_STAGE_LABELS[stage];
                const active = answers.entryStage === stage;
                return (
                  <button
                    key={stage}
                    type="button"
                    onClick={() => {
                      if (stage === 'ROUND_ROBIN' && answers.playerCount > 16) {
                        updateAnswers(
                          { entryStage: stage, playerCount: 6, seatCap: 6 },
                          'entryStage',
                        );
                      } else {
                        updateAnswers({ entryStage: stage }, 'entryStage');
                      }
                    }}
                    className={`rounded-2xl border p-4 text-left transition ${
                      active
                        ? 'border-[#00D4FF] bg-[#00D4FF]/12'
                        : 'border-white/10 bg-[#05070B] hover:border-white/25'
                    }`}
                  >
                    <div className="text-sm font-bold text-[#F4F7FA]">{info.title}</div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#A6B4C8]">{info.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>
        );

      case 'Q2': {
        const isDirectElim = answers.entryStage === 'DIRECT_ELIM';
        const isRoundRobin = answers.entryStage === 'ROUND_ROBIN';
        const chips = isDirectElim
          ? [4, 8, 16, 32, 64, 128]
          : isRoundRobin
            ? [4, 6, 8, 12]
            : getPlayerCountChips(answers.entryStage);
        const minN = isDirectElim ? 4 : isRoundRobin ? 3 : 6;
        const maxN = isDirectElim ? 128 : 256;
        const rrSummary = isRoundRobin
          ? (recommendation.roundRobinSummary ?? computeRoundRobinSummary(answers.playerCount))
          : null;

        return (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F4F7FA]">
              Q2. 預計參賽人數 (N)
            </h2>
            <p className="text-xs text-[#A6B4C8]">
              {isDirectElim
                ? '直接淘汰賽建議選用標準 2 的次方人數（4 / 8 / 16 / 32 / 64 / 128），可達零首輪輪空。'
                : isRoundRobin
                  ? '單循環賽支援 3–16 人（推薦 4 / 6 / 8 / 12 人），每位選手與其餘對手各交手一次，單數人數自動輪轉輪空。'
                  : '選擇常見門店規模或輸入自訂人數，系統將自動對齊最合適的瑞士輪數與標準淘汰名額。'}
            </p>
            <div className="flex flex-wrap gap-2">
              {chips.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => updateAnswers({ playerCount: n, seatCap: n }, 'playerCount')}
                  className={`rounded-full border px-4 py-2 font-mono-num text-sm font-bold transition ${
                    answers.playerCount === n
                      ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                      : 'border-white/12 bg-[#05070B] text-[#F4F7FA] hover:border-[#00D4FF]/50'
                  }`}
                >
                  {n} 人
                </button>
              ))}
            </div>

            <div className="max-w-xs space-y-1.5 pt-2">
              <label
                htmlFor="wizard-custom-player-count"
                className="block text-xs font-semibold text-[#A6B4C8]"
              >
                自訂參賽人數 ({minN} - {maxN})
              </label>
              <input
                id="wizard-custom-player-count"
                type="number"
                min={minN}
                max={maxN}
                value={customPlayerInput}
                onChange={(e) => {
                  const raw = e.target.value;
                  setCustomPlayerInput(raw);
                  const parsed = Number(raw);
                  if (Number.isInteger(parsed) && parsed >= minN && parsed <= maxN) {
                    updateAnswers({ playerCount: parsed, seatCap: parsed }, 'playerCount');
                  }
                }}
                onBlur={() => {
                  const parsed = Number(customPlayerInput);
                  const clamped = Number.isFinite(parsed)
                    ? Math.max(minN, Math.min(maxN, Math.round(parsed)))
                    : answers.playerCount;
                  setCustomPlayerInput(String(clamped));
                  if (clamped !== answers.playerCount) {
                    updateAnswers({ playerCount: clamped, seatCap: clamped }, 'playerCount');
                  }
                }}
                className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-4 py-2.5 text-base font-bold text-white focus:border-[#00D4FF] focus:outline-none"
              />
            </div>

            {/* Direct Elim Non-Power-of-2 Guardrail Warning Card with 1-click reroutes */}
            {isDirectElim && directElimByeWarning && (
              <div className="rounded-2xl border border-[#FFB020]/50 bg-[#FFB020]/10 p-4 space-y-3">
                <div className="flex items-start gap-2">
                  <Warning size={18} weight="fill" className="mt-0.5 shrink-0 text-[#FFB020]" />
                  <div>
                    <div className="text-sm font-bold text-[#FFB020]">輪空與一輪遊警示</div>
                    <p className="mt-1 text-xs leading-relaxed text-[#FDE68A]">
                      {directElimByeWarning.message}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-[#FFB020]/30 bg-[#05070B]/80 px-2.5 py-2">
                    <div className="text-[10px] text-[#A6B4C8]">淘汰籤表規模</div>
                    <div className="font-mono-num mt-0.5 text-sm font-bold text-[#F4F7FA]">
                      {directElimByeWarning.bracketSize} 籤
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#FFB020]/30 bg-[#05070B]/80 px-2.5 py-2">
                    <div className="text-[10px] text-[#A6B4C8]">首輪輪空數</div>
                    <div className="font-mono-num mt-0.5 text-sm font-bold text-[#FFB020]">
                      {directElimByeWarning.r1Byes} 人
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#FFB020]/30 bg-[#05070B]/80 px-2.5 py-2">
                    <div className="text-[10px] text-[#A6B4C8]">首輪實戰場數</div>
                    <div className="font-mono-num mt-0.5 text-sm font-bold text-[#00D4FF]">
                      {directElimByeWarning.r1RealMatches} 場
                    </div>
                  </div>
                </div>

                {directElimByeWarning.rerouteOptions.length > 0 && (
                  <div className="space-y-2 border-t border-[#FFB020]/25 pt-2.5">
                    <div className="text-[11px] font-bold text-[#F4F7FA]">
                      一鍵改採更公平的預賽晉級制：
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {directElimByeWarning.rerouteOptions.map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => updateAnswers(opt.patch, 'entryStage')}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#FFB020] px-3.5 py-1.5 text-xs font-bold text-[#05070B] transition hover:bg-[#FFC24D]"
                        >
                          <span>{opt.label}</span>
                          <ArrowRight size={13} weight="bold" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Live Round-Robin Summary from /api/wizard/advise */}
            {isRoundRobin && rrSummary && (
              <div className="rounded-2xl border border-[#00D4FF]/35 bg-[#00D4FF]/10 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#00D4FF]">
                    單循環賽程即時試算（Berger 循環法 · {rrSummary.playerCount} 人）
                  </span>
                  {rrSummary.hasRotatingBye && (
                    <span className="rounded-full border border-[#FFB020]/45 bg-[#FFB020]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#FFB020]">
                      單數人數 · 每人輪轉輪空 1 次
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-center">
                  <div className="rounded-xl border border-white/10 bg-[#05070B]/85 p-2.5">
                    <div className="text-[10px] text-[#8B97A8]">總輪數</div>
                    <div className="font-mono-num mt-0.5 text-base font-extrabold text-[#F4F7FA]">
                      {rrSummary.rounds} 輪
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#05070B]/85 p-2.5">
                    <div className="text-[10px] text-[#8B97A8]">每輪場數</div>
                    <div className="font-mono-num mt-0.5 text-base font-extrabold text-[#00D4FF]">
                      {rrSummary.matchesPerRound} 場
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#05070B]/85 p-2.5">
                    <div className="text-[10px] text-[#8B97A8]">總比賽數</div>
                    <div className="font-mono-num mt-0.5 text-base font-extrabold text-[#10B981]">
                      {rrSummary.totalMatches} 場
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#05070B]/85 p-2.5">
                    <div className="text-[10px] text-[#8B97A8]">預估完賽 Cmax</div>
                    <div className="font-mono-num mt-0.5 text-sm font-extrabold text-[#FFB020]">
                      {makespan.minMinutes}–{makespan.maxMinutes} 分
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Round Robin > 12 players warning in Traditional Chinese */}
            {isRoundRobin && answers.playerCount > 12 && (
              <div className="rounded-2xl border border-[#FFB020]/45 bg-[#FFB020]/10 p-3.5 text-xs text-[#FDE68A]">
                {answers.playerCount} 人單循環需要進行{' '}
                {Math.floor((answers.playerCount * (answers.playerCount - 1)) / 2)} 場預賽，容易超時；建議改選「瑞士輪晉級淘汰賽」。
              </div>
            )}
          </div>
        );
      }

      case 'Q3': {
        const standardCuts = legalCuts.legalCutSizes.filter((k) => k !== 12);
        const hasAdvancedTop12 =
          (legalCuts.advancedCutSizes?.includes(12) ?? false) || answers.playerCount > 12;

        return (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold text-[#F4F7FA]">
                Q3. 淘汰名額、復活甲與決賽賽制
              </h2>
              <p className="mt-1 text-xs text-[#A6B4C8]">
                僅顯示與當前 {answers.playerCount} 人完全相容的標準晉級結構。
              </p>
            </div>

            {activeSteps.controls.showRoundRobinPlayoffToggle && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#F4F7FA]">循環賽完結方式</div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {[
                    {
                      cut: 0,
                      title: '純單循環依積分決名次',
                      desc: '全部循環對局結束後直接頒發冠亞季軍。',
                    },
                    {
                      cut: 4,
                      title: '循環賽後加開前 4 強單敗決賽',
                      desc: '前四名晉級準決賽、季軍賽與總決賽。',
                    },
                  ].map((opt) => (
                    <button
                      key={opt.cut}
                      type="button"
                      onClick={() => updateAnswers({ topCutSize: opt.cut }, 'topCutSize')}
                      className={`rounded-2xl border p-3.5 text-left transition ${
                        answers.topCutSize === opt.cut
                          ? 'border-[#00D4FF] bg-[#00D4FF]/12'
                          : 'border-white/10 bg-[#05070B] hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs font-bold text-[#F4F7FA]">{opt.title}</div>
                      <div className="mt-1 text-[11px] text-[#8B97A8]">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeSteps.controls.showTopCutSize && (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#F4F7FA]">
                  標準 2 的次方晉級人數
                </div>
                <div className="flex flex-wrap gap-2">
                  {standardCuts.map((k) => {
                    const isFlagship = legalCuts.flagshipCutSize === k;
                    const active = answers.topCutSize === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() =>
                          updateAnswers(
                            { topCutSize: k, includeAdvancedCuts: false },
                            'topCutSize',
                          )
                        }
                        className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-bold transition ${
                          active
                            ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                            : isFlagship
                              ? 'border-[#FFB020]/55 bg-[#FFB020]/12 text-[#FFB020] hover:border-[#FFB020]'
                              : 'border-white/12 bg-[#05070B] text-[#F4F7FA] hover:border-[#00D4FF]/50'
                        }`}
                      >
                        <span className="font-mono-num">
                          {k === 0 ? '無淘汰賽' : `${k} 強 (Top ${k})`}
                        </span>
                        {isFlagship && (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                              active
                                ? 'bg-[#05070B]/20 text-[#05070B]'
                                : 'bg-[#FFB020]/20 text-[#FFB020]'
                            }`}
                          >
                            旗艦復活甲
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Collapsed Advanced Disclosure for Top 12 (4U+8L) */}
                {hasAdvancedTop12 && (
                  <details
                    open={answers.topCutSize === 12}
                    className="rounded-2xl border border-white/10 bg-[#05070B]/80 px-4 py-2.5"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold text-[#A6B4C8] hover:text-white">
                      <span>進階切線（非 2 的次方特規：12 強 4上+8下）</span>
                      <CaretDown size={14} weight="bold" />
                    </summary>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-3">
                      <p className="text-[11px] text-[#8B97A8]">
                        當報名人數介於 24–31 人且希望擴大晉級面時，可啟用 12 強分層復活甲（前 4 名持復活甲、第 5–12 名自下位首輪開打）。
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          updateAnswers(
                            {
                              includeAdvancedCuts: true,
                              topCutSize: 12,
                              topCutFormat: 'SPLIT_START_DE',
                            },
                            'topCutSize',
                          )
                        }
                        className={`rounded-full border px-4 py-1.5 text-xs font-bold transition ${
                          answers.topCutSize === 12
                            ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                            : 'border-white/14 bg-[#111722] text-[#F4F7FA] hover:border-[#00D4FF]/50'
                        }`}
                      >
                        啟用 12 強 (4上+8下)
                      </button>
                    </div>
                  </details>
                )}
              </div>
            )}

            {activeSteps.controls.showTopCutFormat && (
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-[#F4F7FA]">淘汰樹架構</div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {legalFormats.legalFormats.map((opt) => {
                    const active = answers.topCutFormat === opt.format;
                    return (
                      <button
                        key={opt.format}
                        type="button"
                        onClick={() => updateAnswers({ topCutFormat: opt.format }, 'topCutFormat')}
                        className={`rounded-2xl border p-3.5 text-left transition ${
                          active
                            ? 'border-[#00D4FF] bg-[#00D4FF]/12'
                            : 'border-white/10 bg-[#05070B] hover:border-white/25'
                        }`}
                      >
                        <div className="text-xs font-bold text-[#F4F7FA]">
                          {FORMAT_LABELS[opt.format]}
                        </div>
                        <div className="mt-1 font-mono-num text-[11px] text-[#8B97A8]">
                          {opt.lowerCount > 0
                            ? `上位 ${opt.upperCount} 人（復活甲）· 下位 ${opt.lowerCount} 人（單敗）`
                            : `共 ${opt.upperCount} 人入樹`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Split-Start DE Visual Schematic */}
            {answers.topCutFormat === 'SPLIT_START_DE' && renderSplitStartSchematic()}

            {/* Single Elim Third-Place Playoff Toggle */}
            {answers.topCutFormat === 'SINGLE_ELIM' && answers.topCutSize >= 4 && (
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#D97706]/40 bg-[#D97706]/10 p-4">
                <input
                  type="checkbox"
                  checked={answers.includeThirdPlace}
                  onChange={(e) =>
                    updateAnswers({ includeThirdPlace: e.target.checked }, 'includeThirdPlace')
                  }
                  className="mt-0.5 accent-[#FFB020]"
                />
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#F59E0B]">
                    <Medal size={15} weight="fill" />
                    <span>加開季軍賽 (第 3 / 4 名決賽)</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#CBD5E1]">
                    準決賽兩位敗者將進行季軍戰，完整決出明確的季軍與殿軍頒獎名次並同步計入戰報海報。
                  </p>
                </div>
              </label>
            )}

            {activeSteps.controls.showGrandFinalsPolicy && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#F4F7FA]">總決賽復活甲政策</div>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { value: 'BRACKET_RESET', label: '完整復活甲重置戰（需贏兩盤）' },
                      { value: 'SINGLE_SET_ADVANTAGE', label: '單局總決賽（上位冠軍 +1 分優勢）' },
                    ] as Array<{ value: GrandFinalsPolicy; label: string }>
                  ).map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() =>
                        updateAnswers({ grandFinalsPolicy: p.value }, 'grandFinalsPolicy')
                      }
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                        answers.grandFinalsPolicy === p.value
                          ? 'border-[#FFB020] bg-[#FFB020]/16 text-[#FFB020]'
                          : 'border-white/12 bg-[#05070B] text-[#A6B4C8]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeSteps.controls.showSeedingMode && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#F4F7FA]">初始種子排序方式</div>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { value: 'RANDOM', label: '隨機抽籤排種' },
                      { value: 'GLICKO2', label: '依 Glicko-2 實力分排種' },
                    ] as Array<{ value: WizardSeedingMode; label: string }>
                  ).map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      onClick={() => updateAnswers({ seedingMode: s.value }, 'seedingMode')}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                        answers.seedingMode === s.value
                          ? 'border-[#00D4FF] bg-[#00D4FF]/14 text-[#00D4FF]'
                          : 'border-white/12 bg-[#05070B] text-[#A6B4C8]'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      }

      case 'Q4':
        return (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F4F7FA]">
              {activeSteps.controls.q4Mode === 'TIMED_WINDOW'
                ? 'Q4. 設定限時積分排位窗口'
                : 'Q4. 設定瑞士積分輪數'}
            </h2>

            {activeSteps.controls.q4Mode === 'TIMED_WINDOW' ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#F4F7FA]">限時長度（分鐘）</label>
                  <input
                    type="number"
                    min={30}
                    max={240}
                    value={answers.timedMinutes}
                    onChange={(e) =>
                      updateAnswers(
                        { timedMinutes: Math.max(30, Number(e.target.value) || 60) },
                        'timedMinutes',
                      )
                    }
                    className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#F4F7FA]">最低晉級完賽場數</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={answers.minMatchesToQualify}
                    onChange={(e) =>
                      updateAnswers(
                        { minMatchesToQualify: Math.max(1, Number(e.target.value) || 4) },
                        'minMatchesToQualify',
                      )
                    }
                    className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
              </div>
            ) : (
              <>
                <p className="text-xs text-[#A6B4C8]">
                  當前配置為 {answers.playerCount} 人取 {answers.topCutSize} 強：足夠的瑞士輪數可拉開勝場分層，避免大量僅一敗的選手單靠小分遺憾止步。
                </p>
                <div className="flex flex-wrap gap-2">
                  {[3, 4, 5, 6, 7].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => updateAnswers({ swissRounds: r }, 'swissRounds')}
                      className={`rounded-full border px-5 py-2 font-mono-num text-sm font-bold transition ${
                        answers.swissRounds === r
                          ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                          : 'border-white/12 bg-[#05070B] text-[#F4F7FA] hover:border-[#00D4FF]/50'
                      }`}
                    >
                      {r} 輪
                    </button>
                  ))}
                </div>
                {recommendation.manualAdvisorReport &&
                  recommendation.manualAdvisorReport.cutAnalysis.oneLossOrBetterCutMax > 0 && (
                    <div className="space-y-1.5 rounded-2xl border border-[#FFB020]/45 bg-[#FFB020]/10 p-4 text-xs text-[#FFB020]">
                      <div className="flex items-center gap-1.5 font-bold">
                        <Warning size={16} weight="fill" />
                        <span>同分淘汰風險提示</span>
                      </div>
                      <p className="leading-relaxed text-[#FDE68A]">
                        以 {answers.playerCount} 人打 {answers.swissRounds} 輪瑞士積分取 {answers.topCutSize} 強，預計可能有{' '}
                        {recommendation.manualAdvisorReport.cutAnalysis.oneLossOrBetterCutMin}–
                        {recommendation.manualAdvisorReport.cutAnalysis.oneLossOrBetterCutMax} 位僅 1 敗以內選手因小分落榜；建議增加瑞士輪數或放大淘汰名額至 16 強。
                      </p>
                    </div>
                  )}
              </>
            )}
          </div>
        );

      case 'Q5':
        return (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F4F7FA]">
              Q5. 單場計分賽制與官方禁表
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {MATCH_FORMAT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updateAnswers({ matchFormat: opt.value }, 'matchFormat')}
                  className={`rounded-2xl border p-4 text-left transition ${
                    answers.matchFormat === opt.value
                      ? 'border-[#00D4FF] bg-[#00D4FF]/12'
                      : 'border-white/10 bg-[#05070B] hover:border-white/25'
                  }`}
                >
                  <div className="text-sm font-bold text-[#F4F7FA]">{opt.label}</div>
                  <div className="mt-1 text-xs text-[#8B97A8]">{opt.desc}</div>
                </button>
              ))}
            </div>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-white/10 bg-[#05070B] p-3.5 text-xs text-[#F4F7FA]">
              <input
                type="checkbox"
                checked={answers.use2026Banlist}
                onChange={(e) =>
                  updateAnswers({ use2026Banlist: e.target.checked }, 'use2026Banlist')
                }
                className="accent-[#00D4FF]"
              />
              <span>啟用 2026 官方環境平衡禁限表（系統於配裝驗證時自動標示）</span>
            </label>
          </div>
        );

      case 'Q6':
        return (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F4F7FA]">
              Q6. 牌表提交、可視性與第二階段換裝窗口
            </h2>
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-[#F4F7FA]">牌表公開政策</div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {(
                  [
                    {
                      val: 'CLOSED_SWISS_OPEN_TOPCUT',
                      label: '預賽隱藏 · 淘汰賽公開',
                    },
                    { val: 'OPEN_ALL_PHASES', label: '全程公開牌表' },
                    { val: 'CLOSED_ALL_PHASES', label: '全程僅裁判可見' },
                  ] as Array<{ val: DeckVisibilityPolicy; label: string }>
                ).map((p) => (
                  <button
                    key={p.val}
                    type="button"
                    onClick={() => updateAnswers({ deckVisibility: p.val }, 'deckVisibility')}
                    className={`rounded-2xl border p-3.5 text-xs font-bold transition ${
                      answers.deckVisibility === p.val
                        ? 'border-[#00D4FF] bg-[#00D4FF]/12 text-[#00D4FF]'
                        : 'border-white/10 bg-[#05070B] text-[#A6B4C8]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {activeSteps.controls.showPhase2Resubmit && (
              <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-white/10 bg-[#05070B] p-3.5 text-xs text-[#F4F7FA]">
                <input
                  type="checkbox"
                  checked={answers.allowPhase2Resubmit}
                  onChange={(e) =>
                    updateAnswers(
                      { allowPhase2Resubmit: e.target.checked },
                      'allowPhase2Resubmit',
                    )
                  }
                  className="accent-[#00D4FF]"
                />
                <span>允許淘汰賽晉級選手於第二階段窗口微調 3on3 配裝（自動記錄換裝對比）</span>
              </label>
            )}
          </div>
        );

      case 'Q7':
        return (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F4F7FA]">
              Q7. 現場對戰盤數量與場地時限
            </h2>
            <p className="text-xs text-[#A6B4C8]">
              增加賽道可大幅壓縮預賽與淘汰賽總時長，右側將即時更新完賽分鐘區間。
            </p>
            <div className="flex flex-wrap gap-2">
              {[2, 3, 4, 6, 8, 12].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => updateAnswers({ stadiumCount: s }, 'stadiumCount')}
                  className={`rounded-full border px-5 py-2 font-mono-num text-sm font-bold transition ${
                    answers.stadiumCount === s
                      ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                      : 'border-white/12 bg-[#05070B] text-[#F4F7FA] hover:border-[#00D4FF]/50'
                  }`}
                >
                  {s} 座賽道
                </button>
              ))}
            </div>

            <div className="max-w-xs space-y-1.5 pt-2">
              <label className="block text-xs font-semibold text-[#A6B4C8]">
                場地租借時限（分鐘，選填）
              </label>
              <input
                type="number"
                min={60}
                max={720}
                placeholder="例如：240"
                value={answers.venueTimeCapMinutes ?? ''}
                onChange={(e) =>
                  updateAnswers(
                    {
                      venueTimeCapMinutes: e.target.value ? Number(e.target.value) : null,
                    },
                    'venueTimeCapMinutes',
                  )
                }
                className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            {makespan.mitigations.length > 0 && (
              <div className="space-y-2 rounded-2xl border border-[#FFB020]/40 bg-[#FFB020]/10 p-4">
                <div className="text-xs font-bold text-[#FFB020]">一鍵省時建議</div>
                {makespan.mitigations.map((m) => {
                  const localized = formatMitigationZh(m);
                  return (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#05070B]/80 p-3 text-xs"
                    >
                      <div>
                        <div className="font-bold text-[#F4F7FA]">{localized.title}</div>
                        <div className="text-[11px] text-[#A6B4C8]">
                          預計節省 {m.estimatedMinSaved}–{m.estimatedMaxSaved} 分鐘 · {localized.desc}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateAnswers(m.patch)}
                        className="rounded-full bg-[#FFB020] px-3.5 py-1.5 text-xs font-bold text-[#05070B] hover:bg-[#FFC24D]"
                      >
                        套用省時方案
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );

      case 'Q8':
        return (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F4F7FA]">
              Q8. 報名可見度、認證場地與開賽資訊
            </h2>
            {renderVenueAndLogisticsFields('wizard')}
          </div>
        );
    }
  };

  const renderCustomSingleScreen = () => {
    const isRoundRobin = answers.entryStage === 'ROUND_ROBIN';
    const isDirectElim = answers.entryStage === 'DIRECT_ELIM';
    const isTimedRanked = answers.entryStage === 'TIMED_RANKED_TO_TOPCUT';
    const isSwiss = answers.entryStage === 'SWISS_TO_TOPCUT';
    const standardCuts = legalCuts.legalCutSizes.filter((k) => k !== 12);
    const hasAdvancedTop12 =
      !isRoundRobin &&
      !isDirectElim &&
      ((legalCuts.advancedCutSizes?.includes(12) ?? false) || answers.playerCount > 12);
    const customPlayerChips = isRoundRobin
      ? [4, 6, 8, 12, 16, 20]
      : isDirectElim
        ? [4, 8, 16, 32, 64]
        : [8, 16, 20, 32, 35, 64];

    return (
      <div data-testid="host-custom-form" className="bezel-card rounded-3xl p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-4">
          <div>
            <h2 className="font-display text-xl font-extrabold text-[#F4F7FA]">
              {t('host.customCardTitle')}
            </h2>
            <p className="mt-0.5 text-xs text-[#A6B4C8]">
              {t('host.customCardSub')}
            </p>
          </div>
          <span className="rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-3 py-1 text-[11px] font-bold text-[#00D4FF]">
            {t('host.sharedStateBadge')}
          </span>
        </div>

        {/* Section 1: Entry Stage Format Pills */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-[#F4F7FA]">{t('host.sec1Title')}</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              [
                { stage: 'SWISS_TO_TOPCUT' as const, short: t('host.stageSwissShort') },
                { stage: 'TIMED_RANKED_TO_TOPCUT' as const, short: t('host.stageTimedShort') },
                { stage: 'ROUND_ROBIN' as const, short: t('host.stageRRShort') },
                { stage: 'DIRECT_ELIM' as const, short: t('host.stageDirectShort') },
              ] as const
            ).map((opt) => {
              const active = answers.entryStage === opt.stage;
              return (
                <button
                  key={opt.stage}
                  type="button"
                  data-testid={`custom-stage-${opt.stage}`}
                  onClick={() => updateAnswers({ entryStage: opt.stage }, 'entryStage')}
                  className={`rounded-2xl border px-3 py-2.5 text-xs font-bold transition ${
                    active
                      ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                      : 'border-white/12 bg-[#05070B] text-[#F4F7FA] hover:border-[#00D4FF]/55'
                  }`}
                >
                  {opt.short}
                </button>
              );
            })}
          </div>
        </div>

        {/* Section 2: Player Count + Prelim Rounds / Timed Window + Stadiums */}
        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-white/8 bg-[#05070B]/70 p-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="custom-player-count" className="block text-xs font-bold text-[#F4F7FA]">
              2. 參賽人數 (N)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {customPlayerChips.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => updateAnswers({ playerCount: n, seatCap: n }, 'playerCount')}
                  className={`rounded-full border px-3 py-1 font-mono-num text-xs font-bold transition ${
                    answers.playerCount === n
                      ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                      : 'border-white/12 bg-[#0B0F17] text-[#F4F7FA] hover:border-[#00D4FF]/50'
                  }`}
                >
                  {n}人
                </button>
              ))}
            </div>
            <input
              id="custom-player-count"
              data-testid="custom-player-count-input"
              type="number"
              min={3}
              max={256}
              value={customPlayerInput}
              onChange={(e) => {
                const raw = e.target.value;
                setCustomPlayerInput(raw);
                const parsed = Number(raw);
                if (Number.isInteger(parsed) && parsed >= 3 && parsed <= 256) {
                  updateAnswers({ playerCount: parsed, seatCap: parsed }, 'playerCount');
                }
              }}
              onBlur={() => {
                const parsed = Number(customPlayerInput);
                const clamped = Number.isFinite(parsed)
                  ? Math.max(3, Math.min(256, Math.round(parsed)))
                  : answers.playerCount;
                setCustomPlayerInput(String(clamped));
                if (clamped !== answers.playerCount) {
                  updateAnswers({ playerCount: clamped, seatCap: clamped }, 'playerCount');
                }
              }}
              className="font-mono-num w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3.5 py-2 text-sm font-bold text-white focus:border-[#00D4FF] focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold text-[#F4F7FA]">3. 賽道數量 &amp; 預賽參數</div>
            <div className="flex flex-wrap gap-1.5">
              {[2, 3, 4, 6, 8, 12].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => updateAnswers({ stadiumCount: s }, 'stadiumCount')}
                  className={`rounded-full border px-3 py-1 font-mono-num text-xs font-bold transition ${
                    answers.stadiumCount === s
                      ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                      : 'border-white/12 bg-[#0B0F17] text-[#F4F7FA] hover:border-[#00D4FF]/50'
                  }`}
                >
                  {s}盤
                </button>
              ))}
            </div>

            {isSwiss && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-semibold text-[#8B97A8]">瑞士輪數：</span>
                {[3, 4, 5, 6, 7].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => updateAnswers({ swissRounds: r }, 'swissRounds')}
                    className={`rounded-full border px-2.5 py-1 font-mono-num text-xs font-bold transition ${
                      answers.swissRounds === r
                        ? 'border-[#FFB020] bg-[#FFB020] text-[#05070B]'
                        : 'border-white/12 bg-[#0B0F17] text-[#A6B4C8]'
                    }`}
                  >
                    {r}R
                  </button>
                ))}
              </div>
            )}

            {isTimedRanked && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <label className="block text-[10px] text-[#8B97A8]">限時（分鐘）</label>
                  <input
                    type="number"
                    min={30}
                    max={240}
                    value={answers.timedMinutes}
                    onChange={(e) =>
                      updateAnswers(
                        { timedMinutes: Math.max(30, Number(e.target.value) || 60) },
                        'timedMinutes',
                      )
                    }
                    className="font-mono-num mt-0.5 w-full rounded-lg border border-white/14 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#8B97A8]">最低有效場數</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={answers.minMatchesToQualify}
                    onChange={(e) =>
                      updateAnswers(
                        { minMatchesToQualify: Math.max(1, Number(e.target.value) || 4) },
                        'minMatchesToQualify',
                      )
                    }
                    className="font-mono-num mt-0.5 w-full rounded-lg border border-white/14 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
              </div>
            )}

            {isRoundRobin && (
              <div className="rounded-xl border border-[#00D4FF]/30 bg-[#00D4FF]/10 px-3 py-1.5 text-[11px] font-semibold text-[#00D4FF]">
                單循環共 {Math.floor((answers.playerCount * (answers.playerCount - 1)) / 2)} 場交手
                {answers.playerCount % 2 === 1 ? '（單數人數自動輪空）' : ''}
              </div>
            )}
          </div>
        </div>

        {/* Section 3: Target Score / Match Format & Deck Policy */}
        <div className="space-y-3">
          <div className="text-xs font-bold text-[#F4F7FA]">4. 單場目標分、禁表與牌表政策</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {MATCH_FORMAT_OPTIONS.map((opt) => {
              const active = answers.matchFormat === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updateAnswers({ matchFormat: opt.value }, 'matchFormat')}
                  className={`rounded-2xl border p-2.5 text-left transition ${
                    active
                      ? 'border-[#00D4FF] bg-[#00D4FF]/14'
                      : 'border-white/10 bg-[#05070B] hover:border-white/25'
                  }`}
                >
                  <div className="text-xs font-bold text-[#F4F7FA]">
                    {MATCH_FORMAT_SHORT[opt.value]}
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#8B97A8]">{opt.desc}</div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/8 bg-[#05070B]/70 px-3.5 py-2.5 text-xs">
            <label className="flex cursor-pointer items-center gap-2 text-[#F4F7FA]">
              <input
                type="checkbox"
                checked={answers.use2026Banlist}
                onChange={(e) =>
                  updateAnswers({ use2026Banlist: e.target.checked }, 'use2026Banlist')
                }
                className="accent-[#00D4FF]"
              />
              <span>2026 官方禁限表</span>
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { val: 'CLOSED_SWISS_OPEN_TOPCUT' as const, label: '預賽隱/淘汰開' },
                  { val: 'OPEN_ALL_PHASES' as const, label: '全程公開牌表' },
                  { val: 'CLOSED_ALL_PHASES' as const, label: '僅裁判可見' },
                ] as const
              ).map((p) => (
                <button
                  key={p.val}
                  type="button"
                  onClick={() => updateAnswers({ deckVisibility: p.val }, 'deckVisibility')}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                    answers.deckVisibility === p.val
                      ? 'border-[#00D4FF] bg-[#00D4FF]/14 text-[#00D4FF]'
                      : 'border-white/12 bg-[#0B0F17] text-[#A6B4C8]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Section 4: Top Cut & Resurrection Shield */}
        <div className="space-y-3 rounded-2xl border border-white/8 bg-[#05070B]/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#F4F7FA]">
              5. 淘汰切線與復活甲結構（8U+8L / 4U+4L / AFL / 單敗）
            </div>
            <span className="font-mono-num text-[11px] font-bold text-[#FFB020]">
              {formatFormatDisplayWithSplit(answers)}
            </span>
          </div>

          {!isDirectElim && (
            <div className="flex flex-wrap items-center gap-1.5">
              {standardCuts.map((k) => {
                const active = answers.topCutSize === k;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() =>
                      updateAnswers({ topCutSize: k, includeAdvancedCuts: false }, 'topCutSize')
                    }
                    className={`rounded-full border px-3.5 py-1.5 font-mono-num text-xs font-bold transition ${
                      active
                        ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                        : 'border-white/12 bg-[#0B0F17] text-[#F4F7FA] hover:border-[#00D4FF]/55'
                    }`}
                  >
                    {k === 0 ? '無淘汰賽' : `Top ${k}`}
                  </button>
                );
              })}
              {hasAdvancedTop12 && (
                <button
                  type="button"
                  onClick={() =>
                    updateAnswers(
                      {
                        includeAdvancedCuts: true,
                        topCutSize: 12,
                        topCutFormat: 'SPLIT_START_DE',
                      },
                      'topCutSize',
                    )
                  }
                  className={`rounded-full border px-3.5 py-1.5 font-mono-num text-xs font-bold transition ${
                    answers.topCutSize === 12
                      ? 'border-[#FFB020] bg-[#FFB020] text-[#05070B]'
                      : 'border-white/12 bg-[#0B0F17] text-[#A6B4C8] hover:border-[#FFB020]/60'
                  }`}
                >
                  Top 12 (4U+8L)
                </button>
              )}
            </div>
          )}

          {legalFormats.legalFormats.length > 0 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {legalFormats.legalFormats.map((opt) => {
                const active = answers.topCutFormat === opt.format;
                return (
                  <button
                    key={opt.format}
                    type="button"
                    onClick={() => updateAnswers({ topCutFormat: opt.format }, 'topCutFormat')}
                    className={`rounded-xl border px-3 py-2.5 text-left transition ${
                      active
                        ? 'border-[#00D4FF] bg-[#00D4FF]/14'
                        : 'border-white/10 bg-[#0B0F17] hover:border-white/25'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#F4F7FA]">
                      {FORMAT_SHORT_LABELS[opt.format]}
                      {opt.lowerCount > 0 ? ` (${opt.upperCount}U+${opt.lowerCount}L)` : ''}
                    </div>
                    <div className="mt-0.5 text-[10px] text-[#8B97A8]">
                      {FORMAT_LABELS[opt.format]}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {answers.topCutFormat === 'SPLIT_START_DE' && renderSplitStartSchematic()}

          {answers.topCutFormat === 'SINGLE_ELIM' && answers.topCutSize >= 4 && (
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#F4F7FA]">
              <input
                type="checkbox"
                checked={answers.includeThirdPlace}
                onChange={(e) =>
                  updateAnswers({ includeThirdPlace: e.target.checked }, 'includeThirdPlace')
                }
                className="accent-[#FFB020]"
              />
              <span>加開季軍賽（第 3 / 4 名決賽）</span>
            </label>
          )}

          {(answers.topCutFormat === 'SPLIT_START_DE' || answers.topCutFormat === 'DOUBLE_ELIM') && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] font-semibold text-[#8B97A8]">總決賽政策：</span>
              {(
                [
                  { value: 'BRACKET_RESET' as const, label: '完整復活甲重置戰' },
                  { value: 'SINGLE_SET_ADVANTAGE' as const, label: '單局 +1 分優勢' },
                ] as const
              ).map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() =>
                    updateAnswers({ grandFinalsPolicy: p.value }, 'grandFinalsPolicy')
                  }
                  className={`rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                    answers.grandFinalsPolicy === p.value
                      ? 'border-[#FFB020] bg-[#FFB020]/16 text-[#FFB020]'
                      : 'border-white/12 bg-[#0B0F17] text-[#A6B4C8]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Section 5: Venue Picker, ISO DateTime, Club, Tier & Visibility */}
        <div className="space-y-3">
          <div className="text-xs font-bold text-[#F4F7FA]">
            6. 時間、認證門店場地與公開設定
          </div>
          {renderVenueAndLogisticsFields('custom')}
        </div>

        {error && (
          <div className="rounded-2xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 p-3 text-xs text-[#FF8CA0]">
            {error}
          </div>
        )}

        {/* 1-Click Create Action Bar */}
        <div className="flex flex-col gap-3 border-t border-white/8 pt-4 sm:flex-row sm:items-center">
          <button
            type="button"
            data-testid="custom-create-submit-btn"
            disabled={creating}
            onClick={() => handleLaunchTournament(false)}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#00D4FF] px-6 py-3.5 text-sm font-extrabold text-[#05070B] shadow-[0_12px_32px_rgba(0,212,255,0.28)] transition hover:bg-[#3CE0FF] active:scale-[0.98] disabled:opacity-50"
          >
            <RocketLaunch size={18} weight="bold" />
            <span>{creating ? t('host.creatingBtn') : t('host.createAndPosterBtn')}</span>
          </button>

          {!recommendation.matchesRecommendation && (
            <button
              type="button"
              disabled={creating}
              onClick={() => handleLaunchTournament(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#FFB020]/50 bg-[#FFB020]/14 px-5 py-3.5 text-xs font-bold text-[#FFB020] transition hover:bg-[#FFB020]/22 disabled:opacity-50"
            >
              <Sparkle size={15} weight="fill" />
              <span>{t('host.adoptRecommendedBtn')}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-8 space-y-6">
      {/* Header + Prominent Dual-Mode Selector + Organizer Presets */}
      <div className="bezel-outer">
        <div className="bezel-inner p-6 sm:p-8 space-y-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#F4F7FA] sm:text-4xl">
                {hostMode === 'custom' ? t('host.customTitle') : t('host.wizardTitle')}
              </h1>
              <p className="mt-2 text-sm text-[#A6B4C8]">
                {t('host.subtitle')}
              </p>
            </div>
          </div>

          {/* Prominent Top Dual-Mode Selector BEFORE form steps */}
          <div
            role="tablist"
            aria-label={t('host.customTitle')}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={hostMode === 'custom'}
              data-testid="host-mode-custom"
              onClick={() => switchHostMode('custom')}
              className={`flex items-start gap-3.5 rounded-2xl border p-4 text-left transition ${
                hostMode === 'custom'
                  ? 'border-[#00D4FF] bg-[#00D4FF]/14 shadow-[0_8px_24px_rgba(0,212,255,0.14)]'
                  : 'border-white/12 bg-[#05070B] hover:border-white/25'
              }`}
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  hostMode === 'custom'
                    ? 'bg-[#00D4FF] text-[#05070B]'
                    : 'border border-white/12 bg-[#0B0F17] text-[#A6B4C8]'
                }`}
              >
                <SlidersHorizontal size={20} weight="bold" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold text-[#F4F7FA]">
                    {t('host.modeCustomTitle')}
                  </span>
                  <span className="rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/12 px-2 py-0.5 text-[10px] font-bold text-[#00D4FF]">
                    {t('host.modeCustomBadge')}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#A6B4C8]">
                  {t('host.modeCustomDesc')}
                </p>
              </div>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={hostMode === 'wizard'}
              data-testid="host-mode-wizard"
              onClick={() => switchHostMode('wizard')}
              className={`flex items-start gap-3.5 rounded-2xl border p-4 text-left transition ${
                hostMode === 'wizard'
                  ? 'border-[#FFB020] bg-[#FFB020]/14 shadow-[0_8px_24px_rgba(255,176,32,0.14)]'
                  : 'border-white/12 bg-[#05070B] hover:border-white/25'
              }`}
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  hostMode === 'wizard'
                    ? 'bg-[#FFB020] text-[#05070B]'
                    : 'border border-white/12 bg-[#0B0F17] text-[#A6B4C8]'
                }`}
              >
                <Sparkle size={20} weight="fill" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold text-[#F4F7FA]">
                    {t('host.modeWizardTitle')}
                  </span>
                  <span className="rounded-full border border-[#FFB020]/40 bg-[#FFB020]/12 px-2 py-0.5 text-[10px] font-bold text-[#FFB020]">
                    {t('host.modeWizardBadge')}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#A6B4C8]">
                  {t('host.modeWizardDesc')}
                </p>
              </div>
            </button>
          </div>

          {/* 5 Authentic Organizer Presets */}
          <div className="flex flex-wrap items-center gap-2 border-t border-white/8 pt-4">
            <span className="text-xs font-semibold text-[#8B97A8]">{t('host.presetsLabel')}</span>
            {ORGANIZER_PRESETS.map((preset) => {
              const isMatch =
                answers.entryStage === preset.patch.entryStage &&
                answers.playerCount === preset.patch.playerCount &&
                answers.swissRounds === preset.patch.swissRounds &&
                answers.topCutSize === preset.patch.topCutSize &&
                answers.topCutFormat === preset.patch.topCutFormat;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyOrganizerPreset(preset)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                    isMatch
                      ? 'border-[#00D4FF] bg-[#00D4FF]/18 text-[#00D4FF]'
                      : 'border-white/14 bg-[#05070B] text-[#CBD5E1] hover:border-[#00D4FF]/50 hover:text-white'
                  }`}
                >
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Split: Left Custom Single-Screen OR Adaptive Wizard Steps | Right Live Makespan & Advisor */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-4">
          {/* Non-intrusive Auto-Sync Toast */}
          {autoSyncToast && (
            <div
              role="status"
              data-testid="host-autosync-toast"
              className="flex items-center justify-between gap-3 rounded-2xl border border-[#10B981]/40 bg-[#10B981]/12 px-4 py-2.5 text-xs font-semibold text-[#6EE7B7]"
            >
              <div className="flex items-center gap-2">
                <Sparkle size={15} weight="fill" className="shrink-0 text-[#10B981]" />
                <span>{autoSyncToast}</span>
              </div>
              <button
                type="button"
                onClick={() => setAutoSyncToast(null)}
                aria-label="關閉自動對齊提示"
                className="rounded-full p-0.5 text-[#6EE7B7]/80 hover:text-white"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {lastAdjustments.length > 0 && (
            <div className="rounded-2xl border border-[#00D4FF]/30 bg-[#00D4FF]/10 px-4 py-2.5 text-xs text-[#A6E8FF]">
              系統自動校驗：{lastAdjustments[0]}
            </div>
          )}

          {hostMode === 'custom' ? (
            renderCustomSingleScreen()
          ) : (
            <>
              {/* Interactive Step Progress Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {activeSteps.steps.map((step, idx) => {
                  const isCurrent = !showSummary && idx === clampedStepIdx;
                  const isDone = showSummary || idx < clampedStepIdx;
                  return (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => {
                        setShowSummary(false);
                        setActiveStepIdx(idx);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono-num text-xs font-bold transition ${
                        isCurrent
                          ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                          : isDone
                            ? 'border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981]'
                            : 'border-white/10 bg-[#0B0F17] text-[#8B97A8] hover:text-white'
                      }`}
                    >
                      <span>{step.id}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setShowSummary(true)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    showSummary
                      ? 'border-[#FFB020] bg-[#FFB020] text-[#05070B]'
                      : 'border-white/12 bg-[#0B0F17] text-[#A6B4C8] hover:text-white'
                  }`}
                >
                  <Sparkle size={13} weight="fill" />
                  <span>{t('host.wizardSummaryTab')}</span>
                </button>
              </div>

              {/* Active Step Card OR Final Recommendation Summary */}
              <div className="bezel-card rounded-3xl p-6 sm:p-7">
                {!showSummary && currentStep ? (
                  <>
                    {renderStepBody(currentStep.id)}

                    <div className="mt-8 flex items-center justify-between border-t border-white/8 pt-5">
                      <button
                        type="button"
                        disabled={clampedStepIdx === 0}
                        onClick={() => setActiveStepIdx((i) => Math.max(0, i - 1))}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-[#05070B] px-4 py-2 text-xs font-bold text-[#F4F7FA] hover:border-white/30 disabled:opacity-40"
                      >
                        <ArrowLeft size={14} weight="bold" />
                        <span>{t('host.prevStep')}</span>
                      </button>

                      {clampedStepIdx < activeSteps.steps.length - 1 ? (
                        <button
                          type="button"
                          onClick={() => setActiveStepIdx((i) => i + 1)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#00D4FF] px-5 py-2.5 text-xs font-bold text-[#05070B] hover:bg-[#3CE0FF]"
                        >
                          <span>{t('host.nextStep')}</span>
                          <ArrowRight size={14} weight="bold" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowSummary(true)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#FFB020] px-5 py-2.5 text-xs font-bold text-[#05070B] hover:bg-[#FFC24D]"
                        >
                          <span>{t('host.viewSummaryBtn')}</span>
                          <ArrowRight size={14} weight="bold" />
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="space-y-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="font-display text-2xl font-bold text-[#F4F7FA]">
                          {t('host.summaryTitle')}
                        </h2>
                        <p className="mt-1 text-xs leading-relaxed text-[#A6B4C8]">
                          {formatRecommendationRationaleZh(recommendation)}
                        </p>
                      </div>
                      <CheckCircle size={24} weight="fill" className="shrink-0 text-[#10B981]" />
                    </div>

                    {recommendation.diffs.length > 0 && (
                      <div className="rounded-2xl border border-[#FFB020]/40 bg-[#FFB020]/10 p-4 space-y-2.5">
                        <div className="text-xs font-bold text-[#FFB020]">
                          發現 {recommendation.diffs.length} 項可優化項目（推薦一鍵採納）
                        </div>
                        {recommendation.diffs.map((d) => (
                          <div
                            key={String(d.field)}
                            className="rounded-xl border border-white/10 bg-[#05070B]/80 p-3 text-xs"
                          >
                            <div className="font-bold text-[#F4F7FA]">
                              {DIFF_FIELD_LABELS_ZH[d.field] ?? '賽事設定'}：
                              <span className="text-[#CBD5E1]">
                                {formatFieldValueZh(d.field, d.manualValue)}
                              </span>{' '}
                              →{' '}
                              <span className="text-[#10B981]">
                                {formatFieldValueZh(d.field, d.recommendedValue)}
                              </span>
                            </div>
                            <div className="mt-1 text-[11px] text-[#A6B4C8]">
                              {formatDiffReasonZh(d.field, recommendation)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="rounded-2xl border border-white/10 bg-[#05070B] p-4">
                        <div className="text-[#6E7E94]">{t('host.manualDuration')}</div>
                        <div className="font-mono-num mt-1 text-xl font-bold text-[#F4F7FA]">
                          {recommendation.manualMakespan.minMinutes}–
                          {recommendation.manualMakespan.maxMinutes} {t('common.minsUnit')}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-[#10B981]/35 bg-[#10B981]/10 p-4">
                        <div className="text-[#10B981]">{t('host.recommendedDuration')}</div>
                        <div className="font-mono-num mt-1 text-xl font-bold text-[#F4F7FA]">
                          {recommendation.recommendedMakespan.minMinutes}–
                          {recommendation.recommendedMakespan.maxMinutes} {t('common.minsUnit')}
                        </div>
                      </div>
                    </div>

                    {error && (
                      <div className="rounded-2xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 p-3 text-xs text-[#FF8CA0]">
                        {error}
                      </div>
                    )}

                    <div className="flex flex-col gap-3 sm:flex-row">
                      <button
                        type="button"
                        disabled={creating}
                        onClick={() => handleLaunchTournament(true)}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#00D4FF] px-6 py-3.5 text-sm font-bold text-[#05070B] transition hover:bg-[#3CE0FF] active:scale-[0.98] disabled:opacity-50"
                      >
                        <RocketLaunch size={18} weight="bold" />
                        <span>{creating ? t('host.creatingBtn') : t('host.launchRecommendedBtn')}</span>
                      </button>

                      {!recommendation.matchesRecommendation && (
                        <button
                          type="button"
                          disabled={creating}
                          onClick={() => handleLaunchTournament(false)}
                          className="inline-flex items-center justify-center gap-2 rounded-full border border-white/18 bg-[#05070B] px-5 py-3.5 text-xs font-bold text-[#F4F7FA] hover:border-[#00D4FF]/50 disabled:opacity-50"
                        >
                          <span>{t('host.launchManualBtn')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Right Sticky Real-Time Makespan & Advisor Column */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bezel-outer">
            <div className="bezel-inner p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-[#F4F7FA]">
                  <Clock size={18} weight="bold" className="text-[#00D4FF]" />
                  <span>{t('host.makespanTitle')}</span>
                </div>
                <span className={`rounded-full border px-3 py-0.5 text-xs font-bold ${severityStyle}`}>
                  {makespan.overtimeSeverity === 'OK'
                    ? t('host.severityOk')
                    : makespan.overtimeSeverity === 'AMBER'
                      ? t('host.severityAmber')
                      : t('host.severityRed')}
                </span>
              </div>

              <div>
                <div className="font-mono-num text-4xl font-extrabold tracking-tight text-[#F4F7FA]">
                  {makespan.minMinutes} - {makespan.maxMinutes}
                  <span className="ml-1.5 text-base font-medium text-[#8B97A8]">
                    {t('common.minsUnit')}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#A6B4C8]">
                  {answers.playerCount} {t('common.playersUnit')} · {answers.stadiumCount}{' '}
                  {t('common.stadiumsUnit')} · {ENTRY_STAGE_LABELS[answers.entryStage].title}
                </p>
              </div>

              {/* Phase Breakdown in Traditional Chinese */}
              <div className="space-y-2.5 border-t border-white/8 pt-4 text-xs">
                {(
                  [
                    { key: 'prelim' as const, data: makespan.breakdown.prelim },
                    { key: 'phase2Unlock' as const, data: makespan.breakdown.phase2Unlock },
                    { key: 'topCut' as const, data: makespan.breakdown.topCut },
                  ]
                )
                  .filter((p) => p.data.maxMinutes > 0)
                  .map((phase) => (
                    <div
                      key={phase.key}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-white/8 bg-[#05070B] px-3.5 py-2.5"
                    >
                      <span className="text-[#A6B4C8]">
                        {formatPhaseLabelZh(phase.key, answers)}
                      </span>
                      <span className="shrink-0 font-mono-num font-bold text-[#F4F7FA]">
                        {Math.round(phase.data.minMinutes)}–{Math.round(phase.data.maxMinutes)} 分鐘
                      </span>
                    </div>
                  ))}
              </div>

              {/* Localized Warnings */}
              {makespanWarningsZh.length > 0 && (
                <div className="space-y-1.5 rounded-2xl border border-[#FF3B5C]/40 bg-[#FF3B5C]/10 p-3.5 text-xs text-[#FF8CA0]">
                  {makespanWarningsZh.map((w) => (
                    <div key={w} className="flex items-start gap-2">
                      <Lightning size={14} weight="fill" className="mt-0.5 shrink-0 text-[#FF3B5C]" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Current Configuration Snapshot */}
              <div className="rounded-2xl border border-white/8 bg-[#05070B] p-4 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-[#F4F7FA]">
                  <ShieldCheck size={15} className="text-[#10B981]" />
                  <span>{t('host.snapshotTitle')}</span>
                </div>
                <div className="flex justify-between gap-2 text-[#A6B4C8]">
                  <span>{t('host.snapshotFormat')}</span>
                  <span className="text-right font-semibold text-[#F4F7FA]">
                    {formatFormatDisplayWithSplit(answers)}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-[#A6B4C8]">
                  <span>{t('host.snapshotScoring')}</span>
                  <span className="text-right font-semibold text-[#F4F7FA]">
                    {MATCH_FORMAT_SHORT[answers.matchFormat]}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-[#A6B4C8]">
                  <span>{t('host.snapshotFlow')}</span>
                  <span className="text-[#00D4FF]">{t('host.snapshotFlowVal')}</span>
                </div>
                <div className="flex items-center gap-1.5 pt-1 text-[11px] text-[#6E7E94]">
                  <QrCode size={13} />
                  <span>{t('host.snapshotQrNote')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Instant White-Backed QR & Group Poster Modal */}
      <QrPosterSheet
        open={Boolean(createdPoster)}
        posterInput={createdPoster?.posterInput ?? null}
        tournamentId={createdPoster?.tournamentId}
        onClose={() => setCreatedPoster(null)}
        onOpenTournamentControl={(tid) => onNavigate(`/tournaments/${tid}`)}
        onOpenJoinPage={(code) => onNavigate(`/join/${code}`)}
      />
    </div>
  );
}
