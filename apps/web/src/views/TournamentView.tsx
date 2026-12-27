import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowsClockwise,
  ArrowsLeftRight,
  BellRinging,
  BellSlash,
  Broadcast,
  ChartBar,
  CheckCircle,
  ClockCounterClockwise,
  CloudSlash,
  DeviceMobile,
  DownloadSimple,
  GitBranch,
  IdentificationCard,
  Image,
  Lightning,
  ListBullets,
  ListNumbers,
  MagnifyingGlass,
  Medal,
  PencilSimple,
  Play,
  Printer,
  QrCode,
  ShieldWarning,
  Stack,
  Ticket,
  Trophy,
  UsersThree,
  WifiHigh,
  Wrench,
} from '@phosphor-icons/react';
import {
  getPlayerBracketPath,
  resolvePhaseTargetScore,
  type BracketFormat,
  type BracketMatchNode,
  type FinishType,
  type JudgeAssignment,
  type StadiumStatus,
  type StadiumUnit,
} from '@beyblade-x/domain';
import type {
  LocalFirstCommandOutbox,
  MatchCommandPayload,
  MatchEvent,
  MatchProjection,
} from '@beyblade-x-arena/sync-protocol';
import {
  ApiError,
  api,
  extractCascadeResetDetails,
  extractConfirmRollbackDetails,
  extractForfeitMeta,
  normalizeDeckRegistrations,
} from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';
import { useI18n, type AppLocale } from '../lib/i18n.tsx';
import { makeZhText } from '../lib/zhText.ts';
import {
  buildEffectiveMatchProjection,
  createTournamentOutbox,
  generateUniqueCommandId,
  type BrowserArenaSyncTransport,
  type ConnectionMode,
} from '../lib/syncTransport.ts';
import type {
  InvitePosterInput,
  TournamentResultPosterInput,
} from '../lib/posterGenerator.ts';
import { buildAttributedUrl, resolveActiveLocale } from '../lib/shareChannels.ts';
import { playTableCallChime } from '../lib/venueFeedback.ts';
import type {
  BracketSlotRef,
  CascadeResetDetails,
  ConfirmRollbackDetails,
  EnrichedPlayerMatchHistoryCard,
  ForfeitSide,
  TournamentDetailResponse,
  TournamentStatus,
  TournamentSummary,
  ViewerRole,
} from '../lib/types.ts';
import { resolveApiUrl } from '../lib/runtimeConfig.ts';
import { detectClientSurface } from '../pwa.ts';
import { BracketMobileSwimlanes } from '../components/tournament/BracketMobileSwimlanes.tsx';
import { BracketSvgDag } from '../components/tournament/BracketSvgDag.tsx';
import {
  JudgeCollabBar,
  ScoreCorrectionModal,
  type ScoreCorrectionTarget,
} from '../components/tournament/JudgeCollabBar.tsx';
import { JudgeScorerDrawer } from '../components/tournament/JudgeScorerDrawer.tsx';
import {
  CascadeResetConfirmModal,
  EditMatchScoreModal,
  ForfeitMatchModal,
  OpsAuditTrailSection,
  RollbackConfirmModal,
  WoBadge,
  type EditMatchScoreTarget,
  type ForfeitMatchTarget,
} from '../components/tournament/MatchOpsModals.tsx';
import { RoundRobinTab } from '../components/tournament/RoundRobinTab.tsx';
import { SwissStandingsTab } from '../components/tournament/SwissStandingsTab.tsx';
import { TimedRankedQueuePanel } from '../components/tournament/TimedRankedQueuePanel.tsx';
import { PlayersDecksTab } from '../components/tournament/PlayersDecksTab.tsx';
import { TextDeckEditorModal } from '../components/TextDeckEditorModal.tsx';
import { QrPosterSheet } from '../components/QrPosterSheet.tsx';
import { ResultPosterSheet } from '../components/ResultPosterSheet.tsx';
import { PersonalCardSheet } from '../components/PersonalCardSheet.tsx';
import { formatComboDisplay, formatSignatureDisplay } from '../lib/partsHelpers.ts';

interface TournamentViewProps {
  tournamentId: string;
  onSelectTournament: (id: string) => void;
  onOpenFullMeta: (tournamentId: string) => void;
  onNavigate: (path: string) => void;
}

type SubTab =
  | 'bracket'
  | 'round-robin'
  | 'ranked-queue'
  | 'rankings'
  | 'my-history'
  | 'all-matches'
  | 'swiss'
  | 'players'
  | 'meta';
type BracketDisplayMode = 'mobile' | 'dag';
type AllMatchFilter = 'ALL' | 'TOPCUT' | 'SWISS' | 'ROUND_ROBIN' | 'TIMED_RANKED';

const FALLBACK_TOURNAMENT_NAMES: Record<string, string> = {
  'hk-mk-gp-35': '香港旺角 35 人公開賽',
  'hk-kt-rr-6': '觀塘 6 人單循環賽',
  'hk-mk-ranked-live': '香港旺角限時排位賽 LIVE',
  'hk-ssp-afl-32': '深水埗 AFL 八強賽',
  'jp-akiba-16u8l': '東京秋葉原 16人 8U+8L 復活甲實況',
  'hk-momo-s1-18': 'MOMO杯 S1 爭霸戰 (18人)',
  'hk-ux10-ranked-19': 'UX10 分屍賽 (19人限時排位)',
  'th-bkk-gp-64': '曼谷 64人公開賽',
  'tw-tpe-open-32': '台北 32人公開賽',
  'cn-sz-open-32': '深圳 32人公開賽',
  'kr-seoul-gp-32': '首爾 32人公開賽',
};

function formatTournamentStatusZh(status: TournamentStatus, locale: AppLocale = 'zh-HK'): string {
  const isCN = locale === 'zh-CN';
  const isEN = locale === 'en';
  const isJA = locale === 'ja';
  const isTH = locale === 'th';
  switch (status) {
    case 'REGISTRATION_OPEN':
      return isEN ? 'Registration Open' : isJA ? 'エントリー受付中' : isTH ? 'เปิดรับสมัคร' : isCN ? '报名开放中' : '報名開放中';
    case 'CHECK_IN':
      return isEN ? 'Check-In Open' : isJA ? 'チェックイン中' : isTH ? 'กำลังเช็กอิน' : isCN ? '现场检录中' : '現場檢錄中';
    case 'SWISS':
      return isEN ? 'Prelims Live' : isJA ? '予選進行中' : isTH ? 'รอบคัดเลือก' : isCN ? '预赛进行中' : '預賽進行中';
    case 'PHASE_2_UNLOCK_WINDOW':
      return isEN ? 'Phase 2 Deck Unlock' : isJA ? 'Phase 2 デッキ変更期間' : isTH ? 'ปรับเด็ค Phase 2' : isCN ? '淘汰赛换装窗口' : '淘汰賽換裝窗口';
    case 'TOPCUT':
      return isEN ? 'Top Cut Live' : isJA ? '決勝T進行中' : isTH ? 'รอบ Top Cut' : isCN ? '淘汰赛进行中' : '淘汰賽進行中';
    case 'COMPLETED':
      return isEN ? 'Completed' : isJA ? '大会終了' : isTH ? 'จบการแข่งขัน' : isCN ? '赛事已完结' : '賽事已完結';
  }
}

function formatBracketFormatZh(
  format: BracketFormat,
  upperCount: number,
  lowerCount: number,
  includeThirdPlace?: boolean,
  locale: AppLocale = 'zh-HK',
): string {
  const total = format === 'AFL_FINAL_EIGHT' ? 8 : upperCount + lowerCount;
  const isCN = locale === 'zh-CN';
  const isEN = locale === 'en' || locale === 'ja' || locale === 'th';
  switch (format) {
    case 'SPLIT_START_DE':
      if (isEN) return `Top ${total} Split-Start DE (${upperCount}U+${lowerCount}L)`;
      return isCN
        ? `${total} 强分层双败复活甲 (${upperCount}上+${lowerCount}下)`
        : `${total} 強分層雙敗復活甲 (${upperCount}上+${lowerCount}下)`;
    case 'AFL_FINAL_EIGHT':
      if (isEN) return 'AFL Final Eight (4U+4L)';
      return isCN ? '澳洲 AFL 八强赛 (4上+4下)' : '澳洲 AFL 八強賽 (4上+4下)';
    case 'DOUBLE_ELIM':
      if (isEN) return `Top ${total} Double Elim`;
      return isCN ? `${total} 强标准双败淘汰` : `${total} 強標準雙敗淘汰`;
    case 'SINGLE_ELIM':
      if (isEN) return `Top ${total} Single Elim${includeThirdPlace ? ' (+ 3rd Place)' : ''}`;
      return isCN
        ? `${total} 强单败淘汰${includeThirdPlace ? '（含季军赛）' : ''}`
        : `${total} 強單敗淘汰${includeThirdPlace ? '（含季軍賽）' : ''}`;
  }
}

function formatEntryStageZh(
  entryStage?: string,
  swissRounds?: number,
  isTimedRanked?: boolean,
  locale: AppLocale = 'zh-HK',
): string {
  const isCN = locale === 'zh-CN';
  const isEN = locale === 'en' || locale === 'ja' || locale === 'th';
  if (isTimedRanked || entryStage === 'TIMED_RANKED_TO_TOPCUT') {
    return isEN ? 'Timed Ranked' : isCN ? '限时积分排位赛' : '限時積分排位賽';
  }
  if (entryStage === 'DIRECT_ELIM') {
    return isEN ? 'Direct Elimination' : isCN ? '直接淘汰赛' : '直接淘汰賽';
  }
  if (entryStage === 'ROUND_ROBIN') {
    return isEN ? 'Round Robin' : isCN ? '单循环积分赛' : '單循環積分賽';
  }
  if (isEN) return swissRounds ? `${swissRounds}R Swiss` : 'Swiss Prelims';
  if (isCN) return swissRounds ? `${swissRounds} 轮瑞士积分赛` : '瑞士积分赛';
  return swissRounds ? `${swissRounds} 輪瑞士積分賽` : '瑞士積分賽';
}

function formatStadiumStatusZh(status: StadiumStatus, locale: AppLocale = 'zh-HK'): string {
  const isCN = locale === 'zh-CN';
  const isEN = locale === 'en' || locale === 'ja' || locale === 'th';
  switch (status) {
    case 'IDLE':
      return isEN ? 'Idle' : '待命中';
    case 'CALLED':
      return isEN ? 'Called' : isCN ? '已叫号' : '已叫號';
    case 'IN_PROGRESS':
      return isEN ? 'In Progress' : isCN ? '对战中' : '對戰中';
    case 'DISPUTED':
      return isEN ? 'Disputed' : isCN ? '争议裁决中' : '爭議裁決中';
  }
}

function formatFinishTypeZh(finish: FinishType, locale: AppLocale = 'zh-HK'): string {
  const zh = makeZhText(locale);
  switch (finish) {
    case 'XTREME':
      return zh('極限 +3', 'Xtreme +3');
    case 'BURST':
      return zh('爆裂 +2', 'Burst +2');
    case 'OVER':
      return zh('擊飛 +2', 'Over +2');
    case 'SPIN':
      return zh('持久 +1', 'Spin +1');
  }
}

function localizeMatchRoundLabel(
  matchId: string,
  rawLabel: string,
  locale: AppLocale = 'zh-HK',
): string {
  const zh = makeZhText(locale);
  if (matchId === 'THIRD_PLACE') return zh('季軍賽（第 3 / 4 名）', '3rd Place Match');
  if (matchId === 'GF_RESET') return zh('總決賽重置戰', 'Grand Final Reset');
  if (matchId === 'GF' || matchId === 'GF1') {
    return rawLabel.includes('Set 1')
      ? zh('總決賽（首局）', 'Grand Final (Set 1)')
      : zh('總決賽', 'Grand Final');
  }
  if (matchId === 'UF') return zh('上位決賽', 'Upper Final');
  if (matchId === 'LF') return zh('下位決賽', 'Lower Final');
  if (matchId === 'LSF') return zh('下位準決賽', 'Lower Semifinal');
  const uqf = matchId.match(/^UQF(\d+)$/);
  if (uqf) return zh(`上位八強 ${uqf[1]}`, `Upper QF ${uqf[1]}`);
  const us = matchId.match(/^US(\d+)$/);
  if (us) return zh(`上位準決賽 ${us[1]}`, `Upper SF ${us[1]}`);
  const lr = matchId.match(/^LR(\d+)-(\d+)$/);
  if (lr) return zh(`下位第 ${lr[1]} 輪-${lr[2]}`, `Lower R${lr[1]}-${lr[2]}`);
  const qf = matchId.match(/^QF(\d+)$/);
  if (qf) return zh(`上位資格賽 ${qf[1]}`, `Qualifying Final ${qf[1]}`);
  const ef = matchId.match(/^EF(\d+)$/);
  if (ef) return zh(`下位淘汰賽 ${ef[1]}`, `Elimination Final ${ef[1]}`);
  const sf = matchId.match(/^SF(\d+)$/);
  if (sf) return zh(`準決賽 ${sf[1]}`, `Semifinal ${sf[1]}`);
  const pf = matchId.match(/^PF(\d+)$/);
  if (pf) return zh(`預決賽 ${pf[1]}`, `Prelim Final ${pf[1]}`);
  const se = matchId.match(/^SE-R(\d+)-(\d+)$/);
  if (se) return zh(`淘汰第 ${se[1]} 輪 · 場次 ${se[2]}`, `Elim R${se[1]} · M${se[2]}`);
  return zh(rawLabel);
}

function formatRankDisplayLabel(rankLabel: string, locale: AppLocale = 'zh-HK'): string {
  const zh = makeZhText(locale);
  if (rankLabel === '1') return zh('冠軍', 'Champion');
  if (rankLabel === '2') return zh('亞軍', 'Runner-Up');
  if (rankLabel === '3') return zh('季軍', '3rd Place');
  if (rankLabel === '4') return zh('殿軍', '4th Place');
  if (rankLabel.includes('-')) return zh(`第 ${rankLabel} 名`, `#${rankLabel}`);
  return zh(`第 ${rankLabel} 名`, `#${rankLabel}`);
}

interface UnifiedMatchLogEntry {
  matchId: string;
  phase: 'TOPCUT' | 'SWISS' | 'ROUND_ROBIN' | 'TIMED_RANKED';
  stageLabelZh: string;
  round: number;
  roundLabel: string;
  p1Id: string;
  p2Id: string | null;
  p1Score: number | null;
  p2Score: number | null;
  winnerId: string | null;
  isBye: boolean;
  isForfeit?: boolean;
  forfeitReason?: string | null;
  status: string;
  stadiumLabel: string | null;
  boutsSummary: Array<{ boutNumber: number; finishType: FinishType; winnerSide: 'P1' | 'P2' }>;
  isTopCutNode: boolean;
  sortWeight: number;
}

const OPS_BAR_COPY: Record<
  AppLocale,
  {
    resultPoster: string;
    invitePoster: string;
    exportCsv: string;
    exportCsvTitle: string;
    printSheet: string;
    printSheetTitle: string;
    chimeOff: string;
    chimeOn: string;
    chimeTitle: string;
    chimeToastOn: string;
    chimeToastOff: string;
    refTools: string;
    metaAnalytics: string;
  }
> = {
  'zh-HK': {
    resultPoster: '生成戰報海報',
    invitePoster: '報名海報',
    exportCsv: '匯出 CSV',
    exportCsvTitle: '匯出 UTF-8 Excel 相容 CSV 賽果與名單',
    printSheet: '列印賽程表',
    printSheetTitle: '列印黑白紙本檢錄名單與賽程表',
    chimeOff: '叫號提示音',
    chimeOn: '叫號提示音：開',
    chimeTitle: '開啟後於派單叫號時自動播放提示音與震動提醒',
    chimeToastOn: '已開啟叫號提示音與震動提醒：派桌叫號時將立即提示！',
    chimeToastOff: '已靜音叫號提示音。',
    refTools: '裁判工具箱',
    metaAnalytics: '環境分析',
  },
  'zh-TW': {
    resultPoster: '產生戰報海報',
    invitePoster: '報名海報',
    exportCsv: '匯出 CSV',
    exportCsvTitle: '匯出 UTF-8 Excel 相容 CSV 賽果與名單',
    printSheet: '列印賽程表',
    printSheetTitle: '列印黑白紙本報到名單與賽程表',
    chimeOff: '叫號提示音',
    chimeOn: '叫號提示音：開',
    chimeTitle: '開啟後於派桌叫號時自動播放提示音與震動提醒',
    chimeToastOn: '已開啟叫號提示音與震動提醒：派桌叫號時將立即提示！',
    chimeToastOff: '已靜音叫號提示音。',
    refTools: '裁判工具箱',
    metaAnalytics: '環境分析',
  },
  'zh-CN': {
    resultPoster: '生成战报海报',
    invitePoster: '报名海报',
    exportCsv: '导出 CSV',
    exportCsvTitle: '导出 UTF-8 Excel 兼容 CSV 赛果与名单',
    printSheet: '打印赛程表',
    printSheetTitle: '打印黑白纸质检录名单与赛程表',
    chimeOff: '叫号提示音',
    chimeOn: '叫号提示音：开',
    chimeTitle: '开启后于派桌叫号时自动播放提示音与震动提醒',
    chimeToastOn: '已开启叫号提示音与震动提醒：派桌叫号时将立即提示！',
    chimeToastOff: '已静音叫号提示音。',
    refTools: '裁判工具箱',
    metaAnalytics: '环境分析',
  },
  en: {
    resultPoster: 'Result Poster',
    invitePoster: 'Join Poster',
    exportCsv: 'Export CSV',
    exportCsvTitle: 'Export UTF-8 Excel-compatible CSV standings & matches',
    printSheet: 'Print Schedule',
    printSheetTitle: 'Print monochrome roster & bracket sheet',
    chimeOff: 'Table Chime',
    chimeOn: 'Table Chime: ON',
    chimeTitle: 'Play audio chime & vibration alert when assigned to a stadium',
    chimeToastOn: 'Table call chime & vibration enabled: instant alert on table assignment!',
    chimeToastOff: 'Table call chime muted.',
    refTools: 'Ref Tools',
    metaAnalytics: 'Meta Analytics',
  },
  ja: {
    resultPoster: '戦績ポスター',
    invitePoster: 'エントリーQR',
    exportCsv: 'CSV出力',
    exportCsvTitle: 'UTF-8 Excel対応CSV（順位・全試合ログ）を出力',
    printSheet: '対戦表印刷',
    printSheetTitle: '白黒プリント用チェックイン名簿・対戦表を印刷',
    chimeOff: '呼出チャイム',
    chimeOn: '呼出チャイム：ON',
    chimeTitle: '卓番割当時にチャイム音とバイブレーションで即時通知',
    chimeToastOn: '呼出チャイム＆バイブレーションをONにしました：卓番割当時に通知します！',
    chimeToastOff: '呼出チャイムをミュートしました。',
    refTools: '審判ツール',
    metaAnalytics: '環境分析',
  },
  th: {
    resultPoster: 'โปสเตอร์สรุปผล',
    invitePoster: 'โปสเตอร์รับสมัคร',
    exportCsv: 'ส่งออก CSV',
    exportCsvTitle: 'ส่งออกไฟล์ CSV UTF-8 รองรับ Excel (อันดับและผลแมตช์)',
    printSheet: 'พิมพ์ตารางแข่ง',
    printSheetTitle: 'พิมพ์รายชื่อเช็กอินและสายแข่งขาวดำ',
    chimeOff: 'เสียงเรียกโต๊ะ',
    chimeOn: 'เสียงเรียกโต๊ะ: เปิด',
    chimeTitle: 'เปิดเสียงแจ้งเตือนและสั่นเมื่อถูกเรียกขึ้นสนาม',
    chimeToastOn: 'เปิดเสียงเรียกโต๊ะและการสั่นแล้ว: แจ้งเตือนทันทีเมื่อได้คิวสนาม!',
    chimeToastOff: 'ปิดเสียงเรียกโต๊ะแล้ว',
    refTools: 'เครื่องมือกรรมการ',
    metaAnalytics: 'วิเคราะห์เมต้า',
  },
};

