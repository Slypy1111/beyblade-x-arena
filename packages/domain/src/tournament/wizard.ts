import { z } from 'zod';
import {
  DeckVisibilityPolicySchema,
  type DeckVisibilityPolicy,
} from '../ledger/types.js';
import {
  adviseTournamentFormat,
  type TournamentAdvisorReport,
} from './advisor.js';
import { getBracketDagWaves, nextPowerOfTwo } from './bracket.js';
import {
  AdvantageTypeSchema,
  BracketFormatSchema,
  GrandFinalsPolicySchema,
  type AdvantageType,
  type BracketFormat,
  type GrandFinalsPolicy,
  type TopCutConfig,
} from './types.js';

// ---------------------------------------------------------------------------
// Unified Beyblade X Makespan Constants (Board #35 / #38)
// ---------------------------------------------------------------------------

export const MAKESPAN_CONSTANTS = {
  matchMinutes: {
    ONE_ON_ONE_4PT: { min: 3.0, max: 4.0 },
    THREE_ON_THREE_4PT: { min: 4.5, max: 6.0 },
    THREE_ON_THREE_7PT: { min: 8.0, max: 10.0 },
    TEAM_2HP_RELAY: { min: 6.0, max: 8.0 },
  },
  pairingOverheadPerRoundMinutes: 2.5,
  phase2UnlockWindowMinutes: 10.0,
  defaultAmberMaxMinutes: 240,
  defaultRedMaxMinutes: 300,
  defaultRedMinMinutes: 240,
} as const;

// ---------------------------------------------------------------------------
// Zod Schemas & Public Types (Q1 - Q8)
// ---------------------------------------------------------------------------

export const WizardEntryStageSchema = z.enum([
  'SWISS_TO_TOPCUT',
  'TIMED_RANKED_TO_TOPCUT',
  'DIRECT_ELIM',
  'ROUND_ROBIN',
]);
export type WizardEntryStage = z.infer<typeof WizardEntryStageSchema>;

export const WizardTopCutFormatSchema = z.union([
  BracketFormatSchema,
  z.literal('NONE'),
]);
export type WizardTopCutFormat = z.infer<typeof WizardTopCutFormatSchema>;

export const WizardSeedingModeSchema = z.enum([
  'STANDINGS',
  'RANDOM',
  'GLICKO2',
]);
export type WizardSeedingMode = z.infer<typeof WizardSeedingModeSchema>;

export const WizardTimedRankingMetricSchema = z.enum([
  'WIN_RATE_MIN_MATCHES',
  'NET_POINTS',
  'ELO_SESSION',
]);
export type WizardTimedRankingMetric = z.infer<typeof WizardTimedRankingMetricSchema>;

export const WizardMatchFormatSchema = z.enum([
  '3ON3_4_7',
  '3ON3_4_4',
  '1ON1_4',
  'TEAM_2HP_RELAY',
]);
export type WizardMatchFormat = z.infer<typeof WizardMatchFormatSchema>;

export const WizardDeckRequirementSchema = z.enum([
  'REQUIRED_3ON3_AT_SIGNUP',
  'SUBMIT_BEFORE_CHECKIN',
  'OPTIONAL_CASUAL_1ON1',
]);
export type WizardDeckRequirement = z.infer<typeof WizardDeckRequirementSchema>;

export const WizardDiscoveryModeSchema = z.enum([
  'PRIVATE_QR_ONLY',
  'PUBLIC_GLOBE',
]);
export type WizardDiscoveryMode = z.infer<typeof WizardDiscoveryModeSchema>;

export const WizardStepIdSchema = z.enum([
  'Q1',
  'Q2',
  'Q3',
  'Q4',
  'Q5',
  'Q6',
  'Q7',
  'Q8',
]);
export type WizardStepId = z.infer<typeof WizardStepIdSchema>;

export const OvertimeSeveritySchema = z.enum(['OK', 'AMBER', 'RED']);
export type OvertimeSeverity = z.infer<typeof OvertimeSeveritySchema>;

export const WizardAnswersSchema = z.object({
  // Q1: Prelim / Entry Stage
  entryStage: WizardEntryStageSchema.default('SWISS_TO_TOPCUT'),
  // Q2: Expected field size N
  playerCount: z.number().int().min(3).max(256).default(35),
  // Q3: Top Cut / Elimination & Shield
  topCutSize: z.number().int().min(0).max(256).default(8),
  topCutFormat: WizardTopCutFormatSchema.default('SPLIT_START_DE'),
  grandFinalsPolicy: GrandFinalsPolicySchema.default('BRACKET_RESET'),
  advantageType: AdvantageTypeSchema.default('POINT_PLUS_ONE'),
  includeThirdPlace: z.boolean().default(true),
  includeAdvancedCuts: z.boolean().default(false),
  seedingMode: WizardSeedingModeSchema.default('STANDINGS'),
  // Q4: Swiss rounds OR Timed Ranked window
  swissRounds: z.number().int().min(1).max(10).default(5),
  timedMinutes: z.number().int().min(15).max(360).default(60),
  minMatchesToQualify: z.number().int().min(1).max(15).default(4),
  timedRankingMetric: WizardTimedRankingMetricSchema.default('WIN_RATE_MIN_MATCHES'),
  // Q5: Match format & banlist
  matchFormat: WizardMatchFormatSchema.default('3ON3_4_7'),
  use2026Banlist: z.boolean().default(false),
  // Q6: Deck lock, Phase-2 resubmit & visibility
  deckRequirement: WizardDeckRequirementSchema.default('REQUIRED_3ON3_AT_SIGNUP'),
  allowPhase2Resubmit: z.boolean().default(true),
  deckVisibility: DeckVisibilityPolicySchema.default('CLOSED_SWISS_OPEN_TOPCUT'),
  // Q7: Stadium count S & optional venue time cap
  stadiumCount: z.number().int().min(1).max(32).default(4),
  venueTimeCapMinutes: z.number().int().min(30).max(1440).nullable().optional(),
  // Q8: Discovery, seat cap, waitlist, check-in lead time & on-site fee note
  discoveryMode: WizardDiscoveryModeSchema.default('PRIVATE_QR_ONLY'),
  seatCap: z.number().int().min(3).max(256).default(35),
  waitlistEnabled: z.boolean().default(true),
  checkInLeadMinutes: z.number().int().min(0).max(180).default(30),
  onSiteFeeNote: z.string().max(160).default(''),
});

export type WizardAnswers = z.infer<typeof WizardAnswersSchema>;
export type WizardAnswersInput = z.input<typeof WizardAnswersSchema>;

export interface LegalTopCutOptionsResult {
  entryStage: WizardEntryStage;
  playerCount: number;
  legalCutSizes: number[];
  advancedCutSizes?: number[];
  flagshipCutSize?: number;
  defaultCutSize: number;
  requiresEntryStageReroute: boolean;
  suggestedEntryStages: WizardEntryStage[];
  warning?: string;
}

export interface LegalFormatOption {
  format: WizardTopCutFormat;
  upperCount: number;
  lowerCount: number;
  supportsBracketReset: boolean;
  lockedCutSize?: number;
  label: string;
}

export interface LegalFormatsForCutResult {
  entryStage: WizardEntryStage;
  playerCount: number;
  cutSize: number;
  legalFormats: LegalFormatOption[];
  defaultFormat: WizardTopCutFormat;
  warning?: string;
  suggestedEntryStages?: WizardEntryStage[];
}

export interface WizardAdjustment {
  field: keyof WizardAnswers;
  from: unknown;
  to: unknown;
  reason: string;
}

export interface NormalizedWizardResult {
  answers: WizardAnswers;
  adjustments: WizardAdjustment[];
  autoSyncedNote?: string | null;
}

export interface DirectElimByeWarning {
  playerCount: number;
  bracketSize: number;
  r1Byes: number;
  r1RealMatches: number;
  message: string;
  rerouteOptions: Array<{
    entryStage: 'SWISS_TO_TOPCUT' | 'TIMED_RANKED_TO_TOPCUT' | 'ROUND_ROBIN';
    label: string;
    patch: Partial<WizardAnswers>;
  }>;
}

export interface RoundRobinSummary {
  playerCount: number;
  rounds: number;
  matchesPerRound: number;
  totalMatches: number;
  hasRotatingBye: boolean;
  supported: boolean;
  recommendedForStoreTournament: boolean;
}

export interface WizardActiveStep {
  id: WizardStepId;
  key: string;
  title: string;
  mode?:
    | 'SWISS_ROUNDS'
    | 'TIMED_WINDOW'
    | 'PRELIM_TOPCUT'
    | 'DIRECT_ELIM'
    | 'ROUND_ROBIN_PLAYOFF';
}

export interface WizardActiveStepsResult {
  steps: WizardActiveStep[];
  stepIds: WizardStepId[];
  skippedStepIds: WizardStepId[];
  controls: {
    showTopCutSize: boolean;
    showTopCutFormat: boolean;
    showGrandFinalsPolicy: boolean;
    showSeedingMode: boolean;
    showRoundRobinPlayoffToggle: boolean;
    q4Mode: 'SWISS_ROUNDS' | 'TIMED_WINDOW' | 'NONE';
    showPhase2Resubmit: boolean;
    showDeckVisibility: boolean;
    showAflLockedCutBanner: boolean;
    showK12LockedSplitBanner: boolean;
  };
}

export interface MakespanPhaseBreakdown {
  label: string;
  minMinutes: number;
  maxMinutes: number;
  matchesMin: number;
  matchesMax: number;
  waveSlotsMin: number;
  waveSlotsMax: number;
  waves?: number[];
  resetWave?: number | null;
  pairingOverheadMinutes: number;
}

