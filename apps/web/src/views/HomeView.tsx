import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  ArrowUpRight,
  Broadcast,
  CalendarCheck,
  Clock,
  Crown,
  Lightning,
  ListNumbers,
  MapPin,
  Pulse,
  QrCode,
  ShieldCheck,
  Sparkle,
  Storefront,
  Sword,
  Trophy,
  UsersThree,
  Wrench,
  X,
} from '@phosphor-icons/react';
import { api } from '../lib/api.ts';
import { useI18n, type AppLocale, type TranslationKey } from '../lib/i18n.tsx';
import {
  generateWhiteBackedQrDataUrl,
  type InvitePosterInput,
} from '../lib/posterGenerator.ts';
import {
  BEY_TYPE_LABELS,
  LINE_LABELS,
  formatSignatureDisplay,
  resolveSignatureToParts,
} from '../lib/partsHelpers.ts';
import type {
  CommunityLeaderboardEntry,
  GlobeEventPin,
  HonestEcosystemPulseResponse,
  MetaApiResponse,
  PulseActivityItem,
  SparringBeacon,
  StoreListing,
  TournamentDetailResponse,
  TournamentSummary,
} from '../lib/types.ts';
import { QrPosterSheet } from '../components/QrPosterSheet.tsx';
import {
  normalizeGlobeBeacons,
  type GlobeHubBeacon,
} from '../components/globe/globeBeacons.ts';

const ThreeSpaceGlobe = lazy(() => import('../components/globe/ThreeSpaceGlobe.tsx'));

interface HomeViewProps {
  onNavigate: (path: string) => void;
}

const REVEAL_TRANSITION = {
  duration: 0.72,
  ease: [0.32, 0.72, 0, 1] as const,
};

function formatLocalClock(timezone?: string, locale: AppLocale = 'zh-HK'): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone: timezone || 'Asia/Hong_Kong',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
  } catch {
    return '';
  }
}

