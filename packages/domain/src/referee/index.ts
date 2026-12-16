import { z } from 'zod';

// ---------------------------------------------------------------------------
// Norm-Based, Activity-Gated Referee Credentialing & Non-Custodial Rate Card
// ---------------------------------------------------------------------------

export const RefereeCertLevelSchema = z.enum([
  'APPLICANT',
  'L1_TABLE',
  'L2_HEAD',
  'L3_WITNESS',
]);
export type RefereeCertLevel = z.infer<typeof RefereeCertLevelSchema>;

export const RefereeBillingUnitSchema = z.enum(['HOURLY', 'PER_EVENT', 'NEGOTIABLE']);
export type RefereeBillingUnit = z.infer<typeof RefereeBillingUnitSchema>;

export const RefereeRateCardSchema = z.object({
  billingUnit: RefereeBillingUnitSchema,
  amountHkd: z.number().int().min(0).max(5000).nullable(),
  travelNote: z.string().max(160).optional(),
  availableForWitness: z.boolean(),
  settlementMode: z
    .literal('OFFLINE_DIRECT_NON_CUSTODIAL')
    .default('OFFLINE_DIRECT_NON_CUSTODIAL'),
});
export type RefereeRateCard = z.infer<typeof RefereeRateCardSchema>;

export const RefereeActivityStatsSchema = z.object({
  officiatedMatches: z.number().int().min(0),
  officiatedTournaments: z.number().int().min(0),
  headJudgeEvents: z.number().int().min(0),
  disputedMatches: z.number().int().min(0),
  quizScorePct: z.number().min(0).max(100),
  lastOfficiatedAtIso: z.string().min(1).nullable(),
});
export type RefereeActivityStats = z.infer<typeof RefereeActivityStatsSchema>;

// ---------------------------------------------------------------------------
// Official Beyblade X Competitive Rules Quiz (HK Traditional Chinese)
// ---------------------------------------------------------------------------

export type RefereeQuizTopic =
  | 'FINISH_POINTS'
  | 'DECK_3ON3_RULES'
  | 'OVERKILL_LEGALITY'
  | 'RELAUNCH_SELF_KO'
  | 'COI_RECUSAL';

export interface RefereeQuizQuestion {
  readonly id: string;
  readonly topic: RefereeQuizTopic;
  readonly promptZh: string;
  readonly optionsZh: readonly [string, string, string, string];
  readonly correctIndex: 0 | 1 | 2 | 3;
  readonly explanationZh: string;
}

export const REFEREE_QUIZ_PASS_THRESHOLD_PCT = 80;

