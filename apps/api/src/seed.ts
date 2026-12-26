import {
  advanceBracketMatch,
  computeSwissStandings,
  computeTimedRankedStandings,
  createBracket,
  createDeckRegistration,
  createDefaultGlicko2Rating,
  createStadiumPool,
  dispatchNextMatches,
  getActiveDeckSnapshotForPhase,
  getReadyBracketMatches,
  lockPhase1Decks,
  lockPhase2Decks,
  openPhase2UnlockWindow,
  pairSwissRound,
  reduceMatchEvents,
  resolvePhaseTargetScore,
  startStadiumMatch,
  submitDraftDeck,
  submitPhase2Deck,
  updateGlicko2Ratings,
  type BeyComboInput,
  type CommunityEventTier,
  type Deck3on3Input,
  type DeckSlotIndex,
  type FinishType,
  type Glicko2MatchOutcome,
  type Glicko2Rating,
  type JudgeAssignment,
  type MatchEvent as DomainMatchEvent,
  type MatchLedgerConfig,
  type MatchSide,
  type PlayerDeckRegistration,
  type SwissMatchResult,
  type TopCutConfig,
} from '@beyblade-x/domain';
import {
  createOrganizerProfile,
  DEFAULT_HEARTBEAT_TTL_MS,
  recordCompletedEventForTrustLadder,
  verifyOfficialShopForTrustLadder,
  type MatchEvent as SyncMatchEvent,
  type OrganizerTrustTier,
  type TournamentPinStatus,
  type VenueFeatureTag,
} from '@beyblade-x-arena/sync-protocol';
import type {
  ArenaStoreSnapshot,
  DiscussionPost,
  GlobalTournamentPin,
  GlobeRegionCode,
  MatchLedgerRecord,
  OrganizerRecord,
  SwissRoundRecord,
  TimedRankedConfigRecord,
  TimedRankedMatchRecord,
  TournamentPlayer,
  TournamentRecord,
} from './types.js';
import { build520OpenDataStores } from './stores-dataset.js';
import {
  build6ActiveSparringBeacons,
  buildSeedUsers,
} from './v2-seed.js';
import {
  buildBangkok64Bladers,
  CN_SZ_BLADERS_32,
  JP_AKIBA_BLADERS_32,
  KR_SEOUL_BLADERS_32,
  MOMO_S1_BLADERS_18,
  TW_TAIPEI_BLADERS_32,
  UX10_RANKED_BLADERS_19,
} from './v3-rosters.js';
import {
  buildDefaultJudges,
  buildSeedCommunityLeaderboard,
  buildSeedLiveTimedRankedTournament,
  buildSeedRoundRobinTournament,
} from './v4-seed.js';
import {
  buildSeedUpcomingHkEvent,
  buildV5SeedClubs,
  buildV5SeedReferees,
  buildV5SeedUsers,
} from './v5-seed.js';

export const DECK_ARCHETYPES: ReadonlyArray<{
  id: string;
  name: string;
  slots: [BeyComboInput, BeyComboInput, BeyComboInput];
}> = [
  {
    id: 'arch-ux20-shark-emperor',
    name: '榮耀戰神 E + 烈鯊鱗甲 + 帝皇轟烈 CX',
    slots: [
      { partIds: ['ux20-glory-valkyrie', 'bit-e'], label: 'UX-20 榮耀戰神 E' },
      { partIds: ['ux14-shark-scale', 'ratchet-7-60', 'bit-lr'], label: '烈鯊鱗甲 7-60LR' },
      {
        partIds: ['cx-chip-emperor', 'cx-main-blast', 'cx-assist-wheel', 'ratchet-9-70', 'bit-h'],
        label: '帝皇轟烈 W 9-70H',
      },
    ],
  },
  {
    id: 'arch-ux20w-rod-phoenix',
    name: '榮耀戰神 W + 巫師幻杖 + 鳳凰之翼',
    slots: [
      { partIds: ['ux20-glory-valkyrie', 'bit-w'], label: 'UX-20 榮耀戰神 W' },
      { partIds: ['ux03-wizard-rod', 'ratchet-1-60', 'bit-h'], label: '巫師幻杖 1-60H' },
      { partIds: ['bx23-phoenix-wing', 'ratchet-3-60', 'bit-r'], label: '鳳凰之翼 3-60R' },
    ],
  },
  {
    id: 'arch-cx13-wolf-griffon',
    name: 'CX-13 Bahamut Blitz 6格 + 白銀魔狼 + 彈丸獅鷲',
    slots: [
      {
        partIds: [
          'cx-chip-bahamut',
          'cx13-metal-blitz',
          'cx13-over-break',
          'cx-assist-knuckle',
          'ratchet-1-60',
          'bit-lr',
        ],
        label: 'CX-13 Bahamut Blitz 1-60LR',
      },
      { partIds: ['ux08-silver-wolf', 'ratchet-9-60', 'bit-fb'], label: '白銀魔狼 9-60FB' },
      { partIds: ['ux19-bullet-griffon', 'bit-r'], label: 'UX-19 彈丸獅鷲 R' },
    ],
  },
  {
    id: 'arch-cx20-shark-nether',
    name: 'CX-20 Phoenix Force 6格 + 烈鯊鱗甲 + 煉獄下界',
    slots: [
      {
        partIds: [
          'cx-chip-phoenix',
          'cx20-metal-force',
          'cx20-over-wing',
          'cx-assist-wall',
          'ratchet-9-60',
          'bit-fb',
        ],
        label: 'CX-20 Phoenix Force 9-60FB',
      },
      { partIds: ['ux14-shark-scale', 'ratchet-7-60', 'bit-lr'], label: '烈鯊鱗甲 7-60LR' },
      { partIds: ['ux21-hells-nether', 'bit-h'], label: 'UX-21 煉獄下界 H' },
    ],
  },
  {
    id: 'arch-clock-pegasus-emperor',
    name: '時鐘幻影簡易棘輪 + 疾風天馬 + 帝皇轟烈 CX',
    slots: [
      { partIds: ['ux16-clock-mirage', 'ratchet-4-55', 'bit-b'], label: '時鐘幻影 4-55B' },
      { partIds: ['ux00-aero-pegasus', 'ratchet-1-60', 'bit-lf'], label: '疾風天馬 1-60LF' },
      {
        partIds: ['cx-chip-emperor', 'cx-main-blast', 'cx-assist-wheel', 'ratchet-9-70', 'bit-h'],
        label: '帝皇轟烈 W 9-70H',
      },
    ],
  },
  {
    id: 'arch-ux20blue-tr-cx18',
    name: '榮耀戰神藍塗裝 + 鳳凰 Tr 2格 + CX-18 Brachio Whip',
    slots: [
      { partIds: ['ux00-glory-valkyrie-blue', 'bit-e'], label: 'UX-00 榮耀戰神藍塗裝 E' },
      { partIds: ['bx23-phoenix-wing', 'bit-tr'], label: '鳳凰之翼 Tr' },
      {
        partIds: [
          'cx-chip-brachio',
          'cx18-metal-whip',
          'cx18-over-over',
          'cx-assist-heavy',
          'ratchet-0-70',
          'bit-w',
        ],
        label: 'CX-18 Brachio Whip 0-70W',
      },
    ],
  },
  {
    id: 'arch-rodop-dragoon-strike',
    name: '巫師幻杖 Op + 鈷藍神龍 + 蒼龍猛擊',
    slots: [
      { partIds: ['ux03-wizard-rod', 'bit-op'], label: '巫師幻杖 Op' },
      { partIds: ['bx34-cobalt-dragoon', 'ratchet-5-60', 'bit-e'], label: '鈷藍神龍 5-60E' },
      { partIds: ['bx49-dran-strike', 'ratchet-3-60', 'bit-z'], label: '蒼龍猛擊 3-60Z' },
    ],
  },
  {
    id: 'arch-lucifer-valkyriecx-buster',
    name: '幻影路西法 UN + 戰神勇猛 CX + 蒼龍爆破',
    slots: [
      { partIds: ['ux22-vanish-lucifer', 'bit-un'], label: 'UX-22 幻影路西法 UN' },
      {
        partIds: ['cx-chip-valkyrie', 'cx-main-brave', 'cx-assist-slash', 'ratchet-3-60', 'bit-r'],
        label: '戰神勇猛 S 3-60R',
      },
      { partIds: ['ux01-dran-buster', 'ratchet-1-60', 'bit-lf'], label: '蒼龍爆破 1-60LF' },
    ],
  },
  {
    id: 'arch-cx13f-ux20w-rod960b',
    name: 'CX-13 Bahamut Blitz 1-60F + 榮耀戰神 W + 巫師幻杖 9-60B',
    slots: [
      {
        partIds: [
          'cx-chip-bahamut',
          'cx13-metal-blitz',
          'cx13-over-break',
          'cx-assist-knuckle',
          'ratchet-1-60',
          'bit-f',
        ],
        label: 'CX-13 Bahamut Blitz 1-60F',
      },
      { partIds: ['ux20-glory-valkyrie', 'bit-w'], label: 'UX-20 榮耀戰神 W' },
      { partIds: ['ux03-wizard-rod', 'ratchet-9-60', 'bit-b'], label: '巫師幻杖 9-60B' },
    ],
  },
  {
    id: 'arch-impact-emperor-wolfm65',
    name: '衝擊龍王 + 帝皇轟烈 CX + 白銀魔狼 M-65FB',
    slots: [
      { partIds: ['ux11-impact-drake', 'ratchet-1-60', 'bit-i'], label: '衝擊龍王 1-60I' },
      {
        partIds: ['cx-chip-emperor', 'cx-main-blast', 'cx-assist-wheel', 'ratchet-9-70', 'bit-h'],
        label: '帝皇轟烈 W 9-70H',
      },
      { partIds: ['ux08-silver-wolf', 'ratchet-m-65', 'bit-fb'], label: '白銀魔狼 M-65FB' },
    ],
  },
];

const PHASE_2_COUNTER_DECKS: ReadonlyArray<[BeyComboInput, BeyComboInput, BeyComboInput]> = [
  // Swap #1: Heavy Top Cut Attack + CX-13 Bahamut Blitz + UX-20 W + Phoenix Wing
  [
    {
      partIds: [
        'cx-chip-bahamut',
        'cx13-metal-blitz',
        'cx13-over-break',
        'cx-assist-knuckle',
        'ratchet-1-60',
        'bit-lr',
      ],
      label: 'CX-13 Bahamut Blitz 1-60LR (Top Cut Tech)',
    },
    { partIds: ['ux20-glory-valkyrie', 'bit-w'], label: 'UX-20 榮耀戰神 W' },
    { partIds: ['bx23-phoenix-wing', 'ratchet-3-60', 'bit-r'], label: '鳳凰之翼 3-60R' },
  ],
  // Swap #2: CX-20 Phoenix Force + Shark Scale + UX-20 Glory Valkyrie E
  [
    {
      partIds: [
        'cx-chip-phoenix',
        'cx20-metal-force',
        'cx20-over-wing',
        'cx-assist-wall',
        'ratchet-9-60',
        'bit-fb',
      ],
      label: 'CX-20 Phoenix Force 9-60FB (Top Cut Tech)',
    },
    { partIds: ['ux14-shark-scale', 'ratchet-7-60', 'bit-lr'], label: '烈鯊鱗甲 7-60LR' },
    { partIds: ['ux20-glory-valkyrie', 'bit-e'], label: 'UX-20 榮耀戰神 E' },
  ],
  // Swap #3: Clock Mirage 4-55B + CX-13 Bahamut Blitz + Emperor Blast
  [
    { partIds: ['ux16-clock-mirage', 'ratchet-4-55', 'bit-b'], label: '時鐘幻影 4-55B (Top Cut Tech)' },
    {
      partIds: [
        'cx-chip-bahamut',
        'cx13-metal-blitz',
        'cx13-over-break',
        'cx-assist-knuckle',
        'ratchet-1-60',
        'bit-f',
      ],
      label: 'CX-13 Bahamut Blitz 1-60F',
    },
    {
      partIds: ['cx-chip-emperor', 'cx-main-blast', 'cx-assist-wheel', 'ratchet-9-70', 'bit-h'],
      label: '帝皇轟烈 W 9-70H',
    },
  ],
];

const HK_BLADERS_35: ReadonlyArray<{ name: string; handle: string }> = [
  { name: '阿軒 Hin', handle: 'MK_HinX' },
  { name: '家樂 Lok', handle: 'Kowloon_Shark' },
  { name: '東京阿莫 Tomo', handle: 'tokyomo_jp' },
  { name: '嘉豪 Ho', handle: 'Shatin_CXLab' },
  { name: '俊傑 Kit', handle: 'CWB_Xtreme' },
  { name: '浩然 Yin', handle: 'SSP_Emperor' },
  { name: '澤銘 Ming', handle: 'TuenMun_Burst' },
  { name: '柏翹 Kiu', handle: 'TST_AeroSpin' },
  { name: '承謙 Him', handle: 'YuenLong_Rod' },
  { name: '卓楠 Nam', handle: 'nam_mk' },
  { name: '梓軒 Cyrus', handle: 'MongKok_Blitz' },
  { name: '宇軒 Bosco', handle: 'PrinceEd_Wolf' },
  { name: '逸朗 Ivan', handle: 'TsuenWan_Dragoon' },
  { name: '天佑 Yau', handle: 'WanChai_Phoenix' },
  { name: '思翰 Hon', handle: 'TaiPo_Clock' },
  { name: '啟賢 YinK', handle: 'Fanling_Hexa' },
  { name: '家駿 Chun', handle: 'MaOnShan_UX' },
  { name: '瑋鋒 Fung', handle: 'HungHom_Over' },
  { name: '朗熙 Hei', handle: 'TseungKwanO_X' },
  { name: '沛霖 Lam', handle: 'Kennedy_Force' },
  { name: '靖宇 Yu', handle: 'NorthPoint_Rush' },
  { name: '晉熙anson', handle: 'ChaiWan_Nether' },
  { name: '曉嵐 LamH', handle: 'lamh_hk' },
  { name: '穎彤 Wing', handle: 'Jordan_Brachio' },
  { name: '凱晴 Ching', handle: 'Olympic_Spin' },
  { name: '樂瑤 Yiu', handle: 'Whampoa_Wedge' },
  { name: '思齊 Chai', handle: 'DiamondHill_CX' },
  { name: '建邦 Pong', handle: 'WongTaiSin_Bit' },
  { name: '耀祖 Jo', handle: 'ShamTseng_Launch' },
  { name: '文傑 Jacky', handle: 'TungChung_Impact' },
  { name: '嘉明 Kelvin', handle: 'SaiKung_Strike' },
  { name: '志誠 Sing', handle: 'KwaiFong_Turbo' },
  { name: '浩賢 Ryan', handle: 'Lohas_Operate' },
  { name: '展鴻 Hung', handle: 'Aberdeen_Metal' },
  { name: '銘恩 Yan', handle: 'SheungWan_XRail' },
];