export interface MakespanMitigation {
  id: string;
  title: string;
  description: string;
  estimatedMinSaved: number;
  estimatedMaxSaved: number;
  patch: Partial<WizardAnswers>;
}

export interface MakespanEstimate {
  minMinutes: number;
  maxMinutes: number;
  exactMinMinutes: number;
  exactMaxMinutes: number;
  stadiumCount: number;
  venueTimeCapMinutes: number | null;
  overtimeSeverity: OvertimeSeverity;
  breakdown: {
    prelim: MakespanPhaseBreakdown;
    phase2Unlock: MakespanPhaseBreakdown;
    topCut: MakespanPhaseBreakdown;
  };
  warnings: string[];
  mitigations: MakespanMitigation[];
}

export interface WizardConfigDiff {
  field: keyof WizardAnswers;
  label: string;
  manualValue: unknown;
  recommendedValue: unknown;
  reason: string;
}

export interface WizardRecommendationResult {
  normalizedAnswers: WizardAnswers;
  adjustments: WizardAdjustment[];
  autoSyncedNote?: string | null;
  directElimByeWarning?: DirectElimByeWarning | null;
  activeSteps: WizardActiveStepsResult;
  manualTopCutConfig: TopCutConfig | null;
  manualMakespan: MakespanEstimate;
  manualAdvisorReport: TournamentAdvisorReport | null;
  recommendedAnswers: WizardAnswers;
  recommendedTopCutConfig: TopCutConfig | null;
  recommendedMakespan: MakespanEstimate;
  recommendedAdvisorReport: TournamentAdvisorReport | null;
  roundRobinSummary: RoundRobinSummary | null;
  recommendedEntryStageOptions: WizardEntryStage[];
  diffs: WizardConfigDiff[];
  matchesRecommendation: boolean;
  rationale: string;
}

export function computeRoundRobinSummary(playerCount: number): RoundRobinSummary {
  const n = Math.max(0, Math.floor(playerCount));
  const rounds = n >= 2 ? (n % 2 === 0 ? n - 1 : n) : 0;
  const matchesPerRound = Math.floor(n / 2);
  const totalMatches = n >= 2 ? Math.floor((n * (n - 1)) / 2) : 0;
  return {
    playerCount: n,
    rounds,
    matchesPerRound,
    totalMatches,
    hasRotatingBye: n >= 3 && n % 2 === 1,
    supported: n >= 3 && n <= 16,
    recommendedForStoreTournament: n >= 3 && n <= 8,
  };
}

function getRecommendedEntryStageOptions(playerCount: number): WizardEntryStage[] {
  const n = Math.floor(playerCount);
  const isPow2 = n >= 4 && n <= 128 && (n & (n - 1)) === 0;
  if (n <= 5) {
    return isPow2 ? ['ROUND_ROBIN', 'DIRECT_ELIM'] : ['ROUND_ROBIN'];
  }
  if (n <= 8) {
    return isPow2
      ? ['ROUND_ROBIN', 'SWISS_TO_TOPCUT', 'TIMED_RANKED_TO_TOPCUT', 'DIRECT_ELIM']
      : ['ROUND_ROBIN', 'SWISS_TO_TOPCUT', 'TIMED_RANKED_TO_TOPCUT'];
  }
  if (n <= 16) {
    return isPow2
      ? ['SWISS_TO_TOPCUT', 'TIMED_RANKED_TO_TOPCUT', 'ROUND_ROBIN', 'DIRECT_ELIM']
      : ['SWISS_TO_TOPCUT', 'TIMED_RANKED_TO_TOPCUT', 'ROUND_ROBIN'];
  }
  return isPow2
    ? ['SWISS_TO_TOPCUT', 'TIMED_RANKED_TO_TOPCUT', 'DIRECT_ELIM']
    : ['SWISS_TO_TOPCUT', 'TIMED_RANKED_TO_TOPCUT'];
}

// ---------------------------------------------------------------------------
// Defaults & Chip Helpers
// ---------------------------------------------------------------------------

export function createDefaultWizardAnswers(
  overrides: WizardAnswersInput = {},
): WizardAnswers {
  const parsed = WizardAnswersSchema.parse(overrides);
  const { answers } = normalizeWizardAnswers(parsed);
  return answers;
}

export function getPlayerCountChips(entryStage: WizardEntryStage): number[] {
  if (entryStage === 'ROUND_ROBIN') {
    return [4, 6, 8, 12, 16];
  }
  if (entryStage === 'DIRECT_ELIM') {
    return [4, 8, 16, 32, 64, 128];
  }
  return [16, 24, 32, 35, 48, 64];
}

// ---------------------------------------------------------------------------
// Zero-Dead-End Legal Option Matrices (Power-of-2 Guardrails)
// ---------------------------------------------------------------------------

export function getLegalTopCutOptions(
  entryStage: WizardEntryStage,
  playerCount: number,
  options?: { includeAdvancedCuts?: boolean },
): LegalTopCutOptionsResult {
  const n = Math.floor(playerCount);
  const includeAdvancedCuts = options?.includeAdvancedCuts === true;

  if (entryStage === 'SWISS_TO_TOPCUT' || entryStage === 'TIMED_RANKED_TO_TOPCUT') {
    if (n < 6) {
      return {
        entryStage,
        playerCount: n,
        legalCutSizes: [],
        advancedCutSizes: [],
        defaultCutSize: 0,
        requiresEntryStageReroute: true,
        suggestedEntryStages: n >= 4 ? ['ROUND_ROBIN', 'DIRECT_ELIM'] : ['ROUND_ROBIN'],
        warning: `Prelim-to-Top-Cut requires at least 6 players (got ${n}). Switch to Round Robin${n >= 4 ? ' or Direct Elimination' : ''}.`,
      };
    }

    // Power-of-2 standard default cuts; Top 12 (4U+8L) strictly gated behind includeAdvancedCuts
    const candidates = includeAdvancedCuts ? [4, 8, 12, 16] : [4, 8, 16];
    const legalCutSizes = candidates.filter((k) => k < n);
    const advancedCutSizes = n > 12 ? [12] : [];
    const flagshipCutSize = n >= 32 && n <= 35 && legalCutSizes.includes(16) ? 16 : undefined;

    // Power-of-2 standard cut boundaries:
    // N=6..11 -> Top 4; N=12..35 -> Top 8 (highlighting Top 16 8U+8L at 32..35); N=36..256 -> Top 16
    const defaultCutSize =
      n >= 36 && legalCutSizes.includes(16)
        ? 16
        : n >= 12 && legalCutSizes.includes(8)
          ? 8
          : 4;

    return {
      entryStage,
      playerCount: n,
      legalCutSizes,
      advancedCutSizes,
      ...(flagshipCutSize !== undefined ? { flagshipCutSize } : {}),
      defaultCutSize,
      requiresEntryStageReroute: false,
      suggestedEntryStages: n <= 8 ? ['ROUND_ROBIN'] : [],
    };
  }

  if (entryStage === 'DIRECT_ELIM') {
    if (n < 4) {
      return {
        entryStage,
        playerCount: n,
        legalCutSizes: [],
        defaultCutSize: 0,
        requiresEntryStageReroute: true,
        suggestedEntryStages: ['ROUND_ROBIN'],
        warning: `Direct Elimination requires at least 4 players (got ${n}). Switch to Round Robin.`,
      };
    }
    if (n > 128) {
      return {
        entryStage,
        playerCount: n,
        legalCutSizes: [],
        defaultCutSize: 0,
        requiresEntryStageReroute: true,
        suggestedEntryStages: ['SWISS_TO_TOPCUT', 'TIMED_RANKED_TO_TOPCUT'],
        warning: `Direct Elimination supports up to 128 players (got ${n}). Switch to Swiss or Timed Ranked -> Top Cut.`,
      };
    }
    const bracketSize = nextPowerOfTwo(n);
    const r1Byes = bracketSize - n;
    const suggestedEntryStages: WizardEntryStage[] =
      n <= 8
        ? r1Byes > 0 && n >= 6
          ? ['ROUND_ROBIN', 'SWISS_TO_TOPCUT', 'TIMED_RANKED_TO_TOPCUT']
          : ['ROUND_ROBIN']
        : r1Byes > 0
          ? ['SWISS_TO_TOPCUT', 'TIMED_RANKED_TO_TOPCUT']
          : [];
    return {
      entryStage,
      playerCount: n,
      legalCutSizes: [n],
      defaultCutSize: n,
      requiresEntryStageReroute: false,
      suggestedEntryStages,
      ...(r1Byes > 0
        ? {
            warning: `Direct Elimination with N=${n} produces ${r1Byes} R1 Top-Seed Byes (${n - bracketSize / 2} real R1 matches in a ${bracketSize}-slot tree). Consider ${n <= 8 ? 'Round Robin or ' : ''}Swiss / Timed Ranked -> Power-of-2 Top Cut.`,
          }
        : {}),
    };
  }

  // ROUND_ROBIN (cleanly supported for 3..16 players)
  const rrMatches = Math.floor((n * (n - 1)) / 2);
  const legalCutSizes = n >= 6 ? [0, 4] : [0];
  const warning =
    n > 16
      ? `Round Robin with ${n} players generates ${rrMatches} prelim matches (N*(N-1)/2). Switch to Swiss -> Top Cut or Multi-Group pools to avoid severe overtime.`
      : undefined;

  return {
    entryStage,
    playerCount: n,
    legalCutSizes,
    defaultCutSize: 0,
    requiresEntryStageReroute: false,
    suggestedEntryStages: n > 16 ? ['SWISS_TO_TOPCUT', 'TIMED_RANKED_TO_TOPCUT'] : [],
    warning,
  };
}

