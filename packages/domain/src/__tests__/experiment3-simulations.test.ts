import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

declare const console: { info: (...args: unknown[]) => void };
declare const setImmediate: (callback: () => void) => unknown;

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => {
    setImmediate(resolve);
  });
}
import {
  DEFAULT_PART_CATALOG,
  advanceBracketMatch,
  computeMetagameReport,
  computeSwissStandings,
  createBracket,
  createDeckRegistration,
  getActiveDeckSnapshotForPhase,
  getPlayedBracketMatchCount,
  getReadyBracketMatches,
  lockPhase1Decks,
  lockPhase2Decks,
  openPhase2UnlockWindow,
  pairSwissRound,
  reduceMatchEvents,
  submitDraftDeck,
  submitPhase2Deck,
  updateGlicko2Ratings,
  validateDeck3on3,
  type Deck3on3Input,
  type DeckSlotIndex,
  type FinishType,
  type Glicko2MatchOutcome,
  type MatchEvent,
  type SwissMatchResult,
  type SwissPlayerInput,
  type TelemetryMatchRecord,
  type TopCutConfig,
} from '../index.js';

/**
 * Curated pool of 100% legal 2026 Beyblade X 3on3 decks spanning ALL 2-to-6-slot topologies
 * (UX Expand 2-slot, Integrated Bit 2-slot, BX/UX/BX-Expand 3-slot, Clock Mirage Simple Ratchet,
 * CX Standard 4-5 slot, and 2026 CX Expand 6-slot).
 */
const LEGAL_3ON3_DECK_POOL: readonly Deck3on3Input['slots'][] = [
  [
    { partIds: ['ux20-glory-valkyrie', 'bit-e'] },
    { partIds: ['ux14-shark-scale', 'ratchet-7-60', 'bit-lr'] },
    { partIds: ['ux03-wizard-rod', 'ratchet-1-60', 'bit-h'] },
  ],
  [
    { partIds: ['ux14-shark-scale', 'ratchet-3-60', 'bit-nr'] },
    { partIds: ['ux03-wizard-rod', 'ratchet-1-60', 'bit-fb'] },
    {
      partIds: ['cx-chip-emperor', 'cx-main-blast', 'cx-assist-wheel', 'ratchet-9-70', 'bit-h'],
    },
  ],
  [
    { partIds: ['ux19-bullet-griffon', 'bit-w'] },
    { partIds: ['bx49-dran-strike', 'ratchet-4-50', 'bit-ff'] },
    { partIds: ['ux16-clock-mirage', 'ratchet-9-65', 'bit-b'] },
  ],
  [
    {
      partIds: [
        'cx-chip-bahamut',
        'cx13-metal-blitz',
        'cx13-over-break',
        'cx-assist-knuckle',
        'ratchet-1-50',
        'bit-i',
      ],
    },
    { partIds: ['ux21-hells-nether', 'bit-z'] },
    { partIds: ['ux08-silver-wolf', 'ratchet-9-60', 'bit-fb'] },
  ],
  [
    {
      partIds: [
        'cx-chip-phoenix',
        'cx20-metal-force',
        'cx20-over-wing',
        'cx-assist-heavy',
        'ratchet-m-65',
        'bit-mt',
      ],
    },
    { partIds: ['bx23-phoenix-wing', 'bit-tr'] },
    { partIds: ['ux22-vanish-lucifer', 'bit-ww'] },
  ],
  [
    {
      partIds: [
        'cx-chip-brachio',
        'cx18-metal-whip',
        'cx18-over-over',
        'cx-assist-wall',
        'ratchet-5-70',
        'bit-nr',
      ],
    },
    { partIds: ['cx-chip-pegasus', 'cx-main-blast', 'cx-assist-assault', 'bit-tr'] },
    { partIds: ['bx34-cobalt-dragoon', 'ratchet-5-60', 'bit-e'] },
  ],
  [
    { partIds: ['ux00-aero-pegasus', 'ratchet-3-60', 'bit-r'] },
    { partIds: ['ux11-impact-drake', 'ratchet-7-60', 'bit-lr'] },
    { partIds: ['ux16-clock-mirage', 'ratchet-m-85', 'bit-un'] },
  ],
  [
    { partIds: ['ux01-dran-buster', 'ratchet-1-60', 'bit-lf'] },
    { partIds: ['cx-chip-valkyrie', 'cx-main-volt', 'cx-assist-slash', 'ratchet-4-70', 'bit-v'] },
    { partIds: ['ux08-silver-wolf', 'bit-op'] },
  ],
];

