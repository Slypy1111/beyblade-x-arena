import { z } from 'zod';

export const JudgeRoleSchema = z.enum(['HEAD_JUDGE', 'ASSISTANT_JUDGE', 'WITNESS_REFEREE']);
export type JudgeRole = z.infer<typeof JudgeRoleSchema>;

export const JudgeAssignedTablesSchema = z.union([
  z.literal('ALL'),
  z.array(z.number().int().positive()),
]);
export type JudgeAssignedTables = z.infer<typeof JudgeAssignedTablesSchema>;

export const JudgeAssignmentSchema = z.object({
  judgeId: z.string().min(1),
  displayName: z.string().min(1),
  role: JudgeRoleSchema,
  assignedTables: JudgeAssignedTablesSchema,
  inviteCode: z.string().min(1).optional(),
  joinedAt: z.string().min(1),
  isAlsoPlayer: z.boolean().optional(),
  bladerId: z.string().min(1).nullable().optional(),
});
export type JudgeAssignment = z.infer<typeof JudgeAssignmentSchema>;

export const ScoreCorrectionStatusSchema = z.enum(['PENDING', 'APPROVED', 'REJECTED']);
export type ScoreCorrectionStatus = z.infer<typeof ScoreCorrectionStatusSchema>;

export const ScoreCorrectionRequestSchema = z.object({
  requestId: z.string().min(1),
  tournamentId: z.string().min(1),
  matchId: z.string().min(1),
  tableNumber: z.number().int().positive(),
  roundLabel: z.string().min(1),
  requestedByJudgeId: z.string().min(1),
  requestedByName: z.string().min(1),
  previousScoreP1: z.number().int().min(0),
  previousScoreP2: z.number().int().min(0),
  proposedScoreP1: z.number().int().min(0),
  proposedScoreP2: z.number().int().min(0),
  proposedWinnerId: z.string().min(1),
  reason: z.string().min(1),
  status: ScoreCorrectionStatusSchema,
  createdAt: z.string().min(1),
  reviewedByJudgeId: z.string().min(1).nullable().optional(),
  reviewedAt: z.string().min(1).nullable().optional(),
  reviewNote: z.string().nullable().optional(),
  originalScorerBladerId: z.string().min(1).nullable().optional(),
});
export type ScoreCorrectionRequest = z.infer<typeof ScoreCorrectionRequestSchema>;

export interface RoundAdvanceGuardMatchInput {
  matchId: string;
  tableNumber?: number;
  completed: boolean;
}

export interface RoundAdvanceGuardResult {
  allowed: boolean;
  pendingCount: number;
  pendingMatchIds: string[];
  pendingTables: number[];
  message: string;
}

/**
 * Checks whether a judge is authorized to score matches on a specific table number.
 * - HEAD_JUDGE always has authority over every valid table (>= 1).
 * - ASSISTANT_JUDGE and WITNESS_REFEREE have authority if assignedTables === 'ALL' or includes tableNumber.
 */
export function canJudgeScoreTable(assignment: JudgeAssignment, tableNumber: number): boolean {
  if (!Number.isInteger(tableNumber) || tableNumber < 1) {
    return false;
  }
  if (assignment.role === 'HEAD_JUDGE') {
    return true;
  }
  if (assignment.assignedTables === 'ALL') {
    return true;
  }
  return assignment.assignedTables.includes(tableNumber);
}

/**
 * Guards against advancing to the next tournament round while any match in the current
 * round remains incomplete, surfacing exact pending match IDs and sorted table numbers.
 */
export function evaluateRoundAdvanceGuard(
  matches: readonly RoundAdvanceGuardMatchInput[],
): RoundAdvanceGuardResult {
  const pending = matches.filter((m) => !m.completed);
  const pendingCount = pending.length;
  const pendingMatchIds = pending.map((m) => m.matchId);

  const tableSet = new Set<number>();
  for (const m of pending) {
    if (typeof m.tableNumber === 'number' && Number.isInteger(m.tableNumber) && m.tableNumber > 0) {
      tableSet.add(m.tableNumber);
    }
  }
  const pendingTables = [...tableSet].sort((a, b) => a - b);

  if (pendingCount === 0) {
    return {
      allowed: true,
      pendingCount: 0,
      pendingMatchIds: [],
      pendingTables: [],
      message: 'All matches in the current round are complete; safe to advance.',
    };
  }

  const detail =
    pendingTables.length > 0
      ? `Tables ${pendingTables.map((t) => `#${t}`).join(', ')}`
      : pendingMatchIds.join(', ');

  return {
    allowed: false,
    pendingCount,
    pendingMatchIds,
    pendingTables,
    message: `Cannot advance round: ${pendingCount} incomplete match${pendingCount === 1 ? '' : 'es'} remaining (${detail}).`,
  };
}

