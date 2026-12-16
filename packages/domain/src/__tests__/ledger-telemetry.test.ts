import { describe, expect, it } from 'vitest';
import {
  appendMatchEvent,
  canViewDeckSnapshot,
  createDeckRegistration,
  getActiveDeckSnapshotForPhase,
  lockPhase1Decks,
  lockPhase2Decks,
  openPhase2UnlockWindow,
  reduceMatchEvents,
  submitDraftDeck,
  submitPhase2Deck,
  type Deck3on3Input,
  type MatchEvent,
} from '../index.js';
import {
  computeMetagameReport,
  createDefaultGlicko2Rating,
  updateGlicko2Player,
  updateGlicko2Ratings,
  wilsonScoreLowerBound,
} from '../telemetry/index.js';

const DECK_A: Deck3on3Input['slots'] = [
  { partIds: ['ux20-glory-valkyrie', 'bit-e'], label: '荣耀战神E' },
  { partIds: ['ux14-shark-scale', 'ratchet-7-60', 'bit-lr'], label: '烈鲨鳞甲7-60LR' },
  { partIds: ['ux03-wizard-rod', 'ratchet-1-60', 'bit-h'], label: '巫师幻杖1-60H' },
];

const DECK_B: Deck3on3Input['slots'] = [
  { partIds: ['ux14-shark-scale', 'ratchet-3-60', 'bit-nr'], label: '烈鲨鳞甲3-60NR' },
  { partIds: ['ux03-wizard-rod', 'ratchet-1-60', 'bit-fb'], label: '巫师幻杖1-60FB' },
  {
    partIds: ['cx-chip-emperor', 'cx-main-blast', 'cx-assist-wheel', 'ratchet-9-70', 'bit-h'],
    label: '帝皇轰烈W9-70H',
  },
];

const DECK_A_TOPCUT: Deck3on3Input['slots'] = [
  { partIds: ['ux20-glory-valkyrie', 'bit-w'], label: '荣耀战神W' },
  {
    partIds: [
      'cx-chip-bahamut',
      'cx13-metal-blitz',
      'cx13-over-break',
      'cx-assist-knuckle',
      'ratchet-1-50',
      'bit-i',
    ],
    label: 'CX-13 Bahamut Blitz',
  },
  { partIds: ['ux08-silver-wolf', 'ratchet-9-60', 'bit-fb'], label: '白银魔狼9-60FB' },
];

