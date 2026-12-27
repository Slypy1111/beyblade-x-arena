import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import Fastify, { type FastifyInstance } from 'fastify';
import { z } from 'zod';
import {
  AdvantageTypeSchema,
  BeyTypeSchema,
  BracketFormatSchema,
  ClubSocialChannelSchema,
  CommunityEventTierSchema,
  Deck3on3InputSchema,
  DeckVisibilityPolicySchema,
  FinishTypeSchema,
  GrandFinalsPolicySchema,
  HardwareSlotSchema,
  JudgeAssignedTablesSchema,
  LeaderboardVerificationLevelSchema,
  MatchSideSchema,
  PartCategorySchema,
  PartLineSchema,
  RatchetKindSchema,
  RefereeBillingUnitSchema,
  RefereeRateCardSchema,
  SpinDirectionSchema,
  TopCutConfigSchema,
  validateSafeHttpsUrl,
  WizardAnswersSchema,
  type SpinDirection,
  type WizardAnswers,
} from '@beyblade-x/domain';
import {
  ComplianceViolationError,
  type MatchCommandPayload,
  type SurfaceKind,
} from '@beyblade-x-arena/sync-protocol';
import {
  clearSessionCookies,
  isNativeOrMiniProgramSurface,
  readSessionCookie,
  setSessionCookie,
  toAuthUserDto,
  verifyAdminMaintenanceSignature,
  type OtpRuntimeOptions,
} from './auth.js';
import {
  normalizeOgLocale,
  renderJoinOgHtml,
  renderJoinOgPng,
  renderJoinOgSvg,
  renderTournamentOgHtml,
  renderTournamentOgPng,
  renderTournamentOgSvg,
  resolvePublicAppOrigin,
} from './og.js';
import { RealtimeHub } from './realtime.js';
import { JsonFileArenaRepository, MemoryArenaRepository } from './repository.js';
import { ArenaService, HttpServiceError } from './service.js';
import { SqliteArenaRepository } from './sqlite-repository.js';
import { createStaticSpaHandler, isSocialCrawlerUserAgent } from './static-spa.js';
import type { ArenaRepository } from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_SQLITE_PATH = path.resolve(__dirname, '../data/arena.sqlite');
const DEFAULT_JSON_STORE_PATH = path.resolve(__dirname, '../data/store.json');

const ALWAYS_ALLOWED_ORIGINS = new Set([
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'ionic://localhost',
  'bxarena://localhost',
  'beybladex://localhost',
  'https://bxarena.com',
  'https://www.bxarena.com',
]);

const DEV_LOCAL_ORIGIN_RE =
  /^(?:https?:\/\/(?:localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})(?::\d{1,5})?|capacitor:\/\/localhost|ionic:\/\/localhost|bxarena:\/\/localhost|beybladex:\/\/localhost)$/i;

function isAllowedCorsOrigin(origin?: string): boolean {
  if (!origin) return true;
  const normalized = origin.trim().replace(/\/+$/, '');
  const normalizedLower = normalized.toLowerCase();
  if (ALWAYS_ALLOWED_ORIGINS.has(normalizedLower)) {
    return true;
  }
  const allowlistRaw = [
    process.env.CORS_ALLOWED_ORIGINS ?? '',
    process.env.PUBLIC_APP_ORIGIN ?? '',
  ]
    .join(',')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, '').toLowerCase())
    .filter(Boolean);
  if (allowlistRaw.includes(normalizedLower)) {
    return true;
  }
  if (process.env.NODE_ENV !== 'production' && DEV_LOCAL_ORIGIN_RE.test(normalized)) {
    return true;
  }
  return false;
}

const SafeHttpsUrlSchema = z
  .string()
  .max(400)
  .superRefine((val, ctx) => {
    const check = validateSafeHttpsUrl(val);
    if (!check.ok) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: check.message,
      });
    }
  });

const ComboValidateBodySchema = z.object({
  partIds: z.array(z.string().min(1)).max(8),
  label: z.string().optional(),
});

const OrganizerApplyBodySchema = z.object({
  name: z.string().min(1).max(120),
  handle: z.string().min(1).max(60),
  city: z.string().min(1).max(80),
  countryCode: z.string().min(2).max(3),
  timezone: z.string().min(1).max(64),
  requestedTier: z
    .enum(['TIER_0_LINK_ONLY', 'TIER_1_VERIFIED_TO', 'TIER_2_OFFICIAL_SHOP'])
    .default('TIER_1_VERIFIED_TO'),
  venueAddress: z.string().max(240).optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  stadiumCount: z.number().int().min(1).max(32).optional(),
  languages: z.array(z.string().min(1)).optional(),
  hasBusinessDoc: z.boolean().optional(),
  hasWalkthroughVideo: z.boolean().optional(),
  verifiedCheckIns: z.number().int().min(0).optional(),
  eventName: z.string().max(140).optional(),
});

const AdviseTournamentBodySchema = z.object({
  playerCount: z.number().int().min(2).max(512),
  swissRounds: z.number().int().min(1).max(12),
  topCutConfig: TopCutConfigSchema,
});

const CreateTournamentBodySchema = z.object({
  name: z.string().min(1).max(160),
  city: z.string().min(1).max(80).default('Hong Kong'),
  countryCode: z.string().min(2).max(3).default('HK'),
  timezone: z.string().min(1).max(64).default('Asia/Hong_Kong'),
  venueAddress: z.string().max(240).optional(),
  lat: z.number().min(-90).max(90).default(22.3193),
  lng: z.number().min(-180).max(180).default(114.1694),
  stadiumCount: z.number().int().min(1).max(32).default(4),
  playerCount: z.number().int().min(3).max(256).optional(),
  seatCap: z.number().int().min(2).max(256).optional(),
  swissRounds: z.number().int().min(0).max(10).default(5),
  topCutFormat: BracketFormatSchema.optional(),
  topCutUpperCount: z.number().int().min(0).max(64).optional(),
  topCutLowerCount: z.number().int().min(0).max(64).optional(),
  topCutConfig: TopCutConfigSchema.partial().optional(),
  grandFinalsPolicy: GrandFinalsPolicySchema.optional(),
  advantageType: AdvantageTypeSchema.optional(),
  includeThirdPlace: z.boolean().optional(),
  deckVisibility: DeckVisibilityPolicySchema.default('CLOSED_SWISS_OPEN_TOPCUT'),
  playerNames: z.array(z.string()).optional(),
  organizerId: z.string().optional(),
  // v2 Wizard & Real Registration fields
  startMode: z.enum(['REGISTRATION_OPEN', 'IMMEDIATE_DEMO']).optional(),
  visibility: z.enum(['PUBLIC_GLOBE', 'PRIVATE_INVITE_ONLY']).optional(),
  checkInDeadline: z.string().max(80).nullable().optional(),
  onSiteFeeNote: z.string().max(160).nullable().optional(),
  startsAt: z.string().max(80).nullable().optional(),
  creationMode: z.enum(['CUSTOM', 'WIZARD']).optional(),
  registrationMode: z.enum(['ADVANCE_SIGNUP', 'ONSITE_WALKIN']).optional(),
  clubId: z.string().max(80).nullable().optional(),
  eventTier: CommunityEventTierSchema.nullable().optional(),
  storeId: z.string().max(80).nullable().optional(),
  entryStage: z
    .enum(['SWISS_TO_TOPCUT', 'TIMED_RANKED_TO_TOPCUT', 'DIRECT_ELIM', 'ROUND_ROBIN'])
    .optional(),
  matchFormat: z
    .enum(['3ON3_4_7', '3ON3_4_4', '1ON1_4', 'TEAM_2HP_RELAY'])
    .optional(),
  wizardConfig: z.record(z.unknown()).nullable().optional(),
  makespanEstimate: z.record(z.unknown()).nullable().optional(),
});

const UpdateDeckBodySchema = z.object({
  phase: z.enum(['PHASE_1', 'PHASE_2']),
  deck: Deck3on3InputSchema.optional(),
  slots: Deck3on3InputSchema.shape.slots.optional(),
});

const SwissRecordBodySchema = z.object({
  matchId: z.string().min(1),
  winnerId: z.string().min(1),
  p1Score: z.number().int().min(0).max(99),
  p2Score: z.number().int().min(0).max(99),
  judgeId: z.string().min(1).optional(),
  autoAdvance: z.boolean().optional(),
  bouts: z
    .array(
      z.object({
        winnerSide: MatchSideSchema,
        finishType: FinishTypeSchema,
        p1Slot: z.number().int().min(0).max(3),
        p2Slot: z.number().int().min(0).max(3),
      }),
    )
    .optional(),
});

