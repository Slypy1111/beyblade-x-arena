import { describe, expect, it } from 'vitest';
import {
  CROCKFORD_BASE32_ALPHABET,
  advanceBracketMatch,
  buildWizardRecommendation,
  createBracket,
  createDefaultWizardAnswers,
  estimateTournamentMakespan,
  generateJoinCode,
  getBracketDagWaves,
  getLegalFormatsForCut,
  getLegalTopCutOptions,
  getPlayedBracketMatchCount,
  getReadyBracketMatches,
  getWizardActiveSteps,
  isValidJoinCode,
  joinCodesMatch,
  nextPowerOfTwo,
  normalizeJoinCode,
  normalizeWizardAnswers,
  wizardAnswersToTopCutConfig,
  type BracketState,
  type GrandFinalsPolicy,
  type WizardEntryStage,
  type WizardTopCutFormat,
} from '../index.js';

function playBracketToCompletion(
  initial: BracketState,
  pickWinner: (matchId: string, p1Id: string, p2Id: string) => string,
  reverseOrder = false,
): BracketState {
  let state = initial;
  let guard = 0;
  while (!state.completed && guard < 500) {
    guard++;
    const ready = getReadyBracketMatches(state);
    expect(ready.length).toBeGreaterThan(0);
    const ordered = reverseOrder ? [...ready].reverse() : ready;
    const nextMatch = ordered[0]!;
    const winner = pickWinner(nextMatch.matchId, nextMatch.p1Id!, nextMatch.p2Id!);
    state = advanceBracketMatch(state, nextMatch.matchId, winner);
  }
  expect(state.completed).toBe(true);
  expect(state.championId).not.toBeNull();
  expect(state.runnerUpId).not.toBeNull();
  expect(state.championId).not.toBe(state.runnerUpId);
  return state;
}

