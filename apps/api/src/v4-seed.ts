import {
  computeCommunityLeaderboardPoints,
  createDeckRegistration,
  createStadiumPool,
  dispatchNextMatches,
  generateRoundRobinSchedule,
  getActiveDeckSnapshotForPhase,
  lockPhase1Decks,
  startStadiumMatch,
  submitDraftDeck,
  type BeyComboInput,
  type CommunityEventTier,
  type Glicko2MatchOutcome,
  type JudgeAssignment,
  type MatchEvent as DomainMatchEvent,
  type MatchLedgerConfig,
  type MatchSide,
  type PlayerDeckRegistration,
  type RoundRobinMatchResult,
} from '@beyblade-x/domain';
import type {
  CommunityLeaderboardEntry,
  CommunityLeaderboardResultEntry,
  LeaderboardRegionCode,
  MatchLedgerRecord,
  TimedRankedActiveMatch,
  TimedRankedConfigRecord,
  TimedRankedMatchRecord,
  TimedRankedQueueEntry,
  TournamentPlayer,
  TournamentRecord,
} from './types.js';

export type SeedDeckArchetype = {
  readonly id: string;
  readonly name: string;
  readonly slots: [BeyComboInput, BeyComboInput, BeyComboInput];
};

export type SimulatedMatchBuilder = (params: {
  config: MatchLedgerConfig;
  forcedWinnerSide?: MatchSide;
  p1Bias?: number;
  baseTimeMs: number;
  actorId: string;
  rng: () => number;
}) => {
  events: DomainMatchEvent[];
  reduced: {
    winnerId: string | null;
    p1Score: number;
    p2Score: number;
  };
};

function createLocalSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildDefaultJudges(
  createdAt: string,
  headJudgeBladerId?: string | null,
): JudgeAssignment[] {
  return [
    {
      judgeId: 'judge-head',
      displayName: '主裁判 Head Judge',
      role: 'HEAD_JUDGE',
      assignedTables: 'ALL',
      joinedAt: createdAt,
      bladerId: headJudgeBladerId ?? null,
    },
  ];
}

const KT_RR_BLADERS_6: ReadonlyArray<{ name: string; handle: string }> = [
  { name: '觀塘阿森 Sam', handle: 'kt_sam_x' },
  { name: '藍田阿樂 Lok', handle: 'lt_lok_shark' },
  { name: '牛頭角阿峰 Fung', handle: 'ntk_fung_cx' },
  { name: '秀茂坪阿晴 Ching', handle: 'smp_ching_rod' },
  { name: '油塘阿哲 Zhe', handle: 'yt_zhe_blitz' },
  { name: '九龍灣阿朗 Long', handle: 'klb_long_wolf' },
];

const MK_RANKED_LIVE_BLADERS_12: ReadonlyArray<{ name: string; handle: string }> = [
  { name: 'Benj', handle: 'benj_hk' },
  { name: '粘粘', handle: 'niannian_hk' },
  { name: 'sam神教教主', handle: 'sam_cult_hk' },
  { name: '火柴 Match', handle: 'match_hk' },
  { name: '旺角阿謙 Him', handle: 'mk_him_elo' },
  { name: '太子阿俊 Chun', handle: 'pe_chun_x' },
  { name: '油麻地阿豪 Ho', handle: 'ymt_ho_ux20' },
  { name: '深水埗阿康 Hong', handle: 'ssp_hong_elo' },
  { name: '沙田阿凱 Hoi', handle: 'st_hoi_cx13' },
  { name: '荃灣阿銘 Ming', handle: 'tw_ming_rush' },
  { name: '將軍澳阿澤 Chak', handle: 'tko_chak_spin' },
  { name: '銅鑼灣阿希 Hei', handle: 'cwb_hei_over' },
];

/**
 * Seeds `hk-kt-rr-6`: 6-player Hong Kong store Single Round-Robin ("觀塘小店 6 人單循環切磋賽"),
 * LIVE in progress at Round 3 of 5 (R1 & R2 finished, R3 Table 1 finished, R3 Tables 2-3 live/pending).
 */