export function getLegalFormatsForCut(
  entryStage: WizardEntryStage,
  playerCount: number,
  cutSize: number,
): LegalFormatsForCutResult {
  const n = Math.floor(playerCount);
  const k = Math.floor(cutSize);

  if (entryStage === 'ROUND_ROBIN') {
    if (k === 0) {
      return {
        entryStage,
        playerCount: n,
        cutSize: 0,
        legalFormats: [
          {
            format: 'NONE',
            upperCount: 0,
            lowerCount: 0,
            supportsBracketReset: false,
            label: 'Pure Round Robin (Points Standings)',
          },
        ],
        defaultFormat: 'NONE',
      };
    }
    if (k === 4 && n >= 6) {
      return {
        entryStage,
        playerCount: n,
        cutSize: 4,
        legalFormats: [
          {
            format: 'SINGLE_ELIM',
            upperCount: 4,
            lowerCount: 0,
            supportsBracketReset: false,
            label: 'Top 4 Single Elimination',
          },
        ],
        defaultFormat: 'SINGLE_ELIM',
      };
    }
    return {
      entryStage,
      playerCount: n,
      cutSize: k,
      legalFormats: [],
      defaultFormat: 'NONE',
      warning: `Round Robin only supports pure standings (cutSize=0) or Top 4 Single Elim when N >= 6 (got N=${n}, K=${k}).`,
    };
  }

  if (entryStage === 'DIRECT_ELIM') {
    if (n < 4 || n > 128 || k !== n) {
      return {
        entryStage,
        playerCount: n,
        cutSize: k,
        legalFormats: [],
        defaultFormat: 'SINGLE_ELIM',
        warning:
          n < 4
            ? `Direct Elimination requires at least 4 players (got ${n}). Switch to Round Robin.`
            : n > 128
              ? `Direct Elimination supports up to 128 players (got ${n}). Switch to Swiss -> Top Cut.`
              : `Direct Elimination locks cutSize to playerCount (${n}).`,
        suggestedEntryStages:
          n < 4
            ? ['ROUND_ROBIN']
            : n > 128
              ? ['SWISS_TO_TOPCUT', 'TIMED_RANKED_TO_TOPCUT']
              : undefined,
      };
    }

    const options: LegalFormatOption[] = [
      {
        format: 'SINGLE_ELIM',
        upperCount: n,
        lowerCount: 0,
        supportsBracketReset: false,
        label:
          (n & (n - 1)) === 0
            ? `Single Elimination (${n})`
            : `Single Elimination (${n}, R1 Top-Seed Byes)`,
      },
    ];

    if (n <= 16) {
      options.push({
        format: 'DOUBLE_ELIM',
        upperCount: n,
        lowerCount: 0,
        supportsBracketReset: true,
        label:
          (n & (n - 1)) === 0
            ? `Double Elimination (${n})`
            : `Double Elimination (${n}, R1 Top-Seed Byes)`,
      });
    }

    return {
      entryStage,
      playerCount: n,
      cutSize: n,
      legalFormats: options,
      defaultFormat: 'SINGLE_ELIM',
      warning:
        n > 16
          ? `Direct Double Elimination is capped at 16 players (got ${n}). Use Single Elimination with R1 Top-Seed Byes or switch to Swiss -> Top Cut.`
          : undefined,
      suggestedEntryStages: n > 16 ? ['SWISS_TO_TOPCUT', 'TIMED_RANKED_TO_TOPCUT'] : undefined,
    };
  }

  // SWISS_TO_TOPCUT or TIMED_RANKED_TO_TOPCUT
  if (n < 6 || k >= n) {
    return {
      entryStage,
      playerCount: n,
      cutSize: k,
      legalFormats: [],
      defaultFormat: 'SPLIT_START_DE',
      warning:
        n < 6
          ? `Prelim-to-Top-Cut requires N >= 6 (got ${n}). Auto-route to Round Robin or Direct Elimination.`
          : `Top Cut size (${k}) must be strictly less than player count (${n}).`,
      suggestedEntryStages: n < 6 ? ['ROUND_ROBIN', 'DIRECT_ELIM'] : undefined,
    };
  }

  switch (k) {
    case 4:
      return {
        entryStage,
        playerCount: n,
        cutSize: 4,
        legalFormats: [
          {
            format: 'SPLIT_START_DE',
            upperCount: 2,
            lowerCount: 2,
            supportsBracketReset: true,
            label: 'Split-Start DE Top 4 (2U+2L Shield)',
          },
          {
            format: 'SINGLE_ELIM',
            upperCount: 4,
            lowerCount: 0,
            supportsBracketReset: false,
            label: 'Single Elimination Top 4',
          },
          {
            format: 'DOUBLE_ELIM',
            upperCount: 4,
            lowerCount: 0,
            supportsBracketReset: true,
            label: 'Full Double Elimination Top 4',
          },
        ],
        defaultFormat: 'SPLIT_START_DE',
      };
    case 8:
      return {
        entryStage,
        playerCount: n,
        cutSize: 8,
        legalFormats: [
          {
            format: 'SPLIT_START_DE',
            upperCount: 4,
            lowerCount: 4,
            supportsBracketReset: true,
            label: 'Split-Start DE Top 8 (4U+4L Shield)',
          },
          {
            format: 'AFL_FINAL_EIGHT',
            upperCount: 4,
            lowerCount: 4,
            supportsBracketReset: false,
            lockedCutSize: 8,
            label: 'AFL Final Eight (4U+4L, Fixed 9 Matches, No Reset)',
          },
          {
            format: 'SINGLE_ELIM',
            upperCount: 8,
            lowerCount: 0,
            supportsBracketReset: false,
            label: 'Single Elimination Top 8',
          },
          {
            format: 'DOUBLE_ELIM',
            upperCount: 8,
            lowerCount: 0,
            supportsBracketReset: true,
            label: 'Full Double Elimination Top 8',
          },
        ],
        defaultFormat: 'SPLIT_START_DE',
      };
    case 12:
      return {
        entryStage,
        playerCount: n,
        cutSize: 12,
        legalFormats: [
          {
            format: 'SPLIT_START_DE',
            upperCount: 4,
            lowerCount: 8,
            supportsBracketReset: true,
            lockedCutSize: 12,
            label: 'Split-Start DE Top 12 (4U+8L Shield)',
          },
        ],
        defaultFormat: 'SPLIT_START_DE',
      };
    case 16:
      return {
        entryStage,
        playerCount: n,
        cutSize: 16,
        legalFormats: [
          {
            format: 'SPLIT_START_DE',
            upperCount: 8,
            lowerCount: 8,
            supportsBracketReset: true,
            label: 'Split-Start DE Top 16 (8U+8L Shield)',
          },
          {
            format: 'SINGLE_ELIM',
            upperCount: 16,
            lowerCount: 0,
            supportsBracketReset: false,
            label: 'Single Elimination Top 16',
          },
          {
            format: 'DOUBLE_ELIM',
            upperCount: 16,
            lowerCount: 0,
            supportsBracketReset: true,
            label: 'Full Double Elimination Top 16',
          },
        ],
        defaultFormat: 'SPLIT_START_DE',
      };
    default:
      return {
        entryStage,
        playerCount: n,
        cutSize: k,
        legalFormats: [],
        defaultFormat: 'SPLIT_START_DE',
        warning: `Top Cut size ${k} is unsupported for ${entryStage}. Legal cut sizes: 4, 8, 12, 16 (strictly < N).`,
      };
  }
}

// ---------------------------------------------------------------------------
// Zero-Dead-End Coercion / Normalization & TopCutConfig Mapping
// ---------------------------------------------------------------------------

function pickNearestNumber(target: number, options: readonly number[]): number {
  let best = options[0]!;
  let bestDist = Math.abs(best - target);
  for (const candidate of options) {
    const dist = Math.abs(candidate - target);
    if (dist < bestDist || (dist === bestDist && candidate < best)) {
      best = candidate;
      bestDist = dist;
    }
  }
  return best;
}

function defaultSwissRoundsForPlayerCount(playerCount: number): number {
  if (playerCount <= 11) return 3;
  if (playerCount <= 28) return 4;
  if (playerCount <= 64) return 5;
  if (playerCount <= 128) return 6;
  return 7;
}

function defaultTopCutForPlayerCount(playerCount: number): number {
  if (playerCount <= 11) return 4;
  if (playerCount <= 35) return 8;
  return 16;
}

/**
 * Coerces any raw/partial WizardAnswers into a 100% legal zero-dead-end configuration,
 * returning structured explanations for every automatic guardrail adjustment.
 */
export function normalizeWizardAnswers(
  rawAnswers: WizardAnswersInput,
  changedField?: keyof WizardAnswers,
): NormalizedWizardResult {
  const parsed = WizardAnswersSchema.parse(rawAnswers);
  return normalizeParsedWizardAnswers(parsed, changedField);
}