describe('Deliverable 1 — R1 Top-Seed Bye Padding (SINGLE_ELIM <=128 & DOUBLE_ELIM <=16)', () => {
  it('pads SINGLE_ELIM cleanly across every N from 2 to 128 including 24, 35, 48', () => {
    for (let n = 2; n <= 128; n++) {
      const seeds = Array.from({ length: n }, (_, i) => `P${i + 1}`);
      const config = {
        format: 'SINGLE_ELIM' as const,
        upperCount: n,
        lowerCount: 0,
        grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE' as const,
        advantageType: 'ORDER_PRIORITY' as const,
      };
      const bracket = createBracket({ config, seededPlayerIds: seeds });
      const expectedBracketSize = nextPowerOfTwo(n);
      const expectedByes = expectedBracketSize - n;
      const expectedMatches = n >= 4 ? n : n - 1;

      expect(bracket.bracketSize).toBe(expectedBracketSize);
      expect(bracket.r1Byes).toBe(expectedByes);
      expect(bracket.expectedBaseMatches).toBe(expectedMatches);
      expect(bracket.expectedMaxMatches).toBe(expectedMatches);

      // Verify top seeds 1..r1Byes received automatic R1 byes and advanced cleanly
      if (expectedByes > 0) {
        const skippedR1 = bracket.matchOrder
          .map((id) => bracket.matches[id]!)
          .filter((m) => m.round === 1 && m.status === 'SKIPPED');
        expect(skippedR1).toHaveLength(expectedByes);
        const byeRecipients = new Set(skippedR1.map((m) => m.winnerId));
        for (let s = 1; s <= expectedByes; s++) {
          expect(byeRecipients.has(`P${s}`)).toBe(true);
        }
      }

      const dag = getBracketDagWaves(config);
      expect(dag.bracketSize).toBe(expectedBracketSize);
      expect(dag.r1Byes).toBe(expectedByes);
      expect(dag.baseWaves.reduce((sum, w) => sum + w, 0)).toBe(expectedMatches);
      if (expectedByes > 0) {
        expect(dag.r1RealMatches).toBe(n - expectedBracketSize / 2);
        expect(dag.baseWaves[0]).toBe(n - expectedBracketSize / 2);
      }

      // Cross-check closed-form DAG waves against actual non-skipped bracket rounds
      const roundCounts = new Map<number, number>();
      for (const id of bracket.matchOrder) {
        const node = bracket.matches[id]!;
        if (!node.isConditionalReset && node.status !== 'SKIPPED' && !node.p1Bye && !node.p2Bye) {
          roundCounts.set(node.round, (roundCounts.get(node.round) ?? 0) + 1);
        }
      }
      const actualWaves = [...roundCounts.keys()]
        .sort((a, b) => a - b)
        .map((r) => roundCounts.get(r)!);
      expect(dag.baseWaves).toEqual(actualWaves);

      // Play non-power-of-2 highlights & boundary sizes completely to champion
      if (n <= 20 || n === 24 || n === 35 || n === 48 || n === 65 || n === 99 || n === 128) {
        const doneTopSeed = playBracketToCompletion(bracket, (_id, p1) => p1);
        expect(getPlayedBracketMatchCount(doneTopSeed)).toBe(expectedMatches);
        expect(doneTopSeed.championId).toBe('P1');

        const doneUpset = playBracketToCompletion(bracket, (_id, _p1, p2) => p2, true);
        expect(getPlayedBracketMatchCount(doneUpset)).toBe(expectedMatches);
      }
    }
  });

  it('pads DOUBLE_ELIM cleanly across every N from 2 to 16 (both GF policies & out-of-order completion)', () => {
    for (let n = 2; n <= 16; n++) {
      const seeds = Array.from({ length: n }, (_, i) => `P${i + 1}`);
      for (const gfPolicy of ['BRACKET_RESET', 'SINGLE_SET_ADVANTAGE'] as GrandFinalsPolicy[]) {
        const config = {
          format: 'DOUBLE_ELIM' as const,
          upperCount: n,
          lowerCount: 0,
          grandFinalsPolicy: gfPolicy,
          advantageType: 'POINT_PLUS_ONE' as const,
        };
        const bracket = createBracket({ config, seededPlayerIds: seeds });
        const expectedBracketSize = Math.max(4, nextPowerOfTwo(n));
        const expectedByes = expectedBracketSize - n;

        expect(bracket.bracketSize).toBe(expectedBracketSize);
        expect(bracket.r1Byes).toBe(expectedByes);
        expect(bracket.expectedBaseMatches).toBe(2 * n - 2);
        expect(bracket.expectedMaxMatches).toBe(
          gfPolicy === 'BRACKET_RESET' ? 2 * n - 1 : 2 * n - 2,
        );

        const dag = getBracketDagWaves(config);
        expect(dag.baseWaves.reduce((sum, w) => sum + w, 0)).toBe(2 * n - 2);
        expect(dag.resetWave).toBe(gfPolicy === 'BRACKET_RESET' ? 1 : null);

        // Path 1: Upper wins GF1 (no reset)
        const noReset = playBracketToCompletion(bracket, (_id, p1) => p1, false);
        expect(getPlayedBracketMatchCount(noReset)).toBe(2 * n - 2);
        expect(noReset.resetTriggered).toBe(false);

        // Path 2: Lower upsets GF1 (reverse match order to stress async Lower bye propagation!)
        const upset = playBracketToCompletion(
          bracket,
          (id, p1, p2) => (id === 'GF1' ? p2 : p1),
          true,
        );
        if (gfPolicy === 'BRACKET_RESET') {
          expect(upset.resetTriggered).toBe(true);
          expect(getPlayedBracketMatchCount(upset)).toBe(2 * n - 1);
        } else {
          expect(upset.resetTriggered).toBe(false);
          expect(getPlayedBracketMatchCount(upset)).toBe(2 * n - 2);
        }

        // Path 3: All p2 wins (every upper seed upset!)
        const allP2 = playBracketToCompletion(bracket, (_id, _p1, p2) => p2, true);
        expect(getPlayedBracketMatchCount(allP2)).toBe(
          allP2.resetTriggered ? 2 * n - 1 : 2 * n - 2,
        );
      }
    }
  });

  it('rejects out-of-range bracket sizes cleanly', () => {
    expect(() =>
      createBracket({
        config: {
          format: 'SINGLE_ELIM',
          upperCount: 129,
          lowerCount: 0,
          grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
          advantageType: 'ORDER_PRIORITY',
        },
        seededPlayerIds: Array.from({ length: 129 }, (_, i) => `P${i + 1}`),
      }),
    ).toThrow(/SINGLE_ELIM supports 2\.\.128/);

    expect(() =>
      createBracket({
        config: {
          format: 'DOUBLE_ELIM',
          upperCount: 17,
          lowerCount: 0,
          grandFinalsPolicy: 'BRACKET_RESET',
          advantageType: 'POINT_PLUS_ONE',
        },
        seededPlayerIds: Array.from({ length: 17 }, (_, i) => `P${i + 1}`),
      }),
    ).toThrow(/DOUBLE_ELIM supports 2\.\.16/);
  });
});