const HK_SSP_BLADERS_32: ReadonlyArray<{ name: string; handle: string }> = [
  { name: '深水埗阿康', handle: 'SSP_Hong' },
  { name: '高登陀螺王', handle: 'Golden_BeyKing' },
  { name: '鴨寮街改裝師', handle: 'Apliu_Modder' },
  { name: '長沙灣阿峰', handle: 'CSW_Fung' },
  { name: '荔枝角阿賢', handle: 'LCK_Yin' },
  { name: '美孚戰神', handle: 'MeiFoo_Valk' },
  { name: '太子烈鯊', handle: 'PE_Shark760' },
  { name: '石硤尾阿聰', handle: 'SKM_Chung' },
  { name: '九龍城阿威', handle: 'KLC_Wai' },
  { name: '土瓜灣阿達', handle: 'TKW_Tat' },
  { name: '紅磡極限軌', handle: 'HH_XRail' },
  { name: '何文田阿哲', handle: 'HMT_Zhe' },
  { name: '油麻地阿謙', handle: 'YMT_Him' },
  { name: '佐敦飛翼', handle: 'JD_Phoenix' },
  { name: '旺角阿正', handle: 'MK_Ching' },
  { name: '大角咀阿俊', handle: 'TKT_Chun' },
  { name: '葵涌爆裂', handle: 'KC_Burst' },
  { name: '青衣阿豪', handle: 'TY_Ho' },
  { name: '荃灣帝皇', handle: 'TW_Emperor' },
  { name: '沙田幻杖', handle: 'ST_Wizard' },
  { name: '大圍魔狼', handle: 'TW_SilverWolf' },
  { name: '火炭阿明', handle: 'FT_Ming' },
  { name: '將軍澳阿澤', handle: 'TKO_Chak' },
  { name: '觀塘阿森', handle: 'KT_Sam' },
  { name: '藍田阿樂', handle: 'LT_Lok' },
  { name: '銅鑼灣阿晴', handle: 'CWB_Ching' },
  { name: '灣仔阿凱', handle: 'WC_Hoi' },
  { name: '中環阿柏', handle: 'CEN_Pak' },
  { name: '西環阿希', handle: 'WH_Hei' },
  { name: '筲箕灣阿朗', handle: 'SKW_Long' },
  { name: '太古巴哈', handle: 'TK_Bahamut' },
  { name: '柴灣阿軒', handle: 'CW_Hin' },
];

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function inferRegionFromCountry(countryCode: string): GlobeRegionCode {
  const code = countryCode.toUpperCase();
  if (['HK', 'CN', 'JP', 'TW', 'KR', 'MO'].includes(code)) return 'EAST_ASIA';
  if (['TH', 'SG', 'MY', 'ID', 'PH', 'VN'].includes(code)) return 'SEA';
  if (['US', 'CA', 'MX'].includes(code)) return 'NORTH_AMERICA';
  if (['GB', 'UK', 'FR', 'DE', 'ES', 'IT', 'NL'].includes(code)) return 'EUROPE';
  if (['AU', 'NZ'].includes(code)) return 'OCEANIA';
  return 'OTHER';
}

function pickFinishType(rng: () => number, pointsNeeded: number): FinishType {
  const r = rng();
  if (pointsNeeded === 1) {
    if (r < 0.48) return 'SPIN';
    if (r < 0.72) return 'OVER';
    if (r < 0.88) return 'BURST';
    return 'XTREME';
  }
  if (r < 0.34) return 'SPIN';
  if (r < 0.61) return 'OVER';
  if (r < 0.80) return 'BURST';
  return 'XTREME';
}

const FINISH_PTS: Record<FinishType, number> = {
  SPIN: 1,
  OVER: 2,
  BURST: 2,
  XTREME: 3,
};

/**
 * Generates deterministic, realistic event-sourced bouts reaching target score (4+)
 * plus a MATCH_CONFIRMED event, validated through `@beyblade-x/domain` `reduceMatchEvents`.
 */
export function buildSimulatedMatchEvents(params: {
  config: MatchLedgerConfig;
  forcedWinnerSide?: MatchSide;
  p1Bias?: number;
  baseTimeMs: number;
  actorId: string;
  rng: () => number;
}): {
  events: DomainMatchEvent[];
  reduced: ReturnType<typeof reduceMatchEvents>;
} {
  const { config, forcedWinnerSide, p1Bias = 0.5, baseTimeMs, actorId, rng } = params;
  const targetScore = config.targetScore ?? 4;
  const events: DomainMatchEvent[] = [];

  let p1Score = 0;
  let p2Score = 0;
  let seq = 0;
  let boutIdx = 0;

  while (p1Score < targetScore && p2Score < targetScore && boutIdx < 12) {
    boutIdx += 1;
    seq += 1;

    let winnerSide: MatchSide;
    if (forcedWinnerSide) {
      // Allow realistic back-and-forth bouts while guaranteeing forcedWinnerSide wins
      const loserScore = forcedWinnerSide === 'P1' ? p2Score : p1Score;
      const winnerScore = forcedWinnerSide === 'P1' ? p1Score : p2Score;
      const canLoserTakeBout = loserScore <= targetScore - 3 && winnerScore < targetScore - 1;
      winnerSide =
        canLoserTakeBout && rng() < 0.38
          ? forcedWinnerSide === 'P1'
            ? 'P2'
            : 'P1'
          : forcedWinnerSide;
    } else {
      winnerSide = rng() < p1Bias ? 'P1' : 'P2';
    }

    const remaining = targetScore - (winnerSide === 'P1' ? p1Score : p2Score);
    const finishType = pickFinishType(rng, remaining);
    const pts = FINISH_PTS[finishType];

    // If loser accidentally would hit >= targetScore when forcedWinnerSide is set, cap to SPIN
    let finalFinish = finishType;
    if (forcedWinnerSide && winnerSide !== forcedWinnerSide) {
      const loserCurrent = winnerSide === 'P1' ? p1Score : p2Score;
      if (loserCurrent + pts >= targetScore) {
        finalFinish = 'SPIN';
        if (loserCurrent + 1 >= targetScore) {
          winnerSide = forcedWinnerSide;
        }
      }
    }

    const awarded = FINISH_PTS[finalFinish];
    if (winnerSide === 'P1') p1Score += awarded;
    else p2Score += awarded;

    const p1Slot = (((boutIdx - 1) % 3) + 1) as DeckSlotIndex;
    const p2Slot = (((boutIdx - 1) % 3) + 1) as DeckSlotIndex;

    events.push({
      eventId: `${config.matchId}-ev-${seq}`,
      seq,
      matchId: config.matchId,
      timestamp: new Date(baseTimeMs + seq * 32_000).toISOString(),
      actorId,
      type: 'BOUT_RECORDED',
      winnerSide,
      finishType: finalFinish,
      p1Slot,
      p2Slot,
      p1DeckSnapshotId: config.p1DeckSnapshotId,
      p2DeckSnapshotId: config.p2DeckSnapshotId,
    });
  }

  seq += 1;
  events.push({
    eventId: `${config.matchId}-ev-${seq}`,
    seq,
    matchId: config.matchId,
    timestamp: new Date(baseTimeMs + seq * 35_000).toISOString(),
    actorId,
    type: 'MATCH_CONFIRMED',
    confirmedByRole: 'JUDGE',
  });

  const reduced = reduceMatchEvents(config, events);
  return { events, reduced };
}

/**
 * Synthesizes exact bout events matching explicit (p1Score, p2Score, winnerSide)
 * when a Swiss result is submitted without explicit bout-by-bout logs.
 */
export function buildSyntheticBoutsForScore(params: {
  config: MatchLedgerConfig;
  p1Score: number;
  p2Score: number;
  winnerSide: MatchSide;
  actorId: string;
  baseTimeMs: number;
}): DomainMatchEvent[] {
  const { config, p1Score, p2Score, winnerSide, actorId, baseTimeMs } = params;
  const decompose = (score: number): FinishType[] => {
    const out: FinishType[] = [];
    let rem = Math.max(0, score);
    while (rem >= 3) {
      out.push('XTREME');
      rem -= 3;
    }
    while (rem >= 2) {
      out.push(out.length % 2 === 0 ? 'OVER' : 'BURST');
      rem -= 2;
    }
    while (rem >= 1) {
      out.push('SPIN');
      rem -= 1;
    }
    return out;
  };

  const p1Finishes = decompose(p1Score);
  const p2Finishes = decompose(p2Score);
  const loserFinishes = winnerSide === 'P1' ? p2Finishes : p1Finishes;
  const winnerFinishes = winnerSide === 'P1' ? p1Finishes : p2Finishes;
  if (winnerFinishes.length === 0) {
    winnerFinishes.push('XTREME', 'SPIN');
  }

  const ordered: Array<{ side: MatchSide; finish: FinishType }> = [];
  const loserSide: MatchSide = winnerSide === 'P1' ? 'P2' : 'P1';
  const maxInterleave = Math.max(loserFinishes.length, winnerFinishes.length - 1);
  for (let i = 0; i < maxInterleave; i++) {
    if (i < winnerFinishes.length - 1) {
      ordered.push({ side: winnerSide, finish: winnerFinishes[i]! });
    }
    if (i < loserFinishes.length) {
      ordered.push({ side: loserSide, finish: loserFinishes[i]! });
    }
  }
  ordered.push({ side: winnerSide, finish: winnerFinishes[winnerFinishes.length - 1]! });

  const events: DomainMatchEvent[] = ordered.map((item, idx) => {
    const slot = ((idx % 3) + 1) as DeckSlotIndex;
    return {
      eventId: `${config.matchId}-syn-${idx + 1}`,
      seq: idx + 1,
      matchId: config.matchId,
      timestamp: new Date(baseTimeMs + (idx + 1) * 20_000).toISOString(),
      actorId,
      type: 'BOUT_RECORDED',
      winnerSide: item.side,
      finishType: item.finish,
      p1Slot: slot,
      p2Slot: slot,
      p1DeckSnapshotId: config.p1DeckSnapshotId,
      p2DeckSnapshotId: config.p2DeckSnapshotId,
    };
  });

  events.push({
    eventId: `${config.matchId}-syn-confirm`,
    seq: events.length + 1,
    matchId: config.matchId,
    timestamp: new Date(baseTimeMs + (events.length + 1) * 20_000).toISOString(),
    actorId,
    type: 'MATCH_CONFIRMED',
    confirmedByRole: 'JUDGE',
  });

  return events;
}