function normalizeParsedWizardAnswers(
  parsed: WizardAnswers,
  changedField?: keyof WizardAnswers,
): NormalizedWizardResult {
  const next: WizardAnswers = { ...parsed };
  const adjustments: WizardAdjustment[] = [];
  let autoSyncedNote: string | null = null;

  const record = <K extends keyof WizardAnswers>(
    field: K,
    to: WizardAnswers[K],
    reason: string,
  ): void => {
    if (next[field] !== to) {
      adjustments.push({ field, from: next[field], to, reason });
      next[field] = to;
    }
  };

  // 1. Entry stage <-> playerCount guardrails
  if (
    (next.entryStage === 'SWISS_TO_TOPCUT' || next.entryStage === 'TIMED_RANKED_TO_TOPCUT') &&
    next.playerCount < 6
  ) {
    record(
      'entryStage',
      'ROUND_ROBIN',
      `Field size N=${next.playerCount} is below the minimum of 6 for Swiss / Timed Ranked -> Top Cut; auto-routed to Round Robin.`,
    );
  } else if (next.entryStage === 'DIRECT_ELIM' && next.playerCount < 4) {
    record(
      'entryStage',
      'ROUND_ROBIN',
      `Direct Elimination requires at least 4 players (got N=${next.playerCount}); auto-routed to Round Robin.`,
    );
  } else if (next.entryStage === 'DIRECT_ELIM' && next.playerCount > 128) {
    record(
      'entryStage',
      'SWISS_TO_TOPCUT',
      `Direct Elimination supports at most 128 players (got N=${next.playerCount}); auto-routed to Swiss -> Top Cut.`,
    );
  }

  // 2. Entry stage <-> topCutSize <-> topCutFormat bi-directional guardrails
  if (next.entryStage === 'DIRECT_ELIM') {
    if (next.topCutSize !== next.playerCount) {
      record(
        'topCutSize',
        next.playerCount,
        `Direct Elimination enters all ${next.playerCount} players directly into the bracket.`,
      );
    }

    const formatCheck = getLegalFormatsForCut('DIRECT_ELIM', next.playerCount, next.playerCount);
    const legalFormatIds = formatCheck.legalFormats.map((f) => f.format);
    if (!legalFormatIds.includes(next.topCutFormat)) {
      const reason =
        next.topCutFormat === 'DOUBLE_ELIM' && next.playerCount > 16
          ? `Direct Double Elimination is capped at 16 players (got N=${next.playerCount}); switched to Single Elimination with R1 Top-Seed Byes.`
          : `Format ${next.topCutFormat} is unavailable for Direct Elimination; switched to ${formatCheck.defaultFormat}.`;
      record('topCutFormat', formatCheck.defaultFormat, reason);
    }

    if (next.seedingMode === 'STANDINGS') {
      record(
        'seedingMode',
        'GLICKO2',
        'Direct Elimination uses Random or Glicko-2 seeding (no prelim standings).',
      );
    }
    if (next.allowPhase2Resubmit) {
      record(
        'allowPhase2Resubmit',
        false,
        'Phase-2 deck unlock is skipped for single-stage Direct Elimination.',
      );
    }
  } else if (next.entryStage === 'ROUND_ROBIN') {
    const cutOpts = getLegalTopCutOptions('ROUND_ROBIN', next.playerCount);
    if (!cutOpts.legalCutSizes.includes(next.topCutSize)) {
      record(
        'topCutSize',
        cutOpts.defaultCutSize,
        next.playerCount < 6
          ? `Top 4 playoff requires N >= 6 (got N=${next.playerCount}); switched to Pure Round Robin.`
          : `Round Robin only supports pure standings (0) or Top 4 playoff; snapped to ${cutOpts.defaultCutSize}.`,
      );
    }
    const desiredFormat: WizardTopCutFormat = next.topCutSize === 4 ? 'SINGLE_ELIM' : 'NONE';
    if (next.topCutFormat !== desiredFormat) {
      record(
        'topCutFormat',
        desiredFormat,
        desiredFormat === 'NONE'
          ? 'Pure Round Robin determines rankings by points without an elimination bracket.'
          : 'Round Robin playoff uses Top 4 Single Elimination.',
      );
    }
    if (next.seedingMode !== 'STANDINGS') {
      record('seedingMode', 'STANDINGS', 'Round Robin seeds any Top 4 playoff from table standings.');
    }
    if (next.topCutSize === 0 && next.allowPhase2Resubmit) {
      record(
        'allowPhase2Resubmit',
        false,
        'Phase-2 deck unlock is skipped for pure Round Robin with no Top Cut.',
      );
    }
  } else {
    // SWISS_TO_TOPCUT or TIMED_RANKED_TO_TOPCUT (guaranteed N >= 6 here)
    const cutOpts = getLegalTopCutOptions(next.entryStage, next.playerCount, {
      includeAdvancedCuts: next.includeAdvancedCuts,
    });

    // Auto-sync swissRounds & Power-of-2 topCutSize whenever field size N changes!
    if (changedField === 'playerCount') {
      const prevRounds = next.swissRounds;
      const prevCut = next.topCutSize;
      const targetCut = cutOpts.defaultCutSize;

      if (next.topCutSize !== targetCut) {
        record(
          'topCutSize',
          targetCut,
          `Auto-synced Top Cut size to Power-of-2 standard Top ${targetCut} for N=${next.playerCount}.`,
        );
      }
      if (next.entryStage === 'SWISS_TO_TOPCUT') {
        const targetRounds = Math.min(
          Math.max(1, next.playerCount - 1),
          defaultSwissRoundsForPlayerCount(next.playerCount),
        );
        if (next.swissRounds !== targetRounds) {
          record(
            'swissRounds',
            targetRounds,
            `Auto-synced Swiss rounds to ${targetRounds}R standard for N=${next.playerCount}.`,
          );
        }
        if (prevRounds !== next.swissRounds || prevCut !== next.topCutSize) {
          autoSyncedNote = `已自動對齊 ${next.playerCount} 人標準：${next.swissRounds} 輪瑞士 → Top ${next.topCutSize}`;
        }
      } else if (prevCut !== next.topCutSize) {
        autoSyncedNote = `已自動對齊 ${next.playerCount} 人標準：限時排位賽 → Top ${next.topCutSize}`;
      }
    }

    // Bi-directional snap when operator explicitly switches format first
    if (changedField === 'topCutFormat') {
      if (next.topCutFormat === 'AFL_FINAL_EIGHT') {
        if (cutOpts.legalCutSizes.includes(8)) {
          record(
            'topCutSize',
            8,
            'AFL Final Eight automatically locks Top Cut size to K=8 (4U+4L).',
          );
        } else {
          record(
            'topCutFormat',
            'SPLIT_START_DE',
            `AFL Final Eight requires K=8 (N >= 9, got N=${next.playerCount}); snapped to Split-Start DE Top 4.`,
          );
        }
      } else if (next.topCutFormat === 'SINGLE_ELIM' || next.topCutFormat === 'DOUBLE_ELIM') {
        const compatCuts = cutOpts.legalCutSizes.filter((k) => k !== 12);
        if (!compatCuts.includes(next.topCutSize) && compatCuts.length > 0) {
          const snapped = pickNearestNumber(next.topCutSize, compatCuts);
          record(
            'topCutSize',
            snapped,
            `${next.topCutFormat} requires a power-of-2 Top Cut (4/8/16); snapped K from ${next.topCutSize} to ${snapped}.`,
          );
        }
      }
    }

    if (!cutOpts.legalCutSizes.includes(next.topCutSize)) {
      const snappedCut = pickNearestNumber(next.topCutSize, cutOpts.legalCutSizes);
      record(
        'topCutSize',
        snappedCut,
        `Top Cut size ${next.topCutSize} is invalid for N=${next.playerCount}${next.topCutSize === 12 && !next.includeAdvancedCuts ? ' (Top 12 requires Advanced Cuts)' : ''}; snapped to K=${snappedCut}.`,
      );
    }

    const formatOpts = getLegalFormatsForCut(next.entryStage, next.playerCount, next.topCutSize);
    const legalFormatIds = formatOpts.legalFormats.map((f) => f.format);

    if (!legalFormatIds.includes(next.topCutFormat)) {
      const reason =
        next.topCutSize === 12
          ? 'Top 12 is locked to Split-Start DE (4U+8L).'
          : next.topCutFormat === 'AFL_FINAL_EIGHT'
            ? `AFL Final Eight is only legal at Top 8 (current K=${next.topCutSize}); switched to ${formatOpts.defaultFormat}.`
            : `Format ${next.topCutFormat} is unavailable for Top ${next.topCutSize}; switched to ${formatOpts.defaultFormat}.`;
      record('topCutFormat', formatOpts.defaultFormat, reason);
    }

    if (next.seedingMode !== 'STANDINGS') {
      record(
        'seedingMode',
        'STANDINGS',
        `${next.entryStage === 'SWISS_TO_TOPCUT' ? 'Swiss' : 'Timed Ranked'} automatically seeds Top Cut from prelim standings.`,
      );
    }

    if (next.entryStage === 'SWISS_TO_TOPCUT') {
      const maxLegalRounds = Math.min(10, Math.max(1, next.playerCount - 1));
      if (next.swissRounds > maxLegalRounds) {
        record(
          'swissRounds',
          maxLegalRounds,
          `Swiss rounds capped to ${maxLegalRounds} for N=${next.playerCount} to avoid forced rematches.`,
        );
      }
    }
  }

  // 3. Grand Finals Reset guardrail (ONLY SPLIT_START_DE & DOUBLE_ELIM support BRACKET_RESET)
  const supportsReset =
    next.topCutFormat === 'SPLIT_START_DE' || next.topCutFormat === 'DOUBLE_ELIM';
  if (!supportsReset && next.grandFinalsPolicy === 'BRACKET_RESET') {
    record(
      'grandFinalsPolicy',
      'SINGLE_SET_ADVANTAGE',
      `${next.topCutFormat} has no Grand Finals bracket reset.`,
    );
  }

  // 4. Seat cap & 1on1 deck convenience guardrails
  if (changedField === 'playerCount' && next.seatCap < next.playerCount) {
    record(
      'seatCap',
      next.playerCount,
      `Raised seat cap to match expected field size (${next.playerCount}).`,
    );
  } else if (next.seatCap < next.playerCount) {
    record(
      'seatCap',
      next.playerCount,
      `Seat cap (${next.seatCap}) cannot be smaller than expected player count (${next.playerCount}).`,
    );
  }

  return { answers: next, adjustments, autoSyncedNote };
}