export const OFFICIAL_REFEREE_QUIZ: readonly RefereeQuizQuestion[] = [
  {
    id: 'bx-ref-q1-points',
    topic: 'FINISH_POINTS',
    promptZh:
      '喺正式 Beyblade X 比賽中，Spin Finish（耐力勝）、Over Finish（擊飛）、Burst Finish（爆裂）同 Xtreme Finish（極限擊飛）分別得幾多分？',
    optionsZh: [
      'Spin 1 分、Over 2 分、Burst 2 分、Xtreme 3 分',
      'Spin 1 分、Over 1 分、Burst 2 分、Xtreme 3 分',
      'Spin 1 分、Over 2 分、Burst 3 分、Xtreme 3 分',
      'Spin 1 分、Over 2 分、Burst 2 分、Xtreme 4 分',
    ],
    correctIndex: 0,
    explanationZh:
      'Beyblade X 官方計分為：Spin Finish 1 分、Over Finish 2 分、Burst Finish 2 分、Xtreme Finish 3 分。',
  },
  {
    id: 'bx-ref-q2-3on3',
    topic: 'DECK_3ON3_RULES',
    promptZh: '關於官方 3on3 對戰牌組（Deck）零件重複同出場次序，邊一項講法正確？',
    optionsZh: [
      '三隻陀螺可以重複使用同款 Bit，只要 Blade 唔同就合規',
      '三隻陀螺唔可以重複任何同款零件（Blade 模具 / Ratchet / Bit），且須按 1→2→3 次序出戰，打完一輪後先可重新排序',
      '每局開打前雙方都可以自由臨場揀選三隻之中任何一隻出戰',
      '只要總重量唔超標，三隻陀螺可以完全用同一套配置',
    ],
    correctIndex: 1,
    explanationZh:
      '3on3 牌組要求 3 隻陀螺之間零重複零件（同模具 Blade、同規格 Ratchet、同款 Bit 均不可重複），並須固定 1st/2nd/3rd 順序出戰，完成三局仍未分勝負才重新排列次序。',
  },
  {
    id: 'bx-ref-q3-overkill',
    topic: 'OVERKILL_LEGALITY',
    promptZh:
      '喺「先取 4 分勝（4分制）」賽事中，選手 A 領先 3:2 時以 Xtreme Finish（+3 分）擊敗對手，裁判應點樣記錄最終比分？',
    optionsZh: [
      '必須截斷為 4:2，唔可以記超過 4 分',
      '合法溢出（Overkill），最終比分記為 6:2，喺 4 分制中勝方 4 至 6 分均屬合規',
      '該局無效並要求雙方重賽',
      '必須先扣減 1 分再記為 5:2',
    ],
    correctIndex: 1,
    explanationZh:
      'Beyblade X 允許合法 Overkill 記分：3 分狀態下取得 +3 分 Xtreme Finish 應如實記錄 6:2（4 分制下勝方合法區間為 4–6 分，負方為 0–3 分），用以準確計算淨勝分。',
  },
  {
    id: 'bx-ref-q4-self-ko',
    topic: 'RELAUNCH_SELF_KO',
    promptZh:
      '開局雙方正常發射後，選手 B 嘅陀螺未曾同對手碰撞就自行衝入 Over Zone（自爆跌袋），裁判應點樣判決？',
    optionsZh: [
      '因為未有碰撞，必須判重賽（Relaunch）且雙方唔得分',
      '只判對手得 1 分 Spin Finish',
      '仍判對手獲得 Over Finish（+2 分）；只有無法判定先後嘅同時完結或發射犯規重賽情況先會 Relaunch',
      '直接判選手 B 成場賽事棄權落敗',
    ],
    correctIndex: 2,
    explanationZh:
      '正常發射後自行跌入 Over Zone / Xtreme Zone（Self-KO）仍計對手獲得對應嘅 Over（+2）或 Xtreme（+3）分數；只有同時完結無法分先後等情況才判 Relaunch。',
  },
  {
    id: 'bx-ref-q5-coi',
    topic: 'COI_RECUSAL',
    promptZh:
      '你係 L3 認證見證裁判，獲邀為一場計分賽事或 1v1 見證挑戰執法，但其中一位參賽者係你本人，或者賽事主辦球會／挑戰者同你屬於同一個主屬球會（Primary Club）。你應該點做？',
    optionsZh: [
      '只要對手口頭同意，就可以照常執法並記分',
      '可以執法但必須將分數減半計算',
      '必須即時利益衝突迴避（COI Recusal），不得擔任該場裁判或見證人，須交由無利益衝突嘅獨立裁判處理',
      '只係球會賽事唔可以，私人 1v1 挑戰就可以幫自己球會隊友做見證',
    ],
    correctIndex: 2,
    explanationZh:
      '嚴格利益衝突迴避（COI Recusal）屬硬性規則：裁判不得為自己出戰嘅對局計分，亦不得為自己主辦或所屬 Primary Club 相關嘅賽事／挑戰擔任獨立見證裁判。',
  },
];

export interface RefereeQuizGradeResult {
  scorePct: number;
  correctCount: number;
  totalQuestions: number;
  passed: boolean;
}

/**
 * Grades answers against `OFFICIAL_REFEREE_QUIZ`. Pass threshold is >= 80% (4/5).
 */
export function gradeRefereeQuiz(answers: readonly number[]): RefereeQuizGradeResult {
  const totalQuestions = OFFICIAL_REFEREE_QUIZ.length;
  let correctCount = 0;

  for (let i = 0; i < totalQuestions; i++) {
    const question = OFFICIAL_REFEREE_QUIZ[i]!;
    if (answers[i] === question.correctIndex) {
      correctCount += 1;
    }
  }

  const scorePct = totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;
  return {
    scorePct,
    correctCount,
    totalQuestions,
    passed: scorePct >= REFEREE_QUIZ_PASS_THRESHOLD_PCT,
  };
}

// ---------------------------------------------------------------------------
// Server-Derived Referee Certification Tier Engine
// ---------------------------------------------------------------------------

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const ROLLING_ACTIVE_WINDOW_MS = 365 * MS_PER_DAY;

export interface RefereeNextLevelProgress {
  nextLevel: RefereeCertLevel | null;
  unmetRequirements: string[];
}

export interface RefereeCertEvaluation {
  level: RefereeCertLevel;
  disputeRate: number;
  isActiveWithin12Months: boolean;
  nextLevelProgress: RefereeNextLevelProgress;
}