const FINISH_CYCLE: readonly FinishType[] = ['SPIN', 'OVER', 'BURST', 'XTREME'];

/**
 * Deterministic fast PRNG (Mulberry32) driven by fast-check's seed so every run
 * is 100% shrinkable and reproducible.
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Independent naive reference calculator for OMW% (33% floor, Byes ignored) & Buchholz Cut-1
 * used to cross-check computeSwissStandings parity on every simulation.
 */
function referenceOmwAndBuchholz(
  playerIds: readonly string[],
  results: readonly SwissMatchResult[],
): Map<string, { matchPoints: number; omwPct: number; buchholzCut1: number }> {
  const wins = new Map<string, number>();
  const nonByeWins = new Map<string, number>();
  const nonByePlayed = new Map<string, number>();
  const opponents = new Map<string, string[]>();

  for (const id of playerIds) {
    wins.set(id, 0);
    nonByeWins.set(id, 0);
    nonByePlayed.set(id, 0);
    opponents.set(id, []);
  }

  for (const r of results) {
    if (r.isBye || r.p2Id === null) {
      wins.set(r.p1Id, (wins.get(r.p1Id) ?? 0) + 1);
      continue;
    }
    opponents.get(r.p1Id)!.push(r.p2Id);
    opponents.get(r.p2Id)!.push(r.p1Id);
    nonByePlayed.set(r.p1Id, (nonByePlayed.get(r.p1Id) ?? 0) + 1);
    nonByePlayed.set(r.p2Id, (nonByePlayed.get(r.p2Id) ?? 0) + 1);
    if (r.winnerId === r.p1Id) {
      wins.set(r.p1Id, (wins.get(r.p1Id) ?? 0) + 1);
      nonByeWins.set(r.p1Id, (nonByeWins.get(r.p1Id) ?? 0) + 1);
    } else {
      wins.set(r.p2Id, (wins.get(r.p2Id) ?? 0) + 1);
      nonByeWins.set(r.p2Id, (nonByeWins.get(r.p2Id) ?? 0) + 1);
    }
  }

  const out = new Map<string, { matchPoints: number; omwPct: number; buchholzCut1: number }>();
  for (const id of playerIds) {
    const opps = opponents.get(id)!;
    const mp = (wins.get(id) ?? 0) * 3;
    if (opps.length === 0) {
      out.set(id, { matchPoints: mp, omwPct: 0.33, buchholzCut1: 0 });
      continue;
    }
    let omwSum = 0;
    const oppPts: number[] = [];
    for (const opp of opps) {
      const played = nonByePlayed.get(opp) ?? 0;
      const nbw = nonByeWins.get(opp) ?? 0;
      const mwp = played === 0 ? 0.33 : Math.max(0.33, nbw / played);
      omwSum += mwp;
      oppPts.push((wins.get(opp) ?? 0) * 3);
    }
    oppPts.sort((a, b) => a - b);
    const bhCut1 = oppPts.length >= 2 ? oppPts.slice(1).reduce((s, x) => s + x, 0) : 0;
    out.set(id, { matchPoints: mp, omwPct: omwSum / opps.length, buchholzCut1: bhCut1 });
  }
  return out;
}