function normalizedAnswersToTopCutConfig(normalized: WizardAnswers): TopCutConfig | null {
  if (normalized.topCutFormat === 'NONE' || normalized.topCutSize === 0) {
    return null;
  }

  const formatOpts = getLegalFormatsForCut(
    normalized.entryStage,
    normalized.playerCount,
    normalized.topCutSize,
  );
  const chosen = formatOpts.legalFormats.find((f) => f.format === normalized.topCutFormat);
  if (!chosen || chosen.format === 'NONE') {
    throw new Error(
      `Illegal wizard state reached: entryStage=${normalized.entryStage}, N=${normalized.playerCount}, K=${normalized.topCutSize}, format=${normalized.topCutFormat}`,
    );
  }

  return {
    format: chosen.format,
    upperCount: chosen.upperCount,
    lowerCount: chosen.lowerCount,
    grandFinalsPolicy: chosen.supportsBracketReset
      ? normalized.grandFinalsPolicy
      : 'SINGLE_SET_ADVANTAGE',
    advantageType: normalized.advantageType,
    ...(chosen.format === 'SINGLE_ELIM'
      ? { includeThirdPlace: normalized.includeThirdPlace }
      : {}),
  };
}

/**
 * Maps any normalized WizardAnswers into a verified TopCutConfig accepted by createBracket().
 * Returns null exclusively for pure ROUND_ROBIN (no playoff bracket).
 */
export function wizardAnswersToTopCutConfig(answers: WizardAnswers): TopCutConfig | null {
  const { answers: normalized } = normalizeParsedWizardAnswers(answers);
  return normalizedAnswersToTopCutConfig(normalized);
}

// ---------------------------------------------------------------------------
// Conditional Branching Active Step Pruning (Zero Irrelevant Questions)
// ---------------------------------------------------------------------------

export function getWizardActiveSteps(
  rawAnswers: WizardAnswersInput,
): WizardActiveStepsResult {
  const { answers } = normalizeWizardAnswers(rawAnswers);

  const isPrelimToCut =
    answers.entryStage === 'SWISS_TO_TOPCUT' ||
    answers.entryStage === 'TIMED_RANKED_TO_TOPCUT';
  const isDirectElim = answers.entryStage === 'DIRECT_ELIM';
  const isRoundRobin = answers.entryStage === 'ROUND_ROBIN';

  const hasPrelimAndTopCut =
    isPrelimToCut || (isRoundRobin && answers.topCutSize === 4);

  const showTopCutSize = isPrelimToCut;
  const showTopCutFormat = isPrelimToCut || isDirectElim;
  const showGrandFinalsPolicy =
    answers.topCutFormat === 'SPLIT_START_DE' ||
    answers.topCutFormat === 'DOUBLE_ELIM';
  const showSeedingMode = isDirectElim;
  const showRoundRobinPlayoffToggle = isRoundRobin && answers.playerCount >= 6;
  const q4Mode: 'SWISS_ROUNDS' | 'TIMED_WINDOW' | 'NONE' =
    answers.entryStage === 'SWISS_TO_TOPCUT'
      ? 'SWISS_ROUNDS'
      : answers.entryStage === 'TIMED_RANKED_TO_TOPCUT'
        ? 'TIMED_WINDOW'
        : 'NONE';

  const steps: WizardActiveStep[] = [
    { id: 'Q1', key: 'entryStage', title: 'Entry Stage & Prelim Structure' },
    { id: 'Q2', key: 'playerCount', title: 'Expected Field Size (N)' },
  ];

  const skippedStepIds: WizardStepId[] = [];

  // Q3 is pruned ONLY for pure Round Robin with N < 6 (where no playoff toggle exists)
  if (isRoundRobin && !showRoundRobinPlayoffToggle) {
    skippedStepIds.push('Q3');
  } else {
    steps.push({
      id: 'Q3',
      key: 'topCut',
      title: isDirectElim
        ? 'Elimination Format & Seeding'
        : isRoundRobin
          ? 'Round Robin Playoff Option'
          : 'Top Cut & Resurrection Shield',
      mode: isDirectElim
        ? 'DIRECT_ELIM'
        : isRoundRobin
          ? 'ROUND_ROBIN_PLAYOFF'
          : 'PRELIM_TOPCUT',
    });
  }

  // Q4 is cleanly skipped for DIRECT_ELIM and ROUND_ROBIN
  if (q4Mode === 'NONE') {
    skippedStepIds.push('Q4');
  } else {
    steps.push({
      id: 'Q4',
      key: 'prelimConfig',
      title:
        q4Mode === 'SWISS_ROUNDS'
          ? 'Swiss Rounds & Exact Bubble Risk'
          : 'Timed Ranked Window & Minimum Matches',
      mode: q4Mode,
    });
  }

  steps.push(
    { id: 'Q5', key: 'matchFormat', title: 'Match Format & Point Target' },
    { id: 'Q6', key: 'deckPolicy', title: 'Deck Lock, Resubmit & Visibility' },
    { id: 'Q7', key: 'stadiumMakespan', title: 'Stadium Count (S) & Makespan' },
    { id: 'Q8', key: 'recruitmentOps', title: 'Discovery, Capacity & Ops Guardrails' },
  );

  return {
    steps,
    stepIds: steps.map((s) => s.id),
    skippedStepIds,
    controls: {
      showTopCutSize,
      showTopCutFormat,
      showGrandFinalsPolicy,
      showSeedingMode,
      showRoundRobinPlayoffToggle,
      q4Mode,
      showPhase2Resubmit: hasPrelimAndTopCut,
      showDeckVisibility: answers.deckRequirement !== 'OPTIONAL_CASUAL_1ON1',
      showAflLockedCutBanner: answers.topCutFormat === 'AFL_FINAL_EIGHT',
      showK12LockedSplitBanner: isPrelimToCut && answers.topCutSize === 12,
    },
  };
}

// ---------------------------------------------------------------------------
// Parallel-Machine + Critical-Path DAG Makespan Estimator
// ---------------------------------------------------------------------------

function getPrelimCycleMinutes(matchFormat: WizardMatchFormat): { min: number; max: number } {
  switch (matchFormat) {
    case '1ON1_4':
      return MAKESPAN_CONSTANTS.matchMinutes.ONE_ON_ONE_4PT;
    case '3ON3_4_4':
    case '3ON3_4_7':
      return MAKESPAN_CONSTANTS.matchMinutes.THREE_ON_THREE_4PT;
    case 'TEAM_2HP_RELAY':
      return MAKESPAN_CONSTANTS.matchMinutes.TEAM_2HP_RELAY;
  }
}

function getTopCutCycleMinutes(matchFormat: WizardMatchFormat): { min: number; max: number } {
  switch (matchFormat) {
    case '1ON1_4':
      return MAKESPAN_CONSTANTS.matchMinutes.ONE_ON_ONE_4PT;
    case '3ON3_4_4':
      return MAKESPAN_CONSTANTS.matchMinutes.THREE_ON_THREE_4PT;
    case '3ON3_4_7':
      return MAKESPAN_CONSTANTS.matchMinutes.THREE_ON_THREE_7PT;
    case 'TEAM_2HP_RELAY':
      return MAKESPAN_CONSTANTS.matchMinutes.TEAM_2HP_RELAY;
  }
}

function classifyOvertimeSeverity(
  minMinutes: number,
  maxMinutes: number,
  venueTimeCapMinutes: number | null,
): OvertimeSeverity {
  if (venueTimeCapMinutes !== null) {
    if (minMinutes > venueTimeCapMinutes || maxMinutes > venueTimeCapMinutes * 1.15) {
      return 'RED';
    }
    if (maxMinutes > venueTimeCapMinutes) {
      return 'AMBER';
    }
    return 'OK';
  }

  if (
    maxMinutes > MAKESPAN_CONSTANTS.defaultRedMaxMinutes ||
    minMinutes > MAKESPAN_CONSTANTS.defaultRedMinMinutes
  ) {
    return 'RED';
  }
  if (maxMinutes > MAKESPAN_CONSTANTS.defaultAmberMaxMinutes) {
    return 'AMBER';
  }
  return 'OK';
}

interface RawMakespanResult {
  minMinutes: number;
  maxMinutes: number;
  exactMinMinutes: number;
  exactMaxMinutes: number;
  overtimeSeverity: OvertimeSeverity;
  breakdown: MakespanEstimate['breakdown'];
  warnings: string[];
}

