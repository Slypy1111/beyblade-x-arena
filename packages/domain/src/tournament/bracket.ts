import type {
  AdvantageType,
  BracketLane,
  BracketMatchNode,
  BracketState,
  ForfeitSide,
  GrandFinalsPolicy,
  SeedSource,
  ShieldState,
  TopCutConfig,
} from './types.js';

interface BlueprintNode {
  matchId: string;
  round: number;
  roundLabel: string;
  lane: BracketLane;
  isConditionalReset?: boolean;
  p1Source: SeedSource;
  p2Source: SeedSource;
  p1InitShield: ShieldState;
  p2InitShield: ShieldState;
  winnerNextMatchId: string | null;
  winnerNextSlot: 'p1' | 'p2' | null;
  loserNextMatchId: string | null;
  loserNextSlot: 'p1' | 'p2' | null;
  dropLabel: string | null;
}

function buildSplitStart4U4L(gfPolicy: GrandFinalsPolicy): BlueprintNode[] {
  const hasReset = gfPolicy === 'BRACKET_RESET';
  const nodes: BlueprintNode[] = [
    // Upper Semifinals (Seeds 1-4 start with Active Resurrection Shield)
    {
      matchId: 'US1',
      round: 1,
      roundLabel: 'Upper Semifinal 1',
      lane: 'UPPER',
      p1Source: { type: 'SEED', seed: 1 },
      p2Source: { type: 'SEED', seed: 4 },
      p1InitShield: 'ACTIVE',
      p2InitShield: 'ACTIVE',
      winnerNextMatchId: 'UF',
      winnerNextSlot: 'p1',
      loserNextMatchId: 'LR2-1', // Straight drop: chalk #4 vs #5 (sum 9), 0% rematches through LSF
      loserNextSlot: 'p1',
      dropLabel: 'Loser -> LR2-1 (Shield Consumed)',
    },
    {
      matchId: 'US2',
      round: 1,
      roundLabel: 'Upper Semifinal 2',
      lane: 'UPPER',
      p1Source: { type: 'SEED', seed: 2 },
      p2Source: { type: 'SEED', seed: 3 },
      p1InitShield: 'ACTIVE',
      p2InitShield: 'ACTIVE',
      winnerNextMatchId: 'UF',
      winnerNextSlot: 'p2',
      loserNextMatchId: 'LR2-2', // Straight drop: chalk #3 vs #6 (sum 9), 0% rematches through LSF
      loserNextSlot: 'p1',
      dropLabel: 'Loser -> LR2-2 (Shield Consumed)',
    },
    // Lower Round 1 (Seeds 5-8 start Sudden Death)
    {
      matchId: 'LR1-1',
      round: 1,
      roundLabel: 'Lower Round 1-A',
      lane: 'LOWER',
      p1Source: { type: 'SEED', seed: 5 },
      p2Source: { type: 'SEED', seed: 8 },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LR2-1',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'LR1-2',
      round: 1,
      roundLabel: 'Lower Round 1-B',
      lane: 'LOWER',
      p1Source: { type: 'SEED', seed: 6 },
      p2Source: { type: 'SEED', seed: 7 },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LR2-2',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    // Lower Round 2 (Straight Upper Drop Round — uniform chalk sum 9: #4v#5 & #3v#6)
    {
      matchId: 'LR2-1',
      round: 2,
      roundLabel: 'Lower Round 2-A',
      lane: 'LOWER',
      p1Source: { type: 'LOSER_OF', matchId: 'US1' },
      p2Source: { type: 'WINNER_OF', matchId: 'LR1-1' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LSF',
      winnerNextSlot: 'p1',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'LR2-2',
      round: 2,
      roundLabel: 'Lower Round 2-B',
      lane: 'LOWER',
      p1Source: { type: 'LOSER_OF', matchId: 'US2' },
      p2Source: { type: 'WINNER_OF', matchId: 'LR1-2' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LSF',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    // Upper Final
    {
      matchId: 'UF',
      round: 2,
      roundLabel: 'Upper Final',
      lane: 'UPPER',
      p1Source: { type: 'WINNER_OF', matchId: 'US1' },
      p2Source: { type: 'WINNER_OF', matchId: 'US2' },
      p1InitShield: 'ACTIVE',
      p2InitShield: 'ACTIVE',
      winnerNextMatchId: 'GF1',
      winnerNextSlot: 'p1',
      loserNextMatchId: 'LF',
      loserNextSlot: 'p1',
      dropLabel: 'Loser -> Lower Final (Shield Consumed)',
    },
    // Lower Semifinal
    {
      matchId: 'LSF',
      round: 3,
      roundLabel: 'Lower Semifinal',
      lane: 'LOWER',
      p1Source: { type: 'WINNER_OF', matchId: 'LR2-1' },
      p2Source: { type: 'WINNER_OF', matchId: 'LR2-2' },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LF',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    // Lower Final
    {
      matchId: 'LF',
      round: 4,
      roundLabel: 'Lower Final',
      lane: 'LOWER',
      p1Source: { type: 'LOSER_OF', matchId: 'UF' },
      p2Source: { type: 'WINNER_OF', matchId: 'LSF' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'GF1',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    // Grand Finals Set 1
    {
      matchId: 'GF1',
      round: 5,
      roundLabel: hasReset ? 'Grand Finals (Set 1)' : 'Grand Finals',
      lane: 'FINALS',
      p1Source: { type: 'WINNER_OF', matchId: 'UF' },
      p2Source: { type: 'WINNER_OF', matchId: 'LF' },
      p1InitShield: hasReset ? 'ACTIVE' : 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: null,
      winnerNextSlot: null,
      loserNextMatchId: hasReset ? 'GF_RESET' : null,
      loserNextSlot: hasReset ? 'p1' : null,
      dropLabel: hasReset ? 'If Upper loses -> Bracket Reset (GF2)' : null,
    },
  ];

  if (hasReset) {
    nodes.push({
      matchId: 'GF_RESET',
      round: 6,
      roundLabel: 'Grand Finals Reset (If Game)',
      lane: 'FINALS',
      isConditionalReset: true,
      p1Source: { type: 'LOSER_OF', matchId: 'GF1' },
      p2Source: { type: 'WINNER_OF', matchId: 'GF1' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: null,
      winnerNextSlot: null,
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    });
  }

  return nodes;
}

function buildSplitStart4U8L(gfPolicy: GrandFinalsPolicy): BlueprintNode[] {
  const hasReset = gfPolicy === 'BRACKET_RESET';
  const nodes: BlueprintNode[] = [
    // Lower Round 1 (Seeds 5-12)
    {
      matchId: 'LR1-1',
      round: 1,
      roundLabel: 'Lower Round 1-A',
      lane: 'LOWER',
      p1Source: { type: 'SEED', seed: 5 },
      p2Source: { type: 'SEED', seed: 12 },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LR2-1',
      winnerNextSlot: 'p1',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'LR1-2',
      round: 1,
      roundLabel: 'Lower Round 1-B',
      lane: 'LOWER',
      p1Source: { type: 'SEED', seed: 8 },
      p2Source: { type: 'SEED', seed: 9 },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LR2-1',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'LR1-3',
      round: 1,
      roundLabel: 'Lower Round 1-C',
      lane: 'LOWER',
      p1Source: { type: 'SEED', seed: 6 },
      p2Source: { type: 'SEED', seed: 11 },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LR2-2',
      winnerNextSlot: 'p1',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'LR1-4',
      round: 1,
      roundLabel: 'Lower Round 1-D',
      lane: 'LOWER',
      p1Source: { type: 'SEED', seed: 7 },
      p2Source: { type: 'SEED', seed: 10 },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LR2-2',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    // Upper Semifinals (Seeds 1-4)
    {
      matchId: 'US1',
      round: 2,
      roundLabel: 'Upper Semifinal 1',
      lane: 'UPPER',
      p1Source: { type: 'SEED', seed: 1 },
      p2Source: { type: 'SEED', seed: 4 },
      p1InitShield: 'ACTIVE',
      p2InitShield: 'ACTIVE',
      winnerNextMatchId: 'UF',
      winnerNextSlot: 'p1',
      loserNextMatchId: 'LR3-2', // Cross-over
      loserNextSlot: 'p1',
      dropLabel: 'Loser -> LR3-2 (Shield Consumed)',
    },
    {
      matchId: 'US2',
      round: 2,
      roundLabel: 'Upper Semifinal 2',
      lane: 'UPPER',
      p1Source: { type: 'SEED', seed: 2 },
      p2Source: { type: 'SEED', seed: 3 },
      p1InitShield: 'ACTIVE',
      p2InitShield: 'ACTIVE',
      winnerNextMatchId: 'UF',
      winnerNextSlot: 'p2',
      loserNextMatchId: 'LR3-1', // Cross-over
      loserNextSlot: 'p1',
      dropLabel: 'Loser -> LR3-1 (Shield Consumed)',
    },
    // Lower Round 2
    {
      matchId: 'LR2-1',
      round: 2,
      roundLabel: 'Lower Round 2-A',
      lane: 'LOWER',
      p1Source: { type: 'WINNER_OF', matchId: 'LR1-1' },
      p2Source: { type: 'WINNER_OF', matchId: 'LR1-2' },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LR3-1',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'LR2-2',
      round: 2,
      roundLabel: 'Lower Round 2-B',
      lane: 'LOWER',
      p1Source: { type: 'WINNER_OF', matchId: 'LR1-3' },
      p2Source: { type: 'WINNER_OF', matchId: 'LR1-4' },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LR3-2',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    // Lower Round 3 (Upper Semis Drop-In)
    {
      matchId: 'LR3-1',
      round: 3,
      roundLabel: 'Lower Round 3-A',
      lane: 'LOWER',
      p1Source: { type: 'LOSER_OF', matchId: 'US2' },
      p2Source: { type: 'WINNER_OF', matchId: 'LR2-1' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LSF',
      winnerNextSlot: 'p1',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'LR3-2',
      round: 3,
      roundLabel: 'Lower Round 3-B',
      lane: 'LOWER',
      p1Source: { type: 'LOSER_OF', matchId: 'US1' },
      p2Source: { type: 'WINNER_OF', matchId: 'LR2-2' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LSF',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    // Upper Final
    {
      matchId: 'UF',
      round: 3,
      roundLabel: 'Upper Final',
      lane: 'UPPER',
      p1Source: { type: 'WINNER_OF', matchId: 'US1' },
      p2Source: { type: 'WINNER_OF', matchId: 'US2' },
      p1InitShield: 'ACTIVE',
      p2InitShield: 'ACTIVE',
      winnerNextMatchId: 'GF1',
      winnerNextSlot: 'p1',
      loserNextMatchId: 'LF',
      loserNextSlot: 'p1',
      dropLabel: 'Loser -> Lower Final (Shield Consumed)',
    },
    // Lower Semifinal
    {
      matchId: 'LSF',
      round: 4,
      roundLabel: 'Lower Semifinal',
      lane: 'LOWER',
      p1Source: { type: 'WINNER_OF', matchId: 'LR3-1' },
      p2Source: { type: 'WINNER_OF', matchId: 'LR3-2' },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LF',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    // Lower Final
    {
      matchId: 'LF',
      round: 5,
      roundLabel: 'Lower Final',
      lane: 'LOWER',
      p1Source: { type: 'LOSER_OF', matchId: 'UF' },
      p2Source: { type: 'WINNER_OF', matchId: 'LSF' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'GF1',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    // Grand Finals
    {
      matchId: 'GF1',
      round: 6,
      roundLabel: hasReset ? 'Grand Finals (Set 1)' : 'Grand Finals',
      lane: 'FINALS',
      p1Source: { type: 'WINNER_OF', matchId: 'UF' },
      p2Source: { type: 'WINNER_OF', matchId: 'LF' },
      p1InitShield: hasReset ? 'ACTIVE' : 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: null,
      winnerNextSlot: null,
      loserNextMatchId: hasReset ? 'GF_RESET' : null,
      loserNextSlot: hasReset ? 'p1' : null,
      dropLabel: hasReset ? 'If Upper loses -> Bracket Reset (GF2)' : null,
    },
  ];

  if (hasReset) {
    nodes.push({
      matchId: 'GF_RESET',
      round: 7,
      roundLabel: 'Grand Finals Reset (If Game)',
      lane: 'FINALS',
      isConditionalReset: true,
      p1Source: { type: 'LOSER_OF', matchId: 'GF1' },
      p2Source: { type: 'WINNER_OF', matchId: 'GF1' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: null,
      winnerNextSlot: null,
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    });
  }

  return nodes;
}

function buildSplitStart8U8L(gfPolicy: GrandFinalsPolicy): BlueprintNode[] {
  const hasReset = gfPolicy === 'BRACKET_RESET';
  const nodes: BlueprintNode[] = [
    // Upper Quarterfinals (Seeds 1-8) — Verified Single-Inversion parity:
    // UQF1..4 drop STRAIGHT to LR2-1..4 (uniform chalk sum 17: #8v#9, #5v#12, #7v#10, #6v#11),
    // while US1/US2 cross-invert into LR4-2/LR4-1 (0% rematches through LR4!).
    {
      matchId: 'UQF1',
      round: 1,
      roundLabel: 'Upper Quarterfinal 1',
      lane: 'UPPER',
      p1Source: { type: 'SEED', seed: 1 },
      p2Source: { type: 'SEED', seed: 8 },
      p1InitShield: 'ACTIVE',
      p2InitShield: 'ACTIVE',
      winnerNextMatchId: 'US1',
      winnerNextSlot: 'p1',
      loserNextMatchId: 'LR2-1',
      loserNextSlot: 'p1',
      dropLabel: 'Loser -> LR2-1 (Shield Consumed)',
    },
    {
      matchId: 'UQF2',
      round: 1,
      roundLabel: 'Upper Quarterfinal 2',
      lane: 'UPPER',
      p1Source: { type: 'SEED', seed: 4 },
      p2Source: { type: 'SEED', seed: 5 },
      p1InitShield: 'ACTIVE',
      p2InitShield: 'ACTIVE',
      winnerNextMatchId: 'US1',
      winnerNextSlot: 'p2',
      loserNextMatchId: 'LR2-2',
      loserNextSlot: 'p1',
      dropLabel: 'Loser -> LR2-2 (Shield Consumed)',
    },
    {
      matchId: 'UQF3',
      round: 1,
      roundLabel: 'Upper Quarterfinal 3',
      lane: 'UPPER',
      p1Source: { type: 'SEED', seed: 2 },
      p2Source: { type: 'SEED', seed: 7 },
      p1InitShield: 'ACTIVE',
      p2InitShield: 'ACTIVE',
      winnerNextMatchId: 'US2',
      winnerNextSlot: 'p1',
      loserNextMatchId: 'LR2-3',
      loserNextSlot: 'p1',
      dropLabel: 'Loser -> LR2-3 (Shield Consumed)',
    },
    {
      matchId: 'UQF4',
      round: 1,
      roundLabel: 'Upper Quarterfinal 4',
      lane: 'UPPER',
      p1Source: { type: 'SEED', seed: 3 },
      p2Source: { type: 'SEED', seed: 6 },
      p1InitShield: 'ACTIVE',
      p2InitShield: 'ACTIVE',
      winnerNextMatchId: 'US2',
      winnerNextSlot: 'p2',
      loserNextMatchId: 'LR2-4',
      loserNextSlot: 'p1',
      dropLabel: 'Loser -> LR2-4 (Shield Consumed)',
    },
    // Lower Round 1 (Seeds 9-16)
    {
      matchId: 'LR1-1',
      round: 1,
      roundLabel: 'Lower Round 1-A',
      lane: 'LOWER',
      p1Source: { type: 'SEED', seed: 9 },
      p2Source: { type: 'SEED', seed: 16 },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LR2-1',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'LR1-2',
      round: 1,
      roundLabel: 'Lower Round 1-B',
      lane: 'LOWER',
      p1Source: { type: 'SEED', seed: 12 },
      p2Source: { type: 'SEED', seed: 13 },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LR2-2',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'LR1-3',
      round: 1,
      roundLabel: 'Lower Round 1-C',
      lane: 'LOWER',
      p1Source: { type: 'SEED', seed: 10 },
      p2Source: { type: 'SEED', seed: 15 },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LR2-3',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'LR1-4',
      round: 1,
      roundLabel: 'Lower Round 1-D',
      lane: 'LOWER',
      p1Source: { type: 'SEED', seed: 11 },
      p2Source: { type: 'SEED', seed: 14 },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LR2-4',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    // Lower Round 2 (UQF Straight Drop-In — uniform chalk sum 17 across all 4 matches)
    {
      matchId: 'LR2-1',
      round: 2,
      roundLabel: 'Lower Round 2-A',
      lane: 'LOWER',
      p1Source: { type: 'LOSER_OF', matchId: 'UQF1' },
      p2Source: { type: 'WINNER_OF', matchId: 'LR1-1' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LR3-1',
      winnerNextSlot: 'p1',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'LR2-2',
      round: 2,
      roundLabel: 'Lower Round 2-B',
      lane: 'LOWER',
      p1Source: { type: 'LOSER_OF', matchId: 'UQF2' },
      p2Source: { type: 'WINNER_OF', matchId: 'LR1-2' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LR3-1',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'LR2-3',
      round: 2,
      roundLabel: 'Lower Round 2-C',
      lane: 'LOWER',
      p1Source: { type: 'LOSER_OF', matchId: 'UQF3' },
      p2Source: { type: 'WINNER_OF', matchId: 'LR1-3' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LR3-2',
      winnerNextSlot: 'p1',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'LR2-4',
      round: 2,
      roundLabel: 'Lower Round 2-D',
      lane: 'LOWER',
      p1Source: { type: 'LOSER_OF', matchId: 'UQF4' },
      p2Source: { type: 'WINNER_OF', matchId: 'LR1-4' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LR3-2',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    // Upper Semifinals: Single-Inversion cross-over drops!
    // L(US1) [from UQF1/2] routes to LR4-2 (vs UQF3/4 + LR1-3/4 half -> 0% rematch!)
    // L(US2) [from UQF3/4] routes to LR4-1 (vs UQF1/2 + LR1-1/2 half -> 0% rematch!)
    {
      matchId: 'US1',
      round: 2,
      roundLabel: 'Upper Semifinal 1',
      lane: 'UPPER',
      p1Source: { type: 'WINNER_OF', matchId: 'UQF1' },
      p2Source: { type: 'WINNER_OF', matchId: 'UQF2' },
      p1InitShield: 'ACTIVE',
      p2InitShield: 'ACTIVE',
      winnerNextMatchId: 'UF',
      winnerNextSlot: 'p1',
      loserNextMatchId: 'LR4-2',
      loserNextSlot: 'p1',
      dropLabel: 'Loser -> LR4-2 (Anti-Rematch Drop)',
    },
    {
      matchId: 'US2',
      round: 2,
      roundLabel: 'Upper Semifinal 2',
      lane: 'UPPER',
      p1Source: { type: 'WINNER_OF', matchId: 'UQF3' },
      p2Source: { type: 'WINNER_OF', matchId: 'UQF4' },
      p1InitShield: 'ACTIVE',
      p2InitShield: 'ACTIVE',
      winnerNextMatchId: 'UF',
      winnerNextSlot: 'p2',
      loserNextMatchId: 'LR4-1',
      loserNextSlot: 'p1',
      dropLabel: 'Loser -> LR4-1 (Anti-Rematch Drop)',
    },
    // Lower Round 3
    {
      matchId: 'LR3-1',
      round: 3,
      roundLabel: 'Lower Round 3-A',
      lane: 'LOWER',
      p1Source: { type: 'WINNER_OF', matchId: 'LR2-1' },
      p2Source: { type: 'WINNER_OF', matchId: 'LR2-2' },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LR4-1',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'LR3-2',
      round: 3,
      roundLabel: 'Lower Round 3-B',
      lane: 'LOWER',
      p1Source: { type: 'WINNER_OF', matchId: 'LR2-3' },
      p2Source: { type: 'WINNER_OF', matchId: 'LR2-4' },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LR4-2',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    // Lower Round 4 (US Cross-Inverted Drop-In: US2->LR4-1, US1->LR4-2)
    {
      matchId: 'LR4-1',
      round: 4,
      roundLabel: 'Lower Round 4-A',
      lane: 'LOWER',
      p1Source: { type: 'LOSER_OF', matchId: 'US2' },
      p2Source: { type: 'WINNER_OF', matchId: 'LR3-1' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LSF',
      winnerNextSlot: 'p1',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'LR4-2',
      round: 4,
      roundLabel: 'Lower Round 4-B',
      lane: 'LOWER',
      p1Source: { type: 'LOSER_OF', matchId: 'US1' },
      p2Source: { type: 'WINNER_OF', matchId: 'LR3-2' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LSF',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    // Upper Final
    {
      matchId: 'UF',
      round: 4,
      roundLabel: 'Upper Final',
      lane: 'UPPER',
      p1Source: { type: 'WINNER_OF', matchId: 'US1' },
      p2Source: { type: 'WINNER_OF', matchId: 'US2' },
      p1InitShield: 'ACTIVE',
      p2InitShield: 'ACTIVE',
      winnerNextMatchId: 'GF1',
      winnerNextSlot: 'p1',
      loserNextMatchId: 'LF',
      loserNextSlot: 'p1',
      dropLabel: 'Loser -> Lower Final (Shield Consumed)',
    },
    // Lower Semifinal
    {
      matchId: 'LSF',
      round: 5,
      roundLabel: 'Lower Semifinal',
      lane: 'LOWER',
      p1Source: { type: 'WINNER_OF', matchId: 'LR4-1' },
      p2Source: { type: 'WINNER_OF', matchId: 'LR4-2' },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LF',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    // Lower Final
    {
      matchId: 'LF',
      round: 6,
      roundLabel: 'Lower Final',
      lane: 'LOWER',
      p1Source: { type: 'LOSER_OF', matchId: 'UF' },
      p2Source: { type: 'WINNER_OF', matchId: 'LSF' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'GF1',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    // Grand Finals
    {
      matchId: 'GF1',
      round: 7,
      roundLabel: hasReset ? 'Grand Finals (Set 1)' : 'Grand Finals',
      lane: 'FINALS',
      p1Source: { type: 'WINNER_OF', matchId: 'UF' },
      p2Source: { type: 'WINNER_OF', matchId: 'LF' },
      p1InitShield: hasReset ? 'ACTIVE' : 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: null,
      winnerNextSlot: null,
      loserNextMatchId: hasReset ? 'GF_RESET' : null,
      loserNextSlot: hasReset ? 'p1' : null,
      dropLabel: hasReset ? 'If Upper loses -> Bracket Reset (GF2)' : null,
    },
  ];

  if (hasReset) {
    nodes.push({
      matchId: 'GF_RESET',
      round: 8,
      roundLabel: 'Grand Finals Reset (If Game)',
      lane: 'FINALS',
      isConditionalReset: true,
      p1Source: { type: 'LOSER_OF', matchId: 'GF1' },
      p2Source: { type: 'WINNER_OF', matchId: 'GF1' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: null,
      winnerNextSlot: null,
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    });
  }

  return nodes;
}

function buildSplitStart2U2L(gfPolicy: GrandFinalsPolicy): BlueprintNode[] {
  const hasReset = gfPolicy === 'BRACKET_RESET';
  const nodes: BlueprintNode[] = [
    {
      matchId: 'UF',
      round: 1,
      roundLabel: 'Upper Final (1 vs 2)',
      lane: 'UPPER',
      p1Source: { type: 'SEED', seed: 1 },
      p2Source: { type: 'SEED', seed: 2 },
      p1InitShield: 'ACTIVE',
      p2InitShield: 'ACTIVE',
      winnerNextMatchId: 'GF1',
      winnerNextSlot: 'p1',
      loserNextMatchId: 'LF',
      loserNextSlot: 'p1',
      dropLabel: 'Loser -> Lower Final (Shield Consumed)',
    },
    {
      matchId: 'LR1',
      round: 1,
      roundLabel: 'Lower Elimination (3 vs 4)',
      lane: 'LOWER',
      p1Source: { type: 'SEED', seed: 3 },
      p2Source: { type: 'SEED', seed: 4 },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'LF',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'LF',
      round: 2,
      roundLabel: 'Lower Final',
      lane: 'LOWER',
      p1Source: { type: 'LOSER_OF', matchId: 'UF' },
      p2Source: { type: 'WINNER_OF', matchId: 'LR1' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'GF1',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'GF1',
      round: 3,
      roundLabel: hasReset ? 'Grand Finals (Set 1)' : 'Grand Finals',
      lane: 'FINALS',
      p1Source: { type: 'WINNER_OF', matchId: 'UF' },
      p2Source: { type: 'WINNER_OF', matchId: 'LF' },
      p1InitShield: hasReset ? 'ACTIVE' : 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: null,
      winnerNextSlot: null,
      loserNextMatchId: hasReset ? 'GF_RESET' : null,
      loserNextSlot: hasReset ? 'p1' : null,
      dropLabel: hasReset ? 'If Upper loses -> Bracket Reset (GF2)' : null,
    },
  ];
  if (hasReset) {
    nodes.push({
      matchId: 'GF_RESET',
      round: 4,
      roundLabel: 'Grand Finals Reset (If Game)',
      lane: 'FINALS',
      isConditionalReset: true,
      p1Source: { type: 'LOSER_OF', matchId: 'GF1' },
      p2Source: { type: 'WINNER_OF', matchId: 'GF1' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: null,
      winnerNextSlot: null,
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    });
  }
  return nodes;
}

/**
 * AFL Final Eight (4U + 4L): Fixed 9 matches, 4 rounds, R1-only Upper Shield, zero overtime.
 * Cross-over routing: W(QF1) -> PF1 vs W(SF2), W(QF2) -> PF2 vs W(SF1) (zero QF->PF rematches!).
 */
function buildAflFinalEight(): BlueprintNode[] {
  return [
    {
      matchId: 'QF1',
      round: 1,
      roundLabel: 'Qualifying Final 1 (Upper)',
      lane: 'UPPER',
      p1Source: { type: 'SEED', seed: 1 },
      p2Source: { type: 'SEED', seed: 4 },
      p1InitShield: 'ACTIVE',
      p2InitShield: 'ACTIVE',
      winnerNextMatchId: 'PF1',
      winnerNextSlot: 'p1',
      loserNextMatchId: 'SF1',
      loserNextSlot: 'p1',
      dropLabel: 'Loser -> SF1 (R1 Shield Consumed)',
    },
    {
      matchId: 'QF2',
      round: 1,
      roundLabel: 'Qualifying Final 2 (Upper)',
      lane: 'UPPER',
      p1Source: { type: 'SEED', seed: 2 },
      p2Source: { type: 'SEED', seed: 3 },
      p1InitShield: 'ACTIVE',
      p2InitShield: 'ACTIVE',
      winnerNextMatchId: 'PF2',
      winnerNextSlot: 'p1',
      loserNextMatchId: 'SF2',
      loserNextSlot: 'p1',
      dropLabel: 'Loser -> SF2 (R1 Shield Consumed)',
    },
    {
      matchId: 'EF1',
      round: 1,
      roundLabel: 'Elimination Final 1 (Lower)',
      lane: 'LOWER',
      p1Source: { type: 'SEED', seed: 5 },
      p2Source: { type: 'SEED', seed: 8 },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'SF1',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'EF2',
      round: 1,
      roundLabel: 'Elimination Final 2 (Lower)',
      lane: 'LOWER',
      p1Source: { type: 'SEED', seed: 6 },
      p2Source: { type: 'SEED', seed: 7 },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'SF2',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'SF1',
      round: 2,
      roundLabel: 'Semifinal 1',
      lane: 'LOWER',
      p1Source: { type: 'LOSER_OF', matchId: 'QF1' },
      p2Source: { type: 'WINNER_OF', matchId: 'EF1' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'PF2', // Cross-over prevents QF1 rematch in PF1!
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'SF2',
      round: 2,
      roundLabel: 'Semifinal 2',
      lane: 'LOWER',
      p1Source: { type: 'LOSER_OF', matchId: 'QF2' },
      p2Source: { type: 'WINNER_OF', matchId: 'EF2' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'PF1', // Cross-over prevents QF2 rematch in PF2!
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'PF1',
      round: 3,
      roundLabel: 'Preliminary Final 1',
      lane: 'FINALS',
      p1Source: { type: 'WINNER_OF', matchId: 'QF1' },
      p2Source: { type: 'WINNER_OF', matchId: 'SF2' },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'GF',
      winnerNextSlot: 'p1',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'PF2',
      round: 3,
      roundLabel: 'Preliminary Final 2',
      lane: 'FINALS',
      p1Source: { type: 'WINNER_OF', matchId: 'QF2' },
      p2Source: { type: 'WINNER_OF', matchId: 'SF1' },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: 'GF',
      winnerNextSlot: 'p2',
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
    {
      matchId: 'GF',
      round: 4,
      roundLabel: 'Grand Final',
      lane: 'FINALS',
      p1Source: { type: 'WINNER_OF', matchId: 'PF1' },
      p2Source: { type: 'WINNER_OF', matchId: 'PF2' },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: null,
      winnerNextSlot: null,
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    },
  ];
}

export function nextPowerOfTwo(n: number): number {
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`nextPowerOfTwo requires a positive integer, got ${n}`);
  }
  let p = 1;
  while (p < n) {
    p *= 2;
  }
  return p;
}

function standardSeedingOrder(powerOf2: number): number[] {
  let order = [1, 2];
  while (order.length < powerOf2) {
    const nextSize = order.length * 2;
    const expanded: number[] = [];
    for (const seed of order) {
      expanded.push(seed, nextSize + 1 - seed);
    }
    order = expanded;
  }
  return order;
}

function buildSingleElim(size: number, includeThirdPlace: boolean): BlueprintNode[] {
  if (size < 2 || size > 128 || (size & (size - 1)) !== 0) {
    throw new Error(`SINGLE_ELIM requires a power-of-2 bracket size (2..128), got ${size}`);
  }
  const rounds = Math.log2(size);
  const seedOrder = standardSeedingOrder(size);
  const nodes: BlueprintNode[] = [];
  const hasThirdPlace = includeThirdPlace && size >= 4;

  for (let r = 1; r <= rounds; r++) {
    const count = size / Math.pow(2, r);
    const isFinal = r === rounds;
    const isSemifinal = hasThirdPlace && r === rounds - 1;
    for (let i = 0; i < count; i++) {
      const matchId = isFinal ? 'GF' : `SE-R${r}-${i + 1}`;
      const nextRound = r + 1;
      const nextMatchId = isFinal
        ? null
        : nextRound === rounds
          ? 'GF'
          : `SE-R${nextRound}-${Math.floor(i / 2) + 1}`;
      const nextSlot: 'p1' | 'p2' | null = isFinal ? null : i % 2 === 0 ? 'p1' : 'p2';

      const p1Source: SeedSource =
        r === 1
          ? { type: 'SEED', seed: seedOrder[i * 2]! }
          : { type: 'WINNER_OF', matchId: `SE-R${r - 1}-${i * 2 + 1}` };
      const p2Source: SeedSource =
        r === 1
          ? { type: 'SEED', seed: seedOrder[i * 2 + 1]! }
          : { type: 'WINNER_OF', matchId: `SE-R${r - 1}-${i * 2 + 2}` };

      nodes.push({
        matchId,
        round: r,
        roundLabel: isFinal ? 'Grand Final' : `Single Elim R${r}-${i + 1}`,
        lane: isFinal ? 'FINALS' : 'UPPER',
        p1Source,
        p2Source,
        p1InitShield: 'NONE',
        p2InitShield: 'NONE',
        winnerNextMatchId: nextMatchId,
        winnerNextSlot: nextSlot,
        loserNextMatchId: isSemifinal ? 'THIRD_PLACE' : null,
        loserNextSlot: isSemifinal ? (i === 0 ? 'p1' : 'p2') : null,
        dropLabel: isSemifinal ? 'Loser -> 季軍賽 (Third Place)' : null,
      });
    }
  }

  if (hasThirdPlace) {
    nodes.push({
      matchId: 'THIRD_PLACE',
      round: rounds,
      roundLabel: 'Third Place Playoff (季軍賽)',
      lane: 'FINALS',
      p1Source: { type: 'LOSER_OF', matchId: `SE-R${rounds - 1}-1` },
      p2Source: { type: 'LOSER_OF', matchId: `SE-R${rounds - 1}-2` },
      p1InitShield: 'NONE',
      p2InitShield: 'NONE',
      winnerNextMatchId: null,
      winnerNextSlot: null,
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    });
  }

  return nodes;
}

function buildFullDoubleElim(size: number, gfPolicy: GrandFinalsPolicy): BlueprintNode[] {
  if (size !== 4 && size !== 8 && size !== 16) {
    throw new Error(`DOUBLE_ELIM supports 4, 8, or 16 entrants, got ${size}`);
  }
  const hasReset = gfPolicy === 'BRACKET_RESET';
  const seedOrder = standardSeedingOrder(size);
  const nodes: BlueprintNode[] = [];
  const upperRounds = Math.log2(size);

  // Build Upper Bracket
  for (let r = 1; r <= upperRounds; r++) {
    const count = size / Math.pow(2, r);
    const isUpperFinal = r === upperRounds;
    for (let i = 0; i < count; i++) {
      const matchId = isUpperFinal ? 'UF' : `U-R${r}-${i + 1}`;
      const nextMatchId = isUpperFinal
        ? 'GF1'
        : r + 1 === upperRounds
          ? 'UF'
          : `U-R${r + 1}-${Math.floor(i / 2) + 1}`;
      const nextSlot: 'p1' | 'p2' = isUpperFinal ? 'p1' : i % 2 === 0 ? 'p1' : 'p2';

      // Drop destination in Lower Bracket with alternating inversion to avoid rematches
      let loserNextMatchId: string;
      let loserNextSlot: 'p1' | 'p2';
      if (r === 1) {
        loserNextMatchId = `L-R1-${Math.floor(i / 2) + 1}`;
        loserNextSlot = i % 2 === 0 ? 'p1' : 'p2';
      } else if (isUpperFinal) {
        loserNextMatchId = 'LF';
        loserNextSlot = 'p1';
      } else {
        const lowerDropRound = 2 * (r - 1);
        const dropCount = count;
        const targetIdx = r % 2 === 0 ? dropCount - 1 - i : i; // invert on even rounds
        loserNextMatchId = `L-R${lowerDropRound}-${targetIdx + 1}`;
        loserNextSlot = 'p1';
      }

      const p1Source: SeedSource =
        r === 1
          ? { type: 'SEED', seed: seedOrder[i * 2]! }
          : { type: 'WINNER_OF', matchId: `U-R${r - 1}-${i * 2 + 1}` };
      const p2Source: SeedSource =
        r === 1
          ? { type: 'SEED', seed: seedOrder[i * 2 + 1]! }
          : { type: 'WINNER_OF', matchId: `U-R${r - 1}-${i * 2 + 2}` };

      nodes.push({
        matchId,
        round: r,
        roundLabel: isUpperFinal ? 'Upper Final' : `Upper R${r}-${i + 1}`,
        lane: 'UPPER',
        p1Source,
        p2Source,
        p1InitShield: 'ACTIVE',
        p2InitShield: 'ACTIVE',
        winnerNextMatchId: nextMatchId,
        winnerNextSlot: nextSlot,
        loserNextMatchId,
        loserNextSlot,
        dropLabel: `Loser -> ${loserNextMatchId} (Shield Consumed)`,
      });
    }
  }

  // Build Lower Bracket: 2 * (upperRounds - 1) rounds
  const totalLowerRounds = 2 * (upperRounds - 1);
  for (let lr = 1; lr <= totalLowerRounds; lr++) {
    const pairPhase = lr % 2 === 1; // odd lr: internal lower halving; even lr: upper drop-in
    const count = size / Math.pow(2, Math.floor((lr + 1) / 2) + 1);
    const isLowerFinal = lr === totalLowerRounds;

    for (let i = 0; i < count; i++) {
      const matchId = isLowerFinal ? 'LF' : `L-R${lr}-${i + 1}`;
      const nextMatchId = isLowerFinal
        ? 'GF1'
        : lr + 1 === totalLowerRounds
          ? 'LF'
          : (lr + 1) % 2 === 0
            ? `L-R${lr + 1}-${i + 1}`
            : `L-R${lr + 1}-${Math.floor(i / 2) + 1}`;
      const nextSlot: 'p1' | 'p2' = isLowerFinal
        ? 'p2'
        : (lr + 1) % 2 === 0
          ? 'p2'
          : i % 2 === 0
            ? 'p1'
            : 'p2';

      let p1Source: SeedSource;
      let p2Source: SeedSource;
      let p1Shield: ShieldState = 'CONSUMED';
      let p2Shield: ShieldState = 'CONSUMED';

      if (lr === 1) {
        p1Source = { type: 'LOSER_OF', matchId: `U-R1-${i * 2 + 1}` };
        p2Source = { type: 'LOSER_OF', matchId: `U-R1-${i * 2 + 2}` };
      } else if (pairPhase) {
        p1Source = { type: 'WINNER_OF', matchId: `L-R${lr - 1}-${i * 2 + 1}` };
        p2Source = { type: 'WINNER_OF', matchId: `L-R${lr - 1}-${i * 2 + 2}` };
      } else {
        const srcUpperRound = lr / 2 + 1;
        const srcCount = count;
        const srcIdx = srcUpperRound % 2 === 0 ? srcCount - 1 - i : i;
        const srcUpperId = srcUpperRound === upperRounds ? 'UF' : `U-R${srcUpperRound}-${srcIdx + 1}`;
        p1Source = { type: 'LOSER_OF', matchId: srcUpperId };
        p2Source = { type: 'WINNER_OF', matchId: `L-R${lr - 1}-${i + 1}` };
        p1Shield = 'CONSUMED';
        p2Shield = 'CONSUMED';
      }

      nodes.push({
        matchId,
        round: lr + 1,
        roundLabel: isLowerFinal ? 'Lower Final' : `Lower R${lr}-${i + 1}`,
        lane: 'LOWER',
        p1Source,
        p2Source,
        p1InitShield: p1Shield,
        p2InitShield: p2Shield,
        winnerNextMatchId: nextMatchId,
        winnerNextSlot: nextSlot,
        loserNextMatchId: null,
        loserNextSlot: null,
        dropLabel: null,
      });
    }
  }

  // Grand Finals
  const gfRound = totalLowerRounds + 2;
  nodes.push({
    matchId: 'GF1',
    round: gfRound,
    roundLabel: hasReset ? 'Grand Finals (Set 1)' : 'Grand Finals',
    lane: 'FINALS',
    p1Source: { type: 'WINNER_OF', matchId: 'UF' },
    p2Source: { type: 'WINNER_OF', matchId: 'LF' },
    p1InitShield: hasReset ? 'ACTIVE' : 'NONE',
    p2InitShield: 'CONSUMED',
    winnerNextMatchId: null,
    winnerNextSlot: null,
    loserNextMatchId: hasReset ? 'GF_RESET' : null,
    loserNextSlot: hasReset ? 'p1' : null,
    dropLabel: hasReset ? 'If Upper loses -> Bracket Reset (GF2)' : null,
  });

  if (hasReset) {
    nodes.push({
      matchId: 'GF_RESET',
      round: gfRound + 1,
      roundLabel: 'Grand Finals Reset (If Game)',
      lane: 'FINALS',
      isConditionalReset: true,
      p1Source: { type: 'LOSER_OF', matchId: 'GF1' },
      p2Source: { type: 'WINNER_OF', matchId: 'GF1' },
      p1InitShield: 'CONSUMED',
      p2InitShield: 'CONSUMED',
      winnerNextMatchId: null,
      winnerNextSlot: null,
      loserNextMatchId: null,
      loserNextSlot: null,
      dropLabel: null,
    });
  }

  return nodes;
}

function assignSlotPlayer(
  node: BracketMatchNode,
  slot: 'p1' | 'p2',
  playerId: string,
  shield: ShieldState,
): void {
  if (slot === 'p1') {
    node.p1Id = playerId;
    node.p1ShieldState = shield;
  } else {
    node.p2Id = playerId;
    node.p2ShieldState = shield;
  }
}

function markSlotBye(node: BracketMatchNode, slot: 'p1' | 'p2'): void {
  if (slot === 'p1') {
    node.p1Bye = true;
  } else {
    node.p2Bye = true;
  }
}

/**
 * Propagates permanent R1/Lower bye slots to a fixed point.
 * - Double-bye nodes skip with no winner and propagate byes to both downstream edges.
 * - Single-bye nodes auto-advance the real player to winnerNextMatchId and propagate a bye
 *   to loserNextMatchId (so Lower Bracket nodes waiting on an R1 bye resolve cleanly).
 */
function resolveAutoByes(
  matches: Record<string, BracketMatchNode>,
  matchOrder: readonly string[],
  format: BracketState['format'],
  grandFinalsPolicy: GrandFinalsPolicy,
): void {
  let changed = true;
  let guard = 0;
  const maxPasses = matchOrder.length + 2;

  while (changed && guard < maxPasses) {
    changed = false;
    guard++;

    for (const id of matchOrder) {
      const node = matches[id]!;
      if (node.status !== 'PENDING') continue;

      const p1Bye = node.p1Bye === true;
      const p2Bye = node.p2Bye === true;

      if (p1Bye && p2Bye) {
        node.status = 'SKIPPED';
        node.winnerId = null;
        node.loserId = null;
        if (node.winnerNextMatchId && node.winnerNextSlot) {
          markSlotBye(matches[node.winnerNextMatchId]!, node.winnerNextSlot);
        }
        if (node.loserNextMatchId && node.loserNextSlot) {
          markSlotBye(matches[node.loserNextMatchId]!, node.loserNextSlot);
        }
        changed = true;
        continue;
      }

      const singleP1Advance = node.p1Id !== null && p2Bye;
      const singleP2Advance = node.p2Id !== null && p1Bye;

      if (singleP1Advance || singleP2Advance) {
        const advancingId = singleP1Advance ? node.p1Id! : node.p2Id!;
        const advancingShield = singleP1Advance ? node.p1ShieldState : node.p2ShieldState;

        node.status = 'SKIPPED';
        node.winnerId = advancingId;
        node.loserId = null;

        if (node.winnerNextMatchId && node.winnerNextSlot) {
          const nextWin = matches[node.winnerNextMatchId]!;
          const nextWinnerShield: ShieldState =
            format === 'AFL_FINAL_EIGHT' && nextWin.lane === 'FINALS'
              ? 'NONE'
              : nextWin.matchId === 'GF1' && grandFinalsPolicy === 'SINGLE_SET_ADVANTAGE'
                ? 'NONE'
                : advancingShield;
          assignSlotPlayer(nextWin, node.winnerNextSlot, advancingId, nextWinnerShield);
          if (
            nextWin.matchId === 'GF1' &&
            node.winnerNextSlot === 'p1' &&
            nextWin.grandFinalsAdvantage
          ) {
            nextWin.grandFinalsAdvantage.playerId = advancingId;
          }
          if (nextWin.p1Id !== null && nextWin.p2Id !== null && nextWin.status === 'PENDING') {
            nextWin.status = 'READY';
          }
        }

        if (node.loserNextMatchId && node.loserNextSlot) {
          markSlotBye(matches[node.loserNextMatchId]!, node.loserNextSlot);
        }

        changed = true;
        continue;
      }

      if (node.p1Id !== null && node.p2Id !== null) {
        node.status = 'READY';
        changed = true;
      }
    }
  }
}

export function createBracket(params: {
  config: TopCutConfig;
  seededPlayerIds: readonly string[];
}): BracketState {
  const { config, seededPlayerIds } = params;
  const totalRequired =
    config.format === 'AFL_FINAL_EIGHT'
      ? 8
      : config.upperCount + config.lowerCount;

  if (seededPlayerIds.length !== totalRequired) {
    throw new Error(
      `Bracket ${config.format} (${config.upperCount}U+${config.lowerCount}L) requires exactly ${totalRequired} seeded players, got ${seededPlayerIds.length}`,
    );
  }
  if (new Set(seededPlayerIds).size !== seededPlayerIds.length) {
    throw new Error('Duplicate playerId in seededPlayerIds');
  }

  let blueprint: BlueprintNode[];
  let expectedBaseMatches: number;
  let expectedMaxMatches: number;
  let bracketSize = totalRequired;
  let r1Byes = 0;
  let includeThirdPlace = false;

  switch (config.format) {
    case 'SPLIT_START_DE': {
      const key = `${config.upperCount}U+${config.lowerCount}L`;
      if (key === '2U+2L') {
        blueprint = buildSplitStart2U2L(config.grandFinalsPolicy);
      } else if (key === '4U+4L') {
        blueprint = buildSplitStart4U4L(config.grandFinalsPolicy);
      } else if (key === '4U+8L') {
        blueprint = buildSplitStart4U8L(config.grandFinalsPolicy);
      } else if (key === '8U+8L') {
        blueprint = buildSplitStart8U8L(config.grandFinalsPolicy);
      } else {
        throw new Error(
          `Unsupported SPLIT_START_DE split "${key}". Supported: 2U+2L, 4U+4L, 4U+8L, 8U+8L.`,
        );
      }
      expectedBaseMatches = 2 * config.upperCount + config.lowerCount - 2;
      expectedMaxMatches =
        config.grandFinalsPolicy === 'BRACKET_RESET'
          ? expectedBaseMatches + 1
          : expectedBaseMatches;
      break;
    }
    case 'AFL_FINAL_EIGHT': {
      blueprint = buildAflFinalEight();
      expectedBaseMatches = 9;
      expectedMaxMatches = 9;
      bracketSize = 8;
      break;
    }
    case 'SINGLE_ELIM': {
      if (!Number.isInteger(totalRequired) || totalRequired < 2 || totalRequired > 128) {
        throw new Error(`SINGLE_ELIM supports 2..128 entrants, got ${totalRequired}`);
      }
      bracketSize = nextPowerOfTwo(totalRequired);
      r1Byes = bracketSize - totalRequired;
      includeThirdPlace = totalRequired >= 4 && (config.includeThirdPlace ?? true);
      blueprint = buildSingleElim(bracketSize, includeThirdPlace);
      expectedBaseMatches = includeThirdPlace ? totalRequired : totalRequired - 1;
      expectedMaxMatches = expectedBaseMatches;
      break;
    }
    case 'DOUBLE_ELIM': {
      if (!Number.isInteger(totalRequired) || totalRequired < 2 || totalRequired > 16) {
        throw new Error(`DOUBLE_ELIM supports 2..16 entrants, got ${totalRequired}`);
      }
      bracketSize = Math.max(4, nextPowerOfTwo(totalRequired));
      r1Byes = bracketSize - totalRequired;
      blueprint = buildFullDoubleElim(bracketSize, config.grandFinalsPolicy);
      expectedBaseMatches = 2 * totalRequired - 2;
      expectedMaxMatches =
        config.grandFinalsPolicy === 'BRACKET_RESET'
          ? expectedBaseMatches + 1
          : expectedBaseMatches;
      break;
    }
  }

  const matches: Record<string, BracketMatchNode> = {};
  const matchOrder: string[] = [];

  for (const bp of blueprint) {
    const p1SeedMissing = bp.p1Source.type === 'SEED' && bp.p1Source.seed > totalRequired;
    const p2SeedMissing = bp.p2Source.type === 'SEED' && bp.p2Source.seed > totalRequired;
    const p1Id =
      bp.p1Source.type === 'SEED' && !p1SeedMissing ? seededPlayerIds[bp.p1Source.seed - 1]! : null;
    const p2Id =
      bp.p2Source.type === 'SEED' && !p2SeedMissing ? seededPlayerIds[bp.p2Source.seed - 1]! : null;
    const status = p1Id !== null && p2Id !== null ? 'READY' : 'PENDING';

    const node: BracketMatchNode = {
      matchId: bp.matchId,
      round: bp.round,
      roundLabel: bp.roundLabel,
      lane: bp.lane,
      isConditionalReset: bp.isConditionalReset ?? false,
      p1Source: bp.p1Source,
      p2Source: bp.p2Source,
      p1Id,
      p2Id,
      ...(p1SeedMissing ? { p1Bye: true } : {}),
      ...(p2SeedMissing ? { p2Bye: true } : {}),
      p1ShieldState: bp.p1InitShield,
      p2ShieldState: bp.p2InitShield,
      winnerNextMatchId: bp.winnerNextMatchId,
      winnerNextSlot: bp.winnerNextSlot,
      loserNextMatchId: bp.loserNextMatchId,
      loserNextSlot: bp.loserNextSlot,
      dropLabel: bp.dropLabel,
      status,
      winnerId: null,
      loserId: null,
    };

    if (
      bp.matchId === 'GF1' &&
      config.grandFinalsPolicy === 'SINGLE_SET_ADVANTAGE' &&
      (config.format === 'SPLIT_START_DE' || config.format === 'DOUBLE_ELIM')
    ) {
      node.grandFinalsAdvantage = {
        playerId: null,
        type: config.advantageType,
      };
    }

    matches[bp.matchId] = node;
    matchOrder.push(bp.matchId);
  }

  if (r1Byes > 0) {
    resolveAutoByes(matches, matchOrder, config.format, config.grandFinalsPolicy);
  }

  return {
    format: config.format,
    upperCount: config.format === 'AFL_FINAL_EIGHT' ? 4 : config.upperCount,
    lowerCount: config.format === 'AFL_FINAL_EIGHT' ? 4 : config.lowerCount,
    totalEntrants: totalRequired,
    bracketSize,
    r1Byes,
    grandFinalsPolicy: config.grandFinalsPolicy,
    advantageType: config.advantageType,
    includeThirdPlace,
    expectedBaseMatches,
    expectedMaxMatches,
    seededPlayerIds: [...seededPlayerIds],
    matches,
    matchOrder,
    championId: null,
    runnerUpId: null,
    thirdPlaceId: null,
    fourthPlaceId: null,
    resetTriggered: false,
    completed: false,
  };
}

function cloneMatches(
  matches: Record<string, BracketMatchNode>,
): Record<string, BracketMatchNode> {
  const copy: Record<string, BracketMatchNode> = {};
  for (const [k, v] of Object.entries(matches)) {
    copy[k] = {
      ...v,
      grandFinalsAdvantage: v.grandFinalsAdvantage ? { ...v.grandFinalsAdvantage } : undefined,
    };
  }
  return copy;
}

/**
 * Pure immutable transition advancing a bracket match result and propagating
 * winners, cross-over losers, shield state transitions, and conditional GF Reset.
 */
export function advanceBracketMatch(
  state: BracketState,
  matchId: string,
  winnerId: string,
): BracketState {
  const current = state.matches[matchId];
  if (!current) {
    throw new Error(`Match "${matchId}" not found in bracket`);
  }
  if (current.status !== 'READY' && current.status !== 'IN_PROGRESS') {
    throw new Error(`Match "${matchId}" cannot be resolved in status "${current.status}"`);
  }
  if (!current.p1Id || !current.p2Id) {
    throw new Error(`Match "${matchId}" does not have both participants assigned`);
  }
  if (winnerId !== current.p1Id && winnerId !== current.p2Id) {
    throw new Error(
      `Winner "${winnerId}" is not a participant of match "${matchId}" (${current.p1Id} vs ${current.p2Id})`,
    );
  }

  const loserId = winnerId === current.p1Id ? current.p2Id : current.p1Id;
  const winnerShieldBefore = winnerId === current.p1Id ? current.p1ShieldState : current.p2ShieldState;
  const loserShieldBefore = loserId === current.p1Id ? current.p1ShieldState : current.p2ShieldState;

  const matches = cloneMatches(state.matches);
  const updated = matches[matchId]!;
  updated.winnerId = winnerId;
  updated.loserId = loserId;
  updated.status = 'COMPLETED';

  let championId = state.championId;
  let runnerUpId = state.runnerUpId;
  let thirdPlaceId = state.thirdPlaceId ?? null;
  let fourthPlaceId = state.fourthPlaceId ?? null;
  let resetTriggered = state.resetTriggered;
  let completed = state.completed;

  // Special Grand Finals & Third-Place Playoff logic
  if (matchId === 'GF1') {
    const resetNode = matches['GF_RESET'];
    if (resetNode && state.grandFinalsPolicy === 'BRACKET_RESET') {
      if (winnerId === updated.p1Id) {
        // Upper champion won GF1 -> tournament over, skip GF_RESET!
        resetNode.status = 'SKIPPED';
        championId = winnerId;
        runnerUpId = loserId;
        completed = true;
      } else {
        // Lower champion upset Upper champion -> consume Upper shield & trigger GF_RESET!
        resetTriggered = true;
        resetNode.p1Id = loserId; // Upper champion now has shield CONSUMED
        resetNode.p2Id = winnerId; // Lower champion
        resetNode.p1ShieldState = 'CONSUMED';
        resetNode.p2ShieldState = winnerShieldBefore;
        resetNode.status = 'READY';
      }
    } else {
      championId = winnerId;
      runnerUpId = loserId;
      completed = true;
    }
  } else if (matchId === 'GF_RESET') {
    championId = winnerId;
    runnerUpId = loserId;
    completed = true;
  } else if (matchId === 'GF') {
    championId = winnerId;
    runnerUpId = loserId;
    const thirdNode = matches['THIRD_PLACE'];
    completed = !thirdNode || thirdNode.status === 'COMPLETED' || thirdNode.status === 'SKIPPED';
  } else if (matchId === 'THIRD_PLACE') {
    thirdPlaceId = winnerId;
    fourthPlaceId = loserId;
    const gfNode = matches['GF'];
    completed = Boolean(gfNode && gfNode.status === 'COMPLETED');
  } else {
    // Track deterministic 3rd & 4th placements for Double-Elim / Split-Start DE
    if (matchId === 'LF') {
      thirdPlaceId = loserId;
    } else if (
      matchId === 'LSF' ||
      (state.format === 'SPLIT_START_DE' && matchId === 'LR1') ||
      (state.format === 'DOUBLE_ELIM' && state.bracketSize === 4 && matchId === 'L-R1-1')
    ) {
      fourthPlaceId = loserId;
    }

    // Route winner forward
    if (updated.winnerNextMatchId && updated.winnerNextSlot) {
      const nextWin = matches[updated.winnerNextMatchId]!;
      const nextWinnerShield: ShieldState =
        state.format === 'AFL_FINAL_EIGHT' && nextWin.lane === 'FINALS'
          ? 'NONE'
          : nextWin.matchId === 'GF1' && state.grandFinalsPolicy === 'SINGLE_SET_ADVANTAGE'
            ? 'NONE'
            : winnerShieldBefore;

      if (updated.winnerNextSlot === 'p1') {
        nextWin.p1Id = winnerId;
        nextWin.p1ShieldState = nextWinnerShield;
      } else {
        nextWin.p2Id = winnerId;
        nextWin.p2ShieldState = nextWinnerShield;
      }
      if (
        nextWin.matchId === 'GF1' &&
        updated.winnerNextSlot === 'p1' &&
        nextWin.grandFinalsAdvantage
      ) {
        nextWin.grandFinalsAdvantage.playerId = winnerId;
      }
      if (nextWin.p1Id !== null && nextWin.p2Id !== null && nextWin.status === 'PENDING') {
        nextWin.status = 'READY';
      }
    }

    // Route loser down (consuming Resurrection Shield or seeding Third-Place Playoff!)
    if (updated.loserNextMatchId && updated.loserNextSlot) {
      const nextLose = matches[updated.loserNextMatchId]!;
      const nextLoserShield: ShieldState =
        loserShieldBefore === 'ACTIVE' ? 'CONSUMED' : loserShieldBefore;
      if (updated.loserNextSlot === 'p1') {
        nextLose.p1Id = loserId;
        nextLose.p1ShieldState = nextLoserShield;
      } else {
        nextLose.p2Id = loserId;
        nextLose.p2ShieldState = nextLoserShield;
      }
      if (nextLose.p1Id !== null && nextLose.p2Id !== null && nextLose.status === 'PENDING') {
        nextLose.status = 'READY';
      }
    }

    if (
      (state.r1Byes ?? 0) > 0 ||
      Object.values(matches).some((m) => m.p1Bye === true || m.p2Bye === true)
    ) {
      resolveAutoByes(matches, state.matchOrder, state.format, state.grandFinalsPolicy);
    }
  }

  return {
    ...state,
    matches,
    championId,
    runnerUpId,
    thirdPlaceId,
    fourthPlaceId,
    resetTriggered,
    completed,
  };
}

export interface BracketDagWaves {
  baseWaves: number[];
  resetWave: number | null;
  bracketSize: number;
  r1Byes: number;
  r1RealMatches: number;
  baseMatches: number;
  maxMatches: number;
}

/**
 * Computes exact precedence-level (wave) match counts for any TopCutConfig,
 * accounting for R1 Top-Seed Bye Padding so makespan estimation matches bracket.ts exactly.
 */
export function getBracketDagWaves(config: TopCutConfig): BracketDagWaves {
  const hasReset = config.grandFinalsPolicy === 'BRACKET_RESET';

  if (config.format === 'AFL_FINAL_EIGHT') {
    return {
      baseWaves: [4, 2, 2, 1],
      resetWave: null,
      bracketSize: 8,
      r1Byes: 0,
      r1RealMatches: 4,
      baseMatches: 9,
      maxMatches: 9,
    };
  }

  if (config.format === 'SPLIT_START_DE') {
    const key = `${config.upperCount}U+${config.lowerCount}L`;
    const baseWaves =
      key === '2U+2L'
        ? [2, 1, 1]
        : key === '4U+4L'
          ? [4, 3, 1, 1, 1]
          : key === '4U+8L'
            ? [4, 4, 3, 1, 1, 1]
            : key === '8U+8L'
              ? [8, 6, 2, 3, 1, 1, 1]
              : null;
    if (!baseWaves) {
      throw new Error(
        `Unsupported SPLIT_START_DE split "${key}". Supported: 2U+2L, 4U+4L, 4U+8L, 8U+8L.`,
      );
    }
    const baseMatches = 2 * config.upperCount + config.lowerCount - 2;
    return {
      baseWaves,
      resetWave: hasReset ? 1 : null,
      bracketSize: config.upperCount + config.lowerCount,
      r1Byes: 0,
      r1RealMatches: baseWaves[0]!,
      baseMatches,
      maxMatches: hasReset ? baseMatches + 1 : baseMatches,
    };
  }

  const totalRequired = config.upperCount + config.lowerCount;

  if (config.format === 'SINGLE_ELIM') {
    if (!Number.isInteger(totalRequired) || totalRequired < 2 || totalRequired > 128) {
      throw new Error(`SINGLE_ELIM supports 2..128 entrants, got ${totalRequired}`);
    }
    const bracketSize = nextPowerOfTwo(totalRequired);
    const r1Byes = bracketSize - totalRequired;
    const r1RealMatches = totalRequired - bracketSize / 2;
    const includeThirdPlace = totalRequired >= 4 && (config.includeThirdPlace ?? true);
    const baseWaves: number[] = [];
    if (r1RealMatches > 0) {
      baseWaves.push(r1RealMatches);
    }
    for (let m = bracketSize / 4; m >= 1; m /= 2) {
      baseWaves.push(m);
    }
    if (includeThirdPlace && baseWaves.length > 0) {
      // GF + THIRD_PLACE run in parallel in the final wave
      baseWaves[baseWaves.length - 1] = baseWaves[baseWaves.length - 1]! + 1;
    }
    const baseMatches = includeThirdPlace ? totalRequired : totalRequired - 1;
    return {
      baseWaves,
      resetWave: null,
      bracketSize,
      r1Byes,
      r1RealMatches,
      baseMatches,
      maxMatches: baseMatches,
    };
  }

  // DOUBLE_ELIM (N <= 16): derive directly from the exact bye-resolved bracket DAG
  const dummySeeds = Array.from({ length: totalRequired }, (_, i) => `S${i + 1}`);
  const state = createBracket({ config, seededPlayerIds: dummySeeds });

  const roundCounts = new Map<number, number>();
  let resetWave: number | null = null;
  let r1RealMatches = 0;

  for (const id of state.matchOrder) {
    const m = state.matches[id]!;
    if (m.isConditionalReset) {
      resetWave = 1;
      continue;
    }
    if (m.status === 'SKIPPED' || m.p1Bye === true || m.p2Bye === true) {
      continue;
    }
    roundCounts.set(m.round, (roundCounts.get(m.round) ?? 0) + 1);
    if (m.round === 1) {
      r1RealMatches++;
    }
  }

  const sortedRounds = [...roundCounts.keys()].sort((a, b) => a - b);
  const baseWaves = sortedRounds.map((r) => roundCounts.get(r)!);

  return {
    baseWaves,
    resetWave,
    bracketSize: state.bracketSize ?? totalRequired,
    r1Byes: state.r1Byes ?? 0,
    r1RealMatches,
    baseMatches: state.expectedBaseMatches,
    maxMatches: state.expectedMaxMatches,
  };
}

export function getReadyBracketMatches(state: BracketState): BracketMatchNode[] {
  return state.matchOrder
    .map((id) => state.matches[id]!)
    .filter((m) => m.status === 'READY');
}

export function getPlayedBracketMatchCount(state: BracketState): number {
  return state.matchOrder
    .map((id) => state.matches[id]!)
    .filter((m) => m.status === 'COMPLETED').length;
}

export function getPlayerBracketPath(
  state: BracketState,
  playerId: string,
): BracketMatchNode[] {
  return state.matchOrder
    .map((id) => state.matches[id]!)
    .filter((m) => m.p1Id === playerId || m.p2Id === playerId);
}

// ============================================================================
// v9 Reversible Tournament Ops — Deterministic Bracket Recovery & Slot Swaps
// ============================================================================

export class BracketOperationError extends Error {
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'BracketOperationError';
    this.code = code;
    this.details = details;
  }
}

export interface BracketSlotRef {
  matchId: string;
  side: 'P1' | 'P2';
}

export interface SwapBracketSlotsOptions {
  confirmCascadeReset?: boolean;
}

export interface SwapBracketSlotsResult {
  bracket: BracketState;
  cascadedResetMatchIds: string[];
  resetNodeIds: string[];
}

export interface BracketReplayEntry {
  matchId: string;
  winnerId: string;
  isForfeit?: boolean;
  forfeitSide?: ForfeitSide;
  forfeitReason?: string | null;
}

export interface ResetBracketNodesAndReplayResult {
  bracket: BracketState;
  cascadedResetMatchIds: string[];
  resetNodeIds: string[];
}

export interface EditBracketMatchResultOptions {
  confirmCascadeReset?: boolean;
}

export interface EditBracketMatchResultOutput {
  bracket: BracketState;
  cascadedResetMatchIds: string[];
  resetNodeIds: string[];
}

function buildDownstreamAdjacency(state: BracketState): Map<string, Set<string>> {
  const childrenOf = new Map<string, Set<string>>();
  const addEdge = (fromId: string, toId: string | null) => {
    if (!toId || !state.matches[toId]) return;
    let set = childrenOf.get(fromId);
    if (!set) {
      set = new Set<string>();
      childrenOf.set(fromId, set);
    }
    set.add(toId);
  };

  for (const id of state.matchOrder) {
    const node = state.matches[id];
    if (!node) continue;
    addEdge(id, node.winnerNextMatchId);
    addEdge(id, node.loserNextMatchId);
    if (node.p1Source.type === 'WINNER_OF' || node.p1Source.type === 'LOSER_OF') {
      addEdge(node.p1Source.matchId, id);
    }
    if (node.p2Source.type === 'WINNER_OF' || node.p2Source.type === 'LOSER_OF') {
      addEdge(node.p2Source.matchId, id);
    }
  }

  if (state.matches['GF1'] && state.matches['GF_RESET']) {
    addEdge('GF1', 'GF_RESET');
  }

  return childrenOf;
}

/**
 * Traverses winnerNextMatchId / loserNextMatchId (and conditional GF_RESET / source refs)
 * to list every downstream match whose inputs depend on `matchIds`, ordered by `matchOrder`.
 */
export function collectDownstreamBracketMatchIds(
  bracket: BracketState,
  matchIds: string | readonly string[],
): string[] {
  const seeds = typeof matchIds === 'string' ? [matchIds] : [...matchIds];
  const childrenOf = buildDownstreamAdjacency(bracket);
  const downstream = new Set<string>();
  const expanded = new Set<string>();
  const queue: string[] = [];

  for (const seed of seeds) {
    const direct = childrenOf.get(seed);
    if (!direct) continue;
    for (const child of direct) {
      if (!downstream.has(child)) {
        downstream.add(child);
        queue.push(child);
      }
    }
  }

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (expanded.has(cur)) continue;
    expanded.add(cur);
    const nexts = childrenOf.get(cur);
    if (!nexts) continue;
    for (const child of nexts) {
      if (!downstream.has(child)) {
        downstream.add(child);
        queue.push(child);
      }
    }
  }

  return bracket.matchOrder.filter((id) => downstream.has(id));
}

function resolveTierShieldForSlot(
  state: BracketState,
  node: BracketMatchNode,
  slot: 'p1' | 'p2',
): ShieldState {
  if (state.format === 'SINGLE_ELIM') {
    return 'NONE';
  }
  if (node.lane === 'UPPER') {
    return 'ACTIVE';
  }
  if (node.lane === 'LOWER') {
    return 'CONSUMED';
  }
  if (state.format === 'AFL_FINAL_EIGHT') {
    return 'NONE';
  }
  if (node.matchId === 'GF1') {
    if (slot === 'p1') {
      return state.grandFinalsPolicy === 'BRACKET_RESET' ? 'ACTIVE' : 'NONE';
    }
    return state.format === 'DOUBLE_ELIM' ? 'CONSUMED' : 'NONE';
  }
  if (node.matchId === 'GF_RESET') {
    return slot === 'p1' ? 'CONSUMED' : state.format === 'DOUBLE_ELIM' ? 'CONSUMED' : 'NONE';
  }
  return 'NONE';
}

function resolveDefaultResetShieldForSlot(
  state: BracketState,
  node: BracketMatchNode,
  slot: 'p1' | 'p2',
): ShieldState {
  if (state.format === 'SINGLE_ELIM') {
    return 'NONE';
  }
  if (node.lane === 'UPPER') {
    return 'ACTIVE';
  }
  if (node.lane === 'LOWER') {
    if (state.format === 'DOUBLE_ELIM') {
      return 'CONSUMED';
    }
    const source = slot === 'p1' ? node.p1Source : node.p2Source;
    return source.type === 'LOSER_OF' ? 'CONSUMED' : 'NONE';
  }
  return resolveTierShieldForSlot(state, node, slot);
}

function recomputeBracketSummaryFields(
  matches: Record<string, BracketMatchNode>,
  state: BracketState,
): Pick<
  BracketState,
  'championId' | 'runnerUpId' | 'thirdPlaceId' | 'fourthPlaceId' | 'resetTriggered' | 'completed'
> {
  let championId: string | null = null;
  let runnerUpId: string | null = null;
  let thirdPlaceId: string | null = null;
  let fourthPlaceId: string | null = null;
  let resetTriggered = false;
  let completed = false;

  const gf1 = matches['GF1'];
  const gfReset = matches['GF_RESET'];
  const gf = matches['GF'];
  const thirdPlace = matches['THIRD_PLACE'];
  const lf = matches['LF'];
  const lsf = matches['LSF'];

  if (gf1?.grandFinalsAdvantage) {
    gf1.grandFinalsAdvantage.playerId = gf1.p1Id;
  }

  if (lf?.status === 'COMPLETED') {
    thirdPlaceId = lf.loserId;
  }
  if (lsf?.status === 'COMPLETED') {
    fourthPlaceId = lsf.loserId;
  } else if (state.format === 'SPLIT_START_DE' && matches['LR1']?.status === 'COMPLETED') {
    fourthPlaceId = matches['LR1']!.loserId;
  } else if (
    state.format === 'DOUBLE_ELIM' &&
    state.bracketSize === 4 &&
    matches['L-R1-1']?.status === 'COMPLETED'
  ) {
    fourthPlaceId = matches['L-R1-1']!.loserId;
  }

  if (gf1) {
    if (gf1.status === 'COMPLETED') {
      if (gf1.isForfeit && gf1.forfeitSide === 'BOTH') {
        championId = null;
        runnerUpId = null;
        resetTriggered = false;
        completed = true;
      } else if (gfReset && state.grandFinalsPolicy === 'BRACKET_RESET') {
        if (gf1.winnerId !== null && gf1.winnerId === gf1.p2Id) {
          resetTriggered = true;
          if (gfReset.status === 'COMPLETED') {
            championId = gfReset.winnerId;
            runnerUpId = gfReset.loserId;
            completed = true;
          }
        } else {
          championId = gf1.winnerId;
          runnerUpId = gf1.loserId;
          completed = true;
        }
      } else {
        championId = gf1.winnerId;
        runnerUpId = gf1.loserId;
        completed = true;
      }
    }
  } else if (gf) {
    if (gf.status === 'COMPLETED') {
      championId = gf.winnerId;
      runnerUpId = gf.loserId;
    }
    if (thirdPlace?.status === 'COMPLETED') {
      thirdPlaceId = thirdPlace.winnerId;
      fourthPlaceId = thirdPlace.loserId;
    }
    completed = Boolean(
      gf.status === 'COMPLETED' &&
        (!thirdPlace || thirdPlace.status === 'COMPLETED' || thirdPlace.status === 'SKIPPED'),
    );
  }

  return {
    championId,
    runnerUpId,
    thirdPlaceId,
    fourthPlaceId,
    resetTriggered,
    completed,
  };
}

function clearMatchResultFields(node: BracketMatchNode): void {
  node.winnerId = null;
  node.loserId = null;
  delete node.isForfeit;
  delete node.forfeitSide;
  delete node.forfeitReason;
}

function resetDownstreamNodesInPlace(
  matches: Record<string, BracketMatchNode>,
  state: BracketState,
  clearedSourceMatchIds: ReadonlySet<string>,
  downstreamIds: readonly string[],
): void {
  for (const id of downstreamIds) {
    const node = matches[id];
    if (!node) continue;
    clearMatchResultFields(node);

    if (
      (node.p1Source.type === 'WINNER_OF' || node.p1Source.type === 'LOSER_OF') &&
      clearedSourceMatchIds.has(node.p1Source.matchId)
    ) {
      node.p1Id = null;
      delete node.p1Bye;
      node.p1ShieldState = resolveDefaultResetShieldForSlot(state, node, 'p1');
    }

    if (
      (node.p2Source.type === 'WINNER_OF' || node.p2Source.type === 'LOSER_OF') &&
      clearedSourceMatchIds.has(node.p2Source.matchId)
    ) {
      node.p2Id = null;
      delete node.p2Bye;
      node.p2ShieldState = resolveDefaultResetShieldForSlot(state, node, 'p2');
    }

    if (node.isConditionalReset && clearedSourceMatchIds.has('GF1')) {
      node.p1Id = null;
      node.p2Id = null;
      delete node.p1Bye;
      delete node.p2Bye;
      node.p1ShieldState = resolveDefaultResetShieldForSlot(state, node, 'p1');
      node.p2ShieldState = resolveDefaultResetShieldForSlot(state, node, 'p2');
    }

    if (node.grandFinalsAdvantage) {
      node.grandFinalsAdvantage.playerId = node.p1Id;
    }

    node.status = node.p1Id !== null && node.p2Id !== null ? 'READY' : 'PENDING';
  }
}

function hasAnyByeFlag(matches: Record<string, BracketMatchNode>): boolean {
  return Object.values(matches).some((m) => m.p1Bye === true || m.p2Bye === true);
}

/**
 * Pure immutable transition resetting `targetMatchIds` and all downstream bracket nodes
 * whose inputs depend on them (preserving unaffected sibling feeder inputs), then
 * optionally replaying `replayResults` in order.
 */
export function resetBracketNodesAndReplay(
  state: BracketState,
  targetMatchIds: string | readonly string[],
  replayResults: readonly BracketReplayEntry[] = [],
): ResetBracketNodesAndReplayResult {
  const targets = typeof targetMatchIds === 'string' ? [targetMatchIds] : [...targetMatchIds];
  for (const id of targets) {
    if (!state.matches[id]) {
      throw new BracketOperationError('MATCH_NOT_FOUND', `Match "${id}" not found in bracket.`);
    }
  }

  const targetSet = new Set(targets);
  const downstreamIds = collectDownstreamBracketMatchIds(state, targets);
  const downstreamSet = new Set(downstreamIds);
  const allResetIds = state.matchOrder.filter((id) => targetSet.has(id) || downstreamSet.has(id));
  const allResetSet = new Set(allResetIds);

  const previouslyCompletedIds = allResetIds.filter(
    (id) => state.matches[id]!.status === 'COMPLETED',
  );

  const matches = cloneMatches(state.matches);

  for (const id of targets) {
    const node = matches[id]!;
    clearMatchResultFields(node);
    if (!downstreamSet.has(id)) {
      node.status = node.p1Id !== null && node.p2Id !== null ? 'READY' : 'PENDING';
    }
  }

  resetDownstreamNodesInPlace(matches, state, allResetSet, downstreamIds);

  if ((state.r1Byes ?? 0) > 0 || hasAnyByeFlag(matches)) {
    resolveAutoByes(matches, state.matchOrder, state.format, state.grandFinalsPolicy);
  }

  let nextState: BracketState = {
    ...state,
    matches,
    ...recomputeBracketSummaryFields(matches, state),
  };

  for (const entry of replayResults) {
    nextState = advanceBracketMatch(nextState, entry.matchId, entry.winnerId);
    if (entry.isForfeit) {
      const updatedMatches = cloneMatches(nextState.matches);
      const targetNode = updatedMatches[entry.matchId]!;
      targetNode.isForfeit = true;
      targetNode.forfeitSide = entry.forfeitSide;
      targetNode.forfeitReason = entry.forfeitReason ?? null;
      nextState = {
        ...nextState,
        matches: updatedMatches,
      };
    }
  }

  const replayedSet = new Set(replayResults.map((r) => r.matchId));
  const cascadedResetMatchIds = previouslyCompletedIds.filter((id) => !replayedSet.has(id));
  const resetNodeIds = allResetIds.filter((id) => !replayedSet.has(id));

  return {
    bracket: nextState,
    cascadedResetMatchIds,
    resetNodeIds,
  };
}

/**
 * Edits a Top Cut match result cleanly. If the winner changes and downstream matches are
 * already completed, throws `BracketOperationError('CASCADE_RESET_REQUIRED', ...)` unless
 * `options.confirmCascadeReset === true`.
 */
export function editBracketMatchResult(
  state: BracketState,
  matchId: string,
  winnerId: string,
  options: EditBracketMatchResultOptions = {},
): EditBracketMatchResultOutput {
  const node = state.matches[matchId];
  if (!node) {
    throw new BracketOperationError('MATCH_NOT_FOUND', `Match "${matchId}" not found in bracket.`);
  }
  if (!node.p1Id || !node.p2Id) {
    throw new BracketOperationError(
      'MATCH_NOT_READY',
      `Match "${matchId}" does not have both participants assigned.`,
    );
  }
  if (winnerId !== node.p1Id && winnerId !== node.p2Id) {
    throw new BracketOperationError(
      'INVALID_WINNER_ID',
      `Winner "${winnerId}" is not a participant of match "${matchId}" (${node.p1Id} vs ${node.p2Id}).`,
    );
  }
  if (node.status === 'PENDING' || node.status === 'SKIPPED') {
    throw new BracketOperationError(
      'MATCH_NOT_READY',
      `Match "${matchId}" cannot be edited in status "${node.status}".`,
    );
  }

  if (node.status === 'READY' || node.status === 'IN_PROGRESS') {
    const advanced = advanceBracketMatch(state, matchId, winnerId);
    const cleanedMatches = cloneMatches(advanced.matches);
    const updatedNode = cleanedMatches[matchId]!;
    delete updatedNode.isForfeit;
    delete updatedNode.forfeitSide;
    delete updatedNode.forfeitReason;
    return {
      bracket: {
        ...advanced,
        matches: cleanedMatches,
      },
      cascadedResetMatchIds: [],
      resetNodeIds: [],
    };
  }

  // Already COMPLETED with same winner: preserve entire downstream tree and clear forfeit flags if present.
  if (node.winnerId === winnerId) {
    if (!node.isForfeit && node.forfeitSide === undefined && node.forfeitReason === undefined) {
      return { bracket: state, cascadedResetMatchIds: [], resetNodeIds: [] };
    }
    const cleanedMatches = cloneMatches(state.matches);
    const updatedNode = cleanedMatches[matchId]!;
    delete updatedNode.isForfeit;
    delete updatedNode.forfeitSide;
    delete updatedNode.forfeitReason;
    return {
      bracket: {
        ...state,
        matches: cleanedMatches,
      },
      cascadedResetMatchIds: [],
      resetNodeIds: [],
    };
  }

  // Winner changed (or replacing a double forfeit): check downstream completed matches
  const downstreamIds = collectDownstreamBracketMatchIds(state, [matchId]);
  const completedDownstreamIds = downstreamIds.filter(
    (id) => state.matches[id]!.status === 'COMPLETED',
  );

  if (completedDownstreamIds.length > 0 && options.confirmCascadeReset !== true) {
    throw new BracketOperationError(
      'CASCADE_RESET_REQUIRED',
      `Editing match "${matchId}" will reset ${completedDownstreamIds.length} completed downstream match(es): ${completedDownstreamIds.join(', ')}. Confirm cascade reset to proceed.`,
      {
        affectedMatchIds: completedDownstreamIds,
        affectedCount: completedDownstreamIds.length,
      },
    );
  }

  const res = resetBracketNodesAndReplay(state, [matchId], [{ matchId, winnerId }]);
  return {
    bracket: res.bracket,
    cascadedResetMatchIds: completedDownstreamIds,
    resetNodeIds: downstreamIds,
  };
}

/**
 * Applies a walkover/forfeit (`P1`, `P2`, or `BOTH`) to a READY/IN_PROGRESS bracket match.
 * Double-forfeit (`BOTH`) marks both players out and propagates BYEs downstream cleanly.
 */
export function forfeitBracketMatch(
  state: BracketState,
  matchId: string,
  absentSide: ForfeitSide,
  reason?: string | null,
): BracketState {
  const node = state.matches[matchId];
  if (!node) {
    throw new BracketOperationError('MATCH_NOT_FOUND', `Match "${matchId}" not found in bracket.`);
  }
  if (!node.p1Id || !node.p2Id) {
    throw new BracketOperationError(
      'MATCH_NOT_READY',
      `Match "${matchId}" does not have both participants assigned.`,
    );
  }
  if (node.status === 'COMPLETED') {
    throw new BracketOperationError(
      'MATCH_ALREADY_COMPLETED',
      `Match "${matchId}" is already completed; edit its score instead.`,
    );
  }
  if (node.status !== 'READY' && node.status !== 'IN_PROGRESS') {
    throw new BracketOperationError(
      'MATCH_NOT_READY',
      `Match "${matchId}" cannot be forfeited in status "${node.status}".`,
    );
  }

  if (absentSide === 'P1' || absentSide === 'P2') {
    const winnerId = absentSide === 'P1' ? node.p2Id : node.p1Id;
    const advanced = advanceBracketMatch(state, matchId, winnerId);
    const matches = cloneMatches(advanced.matches);
    const updated = matches[matchId]!;
    updated.isForfeit = true;
    updated.forfeitSide = absentSide;
    updated.forfeitReason = reason ?? null;
    return {
      ...advanced,
      matches,
    };
  }

  // Double forfeit ('BOTH'): no winner, propagate BYEs cleanly so downstream opponents advance
  const matches = cloneMatches(state.matches);
  const updated = matches[matchId]!;
  updated.status = 'COMPLETED';
  updated.winnerId = null;
  updated.loserId = null;
  updated.isForfeit = true;
  updated.forfeitSide = 'BOTH';
  updated.forfeitReason = reason ?? null;

  if (updated.winnerNextMatchId && updated.winnerNextSlot) {
    markSlotBye(matches[updated.winnerNextMatchId]!, updated.winnerNextSlot);
  }
  if (updated.loserNextMatchId && updated.loserNextSlot) {
    markSlotBye(matches[updated.loserNextMatchId]!, updated.loserNextSlot);
  }
  if (matchId === 'GF1' && matches['GF_RESET']) {
    matches['GF_RESET']!.status = 'SKIPPED';
  }

  resolveAutoByes(matches, state.matchOrder, state.format, state.grandFinalsPolicy);

  return {
    ...state,
    matches,
    ...recomputeBracketSummaryFields(matches, state),
  };
}

/**
 * Pure deterministic bracket slot swapper for manual Top Cut pairing adjustments.
 * - Validates `from`/`to` distinct and non-dependent.
 * - Prevents self-pairing (`p1Id === p2Id`).
 * - Guards completed direct/downstream matches behind `CASCADE_RESET_REQUIRED` unless `confirmCascadeReset: true`.
 * - Swaps player IDs, seeds, and BYE markers cleanly while enforcing tier-accurate Resurrection Armor
 *   (`UPPER` -> `ACTIVE`, `LOWER` -> `CONSUMED`, `SINGLE_ELIM` -> `NONE`).
 * - Cascade-resets affected downstream nodes and resolves auto-byes.
 */
export function swapBracketSlots(
  bracket: BracketState,
  from: BracketSlotRef,
  to: BracketSlotRef,
  options: SwapBracketSlotsOptions = {},
): SwapBracketSlotsResult {
  const fromNode = bracket.matches[from.matchId];
  if (!fromNode) {
    throw new BracketOperationError(
      'MATCH_NOT_FOUND',
      `Source match "${from.matchId}" not found in bracket.`,
    );
  }
  const toNode = bracket.matches[to.matchId];
  if (!toNode) {
    throw new BracketOperationError(
      'MATCH_NOT_FOUND',
      `Target match "${to.matchId}" not found in bracket.`,
    );
  }
  if (from.matchId === to.matchId && from.side === to.side) {
    throw new BracketOperationError(
      'IDENTICAL_SWAP_SLOTS',
      'Cannot swap a bracket slot with itself.',
    );
  }

  if (from.matchId !== to.matchId) {
    const downFrom = collectDownstreamBracketMatchIds(bracket, [from.matchId]);
    const downTo = collectDownstreamBracketMatchIds(bracket, [to.matchId]);
    if (downFrom.includes(to.matchId) || downTo.includes(from.matchId)) {
      throw new BracketOperationError(
        'CROSS_DEPENDENCY_SWAP_NOT_ALLOWED',
        `Cannot swap slots between "${from.matchId}" and "${to.matchId}" because one match feeds downstream into the other.`,
      );
    }
  }

  const fromPlayerId = from.side === 'P1' ? fromNode.p1Id : fromNode.p2Id;
  const fromBye = from.side === 'P1' ? fromNode.p1Bye === true : fromNode.p2Bye === true;
  const toPlayerId = to.side === 'P1' ? toNode.p1Id : toNode.p2Id;
  const toBye = to.side === 'P1' ? toNode.p1Bye === true : toNode.p2Bye === true;

  if (!fromPlayerId && !fromBye && !toPlayerId && !toBye) {
    throw new BracketOperationError(
      'EMPTY_SWAP_SLOTS',
      'Both selected bracket slots are currently empty.',
    );
  }
  if (fromBye && toBye) {
    throw new BracketOperationError(
      'NOOP_SWAP_SLOTS',
      'Both selected bracket slots are BYE slots.',
    );
  }

  // Validate post-swap pairings do not produce a self-match (p1Id === p2Id)
  if (from.matchId !== to.matchId) {
    const nextFromP1 = from.side === 'P1' ? toPlayerId : fromNode.p1Id;
    const nextFromP2 = from.side === 'P2' ? toPlayerId : fromNode.p2Id;
    const nextToP1 = to.side === 'P1' ? fromPlayerId : toNode.p1Id;
    const nextToP2 = to.side === 'P2' ? fromPlayerId : toNode.p2Id;
    if (
      (nextFromP1 !== null && nextFromP1 === nextFromP2) ||
      (nextToP1 !== null && nextToP1 === nextToP2)
    ) {
      throw new BracketOperationError(
        'SELF_PAIRING_NOT_ALLOWED',
        'Swapping these slots would pair a player against themselves.',
      );
    }
  }

  const directIds = from.matchId === to.matchId ? [from.matchId] : [from.matchId, to.matchId];
  const downstreamIds = collectDownstreamBracketMatchIds(bracket, directIds);
  const directSet = new Set(directIds);
  const downstreamSet = new Set(downstreamIds);
  const allAffectedIds = bracket.matchOrder.filter(
    (id) => directSet.has(id) || downstreamSet.has(id),
  );

  const completedAffectedIds = allAffectedIds.filter(
    (id) => bracket.matches[id]!.status === 'COMPLETED',
  );

  if (completedAffectedIds.length > 0 && options.confirmCascadeReset !== true) {
    throw new BracketOperationError(
      'CASCADE_RESET_REQUIRED',
      `Swapping slots between "${from.matchId}" and "${to.matchId}" will reset ${completedAffectedIds.length} completed match(es): ${completedAffectedIds.join(', ')}. Confirm cascade reset to proceed.`,
      {
        affectedMatchIds: completedAffectedIds,
        affectedCount: completedAffectedIds.length,
      },
    );
  }

  const matches = cloneMatches(bracket.matches);
  const nextFrom = matches[from.matchId]!;
  const nextTo = matches[to.matchId]!;

  const applySlotValue = (
    targetNode: BracketMatchNode,
    side: 'P1' | 'P2',
    playerId: string | null,
    isBye: boolean,
  ) => {
    const slotKey: 'p1' | 'p2' = side === 'P1' ? 'p1' : 'p2';
    const tierShield = resolveTierShieldForSlot(bracket, targetNode, slotKey);
    if (side === 'P1') {
      targetNode.p1Id = playerId;
      if (isBye) {
        targetNode.p1Bye = true;
      } else {
        delete targetNode.p1Bye;
      }
      targetNode.p1ShieldState = tierShield;
    } else {
      targetNode.p2Id = playerId;
      if (isBye) {
        targetNode.p2Bye = true;
      } else {
        delete targetNode.p2Bye;
      }
      targetNode.p2ShieldState = tierShield;
    }
  };

  applySlotValue(nextFrom, from.side, toPlayerId, toBye);
  applySlotValue(nextTo, to.side, fromPlayerId, fromBye);

  // Clear direct node results & reset status
  for (const id of directIds) {
    const node = matches[id]!;
    clearMatchResultFields(node);
    node.status = node.p1Id !== null && node.p2Id !== null ? 'READY' : 'PENDING';
  }

  // Cascade-reset all downstream nodes whose inputs depend on swapped matches
  resetDownstreamNodesInPlace(matches, bracket, new Set(allAffectedIds), downstreamIds);

  // Propagate any R1/swapped BYEs cleanly
  if ((bracket.r1Byes ?? 0) > 0 || hasAnyByeFlag(matches)) {
    resolveAutoByes(matches, bracket.matchOrder, bracket.format, bracket.grandFinalsPolicy);
  }

  // Keep seededPlayerIds aligned when swapping two populated SEED slots
  const seededPlayerIds = [...bracket.seededPlayerIds];
  const fromSource = from.side === 'P1' ? fromNode.p1Source : fromNode.p2Source;
  const toSource = to.side === 'P1' ? toNode.p1Source : toNode.p2Source;
  if (
    fromSource.type === 'SEED' &&
    toSource.type === 'SEED' &&
    fromPlayerId !== null &&
    toPlayerId !== null &&
    fromSource.seed <= seededPlayerIds.length &&
    toSource.seed <= seededPlayerIds.length
  ) {
    const aIdx = fromSource.seed - 1;
    const bIdx = toSource.seed - 1;
    const tmp = seededPlayerIds[aIdx]!;
    seededPlayerIds[aIdx] = seededPlayerIds[bIdx]!;
    seededPlayerIds[bIdx] = tmp;
  }

  const nextBracket: BracketState = {
    ...bracket,
    seededPlayerIds,
    matches,
    ...recomputeBracketSummaryFields(matches, bracket),
  };

  return {
    bracket: nextBracket,
    cascadedResetMatchIds: completedAffectedIds,
    resetNodeIds: allAffectedIds,
  };
}