describe('Event-Sourced Match Ledger & Two-Phase Immutable Deck Snapshots', () => {
  it('deterministically reduces SPIN/OVER/BURST/XTREME, RELAUNCH, PENALTY, UNDO_LAST, OVERRIDE & CONFIRM', () => {
    const config = {
      matchId: 'M-101',
      p1Id: 'P1',
      p2Id: 'P2',
      p1DeckSnapshotId: 'snap_1',
      p2DeckSnapshotId: 'snap_2',
      targetScore: 4,
    };

    let events: MatchEvent[] = [];
    events = appendMatchEvent(events, {
      eventId: 'ev-1',
      seq: 1,
      matchId: 'M-101',
      timestamp: '2026-12-15T10:00:00Z',
      actorId: 'J1',
      type: 'BOUT_RECORDED',
      winnerSide: 'P1',
      finishType: 'SPIN', // +1
      p1Slot: 1,
      p2Slot: 1,
      p1DeckSnapshotId: 'snap_1',
      p2DeckSnapshotId: 'snap_2',
    });
    events = appendMatchEvent(events, {
      eventId: 'ev-2',
      seq: 2,
      matchId: 'M-101',
      timestamp: '2026-12-15T10:00:20Z',
      actorId: 'J1',
      type: 'RELAUNCH',
      p1Slot: 2,
      p2Slot: 2,
      reason: 'Early contact on launch',
    });
    events = appendMatchEvent(events, {
      eventId: 'ev-3',
      seq: 3,
      matchId: 'M-101',
      timestamp: '2026-12-15T10:00:40Z',
      actorId: 'J1',
      type: 'BOUT_RECORDED',
      winnerSide: 'P2',
      finishType: 'BURST', // +2 (mistakenly clicked!)
      p1Slot: 2,
      p2Slot: 2,
      p1DeckSnapshotId: 'snap_1',
      p2DeckSnapshotId: 'snap_2',
    });
    events = appendMatchEvent(events, {
      eventId: 'ev-4',
      seq: 4,
      matchId: 'M-101',
      timestamp: '2026-12-15T10:00:45Z',
      actorId: 'J1',
      type: 'UNDO_LAST',
      reason: 'Judge misclick — was actually Over finish for P2',
    });
    events = appendMatchEvent(events, {
      eventId: 'ev-5',
      seq: 5,
      matchId: 'M-101',
      timestamp: '2026-12-15T10:00:50Z',
      actorId: 'J1',
      type: 'BOUT_RECORDED',
      winnerSide: 'P2',
      finishType: 'OVER', // +2
      p1Slot: 2,
      p2Slot: 2,
      p1DeckSnapshotId: 'snap_1',
      p2DeckSnapshotId: 'snap_2',
    });
    events = appendMatchEvent(events, {
      eventId: 'ev-6',
      seq: 6,
      matchId: 'M-101',
      timestamp: '2026-12-15T10:01:10Z',
      actorId: 'J1',
      type: 'PENALTY',
      penalizedSide: 'P1',
      pointsAwardedToOpponent: 1,
      reason: 'Second launch foul',
    });
    events = appendMatchEvent(events, {
      eventId: 'ev-7',
      seq: 7,
      matchId: 'M-101',
      timestamp: '2026-12-15T10:01:30Z',
      actorId: 'J1',
      type: 'BOUT_RECORDED',
      winnerSide: 'P1',
      finishType: 'XTREME', // +3 -> P1 hits 4-3!
      p1Slot: 3,
      p2Slot: 3,
      p1DeckSnapshotId: 'snap_1',
      p2DeckSnapshotId: 'snap_2',
    });
    events = appendMatchEvent(events, {
      eventId: 'ev-8',
      seq: 8,
      matchId: 'M-101',
      timestamp: '2026-12-15T10:01:40Z',
      actorId: 'J1',
      type: 'MATCH_CONFIRMED',
      confirmedByRole: 'JUDGE',
    });

    const reduced = reduceMatchEvents(config, events);
    expect(reduced.p1Score).toBe(4);
    expect(reduced.p2Score).toBe(3);
    expect(reduced.winnerId).toBe('P1');
    expect(reduced.status).toBe('COMPLETED');
    expect(reduced.relaunchCount).toBe(1);
    expect(reduced.penaltyCount).toBe(1);
    expect(reduced.undoCount).toBe(1);
    // Undone BURST bout excluded from activeBouts!
    expect(reduced.activeBouts).toHaveLength(3);
    expect(reduced.activeBouts.map((b) => b.finishType)).toEqual(['SPIN', 'OVER', 'XTREME']);
    expect(reduced.auditLog.find((a) => a.eventId === 'ev-3')!.reverted).toBe(true);

    // Out-of-order replay produces bit-for-bit identical stateHash
    const shuffled = [...events].reverse();
    const replayed = reduceMatchEvents(config, shuffled);
    expect(replayed.stateHash).toBe(reduced.stateHash);
    expect(replayed.p1Score).toBe(reduced.p1Score);
    expect(replayed.winnerId).toBe(reduced.winnerId);

    // Head Judge Override check
    const overridden = reduceMatchEvents(config, [
      ...events,
      {
        eventId: 'ev-9',
        seq: 9,
        matchId: 'M-101',
        timestamp: '2026-12-15T10:05:00Z',
        actorId: 'HJ-1',
        type: 'JUDGE_OVERRIDE',
        p1Score: 0,
        p2Score: 4,
        winnerSide: 'P2',
        reason: 'Post-match deck inspection found illegal part',
      },
    ]);
    expect(overridden.overridden).toBe(true);
    expect(overridden.winnerId).toBe('P2');
    expect(overridden.p2Score).toBe(4);
  });

  it('runs full two-phase deck lifecycle with auto-clone and CLOSED_SWISS_OPEN_TOPCUT visibility', () => {
    let regA = createDeckRegistration({ registrationId: 'rA', tournamentId: 'T1', playerId: 'PA' });
    let regB = createDeckRegistration({ registrationId: 'rB', tournamentId: 'T1', playerId: 'PB' });
    const regC = createDeckRegistration({ registrationId: 'rC', tournamentId: 'T1', playerId: 'PC' }); // missing deck!

    regA = submitDraftDeck(regA, DECK_A).registration;
    regB = submitDraftDeck(regB, DECK_B).registration;

    const p1Lock = lockPhase1Decks([regA, regB, regC], '2026-12-15T09:00:00Z');
    expect(p1Lock.autoDroppedPlayerIds).toEqual(['PC']);
    expect(p1Lock.lockedSnapshots).toHaveLength(2);

    // Visibility check during Swiss: CLOSED_SWISS_OPEN_TOPCUT hides Phase 1 from spectators/opponents
    expect(
      canViewDeckSnapshot({
        policy: 'CLOSED_SWISS_OPEN_TOPCUT',
        snapshotPhase: 'PHASE_1_SWISS',
        tournamentCurrentPhase: 'PHASE_1_SWISS',
        viewerRole: 'PLAYER',
        isOwner: false,
      }),
    ).toBe(false);
    expect(
      canViewDeckSnapshot({
        policy: 'CLOSED_SWISS_OPEN_TOPCUT',
        snapshotPhase: 'PHASE_1_SWISS',
        tournamentCurrentPhase: 'PHASE_1_SWISS',
        viewerRole: 'JUDGE',
        isOwner: false,
      }),
    ).toBe(true);

    // Open Phase 2 unlock window ONLY for PA and PB (Top Cut qualifiers)
    const unlocked = openPhase2UnlockWindow(
      p1Lock.registrations,
      new Set(['PA', 'PB']),
      '2026-12-15T13:00:00Z',
      '2026-12-15T13:15:00Z',
    );
    expect(unlocked.find((r) => r.playerId === 'PA')!.status).toBe('PHASE_2_UNLOCK_WINDOW');
    expect(unlocked.find((r) => r.playerId === 'PC')!.status).toBe('PHASE_1_LOCKED');

    // PA resubmits a fresh Phase 2 deck; PB does NOT resubmit before lock -> auto-clone!
    const paSubmitted = submitPhase2Deck(
      unlocked.find((r) => r.playerId === 'PA')!,
      DECK_A_TOPCUT,
    );
    expect(paSubmitted.validation.valid).toBe(true);

    const p2Lock = lockPhase2Decks(
      unlocked.map((r) => (r.playerId === 'PA' ? paSubmitted.registration : r)),
      '2026-12-15T13:15:00Z',
    );
    expect(p2Lock.resubmittedPlayerIds).toEqual(['PA']);
    expect(p2Lock.autoClonedPlayerIds).toEqual(['PB']);

    const finalA = p2Lock.registrations.find((r) => r.playerId === 'PA')!;
    const finalB = p2Lock.registrations.find((r) => r.playerId === 'PB')!;

    // Phase 1 snapshot of PA remained completely immutable!
    expect(finalA.phase1Snapshot!.contentHash).not.toBe(finalA.phase2Snapshot!.contentHash);
    expect(finalA.phase2Snapshot!.clonedFromSnapshotId).toBeNull();
    // PB auto-cloned Phase 1 into Phase 2 with exact same contentHash & parent reference!
    expect(finalB.phase2Snapshot!.clonedFromSnapshotId).toBe(finalB.phase1Snapshot!.snapshotId);
    expect(finalB.phase2Snapshot!.contentHash).toBe(finalB.phase1Snapshot!.contentHash);

    // Visibility check during Top Cut: Phase 2 decks are OPEN to all!
    expect(
      canViewDeckSnapshot({
        policy: 'CLOSED_SWISS_OPEN_TOPCUT',
        snapshotPhase: 'PHASE_2_TOPCUT',
        tournamentCurrentPhase: 'PHASE_2_TOPCUT',
        viewerRole: 'SPECTATOR',
        isOwner: false,
      }),
    ).toBe(true);

    expect(getActiveDeckSnapshotForPhase(finalA, 'PHASE_1_SWISS').version).toBe(1);
    expect(getActiveDeckSnapshotForPhase(finalA, 'PHASE_2_TOPCUT').version).toBe(2);
  });
});