function computeRawMakespan(answers: WizardAnswers): RawMakespanResult {
  const S = Math.max(1, answers.stadiumCount);
  const N = answers.playerCount;
  const prelimCycle = getPrelimCycleMinutes(answers.matchFormat);
  const topCutCycle = getTopCutCycleMinutes(answers.matchFormat);
  const warnings: string[] = [];

  // 1. Prelim Stage
  let prelim: MakespanPhaseBreakdown;
  let prelimExactMin = 0;
  let prelimExactMax = 0;

  if (answers.entryStage === 'SWISS_TO_TOPCUT') {
    const matchesPerRound = Math.floor(N / 2);
    const wavesPerRound = Math.ceil(matchesPerRound / S);
    const totalSlots = wavesPerRound * answers.swissRounds;
    const totalMatches = matchesPerRound * answers.swissRounds;
    const pairingOverhead =
      answers.swissRounds * MAKESPAN_CONSTANTS.pairingOverheadPerRoundMinutes;
    prelimExactMin = totalSlots * prelimCycle.min + pairingOverhead;
    prelimExactMax = totalSlots * prelimCycle.max + pairingOverhead;

    prelim = {
      label: `${answers.swissRounds}R Swiss (${matchesPerRound} matches/R, ${wavesPerRound} waves/R @ ${S} stadiums)`,
      minMinutes: Math.round(prelimExactMin),
      maxMinutes: Math.round(prelimExactMax),
      matchesMin: totalMatches,
      matchesMax: totalMatches,
      waveSlotsMin: totalSlots,
      waveSlotsMax: totalSlots,
      waves: Array.from({ length: answers.swissRounds }, () => matchesPerRound),
      pairingOverheadMinutes: pairingOverhead,
    };
  } else if (answers.entryStage === 'TIMED_RANKED_TO_TOPCUT') {
    const minMatchesNeeded = Math.ceil((N * answers.minMatchesToQualify) / 2);
    const maxCapacityMatches = Math.floor(answers.timedMinutes / prelimCycle.max) * S;
    if (maxCapacityMatches < minMatchesNeeded) {
      warnings.push(
        `Timed window (${answers.timedMinutes}m @ ${S} stadiums) fits ~${maxCapacityMatches} P85 matches, below the ${minMatchesNeeded} needed for all ${N} players to reach ${answers.minMatchesToQualify} qualifying matches.`,
      );
    }
    if (answers.minMatchesToQualify < 4) {
      warnings.push(
        `minMatchesToQualify=${answers.minMatchesToQualify} risks 1-0 / 2-0 camping; recommend >= 4 matches.`,
      );
    }
    prelimExactMin = answers.timedMinutes;
    prelimExactMax = answers.timedMinutes + prelimCycle.max;
    const estSlots = Math.ceil(minMatchesNeeded / S);

    prelim = {
      label: `${answers.timedMinutes}m Timed Ranked Window (min ${answers.minMatchesToQualify} matches to qualify)`,
      minMinutes: Math.round(prelimExactMin),
      maxMinutes: Math.round(prelimExactMax),
      matchesMin: minMatchesNeeded,
      matchesMax: Math.max(minMatchesNeeded, Math.floor(answers.timedMinutes / prelimCycle.min) * S),
      waveSlotsMin: estSlots,
      waveSlotsMax: estSlots,
      pairingOverheadMinutes: 0,
    };
  } else if (answers.entryStage === 'ROUND_ROBIN') {
    const rrRounds = N % 2 === 0 ? N - 1 : N;
    const matchesPerRound = Math.floor(N / 2);
    const totalMatches = Math.floor((N * (N - 1)) / 2);
    const wavesPerRound = Math.ceil(matchesPerRound / S);
    const totalSlots = rrRounds * wavesPerRound;
    const pairingOverhead = rrRounds * MAKESPAN_CONSTANTS.pairingOverheadPerRoundMinutes;
    prelimExactMin = totalSlots * prelimCycle.min + pairingOverhead;
    prelimExactMax = totalSlots * prelimCycle.max + pairingOverhead;

    if (N > 16) {
      warnings.push(
        `Round Robin with N=${N} requires ${totalMatches} matches across ${rrRounds} rounds. Switch to Swiss -> Top Cut to avoid severe overtime.`,
      );
    }

    prelim = {
      label: `Round Robin (${totalMatches} matches across ${rrRounds} rounds)`,
      minMinutes: Math.round(prelimExactMin),
      maxMinutes: Math.round(prelimExactMax),
      matchesMin: totalMatches,
      matchesMax: totalMatches,
      waveSlotsMin: totalSlots,
      waveSlotsMax: totalSlots,
      waves: Array.from({ length: rrRounds }, () => matchesPerRound),
      pairingOverheadMinutes: pairingOverhead,
    };
  } else {
    // DIRECT_ELIM: no prelim phase
    prelimExactMin = 0;
    prelimExactMax = 0;
    prelim = {
      label: 'No Prelim Stage (Direct Elimination)',
      minMinutes: 0,
      maxMinutes: 0,
      matchesMin: 0,
      matchesMax: 0,
      waveSlotsMin: 0,
      waveSlotsMax: 0,
      pairingOverheadMinutes: 0,
    };
  }

  // 2. Phase-2 Deck Unlock Window
  const hasPrelim = answers.entryStage !== 'DIRECT_ELIM';
  const hasTopCut = answers.topCutFormat !== 'NONE' && answers.topCutSize > 0;
  const unlockMinutes =
    hasPrelim && hasTopCut && answers.allowPhase2Resubmit
      ? MAKESPAN_CONSTANTS.phase2UnlockWindowMinutes
      : 0;

  const phase2Unlock: MakespanPhaseBreakdown = {
    label:
      unlockMinutes > 0
        ? 'Phase-2 Top Cut Deck Unlock & Resubmit Window'
        : 'No Phase-2 Deck Unlock Window',
    minMinutes: Math.round(unlockMinutes),
    maxMinutes: Math.round(unlockMinutes),
    matchesMin: 0,
    matchesMax: 0,
    waveSlotsMin: 0,
    waveSlotsMax: 0,
    pairingOverheadMinutes: 0,
  };

  // 3. Top Cut / Bracket Stage (exact DAG critical-path waves from bracket.ts!)
  const topCutConfig = normalizedAnswersToTopCutConfig(answers);
  let topCut: MakespanPhaseBreakdown;
  let topCutExactMin = 0;
  let topCutExactMax = 0;

  if (!topCutConfig) {
    topCut = {
      label: 'No Elimination Bracket (Pure Standings)',
      minMinutes: 0,
      maxMinutes: 0,
      matchesMin: 0,
      matchesMax: 0,
      waveSlotsMin: 0,
      waveSlotsMax: 0,
      waves: [],
      resetWave: null,
      pairingOverheadMinutes: 0,
    };
  } else {
    const dag = getBracketDagWaves(topCutConfig);
    let baseSlots = 0;
    let minMin = 0;
    let maxMin = 0;

    for (const waveMatches of dag.baseWaves) {
      const slots = Math.ceil(waveMatches / S);
      baseSlots += slots;
      // For Direct Elim 3on3 4/7 hybrid: large early rounds (>4 matches/wave) play 4pt, Top 8 onward play 7pt
      const cycle =
        answers.entryStage === 'DIRECT_ELIM' &&
        answers.matchFormat === '3ON3_4_7' &&
        waveMatches > 4
          ? prelimCycle
          : topCutCycle;
      minMin += slots * cycle.min;
      maxMin += slots * cycle.max;
    }

    const resetSlots = dag.resetWave ? Math.ceil(dag.resetWave / S) : 0;
    const maxSlots = baseSlots + resetSlots;
    if (resetSlots > 0) {
      maxMin += resetSlots * topCutCycle.max;
    }

    topCutExactMin = minMin;
    topCutExactMax = maxMin;

    if (answers.entryStage === 'DIRECT_ELIM' && dag.r1Byes > 0) {
      warnings.push(
        `Direct Elimination with N=${N} produces ${dag.r1Byes} R1 Top-Seed Byes (only ${dag.r1RealMatches} real R1 matches in a ${dag.bracketSize}-slot bracket). Switch to Swiss or Timed Ranked -> Power-of-2 Top Cut.`,
      );
    }

    topCut = {
      label:
        dag.r1Byes > 0
          ? `${topCutConfig.format} (${answers.topCutSize} entrants, ${dag.r1Byes} R1 Byes)`
          : `${topCutConfig.format} Top ${answers.topCutSize}`,
      minMinutes: Math.round(minMin),
      maxMinutes: Math.round(maxMin),
      matchesMin: dag.baseMatches,
      matchesMax: dag.maxMatches,
      waveSlotsMin: baseSlots,
      waveSlotsMax: maxSlots,
      waves: dag.baseWaves,
      resetWave: dag.resetWave,
      pairingOverheadMinutes: 0,
    };
  }

  const exactMinMinutes = prelimExactMin + unlockMinutes + topCutExactMin;
  const exactMaxMinutes = prelimExactMax + unlockMinutes + topCutExactMax;
  const minMinutes = Math.round(exactMinMinutes);
  const maxMinutes = Math.round(exactMaxMinutes);

  const venueCap = answers.venueTimeCapMinutes ?? null;
  const overtimeSeverity = classifyOvertimeSeverity(minMinutes, maxMinutes, venueCap);

  if (overtimeSeverity === 'RED') {
    warnings.push(
      venueCap !== null
        ? `Estimated duration (${minMinutes}–${maxMinutes} min) significantly exceeds venue cap (${venueCap} min).`
        : `Estimated duration (${minMinutes}–${maxMinutes} min) exceeds 5-hour single-session threshold; add stadiums or trim format.`,
    );
  } else if (overtimeSeverity === 'AMBER') {
    warnings.push(
      venueCap !== null
        ? `P85 duration (${maxMinutes} min) risks exceeding venue cap (${venueCap} min).`
        : `P85 duration (${maxMinutes} min) exceeds 4 hours; consider adding stadiums or removing Grand Finals reset.`,
    );
  }

  return {
    minMinutes,
    maxMinutes,
    exactMinMinutes,
    exactMaxMinutes,
    overtimeSeverity,
    breakdown: {
      prelim,
      phase2Unlock,
      topCut,
    },
    warnings,
  };
}