describe('Deliverable 3 — Crockford Base32 Join Codes', () => {
  it('generates codes excluding I/L/O/U and remains idempotent under normalizeJoinCode', () => {
    expect(CROCKFORD_BASE32_ALPHABET).toHaveLength(32);
    expect(CROCKFORD_BASE32_ALPHABET).not.toMatch(/[ILOU]/);

    // Deterministic check reproducing exact "MK35-X9A2"
    const idx = (ch: string) => CROCKFORD_BASE32_ALPHABET.indexOf(ch);
    const fixed = generateJoinCode('MK35', {
      randomBytes: () => new Uint8Array([idx('X'), idx('9'), idx('A'), idx('2')]),
    });
    expect(fixed).toBe('MK35-X9A2');

    // Fuzz 2,000 generated codes across messy prefixes
    const prefixes = ['MK35', 'SSP8', 'BXA', 'OILO', 'ultra', '', '  hk-mk  ', 'TOKYO'];
    for (let i = 0; i < 2000; i++) {
      const code = generateJoinCode(prefixes[i % prefixes.length]);
      expect(code).not.toMatch(/[ILOU]/);
      expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{1,6}-[0-9A-HJKMNP-TV-Z]{4}$/);
      expect(normalizeJoinCode(code)).toBe(code);
      expect(isValidJoinCode(code)).toBe(true);
    }
  });

  it('normalizes lowercase, O->0, I/L->1, and spaces cleanly', () => {
    expect(normalizeJoinCode('mk35-x9a2')).toBe('MK35-X9A2');
    expect(normalizeJoinCode('  mk35 - xOIl  ')).toBe('MK35-X011');
    expect(normalizeJoinCode('iLo-oIl')).toBe('110-011');
    expect(normalizeJoinCode('MK35 X9A2')).toBe('MK35X9A2');
    expect(joinCodesMatch('mk35 x9a2', 'MK35-X9A2')).toBe(true);
    expect(joinCodesMatch('mk35-xo1l', 'MK35-X011')).toBe(true);
    expect(isValidJoinCode('MK35-X9A2')).toBe(true);
    expect(isValidJoinCode('MK35-XU22')).toBe(false);
    expect(isValidJoinCode('AB')).toBe(false);
  });
});