function buildOrganizers(nowUtc: number): Record<string, OrganizerRecord> {
  const specs: Array<{
    organizerId: string;
    name: string;
    handle: string;
    city: string;
    countryCode: string;
    timezone: string;
    venueAddress: string;
    lat: number;
    lng: number;
    stadiumCount: number;
    languages: string[];
    targetTier: OrganizerTrustTier;
    venueTags: VenueFeatureTag[];
    completedEvents: number;
  }> = [
    {
      organizerId: 'org-hk-mk-official',
      name: '旺角陀螺道場 Mong Kok BeyLab',
      handle: '@mk_beylab',
      city: 'Hong Kong',
      countryCode: 'HK',
      timezone: 'Asia/Hong_Kong',
      venueAddress: '旺角彌敦道582號信和中心14樓',
      lat: 22.3193,
      lng: 114.1694,
      stadiumCount: 4,
      languages: ['zh-HK', 'en', 'zh-CN'],
      targetTier: 'TIER_2_OFFICIAL_SHOP',
      venueTags: ['OFFICIAL_STADIUMS', 'CX_EXPAND_LEGAL', 'THREE_ON_THREE', 'TRANSIT_ACCESS', 'LIVESTREAM_STAGE'],
      completedEvents: 24,
    },
    {
      organizerId: 'org-hk-ssp-cardshop',
      name: '深水埗戰神卡店 SSP X-Card Arena',
      handle: '@ssp_xcard',
      city: 'Hong Kong',
      countryCode: 'HK',
      timezone: 'Asia/Hong_Kong',
      venueAddress: '深水埗長沙灣道226號金華大廈2樓',
      lat: 22.3307,
      lng: 114.1622,
      stadiumCount: 4,
      languages: ['zh-HK', 'en'],
      targetTier: 'TIER_2_OFFICIAL_SHOP',
      venueTags: ['OFFICIAL_STADIUMS', 'CX_EXPAND_LEGAL', 'THREE_ON_THREE', 'TRANSIT_ACCESS'],
      completedEvents: 18,
    },
    {
      organizerId: 'org-hk-wc-league',
      name: '港島陀螺聯賽 HK Island Bladers',
      handle: '@hkisland_bey',
      city: 'Hong Kong',
      countryCode: 'HK',
      timezone: 'Asia/Hong_Kong',
      venueAddress: '灣仔莊士敦道181號大有商場3樓',
      lat: 22.2783,
      lng: 114.1747,
      stadiumCount: 3,
      languages: ['zh-HK', 'en'],
      targetTier: 'TIER_1_VERIFIED_TO',
      venueTags: ['OFFICIAL_STADIUMS', 'THREE_ON_THREE', 'TRANSIT_ACCESS'],
      completedEvents: 7,
    },
    {
      organizerId: 'org-sz-futian-shop',
      name: '深圳福田極限陀螺館 Futian X-Stadium',
      handle: '@sz_xstadium',
      city: 'Shenzhen',
      countryCode: 'CN',
      timezone: 'Asia/Shanghai',
      venueAddress: '深圳市福田區華強北路賽格廣場4樓',
      lat: 22.5431,
      lng: 114.0579,
      stadiumCount: 6,
      languages: ['zh-CN', 'zh-HK'],
      targetTier: 'TIER_2_OFFICIAL_SHOP',
      venueTags: ['OFFICIAL_STADIUMS', 'CX_EXPAND_LEGAL', 'THREE_ON_THREE', 'TRANSIT_ACCESS'],
      completedEvents: 15,
    },
    {
      organizerId: 'org-sz-nanshan-to',
      name: '南山科技園爆旋社 Nanshan Spin Club',
      handle: '@nanshan_spin',
      city: 'Shenzhen',
      countryCode: 'CN',
      timezone: 'Asia/Shanghai',
      venueAddress: '深圳市南山區海岸城購物中心西座B1',
      lat: 22.5333,
      lng: 113.9304,
      stadiumCount: 4,
      languages: ['zh-CN', 'en'],
      targetTier: 'TIER_1_VERIFIED_TO',
      venueTags: ['OFFICIAL_STADIUMS', 'THREE_ON_THREE'],
      completedEvents: 5,
    },
    {
      organizerId: 'org-gz-tianhe-shop',
      name: '廣州天河動漫星城陀螺據點 GZ BeyHub',
      handle: '@gz_beyhub',
      city: 'Guangzhou',
      countryCode: 'CN',
      timezone: 'Asia/Shanghai',
      venueAddress: '廣州市天河區天河路正佳廣場5樓',
      lat: 23.1353,
      lng: 113.3248,
      stadiumCount: 5,
      languages: ['zh-CN', 'zh-HK'],
      targetTier: 'TIER_2_OFFICIAL_SHOP',
      venueTags: ['OFFICIAL_STADIUMS', 'CX_EXPAND_LEGAL', 'THREE_ON_THREE', 'PARKING_AVAILABLE'],
      completedEvents: 12,
    },
    {
      organizerId: 'org-jp-akiba-official',
      name: '秋葉原 B4 認定店 Akiba BeyStadium',
      handle: '@akiba_b4',
      city: 'Tokyo',
      countryCode: 'JP',
      timezone: 'Asia/Tokyo',
      venueAddress: '東京都千代田区外神田1-15-16 ラジオ会館6F',
      lat: 35.6984,
      lng: 139.7731,
      stadiumCount: 8,
      languages: ['ja', 'en', 'zh-HK'],
      targetTier: 'TIER_2_OFFICIAL_SHOP',
      venueTags: ['OFFICIAL_STADIUMS', 'CX_EXPAND_LEGAL', 'THREE_ON_THREE', 'MULTILINGUAL_STAFF', 'LIVESTREAM_STAGE'],
      completedEvents: 42,
    },
    {
      organizerId: 'org-jp-osaka-official',
      name: '大阪日本橋陀螺道場 Nipponbashi X-Lab',
      handle: '@osaka_xlab',
      city: 'Osaka',
      countryCode: 'JP',
      timezone: 'Asia/Tokyo',
      venueAddress: '大阪府大阪市浪速区日本橋4-10-2',
      lat: 34.6617,
      lng: 135.5059,
      stadiumCount: 6,
      languages: ['ja', 'en'],
      targetTier: 'TIER_2_OFFICIAL_SHOP',
      venueTags: ['OFFICIAL_STADIUMS', 'CX_EXPAND_LEGAL', 'THREE_ON_THREE', 'TRANSIT_ACCESS'],
      completedEvents: 29,
    },
    {
      organizerId: 'org-th-bkk-iconsiam',
      name: 'Bangkok ICONSIAM X-Arena GP',
      handle: '@bkk_iconsiam_bx',
      city: 'Bangkok',
      countryCode: 'TH',
      timezone: 'Asia/Bangkok',
      venueAddress: 'ICONSIAM 6F Attraction Hall, Charoen Nakhon Rd',
      lat: 13.7267,
      lng: 100.5101,
      stadiumCount: 12,
      languages: ['th', 'en', 'zh-HK'],
      targetTier: 'TIER_2_OFFICIAL_SHOP',
      venueTags: ['OFFICIAL_STADIUMS', 'CX_EXPAND_LEGAL', 'THREE_ON_THREE', 'MULTILINGUAL_STAFF', 'LIVESTREAM_STAGE'],
      completedEvents: 19,
    },
    {
      organizerId: 'org-tw-taipei-official',
      name: '台北西門戰鬥陀螺基地 Taipei X-Base',
      handle: '@taipei_xbase',
      city: 'Taipei',
      countryCode: 'TW',
      timezone: 'Asia/Taipei',
      venueAddress: '台北市萬華區西寧南路70號萬年商業大樓4樓',
      lat: 25.0422,
      lng: 121.5081,
      stadiumCount: 6,
      languages: ['zh-TW', 'zh-HK', 'en'],
      targetTier: 'TIER_2_OFFICIAL_SHOP',
      venueTags: ['OFFICIAL_STADIUMS', 'CX_EXPAND_LEGAL', 'THREE_ON_THREE', 'TRANSIT_ACCESS'],
      completedEvents: 22,
    },
    {
      organizerId: 'org-sg-suntec',
      name: 'Singapore Suntec Beyblade X Club',
      handle: '@sg_bxclub',
      city: 'Singapore',
      countryCode: 'SG',
      timezone: 'Asia/Singapore',
      venueAddress: 'Suntec City Mall Tower 3 #02-410',
      lat: 1.2935,
      lng: 103.8572,
      stadiumCount: 6,
      languages: ['en', 'zh-CN', 'ms'],
      targetTier: 'TIER_2_OFFICIAL_SHOP',
      venueTags: ['OFFICIAL_STADIUMS', 'CX_EXPAND_LEGAL', 'THREE_ON_THREE', 'MULTILINGUAL_STAFF'],
      completedEvents: 14,
    },
    {
      organizerId: 'org-kr-seoul',
      name: 'Seoul Yongsan I-Park X-Arena',
      handle: '@seoul_xarena',
      city: 'Seoul',
      countryCode: 'KR',
      timezone: 'Asia/Seoul',
      venueAddress: 'Yongsan I-Park Mall Living Park 6F, Seoul',
      lat: 37.5298,
      lng: 126.9648,
      stadiumCount: 8,
      languages: ['ko', 'en'],
      targetTier: 'TIER_2_OFFICIAL_SHOP',
      venueTags: ['OFFICIAL_STADIUMS', 'CX_EXPAND_LEGAL', 'THREE_ON_THREE', 'LIVESTREAM_STAGE'],
      completedEvents: 21,
    },
    {
      organizerId: 'org-my-kl',
      name: 'KL Pavilion Bladers Guild',
      handle: '@kl_bladers',
      city: 'Kuala Lumpur',
      countryCode: 'MY',
      timezone: 'Asia/Kuala_Lumpur',
      venueAddress: 'Pavilion KL Level 6 Tokyo Street',
      lat: 3.1489,
      lng: 101.7133,
      stadiumCount: 4,
      languages: ['en', 'ms', 'zh-CN'],
      targetTier: 'TIER_1_VERIFIED_TO',
      venueTags: ['OFFICIAL_STADIUMS', 'THREE_ON_THREE', 'TRANSIT_ACCESS'],
      completedEvents: 6,
    },
    {
      organizerId: 'org-us-la',
      name: 'LA Little Tokyo X-Celerator Lounge',
      handle: '@la_xcelerator',
      city: 'Los Angeles',
      countryCode: 'US',
      timezone: 'America/Los_Angeles',
      venueAddress: '319 E 2nd St #204, Los Angeles, CA 90012',
      lat: 34.0505,
      lng: -118.2398,
      stadiumCount: 6,
      languages: ['en', 'ja'],
      targetTier: 'TIER_2_OFFICIAL_SHOP',
      venueTags: ['OFFICIAL_STADIUMS', 'CX_EXPAND_LEGAL', 'THREE_ON_THREE', 'PARKING_AVAILABLE'],
      completedEvents: 16,
    },
    {
      organizerId: 'org-uk-london',
      name: 'London Stratford Bladers Collective',
      handle: '@london_bladers',
      city: 'London',
      countryCode: 'GB',
      timezone: 'Europe/London',
      venueAddress: 'Westfield Stratford City, Montfichet Rd, London E20',
      lat: 51.5416,
      lng: -0.0033,
      stadiumCount: 4,
      languages: ['en'],
      targetTier: 'TIER_1_VERIFIED_TO',
      venueTags: ['OFFICIAL_STADIUMS', 'THREE_ON_THREE', 'TRANSIT_ACCESS'],
      completedEvents: 9,
    },
    {
      organizerId: 'org-au-sydney',
      name: 'Sydney Haymarket Beyblade Society',
      handle: '@syd_beysociety',
      city: 'Sydney',
      countryCode: 'AU',
      timezone: 'Australia/Sydney',
      venueAddress: 'Market City Level 3, 9-13 Hay St, Haymarket NSW',
      lat: -33.8794,
      lng: 151.2043,
      stadiumCount: 4,
      languages: ['en', 'zh-HK'],
      targetTier: 'TIER_1_VERIFIED_TO',
      venueTags: ['OFFICIAL_STADIUMS', 'THREE_ON_THREE', 'TRANSIT_ACCESS'],
      completedEvents: 8,
    },
  ];

  const organizers: Record<string, OrganizerRecord> = {};
  for (const spec of specs) {
    let profile = createOrganizerProfile(spec.organizerId, spec.name);
    // Run authentic Trust Ladder transitions via @beyblade-x-arena/sync-protocol
    const tier1 = recordCompletedEventForTrustLadder(profile, {
      tournamentId: `hist-${spec.organizerId}-01`,
      completionRate: 1.0,
      verifiedCheckIns: 32,
      timestampUtc: nowUtc - 30 * 86_400_000,
    });
    profile = {
      ...tier1.profile,
      completedEvents: spec.completedEvents,
      totalVerifiedCheckIns: spec.completedEvents * 28,
      venueTags: spec.venueTags,
    };

    if (spec.targetTier === 'TIER_2_OFFICIAL_SHOP') {
      const tier2 = verifyOfficialShopForTrustLadder(profile, {
        businessDocVerified: true,
        venueWalkthroughVideoVerified: true,
        venueTags: spec.venueTags,
        timestampUtc: nowUtc - 14 * 86_400_000,
      });
      profile = tier2.profile;
    }

    organizers[spec.organizerId] = {
      ...profile,
      name: spec.name,
      handle: spec.handle,
      city: spec.city,
      countryCode: spec.countryCode,
      timezone: spec.timezone,
      venueAddress: spec.venueAddress,
      lat: spec.lat,
      lng: spec.lng,
      stadiumCount: spec.stadiumCount,
      languages: spec.languages,
    };
  }

  return organizers;
}