function simulateEventSourcedMatch(params: {
  matchId: string;
  p1Id: string;
  p2Id: string;
  p1SnapId: string;
  p2SnapId: string;
  rng: () => number;
  withAdvantageP1?: boolean;
}) {
  const { matchId, p1Id, p2Id, p1SnapId, p2SnapId, rng, withAdvantageP1 } = params;
  const config = {
    matchId,
    p1Id,
    p2Id,
    p1DeckSnapshotId: p1SnapId,
    p2DeckSnapshotId: p2SnapId,
    targetScore: 4,
    initialAdvantage: withAdvantageP1 ? { side: 'P1' as const, points: 1 } : undefined,
  };

  const events: MatchEvent[] = [];
  let seq = 1;
  let p1Score = withAdvantageP1 ? 1 : 0;
  let p2Score = 0;
  let boutIdx = 0;

  while (p1Score < 4 && p2Score < 4) {
    const p1Slot = ((boutIdx % 3) + 1) as DeckSlotIndex;
    const p2Slot = (((boutIdx + 1) % 3) + 1) as DeckSlotIndex;
    boutIdx++;

    // Occasionally inject RELAUNCH (~8%)
    if (rng() < 0.08) {
      events.push({
        eventId: `${matchId}-ev-${seq}`,
        seq,
        matchId,
        timestamp: `2026-12-15T10:${String(seq).padStart(2, '0')}:00Z`,
        actorId: 'J1',
        type: 'RELAUNCH',
        p1Slot,
        p2Slot,
        reason: 'Simultaneous ring-out',
      });
      seq++;
    }

    const winnerSide = rng() < 0.52 ? 'P1' : 'P2';
    const finishType = FINISH_CYCLE[Math.floor(rng() * FINISH_CYCLE.length)]!;
    const pts = finishType === 'SPIN' ? 1 : finishType === 'XTREME' ? 3 : 2;

    events.push({
      eventId: `${matchId}-ev-${seq}`,
      seq,
      matchId,
      timestamp: `2026-12-15T10:${String(seq).padStart(2, '0')}:10Z`,
      actorId: 'J1',
      type: 'BOUT_RECORDED',
      winnerSide,
      finishType,
      p1Slot,
      p2Slot,
      p1DeckSnapshotId: p1SnapId,
      p2DeckSnapshotId: p2SnapId,
    });
    seq++;

    // Occasionally inject misclick + UNDO_LAST (~5%)
    if (rng() < 0.05) {
      events.push({
        eventId: `${matchId}-ev-${seq}`,
        seq,
        matchId,
        timestamp: `2026-12-15T10:${String(seq).padStart(2, '0')}:15Z`,
        actorId: 'J1',
        type: 'UNDO_LAST',
        reason: 'Judge correction',
      });
      seq++;
      continue;
    }

    if (winnerSide === 'P1') p1Score += pts;
    else p2Score += pts;
  }

  events.push({
    eventId: `${matchId}-ev-${seq}`,
    seq,
    matchId,
    timestamp: `2026-12-15T10:59:59Z`,
    actorId: 'J1',
    type: 'MATCH_CONFIRMED',
    confirmedByRole: 'JUDGE',
  });

  const reduced = reduceMatchEvents(config, events);
  // Deterministic replay verification under reversed order
  const replayed = reduceMatchEvents(config, [...events].reverse());
  expect(replayed.stateHash).toBe(reduced.stateHash);
  expect(replayed.p1Score).toBe(reduced.p1Score);
  expect(replayed.p2Score).toBe(reduced.p2Score);
  expect(replayed.winnerId).toBe(reduced.winnerId);
  expect(reduced.status).toBe('COMPLETED');
  expect(reduced.winnerId).not.toBeNull();

  return reduced;
}