const MatchCommandPayloadSchema: z.ZodType<MatchCommandPayload> = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('RECORD_BOUT'),
    boutIndex: z.number().int().min(1),
    winnerSide: MatchSideSchema,
    finishType: FinishTypeSchema,
    p1Slot: z.union([z.literal(0), z.literal(1), z.literal(2)]),
    p2Slot: z.union([z.literal(0), z.literal(1), z.literal(2)]),
    p1DeckSnapshotId: z.string().optional(),
    p2DeckSnapshotId: z.string().optional(),
  }),
  z.object({
    type: z.literal('PENALTY'),
    targetSide: MatchSideSchema,
    pointsAwardedToOpponent: z.literal(1),
    reason: z.string().min(1),
  }),
  z.object({
    type: z.literal('RELAUNCH'),
    reason: z.string().min(1),
  }),
  z.object({
    type: z.literal('UNDO_LAST'),
    targetCommandId: z.string().min(1),
  }),
  z.object({
    type: z.literal('CONFIRM_MATCH'),
    winnerSide: MatchSideSchema,
    finalScoreP1: z.number().int().min(0),
    finalScoreP2: z.number().int().min(0),
  }),
  z.object({
    type: z.literal('JUDGE_OVERRIDE'),
    resolvesConflictId: z.string().optional(),
    overrideScoreP1: z.number().int().min(0),
    overrideScoreP2: z.number().int().min(0),
    winnerSide: MatchSideSchema.optional(),
    reason: z.string().min(1),
  }),
]);

const OutboxCommandBodySchema = z.object({
  commandId: z.string().min(1),
  tournamentId: z.string().min(1).optional(),
  matchId: z.string().min(1),
  expectedVersion: z.number().int().min(0),
  actorId: z.string().min(1).default('judge-1'),
  actorRole: z
    .enum(['HEAD_JUDGE', 'TABLE_JUDGE', 'ORGANIZER', 'PLAYER', 'SYSTEM'])
    .default('TABLE_JUDGE'),
  payload: MatchCommandPayloadSchema,
  clientTs: z.number().int().optional(),
});

const ResolveConflictBodySchema = z.object({
  action: z.enum(['DISCARD', 'OVERRIDE']).default('DISCARD'),
  headJudgeId: z.string().min(1).optional(),
  overrideScoreP1: z.number().int().min(0).optional(),
  overrideScoreP2: z.number().int().min(0).optional(),
  winnerSide: MatchSideSchema.optional(),
  reason: z.string().optional(),
});

const CreateDiscussionBodySchema = z.object({
  targetType: z.enum(['PART', 'DECK', 'TOURNAMENT', 'MATCHUP']),
  targetId: z.string().min(1),
  targetLabel: z.string().optional(),
  authorId: z.string().optional(),
  authorName: z.string().min(1).max(80).optional(),
  body: z.string().min(1).max(2000),
  embeddedDeckSnapshotId: z.string().optional(),
  embeddedComboPartIds: z.array(z.string().min(1)).optional(),
});

const ReportDiscussionBodySchema = z.object({
  reporterUserId: z.string().min(1).optional(),
  reason: z
    .enum([
      'SPAM_OR_FAKE_EVENT',
      'HARASSMENT_OR_HATE',
      'INAPPROPRIATE_MEDIA',
      'FRAUD_OR_SCAM',
      'ILLEGAL_CONTENT',
    ])
    .optional(),
  details: z.string().max(1000).optional(),
  blockAuthor: z.boolean().optional(),
});

// --- v2 Request Schemas ---

const OtpRequestBodySchema = z.object({
  email: z.string().trim().email().max(160),
  returnTo: z.string().max(240).optional(),
});

const OtpVerifyBodySchema = z.object({
  email: z.string().trim().email().max(160),
  code: z.string().trim().regex(/^\d{6}$/, 'Verification code must be 6 digits'),
  displayName: z.string().min(1).max(60).optional(),
  handle: z.string().min(1).max(32).optional(),
  returnTo: z.string().max(240).optional(),
});

const PasswordLoginBodySchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(128),
  returnTo: z.string().max(240).optional(),
});

const PasswordSetBodySchema = z.object({
  newPassword: z.string().min(8).max(128),
  currentPassword: z.string().min(1).max(128).optional(),
});

const PasswordResetBodySchema = z.object({
  email: z.string().trim().email().max(160),
  code: z.string().trim().regex(/^\d{6}$/, 'Verification code must be 6 digits'),
  newPassword: z.string().min(8).max(128),
  displayName: z.string().min(1).max(60).optional(),
  returnTo: z.string().max(240).optional(),
});

const AdminCleanSlateBodySchema = z.object({
  confirm: z.string().min(1).max(64),
});

const UpdateProfileBodySchema = z.object({
  displayName: z.string().min(1).max(60).optional(),
  handle: z.string().min(1).max(32).optional(),
  homeDistrict: z.string().max(80).optional(),
  bio: z.string().max(400).optional(),
});

const SaveGarageBodySchema = z.object({
  name: z.string().min(1).max(100),
  notes: z.string().max(400).optional(),
  isPublic: z.boolean().optional(),
  deck: Deck3on3InputSchema.optional(),
  slots: Deck3on3InputSchema.shape.slots.optional(),
});

const JoinRegisterBodySchema = z.object({
  displayName: z.string().min(1).max(60).optional(),
  deck: Deck3on3InputSchema.optional(),
  slots: Deck3on3InputSchema.shape.slots.optional(),
  loadoutId: z.string().min(1).max(80).optional(),
  reserveSeatWithoutDeck: z.boolean().optional(),
});

const CheckInBodySchema = z.object({
  action: z
    .enum([
      'OPEN_CHECK_IN',
      'CHECK_IN_PLAYER',
      'UNCHECK_IN_PLAYER',
      'TOGGLE_CHECK_IN',
      'DROP_NO_SHOWS_AND_PROMOTE',
    ])
    .optional(),
  playerId: z.string().min(1).optional(),
  checkInTicketCode: z.string().min(1).optional(),
  bladerId: z.string().min(1).optional(),
  checkInDeadline: z.string().max(80).optional(),
  checkedIn: z.boolean().optional(),
  toggle: z.boolean().optional(),
});

const StartSwissBodySchema = z.object({
  requireCheckedIn: z.boolean().optional(),
  autoFillMissingDecksForDemo: z.boolean().optional(),
});

const WizardAdviseBodySchema = z
  .object({
    answers: WizardAnswersSchema.partial().optional(),
    changedField: z.string().optional(),
  })
  .passthrough();

const StoreApplyBodySchema = z.object({
  name: z.string().min(1).max(120),
  localeName: z.string().max(120).optional(),
  region: z.enum(['HK', 'TW', 'JP', 'TH', 'SG', 'KR', 'MY', 'UK', 'US', 'AU', 'CN']),
  countryCode: z.string().min(2).max(3).optional(),
  city: z.string().min(1).max(80),
  district: z.string().min(1).max(80),
  address: z.string().min(1).max(240),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  storeType: z.enum(['TOURNAMENT_SHOP', 'RETAIL_COUNTER', 'HOBBY_STORE']),
  stadiumCount: z.number().int().min(0).max(64).default(2),
  hours: z.string().min(1).max(120).default('Mon–Sun 12:00–21:00'),
  googleMapsUrl: SafeHttpsUrlSchema.optional(),
  amenities: z.array(z.string().min(1).max(60)).max(12).optional(),
});

const StoreVerifyStockBodySchema = z.object({
  hasBeybladeXStock: z.boolean().optional(),
  stadiumCount: z.number().int().min(0).max(64).optional(),
  isG3Venue: z.boolean().optional(),
  note: z.string().max(240).optional(),
});

const CreateSparringBodySchema = z.object({
  title: z.string().min(1).max(140),
  venueName: z.string().min(1).max(120),
  district: z.string().min(1).max(80),
  region: z.string().min(2).max(16).optional(),
  city: z.string().max(80).optional(),
  countryCode: z.string().min(2).max(3).optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  openTables: z.number().int().min(1).max(32).default(2),
  format: z.enum(['3on3', '1on1']).default('3on3'),
  skillNote: z.string().max(240).optional(),
  durationMinutes: z.number().int().min(30).max(480).optional(),
});

// --- v4 BeyMatch Pro Ops Request Schemas ---

const RoundRobinRecordBodySchema = z.object({
  matchId: z.string().min(1),
  winnerId: z.string().min(1),
  p1Score: z.number().int().min(0).max(99),
  p2Score: z.number().int().min(0).max(99),
  judgeId: z.string().min(1).optional(),
});

const MatchUndoBodySchema = z.object({
  matchId: z.string().min(1),
  judgeId: z.string().min(1).optional(),
});

const SwissAdvanceBodySchema = z.object({
  force: z.boolean().optional(),
});

const BulkPasteRosterBodySchema = z.object({
  rawText: z.string().min(1).max(20_000),
  autoCheckIn: z.boolean().optional(),
});

const WaitlistDrawBodySchema = z.object({
  count: z.number().int().min(1).max(256),
});

const DropPlayerBodySchema = z.object({
  reason: z.string().max(240).optional(),
  undo: z.boolean().optional(),
});

const InviteJudgeBodySchema = z.object({
  displayName: z.string().min(1).max(80),
  assignedTables: JudgeAssignedTablesSchema,
  isAlsoPlayer: z.boolean().optional(),
});

const JoinJudgeBodySchema = z.object({
  inviteCode: z.string().min(1).max(32),
  displayName: z.string().min(1).max(80).optional(),
  bladerId: z.string().min(1).max(64).optional(),
});

const UpdateJudgeTablesBodySchema = z.object({
  assignedTables: JudgeAssignedTablesSchema,
});

const CreateCorrectionBodySchema = z.object({
  matchId: z.string().min(1),
  tableNumber: z.number().int().positive().optional(),
  roundLabel: z.string().min(1).max(120).optional(),
  requestedByJudgeId: z.string().min(1).optional(),
  requestedByName: z.string().min(1).max(80).optional(),
  proposedScoreP1: z.number().int().min(0).max(99),
  proposedScoreP2: z.number().int().min(0).max(99),
  proposedWinnerId: z.string().min(1),
  reason: z.string().min(1).max(500),
});