function buildSeedTournament(params: {
  id: string;
  joinCode: string;
  name: string;
  city: string;
  countryCode: string;
  timezone: string;
  venueAddress: string;
  lat: number;
  lng: number;
  stadiumCount: number;
  seatCap: number;
  onSiteFeeNote: string;
  matchFormat: string;
  organizerId: string;
  organizerBladerId?: string;
  pinId: string;
  bladers: ReadonlyArray<{ name: string; handle: string }>;
  linkedBladerIds?: Record<string, string>;
  swissRounds: number;
  topCutConfig: TopCutConfig;
  seedNumber: number;
  baseTimeMs: number;
  swapCount: number;
  completeTopCutMatchIds: readonly string[];
  completeEntireBracket?: boolean;
  liveFirstBoutMatchId?: string;
  liveSyncEventSeq?: number;
  pinIdOverride?: string | null;
  extraJudges?: JudgeAssignment[];
  clubId?: string | null;
  eventTier?: CommunityEventTier | null;
  storeId?: string | null;
  creationMode?: 'CUSTOM' | 'WIZARD';
  registrationMode?: 'ADVANCE_SIGNUP' | 'ONSITE_WALKIN';
}): {
  tournament: TournamentRecord;
  glickoOutcomes: Glicko2MatchOutcome[];
  liveSyncEvents: SyncMatchEvent[];
} {
  const rng = createSeededRng(params.seedNumber);
  const createdAt = new Date(params.baseTimeMs - 4 * 3_600_000).toISOString();
  const phase1LockIso = new Date(params.baseTimeMs - 3.5 * 3_600_000).toISOString();

  const players: TournamentPlayer[] = params.bladers.map((b, idx) => {
    const playerId = `${params.id}-p${String(idx + 1).padStart(2, '0')}`;
    const bladerId = params.linkedBladerIds?.[playerId];
    return {
      playerId,
      userId: bladerId,
      bladerId,
      name: b.name,
      handle: b.handle,
      initialSeed: idx + 1,
      droppedAfterRound: null,
      checkedIn: true,
      checkedInAt: phase1LockIso,
      checkInTicketCode: `CHK-${params.joinCode.slice(0, 4)}-${String(idx + 1).padStart(2, '0')}`,
      registeredAt: createdAt,
    };
  });

  // 1. Register & validate every player's 2026 3on3 Phase 1 deck
  let regs: PlayerDeckRegistration[] = players.map((p, idx) => {
    const reg = createDeckRegistration({
      registrationId: `reg-${p.playerId}`,
      tournamentId: params.id,
      playerId: p.playerId,
      visibilityPolicy: 'CLOSED_SWISS_OPEN_TOPCUT',
    });
    const arch = DECK_ARCHETYPES[idx % DECK_ARCHETYPES.length]!;
    const { registration, validation } = submitDraftDeck(reg, arch.slots);
    if (!validation.valid) {
      throw new Error(
        `Seed deck validation failed for ${p.playerId}: ${validation.issues.map((i) => i.code).join(', ')}`,
      );
    }
    return registration;
  });

  const phase1Locked = lockPhase1Decks(regs, phase1LockIso);
  regs = phase1Locked.registrations;
  const regMap = new Map<string, PlayerDeckRegistration>(regs.map((r) => [r.playerId, r]));

  // Assign deterministic skill strengths so Swiss produces a realistic spread of records
  const skillByPlayer = new Map<string, number>();
  players.forEach((p, idx) => {
    skillByPlayer.set(p.playerId, 0.72 - (idx / players.length) * 0.42);
  });

  // 2. Run all 5 Swiss rounds through real pairSwissRound + event-sourced match ledgers
  const swissRoundRecords: SwissRoundRecord[] = [];
  const allSwissResults: SwissMatchResult[] = [];
  const matchLedgers: Record<string, MatchLedgerRecord> = {};
  const glickoOutcomes: Glicko2MatchOutcome[] = [];

  for (let round = 1; round <= params.swissRounds; round++) {
    const pairingRes = pairSwissRound({
      round,
      players: players.map((p) => ({
        playerId: p.playerId,
        initialSeed: p.initialSeed,
        droppedAfterRound: p.droppedAfterRound,
      })),
      previousResults: allSwissResults,
      matchIdPrefix: `${params.id}-SW`,
    });

    const roundResults: SwissMatchResult[] = [];
    for (const pairing of pairingRes.pairings) {
      if (pairing.isBye || pairing.p2Id === null) {
        const byeResult: SwissMatchResult = {
          matchId: pairing.matchId,
          round,
          p1Id: pairing.p1Id,
          p2Id: null,
          winnerId: pairing.p1Id,
          p1Points: 4,
          p2Points: 0,
          isBye: true,
        };
        roundResults.push(byeResult);
        allSwissResults.push(byeResult);
        continue;
      }

      const p1Snap = getActiveDeckSnapshotForPhase(regMap.get(pairing.p1Id)!, 'PHASE_1_SWISS');
      const p2Snap = getActiveDeckSnapshotForPhase(regMap.get(pairing.p2Id)!, 'PHASE_1_SWISS');

      const config: MatchLedgerConfig = {
        matchId: pairing.matchId,
        p1Id: pairing.p1Id,
        p2Id: pairing.p2Id,
        p1DeckSnapshotId: p1Snap.snapshotId,
        p2DeckSnapshotId: p2Snap.snapshotId,
        targetScore: 4,
      };

      const s1 = skillByPlayer.get(pairing.p1Id) ?? 0.5;
      const s2 = skillByPlayer.get(pairing.p2Id) ?? 0.5;
      const p1Bias = Math.max(0.2, Math.min(0.8, 0.5 + (s1 - s2) * 0.9));

      const sim = buildSimulatedMatchEvents({
        config,
        p1Bias,
        baseTimeMs: params.baseTimeMs - (params.swissRounds - round + 1) * 1_800_000 + pairing.tableNumber * 12_000,
        actorId: `judge-table-${((pairing.tableNumber - 1) % params.stadiumCount) + 1}`,
        rng,
      });

      matchLedgers[pairing.matchId] = {
        matchId: pairing.matchId,
        phase: 'SWISS',
        round,
        roundLabel: `Swiss Round ${round} - Table ${pairing.tableNumber}`,
        tableNumber: pairing.tableNumber,
        config,
        events: sim.events,
      };

      const winnerId = sim.reduced.winnerId!;
      const res: SwissMatchResult = {
        matchId: pairing.matchId,
        round,
        p1Id: pairing.p1Id,
        p2Id: pairing.p2Id,
        winnerId,
        p1Points: sim.reduced.p1Score,
        p2Points: sim.reduced.p2Score,
        isBye: false,
      };
      roundResults.push(res);
      allSwissResults.push(res);
      glickoOutcomes.push({ p1Id: pairing.p1Id, p2Id: pairing.p2Id, winnerId });
    }

    swissRoundRecords.push({
      round,
      status: 'COMPLETED',
      pairings: pairingRes.pairings,
      results: roundResults,
      byePlayerId: pairingRes.byePlayerId,
    });
  }

  // 3. Advance to Top Cut, open Phase 2 Unlock Window, have N qualifiers swap decks, then lock Phase 2
  const standings = computeSwissStandings(
    players.map((p) => ({
      playerId: p.playerId,
      initialSeed: p.initialSeed,
      droppedAfterRound: p.droppedAfterRound,
    })),
    allSwissResults,
  );
  const cutSize =
    params.topCutConfig.format === 'AFL_FINAL_EIGHT'
      ? 8
      : params.topCutConfig.upperCount + params.topCutConfig.lowerCount;
  const qualifiers = standings.slice(0, cutSize).map((s) => s.playerId);

  const unlockOpenedIso = new Date(params.baseTimeMs - 45 * 60_000).toISOString();
  const unlockDeadlineIso = new Date(params.baseTimeMs - 30 * 60_000).toISOString();
  regs = openPhase2UnlockWindow(regs, new Set(qualifiers), unlockOpenedIso, unlockDeadlineIso);

  // Selected qualifiers swap Phase 2 decks (e.g. Seeds #1, #3, #6)
  const swapSeedIndices = [0, 2, 5].slice(0, params.swapCount);
  regs = regs.map((reg) => {
    const qIdx = qualifiers.indexOf(reg.playerId);
    const swapPos = swapSeedIndices.indexOf(qIdx);
    if (swapPos === -1) return reg;

    // Pick a Phase 2 counter deck guaranteed different from Phase 1 deck
    let candidate = PHASE_2_COUNTER_DECKS[swapPos % PHASE_2_COUNTER_DECKS.length]!;
    const p1Sigs = reg.phase1Snapshot?.canonicalSignatures.join('|') ?? '';
    const candidateTry = submitPhase2Deck(reg, candidate);
    if (
      candidateTry.validation.valid &&
      candidateTry.validation.slotResults.map((s) => s.canonicalSignature).join('|') === p1Sigs
    ) {
      candidate = PHASE_2_COUNTER_DECKS[(swapPos + 1) % PHASE_2_COUNTER_DECKS.length]!;
    }
    const { registration, validation } = submitPhase2Deck(reg, candidate);
    if (!validation.valid) {
      throw new Error(`Phase 2 seed deck invalid for ${reg.playerId}`);
    }
    return registration;
  });

  const phase2Locked = lockPhase2Decks(regs, unlockDeadlineIso);
  regs = phase2Locked.registrations;
  const lockedRegMap = new Map<string, PlayerDeckRegistration>(regs.map((r) => [r.playerId, r]));

  // 4. Create Top Cut bracket & play initial Top Cut round so live mid-Top-Cut state is rich!
  const topCutTargetScore = resolvePhaseTargetScore(params.matchFormat, 'TOPCUT', 4);
  let bracket = createBracket({
    config: params.topCutConfig,
    seededPlayerIds: qualifiers,
  });

  if (params.completeEntireBracket) {
    let stepIdx = 0;
    while (!bracket.completed && stepIdx < 64) {
      const readyNow = getReadyBracketMatches(bracket);
      if (readyNow.length === 0) break;
      for (const node of readyNow) {
        if (!node.p1Id || !node.p2Id) continue;
        const p1Snap = getActiveDeckSnapshotForPhase(lockedRegMap.get(node.p1Id)!, 'PHASE_2_TOPCUT');
        const p2Snap = getActiveDeckSnapshotForPhase(lockedRegMap.get(node.p2Id)!, 'PHASE_2_TOPCUT');
        const config: MatchLedgerConfig = {
          matchId: node.matchId,
          p1Id: node.p1Id,
          p2Id: node.p2Id,
          p1DeckSnapshotId: p1Snap.snapshotId,
          p2DeckSnapshotId: p2Snap.snapshotId,
          targetScore: topCutTargetScore,
        };
        const s1 = skillByPlayer.get(node.p1Id) ?? 0.5;
        const s2 = skillByPlayer.get(node.p2Id) ?? 0.5;
        const p1Bias = Math.max(0.25, Math.min(0.75, 0.5 + (s1 - s2) * 0.85));
        const sim = buildSimulatedMatchEvents({
          config,
          p1Bias,
          baseTimeMs: params.baseTimeMs - 25 * 60_000 + stepIdx * 180_000,
          actorId: `judge-topcut-${(stepIdx % params.stadiumCount) + 1}`,
          rng,
        });
        matchLedgers[node.matchId] = {
          matchId: node.matchId,
          phase: 'TOPCUT',
          round: node.round,
          roundLabel: node.roundLabel,
          config,
          events: sim.events,
        };
        const winnerId = sim.reduced.winnerId!;
        bracket = advanceBracketMatch(bracket, node.matchId, winnerId);
        glickoOutcomes.push({ p1Id: node.p1Id, p2Id: node.p2Id, winnerId });
        stepIdx += 1;
      }
    }
  } else {
    for (let i = 0; i < params.completeTopCutMatchIds.length; i++) {
      const matchId = params.completeTopCutMatchIds[i]!;
      const node = bracket.matches[matchId];
      if (!node || !node.p1Id || !node.p2Id) continue;

      const p1Snap = getActiveDeckSnapshotForPhase(lockedRegMap.get(node.p1Id)!, 'PHASE_2_TOPCUT');
      const p2Snap = getActiveDeckSnapshotForPhase(lockedRegMap.get(node.p2Id)!, 'PHASE_2_TOPCUT');

      const config: MatchLedgerConfig = {
        matchId,
        p1Id: node.p1Id,
        p2Id: node.p2Id,
        p1DeckSnapshotId: p1Snap.snapshotId,
        p2DeckSnapshotId: p2Snap.snapshotId,
        targetScore: topCutTargetScore,
      };

      // Make US2 an exciting Seed 3 upset over Seed 2 so Seed 2 drops to Lower with consumed shield!
      const forcedWinnerSide: MatchSide = matchId === 'US2' || matchId === 'QF2' ? 'P2' : 'P1';
      const sim = buildSimulatedMatchEvents({
        config,
        forcedWinnerSide,
        baseTimeMs: params.baseTimeMs - 20 * 60_000 + i * 240_000,
        actorId: `judge-topcut-${i + 1}`,
        rng,
      });

      matchLedgers[matchId] = {
        matchId,
        phase: 'TOPCUT',
        round: node.round,
        roundLabel: node.roundLabel,
        config,
        events: sim.events,
      };

      const winnerId = sim.reduced.winnerId!;
      bracket = advanceBracketMatch(bracket, matchId, winnerId);
      glickoOutcomes.push({ p1Id: node.p1Id, p2Id: node.p2Id, winnerId });
    }
  }

  // 5. Initialize ledgers for all currently READY Top Cut matches and dispatch to Stadiums 1..N
  const readyMatches = getReadyBracketMatches(bracket);
  for (const node of readyMatches) {
    if (!node.p1Id || !node.p2Id) continue;
    const p1Snap = getActiveDeckSnapshotForPhase(lockedRegMap.get(node.p1Id)!, 'PHASE_2_TOPCUT');
    const p2Snap = getActiveDeckSnapshotForPhase(lockedRegMap.get(node.p2Id)!, 'PHASE_2_TOPCUT');
    matchLedgers[node.matchId] = {
      matchId: node.matchId,
      phase: 'TOPCUT',
      round: node.round,
      roundLabel: node.roundLabel,
      config: {
        matchId: node.matchId,
        p1Id: node.p1Id,
        p2Id: node.p2Id,
        p1DeckSnapshotId: p1Snap.snapshotId,
        p2DeckSnapshotId: p2Snap.snapshotId,
        targetScore: topCutTargetScore,
      },
      events: [],
    };
  }

  let stadiums = createStadiumPool(
    Array.from({ length: params.stadiumCount }, (_, i) => ({
      stadiumId: `${params.id}-S${i + 1}`,
      name: `Stadium ${i + 1}`,
    })),
  );

  const lanePriority = (lane: 'UPPER' | 'LOWER' | 'FINALS'): number =>
    lane === 'FINALS' ? 100 : lane === 'UPPER' ? 80 : 60;

  const dispatchRes = dispatchNextMatches(
    stadiums,
    readyMatches
      .filter((m) => m.p1Id && m.p2Id)
      .map((m) => ({
        matchId: m.matchId,
        p1Id: m.p1Id!,
        p2Id: m.p2Id!,
        priority: lanePriority(m.lane),
        readySinceIso: new Date(params.baseTimeMs - 5 * 60_000).toISOString(),
      })),
    new Date(params.baseTimeMs - 2 * 60_000).toISOString(),
  );
  stadiums = dispatchRes.stadiums;

  // Optionally record 1 live bout on the featured stadium match so judge drawer shows live telemetry
  const liveSyncEvents: SyncMatchEvent[] = [];
  if (params.liveFirstBoutMatchId && matchLedgers[params.liveFirstBoutMatchId]) {
    const ledger = matchLedgers[params.liveFirstBoutMatchId]!;
    const boutTs = params.baseTimeMs - 45_000;
    const cmdId = `seed-${params.id}-${params.liveFirstBoutMatchId}-bout-1`;

    ledger.events.push({
      eventId: cmdId,
      seq: 1,
      matchId: ledger.matchId,
      timestamp: new Date(boutTs).toISOString(),
      actorId: 'judge-head-mk',
      type: 'BOUT_RECORDED',
      winnerSide: 'P1',
      finishType: 'OVER',
      p1Slot: 1,
      p2Slot: 1,
      p1DeckSnapshotId: ledger.config.p1DeckSnapshotId,
      p2DeckSnapshotId: ledger.config.p2DeckSnapshotId,
    });

    liveSyncEvents.push({
      eventSeq: params.liveSyncEventSeq ?? 1,
      commandId: cmdId,
      tournamentId: params.id,
      matchId: ledger.matchId,
      matchVersion: 1,
      actorId: 'judge-head-mk',
      actorRole: 'HEAD_JUDGE',
      payload: {
        type: 'RECORD_BOUT',
        boutIndex: 1,
        winnerSide: 'P1',
        finishType: 'OVER',
        p1Slot: 0,
        p2Slot: 0,
        p1DeckSnapshotId: ledger.config.p1DeckSnapshotId,
        p2DeckSnapshotId: ledger.config.p2DeckSnapshotId,
      },
      clientTs: boutTs - 120,
      serverTs: boutTs,
    });

    const hostingStadium = stadiums.find((s) => s.currentMatchId === params.liveFirstBoutMatchId);
    if (hostingStadium && hostingStadium.status === 'CALLED') {
      stadiums = startStadiumMatch(stadiums, hostingStadium.stadiumId, 'judge-head-mk');
    }
    const brNode = bracket.matches[params.liveFirstBoutMatchId];
    if (brNode && brNode.status === 'READY') {
      bracket = {
        ...bracket,
        matches: {
          ...bracket.matches,
          [brNode.matchId]: { ...brNode, status: 'IN_PROGRESS' },
        },
      };
    }
  }

  const isFinished = Boolean(params.completeEntireBracket && bracket.completed);
  const tournament: TournamentRecord = {
    id: params.id,
    joinCode: params.joinCode,
    visibility: 'PUBLIC_GLOBE',
    name: params.name,
    city: params.city,
    countryCode: params.countryCode,
    timezone: params.timezone,
    venueAddress: params.venueAddress,
    lat: params.lat,
    lng: params.lng,
    status: isFinished ? 'COMPLETED' : 'TOPCUT',
    currentPhase: isFinished ? 'COMPLETED' : 'PHASE_2_TOPCUT',
    entryStage: 'SWISS_TO_TOPCUT',
    matchFormat: params.matchFormat,
    swissRounds: params.swissRounds,
    currentSwissRound: params.swissRounds,
    topCutConfig: params.topCutConfig,
    deckVisibility: 'CLOSED_SWISS_OPEN_TOPCUT',
    stadiumCount: params.stadiumCount,
    seatCap: params.seatCap,
    waitlist: [],
    checkInDeadline: phase1LockIso,
    onSiteFeeNote: params.onSiteFeeNote,
    startsAt: createdAt,
    creationMode: params.creationMode ?? 'CUSTOM',
    registrationMode: params.registrationMode ?? 'ADVANCE_SIGNUP',
    clubId: params.clubId ?? null,
    eventTier: params.eventTier ?? null,
    storeId: params.storeId ?? null,
    wizardConfig: null,
    makespanEstimate: null,
    organizerId: params.organizerId,
    organizerBladerId: params.organizerBladerId ?? null,
    pinId: params.pinIdOverride !== undefined ? params.pinIdOverride : params.pinId,
    createdAt,
    updatedAt: new Date(params.baseTimeMs).toISOString(),
    players,
    swissRoundRecords,
    judges: [
      ...buildDefaultJudges(createdAt, params.organizerBladerId ?? null),
      ...(params.extraJudges ?? []),
    ],
    correctionRequests: [],
    topCutBracket: bracket,
    stadiums,
    deckRegistrations: regs,
    matchLedgers,
  };

  return { tournament, glickoOutcomes, liveSyncEvents };
}