describe('Deliverable 2 — Exact Worked Makespan Examples & Wizard Step Pruning', () => {
  it('matches exact N=35 worked makespan examples from Board #35 / #38', () => {
    // N=35, 5R Swiss -> Split-Start DE Top 8 (4U+4L), 3on3 4pt prelim / 7pt Top Cut
    const s4 = estimateTournamentMakespan({
      entryStage: 'SWISS_TO_TOPCUT',
      playerCount: 35,
      swissRounds: 5,
      topCutSize: 8,
      topCutFormat: 'SPLIT_START_DE',
      grandFinalsPolicy: 'BRACKET_RESET',
      matchFormat: '3ON3_4_7',
      allowPhase2Resubmit: true,
      stadiumCount: 4,
    });
    expect(s4.minMinutes).toBe(175);
    expect(s4.maxMinutes).toBe(233);
    expect(s4.overtimeSeverity).toBe('OK');
    expect(s4.breakdown.prelim.waveSlotsMin).toBe(25);
    expect(s4.breakdown.prelim.pairingOverheadMinutes).toBe(12.5);
    expect(s4.breakdown.phase2Unlock.minMinutes).toBe(10);
    expect(s4.breakdown.topCut.waves).toEqual([4, 3, 1, 1, 1]);
    expect(s4.breakdown.topCut.resetWave).toBe(1);
    expect(s4.breakdown.topCut.waveSlotsMin).toBe(5);
    expect(s4.breakdown.topCut.waveSlotsMax).toBe(6);

    // Same setup with S=2 -> 281–373 min (RED) and +2 stadiums saves 106–140 min
    const s2 = estimateTournamentMakespan({
      entryStage: 'SWISS_TO_TOPCUT',
      playerCount: 35,
      swissRounds: 5,
      topCutSize: 8,
      topCutFormat: 'SPLIT_START_DE',
      grandFinalsPolicy: 'BRACKET_RESET',
      matchFormat: '3ON3_4_7',
      allowPhase2Resubmit: true,
      stadiumCount: 2,
    });
    expect(s2.minMinutes).toBe(281);
    expect(s2.maxMinutes).toBe(373);
    expect(s2.overtimeSeverity).toBe('RED');
    expect(s2.breakdown.prelim.waveSlotsMin).toBe(45);
    expect(s2.breakdown.topCut.waveSlotsMin).toBe(7);
    expect(s2.breakdown.topCut.waveSlotsMax).toBe(8);

    const addStadiumsMitigation = s2.mitigations.find((m) => m.id === 'add-stadiums-to-4');
    expect(addStadiumsMitigation).toBeDefined();
    expect(addStadiumsMitigation!.estimatedMinSaved).toBe(106);
    expect(addStadiumsMitigation!.estimatedMaxSaved).toBe(140);

    // 4pt all-through @ S=4 -> 158–209 min
    const s4FourPt = estimateTournamentMakespan({
      entryStage: 'SWISS_TO_TOPCUT',
      playerCount: 35,
      swissRounds: 5,
      topCutSize: 8,
      topCutFormat: 'SPLIT_START_DE',
      grandFinalsPolicy: 'BRACKET_RESET',
      matchFormat: '3ON3_4_4',
      allowPhase2Resubmit: true,
      stadiumCount: 4,
    });
    expect(s4FourPt.minMinutes).toBe(158);
    expect(s4FourPt.maxMinutes).toBe(209);
    expect(s4FourPt.overtimeSeverity).toBe('OK');

    // AFL Final Eight @ S=4, 7pt Top Cut -> 167–213 min, [4,2,2,1], zero Reset
    const s4Afl = estimateTournamentMakespan({
      entryStage: 'SWISS_TO_TOPCUT',
      playerCount: 35,
      swissRounds: 5,
      topCutSize: 8,
      topCutFormat: 'AFL_FINAL_EIGHT',
      grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
      matchFormat: '3ON3_4_7',
      allowPhase2Resubmit: true,
      stadiumCount: 4,
    });
    expect(s4Afl.minMinutes).toBe(167);
    expect(s4Afl.maxMinutes).toBe(213);
    expect(s4Afl.overtimeSeverity).toBe('OK');
    expect(s4Afl.breakdown.topCut.waves).toEqual([4, 2, 2, 1]);
    expect(s4Afl.breakdown.topCut.resetWave).toBeNull();

    // Non-power-of-2 Direct Elim uses r1RealMatches (not bracketSize/2) for Wave 1 makespan
    // Default includeThirdPlace=true adds THIRD_PLACE parallel to GF in the final wave ([..., 2])
    const de24 = estimateTournamentMakespan({
      entryStage: 'DIRECT_ELIM',
      playerCount: 24,
      topCutFormat: 'SINGLE_ELIM',
      matchFormat: '3ON3_4_4',
      stadiumCount: 4,
    });
    expect(de24.breakdown.prelim.minMinutes).toBe(0);
    expect(de24.breakdown.phase2Unlock.minMinutes).toBe(0);
    expect(de24.breakdown.topCut.waves).toEqual([8, 8, 4, 2, 2]);
    expect(de24.breakdown.topCut.matchesMin).toBe(24);

    const de24NoThird = estimateTournamentMakespan({
      entryStage: 'DIRECT_ELIM',
      playerCount: 24,
      topCutFormat: 'SINGLE_ELIM',
      includeThirdPlace: false,
      matchFormat: '3ON3_4_4',
      stadiumCount: 4,
    });
    expect(de24NoThird.breakdown.topCut.waves).toEqual([8, 8, 4, 2, 1]);
    expect(de24NoThird.breakdown.topCut.matchesMin).toBe(23);

    const de35 = estimateTournamentMakespan({
      entryStage: 'DIRECT_ELIM',
      playerCount: 35,
      topCutFormat: 'SINGLE_ELIM',
      matchFormat: '3ON3_4_4',
      stadiumCount: 4,
    });
    expect(de35.breakdown.topCut.waves).toEqual([3, 16, 8, 4, 2, 2]);
    expect(de35.breakdown.topCut.matchesMin).toBe(35);

    const de48 = estimateTournamentMakespan({
      entryStage: 'DIRECT_ELIM',
      playerCount: 48,
      topCutFormat: 'SINGLE_ELIM',
      matchFormat: '3ON3_4_4',
      stadiumCount: 4,
    });
    expect(de48.breakdown.topCut.waves).toEqual([16, 16, 8, 4, 2, 2]);
    expect(de48.breakdown.topCut.matchesMin).toBe(48);

    // Timed Ranked anti-camping warning + all Q5/Q6/Q8 fields round-trip cleanly
    const timedRec = buildWizardRecommendation({
      entryStage: 'TIMED_RANKED_TO_TOPCUT',
      playerCount: 32,
      timedMinutes: 60,
      minMatchesToQualify: 2,
      topCutSize: 8,
      topCutFormat: 'SPLIT_START_DE',
      matchFormat: 'TEAM_2HP_RELAY',
      deckRequirement: 'SUBMIT_BEFORE_CHECKIN',
      allowPhase2Resubmit: true,
      deckVisibility: 'OPEN_ALL_PHASES',
      stadiumCount: 4,
      discoveryMode: 'PUBLIC_GLOBE',
      seatCap: 40,
      waitlistEnabled: true,
      checkInLeadMinutes: 45,
      onSiteFeeNote: 'HK$80 FPS/PayMe',
    });
    expect(timedRec.manualMakespan.warnings.some((w) => w.includes('camping'))).toBe(true);
    expect(timedRec.recommendedAnswers.minMatchesToQualify).toBe(4);
    expect(timedRec.normalizedAnswers.discoveryMode).toBe('PUBLIC_GLOBE');
    expect(timedRec.normalizedAnswers.seatCap).toBe(40);
    expect(timedRec.normalizedAnswers.onSiteFeeNote).toBe('HK$80 FPS/PayMe');
  });

  it('prunes irrelevant questions cleanly across all entry stages and format locks', () => {
    const swiss = getWizardActiveSteps({ entryStage: 'SWISS_TO_TOPCUT', playerCount: 35 });
    expect(swiss.stepIds).toEqual(['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8']);
    expect(swiss.controls.q4Mode).toBe('SWISS_ROUNDS');
    expect(swiss.controls.showPhase2Resubmit).toBe(true);
    expect(swiss.controls.showGrandFinalsPolicy).toBe(true);

    const timed = getWizardActiveSteps({ entryStage: 'TIMED_RANKED_TO_TOPCUT', playerCount: 35 });
    expect(timed.stepIds).toEqual(['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8']);
    expect(timed.controls.q4Mode).toBe('TIMED_WINDOW');
    expect(timed.controls.showPhase2Resubmit).toBe(true);

    const direct = getWizardActiveSteps({
      entryStage: 'DIRECT_ELIM',
      playerCount: 35,
      topCutFormat: 'SINGLE_ELIM',
    });
    expect(direct.skippedStepIds).toContain('Q4');
    expect(direct.controls.q4Mode).toBe('NONE');
    expect(direct.controls.showTopCutSize).toBe(false);
    expect(direct.controls.showSeedingMode).toBe(true);
    expect(direct.controls.showPhase2Resubmit).toBe(false);
    expect(direct.controls.showGrandFinalsPolicy).toBe(false);

    const rrSmall = getWizardActiveSteps({ entryStage: 'ROUND_ROBIN', playerCount: 5 });
    expect(rrSmall.skippedStepIds).toEqual(['Q3', 'Q4']);
    expect(rrSmall.controls.showPhase2Resubmit).toBe(false);

    const rrMedium = getWizardActiveSteps({
      entryStage: 'ROUND_ROBIN',
      playerCount: 8,
      topCutSize: 4,
    });
    expect(rrMedium.skippedStepIds).toEqual(['Q4']);
    expect(rrMedium.controls.showRoundRobinPlayoffToggle).toBe(true);
    expect(rrMedium.controls.showPhase2Resubmit).toBe(true);

    // AFL auto-locks K=8 and hides Reset
    const aflCoerced = normalizeWizardAnswers(
      {
        entryStage: 'SWISS_TO_TOPCUT',
        playerCount: 35,
        topCutSize: 12,
        topCutFormat: 'AFL_FINAL_EIGHT',
        grandFinalsPolicy: 'BRACKET_RESET',
      },
      'topCutFormat',
    );
    expect(aflCoerced.answers.topCutSize).toBe(8);
    expect(aflCoerced.answers.grandFinalsPolicy).toBe('SINGLE_SET_ADVANTAGE');
    const aflSteps = getWizardActiveSteps(aflCoerced.answers);
    expect(aflSteps.controls.showAflLockedCutBanner).toBe(true);
    expect(aflSteps.controls.showGrandFinalsPolicy).toBe(false);

    // K=12 locks to SPLIT_START_DE (4U+8L)
    const k12Formats = getLegalFormatsForCut('SWISS_TO_TOPCUT', 35, 12);
    expect(k12Formats.legalFormats).toHaveLength(1);
    expect(k12Formats.legalFormats[0]!.format).toBe('SPLIT_START_DE');
    expect(k12Formats.legalFormats[0]!.upperCount).toBe(4);
    expect(k12Formats.legalFormats[0]!.lowerCount).toBe(8);

    // N < 6 in Swiss / Timed-Ranked requires reroute and auto-coerces to ROUND_ROBIN
    for (const stage of ['SWISS_TO_TOPCUT', 'TIMED_RANKED_TO_TOPCUT'] as WizardEntryStage[]) {
      const cutOpts = getLegalTopCutOptions(stage, 5);
      expect(cutOpts.requiresEntryStageReroute).toBe(true);
      expect(cutOpts.suggestedEntryStages).toEqual(['ROUND_ROBIN', 'DIRECT_ELIM']);
      const coerced = normalizeWizardAnswers({ entryStage: stage, playerCount: 5 });
      expect(coerced.answers.entryStage).toBe('ROUND_ROBIN');
    }

    // DOUBLE_ELIM capped at N <= 16 for DIRECT_ELIM
    expect(getLegalFormatsForCut('DIRECT_ELIM', 16, 16).legalFormats.map((f) => f.format)).toEqual([
      'SINGLE_ELIM',
      'DOUBLE_ELIM',
    ]);
    expect(getLegalFormatsForCut('DIRECT_ELIM', 17, 17).legalFormats.map((f) => f.format)).toEqual([
      'SINGLE_ELIM',
    ]);
    const de35Coerced = normalizeWizardAnswers({
      entryStage: 'DIRECT_ELIM',
      playerCount: 35,
      topCutFormat: 'DOUBLE_ELIM',
    });
    expect(de35Coerced.answers.topCutFormat).toBe('SINGLE_ELIM');
  });

  it('builds side-by-side recommendation diffs for N=35 4R Swiss bubble risk and RR match explosion', () => {
    const rec4R = buildWizardRecommendation({
      entryStage: 'SWISS_TO_TOPCUT',
      playerCount: 35,
      swissRounds: 4,
      topCutSize: 8,
      topCutFormat: 'SPLIT_START_DE',
      grandFinalsPolicy: 'BRACKET_RESET',
      matchFormat: '3ON3_4_7',
      stadiumCount: 4,
    });
    expect(rec4R.manualAdvisorReport!.cutAnalysis.bubbleRiskLevel).toBe('SEVERE');
    expect(rec4R.recommendedAnswers.swissRounds).toBe(5);
    expect(rec4R.recommendedAdvisorReport!.cutAnalysis.oneLossOrBetterCutMax).toBe(0);
    expect(rec4R.matchesRecommendation).toBe(false);
    expect(rec4R.diffs.some((d) => d.field === 'swissRounds')).toBe(true);

    // Round Robin N=35 warns 595 matches and recommends Swiss -> Top Cut
    const rr35Opts = getLegalTopCutOptions('ROUND_ROBIN', 35);
    expect(rr35Opts.warning).toContain('595');
    const recRr35 = buildWizardRecommendation({
      entryStage: 'ROUND_ROBIN',
      playerCount: 35,
      stadiumCount: 4,
    });
    expect(recRr35.recommendedAnswers.entryStage).toBe('SWISS_TO_TOPCUT');
    expect(recRr35.recommendedAnswers.swissRounds).toBe(5);
    expect(recRr35.recommendedMakespan.maxMinutes).toBeLessThan(recRr35.manualMakespan.maxMinutes);
  });
});