const ReviewCorrectionBodySchema = z.object({
  action: z.enum(['APPROVE', 'REJECT']),
  reviewedByJudgeId: z.string().min(1).optional(),
  reviewNote: z.string().max(500).optional(),
});

const RankedQueueBodySchema = z.object({
  playerId: z.string().min(1),
  status: z.enum(['QUEUED', 'RESTING', 'IDLE']),
});

const RankedMatchmakeBodySchema = z.object({
  allowRematches: z.boolean().optional(),
  maxMatchesPerPlayer: z.number().int().min(1).max(50).optional(),
});

const RankedRecordBodySchema = z.object({
  matchId: z.string().min(1),
  winnerId: z.string().min(1),
  p1Score: z.number().int().min(0).max(99),
  p2Score: z.number().int().min(0).max(99),
  judgeId: z.string().min(1).optional(),
});

const LeaderboardSubmitBodySchema = z.object({
  playerName: z.string().min(1).max(80),
  handle: z.string().max(40).optional(),
  region: z.enum(['HK', 'TW', 'JP', 'SEA', 'CN']),
  district: z.string().max(80).optional(),
  eventName: z.string().min(1).max(160),
  tier: CommunityEventTierSchema,
  placement: z.number().int().min(1).max(128),
  verificationLevel: LeaderboardVerificationLevelSchema.optional(),
  fieldSize: z.number().int().min(2).max(512).optional(),
  date: z.string().max(32).optional(),
  proofUrl: SafeHttpsUrlSchema.optional(),
  notes: z.string().max(400).optional(),
});

// --- v5 Demo Login, My Events, Club Ecosystem & Certified Referees Schemas ---

const DemoLoginBodySchema = z.object({
  handle: z.string().min(1).max(32).optional(),
});

const WeChatCode2SessionBodySchema = z.object({
  code: z.string().trim().min(1).max(256),
  displayName: z.string().min(1).max(60).optional(),
});

const ArchiveMyTournamentsBodySchema = z.object({
  tournamentIds: z.array(z.string().min(1)).min(1).max(100),
  scope: z.enum(['REGISTERED', 'MANAGED']),
  undo: z.boolean().optional(),
});

const CreateClubBodySchema = z.object({
  name: z.string().min(2).max(80),
  tag: z.string().min(2).max(8),
  region: z.enum(['HK', 'TW', 'JP', 'SEA', 'CN']),
  city: z.string().min(1).max(80),
  district: z.string().min(1).max(80),
  bio: z.string().max(600).optional(),
  homeVenueName: z.string().max(160).nullable().optional(),
  homeStoreId: z.string().max(80).nullable().optional(),
  recruiting: z.boolean().optional(),
  recruitmentNote: z.string().max(400).optional(),
  socialChannels: z.array(ClubSocialChannelSchema).max(10).optional(),
});

const UpdateClubBodySchema = z.object({
  bio: z.string().max(600).optional(),
  district: z.string().min(1).max(80).optional(),
  homeVenueName: z.string().max(160).nullable().optional(),
  recruiting: z.boolean().optional(),
  recruitmentNote: z.string().max(400).optional(),
  socialChannels: z.array(ClubSocialChannelSchema).max(10).optional(),
});

const CreateClubAnnouncementBodySchema = z.object({
  title: z.string().min(1).max(140),
  body: z.string().min(1).max(1500),
  pinned: z.boolean().optional(),
});

const CreateClubJoinRequestBodySchema = z.object({
  message: z.string().max(400).optional(),
});

const ReviewClubJoinRequestBodySchema = z.object({
  action: z.enum(['APPROVE', 'REJECT']),
});

const TransferFounderBodySchema = z.object({
  targetBladerId: z.string().min(1).max(64),
});

const ApplyRefereeBodySchema = z.object({
  quizAnswers: z.array(z.number().int().min(0).max(3)).min(1).max(20),
  districts: z.array(z.string().min(1).max(80)).min(1).max(12),
  languages: z.array(z.string().min(1).max(32)).min(1).max(8),
  bio: z.string().max(500).optional(),
  rateCard: RefereeRateCardSchema.omit({ settlementMode: true }).extend({
    settlementMode: z.string().optional(),
  }),
});

const UpdateRefereeRateCardBodySchema = z.object({
  billingUnit: RefereeBillingUnitSchema.optional(),
  amountHkd: z.number().int().min(0).max(5000).nullable().optional(),
  travelNote: z.string().max(160).optional(),
  availableForWitness: z.boolean().optional(),
});

const CreateWitnessBookingBodySchema = z.object({
  refereeBladerId: z.string().min(1).max(64),
  bookingKind: z.enum(['TOURNAMENT_WITNESS', 'WITNESSED_CHALLENGE']),
  tournamentId: z.string().min(1).max(80).optional(),
  opponentHandle: z.string().min(1).max(40).optional(),
  eventName: z.string().min(1).max(160),
  venue: z.string().min(1).max(200),
  scheduledAt: z.string().min(1).max(80),
  estimatedHours: z.number().int().min(1).max(12).optional(),
  feeSplitMode: z.enum(['SPLIT_50_50', 'HOST_PAID']).default('SPLIT_50_50'),
  notes: z.string().max(600).optional(),
});

const RespondWitnessBookingBodySchema = z.object({
  action: z.enum(['ACCEPT', 'DECLINE', 'CANCEL', 'COMPLETE_SETTLED']),
  note: z.string().max(500).optional(),
});

const AccountLinkClaimBodySchema = z.object({
  code: z.string().trim().min(1).max(32),
});

const MatchForfeitBodySchema = z.object({
  absentSide: z.enum(['P1', 'P2', 'BOTH']),
  dropAbsentPlayer: z.boolean().optional(),
  reason: z.string().max(500).optional(),
  judgeId: z.string().trim().min(1).max(80).optional(),
});

const EditMatchScoreBodySchema = z.object({
  winnerId: z.string().trim().min(1).max(80),
  p1Score: z.number().int().min(0).max(20),
  p2Score: z.number().int().min(0).max(20),
  reason: z.string().max(500).optional(),
  confirmCascadeReset: z.boolean().optional(),
  judgeId: z.string().trim().min(1).max(80).optional(),
});

const RollbackConfirmBodySchema = z.object({
  confirm: z.boolean().optional(),
  reason: z.string().max(500).optional(),
});

const BracketSlotRefSchema = z.object({
  matchId: z.string().trim().min(1).max(80),
  side: z.enum(['P1', 'P2']),
});

const SwapBracketSlotsBodySchema = z.object({
  from: BracketSlotRefSchema,
  to: BracketSlotRefSchema,
  confirmCascadeReset: z.boolean().optional(),
  reason: z.string().max(500).optional(),
});

const VALID_SURFACES = new Set<SurfaceKind>([
  'WEB',
  'APK_CAPACITOR',
  'IOS_CAPACITOR',
  'WECHAT_MP',
]);

function parseSurface(raw?: string): SurfaceKind {
  const upper = (raw ?? 'WEB').toUpperCase() as SurfaceKind;
  return VALID_SURFACES.has(upper) ? upper : 'WEB';
}

export interface BuildAppOptions {
  repository?: ArenaRepository;
  storePath?: string;
  sqlitePath?: string;
  storageEngine?: 'sqlite' | 'json' | 'memory';
  legacyJsonPath?: string | null;
  inMemory?: boolean;
  webDistDir?: string | null;
  logger?: boolean;
  otpOptions?: OtpRuntimeOptions;
}

export interface BuiltArenaApp {
  app: FastifyInstance;
  service: ArenaService;
  realtime: RealtimeHub;
  repository: ArenaRepository;
}

function resolveRepository(options: BuildAppOptions): ArenaRepository {
  if (options.repository) {
    return options.repository;
  }
  if (options.inMemory || options.storageEngine === 'memory') {
    return new MemoryArenaRepository();
  }
  if (options.sqlitePath) {
    return new SqliteArenaRepository(options.sqlitePath, {
      legacyJsonPath: options.legacyJsonPath,
    });
  }
  if (options.storePath) {
    if (/\.json$/i.test(options.storePath)) {
      return new JsonFileArenaRepository(options.storePath);
    }
    return new SqliteArenaRepository(options.storePath, {
      legacyJsonPath: options.legacyJsonPath,
    });
  }

  const engine = (options.storageEngine ?? process.env.DATA_STORE_ENGINE ?? 'sqlite')
    .trim()
    .toLowerCase();
  if (engine === 'memory') {
    return new MemoryArenaRepository();
  }
  if (engine === 'json') {
    return new JsonFileArenaRepository(
      process.env.JSON_STORE_PATH?.trim() || DEFAULT_JSON_STORE_PATH,
    );
  }
  return new SqliteArenaRepository(
    process.env.SQLITE_DB_PATH?.trim() || DEFAULT_SQLITE_PATH,
    { legacyJsonPath: options.legacyJsonPath },
  );
}