/**
 * Modeled directly on `12月5日UX10分尸赛`:
 * 19-player Timed Ranked ELO queue (`initialRating: 1500`, `maxDelta: 21`, `minValidMatches: 5`)
 * where players #1..#18 complete 6 queue matches each and `#19 撅` sits at 0W-0L (1500, unqualified),
 * followed by a completed Top 8 Single Elimination bracket WITH `THIRD_PLACE` (`季軍賽`)!
 */
function buildCompletedUx10TimedRankedTournament(baseTimeMs: number): {
  tournament: TournamentRecord;
  glickoOutcomes: Glicko2MatchOutcome[];
  liveSyncEvents: SyncMatchEvent[];
} {
  const id = 'hk-ux10-ranked-19';
  const joinCode = 'HK19-X10K';
  const rng = createSeededRng(20261205);
  const createdAt = new Date(baseTimeMs - 36 * 3_600_000).toISOString();
  const phase1LockIso = new Date(baseTimeMs - 35 * 3_600_000).toISOString();
  const timedRankedConfig: TimedRankedConfigRecord = {
    initialRating: 1500,
    maxDelta: 21,
    minValidMatches: 5,
    durationMinutes: 90,
  };

  const players: TournamentPlayer[] = UX10_RANKED_BLADERS_19.map((b, idx) => {
    const playerId = `${id}-p${String(idx + 1).padStart(2, '0')}`;
    const isBenjSlot = playerId === 'hk-ux10-ranked-19-p03';
    return {
      playerId,
      userId: isBenjSlot ? 'bld_hk_benj' : undefined,
      bladerId: isBenjSlot ? 'bld_hk_benj' : undefined,
      name: isBenjSlot ? 'Benj' : b.name,
      handle: isBenjSlot ? 'benj_hk' : b.handle,
      initialSeed: idx + 1,
      droppedAfterRound: null,
      checkedIn: idx < 18,
      checkedInAt: idx < 18 ? phase1LockIso : null,
      checkInTicketCode: `CHK-UX10-${String(idx + 1).padStart(2, '0')}`,
      registeredAt: createdAt,
    };
  });

  let regs: PlayerDeckRegistration[] = players.map((p, idx) => {
    const reg = createDeckRegistration({
      registrationId: `reg-${p.playerId}`,
      tournamentId: id,
      playerId: p.playerId,
      visibilityPolicy: 'CLOSED_SWISS_OPEN_TOPCUT',
    });
    const arch = DECK_ARCHETYPES[idx % DECK_ARCHETYPES.length]!;
    return submitDraftDeck(reg, arch.slots).registration;
  });
  regs = lockPhase1Decks(regs, phase1LockIso).registrations;
  const regMap = new Map(regs.map((r) => [r.playerId, r]));

  const skillByPlayer = new Map<string, number>();
  players.forEach((p, idx) => {
    skillByPlayer.set(p.playerId, 0.74 - (idx / 18) * 0.46);
  });

  // 18 active players (#1..#18) play 6 live-queue rounds = 54 queue matches; #19 `撅` plays 0 matches!
  const activeCount = 18;
  const matchLedgers: Record<string, MatchLedgerRecord> = {};
  const timedRankedMatches: TimedRankedMatchRecord[] = [];
  const glickoOutcomes: Glicko2MatchOutcome[] = [];
  let seq = 0;

  for (let wave = 0; wave < 6; wave++) {
    // Circle-method pairing on 18 players ensures zero duplicate pairs across 6 waves
    const order = [0];
    for (let k = 1; k < activeCount; k++) {
      order.push(((k - 1 + wave) % (activeCount - 1)) + 1);
    }
    for (let table = 0; table < activeCount / 2; table++) {
      seq += 1;
      const p1 = players[order[table]!]!;
      const p2 = players[order[activeCount - 1 - table]!]!;
      const matchId = `${id}-TR-${String(seq).padStart(2, '0')}`;
      const playedAtMs = baseTimeMs - 34 * 3_600_000 + seq * 85_000;
      const playedAt = new Date(playedAtMs).toISOString();

      const p1Snap = getActiveDeckSnapshotForPhase(regMap.get(p1.playerId)!, 'PHASE_1_SWISS');
      const p2Snap = getActiveDeckSnapshotForPhase(regMap.get(p2.playerId)!, 'PHASE_1_SWISS');
      const config: MatchLedgerConfig = {
        matchId,
        p1Id: p1.playerId,
        p2Id: p2.playerId,
        p1DeckSnapshotId: p1Snap.snapshotId,
        p2DeckSnapshotId: p2Snap.snapshotId,
        targetScore: 4,
      };
      const s1 = skillByPlayer.get(p1.playerId) ?? 0.5;
      const s2 = skillByPlayer.get(p2.playerId) ?? 0.5;
      const p1Bias = Math.max(0.22, Math.min(0.78, 0.5 + (s1 - s2) * 0.85));

      const sim = buildSimulatedMatchEvents({
        config,
        p1Bias,
        baseTimeMs: playedAtMs,
        actorId: `judge-ux10-${((table) % 4) + 1}`,
        rng,
      });

      matchLedgers[matchId] = {
        matchId,
        phase: 'TIMED_RANKED',
        round: wave + 1,
        roundLabel: `排位賽 #${seq}`,
        tableNumber: table + 1,
        config,
        events: sim.events,
      };

      const winnerId = sim.reduced.winnerId!;
      timedRankedMatches.push({
        matchId,
        sequence: seq,
        p1Id: p1.playerId,
        p2Id: p2.playerId,
        winnerId,
        p1Points: sim.reduced.p1Score,
        p2Points: sim.reduced.p2Score,
        playedAt,
      });
      glickoOutcomes.push({ p1Id: p1.playerId, p2Id: p2.playerId, winnerId });
    }
  }

  // Compute Timed Ranked ELO standings and cut Top 8 qualified players to Single Elim + 季軍賽
  const rankedResult = computeTimedRankedStandings(
    players.map((p) => ({ playerId: p.playerId, initialSeed: p.initialSeed })),
    timedRankedMatches.map((m) => ({
      matchId: m.matchId,
      p1Id: m.p1Id,
      p2Id: m.p2Id,
      winnerId: m.winnerId,
      p1Points: m.p1Points,
      p2Points: m.p2Points,
      playedAt: m.playedAt,
      seq: m.sequence,
    })),
    timedRankedConfig,
  );

  const qualifiers = rankedResult.standings.slice(0, 8).map((r) => r.playerId);
  const unlockIso = new Date(baseTimeMs - 32 * 3_600_000).toISOString();
  regs = openPhase2UnlockWindow(regs, new Set(qualifiers), unlockIso, unlockIso);
  regs = lockPhase2Decks(regs, unlockIso).registrations;
  const lockedRegMap = new Map(regs.map((r) => [r.playerId, r]));

  const topCutConfig: TopCutConfig = {
    format: 'SINGLE_ELIM',
    upperCount: 8,
    lowerCount: 0,
    grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
    advantageType: 'POINT_PLUS_ONE',
    includeThirdPlace: true,
  };

  let bracket = createBracket({
    config: topCutConfig,
    seededPlayerIds: qualifiers,
  });

  let stepIdx = 0;
  while (!bracket.completed && stepIdx < 32) {
    const ready = getReadyBracketMatches(bracket);
    if (ready.length === 0) break;
    for (const node of ready) {
      if (!node.p1Id || !node.p2Id) continue;
      const p1Snap = getActiveDeckSnapshotForPhase(lockedRegMap.get(node.p1Id)!, 'PHASE_2_TOPCUT');
      const p2Snap = getActiveDeckSnapshotForPhase(lockedRegMap.get(node.p2Id)!, 'PHASE_2_TOPCUT');
      const config: MatchLedgerConfig = {
        matchId: node.matchId,
        p1Id: node.p1Id,
        p2Id: node.p2Id,
        p1DeckSnapshotId: p1Snap.snapshotId,
        p2DeckSnapshotId: p2Snap.snapshotId,
        targetScore: 4,
      };
      const s1 = skillByPlayer.get(node.p1Id) ?? 0.5;
      const s2 = skillByPlayer.get(node.p2Id) ?? 0.5;
      const p1Bias = Math.max(0.25, Math.min(0.75, 0.5 + (s1 - s2) * 0.8));
      const sim = buildSimulatedMatchEvents({
        config,
        p1Bias,
        baseTimeMs: baseTimeMs - 31 * 3_600_000 + stepIdx * 240_000,
        actorId: `judge-ux10-topcut-${(stepIdx % 4) + 1}`,
        rng,
      });
      matchLedgers[node.matchId] = {
        matchId: node.matchId,
        phase: 'TOPCUT',
        round: node.round,
        roundLabel: node.roundLabel,
        config,
        events: sim.events,
      };
      const winnerId = sim.reduced.winnerId!;
      bracket = advanceBracketMatch(bracket, node.matchId, winnerId);
      glickoOutcomes.push({ p1Id: node.p1Id, p2Id: node.p2Id, winnerId });
      stepIdx += 1;
    }
  }

  const stadiums = createStadiumPool(
    Array.from({ length: 4 }, (_, i) => ({
      stadiumId: `${id}-S${i + 1}`,
      name: `Stadium ${i + 1}`,
    })),
  );

  const tournament: TournamentRecord = {
    id,
    joinCode,
    visibility: 'PUBLIC_GLOBE',
    name: '12月5日 UX10 分屍賽 (19人限時排位 ELO → 8強單敗 + 季軍賽)',
    city: 'Hong Kong - Sham Shui Po',
    countryCode: 'HK',
    timezone: 'Asia/Hong_Kong',
    venueAddress: '深水埗長沙灣道226號金華大廈2樓',
    lat: 22.3307,
    lng: 114.1622,
    status: 'COMPLETED',
    currentPhase: 'COMPLETED',
    entryStage: 'TIMED_RANKED_TO_TOPCUT',
    matchFormat: '1ON1_4',
    swissRounds: 0,
    currentSwissRound: 0,
    topCutConfig,
    deckVisibility: 'CLOSED_SWISS_OPEN_TOPCUT',
    stadiumCount: 4,
    seatCap: 24,
    waitlist: [],
    checkInDeadline: phase1LockIso,
    onSiteFeeNote: 'UX-10 騎士鎖甲拆盒分屍賽 · 現場報到',
    startsAt: createdAt,
    creationMode: 'CUSTOM',
    registrationMode: 'ONSITE_WALKIN',
    clubId: 'club-hk-ssp-casual',
    eventTier: 'G3',
    storeId: 'store-hk-ssp-xcard',
    wizardConfig: null,
    makespanEstimate: null,
    organizerId: 'org-hk-ssp-cardshop',
    organizerBladerId: null,
    pinId: null,
    createdAt,
    updatedAt: new Date(baseTimeMs - 30 * 3_600_000).toISOString(),
    players,
    swissRoundRecords: [],
    timedRankedConfig,
    timedRankedMatches,
    timedRankedQueue: Object.fromEntries(
      players.map((p) => [
        p.playerId,
        { status: 'IDLE' as const, queuedAtMs: null, activeMatchId: null, activeTableNumber: null },
      ]),
    ),
    timedRankedActiveMatches: [],
    judges: buildDefaultJudges(createdAt),
    correctionRequests: [],
    topCutBracket: bracket,
    stadiums,
    deckRegistrations: regs,
    matchLedgers,
  };

  return { tournament, glickoOutcomes, liveSyncEvents: [] };
}