// ---------------------------------------------------------------------------
// Match Score Integrity Validator & Phase Target Resolution (v6 Hardening)
// ---------------------------------------------------------------------------

export const TournamentMatchPhaseSchema = z.enum([
  'SWISS',
  'TOPCUT',
  'TIMED_RANKED',
  'ROUND_ROBIN',
]);
export type TournamentMatchPhase = z.infer<typeof TournamentMatchPhaseSchema>;

export interface MatchScoreSubmissionInput {
  p1Id: string;
  p2Id: string;
  winnerId: string;
  p1Score: number;
  p2Score: number;
  targetScore?: number;
}

export type MatchScoreValidationErrorCode =
  | 'INVALID_SCORE_NUMBER'
  | 'TIE_NOT_ALLOWED'
  | 'INVALID_WINNER_ID'
  | 'WINNER_SCORE_MISMATCH'
  | 'TARGET_NOT_REACHED'
  | 'OVERKILL_EXCEEDED'
  | 'LOSER_EXCEEDED_TARGET';

export type MatchScoreValidationResult =
  | { ok: true; targetScore: number; maxLegalScore: number }
  | { ok: false; code: MatchScoreValidationErrorCode; message: string };

/**
 * Validates Beyblade X match score integrity against the match target score:
 * - Both scores must be non-negative integers.
 * - Ties are not allowed; `winnerId` must be `p1Id` or `p2Id` and hold the strictly higher score.
 * - Winner must reach `targetScore` (clamped `1..15`, default `4`).
 * - Loser must remain strictly below `targetScore` (match ends immediately upon reaching target).
 * - Winner cannot exceed `targetScore + 2` (max single-bout gain is +3 Xtreme Finish from `target - 1`).
 */
export function validateMatchScoreSubmission(
  input: MatchScoreSubmissionInput,
): MatchScoreValidationResult {
  const rawTarget = input.targetScore ?? 4;
  const targetScore = Number.isFinite(rawTarget)
    ? Math.max(1, Math.min(15, Math.floor(rawTarget)))
    : 4;
  const maxLegalScore = targetScore + 2;

  if (
    !Number.isInteger(input.p1Score) ||
    !Number.isInteger(input.p2Score) ||
    input.p1Score < 0 ||
    input.p2Score < 0
  ) {
    return {
      ok: false,
      code: 'INVALID_SCORE_NUMBER',
      message: 'Scores must be non-negative integers.',
    };
  }

  if (input.p1Score === input.p2Score) {
    return {
      ok: false,
      code: 'TIE_NOT_ALLOWED',
      message: `Tied score (${input.p1Score}:${input.p2Score}) is not allowed for a completed match.`,
    };
  }

  if (input.winnerId !== input.p1Id && input.winnerId !== input.p2Id) {
    return {
      ok: false,
      code: 'INVALID_WINNER_ID',
      message: `Winner "${input.winnerId}" is not a participant in this match.`,
    };
  }

  const winnerScore = input.winnerId === input.p1Id ? input.p1Score : input.p2Score;
  const loserScore = input.winnerId === input.p1Id ? input.p2Score : input.p1Score;

  if (winnerScore <= loserScore) {
    return {
      ok: false,
      code: 'WINNER_SCORE_MISMATCH',
      message: `Declared winner score (${winnerScore}) must be strictly greater than loser score (${loserScore}).`,
    };
  }

  if (winnerScore < targetScore) {
    return {
      ok: false,
      code: 'TARGET_NOT_REACHED',
      message: `Winner score (${winnerScore}) has not reached target score (${targetScore}).`,
    };
  }

  if (loserScore >= targetScore) {
    return {
      ok: false,
      code: 'LOSER_EXCEEDED_TARGET',
      message: `Loser score (${loserScore}) cannot reach or exceed target score (${targetScore}); match ends immediately at ${targetScore}.`,
    };
  }

  if (winnerScore > maxLegalScore) {
    return {
      ok: false,
      code: 'OVERKILL_EXCEEDED',
      message: `Winner score (${winnerScore}) exceeds maximum legal Beyblade X overkill score (${maxLegalScore} for target ${targetScore}).`,
    };
  }

  return { ok: true, targetScore, maxLegalScore };
}

/**
 * Resolves the target match score for a tournament phase given the match format.
 * Returns `7` for `3ON3_4_7` Top Cut matches, otherwise `fallbackTarget ?? 4`.
 */
export function resolvePhaseTargetScore(
  matchFormat: string | undefined,
  phase: TournamentMatchPhase,
  fallbackTarget?: number,
): number {
  if (matchFormat === '3ON3_4_7' && phase === 'TOPCUT') {
    return 7;
  }
  const raw = fallbackTarget ?? 4;
  return Number.isFinite(raw) ? Math.max(1, Math.min(15, Math.floor(raw))) : 4;
}