describe('Automated Metagame Telemetry, Wilson Score & Glicko-2', () => {
  it('computes Wilson Score Lower Bound (95% CI) penalizing small samples', () => {
    const fluke = wilsonScoreLowerBound(1, 1); // 100% (1-0)
    const proven = wilsonScoreLowerBound(18, 20); // 90% (18-2)
    expect(proven).toBeGreaterThan(fluke);
    expect(wilsonScoreLowerBound(0, 0)).toBe(0);
    expect(fluke).toBeCloseTo(0.2065, 3);
    expect(proven).toBeCloseTo(0.6990, 3);
  });

  it('matches Mark Glickman official Glicko-2 published worked example', () => {
    // Glickman (2022): r=1500, RD=200, sigma=0.06, tau=0.5
    // Opponents: (1400, 30, s=1), (1550, 100, s=0), (1700, 300, s=0)
    // Expected: r' ≈ 1464.06, RD' ≈ 151.52, sigma' ≈ 0.05999
    const initial = createDefaultGlicko2Rating('G1', { rating: 1500, rd: 200, volatility: 0.06 });
    const updated = updateGlicko2Player(
      initial,
      [
        { opponentRating: 1400, opponentRd: 30, score: 1 },
        { opponentRating: 1550, opponentRd: 100, score: 0 },
        { opponentRating: 1700, opponentRd: 300, score: 0 },
      ],
      { tau: 0.5 },
    );
    expect(updated.rating).toBeCloseTo(1464.06, 1);
    expect(updated.rd).toBeCloseTo(151.52, 1);
    expect(updated.volatility).toBeCloseTo(0.05999, 4);

    // Inactive player RD increases
    const inactive = updateGlicko2Player(initial, []);
    expect(inactive.rating).toBe(1500);
    expect(inactive.rd).toBeGreaterThan(200);

    // Batch update separates winner above loser
    const batch = updateGlicko2Ratings([], [{ p1Id: 'W', p2Id: 'L', winnerId: 'W' }]);
    expect(batch.get('W')!.rating).toBeGreaterThan(1500);
    expect(batch.get('L')!.rating).toBeLessThan(1500);
  });

  it('segments Swiss vs Top Cut usage, conversion rate, finish distribution & antisymmetric H2H matrix', () => {
    let regA = createDeckRegistration({ registrationId: 'rA', tournamentId: 'T1', playerId: 'PA' });
    let regB = createDeckRegistration({ registrationId: 'rB', tournamentId: 'T1', playerId: 'PB' });
    regA = submitDraftDeck(regA, DECK_A).registration;
    regB = submitDraftDeck(regB, DECK_B).registration;

    const p1Lock = lockPhase1Decks([regA, regB], '2026-12-15T09:00:00Z');
    const unlocked = openPhase2UnlockWindow(
      p1Lock.registrations,
      new Set(['PA']),
      '2026-12-15T12:00:00Z',
      '2026-12-15T12:15:00Z',
    );
    const p2Lock = lockPhase2Decks(unlocked, '2026-12-15T12:15:00Z');

    const snapA1 = p2Lock.registrations.find((r) => r.playerId === 'PA')!.phase1Snapshot!;
    const snapB1 = p2Lock.registrations.find((r) => r.playerId === 'PB')!.phase1Snapshot!;
    const snapA2 = p2Lock.registrations.find((r) => r.playerId === 'PA')!.phase2Snapshot!;

    const swissReduced = reduceMatchEvents(
      {
        matchId: 'SW-1',
        p1Id: 'PA',
        p2Id: 'PB',
        p1DeckSnapshotId: snapA1.snapshotId,
        p2DeckSnapshotId: snapB1.snapshotId,
      },
      [
        {
          eventId: 'e1',
          seq: 1,
          matchId: 'SW-1',
          timestamp: '2026-12-15T10:00:00Z',
          actorId: 'J1',
          type: 'BOUT_RECORDED',
          winnerSide: 'P1',
          finishType: 'XTREME',
          p1Slot: 1,
          p2Slot: 1,
          p1DeckSnapshotId: snapA1.snapshotId,
          p2DeckSnapshotId: snapB1.snapshotId,
        },
        {
          eventId: 'e2',
          seq: 2,
          matchId: 'SW-1',
          timestamp: '2026-12-15T10:01:00Z',
          actorId: 'J1',
          type: 'BOUT_RECORDED',
          winnerSide: 'P2',
          finishType: 'SPIN',
          p1Slot: 1,
          p2Slot: 1,
          p1DeckSnapshotId: snapA1.snapshotId,
          p2DeckSnapshotId: snapB1.snapshotId,
        },
        {
          eventId: 'e3',
          seq: 3,
          matchId: 'SW-1',
          timestamp: '2026-12-15T10:02:00Z',
          actorId: 'J1',
          type: 'BOUT_RECORDED',
          winnerSide: 'P1',
          finishType: 'OVER',
          p1Slot: 2,
          p2Slot: 3,
          p1DeckSnapshotId: snapA1.snapshotId,
          p2DeckSnapshotId: snapB1.snapshotId,
        },
        {
          eventId: 'e4',
          seq: 4,
          matchId: 'SW-1',
          timestamp: '2026-12-15T10:02:30Z',
          actorId: 'J1',
          type: 'MATCH_CONFIRMED',
          confirmedByRole: 'JUDGE',
        },
      ],
    );

    const report = computeMetagameReport({
      snapshots: [snapA1, snapB1, snapA2],
      matches: [
        {
          matchId: 'SW-1',
          phase: 'SWISS',
          p1Id: 'PA',
          p2Id: 'PB',
          p1DeckSnapshotId: snapA1.snapshotId,
          p2DeckSnapshotId: snapB1.snapshotId,
          winnerId: swissReduced.winnerId!,
          bouts: swissReduced.activeBouts,
        },
      ],
    });

    expect(report.swiss.totalSnapshots).toBe(2);
    expect(report.topCut.totalSnapshots).toBe(1);
    expect(report.swiss.globalFinishCounts).toEqual({ SPIN: 1, OVER: 1, BURST: 0, XTREME: 1 });

    // Glory Valkyrie + E converted 100% (1 Swiss player -> 1 Top Cut player)
    const gloryEntry = report.swiss.combos.find((c) =>
      c.canonicalSignature.includes('blade:glory-valkyrie'),
    )!;
    expect(gloryEntry.topCutConversionRate).toBe(1);
    expect(gloryEntry.boutWins).toBe(1);
    expect(gloryEntry.boutLosses).toBe(1);

    // Antisymmetric H2H matrix check
    const comboA = snapA1.canonicalSignatures[0];
    const comboB = snapB1.canonicalSignatures[0];
    expect(report.swiss.matchupMatrix[comboA]![comboB]!.wins).toBe(1);
    expect(report.swiss.matchupMatrix[comboB]![comboA]!.losses).toBe(1);
    expect(report.swiss.matchupMatrix[comboA]![comboB]!.losses).toBe(
      report.swiss.matchupMatrix[comboB]![comboA]!.wins,
    );
  });
});