export function TournamentView({
  tournamentId,
  onSelectTournament,
  onOpenFullMeta,
  onNavigate,
}: TournamentViewProps) {
  const { user, openAuthModal } = useAuth();
  const { locale, t } = useI18n();
  const zh = useMemo(() => makeZhText(locale), [locale]);
  const opsCopy = OPS_BAR_COPY[locale] ?? OPS_BAR_COPY['zh-HK'];
  const [tournamentsList, setTournamentsList] = useState<TournamentSummary[]>([]);
  const [detail, setDetail] = useState<TournamentDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [subTab, setSubTab] = useState<SubTab>('bracket');
  const autoTabInitializedForRef = useRef<string | null>(null);
  const [bracketMode, setBracketMode] = useState<BracketDisplayMode>(() =>
    typeof window !== 'undefined' && window.innerWidth >= 1024 ? 'dag' : 'mobile',
  );
  // B3 alignment: default viewerRole to 'PLAYER' until verified as tournament organizer/judge
  const [viewerRole, setViewerRole] = useState<ViewerRole>('PLAYER');
  const viewerRoleManualRef = useRef(false);
  const [authPromptBanner, setAuthPromptBanner] = useState<{
    status: 401 | 403;
    message: string;
  } | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [activeJudgeMatchId, setActiveJudgeMatchId] = useState<string | null>(null);

  // Table-call sound & vibration alerts
  const [tableCallSoundEnabled, setTableCallSoundEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('bxa_table_call_chime') === 'true';
    } catch {
      return false;
    }
  });
  const lastTableCallSigRef = useRef<string | null>(null);
  const tableCallInitializedRef = useRef(false);

  // v4 Pro Ops: Active Judge Role, Score Correction Target & Inline Pure-Text Deck Editor
  const [activeJudgeId, setActiveJudgeId] = useState<string>('judge-head');
  const [correctionTarget, setCorrectionTarget] = useState<ScoreCorrectionTarget | null>(null);
  const [deckEditorPlayerId, setDeckEditorPlayerId] = useState<string | null>(null);

  // v9 Reversible Tournament Ops state (Forfeit, Edit Score, Rollbacks, Bracket Swap)
  const [forfeitTarget, setForfeitTarget] = useState<ForfeitMatchTarget | null>(null);
  const [editScoreTarget, setEditScoreTarget] = useState<EditMatchScoreTarget | null>(null);
  const [rollbackModal, setRollbackModal] = useState<{
    kind: 'SWISS' | 'TOPCUT';
    details: ConfirmRollbackDetails;
  } | null>(null);
  const [rollbackBusy, setRollbackBusy] = useState(false);
  const [editPairingsMode, setEditPairingsMode] = useState(false);
  const [selectedSwapSlot, setSelectedSwapSlot] = useState<BracketSlotRef | null>(null);
  const [pendingSwapCascade, setPendingSwapCascade] = useState<{
    from: BracketSlotRef;
    to: BracketSlotRef;
    details: CascadeResetDetails;
  } | null>(null);
  const [swapBusy, setSwapBusy] = useState(false);

  // My Match History Timeline state
  const [historyPlayerId, setHistoryPlayerId] = useState<string>('');
  const [fetchedHistoryCards, setFetchedHistoryCards] = useState<
    Record<string, EnrichedPlayerMatchHistoryCard[]>
  >({});
  const [historyLoading, setHistoryLoading] = useState(false);

  // All Match Log filters
  const [allMatchFilter, setAllMatchFilter] = useState<AllMatchFilter>('ALL');
  const [allMatchQuery, setAllMatchQuery] = useState('');

  // Local-First Outbox & Connection Telemetry
  const [connectionMode, setConnectionMode] = useState<ConnectionMode>('RECONNECTING');
  const [offlineSimulated, setOfflineSimulated] = useState(false);
  const [outboxRevision, setOutboxRevision] = useState(0);
  const [historicalEvents, setHistoricalEvents] = useState<MatchEvent[]>([]);
  const [syncToast, setSyncToast] = useState<string | null>(null);

  // Organizer Check-in, QR Poster, Battle Report & Personal Honor Card Modals
  const [showQrModal, setShowQrModal] = useState(false);
  const [showResultPosterModal, setShowResultPosterModal] = useState(false);
  const [showPersonalCardModal, setShowPersonalCardModal] = useState(false);
  const [ticketInput, setTicketInput] = useState('');
  const [lifecycleBusy, setLifecycleBusy] = useState(false);
  const lifecycleBusyRef = useRef(false);

  const outboxRef = useRef<LocalFirstCommandOutbox | null>(null);
  const transportRef = useRef<BrowserArenaSyncTransport | null>(null);

  const loadTournamentList = useCallback(async () => {
    try {
      const res = await api.listTournaments();
      setTournamentsList(res.tournaments);
    } catch {
      // non-fatal
    }
  }, []);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getTournament(tournamentId, { viewerRole });
      setDetail(res);
    } catch (err) {
      setError(err instanceof Error ? zh(err.message) : zh('無法讀取賽事資料', 'Failed to load tournament'));
    } finally {
      setLoading(false);
    }
  }, [tournamentId, viewerRole, zh]);

  useEffect(() => {
    void loadTournamentList();
  }, [loadTournamentList]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  // Reset player-specific states when switching tournaments
  useEffect(() => {
    setSelectedPlayerId(null);
    setHistoryPlayerId('');
    setFetchedHistoryCards({});
    setAllMatchFilter('ALL');
    setAllMatchQuery('');
    setDeckEditorPlayerId(null);
    setCorrectionTarget(null);
    setForfeitTarget(null);
    setEditScoreTarget(null);
    setRollbackModal(null);
    setEditPairingsMode(false);
    setSelectedSwapSlot(null);
    setPendingSwapCascade(null);
    setAuthPromptBanner(null);
    setShowPersonalCardModal(false);
    viewerRoleManualRef.current = false;
    lastTableCallSigRef.current = null;
    tableCallInitializedRef.current = false;
    autoTabInitializedForRef.current = null;
  }, [tournamentId]);

  // Reset auto viewerRole derivation whenever signed-in account changes
  useEffect(() => {
    viewerRoleManualRef.current = false;
    setAuthPromptBanner(null);
  }, [user?.bladerId]);

  // Derive whether the logged-in user is this tournament's organizer or assigned judge
  const isTournamentStaff = useMemo(() => {
    if (!user || !detail) return false;
    const summaryExt = detail.tournament as TournamentSummary & {
      organizerBladerId?: string | null;
    };
    if (
      summaryExt.organizerBladerId &&
      summaryExt.organizerBladerId === user.bladerId
    ) {
      return true;
    }
    if (detail.tournament.organizerId && detail.tournament.organizerId === user.bladerId) {
      return true;
    }
    return (detail.judges ?? []).some(
      (j) =>
        (j.bladerId && j.bladerId === user.bladerId) ||
        Boolean(j.inviteCode),
    );
  }, [user, detail]);

  useEffect(() => {
    if (!detail || viewerRoleManualRef.current) return;
    const derivedRole: ViewerRole = isTournamentStaff ? 'ORGANIZER' : 'PLAYER';
    if (viewerRole !== derivedRole) {
      setViewerRole(derivedRole);
    }
  }, [detail, isTournamentStaff, viewerRole]);

  const handleAuthOrMutationError = useCallback(
    (err: unknown, fallbackMessage: string) => {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        const msg =
          err.status === 401
            ? zh('此操作需要先登入主辦方或授權裁判帳號。', 'Organizer or authorized judge sign-in required.')
            : zh(
                `權限不足（HTTP 403）：${err.message || '僅本場賽事主辦方或授權裁判可執行此操作。'}`,
                `Permission denied (HTTP 403): ${err.message || 'Organizer or authorized judge only.'}`,
              );
        setAuthPromptBanner({ status: err.status, message: msg });
        setSyncToast(msg);
        return;
      }
      const msg = err instanceof Error ? zh(err.message) : zh(fallbackMessage);
      setSyncToast(msg);
    },
    [zh],
  );

  const openOrganizerLoginPrompt = useCallback(() => {
    openAuthModal({
      title: zh('切換主辦方 / 裁判登入', 'Organizer / Judge Sign In'),
      subtitle: zh(
        '登入賽事主辦方或授權裁判帳號後，即可進行檢錄、記分與推進賽程。',
        'Sign in as organizer or authorized judge to check in players, score matches, and advance rounds.',
      ),
      onSuccess: () => {
        setAuthPromptBanner(null);
        viewerRoleManualRef.current = false;
        void loadDetail();
      },
    });
  }, [openAuthModal, loadDetail, zh]);

  // Auto-join assistant judge if ?judgeInvite=JDG-XXXX is present in URL
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const inviteCode = params.get('judgeInvite')?.trim();
    if (!inviteCode) return;
    void api
      .joinJudge(tournamentId, { inviteCode })
      .then((res) => {
        setActiveJudgeId(res.judge.judgeId);
        setSyncToast(
          zh(`已透過邀請碼 ${inviteCode} 加入為協助裁判：${res.judge.displayName}`),
        );
        void loadDetail();
      })
      .catch(() => {
        // ignore stale invite query param
      });
  }, [tournamentId, loadDetail, zh]);

  // Ensure activeJudgeId matches an existing judge in detail.judges
  useEffect(() => {
    if (!detail?.judges || detail.judges.length === 0) return;
    const exists = detail.judges.some((j) => j.judgeId === activeJudgeId);
    if (!exists) {
      const head = detail.judges.find((j) => j.role === 'HEAD_JUDGE') ?? detail.judges[0]!;
      setActiveJudgeId(head.judgeId);
    }
  }, [detail?.judges, activeJudgeId]);

  // Auto-select the best landing sub-tab per tournament format once detail arrives
  useEffect(() => {
    if (!detail || detail.tournament.id !== tournamentId) return;
    if (autoTabInitializedForRef.current === tournamentId) return;
    autoTabInitializedForRef.current = tournamentId;

    const rr =
      detail.tournament.entryStage === 'ROUND_ROBIN' ||
      (detail.roundRobinRounds?.length ?? 0) > 0;
    const ranked =
      detail.tournament.entryStage === 'TIMED_RANKED_TO_TOPCUT' ||
      (detail.timedRankedStandings?.length ?? 0) > 0;

    if (rr && !detail.topCutBracket) {
      setSubTab('round-robin');
    } else if (ranked && detail.tournament.status !== 'COMPLETED' && !detail.topCutBracket) {
      setSubTab('ranked-queue');
    } else if (!detail.topCutBracket && detail.swissRounds.length > 0) {
      setSubTab('swiss');
    } else {
      setSubTab('bracket');
    }
  }, [detail, tournamentId]);

  // Auto-select default player for `我的對戰紀錄` (logged-in blader if registered, else Champion / #1)
  useEffect(() => {
    if (!detail || detail.players.length === 0) return;
    const stillValid = detail.players.some((p) => p.playerId === historyPlayerId);
    if (historyPlayerId && stillValid) return;

    const myPlayer = user
      ? detail.players.find(
          (p) =>
            (p.bladerId && p.bladerId === user.bladerId) ||
            (p.userId && p.userId === user.bladerId) ||
            p.handle.toLowerCase() === user.handle.toLowerCase(),
        )
      : undefined;

    const preferredId =
      myPlayer?.playerId ??
      detail.topCutBracket?.championId ??
      detail.unifiedFinalRankings?.[0]?.playerId ??
      detail.timedRankedStandings?.[0]?.playerId ??
      detail.swissStandings?.[0]?.playerId ??
      detail.players[0]?.playerId ??
      '';

    setHistoryPlayerId(preferredId);
  }, [detail, user, historyPlayerId]);

  // Fallback fetch via api.getPlayerMatchHistory if detail.playerMatchHistories lacks selected player
  useEffect(() => {
    if (!detail || !historyPlayerId) return;
    if (detail.playerMatchHistories?.[historyPlayerId]) return;
    if (fetchedHistoryCards[historyPlayerId]) return;

    let active = true;
    setHistoryLoading(true);
    void api
      .getPlayerMatchHistory(tournamentId, historyPlayerId)
      .then((res) => {
        if (!active) return;
        setFetchedHistoryCards((prev) => ({
          ...prev,
          [historyPlayerId]: res.matches,
        }));
      })
      .catch(() => {
        if (!active) return;
        setFetchedHistoryCards((prev) => ({ ...prev, [historyPlayerId]: [] }));
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });

    return () => {
      active = false;
    };
  }, [detail, tournamentId, historyPlayerId, fetchedHistoryCards]);

  // Mount real LocalFirstCommandOutbox + WebSocket/SSE stream per tournament
  useEffect(() => {
    const surface = detectClientSurface();
    const { outbox, transport } = createTournamentOutbox({
      tournamentId,
      actorId: 'judge-hk-arena-1',
      surface,
      callbacks: {
        onConnectionChange: (mode) => setConnectionMode(mode),
        onServerAck: (ack) => {
          setOutboxRevision((r) => r + 1);
          if (ack.bracketUpdated) {
            void loadDetail();
          }
        },
        onWsMessage: (msg) => {
          setOutboxRevision((r) => r + 1);
          if (msg.type === 'EVENT' || msg.type === 'TOURNAMENT_PATCH') {
            const patch = msg.tournamentPatch;
            setDetail((prev) => {
              if (!prev) return prev;
              const nextMatchStates =
                patch.matchId && patch.matchState
                  ? { ...prev.matchStates, [patch.matchId]: patch.matchState }
                  : prev.matchStates;
              return {
                ...prev,
                latestEventSeq: Math.max(prev.latestEventSeq, patch.latestEventSeq),
                tournament: {
                  ...prev.tournament,
                  status: patch.tournamentStatus ?? prev.tournament.status,
                  currentPhase: patch.currentPhase ?? prev.tournament.currentPhase,
                },
                matchStates: nextMatchStates,
                topCutBracket:
                  patch.topCutBracket !== undefined ? patch.topCutBracket : prev.topCutBracket,
                stadiums: patch.stadiums ?? prev.stadiums,
                swissStandings: patch.swissStandings ?? prev.swissStandings,
                roundRobinStandings: patch.roundRobinStandings ?? prev.roundRobinStandings,
                timedRankedStandings: patch.timedRankedStandings ?? prev.timedRankedStandings,
              };
            });
            if (msg.type === 'EVENT' && msg.event.payload.type === 'CONFIRM_MATCH') {
              void loadDetail();
            }
          }
        },
      },
    });

    outboxRef.current = outbox;
    transportRef.current = transport;
    setOfflineSimulated(false);

    let active = true;
    setHistoricalEvents([]);
    void (async () => {
      await outbox.init();
      if (!active) return;
      try {
        const [fullHistory] = await Promise.all([
          api.getEventsAfter(tournamentId, 0),
          outbox.catchUpFromCursor(),
        ]);
        if (active) {
          setHistoricalEvents(fullHistory.events);
        }
      } catch {
        // API may be offline initially
      }
      if (!active) return;
      outbox.connectRealtime();
      setOutboxRevision((r) => r + 1);
    })();

    const onVisibility = () => {
      if (document.visibilityState === 'visible' && !transport.isOfflineSimulated()) {
        void outbox
          .handleVisibilityChange(true)
          .then(() => setOutboxRevision((r) => r + 1))
          .catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibility);
      outbox.disconnectRealtime();
    };
  }, [tournamentId, loadDetail]);

  const toggleOfflineMode = async () => {
    const transport = transportRef.current;
    const outbox = outboxRef.current;
    if (!transport || !outbox) return;

    const nextOffline = !offlineSimulated;
    setOfflineSimulated(nextOffline);
    transport.setOfflineSimulated(nextOffline);

    if (nextOffline) {
      setSyncToast(
        zh(
          '已切換「飛行模式模擬」：所有記分將 0ms 寫入本地佇列，不丟失任何一局。',
          'Offline simulation active: scores queue locally at 0ms with zero bout loss.',
        ),
      );
    } else {
      setSyncToast(
        zh(
          '網路恢復中：正在回補事件並重放離線記分紀錄...',
          'Reconnecting: replaying queued offline bout records...',
        ),
      );
      try {
        const res = await outbox.handleAppShow(3);
        setOutboxRevision((r) => r + 1);
        await loadDetail();
        setSyncToast(
          zh(
            `同步完成！已重放 ${res.flush.synced} 筆（去重 ${res.flush.deduplicated} 筆，衝突 ${res.flush.conflicts} 筆，待發 ${res.flush.remainingPending} 筆）`,
            `Sync complete! Replayed ${res.flush.synced} (deduped ${res.flush.deduplicated}, conflicts ${res.flush.conflicts}, pending ${res.flush.remainingPending})`,
          ),
        );
      } catch {
        setSyncToast(
          zh(
            '重連同步遇到暫時錯誤，指令仍安全保留在本地佇列中。',
            'Temporary reconnect error — commands remain safely queued locally.',
          ),
        );
      }
    }
    setTimeout(() => setSyncToast(null), 5000);
  };

  const mergedCommittedEvents = useMemo(() => {
    void outboxRevision;
    const bySeq = new Map<number, MatchEvent>();
    for (const ev of historicalEvents) bySeq.set(ev.eventSeq, ev);
    for (const ev of outboxRef.current?.getCommittedEvents() ?? []) bySeq.set(ev.eventSeq, ev);
    return Array.from(bySeq.values()).sort((a, b) => a.eventSeq - b.eventSeq);
  }, [historicalEvents, outboxRevision]);

  const handleDispatchCommand = async (matchId: string, payload: MatchCommandPayload) => {
    const outbox = outboxRef.current;
    const transport = transportRef.current;
    if (!outbox || !transport) return;

    const effectiveProj = buildEffectiveMatchProjection(
      matchId,
      detail?.matchStates?.[matchId],
      mergedCommittedEvents,
      outbox.getCommands(),
    );
    const commandId = generateUniqueCommandId(tournamentId, matchId);

    await outbox.enqueue({
      commandId,
      matchId,
      expectedVersion: effectiveProj.version,
      payload,
    });
    setOutboxRevision((r) => r + 1);

    if (transport.isAvailable()) {
      try {
        const report = await outbox.flush();
        setOutboxRevision((r) => r + 1);
        if (report.synced === 0 && report.remainingPending > 0 && (!user || !isTournamentStaff)) {
          const status = !user ? 401 : 403;
          const msg = !user
            ? zh('即時裁判記分需要先登入主辦方或授權裁判帳號。', 'Live scoring requires organizer or judge login.')
            : zh('僅本場賽事主辦方或授權裁判可同步記分結果（HTTP 403）。', 'Only organizer or authorized judges may sync scores (HTTP 403).');
          setAuthPromptBanner({ status, message: msg });
          setSyncToast(msg);
          return;
        }
        if (payload.type === 'CONFIRM_MATCH' || report.synced > 0) {
          await loadDetail();
        }
      } catch (err) {
        handleAuthOrMutationError(err, zh('記分同步失敗，請確認裁判登入權限', 'Score sync failed — check judge permissions'));
        throw err;
      }
    }
  };

  // Organizer Check-In & Start-Swiss actions
  const runCheckInAction = async (
    body: Parameters<typeof api.checkInTournament>[1],
    msg: string,
  ) => {
    if (lifecycleBusyRef.current) return;
    lifecycleBusyRef.current = true;
    setLifecycleBusy(true);
    try {
      await api.checkInTournament(tournamentId, body);
      setAuthPromptBanner(null);
      setSyncToast(msg);
      await loadDetail();
      setTimeout(() => setSyncToast(null), 4000);
    } catch (err) {
      handleAuthOrMutationError(err, '操作失敗');
    } finally {
      lifecycleBusyRef.current = false;
      setLifecycleBusy(false);
    }
  };

  const handleStartSwiss = async () => {
    if (lifecycleBusyRef.current) return;
    lifecycleBusyRef.current = true;
    setLifecycleBusy(true);
    try {
      const started = await api.startTournamentFromRegistration(tournamentId, {
        requireCheckedIn: false,
        autoFillMissingDecksForDemo: true,
      });
      setAuthPromptBanner(null);
      setSyncToast(
        locale === 'zh-CN'
          ? '已锁定报到名单与第一阶段配置并正式开赛！'
          : locale === 'en'
            ? 'Roster & Phase 1 decks locked — tournament started!'
            : '已鎖定報到名單與第一階段配置並正式開賽！',
      );
      await loadDetail();
      if (started.tournament.entryStage === 'ROUND_ROBIN') {
        setSubTab('round-robin');
      } else if (started.tournament.entryStage === 'TIMED_RANKED_TO_TOPCUT') {
        setSubTab('ranked-queue');
      } else {
        setSubTab('swiss');
      }
      setTimeout(() => setSyncToast(null), 5000);
    } catch (err) {
      handleAuthOrMutationError(
        err,
        locale === 'zh-CN'
          ? '开赛失败，请确认至少有足够报名选手'
          : locale === 'en'
            ? 'Unable to start tournament — ensure enough players are registered'
            : '開賽失敗，請確認至少有足夠報名選手',
      );
    } finally {
      lifecycleBusyRef.current = false;
      setLifecycleBusy(false);
    }
  };

  const playerNames = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of detail?.players ?? []) m.set(p.playerId, p.name);
    return m;
  }, [detail]);

  const playerById = useMemo(() => {
    const m = new Map<string, TournamentDetailResponse['players'][number]>();
    for (const p of detail?.players ?? []) m.set(p.playerId, p);
    return m;
  }, [detail]);

  const deckRegistrations = useMemo(
    () => normalizeDeckRegistrations(detail?.deckRegistrations),
    [detail],
  );

  const stadiumByMatchId = useMemo(() => {
    const m = new Map<string, StadiumUnit>();
    for (const st of detail?.stadiums ?? []) {
      if (st.currentMatchId) m.set(st.currentMatchId, st);
    }
    return m;
  }, [detail]);

  const stadiumNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const st of detail?.stadiums ?? []) m.set(st.stadiumId, st.name);
    return m;
  }, [detail]);

  const highlightedMatchIds = useMemo(() => {
    if (!detail?.topCutBracket || !selectedPlayerId) return new Set<string>();
    const path = getPlayerBracketPath(detail.topCutBracket, selectedPlayerId);
    return new Set(path.map((n) => n.matchId));
  }, [detail, selectedPlayerId]);

  const projectionsByMatchId = useMemo(() => {
    void outboxRevision;
    const m = new Map<string, MatchProjection>();
    const outbox = outboxRef.current;
    const bracket = detail?.topCutBracket;
    if (!outbox || !bracket) return m;
    const allCmds = outbox.getCommands();
    for (const id of bracket.matchOrder) {
      const proj = buildEffectiveMatchProjection(
        id,
        detail.matchStates?.[id],
        mergedCommittedEvents,
        allCmds,
      );
      if (
        proj.version > 0 ||
        proj.hasPendingLocalCommands ||
        proj.confirmed ||
        proj.scoreP1 > 0 ||
        proj.scoreP2 > 0
      ) {
        m.set(id, proj);
      }
    }
    return m;
  }, [detail, mergedCommittedEvents, outboxRevision]);

  const pendingOutboxCount = useMemo(() => {
    void outboxRevision;
    return outboxRef.current?.getPendingCommands().length ?? 0;
  }, [outboxRevision]);

  const latestSeq = useMemo(() => {
    void outboxRevision;
    return Math.max(detail?.latestEventSeq ?? 0, outboxRef.current?.getCursor() ?? 0);
  }, [detail, outboxRevision]);

  const activeJudgeMatch: BracketMatchNode | null = useMemo(() => {
    if (!activeJudgeMatchId || !detail?.topCutBracket) return null;
    return detail.topCutBracket.matches[activeJudgeMatchId] ?? null;
  }, [activeJudgeMatchId, detail]);

  const topCutPlayers = useMemo(() => {
    const ids = detail?.topCutBracket?.seededPlayerIds ?? [];
    return ids.map((id, idx) => ({
      id,
      seed: idx + 1,
      name: playerNames.get(id) ?? id,
    }));
  }, [detail, playerNames]);

  const isRoundRobin = Boolean(
    detail?.tournament.entryStage === 'ROUND_ROBIN' ||
      (detail?.roundRobinRounds && detail.roundRobinRounds.length > 0),
  );

  const isTimedRanked = Boolean(
    detail?.tournament.entryStage === 'TIMED_RANKED_TO_TOPCUT' ||
      (detail?.timedRankedStandings && detail.timedRankedStandings.length > 0),
  );

  const activeJudge: JudgeAssignment = useMemo(() => {
    const list = detail?.judges ?? [];
    return (
      list.find((j) => j.judgeId === activeJudgeId) ??
      list.find((j) => j.role === 'HEAD_JUDGE') ??
      list[0] ?? {
        judgeId: 'judge-head',
        displayName: zh('主裁判', 'Head Judge'),
        role: 'HEAD_JUDGE',
        assignedTables: 'ALL',
        joinedAt: new Date().toISOString(),
      }
    );
  }, [detail?.judges, activeJudgeId, zh]);

  const showToast = useCallback((msg: string, ms = 4200) => {
    const localized = zh(msg);
    setSyncToast(localized);
    window.setTimeout(() => {
      setSyncToast((cur) => (cur === localized ? null : cur));
    }, ms);
  }, [zh]);

  // v9 Derived Organizer / Head Judge capabilities & Reversible Ops handlers
  const canDirectEditScore =
    viewerRole === 'ORGANIZER' || isTournamentStaff || activeJudge.role === 'HEAD_JUDGE';

  const canRollbackSwiss = Boolean(
    detail &&
      detail.tournament.status === 'SWISS' &&
      detail.tournament.currentSwissRound > 1 &&
      !isRoundRobin &&
      !isTimedRanked,
  );

  const canRollbackTopCut = Boolean(
    detail &&
      (detail.tournament.status === 'TOPCUT' ||
        detail.tournament.status === 'PHASE_2_UNLOCK_WINDOW' ||
        (detail.tournament.status === 'COMPLETED' && detail.topCutBracket)) &&
      detail.swissRounds.length > 0,
  );

  const completedTimedRankedMatches = useMemo(() => {
    if (!detail) return [];
    return Object.values(detail.matchStates)
      .filter(
        (ms) =>
          ms.phase === 'TIMED_RANKED' && (ms.status === 'COMPLETED' || ms.confirmed === true),
      )
      .sort((a, b) => b.round - a.round || b.matchId.localeCompare(a.matchId));
  }, [detail]);

  const handleForfeitMatch = useCallback(
    async (
      matchId: string,
      body: { absentSide: ForfeitSide; dropAbsentPlayer: boolean; reason?: string },
    ) => {
      try {
        const res = await api.forfeitMatch(tournamentId, matchId, {
          ...body,
          judgeId: activeJudge.judgeId,
        });
        setAuthPromptBanner(null);
        showToast(
          res.droppedPlayerIds.length > 0
            ? t('ops.forfeitSuccessDropped', { count: res.droppedPlayerIds.length })
            : t('ops.forfeitSuccess'),
        );
        await loadDetail();
      } catch (err) {
        handleAuthOrMutationError(err, t('ops.forfeitErr'));
        throw err;
      }
    },
    [tournamentId, activeJudge.judgeId, showToast, t, loadDetail, handleAuthOrMutationError],
  );

  const handleEditMatchScore = useCallback(
    async (
      matchId: string,
      body: {
        winnerId: string;
        p1Score: number;
        p2Score: number;
        reason?: string;
        confirmCascadeReset?: boolean;
      },
    ) => {
      try {
        const res = await api.editMatchScore(tournamentId, matchId, {
          ...body,
          judgeId: activeJudge.judgeId,
        });
        setAuthPromptBanner(null);
        showToast(
          res.cascadedResetMatchIds.length > 0
            ? t('ops.editScoreCascadeSuccess', { count: res.cascadedResetMatchIds.length })
            : t('ops.editScoreSuccess'),
        );
        await loadDetail();
      } catch (err) {
        if (extractCascadeResetDetails(err)) {
          throw err;
        }
        handleAuthOrMutationError(err, t('ops.editScoreErr'));
        throw err;
      }
    },
    [tournamentId, activeJudge.judgeId, showToast, t, loadDetail, handleAuthOrMutationError],
  );

  const handleTriggerRollbackSwiss = useCallback(async () => {
    setRollbackBusy(true);
    try {
      const res = await api.rollbackSwissRound(tournamentId, {});
      setAuthPromptBanner(null);
      showToast(
        t('ops.rollbackSwissSuccess', {
          from: res.rolledBackFromRound,
          to: res.currentSwissRound,
          count: res.discardedResultCount,
        }),
      );
      await loadDetail();
    } catch (err) {
      const confirmDetails = extractConfirmRollbackDetails(err);
      if (confirmDetails) {
        setRollbackModal({ kind: 'SWISS', details: confirmDetails });
        return;
      }
      handleAuthOrMutationError(err, t('ops.rollbackErr'));
    } finally {
      setRollbackBusy(false);
    }
  }, [tournamentId, showToast, t, loadDetail, handleAuthOrMutationError]);

  const handleTriggerRollbackTopCut = useCallback(async () => {
    setRollbackBusy(true);
    try {
      const res = await api.rollbackTopCutToSwiss(tournamentId, {});
      setAuthPromptBanner(null);
      setEditPairingsMode(false);
      setSelectedSwapSlot(null);
      showToast(
        t('ops.rollbackTopCutSuccess', {
          round: res.currentSwissRound,
          count: res.discardedTopCutMatches,
        }),
      );
      await loadDetail();
      setSubTab('swiss');
    } catch (err) {
      const confirmDetails = extractConfirmRollbackDetails(err);
      if (confirmDetails) {
        setRollbackModal({ kind: 'TOPCUT', details: confirmDetails });
        return;
      }
      handleAuthOrMutationError(err, t('ops.rollbackErr'));
    } finally {
      setRollbackBusy(false);
    }
  }, [tournamentId, showToast, t, loadDetail, handleAuthOrMutationError]);

  const handleConfirmRollback = useCallback(
    async (reason?: string) => {
      if (!rollbackModal) return;
      setRollbackBusy(true);
      try {
        if (rollbackModal.kind === 'SWISS') {
          const res = await api.rollbackSwissRound(tournamentId, { confirm: true, reason });
          setAuthPromptBanner(null);
          setRollbackModal(null);
          showToast(
            t('ops.rollbackSwissSuccess', {
              from: res.rolledBackFromRound,
              to: res.currentSwissRound,
              count: res.discardedResultCount,
            }),
          );
          await loadDetail();
        } else {
          const res = await api.rollbackTopCutToSwiss(tournamentId, { confirm: true, reason });
          setAuthPromptBanner(null);
          setRollbackModal(null);
          setEditPairingsMode(false);
          setSelectedSwapSlot(null);
          showToast(
            t('ops.rollbackTopCutSuccess', {
              round: res.currentSwissRound,
              count: res.discardedTopCutMatches,
            }),
          );
          await loadDetail();
          setSubTab('swiss');
        }
      } catch (err) {
        setRollbackModal(null);
        handleAuthOrMutationError(err, t('ops.rollbackErr'));
      } finally {
        setRollbackBusy(false);
      }
    },
    [rollbackModal, tournamentId, showToast, t, loadDetail, handleAuthOrMutationError],
  );

  const handleSwapBracketSlots = useCallback(
    async (from: BracketSlotRef, to: BracketSlotRef) => {
      if (from.matchId === to.matchId && from.side === to.side) {
        showToast(t('ops.swapSameSlot'));
        return;
      }
      setSwapBusy(true);
      try {
        const res = await api.swapBracketSlots(tournamentId, { from, to });
        setAuthPromptBanner(null);
        setSelectedSwapSlot(null);
        showToast(
          res.cascadedResetMatchIds.length > 0
            ? t('ops.swapCascadeSuccess', { count: res.cascadedResetMatchIds.length })
            : t('ops.swapSuccess'),
        );
        await loadDetail();
      } catch (err) {
        const cascade = extractCascadeResetDetails(err);
        if (cascade) {
          setPendingSwapCascade({ from, to, details: cascade });
          return;
        }
        handleAuthOrMutationError(err, t('ops.swapErr'));
      } finally {
        setSwapBusy(false);
      }
    },
    [tournamentId, showToast, t, loadDetail, handleAuthOrMutationError],
  );

  const handleConfirmSwapCascade = useCallback(
    async (reason?: string) => {
      if (!pendingSwapCascade) return;
      setSwapBusy(true);
      try {
        const res = await api.swapBracketSlots(tournamentId, {
          from: pendingSwapCascade.from,
          to: pendingSwapCascade.to,
          confirmCascadeReset: true,
          reason,
        });
        setAuthPromptBanner(null);
        setPendingSwapCascade(null);
        setSelectedSwapSlot(null);
        showToast(
          res.cascadedResetMatchIds.length > 0
            ? t('ops.swapCascadeSuccess', { count: res.cascadedResetMatchIds.length })
            : t('ops.swapSuccess'),
        );
        await loadDetail();
      } catch (err) {
        setPendingSwapCascade(null);
        handleAuthOrMutationError(err, t('ops.swapErr'));
      } finally {
        setSwapBusy(false);
      }
    },
    [pendingSwapCascade, tournamentId, showToast, t, loadDetail, handleAuthOrMutationError],
  );

  const toggleTableCallSound = useCallback(() => {
    setTableCallSoundEnabled((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('bxa_table_call_chime', String(next));
      } catch {
        // Storage unavailable
      }
      if (next) {
        playTableCallChime();
        showToast(opsCopy.chimeToastOn);
      } else {
        showToast(opsCopy.chimeToastOff);
      }
      return next;
    });
  }, [opsCopy.chimeToastOff, opsCopy.chimeToastOn, showToast]);

  // Monitor live table assignments for the signed-in blader and play chime on newly assigned table/match
  useEffect(() => {
    if (!detail || !user) return;
    const myPlayer = detail.players.find(
      (p) =>
        (p.bladerId && p.bladerId === user.bladerId) ||
        (p.userId && p.userId === user.bladerId) ||
        p.handle.toLowerCase() === user.handle.toLowerCase(),
    );
    if (!myPlayer) return;

    let activeSig: string | null = null;
    let tableLabel = '';
    let matchLabel = '';

    const activeStadium = detail.stadiums.find(
      (st) =>
        (st.status === 'CALLED' || st.status === 'IN_PROGRESS') &&
        Boolean(st.currentMatchId) &&
        st.activePlayerIds.includes(myPlayer.playerId),
    );
    if (activeStadium && activeStadium.currentMatchId) {
      activeSig = `stadium:${activeStadium.stadiumId}:${activeStadium.currentMatchId}`;
      tableLabel = activeStadium.name;
      matchLabel = activeStadium.currentMatchId;
    } else {
      const activeRanked = (detail.timedRankedActiveMatches ?? []).find(
        (m) => m.p1Id === myPlayer.playerId || m.p2Id === myPlayer.playerId,
      );
      if (activeRanked) {
        activeSig = `ranked:${activeRanked.tableNumber}:${activeRanked.matchId}`;
        tableLabel = zh(`第 ${activeRanked.tableNumber} 桌`, `Table ${activeRanked.tableNumber}`);
        matchLabel = activeRanked.matchId;
      } else if (myPlayer.activeMatchId && myPlayer.playerStatus === 'PLAYING_TABLE') {
        activeSig = `player:${myPlayer.activeTableNumber ?? 'T'}:${myPlayer.activeMatchId}`;
        tableLabel = myPlayer.activeTableNumber
          ? zh(`第 ${myPlayer.activeTableNumber} 桌`, `Table ${myPlayer.activeTableNumber}`)
          : zh('指定對戰桌', 'Assigned Table');
        matchLabel = myPlayer.activeMatchId;
      }
    }

    if (!tableCallInitializedRef.current) {
      tableCallInitializedRef.current = true;
      lastTableCallSigRef.current = activeSig;
      return;
    }

    if (activeSig && activeSig !== lastTableCallSigRef.current) {
      lastTableCallSigRef.current = activeSig;
      if (tableCallSoundEnabled) {
        playTableCallChime();
        showToast(
          zh(
            `🔔 叫號提醒：請前往 ${tableLabel} 報到出賽（${matchLabel}）！`,
            `🔔 Table Call: Report to ${tableLabel} (${matchLabel})!`,
          ),
          6500,
        );
      }
    } else if (!activeSig) {
      lastTableCallSigRef.current = null;
    }
  }, [detail, user, tableCallSoundEnabled, showToast, zh]);

  // Full aggregated match log across Top Cut, Swiss, Round-Robin, and Timed Ranked
  const allMatchEntries = useMemo<UnifiedMatchLogEntry[]>(() => {
    if (!detail) return [];
    const byId = new Map<string, UnifiedMatchLogEntry>();

    // 1. All recorded matchStates (covers Top Cut, Swiss, Round-Robin, and Timed Ranked)
    for (const [matchId, ms] of Object.entries(detail.matchStates)) {
      const stageLabelZh =
        ms.phase === 'TOPCUT'
          ? zh('淘汰賽', 'Top Cut')
          : ms.phase === 'TIMED_RANKED'
            ? zh('排位賽', 'Ranked')
            : ms.phase === 'ROUND_ROBIN'
              ? zh('單循環', 'Round Robin')
              : zh('瑞士輪', 'Swiss');
      const isTopCutNode = Boolean(detail.topCutBracket?.matches[matchId]);
      const stadiumLabel = ms.stadiumId ? zh(stadiumNameById.get(ms.stadiumId) ?? ms.stadiumId) : null;
      const msForfeit = extractForfeitMeta(ms);
      byId.set(matchId, {
        matchId,
        phase: ms.phase,
        stageLabelZh,
        round: ms.round,
        roundLabel: localizeMatchRoundLabel(matchId, ms.roundLabel, locale),
        p1Id: ms.p1Id,
        p2Id: ms.p2Id,
        p1Score: ms.p1Score,
        p2Score: ms.p2Score,
        winnerId: ms.winnerId,
        isBye: false,
        isForfeit: msForfeit.isForfeit,
        forfeitReason: msForfeit.forfeitReason,
        status: ms.status,
        stadiumLabel,
        boutsSummary: (ms.activeBouts ?? []).map((b) => ({
          boutNumber: b.boutNumber,
          finishType: b.finishType,
          winnerSide: b.winnerSide,
        })),
        isTopCutNode,
        sortWeight: (ms.phase === 'TOPCUT' ? 200_000 : 100_000) + ms.round * 1000,
      });
    }

    // 2. Top Cut bracket nodes (fill in any node not yet in matchStates)
    if (detail.topCutBracket) {
      let orderIdx = 0;
      for (const matchId of detail.topCutBracket.matchOrder) {
        orderIdx += 1;
        const node = detail.topCutBracket.matches[matchId];
        if (!node || node.status === 'SKIPPED' || (!node.p1Id && !node.p2Id)) continue;
        const existing = byId.get(matchId);
        const nodeForfeit = extractForfeitMeta(node);
        if (existing) {
          existing.sortWeight = 200_000 + node.round * 1000 + orderIdx;
          if (nodeForfeit.isForfeit) {
            existing.isForfeit = true;
            existing.forfeitReason = existing.forfeitReason ?? nodeForfeit.forfeitReason;
          }
          const liveStadium = stadiumByMatchId.get(matchId);
          if (liveStadium) existing.stadiumLabel = zh(liveStadium.name);
          continue;
        }
        const liveStadium = stadiumByMatchId.get(matchId);
        byId.set(matchId, {
          matchId,
          phase: 'TOPCUT',
          stageLabelZh: zh('淘汰賽', 'Top Cut'),
          round: node.round,
          roundLabel: localizeMatchRoundLabel(matchId, node.roundLabel, locale),
          p1Id: node.p1Id ?? '',
          p2Id: node.p2Id,
          p1Score: null,
          p2Score: null,
          winnerId: node.winnerId,
          isBye: Boolean(node.p1Bye || node.p2Bye),
          isForfeit: nodeForfeit.isForfeit,
          forfeitReason: nodeForfeit.forfeitReason,
          status: node.status,
          stadiumLabel: liveStadium ? zh(liveStadium.name) : null,
          boutsSummary: [],
          isTopCutNode: true,
          sortWeight: 200_000 + node.round * 1000 + orderIdx,
        });
      }
    }

    // 3. Swiss round pairings & results
    for (const r of detail.swissRounds) {
      const resMap = new Map(r.results.map((res) => [res.matchId, res]));
      for (const p of r.pairings) {
        const res = resMap.get(p.matchId);
        const resForfeit = extractForfeitMeta(res);
        const existing = byId.get(p.matchId);
        if (existing) {
          if (!existing.stadiumLabel) existing.stadiumLabel = zh(`第 ${p.tableNumber} 桌`, `Table ${p.tableNumber}`);
          if (resForfeit.isForfeit) {
            existing.isForfeit = true;
            existing.forfeitReason = existing.forfeitReason ?? resForfeit.forfeitReason;
          }
          existing.sortWeight = 100_000 + r.round * 1000 + p.tableNumber;
          continue;
        }
        byId.set(p.matchId, {
          matchId: p.matchId,
          phase: 'SWISS',
          stageLabelZh: zh('瑞士輪', 'Swiss'),
          round: r.round,
          roundLabel: zh(`瑞士輪 第 ${r.round} 輪`, `Swiss R${r.round}`),
          p1Id: p.p1Id,
          p2Id: p.p2Id,
          p1Score: res?.p1Points ?? null,
          p2Score: res?.p2Points ?? null,
          winnerId: res?.winnerId ?? (p.isBye ? p.p1Id : null),
          isBye: p.isBye || p.p2Id === null,
          isForfeit: resForfeit.isForfeit,
          forfeitReason: resForfeit.forfeitReason,
          status: res || p.isBye ? 'COMPLETED' : 'IN_PROGRESS',
          stadiumLabel: zh(`第 ${p.tableNumber} 桌`, `Table ${p.tableNumber}`),
          boutsSummary: [],
          isTopCutNode: false,
          sortWeight: 100_000 + r.round * 1000 + p.tableNumber,
        });
      }
    }

    // 4. Round-Robin rounds & results
    const rrResMap = new Map((detail.roundRobinResults ?? []).map((res) => [res.matchId, res]));
    for (const r of detail.roundRobinRounds ?? []) {
      for (const p of r.pairings) {
        const res = rrResMap.get(p.matchId);
        const resForfeit = extractForfeitMeta(res);
        const existing = byId.get(p.matchId);
        if (existing) {
          if (!existing.stadiumLabel) existing.stadiumLabel = zh(`第 ${p.tableNumber} 桌`, `Table ${p.tableNumber}`);
          if (resForfeit.isForfeit) {
            existing.isForfeit = true;
            existing.forfeitReason = existing.forfeitReason ?? resForfeit.forfeitReason;
          }
          existing.sortWeight = 100_000 + r.round * 1000 + p.tableNumber;
          continue;
        }
        byId.set(p.matchId, {
          matchId: p.matchId,
          phase: 'ROUND_ROBIN',
          stageLabelZh: zh('單循環', 'Round Robin'),
          round: r.round,
          roundLabel: zh(`單循環 第 ${r.round} 輪`, `Round Robin R${r.round}`),
          p1Id: p.p1Id,
          p2Id: p.p2Id,
          p1Score: res?.p1Points ?? null,
          p2Score: res?.p2Points ?? null,
          winnerId: res?.winnerId ?? null,
          isBye: false,
          isForfeit: resForfeit.isForfeit,
          forfeitReason: resForfeit.forfeitReason,
          status: res ? 'COMPLETED' : 'IN_PROGRESS',
          stadiumLabel: zh(`第 ${p.tableNumber} 桌`, `Table ${p.tableNumber}`),
          boutsSummary: [],
          isTopCutNode: false,
          sortWeight: 100_000 + r.round * 1000 + p.tableNumber,
        });
      }
    }

    return Array.from(byId.values()).sort((a, b) => b.sortWeight - a.sortWeight);
  }, [detail, stadiumByMatchId, stadiumNameById, locale, zh]);

  const allMatchCounts = useMemo(() => {
    const counts = {
      ALL: allMatchEntries.length,
      TOPCUT: 0,
      SWISS: 0,
      ROUND_ROBIN: 0,
      TIMED_RANKED: 0,
    };
    for (const m of allMatchEntries) {
      counts[m.phase] += 1;
    }
    return counts;
  }, [allMatchEntries]);

  const filteredAllMatches = useMemo(() => {
    const q = allMatchQuery.trim().toLowerCase();
    return allMatchEntries.filter((m) => {
      if (allMatchFilter !== 'ALL' && m.phase !== allMatchFilter) return false;
      if (!q) return true;
      const p1Name = (playerNames.get(m.p1Id) ?? m.p1Id).toLowerCase();
      const p2Name = m.p2Id ? (playerNames.get(m.p2Id) ?? m.p2Id).toLowerCase() : '輪空';
      return (
        p1Name.includes(q) ||
        p2Name.includes(q) ||
        m.roundLabel.toLowerCase().includes(q) ||
        m.matchId.toLowerCase().includes(q) ||
        (m.stadiumLabel?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [allMatchEntries, allMatchFilter, allMatchQuery, playerNames]);

  const activePlayerHistoryCards = useMemo<EnrichedPlayerMatchHistoryCard[]>(() => {
    if (!historyPlayerId) return [];
    return (
      detail?.playerMatchHistories?.[historyPlayerId] ??
      fetchedHistoryCards[historyPlayerId] ??
      []
    );
  }, [detail, historyPlayerId, fetchedHistoryCards]);

  const activeHistorySummary = useMemo(() => {
    let wins = 0;
    let losses = 0;
    let byes = 0;
    let pointsFor = 0;
    let pointsAgainst = 0;
    for (const c of activePlayerHistoryCards) {
      if (c.outcome === 'WIN') wins += 1;
      else if (c.outcome === 'LOSS') losses += 1;
      else if (c.outcome === 'BYE') byes += 1;
      if (c.playerPoints !== null) pointsFor += c.playerPoints;
      if (c.opponentPoints !== null) pointsAgainst += c.opponentPoints;
    }
    return {
      total: activePlayerHistoryCards.length,
      wins,
      losses,
      byes,
      pointsFor,
      pointsAgainst,
      netPointDiff: pointsFor - pointsAgainst,
    };
  }, [activePlayerHistoryCards]);

  const tournamentFormatLabelZh = useMemo(() => {
    if (!detail?.tournament) return '';
    if (isRoundRobin && !detail.topCutBracket) {
      if (locale === 'zh-CN') return `单循环积分赛 (${detail.players.length}人)`;
      if (locale === 'en' || locale === 'ja' || locale === 'th') return `Round Robin (${detail.players.length}P)`;
      return `單循環積分賽 (${detail.players.length}人)`;
    }
    const cfg = detail.tournament.topCutConfig;
    return formatBracketFormatZh(
      cfg.format,
      cfg.upperCount,
      cfg.lowerCount,
      detail.topCutBracket?.includeThirdPlace ?? cfg.includeThirdPlace,
      locale,
    );
  }, [detail, isRoundRobin, locale]);

  const posterInput: InvitePosterInput | null = useMemo(() => {
    if (!detail?.tournament) return null;
    const t = detail.tournament;
    const joinCode = t.joinCode ?? 'MK35-X9A2';
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://bxarena.com';
    return {
      tournamentName: t.name,
      joinCode,
      joinUrl: `${origin}/join/${joinCode}`,
      city: t.city,
      venueAddress: t.venueAddress ?? null,
      startsAt: t.startsAt ?? null,
      entryStageLabel: formatEntryStageZh(t.entryStage, t.swissRounds, isTimedRanked, locale),
      formatLabel: tournamentFormatLabelZh,
      stadiumCount: t.stadiumCount,
      seatCap: t.seatCap ?? t.playerCount,
      onSiteFeeNote: t.onSiteFeeNote ?? null,
      checkInDeadline: t.checkInDeadline ?? null,
    };
  }, [detail, isTimedRanked, tournamentFormatLabelZh]);

  const resultPosterInput: TournamentResultPosterInput | null = useMemo(() => {
    if (!detail?.tournament) return null;
    const t = detail.tournament;
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://bxarena.com';
    const rankingsSource = detail.unifiedFinalRankings ?? [];
    const bracket = detail.topCutBracket;

    const resolveName = (id: string | null | undefined): string | null =>
      id ? (playerNames.get(id) ?? id) : null;

    const championName =
      resolveName(bracket?.championId) ??
      (t.status === 'COMPLETED'
        ? (rankingsSource.find((r) => r.finalRank === 1)?.playerName ?? null)
        : null);
    const runnerUpName =
      resolveName(bracket?.runnerUpId) ??
      (t.status === 'COMPLETED'
        ? (rankingsSource.find((r) => r.finalRank === 2)?.playerName ?? null)
        : null);
    const thirdPlaceName =
      resolveName(bracket?.thirdPlaceId) ??
      (t.status === 'COMPLETED'
        ? (rankingsSource.find((r) => r.finalRank === 3)?.playerName ?? null)
        : null);
    const fourthPlaceName =
      resolveName(bracket?.fourthPlaceId) ??
      (t.status === 'COMPLETED'
        ? (rankingsSource.find((r) => r.finalRank === 4)?.playerName ?? null)
        : null);

    const formattedRankings =
      rankingsSource.length > 0
        ? rankingsSource.slice(0, 8).map((row) => ({
            rankLabel: formatRankDisplayLabel(row.rankLabel, locale),
            playerName: row.playerName,
            stageLabel: zh(row.stageLabelZh),
            stageTag: row.stageTag,
            recordLabel:
              row.prelimRecordLabel && row.prelimScore !== null
                ? isTimedRanked
                  ? `${row.prelimRecordLabel} · ELO ${Math.round(row.prelimScore)}`
                  : `${row.prelimRecordLabel} · ${row.prelimScore.toFixed(1)}`
                : (row.eliminatedRoundLabel ? zh(row.eliminatedRoundLabel) : '—'),
          }))
        : isTimedRanked && detail.timedRankedStandings
          ? detail.timedRankedStandings.slice(0, 8).map((row) => ({
              rankLabel: zh(`第 ${row.rank} 名`, `#${row.rank}`),
              playerName: row.playerName,
              stageLabel: zh('排位賽', 'Ranked'),
              stageTag: 'TIMED_RANKED',
              recordLabel: `${row.wins}-${row.losses} · ELO ${row.rating}`,
            }))
          : detail.swissStandings.slice(0, 8).map((row) => ({
              rankLabel: zh(`第 ${row.rank} 名`, `#${row.rank}`),
              playerName: row.playerName ?? playerNames.get(row.playerId) ?? row.playerId,
              stageLabel: zh('瑞士輪', 'Swiss'),
              stageTag: 'SWISS',
              recordLabel: `${row.wins}-${row.losses} · ${row.swissCompositeScore.toFixed(1)}`,
            }));

    return {
      tournamentName: t.name,
      city: t.city,
      venueAddress: t.venueAddress ?? null,
      formatLabel: tournamentFormatLabelZh,
      statusLabel: formatTournamentStatusZh(t.status, locale),
      playerCount: detail.players.length || t.playerCount,
      totalMatches: allMatchEntries.length,
      championName,
      runnerUpName,
      thirdPlaceName,
      fourthPlaceName,
      rankings: formattedRankings,
      shareUrl: `${origin}/tournaments/${encodeURIComponent(t.id)}`,
      joinCode: t.joinCode,
    };
  }, [detail, playerNames, isTimedRanked, tournamentFormatLabelZh, allMatchEntries.length]);

  const isPreStart =
    detail?.tournament.status === 'REGISTRATION_OPEN' ||
    detail?.tournament.status === 'CHECK_IN';

  const currentTournamentInList = tournamentsList.some((t) => t.id === tournamentId);
  const activeHistoryRanking = detail?.unifiedFinalRankings?.find(
    (r) => r.playerId === historyPlayerId,
  );

  const topCutTargetPoints = resolvePhaseTargetScore(
    detail?.tournament.matchFormat,
    'TOPCUT',
    4,
  );

  const selectedHistoryDeckLines = useMemo<string[]>(() => {
    if (!historyPlayerId) return [];
    const reg = deckRegistrations[historyPlayerId];
    const snap = reg?.phase2Snapshot ?? reg?.phase1Snapshot ?? null;
    if (!snap) return [];
    return snap.slots.map((slot) => formatComboDisplay(slot.partIds, locale));
  }, [historyPlayerId, deckRegistrations, locale]);

  const personalCardShareUrl = useMemo(() => {
    if (!detail?.tournament) return '';
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://bxarena.com';
    return buildAttributedUrl(
      `${origin}/tournaments/${encodeURIComponent(detail.tournament.id)}`,
      {
        refHandle: user?.handle ?? playerById.get(historyPlayerId)?.handle,
        channel: 'personal_card',
        locale: resolveActiveLocale(),
      },
    );
  }, [detail?.tournament, user?.handle, playerById, historyPlayerId]);

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-8 space-y-5">
      {/* Top Arena Command Card */}
      <div className="bezel-outer">
        <div className="bezel-inner p-4 sm:p-5 space-y-4">
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={tournamentId}
                onChange={(e) => onSelectTournament(e.target.value)}
                aria-label={zh('切換賽事', 'Switch Tournament')}
                className="max-w-full rounded-full border border-white/14 bg-[#05070B] px-4 py-2 text-sm font-bold text-[#F4F7FA] focus:border-[#00D4FF] focus:outline-none"
              >
                {!currentTournamentInList && (
                  <option value={tournamentId}>
                    {detail?.tournament.name ??
                      (FALLBACK_TOURNAMENT_NAMES[tournamentId]
                        ? zh(FALLBACK_TOURNAMENT_NAMES[tournamentId])
                        : zh('載入賽事中...', 'Loading tournament...'))}
                  </option>
                )}
                {tournamentsList.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}（{t.playerCount} {zh('人', 'P')}）
                  </option>
                ))}
              </select>

              {detail?.tournament && (
                <span className="rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-3 py-1 text-xs font-semibold text-[#00D4FF]">
                  {tournamentFormatLabelZh} · {formatTournamentStatusZh(detail.tournament.status, locale)}
                </span>
              )}

              {detail?.tournament && (
                <button
                  type="button"
                  data-testid="result-poster-btn"
                  onClick={() => setShowResultPosterModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#FFB020] px-3.5 py-1.5 text-xs font-bold text-[#05070B] transition hover:bg-[#FFC24D] active:scale-[0.98]"
                >
                  <Image size={15} weight="bold" />
                  <span>{opsCopy.resultPoster}</span>
                </button>
              )}

              {detail?.tournament.joinCode && (
                <button
                  type="button"
                  onClick={() => setShowQrModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/40 bg-[#10B981]/12 px-3.5 py-1.5 text-xs font-bold text-[#10B981] transition hover:bg-[#10B981]/22"
                >
                  <QrCode size={15} weight="bold" />
                  <span>
                    {opsCopy.invitePoster} · {detail.tournament.joinCode}
                  </span>
                </button>
              )}

              {detail?.tournament && (
                <>
                  <a
                    data-testid="export-csv-btn"
                    href={resolveApiUrl(
                      `/api/tournaments/${encodeURIComponent(tournamentId)}/export.csv`,
                    )}
                    download
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-[#05070B] px-3 py-1.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#10B981]/60 hover:text-[#10B981]"
                    title={opsCopy.exportCsvTitle}
                  >
                    <DownloadSimple size={14} weight="bold" className="text-[#10B981]" />
                    <span>{opsCopy.exportCsv}</span>
                  </a>
                  <button
                    type="button"
                    data-testid="print-schedule-btn"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-[#05070B] px-3 py-1.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/60 hover:text-[#00D4FF]"
                    title={opsCopy.printSheetTitle}
                  >
                    <Printer size={14} weight="bold" className="text-[#00D4FF]" />
                    <span>{opsCopy.printSheet}</span>
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="table-chime-btn"
                onClick={toggleTableCallSound}
                aria-pressed={tableCallSoundEnabled}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                  tableCallSoundEnabled
                    ? 'border-[#10B981]/50 bg-[#10B981]/15 text-[#10B981]'
                    : 'border-white/14 bg-[#05070B] text-[#A6B4C8] hover:border-[#00D4FF]/50 hover:text-white'
                }`}
                title={opsCopy.chimeTitle}
              >
                {tableCallSoundEnabled ? (
                  <BellRinging size={14} weight="fill" />
                ) : (
                  <BellSlash size={14} weight="bold" />
                )}
                <span>{tableCallSoundEnabled ? opsCopy.chimeOn : opsCopy.chimeOff}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('/tools')}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-[#05070B] px-3.5 py-1.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/60 hover:text-[#00D4FF]"
              >
                <Wrench size={14} weight="bold" className="text-[#FFB020]" />
                <span>{opsCopy.refTools}</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenFullMeta(tournamentId)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-[#05070B] px-3.5 py-1.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/60 hover:text-[#00D4FF]"
              >
                <ChartBar size={14} weight="bold" className="text-[#00D4FF]" />
                <span>{opsCopy.metaAnalytics}</span>
              </button>

              <div
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono-num text-[11px] font-semibold ${
                  offlineSimulated
                    ? 'border-[#FFB020]/50 bg-[#FFB020]/14 text-[#FFB020]'
                    : connectionMode === 'WS_LIVE'
                      ? 'border-[#10B981]/45 bg-[#10B981]/12 text-[#10B981]'
                      : 'border-[#00D4FF]/40 bg-[#00D4FF]/10 text-[#00D4FF]'
                }`}
              >
                {offlineSimulated ? <CloudSlash size={14} /> : <WifiHigh size={14} />}
                <span>
                  {offlineSimulated
                    ? zh('離線暫存中', 'Offline Queue')
                    : connectionMode === 'WS_LIVE'
                      ? zh('實時同步', 'Live Sync')
                      : zh('同步連線', 'Syncing')}
                </span>
                <span className="opacity-70">· #{latestSeq}</span>
              </div>

              <button
                type="button"
                onClick={() => void toggleOfflineMode()}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                  offlineSimulated
                    ? 'border-[#FFB020] bg-[#FFB020] text-[#05070B]'
                    : 'border-white/14 bg-[#05070B] text-[#F4F7FA] hover:border-[#FFB020]/60 hover:text-[#FFB020]'
                }`}
              >
                <CloudSlash size={14} weight="bold" />
                <span>
                  {offlineSimulated
                    ? zh('關閉飛行模式 (立即同步)', 'Exit Offline Mode (Sync Now)')
                    : zh('飛行模式模擬', 'Offline Mode Sim')}
                </span>
                {pendingOutboxCount > 0 && (
                  <span className="rounded-full bg-[#05070B]/85 px-1.5 py-0.5 font-mono-num text-[10px] text-[#FFB020]">
                    {pendingOutboxCount}
                  </span>
                )}
              </button>

              <select
                value={viewerRole}
                onChange={(e) => {
                  viewerRoleManualRef.current = true;
                  setViewerRole(e.target.value as ViewerRole);
                }}
                aria-label={zh('檢視權限角色', 'Viewer Role')}
                className="rounded-full border border-white/12 bg-[#05070B] px-3 py-1.5 text-xs text-[#A6B4C8] focus:border-[#00D4FF] focus:outline-none"
              >
                <option value="ORGANIZER">{zh('角色：組織者 / 裁判', 'Role: Organizer / Judge')}</option>
                <option value="PLAYER">{zh('角色：參賽選手', 'Role: Player')}</option>
                <option value="SPECTATOR">{zh('角色：現場觀眾', 'Role: Spectator')}</option>
              </select>

              <button
                type="button"
                onClick={() => void loadDetail()}
                className="rounded-full border border-white/12 bg-[#05070B] p-2 text-[#A6B4C8] hover:text-white"
                title={zh('重新整理賽事資料', 'Refresh Tournament')}
                aria-label={zh('重新整理賽事資料', 'Refresh Tournament')}
              >
                <ArrowsClockwise size={15} className={loading ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>

          {authPromptBanner && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FFB020]/50 bg-[#FFB020]/12 px-4 py-2.5 text-xs text-[#FDE68A]">
              <div className="flex items-center gap-2">
                <ShieldWarning size={16} weight="fill" className="shrink-0 text-[#FFB020]" />
                <span>{authPromptBanner.message}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={openOrganizerLoginPrompt}
                  className="rounded-full bg-[#FFB020] px-3.5 py-1.5 text-xs font-extrabold text-[#05070B] transition hover:bg-[#FFC24D]"
                >
                  {zh('切換主辦方/裁判登入', 'Organizer / Judge Sign In')}
                </button>
                <button
                  type="button"
                  onClick={() => setAuthPromptBanner(null)}
                  className="rounded-full border border-white/15 px-2.5 py-1 text-[11px] text-[#A6B4C8] hover:text-white"
                >
                  {zh('關閉', 'Dismiss')}
                </button>
              </div>
            </div>
          )}

          {syncToast && (
            <div className="rounded-2xl border border-[#00D4FF]/40 bg-[#00D4FF]/10 px-4 py-2.5 text-xs text-[#00D4FF]">
              {syncToast}
            </div>
          )}

          {/* v4 Assistant Judge Collaboration & Correction Approval Bar */}
          {detail && (
            <JudgeCollabBar
              tournamentId={tournamentId}
              stadiumCount={detail.tournament.stadiumCount}
              judges={detail.judges ?? []}
              activeJudgeId={activeJudge.judgeId}
              onSelectActiveJudge={setActiveJudgeId}
              correctionRequests={detail.correctionRequests ?? []}
              playerNames={playerNames}
              onInviteJudge={async (body) => {
                try {
                  const res = await api.inviteJudge(tournamentId, body);
                  setAuthPromptBanner(null);
                  showToast(`已生成協助裁判「${res.judge.displayName}」邀請碼：${res.inviteCode}`);
                  await loadDetail();
                  return res;
                } catch (err) {
                  handleAuthOrMutationError(err, '生成協助裁判邀請碼失敗');
                  throw err;
                }
              }}
              onJoinJudge={async (body) => {
                try {
                  const res = await api.joinJudge(tournamentId, body);
                  setAuthPromptBanner(null);
                  showToast(`已切換為協助裁判：${res.judge.displayName}`);
                  await loadDetail();
                  return res;
                } catch (err) {
                  handleAuthOrMutationError(err, '加入協助裁判失敗');
                  throw err;
                }
              }}
              onUpdateJudgeTables={async (judgeId, assignedTables) => {
                try {
                  await api.updateJudgeTables(tournamentId, judgeId, { assignedTables });
                  setAuthPromptBanner(null);
                  showToast('已更新協助裁判授權桌位！');
                  await loadDetail();
                } catch (err) {
                  handleAuthOrMutationError(err, '更新協助裁判桌位失敗');
                }
              }}
              onRemoveJudge={async (judgeId) => {
                try {
                  await api.removeJudge(tournamentId, judgeId);
                  setAuthPromptBanner(null);
                  showToast('已移除協助裁判授權。');
                  await loadDetail();
                } catch (err) {
                  handleAuthOrMutationError(err, '移除協助裁判失敗');
                }
              }}
              onReviewCorrection={async (requestId, action, reviewNote) => {
                try {
                  await api.reviewScoreCorrection(tournamentId, requestId, {
                    action,
                    reviewedByJudgeId: activeJudge.judgeId,
                    reviewNote,
                  });
                  setAuthPromptBanner(null);
                  showToast(
                    action === 'APPROVE'
                      ? '主裁已批准更正申請並自動重算積分榜！'
                      : '已駁回該筆比分更正申請。',
                  );
                  await loadDetail();
                } catch (err) {
                  handleAuthOrMutationError(err, '審批更正申請失敗');
                }
              }}
            />
          )}

          {/* v9 Organizer Reversible Tournament Ops Control Strip (Swiss Rollback & Top Cut -> Swiss Rollback) */}
          {detail && canDirectEditScore && (canRollbackSwiss || canRollbackTopCut) && (
            <div
              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#FF3B5C]/30 bg-[#140B10] px-4 py-2.5"
              data-testid="reversible-ops-strip"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[#FF8CA0]">
                <ArrowCounterClockwise size={15} weight="bold" className="shrink-0 text-[#FF3B5C]" />
                <span>{t('ops.reversibleBarLabel')}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canRollbackSwiss && (
                  <button
                    type="button"
                    data-testid="rollback-swiss-btn"
                    disabled={rollbackBusy}
                    onClick={() => void handleTriggerRollbackSwiss()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#FFB020]/50 bg-[#FFB020]/14 px-3.5 py-1.5 text-xs font-bold text-[#FFB020] transition hover:bg-[#FFB020]/25 disabled:opacity-45"
                  >
                    <ArrowCounterClockwise size={13} weight="bold" />
                    <span>{t('ops.rollbackSwissBtn')}</span>
                  </button>
                )}
                {canRollbackTopCut && (
                  <button
                    type="button"
                    data-testid="rollback-topcut-btn"
                    disabled={rollbackBusy}
                    onClick={() => void handleTriggerRollbackTopCut()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#FF3B5C]/50 bg-[#FF3B5C]/15 px-3.5 py-1.5 text-xs font-bold text-[#FF8CA0] transition hover:bg-[#FF3B5C]/25 disabled:opacity-45"
                  >
                    <ArrowCounterClockwise size={13} weight="bold" />
                    <span>{t('ops.rollbackTopCutBtn')}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Organizer Check-In & Start-Swiss Control Bar */}
          {detail && isPreStart && (
            <div className="rounded-2xl border border-[#FFB020]/35 bg-[#FFB020]/8 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-[#FFB020]">
                    {zh('組織者檢錄與開賽控制台', 'Organizer Check-In & Start Console')} · {detail.players.length} /{' '}
                    {detail.tournament.seatCap ?? detail.players.length} {zh('已報名', 'Registered')} · {zh('已簽到', 'Checked In')}{' '}
                    {detail.players.filter((p) => p.checkedIn).length} {zh('人', '')}
                    {(detail.waitlist?.length ?? 0) > 0 &&
                      ` · ${zh(`候補 ${detail.waitlist?.length} 人`, `Waitlist ${detail.waitlist?.length}`)}`}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#A6B4C8]">
                    {zh(
                      `選手可透過掃描報名海報（/join/${detail.tournament.joinCode}）報名並出示檢錄碼，主辦方可於此簽到或一鍵啟動第一輪。`,
                      `Players can scan the invite poster (/join/${detail.tournament.joinCode}) to register & present check-in codes. Start Round 1 when ready.`,
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {detail.tournament.status === 'REGISTRATION_OPEN' && (
                    <button
                      type="button"
                      disabled={lifecycleBusy}
                      onClick={() =>
                        void runCheckInAction(
                          { action: 'OPEN_CHECK_IN' },
                          zh('已開放現場檢錄窗口！', 'On-site check-in is now open!'),
                        )
                      }
                      className="rounded-full border border-[#00D4FF]/45 bg-[#00D4FF]/14 px-4 py-2 text-xs font-bold text-[#00D4FF] hover:bg-[#00D4FF]/24"
                    >
                      {zh('開放現場檢錄', 'Open Check-In')}
                    </button>
                  )}

                  {(detail.waitlist?.length ?? 0) > 0 && (
                    <button
                      type="button"
                      disabled={lifecycleBusy}
                      onClick={() =>
                        void runCheckInAction(
                          { action: 'DROP_NO_SHOWS_AND_PROMOTE' },
                          zh('已清理缺席名單並依序遞補候補選手！', 'Dropped no-shows and promoted waitlist!'),
                        )
                      }
                      className="rounded-full border border-[#FFB020]/45 bg-[#FFB020]/14 px-3.5 py-2 text-xs font-bold text-[#FFB020]"
                    >
                      {zh('缺席遞補候補', 'Promote Waitlist')}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={lifecycleBusy}
                    onClick={() => void handleStartSwiss()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981] px-4 py-2 text-xs font-bold text-[#05070B] hover:bg-[#34D399] disabled:opacity-50"
                  >
                    <Play size={14} weight="fill" />
                    <span>{zh('鎖定檢錄並開賽', 'Lock Check-In & Start')}</span>
                  </button>
                </div>
              </div>

              {/* Ticket Code Quick Check-In + Registered Player Pills */}
              <div className="flex flex-wrap items-center gap-2 border-t border-white/8 pt-3">
                <div className="flex items-center gap-1.5">
                  <Ticket size={14} className="text-[#00D4FF]" />
                  <input
                    value={ticketInput}
                    onChange={(e) => setTicketInput(e.target.value)}
                    placeholder={zh('輸入檢錄碼 (如 CHK-...)', 'Check-in code (e.g. CHK-...)')}
                    className="font-mono-num rounded-full border border-white/14 bg-[#05070B] px-3 py-1 text-xs text-white"
                  />
                  <button
                    type="button"
                    disabled={!ticketInput.trim() || lifecycleBusy}
                    onClick={() => {
                      const code = ticketInput.trim();
                      setTicketInput('');
                      void runCheckInAction(
                        { action: 'CHECK_IN_PLAYER', checkInTicketCode: code },
                        zh(`檢錄碼 ${code} 已簽到！`, `Code ${code} checked in!`),
                      );
                    }}
                    className="rounded-full bg-[#00D4FF] px-3 py-1 text-xs font-bold text-[#05070B] disabled:opacity-40"
                  >
                    {zh('核銷簽到', 'Check In')}
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {detail.players.slice(0, 10).map((p) => (
                    <button
                      key={p.playerId}
                      type="button"
                      disabled={p.checkedIn || lifecycleBusy}
                      onClick={() =>
                        void runCheckInAction(
                          { action: 'CHECK_IN_PLAYER', playerId: p.playerId },
                          zh(`${p.name} 已完成現場檢錄！`, `${p.name} checked in!`),
                        )
                      }
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                        p.checkedIn
                          ? 'border-[#10B981]/40 bg-[#10B981]/14 text-[#10B981]'
                          : 'border-white/12 bg-[#05070B] text-[#F4F7FA] hover:border-[#00D4FF]'
                      }`}
                    >
                      {p.checkedIn && <CheckCircle size={12} weight="fill" />}
                      <span>{p.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Stadium Dispatch Strip */}
          {detail && detail.stadiums.length > 0 && (
            <div className="border-t border-white/8 pt-4">
              <div className="mb-2.5 flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-[#A6B4C8]">
                  <Broadcast size={15} weight="bold" className="text-[#FFB020]" />
                  <span>
                    {zh(
                      `賽道實時派單（${detail.stadiums.length} 座對戰盤）`,
                      `Live Stadium Dispatch (${detail.stadiums.length} Stadiums)`,
                    )}
                  </span>
                </span>
                <span className="text-[11px] text-[#6E7E94]">
                  {zh('點擊進行中賽道直接開啟單手裁判記分', 'Tap an active stadium to open 1-handed judge scorer')}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                {detail.stadiums.slice(0, 8).map((st) => {
                  const activeBracketMatch =
                    st.currentMatchId && detail.topCutBracket
                      ? detail.topCutBracket.matches[st.currentMatchId]
                      : null;
                  const activeMatchState = st.currentMatchId
                    ? detail.matchStates[st.currentMatchId]
                    : null;
                  const occupied = st.status !== 'IDLE' && Boolean(st.currentMatchId);
                  const liveP1Id =
                    activeBracketMatch?.p1Id ??
                    activeMatchState?.p1Id ??
                    st.activePlayerIds[0] ??
                    null;
                  const liveP2Id =
                    activeBracketMatch?.p2Id ??
                    activeMatchState?.p2Id ??
                    st.activePlayerIds[1] ??
                    null;
                  const liveLabel = activeBracketMatch
                    ? `${activeBracketMatch.matchId} · ${localizeMatchRoundLabel(activeBracketMatch.matchId, activeBracketMatch.roundLabel, locale)}`
                    : activeMatchState
                      ? zh(activeMatchState.roundLabel)
                      : st.currentMatchId;
                  return (
                    <button
                      key={st.stadiumId}
                      type="button"
                      disabled={!activeBracketMatch}
                      onClick={() =>
                        activeBracketMatch && setActiveJudgeMatchId(activeBracketMatch.matchId)
                      }
                      className={`rounded-2xl border p-3 text-left transition ${
                        st.status === 'DISPUTED'
                          ? 'border-[#FF3B5C]/50 bg-[#FF3B5C]/10'
                          : occupied
                            ? activeBracketMatch
                              ? 'border-[#FFB020]/45 bg-[#05070B] hover:border-[#00D4FF]'
                              : 'border-[#FFB020]/45 bg-[#05070B] cursor-default'
                            : 'border-white/6 bg-[#05070B]/60 opacity-70 cursor-default'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono-num font-bold text-[#F4F7FA]">{zh(st.name)}</span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            occupied ? 'text-[#FFB020]' : 'text-[#6E7E94]'
                          }`}
                        >
                          {occupied && (
                            <Broadcast size={11} weight="bold" className="animate-pulse" />
                          )}
                          {formatStadiumStatusZh(st.status, locale)}
                        </span>
                      </div>
                      {occupied && liveLabel ? (
                        <div className="mt-1.5">
                          <div className="truncate font-mono-num text-[10px] text-[#00D4FF]">
                            {liveLabel}
                          </div>
                          <div className="mt-0.5 truncate text-xs font-semibold text-[#F4F7FA]">
                            {playerNames.get(liveP1Id ?? '') ?? liveP1Id ?? zh('待定', 'TBD')} vs{' '}
                            {playerNames.get(liveP2Id ?? '') ?? liveP2Id ?? zh('待定', 'TBD')}
                          </div>
                        </div>
                      ) : (
                        <div className="mt-2 text-[11px] text-[#6E7E94]">
                          {zh('待命中（可自動派單）', 'Idle (Auto-Dispatch Ready)')}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-[#FF3B5C]/40 bg-[#FF3B5C]/10 px-4 py-4 text-xs text-[#FF8CA0] space-y-3">
          <div>{error}</div>
          {!detail && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigate('/events')}
                className="rounded-full bg-[#00D4FF] px-4 py-1.5 text-xs font-bold text-[#05070B]"
              >
                {t('nav.events')}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/host')}
                className="rounded-full border border-white/15 bg-[#05070B] px-4 py-1.5 text-xs font-bold text-[#F4F7FA]"
              >
                {t('nav.host')}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ...(isRoundRobin
                ? [
                    {
                      id: 'round-robin' as const,
                      label: zh(`單循環賽 (${detail?.players.length ?? 0}人)`, `Round Robin (${detail?.players.length ?? 0}P)`),
                      icon: ListNumbers,
                    },
                  ]
                : []),
              ...(isTimedRanked
                ? [
                    {
                      id: 'ranked-queue' as const,
                      label: zh(
                        `排位排隊池 (${detail?.timedRankedActiveMatches?.length ?? 0}桌對戰)`,
                        `Ranked Queue (${detail?.timedRankedActiveMatches?.length ?? 0} Live)`,
                      ),
                      icon: Lightning,
                    },
                  ]
                : []),
              { id: 'bracket' as const, label: zh('淘汰樹', 'Bracket'), icon: GitBranch },
              {
                id: 'rankings' as const,
                label: zh(
                  `最終排名 (${detail?.unifiedFinalRankings?.length ?? detail?.players.length ?? 0})`,
                  `Rankings (${detail?.unifiedFinalRankings?.length ?? detail?.players.length ?? 0})`,
                ),
                icon: Trophy,
              },
              { id: 'my-history' as const, label: zh('我的對戰紀錄', 'My Matches'), icon: ClockCounterClockwise },
              {
                id: 'all-matches' as const,
                label: zh(`完整比賽紀錄 (${allMatchEntries.length})`, `All Matches (${allMatchEntries.length})`),
                icon: ListBullets,
              },
              ...(!isRoundRobin
                ? [
                    {
                      id: 'swiss' as const,
                      label: isTimedRanked
                        ? zh(`排位賽積分 (${detail?.players.length ?? 0}人)`, `Ranked Standings (${detail?.players.length ?? 0}P)`)
                        : zh(`瑞士輪積分 (${detail?.players.length ?? 0}人)`, `Swiss Standings (${detail?.players.length ?? 0}P)`),
                      icon: ListNumbers,
                    },
                  ]
                : []),
              { id: 'players' as const, label: zh('選手與配置', 'Players & Decks'), icon: UsersThree },
              { id: 'meta' as const, label: zh('環境數據', 'Meta Stats'), icon: ChartBar },
            ]
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? 'border-[#00D4FF]/60 bg-[#00D4FF]/15 text-[#00D4FF]'
                    : 'border-white/10 bg-[#0B0F17] text-[#A6B4C8] hover:border-white/25 hover:text-white'
                }`}
              >
                <Icon size={15} weight="bold" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Bracket Mode & My Path Controls */}
        {subTab === 'bracket' && detail?.topCutBracket && (
          <div className="flex flex-wrap items-center gap-2">
            {canDirectEditScore && (
              <button
                type="button"
                data-testid="toggle-bracket-swap-btn"
                disabled={swapBusy}
                onClick={() => {
                  setEditPairingsMode((prev) => {
                    const next = !prev;
                    if (!next) setSelectedSwapSlot(null);
                    return next;
                  });
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                  editPairingsMode
                    ? 'border-[#FFB020] bg-[#FFB020] text-[#05070B] shadow-[0_0_20px_rgba(255,176,32,0.3)]'
                    : 'border-[#FFB020]/45 bg-[#FFB020]/12 text-[#FFB020] hover:bg-[#FFB020]/22'
                }`}
              >
                <ArrowsLeftRight size={14} weight="bold" />
                <span>
                  {editPairingsMode ? t('ops.swapToggleActive') : t('ops.swapToggleBtn')}
                </span>
              </button>
            )}

            <select
              value={selectedPlayerId ?? ''}
              onChange={(e) => setSelectedPlayerId(e.target.value || null)}
              aria-label={zh('高亮我的晉級路線', 'Highlight Player Path')}
              className="rounded-full border border-[#00D4FF]/35 bg-[#05070B] px-3.5 py-1.5 text-xs text-[#F4F7FA] focus:border-[#00D4FF] focus:outline-none"
            >
              <option value="">{zh('高亮選手晉級路線', 'Highlight Player Path')}</option>
              {topCutPlayers.map((p) => (
                <option key={p.id} value={p.id}>
                  {zh(`種子 #${p.seed}`, `Seed #${p.seed}`)} · {p.name}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-full border border-white/10 bg-[#05070B] p-1">
              <button
                type="button"
                onClick={() => setBracketMode('mobile')}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  bracketMode === 'mobile'
                    ? 'bg-[#00D4FF] text-[#05070B]'
                    : 'text-[#8B97A8] hover:text-white'
                }`}
              >
                <DeviceMobile size={14} weight="bold" />
                <span>{zh('選手泳道', 'Swimlanes')}</span>
              </button>
              <button
                type="button"
                onClick={() => setBracketMode('dag')}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  bracketMode === 'dag'
                    ? 'bg-[#00D4FF] text-[#05070B]'
                    : 'text-[#8B97A8] hover:text-white'
                }`}
              >
                <Stack size={14} weight="bold" />
                <span>{zh('全局拓撲樹', 'Topology Tree')}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Sub-Tab: Round-Robin (單循環賽視圖) */}
      {detail && subTab === 'round-robin' && (
        <RoundRobinTab
          tournamentId={tournamentId}
          rounds={detail.roundRobinRounds ?? []}
          results={detail.roundRobinResults ?? []}
          standings={detail.roundRobinStandings ?? []}
          playerNames={playerNames}
          activeJudge={activeJudge}
          offlineSimulated={offlineSimulated}
          canDirectEditScore={canDirectEditScore}
          onRecordMatch={async (matchId, winnerId, p1Score, p2Score) => {
            try {
              await api.recordRoundRobinMatch(tournamentId, {
                matchId,
                winnerId,
                p1Score,
                p2Score,
                judgeId: activeJudge.judgeId,
              });
              setAuthPromptBanner(null);
              showToast(`單循環比分已儲存（${p1Score}:${p2Score}）並同步積分榜！`);
              await loadDetail();
            } catch (err) {
              handleAuthOrMutationError(err, '提交單循環比分失敗');
              throw err;
            }
          }}
          onUndoMatch={async (matchId) => {
            try {
              await api.undoRoundRobinMatch(tournamentId, {
                matchId,
                judgeId: activeJudge.judgeId,
              });
              setAuthPromptBanner(null);
              showToast('已撤銷該場單循環比分，可重新輸入。');
              await loadDetail();
            } catch (err) {
              handleAuthOrMutationError(err, '撤銷單循環比分失敗');
              throw err;
            }
          }}
          onRequestCorrection={(target) => setCorrectionTarget(target)}
          onOpenForfeit={(target) => setForfeitTarget(target)}
          onOpenEditScore={(target) => setEditScoreTarget(target)}
          onSelectPlayerHistory={(pid) => {
            setHistoryPlayerId(pid);
            setSubTab('my-history');
          }}
        />
      )}

      {/* Sub-Tab: Timed Ranked Live Queue Pool (限時排位賽排隊池) */}
      {detail && subTab === 'ranked-queue' && (
        <TimedRankedQueuePanel
          stadiumCount={detail.tournament.stadiumCount}
          players={detail.players}
          playerNames={playerNames}
          queue={detail.timedRankedQueue ?? {}}
          activeMatches={detail.timedRankedActiveMatches ?? []}
          completedMatches={completedTimedRankedMatches}
          activeJudge={activeJudge}
          canDirectEditScore={canDirectEditScore}
          onOpenForfeit={(target) => setForfeitTarget(target)}
          onOpenEditScore={(target) => setEditScoreTarget(target)}
          onUpdateQueue={async (playerId, status) => {
            try {
              await api.updateTimedRankedQueue(tournamentId, { playerId, status });
              setAuthPromptBanner(null);
              const label =
                status === 'QUEUED' ? '已加入排隊池' : status === 'RESTING' ? '已切換為休息中' : '已離開排隊池';
              showToast(`${playerNames.get(playerId) ?? playerId} ${label}`);
              await loadDetail();
            } catch (err) {
              handleAuthOrMutationError(err, '更新排隊狀態失敗');
            }
          }}
          onMatchmake={async ({ allowRematches }) => {
            try {
              const res = await api.matchmakeTimedRanked(tournamentId, { allowRematches });
              setAuthPromptBanner(null);
              setDetail(res.detail);
              showToast(
                res.assignments.length > 0
                  ? `已自動配對 ${res.assignments.length} 桌空賽道！尚有 ${res.waitingPlayerIds.length} 人排隊中。`
                  : '目前無足夠排隊選手或沒有空桌可配對（可勾選允許重複對戰）。',
              );
              return {
                assignedCount: res.assignments.length,
                waitingCount: res.waitingPlayerIds.length,
              };
            } catch (err) {
              handleAuthOrMutationError(err, '自動配對空桌失敗');
              throw err;
            }
          }}
          onRecordRankedMatch={async (matchId, winnerId, p1Score, p2Score) => {
            try {
              await api.recordTimedRankedMatch(tournamentId, {
                matchId,
                winnerId,
                p1Score,
                p2Score,
                judgeId: activeJudge.judgeId,
              });
              setAuthPromptBanner(null);
              showToast(`排位對局已結算（${p1Score}:${p2Score}），ELO 積分已即時更新並釋放桌位！`);
              await loadDetail();
            } catch (err) {
              handleAuthOrMutationError(err, '結算排位對局失敗');
              throw err;
            }
          }}
        />
      )}

      {/* Sub-Tab: Bracket */}
      {detail &&
        subTab === 'bracket' &&
        (detail.topCutBracket ? (
          bracketMode === 'mobile' ? (
            <BracketMobileSwimlanes
              bracket={detail.topCutBracket}
              playerNames={playerNames}
              stadiumByMatchId={stadiumByMatchId}
              matchStates={detail.matchStates}
              projectionsByMatchId={projectionsByMatchId}
              highlightedMatchIds={highlightedMatchIds}
              selectedPlayerId={selectedPlayerId}
              editPairingsMode={editPairingsMode}
              selectedSwapSlot={selectedSwapSlot}
              onSelectSwapSlot={setSelectedSwapSlot}
              onSwapSlots={(from, to) => void handleSwapBracketSlots(from, to)}
              onOpenMatch={(node) => setActiveJudgeMatchId(node.matchId)}
            />
          ) : (
            <BracketSvgDag
              bracket={detail.topCutBracket}
              tournamentId={tournamentId}
              playerNames={playerNames}
              stadiumByMatchId={stadiumByMatchId}
              matchStates={detail.matchStates}
              projectionsByMatchId={projectionsByMatchId}
              highlightedMatchIds={highlightedMatchIds}
              selectedPlayerId={selectedPlayerId}
              editPairingsMode={editPairingsMode}
              selectedSwapSlot={selectedSwapSlot}
              onSelectSwapSlot={setSelectedSwapSlot}
              onSwapSlots={(from, to) => void handleSwapBracketSlots(from, to)}
              onOpenMatch={(node) => setActiveJudgeMatchId(node.matchId)}
            />
          )
        ) : (
          <div className="bezel-card rounded-3xl p-8 text-center">
            <p className="text-sm font-bold text-[#F4F7FA]">
              {isPreStart
                ? zh('賽事尚未開賽（目前處於報名 / 檢錄階段）', 'Tournament has not started yet (Registration / Check-In)')
                : isRoundRobin
                  ? zh('本場為純單循環賽（無淘汰樹）', 'Pure Round-Robin format (no Top Cut bracket)')
                  : zh('淘汰樹尚未生成（預賽進行中）', 'Top Cut bracket not generated yet (Prelims live)')}
            </p>
            <p className="mt-1.5 text-xs text-[#8B97A8]">
              {isPreStart
                ? zh('請於上方控制台點擊「鎖定檢錄並開賽」，或開啟報名海報邀請更多選手報名。', 'Click "Lock Check-In & Start" above, or open the join poster to invite more bladers.')
                : isRoundRobin
                  ? zh('請切換至單循環賽分頁檢視各輪賽程、記分與積分榜。', 'Switch to Round Robin tab for schedule, scoring, and standings.')
                  : isTimedRanked
                    ? zh('請切換至排位排隊池分頁進行自動配對空桌與即時記分。', 'Switch to Ranked Queue tab for auto-matchmaking and live scoring.')
                    : zh('請切換至預賽積分分頁完成對局並推進淘汰賽階段。', 'Switch to Standings tab to score prelims and advance to Top Cut.')}
            </p>
            <button
              type="button"
              onClick={() =>
                isPreStart
                  ? setShowQrModal(true)
                  : isRoundRobin
                    ? setSubTab('round-robin')
                    : isTimedRanked
                      ? setSubTab('ranked-queue')
                      : setSubTab('swiss')
              }
              className="mt-4 rounded-full bg-[#00D4FF] px-5 py-2 text-xs font-bold text-[#05070B]"
            >
              {isPreStart
                ? zh('開啟報名 QR 群組海報', 'Open Join QR Poster')
                : isRoundRobin
                  ? zh('前往單循環賽程與積分', 'Go to Round Robin')
                  : isTimedRanked
                    ? zh('前往限時排位排隊池', 'Go to Ranked Queue')
                    : zh('前往預賽積分榜', 'Go to Standings')}
            </button>
          </div>
        ))}

      {/* Sub-Tab: Unified Final Rankings (最終排名) */}
      {detail && subTab === 'rankings' && (
        <div className="space-y-4">
          {/* Podium Showcase */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              {
                label: zh('冠軍', 'Champion'),
                rankTag: '1ST',
                name: resultPosterInput?.championName ?? zh('待決出', 'TBD'),
                border: 'border-[#FFB020]/50 bg-[#FFB020]/10',
                accent: 'text-[#FFB020]',
              },
              {
                label: zh('亞軍', 'Runner-Up'),
                rankTag: '2ND',
                name: resultPosterInput?.runnerUpName ?? zh('待決出', 'TBD'),
                border: 'border-[#00D4FF]/45 bg-[#00D4FF]/10',
                accent: 'text-[#00D4FF]',
              },
              {
                label: zh('季軍', '3rd Place'),
                rankTag: '3RD',
                name: resultPosterInput?.thirdPlaceName ?? zh('待決出', 'TBD'),
                border: 'border-[#10B981]/45 bg-[#10B981]/10',
                accent: 'text-[#10B981]',
              },
              {
                label: zh('殿軍', '4th Place'),
                rankTag: '4TH',
                name: resultPosterInput?.fourthPlaceName ?? zh('待決出', 'TBD'),
                border: 'border-[#D97706]/45 bg-[#D97706]/10',
                accent: 'text-[#F59E0B]',
              },
            ].map((p) => (
              <div key={p.rankTag} className={`rounded-2xl border p-4 ${p.border}`}>
                <div className={`flex items-center justify-between text-xs font-bold ${p.accent}`}>
                  <span className="inline-flex items-center gap-1.5">
                    <Medal size={15} weight="fill" />
                    <span>{p.label}</span>
                  </span>
                  <span className="font-mono-num">{p.rankTag}</span>
                </div>
                <div className="mt-2 truncate text-base font-extrabold text-[#F4F7FA]">
                  {p.name}
                </div>
              </div>
            ))}
          </div>

          {/* Full-Field Unified Rankings Table */}
          <div className="bezel-card overflow-hidden rounded-3xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 px-5 py-3.5">
              <div>
                <h3 className="text-sm font-bold text-[#F4F7FA]">
                  {zh(
                    `全場統一最終排名（共 ${detail.unifiedFinalRankings?.length ?? 0} 位陀螺手）`,
                    `Unified Final Rankings (${detail.unifiedFinalRankings?.length ?? 0} Bladers)`,
                  )}
                </h3>
                <p className="mt-0.5 text-[11px] text-[#8B97A8]">
                  {zh(
                    '整合淘汰賽最終名次與預賽止步順位，點擊選手可立即檢視完整對戰時間軸。',
                    'Combines Top Cut placements and prelim standings. Tap any blader for full match timeline.',
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowResultPosterModal(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FFB020] px-3.5 py-1.5 text-xs font-bold text-[#05070B] transition hover:bg-[#FFC24D]"
              >
                <Image size={14} weight="bold" />
                <span>{opsCopy.resultPoster}</span>
              </button>
            </div>

            {!detail.unifiedFinalRankings || detail.unifiedFinalRankings.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#8B97A8]">
                {zh(
                  '尚無可顯示的最終排名資料，完成預賽或淘汰賽對局後將自動計算。',
                  'No final rankings yet — standings calculate automatically once matches complete.',
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/8 bg-[#090C10] text-[11px] font-semibold text-[#8B97A8]">
                    <tr>
                      <th className="px-4 py-2.5">{zh('名次', 'Rank')}</th>
                      <th className="px-4 py-2.5">{zh('選手', 'Blader')}</th>
                      <th className="px-4 py-2.5">{zh('階段', 'Stage')}</th>
                      <th className="px-4 py-2.5">{zh('止步輪次 / 榮譽', 'Finish / Round')}</th>
                      <th className="px-4 py-2.5 text-right">{zh('預賽戰績', 'Prelim Record')}</th>
                      <th className="px-4 py-2.5 text-right">
                        {isTimedRanked ? zh('排位 ELO', 'Ranked ELO') : zh('瑞士綜合分', 'Swiss Score')}
                      </th>
                      <th className="px-4 py-2.5 text-right">{zh('戰績紀錄', 'History')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6">
                    {detail.unifiedFinalRankings.map((row) => {
                      const isTopCut = row.stageTag === 'TOPCUT';
                      const rankTitle = formatRankDisplayLabel(row.rankLabel, locale);
                      return (
                        <tr
                          key={row.playerId}
                          className="transition hover:bg-white/[0.03]"
                        >
                          <td className="px-4 py-2.5">
                            <span
                              className={`inline-flex items-center gap-1 font-mono-num font-bold ${
                                row.finalRank === 1
                                  ? 'text-[#FFB020]'
                                  : row.finalRank === 2
                                    ? 'text-[#00D4FF]'
                                    : row.finalRank === 3
                                      ? 'text-[#10B981]'
                                      : row.finalRank === 4
                                        ? 'text-[#F59E0B]'
                                        : 'text-[#CBD5E1]'
                              }`}
                            >
                              {row.finalRank <= 3 && <Trophy size={13} weight="fill" />}
                              <span>{rankTitle}</span>
                            </span>
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-semibold text-[#F4F7FA]">{row.playerName}</div>
                            <div className="font-mono-num text-[10px] text-[#6E7E94]">
                              @{row.handle}
                            </div>
                          </td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                                isTopCut
                                  ? 'border-[#00D4FF]/40 bg-[#00D4FF]/14 text-[#00D4FF]'
                                  : 'border-white/12 bg-white/[0.06] text-[#CBD5E1]'
                              }`}
                            >
                              {zh(row.stageLabelZh)}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-[#CBD5E1]">
                            {row.eliminatedRoundLabel ? zh(row.eliminatedRoundLabel) : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono-num text-[#F4F7FA]">
                            {row.prelimRecordLabel ?? '—'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-[#A6B4C8]">
                            {row.prelimScore !== null
                              ? isTimedRanked
                                ? Math.round(row.prelimScore)
                                : row.prelimScore.toFixed(2)
                              : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setHistoryPlayerId(row.playerId);
                                setSubTab('my-history');
                              }}
                              className="rounded-full border border-white/12 bg-[#05070B] px-2.5 py-1 text-[11px] font-semibold text-[#A6B4C8] transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                            >
                              {zh('對戰紀錄', 'Matches')}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-Tab: Player Match Timeline (我的對戰紀錄) */}
      {detail && subTab === 'my-history' && (
        <div className="space-y-4">
          <div className="bezel-card rounded-3xl p-5 space-y-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-[#F4F7FA]">
                  <ClockCounterClockwise size={18} weight="bold" className="text-[#00D4FF]" />
                  <span>{zh('我的對戰紀錄（最新對局置頂）', 'My Match History (Newest First)')}</span>
                </h3>
                <p className="mt-0.5 text-xs text-[#8B97A8]">
                  {zh(
                    '可切換檢視任一參賽陀螺手於預賽及淘汰賽的完整勝負、實戰比分與排位積分變化。',
                    'Inspect any blader’s full prelim and Top Cut results, bout scores, and rating delta.',
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="player-history-select"
                  className="text-xs font-semibold text-[#A6B4C8]"
                >
                  {zh('選擇選手：', 'Blader:')}
                </label>
                <select
                  id="player-history-select"
                  value={historyPlayerId}
                  onChange={(e) => setHistoryPlayerId(e.target.value)}
                  className="rounded-full border border-[#00D4FF]/40 bg-[#05070B] px-4 py-2 text-xs font-bold text-[#F4F7FA] focus:border-[#00D4FF] focus:outline-none"
                >
                  {detail.players.map((p) => {
                    const rankRow = detail.unifiedFinalRankings?.find(
                      (r) => r.playerId === p.playerId,
                    );
                    const suffix = rankRow
                      ? `（${formatRankDisplayLabel(rankRow.rankLabel, locale)}）`
                      : '';
                    return (
                      <option key={p.playerId} value={p.playerId}>
                        {p.name}
                        {suffix}
                      </option>
                    );
                  })}
                </select>

                {historyPlayerId && (
                  <button
                    type="button"
                    onClick={() => setShowPersonalCardModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#FFB020] px-4 py-2 text-xs font-extrabold text-[#05070B] transition hover:bg-[#FFC24D] active:scale-[0.98]"
                  >
                    <IdentificationCard size={15} weight="bold" />
                    <span>{zh('生成我的個人榮譽卡 (4:5 / 9:16)', 'Generate Honor Card (4:5 / 9:16)')}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Selected Player Summary Strip */}
            {historyPlayerId && (
              <div className="grid grid-cols-2 gap-2.5 border-t border-white/8 pt-4 sm:grid-cols-5">
                <div className="rounded-2xl border border-white/8 bg-[#05070B] p-3">
                  <div className="text-[11px] text-[#8B97A8]">{zh('選手', 'Blader')}</div>
                  <div className="mt-1 truncate text-sm font-bold text-[#F4F7FA]">
                    {playerNames.get(historyPlayerId) ?? historyPlayerId}
                  </div>
                  {playerById.get(historyPlayerId)?.handle && (
                    <div className="font-mono-num text-[10px] text-[#6E7E94]">
                      @{playerById.get(historyPlayerId)?.handle}
                    </div>
                  )}
                </div>
                <div className="rounded-2xl border border-white/8 bg-[#05070B] p-3">
                  <div className="text-[11px] text-[#8B97A8]">{zh('最終名次', 'Placement')}</div>
                  <div className="mt-1 text-sm font-extrabold text-[#FFB020]">
                    {activeHistoryRanking
                      ? formatRankDisplayLabel(activeHistoryRanking.rankLabel, locale)
                      : zh('進行中', 'Active')}
                  </div>
                  <div className="text-[10px] text-[#8B97A8]">
                    {activeHistoryRanking?.eliminatedRoundLabel
                      ? zh(activeHistoryRanking.eliminatedRoundLabel)
                      : '—'}
                  </div>
                </div>
                <div className="rounded-2xl border border-white/8 bg-[#05070B] p-3">
                  <div className="text-[11px] text-[#8B97A8]">{zh('總戰績', 'Record')}</div>
                  <div className="font-mono-num mt-1 text-sm font-bold text-[#10B981]">
                    {zh(
                      `${activeHistorySummary.wins} 勝 - ${activeHistorySummary.losses} 負`,
                      `${activeHistorySummary.wins}W - ${activeHistorySummary.losses}L`,
                    )}
                  </div>
                  <div className="text-[10px] text-[#8B97A8]">
                    {zh(`共 ${activeHistorySummary.total} 場`, `${activeHistorySummary.total} matches`)}
                    {activeHistorySummary.byes > 0
                      ? zh(`（含 ${activeHistorySummary.byes} 輪空）`, ` (${activeHistorySummary.byes} BYE)`)
                      : ''}
                  </div>
                </div>
                <div className="rounded-2xl border border-white/8 bg-[#05070B] p-3">
                  <div className="text-[11px] text-[#8B97A8]">{zh('得失總分', 'Points For / Against')}</div>
                  <div className="font-mono-num mt-1 text-sm font-bold text-[#F4F7FA]">
                    {activeHistorySummary.pointsFor} : {activeHistorySummary.pointsAgainst}
                  </div>
                  <div className="text-[10px] text-[#8B97A8]">{zh('累計實戰得分', 'Total Bout Points')}</div>
                </div>
                <div className="rounded-2xl border border-white/8 bg-[#05070B] p-3">
                  <div className="text-[11px] text-[#8B97A8]">{zh('淨勝分差', 'Point Diff')}</div>
                  <div
                    className={`font-mono-num mt-1 text-sm font-bold ${
                      activeHistorySummary.netPointDiff >= 0
                        ? 'text-[#00D4FF]'
                        : 'text-[#FF8CA0]'
                    }`}
                  >
                    {activeHistorySummary.netPointDiff >= 0
                      ? `+${activeHistorySummary.netPointDiff}`
                      : activeHistorySummary.netPointDiff}
                  </div>
                  <div className="text-[10px] text-[#8B97A8]">{zh('含超額擊飛分數', 'Includes Overkill Pts')}</div>
                </div>
              </div>
            )}
          </div>

          {/* Newest-first Match Cards */}
          {historyLoading ? (
            <div className="bezel-card rounded-3xl p-8 text-center text-xs text-[#8B97A8]">
              {zh('正在載入選手對戰時間軸...', 'Loading match timeline...')}
            </div>
          ) : activePlayerHistoryCards.length === 0 ? (
            <div className="bezel-card rounded-3xl p-8 text-center text-xs text-[#8B97A8]">
              {zh('此選手目前尚未有對戰紀錄。', 'No matches recorded for this blader yet.')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {activePlayerHistoryCards.map((card) => {
                const isWin = card.outcome === 'WIN';
                const isLoss = card.outcome === 'LOSS';
                const isBye = card.outcome === 'BYE';
                const outcomeBadge = isWin
                  ? {
                      text: zh('這場你拿下了', 'Victory'),
                      cls: 'border-[#10B981]/50 bg-[#10B981]/15 text-[#10B981]',
                    }
                  : isLoss
                    ? {
                        text: zh('這場惜敗', 'Defeat'),
                        cls: 'border-[#FF3B5C]/50 bg-[#FF3B5C]/14 text-[#FF8CA0]',
                      }
                    : isBye
                      ? {
                          text: zh('輪空', 'BYE'),
                          cls: 'border-white/15 bg-white/8 text-[#CBD5E1]',
                        }
                      : {
                          text: zh('待開賽', 'Upcoming'),
                          cls: 'border-[#00D4FF]/40 bg-[#00D4FF]/12 text-[#00D4FF]',
                        };

                const displayScore = card.isBye
                  ? zh('輪空勝', 'BYE Win')
                  : card.playerPoints !== null && card.opponentPoints !== null
                    ? `${card.playerPoints} : ${card.opponentPoints}`
                    : card.scoreLabel.replace(/\s*\(BYE\)/i, '');

                return (
                  <div
                    key={`${card.matchId}-${card.stage}-${card.round}`}
                    className={`rounded-2xl border p-4 transition ${
                      isWin
                        ? 'border-[#10B981]/30 bg-[#0D1617]'
                        : isLoss
                          ? 'border-[#FF3B5C]/25 bg-[#160F15]'
                          : 'border-white/10 bg-[#111722]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${outcomeBadge.cls}`}
                        >
                          {outcomeBadge.text}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            card.stage === 'TOPCUT'
                              ? 'bg-[#00D4FF]/15 text-[#00D4FF]'
                              : card.stage === 'TIMED_RANKED'
                                ? 'bg-[#FFB020]/15 text-[#FFB020]'
                                : 'bg-white/8 text-[#CBD5E1]'
                          }`}
                        >
                          {zh(card.stageLabelZh)}
                        </span>
                        <span className="text-xs font-semibold text-[#CBD5E1]">
                          {localizeMatchRoundLabel(card.matchId, card.roundLabel, locale)}
                        </span>
                        {extractForfeitMeta(card).isForfeit && (
                          <WoBadge
                            compact
                            title={extractForfeitMeta(card).forfeitReason ?? undefined}
                          />
                        )}
                        {card.tableNumber !== null && (
                          <span className="font-mono-num text-[10px] text-[#6E7E94]">
                            · {zh(`第 ${card.tableNumber} 桌`, `Table ${card.tableNumber}`)}
                          </span>
                        )}
                      </div>

                      {card.ratingDelta !== null && (
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono-num text-[11px] font-bold ${
                            card.ratingDelta >= 0
                              ? 'bg-[#10B981]/15 text-[#10B981]'
                              : 'bg-[#FF3B5C]/15 text-[#FF8CA0]'
                          }`}
                        >
                          {card.ratingDelta >= 0
                            ? `+${card.ratingDelta} ELO`
                            : `${card.ratingDelta} ELO`}
                        </span>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] text-[#8B97A8]">{zh('對戰對手', 'Opponent')}</div>
                        {card.isBye ? (
                          <div className="mt-0.5 text-sm font-semibold italic text-[#8B97A8]">
                            {zh('本輪輪空自動晉級', 'BYE — Automatic Advance')}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              card.opponentId && setHistoryPlayerId(card.opponentId)
                            }
                            className="mt-0.5 truncate text-left text-sm font-bold text-[#F4F7FA] transition hover:text-[#00D4FF]"
                          >
                            vs {card.opponentName ?? card.opponentId ?? zh('待定', 'TBD')}
                          </button>
                        )}
                      </div>

                      <div className="shrink-0 text-right">
                        <div className="text-[10px] text-[#8B97A8]">{zh('實戰比分', 'Score')}</div>
                        <div
                          className={`font-mono-num text-xl font-extrabold ${
                            isWin
                              ? 'text-[#10B981]'
                              : isLoss
                                ? 'text-[#FF8CA0]'
                                : 'text-[#F4F7FA]'
                          }`}
                        >
                          {displayScore}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sub-Tab: All Match Log (完整比賽紀錄) */}
      {detail && subTab === 'all-matches' && (
        <div className="bezel-card rounded-3xl p-5 space-y-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between border-b border-white/8 pb-4">
            <div>
              <h3 className="text-base font-bold text-[#F4F7FA]">
                {zh(`完整比賽紀錄（共 ${allMatchEntries.length} 場）`, `All Matches (${allMatchEntries.length})`)}
              </h3>
              <p className="mt-0.5 text-xs text-[#8B97A8]">
                {zh(
                  '收錄本場賽事所有淘汰賽、瑞士輪與限時排位對局比分、賽道與終結方式。',
                  'All Top Cut, Swiss, Round Robin, and Timed Ranked scores, stadiums, and finishes.',
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'ALL' as const, label: zh(`全部 (${allMatchCounts.ALL})`, `All (${allMatchCounts.ALL})`) },
                    { id: 'TOPCUT' as const, label: zh(`淘汰賽 (${allMatchCounts.TOPCUT})`, `Top Cut (${allMatchCounts.TOPCUT})`) },
                    ...(allMatchCounts.SWISS > 0
                      ? [{ id: 'SWISS' as const, label: zh(`瑞士輪 (${allMatchCounts.SWISS})`, `Swiss (${allMatchCounts.SWISS})`) }]
                      : []),
                    ...(allMatchCounts.ROUND_ROBIN > 0
                      ? [
                          {
                            id: 'ROUND_ROBIN' as const,
                            label: zh(`單循環 (${allMatchCounts.ROUND_ROBIN})`, `Round Robin (${allMatchCounts.ROUND_ROBIN})`),
                          },
                        ]
                      : []),
                    ...(allMatchCounts.TIMED_RANKED > 0
                      ? [
                          {
                            id: 'TIMED_RANKED' as const,
                            label: zh(`排位賽 (${allMatchCounts.TIMED_RANKED})`, `Ranked (${allMatchCounts.TIMED_RANKED})`),
                          },
                        ]
                      : []),
                  ]
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAllMatchFilter(f.id)}
                    className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                      allMatchFilter === f.id
                        ? 'border-[#00D4FF] bg-[#00D4FF]/15 text-[#00D4FF]'
                        : 'border-white/10 bg-[#05070B] text-[#A6B4C8] hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <MagnifyingGlass
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6E7E94]"
                />
                <input
                  value={allMatchQuery}
                  onChange={(e) => setAllMatchQuery(e.target.value)}
                  placeholder={zh('搜尋選手或場次...', 'Search player or match...')}
                  className="rounded-full border border-white/14 bg-[#05070B] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-[#6E7E94] focus:border-[#00D4FF] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {filteredAllMatches.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#8B97A8]">
              {zh('沒有符合篩選條件的比賽紀錄。', 'No matches match this filter.')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {filteredAllMatches.map((m) => {
                const p1Name = playerNames.get(m.p1Id) ?? m.p1Id ?? zh('待定', 'TBD');
                const p2Name = m.isBye
                  ? zh('輪空', 'BYE')
                  : m.p2Id
                    ? (playerNames.get(m.p2Id) ?? m.p2Id)
                    : zh('待定', 'TBD');
                const p1Win = m.winnerId !== null && m.winnerId === m.p1Id;
                const p2Win = m.winnerId !== null && m.winnerId === m.p2Id;

                return (
                  <div
                    key={m.matchId}
                    className="rounded-2xl border border-white/8 bg-[#080C12] p-3.5 text-xs transition hover:border-white/20"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/6 pb-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            m.phase === 'TOPCUT'
                              ? 'bg-[#00D4FF]/15 text-[#00D4FF]'
                              : m.phase === 'TIMED_RANKED'
                                ? 'bg-[#FFB020]/15 text-[#FFB020]'
                                : 'bg-white/8 text-[#CBD5E1]'
                          }`}
                        >
                          {m.stageLabelZh}
                        </span>
                        <span className="font-semibold text-[#F4F7FA]">{m.roundLabel}</span>
                        {m.isForfeit && <WoBadge compact title={m.forfeitReason ?? undefined} />}
                      </div>
                      <div className="flex items-center gap-1.5">
                        {m.stadiumLabel && (
                          <span className="rounded bg-white/6 px-2 py-0.5 font-mono-num text-[10px] text-[#A6B4C8]">
                            {m.stadiumLabel}
                          </span>
                        )}
                        {canDirectEditScore &&
                          !m.isBye &&
                          m.p1Id &&
                          m.p2Id &&
                          m.status === 'COMPLETED' && (
                            <button
                              type="button"
                              onClick={() =>
                                setEditScoreTarget({
                                  matchId: m.matchId,
                                  roundLabel: `${m.stageLabelZh} · ${m.roundLabel}`,
                                  p1Id: m.p1Id,
                                  p2Id: m.p2Id!,
                                  p1Name,
                                  p2Name,
                                  currentScoreP1: m.p1Score ?? 0,
                                  currentScoreP2: m.p2Score ?? 0,
                                  isForfeit: m.isForfeit,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-full border border-[#00D4FF]/40 bg-[#00D4FF]/10 px-2 py-0.5 text-[10px] font-bold text-[#00D4FF] hover:bg-[#00D4FF]/20"
                            >
                              <PencilSimple size={10} weight="bold" />
                              <span>{t('ops.editScoreBtn')}</span>
                            </button>
                          )}
                        {m.isTopCutNode && (
                          <button
                            type="button"
                            onClick={() => setActiveJudgeMatchId(m.matchId)}
                            className="rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-2 py-0.5 text-[10px] font-bold text-[#00D4FF] hover:bg-[#00D4FF]/20"
                          >
                            {zh('檢視細節', 'Details')}
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div
                          className={`flex items-center gap-1.5 truncate ${
                            p1Win ? 'font-bold text-[#10B981]' : 'text-[#F4F7FA]'
                          }`}
                        >
                          {p1Win && (
                            <Trophy size={13} weight="fill" className="shrink-0 text-[#FFB020]" />
                          )}
                          <span className="truncate">{p1Name}</span>
                        </div>
                        <div
                          className={`flex items-center gap-1.5 truncate ${
                            p2Win
                              ? 'font-bold text-[#10B981]'
                              : m.isBye
                                ? 'italic text-[#6E7E94]'
                                : 'text-[#A6B4C8]'
                          }`}
                        >
                          {p2Win && (
                            <Trophy size={13} weight="fill" className="shrink-0 text-[#FFB020]" />
                          )}
                          <span className="truncate">{p2Name}</span>
                        </div>
                      </div>

                      <div className="shrink-0 text-right font-mono-num">
                        {m.isBye ? (
                          <span className="rounded bg-white/8 px-2 py-1 text-[11px] font-bold text-[#CBD5E1]">
                            {zh('輪空勝', 'BYE')}
                          </span>
                        ) : m.p1Score !== null && m.p2Score !== null ? (
                          <div className="flex flex-col items-end">
                            <span
                              className={`text-sm font-extrabold ${
                                p1Win ? 'text-[#10B981]' : 'text-[#F4F7FA]'
                              }`}
                            >
                              {m.p1Score}
                            </span>
                            <span
                              className={`text-sm font-extrabold ${
                                p2Win ? 'text-[#10B981]' : 'text-[#A6B4C8]'
                              }`}
                            >
                              {m.p2Score}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#6E7E94]">—</span>
                        )}
                      </div>
                    </div>

                    {m.boutsSummary.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1 border-t border-white/6 pt-2">
                        {m.boutsSummary.slice(0, 6).map((b) => (
                          <span
                            key={b.boutNumber}
                            className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] ${
                              b.finishType === 'XTREME'
                                ? 'bg-[#00D4FF]/15 text-[#00D4FF]'
                                : b.finishType === 'BURST'
                                  ? 'bg-[#FF3B5C]/15 text-[#FF8CA0]'
                                  : b.finishType === 'OVER'
                                    ? 'bg-[#FFB020]/15 text-[#FFB020]'
                                    : 'bg-white/6 text-[#A6B4C8]'
                            }`}
                          >
                            B{b.boutNumber} {formatFinishTypeZh(b.finishType, locale)}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sub-Tab: Swiss / Timed Ranked Standings */}
      {detail && subTab === 'swiss' && (
        <SwissStandingsTab
          tournamentId={tournamentId}
          tournamentStatus={detail.tournament.status}
          currentSwissRound={detail.tournament.currentSwissRound}
          totalSwissRounds={detail.tournament.swissRounds}
          upperCount={
            detail.topCutBracket?.upperCount ?? detail.tournament.topCutConfig.upperCount
          }
          lowerCount={
            detail.topCutBracket?.lowerCount ?? detail.tournament.topCutConfig.lowerCount
          }
          standings={detail.swissStandings}
          timedRankedStandings={detail.timedRankedStandings}
          rounds={detail.swissRounds}
          roundAdvanceGuard={detail.roundAdvanceGuard}
          playerNames={playerNames}
          activeJudge={activeJudge}
          offlineSimulated={offlineSimulated}
          canDirectEditScore={canDirectEditScore}
          onSelectPlayerHistory={(pid) => {
            setHistoryPlayerId(pid);
            setSubTab('my-history');
          }}
          onRecordSwiss={async (matchId, winnerId, p1Score, p2Score) => {
            try {
              await api.recordSwissMatch(tournamentId, {
                matchId,
                winnerId,
                p1Score,
                p2Score,
                judgeId: activeJudge.judgeId,
                autoAdvance: false,
              });
              setAuthPromptBanner(null);
              showToast(`瑞士輪比分已保存（${p1Score}:${p2Score}）！`);
              await loadDetail();
            } catch (err) {
              handleAuthOrMutationError(err, '保存瑞士輪比分失敗');
              throw err;
            }
          }}
          onUndoSwiss={async (matchId) => {
            try {
              await api.undoSwissMatch(tournamentId, {
                matchId,
                judgeId: activeJudge.judgeId,
              });
              setAuthPromptBanner(null);
              showToast('已撤銷該桌瑞士輪比分，可重新輸入。');
              await loadDetail();
            } catch (err) {
              handleAuthOrMutationError(err, '撤銷瑞士輪比分失敗');
              throw err;
            }
          }}
          onAdvanceSwissRound={async () => {
            try {
              const res = await api.advanceSwissRound(tournamentId, { force: false });
              setAuthPromptBanner(null);
              showToast(
                res.pairedNextRound
                  ? `已安全推進至瑞士輪第 ${res.currentSwissRound} 輪！`
                  : '本輪所有賽事已完成，可開啟淘汰賽換裝窗口。',
              );
              await loadDetail();
            } catch (err) {
              handleAuthOrMutationError(err, '推進下一輪失敗');
              throw err;
            }
          }}
          onRequestCorrection={(target) => setCorrectionTarget(target)}
          onOpenForfeit={(target) => setForfeitTarget(target)}
          onOpenEditScore={(target) => setEditScoreTarget(target)}
          onAdvanceToTopCut={async () => {
            // B7 Premature Top Cut Guard
            const swissIncomplete =
              !isTimedRanked &&
              (Boolean(detail.roundAdvanceGuard && !detail.roundAdvanceGuard.allowed) ||
                detail.tournament.currentSwissRound < detail.tournament.swissRounds);
            if (swissIncomplete) {
              const msg =
                detail.roundAdvanceGuard && !detail.roundAdvanceGuard.allowed
                  ? `尚有 ${detail.roundAdvanceGuard.pendingCount} 場本輪對局未完賽，請先完成所有預賽後再開啟淘汰賽。`
                  : `尚餘 ${Math.max(1, detail.tournament.swissRounds - detail.tournament.currentSwissRound)} 輪瑞士積分賽未完成，請先推進並完成全部瑞士輪。`;
              showToast(msg, 5000);
              return;
            }
            try {
              await api.advanceToTopCut(tournamentId);
              setAuthPromptBanner(null);
              showToast('已開啟淘汰賽第二階段換裝窗口！');
              await loadDetail();
            } catch (err) {
              handleAuthOrMutationError(err, '推進至淘汰賽失敗');
              throw err;
            }
          }}
          onLockTopCutDecks={async () => {
            try {
              await api.lockTopCutDecks(tournamentId);
              setAuthPromptBanner(null);
              showToast('已鎖定淘汰賽配置並生成對戰樹！');
              await loadDetail();
              setSubTab('bracket');
            } catch (err) {
              handleAuthOrMutationError(err, '鎖定淘汰賽配置失敗');
              throw err;
            }
          }}
        />
      )}

      {/* Sub-Tab: Players & Decks */}
      {detail && subTab === 'players' && (
        <PlayersDecksTab
          tournamentStatus={detail.tournament.status}
          players={detail.players}
          waitlist={detail.waitlist ?? []}
          deckRegistrations={deckRegistrations}
          deckVisibility={detail.tournament.deckVisibility}
          onEditDeckForPlayer={(playerId) => setDeckEditorPlayerId(playerId)}
          onToggleCheckIn={async (playerId) => {
            try {
              await api.checkInTournament(tournamentId, {
                action: 'TOGGLE_CHECK_IN',
                playerId,
              });
              setAuthPromptBanner(null);
              await loadDetail();
            } catch (err) {
              handleAuthOrMutationError(err, '切換簽到狀態失敗');
              throw err;
            }
          }}
          onBulkPasteRoster={async (rawText, autoCheckIn) => {
            try {
              const res = await api.bulkPasteRoster(tournamentId, { rawText, autoCheckIn });
              setAuthPromptBanner(null);
              await loadDetail();
              return {
                addedCount: res.addedPlayers.length,
                waitlistedCount: res.waitlistedPlayers.length,
                skippedDuplicatesCount: res.skippedDuplicates.length,
              };
            } catch (err) {
              handleAuthOrMutationError(err, '批量貼上名單失敗');
              throw err;
            }
          }}
          onDrawWaitlist={async (count) => {
            try {
              const res = await api.drawFromWaitlist(tournamentId, { count });
              setAuthPromptBanner(null);
              await loadDetail();
              return {
                drawnNames: res.drawn.map((p) => p.name),
                remaining: res.remainingWaitlistCount,
              };
            } catch (err) {
              handleAuthOrMutationError(err, '候補抽籤遞補失敗');
              throw err;
            }
          }}
          onDropOrRestorePlayer={async (playerId, opts) => {
            try {
              await api.dropOrRestorePlayer(tournamentId, playerId, opts);
              setAuthPromptBanner(null);
              await loadDetail();
            } catch (err) {
              handleAuthOrMutationError(err, '變更選手退賽狀態失敗');
              throw err;
            }
          }}
          onOpenProfile={(handle) => onNavigate(`/u/${handle}`)}
        />
      )}

      {/* Sub-Tab: Meta */}
      {detail && subTab === 'meta' && (
        <div className="bezel-card rounded-3xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[#F4F7FA]">
                {zh('本場賽事即時環境統計摘要', 'Live Tournament Metagame Summary')}
              </h3>
              <p className="text-xs text-[#8B97A8]">
                {zh(
                  `共 ${detail.metagame.all.totalMatches} 場比賽 · ${detail.metagame.all.totalBouts} 局終結數據`,
                  `${detail.metagame.all.totalMatches} matches · ${detail.metagame.all.totalBouts} bouts logged`,
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('/leaderboard')}
                className="rounded-full border border-white/14 bg-[#05070B] px-4 py-2 text-xs font-bold text-[#F4F7FA] hover:border-[#00D4FF]/60 hover:text-[#00D4FF]"
              >
                {zh('民間積分總榜', 'Community Leaderboard')}
              </button>
              <button
                type="button"
                onClick={() => onOpenFullMeta(tournamentId)}
                className="rounded-full bg-[#00D4FF] px-4 py-2 text-xs font-bold text-[#05070B]"
              >
                {zh('開啟完整環境分析與強度排位', 'Open Full Meta Analytics')}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {detail.metagame.all.combos.slice(0, 6).map((c) => (
              <div
                key={c.canonicalSignature}
                className="rounded-2xl border border-white/8 bg-[#05070B] p-4"
              >
                <div className="truncate text-xs font-bold text-[#F4F7FA]">
                  {formatSignatureDisplay(c.canonicalSignature, locale)}
                </div>
                <div className="mt-2 flex items-center justify-between font-mono-num text-[11px]">
                  <span className="text-[#00D4FF]">
                    {zh('信賴勝率下界：', 'Wilson LB: ')}{(c.wilsonLower95 * 100).toFixed(1)}%
                  </span>
                  <span className="text-[#10B981]">
                    {zh('勝率', 'WR')} {(c.winRate * 100).toFixed(0)}% ({c.boutWins}{zh('勝', 'W')}-{c.boutLosses}{zh('負', 'L')})
                  </span>
                </div>
                <div className="mt-1 font-mono-num text-[10px] text-[#8B97A8]">
                  {zh('淘汰賽轉換率：', 'Top Cut Conv: ')}{(c.topCutConversionRate * 100).toFixed(0)}% · {zh('使用份額', 'Share')}{' '}
                  {(c.usageShare * 100).toFixed(1)}%
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Public Collapsible Tournament Ops Audit Trail */}
      {detail && <OpsAuditTrailSection entries={detail.opsAuditLog} />}

      {/* 1-Handed Local-First Judge Scorer Drawer */}
      <JudgeScorerDrawer
        match={activeJudgeMatch}
        playerNames={playerNames}
        deckRegistrations={deckRegistrations}
        stadium={activeJudgeMatch ? stadiumByMatchId.get(activeJudgeMatch.matchId) : undefined}
        projection={
          activeJudgeMatch && outboxRef.current
            ? buildEffectiveMatchProjection(
                activeJudgeMatch.matchId,
                detail?.matchStates?.[activeJudgeMatch.matchId],
                mergedCommittedEvents,
                outboxRef.current.getCommands(),
              )
            : null
        }
        committedEvents={
          activeJudgeMatch
            ? mergedCommittedEvents.filter((ev) => ev.matchId === activeJudgeMatch.matchId)
            : []
        }
        pendingCommands={
          activeJudgeMatch && outboxRef.current
            ? outboxRef.current
                .getPendingCommands()
                .filter((c) => c.matchId === activeJudgeMatch.matchId)
            : []
        }
        serverMatchLedger={
          activeJudgeMatch ? detail?.matchStates?.[activeJudgeMatch.matchId] : undefined
        }
        targetPoints={topCutTargetPoints}
        offlineSimulated={offlineSimulated}
        canDirectEditScore={canDirectEditScore}
        onClose={() => setActiveJudgeMatchId(null)}
        onDispatchCommand={handleDispatchCommand}
        onForfeitMatch={handleForfeitMatch}
        onEditMatchScore={handleEditMatchScore}
      />

      {/* v9 Walkover / Forfeit (W.O.) Modal */}
      <ForfeitMatchModal
        target={forfeitTarget}
        onClose={() => setForfeitTarget(null)}
        onSubmit={handleForfeitMatch}
      />

      {/* v9 Direct Edit Any Round Score Modal (with 409 Cascade Reset Confirmation) */}
      <EditMatchScoreModal
        target={editScoreTarget}
        onClose={() => setEditScoreTarget(null)}
        onSubmit={handleEditMatchScore}
      />

      {/* v9 Swiss / Top Cut Rollback Confirmation Modal */}
      <RollbackConfirmModal
        kind={rollbackModal?.kind ?? null}
        details={rollbackModal?.details ?? null}
        busy={rollbackBusy}
        onCancel={() => setRollbackModal(null)}
        onConfirm={handleConfirmRollback}
      />

      {/* v9 Bracket Slot Swap Cascade Reset Confirmation Modal */}
      <CascadeResetConfirmModal
        open={Boolean(pendingSwapCascade)}
        details={pendingSwapCascade?.details ?? null}
        busy={swapBusy}
        onCancel={() => setPendingSwapCascade(null)}
        onConfirm={handleConfirmSwapCascade}
      />

      {/* Inline Pure-Text 3on3 Deck Editor Modal (Phase 1 or Phase 2 Top Cut Unlock) */}
      {detail && deckEditorPlayerId && (
        <TextDeckEditorModal
          open
          title={`${zh('3on3 配置單', '3on3 Deck')} · ${playerNames.get(deckEditorPlayerId) ?? deckEditorPlayerId}`}
          subtitle={detail.tournament.name}
          phaseBadge={
            detail.tournament.status === 'PHASE_2_UNLOCK_WINDOW'
              ? zh('Phase 2 · 淘汰賽換裝窗口', 'Phase 2 · Top Cut Deck Unlock')
              : zh('Phase 1 · 預賽配置', 'Phase 1 · Prelim Deck')
          }
          initialSlots={
            deckRegistrations[deckEditorPlayerId]?.phase2DraftSlots ??
            deckRegistrations[deckEditorPlayerId]?.phase2Snapshot?.slots ??
            deckRegistrations[deckEditorPlayerId]?.phase1Snapshot?.slots ??
            deckRegistrations[deckEditorPlayerId]?.draftSlots ??
            null
          }
          confirmLabel={
            detail.tournament.status === 'PHASE_2_UNLOCK_WINDOW'
              ? zh('提交 Phase 2 淘汰賽配置', 'Submit Phase 2 Top Cut Deck')
              : zh('儲存 Phase 1 3on3 配置', 'Save Phase 1 3on3 Deck')
          }
          onClose={() => setDeckEditorPlayerId(null)}
          onSave={async ({ slots }) => {
            try {
              const phase =
                detail.tournament.status === 'PHASE_2_UNLOCK_WINDOW' ? 'PHASE_2' : 'PHASE_1';
              await api.submitPlayerDeck(tournamentId, deckEditorPlayerId, {
                phase,
                deck: { slots },
              });
              setAuthPromptBanner(null);
              showToast(
                zh(
                  `已儲存 ${playerNames.get(deckEditorPlayerId) ?? deckEditorPlayerId} 的 ${phase === 'PHASE_2' ? 'Phase 2 淘汰賽' : 'Phase 1'} 3on3 配置！`,
                ),
              );
              await loadDetail();
            } catch (err) {
              handleAuthOrMutationError(err, zh('儲存 3on3 配置失敗', 'Failed to save 3on3 deck'));
              throw err;
            }
          }}
        />
      )}

      {/* Score Correction Request Modal */}
      <ScoreCorrectionModal
        target={correctionTarget}
        requestedByJudgeId={activeJudge.judgeId}
        requestedByName={activeJudge.displayName}
        onClose={() => setCorrectionTarget(null)}
        onSubmit={async (body) => {
          try {
            await api.createScoreCorrection(tournamentId, body);
            setAuthPromptBanner(null);
            showToast('已送出比分更正申請，等候主裁判審批並重算！');
            await loadDetail();
          } catch (err) {
            handleAuthOrMutationError(err, '送出比分更正申請失敗');
            throw err;
          }
        }}
      />

      {/* QR & Group Invite Poster Modal */}
      <QrPosterSheet
        open={showQrModal}
        posterInput={posterInput}
        tournamentId={tournamentId}
        onClose={() => setShowQrModal(false)}
        onOpenJoinPage={(code) => onNavigate(`/join/${code}`)}
      />

      {/* Championship / Battle Report Poster Modal */}
      <ResultPosterSheet
        open={showResultPosterModal}
        posterInput={resultPosterInput}
        tournamentId={tournamentId}
        onClose={() => setShowResultPosterModal(false)}
      />

      {/* Personal Tournament Honor / Entry Card Modal (4:5 & 9:16) */}
      {detail && historyPlayerId && (
        <PersonalCardSheet
          open={showPersonalCardModal}
          onClose={() => setShowPersonalCardModal(false)}
          mode={isPreStart ? 'TICKET' : 'RESULT'}
          bladerName={playerNames.get(historyPlayerId) ?? historyPlayerId}
          bladerHandle={playerById.get(historyPlayerId)?.handle}
          tournamentName={detail.tournament.name}
          placementLabel={
            activeHistoryRanking
              ? formatRankDisplayLabel(activeHistoryRanking.rankLabel, locale)
              : formatTournamentStatusZh(detail.tournament.status, locale)
          }
          recordLabel={`${activeHistorySummary.wins}W - ${activeHistorySummary.losses}L`}
          pointDiffLabel={`${activeHistorySummary.netPointDiff >= 0 ? '+' : ''}${activeHistorySummary.netPointDiff}`}
          deckLines={selectedHistoryDeckLines}
          shareUrl={personalCardShareUrl}
        />
      )}
    </div>
  );
}