function build18GlobePins(
  organizers: Record<string, OrganizerRecord>,
  nowUtc: number,
): Record<string, GlobalTournamentPin> {
  const raw: Array<{
    id: string;
    name: string;
    localeNames: Record<string, string>;
    city: string;
    countryCode: string;
    timezone: string;
    lat: number;
    lng: number;
    venueAddress: string;
    organizerId: string;
    status: TournamentPinStatus;
    checkedInPlayers: number;
    maxPlayers: number;
    stadiumCount: number;
    homeRegion: 'CN_MAINLAND' | 'GLOBAL_HK';
    startsOffsetMs: number;
    tournamentId?: string;
    joinCode?: string;
  }> = [
    {
      id: 'pin-hk-mk-gp-35',
      name: '香港旺角 Beyblade X 3on3 公開賽 (35人實戰賽)',
      localeNames: {
        'zh-HK': '香港旺角 Beyblade X 3on3 公開賽 (35人實戰賽)',
        en: 'Hong Kong Mong Kok Beyblade X 3on3 Open (35P)',
      },
      city: 'Hong Kong - Mong Kok',
      countryCode: 'HK',
      timezone: 'Asia/Hong_Kong',
      lat: 22.3193,
      lng: 114.1694,
      venueAddress: '旺角彌敦道582號信和中心14樓',
      organizerId: 'org-hk-mk-official',
      status: 'LIVE_PULSING',
      checkedInPlayers: 35,
      maxPlayers: 48,
      stadiumCount: 4,
      homeRegion: 'GLOBAL_HK',
      startsOffsetMs: -2 * 3_600_000,
      tournamentId: 'hk-mk-gp-35',
      joinCode: 'MK35-X9A2',
    },
    {
      id: 'pin-hk-ssp-afl-32',
      name: '深水埗卡店 AFL Final Eight 週賽 (固定9場首輪復活甲)',
      localeNames: {
        'zh-HK': '深水埗卡店 AFL Final Eight 週賽 (固定9場首輪復活甲)',
        en: 'Sham Shui Po Card Shop AFL Final Eight Weekly (32P)',
      },
      city: 'Hong Kong - Sham Shui Po',
      countryCode: 'HK',
      timezone: 'Asia/Hong_Kong',
      lat: 22.3307,
      lng: 114.1622,
      venueAddress: '深水埗長沙灣道226號金華大廈2樓',
      organizerId: 'org-hk-ssp-cardshop',
      status: 'LIVE_PULSING',
      checkedInPlayers: 32,
      maxPlayers: 32,
      stadiumCount: 4,
      homeRegion: 'GLOBAL_HK',
      startsOffsetMs: -90 * 60_000,
      tournamentId: 'hk-ssp-afl-32',
      joinCode: 'SSP8-K4M7',
    },
    {
      id: 'pin-hk-kt-rr-6',
      name: '觀塘小店 6 人單循環切磋賽',
      localeNames: {
        'zh-HK': '觀塘小店 6 人單循環切磋賽',
        en: 'Kwun Tong Store 6P Single Round-Robin Clash',
      },
      city: 'Hong Kong - Kwun Tong',
      countryCode: 'HK',
      timezone: 'Asia/Hong_Kong',
      lat: 22.3119,
      lng: 114.2259,
      venueAddress: '觀塘開源道68號觀塘廣場2樓M28室',
      organizerId: 'org-hk-mk-official',
      status: 'LIVE_PULSING',
      checkedInPlayers: 6,
      maxPlayers: 6,
      stadiumCount: 3,
      homeRegion: 'GLOBAL_HK',
      startsOffsetMs: -90 * 60_000,
      tournamentId: 'hk-kt-rr-6',
      joinCode: 'KT06-RR3A',
    },
    {
      id: 'pin-hk-mk-ranked-live',
      name: '旺角週五限時排位賽 (LIVE)',
      localeNames: {
        'zh-HK': '旺角週五限時排位賽 (LIVE)',
        en: 'Mong Kok Friday Timed Ranked Queue (LIVE)',
      },
      city: 'Hong Kong - Mong Kok',
      countryCode: 'HK',
      timezone: 'Asia/Hong_Kong',
      lat: 22.3204,
      lng: 114.1708,
      venueAddress: '旺角彌敦道582號信和中心14樓',
      organizerId: 'org-hk-mk-official',
      status: 'LIVE_PULSING',
      checkedInPlayers: 12,
      maxPlayers: 24,
      stadiumCount: 4,
      homeRegion: 'GLOBAL_HK',
      startsOffsetMs: -75 * 60_000,
      tournamentId: 'hk-mk-ranked-live',
      joinCode: 'MK12-TR8L',
    },
    {
      id: 'pin-hk-wc-sunday',
      name: '港島灣仔 CX Expand 6格特訓賽',
      localeNames: {
        'zh-HK': '港島灣仔 CX Expand 6格特訓賽',
        en: 'Wan Chai CX Expand 6-Slot Invitational',
      },
      city: 'Hong Kong - Wan Chai',
      countryCode: 'HK',
      timezone: 'Asia/Hong_Kong',
      lat: 22.2783,
      lng: 114.1747,
      venueAddress: '灣仔莊士敦道181號大有商場3樓',
      organizerId: 'org-hk-wc-league',
      status: 'REGISTRATION_OPEN',
      checkedInPlayers: 8,
      maxPlayers: 32,
      stadiumCount: 3,
      homeRegion: 'GLOBAL_HK',
      startsOffsetMs: 24 * 3_600_000,
      tournamentId: 'hk-wc-cx-open',
      joinCode: 'HKWC-CX26',
    },
    {
      id: 'pin-sz-futian-live',
      name: '深圳福田華強北 3on3 極限積分賽',
      localeNames: {
        'zh-CN': '深圳福田华强北 3on3 极限积分赛',
        'zh-HK': '深圳福田華強北 3on3 極限積分賽',
        en: 'Shenzhen Futian X-Series 3on3 Cup',
      },
      city: 'Shenzhen',
      countryCode: 'CN',
      timezone: 'Asia/Shanghai',
      lat: 22.5431,
      lng: 114.0579,
      venueAddress: '深圳市福田區華強北路賽格廣場4樓',
      organizerId: 'org-sz-futian-shop',
      status: 'LIVE_PULSING',
      checkedInPlayers: 32,
      maxPlayers: 48,
      stadiumCount: 6,
      homeRegion: 'CN_MAINLAND',
      startsOffsetMs: -3_600_000,
      tournamentId: 'cn-sz-open-32',
      joinCode: 'SZ32-F6N8',
    },
    {
      id: 'pin-sz-nanshan-checkin',
      name: '深圳南山海岸城週末瑞士輪交流賽',
      localeNames: {
        'zh-CN': '深圳南山海岸城周末瑞士轮交流赛',
        en: 'Shenzhen Nanshan Weekend Swiss Clash',
      },
      city: 'Shenzhen',
      countryCode: 'CN',
      timezone: 'Asia/Shanghai',
      lat: 22.5333,
      lng: 113.9304,
      venueAddress: '深圳市南山區海岸城購物中心西座B1',
      organizerId: 'org-sz-nanshan-to',
      status: 'CHECK_IN',
      checkedInPlayers: 26,
      maxPlayers: 32,
      stadiumCount: 4,
      homeRegion: 'CN_MAINLAND',
      startsOffsetMs: 25 * 60_000,
    },
    {
      id: 'pin-gz-tianhe-open',
      name: '廣州天河大灣區陀螺公開賽 (Split-Start DE)',
      localeNames: {
        'zh-CN': '广州天河大湾区陀螺公开赛',
        en: 'Guangzhou Tianhe Greater Bay Area Open',
      },
      city: 'Guangzhou',
      countryCode: 'CN',
      timezone: 'Asia/Shanghai',
      lat: 23.1353,
      lng: 113.3248,
      venueAddress: '廣州市天河區天河路正佳廣場5樓',
      organizerId: 'org-gz-tianhe-shop',
      status: 'REGISTRATION_OPEN',
      checkedInPlayers: 41,
      maxPlayers: 64,
      stadiumCount: 5,
      homeRegion: 'CN_MAINLAND',
      startsOffsetMs: 48 * 3_600_000,
    },
    {
      id: 'pin-jp-akiba-live',
      name: '東京秋葉原 B4 公式 3on3 G2 錦標賽 (16強 8U+8L 復活甲)',
      localeNames: {
        ja: '秋葉原B4公式3on3 G2トーナメント (Top 16 8U+8L)',
        'zh-HK': '東京秋葉原 B4 公式 3on3 G2 錦標賽 (16強 8U+8L 復活甲)',
        en: 'Tokyo Akihabara B4 Official 3on3 G2 Cup (Top 16 8U+8L)',
      },
      city: 'Tokyo - Akihabara',
      countryCode: 'JP',
      timezone: 'Asia/Tokyo',
      lat: 35.6984,
      lng: 139.7731,
      venueAddress: '東京都千代田区外神田1-15-16 ラジオ会館6F',
      organizerId: 'org-jp-akiba-official',
      status: 'LIVE_PULSING',
      checkedInPlayers: 32,
      maxPlayers: 64,
      stadiumCount: 8,
      homeRegion: 'GLOBAL_HK',
      startsOffsetMs: -75 * 60_000,
      tournamentId: 'jp-akiba-16u8l',
      joinCode: 'JP16-A8K2',
    },
    {
      id: 'pin-jp-ikebukuro-reg',
      name: '東京池袋 UX-20 新環境交流公開賽',
      localeNames: {
        ja: '池袋 UX-20 ニューメタオープン',
        en: 'Tokyo Ikebukuro UX-20 Meta Open',
      },
      city: 'Tokyo - Ikebukuro',
      countryCode: 'JP',
      timezone: 'Asia/Tokyo',
      lat: 35.7295,
      lng: 139.7109,
      venueAddress: '東京都豊島区東池袋1-23-5',
      organizerId: 'org-jp-akiba-official',
      status: 'REGISTRATION_OPEN',
      checkedInPlayers: 38,
      maxPlayers: 64,
      stadiumCount: 6,
      homeRegion: 'GLOBAL_HK',
      startsOffsetMs: 30 * 3_600_000,
    },
    {
      id: 'pin-jp-osaka-checkin',
      name: '大阪日本橋關西極限盃 Kansai X-Cup',
      localeNames: {
        ja: '大阪日本橋 関西エクストリームカップ',
        en: 'Osaka Nipponbashi Kansai X-Cup',
      },
      city: 'Osaka',
      countryCode: 'JP',
      timezone: 'Asia/Tokyo',
      lat: 34.6617,
      lng: 135.5059,
      venueAddress: '大阪府大阪市浪速区日本橋4-10-2',
      organizerId: 'org-jp-osaka-official',
      status: 'CHECK_IN',
      checkedInPlayers: 46,
      maxPlayers: 48,
      stadiumCount: 6,
      homeRegion: 'GLOBAL_HK',
      startsOffsetMs: 20 * 60_000,
    },
    {
      id: 'pin-th-bkk-iconsiam',
      name: '曼谷 ICONSIAM GP Final 東南亞總決賽 (64人 Top 16)',
      localeNames: {
        th: 'Bangkok ICONSIAM GP Final',
        'zh-HK': '曼谷 ICONSIAM GP Final 東南亞總決賽 (64人 Top 16)',
        en: 'Bangkok ICONSIAM GP Final (SEA Championship 64P)',
      },
      city: 'Bangkok',
      countryCode: 'TH',
      timezone: 'Asia/Bangkok',
      lat: 13.7267,
      lng: 100.5101,
      venueAddress: 'ICONSIAM 6F Attraction Hall, Charoen Nakhon Rd',
      organizerId: 'org-th-bkk-iconsiam',
      status: 'LIVE_PULSING',
      checkedInPlayers: 64,
      maxPlayers: 64,
      stadiumCount: 12,
      homeRegion: 'GLOBAL_HK',
      startsOffsetMs: -3 * 3_600_000,
      tournamentId: 'th-bkk-gp-64',
      joinCode: 'TH64-B8K5',
    },
    {
      id: 'pin-tw-taipei-ximen',
      name: '台北西門萬年 3on3 復活甲排位賽',
      localeNames: {
        'zh-TW': '台北西門萬年 3on3 復活甲排位賽',
        en: 'Taipei Ximending 3on3 Split-Start Ranked',
      },
      city: 'Taipei',
      countryCode: 'TW',
      timezone: 'Asia/Taipei',
      lat: 25.0422,
      lng: 121.5081,
      venueAddress: '台北市萬華區西寧南路70號萬年商業大樓4樓',
      organizerId: 'org-tw-taipei-official',
      status: 'LIVE_PULSING',
      checkedInPlayers: 32,
      maxPlayers: 48,
      stadiumCount: 6,
      homeRegion: 'GLOBAL_HK',
      startsOffsetMs: -50 * 60_000,
      tournamentId: 'tw-tpe-open-32',
      joinCode: 'TW32-X7M4',
    },
    {
      id: 'pin-tw-taipei-syntrend',
      name: '台北三創週末 CX 專場挑戰賽',
      localeNames: {
        'zh-TW': '台北三創週末 CX 專場挑戰賽',
        en: 'Taipei Syntrend CX Series Challenge',
      },
      city: 'Taipei',
      countryCode: 'TW',
      timezone: 'Asia/Taipei',
      lat: 25.0454,
      lng: 121.5313,
      venueAddress: '台北市中正區市民大道三段2號三創生活園區6樓',
      organizerId: 'org-hk-wc-league',
      status: 'REGISTRATION_OPEN',
      checkedInPlayers: 22,
      maxPlayers: 32,
      stadiumCount: 4,
      homeRegion: 'GLOBAL_HK',
      startsOffsetMs: 36 * 3_600_000,
    },
    {
      id: 'pin-sg-suntec-checkin',
      name: '新加坡 Suntec City 3on3 地區公開賽',
      localeNames: {
        en: 'Singapore Suntec City 3on3 Regional Open',
        'zh-HK': '新加坡 Suntec City 3on3 地區公開賽',
      },
      city: 'Singapore',
      countryCode: 'SG',
      timezone: 'Asia/Singapore',
      lat: 1.2935,
      lng: 103.8572,
      venueAddress: 'Suntec City Mall Tower 3 #02-410',
      organizerId: 'org-sg-suntec',
      status: 'CHECK_IN',
      checkedInPlayers: 48,
      maxPlayers: 64,
      stadiumCount: 6,
      homeRegion: 'GLOBAL_HK',
      startsOffsetMs: 15 * 60_000,
    },
    {
      id: 'pin-kr-seoul-live',
      name: '首爾龍山 I-Park Beyblade X 冠軍賽',
      localeNames: {
        ko: '서울 용산 아이파크 베이블레이드 X 챔피언십',
        en: 'Seoul Yongsan I-Park Beyblade X Championship',
      },
      city: 'Seoul',
      countryCode: 'KR',
      timezone: 'Asia/Seoul',
      lat: 37.5298,
      lng: 126.9648,
      venueAddress: 'Yongsan I-Park Mall Living Park 6F, Seoul',
      organizerId: 'org-kr-seoul',
      status: 'LIVE_PULSING',
      checkedInPlayers: 32,
      maxPlayers: 48,
      stadiumCount: 8,
      homeRegion: 'GLOBAL_HK',
      startsOffsetMs: -40 * 60_000,
      tournamentId: 'kr-seoul-gp-32',
      joinCode: 'KR32-S5P9',
    },
    {
      id: 'pin-my-kl-open',
      name: '吉隆坡 Pavilion 3on3 交流公開賽',
      localeNames: {
        en: 'Kuala Lumpur Pavilion 3on3 Open',
        'zh-HK': '吉隆坡 Pavilion 3on3 交流公開賽',
      },
      city: 'Kuala Lumpur',
      countryCode: 'MY',
      timezone: 'Asia/Kuala_Lumpur',
      lat: 3.1489,
      lng: 101.7133,
      venueAddress: 'Pavilion KL Level 6 Tokyo Street',
      organizerId: 'org-my-kl',
      status: 'REGISTRATION_OPEN',
      checkedInPlayers: 27,
      maxPlayers: 32,
      stadiumCount: 4,
      homeRegion: 'GLOBAL_HK',
      startsOffsetMs: 26 * 3_600_000,
    },
    {
      id: 'pin-us-la-open',
      name: 'Los Angeles Little Tokyo 3on3 West Coast Open',
      localeNames: {
        en: 'Los Angeles Little Tokyo 3on3 West Coast Open',
        'zh-HK': '洛杉磯小東京 3on3 美西公開賽',
      },
      city: 'Los Angeles',
      countryCode: 'US',
      timezone: 'America/Los_Angeles',
      lat: 34.0505,
      lng: -118.2398,
      venueAddress: '319 E 2nd St #204, Los Angeles, CA 90012',
      organizerId: 'org-us-la',
      status: 'REGISTRATION_OPEN',
      checkedInPlayers: 51,
      maxPlayers: 64,
      stadiumCount: 6,
      homeRegion: 'GLOBAL_HK',
      startsOffsetMs: 12 * 3_600_000,
    },
    {
      id: 'pin-uk-london-checkin',
      name: 'London Stratford UK 3on3 Qualifier',
      localeNames: {
        en: 'London Stratford UK 3on3 Qualifier',
        'zh-HK': '倫敦 Stratford 英國資格賽',
      },
      city: 'London',
      countryCode: 'GB',
      timezone: 'Europe/London',
      lat: 51.5416,
      lng: -0.0033,
      venueAddress: 'Westfield Stratford City, Montfichet Rd, London E20',
      organizerId: 'org-uk-london',
      status: 'CHECK_IN',
      checkedInPlayers: 29,
      maxPlayers: 32,
      stadiumCount: 4,
      homeRegion: 'GLOBAL_HK',
      startsOffsetMs: 30 * 60_000,
    },
    {
      id: 'pin-au-sydney-open',
      name: 'Sydney Haymarket ANZ 3on3 Masters',
      localeNames: {
        en: 'Sydney Haymarket ANZ 3on3 Masters',
        'zh-HK': '悉尼 Haymarket 澳紐 3on3 大師賽',
      },
      city: 'Sydney',
      countryCode: 'AU',
      timezone: 'Australia/Sydney',
      lat: -33.8794,
      lng: 151.2043,
      venueAddress: 'Market City Level 3, 9-13 Hay St, Haymarket NSW',
      organizerId: 'org-au-sydney',
      status: 'REGISTRATION_OPEN',
      checkedInPlayers: 24,
      maxPlayers: 32,
      stadiumCount: 4,
      homeRegion: 'GLOBAL_HK',
      startsOffsetMs: 18 * 3_600_000,
    },
  ];

  const pins: Record<string, GlobalTournamentPin> = {};
  for (const item of raw) {
    const org = organizers[item.organizerId]!;
    pins[item.id] = {
      id: item.id,
      name: item.name,
      localeNames: item.localeNames,
      location: { datum: 'WGS84', lng: item.lng, lat: item.lat },
      isoCountry: item.countryCode,
      ianaTimezone: item.timezone,
      organizerId: org.organizerId,
      trustTier: org.tier,
      status: item.status,
      startsAtUtc: nowUtc + item.startsOffsetMs,
      lastHeartbeatAtUtc: nowUtc,
      heartbeatTtlMs: DEFAULT_HEARTBEAT_TTL_MS,
      checkedInPlayers: item.checkedInPlayers,
      maxPlayers: item.maxPlayers,
      venueTags: org.venueTags,
      homeRegion: item.homeRegion,
      city: item.city,
      countryCode: item.countryCode,
      timezone: item.timezone,
      lat: item.lat,
      lng: item.lng,
      venueAddress: item.venueAddress,
      stadiumCount: item.stadiumCount,
      languages: org.languages,
      region: inferRegionFromCountry(item.countryCode),
      organizerName: org.name,
      tournamentId: item.tournamentId,
      joinCode: item.joinCode,
    };
  }
  return pins;
}