export async function buildApp(options: BuildAppOptions = {}): Promise<BuiltArenaApp> {
  const repository = resolveRepository(options);
  const staticSpa = createStaticSpaHandler(options.webDistDir);

  const realtime = new RealtimeHub();
  const service = new ArenaService(repository, realtime, options.otpOptions);

  const app = Fastify({
    logger: options.logger ?? false,
    trustProxy: true,
    bodyLimit: 4 * 1024 * 1024, // 4 MiB so 2 MB base64 JPEG/PNG/WebP uploads pass Fastify cleanly & >2 MB emits explicit 413
  });

  await app.register(cors, {
    origin: (origin, cb) => {
      cb(null, isAllowedCorsOrigin(origin));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });
  await app.register(cookie);
  await app.register(rateLimit, {
    global: true,
    max: () => (process.env.NODE_ENV === 'production' ? 60 : 600),
    timeWindow: '1 minute',
    allowList: (req) => req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS',
    errorResponseBuilder: (_req, context) => ({
      error: 'RATE_LIMITED',
      message: `Too many requests from this network. Retry after ${context.after}.`,
      retryAfter: context.after,
    }),
  });
  await app.register(websocket);

  app.addHook('onClose', async () => {
    realtime.closeAll();
    repository.close?.();
  });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof HttpServiceError) {
      return reply.status(err.statusCode).send({
        error: err.code,
        message: err.message,
        ...(err.details && typeof err.details === 'object' ? err.details : {}),
        ...(err.details !== undefined ? { details: err.details } : {}),
      });
    }
    if (err instanceof z.ZodError) {
      return reply.status(400).send({
        error: 'VALIDATION_ERROR',
        message: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
        issues: err.issues,
      });
    }
    if (err instanceof ComplianceViolationError) {
      return reply.status(400).send({
        error: err.code,
        message: err.message,
      });
    }
    if (err instanceof RangeError) {
      return reply.status(400).send({
        error: 'RANGE_ERROR',
        message: err.message,
      });
    }
    const statusCode =
      typeof (err as { statusCode?: unknown }).statusCode === 'number'
        ? (err as { statusCode: number }).statusCode
        : 500;
    return reply.status(statusCode).send({
      error: statusCode === 429 ? 'RATE_LIMITED' : 'INTERNAL_ERROR',
      message: err instanceof Error ? err.message : 'Unexpected server error',
    });
  });

  // --- 1. Health & Dev Reset ---

  app.get('/api/health', async () => service.getHealth());

  app.post('/api/dev/reset', async () => {
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEV_RESET !== 'true') {
      throw new HttpServiceError(
        403,
        'DEV_RESET_DISABLED',
        'Development seed reset is disabled in production.',
      );
    }
    return service.resetToSeed();
  });

  app.post('/api/admin/clean-slate', async (req) => {
    const body = AdminCleanSlateBodySchema.parse(req.body ?? {});
    const secret = process.env.AUTH_OTP_SECRET?.trim();
    const tsHeader =
      typeof req.headers['x-admin-timestamp'] === 'string'
        ? req.headers['x-admin-timestamp']
        : undefined;
    const sigHeader =
      typeof req.headers['x-admin-signature'] === 'string'
        ? req.headers['x-admin-signature']
        : undefined;
    const rawBody = JSON.stringify(body);
    if (!verifyAdminMaintenanceSignature(secret, tsHeader, sigHeader, rawBody)) {
      throw new HttpServiceError(
        403,
        'ADMIN_AUTH_REQUIRED',
        'Valid HMAC maintenance signature is required.',
      );
    }
    return service.executeAdminCleanSlate(body.confirm);
  });

  // --- 2. 6-Digit Email OTP Auth, Sessions & Progressive Passkey ---

  app.post(
    '/api/auth/otp/request',
    {
      config: {
        rateLimit: {
          max: 120,
          timeWindow: '15 minutes',
        },
      },
    },
    async (req) => {
      const body = OtpRequestBodySchema.parse(req.body);
      return service.requestEmailOtp(body);
    },
  );

  app.post(
    '/api/auth/otp/verify',
    {
      config: {
        rateLimit: {
          max: 120,
          timeWindow: '15 minutes',
        },
      },
    },
    async (req, reply) => {
      const body = OtpVerifyBodySchema.parse(req.body);
      const existingToken = readSessionCookie(req);
      const result = service.verifyEmailOtp({
        ...body,
        existingSessionToken: existingToken,
      });
      setSessionCookie(req, reply, result.sessionToken);
      const includeBearerToken = isNativeOrMiniProgramSurface(req);
      return {
        ok: true,
        user: result.user,
        safeReturnTo: result.safeReturnTo,
        isNewAccount: result.isNewAccount,
        ...(includeBearerToken ? { sessionToken: result.sessionToken } : {}),
      };
    },
  );

  app.post('/api/auth/demo-login', async (req, reply) => {
    const body = DemoLoginBodySchema.parse(req.body ?? {});
    const existingToken = readSessionCookie(req);
    const result = service.demoLogin({
      handle: body.handle,
      existingSessionToken: existingToken,
    });
    setSessionCookie(req, reply, result.sessionToken);
    const includeBearerToken = isNativeOrMiniProgramSurface(req);
    return {
      ok: true,
      user: result.user,
      safeReturnTo: result.safeReturnTo,
      ...(includeBearerToken ? { sessionToken: result.sessionToken } : {}),
    };
  });

  app.post(
    '/api/auth/wechat/code2session',
    {
      config: {
        rateLimit: {
          max: 120,
          timeWindow: '15 minutes',
        },
      },
    },
    async (req, reply) => {
      const body = WeChatCode2SessionBodySchema.parse(req.body);
      const existingToken = readSessionCookie(req);
      const result = await service.wechatCode2Session({
        code: body.code,
        displayName: body.displayName,
        existingSessionToken: existingToken,
      });
      setSessionCookie(req, reply, result.sessionToken);
      return {
        ok: true,
        user: result.user,
        sessionToken: result.sessionToken,
        openidBound: result.openidBound,
      };
    },
  );

  app.post(
    '/api/auth/password/login',
    {
      config: {
        rateLimit: {
          max: 60,
          timeWindow: '15 minutes',
        },
      },
    },
    async (req, reply) => {
      const body = PasswordLoginBodySchema.parse(req.body);
      const existingToken = readSessionCookie(req);
      const result = await service.loginWithPassword({
        ...body,
        clientIp: req.ip,
        existingSessionToken: existingToken,
      });
      setSessionCookie(req, reply, result.sessionToken);
      const includeBearerToken = isNativeOrMiniProgramSurface(req);
      return {
        ok: true,
        user: result.user,
        safeReturnTo: result.safeReturnTo,
        ...(includeBearerToken ? { sessionToken: result.sessionToken } : {}),
      };
    },
  );

  app.post('/api/auth/password/set', async (req) => {
    const token = readSessionCookie(req);
    const user = service.requireAuthUser(token);
    const body = PasswordSetBodySchema.parse(req.body);
    return service.setAccountPassword(user, {
      ...body,
      currentSessionToken: token,
    });
  });

  app.post(
    '/api/auth/password/reset',
    {
      config: {
        rateLimit: {
          max: 60,
          timeWindow: '15 minutes',
        },
      },
    },
    async (req, reply) => {
      const body = PasswordResetBodySchema.parse(req.body);
      const existingToken = readSessionCookie(req);
      const result = await service.resetPasswordWithOtp({
        ...body,
        clientIp: req.ip,
        existingSessionToken: existingToken,
      });
      setSessionCookie(req, reply, result.sessionToken);
      const includeBearerToken = isNativeOrMiniProgramSurface(req);
      return {
        ok: true,
        user: result.user,
        safeReturnTo: result.safeReturnTo,
        isNewAccount: result.isNewAccount,
        revokedSessions: result.revokedSessions,
        ...(includeBearerToken ? { sessionToken: result.sessionToken } : {}),
      };
    },
  );

  app.get('/api/auth/me', async (req, reply) => {
    const token = readSessionCookie(req);
    const sessionAuth = service.getSessionAuthResult(token);
    const demoLoginEnabled = service.isDemoLoginEnabled();
    if (!sessionAuth) {
      return { authenticated: false, user: null, demoLoginEnabled };
    }
    if (sessionAuth.refreshed && token) {
      setSessionCookie(req, reply, token);
    }
    return {
      authenticated: true,
      user: toAuthUserDto(sessionAuth.user),
      demoLoginEnabled,
      sessionExpiresAt: new Date(sessionAuth.expiresAtMs).toISOString(),
    };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    const token = readSessionCookie(req);
    service.logoutSession(token);
    clearSessionCookies(req, reply);
    return { ok: true };
  });

  app.delete('/api/auth/account', async (req, reply) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const body = z.object({ confirmPhrase: z.string().min(1).max(32) }).parse(req.body ?? {});
    const result = service.deleteAccount(user, body);
    clearSessionCookies(req, reply);
    return result;
  });

  app.patch('/api/auth/profile', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const body = UpdateProfileBodySchema.parse(req.body ?? {});
    return service.updateAuthProfile(user, body);
  });

  app.post('/api/auth/passkey/challenge', async (req) => {
    const user = service.getUserFromSessionToken(readSessionCookie(req));
    const host = typeof req.headers.host === 'string' ? req.headers.host : 'localhost';
    return service.createPasskeyChallenge(user, host);
  });

  app.post('/api/auth/link/code', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    return service.generateAccountLinkCode(user);
  });

  app.post('/api/auth/link/claim', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const body = AccountLinkClaimBodySchema.parse(req.body ?? {});
    return service.claimAccountLinkCode(user, body);
  });

  // --- 3. Personal Blader Profile & Saved 3on3 Loadout Garage ---

  app.get('/api/users/:handle', async (req) => {
    const { handle } = req.params as { handle: string };
    return service.getPublicBladerProfile(handle);
  });

  app.get('/api/me/garage', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    return service.listGarage(user);
  });

  app.post('/api/me/garage', async (req, reply) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const body = SaveGarageBodySchema.parse(req.body);
    const slots = body.slots ?? body.deck?.slots;
    if (!slots) {
      throw new HttpServiceError(
        400,
        'MISSING_DECK',
        'Request body must provide `slots` or `deck.slots` with 3 Beyblade combos.',
      );
    }
    const result = service.saveGarageLoadout(user, {
      name: body.name,
      notes: body.notes,
      isPublic: body.isPublic,
      slots: [slots[0], slots[1], slots[2]],
    });
    return reply.status(201).send(result);
  });

  app.delete('/api/me/garage/:loadoutId', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { loadoutId } = req.params as { loadoutId: string };
    return service.deleteGarageLoadout(user, loadoutId);
  });

  // --- 4. Lightweight Parts Autocomplete & 3on3 Combo Validation ---

  app.get('/api/parts', async (req) => {
    const query = req.query as Record<string, string | undefined>;
    const slotParsed = query.slot ? HardwareSlotSchema.safeParse(query.slot.toUpperCase()) : null;
    const lineParsed = query.line ? PartLineSchema.safeParse(query.line.toUpperCase()) : null;
    const catParsed = query.category ? PartCategorySchema.safeParse(query.category.toUpperCase()) : null;
    const rawType = query.type ?? query.beyType;
    const typeParsed = rawType ? BeyTypeSchema.safeParse(rawType.toUpperCase()) : null;
    const ratchetParsed = query.ratchetKind ? RatchetKindSchema.safeParse(query.ratchetKind.toLowerCase()) : null;

    let spinDirection: SpinDirection | undefined;
    if (query.spin) {
      const s = query.spin.trim().toUpperCase();
      if (s === 'R' || s === 'RIGHT') spinDirection = 'RIGHT';
      else if (s === 'L' || s === 'LEFT') spinDirection = 'LEFT';
      else if (s === 'OMNI') spinDirection = 'OMNI';
      else {
        const parsedSpin = SpinDirectionSchema.safeParse(s);
        if (parsedSpin.success) spinDirection = parsedSpin.data;
      }
    }

    const compatibleWith = query.compatibleWith
      ? query.compatibleWith
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;

    return service.searchParts({
      q: query.q,
      slot: slotParsed?.success ? slotParsed.data : undefined,
      line: lineParsed?.success ? lineParsed.data : undefined,
      category: catParsed?.success ? catParsed.data : undefined,
      beyType: typeParsed?.success ? typeParsed.data : undefined,
      spinDirection,
      ratchetKind: ratchetParsed?.success ? ratchetParsed.data : undefined,
      compatibleWith,
      sort: query.sort,
      grouped: query.grouped === 'true' || query.grouped === '1',
    });
  });

  app.post('/api/combos/validate', async (req) => {
    const body = ComboValidateBodySchema.parse(req.body);
    return service.validateComboInput(body);
  });

  app.post('/api/decks/validate', async (req) => {
    const body = Deck3on3InputSchema.parse(req.body);
    return service.validateDeckInput(body);
  });

  // --- 5. Global 3D Globe & Federated 3-Tier Trust Ladder ---

  app.get('/api/globe/tournaments', async (req) => {
    const query = req.query as Record<string, string | undefined>;
    const zoom = query.zoom !== undefined && query.zoom !== '' ? Number(query.zoom) : 2;
    return service.getGlobeTournaments({
      zoom: Number.isFinite(zoom) ? zoom : 2,
      status: query.status,
      tier: query.tier,
      region: query.region,
    });
  });

  app.post('/api/organizers/apply', async (req, reply) => {
    const body = OrganizerApplyBodySchema.parse(req.body);
    const result = service.applyOrganizer(body);
    return reply.status(201).send(result);
  });

  app.post('/api/globe/pins/:pinId/heartbeat', async (req) => {
    const { pinId } = req.params as { pinId: string };
    return service.heartbeatPin(pinId);
  });

  // --- 6. Verified /stores Directory & Live Open Stadium /sparring ---

  app.get('/api/stores', async (req) => {
    const query = req.query as Record<string, string | undefined>;
    const latNum = query.lat !== undefined && query.lat !== '' ? Number(query.lat) : undefined;
    const lngNum = query.lng !== undefined && query.lng !== '' ? Number(query.lng) : undefined;
    const limitNum = query.limit !== undefined && query.limit !== '' ? Number(query.limit) : undefined;
    return service.listStores({
      region: query.region,
      district: query.district,
      type: query.type,
      tier: query.tier,
      q: query.q,
      lat: latNum !== undefined && Number.isFinite(latNum) ? latNum : undefined,
      lng: lngNum !== undefined && Number.isFinite(lngNum) ? lngNum : undefined,
      limit: limitNum !== undefined && Number.isFinite(limitNum) ? limitNum : undefined,
      includePending: query.includePending === 'true',
    });
  });

  app.post('/api/stores/apply', async (req, reply) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const body = StoreApplyBodySchema.parse(req.body);
    const result = service.applyStore(user, body);
    return reply.status(201).send(result);
  });

  app.post('/api/stores/:storeId/verify-stock', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { storeId } = req.params as { storeId: string };
    const body = StoreVerifyStockBodySchema.parse(req.body ?? {});
    return service.verifyStoreStock(storeId, user, body);
  });

  app.get('/api/sparring', async (req) => {
    const query = req.query as Record<string, string | undefined>;
    return service.listSparringBeacons({
      region: query.region,
      format: query.format,
    });
  });

  app.post('/api/sparring', async (req, reply) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const body = CreateSparringBodySchema.parse(req.body);
    const result = service.createSparringBeacon(user, body);
    return reply.status(201).send(result);
  });

  // --- 7. Composable Multi-Phase Tournaments, Wizard & Registration Lifecycle ---

  app.post('/api/wizard/advise', async (req) => {
    const raw = WizardAdviseBodySchema.parse(req.body ?? {});
    const { answers: nestedAnswers, changedField, ...flatFields } = raw;
    const rawAnswers = nestedAnswers ?? flatFields;
    const parsedAnswers = WizardAnswersSchema.partial().parse(rawAnswers);
    return service.adviseWizard(
      parsedAnswers,
      changedField as keyof WizardAnswers | undefined,
    );
  });

  app.post('/api/tournaments/advise', async (req) => {
    const raw = (req.body ?? {}) as Record<string, unknown>;
    const rawTopCut = (raw.topCutConfig ?? {}) as Record<string, unknown>;
    const normalized = AdviseTournamentBodySchema.parse({
      ...raw,
      topCutConfig: {
        format: rawTopCut.format ?? 'SPLIT_START_DE',
        upperCount:
          rawTopCut.format === 'AFL_FINAL_EIGHT'
            ? 4
            : (rawTopCut.upperCount ?? 4),
        lowerCount:
          rawTopCut.format === 'AFL_FINAL_EIGHT'
            ? 4
            : (rawTopCut.lowerCount ?? 4),
        grandFinalsPolicy: rawTopCut.grandFinalsPolicy ?? 'BRACKET_RESET',
        advantageType: rawTopCut.advantageType ?? 'POINT_PLUS_ONE',
        ...(typeof rawTopCut.includeThirdPlace === 'boolean'
          ? { includeThirdPlace: rawTopCut.includeThirdPlace }
          : {}),
      },
    });
    return service.adviseTournament(normalized);
  });

  app.get('/api/tournaments', async (req) => {
    const query = req.query as Record<string, string | undefined>;
    return service.listTournaments({
      publicOnly: query.publicOnly === 'true' || query.publicOnly === '1',
    });
  });

  app.post('/api/tournaments', async (req, reply) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const body = CreateTournamentBodySchema.parse(req.body);

    const topCutFormat = body.topCutFormat ?? body.topCutConfig?.format ?? 'SPLIT_START_DE';
    const grandFinalsPolicy =
      body.grandFinalsPolicy ?? body.topCutConfig?.grandFinalsPolicy ?? 'BRACKET_RESET';
    const advantageType =
      body.advantageType ?? body.topCutConfig?.advantageType ?? 'POINT_PLUS_ONE';

    // Default to REGISTRATION_OPEN for v2 Wizard/Organizer flows while keeping legacy Stage 1 payload callers working cleanly
    const hasV2RegistrationHints = Boolean(
      body.wizardConfig ||
        body.seatCap !== undefined ||
        body.visibility !== undefined ||
        body.entryStage !== undefined ||
        body.matchFormat !== undefined ||
        body.onSiteFeeNote !== undefined ||
        body.checkInDeadline !== undefined ||
        body.makespanEstimate !== undefined,
    );
    const effectiveStartMode =
      body.startMode ?? (hasV2RegistrationHints ? 'REGISTRATION_OPEN' : 'IMMEDIATE_DEMO');

    const created = service.createTournament({
      name: body.name,
      city: body.city,
      countryCode: body.countryCode,
      timezone: body.timezone,
      venueAddress: body.venueAddress,
      lat: body.lat,
      lng: body.lng,
      stadiumCount: body.stadiumCount,
      playerCount: body.playerCount,
      seatCap: body.seatCap,
      swissRounds: body.swissRounds,
      topCutFormat,
      topCutUpperCount: body.topCutUpperCount ?? body.topCutConfig?.upperCount,
      topCutLowerCount: body.topCutLowerCount ?? body.topCutConfig?.lowerCount,
      grandFinalsPolicy,
      advantageType,
      includeThirdPlace: body.includeThirdPlace ?? body.topCutConfig?.includeThirdPlace,
      deckVisibility: body.deckVisibility,
      playerNames: body.playerNames,
      organizerId: body.organizerId,
      organizerBladerId: user.bladerId,
      startMode: effectiveStartMode,
      visibility: body.visibility,
      checkInDeadline: body.checkInDeadline,
      onSiteFeeNote: body.onSiteFeeNote,
      startsAt: body.startsAt,
      creationMode: body.creationMode,
      registrationMode: body.registrationMode,
      clubId: body.clubId,
      eventTier: body.eventTier,
      storeId: body.storeId,
      entryStage: body.entryStage,
      matchFormat: body.matchFormat,
      wizardConfig: body.wizardConfig,
      makespanEstimate: body.makespanEstimate,
    });
    return reply.status(201).send(created);
  });

  app.get('/api/tournaments/:id', async (req) => {
    const { id } = req.params as { id: string };
    const query = req.query as Record<string, string | undefined>;
    const sessionUser = service.getUserFromSessionToken(readSessionCookie(req));
    return service.getTournamentDetail(id, {
      viewerPlayerId: query.viewerPlayerId,
      viewerRole: query.viewerRole,
      sessionUser,
    });
  });

  app.get('/api/tournaments/:id/export.csv', async (req, reply) => {
    const { id } = req.params as { id: string };
    const { filename, csv } = service.exportTournamentCsv(id);
    return reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', `attachment; filename="${filename}"`)
      .header('Cache-Control', 'no-store')
      .send(csv);
  });

  app.get('/api/tournaments/:id/players/:playerId/history', async (req) => {
    const { id, playerId } = req.params as { id: string; playerId: string };
    return service.getPlayerMatchHistory(id, playerId);
  });

  app.post('/api/tournaments/:id/checkin', async (req) => {
    const actor = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = CheckInBodySchema.parse(req.body ?? {});
    return service.checkInTournament(id, body, actor);
  });

  app.post('/api/tournaments/:id/check-in', async (req) => {
    const actor = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = CheckInBodySchema.parse(req.body ?? {});
    return service.checkInTournament(id, body, actor);
  });

  app.post('/api/tournaments/:id/roster/bulk-paste', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = BulkPasteRosterBodySchema.parse(req.body);
    return service.bulkPasteRoster(id, body, user);
  });

  app.post('/api/tournaments/:id/waitlist/draw', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = WaitlistDrawBodySchema.parse(req.body);
    return service.drawFromWaitlist(id, body, user);
  });

  app.post('/api/tournaments/:id/players/:playerId/drop', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id, playerId } = req.params as { id: string; playerId: string };
    const body = DropPlayerBodySchema.parse(req.body ?? {});
    return service.dropOrRestorePlayer(id, playerId, body, user);
  });

  app.post('/api/tournaments/:id/start-swiss', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = StartSwissBodySchema.parse(req.body ?? {});
    return service.startTournamentFromRegistration(id, body, user);
  });

  // --- 8. Crockford Base32 /join/:code Public Preview, Registration & Open Graph ---

  app.get('/api/join/:code', async (req) => {
    const { code } = req.params as { code: string };
    const viewer = service.getUserFromSessionToken(readSessionCookie(req));
    return service.getJoinPreview(code, viewer);
  });

  app.post('/api/join/:code/register', async (req, reply) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { code } = req.params as { code: string };
    const body = JoinRegisterBodySchema.parse(req.body ?? {});
    const result = service.registerByJoinCode(code, user, {
      displayName: body.displayName,
      deck: body.deck,
      slots: body.slots ? [body.slots[0], body.slots[1], body.slots[2]] : undefined,
      loadoutId: body.loadoutId,
      reserveSeatWithoutDeck: body.reserveSeatWithoutDeck,
    });
    return reply.status(201).send(result);
  });

  app.get('/join/:code', async (req, reply) => {
    const { code } = req.params as { code: string };
    const query = req.query as Record<string, string | undefined>;
    const forceOg = query.og === '1' || query.og === 'true';
    if (staticSpa && !forceOg && !isSocialCrawlerUserAgent(req.headers['user-agent'])) {
      return staticSpa.sendIndexHtml(reply, { varyUserAgent: true });
    }
    const preview = service.getJoinPreview(code, null);
    const html = renderJoinOgHtml(preview, resolvePublicAppOrigin(), query.lang);
    return reply
      .header('Content-Type', 'text/html; charset=utf-8')
      .header('Cache-Control', 'public, max-age=30')
      .header('Vary', 'User-Agent')
      .send(html);
  });

  if (staticSpa) {
    app.get('/tournaments/:id', async (req, reply) => {
      const { id } = req.params as { id: string };
      const query = req.query as Record<string, string | undefined>;
      const forceOg = query.og === '1' || query.og === 'true';
      if (forceOg || isSocialCrawlerUserAgent(req.headers['user-agent'])) {
        const detail = service.getTournamentDetail(id, {});
        const html = renderTournamentOgHtml(detail, resolvePublicAppOrigin(), query.lang);
        return reply
          .header('Content-Type', 'text/html; charset=utf-8')
          .header('Cache-Control', 'public, max-age=30')
          .header('Vary', 'User-Agent')
          .send(html);
      }
      return staticSpa.sendIndexHtml(reply, { varyUserAgent: true });
    });
  }

  app.get('/og/join/:codeFile', async (req, reply) => {
    const { codeFile } = req.params as { codeFile: string };
    const query = req.query as Record<string, string | undefined>;
    const lang = normalizeOgLocale(query.lang);
    if (/\.svg$/i.test(codeFile)) {
      const code = codeFile.replace(/\.svg$/i, '');
      const preview = service.getJoinPreview(code, null);
      const svg = renderJoinOgSvg(preview, lang);
      return reply
        .header('Content-Type', 'image/svg+xml; charset=utf-8')
        .header('Cache-Control', 'public, max-age=60')
        .send(svg);
    }
    const code = codeFile.replace(/\.png$/i, '');
    const preview = service.getJoinPreview(code, null);
    const updatedAt = service.getTournamentUpdatedAtByJoinCode(code);
    const png = await renderJoinOgPng(preview, updatedAt, lang);
    return reply
      .header('Content-Type', 'image/png')
      .header('Cache-Control', 'public, max-age=60')
      .send(png);
  });

  app.get('/og/tournaments/:idFile', async (req, reply) => {
    const { idFile } = req.params as { idFile: string };
    const query = req.query as Record<string, string | undefined>;
    const lang = normalizeOgLocale(query.lang);

    if (/\.png$/i.test(idFile)) {
      const id = idFile.replace(/\.png$/i, '');
      const detail = service.getTournamentDetail(id, {});
      const png = await renderTournamentOgPng(detail, lang);
      return reply
        .header('Content-Type', 'image/png')
        .header('Cache-Control', 'public, max-age=60')
        .send(png);
    }
    if (/\.svg$/i.test(idFile)) {
      const id = idFile.replace(/\.svg$/i, '');
      const detail = service.getTournamentDetail(id, {});
      const svg = renderTournamentOgSvg(detail, lang);
      return reply
        .header('Content-Type', 'image/svg+xml; charset=utf-8')
        .header('Cache-Control', 'public, max-age=60')
        .send(svg);
    }
    const detail = service.getTournamentDetail(idFile, {});
    const html = renderTournamentOgHtml(detail, resolvePublicAppOrigin(), lang);
    return reply
      .header('Content-Type', 'text/html; charset=utf-8')
      .header('Cache-Control', 'public, max-age=30')
      .send(html);
  });

  app.post('/api/tournaments/:id/players/:playerId/deck', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id, playerId } = req.params as { id: string; playerId: string };
    const body = UpdateDeckBodySchema.parse(req.body);
    const deck = body.deck ?? (body.slots ? { slots: body.slots } : null);
    if (!deck) {
      throw new HttpServiceError(
        400,
        'MISSING_DECK',
        'Request body must provide `deck: { slots: [s1, s2, s3] }`.',
      );
    }
    return service.updatePlayerDeck(id, playerId, { phase: body.phase, deck }, user);
  });

  app.post('/api/tournaments/:id/swiss/record', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = SwissRecordBodySchema.parse(req.body);
    return service.recordSwissResult(id, body, user);
  });

  app.post('/api/tournaments/:id/swiss/undo', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = MatchUndoBodySchema.parse(req.body);
    return service.undoSwissResult(id, body, user);
  });

  app.post('/api/tournaments/:id/swiss/advance', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = SwissAdvanceBodySchema.parse(req.body ?? {});
    return service.advanceSwissRound(id, body, user);
  });

  app.post('/api/tournaments/:id/round-robin/record', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = RoundRobinRecordBodySchema.parse(req.body);
    return service.recordRoundRobinResult(id, body, user);
  });

  app.post('/api/tournaments/:id/round-robin/undo', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = MatchUndoBodySchema.parse(req.body);
    return service.undoRoundRobinResult(id, body, user);
  });

  // --- 8.5 v4 Assistant Judge Authorization & Score Correction Requests ---

  app.post('/api/tournaments/:id/judges/invite', async (req, reply) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = InviteJudgeBodySchema.parse(req.body);
    const result = service.inviteJudge(id, body, user);
    return reply.status(201).send(result);
  });

  app.post('/api/tournaments/:id/judges/join', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = JoinJudgeBodySchema.parse(req.body);
    return service.joinJudge(id, body, user);
  });

  app.patch('/api/tournaments/:id/judges/:judgeId', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id, judgeId } = req.params as { id: string; judgeId: string };
    const body = UpdateJudgeTablesBodySchema.parse(req.body);
    return service.updateJudgeTables(id, judgeId, body, user);
  });

  app.delete('/api/tournaments/:id/judges/:judgeId', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id, judgeId } = req.params as { id: string; judgeId: string };
    return service.removeJudge(id, judgeId, user);
  });

  app.post('/api/tournaments/:id/corrections', async (req, reply) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = CreateCorrectionBodySchema.parse(req.body);
    const result = service.createScoreCorrectionRequest(id, body, user);
    return reply.status(201).send(result);
  });

  app.post('/api/tournaments/:id/corrections/:requestId/review', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id, requestId } = req.params as { id: string; requestId: string };
    const body = ReviewCorrectionBodySchema.parse(req.body);
    return service.reviewScoreCorrectionRequest(id, requestId, body, user);
  });

  // --- 8.6 v4 Live Timed Ranked Queue Pool ---

  app.post('/api/tournaments/:id/ranked/queue', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = RankedQueueBodySchema.parse(req.body);
    return service.updateTimedRankedQueueStatus(id, body, user);
  });

  app.post('/api/tournaments/:id/ranked/matchmake', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = RankedMatchmakeBodySchema.parse(req.body ?? {});
    return service.matchmakeTimedRanked(id, body, user);
  });

  app.post('/api/tournaments/:id/ranked/record', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = RankedRecordBodySchema.parse(req.body);
    return service.recordTimedRankedMatch(id, body, user);
  });

  app.post('/api/tournaments/:id/phase/advance-to-topcut', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const raw = (req.body ?? {}) as { unlockMinutes?: number };
    return service.advanceToTopCut(id, raw.unlockMinutes ?? 15, user);
  });

  app.post('/api/tournaments/:id/phase/lock-topcut-decks', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    return service.lockTopCutDecks(id, user);
  });

  // --- 8.7 v9 Reversible Tournament Ops (Forfeit, Score Edit, Rollbacks & Bracket Slot Swap) ---

  app.post('/api/tournaments/:id/matches/:matchId/forfeit', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id, matchId } = req.params as { id: string; matchId: string };
    const body = MatchForfeitBodySchema.parse(req.body ?? {});
    return service.forfeitTournamentMatch(id, matchId, body, user);
  });

  app.patch('/api/tournaments/:id/matches/:matchId/score', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id, matchId } = req.params as { id: string; matchId: string };
    const body = EditMatchScoreBodySchema.parse(req.body ?? {});
    return service.editTournamentMatchScore(id, matchId, body, user);
  });

  app.post('/api/tournaments/:id/swiss/rollback-round', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = RollbackConfirmBodySchema.parse(req.body ?? {});
    return service.rollbackSwissRound(id, body, user);
  });

  app.post('/api/tournaments/:id/topcut/rollback-to-swiss', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = RollbackConfirmBodySchema.parse(req.body ?? {});
    return service.rollbackTopCutToSwiss(id, body, user);
  });

  app.post('/api/tournaments/:id/bracket/swap-slots', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = SwapBracketSlotsBodySchema.parse(req.body ?? {});
    return service.swapTournamentBracketSlots(id, body, user);
  });

  // --- 9. Local-First Idempotent Judge Commands & Real-Time Sync ---

  app.post('/api/tournaments/:id/commands', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id } = req.params as { id: string };
    const body = OutboxCommandBodySchema.parse(req.body);
    return service.submitJudgeCommand(
      id,
      {
        commandId: body.commandId,
        tournamentId: id,
        matchId: body.matchId,
        expectedVersion: body.expectedVersion,
        actorId: body.actorId,
        actorRole: body.actorRole,
        payload: body.payload,
        clientTs: body.clientTs ?? Date.now(),
      },
      user,
    );
  });

  app.get('/api/tournaments/:id/events', async (req) => {
    const { id } = req.params as { id: string };
    const query = req.query as Record<string, string | undefined>;
    const rawAfter = query.after_seq ?? query.afterSeq ?? '0';
    const afterSeq = Math.max(0, Number.parseInt(rawAfter, 10) || 0);
    const limit = Math.min(2000, Math.max(1, Number.parseInt(query.limit ?? '500', 10) || 500));
    return service.getEventsAfter(id, afterSeq, limit);
  });

  app.get('/api/tournaments/:id/conflicts', async (req) => {
    const { id } = req.params as { id: string };
    return service.getConflicts(id);
  });

  app.post('/api/tournaments/:id/conflicts/:conflictId/resolve', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { id, conflictId } = req.params as { id: string; conflictId: string };
    const body = ResolveConflictBodySchema.parse(req.body ?? {});
    return service.resolveConflict(id, conflictId, body, user);
  });

  // WebSocket real-time sync channel
  app.get('/ws', { websocket: true }, (socket, req) => {
    const query = req.query as Record<string, string | undefined>;
    const tournamentId = query.tournamentId?.trim() || '*';
    const surface = parseSurface(query.surface);
    const afterSeqRaw = query.after_seq ?? query.afterSeq;
    const afterSeq =
      afterSeqRaw !== undefined && afterSeqRaw !== ''
        ? Math.max(0, Number.parseInt(afterSeqRaw, 10) || 0)
        : null;

    const subId = realtime.registerWebSocket({ tournamentId, surface, socket });

    const latestEventSeq =
      tournamentId === '*' ? service.getLatestSeq() : service.getLatestSeq(tournamentId);
    socket.send(
      JSON.stringify({
        type: 'CONNECTED',
        tournamentId,
        surface,
        latestEventSeq,
        serverTs: Date.now(),
      }),
    );

    if (afterSeq !== null && tournamentId !== '*') {
      try {
        const catchup = service.getEventsAfter(tournamentId, afterSeq, 500);
        for (const event of catchup.events) {
          socket.send(
            JSON.stringify({
              type: 'EVENT',
              event,
              tournamentPatch: {
                tournamentId,
                latestEventSeq: event.eventSeq,
              },
            }),
          );
        }
      } catch {
        // ignore catchup on unknown tournamentId
      }
    }

    socket.on('message', (rawMsg: Buffer | ArrayBuffer | Buffer[]) => {
      try {
        const text = rawMsg.toString();
        const msg = JSON.parse(text) as { type?: string; tournamentId?: string };
        if (msg.type === 'PING') {
          socket.send(JSON.stringify({ type: 'PONG', serverTs: Date.now() }));
        } else if (msg.type === 'SUBSCRIBE' && msg.tournamentId) {
          realtime.updateWebSocketTournament(subId, msg.tournamentId);
          socket.send(
            JSON.stringify({
              type: 'CONNECTED',
              tournamentId: msg.tournamentId,
              surface,
              latestEventSeq: service.getLatestSeq(msg.tournamentId),
              serverTs: Date.now(),
            }),
          );
        }
      } catch {
        // ignore malformed client frames
      }
    });

    socket.on('close', () => {
      realtime.unregisterWebSocket(subId);
    });
    socket.on('error', () => {
      realtime.unregisterWebSocket(subId);
    });
  });

  // SSE spectator fallback stream
  app.get('/api/tournaments/:id/stream', async (req, reply) => {
    const { id } = req.params as { id: string };
    // Verify tournament exists before opening stream
    service.getEventsAfter(id, 0, 1);

    const query = req.query as Record<string, string | undefined>;
    const headerLastId = req.headers['last-event-id'];
    const rawAfter =
      query.after_seq ??
      query.afterSeq ??
      (typeof headerLastId === 'string' ? headerLastId : undefined);
    const afterSeq =
      rawAfter !== undefined && rawAfter !== ''
        ? Math.max(0, Number.parseInt(rawAfter, 10) || 0)
        : null;

    reply.hijack();
    const res = reply.raw;
    const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    const sseHeaders: Record<string, string> = {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      Vary: 'Origin',
    };
    if (reqOrigin && isAllowedCorsOrigin(reqOrigin)) {
      sseHeaders['Access-Control-Allow-Origin'] = reqOrigin;
      sseHeaders['Access-Control-Allow-Credentials'] = 'true';
    }
    res.writeHead(200, sseHeaders);

    const subId = realtime.registerSse({ tournamentId: id, response: res });
    const connectedPayload = {
      type: 'CONNECTED',
      tournamentId: id,
      latestEventSeq: service.getLatestSeq(id),
      serverTs: Date.now(),
    };
    res.write(`event: connected\ndata: ${JSON.stringify(connectedPayload)}\n\n`);

    if (afterSeq !== null) {
      const catchup = service.getEventsAfter(id, afterSeq, 500);
      for (const event of catchup.events) {
        const frame = {
          type: 'EVENT',
          event,
          tournamentPatch: { tournamentId: id, latestEventSeq: event.eventSeq },
        };
        res.write(`id: ${event.eventSeq}\nevent: message\ndata: ${JSON.stringify(frame)}\n\n`);
      }
    }

    req.raw.on('close', () => {
      realtime.unregisterSse(subId);
    });
  });

  // --- 10. Metagame Telemetry & Entity-Anchored Discussions ---

  app.get('/api/meta', async (req) => {
    const query = req.query as Record<string, string | undefined>;
    const segUpper = (query.segment ?? 'ALL').toUpperCase();
    const segment: 'ALL' | 'SWISS' | 'TOPCUT' =
      segUpper === 'SWISS' ? 'SWISS' : segUpper === 'TOPCUT' ? 'TOPCUT' : 'ALL';
    const formatUpper = (query.format ?? 'ALL').toUpperCase();
    const format: 'ALL' | '3ON3' | '1ON1' =
      formatUpper === '3ON3' ? '3ON3' : formatUpper === '1ON1' ? '1ON1' : 'ALL';
    const skillUpper = (query.skillTier ?? 'ALL').toUpperCase();
    const skillTier: 'ALL' | 'HIGH_ELO' = skillUpper === 'HIGH_ELO' ? 'HIGH_ELO' : 'ALL';
    const windowDays = query.windowDays ? Number.parseInt(query.windowDays, 10) : 0;
    const minPlayers = query.minPlayers ? Number.parseInt(query.minPlayers, 10) : 0;
    return service.getMetagame({
      tournamentId: query.tournamentId?.trim() || undefined,
      segment,
      region: query.region?.trim() || undefined,
      format,
      windowDays: Number.isFinite(windowDays) ? windowDays : 0,
      minPlayers: Number.isFinite(minPlayers) ? minPlayers : 0,
      skillTier,
      includePrivate: query.includePrivate === 'true',
    });
  });

  app.get('/api/meta/synergy', async (req) => {
    const query = req.query as Record<string, string | undefined>;
    const anchorPartId = query.anchorPartId?.trim();
    if (!anchorPartId) {
      throw new HttpServiceError(400, 'ANCHOR_PART_REQUIRED', 'anchorPartId query parameter is required.');
    }
    return service.getPartSynergyRecommendations({
      anchorPartId,
      region: query.region?.trim() || undefined,
    });
  });

  app.get('/api/discussions', async (req) => {
    const query = req.query as Record<string, string | undefined>;
    const sessionUser = service.getUserFromSessionToken(readSessionCookie(req));
    const ttUpper = query.targetType?.trim().toUpperCase();
    const targetType =
      ttUpper === 'PART' ||
      ttUpper === 'DECK' ||
      ttUpper === 'TOURNAMENT' ||
      ttUpper === 'MATCHUP'
        ? ttUpper
        : undefined;
    return service.listDiscussions({
      targetType,
      targetId: query.targetId?.trim() || undefined,
      viewerUserId: query.viewerUserId?.trim() || sessionUser?.bladerId || undefined,
    });
  });

  app.post('/api/discussions', async (req, reply) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const body = CreateDiscussionBodySchema.parse(req.body);
    const result = await service.createDiscussion(user, body);
    return reply.status(201).send(result);
  });

  app.post('/api/discussions/:postId/report', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { postId } = req.params as { postId: string };
    const body = ReportDiscussionBodySchema.parse(req.body ?? {});
    return service.reportDiscussion(user, postId, body);
  });

  // --- 11. Regional Community Leaderboard ---

  app.get('/api/leaderboard', async (req) => {
    const query = req.query as Record<string, string | undefined>;
    return service.getCommunityLeaderboard({
      region: query.region,
      tier: query.tier,
      q: query.q,
    });
  });

  app.post('/api/leaderboard/submit', async (req, reply) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const body = LeaderboardSubmitBodySchema.parse(req.body);
    const result = service.submitCommunityLeaderboardResult(user, body);
    return reply.status(201).send(result);
  });

  app.get('/api/leaderboard/clubs', async (req) => {
    const query = req.query as Record<string, string | undefined>;
    return service.getClubLeaderboard({
      region: query.region,
    });
  });

  // --- 12. v5 My Events Hub, Public Event Square & Honest Ecosystem Pulse ---

  app.get('/api/events/square', async (req) => {
    const user = service.getUserFromSessionToken(readSessionCookie(req));
    return service.getEventSquare(user);
  });

  app.get('/api/me/tournaments', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    return service.getMyTournaments(user);
  });

  app.post('/api/me/tournaments/archive', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const body = ArchiveMyTournamentsBodySchema.parse(req.body);
    return service.archiveMyTournaments(user, body);
  });

  app.get('/api/pulse', async () => service.getEcosystemPulse());

  // --- 13. v5 Club Ecosystem ---

  app.get('/api/clubs', async (req) => {
    const query = req.query as Record<string, string | undefined>;
    const viewer = service.getUserFromSessionToken(readSessionCookie(req));
    const recruiting =
      query.recruiting === 'true' || query.recruiting === '1' ? true : undefined;
    return service.listClubs(
      {
        q: query.q,
        region: query.region,
        recruiting,
      },
      viewer,
    );
  });

  app.get('/api/me/clubs', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    return service.getMyClubs(user);
  });

  app.get('/api/clubs/:clubId', async (req) => {
    const { clubId } = req.params as { clubId: string };
    const viewer = service.getUserFromSessionToken(readSessionCookie(req));
    return service.getClubDetail(clubId, viewer);
  });

  app.post('/api/clubs', async (req, reply) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const body = CreateClubBodySchema.parse(req.body);
    const result = await service.createClub(user, body);
    return reply.status(201).send(result);
  });

  app.patch('/api/clubs/:clubId', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { clubId } = req.params as { clubId: string };
    const body = UpdateClubBodySchema.parse(req.body ?? {});
    return service.updateClub(user, clubId, body);
  });

  app.post('/api/clubs/:clubId/announcements', async (req, reply) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { clubId } = req.params as { clubId: string };
    const body = CreateClubAnnouncementBodySchema.parse(req.body);
    const result = await service.createClubAnnouncement(user, clubId, body);
    return reply.status(201).send(result);
  });

  app.delete('/api/clubs/:clubId/announcements/:annId', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { clubId, annId } = req.params as { clubId: string; annId: string };
    return service.deleteClubAnnouncement(user, clubId, annId);
  });

  app.post('/api/clubs/:clubId/announcements/:annId/report', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { clubId, annId } = req.params as { clubId: string; annId: string };
    const body = ReportDiscussionBodySchema.parse(req.body ?? {});
    return service.reportClubAnnouncement(user, clubId, annId, body);
  });

  app.post('/api/clubs/:clubId/join-requests', async (req, reply) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { clubId } = req.params as { clubId: string };
    const body = CreateClubJoinRequestBodySchema.parse(req.body ?? {});
    const result = await service.createClubJoinRequest(user, clubId, body);
    return reply.status(201).send(result);
  });

  app.post('/api/clubs/:clubId/join-requests/:requestId/review', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { clubId, requestId } = req.params as { clubId: string; requestId: string };
    const body = ReviewClubJoinRequestBodySchema.parse(req.body);
    return service.reviewClubJoinRequest(user, clubId, requestId, body);
  });

  app.post('/api/clubs/:clubId/primary', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { clubId } = req.params as { clubId: string };
    return service.setPrimaryClub(user, clubId);
  });

  app.post('/api/clubs/:clubId/transfer-founder', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { clubId } = req.params as { clubId: string };
    const body = TransferFounderBodySchema.parse(req.body);
    return service.transferClubFounder(user, clubId, body);
  });

  app.post('/api/clubs/:clubId/leave', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { clubId } = req.params as { clubId: string };
    return service.leaveClub(user, clubId);
  });

  // --- 14. v5 Certified Referee Registry & Non-Custodial Witness Booking ---

  app.get('/api/referees/quiz', async () => service.getRefereeQuiz());

  app.get('/api/referees/me', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    return service.getMyRefereeDashboard(user);
  });

  app.get('/api/referees', async (req) => {
    const query = req.query as Record<string, string | undefined>;
    const availableOnly =
      query.availableOnly === 'true' || query.availableOnly === '1' ? true : undefined;
    return service.listReferees({
      district: query.district,
      minLevel: query.minLevel,
      availableOnly,
    });
  });

  app.post('/api/referees/apply', async (req, reply) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const body = ApplyRefereeBodySchema.parse(req.body);
    const result = await service.applyReferee(user, body);
    return reply.status(201).send(result);
  });

  app.patch('/api/referees/me/rate-card', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const body = UpdateRefereeRateCardBodySchema.parse(req.body ?? {});
    return service.updateRefereeRateCard(user, body);
  });

  app.post('/api/referees/bookings', async (req, reply) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const body = CreateWitnessBookingBodySchema.parse(req.body);
    const result = service.createWitnessBooking(user, body);
    return reply.status(201).send(result);
  });

  app.post('/api/referees/bookings/:bookingId/respond', async (req) => {
    const user = service.requireAuthUser(readSessionCookie(req));
    const { bookingId } = req.params as { bookingId: string };
    const body = RespondWitnessBookingBodySchema.parse(req.body);
    return service.respondWitnessBooking(user, bookingId, body);
  });

  if (staticSpa) {
    app.setNotFoundHandler((req, reply) => staticSpa.handleRequest(req, reply));
  }

  return { app, service, realtime, repository };
}