export function buildSeedRoundRobinTournament(
  nowUtc: number,
  deps: {
    deckArchetypes: readonly SeedDeckArchetype[];
    buildSimulatedMatchEvents: SimulatedMatchBuilder;
  },
): {
  tournament: TournamentRecord;
  glickoOutcomes: Glicko2MatchOutcome[];
} {
  const id = 'hk-kt-rr-6';
  const joinCode = 'KT06-RR3A';
  const rng = createLocalSeededRng(20260410);
  const createdAt = new Date(nowUtc - 2 * 3_600_000).toISOString();
  const lockIso = new Date(nowUtc - 90 * 60_000).toISOString();

  const ktBladerMap: Record<string, string> = {
    kt_sam_x: 'bld_hk_kt_sam',
    lt_lok_shark: 'bld_hk_lt_lok',
    ntk_fung_cx: 'bld_hk_ntk_fung',
    klb_long_wolf: 'bld_hk_klb_long',
  };

  const players: TournamentPlayer[] = KT_RR_BLADERS_6.map((b, idx) => ({
    playerId: `${id}-p${String(idx + 1).padStart(2, '0')}`,
    userId: ktBladerMap[b.handle],
    bladerId: ktBladerMap[b.handle],
    name: b.name,
    handle: b.handle,
    initialSeed: idx + 1,
    droppedAfterRound: null,
    checkedIn: true,
    checkedInAt: lockIso,
    checkInTicketCode: `CHK-KT06-${String(idx + 1).padStart(2, '0')}`,
    registeredAt: createdAt,
  }));

  let regs: PlayerDeckRegistration[] = players.map((p, idx) => {
    const reg = createDeckRegistration({
      registrationId: `reg-${p.playerId}`,
      tournamentId: id,
      playerId: p.playerId,
      visibilityPolicy: 'CLOSED_SWISS_OPEN_TOPCUT',
    });
    const arch = deps.deckArchetypes[idx % deps.deckArchetypes.length]!;
    return submitDraftDeck(reg, arch.slots).registration;
  });
  regs = lockPhase1Decks(regs, lockIso).registrations;
  const regMap = new Map(regs.map((r) => [r.playerId, r]));

  const roundRobinRounds = generateRoundRobinSchedule(
    players.map((p) => p.playerId),
    { targetScore: 4, matchIdPrefix: `${id}-RR` },
  );

  const matchLedgers: Record<string, MatchLedgerRecord> = {};
  const roundRobinResults: RoundRobinMatchResult[] = [];
  const glickoOutcomes: Glicko2MatchOutcome[] = [];

  const skillByPlayer = new Map<string, number>();
  players.forEach((p, idx) => {
    skillByPlayer.set(p.playerId, 0.7 - idx * 0.08);
  });

  for (const round of roundRobinRounds) {
    for (const pairing of round.pairings) {
      const p1Snap = getActiveDeckSnapshotForPhase(regMap.get(pairing.p1Id)!, 'PHASE_1_SWISS');
      const p2Snap = getActiveDeckSnapshotForPhase(regMap.get(pairing.p2Id)!, 'PHASE_1_SWISS');
      const config: MatchLedgerConfig = {
        matchId: pairing.matchId,
        p1Id: pairing.p1Id,
        p2Id: pairing.p2Id,
        p1DeckSnapshotId: p1Snap.snapshotId,
        p2DeckSnapshotId: p2Snap.snapshotId,
        targetScore: pairing.targetScore,
      };

      // Complete all of Rounds 1 & 2, plus Table 1 of Round 3 (leaving R3 Tables 2 & 3 live/pending)
      const shouldComplete =
        round.round <= 2 || (round.round === 3 && pairing.tableNumber === 1);

      if (shouldComplete) {
        const s1 = skillByPlayer.get(pairing.p1Id) ?? 0.5;
        const s2 = skillByPlayer.get(pairing.p2Id) ?? 0.5;
        const p1Bias = Math.max(0.25, Math.min(0.75, 0.5 + (s1 - s2)));
        const sim = deps.buildSimulatedMatchEvents({
          config,
          p1Bias,
          baseTimeMs: nowUtc - (4 - round.round) * 1_200_000 + pairing.tableNumber * 45_000,
          actorId: pairing.tableNumber <= 2 ? 'judge-asst-kt' : 'judge-head',
          rng,
        });
        matchLedgers[pairing.matchId] = {
          matchId: pairing.matchId,
          phase: 'ROUND_ROBIN',
          round: round.round,
          roundLabel: `單循環 第 ${round.round} 輪 · 桌號 #${pairing.tableNumber}`,
          tableNumber: pairing.tableNumber,
          config,
          events: sim.events,
        };
        const winnerId = sim.reduced.winnerId!;
        roundRobinResults.push({
          matchId: pairing.matchId,
          round: round.round,
          p1Id: pairing.p1Id,
          p2Id: pairing.p2Id,
          winnerId,
          p1Points: sim.reduced.p1Score,
          p2Points: sim.reduced.p2Score,
        });
        glickoOutcomes.push({ p1Id: pairing.p1Id, p2Id: pairing.p2Id, winnerId });
      } else {
        matchLedgers[pairing.matchId] = {
          matchId: pairing.matchId,
          phase: 'ROUND_ROBIN',
          round: round.round,
          roundLabel: `單循環 第 ${round.round} 輪 · 桌號 #${pairing.tableNumber}`,
          tableNumber: pairing.tableNumber,
          config,
          events: [],
        };
      }
    }
  }

  let stadiums = createStadiumPool(
    Array.from({ length: 3 }, (_, i) => ({
      stadiumId: `${id}-S${i + 1}`,
      name: `Stadium ${i + 1}`,
    })),
  );

  // Dispatch remaining Round 3 matches (Tables 2 & 3) onto stadiums
  const round3 = roundRobinRounds.find((r) => r.round === 3)!;
  const completedIds = new Set(roundRobinResults.map((r) => r.matchId));
  const pendingR3 = round3.pairings.filter((p) => !completedIds.has(p.matchId));
  stadiums = dispatchNextMatches(
    stadiums,
    pendingR3.map((p) => ({
      matchId: p.matchId,
      p1Id: p.p1Id,
      p2Id: p.p2Id,
      priority: 50 - p.tableNumber,
      readySinceIso: new Date(nowUtc - 4 * 60_000).toISOString(),
    })),
    new Date(nowUtc - 2 * 60_000).toISOString(),
  ).stadiums;

  const firstActiveStadium = stadiums.find((s) => s.status === 'CALLED');
  if (firstActiveStadium) {
    stadiums = startStadiumMatch(stadiums, firstActiveStadium.stadiumId, 'judge-asst-kt');
  }

  const judges: JudgeAssignment[] = [
    ...buildDefaultJudges(createdAt, 'bld_hk_nam_mk'),
    {
      judgeId: 'judge-asst-kt',
      displayName: '副裁判 阿偉 (桌 1–2)',
      role: 'ASSISTANT_JUDGE',
      assignedTables: [1, 2],
      inviteCode: 'JDG-KT12',
      joinedAt: lockIso,
      isAlsoPlayer: false,
      bladerId: null,
    },
    {
      judgeId: 'judge-asst-kt-benj',
      displayName: '協作副裁判 Benj (桌 3)',
      role: 'ASSISTANT_JUDGE',
      assignedTables: [3],
      inviteCode: 'JDG-KTB3',
      joinedAt: lockIso,
      isAlsoPlayer: false,
      bladerId: 'bld_hk_benj',
    },
  ];

  const tournament: TournamentRecord = {
    id,
    joinCode,
    visibility: 'PUBLIC_GLOBE',
    name: '觀塘小店 6 人單循環切磋賽',
    city: 'Hong Kong - Kwun Tong',
    countryCode: 'HK',
    timezone: 'Asia/Hong_Kong',
    venueAddress: '觀塘開源道68號觀塘廣場2樓M28室',
    lat: 22.3119,
    lng: 114.2259,
    status: 'SWISS',
    currentPhase: 'PHASE_1_SWISS',
    entryStage: 'ROUND_ROBIN',
    matchFormat: '3ON3_4_4',
    swissRounds: roundRobinRounds.length,
    currentSwissRound: 3,
    topCutConfig: {
      format: 'SINGLE_ELIM',
      upperCount: 0,
      lowerCount: 0,
      grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
      advantageType: 'POINT_PLUS_ONE',
    },
    deckVisibility: 'CLOSED_SWISS_OPEN_TOPCUT',
    stadiumCount: 3,
    seatCap: 6,
    waitlist: [],
    checkInDeadline: lockIso,
    onSiteFeeNote: 'HK$50 觀塘小店單循環切磋 · 全員交手 5 輪',
    startsAt: createdAt,
    creationMode: 'CUSTOM',
    registrationMode: 'ADVANCE_SIGNUP',
    clubId: 'club-hk-kt-xtreme',
    eventTier: 'S1',
    storeId: 'store-hk-kt-xclub',
    wizardConfig: null,
    makespanEstimate: null,
    organizerId: 'org-hk-mk-official',
    organizerBladerId: 'bld_hk_nam_mk',
    pinId: 'pin-hk-kt-rr-6',
    createdAt,
    updatedAt: new Date(nowUtc).toISOString(),
    players,
    swissRoundRecords: [],
    roundRobinRounds,
    roundRobinResults,
    judges,
    correctionRequests: [],
    topCutBracket: null,
    stadiums,
    deckRegistrations: regs,
    matchLedgers,
  };

  return { tournament, glickoOutcomes };
}

