import { describe, expect, it } from 'vitest';
import {
  advanceBracketMatch,
  BracketOperationError,
  collectDownstreamBracketMatchIds,
  computeRoundRobinStandings,
  computeSwissStandings,
  computeTimedRankedStandings,
  createBracket,
  editBracketMatchResult,
  extractPlayerMatchHistory,
  forfeitBracketMatch,
  reduceMatchEvents,
  resetBracketNodesAndReplay,
  swapBracketSlots,
  type BracketState,
  type MatchEvent,
  type MatchLedgerConfig,
} from '../index.js';

const P8 = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8'] as const;

function makeSplit4U4L(grandFinalsPolicy: 'BRACKET_RESET' | 'SINGLE_SET_ADVANTAGE' = 'BRACKET_RESET'): BracketState {
  return createBracket({
    config: {
      format: 'SPLIT_START_DE',
      upperCount: 4,
      lowerCount: 4,
      grandFinalsPolicy,
      advantageType: 'POINT_PLUS_ONE',
    },
    seededPlayerIds: P8,
  });
}

describe('v9 Bracket Recovery, Slot Swaps & Forfeit Domain Engine', () => {
  describe('collectDownstreamBracketMatchIds', () => {
    it('traverses winnerNextMatchId, loserNextMatchId, and GF_RESET in deterministic matchOrder', () => {
      const bracket = makeSplit4U4L('BRACKET_RESET');

      expect(collectDownstreamBracketMatchIds(bracket, ['US1'])).toEqual([
        'LR2-1',
        'UF',
        'LSF',
        'LF',
        'GF1',
        'GF_RESET',
      ]);

      expect(collectDownstreamBracketMatchIds(bracket, ['LR1-1'])).toEqual([
        'LR2-1',
        'LSF',
        'LF',
        'GF1',
        'GF_RESET',
      ]);

      expect(collectDownstreamBracketMatchIds(bracket, ['GF1'])).toEqual(['GF_RESET']);
      expect(collectDownstreamBracketMatchIds(bracket, ['GF_RESET'])).toEqual([]);

      const singleSet = makeSplit4U4L('SINGLE_SET_ADVANTAGE');
      expect(collectDownstreamBracketMatchIds(singleSet, ['GF1'])).toEqual([]);
    });

    it('includes THIRD_PLACE and GF downstream of Single Elim semifinals', () => {
      const se = createBracket({
        config: {
          format: 'SINGLE_ELIM',
          upperCount: 4,
          lowerCount: 0,
          grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
          advantageType: 'POINT_PLUS_ONE',
          includeThirdPlace: true,
        },
        seededPlayerIds: ['P1', 'P2', 'P3', 'P4'],
      });

      expect(collectDownstreamBracketMatchIds(se, ['SE-R1-1'])).toEqual(['GF', 'THIRD_PLACE']);
    });
  });

  describe('swapBracketSlots', () => {
    it('swaps players cleanly within Upper and across Upper <-> Lower while enforcing tier-accurate Resurrection Armor', () => {
      const bracket = makeSplit4U4L('BRACKET_RESET');

      // Upper <-> Upper swap: US1.P2 (P4) <-> US2.P2 (P3)
      const sameTier = swapBracketSlots(
        bracket,
        { matchId: 'US1', side: 'P2' },
        { matchId: 'US2', side: 'P2' },
      );
      expect(sameTier.cascadedResetMatchIds).toEqual([]);
      expect(sameTier.bracket.matches['US1']!.p2Id).toBe('P3');
      expect(sameTier.bracket.matches['US2']!.p2Id).toBe('P4');
      expect(sameTier.bracket.matches['US1']!.p2ShieldState).toBe('ACTIVE');
      expect(sameTier.bracket.matches['US2']!.p2ShieldState).toBe('ACTIVE');
      expect(sameTier.bracket.seededPlayerIds[2]).toBe('P4');
      expect(sameTier.bracket.seededPlayerIds[3]).toBe('P3');

      // Cross-tier Upper <-> Lower swap: US1.P2 (P3) <-> LR1-1.P1 (P5)
      const crossTier = swapBracketSlots(
        sameTier.bracket,
        { matchId: 'US1', side: 'P2' },
        { matchId: 'LR1-1', side: 'P1' },
      );
      expect(crossTier.bracket.matches['US1']!.p2Id).toBe('P5');
      expect(crossTier.bracket.matches['US1']!.p2ShieldState).toBe('ACTIVE');
      expect(crossTier.bracket.matches['LR1-1']!.p1Id).toBe('P3');
      expect(crossTier.bracket.matches['LR1-1']!.p1ShieldState).toBe('CONSUMED');
    });

    it('rejects identical slots, unknown matches, cross-dependency swaps, and self-pairings', () => {
      const bracket = makeSplit4U4L('BRACKET_RESET');

      expect(() =>
        swapBracketSlots(bracket, { matchId: 'US1', side: 'P1' }, { matchId: 'US1', side: 'P1' }),
      ).toThrowError(BracketOperationError);

      try {
        swapBracketSlots(bracket, { matchId: 'US1', side: 'P1' }, { matchId: 'US1', side: 'P1' });
      } catch (err) {
        expect((err as BracketOperationError).code).toBe('IDENTICAL_SWAP_SLOTS');
      }

      try {
        swapBracketSlots(bracket, { matchId: 'US1', side: 'P1' }, { matchId: 'UF', side: 'P1' });
        expect.unreachable('Should reject cross-dependency swap');
      } catch (err) {
        expect(err).toBeInstanceOf(BracketOperationError);
        expect((err as BracketOperationError).code).toBe('CROSS_DEPENDENCY_SWAP_NOT_ALLOWED');
      }

      // Synthetic duplicate check for self-pairing guard
      const synthetic: BracketState = {
        ...bracket,
        matches: {
          ...bracket.matches,
          US2: { ...bracket.matches['US2']!, p2Id: 'P1' },
        },
      };
      try {
        swapBracketSlots(synthetic, { matchId: 'US1', side: 'P2' }, { matchId: 'US2', side: 'P2' });
        expect.unreachable('Should prevent self-pairing');
      } catch (err) {
        expect(err).toBeInstanceOf(BracketOperationError);
        expect((err as BracketOperationError).code).toBe('SELF_PAIRING_NOT_ALLOWED');
      }
    });

    it('guards completed direct and downstream matches with CASCADE_RESET_REQUIRED and resets cleanly when confirmed', () => {
      let b = makeSplit4U4L('BRACKET_RESET');
      b = advanceBracketMatch(b, 'US1', 'P1'); // P1 -> UF.p1, P4 -> LR2-1.p1
      b = advanceBracketMatch(b, 'US2', 'P2'); // P2 -> UF.p2, P3 -> LR2-2.p1
      b = advanceBracketMatch(b, 'LR1-1', 'P5'); // P5 -> LR2-1.p2
      b = advanceBracketMatch(b, 'UF', 'P1'); // P1 -> GF1.p1, P2 -> LF.p1

      // Attempting to swap US1.P2 with LR1-2.P1 without confirmCascadeReset must throw 409-equivalent error
      let caught: BracketOperationError | null = null;
      try {
        swapBracketSlots(b, { matchId: 'US1', side: 'P2' }, { matchId: 'LR1-2', side: 'P1' });
      } catch (err) {
        caught = err as BracketOperationError;
      }
      expect(caught).toBeInstanceOf(BracketOperationError);
      expect(caught?.code).toBe('CASCADE_RESET_REQUIRED');
      expect(caught?.details).toEqual({
        affectedMatchIds: ['US1', 'UF'],
        affectedCount: 2,
      });

      // Confirm cascade reset: US1, UF, LR2-1, LR2-2, LSF, LF, GF1 reset cleanly while preserving US2 & LR1-1!
      const swapped = swapBracketSlots(
        b,
        { matchId: 'US1', side: 'P2' },
        { matchId: 'LR1-2', side: 'P1' },
        { confirmCascadeReset: true },
      );
      expect(swapped.cascadedResetMatchIds).toEqual(['US1', 'UF']);
      expect(swapped.bracket.matches['US1']!.status).toBe('READY');
      expect(swapped.bracket.matches['US1']!.p2Id).toBe('P6');
      expect(swapped.bracket.matches['US1']!.p2ShieldState).toBe('ACTIVE');
      expect(swapped.bracket.matches['LR1-2']!.p1Id).toBe('P4');
      expect(swapped.bracket.matches['LR1-2']!.p1ShieldState).toBe('CONSUMED');

      // Downstream UF must lose P1 (from US1) while keeping P2 (from untouched US2)!
      expect(swapped.bracket.matches['UF']!.status).toBe('PENDING');
      expect(swapped.bracket.matches['UF']!.p1Id).toBeNull();
      expect(swapped.bracket.matches['UF']!.p2Id).toBe('P2');

      // Downstream LR2-1 must lose P4 (from US1) while keeping P5 (from untouched LR1-1)!
      expect(swapped.bracket.matches['LR2-1']!.status).toBe('PENDING');
      expect(swapped.bracket.matches['LR2-1']!.p1Id).toBeNull();
      expect(swapped.bracket.matches['LR2-1']!.p2Id).toBe('P5');

      // GF1 and LF must be cleared cleanly
      expect(swapped.bracket.matches['GF1']!.p1Id).toBeNull();
      expect(swapped.bracket.matches['LF']!.p1Id).toBeNull();
    });

    it('re-resolves R1 BYEs cleanly when swapping a BYE slot with a real player in Single Elim', () => {
      const se3 = createBracket({
        config: {
          format: 'SINGLE_ELIM',
          upperCount: 3,
          lowerCount: 0,
          grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
          advantageType: 'POINT_PLUS_ONE',
          includeThirdPlace: false,
        },
        seededPlayerIds: ['P1', 'P2', 'P3'],
      });

      // Initially SE-R1-1 is P1 vs BYE (SKIPPED -> P1 in GF.p1), SE-R1-2 is P2 vs P3 (READY)
      expect(se3.matches['SE-R1-1']!.status).toBe('SKIPPED');
      expect(se3.matches['GF']!.p1Id).toBe('P1');

      // Swap SE-R1-1.P2 (BYE) with SE-R1-2.P2 (P3)
      const swapped = swapBracketSlots(
        se3,
        { matchId: 'SE-R1-1', side: 'P2' },
        { matchId: 'SE-R1-2', side: 'P2' },
      );
      expect(swapped.bracket.matches['SE-R1-1']!.status).toBe('READY');
      expect(swapped.bracket.matches['SE-R1-1']!.p1Id).toBe('P1');
      expect(swapped.bracket.matches['SE-R1-1']!.p2Id).toBe('P3');
      expect(swapped.bracket.matches['SE-R1-1']!.p2Bye).toBeUndefined();

      expect(swapped.bracket.matches['SE-R1-2']!.status).toBe('SKIPPED');
      expect(swapped.bracket.matches['SE-R1-2']!.p2Bye).toBe(true);
      expect(swapped.bracket.matches['SE-R1-2']!.winnerId).toBe('P2');

      expect(swapped.bracket.matches['GF']!.p1Id).toBeNull();
      expect(swapped.bracket.matches['GF']!.p2Id).toBe('P2');
      expect(swapped.bracket.matches['GF']!.status).toBe('PENDING');
    });
  });

  describe('editBracketMatchResult & resetBracketNodesAndReplay', () => {
    it('edits a completed match without cascade when winner is unchanged or no downstream matches are completed', () => {
      let b = makeSplit4U4L('BRACKET_RESET');
      b = forfeitBracketMatch(b, 'US1', 'P2', 'No show');
      b = advanceBracketMatch(b, 'US2', 'P2');
      b = advanceBracketMatch(b, 'LR1-1', 'P5');

      // Same winner edit clears isForfeit with zero cascade
      const sameWinner = editBracketMatchResult(b, 'US1', 'P1');
      expect(sameWinner.cascadedResetMatchIds).toEqual([]);
      expect(sameWinner.bracket.matches['US1']!.isForfeit).toBeUndefined();
      expect(sameWinner.bracket.matches['UF']!.p1Id).toBe('P1');

      // Winner flip before UF or LR2-1 is completed requires NO confirmation and updates both cleanly
      const flipped = editBracketMatchResult(sameWinner.bracket, 'US1', 'P4');
      expect(flipped.cascadedResetMatchIds).toEqual([]);
      expect(flipped.bracket.matches['US1']!.winnerId).toBe('P4');
      expect(flipped.bracket.matches['UF']!.p1Id).toBe('P4');
      expect(flipped.bracket.matches['UF']!.p2Id).toBe('P2');
      expect(flipped.bracket.matches['UF']!.status).toBe('READY');
      expect(flipped.bracket.matches['LR2-1']!.p1Id).toBe('P1');
      expect(flipped.bracket.matches['LR2-1']!.p2Id).toBe('P5');
      expect(flipped.bracket.matches['LR2-1']!.status).toBe('READY');
    });

    it('enforces CASCADE_RESET_REQUIRED and replays cleanly across Grand Finals Reset transitions', () => {
      let b = makeSplit4U4L('BRACKET_RESET');
      b = advanceBracketMatch(b, 'US1', 'P1');
      b = advanceBracketMatch(b, 'US2', 'P2');
      b = advanceBracketMatch(b, 'LR1-1', 'P5');
      b = advanceBracketMatch(b, 'LR1-2', 'P6');
      b = advanceBracketMatch(b, 'LR2-1', 'P4');
      b = advanceBracketMatch(b, 'LR2-2', 'P3');
      b = advanceBracketMatch(b, 'UF', 'P1');
      b = advanceBracketMatch(b, 'LSF', 'P4');
      b = advanceBracketMatch(b, 'LF', 'P2');
      // Lower champ P2 upsets Upper champ P1 in GF1 -> triggers GF_RESET
      b = advanceBracketMatch(b, 'GF1', 'P2');
      expect(b.resetTriggered).toBe(true);
      expect(b.matches['GF_RESET']!.status).toBe('READY');
      b = advanceBracketMatch(b, 'GF_RESET', 'P2');
      expect(b.completed).toBe(true);
      expect(b.championId).toBe('P2');

      // Editing GF1 to P1 winning requires cascade reset of GF_RESET
      try {
        editBracketMatchResult(b, 'GF1', 'P1');
        expect.unreachable('Should require cascade reset of GF_RESET');
      } catch (err) {
        expect(err).toBeInstanceOf(BracketOperationError);
        expect((err as BracketOperationError).code).toBe('CASCADE_RESET_REQUIRED');
        expect((err as BracketOperationError).details).toEqual({
          affectedMatchIds: ['GF_RESET'],
          affectedCount: 1,
        });
      }

      const fixedGf1 = editBracketMatchResult(b, 'GF1', 'P1', { confirmCascadeReset: true });
      expect(fixedGf1.cascadedResetMatchIds).toEqual(['GF_RESET']);
      expect(fixedGf1.bracket.completed).toBe(true);
      expect(fixedGf1.bracket.resetTriggered).toBe(false);
      expect(fixedGf1.bracket.championId).toBe('P1');
      expect(fixedGf1.bracket.runnerUpId).toBe('P2');
      expect(fixedGf1.bracket.matches['GF_RESET']!.status).toBe('SKIPPED');

      // Reverse: edit GF1 back to P2 winning (GF_RESET is SKIPPED, not COMPLETED -> no cascade gate!)
      const reopenReset = editBracketMatchResult(fixedGf1.bracket, 'GF1', 'P2');
      expect(reopenReset.cascadedResetMatchIds).toEqual([]);
      expect(reopenReset.bracket.completed).toBe(false);
      expect(reopenReset.bracket.resetTriggered).toBe(true);
      expect(reopenReset.bracket.championId).toBeNull();
      expect(reopenReset.bracket.matches['GF_RESET']!.status).toBe('READY');
    });

    it('resetBracketNodesAndReplay resets and replays deterministic subtrees', () => {
      let b = makeSplit4U4L('BRACKET_RESET');
      b = advanceBracketMatch(b, 'US1', 'P1');
      b = advanceBracketMatch(b, 'US2', 'P2');
      b = advanceBracketMatch(b, 'UF', 'P1');

      const replayed = resetBracketNodesAndReplay(b, ['US1'], [
        { matchId: 'US1', winnerId: 'P4' },
        { matchId: 'UF', winnerId: 'P2' },
      ]);
      expect(replayed.bracket.matches['US1']!.winnerId).toBe('P4');
      expect(replayed.bracket.matches['UF']!.p1Id).toBe('P4');
      expect(replayed.bracket.matches['UF']!.winnerId).toBe('P2');
      expect(replayed.bracket.matches['GF1']!.p1Id).toBe('P2');
      expect(replayed.bracket.matches['LF']!.p1Id).toBe('P4');
    });
  });

  describe('Forfeit / Walkover semantics across Bracket, Swiss, RoundRobin, TimedRanked & Ledger', () => {
    it('propagates double-forfeit (BOTH) cleanly as BYEs in Top Cut bracket', () => {
      const se = createBracket({
        config: {
          format: 'SINGLE_ELIM',
          upperCount: 4,
          lowerCount: 0,
          grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
          advantageType: 'POINT_PLUS_ONE',
          includeThirdPlace: false,
        },
        seededPlayerIds: ['P1', 'P2', 'P3', 'P4'],
      });

      let b = forfeitBracketMatch(se, 'SE-R1-1', 'BOTH', 'Both players absent');
      expect(b.matches['SE-R1-1']!.status).toBe('COMPLETED');
      expect(b.matches['SE-R1-1']!.winnerId).toBeNull();
      expect(b.matches['SE-R1-1']!.isForfeit).toBe(true);
      expect(b.matches['SE-R1-1']!.forfeitSide).toBe('BOTH');
      expect(b.matches['GF']!.p1Bye).toBe(true);

      // Once SE-R1-2 finishes, winner auto-advances past GF bye!
      b = advanceBracketMatch(b, 'SE-R1-2', 'P2');
      expect(b.matches['GF']!.status).toBe('SKIPPED');
      expect(b.matches['GF']!.winnerId).toBe('P2');
    });

    it('scores double-forfeit (0:0 BOTH) as a loss for both players in Swiss, RoundRobin, TimedRanked, and MatchHistory', () => {
      const swiss = computeSwissStandings(
        [
          { playerId: 'A', initialSeed: 1 },
          { playerId: 'B', initialSeed: 2 },
        ],
        [
          {
            matchId: 'SW-R1-T1',
            round: 1,
            p1Id: 'A',
            p2Id: 'B',
            winnerId: null,
            p1Points: 0,
            p2Points: 0,
            isBye: false,
            isForfeit: true,
            forfeitSide: 'BOTH',
            forfeitReason: 'Double no-show',
          },
        ],
      );
      expect(swiss.every((r) => r.wins === 0 && r.losses === 1 && r.matchPoints === 0)).toBe(true);

      const rr = computeRoundRobinStandings(
        [
          { playerId: 'A', seed: 1 },
          { playerId: 'B', seed: 2 },
        ],
        [
          {
            matchId: 'RR-R1-T1',
            round: 1,
            p1Id: 'A',
            p2Id: 'B',
            winnerId: null,
            p1Points: 0,
            p2Points: 0,
            isForfeit: true,
            forfeitSide: 'BOTH',
          },
        ],
      );
      expect(rr.every((r) => r.wins === 0 && r.losses === 1 && r.matchPoints === 0)).toBe(true);

      const ranked = computeTimedRankedStandings(
        [
          { playerId: 'A', initialSeed: 1 },
          { playerId: 'B', initialSeed: 2 },
        ],
        [
          {
            matchId: 'TR-1',
            p1Id: 'A',
            p2Id: 'B',
            winnerId: null,
            p1Points: 0,
            p2Points: 0,
            isForfeit: true,
            forfeitSide: 'BOTH',
          },
        ],
      );
      expect(ranked.standings.every((r) => r.rating === 1500 && r.wins === 0 && r.losses === 1)).toBe(true);
      expect(ranked.matchDeltas[0]!.p1Delta).toBe(0);
      expect(ranked.matchDeltas[0]!.p2Delta).toBe(0);

      const history = extractPlayerMatchHistory({
        playerId: 'A',
        matches: [
          {
            matchId: 'SW-R1-T1',
            stage: 'SWISS',
            round: 1,
            p1Id: 'A',
            p2Id: 'B',
            winnerId: null,
            p1Points: 0,
            p2Points: 0,
            isForfeit: true,
            forfeitSide: 'BOTH',
            forfeitReason: 'Double no-show',
          },
        ],
      });
      expect(history[0]!.outcome).toBe('LOSS');
      expect(history[0]!.isForfeit).toBe(true);
      expect(history[0]!.scoreLabel).toBe('0 : 0 (W.O.)');

      const config: MatchLedgerConfig = {
        matchId: 'SW-R1-T1',
        p1Id: 'A',
        p2Id: 'B',
        p1DeckSnapshotId: 'snap-a',
        p2DeckSnapshotId: 'snap-b',
        targetScore: 4,
      };
      const events: MatchEvent[] = [
        {
          eventId: 'ev-1',
          seq: 1,
          matchId: 'SW-R1-T1',
          timestamp: '2026-01-01T00:00:00.000Z',
          actorId: 'judge-head',
          type: 'JUDGE_OVERRIDE',
          p1Score: 0,
          p2Score: 0,
          winnerSide: null,
          reason: 'Double no-show',
        },
        {
          eventId: 'ev-2',
          seq: 2,
          matchId: 'SW-R1-T1',
          timestamp: '2026-01-01T00:00:01.000Z',
          actorId: 'judge-head',
          type: 'MATCH_CONFIRMED',
          confirmedByRole: 'HEAD_JUDGE',
        },
      ];
      const reduced = reduceMatchEvents(config, events);
      expect(reduced.status).toBe('COMPLETED');
      expect(reduced.winnerId).toBeNull();
      expect(reduced.p1Score).toBe(0);
      expect(reduced.p2Score).toBe(0);
      expect(reduced.activeBouts).toHaveLength(0);
    });
  });
});