function isWithinRolling12Months(lastOfficiatedAtIso: string | null, nowIso?: string): boolean {
  if (!lastOfficiatedAtIso) {
    return false;
  }
  const nowMs = nowIso !== undefined ? Date.parse(nowIso) : Date.now();
  const lastMs = Date.parse(lastOfficiatedAtIso);
  if (Number.isNaN(nowMs) || Number.isNaN(lastMs)) {
    return false;
  }
  const elapsedMs = nowMs - lastMs;
  // Reject timestamps older than 365 days; allow up to 1 day clock-skew tolerance in the future.
  return elapsedMs <= ROLLING_ACTIVE_WINDOW_MS && elapsedMs >= -MS_PER_DAY;
}

/**
 * Computes a referee's server-derived certification level from verified officiating activity,
 * dispute rate, official quiz score, and rolling 12-month activity renewal.
 */
export function computeRefereeCertLevel(
  stats: RefereeActivityStats,
  nowIso?: string,
): RefereeCertEvaluation {
  const disputeRate =
    stats.officiatedMatches > 0 ? stats.disputedMatches / stats.officiatedMatches : 0;
  const isActiveWithin12Months = isWithinRolling12Months(stats.lastOfficiatedAtIso, nowIso);

  const qualifiesL3 =
    stats.quizScorePct >= 80 &&
    stats.officiatedMatches >= 30 &&
    stats.officiatedTournaments >= 5 &&
    stats.headJudgeEvents >= 2 &&
    disputeRate <= 0.05 &&
    isActiveWithin12Months;

  const qualifiesL2 =
    stats.quizScorePct >= 80 &&
    stats.officiatedMatches >= 12 &&
    stats.officiatedTournaments >= 2 &&
    disputeRate <= 0.08 &&
    isActiveWithin12Months;

  const qualifiesL1 =
    stats.quizScorePct >= 80 || (stats.officiatedMatches >= 3 && disputeRate <= 0.1);

  let level: RefereeCertLevel;
  if (qualifiesL3) {
    level = 'L3_WITNESS';
  } else if (qualifiesL2) {
    level = 'L2_HEAD';
  } else if (qualifiesL1) {
    level = 'L1_TABLE';
  } else {
    level = 'APPLICANT';
  }

  let nextLevelProgress: RefereeNextLevelProgress;
  if (level === 'L3_WITNESS') {
    nextLevelProgress = {
      nextLevel: null,
      unmetRequirements: [],
    };
  } else if (level === 'L2_HEAD') {
    const unmet: string[] = [];
    if (stats.quizScorePct < 80) {
      unmet.push(`Pass official referee quiz (>= 80%, current ${stats.quizScorePct}%)`);
    }
    if (stats.officiatedMatches < 30) {
      unmet.push(`Officiate at least 30 verified matches (${stats.officiatedMatches}/30)`);
    }
    if (stats.officiatedTournaments < 5) {
      unmet.push(`Officiate at least 5 tournaments (${stats.officiatedTournaments}/5)`);
    }
    if (stats.headJudgeEvents < 2) {
      unmet.push(`Serve as Head Judge in at least 2 events (${stats.headJudgeEvents}/2)`);
    }
    if (disputeRate > 0.05) {
      unmet.push(`Keep dispute rate <= 5.0% (current ${(disputeRate * 100).toFixed(1)}%)`);
    }
    if (!isActiveWithin12Months) {
      unmet.push('Officiate at least 1 match within the last 12 months');
    }
    nextLevelProgress = {
      nextLevel: 'L3_WITNESS',
      unmetRequirements: unmet,
    };
  } else if (level === 'L1_TABLE') {
    const unmet: string[] = [];
    if (stats.quizScorePct < 80) {
      unmet.push(`Pass official referee quiz (>= 80%, current ${stats.quizScorePct}%)`);
    }
    if (stats.officiatedMatches < 12) {
      unmet.push(`Officiate at least 12 verified matches (${stats.officiatedMatches}/12)`);
    }
    if (stats.officiatedTournaments < 2) {
      unmet.push(`Officiate at least 2 tournaments (${stats.officiatedTournaments}/2)`);
    }
    if (disputeRate > 0.08) {
      unmet.push(`Keep dispute rate <= 8.0% (current ${(disputeRate * 100).toFixed(1)}%)`);
    }
    if (!isActiveWithin12Months) {
      unmet.push('Officiate at least 1 match within the last 12 months');
    }
    nextLevelProgress = {
      nextLevel: 'L2_HEAD',
      unmetRequirements: unmet,
    };
  } else {
    const unmet: string[] = [];
    if (stats.quizScorePct < 80) {
      unmet.push(
        `Pass official referee quiz (>= 80%, current ${stats.quizScorePct}%) OR officiate >= 3 matches with dispute rate <= 10.0%`,
      );
    }
    if (stats.officiatedMatches < 3) {
      unmet.push(`Officiate at least 3 matches (${stats.officiatedMatches}/3)`);
    }
    if (disputeRate > 0.1) {
      unmet.push(`Keep dispute rate <= 10.0% (current ${(disputeRate * 100).toFixed(1)}%)`);
    }
    nextLevelProgress = {
      nextLevel: 'L1_TABLE',
      unmetRequirements: unmet,
    };
  }

  return {
    level,
    disputeRate,
    isActiveWithin12Months,
    nextLevelProgress,
  };
}