function build8SeedDiscussions(
  mkTournament: TournamentRecord,
  nowUtc: number,
): DiscussionPost[] {
  const top8 = mkTournament.topCutBracket?.seededPlayerIds ?? [];
  const seed1Id = top8[0] ?? 'hk-mk-gp-35-p01';
  const seed3Id = top8[2] ?? 'hk-mk-gp-35-p03';
  const seed1Reg = mkTournament.deckRegistrations.find((r) => r.playerId === seed1Id);
  const seed3Reg = mkTournament.deckRegistrations.find((r) => r.playerId === seed3Id);
  const seed1SnapId = seed1Reg?.phase2Snapshot?.snapshotId ?? seed1Reg?.phase1Snapshot?.snapshotId ?? 'deck-seed-1';
  const seed3SnapId = seed3Reg?.phase2Snapshot?.snapshotId ?? seed3Reg?.phase1Snapshot?.snapshotId ?? 'deck-seed-3';

  return [
    {
      postId: 'disc-01',
      targetType: 'PART',
      targetId: 'ux20-glory-valkyrie',
      targetLabel: 'UX-20 榮耀戰神 (Glory Valkyrie)',
      authorId: 'hk-mk-gp-35-p01',
      authorName: '阿軒 Hin (MK_HinX)',
      body: '今場旺角 35 人賽實測 UX-20 榮耀戰神配 E 軸同 W 軸都極穩！2 格一體設計唔使裝棘輪（系統已鎖死禁裝外置棘輪同 Tr/Op），慳返條 9-60 / 1-60 俾另外兩隻陀螺用，3on3 構築彈性大幅提升。',
      embeddedComboPartIds: ['ux20-glory-valkyrie', 'bit-e'],
      createdAt: new Date(nowUtc - 52 * 60_000).toISOString(),
      moderationTraceId: 'seed-wx-sec-01',
      reportCount: 0,
    },
    {
      postId: 'disc-02',
      targetType: 'PART',
      targetId: 'ux20-glory-valkyrie',
      targetLabel: 'UX-20 榮耀戰神 (Glory Valkyrie)',
      authorId: 'hk-mk-gp-35-p04',
      authorName: '嘉豪 Ho (Shatin_CXLab)',
      body: '打內戰嘅時候 W 軸（楔軸）食住中心位好難俾烈鯊 7-60LR 撞飛，但如果對手換咗 CX-13 Bahamut Blitz 6 格高重量衝擊，建議第二階段重填窗口改換 E 軸拼逆轉持久。',
      embeddedComboPartIds: ['ux20-glory-valkyrie', 'bit-w'],
      createdAt: new Date(nowUtc - 41 * 60_000).toISOString(),
      moderationTraceId: 'seed-wx-sec-02',
      reportCount: 0,
    },
    {
      postId: 'disc-03',
      targetType: 'TOURNAMENT',
      targetId: 'hk-mk-gp-35',
      targetLabel: '香港旺角 Beyblade X 3on3 公開賽 (35人實戰賽)',
      authorId: 'org-hk-mk-official',
      authorName: '旺角陀螺道場主裁判',
      body: '35 人開 5 輪瑞士輪（85 場對戰）接 Split-Start DE Top 8（4上位復活甲 + 4下位單敗）真係完美！所有 4-1 選手零冤死全數入圍，而家上位決賽同下位 R2 已經派發去 Stadium 1–3 開打！',
      createdAt: new Date(nowUtc - 35 * 60_000).toISOString(),
      moderationTraceId: 'seed-wx-sec-03',
      reportCount: 0,
    },
    {
      postId: 'disc-04',
      targetType: 'TOURNAMENT',
      targetId: 'hk-mk-gp-35',
      targetLabel: '香港旺角 Beyblade X 3on3 公開賽 (35人實戰賽)',
      authorId: 'hk-mk-gp-35-p02',
      authorName: '家樂 Lok (Kowloon_Shark)',
      body: '上位半決賽 2 爆冷跌落 LR2-1 消耗咗復活甲 💔，好彩有交叉防重賽路線唔使即刻再撞同一個人！睇下下位賽可唔可以一穿三殺返入總決賽觸發 Bracket Reset。',
      createdAt: new Date(nowUtc - 22 * 60_000).toISOString(),
      moderationTraceId: 'seed-wx-sec-04',
      reportCount: 0,
    },
    {
      postId: 'disc-05',
      targetType: 'DECK',
      targetId: seed1SnapId,
      targetLabel: 'Seed #1 晉級 Top Cut 公開配裝單 (Phase 2)',
      authorId: seed1Id,
      authorName: 'Seed #1 選手複盤',
      body: '瑞士輪暗牌完咗之後，八強公開換牌窗口我決定將原本套 3 格進攻換入 6 格 CX-13 Bahamut Blitz 1-60LR，專門針對上位組多數人帶嘅帝皇轟烈 W 9-70H，上位半決賽靠一次 Xtreme +3 直接收官！',
      embeddedDeckSnapshotId: seed1SnapId,
      embeddedComboPartIds: [
        'cx-chip-bahamut',
        'cx13-metal-blitz',
        'cx13-over-break',
        'cx-assist-knuckle',
        'ratchet-1-60',
        'bit-lr',
      ],
      createdAt: new Date(nowUtc - 18 * 60_000).toISOString(),
      moderationTraceId: 'seed-wx-sec-05',
      reportCount: 0,
    },
    {
      postId: 'disc-06',
      targetType: 'DECK',
      targetId: seed3SnapId,
      targetLabel: 'Seed #3 Top Cut 反制配裝單 (Phase 2)',
      authorId: seed3Id,
      authorName: 'Seed #3 選手心得',
      body: '見八強名單咁多低重心的烈鯊 7-60LR，我 Phase 2 換咗 CX-20 Phoenix Force 9-60FB 加 UX-20 榮耀戰神 E，抗擊飛能力超強，啱啱成功守住上位復活甲殺入 Upper Final！',
      embeddedDeckSnapshotId: seed3SnapId,
      embeddedComboPartIds: [
        'cx-chip-phoenix',
        'cx20-metal-force',
        'cx20-over-wing',
        'cx-assist-wall',
        'ratchet-9-60',
        'bit-fb',
      ],
      createdAt: new Date(nowUtc - 14 * 60_000).toISOString(),
      moderationTraceId: 'seed-wx-sec-06',
      reportCount: 0,
    },
    {
      postId: 'disc-07',
      targetType: 'PART',
      targetId: 'ux16-clock-mirage',
      targetLabel: 'UX-16 時鐘幻影 (Clock Mirage)',
      authorId: 'hk-mk-gp-35-p15',
      authorName: '思翰 Hon (TaiPo_Clock)',
      body: '提提各位新手：時鐘幻影只可以配簡易棘輪（4-55 / 9-65 / 3-85 / M-65 / M-85），裝 9-60 或者 Tr/Op 係違規嘅！今次用 4-55B 實測持久力仍然係 T1 水準。',
      embeddedComboPartIds: ['ux16-clock-mirage', 'ratchet-4-55', 'bit-b'],
      createdAt: new Date(nowUtc - 11 * 60_000).toISOString(),
      moderationTraceId: 'seed-wx-sec-07',
      reportCount: 0,
    },
    {
      postId: 'disc-08',
      targetType: 'MATCHUP',
      targetId: 'blade:glory-valkyrie+bit:e::vs::blade:shark-scale+ratchet:7-60+bit:lr',
      targetLabel: 'UX-20 榮耀戰神 E vs 烈鯊鱗甲 7-60LR',
      authorId: 'hk-mk-gp-35-p05',
      authorName: '俊傑 Kit (CWB_Xtreme)',
      body: '呢組對局關鍵喺前 5 秒！烈鯊 7-60LR 一定要大斜角發射搶第一下 Xtreme 軌衝擊（Over/Xtreme 拎 2-3 分），拖入中後段就會俾榮耀戰神 E 軸穩定 Spin +1 收割。',
      embeddedComboPartIds: ['ux14-shark-scale', 'ratchet-7-60', 'bit-lr'],
      createdAt: new Date(nowUtc - 6 * 60_000).toISOString(),
      moderationTraceId: 'seed-wx-sec-08',
      reportCount: 0,
    },
  ];
}