/**
 * Seeds `hk-mk-ranked-live`: "旺角週五限時排位賽 (LIVE)" with 12 checked-in players,
 * 4 total tables, 2 players `IN_MATCH` on Table 1, 8 in `QUEUED`, 2 in `RESTING`,
 * and 18 completed ranked matches so live ELO standings and auto-matchmaking work immediately!
 */
export function buildSeedLiveTimedRankedTournament(
  nowUtc: number,
  deps: {
    deckArchetypes: readonly SeedDeckArchetype[];
    buildSimulatedMatchEvents: SimulatedMatchBuilder;
  },
): {
  tournament: TournamentRecord;
  glickoOutcomes: Glicko2MatchOutcome[];
} {
  const id = 'hk-mk-ranked-live';
  const joinCode = 'MK12-TR8L';
  const rng = createLocalSeededRng(20260412);
  const createdAt = new Date(nowUtc - 2 * 3_600_000).toISOString();
  const lockIso = new Date(nowUtc - 75 * 60_000).toISOString();
  const timedRankedConfig: TimedRankedConfigRecord = {
    initialRating: 1500,
    maxDelta: 21,
    minValidMatches: 5,
    durationMinutes: 90,
  };

  const mkRankedBladerMap: Record<string, string> = {
    benj_hk: 'bld_hk_benj',
    niannian_hk: 'bld_hk_niannian',
    sam_cult_hk: 'bld_hk_sam_cult',
    match_hk: 'bld_hk_match',
  };

  const players: TournamentPlayer[] = MK_RANKED_LIVE_BLADERS_12.map((b, idx) => ({
    playerId: `${id}-p${String(idx + 1).padStart(2, '0')}`,
    userId: mkRankedBladerMap[b.handle],
    bladerId: mkRankedBladerMap[b.handle],
    name: b.name,
    handle: b.handle,
    initialSeed: idx + 1,
    droppedAfterRound: null,
    checkedIn: true,
    checkedInAt: lockIso,
    checkInTicketCode: `CHK-MKTR-${String(idx + 1).padStart(2, '0')}`,
    registeredAt: createdAt,
  }));

  let regs: PlayerDeckRegistration[] = players.map((p, idx) => {
    const reg = createDeckRegistration({
      registrationId: `reg-${p.playerId}`,
      tournamentId: id,
      playerId: p.playerId,
      visibilityPolicy: 'CLOSED_SWISS_OPEN_TOPCUT',
    });
    const arch = deps.deckArchetypes[idx % deps.deckArchetypes.length]!;
    return submitDraftDeck(reg, arch.slots).registration;
  });
  regs = lockPhase1Decks(regs, lockIso).registrations;
  const regMap = new Map(regs.map((r) => [r.playerId, r]));

  const skillByPlayer = new Map<string, number>();
  players.forEach((p, idx) => {
    skillByPlayer.set(p.playerId, 0.72 - (idx / 12) * 0.42);
  });

  const matchLedgers: Record<string, MatchLedgerRecord> = {};
  const timedRankedMatches: TimedRankedMatchRecord[] = [];
  const glickoOutcomes: Glicko2MatchOutcome[] = [];

  // 3 completed circle waves across 12 players = 18 completed ranked matches (3 matches each)
  let seq = 0;
  for (let wave = 0; wave < 3; wave++) {
    const order = [0];
    for (let k = 1; k < 12; k++) {
      order.push(((k - 1 + wave) % 11) + 1);
    }
    for (let table = 0; table < 6; table++) {
      seq += 1;
      const p1 = players[order[table]!]!;
      const p2 = players[order[11 - table]!]!;
      const matchId = `${id}-TR-${String(seq).padStart(2, '0')}`;
      const playedAtMs = nowUtc - 55 * 60_000 + seq * 150_000;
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
      const p1Bias = Math.max(0.25, Math.min(0.75, 0.5 + (s1 - s2) * 0.85));
      const sim = deps.buildSimulatedMatchEvents({
        config,
        p1Bias,
        baseTimeMs: playedAtMs,
        actorId: `judge-table-${(table % 4) + 1}`,
        rng,
      });

      matchLedgers[matchId] = {
        matchId,
        phase: 'TIMED_RANKED',
        round: wave + 1,
        roundLabel: `排位賽 #${seq}`,
        tableNumber: (table % 4) + 1,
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

  // Active live match on Table 1 between p01 (Benj) and p02 (粘粘)
  const activeMatchId = `${id}-TR-19`;
  const activeP1 = players[0]!;
  const activeP2 = players[1]!;
  const activeStartedAt = new Date(nowUtc - 2 * 60_000).toISOString();
  const activeP1Snap = getActiveDeckSnapshotForPhase(regMap.get(activeP1.playerId)!, 'PHASE_1_SWISS');
  const activeP2Snap = getActiveDeckSnapshotForPhase(regMap.get(activeP2.playerId)!, 'PHASE_1_SWISS');

  matchLedgers[activeMatchId] = {
    matchId: activeMatchId,
    phase: 'TIMED_RANKED',
    round: 4,
    roundLabel: '排位賽 #19 · 桌號 #1',
    tableNumber: 1,
    config: {
      matchId: activeMatchId,
      p1Id: activeP1.playerId,
      p2Id: activeP2.playerId,
      p1DeckSnapshotId: activeP1Snap.snapshotId,
      p2DeckSnapshotId: activeP2Snap.snapshotId,
      targetScore: 4,
    },
    events: [],
  };

  const timedRankedActiveMatches: TimedRankedActiveMatch[] = [
    {
      matchId: activeMatchId,
      tableNumber: 1,
      p1Id: activeP1.playerId,
      p2Id: activeP2.playerId,
      startedAt: activeStartedAt,
    },
  ];

  // Queue state: 2 IN_MATCH (p01, p02 on Table 1), 8 QUEUED (p03..p10), 2 RESTING (p11, p12)
  const timedRankedQueue: Record<string, TimedRankedQueueEntry> = {};
  players.forEach((p, idx) => {
    if (idx === 0 || idx === 1) {
      timedRankedQueue[p.playerId] = {
        status: 'IN_MATCH',
        queuedAtMs: null,
        activeMatchId,
        activeTableNumber: 1,
      };
    } else if (idx >= 2 && idx <= 9) {
      timedRankedQueue[p.playerId] = {
        status: 'QUEUED',
        queuedAtMs: nowUtc - (10 - idx) * 35_000,
        activeMatchId: null,
        activeTableNumber: null,
      };
    } else {
      timedRankedQueue[p.playerId] = {
        status: 'RESTING',
        queuedAtMs: null,
        activeMatchId: null,
        activeTableNumber: null,
      };
    }
  });

  let stadiums = createStadiumPool(
    Array.from({ length: 4 }, (_, i) => ({
      stadiumId: `${id}-S${i + 1}`,
      name: `Stadium ${i + 1}`,
    })),
  );
  stadiums = dispatchNextMatches(
    stadiums,
    [
      {
        matchId: activeMatchId,
        p1Id: activeP1.playerId,
        p2Id: activeP2.playerId,
        priority: 90,
        readySinceIso: activeStartedAt,
      },
    ],
    activeStartedAt,
  ).stadiums;
  stadiums = startStadiumMatch(stadiums, `${id}-S1`, 'judge-asst-mk');

  const judges: JudgeAssignment[] = [
    ...buildDefaultJudges(createdAt, 'bld_hk_nam_mk'),
    {
      judgeId: 'judge-asst-mk',
      displayName: '副裁判 卓楠 (桌 1–2)',
      role: 'ASSISTANT_JUDGE',
      assignedTables: [1, 2],
      inviteCode: 'JDG-MK12',
      joinedAt: lockIso,
      isAlsoPlayer: false,
      bladerId: 'bld_hk_nam_mk',
    },
  ];

  const tournament: TournamentRecord = {
    id,
    joinCode,
    visibility: 'PUBLIC_GLOBE',
    name: '旺角週五限時排位賽 (LIVE)',
    city: 'Hong Kong - Mong Kok',
    countryCode: 'HK',
    timezone: 'Asia/Hong_Kong',
    venueAddress: '旺角彌敦道582號信和中心14樓',
    lat: 22.3204,
    lng: 114.1708,
    status: 'SWISS',
    currentPhase: 'PHASE_1_SWISS',
    entryStage: 'TIMED_RANKED_TO_TOPCUT',
    matchFormat: '1ON1_4',
    swissRounds: 0,
    currentSwissRound: 0,
    topCutConfig: {
      format: 'SINGLE_ELIM',
      upperCount: 8,
      lowerCount: 0,
      grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
      advantageType: 'POINT_PLUS_ONE',
      includeThirdPlace: true,
    },
    deckVisibility: 'CLOSED_SWISS_OPEN_TOPCUT',
    stadiumCount: 4,
    seatCap: 24,
    waitlist: [],
    checkInDeadline: lockIso,
    onSiteFeeNote: 'HK$60 旺角信和週五限時排位 · 滿 5 場計入有效 ELO',
    startsAt: createdAt,
    creationMode: 'CUSTOM',
    registrationMode: 'ONSITE_WALKIN',
    clubId: 'club-hk-kowloon',
    eventTier: 'G3',
    storeId: 'store-hk-mk-beylab',
    wizardConfig: null,
    makespanEstimate: null,
    organizerId: 'org-hk-mk-official',
    organizerBladerId: 'bld_hk_nam_mk',
    pinId: 'pin-hk-mk-ranked-live',
    createdAt,
    updatedAt: new Date(nowUtc).toISOString(),
    players,
    swissRoundRecords: [],
    timedRankedConfig,
    timedRankedMatches,
    timedRankedQueue,
    timedRankedActiveMatches,
    judges,
    correctionRequests: [],
    topCutBracket: null,
    stadiums,
    deckRegistrations: regs,
    matchLedgers,
  };

  return { tournament, glickoOutcomes };
}

/**
 * Seeds 18 realistic regional community leaderboard players across HK / TW / JP / SEA / CN,
 * with every result's points strictly calculated via `computeCommunityLeaderboardPoints`.
 */
export function buildSeedCommunityLeaderboard(): CommunityLeaderboardEntry[] {
  interface RawSeedEntry {
    playerName: string;
    handle: string;
    region: LeaderboardRegionCode;
    district: string;
    results: Array<{
      eventName: string;
      tier: CommunityEventTier;
      placement: number;
      date: string;
    }>;
  }

  const raw: RawSeedEntry[] = [
    // HK (6) — explicitly includes Benj (MOMO杯 S1 2nd place), 粘粘, sam神教教主, Jay, 火柴
    {
      playerName: 'Benj',
      handle: 'benj_hk',
      region: 'HK',
      district: '旺角 Mong Kok',
      results: [
        { eventName: '香港大灣區春季 GP 公開賽', tier: 'G1', placement: 2, date: '2026-03-22' },
        { eventName: '旺角信和 3on3 G2 月賽', tier: 'G2', placement: 1, date: '2026-03-08' },
        { eventName: '霸旋陀螺 MOMO杯 S1 爭霸戰', tier: 'S1', placement: 2, date: '2026-02-28' },
        { eventName: '深水埗戰神卡店 G3 交流賽', tier: 'G3', placement: 1, date: '2026-02-15' },
      ],
    },
    {
      playerName: '粘粘',
      handle: 'niannian_hk',
      region: 'HK',
      district: '深水埗 Sham Shui Po',
      results: [
        { eventName: '香港大灣區春季 GP 公開賽', tier: 'G1', placement: 1, date: '2026-03-22' },
        { eventName: '深水埗 AFL Final Eight 週賽', tier: 'G2', placement: 2, date: '2026-03-14' },
        { eventName: '霸旋陀螺 MOMO杯 S1 爭霸戰', tier: 'S1', placement: 1, date: '2026-02-28' },
      ],
    },
    {
      playerName: 'sam神教教主',
      handle: 'sam_cult_hk',
      region: 'HK',
      district: '觀塘 Kwun Tong',
      results: [
        { eventName: '香港大灣區春季 GP 公開賽', tier: 'G1', placement: 3, date: '2026-03-22' },
        { eventName: '觀塘廣場 3on3 G2 挑戰賽', tier: 'G2', placement: 1, date: '2026-03-01' },
        { eventName: '12月5日 UX10 分屍賽', tier: 'G3', placement: 2, date: '2026-02-05' },
      ],
    },
    {
      playerName: 'Jay',
      handle: 'jay_hk_x',
      region: 'HK',
      district: '灣仔 Wan Chai',
      results: [
        { eventName: '港島灣仔 CX Expand G2 錦標賽', tier: 'G2', placement: 2, date: '2026-03-16' },
        { eventName: '香港大灣區春季 GP 公開賽', tier: 'G1', placement: 5, date: '2026-03-22' },
        { eventName: '霸旋陀螺 MOMO杯 S1 爭霸戰', tier: 'S1', placement: 3, date: '2026-02-28' },
        { eventName: '銅鑼灣 G3 週日交流賽', tier: 'G3', placement: 1, date: '2026-02-09' },
      ],
    },
    {
      playerName: '火柴',
      handle: 'match_hk',
      region: 'HK',
      district: '沙田 Sha Tin',
      results: [
        { eventName: '香港大灣區春季 GP 公開賽', tier: 'G1', placement: 4, date: '2026-03-22' },
        { eventName: '沙田新城市 G3 積分賽', tier: 'G3', placement: 1, date: '2026-03-10' },
        { eventName: '旺角信和 S1 週五快打', tier: 'S1', placement: 2, date: '2026-02-21' },
      ],
    },
    {
      playerName: '卓楠 Nam',
      handle: 'nam_mk',
      region: 'HK',
      district: '旺角 Mong Kok',
      results: [
        { eventName: '旺角信和 3on3 G2 月賽', tier: 'G2', placement: 3, date: '2026-03-08' },
        { eventName: '港島灣仔 CX Expand G2 錦標賽', tier: 'G2', placement: 4, date: '2026-03-16' },
        { eventName: '深水埗戰神卡店 G3 交流賽', tier: 'G3', placement: 2, date: '2026-02-15' },
      ],
    },

    // JP (4)
    {
      playerName: '東京阿莫 Tomo',
      handle: 'tokyomo_jp',
      region: 'JP',
      district: '東京 · 秋葉原',
      results: [
        { eventName: 'Tokyo Asia Cup GP 2026', tier: 'GP', placement: 2, date: '2026-03-20' },
        { eventName: '秋葉原 B4 公式 3on3 G1', tier: 'G1', placement: 1, date: '2026-03-02' },
        { eventName: '大阪日本橋 G2 公開賽', tier: 'G2', placement: 2, date: '2026-02-14' },
      ],
    },
    {
      playerName: '秋葉原レン Ren',
      handle: 'akiba_ren',
      region: 'JP',
      district: '東京 · 千代田區',
      results: [
        { eventName: 'Tokyo Asia Cup GP 2026', tier: 'GP', placement: 1, date: '2026-03-20' },
        { eventName: '池袋 UX-20 G2 交流賽', tier: 'G2', placement: 1, date: '2026-02-26' },
      ],
    },
    {
      playerName: '大阪ユウト Yuto',
      handle: 'osaka_yuto',
      region: 'JP',
      district: '大阪 · 日本橋',
      results: [
        { eventName: 'Tokyo Asia Cup GP 2026', tier: 'GP', placement: 5, date: '2026-03-20' },
        { eventName: '大阪日本橋 G1 關西錦標賽', tier: 'G1', placement: 2, date: '2026-03-07' },
        { eventName: '京都 G3 週末賽', tier: 'G3', placement: 1, date: '2026-02-11' },
      ],
    },
    {
      playerName: '渋谷カイト Kaito',
      handle: 'shibuya_kaito',
      region: 'JP',
      district: '東京 · 澀谷',
      results: [
        { eventName: '秋葉原 B4 公式 3on3 G1', tier: 'G1', placement: 3, date: '2026-03-02' },
        { eventName: '渋谷 Parco G2 挑戰賽', tier: 'G2', placement: 1, date: '2026-02-20' },
      ],
    },

    // TW (3)
    {
      playerName: '西門阿傑 Howard',
      handle: 'ximen_howard',
      region: 'TW',
      district: '台北 · 西門町',
      results: [
        { eventName: '台北西門萬年 3on3 G1 春季大賽', tier: 'G1', placement: 1, date: '2026-03-18' },
        { eventName: '台北三創 CX 專場 G2 挑戰賽', tier: 'G2', placement: 2, date: '2026-02-24' },
        { eventName: '板橋 G3 交流賽', tier: 'G3', placement: 1, date: '2026-02-08' },
      ],
    },
    {
      playerName: '台中阿翔 Sean',
      handle: 'taichung_sean',
      region: 'TW',
      district: '台中 · 北區一中街',
      results: [
        { eventName: '台北西門萬年 3on3 G1 春季大賽', tier: 'G1', placement: 2, date: '2026-03-18' },
        { eventName: '台中一中街極限館 G2 月賽', tier: 'G2', placement: 1, date: '2026-03-03' },
      ],
    },
    {
      playerName: '高雄戰神 Mars',
      handle: 'kaohsiung_mars',
      region: 'TW',
      district: '高雄 · 前鎮夢時代',
      results: [
        { eventName: '台北西門萬年 3on3 G1 春季大賽', tier: 'G1', placement: 4, date: '2026-03-18' },
        { eventName: '高雄夢時代 G2 南台灣盃', tier: 'G2', placement: 1, date: '2026-02-19' },
        { eventName: '台南府城 S1 交流賽', tier: 'S1', placement: 1, date: '2026-02-02' },
      ],
    },

    // SEA (3)
    {
      playerName: 'Nattapon (BKK)',
      handle: 'bkk_nattapon',
      region: 'SEA',
      district: 'Bangkok · ICONSIAM',
      results: [
        { eventName: 'Bangkok ICONSIAM GP Final', tier: 'GP', placement: 3, date: '2026-03-21' },
        { eventName: 'Saphan Lek G1 Open', tier: 'G1', placement: 1, date: '2026-02-28' },
      ],
    },
    {
      playerName: 'WeiMing (SG)',
      handle: 'sg_weiming',
      region: 'SEA',
      district: 'Singapore · Suntec',
      results: [
        { eventName: 'Bangkok ICONSIAM GP Final', tier: 'GP', placement: 4, date: '2026-03-21' },
        { eventName: 'Suntec City G1 Regional', tier: 'G1', placement: 2, date: '2026-03-05' },
        { eventName: 'Orchard G3 Clash', tier: 'G3', placement: 1, date: '2026-02-14' },
      ],
    },
    {
      playerName: 'Kittisak (Siam)',
      handle: 'th_kittisak',
      region: 'SEA',
      district: 'Bangkok · Silom',
      results: [
        { eventName: 'Bangkok ICONSIAM GP Final', tier: 'GP', placement: 6, date: '2026-03-21' },
        { eventName: 'KL Pavilion SEA G2 Cup', tier: 'G2', placement: 1, date: '2026-03-01' },
        { eventName: 'Saphan Lek G3 Weekly', tier: 'G3', placement: 2, date: '2026-02-12' },
      ],
    },

    // CN (2)
    {
      playerName: '福田阿哲 Zhe',
      handle: 'sz_futian_zhe',
      region: 'CN',
      district: '深圳 · 福田華強北',
      results: [
        { eventName: '大灣區深圳福田 G1 公開賽', tier: 'G1', placement: 1, date: '2026-03-19' },
        { eventName: '廣州天河正佳 G2 聯賽', tier: 'G2', placement: 2, date: '2026-02-27' },
        { eventName: '南山海岸城 G3 交流賽', tier: 'G3', placement: 1, date: '2026-02-10' },
      ],
    },
    {
      playerName: '廣州天河阿浩',
      handle: 'gz_tianhe_hao',
      region: 'CN',
      district: '廣州 · 天河區',
      results: [
        { eventName: '大灣區深圳福田 G1 公開賽', tier: 'G1', placement: 3, date: '2026-03-19' },
        { eventName: '廣州天河正佳 G2 聯賽', tier: 'G2', placement: 1, date: '2026-02-27' },
        { eventName: '佛山極限 S1 切磋賽', tier: 'S1', placement: 1, date: '2026-02-04' },
      ],
    },
  ];

  const entries: CommunityLeaderboardEntry[] = raw.map((item) => {
    const recentResults: CommunityLeaderboardResultEntry[] = item.results.map((r) => ({
      eventName: r.eventName,
      tier: r.tier,
      placement: r.placement,
      points: computeCommunityLeaderboardPoints(r.tier, r.placement),
      date: r.date,
    }));
    const totalPoints = recentResults.reduce((sum, r) => sum + r.points, 0);
    return {
      rank: 0,
      playerName: item.playerName,
      handle: item.handle,
      region: item.region,
      district: item.district,
      totalPoints,
      validEventsCount: recentResults.length,
      verified: true,
      recentResults,
    };
  });

  entries.sort(
    (a, b) =>
      b.totalPoints - a.totalPoints ||
      b.validEventsCount - a.validEventsCount ||
      a.playerName.localeCompare(b.playerName),
  );
  entries.forEach((e, idx) => {
    e.rank = idx + 1;
  });

  return entries;
}