function formatPulseTimestamp(
  iso: string,
  locale: AppLocale,
  t: (k: TranslationKey, vars?: Record<string, string | number>) => string,
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMin = Math.round((Date.now() - date.getTime()) / 60_000);
  if (diffMin >= 0 && diffMin < 1) return t('common.justNow');
  if (diffMin >= 1 && diffMin < 60) return t('common.minsAgo', { n: diffMin });
  if (diffMin >= 60 && diffMin < 1440) return t('common.hoursAgo', { n: Math.floor(diffMin / 60) });
  return new Intl.DateTimeFormat(locale, {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

function formatPulseTypeTag(
  type: PulseActivityItem['type'],
  t: (k: TranslationKey) => string,
): { label: string; className: string } {
  switch (type) {
    case 'TOURNAMENT_OPEN':
      return {
        label: t('home.tagOpen'),
        className: 'border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#38BDF8]',
      };
    case 'CLUB_ANNOUNCEMENT':
      return {
        label: t('home.tagClub'),
        className: 'border-[#F5B942]/40 bg-[#F5B942]/15 text-[#F5B942]',
      };
    case 'REFEREE_VERIFIED':
      return {
        label: t('home.tagReferee'),
        className: 'border-[#10B981]/40 bg-[#10B981]/15 text-[#10B981]',
      };
    default:
      return {
        label: t('home.tagCompleted'),
        className: 'border-[#FB7185]/40 bg-[#FB7185]/15 text-[#FB7185]',
      };
  }
}

const HOME_EXTRA_COPY: Record<
  AppLocale,
  {
    emptyArenaBadge: string;
    emptyArenaTitle: string;
    emptyArenaDesc: string;
    emptyArenaHostCta: string;
    emptyArenaEventsCta: string;
    emptyMetaTitle: string;
    emptyMetaDesc: string;
    emptyBladersTitle: string;
    emptyBladersDesc: string;
    emptyBladersCta: string;
    viewEventSquareBtn: string;
    tbdPlayer: string;
    playerA: string;
    playerB: string;
    upperMatch: string;
    lowerMatch: string;
    finalsMatch: string;
    earthAlt: string;
  }
> = {
  'zh-HK': {
    emptyArenaBadge: '全球賽季已就緒 · 歡迎開辦首場賽事',
    emptyArenaTitle: '立即開辦你的首場 Beyblade X 正式賽事',
    emptyArenaDesc:
      '支援 60 秒防踩坑開賽、單循環 / 瑞士輪 / 限時排位、8U+8L 分層復活甲淘汰樹與多裁判離線同步記分。',
    emptyArenaHostCta: '60 秒建立首場賽事',
    emptyArenaEventsCta: '瀏覽賽事廣場',
    emptyMetaTitle: '尚未有完賽統計數據',
    emptyMetaDesc: '完成首場賽事記分後，系統將自動計算 Wilson 95% 勝率下界與熱門 3on3 配置。',
    emptyBladersTitle: '尚無認證排行榜選手',
    emptyBladersDesc: '參賽完賽或於民間積分榜提交核驗成績後，頂尖陀螺手將顯示於此。',
    emptyBladersCta: '查看民間積分榜',
    viewEventSquareBtn: '瀏覽公開賽事廣場',
    tbdPlayer: '待定選手',
    playerA: '選手 A',
    playerB: '選手 B',
    upperMatch: '上位區對戰',
    lowerMatch: '下位區對戰',
    finalsMatch: '決賽區',
    earthAlt: 'Beyblade X 全球賽事地球軌道視角',
  },
  'zh-TW': {
    emptyArenaBadge: '全球賽季已就緒 · 歡迎開辦首場賽事',
    emptyArenaTitle: '立即開辦你的首場 Beyblade X 正式賽事',
    emptyArenaDesc:
      '支援 60 秒防踩坑開賽、單循環 / 瑞士輪 / 限時排位、8U+8L 分層復活甲淘汰樹與多裁判離線同步記分。',
    emptyArenaHostCta: '60 秒建立首場賽事',
    emptyArenaEventsCta: '瀏覽賽事廣場',
    emptyMetaTitle: '尚未有完賽統計資料',
    emptyMetaDesc: '完成首場賽事記分後，系統將自動計算 Wilson 95% 勝率下界與熱門 3on3 配置。',
    emptyBladersTitle: '尚無認證排行榜選手',
    emptyBladersDesc: '參賽完賽或於民間積分榜提交核驗成績後，頂尖陀螺手將顯示於此。',
    emptyBladersCta: '查看民間積分榜',
    viewEventSquareBtn: '瀏覽公開賽事廣場',
    tbdPlayer: '待定選手',
    playerA: '選手 A',
    playerB: '選手 B',
    upperMatch: '上位區對戰',
    lowerMatch: '下位區對戰',
    finalsMatch: '決賽區',
    earthAlt: 'Beyblade X 全球賽事地球軌道視角',
  },
  'zh-CN': {
    emptyArenaBadge: '全球赛季已就绪 · 欢迎举办首场赛事',
    emptyArenaTitle: '立即创建你的首场 Beyblade X 正式赛事',
    emptyArenaDesc:
      '支持 60 秒防踩坑开赛、单循环 / 瑞士轮 / 限时排位、8U+8L 分层复活甲淘汰树与多裁判离线同步计分。',
    emptyArenaHostCta: '60 秒创建首场赛事',
    emptyArenaEventsCta: '浏览赛事广场',
    emptyMetaTitle: '暂无完赛统计数据',
    emptyMetaDesc: '完成首场赛事计分后，系统将自动计算 Wilson 95% 胜率下界与热门 3on3 配置。',
    emptyBladersTitle: '暂无认证排行榜选手',
    emptyBladersDesc: '参赛完赛或在民间积分榜提交核验成绩后，顶尖陀螺手将显示于此。',
    emptyBladersCta: '查看民间积分榜',
    viewEventSquareBtn: '浏览公开赛事广场',
    tbdPlayer: '待定选手',
    playerA: '选手 A',
    playerB: '选手 B',
    upperMatch: '上位区对战',
    lowerMatch: '下位区对战',
    finalsMatch: '决赛区',
    earthAlt: 'Beyblade X 全球赛事地球轨道视角',
  },
  en: {
    emptyArenaBadge: 'ARENA READY · HOST THE FIRST EVENT',
    emptyArenaTitle: 'Launch Your First Beyblade X Tournament',
    emptyArenaDesc:
      '60-second anti-pitfall host wizard, Round Robin / Swiss / Timed Ranked pools, 8U+8L Split-Start DE brackets, and offline-first multi-judge scoring.',
    emptyArenaHostCta: 'Host First Tournament',
    emptyArenaEventsCta: 'Browse Event Square',
    emptyMetaTitle: 'No completed tournament telemetry yet',
    emptyMetaDesc: 'Once matches finish, live Wilson 95% win rates and top 3on3 combos appear here automatically.',
    emptyBladersTitle: 'No ranked bladers yet',
    emptyBladersDesc: 'Finish a tournament or submit a verified community result to climb the global board.',
    emptyBladersCta: 'Open Community Rankings',
    viewEventSquareBtn: 'Browse Event Square',
    tbdPlayer: 'TBD',
    playerA: 'Player A',
    playerB: 'Player B',
    upperMatch: 'Upper Match',
    lowerMatch: 'Lower Match',
    finalsMatch: 'Finals',
    earthAlt: 'Beyblade X Global Tournament Orbital Globe',
  },
  ja: {
    emptyArenaBadge: 'シーズン準備完了・最初の大会を開催しよう',
    emptyArenaTitle: '最初の Beyblade X 大会を開催する',
    emptyArenaDesc:
      '60秒ウィザードで総当たり・スイス・時間制ランク戦を作成。8U+8L復活甲トーナメントとオフライン対応マルチ審判採点に対応。',
    emptyArenaHostCta: '60秒で最初の大会を作成',
    emptyArenaEventsCta: '大会広場を見る',
    emptyMetaTitle: '集計済みの環境データはまだありません',
    emptyMetaDesc: '大会の試合結果が確定すると、Wilson 95%勝率と上位3on3構成が自動集計されます。',
    emptyBladersTitle: 'ランキング選手はまだいません',
    emptyBladersDesc: '大会に参加・完走するか戦績を投稿すると上位ブレーダーが表示されます。',
    emptyBladersCta: 'ランキングを見る',
    viewEventSquareBtn: '公開大会広場を見る',
    tbdPlayer: '未定',
    playerA: '選手 A',
    playerB: '選手 B',
    upperMatch: '上位戦',
    lowerMatch: '下位戦',
    finalsMatch: '決勝',
    earthAlt: 'Beyblade X グローバル大会アースビュー',
  },
  th: {
    emptyArenaBadge: 'พร้อมเปิดสนามแล้ว · จัดรายการแรกเลย',
    emptyArenaTitle: 'สร้างทัวร์นาเมนต์ Beyblade X รายการแรกของคุณ',
    emptyArenaDesc:
      'ระบบสร้างงานแข่ง 60 วินาที รองรับ Round Robin / Swiss / จัดอันดับจับเวลา สาย 8U+8L และนับคะแนนหลายกรรมการแบบออฟไลน์',
    emptyArenaHostCta: 'สร้างรายการแรกใน 60 วิ',
    emptyArenaEventsCta: 'ดูลานกิจกรรม',
    emptyMetaTitle: 'ยังไม่มีข้อมูลสถิติการแข่งขัน',
    emptyMetaDesc: 'เมื่อจบการแข่งขันแรก ระบบจะคำนวณอัตราชนะ Wilson 95% และเด็ค 3on3 ยอดนิยมให้อัตโนมัติ',
    emptyBladersTitle: 'ยังไม่มีผู้เล่นในตารางอันดับ',
    emptyBladersDesc: 'เข้าร่วมแข่งขันหรือส่งผลคะแนนเพื่อขึ้นสู่ตารางอันดับชุมชน',
    emptyBladersCta: 'เปิดตารางอันดับ',
    viewEventSquareBtn: 'ดูลานกิจกรรมสาธารณะ',
    tbdPlayer: 'รอคู่แข่ง',
    playerA: 'ผู้เล่น A',
    playerB: 'ผู้เล่น B',
    upperMatch: 'สายบน',
    lowerMatch: 'สายล่าง',
    finalsMatch: 'รอบชิง',
    earthAlt: 'ลูกโลกทัวร์นาเมนต์ Beyblade X ระดับโลก',
  },
};

function formatEntryStageLocalized(
  entryStage: string | undefined,
  swissRounds: number | undefined,
  locale: AppLocale,
): string {
  switch (entryStage) {
    case 'TIMED_RANKED_TO_TOPCUT':
      return locale === 'zh-CN'
        ? '限时排位赛'
        : locale === 'en'
          ? 'Timed Ranked'
          : locale === 'ja'
            ? '時間制ランク戦'
            : locale === 'th'
              ? 'จัดอันดับจับเวลา'
              : '限時排位賽';
    case 'DIRECT_ELIM':
      return locale === 'zh-CN'
        ? '直接淘汰赛'
        : locale === 'en'
          ? 'Direct Elim'
          : locale === 'ja'
            ? 'ダイレクト淘汰戦'
            : locale === 'th'
              ? 'แพ้คัดออกโดยตรง'
              : '直接淘汰賽';
    case 'ROUND_ROBIN':
      return locale === 'zh-CN'
        ? '单循环赛'
        : locale === 'en'
          ? 'Round Robin'
          : locale === 'ja'
            ? '総当たり戦'
            : locale === 'th'
              ? 'พบกันหมด'
              : '循環賽';
    default:
      if (swissRounds && swissRounds > 0) {
        if (locale === 'zh-CN') return `${swissRounds} 轮瑞士轮`;
        if (locale === 'en') return `${swissRounds}R Swiss`;
        if (locale === 'ja') return `スイス ${swissRounds}R`;
        if (locale === 'th') return `Swiss ${swissRounds} รอบ`;
        return `${swissRounds} 輪瑞士輪`;
      }
      return locale === 'zh-CN'
        ? '瑞士轮预赛'
        : locale === 'en'
          ? 'Swiss Prelims'
          : locale === 'ja'
            ? 'スイス予選'
            : locale === 'th'
              ? 'รอบคัดเลือก Swiss'
              : '瑞士輪預賽';
  }
}

function formatTopCutLocalized(summary: TournamentSummary | null | undefined, locale: AppLocale): string {
  const cfg = summary?.topCutConfig;
  if (!cfg) return locale === 'zh-CN' ? 'Top 8 淘汰赛' : locale === 'en' ? 'Top 8 Bracket' : 'Top 8 淘汰賽';
  const total = cfg.upperCount + cfg.lowerCount;
  if (total === 0) {
    if (locale === 'zh-CN') return '纯积分决名次（无淘汰树）';
    if (locale === 'en') return 'Pure Standings (No Top Cut)';
    if (locale === 'ja') return 'リーグ順位決定（決勝Tなし）';
    if (locale === 'th') return 'ตัดสินตามคะแนนล้วน';
    return '純積分決名次（無淘汰樹）';
  }
  if (cfg.format === 'SPLIT_START_DE') {
    if (locale === 'zh-CN') return `Top ${total} 分层复活甲 (${cfg.upperCount}U+${cfg.lowerCount}L)`;
    if (locale === 'en') return `Top ${total} Split-Start DE (${cfg.upperCount}U+${cfg.lowerCount}L)`;
    if (locale === 'ja') return `Top ${total} スプリットDE (${cfg.upperCount}U+${cfg.lowerCount}L)`;
    if (locale === 'th') return `Top ${total} Split-Start DE (${cfg.upperCount}U+${cfg.lowerCount}L)`;
    return `Top ${total} 分層復活甲 (${cfg.upperCount}U+${cfg.lowerCount}L)`;
  }
  if (cfg.format === 'AFL_FINAL_EIGHT') {
    if (locale === 'zh-CN') return 'Top 8 AFL 双败决赛制';
    if (locale === 'en') return 'Top 8 AFL Final Eight';
    if (locale === 'ja') return 'Top 8 AFL ファイナル8';
    if (locale === 'th') return 'Top 8 AFL Final Eight';
    return 'Top 8 AFL 雙敗決賽制';
  }
  if (cfg.format === 'DOUBLE_ELIM') {
    if (locale === 'zh-CN') return `Top ${total} 双败淘汰`;
    if (locale === 'en') return `Top ${total} Double Elim`;
    if (locale === 'ja') return `Top ${total} ダブルエリミ`;
    if (locale === 'th') return `Top ${total} Double Elim`;
    return `Top ${total} 雙敗淘汰`;
  }
  if (locale === 'zh-CN') return `Top ${total} 单败淘汰${cfg.includeThirdPlace ? ' + 季军赛' : ''}`;
  if (locale === 'en') return `Top ${total} Single Elim${cfg.includeThirdPlace ? ' + 3rd Place' : ''}`;
  if (locale === 'ja') return `Top ${total} シングルエリミ${cfg.includeThirdPlace ? ' + 3位決定戦' : ''}`;
  if (locale === 'th') return `Top ${total} Single Elim${cfg.includeThirdPlace ? ' + ชิงที่ 3' : ''}`;
  return `Top ${total} 單敗淘汰${cfg.includeThirdPlace ? ' + 季軍賽' : ''}`;
}

function formatStatusBadge(
  status: TournamentSummary['status'] | undefined,
  liveFallback: boolean | undefined,
  t: (k: TranslationKey) => string,
): {
  label: string;
  className: string;
  pulsing: boolean;
} {
  if (status === 'COMPLETED') {
    return {
      label: t('home.statusCompleted'),
      className: 'border-[#10B981]/40 bg-[#10B981]/14 text-[#10B981]',
      pulsing: false,
    };
  }
  if (status === 'REGISTRATION_OPEN' || status === 'CHECK_IN') {
    return {
      label: status === 'CHECK_IN' ? t('home.statusCheckIn') : t('home.statusOpen'),
      className: 'border-[#00D4FF]/40 bg-[#00D4FF]/14 text-[#00D4FF]',
      pulsing: true,
    };
  }
  if (status === 'TOPCUT' || status === 'SWISS' || status === 'PHASE_2_UNLOCK_WINDOW' || liveFallback) {
    return {
      label: t('home.statusLive'),
      className: 'border-[#FFB020]/45 bg-[#FFB020]/16 text-[#FFB020]',
      pulsing: true,
    };
  }
  return {
    label: t('home.statusRecent'),
    className: 'border-white/15 bg-white/8 text-[#A6B4C8]',
    pulsing: false,
  };
}

function shortChipLabel(beacon: GlobeHubBeacon, locale: AppLocale): string {
  const id = beacon.tournamentId ?? beacon.id;
  if (locale === 'zh-CN') {
    if (id === 'hk-mk-gp-35') return '香港旺角 35人';
    if (id === 'hk-kt-rr-6') return '观塘 6人单循环';
    if (id === 'hk-mk-ranked-live') return '旺角限时排位 LIVE';
    if (id === 'hk-ssp-afl-32') return '深水埗 AFL 32人';
    if (id === 'jp-akiba-16u8l') return '东京秋叶原 16人 8U+8L';
    if (id === 'tw-tpe-open-32') return '台北 32人公开赛';
    if (id === 'th-bkk-gp-64') return '曼谷 64人公开赛';
    if (id === 'cn-sz-open-32') return '深圳福田 32人';
    if (id === 'kr-seoul-gp-32') return '首尔弘大 32人';
    return `${beacon.city} · ${beacon.checkedInPlayers ?? 32}人`;
  }
  if (locale === 'en' || locale === 'ja' || locale === 'th') {
    return `${beacon.city} · ${beacon.checkedInPlayers ?? 32}P`;
  }
  if (id === 'hk-mk-gp-35') return '香港旺角 35人';
  if (id === 'hk-kt-rr-6') return '觀塘 6人單循環';
  if (id === 'hk-mk-ranked-live') return '旺角限時排位 LIVE';
  if (id === 'hk-ssp-afl-32') return '深水埗 AFL 32人';
  if (id === 'jp-akiba-16u8l') return '東京秋葉原 16人 8U+8L';
  if (id === 'tw-tpe-open-32') return '台北 32人公開賽';
  if (id === 'th-bkk-gp-64') return '曼谷 64人公開賽';
  if (id === 'cn-sz-open-32') return '深圳福田 32人';
  if (id === 'kr-seoul-gp-32') return '首爾弘大 32人';
  return `${beacon.city} · ${beacon.checkedInPlayers ?? 32}人`;
}

interface ClusterEventItem {
  tournamentId: string;
  label: string;
  shortLabel: string;
  status?: TournamentSummary['status'];
  joinCode?: string;
  playerCount?: number;
  beacon?: GlobeHubBeacon;
}

export function HomeView({ onNavigate }: HomeViewProps) {
  const { locale, t, formatNumber } = useI18n();
  const extraCopy = HOME_EXTRA_COPY[locale] ?? HOME_EXTRA_COPY['zh-HK'];
  const reduceMotion = useReducedMotion();
  const [globeReady, setGlobeReady] = useState(false);
  const [pins, setPins] = useState<GlobeEventPin[]>([]);
  const [tournaments, setTournaments] = useState<TournamentSummary[]>([]);
  const [tournamentsLoaded, setTournamentsLoaded] = useState(false);
  const [stores, setStores] = useState<StoreListing[]>([]);
  const [totalStoreCount, setTotalStoreCount] = useState<number>(630);
  const [sparring, setSparring] = useState<SparringBeacon[]>([]);
  const [meta, setMeta] = useState<MetaApiResponse | null>(null);
  const [metaLoaded, setMetaLoaded] = useState(false);
  const [topBladers, setTopBladers] = useState<CommunityLeaderboardEntry[]>([]);
  const [pulse, setPulse] = useState<HonestEcosystemPulseResponse | null>(null);
  const [sampleQr, setSampleQr] = useState<string>('');

  // Selected Globe Beacon & Live Tournament Detail Drawer state
  const [selectedBeacon, setSelectedBeacon] = useState<GlobeHubBeacon | null>(null);
  const [activeTournamentId, setActiveTournamentId] = useState<string | null>(null);
  const [liveDetail, setLiveDetail] = useState<TournamentDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [qrPosterInput, setQrPosterInput] = useState<InvitePosterInput | null>(null);
  const detailCacheRef = useRef<Map<string, TournamentDetailResponse>>(new Map());

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      api.getGlobeTournaments({ zoom: 2 }),
      api.listTournaments(),
      api.listStores({ limit: 12 }),
      api.listSparring(),
      api.getEcosystemPulse(),
      api.getLeaderboard(),
    ]).then(([gRes, tRes, sRes, spRes, pRes, lbRes]) => {
      if (!active) return;
      if (gRes.status === 'fulfilled') setPins(gRes.value.events);
      if (tRes.status === 'fulfilled') {
        const list = tRes.value.tournaments;
        setTournaments(list);
        setTournamentsLoaded(true);
        const firstId = list.find((item) => item.id === 'hk-mk-gp-35')?.id ?? list[0]?.id;
        if (firstId) {
          void api
            .getMeta({ tournamentId: firstId, segment: 'ALL' })
            .then((metaRes) => {
              if (active) setMeta(metaRes);
            })
            .catch(() => {
              // Ignore meta absence on newly created tournaments
            })
            .finally(() => {
              if (active) setMetaLoaded(true);
            });
        } else {
          setMetaLoaded(true);
        }
      } else {
        setTournamentsLoaded(true);
        setMetaLoaded(true);
      }
      if (sRes.status === 'fulfilled') {
        setStores(sRes.value.stores);
        setTotalStoreCount(sRes.value.total || sRes.value.stores.length);
      }
      if (spRes.status === 'fulfilled') setSparring(spRes.value.beacons);
      if (pRes.status === 'fulfilled') setPulse(pRes.value);
      if (lbRes.status === 'fulfilled') setTopBladers(lbRes.value.entries.slice(0, 3));
    });

    const pulseInterval = window.setInterval(() => {
      void api
        .getEcosystemPulse()
        .then((nextPulse) => {
          if (active) setPulse(nextPulse);
        })
        .catch(() => {
          // Keep last verified pulse snapshot
        });
    }, 30_000);

    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://bxarena.com';
    void generateWhiteBackedQrDataUrl(`${origin}/join/MK35-X9A2`, 220).then((url) => {
      if (active) setSampleQr(url);
    });

    return () => {
      active = false;
      window.clearInterval(pulseInterval);
    };
  }, []);

  const allBeacons = useMemo(() => normalizeGlobeBeacons(pins), [pins]);
  const liveBeacons = useMemo(
    () => allBeacons.filter((b) => b.live),
    [allBeacons],
  );

  // Co-Located Cluster Switcher: combines nearby globe pins (<=1.4°) & same-city tournaments
  const clusterEvents = useMemo<ClusterEventItem[]>(() => {
    if (!selectedBeacon) return [];
    const seen = new Set<string>();
    const items: ClusterEventItem[] = [];

    const pushItem = (item: ClusterEventItem) => {
      if (seen.has(item.tournamentId)) return;
      seen.add(item.tournamentId);
      items.push(item);
    };

    if (selectedBeacon.tournamentId) {
      const summary = tournaments.find((t) => t.id === selectedBeacon.tournamentId);
      pushItem({
        tournamentId: selectedBeacon.tournamentId,
        label: summary?.name ?? selectedBeacon.label,
        shortLabel: shortChipLabel(selectedBeacon, locale),
        status: summary?.status,
        joinCode: summary?.joinCode ?? selectedBeacon.joinCode,
        playerCount: summary?.playerCount ?? selectedBeacon.checkedInPlayers,
        beacon: selectedBeacon,
      });
    }

    // Co-located pins within 1.4° (e.g. Mong Kok + Sham Shui Po + Shenzhen in GBA!)
    for (const b of allBeacons) {
      if (!b.tournamentId) continue;
      if (Math.hypot(b.lat - selectedBeacon.lat, b.lng - selectedBeacon.lng) <= 1.4) {
        const summary = tournaments.find((t) => t.id === b.tournamentId);
        pushItem({
          tournamentId: b.tournamentId,
          label: summary?.name ?? b.label,
          shortLabel: shortChipLabel(b, locale),
          status: summary?.status,
          joinCode: summary?.joinCode ?? b.joinCode,
          playerCount: summary?.playerCount ?? b.checkedInPlayers,
          beacon: b,
        });
      }
    }

    // Also include seeded tournaments in the exact same city/cluster
    for (const t of tournaments) {
      if (Math.hypot(t.lat - selectedBeacon.lat, t.lng - selectedBeacon.lng) <= 0.65) {
        let short = `${t.name.slice(0, 12)} (${t.playerCount})`;
        if (t.id === 'hk-momo-s1-18') short = 'MOMO S1 (18)';
        else if (t.id === 'hk-ux10-ranked-19') short = 'UX10 (19)';
        else if (t.id === 'hk-mk-gp-35') short = locale === 'en' ? 'Mong Kok Open (35)' : locale === 'zh-CN' ? '旺角公开赛 (35)' : '旺角公開賽 (35)';
        else if (t.id === 'hk-kt-rr-6') short = locale === 'en' ? 'Kwun Tong 6P RR' : locale === 'zh-CN' ? '观塘 6人单循环' : '觀塘 6人單循環';
        else if (t.id === 'hk-mk-ranked-live') short = locale === 'en' ? 'Mong Kok Ranked LIVE' : locale === 'zh-CN' ? '旺角限时排位 LIVE' : '旺角限時排位 LIVE';
        else if (t.id === 'hk-ssp-afl-32') short = 'AFL (32)';
        pushItem({
          tournamentId: t.id,
          label: t.name,
          shortLabel: short,
          status: t.status,
          joinCode: t.joinCode,
          playerCount: t.playerCount,
        });
      }
    }

    return items;
  }, [selectedBeacon, allBeacons, tournaments, locale]);

  const handleSelectBeacon = (beacon: GlobeHubBeacon) => {
    setSelectedBeacon(beacon);
    if (beacon.tournamentId) {
      setActiveTournamentId(beacon.tournamentId);
    } else {
      // Find nearest tournament in same city if pin has no direct tournamentId
      const nearest = tournaments.find(
        (t) => Math.hypot(t.lat - beacon.lat, t.lng - beacon.lng) <= 1.2,
      );
      setActiveTournamentId(nearest?.id ?? null);
    }
  };

  // Live SWR fetch + AbortController + 15s live refresh for selected tournament
  useEffect(() => {
    if (!activeTournamentId) {
      setLiveDetail(null);
      setDetailLoading(false);
      return;
    }

    const cached = detailCacheRef.current.get(activeTournamentId);
    if (cached) {
      setLiveDetail(cached);
    }

    let disposed = false;
    let controller = new AbortController();

    const fetchDetail = async (silent = false) => {
      if (!silent && !detailCacheRef.current.has(activeTournamentId)) {
        setDetailLoading(true);
      }
      controller.abort();
      controller = new AbortController();
      try {
        const res = await api.getTournament(activeTournamentId, {
          signal: controller.signal,
        });
        if (disposed) return;
        detailCacheRef.current.set(activeTournamentId, res);
        setLiveDetail(res);
      } catch {
        // Ignore aborts / transient errors
      } finally {
        if (!disposed) setDetailLoading(false);
      }
    };

    void fetchDetail(false);
    const interval = window.setInterval(() => {
      void fetchDetail(true);
    }, 15_000);

    return () => {
      disposed = true;
      controller.abort();
      window.clearInterval(interval);
    };
  }, [activeTournamentId]);

  // Extract live stadium matches & scores for the drawer
  const liveStadiumCards = useMemo(() => {
    if (!liveDetail) return [];
    const playerById = new Map(liveDetail.players.map((p) => [p.playerId, p]));
    const cards: Array<{
      stadiumName: string;
      status: string;
      matchId: string;
      roundLabel: string;
      p1Name: string;
      p2Name: string;
      p1Score: number;
      p2Score: number;
      inProgress: boolean;
    }> = [];

    for (const st of liveDetail.stadiums) {
      if (!st.currentMatchId) continue;
      const ms = liveDetail.matchStates[st.currentMatchId];
      const bNode = liveDetail.topCutBracket?.matches[st.currentMatchId];
      const p1Id = ms?.p1Id ?? bNode?.p1Id ?? st.activePlayerIds[0] ?? null;
      const p2Id = ms?.p2Id ?? bNode?.p2Id ?? st.activePlayerIds[1] ?? null;
      const p1Name = (p1Id && playerById.get(p1Id)?.name) || extraCopy.tbdPlayer;
      const p2Name = (p2Id && playerById.get(p2Id)?.name) || extraCopy.tbdPlayer;
      cards.push({
        stadiumName: st.name,
        status: st.status,
        matchId: st.currentMatchId,
        roundLabel: ms?.roundLabel ?? bNode?.roundLabel ?? st.currentMatchId,
        p1Name,
        p2Name,
        p1Score: ms?.p1Score ?? 0,
        p2Score: ms?.p2Score ?? 0,
        inProgress: st.status === 'IN_PROGRESS',
      });
    }

    // Fallback: surface top active or in-progress bracket matches if stadiums are idle
    if (cards.length === 0 && liveDetail.topCutBracket) {
      const bracketNodes = Object.values(liveDetail.topCutBracket.matches).filter(
        (m) => (m.status === 'IN_PROGRESS' || m.status === 'READY') && m.p1Id && m.p2Id,
      );
      for (const m of bracketNodes.slice(0, 3)) {
        const ms = liveDetail.matchStates[m.matchId];
        cards.push({
          stadiumName: m.lane === 'UPPER' ? extraCopy.upperMatch : m.lane === 'LOWER' ? extraCopy.lowerMatch : extraCopy.finalsMatch,
          status: m.status,
          matchId: m.matchId,
          roundLabel: m.roundLabel,
          p1Name: playerById.get(m.p1Id!)?.name ?? extraCopy.playerA,
          p2Name: playerById.get(m.p2Id!)?.name ?? extraCopy.playerB,
          p1Score: ms?.p1Score ?? 0,
          p2Score: ms?.p2Score ?? 0,
          inProgress: m.status === 'IN_PROGRESS',
        });
      }
    }

    return cards;
  }, [liveDetail, extraCopy]);

  const podiumNames = useMemo(() => {
    if (!liveDetail || liveDetail.tournament.status !== 'COMPLETED') return null;
    const playerById = new Map(liveDetail.players.map((p) => [p.playerId, p.name]));
    const br = liveDetail.topCutBracket;
    if (!br) return null;
    return {
      champion: br.championId ? playerById.get(br.championId) ?? null : null,
      runnerUp: br.runnerUpId ? playerById.get(br.runnerUpId) ?? null : null,
      third: br.thirdPlaceId ? playerById.get(br.thirdPlaceId) ?? null : null,
    };
  }, [liveDetail]);

  const openQrForDrawer = () => {
    const t = liveDetail?.tournament;
    const code = t?.joinCode ?? selectedBeacon?.joinCode;
    if (!code) return;
    const origin =
      typeof window !== 'undefined' ? window.location.origin : 'https://bxarena.com';
    setQrPosterInput({
      tournamentName: t?.name ?? selectedBeacon?.label ?? 'Beyblade X 賽事',
      joinCode: code,
      joinUrl: `${origin}/join/${code}`,
      city: t?.city ?? selectedBeacon?.city ?? 'Hong Kong',
      venueAddress: t?.venueAddress ?? selectedBeacon?.venueAddress ?? null,
      startsAt: t?.startsAt ?? null,
      entryStageLabel: formatEntryStageLocalized(t?.entryStage, t?.swissRounds, locale),
      formatLabel: formatTopCutLocalized(t, locale),
      stadiumCount: t?.stadiumCount ?? selectedBeacon?.stadiumCount ?? 4,
      seatCap: t?.seatCap ?? t?.playerCount ?? selectedBeacon?.checkedInPlayers ?? 32,
      onSiteFeeNote: t?.onSiteFeeNote ?? null,
      checkInDeadline: t?.checkInDeadline ?? null,
      organizerName: t?.organizerName ?? null,
    });
  };

  const featuredMk = useMemo(
    () => tournaments.find((t) => t.id === 'hk-mk-gp-35') ?? tournaments[0] ?? null,
    [tournaments],
  );
  const featuredAkiba = useMemo(
    () => tournaments.find((t) => t.id === 'jp-akiba-16u8l') ?? null,
    [tournaments],
  );
  const featuredMomo = useMemo(
    () => tournaments.find((t) => t.id === 'hk-momo-s1-18') ?? null,
    [tournaments],
  );
  const featuredRoundRobin = useMemo(
    () =>
      tournaments.find((t) => t.id === 'hk-kt-rr-6') ??
      tournaments.find((t) => t.entryStage === 'ROUND_ROBIN') ??
      null,
    [tournaments],
  );
  const featuredTimedRanked = useMemo(
    () =>
      tournaments.find((t) => t.id === 'hk-mk-ranked-live') ??
      tournaments.find((t) => t.entryStage === 'TIMED_RANKED_TO_TOPCUT') ??
      null,
    [tournaments],
  );
  const featuredAfl = useMemo(
    () => tournaments.find((t) => t.id === 'hk-ssp-afl-32') ?? (tournaments.length > 1 ? tournaments[1] : null),
    [tournaments],
  );

  const showcaseStores = useMemo(() => {
    const preferred = stores.filter((s) => s.region === 'HK' || s.region === 'JP');
    return (preferred.length >= 3 ? preferred : stores).slice(0, 3);
  }, [stores]);

  const scrollToLive = () => {
    const el = document.getElementById('live-tournaments');
    if (el) el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    else onNavigate('/events');
  };

  const activeSummary = liveDetail?.tournament ?? null;
  const activeStatusBadge = formatStatusBadge(activeSummary?.status, selectedBeacon?.live, t);
  const activeJoinCode = activeSummary?.joinCode ?? selectedBeacon?.joinCode;
  const activeTimezone = activeSummary?.timezone ?? selectedBeacon?.timezone ?? 'Asia/Hong_Kong';

  return (
    <div className="space-y-0">
      {/* FULL-BLEED KINETIC ORBITAL COVER (min-h-[100dvh]) — Dark Prestige Anchor Island */}
      <section
        data-theme="dark"
        className="theme-dark-island relative flex min-h-[100dvh] w-full items-center overflow-hidden bg-[#05070B]"
      >
        {/* Instant LCP Static Orbital Earth Poster (crossfades smoothly when Three.js WebGL is ready) */}
        <img
          src="/textures/earth-poster.webp"
          alt={extraCopy.earthAlt}
          fetchPriority="high"
          className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-1000 ease-kinetic ${
            globeReady ? 'opacity-0' : 'opacity-100'
          }`}
        />

        {/* Lazy-loaded Interactive Space-Grade Three.js 3D Earth */}
        <div
          className={`absolute inset-0 transition-opacity duration-1000 ease-kinetic ${
            globeReady ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <Suspense fallback={null}>
            <ThreeSpaceGlobe
              pins={pins}
              selectedId={selectedBeacon?.id ?? null}
              drawerOpen={Boolean(selectedBeacon)}
              onSelectBeacon={handleSelectBeacon}
              onReady={() => setGlobeReady(true)}
            />
          </Suspense>
        </div>

        {/* Asymmetric editorial contrast scrim so left typography reads effortlessly without blocking Earth */}
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(95deg,rgba(5,7,11,0.92)_0%,rgba(5,7,11,0.72)_34%,rgba(5,7,11,0.08)_64%,rgba(5,7,11,0.18)_100%)]" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-[#05070B] via-[#05070B]/70 to-transparent" />

        {/* Hero Copy Stack: pointer-events-none wrapper KILLS the equatorial dead-zone! */}
        <div className="safe-hero-pt pointer-events-none relative z-10 mx-auto w-full max-w-[1400px] px-5 pb-28 sm:px-8">
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={REVEAL_TRANSITION}
            className="pointer-events-auto max-w-xl"
          >
            {/* Element 1: Eyebrow */}
            <div className="inline-flex items-center gap-2 rounded-full border border-[#38BDF8]/35 bg-[#0E1525]/88 px-3.5 py-1.5 text-[11px] font-semibold tracking-[0.12em] text-[#38BDF8]">
              <span className="h-2 w-2 rounded-full bg-[#F5B942] animate-pulse" />
              <span>
                {t('home.eyebrow', {
                  count: formatNumber(pulse?.activeTournamentsCount ?? liveBeacons.length),
                })}
              </span>
            </div>

            {/* Element 2: Headline (Thai-safe line-height prevents stacked vowel/tone clipping) */}
            <h1
              className={`font-display mt-5 text-4xl font-extrabold tracking-tight text-[#E6EDF3] sm:text-5xl lg:text-6xl ${
                locale === 'th' ? 'leading-[1.35]' : 'leading-[1.08]'
              }`}
            >
              {t('home.heroLine1')}
              <span className="mt-1 block text-[#38BDF8]">{t('home.heroLine2')}</span>
            </h1>

            {/* Element 3: Subtext */}
            <p className="mt-5 max-w-[44ch] text-base leading-relaxed text-[#A3B3C9]">
              {t('home.heroSub')}
            </p>

            {/* Element 4: Primary CTA + My Events Direct CTA + Host CTA */}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={scrollToLive}
                className="group inline-flex items-center gap-3.5 whitespace-nowrap rounded-full bg-[#38BDF8] py-2 pl-5 pr-2 text-sm font-bold text-[#09111F] shadow-[0_14px_38px_rgba(56,189,248,0.28)] transition-all duration-300 ease-kinetic hover:bg-[#7DD3FC] active:scale-[0.98]"
              >
                <span>{t('home.ctaExplore')}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#09111F]/14 transition-transform duration-300 ease-kinetic group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:scale-105">
                  <ArrowUpRight size={16} weight="bold" />
                </span>
              </button>

              <button
                type="button"
                data-testid="hero-my-events-cta"
                onClick={() => onNavigate('/events')}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[#38BDF8]/45 bg-[#162033]/85 px-5 py-3 text-sm font-bold text-[#E6EDF3] transition-all duration-300 ease-kinetic hover:border-[#38BDF8] hover:bg-[#1D2A40] hover:text-[#38BDF8] active:scale-[0.98]"
              >
                <CalendarCheck size={17} weight="fill" className="text-[#38BDF8]" />
                <span>{t('home.ctaMyEvents')}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('/host')}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/22 bg-[#0E1525]/80 px-5 py-3 text-sm font-bold text-[#E6EDF3] transition-all duration-300 ease-kinetic hover:border-[#38BDF8]/60 hover:bg-[#162033] hover:text-[#38BDF8] active:scale-[0.98]"
              >
                <span>{t('home.ctaHost')}</span>
                <ArrowRight size={15} weight="bold" />
              </button>
            </div>

            {/* Element 5: Honest Verified Ecosystem Pulse Strip + Timestamped Activity Ticker */}
            {pulse && (
              <div
                data-testid="honest-ecosystem-pulse"
                className="mt-7 space-y-2.5 rounded-3xl border border-white/12 bg-[#0E1525]/85 p-3.5 backdrop-blur-md"
              >
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-semibold text-[#A3B3C9]">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#10B981]">
                    <Pulse size={14} weight="bold" />
                    <span>{t('home.pulseLabel')}</span>
                  </span>
                  <span className="text-white/20">·</span>
                  <span className="font-mono-num text-[#E6EDF3]">
                    {t('home.pulseStores', { n: formatNumber(pulse.verifiedStoresCount) })}
                  </span>
                  <span className="text-white/20">·</span>
                  <span className="font-mono-num text-[#38BDF8]">
                    {t('home.pulseTournaments', { n: formatNumber(pulse.activeTournamentsCount) })}
                  </span>
                  <span className="text-white/20">·</span>
                  <span className="font-mono-num text-[#E6EDF3]">
                    {t('home.pulseClubs', { n: formatNumber(pulse.activeClubsCount) })}
                  </span>
                  <span className="text-white/20">·</span>
                  <span className="font-mono-num text-[#F5B942]">
                    {t('home.pulseReferees', { n: formatNumber(pulse.certifiedRefereesCount) })}
                  </span>
                  <span className="text-white/20">·</span>
                  <span className="font-mono-num text-[#E6EDF3]">
                    {t('home.pulseMatches', { n: formatNumber(pulse.totalRecordedMatchesCount) })}
                  </span>
                  {pulse.showLiveHeadcount && (
                    <>
                      <span className="text-white/20">·</span>
                      <span className="inline-flex items-center gap-1 font-mono-num font-bold text-[#10B981]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#10B981] animate-pulse" />
                        {t('home.pulseOnline', { n: formatNumber(pulse.liveConcurrentSessions) })}
                      </span>
                    </>
                  )}
                </div>

                {pulse.recentActivities.length > 0 && (
                  <div className="flex gap-2 overflow-x-auto pt-0.5 no-scrollbar">
                    {pulse.recentActivities.slice(0, 4).map((item) => {
                      const tag = formatPulseTypeTag(item.type, t);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onNavigate(item.linkPath)}
                          className="group flex min-w-[220px] max-w-[270px] shrink-0 flex-col justify-between rounded-2xl border border-white/10 bg-[#162033]/85 px-3 py-2 text-left transition hover:border-[#38BDF8]/55 hover:bg-[#1D2A40]"
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span
                              className={`rounded-full border px-2 py-0.5 font-bold ${tag.className}`}
                            >
                              {tag.label}
                            </span>
                            <span className="font-mono-num text-[#8FA1B9]">
                              {formatPulseTimestamp(item.timestampIso, locale, t)}
                            </span>
                          </div>
                          <div className="mt-1.5 truncate text-xs font-bold text-[#E6EDF3] group-hover:text-[#38BDF8]">
                            {item.title}
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-[#A3B3C9]">
                            {item.detail}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </div>

        {/* Bottom-Right Compact LIVE Quick-Jump Rail */}
        {!selectedBeacon && liveBeacons.length > 0 && (
          <div className="pointer-events-auto absolute bottom-5 left-4 right-4 z-20 lg:left-auto lg:right-6 lg:max-w-[760px]">
            <div className="nav-island-glass rounded-3xl px-3.5 py-2.5">
              <div className="mb-2 flex items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#FFB020]">
                  <Broadcast size={14} weight="bold" className="animate-pulse" />
                  <span>{t('home.liveRailTitle')}</span>
                </div>
                <span className="font-mono-num text-[11px] text-[#8B97A8]">
                  {t('home.liveRailCount', { n: formatNumber(liveBeacons.length) })}
                </span>
              </div>
              <div className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                {liveBeacons.map((beacon) => (
                  <button
                    key={beacon.id}
                    type="button"
                    onClick={() => handleSelectBeacon(beacon)}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/12 bg-[#0B0F17]/90 px-3 py-1.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/60 hover:bg-[#00D4FF]/14 hover:text-[#00D4FF]"
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-[#FFB020]" />
                    <span>{shortChipLabel(beacon, locale)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Rich Live Tournament Detail Slide-Over Drawer (Fetches GET /api/tournaments/:id live!) */}
        {selectedBeacon && (
          <motion.aside
            initial={reduceMotion ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.32, ease: [0.32, 0.72, 0, 1] }}
            aria-label={t('home.drawerAria')}
            className="pointer-events-auto fixed bottom-[calc(var(--safe-bottom)+4.75rem)] left-3 right-3 z-30 max-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-9rem)] overflow-y-auto lg:absolute lg:top-[calc(var(--safe-top)+78px)] lg:bottom-6 lg:left-auto lg:right-5 lg:max-h-none lg:w-[396px]"
          >
            <div className="nav-island-glass flex h-full flex-col justify-between rounded-3xl p-4 sm:p-5">
              <div className="space-y-4">
                {/* Drawer Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${activeStatusBadge.className}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full bg-current ${
                            activeStatusBadge.pulsing ? 'animate-pulse' : ''
                          }`}
                        />
                        <span>{activeStatusBadge.label}</span>
                      </span>
                      <span className="font-mono-num text-[11px] text-[#8B97A8]">
                        {activeSummary?.city ?? selectedBeacon.city} ·{' '}
                        {t('home.drawerLocalTime', {
                          time: formatLocalClock(activeTimezone, locale),
                        })}
                      </span>
                    </div>
                    <h3 className="font-display mt-2 text-lg font-extrabold leading-snug text-[#F4F7FA]">
                      {activeSummary?.name ?? selectedBeacon.label}
                    </h3>
                    {(activeSummary?.venueAddress ?? selectedBeacon.venueAddress) && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-[#A6B4C8]">
                        <MapPin size={13} className="shrink-0 text-[#00D4FF]" />
                        <span className="truncate">
                          {activeSummary?.venueAddress ?? selectedBeacon.venueAddress}
                        </span>
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBeacon(null);
                      setActiveTournamentId(null);
                    }}
                    aria-label={t('home.drawerCloseAria')}
                    className="shrink-0 rounded-full border border-white/12 bg-[#05070B]/70 p-2 text-[#A6B4C8] transition hover:border-white/30 hover:text-white"
                  >
                    <X size={15} weight="bold" />
                  </button>
                </div>

                {/* Co-Located Cluster Switcher */}
                {clusterEvents.length > 1 && (
                  <div className="rounded-2xl border border-white/10 bg-[#05070B]/75 p-2.5">
                    <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[#8B97A8]">
                      <span>{t('home.drawerClusterTitle', { n: clusterEvents.length })}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {clusterEvents.map((ev) => {
                        const isActive = ev.tournamentId === activeTournamentId;
                        return (
                          <button
                            key={ev.tournamentId}
                            type="button"
                            onClick={() => {
                              setActiveTournamentId(ev.tournamentId);
                              if (ev.beacon) setSelectedBeacon(ev.beacon);
                            }}
                            className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                              isActive
                                ? 'bg-[#00D4FF] text-[#05070B]'
                                : 'border border-white/10 bg-[#111722] text-[#CBD5E1] hover:border-[#00D4FF]/50 hover:text-[#00D4FF]'
                            }`}
                          >
                            {ev.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Key Telemetry Strip */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-2xl border border-white/8 bg-[#05070B]/80 px-3 py-2.5">
                    <div className="text-[10px] text-[#6E7E94]">{t('home.drawerPlayers')}</div>
                    <div className="font-mono-num mt-0.5 text-sm font-bold text-[#F4F7FA]">
                      {activeSummary?.playerCount ?? selectedBeacon.checkedInPlayers ?? 32}
                      {activeSummary?.seatCap ? `/${activeSummary.seatCap}` : ` ${t('common.playersUnit')}`}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/8 bg-[#05070B]/80 px-3 py-2.5">
                    <div className="text-[10px] text-[#6E7E94]">{t('home.drawerStadiums')}</div>
                    <div className="font-mono-num mt-0.5 text-sm font-bold text-[#00D4FF]">
                      {activeSummary?.stadiumCount ?? selectedBeacon.stadiumCount ?? 4} {t('common.stadiumsUnit')}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/8 bg-[#05070B]/80 px-3 py-2.5">
                    <div className="text-[10px] text-[#6E7E94]">{t('home.drawerJoinCode')}</div>
                    <div className="font-mono-num mt-0.5 truncate text-xs font-bold text-[#FFB020]">
                      {activeJoinCode ?? t('home.drawerWalkIn')}
                    </div>
                  </div>
                </div>

                {/* Format & Shield Pill */}
                {activeSummary && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#00D4FF]/28 bg-[#00D4FF]/10 px-2.5 py-1 font-semibold text-[#00D4FF]">
                      <ShieldCheck size={13} weight="bold" />
                      <span>
                        {formatEntryStageLocalized(activeSummary.entryStage, activeSummary.swissRounds, locale)} →{' '}
                        {formatTopCutLocalized(activeSummary, locale)}
                      </span>
                    </span>
                  </div>
                )}

                {/* Live Stadium Matches & Scores OR Completed Podium */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[#F4F7FA]">
                      {podiumNames ? (
                        <>
                          <Crown size={14} weight="fill" className="text-[#FFB020]" />
                          <span>{t('home.drawerPodiumTitle')}</span>
                        </>
                      ) : (
                        <>
                          <Sword size={14} weight="bold" className="text-[#FFB020]" />
                          <span>{t('home.drawerLiveScoresTitle')}</span>
                        </>
                      )}
                    </span>
                    {detailLoading && (
                      <span className="text-[11px] text-[#00D4FF]">{t('home.drawerSyncing')}</span>
                    )}
                  </div>

                  {detailLoading && !liveDetail ? (
                    <div className="space-y-2">
                      <div className="h-14 animate-pulse rounded-2xl bg-white/6" />
                      <div className="h-14 animate-pulse rounded-2xl bg-white/6" />
                    </div>
                  ) : podiumNames ? (
                    <div className="grid grid-cols-3 gap-2">
                      <div className="rounded-2xl border border-[#FFB020]/40 bg-[#FFB020]/10 p-2.5 text-center">
                        <div className="text-[10px] font-bold text-[#FFB020]">{t('home.drawerChamp')}</div>
                        <div className="mt-1 truncate text-xs font-extrabold text-[#F4F7FA]">
                          {podiumNames.champion ?? '-'}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-[#00D4FF]/35 bg-[#00D4FF]/10 p-2.5 text-center">
                        <div className="text-[10px] font-bold text-[#00D4FF]">{t('home.drawerRunnerUp')}</div>
                        <div className="mt-1 truncate text-xs font-extrabold text-[#F4F7FA]">
                          {podiumNames.runnerUp ?? '-'}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-[#10B981]/35 bg-[#10B981]/10 p-2.5 text-center">
                        <div className="text-[10px] font-bold text-[#10B981]">{t('home.drawerThird')}</div>
                        <div className="mt-1 truncate text-xs font-extrabold text-[#F4F7FA]">
                          {podiumNames.third ?? '-'}
                        </div>
                      </div>
                    </div>
                  ) : liveStadiumCards.length > 0 ? (
                    <div className="space-y-2">
                      {liveStadiumCards.slice(0, 4).map((card) => (
                        <div
                          key={`${card.stadiumName}-${card.matchId}`}
                          className="rounded-2xl border border-white/10 bg-[#05070B]/85 px-3 py-2.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            <span className="font-mono-num font-bold text-[#00D4FF]">
                              {card.stadiumName} · {card.matchId}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 font-bold ${
                                card.inProgress
                                  ? 'bg-[#FFB020]/18 text-[#FFB020]'
                                  : 'bg-white/8 text-[#A6B4C8]'
                              }`}
                            >
                              {card.inProgress
                                ? t('home.statusPlaying')
                                : card.status === 'CALLED'
                                  ? t('home.statusCalled')
                                  : card.roundLabel}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                            <span className="min-w-0 flex-1 truncate font-bold text-[#F4F7FA]">
                              {card.p1Name}
                            </span>
                            <span className="font-mono-num shrink-0 rounded-lg bg-[#111722] px-2 py-0.5 text-xs font-extrabold text-[#00D4FF]">
                              {card.p1Score} - {card.p2Score}
                            </span>
                            <span className="min-w-0 flex-1 truncate text-right font-bold text-[#F4F7FA]">
                              {card.p2Name}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-white/8 bg-[#05070B]/70 px-3.5 py-3 text-xs text-[#8B97A8]">
                      {t('home.drawerNoLiveCards')}
                    </div>
                  )}
                </div>
              </div>

              {/* Drawer Action Footer */}
              <div className="mt-4 space-y-2 border-t border-white/8 pt-3.5">
                {activeTournamentId ? (
                  <button
                    type="button"
                    onClick={() => onNavigate(`/tournaments/${activeTournamentId}`)}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#00D4FF] px-4 py-2.5 text-xs font-extrabold text-[#05070B] shadow-[0_8px_24px_rgba(0,212,255,0.28)] transition hover:bg-[#3CE0FF] active:scale-[0.98]"
                  >
                    <span>
                      {activeSummary?.entryStage === 'ROUND_ROBIN'
                        ? t('home.drawerEnterRoundRobin')
                        : activeSummary?.entryStage === 'TIMED_RANKED_TO_TOPCUT'
                          ? t('home.drawerEnterRanked')
                          : t('home.drawerEnterLive')}
                    </span>
                    <ArrowUpRight size={15} weight="bold" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('/stores')}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#00D4FF] px-4 py-2.5 text-xs font-extrabold text-[#05070B] transition hover:bg-[#3CE0FF]"
                  >
                    <span>{t('home.drawerViewStores')}</span>
                    <ArrowRight size={15} weight="bold" />
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  {activeJoinCode && (
                    <button
                      type="button"
                      onClick={openQrForDrawer}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/55 hover:text-[#00D4FF]"
                    >
                      <QrCode size={14} weight="bold" />
                      <span>{t('home.drawerViewQr')}</span>
                    </button>
                  )}
                  {activeJoinCode ? (
                    <button
                      type="button"
                      onClick={() => onNavigate(`/join/${activeJoinCode}`)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/55 hover:text-[#00D4FF]"
                    >
                      <span>{t('home.drawerJoinNow')}</span>
                      <ArrowRight size={13} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onNavigate('/host')}
                      className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-full border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/55 hover:text-[#00D4FF]"
                    >
                      <span>{t('home.drawerHostSimilar')}</span>
                      <ArrowRight size={13} />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </motion.aside>
        )}
      </section>

      {/* SECTION A: Live Global Tournaments & Verified HK/JP/TW 630+ Shops Asymmetric Bento */}
      <section id="live-tournaments" className="mx-auto max-w-[1400px] px-4 py-24 sm:px-8">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={REVEAL_TRANSITION}
        >
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-bold tracking-tight text-[#F4F7FA] sm:text-4xl">
              {t('home.secATitle')}
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#A6B4C8]">
              {t('home.secASub', { count: formatNumber(totalStoreCount) })}
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Primary Featured Tournament Cell (Honest Zero-State when 0 live tournaments exist) */}
            <div className="bezel-outer lg:col-span-7 flex flex-col">
              {featuredMk ? (
                <div className="bezel-inner flex flex-1 flex-col justify-between p-6 sm:p-8">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFB020]/40 bg-[#FFB020]/14 px-3 py-1 text-xs font-bold text-[#FFB020]">
                        <Broadcast size={14} weight="bold" />
                        <span>{t('home.secAFeaturedBadge')}</span>
                      </span>
                      {featuredMk.joinCode && (
                        <span className="font-mono-num text-xs font-semibold text-[#A6B4C8]">
                          {t('home.secAJoinCode', { code: featuredMk.joinCode })}
                        </span>
                      )}
                    </div>

                    <h3 className="font-display mt-5 text-2xl font-bold text-[#F4F7FA] sm:text-3xl">
                      {featuredMk.name}
                    </h3>
                    <p className="mt-2.5 max-w-[46ch] text-sm leading-relaxed text-[#A6B4C8]">
                      {t('home.secADesc')}
                    </p>

                    <div className="mt-6 grid grid-cols-3 gap-3">
                      <div className="rounded-2xl border border-white/8 bg-[#05070B]/80 p-3.5">
                        <div className="text-[11px] text-[#6E7E94]">{t('home.secAScale')}</div>
                        <div className="font-mono-num mt-1 text-xl font-bold text-[#F4F7FA]">
                          {featuredMk.playerCount} {t('common.playersUnit')}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-white/8 bg-[#05070B]/80 p-3.5">
                        <div className="text-[11px] text-[#6E7E94]">{t('home.secAStadiums')}</div>
                        <div className="font-mono-num mt-1 text-xl font-bold text-[#00D4FF]">
                          {featuredMk.stadiumCount} {t('common.stadiumsUnit')}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-white/8 bg-[#05070B]/80 p-3.5">
                        <div className="text-[11px] text-[#6E7E94]">{t('home.secACutFormat')}</div>
                        <div className="mt-1 text-sm font-bold text-[#FFB020]">
                          {formatTopCutLocalized(featuredMk, locale)}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-7 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onNavigate(`/tournaments/${featuredMk.id}`)}
                      className="group inline-flex items-center gap-3 whitespace-nowrap rounded-full bg-[#00D4FF] py-2 pl-5 pr-2 text-sm font-bold text-[#05070B] transition-all duration-300 ease-kinetic hover:bg-[#3CE0FF] active:scale-[0.98]"
                    >
                      <span>{t('home.drawerEnterLive')}</span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#05070B]/14 transition-transform group-hover:translate-x-0.5">
                        <ArrowUpRight size={16} weight="bold" />
                      </span>
                    </button>

                    {featuredAkiba && (
                      <button
                        type="button"
                        onClick={() => onNavigate(`/tournaments/${featuredAkiba.id}`)}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#FFB020]/35 bg-[#FFB020]/10 px-4 py-2.5 text-xs font-bold text-[#FFB020] transition hover:bg-[#FFB020]/20"
                      >
                        <span>{t('home.secAAkiba')}</span>
                        <ArrowRight size={14} />
                      </button>
                    )}

                    {featuredMomo && (
                      <button
                        type="button"
                        onClick={() => onNavigate(`/tournaments/${featuredMomo.id}`)}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-[#0B0F17] px-4 py-2.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                      >
                        <span>{t('home.secAMomo')}</span>
                        <ArrowRight size={14} />
                      </button>
                    )}

                    {featuredAfl && featuredAfl.id !== featuredMk.id && (
                      <button
                        type="button"
                        onClick={() => onNavigate(`/tournaments/${featuredAfl.id}`)}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-[#0B0F17] px-4 py-2.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                      >
                        <span>{t('home.secAAfl')}</span>
                        <ArrowRight size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="bezel-inner flex flex-1 flex-col justify-between p-6 sm:p-8">
                  <div>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00D4FF]/40 bg-[#00D4FF]/12 px-3 py-1 text-xs font-bold text-[#00D4FF]">
                      <Sparkle size={14} weight="fill" />
                      <span>{extraCopy.emptyArenaBadge}</span>
                    </span>
                    <h3 className="font-display mt-5 text-2xl font-bold text-[#F4F7FA] sm:text-3xl">
                      {extraCopy.emptyArenaTitle}
                    </h3>
                    <p className="mt-2.5 max-w-[48ch] text-sm leading-relaxed text-[#A6B4C8]">
                      {extraCopy.emptyArenaDesc}
                    </p>
                  </div>

                  <div className="mt-7 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigate('/host')}
                      className="group inline-flex items-center gap-3 whitespace-nowrap rounded-full bg-[#00D4FF] py-2 pl-5 pr-2 text-sm font-bold text-[#05070B] transition-all duration-300 ease-kinetic hover:bg-[#3CE0FF] active:scale-[0.98]"
                    >
                      <span>{extraCopy.emptyArenaHostCta}</span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#05070B]/14 transition-transform group-hover:translate-x-0.5">
                        <ArrowUpRight size={16} weight="bold" />
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/events')}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-[#0B0F17] px-4 py-2.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                    >
                      <span>{extraCopy.emptyArenaEventsCta}</span>
                      <ArrowRight size={14} />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Right Column: Verified Shops + Open Stadium Live Sparring */}
            <div className="flex flex-col gap-6 lg:col-span-5">
              <div className="bezel-outer flex-1">
                <div className="bezel-inner flex h-full flex-col justify-between p-6">
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-sm font-bold text-[#F4F7FA]">
                        <Storefront size={18} weight="bold" className="text-[#00D4FF]" />
                        <span>{t('home.secAStoresTitle')}</span>
                      </div>
                      <span className="font-mono-num text-xs font-bold text-[#00D4FF]">
                        {t('home.secAStoresCount', { n: formatNumber(totalStoreCount) })}
                      </span>
                    </div>

                    <div className="mt-4 space-y-2.5">
                      {showcaseStores.map((shop) => (
                        <button
                          key={shop.storeId}
                          type="button"
                          onClick={() => onNavigate('/stores')}
                          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/8 bg-[#0B0F17] px-4 py-3 text-left transition hover:border-[#00D4FF]/45 hover:bg-[#151D2B]"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-[#F4F7FA]">
                              {shop.name}
                            </div>
                            <div className="mt-0.5 truncate text-xs text-[#8B97A8]">
                              {shop.city} · {shop.district} · {shop.stadiumCount} {t('common.stadiumsUnit')}
                            </div>
                          </div>
                          <ArrowUpRight size={16} className="shrink-0 text-[#00D4FF]" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onNavigate('/stores')}
                    className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full border border-white/14 bg-[#0B0F17] px-4 py-2.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                  >
                    <span>{t('home.secAExploreStores', { n: formatNumber(totalStoreCount) })}</span>
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>

              <div className="bezel-outer">
                <div className="bezel-inner flex items-center justify-between gap-4 p-5">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-bold text-[#10B981]">
                      <UsersThree size={16} weight="bold" />
                      <span>{t('home.secASparringTag')}</span>
                    </div>
                    <div className="mt-1 text-base font-bold text-[#F4F7FA]">
                      {t('home.secASparringTitle', { n: sparring.length })}
                    </div>
                    <p className="mt-0.5 text-xs text-[#8B97A8]">
                      {t('home.secASparringSub')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('/stores')}
                    className="shrink-0 rounded-full border border-[#00D4FF]/40 bg-[#00D4FF]/12 px-4 py-2 text-xs font-bold text-[#00D4FF] transition hover:bg-[#00D4FF]/22"
                  >
                    {t('home.secASparringBtn')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* SECTION B: BeyMatch Pro Live Ops Showcase */}
      <section className="mx-auto max-w-[1400px] px-4 py-24 sm:px-8 border-t border-white/6">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={REVEAL_TRANSITION}
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-xl">
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#F4F7FA] sm:text-4xl">
                {t('home.secBTitle')}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[#A6B4C8]">
                {t('home.secBSub')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('/leaderboard')}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[#FFB020]/40 bg-[#FFB020]/12 px-5 py-2.5 text-xs font-bold text-[#FFB020] transition hover:bg-[#FFB020]/22"
              >
                <Trophy size={14} weight="fill" />
                <span>{t('home.secBLeaderboardBtn')}</span>
                <ArrowRight size={14} />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/tools')}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[#00D4FF]/40 bg-[#00D4FF]/14 px-5 py-2.5 text-xs font-bold text-[#00D4FF] transition hover:bg-[#00D4FF]/24"
              >
                <Wrench size={14} weight="bold" />
                <span>{t('home.secBToolsBtn')}</span>
              </button>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() =>
                onNavigate(
                  featuredRoundRobin ? `/tournaments/${featuredRoundRobin.id}` : '/host?mode=wizard',
                )
              }
              className="group rounded-3xl border border-white/10 bg-[#0B0F17] p-5 text-left transition-all duration-300 ease-kinetic hover:border-[#00D4FF]/55 hover:-translate-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/12 px-2.5 py-0.5 font-mono-num text-[10px] font-bold text-[#00D4FF]">
                  ROUND ROBIN
                </span>
                <ListNumbers size={18} className="text-[#00D4FF]" />
              </div>
              <div className="mt-4 font-display text-lg font-bold text-[#F4F7FA]">
                {t('home.secBCard1Title')}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#8B97A8]">
                {t('home.secBCard1Desc')}
              </p>
              <div className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#00D4FF]">
                <span>{t('home.secBCard1Cta')}</span>
                <ArrowUpRight size={14} />
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                onNavigate(
                  featuredTimedRanked ? `/tournaments/${featuredTimedRanked.id}` : '/host?mode=wizard',
                )
              }
              className="group rounded-3xl border border-white/10 bg-[#0B0F17] p-5 text-left transition-all duration-300 ease-kinetic hover:border-[#FFB020]/55 hover:-translate-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-full border border-[#FFB020]/40 bg-[#FFB020]/14 px-2.5 py-0.5 font-mono-num text-[10px] font-bold text-[#FFB020]">
                  LIVE QUEUE
                </span>
                <Lightning size={18} weight="fill" className="text-[#FFB020]" />
              </div>
              <div className="mt-4 font-display text-lg font-bold text-[#F4F7FA]">
                {t('home.secBCard2Title')}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#8B97A8]">
                {t('home.secBCard2Desc')}
              </p>
              <div className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#FFB020]">
                <span>{t('home.secBCard2Cta')}</span>
                <ArrowUpRight size={14} />
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/leaderboard')}
              className="group rounded-3xl border border-white/10 bg-[#0B0F17] p-5 text-left transition-all duration-300 ease-kinetic hover:border-[#10B981]/55 hover:-translate-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-full border border-[#10B981]/40 bg-[#10B981]/14 px-2.5 py-0.5 font-mono-num text-[10px] font-bold text-[#10B981]">
                  VERIFIED RANK
                </span>
                <Trophy size={18} weight="fill" className="text-[#10B981]" />
              </div>
              <div className="mt-4 font-display text-lg font-bold text-[#F4F7FA]">
                {t('home.secBCard3Title')}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#8B97A8]">
                {t('home.secBCard3Desc')}
              </p>
              <div className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#10B981]">
                <span>{t('home.secBCard3Cta')}</span>
                <ArrowUpRight size={14} />
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('/tools')}
              className="group rounded-3xl border border-white/10 bg-[#0B0F17] p-5 text-left transition-all duration-300 ease-kinetic hover:border-[#00D4FF]/55 hover:-translate-y-1"
            >
              <div className="flex items-center justify-between">
                <span className="rounded-full border border-white/15 bg-white/8 px-2.5 py-0.5 font-mono-num text-[10px] font-bold text-[#CBD5E1]">
                  OFFLINE READY
                </span>
                <Wrench size={18} weight="bold" className="text-[#CBD5E1]" />
              </div>
              <div className="mt-4 font-display text-lg font-bold text-[#F4F7FA]">
                {t('home.secBCard4Title')}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[#8B97A8]">
                {t('home.secBCard4Desc')}
              </p>
              <div className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#CBD5E1] group-hover:text-[#00D4FF]">
                <span>{t('home.secBCard4Cta')}</span>
                <ArrowUpRight size={14} />
              </div>
            </button>
          </div>
        </motion.div>
      </section>

      {/* SECTION C: 60-Second Wizard & White-Backed QR Group Poster Spotlight */}
      <section className="mx-auto max-w-[1400px] px-4 py-24 sm:px-8 border-t border-white/6">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={REVEAL_TRANSITION}
          className="bezel-outer"
        >
          <div className="bezel-inner grid grid-cols-1 items-center gap-10 p-7 sm:p-10 lg:grid-cols-12 lg:p-12">
            <div className="lg:col-span-7">
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#F4F7FA] sm:text-4xl">
                {t('home.secCTitle')}
              </h2>
              <p className="mt-4 max-w-[54ch] text-base leading-relaxed text-[#A6B4C8]">
                {t('home.secCSub')}
              </p>

              <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-white/8 bg-[#05070B]/80 p-4">
                  <Clock size={18} className="text-[#00D4FF]" />
                  <div className="font-mono-num mt-2 text-lg font-bold text-[#F4F7FA]">
                    175 - 233 {t('common.minsUnit')}
                  </div>
                  <div className="mt-0.5 text-xs text-[#8B97A8]">{t('home.secCMetric1Sub')}</div>
                </div>
                <div className="rounded-2xl border border-white/8 bg-[#05070B]/80 p-4">
                  <Sparkle size={18} className="text-[#FFB020]" />
                  <div className="font-mono-num mt-2 text-lg font-bold text-[#F4F7FA]">
                    {t('home.secCMetric2Title')}
                  </div>
                  <div className="mt-0.5 text-xs text-[#8B97A8]">{t('home.secCMetric2Sub')}</div>
                </div>
                <div className="rounded-2xl border border-white/8 bg-[#05070B]/80 p-4">
                  <QrCode size={18} className="text-[#10B981]" />
                  <div className="font-mono-num mt-2 text-lg font-bold text-[#F4F7FA]">
                    1080×1350 PNG
                  </div>
                  <div className="mt-0.5 text-xs text-[#8B97A8]">{t('home.secCMetric3Sub')}</div>
                </div>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => onNavigate('/host')}
                  className="group inline-flex items-center gap-3 whitespace-nowrap rounded-full bg-[#00D4FF] py-2 pl-6 pr-2 text-sm font-bold text-[#05070B] transition-all duration-300 ease-kinetic hover:bg-[#3CE0FF] active:scale-[0.98]"
                >
                  <span>{t('home.secCWizardBtn')}</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#05070B]/14 transition-transform group-hover:translate-x-0.5">
                    <ArrowUpRight size={16} weight="bold" />
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onNavigate(featuredMk?.joinCode ? `/join/${featuredMk.joinCode}` : '/events')
                  }
                  className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/15 bg-[#0B0F17] px-5 py-3 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/55 hover:text-[#00D4FF]"
                >
                  <span>{featuredMk?.joinCode ? t('home.secCJoinDemoBtn') : extraCopy.viewEventSquareBtn}</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </div>

            {/* Real White-Backed QR Card Preview */}
            <div className="lg:col-span-5 flex justify-center">
              <div className="w-full max-w-[300px] rounded-3xl border border-white/12 bg-[#05070B] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.65)]">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#F4F7FA]">{t('nav.footerMkOpen')}</span>
                  <span className="font-mono-num text-[#10B981]">4 {t('common.stadiumsUnit')}</span>
                </div>
                <div className="mt-4 flex flex-col items-center rounded-2xl bg-white p-4">
                  {sampleQr ? (
                    <img
                      src={sampleQr}
                      alt="MK35-X9A2 QR"
                      className="h-44 w-44"
                    />
                  ) : (
                    <div className="h-44 w-44 animate-pulse rounded-lg bg-slate-200" />
                  )}
                  <div className="mt-2 font-mono-num text-lg font-bold tracking-wider text-[#05070B]">
                    MK35-X9A2
                  </div>
                </div>
                <div className="mt-3 text-center text-[11px] text-[#8B97A8]">
                  {t('home.secCQrCaption')}
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* SECTION D: Meta Pulse & Community Entry */}
      <section className="mx-auto max-w-[1400px] px-4 py-24 sm:px-8 border-t border-white/6">
        <motion.div
          initial={reduceMotion ? false : { opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={REVEAL_TRANSITION}
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-xl">
              <h2 className="font-display text-3xl font-bold tracking-tight text-[#F4F7FA] sm:text-4xl">
                {t('home.secDTitle')}
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[#A6B4C8]">
                {t('home.secDSub')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('/leaderboard')}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-[#FFB020]/35 bg-[#FFB020]/10 px-5 py-2.5 text-xs font-bold text-[#FFB020] transition hover:bg-[#FFB020]/20"
              >
                <span>{t('home.secDRanksBtn')}</span>
                <ArrowRight size={14} />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/meta')}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/15 bg-[#0B0F17] px-5 py-2.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/55 hover:text-[#00D4FF]"
              >
                <span>{t('home.secDMetaBtn')}</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Top 3 Live Combos (Pure-Text Typographic Precision) */}
            <div className="bezel-outer lg:col-span-7">
              <div className="bezel-inner p-6">
                <h3 className="text-sm font-bold text-[#F4F7FA]">{t('home.secDTopCombos')}</h3>
                <div className="mt-4 space-y-3">
                  {(meta?.all.combos ?? []).slice(0, 3).map((combo, idx) => {
                    const parts = resolveSignatureToParts(combo.canonicalSignature);
                    const lead = parts[0];
                    const typeInfo = lead ? BEY_TYPE_LABELS[lead.beyType] : null;
                    const lineInfo = lead ? LINE_LABELS[lead.line] : null;
                    return (
                      <div
                        key={combo.canonicalSignature}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/8 bg-[#0B0F17] px-4 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="font-mono-num w-6 text-sm font-bold text-[#00D4FF]">
                            #{idx + 1}
                          </span>
                          {typeInfo && (
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: typeInfo.color }}
                            />
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-sm font-bold text-[#F4F7FA]">
                                {formatSignatureDisplay(combo.canonicalSignature, locale)}
                              </span>
                              {lineInfo && (
                                <span
                                  className={`shrink-0 rounded border px-1.5 py-0.5 font-mono-num text-[10px] font-bold ${lineInfo.badgeClass}`}
                                >
                                  {lineInfo.short}
                                </span>
                              )}
                            </div>
                            <div className="font-mono-num text-xs text-[#8B97A8]">
                              {combo.boutWins}W - {combo.boutLosses}L ·{' '}
                              {t('home.secDConversion', {
                                pct: (combo.topCutConversionRate * 100).toFixed(0),
                              })}
                            </div>
                          </div>
                        </div>
                        <div className="text-right font-mono-num">
                          <div className="text-base font-bold text-[#00D4FF]">
                            {(combo.wilsonLower95 * 100).toFixed(1)}%
                          </div>
                          <div className="text-[11px] text-[#6E7E94]">{t('home.secDWilsonWinRate')}</div>
                        </div>
                      </div>
                    );
                  })}
                  {!metaLoaded && !meta && (
                    <div className="space-y-2.5">
                      {[1, 2, 3].map((n) => (
                        <div key={n} className="h-16 animate-pulse rounded-2xl bg-white/5" />
                      ))}
                    </div>
                  )}
                  {metaLoaded && (!meta || (meta.all.combos ?? []).length === 0) && (
                    <div className="rounded-2xl border border-white/8 bg-[#0B0F17] p-6 text-center space-y-2">
                      <div className="text-sm font-bold text-[#F4F7FA]">{extraCopy.emptyMetaTitle}</div>
                      <p className="text-xs text-[#8B97A8]">{extraCopy.emptyMetaDesc}</p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Featured Bladers & Direct Profile Links */}
            <div className="bezel-outer lg:col-span-5">
              <div className="bezel-inner flex h-full flex-col justify-between p-6">
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-[#F4F7FA]">
                    <Trophy size={18} weight="bold" className="text-[#FFB020]" />
                    <span>{t('home.secDTopBladers')}</span>
                  </div>
                  <div className="mt-4 space-y-2.5">
                    {topBladers.length > 0 ? (
                      topBladers.map((blader) => (
                        <button
                          key={blader.handle}
                          type="button"
                          onClick={() => onNavigate(`/u/${blader.handle}`)}
                          className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/8 bg-[#0B0F17] px-4 py-3 text-left transition hover:border-[#00D4FF]/45 hover:bg-[#151D2B]"
                        >
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-[#F4F7FA]">
                              {blader.playerName}
                            </div>
                            <div className="mt-0.5 flex items-center gap-2 text-xs text-[#8B97A8]">
                              <span className="font-mono-num text-[#00D4FF]">@{blader.handle}</span>
                              <span>·</span>
                              <span className="font-mono-num">
                                #{blader.rank} · {blader.totalPoints} pts
                              </span>
                            </div>
                          </div>
                          <ArrowUpRight size={16} className="shrink-0 text-[#A6B4C8]" />
                        </button>
                      ))
                    ) : tournamentsLoaded ? (
                      <div className="rounded-2xl border border-white/8 bg-[#0B0F17] p-5 text-center space-y-2">
                        <div className="text-sm font-bold text-[#F4F7FA]">
                          {extraCopy.emptyBladersTitle}
                        </div>
                        <p className="text-xs text-[#8B97A8]">{extraCopy.emptyBladersDesc}</p>
                        <button
                          type="button"
                          onClick={() => onNavigate('/leaderboard')}
                          className="mt-1 inline-flex items-center gap-1 rounded-full border border-[#FFB020]/40 bg-[#FFB020]/12 px-3.5 py-1.5 text-xs font-bold text-[#FFB020]"
                        >
                          <span>{extraCopy.emptyBladersCta}</span>
                          <ArrowRight size={12} />
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {[1, 2, 3].map((n) => (
                          <div key={n} className="h-14 animate-pulse rounded-2xl bg-white/5" />
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => onNavigate('/meta')}
                    className="rounded-full border border-white/14 bg-[#0B0F17] px-4 py-2.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                  >
                    {t('home.secDTierListBtn')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('/me')}
                    className="rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-4 py-2.5 text-xs font-bold text-[#00D4FF] transition hover:bg-[#00D4FF]/20"
                  >
                    {t('home.secDGarageBtn')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Registration QR Poster Sheet opened directly from the Globe Live Tournament Drawer */}
      <QrPosterSheet
        open={Boolean(qrPosterInput)}
        posterInput={qrPosterInput}
        tournamentId={activeTournamentId ?? undefined}
        onClose={() => setQrPosterInput(null)}
        onOpenTournamentControl={(tid) => onNavigate(`/tournaments/${tid}`)}
        onOpenJoinPage={(code) => onNavigate(`/join/${code}`)}
      />
    </div>
  );
}