export function createSeedSnapshot(nowUtc: number = Date.now()): ArenaStoreSnapshot {
  const organizers = buildOrganizers(nowUtc);

  const mkBuild = buildSeedTournament({
    id: 'hk-mk-gp-35',
    joinCode: 'MK35-X9A2',
    name: '香港旺角 Beyblade X 3on3 公開賽 (35人實戰賽)',
    city: 'Hong Kong - Mong Kok',
    countryCode: 'HK',
    timezone: 'Asia/Hong_Kong',
    venueAddress: '旺角彌敦道582號信和中心14樓',
    lat: 22.3193,
    lng: 114.1694,
    stadiumCount: 4,
    seatCap: 48,
    onSiteFeeNote: 'HK$80 現場 FPS / PayMe',
    matchFormat: '3ON3_4_7',
    organizerId: 'org-hk-mk-official',
    organizerBladerId: 'bld_hk_nam_mk',
    pinId: 'pin-hk-mk-gp-35',
    bladers: HK_BLADERS_35.map((b, idx) =>
      idx === 12 ? { name: '阿朗 Participant', handle: 'qa_player' } : b,
    ),
    linkedBladerIds: {
      'hk-mk-gp-35-p03': 'bld_jp_tokyomo',
      'hk-mk-gp-35-p10': 'bld_hk_nam_mk',
      'hk-mk-gp-35-p13': 'bld_hk_qa_player',
      'hk-mk-gp-35-p23': 'bld_hk_lamh',
    },
    swissRounds: 5,
    topCutConfig: {
      format: 'SPLIT_START_DE',
      upperCount: 4,
      lowerCount: 4,
      grandFinalsPolicy: 'BRACKET_RESET',
      advantageType: 'POINT_PLUS_ONE',
    },
    seedNumber: 20260401,
    baseTimeMs: nowUtc,
    swapCount: 3,
    completeTopCutMatchIds: ['US1', 'US2', 'LR1-1', 'LR1-2'],
    liveFirstBoutMatchId: 'UF',
    liveSyncEventSeq: 1,
    clubId: 'club-hk-kowloon',
    eventTier: 'G1',
    storeId: 'store-hk-mk-beylab',
    extraJudges: [
      {
        judgeId: 'judge-asst-benj',
        displayName: '副裁判 Benj (桌 3–4)',
        role: 'ASSISTANT_JUDGE',
        assignedTables: [3, 4],
        inviteCode: 'JDG-BENJ',
        joinedAt: new Date(nowUtc - 3 * 3_600_000).toISOString(),
        isAlsoPlayer: false,
        bladerId: 'bld_hk_benj',
      },
    ],
  });

  const sspBuild = buildSeedTournament({
    id: 'hk-ssp-afl-32',
    joinCode: 'SSP8-K4M7',
    name: '深水埗卡店 AFL Final Eight 週賽 (固定9場首輪復活甲)',
    city: 'Hong Kong - Sham Shui Po',
    countryCode: 'HK',
    timezone: 'Asia/Hong_Kong',
    venueAddress: '深水埗長沙灣道226號金華大廈2樓',
    lat: 22.3307,
    lng: 114.1622,
    stadiumCount: 4,
    seatCap: 32,
    onSiteFeeNote: 'HK$60 現場現金 / PayMe',
    matchFormat: '3ON3_4_4',
    organizerId: 'org-hk-ssp-cardshop',
    pinId: 'pin-hk-ssp-afl-32',
    bladers: HK_SSP_BLADERS_32,
    swissRounds: 5,
    topCutConfig: {
      format: 'AFL_FINAL_EIGHT',
      upperCount: 4,
      lowerCount: 4,
      grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
      advantageType: 'ORDER_PRIORITY',
    },
    seedNumber: 20260402,
    baseTimeMs: nowUtc - 180_000,
    swapCount: 2,
    completeTopCutMatchIds: ['QF1', 'QF2', 'EF1', 'EF2'],
  });

  // Live 16-player 8U+8L Split-Start DE Showcase in Tokyo Akihabara!
  const jpAkibaBuild = buildSeedTournament({
    id: 'jp-akiba-16u8l',
    joinCode: 'JP16-A8K2',
    name: '東京秋葉原 B4 公式 3on3 G2 錦標賽 (16強 8U+8L 復活甲)',
    city: 'Tokyo - Akihabara',
    countryCode: 'JP',
    timezone: 'Asia/Tokyo',
    venueAddress: '東京都千代田区外神田1-15-16 ラジオ会館6F',
    lat: 35.6984,
    lng: 139.7731,
    stadiumCount: 8,
    seatCap: 64,
    onSiteFeeNote: '¥1,500 B4 Counter Entry',
    matchFormat: '3ON3_4_7',
    organizerId: 'org-jp-akiba-official',
    organizerBladerId: 'bld_jp_tokyomo',
    pinId: 'pin-jp-akiba-live',
    bladers: JP_AKIBA_BLADERS_32,
    linkedBladerIds: {
      'jp-akiba-16u8l-p01': 'bld_jp_tokyomo',
    },
    swissRounds: 5,
    topCutConfig: {
      format: 'SPLIT_START_DE',
      upperCount: 8,
      lowerCount: 8,
      grandFinalsPolicy: 'BRACKET_RESET',
      advantageType: 'POINT_PLUS_ONE',
    },
    seedNumber: 20260405,
    baseTimeMs: nowUtc - 240_000,
    swapCount: 3,
    completeTopCutMatchIds: ['UQF1', 'UQF2', 'UQF3', 'UQF4', 'LR1-1', 'LR1-2', 'LR1-3', 'LR1-4'],
    liveFirstBoutMatchId: 'US1',
    liveSyncEventSeq: 2,
  });

  // Live 64-player Bangkok ICONSIAM GP Final (Top 16 8U+8L)
  const thBkkBuild = buildSeedTournament({
    id: 'th-bkk-gp-64',
    joinCode: 'TH64-B8K5',
    name: '曼谷 ICONSIAM GP Final 東南亞總決賽 (64人 Top 16)',
    city: 'Bangkok',
    countryCode: 'TH',
    timezone: 'Asia/Bangkok',
    venueAddress: 'ICONSIAM 6F Attraction Hall, Charoen Nakhon Rd',
    lat: 13.7267,
    lng: 100.5101,
    stadiumCount: 12,
    seatCap: 64,
    onSiteFeeNote: '฿350 SEA GP Registration',
    matchFormat: '3ON3_4_7',
    organizerId: 'org-th-bkk-iconsiam',
    pinId: 'pin-th-bkk-iconsiam',
    bladers: buildBangkok64Bladers(),
    swissRounds: 5,
    topCutConfig: {
      format: 'SPLIT_START_DE',
      upperCount: 8,
      lowerCount: 8,
      grandFinalsPolicy: 'BRACKET_RESET',
      advantageType: 'POINT_PLUS_ONE',
    },
    seedNumber: 20260406,
    baseTimeMs: nowUtc - 300_000,
    swapCount: 3,
    completeTopCutMatchIds: ['UQF1', 'UQF2', 'UQF3', 'UQF4', 'LR1-1', 'LR1-2', 'LR1-3', 'LR1-4'],
    liveFirstBoutMatchId: 'US1',
    liveSyncEventSeq: 3,
  });

  // Live 32-player Taipei Ximending Open
  const twTpeBuild = buildSeedTournament({
    id: 'tw-tpe-open-32',
    joinCode: 'TW32-X7M4',
    name: '台北西門萬年 3on3 復活甲排位賽',
    city: 'Taipei',
    countryCode: 'TW',
    timezone: 'Asia/Taipei',
    venueAddress: '台北市萬華區西寧南路70號萬年商業大樓4樓',
    lat: 25.0422,
    lng: 121.5081,
    stadiumCount: 6,
    seatCap: 48,
    onSiteFeeNote: 'NT$250 現場報名',
    matchFormat: '3ON3_4_7',
    organizerId: 'org-tw-taipei-official',
    pinId: 'pin-tw-taipei-ximen',
    bladers: TW_TAIPEI_BLADERS_32,
    swissRounds: 5,
    topCutConfig: {
      format: 'SPLIT_START_DE',
      upperCount: 4,
      lowerCount: 4,
      grandFinalsPolicy: 'BRACKET_RESET',
      advantageType: 'POINT_PLUS_ONE',
    },
    seedNumber: 20260407,
    baseTimeMs: nowUtc - 360_000,
    swapCount: 3,
    completeTopCutMatchIds: ['US1', 'US2', 'LR1-1', 'LR1-2'],
    liveFirstBoutMatchId: 'UF',
    liveSyncEventSeq: 4,
  });

  // Live 32-player Shenzhen Futian X-Series Cup
  const cnSzBuild = buildSeedTournament({
    id: 'cn-sz-open-32',
    joinCode: 'SZ32-F6N8',
    name: '深圳福田華強北 3on3 極限積分賽',
    city: 'Shenzhen',
    countryCode: 'CN',
    timezone: 'Asia/Shanghai',
    venueAddress: '深圳市福田區華強北路賽格廣場4樓',
    lat: 22.5431,
    lng: 114.0579,
    stadiumCount: 6,
    seatCap: 48,
    onSiteFeeNote: '¥50 現場微信 / 支付寶',
    matchFormat: '3ON3_4_7',
    organizerId: 'org-sz-futian-shop',
    pinId: 'pin-sz-futian-live',
    bladers: CN_SZ_BLADERS_32,
    swissRounds: 5,
    topCutConfig: {
      format: 'SPLIT_START_DE',
      upperCount: 4,
      lowerCount: 4,
      grandFinalsPolicy: 'BRACKET_RESET',
      advantageType: 'POINT_PLUS_ONE',
    },
    seedNumber: 20260408,
    baseTimeMs: nowUtc - 420_000,
    swapCount: 2,
    completeTopCutMatchIds: ['US1', 'US2', 'LR1-1', 'LR1-2'],
    liveFirstBoutMatchId: 'UF',
    liveSyncEventSeq: 5,
  });

  // Live 32-player Seoul Yongsan I-Park Championship
  const krSeoulBuild = buildSeedTournament({
    id: 'kr-seoul-gp-32',
    joinCode: 'KR32-S5P9',
    name: '首爾龍山 I-Park Beyblade X 冠軍賽',
    city: 'Seoul',
    countryCode: 'KR',
    timezone: 'Asia/Seoul',
    venueAddress: 'Yongsan I-Park Mall Living Park 6F, Seoul',
    lat: 37.5298,
    lng: 126.9648,
    stadiumCount: 8,
    seatCap: 48,
    onSiteFeeNote: '₩15,000 On-Site Check-In',
    matchFormat: '3ON3_4_7',
    organizerId: 'org-kr-seoul',
    pinId: 'pin-kr-seoul-live',
    bladers: KR_SEOUL_BLADERS_32,
    swissRounds: 5,
    topCutConfig: {
      format: 'SPLIT_START_DE',
      upperCount: 4,
      lowerCount: 4,
      grandFinalsPolicy: 'BRACKET_RESET',
      advantageType: 'POINT_PLUS_ONE',
    },
    seedNumber: 20260409,
    baseTimeMs: nowUtc - 480_000,
    swapCount: 2,
    completeTopCutMatchIds: ['US1', 'US2', 'LR1-1', 'LR1-2'],
    liveFirstBoutMatchId: 'UF',
    liveSyncEventSeq: 6,
  });

  // Completed MOMO Cup S1 (18-player 5R Swiss w/ composite score -> Top 8 SE + 季軍賽)
  const momoBuild = buildSeedTournament({
    id: 'hk-momo-s1-18',
    joinCode: 'MM18-S1A2',
    name: '霸旋陀螺 MOMO杯 S1 爭霸戰 (18人5輪瑞士 → 8強 + 季軍賽)',
    city: 'Hong Kong - Mong Kok',
    countryCode: 'HK',
    timezone: 'Asia/Hong_Kong',
    venueAddress: '旺角彌敦道582號信和中心14樓',
    lat: 22.3193,
    lng: 114.1694,
    stadiumCount: 4,
    seatCap: 24,
    onSiteFeeNote: 'HK$70 MOMO杯 S1 現場報名',
    matchFormat: '3ON3_4_4',
    organizerId: 'org-hk-mk-official',
    organizerBladerId: 'bld_hk_nam_mk',
    pinId: 'pin-hk-mk-gp-35',
    pinIdOverride: null,
    bladers: MOMO_S1_BLADERS_18.map((b, idx) =>
      idx === 1
        ? { name: 'Benj', handle: 'benj_hk' }
        : idx === 12
          ? { name: '阿朗 Participant', handle: 'qa_player' }
          : b,
    ),
    linkedBladerIds: {
      'hk-momo-s1-18-p02': 'bld_hk_benj',
      'hk-momo-s1-18-p13': 'bld_hk_qa_player',
    },
    clubId: 'club-hk-kowloon',
    eventTier: 'S1',
    storeId: 'store-hk-mk-beylab',
    swissRounds: 5,
    topCutConfig: {
      format: 'SINGLE_ELIM',
      upperCount: 8,
      lowerCount: 0,
      grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
      advantageType: 'POINT_PLUS_ONE',
      includeThirdPlace: true,
    },
    seedNumber: 20260403,
    baseTimeMs: nowUtc - 24 * 3_600_000,
    swapCount: 2,
    completeTopCutMatchIds: [],
    completeEntireBracket: true,
  });

  // Completed UX10 Timed Ranked ELO (19 players -> #19 撅 0-0 unqualified -> Top 8 SE + 季軍賽)
  const ux10Build = buildCompletedUx10TimedRankedTournament(nowUtc);

  // v4 Live 6-player HK store Single Round-Robin (Round 3 of 5 live)
  const ktRrRaw = buildSeedRoundRobinTournament(nowUtc, {
    deckArchetypes: DECK_ARCHETYPES,
    buildSimulatedMatchEvents,
  });
  const ktRrBuild = { ...ktRrRaw, liveSyncEvents: [] as SyncMatchEvent[] };

  // v4 Live 12-player Mong Kok Timed Ranked Queue Pool (8 QUEUED, 2 RESTING, 2 IN_MATCH on Table 1)
  const mkRankedLiveRaw = buildSeedLiveTimedRankedTournament(nowUtc, {
    deckArchetypes: DECK_ARCHETYPES,
    buildSimulatedMatchEvents,
  });
  const mkRankedLiveBuild = { ...mkRankedLiveRaw, liveSyncEvents: [] as SyncMatchEvent[] };

  // v5 Upcoming REGISTRATION_OPEN HK event (backs pin-hk-wc-sunday)
  const hkWcOpenTournament = buildSeedUpcomingHkEvent(nowUtc, DECK_ARCHETYPES);
  const hkWcOpenBuild = {
    tournament: hkWcOpenTournament,
    glickoOutcomes: [] as Glicko2MatchOutcome[],
    liveSyncEvents: [] as SyncMatchEvent[],
  };

  const allBuilds = [
    mkBuild,
    sspBuild,
    ktRrBuild,
    mkRankedLiveBuild,
    hkWcOpenBuild,
    momoBuild,
    ux10Build,
    jpAkibaBuild,
    thBkkBuild,
    twTpeBuild,
    cnSzBuild,
    krSeoulBuild,
  ];

  // Compute Glicko-2 ratings across all players from completed matches
  const baseRatings = new Map<string, Glicko2Rating>();
  for (const b of allBuilds) {
    for (const p of b.tournament.players) {
      baseRatings.set(p.playerId, createDefaultGlicko2Rating(p.playerId));
    }
  }
  const updatedRatings = updateGlicko2Ratings(
    baseRatings,
    allBuilds.flatMap((b) => b.glickoOutcomes),
  );
  const glickoRatings: Record<string, Glicko2Rating> = {};
  for (const [playerId, rating] of updatedRatings.entries()) {
    glickoRatings[playerId] = {
      ...rating,
      rating: Number(rating.rating.toFixed(1)),
      rd: Number(rating.rd.toFixed(1)),
      volatility: Number(rating.volatility.toFixed(5)),
    };
  }

  const globePins = build18GlobePins(organizers, nowUtc);
  const discussions = build8SeedDiscussions(mkBuild.tournament, nowUtc);
  const baseUsers = buildSeedUsers(nowUtc);
  const users = buildV5SeedUsers(baseUsers, nowUtc);
  const stores = build520OpenDataStores(nowUtc);
  const sparringBeacons = build6ActiveSparringBeacons(nowUtc);
  const leaderboardEntries = buildSeedCommunityLeaderboard();
  const { clubs, clubMembers, clubAnnouncements, clubJoinRequests } = buildV5SeedClubs(nowUtc);
  const { refereeProfiles, witnessBookings } = buildV5SeedReferees(nowUtc);

  const tournamentsMap: Record<string, TournamentRecord> = {};
  for (const b of allBuilds) {
    tournamentsMap[b.tournament.id] = b.tournament;
  }

  return {
    schemaVersion: 1,
    updatedAt: new Date(nowUtc).toISOString(),
    tournaments: tournamentsMap,
    organizers,
    globePins,
    discussions,
    ugcReports: [],
    ugcBlocks: [],
    glickoRatings,
    syncEvents: allBuilds.flatMap((b) => b.liveSyncEvents),
    conflicts: [],
    users,
    sessions: {},
    stores,
    sparringBeacons,
    leaderboardEntries,
    leaderboardPendingSubmissions: [],
    clubs,
    clubMembers,
    clubAnnouncements,
    clubJoinRequests,
    refereeProfiles,
    witnessBookings,
  };
}

/**
 * Pure production initial snapshot (`SEED_MODE=production`).
 * Retains the 630 real Hong Kong & global Beyblade shop directory while starting
 * with zero demo tournaments, zero virtual bladers, and zero fake clubs.
 */
export function createProductionInitialSnapshot(nowUtc: number = Date.now()): ArenaStoreSnapshot {
  return {
    schemaVersion: 1,
    updatedAt: new Date(nowUtc).toISOString(),
    tournaments: {},
    organizers: {},
    globePins: {},
    discussions: [],
    ugcReports: [],
    ugcBlocks: [],
    glickoRatings: {},
    syncEvents: [],
    conflicts: [],
    users: {},
    sessions: {},
    accountLinkCodes: {},
    stores: build520OpenDataStores(nowUtc),
    sparringBeacons: [],
    leaderboardEntries: [],
    leaderboardPendingSubmissions: [],
    clubs: [],
    clubMembers: [],
    clubAnnouncements: [],
    clubJoinRequests: [],
    refereeProfiles: [],
    witnessBookings: [],
  };
}