describe('Prototype B — Exhaustive Wizard FSM Matrix Verification (0 Dead Ends, 0 Bracket Crashes)', () => {
  it('exhaustively verifies every legal Q1 × N(3..64, 80, 96, 128) × K × Format × S path', () => {
    const stages: WizardEntryStage[] = [
      'SWISS_TO_TOPCUT',
      'TIMED_RANKED_TO_TOPCUT',
      'DIRECT_ELIM',
      'ROUND_ROBIN',
    ];
    const fieldSizes = [
      ...Array.from({ length: 62 }, (_, i) => i + 3), // 3..64 inclusive
      80,
      96,
      128,
    ];
    const stadiums = [1, 2, 4, 8];
    const policies: GrandFinalsPolicy[] = ['BRACKET_RESET', 'SINGLE_SET_ADVANTAGE'];

    let checkedPaths = 0;
    let bracketsCreated = 0;

    for (const entryStage of stages) {
      for (const playerCount of fieldSizes) {
        const cutOpts = getLegalTopCutOptions(entryStage, playerCount);

        if (cutOpts.requiresEntryStageReroute) {
          // Verify reroute options exist and normalize never dead-ends
          expect(cutOpts.suggestedEntryStages.length).toBeGreaterThan(0);
          const { answers } = normalizeWizardAnswers({ entryStage, playerCount });
          expect(answers.entryStage).not.toBe(entryStage);
          const steps = getWizardActiveSteps(answers);
          expect(steps.stepIds.length).toBeGreaterThanOrEqual(6);
          checkedPaths++;
          continue;
        }

        expect(cutOpts.legalCutSizes.length).toBeGreaterThan(0);

        for (const topCutSize of cutOpts.legalCutSizes) {
          const formatOpts = getLegalFormatsForCut(entryStage, playerCount, topCutSize);
          expect(formatOpts.legalFormats.length).toBeGreaterThan(0);

          for (const fmt of formatOpts.legalFormats) {
            const applicablePolicies = fmt.supportsBracketReset
              ? policies
              : (['SINGLE_SET_ADVANTAGE'] as GrandFinalsPolicy[]);

            for (const grandFinalsPolicy of applicablePolicies) {
              const baseAnswers = createDefaultWizardAnswers({
                entryStage,
                playerCount,
                topCutSize,
                topCutFormat: fmt.format,
                grandFinalsPolicy,
                seedingMode: entryStage === 'DIRECT_ELIM' ? 'GLICKO2' : 'STANDINGS',
                swissRounds: playerCount <= 12 ? 3 : playerCount <= 24 ? 4 : 5,
                stadiumCount: 4,
              });

              // Verify zero drift after normalization
              expect(baseAnswers.entryStage).toBe(entryStage);
              expect(baseAnswers.topCutSize).toBe(topCutSize);
              expect(baseAnswers.topCutFormat).toBe(fmt.format);

              // Verify active steps exist with no dead ends
              const active = getWizardActiveSteps(baseAnswers);
              expect(active.stepIds.length).toBeGreaterThanOrEqual(6);

              // Verify createBracket NEVER throws for any legal path with a bracket
              const topCutConfig = wizardAnswersToTopCutConfig(baseAnswers);
              if (entryStage === 'ROUND_ROBIN' && topCutSize === 0) {
                expect(topCutConfig).toBeNull();
              } else {
                expect(topCutConfig).not.toBeNull();
                const seeds = Array.from({ length: topCutSize }, (_, i) => `P${i + 1}`);
                const bracket = createBracket({ config: topCutConfig!, seededPlayerIds: seeds });
                expect(bracket.totalEntrants).toBe(topCutSize);
                expect(getReadyBracketMatches(bracket).length).toBeGreaterThan(0);
                bracketsCreated++;
              }

              // Verify makespan monotonicity across stadium counts S ∈ {1, 2, 4, 8}
              let prevMax = Infinity;
              for (const stadiumCount of stadiums) {
                const est = estimateTournamentMakespan({ ...baseAnswers, stadiumCount });
                expect(Number.isFinite(est.minMinutes)).toBe(true);
                expect(Number.isFinite(est.maxMinutes)).toBe(true);
                expect(est.minMinutes).toBeGreaterThan(0);
                expect(est.maxMinutes).toBeGreaterThanOrEqual(est.minMinutes);
                expect(est.maxMinutes).toBeLessThanOrEqual(prevMax);
                prevMax = est.maxMinutes;
                checkedPaths++;
              }
            }
          }
        }
      }
    }

    expect(checkedPaths).toBeGreaterThan(3000);
    expect(bracketsCreated).toBeGreaterThan(750);
  });

  it('coerces every adversarial/invalid Q1 × N × K × Format input into a valid non-crashing state', () => {
    const stages: WizardEntryStage[] = [
      'SWISS_TO_TOPCUT',
      'TIMED_RANKED_TO_TOPCUT',
      'DIRECT_ELIM',
      'ROUND_ROBIN',
    ];
    const trickyN = [3, 4, 5, 6, 8, 9, 12, 13, 16, 17, 24, 35, 48, 128, 160];
    const trickyK = [0, 4, 8, 12, 16, 24, 35];
    const allFormats: WizardTopCutFormat[] = [
      'SPLIT_START_DE',
      'AFL_FINAL_EIGHT',
      'SINGLE_ELIM',
      'DOUBLE_ELIM',
      'NONE',
    ];

    for (const entryStage of stages) {
      for (const playerCount of trickyN) {
        for (const topCutSize of trickyK) {
          for (const topCutFormat of allFormats) {
            const { answers } = normalizeWizardAnswers(
              {
                entryStage,
                playerCount,
                topCutSize,
                topCutFormat,
                grandFinalsPolicy: 'BRACKET_RESET',
              },
              'topCutFormat',
            );

            const est = estimateTournamentMakespan(answers);
            expect(est.minMinutes).toBeGreaterThan(0);
            expect(est.maxMinutes).toBeGreaterThanOrEqual(est.minMinutes);

            const cfg = wizardAnswersToTopCutConfig(answers);
            if (cfg) {
              const totalReq =
                cfg.format === 'AFL_FINAL_EIGHT' ? 8 : cfg.upperCount + cfg.lowerCount;
              const seeds = Array.from({ length: totalReq }, (_, i) => `P${i + 1}`);
              const bracket = createBracket({ config: cfg, seededPlayerIds: seeds });
              expect(getReadyBracketMatches(bracket).length).toBeGreaterThan(0);
            }
          }
        }
      }
    }
  });

  it('verifies buildWizardRecommendation produces legal, runnable brackets across N=3..64 and 128', () => {
    const stages: WizardEntryStage[] = [
      'SWISS_TO_TOPCUT',
      'TIMED_RANKED_TO_TOPCUT',
      'DIRECT_ELIM',
      'ROUND_ROBIN',
    ];
    const sampleN = [3, 5, 6, 8, 12, 16, 24, 35, 48, 64, 128];

    for (const entryStage of stages) {
      for (const playerCount of sampleN) {
        const rec = buildWizardRecommendation({
          entryStage,
          playerCount,
          stadiumCount: 4,
          venueTimeCapMinutes: 240,
        });
        expect(rec.recommendedMakespan.minMinutes).toBeGreaterThan(0);
        if (rec.recommendedTopCutConfig) {
          const cfg = rec.recommendedTopCutConfig;
          const totalReq =
            cfg.format === 'AFL_FINAL_EIGHT' ? 8 : cfg.upperCount + cfg.lowerCount;
          const seeds = Array.from({ length: totalReq }, (_, i) => `P${i + 1}`);
          const bracket = createBracket({ config: cfg, seededPlayerIds: seeds });
          expect(getReadyBracketMatches(bracket).length).toBeGreaterThan(0);
        }
      }
    }
  });
});