// ---------------------------------------------------------------------------
// Hard Conflict-of-Interest (COI) Recusal Guardrails
// ---------------------------------------------------------------------------

export interface RefereeSelfMatchConflictInput {
  judgeBladerId: string | null | undefined;
  p1BladerId: string | null | undefined;
  p2BladerId: string | null | undefined;
}

export type RefereeSelfMatchConflictResult =
  | { ok: true }
  | {
      ok: false;
      code: 'REFEREE_CONFLICT_SELF_MATCH';
      message: string;
    };

/**
 * Blocks a judge/referee from scoring any match in which they are one of the active players.
 */
export function checkRefereeSelfMatchConflict(
  input: RefereeSelfMatchConflictInput,
): RefereeSelfMatchConflictResult {
  const judgeId = input.judgeBladerId?.trim() ?? '';
  if (judgeId.length === 0) {
    return { ok: true };
  }

  const p1Id = input.p1BladerId?.trim() ?? '';
  const p2Id = input.p2BladerId?.trim() ?? '';

  if (judgeId === p1Id || judgeId === p2Id) {
    return {
      ok: false,
      code: 'REFEREE_CONFLICT_SELF_MATCH',
      message: `Referee "${judgeId}" cannot officiate or score their own match.`,
    };
  }

  return { ok: true };
}

export interface WitnessBookingConflictInput {
  refereeBladerId: string;
  refereePrimaryClubId?: string | null;
  organizerBladerId?: string | null;
  playerBladerIds?: readonly (string | null | undefined)[];
  tournamentClubId?: string | null;
  challengerClubIds?: readonly (string | null | undefined)[];
}

export type WitnessBookingConflictReason =
  | 'REFEREE_IS_ORGANIZER'
  | 'REFEREE_IS_PLAYER'
  | 'SAME_CLUB_AS_TOURNAMENT'
  | 'SAME_CLUB_AS_CHALLENGER';

export type WitnessBookingConflictResult =
  | { ok: true }
  | {
      ok: false;
      code: 'WITNESS_COI_VIOLATION';
      reason: WitnessBookingConflictReason;
      message: string;
    };

/**
 * Enforces hard Conflict-of-Interest recusal for Witness Referee bookings:
 * rejects if the referee is the organizer, is one of the players, or shares a non-null
 * Primary Club with the host tournament club or any challenger.
 */
export function checkWitnessBookingConflict(
  input: WitnessBookingConflictInput,
): WitnessBookingConflictResult {
  const refId = input.refereeBladerId.trim();
  const organizerId = input.organizerBladerId?.trim() ?? '';
  const refClubId = input.refereePrimaryClubId?.trim() ?? '';
  const tournamentClubId = input.tournamentClubId?.trim() ?? '';

  if (refId.length > 0 && organizerId.length > 0 && refId === organizerId) {
    return {
      ok: false,
      code: 'WITNESS_COI_VIOLATION',
      reason: 'REFEREE_IS_ORGANIZER',
      message: `Referee "${refId}" cannot act as an independent Witness Referee for an event they organize.`,
    };
  }

  if (
    refId.length > 0 &&
    input.playerBladerIds?.some((pid) => (pid?.trim() ?? '') === refId)
  ) {
    return {
      ok: false,
      code: 'WITNESS_COI_VIOLATION',
      reason: 'REFEREE_IS_PLAYER',
      message: `Referee "${refId}" cannot witness a match or tournament in which they compete.`,
    };
  }

  if (refClubId.length > 0 && tournamentClubId.length > 0 && refClubId === tournamentClubId) {
    return {
      ok: false,
      code: 'WITNESS_COI_VIOLATION',
      reason: 'SAME_CLUB_AS_TOURNAMENT',
      message: `Referee belongs to the same Primary Club ("${refClubId}") as the host tournament.`,
    };
  }

  if (
    refClubId.length > 0 &&
    input.challengerClubIds?.some((cid) => (cid?.trim() ?? '') === refClubId)
  ) {
    return {
      ok: false,
      code: 'WITNESS_COI_VIOLATION',
      reason: 'SAME_CLUB_AS_CHALLENGER',
      message: `Referee belongs to the same Primary Club ("${refClubId}") as one of the challengers.`,
    };
  }

  return { ok: true };
}