function buildMitigations(
  answers: WizardAnswers,
  base: RawMakespanResult,
): MakespanMitigation[] {
  const candidates: Array<{
    id: string;
    title: string;
    description: string;
    patch: Partial<WizardAnswers>;
    changedField?: keyof WizardAnswers;
  }> = [];

  if (answers.entryStage === 'ROUND_ROBIN' && answers.playerCount > 16) {
    candidates.push({
      id: 'switch-rr-to-swiss',
      title: 'Switch Round Robin to Swiss -> Top Cut',
      description: `Eliminates N*(N-1)/2 (${Math.floor((answers.playerCount * (answers.playerCount - 1)) / 2)}) match explosion.`,
      patch: {
        entryStage: 'SWISS_TO_TOPCUT',
        swissRounds: defaultSwissRoundsForPlayerCount(answers.playerCount),
        topCutSize: defaultTopCutForPlayerCount(answers.playerCount),
        topCutFormat: 'SPLIT_START_DE',
      },
      changedField: 'entryStage',
    });
  }

  if (answers.stadiumCount < 16) {
    const addCount = answers.stadiumCount <= 4 ? 2 : Math.min(4, 16 - answers.stadiumCount);
    const nextStadiums = Math.min(16, answers.stadiumCount + addCount);
    candidates.push({
      id: `add-stadiums-to-${nextStadiums}`,
      title: `Add ${nextStadiums - answers.stadiumCount} Stadiums (S=${answers.stadiumCount} -> S=${nextStadiums})`,
      description: `Increases parallel match throughput from ${answers.stadiumCount} to ${nextStadiums} stations.`,
      patch: { stadiumCount: nextStadiums },
      changedField: 'stadiumCount',
    });
  }

  if (
    (answers.entryStage === 'SWISS_TO_TOPCUT' ||
      answers.entryStage === 'TIMED_RANKED_TO_TOPCUT') &&
    answers.topCutSize === 8 &&
    answers.topCutFormat !== 'AFL_FINAL_EIGHT'
  ) {
    candidates.push({
      id: 'switch-top8-to-afl',
      title: 'Switch Top 8 to AFL Final Eight (4U+4L)',
      description: 'Fixed 9 matches across 4 waves with Round-1 Upper Shield and zero Grand Finals reset overtime.',
      patch: {
        topCutFormat: 'AFL_FINAL_EIGHT',
        grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
      },
      changedField: 'topCutFormat',
    });
  }

  if (
    (answers.topCutFormat === 'SPLIT_START_DE' || answers.topCutFormat === 'DOUBLE_ELIM') &&
    answers.grandFinalsPolicy === 'BRACKET_RESET'
  ) {
    candidates.push({
      id: 'remove-gf-reset',
      title: 'Use Single-Set Advantage Grand Finals (No Reset)',
      description: 'Awards Upper Champion +1 point or deck-order priority instead of a conditional reset set.',
      patch: { grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE' },
      changedField: 'grandFinalsPolicy',
    });
  }

  if (answers.matchFormat === '3ON3_4_7' && answers.topCutSize > 0) {
    candidates.push({
      id: 'switch-topcut-to-4pt',
      title: 'Use 4-Point Matches All-Through (3on3 4pt)',
      description: 'Cuts Top Cut match duration from 8–10m down to 4.5–6.0m per match.',
      patch: { matchFormat: '3ON3_4_4' },
      changedField: 'matchFormat',
    });
  }

  if (
    answers.entryStage === 'SWISS_TO_TOPCUT' &&
    base.breakdown.prelim.maxMinutes > 120
  ) {
    const timedWindow = answers.venueTimeCapMinutes
      ? Math.max(45, Math.min(75, Math.floor((answers.venueTimeCapMinutes - 60) / 15) * 15))
      : 60;
    candidates.push({
      id: `switch-to-timed-${timedWindow}m`,
      title: `Switch Prelim to ${timedWindow}-Minute Timed Ranked`,
      description: `Hard-caps prelim duration at ${timedWindow} minutes with >= 4 matches to qualify.`,
      patch: {
        entryStage: 'TIMED_RANKED_TO_TOPCUT',
        timedMinutes: timedWindow,
        minMatchesToQualify: 4,
      },
      changedField: 'entryStage',
    });
  }

  const mitigations: MakespanMitigation[] = [];
  for (const c of candidates) {
    const { answers: patched } = normalizeParsedWizardAnswers(
      { ...answers, ...c.patch },
      c.changedField,
    );
    const est = computeRawMakespan(patched);
    const minSaved = Math.round(base.exactMinMinutes - est.exactMinMinutes);
    const maxSaved = Math.round(base.exactMaxMinutes - est.exactMaxMinutes);
    if (maxSaved > 0) {
      mitigations.push({
        id: c.id,
        title: c.title,
        description: c.description,
        estimatedMinSaved: Math.max(0, minSaved),
        estimatedMaxSaved: maxSaved,
        patch: c.patch,
      });
    }
  }

  mitigations.sort((a, b) => b.estimatedMaxSaved - a.estimatedMaxSaved);
  return mitigations;
}

/**
 * Estimates realistic wall-clock makespan (min–max minutes) combining parallel-machine
 * round-barrier waves for prelims and exact bracket.ts DAG critical-path waves for Top Cut.
 */
export function estimateTournamentMakespan(
  rawAnswers: WizardAnswersInput,
): MakespanEstimate {
  const { answers } = normalizeWizardAnswers(rawAnswers);
  const raw = computeRawMakespan(answers);
  const mitigations = buildMitigations(answers, raw);

  return {
    minMinutes: raw.minMinutes,
    maxMinutes: raw.maxMinutes,
    exactMinMinutes: raw.exactMinMinutes,
    exactMaxMinutes: raw.exactMaxMinutes,
    stadiumCount: answers.stadiumCount,
    venueTimeCapMinutes: answers.venueTimeCapMinutes ?? null,
    overtimeSeverity: raw.overtimeSeverity,
    breakdown: raw.breakdown,
    warnings: raw.warnings,
    mitigations,
  };
}

// ---------------------------------------------------------------------------
// Algorithm Recommendation Engine & Side-by-Side Diff Card
// ---------------------------------------------------------------------------

function describeDiffField(field: keyof WizardAnswers): string {
  const labels: Partial<Record<keyof WizardAnswers, string>> = {
    entryStage: 'Entry Stage',
    topCutSize: 'Top Cut Size (K)',
    topCutFormat: 'Elimination Format',
    grandFinalsPolicy: 'Grand Finals Policy',
    swissRounds: 'Swiss Rounds',
    timedMinutes: 'Timed Window (min)',
    minMatchesToQualify: 'Min Matches to Qualify',
    matchFormat: 'Match Format',
    seedingMode: 'Seeding Mode',
    allowPhase2Resubmit: 'Phase-2 Deck Unlock',
  };
  return labels[field] ?? String(field);
}

export function buildWizardRecommendation(
  rawAnswers: WizardAnswersInput,
  changedField?: keyof WizardAnswers,
): WizardRecommendationResult {
  const { answers: manual, adjustments, autoSyncedNote } = normalizeWizardAnswers(
    rawAnswers,
    changedField,
  );
  const activeSteps = getWizardActiveSteps(manual);
  const manualTopCutConfig = wizardAnswersToTopCutConfig(manual);
  const manualMakespan = estimateTournamentMakespan(manual);

  const manualAdvisorReport =
    manual.entryStage === 'SWISS_TO_TOPCUT' && manualTopCutConfig
      ? adviseTournamentFormat({
          playerCount: manual.playerCount,
          swissRounds: manual.swissRounds,
          topCutConfig: manualTopCutConfig,
        })
      : null;

  let recommended: WizardAnswers = { ...manual };
  let rationale = '';
  let directElimByeWarning: DirectElimByeWarning | null = null;

  if (manual.entryStage === 'ROUND_ROBIN') {
    const rrSummary = computeRoundRobinSummary(manual.playerCount);
    if (manual.playerCount > 16) {
      const swissR = defaultSwissRoundsForPlayerCount(manual.playerCount);
      const cutK = defaultTopCutForPlayerCount(manual.playerCount);
      recommended = normalizeWizardAnswers({
        ...manual,
        entryStage: 'SWISS_TO_TOPCUT',
        swissRounds: swissR,
        topCutSize: cutK,
        topCutFormat: 'SPLIT_START_DE',
        grandFinalsPolicy: 'BRACKET_RESET',
        allowPhase2Resubmit: true,
      }).answers;
      rationale = `Round Robin with N=${manual.playerCount} requires ${rrSummary.totalMatches} matches across ${rrSummary.rounds} rounds; recommend ${swissR}R Swiss -> Split-Start DE Top ${cutK}.`;
    } else {
      rationale = `Round Robin (${rrSummary.rounds} rounds, ${rrSummary.totalMatches} total matches, ${rrSummary.matchesPerRound} simultaneous/round${rrSummary.hasRotatingBye ? ', 1 rotating Bye/round' : ''}) is ${rrSummary.recommendedForStoreTournament ? 'ideal for compact 3–8 player store tournaments' : 'supported for N=' + manual.playerCount}.`;
    }
  } else if (manual.entryStage === 'DIRECT_ELIM') {
    const recSeeding = manual.seedingMode === 'RANDOM' ? 'GLICKO2' : manual.seedingMode;
    const bracketSize = nextPowerOfTwo(manual.playerCount);
    const r1Byes = bracketSize - manual.playerCount;
    const r1RealMatches = manual.playerCount - bracketSize / 2;

    if (r1Byes > 0) {
      const targetCut = defaultTopCutForPlayerCount(manual.playerCount);
      const targetRounds = defaultSwissRoundsForPlayerCount(manual.playerCount);
      const rerouteOptions: DirectElimByeWarning['rerouteOptions'] = [];

      if (manual.playerCount <= 8) {
        const rr = computeRoundRobinSummary(manual.playerCount);
        rerouteOptions.push({
          entryStage: 'ROUND_ROBIN',
          label: `改為單循環賽 (${rr.rounds} 輪 / ${rr.totalMatches} 場)`,
          patch: {
            entryStage: 'ROUND_ROBIN',
            topCutSize: 0,
            topCutFormat: 'NONE',
            allowPhase2Resubmit: false,
          },
        });
      }

      if (manual.playerCount >= 6) {
        rerouteOptions.push({
          entryStage: 'SWISS_TO_TOPCUT',
          label: `改為 ${targetRounds} 輪瑞士輪 → Top ${targetCut}`,
          patch: {
            entryStage: 'SWISS_TO_TOPCUT',
            swissRounds: targetRounds,
            topCutSize: targetCut,
            topCutFormat: 'SPLIT_START_DE',
            grandFinalsPolicy: 'BRACKET_RESET',
            allowPhase2Resubmit: true,
          },
        });
        if (manual.playerCount >= 32 && manual.playerCount <= 35) {
          rerouteOptions.push({
            entryStage: 'SWISS_TO_TOPCUT',
            label: `改為 5 輪瑞士輪 → 旗艦 Top 16 (8U+8L)`,
            patch: {
              entryStage: 'SWISS_TO_TOPCUT',
              swissRounds: 5,
              topCutSize: 16,
              topCutFormat: 'SPLIT_START_DE',
              grandFinalsPolicy: 'BRACKET_RESET',
              allowPhase2Resubmit: true,
            },
          });
        }
        rerouteOptions.push({
          entryStage: 'TIMED_RANKED_TO_TOPCUT',
          label: `改為限時排位賽 → Top ${targetCut}`,
          patch: {
            entryStage: 'TIMED_RANKED_TO_TOPCUT',
            timedMinutes: 60,
            minMatchesToQualify: 5,
            topCutSize: targetCut,
            topCutFormat: 'SINGLE_ELIM',
            includeThirdPlace: true,
            allowPhase2Resubmit: true,
          },
        });
      }

      directElimByeWarning = {
        playerCount: manual.playerCount,
        bracketSize,
        r1Byes,
        r1RealMatches,
        message: `N=${manual.playerCount} 非 2 的次方（${bracketSize} 籤表將產生 ${r1Byes} 個首輪輪空、僅 ${r1RealMatches} 場真實首輪），且約 50% 選手首輪落敗即淘汰；建議改採瑞士輪或限時排位賽取 Top ${targetCut}。`,
        rerouteOptions,
      };

      if (manual.playerCount >= 6) {
        recommended = normalizeWizardAnswers({
          ...manual,
          entryStage: 'SWISS_TO_TOPCUT',
          swissRounds: targetRounds,
          topCutSize: targetCut,
          topCutFormat: 'SPLIT_START_DE',
          grandFinalsPolicy: 'BRACKET_RESET',
          allowPhase2Resubmit: true,
        }).answers;
        rationale = `N=${manual.playerCount} Direct Elimination creates ${r1Byes} R1 byes (${r1RealMatches} real R1 matches) and 50% one-and-done risk; recommend ${targetRounds}R Swiss -> Split-Start DE Top ${targetCut}.`;
      } else {
        recommended = normalizeWizardAnswers({
          ...manual,
          entryStage: 'ROUND_ROBIN',
          topCutSize: 0,
          topCutFormat: 'NONE',
          allowPhase2Resubmit: false,
        }).answers;
        rationale = `N=${manual.playerCount} Direct Elimination creates ${r1Byes} R1 byes (${r1RealMatches} real R1 match); recommend Round Robin so every player plays ${manual.playerCount - 1} full matches.`;
      }
    } else {
      // Exact Power-of-2 Direct Elimination (4 / 8 / 16 / 32 / 64 / 128) — ZERO R1 byes!
      recommended = normalizeWizardAnswers({
        ...manual,
        seedingMode: recSeeding,
        topCutFormat: manual.playerCount <= 16 ? manual.topCutFormat : 'SINGLE_ELIM',
      }).answers;
      rationale = `Clean power-of-2 Direct Elimination (N=${manual.playerCount}, 0 R1 byes) with ${recSeeding} seeding.`;
    }
  } else if (manual.entryStage === 'TIMED_RANKED_TO_TOPCUT') {
    const safeMinMatches = Math.max(4, manual.minMatchesToQualify);
    const legalCuts = getLegalTopCutOptions('TIMED_RANKED_TO_TOPCUT', manual.playerCount);
    const recCut = legalCuts.defaultCutSize;
    const recFormat: WizardTopCutFormat =
      manual.venueTimeCapMinutes && recCut === 8 ? 'AFL_FINAL_EIGHT' : 'SPLIT_START_DE';
    recommended = normalizeWizardAnswers({
      ...manual,
      minMatchesToQualify: safeMinMatches,
      topCutSize: recCut,
      topCutFormat: recFormat,
      grandFinalsPolicy:
        recFormat === 'AFL_FINAL_EIGHT' ? 'SINGLE_SET_ADVANTAGE' : 'BRACKET_RESET',
    }).answers;
    rationale = `Timed Ranked (${recommended.timedMinutes}m, min ${safeMinMatches} matches anti-camping guard) -> ${recFormat} Top ${recCut}.`;
  } else {
    // SWISS_TO_TOPCUT: evaluate exact combinatorial Power-of-2 advisor presets against makespan & venue cap!
    const advisorPresets = (manualAdvisorReport?.recommendations ?? []).filter((preset) => {
      const k =
        preset.topCut.format === 'AFL_FINAL_EIGHT'
          ? 8
          : preset.topCut.upperCount + preset.topCut.lowerCount;
      return (k & (k - 1)) === 0;
    });
    let bestCandidate: {
      answers: WizardAnswers;
      makespan: MakespanEstimate;
      score: number;
      rationale: string;
    } | null = null;

    for (let idx = 0; idx < advisorPresets.length; idx++) {
      const preset = advisorPresets[idx]!;
      const presetCut =
        preset.topCut.format === 'AFL_FINAL_EIGHT'
          ? 8
          : preset.topCut.upperCount + preset.topCut.lowerCount;

      const candidate = normalizeWizardAnswers({
        ...manual,
        includeAdvancedCuts: false,
        swissRounds: preset.swissRounds,
        topCutSize: presetCut,
        topCutFormat: preset.topCut.format,
        grandFinalsPolicy: preset.topCut.grandFinalsPolicy,
        advantageType: preset.topCut.advantageType,
      }).answers;

      const est = estimateTournamentMakespan(candidate);
      const zeroX1CutBonus = preset.oneLossOrBetterCutMax === 0 ? 100 : 0;
      const severityScore =
        est.overtimeSeverity === 'OK' ? 80 : est.overtimeSeverity === 'AMBER' ? 35 : 0;
      const orderBias = (advisorPresets.length - idx) * 5;
      const score = zeroX1CutBonus + severityScore + orderBias;

      if (!bestCandidate || score > bestCandidate.score) {
        bestCandidate = {
          answers: candidate,
          makespan: est,
          score,
          rationale: preset.rationale,
        };
      }
    }

    if (bestCandidate) {
      recommended = bestCandidate.answers;
      rationale = bestCandidate.rationale;
    } else {
      rationale = `Balanced ${manual.swissRounds}R Swiss -> ${manual.topCutFormat} Top ${manual.topCutSize}.`;
    }
  }

  const recommendedTopCutConfig = wizardAnswersToTopCutConfig(recommended);
  const recommendedMakespan = estimateTournamentMakespan(recommended);
  const recommendedAdvisorReport =
    recommended.entryStage === 'SWISS_TO_TOPCUT' && recommendedTopCutConfig
      ? adviseTournamentFormat({
          playerCount: recommended.playerCount,
          swissRounds: recommended.swissRounds,
          topCutConfig: recommendedTopCutConfig,
        })
      : null;

  const diffFields: Array<keyof WizardAnswers> = [
    'entryStage',
    'swissRounds',
    'timedMinutes',
    'minMatchesToQualify',
    'topCutSize',
    'topCutFormat',
    'grandFinalsPolicy',
    'matchFormat',
    'seedingMode',
    'allowPhase2Resubmit',
  ];

  const diffs: WizardConfigDiff[] = [];
  for (const field of diffFields) {
    if (manual[field] !== recommended[field]) {
      let reason = rationale;
      if (field === 'swissRounds' && manualAdvisorReport && recommendedAdvisorReport) {
        reason = `Changes <=1-loss bubble risk from ${manualAdvisorReport.cutAnalysis.oneLossOrBetterCutMin}–${manualAdvisorReport.cutAnalysis.oneLossOrBetterCutMax} cut (${manualAdvisorReport.cutAnalysis.bubbleRiskLevel}) to ${recommendedAdvisorReport.cutAnalysis.oneLossOrBetterCutMin}–${recommendedAdvisorReport.cutAnalysis.oneLossOrBetterCutMax} cut (${recommendedAdvisorReport.cutAnalysis.bubbleRiskLevel}).`;
      } else if (field === 'topCutFormat' || field === 'grandFinalsPolicy') {
        reason = `Adjusts makespan from ${manualMakespan.minMinutes}–${manualMakespan.maxMinutes}m (${manualMakespan.overtimeSeverity}) to ${recommendedMakespan.minMinutes}–${recommendedMakespan.maxMinutes}m (${recommendedMakespan.overtimeSeverity}).`;
      } else if (field === 'minMatchesToQualify') {
        reason = 'Prevents 1-0 / 2-0 camping in Timed Ranked prelims.';
      }
      diffs.push({
        field,
        label: describeDiffField(field),
        manualValue: manual[field],
        recommendedValue: recommended[field],
        reason,
      });
    }
  }

  const roundRobinSummary =
    manual.entryStage === 'ROUND_ROBIN' || manual.playerCount <= 16
      ? computeRoundRobinSummary(manual.playerCount)
      : null;
  const recommendedEntryStageOptions = getRecommendedEntryStageOptions(manual.playerCount);

  return {
    normalizedAnswers: manual,
    adjustments,
    autoSyncedNote: autoSyncedNote ?? null,
    directElimByeWarning,
    activeSteps,
    manualTopCutConfig,
    manualMakespan,
    manualAdvisorReport,
    recommendedAnswers: recommended,
    recommendedTopCutConfig,
    recommendedMakespan,
    recommendedAdvisorReport,
    roundRobinSummary,
    recommendedEntryStageOptions,
    diffs,
    matchesRecommendation: diffs.length === 0,
    rationale,
  };
}