interface SimMetrics {
  totalSimulations: number;
  n35Simulations: number;
  n35ByRounds: Record<number, number>;
  totalSwissRounds: number;
  totalSwissMatches: number;
  totalTopCutMatches: number;
  totalEventSourcedMatches: number;
  totalBoutsReplayed: number;
  totalDropsSimulated: number;
  totalByesAssigned: number;
  gfResetTriggeredCount: number;
  illegalPairings: number;
  leakedHardwareExclusions: number;
  replayMismatches: number;
  tiebreakerParityMismatches: number;
}

function runMultiPhaseSimulation(
  params: {
    playerCount: number;
    swissRounds: number;
    topCutConfig: TopCutConfig;
    dropRate: number;
    seed: number;
    fullLedgerMode: boolean;
  },
  metrics: SimMetrics,
): void {
  const { playerCount, swissRounds, topCutConfig, dropRate, seed, fullLedgerMode } = params;
  const rng = mulberry32(seed);

  // 1. Create players & validate 3on3 decks (Phase 1 Lock)
  const players: SwissPlayerInput[] = [];
  const draftRegs = [];
  for (let i = 0; i < playerCount; i++) {
    const pid = `P${String(i + 1).padStart(3, '0')}`;
    players.push({ playerId: pid, initialSeed: i + 1, droppedAfterRound: null });
    const deck = LEGAL_3ON3_DECK_POOL[Math.floor(rng() * LEGAL_3ON3_DECK_POOL.length)]!;
    const check = validateDeck3on3({ slots: deck }, DEFAULT_PART_CATALOG);
    if (!check.valid) metrics.leakedHardwareExclusions++;
    expect(check.valid).toBe(true);
    let reg = createDeckRegistration({
      registrationId: `reg_${pid}`,
      tournamentId: `T_${seed}`,
      playerId: pid,
    });
    reg = submitDraftDeck(reg, deck).registration;
    draftRegs.push(reg);
  }

  const p1Locked = lockPhase1Decks(draftRegs, '2026-12-15T09:00:00Z');
  expect(p1Locked.autoDroppedPlayerIds).toHaveLength(0);
  const regMap = new Map(p1Locked.registrations.map((r) => [r.playerId, r]));

  // 2. Run Swiss Rounds with strict rematch, bye, and late-drop invariants
  const swissResults: SwissMatchResult[] = [];
  const playedPairs = new Set<string>();
  const byeSet = new Set<string>();
  const telemetryMatches: TelemetryMatchRecord[] = [];
  const glickoOutcomes: Glicko2MatchOutcome[] = [];

  const cutSize =
    topCutConfig.format === 'AFL_FINAL_EIGHT'
      ? 8
      : topCutConfig.upperCount + topCutConfig.lowerCount;

  for (let r = 1; r <= swissRounds; r++) {
    metrics.totalSwissRounds++;
    const paired = pairSwissRound({
      round: r,
      players,
      previousResults: swissResults,
      standingsOptions: { maxPointDiffPerMatch: 4 },
    });

    // Zero illegal pairings: no rematch fallback, no duplicate players, no dropped players, max 1 bye/player
    if (paired.rematchFallbackUsed) metrics.illegalPairings++;
    expect(paired.rematchFallbackUsed).toBe(false);

    const seenInRound = new Set<string>();
    const activeExpected = players.filter(
      (p) => p.droppedAfterRound == null || p.droppedAfterRound >= r,
    );
    for (const m of paired.pairings) {
      if (seenInRound.has(m.p1Id)) metrics.illegalPairings++;
      expect(seenInRound.has(m.p1Id)).toBe(false);
      seenInRound.add(m.p1Id);

      if (m.isBye || m.p2Id === null) {
        metrics.totalByesAssigned++;
        if (byeSet.has(m.p1Id)) metrics.illegalPairings++;
        expect(byeSet.has(m.p1Id)).toBe(false);
        byeSet.add(m.p1Id);

        swissResults.push({
          matchId: m.matchId,
          round: r,
          p1Id: m.p1Id,
          p2Id: null,
          winnerId: m.p1Id,
          p1Points: 0,
          p2Points: 0,
          isBye: true,
        });
      } else {
        metrics.totalSwissMatches++;
        if (m.p1Id === m.p2Id || seenInRound.has(m.p2Id)) metrics.illegalPairings++;
        expect(m.p1Id).not.toBe(m.p2Id);
        expect(seenInRound.has(m.p2Id)).toBe(false);
        seenInRound.add(m.p2Id);

        const pairKey = [m.p1Id, m.p2Id].sort().join('::');
        if (playedPairs.has(pairKey)) metrics.illegalPairings++;
        expect(playedPairs.has(pairKey)).toBe(false);
        playedPairs.add(pairKey);

        const snap1 = getActiveDeckSnapshotForPhase(regMap.get(m.p1Id)!, 'PHASE_1_SWISS');
        const snap2 = getActiveDeckSnapshotForPhase(regMap.get(m.p2Id)!, 'PHASE_1_SWISS');

        if (fullLedgerMode || r === swissRounds) {
          const reduced = simulateEventSourcedMatch({
            matchId: m.matchId,
            p1Id: m.p1Id,
            p2Id: m.p2Id,
            p1SnapId: snap1.snapshotId,
            p2SnapId: snap2.snapshotId,
            rng,
          });
          metrics.totalEventSourcedMatches++;
          metrics.totalBoutsReplayed += reduced.activeBouts.length;

          swissResults.push({
            matchId: m.matchId,
            round: r,
            p1Id: m.p1Id,
            p2Id: m.p2Id,
            winnerId: reduced.winnerId!,
            p1Points: reduced.p1Score,
            p2Points: reduced.p2Score,
            isBye: false,
          });
          telemetryMatches.push({
            matchId: m.matchId,
            phase: 'SWISS',
            p1Id: m.p1Id,
            p2Id: m.p2Id,
            p1DeckSnapshotId: snap1.snapshotId,
            p2DeckSnapshotId: snap2.snapshotId,
            winnerId: reduced.winnerId!,
            bouts: reduced.activeBouts,
          });
          glickoOutcomes.push({ p1Id: m.p1Id, p2Id: m.p2Id, winnerId: reduced.winnerId! });
        } else {
          const p1Wins = rng() < 0.5;
          const winnerId = p1Wins ? m.p1Id : m.p2Id;
          const loserPts = Math.floor(rng() * 4);
          swissResults.push({
            matchId: m.matchId,
            round: r,
            p1Id: m.p1Id,
            p2Id: m.p2Id,
            winnerId,
            p1Points: p1Wins ? 4 : loserPts,
            p2Points: p1Wins ? loserPts : 4,
            isBye: false,
          });
          glickoOutcomes.push({ p1Id: m.p1Id, p2Id: m.p2Id, winnerId });
        }
      }
    }
    expect(seenInRound.size).toBe(activeExpected.length);

    // Simulate realistic late drops (keeping at least cutSize + 2 active players)
    if (r < swissRounds && dropRate > 0) {
      let currentActive = activeExpected.length;
      for (const p of players) {
        if (p.droppedAfterRound !== null) continue;
        if (currentActive <= cutSize + 2) break;
        if (rng() < dropRate) {
          p.droppedAfterRound = r;
          currentActive--;
          metrics.totalDropsSimulated++;
        }
      }
    }
  }

  // 3. Verify OMW% & Buchholz Cut-1 parity against independent reference implementation
  const finalStandings = computeSwissStandings(players, swissResults, { maxPointDiffPerMatch: 4 });
  const ref = referenceOmwAndBuchholz(
    players.map((p) => p.playerId),
    swissResults,
  );
  for (const row of finalStandings) {
    const expected = ref.get(row.playerId)!;
    if (
      row.matchPoints !== expected.matchPoints ||
      Math.abs(row.omwPct - expected.omwPct) > 1e-12 ||
      row.buchholzCut1 !== expected.buchholzCut1
    ) {
      metrics.tiebreakerParityMismatches++;
    }
    expect(row.matchPoints).toBe(expected.matchPoints);
    expect(row.omwPct).toBeCloseTo(expected.omwPct, 12);
    expect(row.buchholzCut1).toBe(expected.buchholzCut1);
  }

  // 4. Phase 2 Top Cut Deck Unlock -> partial resubmit + auto-clone -> Phase 2 Lock
  const activeStandings = finalStandings.filter((s) => s.active);
  const qualifiers = activeStandings.slice(0, cutSize).map((s) => s.playerId);
  expect(qualifiers).toHaveLength(cutSize);

  const unlocked = openPhase2UnlockWindow(
    p1Locked.registrations,
    new Set(qualifiers),
    '2026-12-15T13:00:00Z',
    '2026-12-15T13:15:00Z',
  );
  const modifiedUnlocked = unlocked.map((reg) => {
    if (reg.status === 'PHASE_2_UNLOCK_WINDOW' && rng() < 0.5) {
      const newDeck = LEGAL_3ON3_DECK_POOL[Math.floor(rng() * LEGAL_3ON3_DECK_POOL.length)]!;
      const submitted = submitPhase2Deck(reg, newDeck);
      expect(submitted.validation.valid).toBe(true);
      return submitted.registration;
    }
    return reg;
  });
  const p2Locked = lockPhase2Decks(modifiedUnlocked, '2026-12-15T13:15:00Z');
  const p2RegMap = new Map(p2Locked.registrations.map((r) => [r.playerId, r]));

  // 5. Run Phase 2 Top Cut Bracket with full event-sourced match ledgers
  let bracket = createBracket({ config: topCutConfig, seededPlayerIds: qualifiers });
  let safety = 0;
  while (!bracket.completed && safety < 100) {
    safety++;
    const ready = getReadyBracketMatches(bracket);
    expect(ready.length).toBeGreaterThan(0);
    for (const m of ready) {
      const snap1 = getActiveDeckSnapshotForPhase(p2RegMap.get(m.p1Id!)!, 'PHASE_2_TOPCUT');
      const snap2 = getActiveDeckSnapshotForPhase(p2RegMap.get(m.p2Id!)!, 'PHASE_2_TOPCUT');
      const withAdv =
        m.matchId === 'GF1' &&
        topCutConfig.grandFinalsPolicy === 'SINGLE_SET_ADVANTAGE' &&
        topCutConfig.advantageType === 'POINT_PLUS_ONE';

      const reduced = simulateEventSourcedMatch({
        matchId: `TC-${seed}-${m.matchId}`,
        p1Id: m.p1Id!,
        p2Id: m.p2Id!,
        p1SnapId: snap1.snapshotId,
        p2SnapId: snap2.snapshotId,
        rng,
        withAdvantageP1: withAdv,
      });
      metrics.totalTopCutMatches++;
      metrics.totalEventSourcedMatches++;
      metrics.totalBoutsReplayed += reduced.activeBouts.length;

      telemetryMatches.push({
        matchId: `TC-${seed}-${m.matchId}`,
        phase: 'TOPCUT',
        p1Id: m.p1Id!,
        p2Id: m.p2Id!,
        p1DeckSnapshotId: snap1.snapshotId,
        p2DeckSnapshotId: snap2.snapshotId,
        winnerId: reduced.winnerId!,
        bouts: reduced.activeBouts,
      });
      glickoOutcomes.push({ p1Id: m.p1Id!, p2Id: m.p2Id!, winnerId: reduced.winnerId! });
      bracket = advanceBracketMatch(bracket, m.matchId, reduced.winnerId!);
    }
  }

  expect(bracket.completed).toBe(true);
  expect(bracket.championId).not.toBeNull();
  if (bracket.resetTriggered) metrics.gfResetTriggeredCount++;

  const played = getPlayedBracketMatchCount(bracket);
  const expectedPlayed = bracket.resetTriggered
    ? bracket.expectedMaxMatches
    : bracket.expectedBaseMatches;
  expect(played).toBe(expectedPlayed);

  // 6. Verify Telemetry & Glicko-2 on sampled simulations
  if (fullLedgerMode) {
    const allSnapshots = [...p1Locked.lockedSnapshots, ...p2Locked.phase2Snapshots];
    const meta = computeMetagameReport({ snapshots: allSnapshots, matches: telemetryMatches });
    expect(meta.swiss.totalSnapshots).toBe(playerCount);
    expect(meta.topCut.totalSnapshots).toBe(cutSize);
    expect(meta.topCut.totalMatches).toBe(played);

    const ratings = updateGlicko2Ratings([], glickoOutcomes);
    expect(ratings.size).toBeGreaterThanOrEqual(cutSize);
    for (const r of ratings.values()) {
      expect(Number.isFinite(r.rating)).toBe(true);
      expect(Number.isFinite(r.rd)).toBe(true);
      expect(r.rd).toBeGreaterThan(0);
    }
  }

  metrics.totalSimulations++;
  if (playerCount === 35) {
    metrics.n35Simulations++;
    metrics.n35ByRounds[swissRounds] = (metrics.n35ByRounds[swissRounds] ?? 0) + 1;
  }
}

describe('Experiment 3 — 1,000 Randomized Multi-Phase Tournament Simulations (fast-check)', () => {
  it('verifies 600 N∈[12,128] + 400 dedicated N=35 multi-phase simulations with 0 invariant failures', async () => {
    const startMs = Date.now();
    // Yield once so Vitest worker RPC ACKs (onTaskUpdate) drain before heavy simulation batches
    await yieldToEventLoop();
    const metrics: SimMetrics = {
      totalSimulations: 0,
      n35Simulations: 0,
      n35ByRounds: {},
      totalSwissRounds: 0,
      totalSwissMatches: 0,
      totalTopCutMatches: 0,
      totalEventSourcedMatches: 0,
      totalBoutsReplayed: 0,
      totalDropsSimulated: 0,
      totalByesAssigned: 0,
      gfResetTriggeredCount: 0,
      illegalPairings: 0,
      leakedHardwareExclusions: 0,
      replayMismatches: 0,
      tiebreakerParityMismatches: 0,
    };

    // Part A: 400 dedicated N=35 simulations across 4R/5R/6R + Split-Start DE 4U+4L / 4U+8L + AFL Final Eight
    let n35Idx = 0;
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(4, 5, 6),
        fc.constantFrom<TopCutConfig>(
          {
            format: 'SPLIT_START_DE',
            upperCount: 4,
            lowerCount: 4,
            grandFinalsPolicy: 'BRACKET_RESET',
            advantageType: 'POINT_PLUS_ONE',
          },
          {
            format: 'SPLIT_START_DE',
            upperCount: 4,
            lowerCount: 4,
            grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
            advantageType: 'POINT_PLUS_ONE',
          },
          {
            format: 'SPLIT_START_DE',
            upperCount: 4,
            lowerCount: 8,
            grandFinalsPolicy: 'BRACKET_RESET',
            advantageType: 'POINT_PLUS_ONE',
          },
          {
            format: 'AFL_FINAL_EIGHT',
            upperCount: 4,
            lowerCount: 4,
            grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
            advantageType: 'ORDER_PRIORITY',
          },
        ),
        fc.constantFrom(0, 0.03, 0.06),
        fc.integer({ min: 1, max: 2_000_000_000 }),
        async (swissRounds, topCutConfig, dropRate, seed) => {
          n35Idx++;
          runMultiPhaseSimulation(
            {
              playerCount: 35,
              swissRounds,
              topCutConfig,
              dropRate,
              seed,
              fullLedgerMode: n35Idx % 10 === 0, // Full Swiss+TopCut ledger & telemetry every 10th sim
            },
            metrics,
          );
          if (n35Idx % 25 === 0) {
            await yieldToEventLoop();
          }
        },
      ),
      { numRuns: 400, seed: 20260711 },
    );

    await yieldToEventLoop();

    // Part B: 600 general-field simulations across N in [12, 128] covering all bracket formats
    let genIdx = 0;
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 12, max: 128 }),
        fc.integer({ min: 0, max: 5 }),
        fc.boolean(),
        fc.constantFrom(0, 0.02, 0.05),
        fc.integer({ min: 1, max: 2_000_000_000 }),
        async (playerCount, formatChoice, useReset, dropRate, seed) => {
          genIdx++;
          const swissRounds =
            playerCount <= 16 ? 4 : playerCount <= 48 ? 5 : playerCount <= 96 ? 6 : 7;

          const gfPolicy = useReset ? 'BRACKET_RESET' : 'SINGLE_SET_ADVANTAGE';
          let topCutConfig: TopCutConfig;
          if (formatChoice === 0) {
            topCutConfig = {
              format: 'SPLIT_START_DE',
              upperCount: 4,
              lowerCount: 4,
              grandFinalsPolicy: gfPolicy,
              advantageType: 'POINT_PLUS_ONE',
            };
          } else if (formatChoice === 1 && playerCount >= 18) {
            topCutConfig = {
              format: 'SPLIT_START_DE',
              upperCount: 4,
              lowerCount: 8,
              grandFinalsPolicy: gfPolicy,
              advantageType: 'POINT_PLUS_ONE',
            };
          } else if (formatChoice === 2 && playerCount >= 24) {
            topCutConfig = {
              format: 'SPLIT_START_DE',
              upperCount: 8,
              lowerCount: 8,
              grandFinalsPolicy: gfPolicy,
              advantageType: 'POINT_PLUS_ONE',
            };
          } else if (formatChoice === 3) {
            topCutConfig = {
              format: 'AFL_FINAL_EIGHT',
              upperCount: 4,
              lowerCount: 4,
              grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
              advantageType: 'ORDER_PRIORITY',
            };
          } else if (formatChoice === 4) {
            topCutConfig = {
              format: 'SINGLE_ELIM',
              upperCount: playerCount >= 24 ? 16 : 8,
              lowerCount: 0,
              grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
              advantageType: 'ORDER_PRIORITY',
            };
          } else {
            topCutConfig = {
              format: 'DOUBLE_ELIM',
              upperCount: 8,
              lowerCount: 0,
              grandFinalsPolicy: gfPolicy,
              advantageType: 'POINT_PLUS_ONE',
            };
          }

          runMultiPhaseSimulation(
            {
              playerCount,
              swissRounds,
              topCutConfig,
              dropRate,
              seed,
              fullLedgerMode: genIdx % 25 === 0,
            },
            metrics,
          );
          if (genIdx % 25 === 0) {
            await yieldToEventLoop();
          }
        },
      ),
      { numRuns: 600, seed: 20261215 },
    );

    const elapsedMs = Date.now() - startMs;

    expect(metrics.totalSimulations).toBe(1000);
    expect(metrics.n35Simulations).toBeGreaterThanOrEqual(400);
    expect(metrics.illegalPairings).toBe(0);
    expect(metrics.leakedHardwareExclusions).toBe(0);
    expect(metrics.replayMismatches).toBe(0);
    expect(metrics.tiebreakerParityMismatches).toBe(0);
    expect(metrics.gfResetTriggeredCount).toBeGreaterThan(0);

    console.info(
      `[EXPERIMENT_3_METRICS] ${JSON.stringify({ ...metrics, elapsedMs })}`,
    );
  });
});
