import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  advanceBracketMatch,
  adviseTournamentFormat,
  appendMatchEvent,
  BracketOperationError,
  buildWizardRecommendation,
  canJudgeScoreTable,
  canManageClub,
  canTransferFounder,
  canViewDeckSnapshot,
  checkRefereeSelfMatchConflict,
  checkWitnessBookingConflict,
  collectDownstreamBracketMatchIds,
  COMMUNITY_TIER_POINTS,
  completeStadiumMatch,
  computeClubLeaderboard,
  computeMetagameReport,
  computeRefereeCertLevel,
  computeRoundRobinStandings,
  computeSwissStandings,
  computeTimedRankedStandings,
  computeUnifiedFinalRankings,
  computeVerifiedCommunityPoints,
  createBracket,
  createDeckRegistration,
  createDefaultGlicko2Rating,
  createPartSearchIndex,
  createStadiumPool,
  DEFAULT_PART_CATALOG,
  DEFAULT_TIMED_RANKED_OPTIONS,
  disambiguateDuplicateName,
  dispatchNextMatches,
  editBracketMatchResult,
  estimateTournamentMakespan,
  evaluateRoundAdvanceGuard,
  extractPlayerMatchHistory,
  findNextTimedRankedAssignments,
  forfeitBracketMatch,
  generateJoinCode,
  generateRoundRobinSchedule,
  getActiveDeckSnapshotForPhase,
  getLegalFormatsForCut,
  getLegalTopCutOptions,
  getReadyBracketMatches,
  getRequiredRemainingSlots,
  getWizardActiveSteps,
  gradeRefereeQuiz,
  groupPartsByMold,
  joinCodesMatch,
  lockPhase1Decks,
  lockPhase2Decks,
  normalizeJoinCode,
  normalizeWizardAnswers,
  OFFICIAL_PARTS_CATALOG,
  OFFICIAL_REFEREE_QUIZ,
  openPhase2UnlockWindow,
  pairSwissRound,
  reduceMatchEvents,
  REFEREE_QUIZ_PASS_THRESHOLD_PCT,
  renderPartSvgMarkup,
  resolvePhaseTargetScore,
  ROUND_ROBIN_MAX_PLAYERS,
  ROUND_ROBIN_MIN_PLAYERS,
  sanitizeDisplayName,
  sanitizeDisplayText,
  startStadiumMatch,
  submitDraftDeck,
  submitPhase2Deck,
  swapBracketSlots,
  updateGlicko2Ratings,
  validateClubSocialChannel,
  validateCombo,
  validateDeck3on3,
  validateMatchScoreSubmission,
  validateSafeHttpsUrl,
  wizardAnswersToTopCutConfig,
  type AdvantageType,
  type BeyComboInput,
  type BeyType,
  type BoutProvenance,
  type BracketFormat,
  type BracketMatchNode,
  type BracketSlotRef,
  type ClubLeaderboardRow,
  type ClubRole,
  type ClubSocialChannel,
  type ComboValidationResult,
  type CommunityEventTier,
  type Deck3on3Input,
  type Deck3on3ValidationResult,
  type DeckSlotIndex,
  type DeckVisibilityPolicy,
  type DirectElimByeWarning,
  type FinishType,
  type ForfeitSide,
  type Glicko2Rating,
  type GrandFinalsPolicy,
  type HardwareSlot,
  type HardwareTopology,
  type JudgeAssignedTables,
  type JudgeAssignment,
  type LeaderboardVerificationLevel,
  type LegalFormatsForCutResult,
  type LegalTopCutOptionsResult,
  type MakespanEstimate,
  type MatchEvent as DomainMatchEvent,
  type MatchHistoryInputRecord,
  type MatchLedgerConfig,
  type MatchSide,
  type MetagameTelemetryReport,
  type OpsAuditEntry,
  type OpsAuditEntryType,
  type PartCategory,
  type PartLine,
  type PartSynergyEntry,
  type PlayerDeckRegistration,
  type RatchetKind,
  type RefereeActivityStats,
  type RefereeCertLevel,
  type RefereeRateCard,
  type RoundAdvanceGuardResult,
  type RoundRobinMatchResult,
  type RoundRobinRound,
  type SanitizeDisplayNameOptions,
  type ScoreCorrectionRequest,
  type SegmentTelemetryReport,
  type SpinDirection,
  type SwissMatchResult,
  type SwissPairing,
  type TelemetryMatchRecord,
  type TimedRankedAssignment,
  type TimedRankedMatchDelta,
  type TimedRankedQueuePlayer,
  type TimedRankedQueueStatus,
  type TopCutConfig,
  type TournamentAdvisorReport,
  type TournamentMatchPhase,
  type WizardActiveStepsResult,
  type WizardAdjustment,
  type WizardAnswers,
  type WizardAnswersInput,
  type WizardRecommendationResult,
} from '@beyblade-x/domain';
import {
  assertValidWgs84,
  buildGlobeFeatureCollection,
  canPublishToGlobalGlobe,
  clusterGlobePins,
  createOrganizerProfile,
  createWeChatUgcModerationGate,
  DEFAULT_HEARTBEAT_TTL_MS,
  evaluateHeartbeatTtl,
  filterBlockedUserContent,
  IdempotentServerProcessor,
  isInsideMainlandChinaGcj02Zone,
  recordCompletedEventForTrustLadder,
  refreshPinHeartbeat,
  validateUgcReport,
  verifyOfficialShopForTrustLadder,
  type CommandSubmitAck,
  type ConflictRecord,
  type EventCatchupResponse,
  type GlobeFeatureCollection,
  type HexClusterCell,
  type MatchEvent as SyncMatchEvent,
  type OrganizerTrustTier,
  type SubmitCommandRequest,
  type TournamentPinStatus,
  type UgcBlockUserDto,
  type UgcModerationGateResult,
  type UgcReportDto,
  type UgcReportReason,
  type VenueFeatureTag,
  type WeChatSecurityHookClient,
} from '@beyblade-x-arena/sync-protocol';
import {
  ACCOUNT_LINK_CODE_TTL_MS,
  AuthRuntimeStore,
  createSessionRecord,
  deriveHandleFromEmail,
  dispatchOtpEmailViaCloudflare,
  dispatchOtpEmailViaResend,
  generateBladerId,
  generateSixDigitOtp,
  HANDLE_PATTERN,
  hasCloudflareEmailConfig,
  hasResendEmailConfig,
  hashPassword,
  hashSessionToken,
  isAppleReviewAccount,
  isWechatSyntheticEmail,
  normalizeEmail,
  normalizeHandleInput,
  OTP_TTL_SECONDS,
  resolveContributorBadge,
  SESSION_SLIDE_INTERVAL_MS,
  SESSION_TTL_MS,
  toAuthUserDto,
  validatePasswordStrength,
  validateReturnTo,
  verifyAppleReviewOtp,
  verifyPassword,
  type OtpRuntimeOptions,
} from './auth.js';
import type { RealtimeHub } from './realtime.js';
import {
  buildSyntheticBoutsForScore,
  createProductionInitialSnapshot,
  createSeedSnapshot,
  DECK_ARCHETYPES,
  inferRegionFromCountry,
} from './seed.js';
import {
  build520OpenDataStores,
  buildStoresGeoJson,
  haversineDistanceKm,
  type StoreGeoJsonFeatureCollection,
} from './stores-dataset.js';
import {
  build6ActiveSparringBeacons,
  buildSeedUsers,
} from './v2-seed.js';
import {
  buildDefaultJudges,
  buildSeedCommunityLeaderboard,
} from './v4-seed.js';
import {
  buildV5SeedClubs,
  buildV5SeedReferees,
  buildV5SeedUsers,
  REFEREE_SETTLEMENT_DISCLAIMER,
} from './v5-seed.js';
import type {
  AccountLinkCodeRecord,
  ArenaRepository,
  ArenaStoreSnapshot,
  ChampionDeckSnapshotDto,
  ClientReleasesInfo,
  AuthUserDto,
  ClubAnnouncementRecord,
  ClubDetailResponse,
  ClubJoinRequestRecord,
  ClubMemberRecord,
  ClubRecord,
  ClubSummaryItem,
  CommunityLeaderboardEntry,
  CommunityLeaderboardSubmission,
  DiscussionPost,
  DiscussionTargetType,
  EnrichedClubMember,
  EnrichedMatchState,
  EnrichedPlayerMatchHistoryCard,
  EnrichedRoundRobinStandingRow,
  EnrichedSwissStandingRow,
  EnrichedTimedRankedStandingRow,
  EnrichedUnifiedFinalRankingRow,
  EventLifecycleBucket,
  EventSquareItem,
  FilteredDeckRegistration,
  FinishRadar,
  GlickoLeaderboardEntry,
  GlobalTournamentPin,
  HiddenEventRef,
  HonestEcosystemPulseResponse,
  JoinPreviewResponse,
  LeaderboardRegionCode,
  LoadoutCombatStats,
  MatchLedgerRecord,
  MetaAppliedFilters,
  MoldGroupWithSvg,
  MyManagedEventItem,
  MyRegisteredEventItem,
  MyTournamentsHubResponse,
  OrganizerRecord,
  PartWithSvg,
  PlayerOperationalStatus,
  PublicBladerProfile,
  PulseActivityItem,
  RefereeDirectoryEntry,
  RefereeProfileRecord,
  SavedLoadout,
  SparringBeacon,
  StorageEngineKind,
  StoreDistrictFacet,
  StoreListing,
  StoreRegionCode,
  StoreType,
  StoreVerificationTier,
  SwissRoundRecord,
  TimedRankedActiveMatch,
  TimedRankedMatchRecord,
  TimedRankedQueueEntry,
  TournamentDetailResponse,
  TournamentPatch,
  TournamentPlayer,
  TournamentRecord,
  TournamentStartMode,
  TournamentSummary,
  TournamentVisibility,
  TournamentWaitlistEntry,
  UserAccount,
  WitnessBookingKind,
  WitnessBookingRecord,
  WitnessFeeSplitMode,
} from './types.js';

export class HttpServiceError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'HttpServiceError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

const RISKY_UGC_PATTERNS: ReadonlyArray<RegExp> = [
  /\[BLOCK_TEST\]/i,
  /\b(?:phishing|scam-link|buy-fake-qr)\b/i,
];

function createLocalWeChatSecurityClient(): WeChatSecurityHookClient {
  let traceCounter = 0;
  return {
    async msgSecCheck(req) {
      traceCounter += 1;
      const traceId = `wx-msgsec-${Date.now()}-${traceCounter}`;
      const isRisky = RISKY_UGC_PATTERNS.some((re) => re.test(req.content));
      return {
        errcode: 0,
        errmsg: 'ok',
        trace_id: traceId,
        result: {
          suggest: isRisky ? 'risky' : 'pass',
          label: isRisky ? 20002 : 100,
        },
      };
    },
    async mediaCheckAsync() {
      traceCounter += 1;
      return {
        errcode: 0,
        errmsg: 'ok',
        trace_id: `wx-mediasec-${Date.now()}-${traceCounter}`,
      };
    },
  };
}

function toDomainSlot(slot: number): DeckSlotIndex {
  if (slot === 0) return 1;
  if (slot === 1) return 2;
  if (slot === 2) return 3;
  return 3;
}

function translateSyncEventToDomainEvent(
  syncEvent: SyncMatchEvent,
  config: MatchLedgerConfig,
): DomainMatchEvent {
  const base = {
    eventId: syncEvent.commandId,
    seq: syncEvent.matchVersion,
    matchId: syncEvent.matchId,
    timestamp: new Date(syncEvent.serverTs).toISOString(),
    actorId: syncEvent.actorId,
  };
  const payload = syncEvent.payload;

  switch (payload.type) {
    case 'RECORD_BOUT':
      return {
        ...base,
        type: 'BOUT_RECORDED',
        winnerSide: payload.winnerSide,
        finishType: payload.finishType,
        p1Slot: toDomainSlot(payload.p1Slot),
        p2Slot: toDomainSlot(payload.p2Slot),
        p1DeckSnapshotId: config.p1DeckSnapshotId,
        p2DeckSnapshotId: config.p2DeckSnapshotId,
      };
    case 'PENALTY':
      return {
        ...base,
        type: 'PENALTY',
        penalizedSide: payload.targetSide,
        pointsAwardedToOpponent: payload.pointsAwardedToOpponent,
        reason: payload.reason || 'Judge penalty',
      };
    case 'RELAUNCH':
      return {
        ...base,
        type: 'RELAUNCH',
        p1Slot: 1,
        p2Slot: 1,
        reason: payload.reason || 'Relaunch',
      };
    case 'UNDO_LAST':
      return {
        ...base,
        type: 'UNDO_LAST',
        targetEventId: payload.targetCommandId || undefined,
        reason: 'Undo last scoring action',
      };
    case 'CONFIRM_MATCH':
      return {
        ...base,
        type: 'MATCH_CONFIRMED',
        confirmedByRole:
          syncEvent.actorRole === 'HEAD_JUDGE' || syncEvent.actorRole === 'ORGANIZER'
            ? 'HEAD_JUDGE'
            : syncEvent.actorRole === 'PLAYER'
              ? 'PLAYER'
              : 'JUDGE',
      };
    case 'JUDGE_OVERRIDE': {
      const derivedWinner: MatchSide | null =
        payload.winnerSide ??
        (payload.overrideScoreP1 > payload.overrideScoreP2
          ? 'P1'
          : payload.overrideScoreP2 > payload.overrideScoreP1
            ? 'P2'
            : null);
      return {
        ...base,
        type: 'JUDGE_OVERRIDE',
        p1Score: payload.overrideScoreP1,
        p2Score: payload.overrideScoreP2,
        winnerSide: derivedWinner,
        reason: payload.reason || 'Head judge override',
      };
    }
  }
}

function lanePriority(lane: 'UPPER' | 'LOWER' | 'FINALS'): number {
  if (lane === 'FINALS') return 100;
  if (lane === 'UPPER') return 80;
  return 60;
}

function slugifyId(text: string): string {
  const ascii = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 28);
  const suffix = Math.random().toString(36).slice(2, 7);
  return ascii ? `${ascii}-${suffix}` : `evt-${Date.now().toString(36)}-${suffix}`;
}

export class ArenaService {
  private readonly repository: ArenaRepository;
  private readonly realtime: RealtimeHub;
  private readonly authRuntime: AuthRuntimeStore;
  private readonly startedAtMs: number;
  private readonly partSearchIndex = createPartSearchIndex(OFFICIAL_PARTS_CATALOG);
  private readonly partsWithSvgMap = new Map<string, PartWithSvg>();
  private readonly ugcModerationGate = createWeChatUgcModerationGate(
    createLocalWeChatSecurityClient(),
    'SERVER',
  );

  private store!: ArenaStoreSnapshot;
  private processor!: IdempotentServerProcessor;
  private readonly conflictsById = new Map<string, ConflictRecord>();
  private readonly conflictByCommandId = new Map<string, ConflictRecord>();
  private conflictIdHighWater = 0;

  constructor(
    repository: ArenaRepository,
    realtime: RealtimeHub,
    otpOptions?: OtpRuntimeOptions,
  ) {
    this.repository = repository;
    this.realtime = realtime;
    this.authRuntime = new AuthRuntimeStore(otpOptions);
    this.startedAtMs = Date.now();

    for (const part of OFFICIAL_PARTS_CATALOG) {
      this.partsWithSvgMap.set(part.id, {
        ...part,
        svgMarkup: renderPartSvgMarkup(part, 64),
      });
    }

    this.loadOrSeed();
  }

  isProductionSeedMode(): boolean {
    return (process.env.SEED_MODE ?? '').trim().toLowerCase() === 'production';
  }

  isDemoLoginEnabled(): boolean {
    if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_LOGIN !== 'true') {
      return false;
    }
    return !this.isProductionSeedMode() || process.env.ALLOW_DEMO_LOGIN === 'true';
  }

  private ensureV2Collections(): void {
    const nowUtc = Date.now();
    const isProdSeed = this.isProductionSeedMode();

    if (!this.store.users) {
      this.store.users = isProdSeed ? {} : buildV5SeedUsers(buildSeedUsers(nowUtc), nowUtc);
    } else if (!isProdSeed) {
      if (Object.keys(this.store.users).length === 0) {
        this.store.users = buildV5SeedUsers(buildSeedUsers(nowUtc), nowUtc);
      } else if (!this.store.users['bld_hk_benj'] || !this.store.users['bld_hk_qa_player']) {
        this.store.users = buildV5SeedUsers(this.store.users, nowUtc);
      }
    }
    if (!this.store.sessions) {
      this.store.sessions = {};
    }
    if (!this.store.accountLinkCodes) {
      this.store.accountLinkCodes = {};
    }
    if (!this.store.stores || this.store.stores.length === 0) {
      this.store.stores = build520OpenDataStores(nowUtc);
    } else if (this.store.stores.length < 500) {
      // Upgrade legacy v2 24-store snapshots cleanly while preserving user-submitted / verified entries
      const seeded520 = build520OpenDataStores(nowUtc);
      const existingById = new Map(this.store.stores.map((s) => [s.storeId, s]));
      const merged: StoreListing[] = [];
      for (const s of seeded520) {
        const existing = existingById.get(s.storeId);
        if (existing) {
          merged.push({
            ...s,
            ...existing,
            verificationTier: existing.verificationTier ?? s.verificationTier,
            dataSource: existing.dataSource ?? s.dataSource,
            licenseAttribution: existing.licenseAttribution ?? s.licenseAttribution,
            stockVerifications: existing.stockVerifications ?? s.stockVerifications,
          });
          existingById.delete(s.storeId);
        } else {
          merged.push(s);
        }
      }
      for (const custom of existingById.values()) {
        merged.push(custom);
      }
      this.store.stores = merged;
    }
    if (!this.store.sparringBeacons) {
      this.store.sparringBeacons = isProdSeed ? [] : build6ActiveSparringBeacons(nowUtc);
    } else if (!isProdSeed && this.store.sparringBeacons.length === 0) {
      this.store.sparringBeacons = build6ActiveSparringBeacons(nowUtc);
    }
    if (!this.store.leaderboardEntries) {
      this.store.leaderboardEntries = isProdSeed ? [] : buildSeedCommunityLeaderboard();
    } else if (!isProdSeed && this.store.leaderboardEntries.length === 0) {
      this.store.leaderboardEntries = buildSeedCommunityLeaderboard();
    }
    if (!this.store.leaderboardPendingSubmissions) {
      this.store.leaderboardPendingSubmissions = [];
    }
    if (!this.store.clubs || (!isProdSeed && this.store.clubs.length === 0)) {
      if (isProdSeed) {
        this.store.clubs = [];
        this.store.clubMembers = this.store.clubMembers ?? [];
        this.store.clubAnnouncements = this.store.clubAnnouncements ?? [];
        this.store.clubJoinRequests = this.store.clubJoinRequests ?? [];
      } else {
        const seededClubs = buildV5SeedClubs(nowUtc);
        this.store.clubs = seededClubs.clubs;
        this.store.clubMembers = seededClubs.clubMembers;
        this.store.clubAnnouncements = seededClubs.clubAnnouncements;
        this.store.clubJoinRequests = seededClubs.clubJoinRequests;
      }
    } else {
      if (!this.store.clubMembers) this.store.clubMembers = [];
      if (!this.store.clubAnnouncements) this.store.clubAnnouncements = [];
      if (!this.store.clubJoinRequests) this.store.clubJoinRequests = [];
    }
    if (!this.store.refereeProfiles || (!isProdSeed && this.store.refereeProfiles.length === 0)) {
      if (isProdSeed) {
        this.store.refereeProfiles = [];
        this.store.witnessBookings = this.store.witnessBookings ?? [];
      } else {
        const seededRefs = buildV5SeedReferees(nowUtc);
        this.store.refereeProfiles = seededRefs.refereeProfiles;
        if (!this.store.witnessBookings || this.store.witnessBookings.length === 0) {
          this.store.witnessBookings = seededRefs.witnessBookings;
        }
      }
    } else if (!this.store.witnessBookings) {
      this.store.witnessBookings = [];
    }

    // Backfill v3/v4/v5 seeded multi-city tournaments only in demo/dev mode
    if (!isProdSeed) {
      const requiredSeededTournamentIds = [
        'hk-kt-rr-6',
        'hk-mk-ranked-live',
        'hk-wc-cx-open',
        'hk-momo-s1-18',
        'hk-ux10-ranked-19',
        'jp-akiba-16u8l',
        'th-bkk-gp-64',
        'tw-tpe-open-32',
        'cn-sz-open-32',
        'kr-seoul-gp-32',
      ];
      const missingAnySeededTournament = requiredSeededTournamentIds.some(
        (tid) => !this.store.tournaments[tid],
      );
      const hasUnlinkedLivePin = Object.values(this.store.globePins).some(
        (pin) => pin.status === 'LIVE_PULSING' && !pin.tournamentId,
      );
      if (missingAnySeededTournament || hasUnlinkedLivePin) {
        const fresh = createSeedSnapshot(nowUtc);
        for (const tid of requiredSeededTournamentIds) {
          if (!this.store.tournaments[tid] && fresh.tournaments[tid]) {
            this.store.tournaments[tid] = fresh.tournaments[tid]!;
          }
        }
        for (const [pinId, freshPin] of Object.entries(fresh.globePins)) {
          const existingPin = this.store.globePins[pinId];
          if (!existingPin) {
            this.store.globePins[pinId] = freshPin;
          } else if (freshPin.tournamentId && !existingPin.tournamentId) {
            this.store.globePins[pinId] = {
              ...existingPin,
              name: freshPin.name,
              localeNames: freshPin.localeNames,
              checkedInPlayers: freshPin.checkedInPlayers,
              maxPlayers: freshPin.maxPlayers,
              tournamentId: freshPin.tournamentId,
              joinCode: freshPin.joinCode,
            };
          }
        }
        for (const [pid, rating] of Object.entries(fresh.glickoRatings)) {
          if (!this.store.glickoRatings[pid]) {
            this.store.glickoRatings[pid] = rating;
          }
        }
      }
    }

    // Backfill v2/v4 metadata on any legacy tournament records loaded from disk
    for (const t of Object.values(this.store.tournaments)) {
      if (!t.joinCode) {
        t.joinCode =
          t.id === 'hk-mk-gp-35'
            ? 'MK35-X9A2'
            : t.id === 'hk-ssp-afl-32'
              ? 'SSP8-K4M7'
              : generateJoinCode(t.countryCode || 'BXA');
      }
      if (t.id === 'hk-mk-gp-35' && !t.organizerBladerId) {
        t.organizerBladerId = 'bld_hk_nam_mk';
      }
      if (t.id === 'hk-mk-gp-35') {
        for (const p of t.players) {
          if (p.playerId === 'hk-mk-gp-35-p10') {
            p.handle = 'nam_mk';
            p.bladerId = p.bladerId ?? 'bld_hk_nam_mk';
          } else if (p.playerId === 'hk-mk-gp-35-p13') {
            p.handle = 'qa_player';
            p.name = '阿朗 Participant';
            p.bladerId = p.bladerId ?? 'bld_hk_qa_player';
            p.userId = p.userId ?? 'bld_hk_qa_player';
          } else if (p.playerId === 'hk-mk-gp-35-p23') {
            p.handle = 'lamh_hk';
            p.bladerId = p.bladerId ?? 'bld_hk_lamh';
          } else if (p.playerId === 'hk-mk-gp-35-p03') {
            p.handle = 'tokyomo_jp';
            p.name = '東京阿莫 Tomo';
            p.bladerId = p.bladerId ?? 'bld_jp_tokyomo';
          }
        }
      }
      if (t.id === 'hk-momo-s1-18') {
        for (const p of t.players) {
          if (p.playerId === 'hk-momo-s1-18-p13') {
            p.handle = 'qa_player';
            p.name = '阿朗 Participant';
            p.bladerId = p.bladerId ?? 'bld_hk_qa_player';
            p.userId = p.userId ?? 'bld_hk_qa_player';
          }
        }
      }
      if (!t.visibility) {
        t.visibility = 'PUBLIC_GLOBE';
      }
      if (!t.seatCap) {
        t.seatCap = Math.max(t.players.length, 32);
      }
      if (!Array.isArray(t.waitlist)) {
        t.waitlist = [];
      }
      if (t.checkInDeadline === undefined) {
        t.checkInDeadline = null;
      }
      if (t.onSiteFeeNote === undefined) {
        t.onSiteFeeNote = null;
      }
      if (!Array.isArray(t.judges) || t.judges.length === 0) {
        t.judges = buildDefaultJudges(t.createdAt, t.organizerBladerId ?? null);
      } else {
        const head = t.judges.find((j) => j.role === 'HEAD_JUDGE');
        if (head && !head.bladerId && t.organizerBladerId) {
          head.bladerId = t.organizerBladerId;
        }
      }
      if (!Array.isArray(t.correctionRequests)) {
        t.correctionRequests = [];
      }
      if (t.entryStage === 'ROUND_ROBIN') {
        if (!Array.isArray(t.roundRobinRounds)) t.roundRobinRounds = [];
        if (!Array.isArray(t.roundRobinResults)) t.roundRobinResults = [];
      }
      if (t.entryStage === 'TIMED_RANKED_TO_TOPCUT') {
        if (!t.timedRankedQueue) t.timedRankedQueue = {};
        for (const p of t.players) {
          if (!t.timedRankedQueue[p.playerId]) {
            t.timedRankedQueue[p.playerId] = {
              status: p.droppedAfterRound !== null ? 'DROPPED' : 'IDLE',
              queuedAtMs: null,
              activeMatchId: null,
              activeTableNumber: null,
            };
          }
        }
        if (!Array.isArray(t.timedRankedActiveMatches)) {
          t.timedRankedActiveMatches = [];
        }
      }
    }

    // Keep globe pin heartbeats fresh on cold boot for pins backed by active in-progress tournaments
    for (const [pinId, pin] of Object.entries(this.store.globePins)) {
      if (this.isActiveLiveTournament(pin.tournamentId)) {
        this.store.globePins[pinId] = {
          ...pin,
          status: 'LIVE_PULSING',
          lastHeartbeatAtUtc: nowUtc,
        };
      }
    }
  }

  private isActiveLiveTournament(tournamentId?: string): boolean {
    if (!tournamentId) return false;
    const t = this.store.tournaments[tournamentId];
    if (!t) return false;
    return (
      t.status === 'SWISS' ||
      t.status === 'PHASE_2_UNLOCK_WINDOW' ||
      t.status === 'TOPCUT'
    );
  }

  private loadOrSeed(): void {
    const existing = this.repository.load();
    if (existing) {
      this.store = existing;
      this.ensureV2Collections();
      this.rehydrateProcessorFromStore();
    } else {
      this.resetToSeed();
    }
    this.applyCleanSlateCutoverIfNeeded();
  }

  private getConfiguredCleanSlateCutoverId(): string | null {
    const raw = process.env.CLEAN_SLATE_CUTOVER_ID?.trim();
    return raw ? raw : null;
  }

  private applyCleanSlateCutoverIfNeeded(): void {
    const targetId = this.getConfiguredCleanSlateCutoverId();
    if (!targetId || !this.isProductionSeedMode()) {
      return;
    }
    if (this.store.cleanSlateCutoverId === targetId) {
      return;
    }
    this.resetToSeed();
    this.store.cleanSlateCutoverId = targetId;
    this.persist();
  }

  private rehydrateProcessorFromStore(): void {
    this.processor = new IdempotentServerProcessor(() => Date.now());
    const ordered = [...this.store.syncEvents].sort((a, b) => a.eventSeq - b.eventSeq);
    for (const ev of ordered) {
      const actualVersion = this.processor.getMatchVersion(ev.tournamentId, ev.matchId);
      this.processor.submitCommand({
        commandId: ev.commandId,
        tournamentId: ev.tournamentId,
        matchId: ev.matchId,
        expectedVersion: actualVersion,
        actorId: ev.actorId,
        actorRole: ev.actorRole,
        payload: ev.payload,
        clientTs: ev.clientTs,
      });
    }

    this.conflictsById.clear();
    this.conflictByCommandId.clear();
    this.conflictIdHighWater = 0;
    for (const persisted of this.store.conflicts ?? []) {
      const copy = structuredClone(persisted);
      this.conflictsById.set(copy.conflictId, copy);
      this.conflictByCommandId.set(copy.commandId, copy);
      const match = /^conflict-(\d+)$/.exec(copy.conflictId);
      if (match?.[1]) {
        const parsed = Number.parseInt(match[1], 10);
        if (Number.isFinite(parsed) && parsed > this.conflictIdHighWater) {
          this.conflictIdHighWater = parsed;
        }
      }
    }
  }

  private getAllConflictsForTournament(tournamentId?: string): ConflictRecord[] {
    const all = Array.from(this.conflictsById.values());
    return tournamentId ? all.filter((c) => c.tournamentId === tournamentId) : all;
  }

  private getOpenConflictsForTournament(tournamentId?: string): ConflictRecord[] {
    return this.getAllConflictsForTournament(tournamentId).filter((c) => c.status === 'OPEN');
  }

  private persist(): void {
    this.store.updatedAt = new Date().toISOString();
    this.store.conflicts = Array.from(this.conflictsById.values());
    this.repository.save(this.store);
  }

  resetToSeed(): {
    ok: true;
    tournaments: number;
    globePins: number;
    discussions: number;
    eventSeq: number;
  } {
    this.authRuntime.clear();
    this.store = this.isProductionSeedMode()
      ? createProductionInitialSnapshot(Date.now())
      : createSeedSnapshot(Date.now());
    this.ensureV2Collections();
    this.rehydrateProcessorFromStore();
    // Synchronize stored syncEvents with processor-assigned eventSeqs
    const allProcessorEvents: SyncMatchEvent[] = [];
    for (const tid of Object.keys(this.store.tournaments)) {
      allProcessorEvents.push(...this.processor.getEventsAfter(tid, 0, 5000).events);
    }
    this.store.syncEvents = allProcessorEvents;
    const resetRepo = this.repository as ArenaRepository & {
      markResetTimestamp?: (iso?: string) => void;
    };
    resetRepo.markResetTimestamp?.(new Date().toISOString());
    const cutoverId = this.isProductionSeedMode() ? this.getConfiguredCleanSlateCutoverId() : null;
    if (cutoverId) {
      this.store.cleanSlateCutoverId = cutoverId;
    }
    this.persist();
    return {
      ok: true,
      tournaments: Object.keys(this.store.tournaments).length,
      globePins: Object.keys(this.store.globePins).length,
      discussions: this.store.discussions.length,
      eventSeq: this.processor.getLatestSeq(),
    };
  }

  executeAdminCleanSlate(confirmPhrase: string): {
    ok: true;
    tournaments: number;
    users: number;
    clubs: number;
    stores: number;
    cleanSlateCutoverId: string | null;
  } {
    if (confirmPhrase.trim() !== 'CLEAN_SLATE_KEEP_STORES') {
      throw new HttpServiceError(
        400,
        'CLEAN_SLATE_CONFIRM_REQUIRED',
        'Confirmation phrase CLEAN_SLATE_KEEP_STORES is required.',
      );
    }
    this.authRuntime.clear();
    this.store = createProductionInitialSnapshot(Date.now());
    this.rehydrateProcessorFromStore();
    this.store.syncEvents = [];
    const cutoverId = this.getConfiguredCleanSlateCutoverId() ?? `manual-${new Date().toISOString()}`;
    this.store.cleanSlateCutoverId = cutoverId;
    const resetRepo = this.repository as ArenaRepository & {
      markResetTimestamp?: (iso?: string) => void;
    };
    resetRepo.markResetTimestamp?.(new Date().toISOString());
    this.persist();
    return {
      ok: true,
      tournaments: Object.keys(this.store.tournaments).length,
      users: Object.keys(this.store.users ?? {}).length,
      clubs: (this.store.clubs ?? []).length,
      stores: (this.store.stores ?? []).length,
      cleanSlateCutoverId: cutoverId,
    };
  }

  private resolveClientReleases(): ClientReleasesInfo {
    const parsePositiveInt = (envVal: string | undefined, fallback: number): number => {
      const n = Number.parseInt((envVal ?? '').trim(), 10);
      return Number.isFinite(n) && n > 0 ? n : fallback;
    };

    let webVersion = (process.env.WEB_APP_VERSION ?? '').trim() || '1.1.0';
    let webBuildId = (process.env.WEB_BUILD_ID ?? '').trim();
    if (!webBuildId) {
      try {
        const hereDir = path.dirname(fileURLToPath(import.meta.url));
        const versionJsonPath = path.resolve(hereDir, '../../web/dist/version.json');
        if (fs.existsSync(versionJsonPath)) {
          const parsed = JSON.parse(fs.readFileSync(versionJsonPath, 'utf8')) as {
            buildId?: string;
            version?: string;
          };
          if (parsed.buildId) webBuildId = String(parsed.buildId);
          if (parsed.version && !process.env.WEB_APP_VERSION) webVersion = String(parsed.version);
        }
      } catch {
        // Non-fatal in unit tests or split-origin dev runs
      }
    }

    const minAndroidVersion = (process.env.MIN_ANDROID_VERSION ?? '').trim() || '1.0.0';
    const latestAndroidVersion =
      (process.env.LATEST_ANDROID_VERSION ?? '').trim() || '1.1.0';
    const minIosVersion = (process.env.MIN_IOS_VERSION ?? '').trim() || '1.0.0';
    const latestIosVersion = (process.env.LATEST_IOS_VERSION ?? '').trim() || '1.1.0';

    return {
      android: {
        minVersion: minAndroidVersion,
        minBuild: parsePositiveInt(process.env.MIN_ANDROID_BUILD, 1),
        latestVersion: latestAndroidVersion,
        latestBuild: parsePositiveInt(process.env.LATEST_ANDROID_BUILD, 16),
        downloadUrl:
          (process.env.ANDROID_APK_DOWNLOAD_URL ?? '').trim() ||
          'https://github.com/Slypy1111/beyblade-x-arena/releases/latest/download/BeybladeXArena-release.apk',
      },
      ios: {
        minVersion: minIosVersion,
        minBuild: parsePositiveInt(process.env.MIN_IOS_BUILD, 1),
        latestVersion: latestIosVersion,
        latestBuild: parsePositiveInt(process.env.LATEST_IOS_BUILD, 17),
        downloadUrl:
          (process.env.IOS_UPDATE_URL ?? '').trim() ||
          'https://apps.apple.com/app/testflight/id899247664',
      },
      web: {
        version: webVersion,
        buildId: webBuildId || 'dev',
      },
    };
  }

  // --- 1. Health ---

  getHealth(): {
    ok: true;
    version: string;
    uptimeMs: number;
    eventSeq: number;
    seedMode: 'production' | 'demo';
    demoLoginEnabled: boolean;
    cleanSlateCutoverId: string | null;
    minClientVersions: { ios: string; android: string; miniprogram: string };
    clientReleases: ClientReleasesInfo;
    storageEngine: StorageEngineKind;
    sqliteJournalMode: string | null;
    dbSizeBytes: number | null;
    tableCounts: Record<string, number> | null;
  } {
    const storageStats = this.repository.getStorageStats?.() ?? {
      storageEngine: 'memory' as const,
      sqliteJournalMode: null,
      dbSizeBytes: null,
      tableCounts: null,
    };
    const clientReleases = this.resolveClientReleases();
    return {
      ok: true,
      version: '0.1.0',
      uptimeMs: Date.now() - this.startedAtMs,
      eventSeq: this.processor.getLatestSeq(),
      seedMode: this.isProductionSeedMode() ? 'production' : 'demo',
      demoLoginEnabled: this.isDemoLoginEnabled(),
      cleanSlateCutoverId: this.store.cleanSlateCutoverId ?? null,
      minClientVersions: {
        ios: clientReleases.ios.minVersion,
        android: clientReleases.android.minVersion,
        miniprogram: '1.0.0',
      },
      clientReleases,
      storageEngine: storageStats.storageEngine,
      sqliteJournalMode: storageStats.sqliteJournalMode,
      dbSizeBytes: storageStats.dbSizeBytes,
      tableCounts: storageStats.tableCounts,
    };
  }

  // --- 2. Lightweight Parts Autocomplete & 3on3 Combo Validation ---

  searchParts(params: {
    q?: string;
    slot?: HardwareSlot;
    line?: PartLine;
    category?: PartCategory;
    beyType?: BeyType;
    spinDirection?: SpinDirection;
    ratchetKind?: RatchetKind;
    compatibleWith?: readonly string[];
    sort?: string;
    grouped?: boolean;
  }): {
    parts: PartWithSvg[];
    total: number;
    moldGroups?: MoldGroupWithSvg[];
    moldGroupCount?: number;
  } {
    const hits = this.partSearchIndex.search(params.q ?? '', {
      slot: params.slot,
      line: params.line,
      category: params.category,
      beyType: params.beyType,
      spinDirection: params.spinDirection,
      ratchetKind: params.ratchetKind,
      compatibleWithPartIds:
        params.compatibleWith && params.compatibleWith.length > 0
          ? params.compatibleWith
          : undefined,
    });

    let parts = hits
      .map((h) => this.partsWithSvgMap.get(h.part.id))
      .filter((p): p is PartWithSvg => p !== undefined);

    const sortMode = params.sort?.trim().toLowerCase();
    if (sortMode === 'weight_desc') {
      parts = [...parts].sort((a, b) => (b.weightGrams ?? 0) - (a.weightGrams ?? 0));
    } else if (sortMode === 'weight_asc') {
      parts = [...parts].sort((a, b) => (a.weightGrams ?? 999) - (b.weightGrams ?? 999));
    } else if (sortMode === 'code') {
      parts = [...parts].sort((a, b) =>
        (a.aliases.productCodes[0] ?? a.id).localeCompare(b.aliases.productCodes[0] ?? b.id),
      );
    } else if (sortMode === 'name') {
      parts = [...parts].sort((a, b) => a.aliases.en.localeCompare(b.aliases.en));
    } else if (sortMode === 'release_desc') {
      parts = [...parts].sort((a, b) =>
        (b.releaseDate ?? '0000-00-00').localeCompare(a.releaseDate ?? '0000-00-00'),
      );
    } else if (sortMode === 'release_asc') {
      parts = [...parts].sort((a, b) =>
        (a.releaseDate ?? '9999-99-99').localeCompare(b.releaseDate ?? '9999-99-99'),
      );
    }

    if (params.grouped) {
      const rawGroups = groupPartsByMold(parts);
      const moldGroups: MoldGroupWithSvg[] = rawGroups.map((g) => ({
        ...g,
        primaryPart: this.partsWithSvgMap.get(g.primaryPart.id)!,
        colorways: g.colorways
          .map((c) => this.partsWithSvgMap.get(c.id))
          .filter((p): p is PartWithSvg => p !== undefined),
      }));
      return {
        parts,
        total: parts.length,
        moldGroups,
        moldGroupCount: moldGroups.length,
      };
    }

    return {
      parts,
      total: parts.length,
    };
  }

  validateComboInput(
    input: BeyComboInput,
  ): ComboValidationResult & {
    requiredRemainingSlots: HardwareSlot[];
    topology: HardwareTopology;
  } {
    const result = validateCombo(input, DEFAULT_PART_CATALOG);
    const requiredRemainingSlots = getRequiredRemainingSlots(input.partIds, DEFAULT_PART_CATALOG);
    return {
      ...result,
      requiredRemainingSlots,
      topology: result.topology,
    };
  }

  validateDeckInput(input: Deck3on3Input): Deck3on3ValidationResult {
    return validateDeck3on3(input, DEFAULT_PART_CATALOG);
  }

  // --- 3. Global 3D Globe & Federated 3-Tier Trust Ladder ---

  getGlobeTournaments(params: {
    zoom?: number;
    status?: string;
    tier?: string;
    region?: string;
  }): {
    geojson: GlobeFeatureCollection;
    clusters: HexClusterCell[];
    events: GlobalTournamentPin[];
    organizers: OrganizerRecord[];
  } {
    const now = Date.now();
    const zoom = Number.isFinite(params.zoom) ? (params.zoom as number) : 2;
    const statusFilter = params.status?.trim().toUpperCase();
    const tierFilter = params.tier?.trim().toUpperCase();
    const regionFilter = params.region?.trim().toUpperCase();

    const evaluatedPins: GlobalTournamentPin[] = Object.values(this.store.globePins).map((pin) => {
      if (this.isActiveLiveTournament(pin.tournamentId)) {
        return {
          ...pin,
          status: 'LIVE_PULSING',
          lastHeartbeatAtUtc: now,
        };
      }
      const checked = evaluateHeartbeatTtl(pin, now);
      return {
        ...pin,
        status: checked.status,
      };
    });

    const filteredPins = evaluatedPins.filter((pin) => {
      if (statusFilter && statusFilter !== 'ALL' && pin.status !== statusFilter) {
        return false;
      }
      if (tierFilter && tierFilter !== 'ALL' && pin.trustTier !== tierFilter) {
        return false;
      }
      if (regionFilter && regionFilter !== 'ALL') {
        const matchRegion =
          pin.region.toUpperCase() === regionFilter ||
          pin.homeRegion.toUpperCase() === regionFilter ||
          pin.countryCode.toUpperCase() === regionFilter ||
          pin.city.toUpperCase().includes(regionFilter);
        if (!matchRegion) return false;
      }
      return true;
    });

    const geojson = buildGlobeFeatureCollection(filteredPins, now);
    const clusters = clusterGlobePins(filteredPins, zoom, now);

    const statusOrder: Record<TournamentPinStatus, number> = {
      LIVE_PULSING: 0,
      CHECK_IN: 1,
      REGISTRATION_OPEN: 2,
      UPCOMING: 3,
      COMPLETED: 4,
      STALE_DEMOTED: 5,
    };

    const events = filteredPins
      .filter((pin) =>
        tierFilter === 'TIER_0_LINK_ONLY' ? true : canPublishToGlobalGlobe(pin.trustTier),
      )
      .sort((a, b) => {
        const sDiff = statusOrder[a.status] - statusOrder[b.status];
        if (sDiff !== 0) return sDiff;
        return b.checkedInPlayers - a.checkedInPlayers;
      });

    const tierOrder: Record<OrganizerTrustTier, number> = {
      TIER_2_OFFICIAL_SHOP: 0,
      TIER_1_VERIFIED_TO: 1,
      TIER_0_LINK_ONLY: 2,
    };
    const organizers = Object.values(this.store.organizers).sort(
      (a, b) => tierOrder[a.tier] - tierOrder[b.tier] || b.completedEvents - a.completedEvents,
    );

    return { geojson, clusters, events, organizers };
  }

  applyOrganizer(input: {
    name: string;
    handle: string;
    city: string;
    countryCode: string;
    timezone: string;
    requestedTier: OrganizerTrustTier;
    venueAddress?: string;
    lat: number;
    lng: number;
    stadiumCount?: number;
    languages?: string[];
    hasBusinessDoc?: boolean;
    hasWalkthroughVideo?: boolean;
    verifiedCheckIns?: number;
    eventName?: string;
  }): {
    organizer: OrganizerRecord;
    pin: GlobalTournamentPin;
    publicOnGlobe: boolean;
    promoted: boolean;
    denialReason?: string;
  } {
    assertValidWgs84({ lng: input.lng, lat: input.lat });

    const now = Date.now();
    const organizerId = `org-${slugifyId(input.handle || input.name)}`;
    let profile = createOrganizerProfile(organizerId, input.name);
    let promoted = false;
    let denialReason: string | undefined;

    const venueTags: VenueFeatureTag[] = ['OFFICIAL_STADIUMS', 'THREE_ON_THREE'];
    if (input.hasBusinessDoc && input.hasWalkthroughVideo) {
      venueTags.push('CX_EXPAND_LEGAL');
    }

    if (input.requestedTier === 'TIER_2_OFFICIAL_SHOP') {
      const res = verifyOfficialShopForTrustLadder(profile, {
        businessDocVerified: Boolean(input.hasBusinessDoc),
        venueWalkthroughVideoVerified: Boolean(input.hasWalkthroughVideo),
        venueTags,
        timestampUtc: now,
      });
      profile = res.profile;
      promoted = res.promoted;
      denialReason = res.denialReason;
    } else if (input.requestedTier === 'TIER_1_VERIFIED_TO') {
      const checkIns =
        input.verifiedCheckIns !== undefined
          ? input.verifiedCheckIns
          : input.hasBusinessDoc
            ? 8
            : 0;
      const res = recordCompletedEventForTrustLadder(profile, {
        tournamentId: `verify-${organizerId}`,
        completionRate: checkIns >= 4 ? 1.0 : 0.0,
        verifiedCheckIns: checkIns,
        timestampUtc: now,
      });
      profile = res.profile;
      promoted = res.promoted;
      if (!promoted) {
        denialReason =
          'New organizers start at Tier 0 (Link-Only) until completing 1 tournament with >= 4 verified check-ins (or submitting venue documentation).';
      }
    }

    const countryCode = input.countryCode.toUpperCase();
    const languages =
      input.languages && input.languages.length > 0 ? input.languages : ['zh-HK', 'en'];
    const stadiumCount = Math.max(1, Math.min(32, input.stadiumCount ?? 4));

    const organizer: OrganizerRecord = {
      ...profile,
      name: input.name,
      handle: input.handle.startsWith('@') ? input.handle : `@${input.handle}`,
      city: input.city,
      countryCode,
      timezone: input.timezone,
      venueAddress: input.venueAddress,
      lat: input.lat,
      lng: input.lng,
      stadiumCount,
      languages,
    };

    this.store.organizers[organizerId] = organizer;

    const pinId = `pin-${slugifyId(input.eventName || input.name)}`;
    const insideMainland = isInsideMainlandChinaGcj02Zone(input.lng, input.lat);
    const pinName = input.eventName?.trim() || `${input.name} 3on3 Open`;

    const pin: GlobalTournamentPin = {
      id: pinId,
      name: pinName,
      localeNames: {
        en: pinName,
        'zh-HK': pinName,
      },
      location: { datum: 'WGS84', lng: input.lng, lat: input.lat },
      isoCountry: countryCode,
      ianaTimezone: input.timezone,
      organizerId,
      trustTier: organizer.tier,
      status: 'REGISTRATION_OPEN',
      startsAtUtc: now + 24 * 3_600_000,
      lastHeartbeatAtUtc: now,
      heartbeatTtlMs: DEFAULT_HEARTBEAT_TTL_MS,
      checkedInPlayers: 0,
      maxPlayers: Math.max(16, stadiumCount * 8),
      venueTags: organizer.venueTags,
      homeRegion: insideMainland ? 'CN_MAINLAND' : 'GLOBAL_HK',
      city: input.city,
      countryCode,
      timezone: input.timezone,
      lat: input.lat,
      lng: input.lng,
      venueAddress: input.venueAddress ?? `${input.city} Venue`,
      stadiumCount,
      languages,
      region: inferRegionFromCountry(countryCode),
      organizerName: organizer.name,
    };

    this.store.globePins[pinId] = pin;
    this.persist();

    return {
      organizer,
      pin,
      publicOnGlobe: canPublishToGlobalGlobe(organizer.tier),
      promoted,
      denialReason,
    };
  }

  heartbeatPin(pinId: string): { ok: true; pin: GlobalTournamentPin } {
    const existing = this.store.globePins[pinId];
    if (!existing) {
      throw new HttpServiceError(404, 'PIN_NOT_FOUND', `Globe pin "${pinId}" not found.`);
    }
    const refreshed = refreshPinHeartbeat(existing, Date.now());
    const updated: GlobalTournamentPin = {
      ...existing,
      status: refreshed.status,
      lastHeartbeatAtUtc: refreshed.lastHeartbeatAtUtc,
    };
    this.store.globePins[pinId] = updated;
    this.persist();
    return { ok: true, pin: updated };
  }

  // --- 4. Composable Multi-Phase Tournaments ---

  adviseTournament(params: {
    playerCount: number;
    swissRounds: number;
    topCutConfig: TopCutConfig;
  }): TournamentAdvisorReport {
    return adviseTournamentFormat(params);
  }

  adviseWizard(
    rawAnswers: Partial<WizardAnswersInput>,
    changedField?: keyof WizardAnswers,
  ): {
    answers: WizardAnswers;
    adjustments: WizardAdjustment[];
    autoSyncedNote: string | null;
    directElimByeWarning: DirectElimByeWarning | null;
    activeSteps: WizardActiveStepsResult;
    legalTopCutOptions: LegalTopCutOptionsResult;
    legalFormats: LegalFormatsForCutResult;
    topCutConfig: TopCutConfig | null;
    makespan: MakespanEstimate;
    recommendation: WizardRecommendationResult;
  } {
    const { answers, adjustments, autoSyncedNote } = normalizeWizardAnswers(
      rawAnswers,
      changedField,
    );
    const activeSteps = getWizardActiveSteps(answers);
    const legalTopCutOptions = getLegalTopCutOptions(answers.entryStage, answers.playerCount, {
      includeAdvancedCuts: answers.includeAdvancedCuts,
    });
    const legalFormats = getLegalFormatsForCut(
      answers.entryStage,
      answers.playerCount,
      answers.topCutSize,
    );
    const topCutConfig = wizardAnswersToTopCutConfig(answers);
    const makespan = estimateTournamentMakespan(answers);
    const recommendation = buildWizardRecommendation(rawAnswers, changedField);

    return {
      answers,
      adjustments,
      autoSyncedNote: autoSyncedNote ?? recommendation.autoSyncedNote ?? null,
      directElimByeWarning: recommendation.directElimByeWarning ?? null,
      activeSteps,
      legalTopCutOptions,
      legalFormats,
      topCutConfig,
      makespan,
      recommendation,
    };
  }

  private buildTournamentSummary(t: TournamentRecord): TournamentSummary {
    const org = this.store.organizers[t.organizerId];
    const isRoundRobin = t.entryStage === 'ROUND_ROBIN';
    const completedSwissMatches = isRoundRobin
      ? (t.roundRobinResults?.length ?? 0)
      : t.swissRoundRecords.reduce(
          (sum, r) => sum + r.results.filter((m) => !m.isBye).length,
          0,
        );
    const totalSwissMatches = isRoundRobin
      ? (t.roundRobinRounds ?? []).reduce((sum, r) => sum + r.pairings.length, 0)
      : Math.floor(t.players.length / 2) * t.swissRounds;
    const activeStadiumCount = t.stadiums.filter((s) => s.status !== 'IDLE').length;
    const checkedInCount = t.players.filter(
      (p) =>
        p.checkedIn !== false &&
        (t.status !== 'REGISTRATION_OPEN' || p.checkedIn === true),
    ).length;

    const championId =
      t.topCutBracket?.championId ??
      (isRoundRobin && t.status === 'COMPLETED'
        ? (this.computeEnrichedRoundRobinStandings(t)[0]?.playerId ?? null)
        : null);

    return {
      id: t.id,
      joinCode: t.joinCode,
      joinUrl: `/join/${t.joinCode}`,
      visibility: t.visibility ?? 'PUBLIC_GLOBE',
      name: t.name,
      city: t.city,
      countryCode: t.countryCode,
      timezone: t.timezone,
      venueAddress: t.venueAddress ?? null,
      lat: t.lat,
      lng: t.lng,
      status: t.status,
      currentPhase: t.currentPhase,
      entryStage: t.entryStage ?? 'SWISS_TO_TOPCUT',
      matchFormat: t.matchFormat ?? '3ON3_4_7',
      playerCount: t.players.length,
      seatCap: t.seatCap ?? Math.max(t.players.length, 32),
      waitlistCount: t.waitlist?.length ?? 0,
      checkedInCount,
      checkInDeadline: t.checkInDeadline ?? null,
      onSiteFeeNote: t.onSiteFeeNote ?? null,
      startsAt: t.startsAt ?? null,
      creationMode: t.creationMode ?? 'CUSTOM',
      registrationMode: t.registrationMode ?? 'ADVANCE_SIGNUP',
      clubId: t.clubId ?? null,
      eventTier: t.eventTier ?? null,
      storeId: t.storeId ?? null,
      makespanEstimate: t.makespanEstimate ?? null,
      swissRounds: t.swissRounds,
      currentSwissRound: t.currentSwissRound,
      completedSwissMatches,
      totalSwissMatches,
      topCutConfig: t.topCutConfig,
      deckVisibility: t.deckVisibility,
      stadiumCount: t.stadiumCount,
      activeStadiumCount,
      organizerId: t.organizerId,
      organizerName: org?.name ?? 'Community Organizer',
      trustTier: org?.tier ?? 'TIER_1_VERIFIED_TO',
      pinId: t.pinId,
      championId,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    };
  }

  listTournaments(options: { publicOnly?: boolean } = {}): { tournaments: TournamentSummary[] } {
    const featuredOrder = [
      'hk-mk-gp-35',
      'hk-ssp-afl-32',
      'hk-kt-rr-6',
      'hk-mk-ranked-live',
      'hk-wc-cx-open',
      'jp-akiba-16u8l',
      'hk-momo-s1-18',
      'hk-ux10-ranked-19',
      'tw-tpe-open-32',
      'th-bkk-gp-64',
      'cn-sz-open-32',
      'kr-seoul-gp-32',
    ];
    const all = Object.values(this.store.tournaments)
      .filter((t) =>
        options.publicOnly ? (t.visibility ?? 'PUBLIC_GLOBE') === 'PUBLIC_GLOBE' : true,
      )
      .map((t) => this.buildTournamentSummary(t))
      .sort((a, b) => {
        const idxA = featuredOrder.indexOf(a.id);
        const idxB = featuredOrder.indexOf(b.id);
        if (idxA !== -1 || idxB !== -1) {
          if (idxA === -1) return 1;
          if (idxB === -1) return -1;
          return idxA - idxB;
        }
        return b.createdAt.localeCompare(a.createdAt);
      });

    return { tournaments: all };
  }

  private normalizeStartsAtIso(raw: string | null | undefined, fallbackIso: string): string {
    if (typeof raw !== 'string') return fallbackIso;
    const trimmed = raw.trim();
    if (!trimmed) return fallbackIso;
    const parsed = Date.parse(trimmed);
    if (Number.isNaN(parsed)) {
      return fallbackIso;
    }
    return new Date(parsed).toISOString();
  }

  private generateUniqueJoinCode(prefixHint: string): string {
    const existing = new Set(
      Object.values(this.store.tournaments).map((t) => normalizeJoinCode(t.joinCode)),
    );
    for (let attempt = 0; attempt < 20; attempt++) {
      const candidate = generateJoinCode(prefixHint);
      if (!existing.has(normalizeJoinCode(candidate))) {
        return candidate;
      }
    }
    return generateJoinCode('BXA');
  }

  private resolveOrEnsureOrganizerForTournament(params: {
    requestedOrganizerId?: string;
    organizerBladerId?: string | null;
    city: string;
    countryCode: string;
    timezone: string;
    venueAddress?: string;
    lat: number;
    lng: number;
    stadiumCount: number;
  }): OrganizerRecord {
    if (!this.store.organizers) {
      this.store.organizers = {};
    }

    if (params.requestedOrganizerId) {
      const existingRequested = this.store.organizers[params.requestedOrganizerId];
      if (existingRequested) {
        return existingRequested;
      }
    }

    if (params.organizerBladerId) {
      const userOrgId = `org-user-${params.organizerBladerId}`;
      const existingUserOrg = this.store.organizers[userOrgId];
      if (existingUserOrg) {
        return existingUserOrg;
      }

      const user = this.getUsersMap()[params.organizerBladerId];
      const displayName =
        (user?.displayName && user.displayName.trim()) ||
        (user?.handle && user.handle.trim()) ||
        'Community Organizer';
      const rawHandle = (user?.handle && user.handle.trim()) || 'community_to';
      const baseProfile = createOrganizerProfile(userOrgId, displayName);
      const tier: OrganizerTrustTier =
        user?.trustTier === 'TIER_2_OFFICIAL_SHOP'
          ? 'TIER_2_OFFICIAL_SHOP'
          : 'TIER_1_VERIFIED_TO';

      const createdOrg: OrganizerRecord = {
        ...baseProfile,
        tier,
        venueTags: ['OFFICIAL_STADIUMS', 'THREE_ON_THREE'],
        name: displayName,
        handle: rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`,
        city: params.city,
        countryCode: params.countryCode,
        timezone: params.timezone,
        venueAddress: params.venueAddress ?? `${params.city} Arena`,
        lat: params.lat,
        lng: params.lng,
        stadiumCount: params.stadiumCount,
        languages: ['zh-HK', 'zh-CN', 'en'],
      };
      this.store.organizers[userOrgId] = createdOrg;
      return createdOrg;
    }

    if (!this.isProductionSeedMode() && this.store.organizers['org-hk-mk-official']) {
      return this.store.organizers['org-hk-mk-official'];
    }

    const fallbackOrgId = 'org-community-default';
    const existingFallback = this.store.organizers[fallbackOrgId];
    if (existingFallback) {
      return existingFallback;
    }

    const fallbackProfile = createOrganizerProfile(fallbackOrgId, 'Community Organizer');
    const fallbackOrg: OrganizerRecord = {
      ...fallbackProfile,
      tier: 'TIER_1_VERIFIED_TO',
      venueTags: ['OFFICIAL_STADIUMS', 'THREE_ON_THREE'],
      name: 'Community Organizer',
      handle: '@bxarena_community',
      city: params.city,
      countryCode: params.countryCode,
      timezone: params.timezone,
      venueAddress: params.venueAddress ?? `${params.city} Arena`,
      lat: params.lat,
      lng: params.lng,
      stadiumCount: params.stadiumCount,
      languages: ['zh-HK', 'zh-CN', 'en'],
    };
    this.store.organizers[fallbackOrgId] = fallbackOrg;
    return fallbackOrg;
  }

  private resolveTopCutConfigForTournament(params: {
    entryStage: string;
    targetPlayerCount: number;
    topCutFormat: BracketFormat;
    topCutUpperCount?: number;
    topCutLowerCount?: number;
    grandFinalsPolicy: GrandFinalsPolicy;
    advantageType?: AdvantageType;
    includeThirdPlace?: boolean;
    strictSizeCheck: boolean;
  }): TopCutConfig {
    const { entryStage, targetPlayerCount, topCutFormat, strictSizeCheck } = params;
    const isDirectElim = entryStage === 'DIRECT_ELIM';

    // Pure Single Round-Robin (no Top Cut playoff stage) cleanly permits 0U+0L
    if (
      entryStage === 'ROUND_ROBIN' &&
      params.topCutUpperCount === 0 &&
      (params.topCutLowerCount === undefined || params.topCutLowerCount === 0)
    ) {
      return {
        format: topCutFormat,
        upperCount: 0,
        lowerCount: 0,
        grandFinalsPolicy: params.grandFinalsPolicy,
        advantageType: params.advantageType ?? 'POINT_PLUS_ONE',
        ...(topCutFormat === 'SINGLE_ELIM' ? { includeThirdPlace: false } : {}),
      };
    }

    let upperCount = params.topCutUpperCount;
    let lowerCount = params.topCutLowerCount;

    if (topCutFormat === 'AFL_FINAL_EIGHT') {
      upperCount = 4;
      lowerCount = 4;
      if (isDirectElim && strictSizeCheck && targetPlayerCount !== 8) {
        throw new HttpServiceError(
          400,
          'INVALID_BRACKET_CONFIG',
          `AFL Final Eight direct elimination requires exactly 8 players (got ${targetPlayerCount}).`,
        );
      }
    } else if (topCutFormat === 'SPLIT_START_DE') {
      const validSplits = new Set(['2U+2L', '4U+4L', '4U+8L', '8U+8L']);
      if (upperCount === undefined || lowerCount === undefined) {
        if (isDirectElim) {
          if (targetPlayerCount === 4) {
            upperCount = 2;
            lowerCount = 2;
          } else if (targetPlayerCount === 8) {
            upperCount = 4;
            lowerCount = 4;
          } else if (targetPlayerCount === 12) {
            upperCount = 4;
            lowerCount = 8;
          } else if (targetPlayerCount === 16) {
            upperCount = 8;
            lowerCount = 8;
          } else if (strictSizeCheck) {
            throw new HttpServiceError(
              400,
              'INVALID_BRACKET_CONFIG',
              `SPLIT_START_DE direct elimination supports 4 (2U+2L), 8 (4U+4L), 12 (4U+8L), or 16 (8U+8L) players (got ${targetPlayerCount}).`,
            );
          } else if (targetPlayerCount >= 16) {
            upperCount = 8;
            lowerCount = 8;
          } else if (targetPlayerCount >= 8) {
            upperCount = 4;
            lowerCount = 4;
          } else {
            upperCount = 2;
            lowerCount = 2;
          }
        } else if (targetPlayerCount >= 36) {
          upperCount = 8;
          lowerCount = 8;
        } else if (targetPlayerCount >= 12) {
          upperCount = 4;
          lowerCount = 4;
        } else {
          upperCount = 2;
          lowerCount = 2;
        }
      }

      const splitKey = `${upperCount}U+${lowerCount}L`;
      if (!validSplits.has(splitKey)) {
        throw new HttpServiceError(
          400,
          'INVALID_TOPCUT_CONFIG',
          `Unsupported SPLIT_START_DE split "${splitKey}". Supported splits: 2U+2L, 4U+4L, 4U+8L, 8U+8L.`,
        );
      }

      const totalCut = upperCount + lowerCount;
      if (isDirectElim && strictSizeCheck && totalCut !== targetPlayerCount) {
        throw new HttpServiceError(
          400,
          'INVALID_BRACKET_CONFIG',
          `SPLIT_START_DE (${splitKey}) direct elimination requires exactly ${totalCut} players (got ${targetPlayerCount}).`,
        );
      }
    } else if (topCutFormat === 'DOUBLE_ELIM') {
      if (isDirectElim) {
        if (strictSizeCheck && (targetPlayerCount < 2 || targetPlayerCount > 16)) {
          throw new HttpServiceError(
            400,
            'INVALID_BRACKET_CONFIG',
            `DOUBLE_ELIM direct elimination supports 2..16 players (got ${targetPlayerCount}).`,
          );
        }
        upperCount = strictSizeCheck
          ? targetPlayerCount
          : Math.min(16, Math.max(2, upperCount ?? targetPlayerCount));
        lowerCount = 0;
      } else {
        if (upperCount === undefined) {
          upperCount =
            targetPlayerCount >= 36
              ? 16
              : targetPlayerCount >= 12
                ? 8
                : targetPlayerCount >= 4
                  ? 4
                  : 2;
        }
        lowerCount = 0;
        if (upperCount < 2 || upperCount > 16) {
          throw new HttpServiceError(
            400,
            'INVALID_TOPCUT_CONFIG',
            `DOUBLE_ELIM Top Cut supports 2..16 entrants (got ${upperCount}).`,
          );
        }
      }
    } else {
      // SINGLE_ELIM
      if (isDirectElim) {
        if (strictSizeCheck && (targetPlayerCount < 2 || targetPlayerCount > 128)) {
          throw new HttpServiceError(
            400,
            'INVALID_BRACKET_CONFIG',
            `SINGLE_ELIM direct elimination supports 2..128 players (got ${targetPlayerCount}).`,
          );
        }
        upperCount = strictSizeCheck
          ? targetPlayerCount
          : Math.min(128, Math.max(2, upperCount ?? targetPlayerCount));
        lowerCount = 0;
      } else {
        if (upperCount === undefined) {
          upperCount =
            targetPlayerCount >= 36
              ? 16
              : targetPlayerCount >= 12
                ? 8
                : targetPlayerCount >= 4
                  ? 4
                  : 2;
        }
        lowerCount = 0;
        if (upperCount < 2 || upperCount > 128) {
          throw new HttpServiceError(
            400,
            'INVALID_TOPCUT_CONFIG',
            `SINGLE_ELIM Top Cut supports 2..128 entrants (got ${upperCount}).`,
          );
        }
      }
    }

    const effectiveIncludeThirdPlace =
      topCutFormat === 'SINGLE_ELIM'
        ? upperCount >= 4 && (params.includeThirdPlace ?? true)
        : params.includeThirdPlace;

    return {
      format: topCutFormat,
      upperCount,
      lowerCount,
      grandFinalsPolicy: params.grandFinalsPolicy,
      advantageType: params.advantageType ?? 'POINT_PLUS_ONE',
      ...(effectiveIncludeThirdPlace !== undefined
        ? { includeThirdPlace: effectiveIncludeThirdPlace }
        : {}),
    };
  }

  createTournament(input: {
    name: string;
    city: string;
    countryCode: string;
    timezone: string;
    venueAddress?: string | null;
    lat: number;
    lng: number;
    stadiumCount: number;
    playerCount?: number;
    seatCap?: number;
    swissRounds: number;
    topCutFormat: BracketFormat;
    topCutUpperCount?: number;
    topCutLowerCount?: number;
    grandFinalsPolicy: GrandFinalsPolicy;
    advantageType?: AdvantageType;
    includeThirdPlace?: boolean;
    deckVisibility: DeckVisibilityPolicy;
    playerNames?: string[];
    organizerId?: string;
    organizerBladerId?: string | null;
    startMode?: TournamentStartMode;
    visibility?: TournamentVisibility;
    checkInDeadline?: string | null;
    onSiteFeeNote?: string | null;
    startsAt?: string | null;
    creationMode?: 'CUSTOM' | 'WIZARD';
    registrationMode?: 'ADVANCE_SIGNUP' | 'ONSITE_WALKIN';
    clubId?: string | null;
    eventTier?: CommunityEventTier | null;
    storeId?: string | null;
    entryStage?: string;
    matchFormat?: string;
    wizardConfig?: Record<string, unknown> | null;
    makespanEstimate?: Record<string, unknown> | null;
  }): TournamentDetailResponse & {
    id: string;
    joinCode: string;
    joinUrl: string;
    pin: GlobalTournamentPin;
  } {
    assertValidWgs84({ lng: input.lng, lat: input.lat });

    const cleanName = this.requireSanitizedDisplayName(
      input.name,
      { minLength: 1, maxLength: 160 },
      'name',
    );
    const cleanCity = this.requireSanitizedDisplayName(
      input.city,
      { minLength: 1, maxLength: 80 },
      'city',
    );
    const cleanVenueAddress =
      input.venueAddress !== undefined && input.venueAddress !== null
        ? sanitizeDisplayText(input.venueAddress, { maxLength: 240 }) || undefined
        : undefined;
    const cleanOnSiteFeeNote =
      input.onSiteFeeNote !== undefined && input.onSiteFeeNote !== null
        ? sanitizeDisplayText(input.onSiteFeeNote, { maxLength: 160 }) || null
        : null;

    const id = slugifyId(cleanName);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const stadiumCount = Math.max(1, Math.min(32, input.stadiumCount));
    if (input.playerCount !== undefined && (input.playerCount < 3 || input.playerCount > 256)) {
      throw new HttpServiceError(
        400,
        'INVALID_PLAYER_COUNT',
        `Tournament playerCount must be between 3 and 256 (got ${input.playerCount}).`,
      );
    }
    const targetPlayerCount = Math.max(
      2,
      Math.min(256, input.playerCount ?? input.seatCap ?? 32),
    );
    const seatCap = Math.max(
      2,
      Math.min(256, input.seatCap ?? input.playerCount ?? 32),
    );
    const swissRounds = Math.max(0, Math.min(10, input.swissRounds));
    const visibility: TournamentVisibility = input.visibility ?? 'PUBLIC_GLOBE';
    const startMode: TournamentStartMode = input.startMode ?? 'REGISTRATION_OPEN';
    const entryStage = input.entryStage ?? 'SWISS_TO_TOPCUT';
    const matchFormat = input.matchFormat ?? '3ON3_4_7';

    if (startMode === 'IMMEDIATE_DEMO' && targetPlayerCount < 3) {
      throw new HttpServiceError(
        400,
        'INVALID_PLAYER_COUNT',
        `Immediate tournament requires at least 3 players (got ${targetPlayerCount}).`,
      );
    }
    if (input.creationMode === 'WIZARD' && seatCap < 3) {
      throw new HttpServiceError(
        400,
        'INVALID_PLAYER_COUNT',
        `Wizard tournament requires at least 3 seats (got ${seatCap}).`,
      );
    }

    if (entryStage === 'ROUND_ROBIN') {
      const rrSizeCheck = startMode === 'IMMEDIATE_DEMO' ? targetPlayerCount : seatCap;
      if (rrSizeCheck < ROUND_ROBIN_MIN_PLAYERS || rrSizeCheck > ROUND_ROBIN_MAX_PLAYERS) {
        throw new HttpServiceError(
          400,
          'INVALID_ROUND_ROBIN_SIZE',
          `Single Round-Robin supports ${ROUND_ROBIN_MIN_PLAYERS}..${ROUND_ROBIN_MAX_PLAYERS} players (got ${rrSizeCheck}).`,
        );
      }
    }

    const topCutConfig = this.resolveTopCutConfigForTournament({
      entryStage,
      targetPlayerCount: startMode === 'IMMEDIATE_DEMO' ? targetPlayerCount : seatCap,
      topCutFormat: input.topCutFormat,
      topCutUpperCount: input.topCutUpperCount,
      topCutLowerCount: input.topCutLowerCount,
      grandFinalsPolicy: input.grandFinalsPolicy,
      advantageType: input.advantageType,
      includeThirdPlace: input.includeThirdPlace,
      strictSizeCheck: startMode === 'IMMEDIATE_DEMO',
    });

    const countryCode = input.countryCode.toUpperCase();
    const prefixHint = `${countryCode}${String(seatCap).slice(0, 2)}`;
    const joinCode = this.generateUniqueJoinCode(prefixHint);

    const org = this.resolveOrEnsureOrganizerForTournament({
      requestedOrganizerId: input.organizerId,
      organizerBladerId: input.organizerBladerId,
      city: cleanCity,
      countryCode,
      timezone: input.timezone,
      venueAddress: cleanVenueAddress,
      lat: input.lat,
      lng: input.lng,
      stadiumCount,
    });
    const organizerId = org.organizerId;
    const pinId = `pin-${id}`;
    const insideMainland = isInsideMainlandChinaGcj02Zone(input.lng, input.lat);

    let players: TournamentPlayer[] = [];
    let regs: PlayerDeckRegistration[] = [];
    const matchLedgers: Record<string, MatchLedgerRecord> = {};
    const swissRoundRecords: SwissRoundRecord[] = [];
    let roundRobinRounds: RoundRobinRound[] | undefined =
      entryStage === 'ROUND_ROBIN' ? [] : undefined;
    const roundRobinResults: RoundRobinMatchResult[] | undefined =
      entryStage === 'ROUND_ROBIN' ? [] : undefined;
    const timedRankedConfig =
      entryStage === 'TIMED_RANKED_TO_TOPCUT'
        ? {
            initialRating: DEFAULT_TIMED_RANKED_OPTIONS.initialRating,
            maxDelta: DEFAULT_TIMED_RANKED_OPTIONS.maxDelta,
            minValidMatches: DEFAULT_TIMED_RANKED_OPTIONS.minValidMatches,
            durationMinutes: 90,
          }
        : null;
    const timedRankedMatches =
      entryStage === 'TIMED_RANKED_TO_TOPCUT' ? [] : undefined;
    const timedRankedQueue: Record<string, TimedRankedQueueEntry> | undefined =
      entryStage === 'TIMED_RANKED_TO_TOPCUT' ? {} : undefined;
    const timedRankedActiveMatches: TimedRankedActiveMatch[] | undefined =
      entryStage === 'TIMED_RANKED_TO_TOPCUT' ? [] : undefined;
    let stadiums = createStadiumPool(
      Array.from({ length: stadiumCount }, (_, i) => ({
        stadiumId: `${id}-S${i + 1}`,
        name: `Stadium ${i + 1}`,
      })),
    );
    let status: TournamentRecord['status'] = 'REGISTRATION_OPEN';
    let currentPhase: TournamentRecord['currentPhase'] = 'PHASE_1_SWISS';
    let topCutBracket: TournamentRecord['topCutBracket'] = null;
    let effectiveSwissRounds =
      entryStage === 'TIMED_RANKED_TO_TOPCUT' ||
      entryStage === 'ROUND_ROBIN' ||
      entryStage === 'DIRECT_ELIM'
        ? 0
        : Math.max(1, swissRounds);
    let currentSwissRound = 0;

    if (startMode === 'IMMEDIATE_DEMO') {
      status = 'SWISS';
      const providedNames = input.playerNames ?? [];
      const usedWalkInNames: string[] = [];
      players = Array.from({ length: targetPlayerCount }, (_, idx) => {
        const rawProvided = providedNames[idx];
        const parsedProvided =
          typeof rawProvided === 'string'
            ? sanitizeDisplayName(rawProvided, { minLength: 1, maxLength: 60 })
            : null;
        const baseName =
          parsedProvided && parsedProvided.ok
            ? parsedProvided.value
            : `陀螺手 #${String(idx + 1).padStart(2, '0')}`;
        const name = disambiguateDuplicateName(baseName, usedWalkInNames);
        usedWalkInNames.push(name);
        return {
          playerId: `${id}-p${String(idx + 1).padStart(2, '0')}`,
          name,
          handle: `blader_${String(idx + 1).padStart(2, '0')}`,
          initialSeed: idx + 1,
          droppedAfterRound: null,
          checkedIn: true,
          checkedInAt: nowIso,
          checkInTicketCode: `CHK-${joinCode.slice(0, 4)}-${String(idx + 1).padStart(2, '0')}`,
          registeredAt: nowIso,
        };
      });

      regs = players.map((p, idx) => {
        const reg = createDeckRegistration({
          registrationId: `reg-${p.playerId}`,
          tournamentId: id,
          playerId: p.playerId,
          visibilityPolicy: input.deckVisibility,
        });
        const arch = DECK_ARCHETYPES[idx % DECK_ARCHETYPES.length]!;
        return submitDraftDeck(reg, arch.slots).registration;
      });
      regs = lockPhase1Decks(regs, nowIso).registrations;
      const regMap = new Map(regs.map((r) => [r.playerId, r]));

      for (const p of players) {
        if (!this.store.glickoRatings[p.playerId]) {
          this.store.glickoRatings[p.playerId] = createDefaultGlicko2Rating(p.playerId);
        }
      }

      if (entryStage === 'DIRECT_ELIM') {
        const seededIds = players.map((p) => p.playerId);
        regs = openPhase2UnlockWindow(regs, new Set(seededIds), nowIso, nowIso);
        regs = lockPhase2Decks(regs, nowIso, DEFAULT_PART_CATALOG).registrations;
        try {
          topCutBracket = createBracket({
            config: topCutConfig,
            seededPlayerIds: seededIds,
          });
        } catch (err) {
          throw new HttpServiceError(
            400,
            'INVALID_BRACKET_CONFIG',
            err instanceof Error ? err.message : 'Invalid Direct Elimination bracket configuration.',
          );
        }
        status = 'TOPCUT';
        currentPhase = 'PHASE_2_TOPCUT';
        effectiveSwissRounds = 0;
        currentSwissRound = 0;
      } else if (entryStage === 'ROUND_ROBIN') {
        const rrTarget = resolvePhaseTargetScore(matchFormat, 'ROUND_ROBIN', 4);
        const schedule = generateRoundRobinSchedule(
          players.map((p) => p.playerId),
          { targetScore: rrTarget, matchIdPrefix: `${id}-RR` },
        );
        roundRobinRounds = schedule;
        effectiveSwissRounds = schedule.length;
        currentSwissRound = 1;

        for (const round of schedule) {
          for (const pairing of round.pairings) {
            const p1Snap = getActiveDeckSnapshotForPhase(regMap.get(pairing.p1Id)!, 'PHASE_1_SWISS');
            const p2Snap = getActiveDeckSnapshotForPhase(regMap.get(pairing.p2Id)!, 'PHASE_1_SWISS');
            matchLedgers[pairing.matchId] = {
              matchId: pairing.matchId,
              phase: 'ROUND_ROBIN',
              round: round.round,
              roundLabel: `單循環 第 ${round.round} 輪 · 桌號 #${pairing.tableNumber}`,
              tableNumber: pairing.tableNumber,
              config: {
                matchId: pairing.matchId,
                p1Id: pairing.p1Id,
                p2Id: pairing.p2Id,
                p1DeckSnapshotId: p1Snap.snapshotId,
                p2DeckSnapshotId: p2Snap.snapshotId,
                targetScore: pairing.targetScore,
              },
              events: [],
            };
          }
        }

        const r1Pairings = schedule[0]?.pairings ?? [];
        stadiums = dispatchNextMatches(
          stadiums,
          r1Pairings.map((p) => ({
            matchId: p.matchId,
            p1Id: p.p1Id,
            p2Id: p.p2Id,
            priority: 50 - p.tableNumber,
            readySinceIso: nowIso,
          })),
          nowIso,
        ).stadiums;
      } else if (entryStage === 'TIMED_RANKED_TO_TOPCUT') {
        effectiveSwissRounds = 0;
        currentSwissRound = 0;
        players.forEach((p, idx) => {
          timedRankedQueue![p.playerId] = {
            status: 'QUEUED',
            queuedAtMs: nowMs - (players.length - idx) * 10_000,
            activeMatchId: null,
            activeTableNumber: null,
          };
        });
      } else {
        currentSwissRound = 1;
        const r1 = pairSwissRound({
          round: 1,
          players: players.map((p) => ({
            playerId: p.playerId,
            initialSeed: p.initialSeed,
            droppedAfterRound: null,
          })),
          previousResults: [],
          matchIdPrefix: `${id}-SW`,
        });

        const r1Results: SwissMatchResult[] = [];
        for (const pairing of r1.pairings) {
          if (pairing.isBye || pairing.p2Id === null) {
            r1Results.push({
              matchId: pairing.matchId,
              round: 1,
              p1Id: pairing.p1Id,
              p2Id: null,
              winnerId: pairing.p1Id,
              p1Points: 4,
              p2Points: 0,
              isBye: true,
            });
            continue;
          }
          const p1Snap = getActiveDeckSnapshotForPhase(regMap.get(pairing.p1Id)!, 'PHASE_1_SWISS');
          const p2Snap = getActiveDeckSnapshotForPhase(regMap.get(pairing.p2Id)!, 'PHASE_1_SWISS');
          matchLedgers[pairing.matchId] = {
            matchId: pairing.matchId,
            phase: 'SWISS',
            round: 1,
            roundLabel: `Swiss Round 1 - Table ${pairing.tableNumber}`,
            tableNumber: pairing.tableNumber,
            config: {
              matchId: pairing.matchId,
              p1Id: pairing.p1Id,
              p2Id: pairing.p2Id,
              p1DeckSnapshotId: p1Snap.snapshotId,
              p2DeckSnapshotId: p2Snap.snapshotId,
              targetScore: resolvePhaseTargetScore(matchFormat, 'SWISS', 4),
            },
            events: [],
          };
        }

        stadiums = dispatchNextMatches(
          stadiums,
          r1.pairings
            .filter((p) => !p.isBye && p.p2Id !== null)
            .map((p) => ({
              matchId: p.matchId,
              p1Id: p.p1Id,
              p2Id: p.p2Id!,
              priority: 50 - p.tableNumber,
              readySinceIso: nowIso,
            })),
          nowIso,
        ).stadiums;

        swissRoundRecords.push({
          round: 1,
          status: 'IN_PROGRESS',
          pairings: r1.pairings,
          results: r1Results,
          byePlayerId: r1.byePlayerId,
        });
      }
    }

    const normalizedStartsAt = this.normalizeStartsAtIso(input.startsAt, nowIso);
    const pin: GlobalTournamentPin = {
      id: pinId,
      name: cleanName,
      localeNames: { 'zh-HK': cleanName, en: cleanName },
      location: { datum: 'WGS84', lng: input.lng, lat: input.lat },
      isoCountry: countryCode,
      ianaTimezone: input.timezone,
      organizerId: org.organizerId,
      trustTier: visibility === 'PRIVATE_INVITE_ONLY' ? 'TIER_0_LINK_ONLY' : org.tier,
      status: startMode === 'IMMEDIATE_DEMO' ? 'LIVE_PULSING' : 'REGISTRATION_OPEN',
      startsAtUtc: Date.parse(normalizedStartsAt) || nowMs,
      lastHeartbeatAtUtc: nowMs,
      heartbeatTtlMs: DEFAULT_HEARTBEAT_TTL_MS,
      checkedInPlayers: players.length,
      maxPlayers: Math.max(seatCap, players.length),
      venueTags: org.venueTags,
      homeRegion: insideMainland ? 'CN_MAINLAND' : 'GLOBAL_HK',
      city: cleanCity,
      countryCode,
      timezone: input.timezone,
      lat: input.lat,
      lng: input.lng,
      venueAddress: cleanVenueAddress ?? `${cleanCity} Arena`,
      stadiumCount,
      languages: org.languages,
      region: inferRegionFromCountry(countryCode),
      organizerName: org.name,
      tournamentId: id,
      joinCode,
    };

    let computedMakespan: Record<string, unknown> | null = input.makespanEstimate ?? null;
    if (!computedMakespan && input.wizardConfig) {
      try {
        const normalizedWizard = normalizeWizardAnswers(
          input.wizardConfig as Partial<WizardAnswersInput>,
        );
        computedMakespan = estimateTournamentMakespan(normalizedWizard.answers) as unknown as Record<
          string,
          unknown
        >;
      } catch {
        // leave null if partial custom metadata cannot be normalized
      }
    }

    const tournament: TournamentRecord = {
      id,
      joinCode,
      visibility,
      name: cleanName,
      city: cleanCity,
      countryCode,
      timezone: input.timezone,
      venueAddress: cleanVenueAddress ?? `${cleanCity} Arena`,
      lat: input.lat,
      lng: input.lng,
      status,
      currentPhase,
      entryStage,
      matchFormat,
      swissRounds: effectiveSwissRounds,
      currentSwissRound,
      topCutConfig,
      deckVisibility: input.deckVisibility,
      stadiumCount,
      seatCap,
      waitlist: [],
      checkInDeadline: input.checkInDeadline ?? null,
      onSiteFeeNote: cleanOnSiteFeeNote,
      startsAt: normalizedStartsAt,
      creationMode: input.creationMode ?? (input.wizardConfig ? 'WIZARD' : 'CUSTOM'),
      registrationMode: input.registrationMode ?? 'ADVANCE_SIGNUP',
      clubId: input.clubId ?? null,
      eventTier: input.eventTier ?? null,
      storeId: input.storeId ?? null,
      wizardConfig: input.wizardConfig ?? null,
      makespanEstimate: computedMakespan,
      organizerId,
      organizerBladerId: input.organizerBladerId ?? null,
      pinId,
      createdAt: nowIso,
      updatedAt: nowIso,
      players,
      swissRoundRecords,
      roundRobinRounds,
      roundRobinResults,
      timedRankedConfig,
      timedRankedMatches,
      timedRankedQueue,
      timedRankedActiveMatches,
      judges: buildDefaultJudges(nowIso, input.organizerBladerId ?? null),
      correctionRequests: [],
      topCutBracket,
      stadiums,
      deckRegistrations: regs,
      matchLedgers,
    };

    if (topCutBracket) {
      this.ensureReadyTopCutLedgersAndDispatch(tournament);
    }

    this.store.tournaments[id] = tournament;
    this.store.globePins[pinId] = pin;
    this.persist();

    const detail = this.getTournamentDetail(id, { internalPrivileged: true });
    return {
      ...detail,
      id,
      joinCode,
      joinUrl: `/join/${joinCode}`,
      pin,
    };
  }

  private getTournamentOrThrow(id: string): TournamentRecord {
    const t = this.store.tournaments[id];
    if (!t) {
      throw new HttpServiceError(404, 'TOURNAMENT_NOT_FOUND', `Tournament "${id}" not found.`);
    }
    return t;
  }

  private computeEnrichedStandings(t: TournamentRecord): EnrichedSwissStandingRow[] {
    const allResults = t.swissRoundRecords.flatMap((r) => r.results);
    const playerMap = new Map(t.players.map((p) => [p.playerId, p]));
    const rows = computeSwissStandings(
      t.players.map((p) => ({
        playerId: p.playerId,
        initialSeed: p.initialSeed,
        dropped: p.droppedAfterRound !== null,
        droppedAfterRound: p.droppedAfterRound,
      })),
      allResults,
    );
    return rows.map((row) => {
      const p = playerMap.get(row.playerId);
      return {
        ...row,
        playerName: p?.name ?? row.playerId,
        handle: p?.handle ?? row.playerId,
      };
    });
  }

  private computeEnrichedRoundRobinStandings(t: TournamentRecord): EnrichedRoundRobinStandingRow[] {
    if (t.entryStage !== 'ROUND_ROBIN' && !(t.roundRobinRounds && t.roundRobinRounds.length > 0)) {
      return [];
    }
    const playerMap = new Map(t.players.map((p) => [p.playerId, p]));
    const rows = computeRoundRobinStandings(
      t.players.map((p) => ({
        playerId: p.playerId,
        seed: p.initialSeed,
        dropped: p.droppedAfterRound !== null,
      })),
      t.roundRobinResults ?? [],
    );
    return rows.map((row) => {
      const p = playerMap.get(row.playerId);
      return {
        ...row,
        playerName: p?.name ?? row.playerId,
        handle: p?.handle ?? row.playerId,
      };
    });
  }

  private computeRoundAdvanceGuard(t: TournamentRecord): RoundAdvanceGuardResult {
    const droppedSet = new Set(
      t.players.filter((p) => p.droppedAfterRound !== null).map((p) => p.playerId),
    );
    if (t.entryStage === 'ROUND_ROBIN' && t.roundRobinRounds && t.roundRobinRounds.length > 0) {
      const resultIds = new Set((t.roundRobinResults ?? []).map((r) => r.matchId));
      const targetRound =
        t.roundRobinRounds.find((r) => r.round === t.currentSwissRound) ??
        t.roundRobinRounds.find((r) =>
          r.pairings.some(
            (p) =>
              !resultIds.has(p.matchId) &&
              !droppedSet.has(p.p1Id) &&
              !droppedSet.has(p.p2Id),
          ),
        ) ??
        t.roundRobinRounds[t.roundRobinRounds.length - 1]!;
      const activePairings = targetRound.pairings.filter(
        (p) =>
          resultIds.has(p.matchId) ||
          (!droppedSet.has(p.p1Id) && !droppedSet.has(p.p2Id)),
      );
      return evaluateRoundAdvanceGuard(
        activePairings.map((p) => ({
          matchId: p.matchId,
          tableNumber: p.tableNumber,
          completed: resultIds.has(p.matchId),
        })),
      );
    }

    if (t.swissRoundRecords.length > 0) {
      const roundRec =
        t.swissRoundRecords.find((r) => r.round === t.currentSwissRound) ??
        t.swissRoundRecords[t.swissRoundRecords.length - 1]!;
      const completedIds = new Set(roundRec.results.map((r) => r.matchId));
      const nonByePairings = roundRec.pairings.filter((p) => !p.isBye && p.p2Id !== null);
      return evaluateRoundAdvanceGuard(
        nonByePairings.map((p) => ({
          matchId: p.matchId,
          tableNumber: p.tableNumber,
          completed: completedIds.has(p.matchId),
        })),
      );
    }

    return evaluateRoundAdvanceGuard([]);
  }

  private requireSanitizedDisplayName(
    raw: string,
    opts?: SanitizeDisplayNameOptions,
    field = 'displayName',
  ): string {
    const res = sanitizeDisplayName(raw, opts);
    if (!res.ok) {
      throw new HttpServiceError(400, 'INVALID_DISPLAY_NAME', res.message, {
        field,
        reason: res.code,
      });
    }
    return res.value;
  }

  private requireSanitizedText(
    raw: string,
    opts?: { maxLength?: number; allowNewlines?: boolean },
    field = 'text',
  ): string {
    const cleaned = sanitizeDisplayText(raw, opts);
    if (!cleaned) {
      throw new HttpServiceError(
        400,
        'INVALID_DISPLAY_TEXT',
        `${field} cannot be empty or invisible characters only.`,
        { field },
      );
    }
    return cleaned;
  }

  private requireSafeHttpsUrl(raw: string, field = 'url'): string {
    const check = validateSafeHttpsUrl(raw);
    if (!check.ok) {
      throw new HttpServiceError(400, check.code, check.message, { field });
    }
    return check.normalizedUrl;
  }

  private validateMatchScoreOrThrow(params: {
    tournament: TournamentRecord;
    phase: TournamentMatchPhase;
    p1Id: string;
    p2Id: string;
    winnerId: string;
    p1Score: number;
    p2Score: number;
    fallbackTarget?: number;
  }): number {
    const targetScore = resolvePhaseTargetScore(
      params.tournament.matchFormat,
      params.phase,
      params.fallbackTarget ?? 4,
    );
    const check = validateMatchScoreSubmission({
      p1Id: params.p1Id,
      p2Id: params.p2Id,
      winnerId: params.winnerId,
      p1Score: params.p1Score,
      p2Score: params.p2Score,
      targetScore,
    });
    if (!check.ok) {
      throw new HttpServiceError(400, check.code, check.message);
    }
    return check.targetScore;
  }

  private isTournamentOrganizerOrHeadJudge(t: TournamentRecord, user: UserAccount): boolean {
    if (t.organizerBladerId && t.organizerBladerId === user.bladerId) {
      return true;
    }
    return (t.judges ?? []).some(
      (j) => j.bladerId === user.bladerId && j.role === 'HEAD_JUDGE',
    );
  }

  private findUserJudgeAssignments(t: TournamentRecord, user: UserAccount): JudgeAssignment[] {
    const judges =
      t.judges && t.judges.length > 0
        ? t.judges
        : buildDefaultJudges(t.createdAt, t.organizerBladerId ?? null);
    return judges.filter((j) => j.bladerId === user.bladerId);
  }

  private assertOrganizerOrHeadJudge(
    t: TournamentRecord,
    user: UserAccount,
    errorCode = 'ORGANIZER_REQUIRED',
    message = 'Only the tournament organizer or Head Judge can perform this action.',
  ): void {
    if (!this.isTournamentOrganizerOrHeadJudge(t, user)) {
      throw new HttpServiceError(403, errorCode, message);
    }
  }

  private assertSelfPlayerOrOrganizer(
    t: TournamentRecord,
    playerId: string,
    user: UserAccount,
  ): void {
    if (this.isTournamentOrganizerOrHeadJudge(t, user)) {
      return;
    }
    const ownerBladerId = this.resolvePlayerBladerId(t, playerId);
    if (ownerBladerId === user.bladerId || user.linkedPlayerIds.includes(playerId)) {
      return;
    }
    throw new HttpServiceError(
      403,
      'FORBIDDEN_PLAYER_ACTION',
      'Only the player themselves or the tournament organizer/Head Judge can perform this action.',
    );
  }

  private resolveAndAssertJudgePermission(
    t: TournamentRecord,
    user: UserAccount,
    requestedJudgeId: string | undefined,
    tableNumber: number | undefined,
    options: { allowSyntheticOrganizerActorId?: boolean } = {},
  ): JudgeAssignment {
    const judges =
      t.judges && t.judges.length > 0
        ? t.judges
        : buildDefaultJudges(t.createdAt, t.organizerBladerId ?? null);
    const isOrgOrHead = this.isTournamentOrganizerOrHeadJudge(t, user);

    let effectiveJudge: JudgeAssignment | undefined;
    if (isOrgOrHead) {
      if (requestedJudgeId) {
        const matched = judges.find((j) => j.judgeId === requestedJudgeId);
        if (matched) {
          effectiveJudge = matched;
        } else if (options.allowSyntheticOrganizerActorId) {
          effectiveJudge =
            judges.find((j) => j.role === 'HEAD_JUDGE' && j.bladerId === user.bladerId) ??
            judges.find((j) => j.role === 'HEAD_JUDGE') ?? {
              judgeId: 'judge-head',
              displayName: user.displayName,
              role: 'HEAD_JUDGE',
              assignedTables: 'ALL',
              joinedAt: t.createdAt,
              bladerId: user.bladerId,
            };
        } else {
          throw new HttpServiceError(
            403,
            'JUDGE_UNAUTHORIZED',
            `Judge "${requestedJudgeId}" is not authorized for tournament "${t.id}".`,
          );
        }
      } else {
        effectiveJudge =
          judges.find((j) => j.role === 'HEAD_JUDGE' && j.bladerId === user.bladerId) ??
          judges.find((j) => j.role === 'HEAD_JUDGE') ?? {
            judgeId: 'judge-head',
            displayName: user.displayName,
            role: 'HEAD_JUDGE',
            assignedTables: 'ALL',
            joinedAt: t.createdAt,
            bladerId: user.bladerId,
          };
      }
    } else {
      const ownJudges = judges.filter((j) => j.bladerId === user.bladerId);
      if (ownJudges.length === 0) {
        throw new HttpServiceError(
          403,
          'JUDGE_UNAUTHORIZED',
          `User "@${user.handle}" is not an authorized judge for tournament "${t.id}".`,
        );
      }
      if (requestedJudgeId) {
        const ownMatch = ownJudges.find((j) => j.judgeId === requestedJudgeId);
        if (!ownMatch && !options.allowSyntheticOrganizerActorId) {
          throw new HttpServiceError(
            403,
            'JUDGE_UNAUTHORIZED',
            `Judge "${requestedJudgeId}" does not belong to your account in tournament "${t.id}".`,
          );
        }
        effectiveJudge = ownMatch ?? ownJudges[0]!;
      } else {
        effectiveJudge =
          (tableNumber !== undefined
            ? ownJudges.find((j) => canJudgeScoreTable(j, tableNumber))
            : undefined) ?? ownJudges[0]!;
      }
    }

    if (tableNumber !== undefined && !canJudgeScoreTable(effectiveJudge, tableNumber)) {
      throw new HttpServiceError(
        403,
        'JUDGE_TABLE_FORBIDDEN',
        `Judge "${effectiveJudge.displayName}" is not assigned to Table #${tableNumber}.`,
        {
          judgeId: effectiveJudge.judgeId,
          tableNumber,
          assignedTables: effectiveJudge.assignedTables,
        },
      );
    }

    return effectiveJudge;
  }

  private resolveLedgerTableNumber(t: TournamentRecord, ledger: MatchLedgerRecord): number | undefined {
    if (ledger.tableNumber !== undefined) return ledger.tableNumber;
    const stIdx = t.stadiums.findIndex((s) => s.currentMatchId === ledger.matchId);
    return stIdx >= 0 ? stIdx + 1 : undefined;
  }

  private escapeCsvCell(raw: string | number | boolean | null | undefined): string {
    if (raw === null || raw === undefined) return '';
    if (typeof raw === 'number') {
      return Number.isFinite(raw) ? String(raw) : '';
    }
    if (typeof raw === 'boolean') {
      return raw ? 'TRUE' : 'FALSE';
    }
    let str = sanitizeDisplayText(raw, { allowNewlines: false });
    if (/^[ \t]*[=+\-@]/.test(str) || str.startsWith('\t') || str.startsWith('\r')) {
      str = `'${str}`;
    }
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  exportTournamentCsv(tournamentId: string): { filename: string; csv: string } {
    const t = this.getTournamentOrThrow(tournamentId);
    const detail = this.getTournamentDetail(tournamentId, {});
    const summary = detail.tournament;
    const rows: string[][] = [];

    const pushRow = (...cells: Array<string | number | boolean | null | undefined>) => {
      rows.push(cells.map((c) => this.escapeCsvCell(c)));
    };

    // Section 1: Tournament Metadata
    pushRow('Beyblade X Arena Tournament Export');
    pushRow('Tournament ID', summary.id);
    pushRow('Tournament Name', summary.name);
    pushRow('Join Code', summary.joinCode);
    pushRow('City', summary.city);
    pushRow('Venue', summary.venueAddress ?? '');
    pushRow('Status', summary.status);
    pushRow('Entry Stage', summary.entryStage ?? 'SWISS_TO_TOPCUT');
    pushRow('Match Format', summary.matchFormat ?? '3ON3_4_7');
    pushRow('Players', `${summary.playerCount}/${summary.seatCap}`);
    pushRow('Exported At', new Date().toISOString());
    rows.push([]);

    // Section 2: Final / Current Standings (falling back to Roster when unstarted)
    pushRow('STANDINGS');
    pushRow(
      'Rank',
      'Rank Label',
      'Stage',
      'Player ID',
      'Display Name',
      'Handle',
      'Wins',
      'Losses',
      'Points / Rating',
      'Tiebreaker',
    );

    const swissById = new Map(detail.swissStandings.map((s) => [s.playerId, s]));
    const rrById = new Map(detail.roundRobinStandings.map((s) => [s.playerId, s]));
    const rankedById = new Map(detail.timedRankedStandings.map((s) => [s.playerId, s]));

    if (detail.unifiedFinalRankings.length > 0) {
      for (const r of detail.unifiedFinalRankings) {
        const sw = swissById.get(r.playerId);
        const rr = rrById.get(r.playerId);
        const tr = rankedById.get(r.playerId);
        const wins = tr?.wins ?? rr?.wins ?? sw?.wins ?? 0;
        const losses = tr?.losses ?? rr?.losses ?? sw?.losses ?? 0;
        const score = tr
          ? tr.rating
          : rr
            ? rr.matchPoints
            : sw
              ? sw.swissCompositeScore
              : 0;
        const tiebreaker = tr
          ? tr.netPointDiff
          : rr
            ? rr.pointDiff
            : sw
              ? Number(sw.omwPct.toFixed(4))
              : 0;
        pushRow(
          r.finalRank,
          r.rankLabel,
          r.stageTag,
          r.playerId,
          r.playerName,
          r.handle,
          wins,
          losses,
          score,
          tiebreaker,
        );
      }
    } else {
      t.players.forEach((p, idx) => {
        pushRow(
          idx + 1,
          `#${idx + 1}`,
          t.status,
          p.playerId,
          p.name,
          p.handle,
          0,
          0,
          0,
          0,
        );
      });
    }

    rows.push([]);

    // Section 3: Match Results Log
    pushRow('MATCH RESULTS');
    pushRow(
      'Stage',
      'Round',
      'Table',
      'Match ID',
      'Player 1',
      'Player 2',
      'P1 Score',
      'P2 Score',
      'Winner',
      'Played At',
    );

    const playerNameById = new Map(t.players.map((p) => [p.playerId, p.name]));
    const { deltaByMatchId } = this.computeTimedRankedView(t);
    const allMatches = this.collectMatchHistoryInputs(t, detail.matchStates, deltaByMatchId);
    for (const m of allMatches) {
      const p1Name = playerNameById.get(m.p1Id) ?? m.p1Id;
      const p2Name = m.isBye || !m.p2Id ? 'BYE' : (playerNameById.get(m.p2Id) ?? m.p2Id);
      const winnerName = m.winnerId ? (playerNameById.get(m.winnerId) ?? m.winnerId) : '';
      pushRow(
        m.stage,
        m.roundLabel,
        m.tableNumber ?? '',
        m.matchId,
        p1Name,
        p2Name,
        m.p1Points ?? '',
        m.p2Points ?? '',
        winnerName,
        m.playedAt ?? '',
      );
    }

    const safeFileId = t.id.replace(/[^A-Za-z0-9_-]/g, '_');
    return {
      filename: `${safeFileId}-export.csv`,
      csv: `\uFEFF${rows.map((r) => r.join(',')).join('\r\n')}\r\n`,
    };
  }

  getTournamentUpdatedAtByJoinCode(rawCode: string): string {
    return this.findTournamentByJoinCode(rawCode).updatedAt;
  }

  private resolvePlayerOperationalState(
    t: TournamentRecord,
    p: TournamentPlayer,
  ): {
    playerStatus: PlayerOperationalStatus;
    activeTableNumber: number | null;
    activeMatchId: string | null;
  } {
    if (p.droppedAfterRound !== null) {
      return { playerStatus: 'DROPPED', activeTableNumber: null, activeMatchId: null };
    }

    if (t.status === 'REGISTRATION_OPEN' || t.status === 'CHECK_IN') {
      return {
        playerStatus: p.checkedIn === true ? 'CHECKED_IN' : 'REGISTERED',
        activeTableNumber: null,
        activeMatchId: null,
      };
    }

    // Check active Timed Ranked match
    const activeRanked = (t.timedRankedActiveMatches ?? []).find(
      (m) => m.p1Id === p.playerId || m.p2Id === p.playerId,
    );
    if (activeRanked) {
      return {
        playerStatus: 'PLAYING_TABLE',
        activeTableNumber: activeRanked.tableNumber,
        activeMatchId: activeRanked.matchId,
      };
    }

    // Check active stadium dispatch (Swiss / Round-Robin / Top Cut)
    const hostingIdx = t.stadiums.findIndex(
      (s) =>
        (s.status === 'CALLED' || s.status === 'IN_PROGRESS' || s.status === 'DISPUTED') &&
        s.activePlayerIds.includes(p.playerId),
    );
    if (hostingIdx >= 0) {
      const st = t.stadiums[hostingIdx]!;
      const ledger = st.currentMatchId ? t.matchLedgers[st.currentMatchId] : undefined;
      return {
        playerStatus: 'PLAYING_TABLE',
        activeTableNumber: ledger?.tableNumber ?? hostingIdx + 1,
        activeMatchId: st.currentMatchId,
      };
    }

    if (t.status === 'COMPLETED') {
      return { playerStatus: 'CHECKED_IN', activeTableNumber: null, activeMatchId: null };
    }

    if (t.entryStage === 'TIMED_RANKED_TO_TOPCUT') {
      const qEntry = t.timedRankedQueue?.[p.playerId];
      if (qEntry?.status === 'QUEUED') {
        return { playerStatus: 'WAITING_PAIRING', activeTableNumber: null, activeMatchId: null };
      }
      return { playerStatus: 'CHECKED_IN', activeTableNumber: null, activeMatchId: null };
    }

    return { playerStatus: 'WAITING_PAIRING', activeTableNumber: null, activeMatchId: null };
  }

  private resolvePlayerBladerId(t: TournamentRecord, playerId: string): string | null {
    const player = t.players.find((p) => p.playerId === playerId);
    if (!player) return null;
    if (player.bladerId) return player.bladerId;
    if (player.userId) return player.userId;
    const handleLower = player.handle.toLowerCase();
    for (const user of Object.values(this.getUsersMap())) {
      if (
        user.handle.toLowerCase() === handleLower ||
        user.linkedPlayerIds.includes(player.playerId)
      ) {
        return user.bladerId;
      }
    }
    return null;
  }

  private resolveActingJudgeBladerId(
    t: TournamentRecord,
    judgeOrActorId?: string,
    sessionUser?: UserAccount | null,
  ): string | null {
    if (judgeOrActorId) {
      const judges = t.judges ?? [];
      const judge = judges.find(
        (j) =>
          j.judgeId === judgeOrActorId ||
          (typeof j.bladerId === 'string' && j.bladerId === judgeOrActorId),
      );
      if (judge?.bladerId) {
        return judge.bladerId;
      }
      if (judgeOrActorId.startsWith('bld_')) {
        return judgeOrActorId;
      }
      if (sessionUser?.bladerId) {
        return sessionUser.bladerId;
      }
      return null;
    }
    return sessionUser?.bladerId ?? null;
  }

  private assertNoRefereeSelfMatchConflict(
    t: TournamentRecord,
    p1Id: string,
    p2Id: string,
    judgeOrActorId?: string,
    sessionUser?: UserAccount | null,
  ): string | null {
    const judgeBladerId = this.resolveActingJudgeBladerId(t, judgeOrActorId, sessionUser);
    const p1BladerId = this.resolvePlayerBladerId(t, p1Id);
    const p2BladerId = this.resolvePlayerBladerId(t, p2Id);
    const coi = checkRefereeSelfMatchConflict({
      judgeBladerId,
      p1BladerId,
      p2BladerId,
    });
    if (!coi.ok) {
      throw new HttpServiceError(403, 'REFEREE_CONFLICT_SELF_MATCH', coi.message, {
        judgeBladerId,
        p1BladerId,
        p2BladerId,
      });
    }
    return judgeBladerId;
  }

  private reduceEnrichedMatchState(
    t: TournamentRecord,
    rec: MatchLedgerRecord,
  ): EnrichedMatchState {
    const reduced = reduceMatchEvents(rec.config, rec.events);
    const hosting = t.stadiums.find((s) => s.currentMatchId === rec.matchId);
    return {
      ...reduced,
      syncVersion: this.processor.getMatchVersion(t.id, rec.matchId),
      phase: rec.phase,
      round: rec.round,
      roundLabel: rec.roundLabel,
      stadiumId: hosting?.stadiumId ?? null,
      officiatedByBladerId: rec.officiatedByBladerId ?? null,
      ...(rec.isForfeit
        ? {
            isForfeit: true,
            forfeitSide: rec.forfeitSide,
            forfeitReason: rec.forfeitReason ?? null,
          }
        : {}),
    };
  }

  private filterDeckRegistrations(
    t: TournamentRecord,
    viewerPlayerId?: string,
    viewerRoleRaw?: string,
  ): FilteredDeckRegistration[] {
    const roleUpper = (viewerRoleRaw ?? 'SPECTATOR').toUpperCase();
    const mappedRole: 'PLAYER' | 'SPECTATOR' | 'JUDGE' | 'TO' =
      roleUpper === 'ORGANIZER' || roleUpper === 'TO'
        ? 'TO'
        : roleUpper === 'JUDGE' || roleUpper === 'HEAD_JUDGE' || roleUpper === 'TABLE_JUDGE'
          ? 'JUDGE'
          : roleUpper === 'PLAYER'
            ? 'PLAYER'
            : 'SPECTATOR';

    const playerMap = new Map(t.players.map((p) => [p.playerId, p]));

    return t.deckRegistrations.map((reg) => {
      const isOwner = Boolean(viewerPlayerId && viewerPlayerId === reg.playerId);
      const p1CanView = canViewDeckSnapshot({
        policy: reg.visibilityPolicy,
        snapshotPhase: 'PHASE_1_SWISS',
        tournamentCurrentPhase: t.currentPhase,
        viewerRole: mappedRole,
        isOwner,
      });
      const p2CanView = canViewDeckSnapshot({
        policy: reg.visibilityPolicy,
        snapshotPhase: 'PHASE_2_TOPCUT',
        tournamentCurrentPhase: t.currentPhase,
        viewerRole: mappedRole,
        isOwner,
      });

      const hasPhase1Deck = reg.phase1Snapshot !== null;
      const hasPhase2Deck = reg.phase2Snapshot !== null;
      const hasDraftDeck = Boolean(reg.draftSlots && reg.draftSlots.length === 3);
      const draftCanView =
        isOwner ||
        mappedRole === 'TO' ||
        mappedRole === 'JUDGE' ||
        reg.visibilityPolicy === 'OPEN_ALL_PHASES';
      const phase2ClonedFromPhase1 = Boolean(reg.phase2Snapshot?.clonedFromSnapshotId);
      const phase2Changed = Boolean(
        reg.phase1Snapshot &&
          reg.phase2Snapshot &&
          reg.phase1Snapshot.contentHash !== reg.phase2Snapshot.contentHash,
      );

      return {
        registrationId: reg.registrationId,
        tournamentId: reg.tournamentId,
        playerId: reg.playerId,
        playerName: playerMap.get(reg.playerId)?.name ?? reg.playerId,
        status: reg.status,
        visibilityPolicy: reg.visibilityPolicy,
        phase1Snapshot: p1CanView ? reg.phase1Snapshot : null,
        phase2Snapshot: p2CanView ? reg.phase2Snapshot : null,
        draftSlots:
          draftCanView && reg.status === 'DRAFT' && hasDraftDeck
            ? reg.draftSlots
            : null,
        phase2DraftSlots:
          (isOwner || mappedRole === 'TO' || mappedRole === 'JUDGE') &&
          reg.status === 'PHASE_2_UNLOCK_WINDOW'
            ? reg.phase2DraftSlots
            : null,
        phase1Visible: p1CanView && hasPhase1Deck,
        phase2Visible: p2CanView && hasPhase2Deck,
        phase1Redacted: !p1CanView && hasPhase1Deck,
        phase2Redacted: !p2CanView && hasPhase2Deck,
        draftRedacted: !draftCanView && hasDraftDeck && !hasPhase1Deck,
        hasDraftDeck,
        hasPhase1Deck,
        hasPhase2Deck,
        phase2Changed,
        phase2ClonedFromPhase1,
        phase2UnlockOpenedAt: reg.phase2UnlockOpenedAt,
        phase2UnlockDeadlineAt: reg.phase2UnlockDeadlineAt,
        autoDroppedForMissingDeck: reg.autoDroppedForMissingDeck,
      };
    });
  }

  private inferLedgerBoutProvenance(ledger: MatchLedgerRecord): BoutProvenance {
    if (ledger.boutProvenance === 'SCORE_ONLY' || ledger.boutProvenance === 'VERIFIED_BOUTS') {
      return ledger.boutProvenance;
    }
    const hasSynthetic = ledger.events.some((ev) => ev.eventId.includes('-syn-'));
    return hasSynthetic ? 'SCORE_ONLY' : 'VERIFIED_BOUTS';
  }

  private extractTournamentTopPlacements(t: TournamentRecord): {
    championPlayerId: string | null;
    topFourPlayerIds: Set<string>;
  } {
    const topFourPlayerIds = new Set<string>();
    let championPlayerId: string | null = t.topCutBracket?.championId ?? null;
    if (championPlayerId) {
      topFourPlayerIds.add(championPlayerId);
    }

    if (t.topCutBracket) {
      if (t.topCutBracket.championId) {
        championPlayerId = t.topCutBracket.championId;
        topFourPlayerIds.add(t.topCutBracket.championId);
      }
      if (t.topCutBracket.runnerUpId) topFourPlayerIds.add(t.topCutBracket.runnerUpId);
      if (t.topCutBracket.thirdPlaceId) topFourPlayerIds.add(t.topCutBracket.thirdPlaceId);
      if (t.topCutBracket.fourthPlaceId) topFourPlayerIds.add(t.topCutBracket.fourthPlaceId);
      const nodes = Object.values(t.topCutBracket.matches);
      const finalsNodes = nodes.filter((n) => n.lane === 'FINALS');
      for (const fn of finalsNodes) {
        if (fn.winnerId) {
          if (!championPlayerId) championPlayerId = fn.winnerId;
          topFourPlayerIds.add(fn.winnerId);
        }
        if (fn.loserId) topFourPlayerIds.add(fn.loserId);
      }
      const maxUpperRound = Math.max(
        0,
        ...nodes.filter((n) => n.lane === 'UPPER').map((n) => n.round),
      );
      for (const n of nodes) {
        if (n.lane === 'UPPER' && n.round >= Math.max(1, maxUpperRound - 1)) {
          if (n.p1Id) topFourPlayerIds.add(n.p1Id);
          if (n.p2Id) topFourPlayerIds.add(n.p2Id);
        }
      }
    } else if (t.status === 'COMPLETED') {
      const standings = this.computeEnrichedStandings(t);
      if (standings[0]) championPlayerId = standings[0].playerId;
      for (const row of standings.slice(0, 4)) {
        topFourPlayerIds.add(row.playerId);
      }
    }

    return { championPlayerId, topFourPlayerIds };
  }

  private computeTournamentMetagame(
    tournaments: readonly TournamentRecord[],
    options: { enforceAntiLeakage?: boolean; skillTier?: 'ALL' | 'HIGH_ELO' } = {},
  ): {
    report: MetagameTelemetryReport;
    excludedInProgressCount: number;
  } {
    const snapshots = [];
    const matches: TelemetryMatchRecord[] = [];
    const playerRatings: Record<string, number> = {};
    const championPlayerIds = new Set<string>();
    const topFourPlayerIds = new Set<string>();
    let excludedInProgressCount = 0;

    for (const t of tournaments) {
      const isFinished = t.status === 'COMPLETED';
      const swissOpenPublic =
        isFinished ||
        t.deckVisibility === 'OPEN_ALL_PHASES' ||
        (t.deckVisibility === 'CLOSED_SWISS_OPEN_TOPCUT' &&
          (t.status === 'TOPCUT' || t.status === 'PHASE_2_UNLOCK_WINDOW'));

      if (options.enforceAntiLeakage && !swissOpenPublic) {
        excludedInProgressCount += 1;
        continue;
      }

      const { championPlayerId, topFourPlayerIds: tTop4 } = this.extractTournamentTopPlacements(t);
      if (championPlayerId) championPlayerIds.add(championPlayerId);
      for (const pid of tTop4) topFourPlayerIds.add(pid);

      const allowedPlayerIds = new Set<string>();
      for (const p of t.players) {
        const rating = this.store.glickoRatings[p.playerId]?.rating ?? 1500;
        playerRatings[p.playerId] = rating;
        if (options.skillTier !== 'HIGH_ELO' || rating >= 1525 || tTop4.has(p.playerId)) {
          allowedPlayerIds.add(p.playerId);
        }
      }

      const includedSnapshotIds = new Set<string>();
      for (const reg of t.deckRegistrations) {
        if (!allowedPlayerIds.has(reg.playerId)) continue;
        if (reg.phase1Snapshot) {
          snapshots.push(reg.phase1Snapshot);
          includedSnapshotIds.add(reg.phase1Snapshot.snapshotId);
        }
        if (reg.phase2Snapshot) {
          snapshots.push(reg.phase2Snapshot);
          includedSnapshotIds.add(reg.phase2Snapshot.snapshotId);
        }
      }

      for (const rec of Object.values(t.matchLedgers)) {
        if (rec.events.length === 0) continue;
        if (
          !includedSnapshotIds.has(rec.config.p1DeckSnapshotId) ||
          !includedSnapshotIds.has(rec.config.p2DeckSnapshotId)
        ) {
          continue;
        }
        const reduced = reduceMatchEvents(rec.config, rec.events);
        if (reduced.activeBouts.length === 0 && !reduced.winnerId) continue;
        matches.push({
          matchId: rec.matchId,
          phase: rec.phase === 'TOPCUT' ? 'TOPCUT' : 'SWISS',
          p1Id: rec.config.p1Id,
          p2Id: rec.config.p2Id,
          p1DeckSnapshotId: rec.config.p1DeckSnapshotId,
          p2DeckSnapshotId: rec.config.p2DeckSnapshotId,
          winnerId: reduced.winnerId ?? rec.config.p1Id,
          bouts: reduced.activeBouts,
          boutProvenance: this.inferLedgerBoutProvenance(rec),
        });
      }
    }

    return {
      report: computeMetagameReport({
        snapshots,
        matches,
        catalog: DEFAULT_PART_CATALOG,
        playerRatings,
        championPlayerIds,
        topFourPlayerIds,
      }),
      excludedInProgressCount,
    };
  }

  private buildGlickoLeaderboard(
    tournaments: readonly TournamentRecord[],
  ): GlickoLeaderboardEntry[] {
    const playerInfo = new Map<string, { name: string; handle: string; wins: number; losses: number }>();

    for (const t of tournaments) {
      for (const p of t.players) {
        if (!playerInfo.has(p.playerId)) {
          playerInfo.set(p.playerId, { name: p.name, handle: p.handle, wins: 0, losses: 0 });
        }
      }
      for (const rec of Object.values(t.matchLedgers)) {
        if (rec.events.length === 0) continue;
        const reduced = reduceMatchEvents(rec.config, rec.events);
        if (reduced.status !== 'COMPLETED' || !reduced.winnerId || !reduced.loserId) continue;
        const w = playerInfo.get(reduced.winnerId);
        const l = playerInfo.get(reduced.loserId);
        if (w) w.wins += 1;
        if (l) l.losses += 1;
      }
    }

    const entries: GlickoLeaderboardEntry[] = [];
    for (const [playerId, info] of playerInfo.entries()) {
      const rating = this.store.glickoRatings[playerId] ?? createDefaultGlicko2Rating(playerId);
      entries.push({
        ...rating,
        rating: Number(rating.rating.toFixed(1)),
        rd: Number(rating.rd.toFixed(1)),
        rank: 0,
        playerName: info.name,
        handle: info.handle,
        wins: info.wins,
        losses: info.losses,
      });
    }

    entries.sort((a, b) => b.rating - a.rating || a.rd - b.rd || a.playerId.localeCompare(b.playerId));
    entries.forEach((e, i) => {
      e.rank = i + 1;
    });
    return entries;
  }

  private computeTimedRankedView(t: TournamentRecord): {
    standings: EnrichedTimedRankedStandingRow[];
    deltaByMatchId: Map<string, TimedRankedMatchDelta>;
  } {
    const matches = t.timedRankedMatches ?? [];
    if (t.entryStage !== 'TIMED_RANKED_TO_TOPCUT' && matches.length === 0) {
      return { standings: [], deltaByMatchId: new Map() };
    }
    const playerMap = new Map(t.players.map((p) => [p.playerId, p]));
    const opts = t.timedRankedConfig ?? DEFAULT_TIMED_RANKED_OPTIONS;
    const res = computeTimedRankedStandings(
      t.players.map((p) => ({
        playerId: p.playerId,
        initialSeed: p.initialSeed,
      })),
      matches.map((m) => ({
        matchId: m.matchId,
        p1Id: m.p1Id,
        p2Id: m.p2Id,
        winnerId: m.winnerId,
        p1Points: m.p1Points,
        p2Points: m.p2Points,
        playedAt: m.playedAt,
        seq: m.sequence,
        ...(m.isForfeit
          ? {
              isForfeit: true,
              forfeitSide: m.forfeitSide,
              forfeitReason: m.forfeitReason ?? null,
            }
          : {}),
      })),
      opts,
    );
    const deltaByMatchId = new Map<string, TimedRankedMatchDelta>(
      res.matchDeltas.map((d) => [d.matchId, d]),
    );
    const standings: EnrichedTimedRankedStandingRow[] = res.standings.map((row) => {
      const p = playerMap.get(row.playerId);
      return {
        ...row,
        playerName: p?.name ?? row.playerId,
        handle: p?.handle ?? row.playerId,
      };
    });
    return { standings, deltaByMatchId };
  }

  private collectMatchHistoryInputs(
    t: TournamentRecord,
    matchStates: Record<string, EnrichedMatchState>,
    deltaByMatchId: Map<string, TimedRankedMatchDelta>,
  ): MatchHistoryInputRecord[] {
    const records: MatchHistoryInputRecord[] = [];
    const seen = new Set<string>();

    // 1. Swiss matches & byes
    for (const roundRec of t.swissRoundRecords) {
      const resultByMatch = new Map(roundRec.results.map((r) => [r.matchId, r]));
      for (const pairing of roundRec.pairings) {
        const res = resultByMatch.get(pairing.matchId);
        const ledger = t.matchLedgers[pairing.matchId];
        const lastTs =
          ledger && ledger.events.length > 0
            ? ledger.events[ledger.events.length - 1]!.timestamp
            : null;
        records.push({
          matchId: pairing.matchId,
          stage: 'SWISS',
          round: roundRec.round,
          roundLabel: `瑞士輪 第 ${roundRec.round} 輪`,
          tableNumber: pairing.tableNumber,
          p1Id: pairing.p1Id,
          p2Id: pairing.p2Id,
          winnerId: res?.winnerId ?? null,
          p1Points: res?.p1Points ?? null,
          p2Points: res?.p2Points ?? null,
          isBye: pairing.isBye || pairing.p2Id === null,
          ...(res?.isForfeit
            ? {
                isForfeit: true,
                forfeitSide: res.forfeitSide,
                forfeitReason: res.forfeitReason ?? null,
              }
            : {}),
          playedAt: lastTs,
          seq: roundRec.round * 1000 + pairing.tableNumber,
        });
        seen.add(pairing.matchId);
      }
    }

    // 1.5 Round-Robin matches & byes
    if (t.roundRobinRounds && t.roundRobinRounds.length > 0) {
      const rrResultByMatch = new Map((t.roundRobinResults ?? []).map((r) => [r.matchId, r]));
      for (const rrRound of t.roundRobinRounds) {
        if (rrRound.byePlayerId) {
          const byeMatchId = `${t.id}-RR-R${rrRound.round}-BYE`;
          if (!seen.has(byeMatchId)) {
            records.push({
              matchId: byeMatchId,
              stage: 'ROUND_ROBIN',
              round: rrRound.round,
              roundLabel: `循環賽 第 ${rrRound.round} 輪`,
              tableNumber: null,
              p1Id: rrRound.byePlayerId,
              p2Id: null,
              winnerId: rrRound.byePlayerId,
              p1Points: null,
              p2Points: null,
              isBye: true,
              playedAt: null,
              seq: rrRound.round * 1000,
            });
            seen.add(byeMatchId);
          }
        }
        for (const pairing of rrRound.pairings) {
          const res = rrResultByMatch.get(pairing.matchId);
          const ledger = t.matchLedgers[pairing.matchId];
          const lastTs =
            ledger && ledger.events.length > 0
              ? ledger.events[ledger.events.length - 1]!.timestamp
              : null;
          records.push({
            matchId: pairing.matchId,
            stage: 'ROUND_ROBIN',
            round: rrRound.round,
            roundLabel: `循環賽 第 ${rrRound.round} 輪`,
            tableNumber: pairing.tableNumber,
            p1Id: pairing.p1Id,
            p2Id: pairing.p2Id,
            winnerId: res?.winnerId ?? null,
            p1Points: res?.p1Points ?? null,
            p2Points: res?.p2Points ?? null,
            isBye: false,
            ...(res?.isForfeit
              ? {
                  isForfeit: true,
                  forfeitSide: res.forfeitSide,
                  forfeitReason: res.forfeitReason ?? null,
                }
              : {}),
            playedAt: lastTs,
            seq: rrRound.round * 1000 + pairing.tableNumber,
          });
          seen.add(pairing.matchId);
        }
      }
    }

    // 2. Timed Ranked matches with ELO deltas
    for (const m of t.timedRankedMatches ?? []) {
      const delta = deltaByMatchId.get(m.matchId);
      records.push({
        matchId: m.matchId,
        stage: 'TIMED_RANKED',
        round: m.sequence,
        roundLabel: `排位賽 #${m.sequence}`,
        p1Id: m.p1Id,
        p2Id: m.p2Id,
        winnerId: m.winnerId,
        p1Points: m.p1Points,
        p2Points: m.p2Points,
        isBye: false,
        ...(m.isForfeit
          ? {
              isForfeit: true,
              forfeitSide: m.forfeitSide,
              forfeitReason: m.forfeitReason ?? null,
            }
          : {}),
        playedAt: m.playedAt,
        seq: m.sequence,
        p1RatingDelta: delta?.p1Delta ?? null,
        p2RatingDelta: delta?.p2Delta ?? null,
      });
      seen.add(m.matchId);
    }

    // 3. Top Cut bracket matches
    if (t.topCutBracket) {
      let idx = 0;
      for (const matchId of t.topCutBracket.matchOrder) {
        idx += 1;
        if (seen.has(matchId)) continue;
        const node = t.topCutBracket.matches[matchId]!;
        if (!node.p1Id && !node.p2Id) continue;
        if (node.status === 'SKIPPED') continue;
        const state = matchStates[matchId];
        const ledger = t.matchLedgers[matchId];
        const lastTs =
          ledger && ledger.events.length > 0
            ? ledger.events[ledger.events.length - 1]!.timestamp
            : null;
        records.push({
          matchId,
          stage: 'TOPCUT',
          round: node.round,
          roundLabel: node.roundLabel,
          p1Id: node.p1Id ?? '',
          p2Id: node.p2Id,
          winnerId: node.winnerId,
          p1Points: state ? state.p1Score : null,
          p2Points: state ? state.p2Score : null,
          isBye: Boolean(node.p1Bye || node.p2Bye),
          ...(node.isForfeit
            ? {
                isForfeit: true,
                forfeitSide: node.forfeitSide,
                forfeitReason: node.forfeitReason ?? null,
              }
            : {}),
          playedAt: lastTs,
          seq: 100_000 + node.round * 100 + idx,
        });
        seen.add(matchId);
      }
    }

    return records;
  }

  private buildEnrichedPlayerHistory(
    t: TournamentRecord,
    playerId: string,
    allMatches: readonly MatchHistoryInputRecord[],
  ): EnrichedPlayerMatchHistoryCard[] {
    const playerMap = new Map(t.players.map((p) => [p.playerId, p]));
    const me = playerMap.get(playerId);
    const cards = extractPlayerMatchHistory({ playerId, matches: allMatches });
    return cards.map((card) => {
      const opp = card.opponentId ? playerMap.get(card.opponentId) : undefined;
      return {
        ...card,
        playerName: me?.name ?? playerId,
        playerHandle: me?.handle ?? playerId,
        opponentName: card.isBye ? null : (opp?.name ?? card.opponentId),
        opponentHandle: card.isBye ? null : (opp?.handle ?? null),
      };
    });
  }

  getPlayerMatchHistory(
    tournamentId: string,
    playerId: string,
  ): {
    tournamentId: string;
    tournamentName: string;
    playerId: string;
    playerName: string;
    handle: string;
    matches: EnrichedPlayerMatchHistoryCard[];
    summary: {
      totalMatches: number;
      wins: number;
      losses: number;
      byes: number;
      pending: number;
      pointsFor: number;
      pointsAgainst: number;
      netPointDiff: number;
    };
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    const player = t.players.find((p) => p.playerId === playerId);
    if (!player) {
      throw new HttpServiceError(
        404,
        'PLAYER_NOT_FOUND',
        `Player "${playerId}" not found in tournament "${tournamentId}".`,
      );
    }
    const matchStates: Record<string, EnrichedMatchState> = {};
    for (const [matchId, rec] of Object.entries(t.matchLedgers)) {
      matchStates[matchId] = this.reduceEnrichedMatchState(t, rec);
    }
    const { deltaByMatchId } = this.computeTimedRankedView(t);
    const allMatches = this.collectMatchHistoryInputs(t, matchStates, deltaByMatchId);
    const matches = this.buildEnrichedPlayerHistory(t, playerId, allMatches);

    let wins = 0;
    let losses = 0;
    let byes = 0;
    let pending = 0;
    let pointsFor = 0;
    let pointsAgainst = 0;
    for (const m of matches) {
      if (m.outcome === 'WIN') wins += 1;
      else if (m.outcome === 'LOSS') losses += 1;
      else if (m.outcome === 'BYE') byes += 1;
      else pending += 1;
      if (m.playerPoints !== null) pointsFor += m.playerPoints;
      if (m.opponentPoints !== null) pointsAgainst += m.opponentPoints;
    }

    return {
      tournamentId: t.id,
      tournamentName: t.name,
      playerId: player.playerId,
      playerName: player.name,
      handle: player.handle,
      matches,
      summary: {
        totalMatches: matches.length,
        wins,
        losses,
        byes,
        pending,
        pointsFor,
        pointsAgainst,
        netPointDiff: pointsFor - pointsAgainst,
      },
    };
  }

  getTournamentDetail(
    id: string,
    viewer: {
      viewerPlayerId?: string;
      viewerRole?: string;
      sessionUser?: UserAccount | null;
      internalPrivileged?: boolean;
    } = {},
  ): TournamentDetailResponse {
    const t = this.getTournamentOrThrow(id);
    const swissStandings = this.computeEnrichedStandings(t);
    const roundRobinStandings = this.computeEnrichedRoundRobinStandings(t);
    const { standings: timedRankedStandings, deltaByMatchId } = this.computeTimedRankedView(t);
    const matchStates: Record<string, EnrichedMatchState> = {};
    for (const [matchId, rec] of Object.entries(t.matchLedgers)) {
      matchStates[matchId] = this.reduceEnrichedMatchState(t, rec);
    }

    const playerMap = new Map(t.players.map((p) => [p.playerId, p]));
    const prelimStage =
      t.entryStage === 'TIMED_RANKED_TO_TOPCUT'
        ? 'TIMED_RANKED'
        : t.entryStage === 'ROUND_ROBIN'
          ? 'ROUND_ROBIN'
          : 'SWISS';

    const unifiedFinalRankings: EnrichedUnifiedFinalRankingRow[] = computeUnifiedFinalRankings({
      bracket: t.topCutBracket,
      swissStandings: prelimStage === 'SWISS' ? swissStandings : undefined,
      timedRankedStandings: prelimStage === 'TIMED_RANKED' ? timedRankedStandings : undefined,
      roundRobinStandings: prelimStage === 'ROUND_ROBIN' ? roundRobinStandings : undefined,
      prelimStage,
    }).map((row) => {
      const p = playerMap.get(row.playerId);
      return {
        ...row,
        playerName: p?.name ?? row.playerId,
        handle: p?.handle ?? row.playerId,
      };
    });

    const allMatchHistoryInputs = this.collectMatchHistoryInputs(t, matchStates, deltaByMatchId);
    const playerMatchHistories: Record<string, EnrichedPlayerMatchHistoryCard[]> = {};
    for (const p of t.players) {
      playerMatchHistories[p.playerId] = this.buildEnrichedPlayerHistory(
        t,
        p.playerId,
        allMatchHistoryInputs,
      );
    }

    // Strictly derive viewer authorization from sessionUser — NEVER trust spoofed query params!
    let effectiveViewerRole: string;
    let effectiveViewerPlayerId: string | undefined;
    let canSeeInviteCodes = false;

    if (viewer.internalPrivileged === true) {
      effectiveViewerRole = 'ORGANIZER';
      effectiveViewerPlayerId = undefined;
      canSeeInviteCodes = true;
    } else {
      const sessionUser = viewer.sessionUser ?? null;
      const isOrgOrHead = sessionUser ? this.isTournamentOrganizerOrHeadJudge(t, sessionUser) : false;
      const userJudges = sessionUser ? this.findUserJudgeAssignments(t, sessionUser) : [];
      const isStaff = isOrgOrHead || userJudges.length > 0;
      const ownPlayer = sessionUser ? (this.findUserInTournamentPlayers(t, sessionUser)?.player ?? null) : null;
      canSeeInviteCodes = isOrgOrHead;

      if (isStaff) {
        const requestedUpper = viewer.viewerRole?.trim().toUpperCase();
        if (requestedUpper === 'PLAYER') {
          effectiveViewerRole = 'PLAYER';
          effectiveViewerPlayerId = ownPlayer?.playerId ?? undefined;
        } else if (requestedUpper === 'SPECTATOR') {
          effectiveViewerRole = 'SPECTATOR';
          effectiveViewerPlayerId = undefined;
        } else {
          effectiveViewerRole = 'ORGANIZER';
          effectiveViewerPlayerId = undefined;
        }
      } else {
        effectiveViewerRole = 'PLAYER';
        effectiveViewerPlayerId = ownPlayer?.playerId ?? undefined;
      }
    }

    const deckRegistrations = this.filterDeckRegistrations(
      t,
      effectiveViewerPlayerId,
      effectiveViewerRole,
    );
    const { report: metagame } = this.computeTournamentMetagame([t]);
    const glickoLeaderboard = this.buildGlickoLeaderboard([t]);

    const players = t.players.map((p) => {
      const r = this.store.glickoRatings[p.playerId] ?? createDefaultGlicko2Rating(p.playerId);
      const opState = this.resolvePlayerOperationalState(t, p);
      return {
        ...p,
        glickoRating: Number(r.rating.toFixed(1)),
        glickoRd: Number(r.rd.toFixed(1)),
        ...opState,
      };
    });

    const rawJudges =
      t.judges && t.judges.length > 0
        ? t.judges
        : buildDefaultJudges(t.createdAt, t.organizerBladerId ?? null);
    const judges: JudgeAssignment[] = rawJudges.map((j) =>
      canSeeInviteCodes ? { ...j } : { ...j, inviteCode: undefined },
    );
    const correctionRequests = t.correctionRequests ?? [];
    const roundAdvanceGuard = this.computeRoundAdvanceGuard(t);

    return {
      tournament: this.buildTournamentSummary(t),
      players,
      waitlist: t.waitlist ?? [],
      swissRounds: t.swissRoundRecords,
      swissStandings,
      roundRobinRounds: t.roundRobinRounds ?? [],
      roundRobinResults: t.roundRobinResults ?? [],
      roundRobinStandings,
      timedRankedConfig: t.timedRankedConfig ?? null,
      timedRankedStandings,
      timedRankedQueue: t.timedRankedQueue ?? {},
      timedRankedActiveMatches: t.timedRankedActiveMatches ?? [],
      judges,
      correctionRequests,
      opsAuditLog: t.opsAuditLog ?? [],
      roundAdvanceGuard,
      unifiedFinalRankings,
      playerMatchHistories,
      topCutBracket: t.topCutBracket,
      matchStates,
      stadiums: t.stadiums,
      deckRegistrations,
      metagame,
      glickoLeaderboard,
      openConflicts: this.getOpenConflictsForTournament(id),
      latestEventSeq: this.processor.getLatestSeq(id),
    };
  }

  updatePlayerDeck(
    tournamentId: string,
    playerId: string,
    params: { phase: 'PHASE_1' | 'PHASE_2'; deck: Deck3on3Input },
    user: UserAccount,
  ): {
    ok: true;
    registration: PlayerDeckRegistration;
    validation: Deck3on3ValidationResult;
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    this.assertSelfPlayerOrOrganizer(t, playerId, user);
    const regIdx = t.deckRegistrations.findIndex((r) => r.playerId === playerId);
    if (regIdx === -1) {
      throw new HttpServiceError(
        404,
        'PLAYER_NOT_FOUND',
        `Player "${playerId}" is not registered in tournament "${tournamentId}".`,
      );
    }

    const validation = validateDeck3on3(params.deck, DEFAULT_PART_CATALOG);
    if (!validation.valid) {
      throw new HttpServiceError(
        400,
        'INVALID_DECK',
        validation.issues.map((i) => i.message).join(' | '),
        { valid: false, validation },
      );
    }

    const reg = t.deckRegistrations[regIdx]!;
    const nowIso = new Date().toISOString();

    if (params.phase === 'PHASE_1') {
      if (reg.status === 'DRAFT') {
        const res = submitDraftDeck(reg, params.deck.slots, DEFAULT_PART_CATALOG);
        t.deckRegistrations[regIdx] = res.registration;
        this.persist();
        return { ok: true, registration: res.registration, validation: res.validation };
      }

      if (reg.status === 'PHASE_1_LOCKED') {
        const hasPlayedSwissBout = Object.values(t.matchLedgers).some(
          (m) =>
            m.phase === 'SWISS' &&
            (m.config.p1Id === playerId || m.config.p2Id === playerId) &&
            m.events.length > 0,
        );
        if (hasPlayedSwissBout) {
          throw new HttpServiceError(
            409,
            'PHASE_1_DECK_LOCKED',
            'Phase 1 deck snapshot is immutable once Swiss bouts have been played.',
          );
        }

        // Pre-bout update: rebuild Phase 1 snapshot cleanly & rebind unplayed Swiss match configs
        const rebuilt = lockPhase1Decks(
          [
            submitDraftDeck(
              createDeckRegistration({
                registrationId: reg.registrationId,
                tournamentId: reg.tournamentId,
                playerId: reg.playerId,
                visibilityPolicy: reg.visibilityPolicy,
              }),
              params.deck.slots,
              DEFAULT_PART_CATALOG,
            ).registration,
          ],
          nowIso,
          DEFAULT_PART_CATALOG,
        ).registrations[0]!;

        t.deckRegistrations[regIdx] = rebuilt;
        if (rebuilt.phase1Snapshot) {
          for (const rec of Object.values(t.matchLedgers)) {
            if (rec.phase !== 'SWISS' || rec.events.length > 0) continue;
            if (rec.config.p1Id === playerId) {
              rec.config = { ...rec.config, p1DeckSnapshotId: rebuilt.phase1Snapshot.snapshotId };
            }
            if (rec.config.p2Id === playerId) {
              rec.config = { ...rec.config, p2DeckSnapshotId: rebuilt.phase1Snapshot.snapshotId };
            }
          }
        }
        this.persist();
        return { ok: true, registration: rebuilt, validation };
      }

      throw new HttpServiceError(
        409,
        'PHASE_1_DECK_LOCKED',
        `Cannot update Phase 1 deck in registration status "${reg.status}".`,
      );
    }

    // PHASE_2
    if (reg.status === 'PHASE_2_UNLOCK_WINDOW') {
      const res = submitPhase2Deck(reg, params.deck.slots, DEFAULT_PART_CATALOG);
      t.deckRegistrations[regIdx] = res.registration;
      this.persist();
      return { ok: true, registration: res.registration, validation: res.validation };
    }

    if (reg.status === 'PHASE_2_LOCKED') {
      const hasPlayedTopCutBout = Object.values(t.matchLedgers).some(
        (m) =>
          m.phase === 'TOPCUT' &&
          (m.config.p1Id === playerId || m.config.p2Id === playerId) &&
          m.events.length > 0,
      );
      if (hasPlayedTopCutBout) {
        throw new HttpServiceError(
          409,
          'PHASE_2_DECK_LOCKED',
          'Phase 2 deck snapshot is immutable once Top Cut bouts have been recorded for this player.',
        );
      }

      // Pre-bout update during Top Cut setup
      const tempWindow: PlayerDeckRegistration = {
        ...reg,
        status: 'PHASE_2_UNLOCK_WINDOW',
        phase2DraftSlots: null,
        phase2Snapshot: null,
      };
      const submitted = submitPhase2Deck(tempWindow, params.deck.slots, DEFAULT_PART_CATALOG);
      const locked = lockPhase2Decks([submitted.registration], nowIso, DEFAULT_PART_CATALOG)
        .registrations[0]!;
      t.deckRegistrations[regIdx] = locked;
      if (locked.phase2Snapshot) {
        for (const rec of Object.values(t.matchLedgers)) {
          if (rec.phase !== 'TOPCUT' || rec.events.length > 0) continue;
          if (rec.config.p1Id === playerId) {
            rec.config = { ...rec.config, p1DeckSnapshotId: locked.phase2Snapshot.snapshotId };
          }
          if (rec.config.p2Id === playerId) {
            rec.config = { ...rec.config, p2DeckSnapshotId: locked.phase2Snapshot.snapshotId };
          }
        }
      }
      this.persist();
      return { ok: true, registration: locked, validation };
    }

    throw new HttpServiceError(
      409,
      'PHASE_2_NOT_OPEN',
      `Player "${playerId}" is not in PHASE_2_UNLOCK_WINDOW (current status: "${reg.status}").`,
    );
  }

  private applyGlickoMatchOutcome(p1Id: string, p2Id: string, winnerId: string): void {
    const r1 = this.store.glickoRatings[p1Id] ?? createDefaultGlicko2Rating(p1Id);
    const r2 = this.store.glickoRatings[p2Id] ?? createDefaultGlicko2Rating(p2Id);
    const updated = updateGlicko2Ratings([r1, r2], [{ p1Id, p2Id, winnerId }]);
    for (const [pid, rating] of updated.entries()) {
      this.store.glickoRatings[pid] = {
        ...rating,
        rating: Number(rating.rating.toFixed(1)),
        rd: Number(rating.rd.toFixed(1)),
        volatility: Number(rating.volatility.toFixed(5)),
      };
    }
  }

  private releaseStadiumForMatch(t: TournamentRecord, matchId: string): void {
    const hosting = t.stadiums.find((s) => s.currentMatchId === matchId);
    if (!hosting) return;
    if (hosting.status === 'IN_PROGRESS' || hosting.status === 'CALLED') {
      t.stadiums = completeStadiumMatch(t.stadiums, hosting.stadiumId);
    }
  }

  private pairAndDispatchNextSwissRound(t: TournamentRecord): boolean {
    if (t.currentSwissRound >= t.swissRounds) {
      return false;
    }
    const nextRound = t.currentSwissRound + 1;
    if (t.swissRoundRecords.some((r) => r.round === nextRound)) {
      return false;
    }
    const nowIso = new Date().toISOString();
    const allPrevResults = t.swissRoundRecords.flatMap((r) => r.results);
    const nextPair = pairSwissRound({
      round: nextRound,
      players: t.players.map((p) => ({
        playerId: p.playerId,
        initialSeed: p.initialSeed,
        dropped: p.droppedAfterRound !== null,
        droppedAfterRound: p.droppedAfterRound,
      })),
      previousResults: allPrevResults,
      matchIdPrefix: `${t.id}-SW`,
    });

    const regMap = new Map(t.deckRegistrations.map((r) => [r.playerId, r]));
    const nextResults: SwissMatchResult[] = [];
    for (const p of nextPair.pairings) {
      if (p.isBye || p.p2Id === null) {
        nextResults.push({
          matchId: p.matchId,
          round: nextRound,
          p1Id: p.p1Id,
          p2Id: null,
          winnerId: p.p1Id,
          p1Points: 4,
          p2Points: 0,
          isBye: true,
        });
        continue;
      }
      const p1Snap = getActiveDeckSnapshotForPhase(regMap.get(p.p1Id)!, 'PHASE_1_SWISS');
      const p2Snap = getActiveDeckSnapshotForPhase(regMap.get(p.p2Id)!, 'PHASE_1_SWISS');
      t.matchLedgers[p.matchId] = {
        matchId: p.matchId,
        phase: 'SWISS',
        round: nextRound,
        roundLabel: `Swiss Round ${nextRound} - Table ${p.tableNumber}`,
        tableNumber: p.tableNumber,
        config: {
          matchId: p.matchId,
          p1Id: p.p1Id,
          p2Id: p.p2Id,
          p1DeckSnapshotId: p1Snap.snapshotId,
          p2DeckSnapshotId: p2Snap.snapshotId,
          targetScore: resolvePhaseTargetScore(t.matchFormat, 'SWISS', 4),
        },
        events: [],
      };
    }

    t.swissRoundRecords.push({
      round: nextRound,
      status: 'IN_PROGRESS',
      pairings: nextPair.pairings,
      results: nextResults,
      byePlayerId: nextPair.byePlayerId,
    });
    t.currentSwissRound = nextRound;

    t.stadiums = dispatchNextMatches(
      t.stadiums,
      nextPair.pairings
        .filter((p) => !p.isBye && p.p2Id !== null)
        .map((p) => ({
          matchId: p.matchId,
          p1Id: p.p1Id,
          p2Id: p.p2Id!,
          priority: 50 - p.tableNumber,
          readySinceIso: nowIso,
        })),
      nowIso,
    ).stadiums;
    return true;
  }

  private finalizeSwissMatchAndMaybePairNext(
    t: TournamentRecord,
    matchId: string,
    winnerId: string,
    p1Score: number,
    p2Score: number,
    autoAdvance = true,
  ): { roundCompleted: boolean; nextRoundPaired: boolean } {
    const roundRec = t.swissRoundRecords.find((r) =>
      r.pairings.some((p) => p.matchId === matchId),
    );
    if (!roundRec) {
      return { roundCompleted: false, nextRoundPaired: false };
    }

    const pairing = roundRec.pairings.find((p) => p.matchId === matchId)!;
    const existingIdx = roundRec.results.findIndex((r) => r.matchId === matchId);
    const result: SwissMatchResult = {
      matchId,
      round: roundRec.round,
      p1Id: pairing.p1Id,
      p2Id: pairing.p2Id,
      winnerId,
      p1Points: p1Score,
      p2Points: p2Score,
      isBye: pairing.isBye,
    };
    if (existingIdx >= 0) {
      roundRec.results[existingIdx] = result;
    } else {
      roundRec.results.push(result);
    }

    if (existingIdx < 0 && pairing.p2Id) {
      this.applyGlickoMatchOutcome(pairing.p1Id, pairing.p2Id, winnerId);
    }
    this.releaseStadiumForMatch(t, matchId);

    const nonByePairings = roundRec.pairings.filter((p) => !p.isBye && p.p2Id !== null);
    const completedIds = new Set(roundRec.results.map((r) => r.matchId));
    const roundCompleted = nonByePairings.every((p) => completedIds.has(p.matchId));

    const nowIso = new Date().toISOString();
    let nextRoundPaired = false;

    if (roundCompleted) {
      roundRec.status = 'COMPLETED';
      if (autoAdvance && roundRec.round === t.currentSwissRound && t.currentSwissRound < t.swissRounds) {
        nextRoundPaired = this.pairAndDispatchNextSwissRound(t);
      }
    } else {
      // Dispatch remaining unplayed pairings from current round
      const remaining = nonByePairings.filter((p) => !completedIds.has(p.matchId));
      t.stadiums = dispatchNextMatches(
        t.stadiums,
        remaining.map((p) => ({
          matchId: p.matchId,
          p1Id: p.p1Id,
          p2Id: p.p2Id!,
          priority: 50 - p.tableNumber,
          readySinceIso: nowIso,
        })),
        nowIso,
      ).stadiums;
    }

    return { roundCompleted, nextRoundPaired };
  }

  recordSwissResult(
    tournamentId: string,
    body: {
      matchId: string;
      winnerId: string;
      p1Score: number;
      p2Score: number;
      judgeId?: string;
      autoAdvance?: boolean;
      bouts?: Array<{
        winnerSide: MatchSide;
        finishType: FinishType;
        p1Slot: number;
        p2Slot: number;
      }>;
    },
    sessionUser: UserAccount,
  ): {
    ok: true;
    matchId: string;
    matchState: EnrichedMatchState;
    roundCompleted: boolean;
    nextRoundPaired: boolean;
    currentSwissRound: number;
    swissStandings: EnrichedSwissStandingRow[];
    stadiums: TournamentRecord['stadiums'];
    roundAdvanceGuard: RoundAdvanceGuardResult;
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    const ledger = t.matchLedgers[body.matchId];
    if (!ledger || ledger.phase !== 'SWISS') {
      throw new HttpServiceError(
        404,
        'SWISS_MATCH_NOT_FOUND',
        `Swiss match "${body.matchId}" not found in tournament "${tournamentId}".`,
      );
    }

    // 1. Self-match COI check on the authenticated actor first (always 403)
    this.assertNoRefereeSelfMatchConflict(
      t,
      ledger.config.p1Id,
      ledger.config.p2Id,
      undefined,
      sessionUser,
    );
    // 2. Strictly verify session judge/table authorization
    const effectiveJudge = this.resolveAndAssertJudgePermission(
      t,
      sessionUser,
      body.judgeId,
      this.resolveLedgerTableNumber(t, ledger),
    );
    // 3. Also check COI for the effective judge record if bound to a bladerId
    const officiatedByBladerId =
      this.assertNoRefereeSelfMatchConflict(
        t,
        ledger.config.p1Id,
        ledger.config.p2Id,
        effectiveJudge.judgeId,
        sessionUser,
      ) ?? sessionUser.bladerId;

    // 4. Match score integrity check against phase targetScore
    this.validateMatchScoreOrThrow({
      tournament: t,
      phase: 'SWISS',
      p1Id: ledger.config.p1Id,
      p2Id: ledger.config.p2Id,
      winnerId: body.winnerId,
      p1Score: body.p1Score,
      p2Score: body.p2Score,
      fallbackTarget: ledger.config.targetScore ?? 4,
    });

    const winnerSide: MatchSide = body.winnerId === ledger.config.p1Id ? 'P1' : 'P2';
    const nowMs = Date.now();
    const actorId = effectiveJudge.judgeId;
    if (officiatedByBladerId) {
      ledger.officiatedByBladerId = officiatedByBladerId;
    }

    if (body.bouts && body.bouts.length > 0) {
      const events: DomainMatchEvent[] = body.bouts.map((b, idx) => ({
        eventId: `${body.matchId}-rec-${idx + 1}`,
        seq: idx + 1,
        matchId: body.matchId,
        timestamp: new Date(nowMs + idx * 1000).toISOString(),
        actorId,
        type: 'BOUT_RECORDED',
        winnerSide: b.winnerSide,
        finishType: b.finishType,
        p1Slot: (b.p1Slot >= 1 && b.p1Slot <= 3 ? b.p1Slot : toDomainSlot(b.p1Slot)) as DeckSlotIndex,
        p2Slot: (b.p2Slot >= 1 && b.p2Slot <= 3 ? b.p2Slot : toDomainSlot(b.p2Slot)) as DeckSlotIndex,
        p1DeckSnapshotId: ledger.config.p1DeckSnapshotId,
        p2DeckSnapshotId: ledger.config.p2DeckSnapshotId,
      }));
      events.push({
        eventId: `${body.matchId}-rec-confirm`,
        seq: events.length + 1,
        matchId: body.matchId,
        timestamp: new Date(nowMs + events.length * 1000).toISOString(),
        actorId,
        type: 'MATCH_CONFIRMED',
        confirmedByRole: 'JUDGE',
      });
      ledger.events = events;
      ledger.boutProvenance = 'VERIFIED_BOUTS';
    } else {
      ledger.events = buildSyntheticBoutsForScore({
        config: ledger.config,
        p1Score: body.p1Score,
        p2Score: body.p2Score,
        winnerSide,
        actorId,
        baseTimeMs: nowMs,
      });
      ledger.boutProvenance = 'SCORE_ONLY';
    }

    const reduced = reduceMatchEvents(ledger.config, ledger.events);
    const { roundCompleted, nextRoundPaired } = this.finalizeSwissMatchAndMaybePairNext(
      t,
      body.matchId,
      body.winnerId,
      reduced.p1Score,
      reduced.p2Score,
      body.autoAdvance !== false,
    );

    t.updatedAt = new Date().toISOString();
    this.persist();

    const swissStandings = this.computeEnrichedStandings(t);
    const matchState = this.reduceEnrichedMatchState(t, ledger);
    const roundAdvanceGuard = this.computeRoundAdvanceGuard(t);

    this.realtime.broadcast(tournamentId, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId,
        latestEventSeq: this.processor.getLatestSeq(tournamentId),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
        matchId: body.matchId,
        matchState,
        stadiums: t.stadiums,
        currentSwissRound: t.currentSwissRound,
        swissStandings,
      },
      serverTs: Date.now(),
    });

    return {
      ok: true,
      matchId: body.matchId,
      matchState,
      roundCompleted,
      nextRoundPaired,
      currentSwissRound: t.currentSwissRound,
      swissStandings,
      stadiums: t.stadiums,
      roundAdvanceGuard,
    };
  }

  advanceSwissRound(
    tournamentId: string,
    body: { force?: boolean } = {},
    user?: UserAccount,
  ): {
    ok: true;
    currentSwissRound: number;
    pairedNextRound: boolean;
    alreadyFinalRound: boolean;
    guard: RoundAdvanceGuardResult;
    swissRounds: SwissRoundRecord[];
    swissStandings: EnrichedSwissStandingRow[];
    stadiums: TournamentRecord['stadiums'];
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    if (!user) {
      throw new HttpServiceError(401, 'AUTH_REQUIRED', 'Verified email login is required for this action.');
    }
    this.assertOrganizerOrHeadJudge(t, user);
    const roundRec =
      t.swissRoundRecords.find((r) => r.round === t.currentSwissRound) ??
      t.swissRoundRecords[t.swissRoundRecords.length - 1];
    if (!roundRec) {
      throw new HttpServiceError(
        409,
        'NO_ACTIVE_SWISS_ROUND',
        `Tournament "${tournamentId}" does not have an active Swiss round.`,
      );
    }

    const completedIds = new Set(roundRec.results.map((r) => r.matchId));
    const nonByePairings = roundRec.pairings.filter((p) => !p.isBye && p.p2Id !== null);
    const guard = evaluateRoundAdvanceGuard(
      nonByePairings.map((p) => ({
        matchId: p.matchId,
        tableNumber: p.tableNumber,
        completed: completedIds.has(p.matchId),
      })),
    );

    // Strictly enforce Round-Advance Guard: never silently skip unsubmitted tables
    if (!guard.allowed && body.force !== true) {
      throw new HttpServiceError(409, 'ROUND_INCOMPLETE', guard.message, { guard });
    }

    roundRec.status = 'COMPLETED';
    const alreadyFinalRound = t.currentSwissRound >= t.swissRounds;
    const pairedNextRound = alreadyFinalRound ? false : this.pairAndDispatchNextSwissRound(t);

    t.updatedAt = new Date().toISOString();
    this.persist();

    const swissStandings = this.computeEnrichedStandings(t);
    this.realtime.broadcast(tournamentId, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId,
        latestEventSeq: this.processor.getLatestSeq(tournamentId),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
        stadiums: t.stadiums,
        currentSwissRound: t.currentSwissRound,
        swissStandings,
      },
      serverTs: Date.now(),
    });

    return {
      ok: true,
      currentSwissRound: t.currentSwissRound,
      pairedNextRound,
      alreadyFinalRound,
      guard,
      swissRounds: t.swissRoundRecords,
      swissStandings,
      stadiums: t.stadiums,
    };
  }

  advanceToTopCut(
    tournamentId: string,
    unlockMinutes = 15,
    user?: UserAccount,
  ): {
    ok: true;
    tournament: TournamentSummary;
    qualifiers: string[];
    topCutBracket: NonNullable<TournamentRecord['topCutBracket']>;
    deckRegistrations: FilteredDeckRegistration[];
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    if (!user) {
      throw new HttpServiceError(401, 'AUTH_REQUIRED', 'Verified email login is required for this action.');
    }
    this.assertOrganizerOrHeadJudge(t, user);
    if (t.status === 'PHASE_2_UNLOCK_WINDOW' || t.status === 'TOPCUT' || t.status === 'COMPLETED') {
      throw new HttpServiceError(
        409,
        'ALREADY_IN_TOPCUT',
        `Tournament "${tournamentId}" has already advanced past Swiss (status: "${t.status}").`,
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const deadlineIso = new Date(nowMs + Math.max(1, unlockMinutes) * 60_000).toISOString();

    // Ensure Phase 1 decks are locked
    t.deckRegistrations = lockPhase1Decks(
      t.deckRegistrations,
      nowIso,
      DEFAULT_PART_CATALOG,
    ).registrations;

    const cutSize =
      t.topCutConfig.format === 'AFL_FINAL_EIGHT'
        ? 8
        : t.topCutConfig.upperCount + t.topCutConfig.lowerCount;
    if (cutSize < 2) {
      throw new HttpServiceError(
        409,
        'NO_TOPCUT_CONFIGURED',
        `Tournament "${tournamentId}" is configured without a Top Cut playoff stage.`,
      );
    }

    const activePlayerIds = new Set(
      t.players.filter((p) => p.droppedAfterRound === null).map((p) => p.playerId),
    );
    const orderedIds =
      t.entryStage === 'TIMED_RANKED_TO_TOPCUT'
        ? this.computeTimedRankedView(t)
            .standings.filter((s) => activePlayerIds.has(s.playerId))
            .map((s) => s.playerId)
        : t.entryStage === 'ROUND_ROBIN'
          ? this.computeEnrichedRoundRobinStandings(t)
              .filter((s) => s.active)
              .map((s) => s.playerId)
          : this.computeEnrichedStandings(t)
              .filter((s) => s.active)
              .map((s) => s.playerId);

    const qualifiers = orderedIds.slice(0, cutSize);
    if (qualifiers.length < cutSize) {
      throw new HttpServiceError(
        400,
        'INSUFFICIENT_QUALIFIERS',
        `Need ${cutSize} active players for Top Cut, but only ${qualifiers.length} are eligible.`,
      );
    }
    t.deckRegistrations = openPhase2UnlockWindow(
      t.deckRegistrations,
      new Set(qualifiers),
      nowIso,
      deadlineIso,
    );

    try {
      t.topCutBracket = createBracket({
        config: t.topCutConfig,
        seededPlayerIds: qualifiers,
      });
    } catch (err) {
      throw new HttpServiceError(
        400,
        'INVALID_BRACKET_CONFIG',
        err instanceof Error ? err.message : 'Invalid Top Cut bracket configuration.',
      );
    }

    // Clear Swiss stadium occupancy cleanly for Top Cut dispatch
    t.stadiums = createStadiumPool(
      t.stadiums.map((s) => ({ stadiumId: s.stadiumId, name: s.name })),
    );
    t.status = 'PHASE_2_UNLOCK_WINDOW';
    t.currentPhase = 'PHASE_2_TOPCUT';
    t.updatedAt = nowIso;
    this.persist();

    this.realtime.broadcast(tournamentId, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId,
        latestEventSeq: this.processor.getLatestSeq(tournamentId),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
        bracketUpdated: true,
        topCutBracket: t.topCutBracket,
        stadiums: t.stadiums,
      },
      serverTs: Date.now(),
    });

    return {
      ok: true,
      tournament: this.buildTournamentSummary(t),
      qualifiers,
      topCutBracket: t.topCutBracket,
      deckRegistrations: this.filterDeckRegistrations(t, undefined, 'ORGANIZER'),
    };
  }

  private ensureReadyTopCutLedgersAndDispatch(t: TournamentRecord): void {
    if (!t.topCutBracket) return;
    const regMap = new Map(t.deckRegistrations.map((r) => [r.playerId, r]));
    const readyNodes = getReadyBracketMatches(t.topCutBracket);
    const nowIso = new Date().toISOString();

    for (const node of readyNodes) {
      if (!node.p1Id || !node.p2Id) continue;
      if (t.matchLedgers[node.matchId]) continue;

      const p1Reg = regMap.get(node.p1Id);
      const p2Reg = regMap.get(node.p2Id);
      if (!p1Reg || !p2Reg) continue;

      const p1Snap = getActiveDeckSnapshotForPhase(p1Reg, 'PHASE_2_TOPCUT');
      const p2Snap = getActiveDeckSnapshotForPhase(p2Reg, 'PHASE_2_TOPCUT');

      const initialAdvantage =
        node.grandFinalsAdvantage?.playerId &&
        node.grandFinalsAdvantage.type === 'POINT_PLUS_ONE'
          ? {
              side: (node.grandFinalsAdvantage.playerId === node.p1Id ? 'P1' : 'P2') as MatchSide,
              points: 1,
            }
          : undefined;

      t.matchLedgers[node.matchId] = {
        matchId: node.matchId,
        phase: 'TOPCUT',
        round: node.round,
        roundLabel: node.roundLabel,
        config: {
          matchId: node.matchId,
          p1Id: node.p1Id,
          p2Id: node.p2Id,
          p1DeckSnapshotId: p1Snap.snapshotId,
          p2DeckSnapshotId: p2Snap.snapshotId,
          targetScore: resolvePhaseTargetScore(t.matchFormat, 'TOPCUT', 4),
          initialAdvantage,
        },
        events: [],
      };
    }

    t.stadiums = dispatchNextMatches(
      t.stadiums,
      readyNodes
        .filter((n) => n.p1Id && n.p2Id)
        .map((n) => ({
          matchId: n.matchId,
          p1Id: n.p1Id!,
          p2Id: n.p2Id!,
          priority: lanePriority(n.lane),
          readySinceIso: nowIso,
        })),
      nowIso,
    ).stadiums;
  }

  lockTopCutDecks(tournamentId: string, user: UserAccount): {
    ok: true;
    tournament: TournamentSummary;
    autoClonedPlayerIds: string[];
    resubmittedPlayerIds: string[];
    topCutBracket: NonNullable<TournamentRecord['topCutBracket']>;
    stadiums: TournamentRecord['stadiums'];
    deckRegistrations: FilteredDeckRegistration[];
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    this.assertOrganizerOrHeadJudge(t, user);
    if (t.status !== 'PHASE_2_UNLOCK_WINDOW' || !t.topCutBracket) {
      throw new HttpServiceError(
        409,
        'NOT_IN_PHASE_2_UNLOCK_WINDOW',
        `Tournament "${tournamentId}" is not in PHASE_2_UNLOCK_WINDOW (current status: "${t.status}").`,
      );
    }

    const nowIso = new Date().toISOString();
    const locked = lockPhase2Decks(t.deckRegistrations, nowIso, DEFAULT_PART_CATALOG);
    t.deckRegistrations = locked.registrations;
    t.status = 'TOPCUT';
    t.currentPhase = 'PHASE_2_TOPCUT';
    t.updatedAt = nowIso;

    this.ensureReadyTopCutLedgersAndDispatch(t);
    this.persist();

    this.realtime.broadcast(tournamentId, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId,
        latestEventSeq: this.processor.getLatestSeq(tournamentId),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
        bracketUpdated: true,
        topCutBracket: t.topCutBracket,
        stadiums: t.stadiums,
      },
      serverTs: Date.now(),
    });

    return {
      ok: true,
      tournament: this.buildTournamentSummary(t),
      autoClonedPlayerIds: locked.autoClonedPlayerIds,
      resubmittedPlayerIds: locked.resubmittedPlayerIds,
      topCutBracket: t.topCutBracket,
      stadiums: t.stadiums,
      deckRegistrations: this.filterDeckRegistrations(t, undefined, 'ORGANIZER'),
    };
  }

  // --- 5. Local-First Idempotent Judge Commands & Real-Time Sync ---

  submitJudgeCommand(
    tournamentId: string,
    req: Omit<SubmitCommandRequest, 'tournamentId'> & { tournamentId?: string },
    sessionUser: UserAccount,
  ): CommandSubmitAck & {
    matchState: EnrichedMatchState | null;
    bracketUpdated: boolean;
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    const ledger = t.matchLedgers[req.matchId];
    if (!ledger) {
      throw new HttpServiceError(
        404,
        'MATCH_NOT_FOUND',
        `Match "${req.matchId}" not found or not yet ready in tournament "${tournamentId}".`,
      );
    }

    this.assertNoRefereeSelfMatchConflict(
      t,
      ledger.config.p1Id,
      ledger.config.p2Id,
      undefined,
      sessionUser,
    );
    const effectiveJudge = this.resolveAndAssertJudgePermission(
      t,
      sessionUser,
      req.actorId,
      this.resolveLedgerTableNumber(t, ledger),
      { allowSyntheticOrganizerActorId: true },
    );
    const officiatedByBladerId =
      this.assertNoRefereeSelfMatchConflict(
        t,
        ledger.config.p1Id,
        ledger.config.p2Id,
        effectiveJudge.judgeId,
        sessionUser,
      ) ?? sessionUser.bladerId;

    const existingPersistedConflict = this.conflictByCommandId.get(req.commandId);
    if (existingPersistedConflict) {
      return {
        outcome: 'CONFLICT',
        deduplicated: true,
        actualVersion: this.processor.getMatchVersion(tournamentId, req.matchId),
        conflict: existingPersistedConflict,
        matchState: this.reduceEnrichedMatchState(t, ledger),
        bracketUpdated: false,
      };
    }

    const ack = this.processor.submitCommand({
      ...req,
      tournamentId,
    });

    if (ack.deduplicated) {
      return {
        ...ack,
        matchState: this.reduceEnrichedMatchState(t, ledger),
        bracketUpdated: false,
      };
    }

    if (ack.outcome === 'CONFLICT') {
      let persistedConflict = ack.conflict;
      if (persistedConflict) {
        if (this.conflictsById.has(persistedConflict.conflictId)) {
          this.conflictIdHighWater += 1;
          persistedConflict = {
            ...persistedConflict,
            conflictId: `conflict-${this.conflictIdHighWater}`,
          };
        } else {
          persistedConflict = { ...persistedConflict };
          const numMatch = /^conflict-(\d+)$/.exec(persistedConflict.conflictId);
          if (numMatch?.[1]) {
            const parsed = Number.parseInt(numMatch[1], 10);
            if (Number.isFinite(parsed) && parsed > this.conflictIdHighWater) {
              this.conflictIdHighWater = parsed;
            }
          }
        }
        this.conflictsById.set(persistedConflict.conflictId, persistedConflict);
        this.conflictByCommandId.set(persistedConflict.commandId, persistedConflict);
      }
      this.persist();
      if (persistedConflict) {
        this.realtime.broadcast(tournamentId, {
          type: 'CONFLICT',
          conflict: persistedConflict,
          tournamentId,
        });
      }
      return {
        ...ack,
        conflict: persistedConflict,
        matchState: this.reduceEnrichedMatchState(t, ledger),
        bracketUpdated: false,
      };
    }

    if (ack.outcome === 'REJECTED' || !ack.event) {
      return {
        ...ack,
        matchState: this.reduceEnrichedMatchState(t, ledger),
        bracketUpdated: false,
      };
    }

    if (req.payload.type === 'JUDGE_OVERRIDE' && req.payload.resolvesConflictId) {
      const targetConflict = this.conflictsById.get(req.payload.resolvesConflictId);
      if (targetConflict && targetConflict.status === 'OPEN') {
        targetConflict.status = 'RESOLVED_ACCEPTED';
        targetConflict.resolvedBy = req.actorId;
        targetConflict.resolvedAt = ack.event.serverTs;
      }
    }

    // Apply committed sync event to @beyblade-x/domain match ledger
    const domainEvent = translateSyncEventToDomainEvent(ack.event, ledger.config);
    ledger.events = appendMatchEvent(ledger.events, domainEvent);
    if (officiatedByBladerId) {
      ledger.officiatedByBladerId = officiatedByBladerId;
    }
    this.store.syncEvents.push(ack.event);

    const reduced = reduceMatchEvents(ledger.config, ledger.events);

    // Transition stadium to IN_PROGRESS if currently CALLED
    const hostingStadium = t.stadiums.find((s) => s.currentMatchId === req.matchId);
    if (hostingStadium && hostingStadium.status === 'CALLED') {
      t.stadiums = startStadiumMatch(t.stadiums, hostingStadium.stadiumId, req.actorId);
    }

    // Transition bracket node to IN_PROGRESS when first live event arrives
    let bracketUpdated = false;
    if (ledger.phase === 'TOPCUT' && t.topCutBracket) {
      const node = t.topCutBracket.matches[req.matchId];
      if (node && node.status === 'READY' && reduced.status !== 'COMPLETED') {
        t.topCutBracket = {
          ...t.topCutBracket,
          matches: {
            ...t.topCutBracket.matches,
            [node.matchId]: { ...node, status: 'IN_PROGRESS' },
          },
        };
        bracketUpdated = true;
      }
    }

    // Auto-advance bracket or Swiss when match is confirmed / completed
    let swissStandings: EnrichedSwissStandingRow[] | undefined;
    if (reduced.status === 'COMPLETED' && reduced.winnerId) {
      if (ledger.phase === 'TOPCUT' && t.topCutBracket) {
        const node = t.topCutBracket.matches[req.matchId];
        if (node && node.status !== 'COMPLETED') {
          t.topCutBracket = advanceBracketMatch(t.topCutBracket, req.matchId, reduced.winnerId);
          bracketUpdated = true;
          this.applyGlickoMatchOutcome(ledger.config.p1Id, ledger.config.p2Id, reduced.winnerId);
          this.releaseStadiumForMatch(t, req.matchId);
          this.ensureReadyTopCutLedgersAndDispatch(t);

          if (t.topCutBracket.completed) {
            t.status = 'COMPLETED';
            t.currentPhase = 'COMPLETED';
            if (t.pinId && this.store.globePins[t.pinId]) {
              this.store.globePins[t.pinId] = {
                ...this.store.globePins[t.pinId]!,
                status: 'COMPLETED',
              };
            }
          }
        }
      } else if (ledger.phase === 'SWISS') {
        this.finalizeSwissMatchAndMaybePairNext(
          t,
          req.matchId,
          reduced.winnerId,
          reduced.p1Score,
          reduced.p2Score,
        );
        swissStandings = this.computeEnrichedStandings(t);
      }
    }

    // Refresh live pulsing heartbeat for the tournament's globe pin (throttled to 60s granularity against 15m TTL)
    if (t.pinId && this.store.globePins[t.pinId] && t.status !== 'COMPLETED') {
      const existingPin = this.store.globePins[t.pinId]!;
      const nowMs = Date.now();
      if (
        existingPin.status !== 'LIVE_PULSING' ||
        nowMs - existingPin.lastHeartbeatAtUtc >= 60_000
      ) {
        const refreshed = refreshPinHeartbeat(existingPin, nowMs);
        this.store.globePins[t.pinId] = {
          ...existingPin,
          status: refreshed.status,
          lastHeartbeatAtUtc: refreshed.lastHeartbeatAtUtc,
        };
      }
    }

    t.updatedAt = new Date().toISOString();
    this.persist();

    const matchState = this.reduceEnrichedMatchState(t, ledger);
    const tournamentPatch: TournamentPatch = {
      tournamentId,
      latestEventSeq: ack.event.eventSeq,
      tournamentStatus: t.status,
      currentPhase: t.currentPhase,
      matchId: req.matchId,
      matchState,
      bracketUpdated,
      topCutBracket: bracketUpdated ? t.topCutBracket : undefined,
      stadiums: t.stadiums,
      currentSwissRound: t.currentSwissRound,
      swissStandings,
    };

    this.realtime.broadcast(tournamentId, {
      type: 'EVENT',
      event: ack.event,
      tournamentPatch,
    });

    return {
      ...ack,
      matchState,
      bracketUpdated,
    };
  }

  getEventsAfter(tournamentId: string, afterSeq: number, limit = 500): EventCatchupResponse {
    this.getTournamentOrThrow(tournamentId);
    return this.processor.getEventsAfter(tournamentId, afterSeq, limit);
  }

  getLatestSeq(tournamentId?: string): number {
    return this.processor.getLatestSeq(tournamentId);
  }

  getConflicts(tournamentId: string): {
    conflicts: ConflictRecord[];
    openConflicts: ConflictRecord[];
  } {
    this.getTournamentOrThrow(tournamentId);
    return {
      conflicts: this.getAllConflictsForTournament(tournamentId),
      openConflicts: this.getOpenConflictsForTournament(tournamentId),
    };
  }

  resolveConflict(
    tournamentId: string,
    conflictId: string,
    body: {
      action?: 'DISCARD' | 'OVERRIDE';
      headJudgeId?: string;
      overrideScoreP1?: number;
      overrideScoreP2?: number;
      winnerSide?: MatchSide;
      reason?: string;
    },
    user: UserAccount,
  ): {
    ok: true;
    conflict: ConflictRecord;
    ack?: CommandSubmitAck;
    matchState?: EnrichedMatchState | null;
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    this.assertOrganizerOrHeadJudge(t, user);
    const all = this.getAllConflictsForTournament(tournamentId);
    const target = all.find((c) => c.conflictId === conflictId);
    if (!target) {
      throw new HttpServiceError(
        404,
        'CONFLICT_NOT_FOUND',
        `Conflict "${conflictId}" not found in tournament "${tournamentId}".`,
      );
    }

    const headJudgeId = body.headJudgeId?.trim() || 'judge-head';
    if (body.action === 'OVERRIDE' && body.overrideScoreP1 !== undefined && body.overrideScoreP2 !== undefined) {
      const actualVersion = this.processor.getMatchVersion(tournamentId, target.matchId);
      const res = this.submitJudgeCommand(
        tournamentId,
        {
          commandId: `override-${conflictId}-${Date.now()}`,
          matchId: target.matchId,
          expectedVersion: actualVersion,
          actorId: headJudgeId,
          actorRole: 'HEAD_JUDGE',
          clientTs: Date.now(),
          payload: {
            type: 'JUDGE_OVERRIDE',
            resolvesConflictId: conflictId,
            overrideScoreP1: body.overrideScoreP1,
            overrideScoreP2: body.overrideScoreP2,
            winnerSide: body.winnerSide,
            reason: body.reason || `Head judge resolved conflict ${conflictId}`,
          },
        },
        user,
      );
      const updated = this.conflictsById.get(conflictId)!;
      return { ok: true, conflict: updated, ack: res, matchState: res.matchState };
    }

    const inProcessor = this.processor
      .getAllConflicts(tournamentId)
      .some((c) => c.conflictId === conflictId);
    if (inProcessor) {
      const resolved = this.processor.resolveConflictDiscard(conflictId, headJudgeId);
      target.status = resolved.status;
      target.resolvedBy = resolved.resolvedBy;
      target.resolvedAt = resolved.resolvedAt;
    } else {
      target.status = 'RESOLVED_DISCARDED';
      target.resolvedBy = headJudgeId;
      target.resolvedAt = Date.now();
    }
    this.persist();
    return { ok: true, conflict: target };
  }

  // --- 6. Metagame Telemetry & Entity-Anchored Discussions ---

  private resolveTournamentChampionDeck(t: TournamentRecord): ChampionDeckSnapshotDto | null {
    const isVisible =
      t.status === 'COMPLETED' ||
      t.deckVisibility === 'OPEN_ALL_PHASES' ||
      (t.deckVisibility === 'CLOSED_SWISS_OPEN_TOPCUT' && t.status === 'TOPCUT');
    if (!isVisible) return null;

    const { championPlayerId } = this.extractTournamentTopPlacements(t);
    const standings = this.computeEnrichedStandings(t);
    const targetPlayerId = championPlayerId ?? standings[0]?.playerId ?? null;
    if (!targetPlayerId) return null;

    const reg = t.deckRegistrations.find((r) => r.playerId === targetPlayerId);
    const snap = reg?.phase2Snapshot ?? reg?.phase1Snapshot ?? null;
    if (!snap) return null;

    const player = t.players.find((p) => p.playerId === targetPlayerId);
    const stRow = standings.find((r) => r.playerId === targetPlayerId);
    const recordLabel = stRow ? `${stRow.wins}W - ${stRow.losses}L` : 'CHAMPION';
    return {
      playerId: targetPlayerId,
      playerName: player?.name ?? targetPlayerId,
      handle: player?.handle ?? targetPlayerId,
      placementLabel: championPlayerId ? '#1 CHAMPION' : '#1 SEED',
      recordLabel,
      phase: snap.phase,
      slots: snap.slots,
      canonicalSignatures: snap.canonicalSignatures,
    };
  }

  getMetagame(params: {
    tournamentId?: string;
    segment?: 'ALL' | 'SWISS' | 'TOPCUT';
    region?: string;
    format?: 'ALL' | '3ON3' | '1ON1';
    windowDays?: number;
    minPlayers?: number;
    skillTier?: 'ALL' | 'HIGH_ELO';
    includePrivate?: boolean;
  }): MetagameTelemetryReport & {
    segment: 'ALL' | 'SWISS' | 'TOPCUT';
    activeSegment: SegmentTelemetryReport;
    glickoLeaderboard: GlickoLeaderboardEntry[];
    filtersApplied: MetaAppliedFilters;
    includedTournamentCount: number;
    excludedInProgressCount: number;
    championDeck: ChampionDeckSnapshotDto | null;
  } {
    const regionFilter = (params.region ?? 'ALL').trim().toUpperCase() || 'ALL';
    const formatFilter: 'ALL' | '3ON3' | '1ON1' =
      params.format === '3ON3' || params.format === '1ON1' ? params.format : 'ALL';
    const windowDays =
      typeof params.windowDays === 'number' && Number.isFinite(params.windowDays) && params.windowDays > 0
        ? Math.floor(params.windowDays)
        : 0;
    const minPlayers =
      typeof params.minPlayers === 'number' && Number.isFinite(params.minPlayers) && params.minPlayers > 0
        ? Math.floor(params.minPlayers)
        : 0;
    const skillTier: 'ALL' | 'HIGH_ELO' =
      params.skillTier === 'HIGH_ELO' ? 'HIGH_ELO' : 'ALL';
    const isSingleTournament = Boolean(params.tournamentId);

    let candidates: TournamentRecord[];
    if (params.tournamentId) {
      candidates = [this.getTournamentOrThrow(params.tournamentId)];
    } else {
      const cutoffMs = windowDays > 0 ? Date.now() - windowDays * 24 * 60 * 60 * 1000 : 0;
      candidates = Object.values(this.store.tournaments).filter((t) => {
        if (!params.includePrivate && t.visibility === 'PRIVATE_INVITE_ONLY') {
          return false;
        }
        if (minPlayers > 0 && t.players.length < minPlayers) {
          return false;
        }
        if (cutoffMs > 0) {
          const ts = Date.parse(t.updatedAt || t.createdAt);
          if (Number.isFinite(ts) && ts < cutoffMs) return false;
        }
        if (regionFilter !== 'ALL' && regionFilter !== 'GLOBAL') {
          const cc = (t.countryCode ?? '').trim().toUpperCase();
          if (cc !== regionFilter) return false;
        }
        if (formatFilter === '1ON1' && t.matchFormat !== '1ON1_4') {
          return false;
        }
        if (formatFilter === '3ON3' && t.matchFormat === '1ON1_4') {
          return false;
        }
        return true;
      });
    }

    const antiLeakageActive = !isSingleTournament;
    const { report, excludedInProgressCount } = this.computeTournamentMetagame(candidates, {
      enforceAntiLeakage: antiLeakageActive,
      skillTier,
    });
    const segment = params.segment ?? 'ALL';
    const activeSegment =
      segment === 'SWISS' ? report.swiss : segment === 'TOPCUT' ? report.topCut : report.all;

    const championDeck =
      isSingleTournament && candidates[0]
        ? this.resolveTournamentChampionDeck(candidates[0])
        : null;

    return {
      ...report,
      segment,
      activeSegment,
      glickoLeaderboard: this.buildGlickoLeaderboard(candidates),
      filtersApplied: {
        tournamentId: params.tournamentId ?? null,
        segment,
        region: regionFilter,
        format: formatFilter,
        windowDays,
        minPlayers,
        skillTier,
        antiLeakageActive,
      },
      includedTournamentCount: Math.max(0, candidates.length - excludedInProgressCount),
      excludedInProgressCount,
      championDeck,
    };
  }

  getPartSynergyRecommendations(input: {
    anchorPartId: string;
    region?: string;
  }): {
    anchorPartId: string;
    anchorMoldId: string;
    recommendations: Array<PartSynergyEntry & { partnerPartId: string }>;
    liveMatchSampleSize: number;
  } {
    const part = DEFAULT_PART_CATALOG.get(input.anchorPartId.trim());
    const anchorMoldId = part?.canonicalMoldId ?? input.anchorPartId.trim();

    const moldToPartId = new Map<string, string>();
    for (const p of DEFAULT_PART_CATALOG.values()) {
      if (!moldToPartId.has(p.canonicalMoldId)) {
        moldToPartId.set(p.canonicalMoldId, p.id);
      }
    }

    const meta = this.getMetagame({
      region: input.region,
      segment: 'ALL',
      includePrivate: true,
    });
    const liveList: Array<PartSynergyEntry & { partnerPartId: string }> = (
      meta.all.partSynergies[anchorMoldId] ?? []
    )
      .filter((entry) => entry.coUsageCount >= 1)
      .map((entry) => ({
        ...entry,
        partnerPartId: DEFAULT_PART_CATALOG.has(entry.partnerMoldId)
          ? entry.partnerMoldId
          : (moldToPartId.get(entry.partnerMoldId) ?? entry.partnerMoldId),
      }))
      .filter((entry) => DEFAULT_PART_CATALOG.has(entry.partnerPartId));

    const CURATED_BY_TYPE: Record<
      string,
      Array<{ partnerPartId: string; partnerCategory: string }>
    > = {
      ATTACK: [
        { partnerPartId: 'ratchet-1-60', partnerCategory: 'RATCHET' },
        { partnerPartId: 'ratchet-3-60', partnerCategory: 'RATCHET' },
        { partnerPartId: 'bit-lr', partnerCategory: 'BIT' },
        { partnerPartId: 'bit-r', partnerCategory: 'BIT' },
        { partnerPartId: 'bit-f', partnerCategory: 'BIT' },
        { partnerPartId: 'cx-assist-slash', partnerCategory: 'CX_ASSIST_BLADE' },
      ],
      STAMINA: [
        { partnerPartId: 'ratchet-9-60', partnerCategory: 'RATCHET' },
        { partnerPartId: 'ratchet-3-60', partnerCategory: 'RATCHET' },
        { partnerPartId: 'bit-b', partnerCategory: 'BIT' },
        { partnerPartId: 'bit-fb', partnerCategory: 'BIT' },
        { partnerPartId: 'bit-lo', partnerCategory: 'BIT' },
        { partnerPartId: 'cx-assist-wheel', partnerCategory: 'CX_ASSIST_BLADE' },
      ],
      DEFENSE: [
        { partnerPartId: 'ratchet-9-60', partnerCategory: 'RATCHET' },
        { partnerPartId: 'ratchet-7-60', partnerCategory: 'RATCHET' },
        { partnerPartId: 'bit-h', partnerCategory: 'BIT' },
        { partnerPartId: 'bit-w', partnerCategory: 'BIT' },
        { partnerPartId: 'bit-b', partnerCategory: 'BIT' },
        { partnerPartId: 'cx-assist-bumper', partnerCategory: 'CX_ASSIST_BLADE' },
      ],
      BALANCE: [
        { partnerPartId: 'ratchet-5-60', partnerCategory: 'RATCHET' },
        { partnerPartId: 'ratchet-9-60', partnerCategory: 'RATCHET' },
        { partnerPartId: 'bit-e', partnerCategory: 'BIT' },
        { partnerPartId: 'bit-p', partnerCategory: 'BIT' },
        { partnerPartId: 'bit-h', partnerCategory: 'BIT' },
        { partnerPartId: 'cx-assist-wheel', partnerCategory: 'CX_ASSIST_BLADE' },
      ],
    };

    const existingMolds = new Set(liveList.map((e) => e.partnerMoldId));
    const isCxAnchor =
      part?.line === 'CX' ||
      part?.line === 'CX_EXPAND' ||
      part?.category === 'CX_MAIN_BLADE' ||
      part?.category === 'CX_METAL_BLADE';
    const isIntegratedBlade = part?.category === 'UX_EXPAND_BLADE';

    const curatedCandidates = CURATED_BY_TYPE[part?.beyType ?? 'BALANCE'] ?? CURATED_BY_TYPE.BALANCE!;
    const merged: Array<PartSynergyEntry & { partnerPartId: string }> = [...liveList];

    for (const c of curatedCandidates) {
      if (merged.length >= 6) break;
      const partnerDef = DEFAULT_PART_CATALOG.get(c.partnerPartId);
      if (!partnerDef) continue;
      if (existingMolds.has(partnerDef.canonicalMoldId)) continue;
      if (c.partnerCategory === 'CX_ASSIST_BLADE' && !isCxAnchor) continue;
      if (c.partnerCategory === 'RATCHET' && isIntegratedBlade) continue;
      existingMolds.add(partnerDef.canonicalMoldId);
      merged.push({
        anchorMoldId,
        partnerMoldId: partnerDef.canonicalMoldId,
        partnerPartId: partnerDef.id,
        partnerCategory: c.partnerCategory,
        coUsageCount: 0,
        coMatchWins: 0,
        coMatchLosses: 0,
        coMatchWinRate: 0,
        synergyLift: 0,
        wilsonLower95: 0,
        source: 'COMMUNITY_BASELINE',
      });
    }

    return {
      anchorPartId: input.anchorPartId,
      anchorMoldId,
      recommendations: merged.slice(0, 6),
      liveMatchSampleSize: meta.all.totalMatches,
    };
  }

  listDiscussions(params: {
    targetType?: DiscussionTargetType;
    targetId?: string;
    viewerUserId?: string;
  }): {
    discussions: DiscussionPost[];
    posts: DiscussionPost[];
    total: number;
  } {
    let items = [...this.store.discussions];
    if (params.targetType) {
      items = items.filter((d) => d.targetType === params.targetType);
    }
    if (params.targetId) {
      items = items.filter((d) => d.targetId === params.targetId);
    }
    if (params.viewerUserId) {
      items = filterBlockedUserContent(items, this.store.ugcBlocks, params.viewerUserId);
    }
    items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return {
      discussions: items,
      posts: items,
      total: items.length,
    };
  }

  async createDiscussion(
    user: UserAccount,
    input: {
      targetType: DiscussionTargetType;
      targetId: string;
      targetLabel?: string;
      authorId?: string;
      authorName?: string;
      body: string;
      embeddedDeckSnapshotId?: string;
      embeddedComboPartIds?: string[];
    },
  ): Promise<{
    ok: true;
    post: DiscussionPost;
    moderation: UgcModerationGateResult;
  }> {
    const cleanAuthorName =
      input.authorName !== undefined
        ? this.requireSanitizedDisplayName(input.authorName, { minLength: 1, maxLength: 80 }, 'authorName')
        : this.requireSanitizedDisplayName(user.displayName, { minLength: 1, maxLength: 80 }, 'authorName');
    const cleanBody = this.requireSanitizedText(
      input.body,
      { maxLength: 2000, allowNewlines: true },
      'body',
    );
    const cleanTargetLabel =
      input.targetLabel !== undefined
        ? sanitizeDisplayText(input.targetLabel, { maxLength: 160 }) || undefined
        : undefined;

    const authorId = user.bladerId;
    const moderation = await this.ugcModerationGate.checkText({
      openid: authorId,
      scene: 3,
      content: cleanBody,
      nickname: cleanAuthorName,
    });

    if (moderation.decision === 'BLOCK') {
      throw new HttpServiceError(422, 'UGC_MODERATION_BLOCKED', moderation.reason, {
        moderation,
      });
    }

    const post: DiscussionPost = {
      postId: `disc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      targetType: input.targetType,
      targetId: input.targetId,
      targetLabel: cleanTargetLabel,
      authorId,
      authorName: cleanAuthorName,
      body: cleanBody,
      embeddedDeckSnapshotId: input.embeddedDeckSnapshotId,
      embeddedComboPartIds: input.embeddedComboPartIds,
      createdAt: new Date().toISOString(),
      moderationTraceId: moderation.traceId,
      reportCount: 0,
    };

    this.store.discussions.unshift(post);
    this.persist();

    return { ok: true, post, moderation };
  }

  reportDiscussion(
    user: UserAccount,
    postId: string,
    input: {
      reporterUserId?: string;
      reason?: UgcReportReason;
      details?: string;
      blockAuthor?: boolean;
    },
  ): {
    ok: true;
    report: UgcReportDto;
    blocked: boolean;
  } {
    const post = this.store.discussions.find((d) => d.postId === postId);
    if (!post) {
      throw new HttpServiceError(404, 'DISCUSSION_NOT_FOUND', `Discussion post "${postId}" not found.`);
    }

    const reporterUserId = user.bladerId;
    const cleanDetails =
      input.details !== undefined
        ? sanitizeDisplayText(input.details, { maxLength: 1000, allowNewlines: true }) || undefined
        : undefined;
    const now = Date.now();
    const reportDto: UgcReportDto = {
      reportId: `rep-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      reporterUserId,
      targetUserId: post.authorId,
      contentKind: 'DECK_SQUARE_POST',
      contentId: post.postId,
      reason: input.reason ?? 'HARASSMENT_OR_HATE',
      details: cleanDetails,
      createdAtUtc: now,
    };

    const validated = validateUgcReport(reportDto);
    this.store.ugcReports.push(validated);
    post.reportCount += 1;

    let blocked = false;
    if (input.blockAuthor) {
      const blockDto: UgcBlockUserDto = {
        blockerUserId: reporterUserId,
        blockedUserId: post.authorId,
        reason: cleanDetails ?? input.reason,
        createdAtUtc: now,
      };
      this.store.ugcBlocks.push(blockDto);
      blocked = true;
    }

    this.persist();
    return { ok: true, report: validated, blocked };
  }

  // ==========================================================================
  // --- 7. v2 6-Digit Email OTP Auth, Sessions & Progressive Passkey ---
  // ==========================================================================

  private getUsersMap(): Record<string, UserAccount> {
    if (!this.store.users) this.store.users = {};
    return this.store.users;
  }

  private getSessionsMap(): Record<string, import('./types.js').SessionRecord> {
    if (!this.store.sessions) this.store.sessions = {};
    return this.store.sessions;
  }

  async requestEmailOtp(input: { email: string; returnTo?: string }): Promise<{
    ok: true;
    expiresInSeconds: number;
    devOtpPreview?: string;
  }> {
    const returnToCheck = validateReturnTo(input.returnTo);
    if (!returnToCheck.valid) {
      throw new HttpServiceError(
        400,
        'INVALID_RETURN_TO',
        returnToCheck.reason ?? 'Unsafe returnTo path rejected.',
        { safeReturnTo: '/' },
      );
    }

    const email = normalizeEmail(input.email);
    const rateCheck = this.authRuntime.checkAndRecordEmailRateLimit(email);
    if (!rateCheck.allowed) {
      throw new HttpServiceError(429, 'OTP_RATE_LIMITED', rateCheck.reason, {
        retryAfterSeconds: rateCheck.retryAfterSeconds,
      });
    }

    if (isAppleReviewAccount(email)) {
      return {
        ok: true,
        expiresInSeconds: OTP_TTL_SECONDS,
      };
    }

    const { code } = this.authRuntime.issueOtpChallenge(
      email,
      input.returnTo ? returnToCheck.safeReturnTo : null,
    );

    if (hasCloudflareEmailConfig()) {
      try {
        await dispatchOtpEmailViaCloudflare(email, code);
      } catch (err) {
        throw new HttpServiceError(
          502,
          'OTP_DELIVERY_FAILED',
          err instanceof Error ? err.message : 'Failed to dispatch verification email via Cloudflare.',
        );
      }
    } else if (hasResendEmailConfig()) {
      try {
        await dispatchOtpEmailViaResend(email, code);
      } catch (err) {
        throw new HttpServiceError(
          502,
          'OTP_DELIVERY_FAILED',
          err instanceof Error ? err.message : 'Failed to dispatch verification email.',
        );
      }
    } else if (
      process.env.NODE_ENV === 'production' &&
      this.isProductionSeedMode() &&
      !this.authRuntime.hasExternalMailer()
    ) {
      throw new HttpServiceError(
        503,
        'OTP_MAILER_UNCONFIGURED',
        'Transactional email delivery is not configured on this server.',
      );
    }

    const response: {
      ok: true;
      expiresInSeconds: number;
      devOtpPreview?: string;
    } = {
      ok: true,
      expiresInSeconds: OTP_TTL_SECONDS,
    };

    if (process.env.NODE_ENV !== 'production' && !this.authRuntime.hasExternalMailer()) {
      response.devOtpPreview = code;
    }

    return response;
  }

  verifyEmailOtp(input: {
    email: string;
    code: string;
    displayName?: string;
    handle?: string;
    returnTo?: string;
    existingSessionToken?: string | null;
  }): {
    ok: true;
    user: AuthUserDto;
    safeReturnTo: string;
    sessionToken: string;
    isNewAccount: boolean;
  } {
    if (input.returnTo !== undefined) {
      const check = validateReturnTo(input.returnTo);
      if (!check.valid) {
        throw new HttpServiceError(
          400,
          'INVALID_RETURN_TO',
          check.reason ?? 'Unsafe returnTo path rejected by CWE-601 allowlist.',
          { safeReturnTo: '/' },
        );
      }
    }

    const sanitizedDisplayName =
      input.displayName !== undefined
        ? this.requireSanitizedDisplayName(
            input.displayName,
            { minLength: 1, maxLength: 60 },
            'displayName',
          )
        : undefined;

    const email = normalizeEmail(input.email);
    const isReviewerMatch = verifyAppleReviewOtp(email, input.code);
    let storedReturnTo: string | null = null;
    if (!isReviewerMatch) {
      const verified = this.authRuntime.verifyOtpChallenge(email, input.code);
      if (!verified.ok) {
        throw new HttpServiceError(401, verified.errorCode, verified.message, {
          remainingAttempts: verified.remainingAttempts,
        });
      }
      storedReturnTo = verified.storedReturnTo;
    }

    const finalReturnToCheck = validateReturnTo(input.returnTo ?? storedReturnTo ?? '/');
    const safeReturnTo = finalReturnToCheck.valid ? finalReturnToCheck.safeReturnTo : '/';

    const users = this.getUsersMap();
    const nowIso = new Date().toISOString();
    let user = Object.values(users).find((u) => u.email === email) ?? null;
    let isNewAccount = false;

    if (!user) {
      isNewAccount = true;
      const existingHandles = new Set(Object.values(users).map((u) => u.handle.toLowerCase()));
      let handle: string;
      if (input.handle && input.handle.trim() !== '') {
        const normalized = normalizeHandleInput(input.handle);
        if (!HANDLE_PATTERN.test(normalized)) {
          throw new HttpServiceError(
            400,
            'INVALID_HANDLE',
            'Handle must be 3–24 characters of lowercase letters, digits, or underscores.',
          );
        }
        if (existingHandles.has(normalized)) {
          throw new HttpServiceError(409, 'HANDLE_TAKEN', `Handle "@${normalized}" is already taken.`);
        }
        handle = normalized;
      } else {
        handle = deriveHandleFromEmail(email, existingHandles);
      }

      const bladerId = generateBladerId();
      user = {
        bladerId,
        email,
        emailVerifiedAt: nowIso,
        handle,
        previousHandles: [],
        displayName: sanitizedDisplayName ?? handle,
        homeDistrict: 'Hong Kong',
        bio: '',
        trustTier: 'TIER_0_LINK_ONLY',
        passkeyCredentials: [],
        linkedPlayerIds: [],
        glickoRatingHistory: [],
        garage: [],
        catalogContributorCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      users[bladerId] = user;
    } else {
      user.emailVerifiedAt = user.emailVerifiedAt || nowIso;
      if (sanitizedDisplayName !== undefined) {
        user.displayName = sanitizedDisplayName;
      }
      user.updatedAt = nowIso;
    }

    // Rotate session token: revoke any pre-existing session before issuing a fresh opaque token
    const sessions = this.getSessionsMap();
    if (input.existingSessionToken) {
      delete sessions[hashSessionToken(input.existingSessionToken)];
    }

    const { token, session } = createSessionRecord(user.bladerId);
    sessions[session.tokenHash] = session;
    this.persist();

    return {
      ok: true,
      user: toAuthUserDto(user),
      safeReturnTo,
      sessionToken: token,
      isNewAccount,
    };
  }

  demoLogin(input: {
    handle?: string;
    existingSessionToken?: string | null;
  }): {
    ok: true;
    user: AuthUserDto;
    safeReturnTo: string;
    sessionToken: string;
  } {
    if (!this.isDemoLoginEnabled()) {
      throw new HttpServiceError(
        403,
        'DEMO_LOGIN_DISABLED',
        'Demo quick-login is disabled in production.',
      );
    }
    const targetHandle = normalizeHandleInput(input.handle || 'benj_hk');
    const users = this.getUsersMap();
    const user =
      Object.values(users).find((u) => u.handle.toLowerCase() === targetHandle) ??
      Object.values(users).find((u) =>
        u.previousHandles.some((prev) => prev.toLowerCase() === targetHandle),
      ) ??
      null;

    if (!user) {
      throw new HttpServiceError(
        404,
        'BLADER_NOT_FOUND',
        `Demo blader "@${targetHandle}" not found.`,
      );
    }

    const sessions = this.getSessionsMap();
    if (input.existingSessionToken) {
      delete sessions[hashSessionToken(input.existingSessionToken)];
    }

    const { token, session } = createSessionRecord(user.bladerId);
    sessions[session.tokenHash] = session;
    this.persist();

    return {
      ok: true,
      user: toAuthUserDto(user),
      safeReturnTo: '/events',
      sessionToken: token,
    };
  }

  async wechatCode2Session(input: {
    code: string;
    displayName?: string;
    existingSessionToken?: string | null;
  }): Promise<{
    ok: true;
    user: AuthUserDto;
    sessionToken: string;
    openidBound: true;
  }> {
    const trimmedCode = input.code.trim();
    if (!trimmedCode) {
      throw new HttpServiceError(400, 'INVALID_WECHAT_CODE', 'WeChat login code is required.');
    }

    const sanitizedDisplayName =
      input.displayName !== undefined
        ? this.requireSanitizedDisplayName(
            input.displayName,
            { minLength: 1, maxLength: 60 },
            'displayName',
          )
        : undefined;

    const appId = process.env.WECHAT_APP_ID?.trim();
    const appSecret = process.env.WECHAT_APP_SECRET?.trim();
    let openid: string;

    if (appId && appSecret) {
      const url = new URL('https://api.weixin.qq.com/sns/jscode2session');
      url.searchParams.set('appid', appId);
      url.searchParams.set('secret', appSecret);
      url.searchParams.set('js_code', trimmedCode);
      url.searchParams.set('grant_type', 'authorization_code');

      let res: Response;
      try {
        res = await fetch(url.toString(), { method: 'GET' });
      } catch (err) {
        throw new HttpServiceError(
          502,
          'WECHAT_UPSTREAM_UNREACHABLE',
          `Failed to contact WeChat jscode2session: ${err instanceof Error ? err.message : String(err)}`,
        );
      }

      if (!res.ok) {
        throw new HttpServiceError(
          502,
          'WECHAT_AUTH_FAILED',
          `WeChat jscode2session returned HTTP ${res.status}.`,
        );
      }

      const payload = (await res.json()) as {
        openid?: string;
        errcode?: number;
        errmsg?: string;
      };
      if ((payload.errcode && payload.errcode !== 0) || !payload.openid) {
        throw new HttpServiceError(
          401,
          'WECHAT_CODE_INVALID',
          payload.errmsg
            ? `WeChat code2session failed (${payload.errcode ?? 'unknown'}): ${payload.errmsg}`
            : 'WeChat code2session did not return a valid openid.',
        );
      }
      openid = payload.openid;
    } else if (process.env.NODE_ENV === 'production') {
      throw new HttpServiceError(
        503,
        'WECHAT_CONFIG_MISSING',
        'WECHAT_APP_ID and WECHAT_APP_SECRET are not configured on this production server.',
      );
    } else {
      const hash = crypto.createHash('sha256').update(trimmedCode).digest('hex').slice(0, 12);
      openid = `wx_dev_${hash}`;
    }

    const users = this.getUsersMap();
    const nowIso = new Date().toISOString();
    const syntheticEmail = `${openid.toLowerCase()}@wechat.miniprogram.local`;
    let user =
      Object.values(users).find((u) => u.wechatOpenId === openid || u.email === syntheticEmail) ??
      null;

    if (!user) {
      const existingHandles = new Set(Object.values(users).map((u) => u.handle.toLowerCase()));
      const handleBase = openid
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 20);
      let candidateHandle = handleBase.length >= 3 ? handleBase : `wx_${handleBase || 'blader'}`;
      if (existingHandles.has(candidateHandle)) {
        for (let i = 2; i < 9999; i++) {
          const next = `${candidateHandle.slice(0, 19)}_${i}`;
          if (!existingHandles.has(next)) {
            candidateHandle = next;
            break;
          }
        }
      }

      const bladerId = generateBladerId();
      user = {
        bladerId,
        email: syntheticEmail,
        emailVerifiedAt: nowIso,
        handle: candidateHandle,
        previousHandles: [],
        displayName: sanitizedDisplayName ?? `WeChat Blader ${openid.slice(-4).toUpperCase()}`,
        homeDistrict: 'Hong Kong',
        bio: '',
        trustTier: 'TIER_0_LINK_ONLY',
        passkeyCredentials: [],
        linkedPlayerIds: [],
        glickoRatingHistory: [],
        garage: [],
        catalogContributorCount: 0,
        hiddenEventRefs: [],
        primaryClubId: null,
        primaryClubChangedAt: null,
        seasonalCommunityPoints: 0,
        wechatOpenId: openid,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      users[bladerId] = user;
    } else {
      user.wechatOpenId = openid;
      if (sanitizedDisplayName !== undefined) {
        user.displayName = sanitizedDisplayName;
      }
      user.updatedAt = nowIso;
    }

    const sessions = this.getSessionsMap();
    if (input.existingSessionToken) {
      delete sessions[hashSessionToken(input.existingSessionToken)];
    }

    const { token, session } = createSessionRecord(user.bladerId);
    sessions[session.tokenHash] = session;
    this.persist();

    return {
      ok: true,
      user: toAuthUserDto(user),
      sessionToken: token,
      openidBound: true,
    };
  }

  async loginWithPassword(input: {
    email: string;
    password: string;
    returnTo?: string;
    clientIp?: string;
    existingSessionToken?: string | null;
  }): Promise<{
    ok: true;
    user: AuthUserDto;
    safeReturnTo: string;
    sessionToken: string;
  }> {
    if (input.returnTo !== undefined) {
      const check = validateReturnTo(input.returnTo);
      if (!check.valid) {
        throw new HttpServiceError(
          400,
          'INVALID_RETURN_TO',
          check.reason ?? 'Unsafe returnTo path rejected by CWE-601 allowlist.',
          { safeReturnTo: '/' },
        );
      }
    }

    const email = normalizeEmail(input.email);
    const lockCheck = this.authRuntime.checkPasswordLoginAllowed(email, input.clientIp);
    if (!lockCheck.allowed) {
      throw new HttpServiceError(429, 'PASSWORD_RATE_LIMITED', lockCheck.reason, {
        retryAfterSeconds: lockCheck.retryAfterSeconds,
      });
    }

    const users = this.getUsersMap();
    const user = Object.values(users).find((u) => u.email === email) ?? null;
    const valid = await verifyPassword(input.password, user?.passwordHash ?? null);

    if (!user || !valid) {
      const failure = this.authRuntime.recordPasswordLoginFailure(email, input.clientIp);
      if (failure.locked) {
        throw new HttpServiceError(
          429,
          'PASSWORD_RATE_LIMITED',
          `Too many failed password attempts. Please wait ${failure.retryAfterSeconds}s or use email verification code.`,
          { retryAfterSeconds: failure.retryAfterSeconds, remainingAttempts: 0 },
        );
      }
      throw new HttpServiceError(
        401,
        'INVALID_CREDENTIALS',
        'Invalid email or password. If you have not set a password yet, sign in with an email verification code.',
        { remainingAttempts: failure.remainingAttempts },
      );
    }

    this.authRuntime.clearPasswordLoginFailures(email, input.clientIp);
    const finalReturnToCheck = validateReturnTo(input.returnTo ?? '/');
    const safeReturnTo = finalReturnToCheck.valid ? finalReturnToCheck.safeReturnTo : '/';

    const sessions = this.getSessionsMap();
    if (input.existingSessionToken) {
      delete sessions[hashSessionToken(input.existingSessionToken)];
    }

    const { token, session } = createSessionRecord(user.bladerId);
    sessions[session.tokenHash] = session;
    this.persist();

    return {
      ok: true,
      user: toAuthUserDto(user),
      safeReturnTo,
      sessionToken: token,
    };
  }

  async setAccountPassword(
    user: UserAccount,
    input: {
      newPassword: string;
      currentPassword?: string;
      currentSessionToken?: string | null;
    },
  ): Promise<{
    ok: true;
    user: AuthUserDto;
    revokedOtherSessions: number;
  }> {
    const strength = validatePasswordStrength(input.newPassword);
    if (!strength.valid) {
      throw new HttpServiceError(400, 'WEAK_PASSWORD', strength.reason);
    }

    if (user.passwordHash) {
      if (!input.currentPassword) {
        throw new HttpServiceError(
          400,
          'CURRENT_PASSWORD_REQUIRED',
          'Current password is required to change your password. Use email code reset if forgotten.',
        );
      }
      const matchesCurrent = await verifyPassword(input.currentPassword, user.passwordHash);
      if (!matchesCurrent) {
        throw new HttpServiceError(
          401,
          'INVALID_CURRENT_PASSWORD',
          'Current password is incorrect.',
        );
      }
    }

    const nowIso = new Date().toISOString();
    user.passwordHash = await hashPassword(input.newPassword);
    user.passwordUpdatedAt = nowIso;
    user.updatedAt = nowIso;

    // Revoke all other sessions on password enrollment/change while keeping active session alive
    const sessions = this.getSessionsMap();
    const keepHash = input.currentSessionToken ? hashSessionToken(input.currentSessionToken) : null;
    let revokedOtherSessions = 0;
    for (const [tokenHash, session] of Object.entries(sessions)) {
      if (session.bladerId === user.bladerId && tokenHash !== keepHash) {
        delete sessions[tokenHash];
        revokedOtherSessions += 1;
      }
    }

    this.authRuntime.clearPasswordLoginFailures(user.email);
    this.persist();

    return {
      ok: true,
      user: toAuthUserDto(user),
      revokedOtherSessions,
    };
  }

  async resetPasswordWithOtp(input: {
    email: string;
    code: string;
    newPassword: string;
    displayName?: string;
    returnTo?: string;
    clientIp?: string;
    existingSessionToken?: string | null;
  }): Promise<{
    ok: true;
    user: AuthUserDto;
    safeReturnTo: string;
    sessionToken: string;
    isNewAccount: boolean;
    revokedSessions: number;
  }> {
    const strength = validatePasswordStrength(input.newPassword);
    if (!strength.valid) {
      throw new HttpServiceError(400, 'WEAK_PASSWORD', strength.reason);
    }

    if (input.returnTo !== undefined) {
      const check = validateReturnTo(input.returnTo);
      if (!check.valid) {
        throw new HttpServiceError(
          400,
          'INVALID_RETURN_TO',
          check.reason ?? 'Unsafe returnTo path rejected by CWE-601 allowlist.',
          { safeReturnTo: '/' },
        );
      }
    }

    const sanitizedDisplayName =
      input.displayName !== undefined
        ? this.requireSanitizedDisplayName(
            input.displayName,
            { minLength: 1, maxLength: 60 },
            'displayName',
          )
        : undefined;

    const email = normalizeEmail(input.email);
    const isReviewerMatch = verifyAppleReviewOtp(email, input.code);
    let storedReturnTo: string | null = null;
    if (!isReviewerMatch) {
      const verified = this.authRuntime.verifyOtpChallenge(email, input.code);
      if (!verified.ok) {
        throw new HttpServiceError(401, verified.errorCode, verified.message, {
          remainingAttempts: verified.remainingAttempts,
        });
      }
      storedReturnTo = verified.storedReturnTo;
    }

    const finalReturnToCheck = validateReturnTo(input.returnTo ?? storedReturnTo ?? '/');
    const safeReturnTo = finalReturnToCheck.valid ? finalReturnToCheck.safeReturnTo : '/';

    const users = this.getUsersMap();
    const nowIso = new Date().toISOString();
    const passwordHash = await hashPassword(input.newPassword);
    let user = Object.values(users).find((u) => u.email === email) ?? null;
    let isNewAccount = false;

    if (!user) {
      isNewAccount = true;
      const existingHandles = new Set(Object.values(users).map((u) => u.handle.toLowerCase()));
      const handle = deriveHandleFromEmail(email, existingHandles);
      const bladerId = generateBladerId();
      user = {
        bladerId,
        email,
        emailVerifiedAt: nowIso,
        passwordHash,
        passwordUpdatedAt: nowIso,
        handle,
        previousHandles: [],
        displayName: sanitizedDisplayName ?? handle,
        homeDistrict: 'Hong Kong',
        bio: '',
        trustTier: 'TIER_0_LINK_ONLY',
        passkeyCredentials: [],
        linkedPlayerIds: [],
        glickoRatingHistory: [],
        garage: [],
        catalogContributorCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      users[bladerId] = user;
    } else {
      user.emailVerifiedAt = user.emailVerifiedAt || nowIso;
      user.passwordHash = passwordHash;
      user.passwordUpdatedAt = nowIso;
      if (sanitizedDisplayName !== undefined) {
        user.displayName = sanitizedDisplayName;
      }
      user.updatedAt = nowIso;
    }

    // Revoke ALL prior sessions on OTP password reset before issuing a fresh session
    const sessions = this.getSessionsMap();
    let revokedSessions = 0;
    for (const [tokenHash, session] of Object.entries(sessions)) {
      if (session.bladerId === user.bladerId) {
        delete sessions[tokenHash];
        revokedSessions += 1;
      }
    }
    if (input.existingSessionToken) {
      delete sessions[hashSessionToken(input.existingSessionToken)];
    }

    const { token, session } = createSessionRecord(user.bladerId);
    sessions[session.tokenHash] = session;
    this.authRuntime.clearPasswordLoginFailures(email, input.clientIp);
    this.persist();

    return {
      ok: true,
      user: toAuthUserDto(user),
      safeReturnTo,
      sessionToken: token,
      isNewAccount,
      revokedSessions,
    };
  }

  getSessionAuthResult(
    token: string | null,
    nowMs: number = Date.now(),
  ): { user: UserAccount; refreshed: boolean; expiresAtMs: number } | null {
    if (!token) return null;
    const sessions = this.getSessionsMap();
    const tokenHash = hashSessionToken(token);
    const session = sessions[tokenHash];
    if (!session) return null;

    if (nowMs > session.expiresAtMs) {
      delete sessions[tokenHash];
      this.persist();
      return null;
    }

    const user = this.getUsersMap()[session.bladerId];
    if (!user) {
      delete sessions[tokenHash];
      this.persist();
      return null;
    }

    let refreshed = false;
    const shouldSlideWindow =
      nowMs - session.lastSeenAtMs >= SESSION_SLIDE_INTERVAL_MS ||
      session.expiresAtMs - nowMs <= SESSION_TTL_MS - SESSION_SLIDE_INTERVAL_MS;

    if (shouldSlideWindow) {
      session.lastSeenAtMs = nowMs;
      session.expiresAtMs = nowMs + SESSION_TTL_MS;
      refreshed = true;
      this.persist();
    } else if (nowMs - session.lastSeenAtMs >= 60_000) {
      session.lastSeenAtMs = nowMs;
    }

    return { user, refreshed, expiresAtMs: session.expiresAtMs };
  }

  getUserFromSessionToken(token: string | null): UserAccount | null {
    return this.getSessionAuthResult(token)?.user ?? null;
  }

  requireAuthUser(token: string | null): UserAccount {
    const user = this.getUserFromSessionToken(token);
    if (!user) {
      throw new HttpServiceError(
        401,
        'AUTH_REQUIRED',
        'Verified email login is required for this action.',
      );
    }
    return user;
  }

  logoutSession(token: string | null): { ok: true } {
    if (token) {
      const sessions = this.getSessionsMap();
      const tokenHash = hashSessionToken(token);
      if (sessions[tokenHash]) {
        delete sessions[tokenHash];
        this.persist();
      }
    }
    return { ok: true };
  }

  /**
   * Apple App Store Review Guideline 5.1.1(v) self-service account deletion.
   * Atomically revokes all sessions/link codes, erases user PII and garage,
   * and anonymizes completed tournament records to preserve bracket integrity.
   */
  deleteAccount(
    user: UserAccount,
    input: { confirmPhrase: string },
  ): { ok: true; deletedBladerId: string } {
    if (input.confirmPhrase.trim().toUpperCase() !== 'DELETE') {
      throw new HttpServiceError(
        400,
        'DELETE_CONFIRMATION_REQUIRED',
        'Please type DELETE to confirm permanent account deletion.',
      );
    }

    const targetId = user.bladerId;
    const users = this.getUsersMap();
    const sessions = this.getSessionsMap();
    for (const [tokenHash, sess] of Object.entries(sessions)) {
      if (sess.bladerId === targetId) {
        delete sessions[tokenHash];
      }
    }

    const linkCodes = this.getAccountLinkCodesMap();
    for (const [code, rec] of Object.entries(linkCodes)) {
      if (rec.issuerBladerId === targetId || rec.consumedByBladerId === targetId) {
        delete linkCodes[code];
      }
    }

    delete users[targetId];

    this.store.clubMembers = this.getClubMembersArray().filter((m) => m.bladerId !== targetId);
    this.store.clubJoinRequests = this.getClubJoinRequestsArray().filter(
      (r) => r.bladerId !== targetId,
    );
    this.store.refereeProfiles = this.getRefereeProfilesArray().filter(
      (r) => r.bladerId !== targetId,
    );
    this.store.sparringBeacons = (this.store.sparringBeacons ?? []).filter(
      (b) => b.hostBladerId !== targetId,
    );
    this.store.ugcBlocks = (this.store.ugcBlocks ?? []).filter(
      (b) => b.blockerUserId !== targetId && b.blockedUserId !== targetId,
    );

    for (const post of this.store.discussions ?? []) {
      if (post.authorId === targetId) {
        post.authorName = 'Deleted Blader';
      }
    }
    for (const ann of this.getClubAnnouncementsArray()) {
      if (ann.authorBladerId === targetId) {
        ann.authorDisplayName = 'Deleted Blader';
      }
    }
    const userOrgId = `org-user-${targetId}`;
    const userOrg = this.store.organizers?.[userOrgId];
    if (userOrg) {
      this.store.organizers[userOrgId] = {
        ...userOrg,
        displayName: 'Deleted Organizer',
        name: 'Deleted Organizer',
        handle: '@deleted_organizer',
      };
    }

    for (const t of Object.values(this.store.tournaments ?? {})) {
      if (t.organizerBladerId === targetId) {
        t.organizerBladerId = null;
      }
      if (t.pinId && this.store.globePins[t.pinId] && t.organizerId === userOrgId) {
        this.store.globePins[t.pinId] = {
          ...this.store.globePins[t.pinId]!,
          organizerName: 'Deleted Organizer',
        };
      }
      for (const p of t.players) {
        if (p.bladerId === targetId || p.userId === targetId) {
          p.name = 'Deleted Blader';
          p.handle = 'deleted_blader';
          p.bladerId = undefined;
          p.userId = undefined;
        }
      }
      for (const j of t.judges ?? []) {
        if (j.bladerId === targetId) {
          j.bladerId = null;
        }
      }
    }

    this.persist();
    return { ok: true, deletedBladerId: targetId };
  }

  updateAuthProfile(
    user: UserAccount,
    input: {
      displayName?: string;
      handle?: string;
      homeDistrict?: string;
      bio?: string;
    },
  ): { ok: true; user: AuthUserDto } {
    if (input.handle !== undefined) {
      const normalized = normalizeHandleInput(input.handle);
      if (!HANDLE_PATTERN.test(normalized)) {
        throw new HttpServiceError(
          400,
          'INVALID_HANDLE',
          'Handle must be 3–24 characters of lowercase letters, digits, or underscores.',
        );
      }
      if (normalized !== user.handle) {
        const collision = Object.values(this.getUsersMap()).some(
          (u) => u.bladerId !== user.bladerId && u.handle.toLowerCase() === normalized,
        );
        if (collision) {
          throw new HttpServiceError(409, 'HANDLE_TAKEN', `Handle "@${normalized}" is already taken.`);
        }
        if (!user.previousHandles.includes(user.handle)) {
          user.previousHandles.push(user.handle);
        }
        user.handle = normalized;
      }
    }

    if (input.displayName !== undefined) {
      user.displayName = this.requireSanitizedDisplayName(
        input.displayName,
        { minLength: 1, maxLength: 60 },
        'displayName',
      );
    }
    if (input.homeDistrict !== undefined) {
      user.homeDistrict = sanitizeDisplayText(input.homeDistrict, { maxLength: 80 });
    }
    if (input.bio !== undefined) {
      user.bio = sanitizeDisplayText(input.bio, { maxLength: 400, allowNewlines: true });
    }

    user.updatedAt = new Date().toISOString();
    const userOrgId = `org-user-${user.bladerId}`;
    const userOrg = this.store.organizers?.[userOrgId];
    if (userOrg) {
      this.store.organizers[userOrgId] = {
        ...userOrg,
        displayName: user.displayName,
        name: user.displayName,
        handle: user.handle.startsWith('@') ? user.handle : `@${user.handle}`,
      };
    }
    this.persist();
    return { ok: true, user: toAuthUserDto(user) };
  }

  createPasskeyChallenge(
    user: UserAccount | null,
    hostHeader?: string,
  ): Record<string, unknown> {
    const rpId = (hostHeader ?? 'localhost').split(':')[0] || 'localhost';
    if (user) {
      const rec = this.authRuntime.createPasskeyChallenge(user.bladerId, 'register');
      return {
        ok: true,
        mode: 'register',
        challenge: rec.challenge,
        rp: { name: 'Beyblade X Arena', id: rpId },
        user: {
          id: user.bladerId,
          name: user.handle,
          displayName: user.displayName,
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 },
          { type: 'public-key', alg: -257 },
        ],
        authenticatorSelection: {
          residentKey: 'preferred',
          userVerification: 'preferred',
        },
        timeout: 60_000,
        excludeCredentials: user.passkeyCredentials.map((c) => ({
          id: c.credentialId,
          type: 'public-key',
        })),
      };
    }

    const rec = this.authRuntime.createPasskeyChallenge(null, 'authenticate');
    return {
      ok: true,
      mode: 'authenticate',
      challenge: rec.challenge,
      rpId,
      userVerification: 'preferred',
      timeout: 60_000,
    };
  }

  // ==========================================================================
  // --- 8. Personal Blader Profile (/api/users/:handle) & Saved Garage ---
  // ==========================================================================

  getPublicBladerProfile(rawHandle: string): PublicBladerProfile {
    const key = normalizeHandleInput(rawHandle);
    const users = Object.values(this.getUsersMap());
    const user =
      users.find((u) => u.handle.toLowerCase() === key) ??
      users.find((u) => u.previousHandles.some((prev) => prev.toLowerCase() === key)) ??
      users.find((u) => u.bladerId === rawHandle.trim());

    if (!user) {
      throw new HttpServiceError(
        404,
        'BLADER_NOT_FOUND',
        `Blader profile "@${key}" not found.`,
      );
    }

    const ownedPlayerIds = new Set<string>(user.linkedPlayerIds);
    const tournamentsJoined: PublicBladerProfile['tournamentsJoined'] = [];
    const tournamentsOrganized: PublicBladerProfile['tournamentsOrganized'] = [];
    const finishRadar: FinishRadar = { spin: 0, over: 0, burst: 0, xtreme: 0 };

    for (const t of Object.values(this.store.tournaments)) {
      if (t.organizerBladerId === user.bladerId) {
        tournamentsOrganized.push({
          tournamentId: t.id,
          name: t.name,
          city: t.city,
          status: t.status,
          joinCode: t.joinCode,
          playerCount: t.players.length,
          seatCap: t.seatCap,
        });
      }

      const matchingPlayer = t.players.find(
        (p) => p.bladerId === user.bladerId || ownedPlayerIds.has(p.playerId),
      );
      if (!matchingPlayer) continue;

      ownedPlayerIds.add(matchingPlayer.playerId);

      let wins = 0;
      let losses = 0;
      for (const rec of Object.values(t.matchLedgers)) {
        if (
          rec.config.p1Id !== matchingPlayer.playerId &&
          rec.config.p2Id !== matchingPlayer.playerId
        ) {
          continue;
        }
        if (rec.events.length === 0) continue;
        const reduced = reduceMatchEvents(rec.config, rec.events);
        const side: MatchSide = rec.config.p1Id === matchingPlayer.playerId ? 'P1' : 'P2';
        for (const bout of reduced.activeBouts) {
          if (bout.winnerSide === side) {
            if (bout.finishType === 'SPIN') finishRadar.spin += 1;
            else if (bout.finishType === 'OVER') finishRadar.over += 1;
            else if (bout.finishType === 'BURST') finishRadar.burst += 1;
            else if (bout.finishType === 'XTREME') finishRadar.xtreme += 1;
          }
        }
        if (reduced.status === 'COMPLETED' && reduced.winnerId) {
          if (reduced.winnerId === matchingPlayer.playerId) wins += 1;
          else losses += 1;
        }
      }

      let placement = t.status === 'REGISTRATION_OPEN' || t.status === 'CHECK_IN' ? 'Registered' : 'Competing';
      if (t.topCutBracket?.championId === matchingPlayer.playerId) {
        placement = 'Champion';
      } else if (t.topCutBracket?.runnerUpId === matchingPlayer.playerId) {
        placement = 'Runner-Up';
      } else if (t.topCutBracket?.seededPlayerIds.includes(matchingPlayer.playerId)) {
        placement = t.status === 'COMPLETED' ? 'Top Cut' : 'Top Cut Live';
      } else if (t.swissRoundRecords.length > 0) {
        const standings = this.computeEnrichedStandings(t);
        const row = standings.find((s) => s.playerId === matchingPlayer.playerId);
        if (row) {
          placement = `Swiss #${row.rank}`;
        }
      }

      tournamentsJoined.push({
        tournamentId: t.id,
        name: t.name,
        city: t.city,
        status: t.status,
        joinCode: t.joinCode,
        playerId: matchingPlayer.playerId,
        placement,
        wins,
        losses,
        checkedIn: matchingPlayer.checkedIn !== false,
      });
    }

    // Resolve Glicko-2 summary from linked tournament ratings or history
    let primaryRating: Glicko2Rating | null = null;
    for (const pid of ownedPlayerIds) {
      const r = this.store.glickoRatings[pid];
      if (r && (!primaryRating || r.matchesPlayed > primaryRating.matchesPlayed)) {
        primaryRating = r;
      }
    }
    const latestHistory =
      user.glickoRatingHistory.length > 0
        ? user.glickoRatingHistory[user.glickoRatingHistory.length - 1]!
        : null;

    const glickoRating = primaryRating
      ? {
          rating: Number(primaryRating.rating.toFixed(1)),
          rd: Number(primaryRating.rd.toFixed(1)),
          volatility: primaryRating.volatility,
          matchesPlayed: primaryRating.matchesPlayed,
        }
      : latestHistory
        ? {
            rating: latestHistory.rating,
            rd: latestHistory.rd,
            volatility: 0.06,
            matchesPlayed: user.glickoRatingHistory.length * 5,
          }
        : {
            rating: 1500,
            rd: 350,
            volatility: 0.06,
            matchesPlayed: 0,
          };

    // Explicitly construct allowlisted public DTO — NEVER include `email`!
    return {
      bladerId: user.bladerId,
      handle: user.handle,
      displayName: user.displayName,
      emailVerified: true,
      trustTier: user.trustTier,
      homeDistrict: user.homeDistrict,
      bio: user.bio,
      glickoRating,
      glickoRatingHistory: [...user.glickoRatingHistory],
      finishRadar,
      tournamentsJoined,
      tournamentsOrganized,
      publicLoadouts: user.garage
        .filter((l) => l.isPublic)
        .map((l) => ({ ...l, combatStats: this.computeLoadoutCombatStats(user, l) })),
      catalogContributorCount: user.catalogContributorCount ?? 0,
      contributorBadge: resolveContributorBadge(user.catalogContributorCount ?? 0),
      createdAt: user.createdAt,
    };
  }

  private computeLoadoutCombatStats(
    user: UserAccount,
    loadout: SavedLoadout,
  ): LoadoutCombatStats {
    const targetSigs = new Set<string>(loadout.canonicalSignatures);
    const ownedPlayerIds = new Set<string>(user.linkedPlayerIds);
    let tournamentsEntered = 0;
    let matchWins = 0;
    let matchLosses = 0;
    let verifiedBoutWins = 0;
    let verifiedBoutLosses = 0;
    const finishWins: Record<'SPIN' | 'OVER' | 'BURST' | 'XTREME', number> = {
      SPIN: 0,
      OVER: 0,
      BURST: 0,
      XTREME: 0,
    };
    let bestPlacementRank = Number.POSITIVE_INFINITY;
    let bestPlacement: string | null = null;
    let sawExactDeck = false;
    let sawOverlap = false;

    for (const t of Object.values(this.store.tournaments)) {
      const player = t.players.find(
        (p) =>
          p.bladerId === user.bladerId ||
          p.userId === user.bladerId ||
          ownedPlayerIds.has(p.playerId) ||
          p.handle.toLowerCase() === user.handle.toLowerCase(),
      );
      if (!player) continue;

      const reg = t.deckRegistrations.find((r) => r.playerId === player.playerId);
      if (!reg) continue;

      const matchedSnapshotIds = new Set<string>();
      for (const snap of [reg.phase1Snapshot, reg.phase2Snapshot]) {
        if (!snap) continue;
        const overlapCount = snap.canonicalSignatures.filter((sig) => targetSigs.has(sig)).length;
        if (overlapCount === 3) {
          matchedSnapshotIds.add(snap.snapshotId);
          sawExactDeck = true;
        } else if (overlapCount >= 2) {
          matchedSnapshotIds.add(snap.snapshotId);
          sawOverlap = true;
        }
      }

      if (matchedSnapshotIds.size === 0) continue;
      tournamentsEntered += 1;

      const { championPlayerId, topFourPlayerIds } = this.extractTournamentTopPlacements(t);
      if (championPlayerId === player.playerId && bestPlacementRank > 1) {
        bestPlacementRank = 1;
        bestPlacement = '#1';
      } else if (topFourPlayerIds.has(player.playerId) && bestPlacementRank > 4) {
        bestPlacementRank = 4;
        bestPlacement = 'Top 4';
      } else {
        const stIdx = this.computeEnrichedStandings(t).findIndex(
          (r) => r.playerId === player.playerId,
        );
        if (stIdx >= 0 && stIdx + 1 < bestPlacementRank) {
          bestPlacementRank = stIdx + 1;
          bestPlacement = `#${stIdx + 1}`;
        }
      }

      for (const ledger of Object.values(t.matchLedgers)) {
        if (ledger.events.length === 0) continue;
        const isP1 =
          ledger.config.p1Id === player.playerId &&
          matchedSnapshotIds.has(ledger.config.p1DeckSnapshotId);
        const isP2 =
          ledger.config.p2Id === player.playerId &&
          matchedSnapshotIds.has(ledger.config.p2DeckSnapshotId);
        if (!isP1 && !isP2) continue;

        const reduced = reduceMatchEvents(ledger.config, ledger.events);
        if (reduced.status !== 'COMPLETED' || !reduced.winnerId) continue;

        if (reduced.winnerId === player.playerId) matchWins += 1;
        else matchLosses += 1;

        if (this.inferLedgerBoutProvenance(ledger) === 'VERIFIED_BOUTS') {
          const mySide = isP1 ? 'P1' : 'P2';
          for (const bout of reduced.activeBouts) {
            if (bout.winnerSide === mySide) {
              verifiedBoutWins += 1;
              finishWins[bout.finishType] += 1;
            } else {
              verifiedBoutLosses += 1;
            }
          }
        }
      }
    }

    const matchesPlayed = matchWins + matchLosses;
    let topFinishType: 'SPIN' | 'OVER' | 'BURST' | 'XTREME' | null = null;
    let maxFinish = 0;
    for (const k of ['XTREME', 'BURST', 'OVER', 'SPIN'] as const) {
      if (finishWins[k] > maxFinish) {
        maxFinish = finishWins[k];
        topFinishType = k;
      }
    }

    return {
      tournamentsEntered,
      matchesPlayed,
      matchWins,
      matchLosses,
      matchWinRate: matchesPlayed > 0 ? matchWins / matchesPlayed : 0,
      verifiedBoutWins,
      verifiedBoutLosses,
      topFinishType,
      bestPlacement,
      matchMode: sawExactDeck ? 'EXACT_DECK' : sawOverlap ? 'COMBO_OVERLAP' : 'UNPLAYED',
    };
  }

  listGarage(user: UserAccount): { loadouts: SavedLoadout[]; total: number } {
    return {
      loadouts: user.garage.map((l) => ({
        ...l,
        combatStats: this.computeLoadoutCombatStats(user, l),
      })),
      total: user.garage.length,
    };
  }

  saveGarageLoadout(
    user: UserAccount,
    input: {
      name: string;
      notes?: string;
      isPublic?: boolean;
      slots: [BeyComboInput, BeyComboInput, BeyComboInput];
    },
  ): {
    ok: true;
    loadout: SavedLoadout;
    validation: Deck3on3ValidationResult;
  } {
    const validation = validateDeck3on3({ slots: input.slots }, DEFAULT_PART_CATALOG);
    if (!validation.valid) {
      throw new HttpServiceError(
        400,
        'INVALID_DECK',
        validation.issues.map((i) => i.message).join(' | '),
        { valid: false, validation },
      );
    }

    const cleanName = this.requireSanitizedDisplayName(
      input.name,
      { minLength: 1, maxLength: 100 },
      'name',
    );
    const cleanNotes =
      input.notes !== undefined
        ? sanitizeDisplayText(input.notes, { maxLength: 400, allowNewlines: true }) || undefined
        : undefined;
    const nowIso = new Date().toISOString();
    const sigs = validation.slotResults.map((s) => s.canonicalSignature);
    const loadout: SavedLoadout = {
      loadoutId: `ld_${crypto.randomBytes(6).toString('hex')}`,
      name: cleanName,
      notes: cleanNotes,
      isPublic: input.isPublic ?? true,
      slots: input.slots,
      canonicalSignatures: [sigs[0]!, sigs[1]!, sigs[2]!],
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    user.garage.unshift(loadout);
    user.updatedAt = nowIso;
    this.persist();

    return { ok: true, loadout, validation };
  }

  deleteGarageLoadout(
    user: UserAccount,
    loadoutId: string,
  ): { ok: true; deletedLoadoutId: string } {
    const idx = user.garage.findIndex((l) => l.loadoutId === loadoutId);
    if (idx === -1) {
      throw new HttpServiceError(
        404,
        'LOADOUT_NOT_FOUND',
        `Saved loadout "${loadoutId}" not found in your garage.`,
      );
    }
    user.garage.splice(idx, 1);
    user.updatedAt = new Date().toISOString();
    this.persist();
    return { ok: true, deletedLoadoutId: loadoutId };
  }

  // ==========================================================================
  // --- 9. Crockford Base32 /join/:code Registration, Check-In & Launch ---
  // ==========================================================================

  findTournamentByJoinCode(rawCode: string): TournamentRecord {
    const found = Object.values(this.store.tournaments).find((t) =>
      joinCodesMatch(t.joinCode, rawCode),
    );
    if (!found) {
      throw new HttpServiceError(
        404,
        'JOIN_CODE_NOT_FOUND',
        `No tournament found for join code "${rawCode}".`,
      );
    }
    return found;
  }

  getJoinPreview(rawCode: string, viewer: UserAccount | null): JoinPreviewResponse {
    const t = this.findTournamentByJoinCode(rawCode);
    const org = this.store.organizers[t.organizerId];
    const registeredCount = t.players.length;
    const checkedInCount = t.players.filter((p) => p.checkedIn === true).length;
    const seatsRemaining = Math.max(0, t.seatCap - registeredCount);
    const canRegister = t.status === 'REGISTRATION_OPEN' || t.status === 'CHECK_IN';

    let myRegistration: JoinPreviewResponse['myRegistration'] = null;
    if (viewer) {
      const existingPlayer = t.players.find((p) => p.bladerId === viewer.bladerId);
      if (existingPlayer) {
        const reg = t.deckRegistrations.find((r) => r.playerId === existingPlayer.playerId);
        myRegistration = {
          status: 'CONFIRMED',
          playerId: existingPlayer.playerId,
          checkInTicketCode: existingPlayer.checkInTicketCode ?? null,
          checkedIn: existingPlayer.checkedIn === true,
          waitlistPosition: null,
          hasDeck: Boolean(reg?.draftSlots || reg?.phase1Snapshot),
        };
      } else {
        const wl = t.waitlist.find((w) => w.bladerId === viewer.bladerId);
        if (wl) {
          myRegistration = {
            status: 'WAITLIST',
            playerId: null,
            checkInTicketCode: null,
            checkedIn: false,
            waitlistPosition: wl.position,
            hasDeck: Boolean(wl.deckSlots),
          };
        }
      }
    }

    const isPrivilegedViewer = Boolean(
      viewer && (t.organizerBladerId === viewer.bladerId || myRegistration !== null),
    );
    const rosterHiddenForPrivacy =
      t.visibility === 'PRIVATE_INVITE_ONLY' && !isPrivilegedViewer;

    const rosterPreview = rosterHiddenForPrivacy
      ? []
      : t.players.map((p) => ({
          handle: p.handle,
          displayName: p.name,
          checkedIn: p.checkedIn === true,
        }));

    return {
      tournamentId: t.id,
      joinCode: t.joinCode,
      joinUrl: `/join/${t.joinCode}`,
      ogImageUrl: `/og/join/${t.joinCode}.png`,
      name: t.name,
      city: t.city,
      countryCode: t.countryCode,
      timezone: t.timezone,
      venueAddress: t.venueAddress ?? null,
      startsAt: t.startsAt ?? null,
      status: t.status,
      visibility: t.visibility,
      organizerName: org?.name ?? 'Community Organizer',
      trustTier: org?.tier ?? 'TIER_1_VERIFIED_TO',
      stadiumCount: t.stadiumCount,
      entryStage: t.entryStage ?? 'SWISS_TO_TOPCUT',
      matchFormat: t.matchFormat ?? '3ON3_4_7',
      swissRounds: t.swissRounds,
      topCutConfig: t.topCutConfig,
      deckVisibility: t.deckVisibility,
      onSiteFeeNote: t.onSiteFeeNote ?? null,
      checkInDeadline: t.checkInDeadline ?? null,
      makespanEstimate: t.makespanEstimate ?? null,
      seatCap: t.seatCap,
      registeredCount,
      checkedInCount,
      seatsRemaining,
      waitlistCount: t.waitlist.length,
      canRegister,
      requiresAuthToRegister: true,
      rosterHiddenForPrivacy,
      rosterPreview,
      myRegistration,
    };
  }

  registerByJoinCode(
    rawCode: string,
    user: UserAccount,
    input: {
      displayName?: string;
      deck?: Deck3on3Input;
      slots?: [BeyComboInput, BeyComboInput, BeyComboInput];
      loadoutId?: string;
      reserveSeatWithoutDeck?: boolean;
    },
  ): {
    ok: true;
    status: 'CONFIRMED' | 'WAITLIST';
    alreadyRegistered: boolean;
    tournamentId: string;
    joinCode: string;
    playerId: string | null;
    displayName: string;
    checkInTicketCode: string | null;
    waitlistPosition: number | null;
    seatCap: number;
    registeredCount: number;
    waitlistCount: number;
    hasDeck: boolean;
    deckValidation?: Deck3on3ValidationResult;
  } {
    const t = this.findTournamentByJoinCode(rawCode);
    if (t.status !== 'REGISTRATION_OPEN' && t.status !== 'CHECK_IN') {
      throw new HttpServiceError(
        409,
        'REGISTRATION_CLOSED',
        `Tournament "${t.name}" is no longer accepting registrations (status: ${t.status}).`,
      );
    }

    const cleanDesiredName =
      input.displayName !== undefined
        ? this.requireSanitizedDisplayName(
            input.displayName,
            { minLength: 1, maxLength: 60 },
            'displayName',
          )
        : (() => {
            const fromUser = sanitizeDisplayName(user.displayName, { minLength: 1, maxLength: 60 });
            return fromUser.ok ? fromUser.value : user.handle;
          })();

    // Resolve optional deck from loadoutId, deck.slots, or slots
    let resolvedSlots: [BeyComboInput, BeyComboInput, BeyComboInput] | undefined;
    if (input.loadoutId) {
      const saved = user.garage.find((l) => l.loadoutId === input.loadoutId);
      if (!saved) {
        throw new HttpServiceError(
          404,
          'LOADOUT_NOT_FOUND',
          `Garage loadout "${input.loadoutId}" not found.`,
        );
      }
      resolvedSlots = [saved.slots[0], saved.slots[1], saved.slots[2]];
    } else if (input.deck?.slots) {
      resolvedSlots = [input.deck.slots[0], input.deck.slots[1], input.deck.slots[2]];
    } else if (input.slots) {
      resolvedSlots = input.slots;
    }

    let deckValidation: Deck3on3ValidationResult | undefined;
    if (resolvedSlots) {
      deckValidation = validateDeck3on3({ slots: resolvedSlots }, DEFAULT_PART_CATALOG);
      if (!deckValidation.valid) {
        throw new HttpServiceError(
          400,
          'INVALID_DECK',
          deckValidation.issues.map((i) => i.message).join(' | '),
          { valid: false, validation: deckValidation },
        );
      }
    }

    const nowIso = new Date().toISOString();

    // Idempotent check: already confirmed?
    const existingPlayer = t.players.find((p) => p.bladerId === user.bladerId);
    if (existingPlayer) {
      const regIdx = t.deckRegistrations.findIndex((r) => r.playerId === existingPlayer.playerId);
      if (resolvedSlots && regIdx >= 0 && t.deckRegistrations[regIdx]!.status === 'DRAFT') {
        t.deckRegistrations[regIdx] = submitDraftDeck(
          t.deckRegistrations[regIdx]!,
          resolvedSlots,
          DEFAULT_PART_CATALOG,
        ).registration;
        this.persist();
      }
      const reg = regIdx >= 0 ? t.deckRegistrations[regIdx] : undefined;
      return {
        ok: true,
        status: 'CONFIRMED',
        alreadyRegistered: true,
        tournamentId: t.id,
        joinCode: t.joinCode,
        playerId: existingPlayer.playerId,
        displayName: existingPlayer.name,
        checkInTicketCode: existingPlayer.checkInTicketCode ?? null,
        waitlistPosition: null,
        seatCap: t.seatCap,
        registeredCount: t.players.length,
        waitlistCount: t.waitlist.length,
        hasDeck: Boolean(reg?.draftSlots || reg?.phase1Snapshot),
        deckValidation,
      };
    }

    // Idempotent check: already waitlisted?
    const existingWl = t.waitlist.find((w) => w.bladerId === user.bladerId);
    if (existingWl) {
      if (resolvedSlots) {
        existingWl.deckSlots = resolvedSlots;
        this.persist();
      }
      return {
        ok: true,
        status: 'WAITLIST',
        alreadyRegistered: true,
        tournamentId: t.id,
        joinCode: t.joinCode,
        playerId: null,
        displayName: existingWl.name,
        checkInTicketCode: null,
        waitlistPosition: existingWl.position,
        seatCap: t.seatCap,
        registeredCount: t.players.length,
        waitlistCount: t.waitlist.length,
        hasDeck: Boolean(existingWl.deckSlots),
        deckValidation,
      };
    }

    const existingNames = [
      ...t.players.map((p) => p.name),
      ...t.waitlist.map((w) => w.name),
    ];
    const displayName = disambiguateDuplicateName(cleanDesiredName, existingNames);

    // Atomic capacity check -> CONFIRMED vs FIFO WAITLIST
    if (t.players.length < t.seatCap) {
      const seatNumber = t.players.length + 1;
      const playerId = `${t.id}-p${String(seatNumber).padStart(2, '0')}`;
      const checkInTicketCode = `CHK-${t.joinCode.replace(/-/g, '').slice(0, 4)}-${crypto
        .randomBytes(2)
        .toString('hex')
        .toUpperCase()}`;

      const player: TournamentPlayer = {
        playerId,
        userId: user.bladerId,
        bladerId: user.bladerId,
        name: displayName,
        handle: user.handle,
        initialSeed: seatNumber,
        droppedAfterRound: null,
        checkedIn: false,
        checkedInAt: null,
        checkInTicketCode,
        registeredAt: nowIso,
      };
      t.players.push(player);

      let reg = createDeckRegistration({
        registrationId: `reg-${playerId}`,
        tournamentId: t.id,
        playerId,
        visibilityPolicy: t.deckVisibility,
      });
      if (resolvedSlots) {
        reg = submitDraftDeck(reg, resolvedSlots, DEFAULT_PART_CATALOG).registration;
      }
      t.deckRegistrations.push(reg);

      if (!this.store.glickoRatings[playerId]) {
        this.store.glickoRatings[playerId] = createDefaultGlicko2Rating(playerId);
      }
      if (t.entryStage === 'TIMED_RANKED_TO_TOPCUT') {
        if (!t.timedRankedQueue) t.timedRankedQueue = {};
        t.timedRankedQueue[playerId] = {
          status: 'IDLE',
          queuedAtMs: null,
          activeMatchId: null,
          activeTableNumber: null,
        };
      }
      if (!user.linkedPlayerIds.includes(playerId)) {
        user.linkedPlayerIds.push(playerId);
      }

      if (t.pinId && this.store.globePins[t.pinId]) {
        this.store.globePins[t.pinId] = {
          ...this.store.globePins[t.pinId]!,
          checkedInPlayers: t.players.length,
        };
      }

      t.updatedAt = nowIso;
      this.persist();

      this.realtime.broadcast(t.id, {
        type: 'TOURNAMENT_PATCH',
        tournamentPatch: {
          tournamentId: t.id,
          latestEventSeq: this.processor.getLatestSeq(t.id),
          tournamentStatus: t.status,
          currentPhase: t.currentPhase,
        },
        serverTs: Date.now(),
      });

      return {
        ok: true,
        status: 'CONFIRMED',
        alreadyRegistered: false,
        tournamentId: t.id,
        joinCode: t.joinCode,
        playerId,
        displayName,
        checkInTicketCode,
        waitlistPosition: null,
        seatCap: t.seatCap,
        registeredCount: t.players.length,
        waitlistCount: t.waitlist.length,
        hasDeck: Boolean(resolvedSlots),
        deckValidation,
      };
    }

    // At capacity -> push to FIFO Waitlist
    const position = t.waitlist.length + 1;
    const wlEntry: TournamentWaitlistEntry = {
      waitlistId: `wl_${crypto.randomBytes(6).toString('hex')}`,
      bladerId: user.bladerId,
      name: displayName,
      handle: user.handle,
      position,
      joinedAt: nowIso,
      deckSlots: resolvedSlots,
    };
    t.waitlist.push(wlEntry);
    t.updatedAt = nowIso;
    this.persist();

    return {
      ok: true,
      status: 'WAITLIST',
      alreadyRegistered: false,
      tournamentId: t.id,
      joinCode: t.joinCode,
      playerId: null,
      displayName,
      checkInTicketCode: null,
      waitlistPosition: position,
      seatCap: t.seatCap,
      registeredCount: t.players.length,
      waitlistCount: t.waitlist.length,
      hasDeck: Boolean(resolvedSlots),
      deckValidation,
    };
  }

  checkInTournament(
    tournamentId: string,
    body: {
      action?:
        | 'OPEN_CHECK_IN'
        | 'CHECK_IN_PLAYER'
        | 'UNCHECK_IN_PLAYER'
        | 'TOGGLE_CHECK_IN'
        | 'DROP_NO_SHOWS_AND_PROMOTE';
      playerId?: string;
      checkInTicketCode?: string;
      bladerId?: string;
      checkInDeadline?: string;
      checkedIn?: boolean;
      toggle?: boolean;
    },
    actor: UserAccount,
  ): {
    ok: true;
    tournament: TournamentSummary;
    checkedInPlayer?: TournamentPlayer;
    promotedPlayerIds?: string[];
    checkedInCount: number;
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    this.assertOrganizerOrHeadJudge(t, actor);
    if (t.status !== 'REGISTRATION_OPEN' && t.status !== 'CHECK_IN') {
      throw new HttpServiceError(
        409,
        'CHECK_IN_CLOSED',
        `Tournament "${tournamentId}" is not in REGISTRATION_OPEN or CHECK_IN (status: "${t.status}").`,
      );
    }

    const nowIso = new Date().toISOString();

    if (body.action === 'OPEN_CHECK_IN') {
      t.status = 'CHECK_IN';
      if (body.checkInDeadline) {
        t.checkInDeadline = body.checkInDeadline;
      }
      if (t.pinId && this.store.globePins[t.pinId]) {
        this.store.globePins[t.pinId] = {
          ...this.store.globePins[t.pinId]!,
          status: 'CHECK_IN',
        };
      }
      t.updatedAt = nowIso;
      this.persist();
      this.realtime.broadcast(t.id, {
        type: 'TOURNAMENT_PATCH',
        tournamentPatch: {
          tournamentId: t.id,
          latestEventSeq: this.processor.getLatestSeq(t.id),
          tournamentStatus: t.status,
          currentPhase: t.currentPhase,
        },
        serverTs: Date.now(),
      });
      return {
        ok: true,
        tournament: this.buildTournamentSummary(t),
        checkedInCount: t.players.filter((p) => p.checkedIn === true).length,
      };
    }

    if (body.action === 'DROP_NO_SHOWS_AND_PROMOTE') {
      const noShows = t.players.filter((p) => p.checkedIn !== true);
      for (const ns of noShows) {
        ns.droppedAfterRound = 0;
      }
      const activeCount = t.players.filter((p) => p.droppedAfterRound === null).length;
      const openSlots = Math.max(0, t.seatCap - activeCount);
      const promotedPlayerIds: string[] = [];

      for (let i = 0; i < openSlots && t.waitlist.length > 0; i++) {
        const next = t.waitlist.shift()!;
        const seatNum = t.players.length + 1;
        const playerId = `${t.id}-p${String(seatNum).padStart(2, '0')}`;
        const ticket = `CHK-${t.joinCode.replace(/-/g, '').slice(0, 4)}-${crypto
          .randomBytes(2)
          .toString('hex')
          .toUpperCase()}`;
        t.players.push({
          playerId,
          userId: next.bladerId,
          bladerId: next.bladerId,
          name: next.name,
          handle: next.handle,
          initialSeed: seatNum,
          droppedAfterRound: null,
          checkedIn: true,
          checkedInAt: nowIso,
          checkInTicketCode: ticket,
          registeredAt: next.joinedAt,
        });
        let reg = createDeckRegistration({
          registrationId: `reg-${playerId}`,
          tournamentId: t.id,
          playerId,
          visibilityPolicy: t.deckVisibility,
        });
        if (next.deckSlots) {
          reg = submitDraftDeck(
            reg,
            [next.deckSlots[0], next.deckSlots[1], next.deckSlots[2]],
            DEFAULT_PART_CATALOG,
          ).registration;
        }
        t.deckRegistrations.push(reg);
        promotedPlayerIds.push(playerId);
      }

      // Re-index remaining waitlist FIFO positions
      t.waitlist.forEach((w, idx) => {
        w.position = idx + 1;
      });

      t.updatedAt = nowIso;
      this.persist();
      this.realtime.broadcast(t.id, {
        type: 'TOURNAMENT_PATCH',
        tournamentPatch: {
          tournamentId: t.id,
          latestEventSeq: this.processor.getLatestSeq(t.id),
          tournamentStatus: t.status,
          currentPhase: t.currentPhase,
        },
        serverTs: Date.now(),
      });
      return {
        ok: true,
        tournament: this.buildTournamentSummary(t),
        promotedPlayerIds,
        checkedInCount: t.players.filter((p) => p.checkedIn === true).length,
      };
    }

    // Default: check in or toggle a specific player (by ticket, playerId, bladerId, or current authenticated user)
    const target = t.players.find((p) => {
      if (body.checkInTicketCode && p.checkInTicketCode) {
        return p.checkInTicketCode.toUpperCase() === body.checkInTicketCode.trim().toUpperCase();
      }
      if (body.playerId) return p.playerId === body.playerId;
      if (body.bladerId) return p.bladerId === body.bladerId;
      if (actor) return p.bladerId === actor.bladerId;
      return false;
    });

    if (!target) {
      throw new HttpServiceError(
        404,
        'PLAYER_NOT_FOUND',
        'No matching registered player found to check in.',
      );
    }

    let nextCheckedIn: boolean;
    if (typeof body.checkedIn === 'boolean') {
      nextCheckedIn = body.checkedIn;
    } else if (body.toggle === true || body.action === 'TOGGLE_CHECK_IN') {
      nextCheckedIn = !(target.checkedIn === true);
    } else if (body.action === 'UNCHECK_IN_PLAYER') {
      nextCheckedIn = false;
    } else {
      nextCheckedIn = true;
    }

    target.checkedIn = nextCheckedIn;
    target.checkedInAt = nextCheckedIn ? nowIso : null;
    if (nextCheckedIn && t.status === 'REGISTRATION_OPEN') {
      t.status = 'CHECK_IN';
    }
    const checkedInCount = t.players.filter((p) => p.checkedIn === true).length;
    if (t.pinId && this.store.globePins[t.pinId]) {
      this.store.globePins[t.pinId] = {
        ...this.store.globePins[t.pinId]!,
        status: t.status === 'CHECK_IN' ? 'CHECK_IN' : 'REGISTRATION_OPEN',
        checkedInPlayers: checkedInCount,
      };
    }
    t.updatedAt = nowIso;
    this.persist();
    this.realtime.broadcast(t.id, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId: t.id,
        latestEventSeq: this.processor.getLatestSeq(t.id),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
      },
      serverTs: Date.now(),
    });

    return {
      ok: true,
      tournament: this.buildTournamentSummary(t),
      checkedInPlayer: target,
      checkedInCount,
    };
  }

  startTournamentFromRegistration(
    tournamentId: string,
    options: {
      requireCheckedIn?: boolean;
      autoFillMissingDecksForDemo?: boolean;
    } = {},
    user?: UserAccount,
  ): TournamentDetailResponse & { ok: true } {
    const t = this.getTournamentOrThrow(tournamentId);
    if (!user) {
      throw new HttpServiceError(401, 'AUTH_REQUIRED', 'Verified email login is required for this action.');
    }
    this.assertOrganizerOrHeadJudge(t, user);
    if (t.status !== 'REGISTRATION_OPEN' && t.status !== 'CHECK_IN') {
      throw new HttpServiceError(
        409,
        'ALREADY_STARTED',
        `Tournament "${tournamentId}" is already in status "${t.status}".`,
      );
    }

    const anyCheckedIn = t.players.some((p) => p.checkedIn === true);
    const activePlayers =
      options.requireCheckedIn && anyCheckedIn
        ? t.players.filter((p) => p.checkedIn === true && p.droppedAfterRound === null)
        : t.players.filter((p) => p.droppedAfterRound === null);

    const isDirectElim = t.entryStage === 'DIRECT_ELIM';
    const isRoundRobin = t.entryStage === 'ROUND_ROBIN';
    const isTimedRanked = t.entryStage === 'TIMED_RANKED_TO_TOPCUT';
    const minEntrants = isTimedRanked ? 2 : 3;
    if (activePlayers.length < minEntrants) {
      throw new HttpServiceError(
        400,
        'INSUFFICIENT_PLAYERS',
        `Need at least ${minEntrants} registered players to start (currently ${activePlayers.length}).`,
      );
    }
    if (isRoundRobin && activePlayers.length > ROUND_ROBIN_MAX_PLAYERS) {
      throw new HttpServiceError(
        400,
        'INVALID_ROUND_ROBIN_SIZE',
        `Single Round-Robin supports at most ${ROUND_ROBIN_MAX_PLAYERS} players (currently ${activePlayers.length}).`,
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const autoFill = options.autoFillMissingDecksForDemo !== false;

    // Ensure every active player has a Phase 1 deck registration before lock
    const regByPlayer = new Map(t.deckRegistrations.map((r) => [r.playerId, r]));
    activePlayers.forEach((p, idx) => {
      let reg = regByPlayer.get(p.playerId);
      if (!reg) {
        reg = createDeckRegistration({
          registrationId: `reg-${p.playerId}`,
          tournamentId: t.id,
          playerId: p.playerId,
          visibilityPolicy: t.deckVisibility,
        });
        t.deckRegistrations.push(reg);
        regByPlayer.set(p.playerId, reg);
      }
      if (!reg.draftSlots && !reg.phase1Snapshot && autoFill) {
        const arch = DECK_ARCHETYPES[idx % DECK_ARCHETYPES.length]!;
        const updated = submitDraftDeck(reg, arch.slots, DEFAULT_PART_CATALOG).registration;
        const rIdx = t.deckRegistrations.findIndex((r) => r.playerId === p.playerId);
        if (rIdx >= 0) t.deckRegistrations[rIdx] = updated;
        regByPlayer.set(p.playerId, updated);
      }
      if (!this.store.glickoRatings[p.playerId]) {
        this.store.glickoRatings[p.playerId] = createDefaultGlicko2Rating(p.playerId);
      }
    });

    const lockedPhase1 = lockPhase1Decks(
      t.deckRegistrations,
      nowIso,
      DEFAULT_PART_CATALOG,
    );
    const autoDroppedSet = new Set(lockedPhase1.autoDroppedPlayerIds);
    const eligiblePlayers = activePlayers.filter((p) => !autoDroppedSet.has(p.playerId));
    if (eligiblePlayers.length < minEntrants) {
      throw new HttpServiceError(
        400,
        'INSUFFICIENT_PLAYERS_WITH_DECKS',
        `Need at least ${minEntrants} players with valid Phase 1 3on3 decks to start (currently ${eligiblePlayers.length}).`,
      );
    }

    const activeSet = new Set(eligiblePlayers.map((p) => p.playerId));
    for (const p of t.players) {
      if (!activeSet.has(p.playerId)) {
        p.droppedAfterRound = 0;
        if (autoDroppedSet.has(p.playerId) && !p.dropReason) {
          p.dropReason = 'Missing Phase 1 3on3 decklist';
        }
      } else {
        p.checkedIn = true;
      }
    }

    t.deckRegistrations = lockedPhase1.registrations;
    const lockedRegMap = new Map(t.deckRegistrations.map((r) => [r.playerId, r]));

    if (isDirectElim) {
      const seededIds = eligiblePlayers.map((p) => p.playerId);
      const directElimConfig = this.resolveTopCutConfigForTournament({
        entryStage: 'DIRECT_ELIM',
        targetPlayerCount: seededIds.length,
        topCutFormat: t.topCutConfig.format,
        topCutUpperCount:
          t.topCutConfig.format === 'SPLIT_START_DE'
            ? t.topCutConfig.upperCount
            : undefined,
        topCutLowerCount:
          t.topCutConfig.format === 'SPLIT_START_DE'
            ? t.topCutConfig.lowerCount
            : undefined,
        grandFinalsPolicy: t.topCutConfig.grandFinalsPolicy,
        advantageType: t.topCutConfig.advantageType,
        includeThirdPlace: t.topCutConfig.includeThirdPlace,
        strictSizeCheck: true,
      });
      // Clone Phase 1 decks into Phase 2 so Top Cut match ledgers have valid deck snapshots
      t.deckRegistrations = openPhase2UnlockWindow(
        t.deckRegistrations,
        new Set(seededIds),
        nowIso,
        nowIso,
      );
      t.deckRegistrations = lockPhase2Decks(
        t.deckRegistrations,
        nowIso,
        DEFAULT_PART_CATALOG,
      ).registrations;

      try {
        t.topCutBracket = createBracket({
          config: directElimConfig,
          seededPlayerIds: seededIds,
        });
      } catch (err) {
        throw new HttpServiceError(
          400,
          'INVALID_BRACKET_CONFIG',
          err instanceof Error ? err.message : 'Invalid Direct Elimination bracket configuration.',
        );
      }
      t.topCutConfig = directElimConfig;
      t.status = 'TOPCUT';
      t.currentPhase = 'PHASE_2_TOPCUT';
      t.updatedAt = nowIso;
      this.ensureReadyTopCutLedgersAndDispatch(t);
    } else if (isRoundRobin) {
      const rrTarget = resolvePhaseTargetScore(t.matchFormat, 'ROUND_ROBIN', 4);
      const schedule = generateRoundRobinSchedule(
        eligiblePlayers.map((p) => p.playerId),
        { targetScore: rrTarget, matchIdPrefix: `${t.id}-RR` },
      );
      t.roundRobinRounds = schedule;
      t.roundRobinResults = [];
      t.swissRounds = schedule.length;
      t.currentSwissRound = 1;
      t.status = 'SWISS';
      t.currentPhase = 'PHASE_1_SWISS';

      for (const round of schedule) {
        for (const pairing of round.pairings) {
          const p1Snap = getActiveDeckSnapshotForPhase(
            lockedRegMap.get(pairing.p1Id)!,
            'PHASE_1_SWISS',
          );
          const p2Snap = getActiveDeckSnapshotForPhase(
            lockedRegMap.get(pairing.p2Id)!,
            'PHASE_1_SWISS',
          );
          t.matchLedgers[pairing.matchId] = {
            matchId: pairing.matchId,
            phase: 'ROUND_ROBIN',
            round: round.round,
            roundLabel: `單循環 第 ${round.round} 輪 · 桌號 #${pairing.tableNumber}`,
            tableNumber: pairing.tableNumber,
            config: {
              matchId: pairing.matchId,
              p1Id: pairing.p1Id,
              p2Id: pairing.p2Id,
              p1DeckSnapshotId: p1Snap.snapshotId,
              p2DeckSnapshotId: p2Snap.snapshotId,
              targetScore: pairing.targetScore,
            },
            events: [],
          };
        }
      }

      const r1Pairings = schedule[0]?.pairings ?? [];
      t.stadiums = dispatchNextMatches(
        t.stadiums,
        r1Pairings.map((p) => ({
          matchId: p.matchId,
          p1Id: p.p1Id,
          p2Id: p.p2Id,
          priority: 50 - p.tableNumber,
          readySinceIso: nowIso,
        })),
        nowIso,
      ).stadiums;
      t.updatedAt = nowIso;
    } else if (isTimedRanked) {
      t.timedRankedConfig = t.timedRankedConfig ?? {
        initialRating: DEFAULT_TIMED_RANKED_OPTIONS.initialRating,
        maxDelta: DEFAULT_TIMED_RANKED_OPTIONS.maxDelta,
        minValidMatches: DEFAULT_TIMED_RANKED_OPTIONS.minValidMatches,
        durationMinutes: 90,
      };
      t.timedRankedMatches = t.timedRankedMatches ?? [];
      t.timedRankedActiveMatches = [];
      t.timedRankedQueue = {};
      t.players.forEach((p, idx) => {
        t.timedRankedQueue![p.playerId] =
          p.droppedAfterRound !== null
            ? { status: 'DROPPED', queuedAtMs: null, activeMatchId: null, activeTableNumber: null }
            : {
                status: 'QUEUED',
                queuedAtMs: nowMs - (t.players.length - idx) * 5_000,
                activeMatchId: null,
                activeTableNumber: null,
              };
      });
      t.swissRounds = 0;
      t.currentSwissRound = 0;
      t.status = 'SWISS';
      t.currentPhase = 'PHASE_1_SWISS';
      t.updatedAt = nowIso;
    } else {
      const r1 = pairSwissRound({
        round: 1,
        players: eligiblePlayers.map((p) => ({
          playerId: p.playerId,
          initialSeed: p.initialSeed,
          dropped: false,
          droppedAfterRound: null,
        })),
        previousResults: [],
        matchIdPrefix: `${t.id}-SW`,
      });

      const r1Results: SwissMatchResult[] = [];
      for (const pairing of r1.pairings) {
        if (pairing.isBye || pairing.p2Id === null) {
          r1Results.push({
            matchId: pairing.matchId,
            round: 1,
            p1Id: pairing.p1Id,
            p2Id: null,
            winnerId: pairing.p1Id,
            p1Points: 4,
            p2Points: 0,
            isBye: true,
          });
          continue;
        }
        const p1Snap = getActiveDeckSnapshotForPhase(
          lockedRegMap.get(pairing.p1Id)!,
          'PHASE_1_SWISS',
        );
        const p2Snap = getActiveDeckSnapshotForPhase(
          lockedRegMap.get(pairing.p2Id)!,
          'PHASE_1_SWISS',
        );
        t.matchLedgers[pairing.matchId] = {
          matchId: pairing.matchId,
          phase: 'SWISS',
          round: 1,
          roundLabel: `Swiss Round 1 - Table ${pairing.tableNumber}`,
          tableNumber: pairing.tableNumber,
          config: {
            matchId: pairing.matchId,
            p1Id: pairing.p1Id,
            p2Id: pairing.p2Id,
            p1DeckSnapshotId: p1Snap.snapshotId,
            p2DeckSnapshotId: p2Snap.snapshotId,
            targetScore: resolvePhaseTargetScore(t.matchFormat, 'SWISS', 4),
          },
          events: [],
        };
      }

      t.swissRoundRecords = [
        {
          round: 1,
          status: 'IN_PROGRESS',
          pairings: r1.pairings,
          results: r1Results,
          byePlayerId: r1.byePlayerId,
        },
      ];
      t.currentSwissRound = 1;
      t.status = 'SWISS';
      t.currentPhase = 'PHASE_1_SWISS';
      t.stadiums = dispatchNextMatches(
        t.stadiums,
        r1.pairings
          .filter((p) => !p.isBye && p.p2Id !== null)
          .map((p) => ({
            matchId: p.matchId,
            p1Id: p.p1Id,
            p2Id: p.p2Id!,
            priority: 50 - p.tableNumber,
            readySinceIso: nowIso,
          })),
        nowIso,
      ).stadiums;
      t.updatedAt = nowIso;
    }

    if (t.pinId && this.store.globePins[t.pinId]) {
      this.store.globePins[t.pinId] = {
        ...this.store.globePins[t.pinId]!,
        status: 'LIVE_PULSING',
        checkedInPlayers: eligiblePlayers.length,
        lastHeartbeatAtUtc: Date.now(),
      };
    }

    this.persist();

    this.realtime.broadcast(t.id, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId: t.id,
        latestEventSeq: this.processor.getLatestSeq(t.id),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
        bracketUpdated: Boolean(t.topCutBracket),
        topCutBracket: t.topCutBracket,
        stadiums: t.stadiums,
        currentSwissRound: t.currentSwissRound,
      },
      serverTs: Date.now(),
    });

    return {
      ok: true,
      ...this.getTournamentDetail(t.id, { internalPrivileged: true }),
    };
  }

  // ==========================================================================
  // --- 10. Verified /stores Directory, Live /sparring & Community Photos ---
  // ==========================================================================

  listStores(params: {
    region?: string;
    district?: string;
    type?: string;
    tier?: string;
    q?: string;
    lat?: number;
    lng?: number;
    limit?: number;
    includePending?: boolean;
  }): {
    stores: StoreListing[];
    total: number;
    returnedCount: number;
    pendingApplicationsCount: number;
    regions: string[];
    districtFacets: StoreDistrictFacet[];
    countsByType: Record<StoreType, number>;
    countsByTier: Record<StoreVerificationTier, number>;
    countsByRegion: Record<string, number>;
    sortedByDistance: boolean;
    geojson: StoreGeoJsonFeatureCollection;
  } {
    const allStores = this.store.stores ?? [];
    const pendingApplicationsCount = allStores.filter((s) => s.status === 'PENDING_REVIEW').length;
    const baseApproved = allStores.filter((s) => s.status === 'APPROVED');

    const countsByRegion: Record<string, number> = {};
    for (const s of baseApproved) {
      countsByRegion[s.region] = (countsByRegion[s.region] ?? 0) + 1;
    }

    let items = params.includePending ? [...allStores] : [...baseApproved];

    const regionFilter = params.region?.trim().toUpperCase();
    if (regionFilter && regionFilter !== 'ALL') {
      items = items.filter(
        (s) =>
          s.region.toUpperCase() === regionFilter ||
          s.countryCode.toUpperCase() === regionFilter,
      );
    }

    // Build district facets after region filter so UI district chips remain clickable
    const districtFacetMap = new Map<string, StoreDistrictFacet>();
    for (const s of items) {
      const key = `${s.region}::${s.district}`;
      const existing = districtFacetMap.get(key);
      const isVerified = (s.verificationTier ?? 'VERIFIED_ARENA') === 'VERIFIED_ARENA';
      if (existing) {
        existing.count += 1;
        if (isVerified) existing.verifiedCount += 1;
      } else {
        districtFacetMap.set(key, {
          district: s.district,
          city: s.city,
          region: s.region,
          count: 1,
          verifiedCount: isVerified ? 1 : 0,
        });
      }
    }
    const districtFacets = Array.from(districtFacetMap.values()).sort(
      (a, b) => b.count - a.count || a.district.localeCompare(b.district),
    );

    const districtFilter = params.district?.trim().toLowerCase();
    if (districtFilter && districtFilter !== 'all') {
      items = items.filter(
        (s) =>
          s.district.toLowerCase().includes(districtFilter) ||
          s.city.toLowerCase().includes(districtFilter),
      );
    }

    const typeFilter = params.type?.trim().toUpperCase();
    if (typeFilter && typeFilter !== 'ALL') {
      items = items.filter((s) => s.storeType.toUpperCase() === typeFilter);
    }

    const tierFilter = params.tier?.trim().toUpperCase();
    if (tierFilter && tierFilter !== 'ALL') {
      items = items.filter((s) => {
        const vTier = (s.verificationTier ?? 'VERIFIED_ARENA').toUpperCase();
        return vTier === tierFilter || s.verifiedTier.toUpperCase() === tierFilter;
      });
    }

    const q = params.q?.trim().toLowerCase();
    if (q) {
      items = items.filter((s) =>
        [
          s.name,
          s.localeName ?? '',
          s.city,
          s.district,
          s.address,
          s.region,
          ...s.amenities,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q),
      );
    }

    const hasValidCoords =
      typeof params.lat === 'number' &&
      Number.isFinite(params.lat) &&
      params.lat >= -90 &&
      params.lat <= 90 &&
      typeof params.lng === 'number' &&
      Number.isFinite(params.lng) &&
      params.lng >= -180 &&
      params.lng <= 180;

    let enrichedItems: StoreListing[];
    if (hasValidCoords) {
      enrichedItems = items
        .map((s) => ({
          ...s,
          distanceKm: haversineDistanceKm(params.lat!, params.lng!, s.lat, s.lng),
        }))
        .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
    } else {
      // Verified arenas first, then stadium count descending
      enrichedItems = [...items].sort((a, b) => {
        const av = (a.verificationTier ?? 'VERIFIED_ARENA') === 'VERIFIED_ARENA' ? 0 : 1;
        const bv = (b.verificationTier ?? 'VERIFIED_ARENA') === 'VERIFIED_ARENA' ? 0 : 1;
        if (av !== bv) return av - bv;
        return b.stadiumCount - a.stadiumCount;
      });
    }

    const countsByType: Record<StoreType, number> = {
      TOURNAMENT_SHOP: 0,
      RETAIL_COUNTER: 0,
      HOBBY_STORE: 0,
    };
    const countsByTier: Record<StoreVerificationTier, number> = {
      VERIFIED_ARENA: 0,
      CANDIDATE_RETAIL: 0,
    };
    for (const s of enrichedItems) {
      countsByType[s.storeType] += 1;
      const vt: StoreVerificationTier = s.verificationTier ?? 'VERIFIED_ARENA';
      countsByTier[vt] += 1;
    }

    const geojson = buildStoresGeoJson(enrichedItems);
    const total = enrichedItems.length;
    const limit =
      typeof params.limit === 'number' && Number.isFinite(params.limit) && params.limit > 0
        ? Math.min(2000, Math.floor(params.limit))
        : null;
    const pagedStores = limit !== null ? enrichedItems.slice(0, limit) : enrichedItems;

    const regions = Array.from(new Set(baseApproved.map((s) => s.region)));

    return {
      stores: pagedStores,
      total,
      returnedCount: pagedStores.length,
      pendingApplicationsCount,
      regions,
      districtFacets,
      countsByType,
      countsByTier,
      countsByRegion,
      sortedByDistance: hasValidCoords,
      geojson,
    };
  }

  applyStore(
    user: UserAccount,
    input: {
      name: string;
      localeName?: string;
      region: StoreRegionCode;
      countryCode?: string;
      city: string;
      district: string;
      address: string;
      lat: number;
      lng: number;
      storeType: StoreType;
      stadiumCount: number;
      hours: string;
      googleMapsUrl?: string;
      amenities?: string[];
    },
  ): { ok: true; store: StoreListing } {
    assertValidWgs84({ lng: input.lng, lat: input.lat });

    // Strictly persist organizer's exact submitted (lat, lng) & district — NEVER overwrite with country centroid!
    const exactLat = Number(input.lat.toFixed(6));
    const exactLng = Number(input.lng.toFixed(6));
    const cleanName = this.requireSanitizedDisplayName(input.name, { minLength: 1, maxLength: 120 }, 'name');
    const cleanCity = this.requireSanitizedDisplayName(input.city, { minLength: 1, maxLength: 80 }, 'city');
    const exactDistrict = this.requireSanitizedDisplayName(
      input.district,
      { minLength: 1, maxLength: 80 },
      'district',
    );
    const cleanAddress = this.requireSanitizedText(input.address, { maxLength: 240 }, 'address');
    const cleanHours = sanitizeDisplayText(input.hours, { maxLength: 120 }) || 'Mon–Sun 12:00–21:00';
    const safeMapsUrl =
      input.googleMapsUrl !== undefined
        ? this.requireSafeHttpsUrl(input.googleMapsUrl, 'googleMapsUrl')
        : `https://www.google.com/maps/search/?api=1&query=${exactLat},${exactLng}`;

    const store: StoreListing = {
      storeId: `store-${slugifyId(cleanName)}`,
      name: cleanName,
      localeName: input.localeName ? sanitizeDisplayText(input.localeName, { maxLength: 120 }) || undefined : undefined,
      region: input.region,
      countryCode: (input.countryCode ?? (input.region === 'UK' ? 'GB' : input.region)).toUpperCase(),
      city: cleanCity,
      district: exactDistrict,
      address: cleanAddress,
      lat: exactLat,
      lng: exactLng,
      storeType: input.storeType,
      stadiumCount: input.stadiumCount,
      hours: cleanHours,
      googleMapsUrl: safeMapsUrl,
      amenities: input.amenities ?? [],
      verifiedTier: 'TIER_0_LINK_ONLY',
      verificationTier: 'CANDIDATE_RETAIL',
      dataSource: 'COMMUNITY_VERIFIED',
      licenseAttribution: 'Beyblade X Arena Community Submitted',
      stockVerifications: 0,
      status: 'PENDING_REVIEW',
      submittedByBladerId: user.bladerId,
      createdAt: new Date().toISOString(),
    };

    if (!this.store.stores) this.store.stores = [];
    this.store.stores.push(store);
    this.persist();
    return { ok: true, store };
  }

  verifyStoreStock(
    storeId: string,
    user: UserAccount,
    input: {
      hasBeybladeXStock?: boolean;
      stadiumCount?: number;
      isG3Venue?: boolean;
      note?: string;
    },
  ): {
    ok: true;
    upgraded: boolean;
    previousTier: StoreVerificationTier;
    store: StoreListing;
    verifiedByHandle: string;
  } {
    const stores = this.store.stores ?? [];
    const store = stores.find((s) => s.storeId === storeId);
    if (!store) {
      throw new HttpServiceError(404, 'STORE_NOT_FOUND', `Store "${storeId}" not found.`);
    }

    const previousTier: StoreVerificationTier = store.verificationTier ?? 'CANDIDATE_RETAIL';
    const hasStock = input.hasBeybladeXStock !== false;
    const confirmedStadiums =
      input.stadiumCount !== undefined
        ? Math.max(0, Math.min(64, Math.floor(input.stadiumCount)))
        : store.stadiumCount;
    const isG3Venue = Boolean(input.isG3Venue || store.verifiedFeatures?.isG3Venue);

    store.stockVerifications = (store.stockVerifications ?? 0) + 1;
    store.lastStockVerifiedAt = new Date().toISOString();
    if (input.stadiumCount !== undefined) {
      store.stadiumCount = confirmedStadiums;
    }
    store.verifiedFeatures = {
      hasBeybladeXStock: hasStock,
      isG3Venue,
      stadiumCountConfirmed: confirmedStadiums,
      lastNote: input.note?.trim() || store.verifiedFeatures?.lastNote,
    };

    const amenitySet = new Set(store.amenities);
    if (hasStock) amenitySet.add('Community Stock Verified');
    if (isG3Venue) amenitySet.add('Official G3 Venue');
    if (confirmedStadiums > 0) amenitySet.add(`${confirmedStadiums} Confirmed X-Stadiums`);
    store.amenities = Array.from(amenitySet);

    // 1-tap community check-in confirming Beyblade X stock / stadiums / G3 venue upgrades CANDIDATE_RETAIL -> VERIFIED_ARENA
    let upgraded = false;
    if (hasStock || isG3Venue || confirmedStadiums > 0) {
      if (previousTier !== 'VERIFIED_ARENA') {
        store.verificationTier = 'VERIFIED_ARENA';
        upgraded = true;
      }
      if (store.verifiedTier === 'TIER_0_LINK_ONLY') {
        store.verifiedTier = isG3Venue ? 'TIER_2_OFFICIAL_SHOP' : 'TIER_1_VERIFIED_TO';
      }
    }

    this.persist();
    return {
      ok: true,
      upgraded,
      previousTier,
      store,
      verifiedByHandle: user.handle,
    };
  }

  listSparringBeacons(params: { region?: string; format?: string } = {}): {
    beacons: SparringBeacon[];
    total: number;
  } {
    const nowMs = Date.now();
    let active = (this.store.sparringBeacons ?? []).filter(
      (b) => Date.parse(b.expiresAt) > nowMs,
    );

    const regionFilter = params.region?.trim().toUpperCase();
    if (regionFilter && regionFilter !== 'ALL') {
      active = active.filter(
        (b) =>
          b.region.toUpperCase() === regionFilter ||
          b.countryCode.toUpperCase() === regionFilter,
      );
    }

    const formatFilter = params.format?.trim().toLowerCase();
    if (formatFilter && formatFilter !== 'all') {
      active = active.filter((b) => b.format.toLowerCase() === formatFilter);
    }

    active.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { beacons: active, total: active.length };
  }

  createSparringBeacon(
    user: UserAccount,
    input: {
      title: string;
      venueName: string;
      district: string;
      region?: string;
      city?: string;
      countryCode?: string;
      lat?: number;
      lng?: number;
      openTables: number;
      format: '3on3' | '1on1';
      skillNote?: string;
      durationMinutes?: number;
    },
  ): { ok: true; beacon: SparringBeacon } {
    const lat = input.lat ?? 22.3193;
    const lng = input.lng ?? 114.1694;
    assertValidWgs84({ lng, lat });

    const nowMs = Date.now();
    const durationMin = Math.max(30, Math.min(480, input.durationMinutes ?? 180));
    const region = (input.region ?? 'HK').toUpperCase();

    const beacon: SparringBeacon = {
      beaconId: `spar-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
      title: this.requireSanitizedDisplayName(input.title, { minLength: 1, maxLength: 140 }, 'title'),
      venueName: this.requireSanitizedDisplayName(
        input.venueName,
        { minLength: 1, maxLength: 120 },
        'venueName',
      ),
      district: this.requireSanitizedDisplayName(
        input.district,
        { minLength: 1, maxLength: 80 },
        'district',
      ),
      region,
      city: input.city ? sanitizeDisplayText(input.city, { maxLength: 80 }) || 'Hong Kong' : 'Hong Kong',
      countryCode: (input.countryCode ?? (region === 'UK' ? 'GB' : region)).toUpperCase(),
      lat,
      lng,
      openTables: input.openTables,
      format: input.format,
      skillNote:
        (input.skillNote ? sanitizeDisplayText(input.skillNote, { maxLength: 240 }) : '') ||
        'Open table sparring welcome!',
      hostBladerId: user.bladerId,
      hostHandle: user.handle,
      hostDisplayName: user.displayName,
      createdAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + durationMin * 60_000).toISOString(),
    };

    if (!this.store.sparringBeacons) this.store.sparringBeacons = [];
    this.store.sparringBeacons.unshift(beacon);
    this.persist();

    return { ok: true, beacon };
  }

  // ==========================================================================
  // --- 11. v4 BeyMatch Pro Ops (Round-Robin, Bulk Roster, Drop, Judges,
  //         Corrections, Live Timed Ranked Queue & Community Leaderboard) ---
  // ==========================================================================

  private syncRoundRobinStateAndDispatch(t: TournamentRecord): void {
    const rounds = t.roundRobinRounds ?? [];
    if (rounds.length === 0) return;

    const results = t.roundRobinResults ?? [];
    const resultIds = new Set(results.map((r) => r.matchId));
    const droppedSet = new Set(
      t.players.filter((p) => p.droppedAfterRound !== null).map((p) => p.playerId),
    );

    let firstIncompleteRound: number | null = null;
    for (const round of rounds) {
      const hasPendingActive = round.pairings.some(
        (p) =>
          !resultIds.has(p.matchId) &&
          !droppedSet.has(p.p1Id) &&
          !droppedSet.has(p.p2Id),
      );
      if (hasPendingActive) {
        firstIncompleteRound = round.round;
        break;
      }
    }

    const nowIso = new Date().toISOString();
    if (firstIncompleteRound === null) {
      t.currentSwissRound = rounds.length;
      t.status = 'COMPLETED';
      t.currentPhase = 'COMPLETED';
      if (t.pinId && this.store.globePins[t.pinId]) {
        this.store.globePins[t.pinId] = {
          ...this.store.globePins[t.pinId]!,
          status: 'COMPLETED',
        };
      }
    } else {
      t.currentSwissRound = firstIncompleteRound;
      if (t.status === 'COMPLETED') {
        t.status = 'SWISS';
        t.currentPhase = 'PHASE_1_SWISS';
        if (t.pinId && this.store.globePins[t.pinId]) {
          this.store.globePins[t.pinId] = {
            ...this.store.globePins[t.pinId]!,
            status: 'LIVE_PULSING',
            lastHeartbeatAtUtc: Date.now(),
          };
        }
      }
      const activeRound = rounds.find((r) => r.round === firstIncompleteRound);
      if (activeRound) {
        const pendingPairings = activeRound.pairings.filter(
          (p) =>
            !resultIds.has(p.matchId) &&
            !droppedSet.has(p.p1Id) &&
            !droppedSet.has(p.p2Id),
        );
        t.stadiums = dispatchNextMatches(
          t.stadiums,
          pendingPairings.map((p) => ({
            matchId: p.matchId,
            p1Id: p.p1Id,
            p2Id: p.p2Id,
            priority: 50 - p.tableNumber,
            readySinceIso: nowIso,
          })),
          nowIso,
        ).stadiums;
      }
    }
  }

  recordRoundRobinResult(
    tournamentId: string,
    body: {
      matchId: string;
      winnerId: string;
      p1Score: number;
      p2Score: number;
      judgeId?: string;
    },
    sessionUser: UserAccount,
  ): {
    ok: true;
    matchId: string;
    result: RoundRobinMatchResult;
    matchState: EnrichedMatchState;
    roundRobinStandings: EnrichedRoundRobinStandingRow[];
    roundAdvanceGuard: RoundAdvanceGuardResult;
    tournament: TournamentSummary;
    stadiums: TournamentRecord['stadiums'];
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    const rounds = t.roundRobinRounds ?? [];
    let foundRound: RoundRobinRound | null = null;
    let foundPairing: RoundRobinRound['pairings'][number] | null = null;
    for (const r of rounds) {
      const p = r.pairings.find((x) => x.matchId === body.matchId);
      if (p) {
        foundRound = r;
        foundPairing = p;
        break;
      }
    }
    if (!foundRound || !foundPairing) {
      throw new HttpServiceError(
        404,
        'ROUND_ROBIN_MATCH_NOT_FOUND',
        `Round-Robin match "${body.matchId}" not found in tournament "${tournamentId}".`,
      );
    }

    this.assertNoRefereeSelfMatchConflict(
      t,
      foundPairing.p1Id,
      foundPairing.p2Id,
      undefined,
      sessionUser,
    );
    const effectiveJudge = this.resolveAndAssertJudgePermission(
      t,
      sessionUser,
      body.judgeId,
      foundPairing.tableNumber,
    );
    const officiatedByBladerId =
      this.assertNoRefereeSelfMatchConflict(
        t,
        foundPairing.p1Id,
        foundPairing.p2Id,
        effectiveJudge.judgeId,
        sessionUser,
      ) ?? sessionUser.bladerId;

    this.validateMatchScoreOrThrow({
      tournament: t,
      phase: 'ROUND_ROBIN',
      p1Id: foundPairing.p1Id,
      p2Id: foundPairing.p2Id,
      winnerId: body.winnerId,
      p1Score: body.p1Score,
      p2Score: body.p2Score,
      fallbackTarget: foundPairing.targetScore ?? 4,
    });

    if (!t.roundRobinResults) t.roundRobinResults = [];
    const existingIdx = t.roundRobinResults.findIndex((r) => r.matchId === body.matchId);
    const isNewRecord = existingIdx === -1;

    const result: RoundRobinMatchResult = {
      matchId: body.matchId,
      round: foundRound.round,
      p1Id: foundPairing.p1Id,
      p2Id: foundPairing.p2Id,
      winnerId: body.winnerId,
      p1Points: body.p1Score,
      p2Points: body.p2Score,
    };

    if (existingIdx >= 0) {
      t.roundRobinResults[existingIdx] = result;
    } else {
      t.roundRobinResults.push(result);
    }

    // Ensure & update match ledger for telemetry/history
    let ledger = t.matchLedgers[body.matchId];
    if (!ledger) {
      const regMap = new Map(t.deckRegistrations.map((r) => [r.playerId, r]));
      const p1Reg = regMap.get(foundPairing.p1Id);
      const p2Reg = regMap.get(foundPairing.p2Id);
      ledger = {
        matchId: body.matchId,
        phase: 'ROUND_ROBIN',
        round: foundRound.round,
        roundLabel: `單循環 第 ${foundRound.round} 輪 · 桌號 #${foundPairing.tableNumber}`,
        tableNumber: foundPairing.tableNumber,
        config: {
          matchId: body.matchId,
          p1Id: foundPairing.p1Id,
          p2Id: foundPairing.p2Id,
          p1DeckSnapshotId: p1Reg?.phase1Snapshot?.snapshotId ?? `snap-${foundPairing.p1Id}`,
          p2DeckSnapshotId: p2Reg?.phase1Snapshot?.snapshotId ?? `snap-${foundPairing.p2Id}`,
          targetScore: foundPairing.targetScore,
        },
        events: [],
      };
      t.matchLedgers[body.matchId] = ledger;
    }

    const winnerSide: MatchSide = body.winnerId === foundPairing.p1Id ? 'P1' : 'P2';
    ledger.events = buildSyntheticBoutsForScore({
      config: ledger.config,
      p1Score: body.p1Score,
      p2Score: body.p2Score,
      winnerSide,
      actorId: effectiveJudge.judgeId,
      baseTimeMs: Date.now(),
    });
    if (officiatedByBladerId) {
      ledger.officiatedByBladerId = officiatedByBladerId;
    }

    if (isNewRecord) {
      this.applyGlickoMatchOutcome(foundPairing.p1Id, foundPairing.p2Id, body.winnerId);
    }
    this.releaseStadiumForMatch(t, body.matchId);
    this.syncRoundRobinStateAndDispatch(t);

    t.updatedAt = new Date().toISOString();
    this.persist();

    const roundRobinStandings = this.computeEnrichedRoundRobinStandings(t);
    const matchState = this.reduceEnrichedMatchState(t, ledger);
    const roundAdvanceGuard = this.computeRoundAdvanceGuard(t);
    const summary = this.buildTournamentSummary(t);

    this.realtime.broadcast(tournamentId, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId,
        latestEventSeq: this.processor.getLatestSeq(tournamentId),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
        matchId: body.matchId,
        matchState,
        stadiums: t.stadiums,
        currentSwissRound: t.currentSwissRound,
        roundRobinStandings,
      },
      serverTs: Date.now(),
    });

    return {
      ok: true,
      matchId: body.matchId,
      result,
      matchState,
      roundRobinStandings,
      roundAdvanceGuard,
      tournament: summary,
      stadiums: t.stadiums,
    };
  }

  undoRoundRobinResult(
    tournamentId: string,
    body: { matchId: string; judgeId?: string },
    sessionUser: UserAccount,
  ): {
    ok: true;
    undoneMatchId: string;
    roundRobinStandings: EnrichedRoundRobinStandingRow[];
    roundAdvanceGuard: RoundAdvanceGuardResult;
    tournament: TournamentSummary;
    stadiums: TournamentRecord['stadiums'];
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    const rounds = t.roundRobinRounds ?? [];
    let foundPairing: RoundRobinRound['pairings'][number] | null = null;
    for (const r of rounds) {
      const p = r.pairings.find((x) => x.matchId === body.matchId);
      if (p) {
        foundPairing = p;
        break;
      }
    }
    if (!foundPairing) {
      throw new HttpServiceError(
        404,
        'ROUND_ROBIN_MATCH_NOT_FOUND',
        `Round-Robin match "${body.matchId}" not found in tournament "${tournamentId}".`,
      );
    }

    this.assertNoRefereeSelfMatchConflict(
      t,
      foundPairing.p1Id,
      foundPairing.p2Id,
      undefined,
      sessionUser,
    );
    const effectiveJudge = this.resolveAndAssertJudgePermission(
      t,
      sessionUser,
      body.judgeId,
      foundPairing.tableNumber,
    );
    this.assertNoRefereeSelfMatchConflict(
      t,
      foundPairing.p1Id,
      foundPairing.p2Id,
      effectiveJudge.judgeId,
      sessionUser,
    );

    const results = t.roundRobinResults ?? [];
    const idx = results.findIndex((r) => r.matchId === body.matchId);
    if (idx === -1) {
      throw new HttpServiceError(
        404,
        'RESULT_NOT_FOUND',
        `Round-Robin match "${body.matchId}" has no recorded result to undo.`,
      );
    }

    results.splice(idx, 1);
    const ledger = t.matchLedgers[body.matchId];
    if (ledger) {
      ledger.events = [];
    }

    this.syncRoundRobinStateAndDispatch(t);
    t.updatedAt = new Date().toISOString();
    this.persist();

    const roundRobinStandings = this.computeEnrichedRoundRobinStandings(t);
    const roundAdvanceGuard = this.computeRoundAdvanceGuard(t);
    const summary = this.buildTournamentSummary(t);

    this.realtime.broadcast(tournamentId, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId,
        latestEventSeq: this.processor.getLatestSeq(tournamentId),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
        matchId: body.matchId,
        stadiums: t.stadiums,
        currentSwissRound: t.currentSwissRound,
        roundRobinStandings,
      },
      serverTs: Date.now(),
    });

    return {
      ok: true,
      undoneMatchId: body.matchId,
      roundRobinStandings,
      roundAdvanceGuard,
      tournament: summary,
      stadiums: t.stadiums,
    };
  }

  private parseBulkRosterLines(rawText: string): {
    validNames: string[];
    skippedInvalid: string[];
  } {
    const lines = rawText.split(/\r?\n/);
    const validNames: string[] = [];
    const skippedInvalid: string[] = [];
    const prefixRegex =
      /^(?:[（(]\s*\d{1,3}\s*[）)]\s*|\d{1,3}\s*[.\u3001)）:：-]\s*|#\d{1,3}[\s.\u3001:：-]*|No\.?\s*\d{1,3}[\s.\u3001:：-]*|[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳][\s.\u3001]*|[-•·*▪▸►]\s+|\d{1,3}\s+(?=\S))/i;

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      // Skip pure empty/whitespace separator lines silently, but catch lines containing invisible/control chars
      if (!trimmed && !/[\p{Cf}\p{Cc}]/u.test(rawLine)) {
        continue;
      }
      // Strip common WeChat/WhatsApp 接龍 list prefixes
      const stripped = trimmed.replace(prefixRegex, '').trim();
      const sanitized = sanitizeDisplayName(stripped, { minLength: 1, maxLength: 60 });
      if (!sanitized.ok) {
        skippedInvalid.push(rawLine);
        continue;
      }
      validNames.push(sanitized.value);
    }
    return { validNames, skippedInvalid };
  }

  private makeBulkHandle(name: string, usedHandles: Set<string>, seq: number): string {
    const ascii = name
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 14);
    const base = ascii.length >= 3 ? ascii : `blader_${seq}`;
    let candidate = base;
    let suffix = 2;
    while (usedHandles.has(candidate)) {
      candidate = `${base}_${suffix}`;
      suffix += 1;
    }
    usedHandles.add(candidate);
    return candidate;
  }

  bulkPasteRoster(
    tournamentId: string,
    body: { rawText: string; autoCheckIn?: boolean },
    user: UserAccount,
  ): {
    ok: true;
    addedPlayers: TournamentPlayer[];
    waitlistedPlayers: TournamentWaitlistEntry[];
    skippedDuplicates: string[];
    skippedInvalid: string[];
    tournament: TournamentSummary;
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    this.assertOrganizerOrHeadJudge(t, user);
    if (t.status !== 'REGISTRATION_OPEN' && t.status !== 'CHECK_IN') {
      throw new HttpServiceError(
        409,
        'ROSTER_LOCKED',
        `Cannot bulk paste roster after tournament has started (status: "${t.status}").`,
      );
    }

    const { validNames: parsedNames, skippedInvalid } = this.parseBulkRosterLines(body.rawText);
    const existingNames = new Set<string>();
    const usedHandles = new Set<string>();
    for (const p of t.players) {
      existingNames.add(p.name.trim().toLowerCase());
      usedHandles.add(p.handle.toLowerCase());
    }
    for (const w of t.waitlist) {
      existingNames.add(w.name.trim().toLowerCase());
      usedHandles.add(w.handle.toLowerCase());
    }

    const nowIso = new Date().toISOString();
    const addedPlayers: TournamentPlayer[] = [];
    const waitlistedPlayers: TournamentWaitlistEntry[] = [];
    const skippedDuplicates: string[] = [];
    const autoCheckIn = body.autoCheckIn === true;

    for (const name of parsedNames) {
      const norm = name.toLowerCase();
      if (existingNames.has(norm)) {
        skippedDuplicates.push(name);
        continue;
      }
      existingNames.add(norm);

      const handle = this.makeBulkHandle(name, usedHandles, t.players.length + t.waitlist.length + 1);

      if (t.players.length < t.seatCap) {
        const seatNumber = t.players.length + 1;
        const playerId = `${t.id}-p${String(seatNumber).padStart(2, '0')}`;
        const checkInTicketCode = `CHK-${t.joinCode.replace(/-/g, '').slice(0, 4)}-${crypto
          .randomBytes(2)
          .toString('hex')
          .toUpperCase()}`;
        const player: TournamentPlayer = {
          playerId,
          name,
          handle,
          initialSeed: seatNumber,
          droppedAfterRound: null,
          checkedIn: autoCheckIn,
          checkedInAt: autoCheckIn ? nowIso : null,
          checkInTicketCode,
          registeredAt: nowIso,
        };
        t.players.push(player);
        t.deckRegistrations.push(
          createDeckRegistration({
            registrationId: `reg-${playerId}`,
            tournamentId: t.id,
            playerId,
            visibilityPolicy: t.deckVisibility,
          }),
        );
        if (!this.store.glickoRatings[playerId]) {
          this.store.glickoRatings[playerId] = createDefaultGlicko2Rating(playerId);
        }
        if (t.entryStage === 'TIMED_RANKED_TO_TOPCUT') {
          if (!t.timedRankedQueue) t.timedRankedQueue = {};
          t.timedRankedQueue[playerId] = {
            status: 'IDLE',
            queuedAtMs: null,
            activeMatchId: null,
            activeTableNumber: null,
          };
        }
        addedPlayers.push(player);
      } else {
        const wlEntry: TournamentWaitlistEntry = {
          waitlistId: `wl_${crypto.randomBytes(6).toString('hex')}`,
          bladerId: `bulk_${crypto.randomBytes(6).toString('hex')}`,
          name,
          handle,
          position: t.waitlist.length + 1,
          joinedAt: nowIso,
        };
        t.waitlist.push(wlEntry);
        waitlistedPlayers.push(wlEntry);
      }
    }

    if (autoCheckIn && addedPlayers.length > 0 && t.status === 'REGISTRATION_OPEN') {
      t.status = 'CHECK_IN';
    }
    if (t.pinId && this.store.globePins[t.pinId]) {
      this.store.globePins[t.pinId] = {
        ...this.store.globePins[t.pinId]!,
        checkedInPlayers: t.players.length,
      };
    }

    t.updatedAt = nowIso;
    this.persist();

    this.realtime.broadcast(t.id, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId: t.id,
        latestEventSeq: this.processor.getLatestSeq(t.id),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
      },
      serverTs: Date.now(),
    });

    return {
      ok: true,
      addedPlayers,
      waitlistedPlayers,
      skippedDuplicates,
      skippedInvalid,
      tournament: this.buildTournamentSummary(t),
    };
  }

  drawFromWaitlist(
    tournamentId: string,
    body: { count: number },
    user: UserAccount,
  ): {
    ok: true;
    drawn: TournamentPlayer[];
    remainingWaitlistCount: number;
    tournament: TournamentSummary;
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    this.assertOrganizerOrHeadJudge(t, user);
    if (t.status !== 'REGISTRATION_OPEN' && t.status !== 'CHECK_IN') {
      throw new HttpServiceError(
        409,
        'ROSTER_LOCKED',
        `Cannot draw from waitlist after tournament has started (status: "${t.status}").`,
      );
    }

    if (t.waitlist.length === 0) {
      return {
        ok: true,
        drawn: [],
        remainingWaitlistCount: 0,
        tournament: this.buildTournamentSummary(t),
      };
    }

    // Fisher-Yates shuffle using crypto.randomInt
    const pool = [...t.waitlist];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = crypto.randomInt(0, i + 1);
      const tmp = pool[i]!;
      pool[i] = pool[j]!;
      pool[j] = tmp;
    }

    const drawCount = Math.min(body.count, pool.length);
    const winners = pool.slice(0, drawCount);
    const winnerIds = new Set(winners.map((w) => w.waitlistId));
    t.waitlist = t.waitlist.filter((w) => !winnerIds.has(w.waitlistId));
    t.waitlist.forEach((w, idx) => {
      w.position = idx + 1;
    });

    const nowIso = new Date().toISOString();
    const drawn: TournamentPlayer[] = [];

    for (const entry of winners) {
      const seatNum = t.players.length + 1;
      if (seatNum > t.seatCap) {
        t.seatCap = seatNum;
      }
      const playerId = `${t.id}-p${String(seatNum).padStart(2, '0')}`;
      const checkInTicketCode = `CHK-${t.joinCode.replace(/-/g, '').slice(0, 4)}-${crypto
        .randomBytes(2)
        .toString('hex')
        .toUpperCase()}`;
      const player: TournamentPlayer = {
        playerId,
        userId: entry.bladerId.startsWith('bld_') ? entry.bladerId : undefined,
        bladerId: entry.bladerId.startsWith('bld_') ? entry.bladerId : undefined,
        name: entry.name,
        handle: entry.handle,
        initialSeed: seatNum,
        droppedAfterRound: null,
        checkedIn: false,
        checkedInAt: null,
        checkInTicketCode,
        registeredAt: entry.joinedAt,
      };
      t.players.push(player);

      let reg = createDeckRegistration({
        registrationId: `reg-${playerId}`,
        tournamentId: t.id,
        playerId,
        visibilityPolicy: t.deckVisibility,
      });
      if (entry.deckSlots) {
        reg = submitDraftDeck(
          reg,
          [entry.deckSlots[0], entry.deckSlots[1], entry.deckSlots[2]],
          DEFAULT_PART_CATALOG,
        ).registration;
      }
      t.deckRegistrations.push(reg);

      if (!this.store.glickoRatings[playerId]) {
        this.store.glickoRatings[playerId] = createDefaultGlicko2Rating(playerId);
      }
      if (t.entryStage === 'TIMED_RANKED_TO_TOPCUT') {
        if (!t.timedRankedQueue) t.timedRankedQueue = {};
        t.timedRankedQueue[playerId] = {
          status: 'IDLE',
          queuedAtMs: null,
          activeMatchId: null,
          activeTableNumber: null,
        };
      }
      drawn.push(player);
    }

    if (t.pinId && this.store.globePins[t.pinId]) {
      this.store.globePins[t.pinId] = {
        ...this.store.globePins[t.pinId]!,
        checkedInPlayers: t.players.length,
        maxPlayers: Math.max(this.store.globePins[t.pinId]!.maxPlayers, t.seatCap),
      };
    }

    t.updatedAt = nowIso;
    this.persist();

    this.realtime.broadcast(t.id, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId: t.id,
        latestEventSeq: this.processor.getLatestSeq(t.id),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
      },
      serverTs: Date.now(),
    });

    return {
      ok: true,
      drawn,
      remainingWaitlistCount: t.waitlist.length,
      tournament: this.buildTournamentSummary(t),
    };
  }

  dropOrRestorePlayer(
    tournamentId: string,
    playerId: string,
    body: { reason?: string; undo?: boolean } = {},
    user?: UserAccount,
  ): TournamentDetailResponse & { ok: true; player: TournamentPlayer } {
    const t = this.getTournamentOrThrow(tournamentId);
    if (!user) {
      throw new HttpServiceError(401, 'AUTH_REQUIRED', 'Verified email login is required for this action.');
    }
    this.assertOrganizerOrHeadJudge(t, user);
    const player = t.players.find((p) => p.playerId === playerId);
    if (!player) {
      throw new HttpServiceError(
        404,
        'PLAYER_NOT_FOUND',
        `Player "${playerId}" not found in tournament "${tournamentId}".`,
      );
    }

    if (body.undo === true) {
      player.droppedAfterRound = null;
      player.dropReason = null;
      if (t.timedRankedQueue && t.timedRankedQueue[playerId]?.status === 'DROPPED') {
        t.timedRankedQueue[playerId] = {
          status: 'IDLE',
          queuedAtMs: null,
          activeMatchId: null,
          activeTableNumber: null,
        };
      }
    } else {
      const dropRound =
        t.status === 'REGISTRATION_OPEN' || t.status === 'CHECK_IN'
          ? 0
          : t.entryStage === 'TIMED_RANKED_TO_TOPCUT'
            ? (t.timedRankedMatches?.length ?? 0)
            : Math.max(0, t.currentSwissRound);
      player.droppedAfterRound = dropRound;
      player.dropReason = body.reason ? sanitizeDisplayText(body.reason, { maxLength: 240 }) || null : null;

      if (t.entryStage === 'TIMED_RANKED_TO_TOPCUT' || t.timedRankedQueue) {
        if (!t.timedRankedQueue) t.timedRankedQueue = {};
        t.timedRankedQueue[playerId] = {
          status: 'DROPPED',
          queuedAtMs: null,
          activeMatchId: null,
          activeTableNumber: null,
        };
      }

      // Release any stadium hosting an unplayed match involving the dropped player
      for (const st of t.stadiums) {
        if (st.currentMatchId && st.activePlayerIds.includes(playerId)) {
          const ledger = t.matchLedgers[st.currentMatchId];
          if (!ledger || ledger.events.length === 0) {
            this.releaseStadiumForMatch(t, st.currentMatchId);
          }
        }
      }
    }

    if (t.entryStage === 'ROUND_ROBIN' && t.roundRobinRounds && t.roundRobinRounds.length > 0) {
      this.syncRoundRobinStateAndDispatch(t);
    }

    t.updatedAt = new Date().toISOString();
    this.persist();

    const detail = this.getTournamentDetail(t.id, { internalPrivileged: true });
    this.realtime.broadcast(t.id, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId: t.id,
        latestEventSeq: this.processor.getLatestSeq(t.id),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
        stadiums: t.stadiums,
        swissStandings: detail.swissStandings,
        roundRobinStandings: detail.roundRobinStandings,
        timedRankedStandings: detail.timedRankedStandings,
      },
      serverTs: Date.now(),
    });

    return {
      ok: true,
      ...detail,
      player,
    };
  }

  inviteJudge(
    tournamentId: string,
    body: {
      displayName: string;
      assignedTables: JudgeAssignedTables;
      isAlsoPlayer?: boolean;
    },
    user: UserAccount,
  ): {
    ok: true;
    judge: JudgeAssignment;
    inviteCode: string;
    inviteUrl: string;
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    this.assertOrganizerOrHeadJudge(t, user);
    const cleanDisplayName = this.requireSanitizedDisplayName(
      body.displayName,
      { minLength: 1, maxLength: 80 },
      'displayName',
    );
    if (!t.judges || t.judges.length === 0) {
      t.judges = buildDefaultJudges(t.createdAt, t.organizerBladerId ?? null);
    }

    const alphabet = '23456789ABCDEFGHJKMNPQRSTVWXYZ';
    const existingCodes = new Set(t.judges.map((j) => j.inviteCode?.toUpperCase()).filter(Boolean));
    let inviteCode = '';
    for (let attempt = 0; attempt < 20; attempt++) {
      let suffix = '';
      for (let i = 0; i < 4; i++) {
        suffix += alphabet[crypto.randomInt(0, alphabet.length)]!;
      }
      const candidate = `JDG-${suffix}`;
      if (!existingCodes.has(candidate)) {
        inviteCode = candidate;
        break;
      }
    }
    if (!inviteCode) {
      inviteCode = `JDG-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    }

    const assignedTables: JudgeAssignedTables =
      body.assignedTables === 'ALL'
        ? 'ALL'
        : [...new Set(body.assignedTables)].sort((a, b) => a - b);

    const judge: JudgeAssignment = {
      judgeId: `judge-${crypto.randomBytes(4).toString('hex')}`,
      displayName: cleanDisplayName,
      role: 'ASSISTANT_JUDGE',
      assignedTables,
      inviteCode,
      joinedAt: new Date().toISOString(),
      isAlsoPlayer: body.isAlsoPlayer,
    };

    t.judges.push(judge);
    t.updatedAt = new Date().toISOString();
    this.persist();

    this.realtime.broadcast(t.id, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId: t.id,
        latestEventSeq: this.processor.getLatestSeq(t.id),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
      },
      serverTs: Date.now(),
    });

    return {
      ok: true,
      judge,
      inviteCode,
      inviteUrl: `/tournaments/${t.id}?judgeInvite=${inviteCode}`,
    };
  }

  joinJudge(
    tournamentId: string,
    body: { inviteCode: string; displayName?: string; bladerId?: string },
    sessionUser: UserAccount,
  ): {
    ok: true;
    judge: JudgeAssignment;
    tournamentId: string;
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    const judges = t.judges ?? [];
    const targetCode = body.inviteCode.trim().toUpperCase();
    const judge = judges.find((j) => j.inviteCode?.toUpperCase() === targetCode);
    if (!judge) {
      throw new HttpServiceError(
        404,
        'INVALID_JUDGE_INVITE',
        `Judge invite code "${body.inviteCode}" was not found for tournament "${tournamentId}".`,
      );
    }

    const isOrgOrHead = this.isTournamentOrganizerOrHeadJudge(t, sessionUser);
    if (judge.bladerId && judge.bladerId !== sessionUser.bladerId && !isOrgOrHead) {
      throw new HttpServiceError(
        409,
        'JUDGE_INVITE_ALREADY_CLAIMED',
        'This judge invite code has already been claimed by another account.',
      );
    }

    if (body.displayName !== undefined) {
      judge.displayName = this.requireSanitizedDisplayName(
        body.displayName,
        { minLength: 1, maxLength: 80 },
        'displayName',
      );
    }
    judge.bladerId = sessionUser.bladerId;
    judge.joinedAt = new Date().toISOString();
    t.updatedAt = judge.joinedAt;
    this.persist();

    return {
      ok: true,
      judge,
      tournamentId: t.id,
    };
  }

  updateJudgeTables(
    tournamentId: string,
    judgeId: string,
    body: { assignedTables: JudgeAssignedTables },
    user: UserAccount,
  ): {
    ok: true;
    judge: JudgeAssignment;
    judges: JudgeAssignment[];
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    this.assertOrganizerOrHeadJudge(t, user);
    if (!t.judges || t.judges.length === 0) {
      t.judges = buildDefaultJudges(t.createdAt, t.organizerBladerId ?? null);
    }
    const judge = t.judges.find((j) => j.judgeId === judgeId);
    if (!judge) {
      throw new HttpServiceError(
        404,
        'JUDGE_NOT_FOUND',
        `Judge "${judgeId}" not found in tournament "${tournamentId}".`,
      );
    }

    judge.assignedTables =
      body.assignedTables === 'ALL'
        ? 'ALL'
        : [...new Set(body.assignedTables)].sort((a, b) => a - b);
    t.updatedAt = new Date().toISOString();
    this.persist();

    this.realtime.broadcast(t.id, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId: t.id,
        latestEventSeq: this.processor.getLatestSeq(t.id),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
      },
      serverTs: Date.now(),
    });

    return { ok: true, judge, judges: t.judges };
  }

  removeJudge(
    tournamentId: string,
    judgeId: string,
    user: UserAccount,
  ): {
    ok: true;
    removedJudgeId: string;
    judges: JudgeAssignment[];
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    this.assertOrganizerOrHeadJudge(t, user);
    if (!t.judges || t.judges.length === 0) {
      t.judges = buildDefaultJudges(t.createdAt, t.organizerBladerId ?? null);
    }
    const idx = t.judges.findIndex((j) => j.judgeId === judgeId);
    if (idx === -1) {
      throw new HttpServiceError(
        404,
        'JUDGE_NOT_FOUND',
        `Judge "${judgeId}" not found in tournament "${tournamentId}".`,
      );
    }
    if (t.judges[idx]!.role === 'HEAD_JUDGE') {
      throw new HttpServiceError(
        403,
        'CANNOT_REMOVE_HEAD_JUDGE',
        'Cannot remove the HEAD_JUDGE from a tournament.',
      );
    }

    t.judges.splice(idx, 1);
    t.updatedAt = new Date().toISOString();
    this.persist();

    this.realtime.broadcast(t.id, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId: t.id,
        latestEventSeq: this.processor.getLatestSeq(t.id),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
      },
      serverTs: Date.now(),
    });

    return { ok: true, removedJudgeId: judgeId, judges: t.judges };
  }

  undoSwissResult(
    tournamentId: string,
    body: { matchId: string; judgeId?: string },
    sessionUser: UserAccount,
  ): {
    ok: true;
    undoneMatchId: string;
    currentSwissRound: number;
    swissStandings: EnrichedSwissStandingRow[];
    roundAdvanceGuard: RoundAdvanceGuardResult;
    stadiums: TournamentRecord['stadiums'];
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    const ledger = t.matchLedgers[body.matchId];
    if (!ledger || ledger.phase !== 'SWISS') {
      throw new HttpServiceError(
        404,
        'SWISS_MATCH_NOT_FOUND',
        `Swiss match "${body.matchId}" not found in tournament "${tournamentId}".`,
      );
    }

    const roundRec = t.swissRoundRecords.find((r) =>
      r.pairings.some((p) => p.matchId === body.matchId),
    );
    if (!roundRec) {
      throw new HttpServiceError(
        404,
        'SWISS_MATCH_NOT_FOUND',
        `Swiss match "${body.matchId}" is not assigned to any round.`,
      );
    }

    if (roundRec.round !== t.currentSwissRound) {
      throw new HttpServiceError(
        409,
        'CANNOT_UNDO_PAST_ROUND',
        `Cannot undo match "${body.matchId}" from Round ${roundRec.round} while tournament is on Round ${t.currentSwissRound}; submit a score correction request instead.`,
      );
    }

    this.assertNoRefereeSelfMatchConflict(
      t,
      ledger.config.p1Id,
      ledger.config.p2Id,
      undefined,
      sessionUser,
    );
    const effectiveJudge = this.resolveAndAssertJudgePermission(
      t,
      sessionUser,
      body.judgeId,
      this.resolveLedgerTableNumber(t, ledger),
    );
    this.assertNoRefereeSelfMatchConflict(
      t,
      ledger.config.p1Id,
      ledger.config.p2Id,
      effectiveJudge.judgeId,
      sessionUser,
    );

    const resIdx = roundRec.results.findIndex((r) => r.matchId === body.matchId);
    if (resIdx === -1) {
      throw new HttpServiceError(
        404,
        'RESULT_NOT_FOUND',
        `Swiss match "${body.matchId}" has no recorded result to undo.`,
      );
    }

    roundRec.results.splice(resIdx, 1);
    roundRec.status = 'IN_PROGRESS';
    ledger.events = [];

    const pairing = roundRec.pairings.find((p) => p.matchId === body.matchId);
    if (pairing && !pairing.isBye && pairing.p2Id) {
      const nowIso = new Date().toISOString();
      t.stadiums = dispatchNextMatches(
        t.stadiums,
        [
          {
            matchId: pairing.matchId,
            p1Id: pairing.p1Id,
            p2Id: pairing.p2Id,
            priority: 50 - pairing.tableNumber,
            readySinceIso: nowIso,
          },
        ],
        nowIso,
      ).stadiums;
    }

    t.updatedAt = new Date().toISOString();
    this.persist();

    const swissStandings = this.computeEnrichedStandings(t);
    const roundAdvanceGuard = this.computeRoundAdvanceGuard(t);

    this.realtime.broadcast(tournamentId, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId,
        latestEventSeq: this.processor.getLatestSeq(tournamentId),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
        matchId: body.matchId,
        stadiums: t.stadiums,
        currentSwissRound: t.currentSwissRound,
        swissStandings,
      },
      serverTs: Date.now(),
    });

    return {
      ok: true,
      undoneMatchId: body.matchId,
      currentSwissRound: t.currentSwissRound,
      swissStandings,
      roundAdvanceGuard,
      stadiums: t.stadiums,
    };
  }

  private resolveMatchForCorrection(
    t: TournamentRecord,
    matchId: string,
  ): {
    kind: 'SWISS' | 'ROUND_ROBIN' | 'TIMED_RANKED' | 'TOPCUT';
    p1Id: string;
    p2Id: string;
    previousScoreP1: number;
    previousScoreP2: number;
    tableNumber: number;
    roundLabel: string;
  } {
    // 1. Swiss
    for (const r of t.swissRoundRecords) {
      const pairing = r.pairings.find((p) => p.matchId === matchId);
      if (pairing && pairing.p2Id) {
        const existing = r.results.find((res) => res.matchId === matchId);
        return {
          kind: 'SWISS',
          p1Id: pairing.p1Id,
          p2Id: pairing.p2Id,
          previousScoreP1: existing?.p1Points ?? 0,
          previousScoreP2: existing?.p2Points ?? 0,
          tableNumber: pairing.tableNumber,
          roundLabel: `瑞士輪 第 ${r.round} 輪 · 桌號 #${pairing.tableNumber}`,
        };
      }
    }

    // 2. Round-Robin
    for (const r of t.roundRobinRounds ?? []) {
      const pairing = r.pairings.find((p) => p.matchId === matchId);
      if (pairing) {
        const existing = (t.roundRobinResults ?? []).find((res) => res.matchId === matchId);
        return {
          kind: 'ROUND_ROBIN',
          p1Id: pairing.p1Id,
          p2Id: pairing.p2Id,
          previousScoreP1: existing?.p1Points ?? 0,
          previousScoreP2: existing?.p2Points ?? 0,
          tableNumber: pairing.tableNumber,
          roundLabel: `單循環 第 ${r.round} 輪 · 桌號 #${pairing.tableNumber}`,
        };
      }
    }

    // 3. Timed Ranked
    const rankedMatch = (t.timedRankedMatches ?? []).find((m) => m.matchId === matchId);
    if (rankedMatch) {
      const ledger = t.matchLedgers[matchId];
      return {
        kind: 'TIMED_RANKED',
        p1Id: rankedMatch.p1Id,
        p2Id: rankedMatch.p2Id,
        previousScoreP1: rankedMatch.p1Points,
        previousScoreP2: rankedMatch.p2Points,
        tableNumber: ledger?.tableNumber ?? 1,
        roundLabel: ledger?.roundLabel ?? `排位賽 #${rankedMatch.sequence}`,
      };
    }

    // 4. Top Cut Bracket
    const node = t.topCutBracket?.matches[matchId];
    if (node && node.p1Id && node.p2Id) {
      const ledger = t.matchLedgers[matchId];
      const reduced = ledger ? reduceMatchEvents(ledger.config, ledger.events) : null;
      return {
        kind: 'TOPCUT',
        p1Id: node.p1Id,
        p2Id: node.p2Id,
        previousScoreP1: reduced?.p1Score ?? 0,
        previousScoreP2: reduced?.p2Score ?? 0,
        tableNumber: ledger?.tableNumber ?? 1,
        roundLabel: node.roundLabel,
      };
    }

    throw new HttpServiceError(
      404,
      'MATCH_NOT_FOUND',
      `Match "${matchId}" not found in tournament "${t.id}".`,
    );
  }

  createScoreCorrectionRequest(
    tournamentId: string,
    body: {
      matchId: string;
      tableNumber?: number;
      roundLabel?: string;
      requestedByJudgeId?: string;
      requestedByName?: string;
      proposedScoreP1: number;
      proposedScoreP2: number;
      proposedWinnerId: string;
      reason: string;
    },
    sessionUser: UserAccount,
  ): {
    ok: true;
    request: ScoreCorrectionRequest;
    correctionRequests: ScoreCorrectionRequest[];
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    const resolved = this.resolveMatchForCorrection(t, body.matchId);

    this.assertNoRefereeSelfMatchConflict(
      t,
      resolved.p1Id,
      resolved.p2Id,
      undefined,
      sessionUser,
    );
    const effectiveJudge = this.resolveAndAssertJudgePermission(
      t,
      sessionUser,
      body.requestedByJudgeId,
      body.tableNumber ?? resolved.tableNumber,
    );
    this.assertNoRefereeSelfMatchConflict(
      t,
      resolved.p1Id,
      resolved.p2Id,
      effectiveJudge.judgeId,
      sessionUser,
    );

    this.validateMatchScoreOrThrow({
      tournament: t,
      phase: resolved.kind,
      p1Id: resolved.p1Id,
      p2Id: resolved.p2Id,
      winnerId: body.proposedWinnerId,
      p1Score: body.proposedScoreP1,
      p2Score: body.proposedScoreP2,
      fallbackTarget: 4,
    });

    const cleanReason = this.requireSanitizedText(
      body.reason,
      { maxLength: 500, allowNewlines: true },
      'reason',
    );
    const existingLedger = t.matchLedgers[body.matchId];
    const lastActorId =
      existingLedger && existingLedger.events.length > 0
        ? existingLedger.events[existingLedger.events.length - 1]!.actorId
        : undefined;
    const originalScorerBladerId =
      existingLedger?.officiatedByBladerId ??
      this.resolveActingJudgeBladerId(t, lastActorId) ??
      null;
    const nowIso = new Date().toISOString();

    const request: ScoreCorrectionRequest = {
      requestId: `corr-${crypto.randomBytes(4).toString('hex')}`,
      tournamentId: t.id,
      matchId: body.matchId,
      tableNumber: body.tableNumber ?? resolved.tableNumber,
      roundLabel: body.roundLabel ? sanitizeDisplayText(body.roundLabel, { maxLength: 120 }) || resolved.roundLabel : resolved.roundLabel,
      requestedByJudgeId: effectiveJudge.judgeId,
      requestedByName:
        (body.requestedByName ? sanitizeDisplayText(body.requestedByName, { maxLength: 80 }) : '') ||
        effectiveJudge.displayName ||
        sessionUser.displayName,
      previousScoreP1: resolved.previousScoreP1,
      previousScoreP2: resolved.previousScoreP2,
      proposedScoreP1: body.proposedScoreP1,
      proposedScoreP2: body.proposedScoreP2,
      proposedWinnerId: body.proposedWinnerId,
      reason: cleanReason,
      status: 'PENDING',
      createdAt: nowIso,
      reviewedByJudgeId: null,
      reviewedAt: null,
      reviewNote: null,
      originalScorerBladerId,
    };

    if (!t.correctionRequests) t.correctionRequests = [];
    t.correctionRequests.unshift(request);
    t.updatedAt = nowIso;
    this.persist();

    this.realtime.broadcast(t.id, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId: t.id,
        latestEventSeq: this.processor.getLatestSeq(t.id),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
      },
      serverTs: Date.now(),
    });

    return {
      ok: true,
      request,
      correctionRequests: t.correctionRequests,
    };
  }

  reviewScoreCorrectionRequest(
    tournamentId: string,
    requestId: string,
    body: {
      action: 'APPROVE' | 'REJECT';
      reviewedByJudgeId?: string;
      reviewNote?: string;
    },
    user: UserAccount,
  ): {
    ok: true;
    request: ScoreCorrectionRequest;
    correctionRequests: ScoreCorrectionRequest[];
    swissStandings: EnrichedSwissStandingRow[];
    roundRobinStandings: EnrichedRoundRobinStandingRow[];
    timedRankedStandings: EnrichedTimedRankedStandingRow[];
    matchState: EnrichedMatchState | null;
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    this.assertOrganizerOrHeadJudge(
      t,
      user,
      'HEAD_JUDGE_REQUIRED',
      'Only the Head Judge can approve or reject score correction requests.',
    );
    const requests = t.correctionRequests ?? [];
    const req = requests.find((r) => r.requestId === requestId);
    if (!req) {
      throw new HttpServiceError(
        404,
        'CORRECTION_NOT_FOUND',
        `Score correction request "${requestId}" not found in tournament "${tournamentId}".`,
      );
    }
    if (req.status !== 'PENDING') {
      throw new HttpServiceError(
        409,
        'CORRECTION_ALREADY_REVIEWED',
        `Score correction request "${requestId}" was already ${req.status}.`,
      );
    }

    const reviewerId = body.reviewedByJudgeId?.trim() || 'judge-head';
    const judges =
      t.judges && t.judges.length > 0
        ? t.judges
        : buildDefaultJudges(t.createdAt, t.organizerBladerId ?? null);
    const reviewer = judges.find((j) => j.judgeId === reviewerId);
    if (reviewer && reviewer.role !== 'HEAD_JUDGE') {
      throw new HttpServiceError(
        403,
        'HEAD_JUDGE_REQUIRED',
        'Only the Head Judge can approve or reject score correction requests.',
      );
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    req.reviewedByJudgeId = reviewerId;
    req.reviewedAt = nowIso;
    req.reviewNote = body.reviewNote ? sanitizeDisplayText(body.reviewNote, { maxLength: 500 }) || null : null;

    let matchState: EnrichedMatchState | null = null;

    if (body.action === 'REJECT') {
      req.status = 'REJECTED';
    } else {
      req.status = 'APPROVED';
      const resolved = this.resolveMatchForCorrection(t, req.matchId);
      const winnerSide: MatchSide = req.proposedWinnerId === resolved.p1Id ? 'P1' : 'P2';
      const loserId = req.proposedWinnerId === resolved.p1Id ? resolved.p2Id : resolved.p1Id;

      if (resolved.kind === 'SWISS') {
        for (const r of t.swissRoundRecords) {
          const pairing = r.pairings.find((p) => p.matchId === req.matchId);
          if (!pairing) continue;
          const resObj: SwissMatchResult = {
            matchId: req.matchId,
            round: r.round,
            p1Id: pairing.p1Id,
            p2Id: pairing.p2Id,
            winnerId: req.proposedWinnerId,
            p1Points: req.proposedScoreP1,
            p2Points: req.proposedScoreP2,
            isBye: false,
          };
          const idx = r.results.findIndex((x) => x.matchId === req.matchId);
          if (idx >= 0) r.results[idx] = resObj;
          else r.results.push(resObj);
        }
      } else if (resolved.kind === 'ROUND_ROBIN') {
        if (!t.roundRobinResults) t.roundRobinResults = [];
        const existingIdx = t.roundRobinResults.findIndex((r) => r.matchId === req.matchId);
        const rrRound =
          t.roundRobinRounds?.find((r) => r.pairings.some((p) => p.matchId === req.matchId))
            ?.round ?? 1;
        const rrObj: RoundRobinMatchResult = {
          matchId: req.matchId,
          round: rrRound,
          p1Id: resolved.p1Id,
          p2Id: resolved.p2Id,
          winnerId: req.proposedWinnerId,
          p1Points: req.proposedScoreP1,
          p2Points: req.proposedScoreP2,
        };
        if (existingIdx >= 0) t.roundRobinResults[existingIdx] = rrObj;
        else t.roundRobinResults.push(rrObj);
        this.syncRoundRobinStateAndDispatch(t);
      } else if (resolved.kind === 'TIMED_RANKED') {
        const rankedMatch = (t.timedRankedMatches ?? []).find((m) => m.matchId === req.matchId);
        if (rankedMatch) {
          rankedMatch.winnerId = req.proposedWinnerId;
          rankedMatch.p1Points = req.proposedScoreP1;
          rankedMatch.p2Points = req.proposedScoreP2;
        }
      } else if (resolved.kind === 'TOPCUT' && t.topCutBracket) {
        const node = t.topCutBracket.matches[req.matchId];
        if (node) {
          const previousWinnerId = node.winnerId;
          if (node.status !== 'COMPLETED') {
            t.topCutBracket = advanceBracketMatch(
              t.topCutBracket,
              req.matchId,
              req.proposedWinnerId,
            );
            this.ensureReadyTopCutLedgersAndDispatch(t);
          } else if (previousWinnerId && previousWinnerId !== req.proposedWinnerId) {
            // Safely flip winner on completed bracket node & propagate into uncompleted downstream nodes
            const updatedMatches = { ...t.topCutBracket.matches };
            updatedMatches[req.matchId] = {
              ...node,
              winnerId: req.proposedWinnerId,
              loserId,
            };
            if (node.winnerNextMatchId && node.winnerNextSlot) {
              const nextW = updatedMatches[node.winnerNextMatchId];
              if (nextW && nextW.status !== 'COMPLETED') {
                updatedMatches[node.winnerNextMatchId] = {
                  ...nextW,
                  [node.winnerNextSlot === 'p1' ? 'p1Id' : 'p2Id']: req.proposedWinnerId,
                };
              }
            }
            if (node.loserNextMatchId && node.loserNextSlot) {
              const nextL = updatedMatches[node.loserNextMatchId];
              if (nextL && nextL.status !== 'COMPLETED') {
                updatedMatches[node.loserNextMatchId] = {
                  ...nextL,
                  [node.loserNextSlot === 'p1' ? 'p1Id' : 'p2Id']: loserId,
                };
              }
            }
            const nextBracket = { ...t.topCutBracket, matches: updatedMatches };
            if (req.matchId === 'GF' || req.matchId === 'GF_RESET' || req.matchId === 'GF1') {
              if (nextBracket.completed) {
                nextBracket.championId = req.proposedWinnerId;
                nextBracket.runnerUpId = loserId;
              }
            } else if (req.matchId === 'THIRD_PLACE') {
              nextBracket.thirdPlaceId = req.proposedWinnerId;
              nextBracket.fourthPlaceId = loserId;
            }
            t.topCutBracket = nextBracket;
          }
        }
      }

      // Rebuild match ledger events to reflect the approved score cleanly while preserving originalScorerBladerId
      const ledger = t.matchLedgers[req.matchId];
      if (ledger) {
        if (!req.originalScorerBladerId) {
          const prevActor =
            ledger.events.length > 0 ? ledger.events[ledger.events.length - 1]!.actorId : undefined;
          req.originalScorerBladerId =
            ledger.officiatedByBladerId ?? this.resolveActingJudgeBladerId(t, prevActor) ?? null;
        }
        ledger.events = buildSyntheticBoutsForScore({
          config: ledger.config,
          p1Score: req.proposedScoreP1,
          p2Score: req.proposedScoreP2,
          winnerSide,
          actorId: reviewerId,
          baseTimeMs: nowMs,
        });
        matchState = this.reduceEnrichedMatchState(t, ledger);
      }
    }

    t.updatedAt = nowIso;
    this.persist();

    const swissStandings = this.computeEnrichedStandings(t);
    const roundRobinStandings = this.computeEnrichedRoundRobinStandings(t);
    const timedRankedStandings = this.computeTimedRankedView(t).standings;

    this.realtime.broadcast(t.id, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId: t.id,
        latestEventSeq: this.processor.getLatestSeq(t.id),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
        matchId: req.matchId,
        matchState: matchState ?? undefined,
        bracketUpdated: Boolean(t.topCutBracket),
        topCutBracket: t.topCutBracket,
        swissStandings,
        roundRobinStandings,
        timedRankedStandings,
      },
      serverTs: Date.now(),
    });

    return {
      ok: true,
      request: req,
      correctionRequests: requests,
      swissStandings,
      roundRobinStandings,
      timedRankedStandings,
      matchState,
    };
  }

  private ensureTimedRankedQueueMap(t: TournamentRecord): Record<string, TimedRankedQueueEntry> {
    if (!t.timedRankedQueue) t.timedRankedQueue = {};
    for (const p of t.players) {
      if (!t.timedRankedQueue[p.playerId]) {
        t.timedRankedQueue[p.playerId] = {
          status: p.droppedAfterRound !== null ? 'DROPPED' : 'IDLE',
          queuedAtMs: null,
          activeMatchId: null,
          activeTableNumber: null,
        };
      }
    }
    if (!t.timedRankedActiveMatches) t.timedRankedActiveMatches = [];
    return t.timedRankedQueue;
  }

  updateTimedRankedQueueStatus(
    tournamentId: string,
    body: { playerId: string; status: 'QUEUED' | 'RESTING' | 'IDLE' },
    user: UserAccount,
  ): {
    ok: true;
    playerId: string;
    queueEntry: TimedRankedQueueEntry;
    timedRankedQueue: Record<string, TimedRankedQueueEntry>;
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    this.assertSelfPlayerOrOrganizer(t, body.playerId, user);
    const player = t.players.find((p) => p.playerId === body.playerId);
    if (!player) {
      throw new HttpServiceError(
        404,
        'PLAYER_NOT_FOUND',
        `Player "${body.playerId}" not found in tournament "${tournamentId}".`,
      );
    }

    const queueMap = this.ensureTimedRankedQueueMap(t);
    const current = queueMap[body.playerId]!;

    if (player.droppedAfterRound !== null || current.status === 'DROPPED') {
      throw new HttpServiceError(
        409,
        'PLAYER_DROPPED',
        `Player "${player.name}" has dropped from the tournament and cannot enter the queue.`,
      );
    }
    if (current.status === 'IN_MATCH') {
      throw new HttpServiceError(
        409,
        'PLAYER_IN_MATCH',
        `Player "${player.name}" is currently playing match "${current.activeMatchId ?? ''}"; record the match result first.`,
      );
    }

    const updated: TimedRankedQueueEntry = {
      status: body.status,
      queuedAtMs:
        body.status === 'QUEUED'
          ? (current.status === 'QUEUED' && current.queuedAtMs !== null
              ? current.queuedAtMs
              : Date.now())
          : null,
      activeMatchId: null,
      activeTableNumber: null,
    };
    queueMap[body.playerId] = updated;
    t.updatedAt = new Date().toISOString();
    this.persist();

    this.realtime.broadcast(t.id, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId: t.id,
        latestEventSeq: this.processor.getLatestSeq(t.id),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
      },
      serverTs: Date.now(),
    });

    return {
      ok: true,
      playerId: body.playerId,
      queueEntry: updated,
      timedRankedQueue: queueMap,
    };
  }

  matchmakeTimedRanked(
    tournamentId: string,
    body: { allowRematches?: boolean; maxMatchesPerPlayer?: number } = {},
    user?: UserAccount,
  ): {
    ok: true;
    assignments: Array<TimedRankedAssignment & { matchId: string }>;
    waitingPlayerIds: string[];
    detail: TournamentDetailResponse;
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    if (!user) {
      throw new HttpServiceError(401, 'AUTH_REQUIRED', 'Verified email login is required for this action.');
    }
    this.assertOrganizerOrHeadJudge(t, user);
    const queueMap = this.ensureTimedRankedQueueMap(t);
    const activeMatches = t.timedRankedActiveMatches!;
    const completedMatches = t.timedRankedMatches ?? [];

    const occupiedTables = new Set(activeMatches.map((m) => m.tableNumber));
    const freeTables: number[] = [];
    for (let table = 1; table <= t.stadiumCount; table++) {
      if (!occupiedTables.has(table)) {
        freeTables.push(table);
      }
    }

    const { standings } = this.computeTimedRankedView(t);
    const standingByPlayer = new Map(standings.map((s) => [s.playerId, s]));
    const opponentsByPlayer = new Map<string, string[]>();
    for (const m of completedMatches) {
      if (!opponentsByPlayer.has(m.p1Id)) opponentsByPlayer.set(m.p1Id, []);
      if (!opponentsByPlayer.has(m.p2Id)) opponentsByPlayer.set(m.p2Id, []);
      opponentsByPlayer.get(m.p1Id)!.push(m.p2Id);
      opponentsByPlayer.get(m.p2Id)!.push(m.p1Id);
    }

    const defaultRating =
      t.timedRankedConfig?.initialRating ?? DEFAULT_TIMED_RANKED_OPTIONS.initialRating;
    const queuePlayers: TimedRankedQueuePlayer[] = t.players.map((p) => {
      const qEntry = queueMap[p.playerId]!;
      const st = standingByPlayer.get(p.playerId);
      const effectiveStatus: TimedRankedQueueStatus =
        p.droppedAfterRound !== null ? 'DROPPED' : qEntry.status;
      return {
        playerId: p.playerId,
        status: effectiveStatus,
        queuedAtMs: qEntry.queuedAtMs,
        matchesPlayed: st?.matchesPlayed ?? 0,
        rating: st?.rating ?? defaultRating,
        opponentIds: opponentsByPlayer.get(p.playerId) ?? [],
      };
    });

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const matchResult = findNextTimedRankedAssignments(queuePlayers, freeTables, {
      allowRematches: body.allowRematches ?? false,
      maxMatchesPerPlayer: body.maxMatchesPerPlayer,
      nowMs,
    });

    let nextSeq = completedMatches.reduce((max, m) => Math.max(max, m.sequence), 0);
    const usedMatchIds = new Set([
      ...completedMatches.map((m) => m.matchId),
      ...activeMatches.map((m) => m.matchId),
      ...Object.keys(t.matchLedgers),
    ]);
    const regMap = new Map(t.deckRegistrations.map((r) => [r.playerId, r]));

    const assignments: Array<TimedRankedAssignment & { matchId: string }> = [];

    for (const a of matchResult.assignments) {
      nextSeq += 1;
      let matchId = `${t.id}-TR-${String(nextSeq).padStart(2, '0')}`;
      while (usedMatchIds.has(matchId)) {
        nextSeq += 1;
        matchId = `${t.id}-TR-${String(nextSeq).padStart(2, '0')}`;
      }
      usedMatchIds.add(matchId);

      activeMatches.push({
        matchId,
        tableNumber: a.tableNumber,
        p1Id: a.p1Id,
        p2Id: a.p2Id,
        startedAt: nowIso,
      });

      queueMap[a.p1Id] = {
        status: 'IN_MATCH',
        queuedAtMs: null,
        activeMatchId: matchId,
        activeTableNumber: a.tableNumber,
      };
      queueMap[a.p2Id] = {
        status: 'IN_MATCH',
        queuedAtMs: null,
        activeMatchId: matchId,
        activeTableNumber: a.tableNumber,
      };

      const p1Reg = regMap.get(a.p1Id);
      const p2Reg = regMap.get(a.p2Id);
      t.matchLedgers[matchId] = {
        matchId,
        phase: 'TIMED_RANKED',
        round: nextSeq,
        roundLabel: `排位賽 #${nextSeq} · 桌號 #${a.tableNumber}`,
        tableNumber: a.tableNumber,
        config: {
          matchId,
          p1Id: a.p1Id,
          p2Id: a.p2Id,
          p1DeckSnapshotId: p1Reg?.phase1Snapshot?.snapshotId ?? `snap-${a.p1Id}`,
          p2DeckSnapshotId: p2Reg?.phase1Snapshot?.snapshotId ?? `snap-${a.p2Id}`,
          targetScore: 4,
        },
        events: [],
      };

      const stIdx = a.tableNumber - 1;
      if (stIdx >= 0 && stIdx < t.stadiums.length) {
        const st = t.stadiums[stIdx]!;
        t.stadiums[stIdx] = {
          ...st,
          status: 'IN_PROGRESS',
          currentMatchId: matchId,
          activePlayerIds: [a.p1Id, a.p2Id],
          assignedAt: nowIso,
          disputeReason: null,
        };
      }

      assignments.push({ ...a, matchId });
    }

    t.updatedAt = nowIso;
    this.persist();

    const detail = this.getTournamentDetail(t.id, { internalPrivileged: true });
    this.realtime.broadcast(t.id, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId: t.id,
        latestEventSeq: this.processor.getLatestSeq(t.id),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
        stadiums: t.stadiums,
        timedRankedStandings: detail.timedRankedStandings,
      },
      serverTs: Date.now(),
    });

    return {
      ok: true,
      assignments,
      waitingPlayerIds: matchResult.waitingPlayerIds,
      detail,
    };
  }

  recordTimedRankedMatch(
    tournamentId: string,
    body: {
      matchId: string;
      winnerId: string;
      p1Score: number;
      p2Score: number;
      judgeId?: string;
    },
    sessionUser: UserAccount,
  ): {
    ok: true;
    matchId: string;
    timedRankedStandings: EnrichedTimedRankedStandingRow[];
    timedRankedQueue: Record<string, TimedRankedQueueEntry>;
    timedRankedActiveMatches: TimedRankedActiveMatch[];
    matchState: EnrichedMatchState;
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    const queueMap = this.ensureTimedRankedQueueMap(t);
    const activeMatches = t.timedRankedActiveMatches!;
    const activeIdx = activeMatches.findIndex((m) => m.matchId === body.matchId);
    if (activeIdx === -1) {
      throw new HttpServiceError(
        404,
        'ACTIVE_RANKED_MATCH_NOT_FOUND',
        `Active Timed Ranked match "${body.matchId}" not found in tournament "${tournamentId}".`,
      );
    }

    const active = activeMatches[activeIdx]!;
    this.assertNoRefereeSelfMatchConflict(t, active.p1Id, active.p2Id, undefined, sessionUser);
    const effectiveJudge = this.resolveAndAssertJudgePermission(
      t,
      sessionUser,
      body.judgeId,
      active.tableNumber,
    );
    const officiatedByBladerId =
      this.assertNoRefereeSelfMatchConflict(
        t,
        active.p1Id,
        active.p2Id,
        effectiveJudge.judgeId,
        sessionUser,
      ) ?? sessionUser.bladerId;

    this.validateMatchScoreOrThrow({
      tournament: t,
      phase: 'TIMED_RANKED',
      p1Id: active.p1Id,
      p2Id: active.p2Id,
      winnerId: body.winnerId,
      p1Score: body.p1Score,
      p2Score: body.p2Score,
      fallbackTarget: 4,
    });

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    activeMatches.splice(activeIdx, 1);

    if (!t.timedRankedMatches) t.timedRankedMatches = [];
    const nextSeq =
      t.timedRankedMatches.reduce((max, m) => Math.max(max, m.sequence), 0) + 1;
    t.timedRankedMatches.push({
      matchId: active.matchId,
      sequence: nextSeq,
      p1Id: active.p1Id,
      p2Id: active.p2Id,
      winnerId: body.winnerId,
      p1Points: body.p1Score,
      p2Points: body.p2Score,
      playedAt: nowIso,
      officiatedByBladerId: officiatedByBladerId ?? null,
    });

    let ledger = t.matchLedgers[active.matchId];
    if (!ledger) {
      const regMap = new Map(t.deckRegistrations.map((r) => [r.playerId, r]));
      ledger = {
        matchId: active.matchId,
        phase: 'TIMED_RANKED',
        round: nextSeq,
        roundLabel: `排位賽 #${nextSeq} · 桌號 #${active.tableNumber}`,
        tableNumber: active.tableNumber,
        config: {
          matchId: active.matchId,
          p1Id: active.p1Id,
          p2Id: active.p2Id,
          p1DeckSnapshotId: regMap.get(active.p1Id)?.phase1Snapshot?.snapshotId ?? `snap-${active.p1Id}`,
          p2DeckSnapshotId: regMap.get(active.p2Id)?.phase1Snapshot?.snapshotId ?? `snap-${active.p2Id}`,
          targetScore: 4,
        },
        events: [],
      };
      t.matchLedgers[active.matchId] = ledger;
    }

    const winnerSide: MatchSide = body.winnerId === active.p1Id ? 'P1' : 'P2';
    ledger.events = buildSyntheticBoutsForScore({
      config: ledger.config,
      p1Score: body.p1Score,
      p2Score: body.p2Score,
      winnerSide,
      actorId: effectiveJudge.judgeId,
      baseTimeMs: nowMs,
    });
    if (officiatedByBladerId) {
      ledger.officiatedByBladerId = officiatedByBladerId;
    }

    this.applyGlickoMatchOutcome(active.p1Id, active.p2Id, body.winnerId);
    this.releaseStadiumForMatch(t, active.matchId);

    // Return both players to IDLE (ready to re-queue or rest), preserving DROPPED if dropped mid-match
    const playerById = new Map(t.players.map((p) => [p.playerId, p]));
    for (const pid of [active.p1Id, active.p2Id]) {
      const isDropped = playerById.get(pid)?.droppedAfterRound !== null;
      queueMap[pid] = {
        status: isDropped ? 'DROPPED' : 'IDLE',
        queuedAtMs: null,
        activeMatchId: null,
        activeTableNumber: null,
      };
    }

    t.updatedAt = nowIso;
    this.persist();

    const { standings: timedRankedStandings } = this.computeTimedRankedView(t);
    const matchState = this.reduceEnrichedMatchState(t, ledger);

    this.realtime.broadcast(t.id, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId: t.id,
        latestEventSeq: this.processor.getLatestSeq(t.id),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
        matchId: active.matchId,
        matchState,
        stadiums: t.stadiums,
        timedRankedStandings,
      },
      serverTs: Date.now(),
    });

    return {
      ok: true,
      matchId: active.matchId,
      timedRankedStandings,
      timedRankedQueue: queueMap,
      timedRankedActiveMatches: activeMatches,
      matchState,
    };
  }

  getCommunityLeaderboard(params: {
    region?: string;
    tier?: string;
    q?: string;
  } = {}): {
    isUnofficialCommunityRanking: true;
    disclaimer: string;
    tierPointsTable: typeof COMMUNITY_TIER_POINTS;
    regions: LeaderboardRegionCode[];
    tiers: CommunityEventTier[];
    total: number;
    pendingSubmissionsCount: number;
    entries: CommunityLeaderboardEntry[];
  } {
    const baseEntries =
      this.store.leaderboardEntries ??
      (this.isProductionSeedMode() ? [] : buildSeedCommunityLeaderboard());
    const regionFilter = params.region?.trim().toUpperCase();
    const tierFilter = params.tier?.trim().toUpperCase() as CommunityEventTier | 'ALL' | undefined;
    const q = params.q?.trim().toLowerCase();

    let items: CommunityLeaderboardEntry[] = baseEntries.map((e) => ({
      ...e,
      recentResults: [...e.recentResults],
    }));

    if (regionFilter && regionFilter !== 'ALL') {
      items = items.filter((e) => e.region.toUpperCase() === regionFilter);
    }

    if (tierFilter && tierFilter !== 'ALL') {
      items = items
        .map((e) => {
          const matchedResults = e.recentResults.filter((r) => r.tier === tierFilter);
          if (matchedResults.length === 0) return null;
          return {
            ...e,
            recentResults: matchedResults,
            totalPoints: matchedResults.reduce((sum, r) => sum + r.points, 0),
            validEventsCount: matchedResults.length,
          };
        })
        .filter((e): e is CommunityLeaderboardEntry => e !== null);
    }

    if (q) {
      items = items.filter((e) =>
        [
          e.playerName,
          e.handle,
          e.region,
          e.district,
          ...e.recentResults.map((r) => r.eventName),
        ]
          .join(' ')
          .toLowerCase()
          .includes(q),
      );
    }

    items.sort(
      (a, b) =>
        b.totalPoints - a.totalPoints ||
        b.validEventsCount - a.validEventsCount ||
        a.playerName.localeCompare(b.playerName),
    );
    items.forEach((e, idx) => {
      e.rank = idx + 1;
    });

    return {
      isUnofficialCommunityRanking: true,
      disclaimer:
        '本積分榜為社群自發統計之非官方玩家排位（Unofficial Community Leaderboard），僅供地區切磋交流參考，與 Takara Tomy / Hasbro 官方賽事排名系統無涉。',
      tierPointsTable: COMMUNITY_TIER_POINTS,
      regions: ['HK', 'TW', 'JP', 'SEA', 'CN'],
      tiers: ['GP', 'G1', 'G2', 'G3', 'S1'],
      total: items.length,
      pendingSubmissionsCount: this.store.leaderboardPendingSubmissions?.length ?? 0,
      entries: items,
    };
  }

  submitCommunityLeaderboardResult(
    _user: UserAccount,
    input: {
      playerName: string;
      handle?: string;
      region: LeaderboardRegionCode;
      district?: string;
      eventName: string;
      tier: CommunityEventTier;
      placement: number;
      verificationLevel?: LeaderboardVerificationLevel;
      fieldSize?: number;
      date?: string;
      proofUrl?: string;
      notes?: string;
    },
  ): {
    ok: true;
    submission: CommunityLeaderboardSubmission;
    pendingSubmissionsCount: number;
    message: string;
  } {
    const cleanPlayerName = this.requireSanitizedDisplayName(
      input.playerName,
      { minLength: 1, maxLength: 80 },
      'playerName',
    );
    const cleanEventName = this.requireSanitizedDisplayName(
      input.eventName,
      { minLength: 1, maxLength: 160 },
      'eventName',
    );
    const safeProofUrl =
      input.proofUrl !== undefined
        ? this.requireSafeHttpsUrl(input.proofUrl, 'proofUrl')
        : undefined;
    const defaultVerificationLevel: LeaderboardVerificationLevel =
      input.tier === 'GP' || input.tier === 'G1' ? 'SELF_REPORTED' : 'HOST_VERIFIED';
    const verificationLevel = input.verificationLevel ?? defaultVerificationLevel;
    const fieldSize = input.fieldSize ?? 16;
    const weighted = computeVerifiedCommunityPoints({
      tier: input.tier,
      placement: input.placement,
      verificationLevel,
      fieldSize,
    });
    const nowIso = new Date().toISOString();
    const submission: CommunityLeaderboardSubmission = {
      submissionId: `lbs-${crypto.randomBytes(5).toString('hex')}`,
      playerName: cleanPlayerName,
      handle: input.handle ? sanitizeDisplayText(input.handle, { maxLength: 40 }) || undefined : undefined,
      region: input.region,
      district: input.district ? sanitizeDisplayText(input.district, { maxLength: 80 }) || undefined : undefined,
      eventName: cleanEventName,
      tier: input.tier,
      placement: input.placement,
      estimatedPoints: weighted.awardedPoints,
      basePoints: weighted.basePoints,
      verificationLevel: weighted.verificationLevel,
      fieldSize: weighted.fieldSize,
      multiplier: weighted.multiplier,
      weightingReason: weighted.reason,
      date: input.date?.trim() || nowIso.slice(0, 10),
      proofUrl: safeProofUrl,
      notes: input.notes ? sanitizeDisplayText(input.notes, { maxLength: 400, allowNewlines: true }) || undefined : undefined,
      status: 'PENDING_VERIFICATION',
      submittedAt: nowIso,
    };

    if (!this.store.leaderboardPendingSubmissions) {
      this.store.leaderboardPendingSubmissions = [];
    }
    this.store.leaderboardPendingSubmissions.unshift(submission);
    this.persist();

    return {
      ok: true,
      submission,
      pendingSubmissionsCount: this.store.leaderboardPendingSubmissions.length,
      message: '已收到社群積分戰績提交，審核確認後將更新至地區非官方排行榜。',
    };
  }

  // ==========================================================================
  // --- 12. v5 My Events Hub & Public Event Square ---
  // ==========================================================================

  private resolveLifecycleBucket(status: TournamentRecord['status']): EventLifecycleBucket {
    if (status === 'COMPLETED') return 'COMPLETED';
    if (status === 'REGISTRATION_OPEN' || status === 'CHECK_IN') return 'UPCOMING_PREP';
    return 'IN_PROGRESS';
  }

  private findUserInTournamentPlayers(
    t: TournamentRecord,
    user: UserAccount,
  ): { player: TournamentPlayer; index: number } | null {
    const handleLower = user.handle.toLowerCase();
    const linked = new Set(user.linkedPlayerIds);
    for (let i = 0; i < t.players.length; i++) {
      const p = t.players[i]!;
      if (
        p.bladerId === user.bladerId ||
        p.userId === user.bladerId ||
        linked.has(p.playerId) ||
        p.handle.toLowerCase() === handleLower
      ) {
        return { player: p, index: i };
      }
    }
    return null;
  }

  private findUserInTournamentWaitlist(
    t: TournamentRecord,
    user: UserAccount,
  ): TournamentWaitlistEntry | null {
    const handleLower = user.handle.toLowerCase();
    return (
      (t.waitlist ?? []).find(
        (w) => w.bladerId === user.bladerId || w.handle.toLowerCase() === handleLower,
      ) ?? null
    );
  }

  private resolveMyRegistrationStatus(
    t: TournamentRecord,
    viewer: UserAccount | null,
  ): EventSquareItem['myRegistrationStatus'] {
    if (!viewer) return 'NONE';
    const match = this.findUserInTournamentPlayers(t, viewer);
    if (match) {
      return match.player.checkedIn === true ? 'CHECKED_IN' : 'REGISTERED';
    }
    if (this.findUserInTournamentWaitlist(t, viewer)) {
      return 'WAITLISTED';
    }
    return 'NONE';
  }

  private buildEventSquareItems(viewer: UserAccount | null): EventSquareItem[] {
    const statusPriority: Record<TournamentRecord['status'], number> = {
      REGISTRATION_OPEN: 0,
      CHECK_IN: 1,
      SWISS: 2,
      PHASE_2_UNLOCK_WINDOW: 3,
      TOPCUT: 4,
      COMPLETED: 5,
    };

    return Object.values(this.store.tournaments)
      .filter(
        (t) =>
          (t.visibility ?? 'PUBLIC_GLOBE') === 'PUBLIC_GLOBE' && t.status !== 'COMPLETED',
      )
      .sort((a, b) => {
        const sDiff = statusPriority[a.status] - statusPriority[b.status];
        if (sDiff !== 0) return sDiff;
        const aStarts = a.startsAt ?? a.createdAt;
        const bStarts = b.startsAt ?? b.createdAt;
        return bStarts.localeCompare(aStarts);
      })
      .map((t) => ({
        tournament: this.buildTournamentSummary(t),
        lifecycleBucket: this.resolveLifecycleBucket(t.status),
        seatsRemaining: Math.max(0, (t.seatCap ?? Math.max(t.players.length, 32)) - t.players.length),
        myRegistrationStatus: this.resolveMyRegistrationStatus(t, viewer),
        registrationMode: t.registrationMode ?? 'ADVANCE_SIGNUP',
        startsAt: t.startsAt ?? null,
        venueAddress: t.venueAddress ?? null,
        clubId: t.clubId ?? null,
        eventTier: t.eventTier ?? null,
      }));
  }

  getEventSquare(viewer: UserAccount | null): {
    updatedAt: string;
    total: number;
    events: EventSquareItem[];
  } {
    const events = this.buildEventSquareItems(viewer);
    return {
      updatedAt: new Date().toISOString(),
      total: events.length,
      events,
    };
  }

  getMyTournaments(user: UserAccount): MyTournamentsHubResponse {
    const hiddenRefs = user.hiddenEventRefs ?? [];
    const hiddenRegistered = new Set(
      hiddenRefs.filter((r) => r.scope === 'REGISTERED').map((r) => r.tournamentId),
    );
    const hiddenManaged = new Set(
      hiddenRefs.filter((r) => r.scope === 'MANAGED').map((r) => r.tournamentId),
    );

    const bucketOrder: Record<EventLifecycleBucket, number> = {
      IN_PROGRESS: 0,
      UPCOMING_PREP: 1,
      COMPLETED: 2,
    };

    const registered: MyRegisteredEventItem[] = [];
    const managed: MyManagedEventItem[] = [];

    for (const t of Object.values(this.store.tournaments)) {
      const summary = this.buildTournamentSummary(t);
      const lifecycleBucket = this.resolveLifecycleBucket(t.status);

      // 1. Registered / Waitlisted
      if (!hiddenRegistered.has(t.id)) {
        const matchedPlayer = this.findUserInTournamentPlayers(t, user);
        if (matchedPlayer) {
          const opState = this.resolvePlayerOperationalState(t, matchedPlayer.player);
          registered.push({
            tournament: summary,
            lifecycleBucket,
            registrationMode: t.registrationMode ?? 'ADVANCE_SIGNUP',
            registeredDisplayName: matchedPlayer.player.name,
            registrationOrder: matchedPlayer.index + 1,
            isWaitlisted: false,
            waitlistPosition: null,
            playerOperationalStatus: opState.playerStatus,
            checkInTicketCode: matchedPlayer.player.checkInTicketCode ?? null,
            venueAddress: t.venueAddress ?? null,
            lat: t.lat,
            lng: t.lng,
            startsAt: t.startsAt ?? null,
            playerId: matchedPlayer.player.playerId,
          });
        } else {
          const wl = this.findUserInTournamentWaitlist(t, user);
          if (wl) {
            registered.push({
              tournament: summary,
              lifecycleBucket,
              registrationMode: t.registrationMode ?? 'ADVANCE_SIGNUP',
              registeredDisplayName: wl.name,
              registrationOrder: wl.position,
              isWaitlisted: true,
              waitlistPosition: wl.position,
              playerOperationalStatus: 'WAITLISTED',
              checkInTicketCode: null,
              venueAddress: t.venueAddress ?? null,
              lat: t.lat,
              lng: t.lng,
              startsAt: t.startsAt ?? null,
              playerId: null,
            });
          }
        }
      }

      // 2. Managed (organizer or assigned judge / witness referee)
      if (!hiddenManaged.has(t.id)) {
        const isOrganizer = t.organizerBladerId === user.bladerId;
        const judgeMatches = (t.judges ?? []).filter((j) => j.bladerId === user.bladerId);
        if (isOrganizer || judgeMatches.length > 0) {
          let managementRole: MyManagedEventItem['managementRole'] = 'ASSISTANT_JUDGE';
          if (isOrganizer || judgeMatches.some((j) => j.role === 'HEAD_JUDGE')) {
            managementRole = 'HEAD_JUDGE';
          } else if (judgeMatches.some((j) => j.role === 'WITNESS_REFEREE')) {
            managementRole = 'WITNESS_REFEREE';
          }
          managed.push({
            tournament: summary,
            lifecycleBucket,
            managementRole,
            registeredCount: t.players.length,
            seatCap: summary.seatCap,
            checkedInCount: summary.checkedInCount,
            waitlistCount: summary.waitlistCount,
          });
        }
      }
    }

    registered.sort(
      (a, b) =>
        bucketOrder[a.lifecycleBucket] - bucketOrder[b.lifecycleBucket] ||
        (b.startsAt ?? b.tournament.createdAt).localeCompare(a.startsAt ?? a.tournament.createdAt),
    );
    managed.sort(
      (a, b) =>
        bucketOrder[a.lifecycleBucket] - bucketOrder[b.lifecycleBucket] ||
        (b.tournament.startsAt ?? b.tournament.createdAt).localeCompare(
          a.tournament.startsAt ?? a.tournament.createdAt,
        ),
    );

    const eventSquare = this.buildEventSquareItems(user);

    return {
      updatedAt: new Date().toISOString(),
      registered,
      managed,
      eventSquare,
      counts: {
        registered: registered.length,
        managed: managed.length,
        eventSquare: eventSquare.length,
        archivedCount: hiddenRefs.length,
      },
    };
  }

  archiveMyTournaments(
    user: UserAccount,
    body: {
      tournamentIds: string[];
      scope: 'REGISTERED' | 'MANAGED';
      undo?: boolean;
    },
  ): {
    ok: true;
    scope: 'REGISTERED' | 'MANAGED';
    archivedCount: number;
    hiddenEventRefs: HiddenEventRef[];
  } {
    if (!user.hiddenEventRefs) {
      user.hiddenEventRefs = [];
    }
    const targetIds = new Set(body.tournamentIds.map((id) => id.trim()).filter(Boolean));
    const nowIso = new Date().toISOString();

    if (body.undo === true) {
      user.hiddenEventRefs = user.hiddenEventRefs.filter(
        (ref) => !(ref.scope === body.scope && targetIds.has(ref.tournamentId)),
      );
    } else {
      for (const tid of targetIds) {
        const exists = user.hiddenEventRefs.some(
          (ref) => ref.tournamentId === tid && ref.scope === body.scope,
        );
        if (!exists) {
          user.hiddenEventRefs.push({
            tournamentId: tid,
            scope: body.scope,
            hiddenAt: nowIso,
          });
        }
      }
    }

    user.updatedAt = nowIso;
    this.persist();

    return {
      ok: true,
      scope: body.scope,
      archivedCount: user.hiddenEventRefs.length,
      hiddenEventRefs: [...user.hiddenEventRefs],
    };
  }

  // ==========================================================================
  // --- 13. v5 Honest Verified Ecosystem Pulse (GET /api/pulse) ---
  // ==========================================================================

  getEcosystemPulse(): HonestEcosystemPulseResponse {
    const generatedAt = new Date().toISOString();
    const liveConcurrentSessions = this.realtime.getConnectionCount();
    const liveHeadcountThreshold = 25 as const;
    const showLiveHeadcount = liveConcurrentSessions >= liveHeadcountThreshold;

    const allStores = this.store.stores ?? [];
    const verifiedStoresCount = allStores.filter(
      (s) => s.status === 'APPROVED' && (s.verificationTier ?? 'VERIFIED_ARENA') === 'VERIFIED_ARENA',
    ).length;

    const publicTournaments = Object.values(this.store.tournaments).filter(
      (t) => (t.visibility ?? 'PUBLIC_GLOBE') === 'PUBLIC_GLOBE',
    );
    const activeTournamentsCount = publicTournaments.filter((t) => t.status !== 'COMPLETED').length;
    const totalTournamentsCount = publicTournaments.length;

    const verifiedLeaderboardBladersCount = (this.store.leaderboardEntries ?? []).filter(
      (e) => e.verified,
    ).length;
    const activeClubsCount = (this.store.clubs ?? []).length;

    const evaluatedRefs = (this.store.refereeProfiles ?? []).map((p) =>
      this.toRefereeDirectoryEntry(p),
    );
    const certifiedRefereesCount = evaluatedRefs.filter((r) => r.certLevel !== 'APPLICANT').length;

    let totalRecordedMatchesCount = 0;
    let openSeatsUpcomingCount = 0;
    const activities: PulseActivityItem[] = [];

    for (const t of Object.values(this.store.tournaments)) {
      const isPublic = (t.visibility ?? 'PUBLIC_GLOBE') === 'PUBLIC_GLOBE';
      const seenMatchIds = new Set<string>();
      const playerNameById = new Map(t.players.map((p) => [p.playerId, p.name]));

      if (isPublic && (t.status === 'REGISTRATION_OPEN' || t.status === 'CHECK_IN')) {
        openSeatsUpcomingCount += Math.max(0, (t.seatCap ?? t.players.length) - t.players.length);
        activities.push({
          id: `act-open-${t.id}`,
          type: 'TOURNAMENT_OPEN',
          title: `開放報名 · ${t.name}`,
          detail: `${t.city} · 剩餘 ${Math.max(0, t.seatCap - t.players.length)} / ${t.seatCap} 席`,
          timestampIso: t.createdAt,
          linkPath: `/join/${t.joinCode}`,
        });
      }

      // Count completed matches across ledgers + timed ranked + round robin cleanly
      let latestLedgerActivity: { ts: string; matchId: string; label: string } | null = null;
      for (const rec of Object.values(t.matchLedgers)) {
        if (rec.events.length === 0) continue;
        const reduced = reduceMatchEvents(rec.config, rec.events);
        if (reduced.status === 'COMPLETED' && reduced.winnerId) {
          seenMatchIds.add(rec.matchId);
          const ts = rec.events[rec.events.length - 1]!.timestamp;
          if (isPublic && (!latestLedgerActivity || ts > latestLedgerActivity.ts)) {
            const p1Name = playerNameById.get(rec.config.p1Id) ?? rec.config.p1Id;
            const p2Name = playerNameById.get(rec.config.p2Id) ?? rec.config.p2Id;
            latestLedgerActivity = {
              ts,
              matchId: rec.matchId,
              label: `${p1Name} ${reduced.p1Score}:${reduced.p2Score} ${p2Name}`,
            };
          }
        }
      }
      for (const m of t.timedRankedMatches ?? []) {
        seenMatchIds.add(m.matchId);
      }
      for (const r of t.roundRobinResults ?? []) {
        seenMatchIds.add(r.matchId);
      }
      totalRecordedMatchesCount += seenMatchIds.size;

      if (isPublic && latestLedgerActivity) {
        activities.push({
          id: `act-match-${t.id}-${latestLedgerActivity.matchId}`,
          type: 'MATCH_COMPLETED',
          title: `完賽戰報 · ${t.name}`,
          detail: latestLedgerActivity.label,
          timestampIso: latestLedgerActivity.ts,
          linkPath: `/tournaments/${t.id}`,
        });
      }
    }

    const clubById = new Map((this.store.clubs ?? []).map((c) => [c.clubId, c]));
    for (const ann of this.store.clubAnnouncements ?? []) {
      const club = clubById.get(ann.clubId);
      if (!club) continue;
      activities.push({
        id: `act-ann-${ann.announcementId}`,
        type: 'CLUB_ANNOUNCEMENT',
        title: `[${club.tag}] ${club.name} · ${ann.title}`,
        detail: ann.body.slice(0, 90),
        timestampIso: ann.createdAt,
        linkPath: `/clubs/${club.clubId}`,
      });
    }

    for (const ref of evaluatedRefs) {
      if (ref.certLevel === 'APPLICANT') continue;
      activities.push({
        id: `act-ref-${ref.bladerId}`,
        type: 'REFEREE_VERIFIED',
        title: `認證裁判 ${ref.displayName} (${ref.certLevel})`,
        detail: `已執裁 ${ref.officiatedMatches} 場 · 爭議率 ${(ref.disputeRate * 100).toFixed(1)}% · ${ref.districts[0] ?? 'Hong Kong'}`,
        timestampIso: ref.certifiedAt ?? generatedAt,
        linkPath: '/referees',
      });
    }

    activities.sort((a, b) => b.timestampIso.localeCompare(a.timestampIso));

    return {
      generatedAt,
      liveConcurrentSessions,
      liveHeadcountThreshold,
      showLiveHeadcount,
      verifiedStoresCount,
      activeTournamentsCount,
      totalTournamentsCount,
      verifiedLeaderboardBladersCount,
      activeClubsCount,
      certifiedRefereesCount,
      totalRecordedMatchesCount,
      openSeatsUpcomingCount,
      recentActivities: activities.slice(0, 12),
    };
  }

  // ==========================================================================
  // --- 14. v5 Club Ecosystem & Anti-Zerg Club Leaderboard ---
  // ==========================================================================

  private getClubsArray(): ClubRecord[] {
    if (!this.store.clubs) this.store.clubs = [];
    return this.store.clubs;
  }

  private getClubMembersArray(): ClubMemberRecord[] {
    if (!this.store.clubMembers) this.store.clubMembers = [];
    return this.store.clubMembers;
  }

  private getClubAnnouncementsArray(): ClubAnnouncementRecord[] {
    if (!this.store.clubAnnouncements) this.store.clubAnnouncements = [];
    return this.store.clubAnnouncements;
  }

  private getClubJoinRequestsArray(): ClubJoinRequestRecord[] {
    if (!this.store.clubJoinRequests) this.store.clubJoinRequests = [];
    return this.store.clubJoinRequests;
  }

  private buildBladerPointsLookup(): Map<string, number> {
    const pointsByHandle = new Map<string, number>();
    for (const entry of this.store.leaderboardEntries ?? []) {
      pointsByHandle.set(entry.handle.toLowerCase(), entry.totalPoints);
    }

    const pointsByBladerId = new Map<string, number>();
    for (const user of Object.values(this.getUsersMap())) {
      const fromLeaderboard = pointsByHandle.get(user.handle.toLowerCase());
      const pts = fromLeaderboard ?? user.seasonalCommunityPoints ?? 0;
      pointsByBladerId.set(user.bladerId, pts);
    }
    return pointsByBladerId;
  }

  private resolveUserPrimaryClubId(bladerId: string): string | null {
    const user = this.getUsersMap()[bladerId];
    if (user?.primaryClubId) return user.primaryClubId;
    const primaryMem = this.getClubMembersArray().find(
      (m) => m.bladerId === bladerId && m.isPrimaryClub,
    );
    return primaryMem?.clubId ?? null;
  }

  private validateAndNormalizeClubSocialChannels(
    channels: readonly ClubSocialChannel[],
  ): ClubSocialChannel[] {
    const normalized: ClubSocialChannel[] = [];
    for (const ch of channels) {
      const check = validateClubSocialChannel(ch);
      if (!check.ok) {
        throw new HttpServiceError(400, 'INVALID_SOCIAL_CHANNEL', check.message, {
          socialErrorCode: check.code,
          platform: ch.platform,
          kind: ch.kind,
        });
      }
      normalized.push({
        id: ch.id?.trim() || `ch-${crypto.randomBytes(4).toString('hex')}`,
        platform: ch.platform,
        label: ch.label?.trim() || undefined,
        value: check.normalizedValue,
        kind: ch.kind,
      });
    }
    return normalized;
  }

  private async moderateCommunityTextOrThrow(
    authorId: string,
    nickname: string,
    content: string,
  ): Promise<void> {
    if (!content.trim()) return;
    const moderation = await this.ugcModerationGate.checkText({
      openid: authorId,
      scene: 3,
      content,
      nickname,
    });
    if (moderation.decision === 'BLOCK') {
      throw new HttpServiceError(422, 'UGC_MODERATION_BLOCKED', moderation.reason, {
        moderation,
      });
    }
  }

  private computeAllClubLeaderboardRows(regionFilter?: string): ClubLeaderboardRow[] {
    const regionUpper = regionFilter?.trim().toUpperCase();
    const clubs = this.getClubsArray().filter((c) =>
      regionUpper && regionUpper !== 'ALL' ? c.region.toUpperCase() === regionUpper : true,
    );
    const members = this.getClubMembersArray();
    const pointsMap = this.buildBladerPointsLookup();

    return computeClubLeaderboard(
      clubs.map((c) => ({
        clubId: c.clubId,
        name: c.name,
        tag: c.tag,
        region: c.region,
        city: c.city,
        district: c.district,
      })),
      members.map((m) => ({
        clubId: m.clubId,
        bladerId: m.bladerId,
        isPrimaryClub: m.isPrimaryClub,
        activeEventsLast90d: m.activeEventsLast90d,
      })),
      pointsMap,
      { activeQuorumMin: 3 },
    );
  }

  getClubLeaderboard(params: { region?: string } = {}): {
    disclaimer: string;
    weightingExplanation: string;
    activeQuorumMin: 3;
    regions: LeaderboardRegionCode[];
    total: number;
    clubs: ClubLeaderboardRow[];
  } {
    const clubs = this.computeAllClubLeaderboardRows(params.region);
    return {
      disclaimer:
        '本球會榜採非官方社群 Anti-Zerg 權重算法（Unofficial Club Leaderboard），僅供各地球會交流切磋參考。',
      weightingExplanation:
        '單一主屬球會歸屬鎖定（Primary-Club Lock，零重複計分）＋ 遞減 Top-K 權重（第 1–5 名 100%、第 6–10 名 50%、第 11–20 名 20%、21 名起 0%）＋ 90 日至少 3 位活躍成員達標門檻，防止人海刷分。',
      activeQuorumMin: 3,
      regions: ['HK', 'TW', 'JP', 'SEA', 'CN'],
      total: clubs.length,
      clubs,
    };
  }

  private buildClubSummaryItem(
    club: ClubRecord,
    leaderboardByClubId: Map<string, ClubLeaderboardRow>,
    viewer?: UserAccount | null,
  ): ClubSummaryItem {
    const members = this.getClubMembersArray().filter((m) => m.clubId === club.clubId);
    const blockedAuthorIds = viewer
      ? new Set(
          (this.store.ugcBlocks ?? [])
            .filter((b) => b.blockerUserId === viewer.bladerId)
            .map((b) => b.blockedUserId),
        )
      : new Set<string>();

    const announcements = this.getClubAnnouncementsArray()
      .filter((a) => a.clubId === club.clubId && !blockedAuthorIds.has(a.authorBladerId))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
    const lbRow = leaderboardByClubId.get(club.clubId) ?? null;

    const myMembership = viewer
      ? members.find((m) => m.bladerId === viewer.bladerId) ?? null
      : null;
    const myRequest = viewer
      ? this.getClubJoinRequestsArray().find(
          (r) => r.clubId === club.clubId && r.bladerId === viewer.bladerId && r.status === 'PENDING',
        ) ?? null
      : null;

    return {
      ...club,
      memberCount: members.length,
      primaryMemberCount: lbRow?.primaryMemberCount ?? members.filter((m) => m.isPrimaryClub).length,
      activeMembersCount: lbRow?.activeMembersCount ?? 0,
      weightedScore: lbRow?.weightedScore ?? 0,
      clubRank: lbRow?.rank ?? null,
      qualified: lbRow?.qualified ?? false,
      latestPinnedAnnouncement: announcements[0] ?? null,
      myRole: myMembership?.role ?? null,
      myIsPrimaryClub: myMembership?.isPrimaryClub ?? false,
      myJoinRequestStatus: myRequest?.status ?? null,
    };
  }

  listClubs(
    params: { q?: string; region?: string; recruiting?: boolean } = {},
    viewer?: UserAccount | null,
  ): {
    total: number;
    regions: LeaderboardRegionCode[];
    clubs: ClubSummaryItem[];
  } {
    const lbRows = this.computeAllClubLeaderboardRows();
    const lbMap = new Map(lbRows.map((r) => [r.clubId, r]));

    let items = this.getClubsArray().map((c) => this.buildClubSummaryItem(c, lbMap, viewer));

    const regionUpper = params.region?.trim().toUpperCase();
    if (regionUpper && regionUpper !== 'ALL') {
      items = items.filter((c) => c.region.toUpperCase() === regionUpper);
    }
    if (params.recruiting === true) {
      items = items.filter((c) => c.recruiting);
    }
    const q = params.q?.trim().toLowerCase();
    if (q) {
      items = items.filter((c) =>
        [c.name, c.tag, c.city, c.district, c.bio, c.homeVenueName ?? '']
          .join(' ')
          .toLowerCase()
          .includes(q),
      );
    }

    items.sort((a, b) => {
      if (a.qualified !== b.qualified) return a.qualified ? -1 : 1;
      if (b.weightedScore !== a.weightedScore) return b.weightedScore - a.weightedScore;
      return b.memberCount - a.memberCount;
    });

    return {
      total: items.length,
      regions: ['HK', 'TW', 'JP', 'SEA', 'CN'],
      clubs: items,
    };
  }

  getMyClubs(user: UserAccount): {
    primaryClubId: string | null;
    myClubs: ClubSummaryItem[];
    pendingRequests: Array<ClubJoinRequestRecord & { clubName: string; clubTag: string }>;
  } {
    const lbRows = this.computeAllClubLeaderboardRows();
    const lbMap = new Map(lbRows.map((r) => [r.clubId, r]));
    const clubMap = new Map(this.getClubsArray().map((c) => [c.clubId, c]));

    const myClubIds = new Set(
      this.getClubMembersArray()
        .filter((m) => m.bladerId === user.bladerId)
        .map((m) => m.clubId),
    );
    const myClubs = this.getClubsArray()
      .filter((c) => myClubIds.has(c.clubId))
      .map((c) => this.buildClubSummaryItem(c, lbMap, user))
      .sort((a, b) => Number(b.myIsPrimaryClub) - Number(a.myIsPrimaryClub));

    const pendingRequests = this.getClubJoinRequestsArray()
      .filter((r) => r.bladerId === user.bladerId && r.status === 'PENDING')
      .map((r) => {
        const club = clubMap.get(r.clubId);
        return {
          ...r,
          clubName: club?.name ?? r.clubId,
          clubTag: club?.tag ?? '',
        };
      });

    return {
      primaryClubId: this.resolveUserPrimaryClubId(user.bladerId),
      myClubs,
      pendingRequests,
    };
  }

  private getClubOrThrow(clubId: string): ClubRecord {
    const club = this.getClubsArray().find((c) => c.clubId === clubId);
    if (!club) {
      throw new HttpServiceError(404, 'CLUB_NOT_FOUND', `Club "${clubId}" not found.`);
    }
    return club;
  }

  getClubDetail(clubId: string, viewer?: UserAccount | null): ClubDetailResponse {
    const club = this.getClubOrThrow(clubId);
    const lbRows = this.computeAllClubLeaderboardRows();
    const lbMap = new Map(lbRows.map((r) => [r.clubId, r]));
    const leaderboardRow = lbMap.get(club.clubId) ?? null;
    const summary = this.buildClubSummaryItem(club, lbMap, viewer);
    const users = this.getUsersMap();
    const pointsMap = this.buildBladerPointsLookup();

    const roleOrder: Record<ClubRole, number> = { FOUNDER: 0, OFFICER: 1, MEMBER: 2 };
    const rawMembers = this.getClubMembersArray().filter((m) => m.clubId === club.clubId);
    const members: EnrichedClubMember[] = rawMembers
      .map((m) => {
        const u = users[m.bladerId];
        return {
          ...m,
          handle: u?.handle ?? m.bladerId,
          displayName: u?.displayName ?? m.bladerId,
          homeDistrict: u?.homeDistrict ?? club.district,
          points: pointsMap.get(m.bladerId) ?? 0,
        };
      })
      .sort(
        (a, b) =>
          roleOrder[a.role] - roleOrder[b.role] ||
          b.points - a.points ||
          a.joinedAt.localeCompare(b.joinedAt),
      );

    const blockedAuthorIds = viewer
      ? new Set(
          (this.store.ugcBlocks ?? [])
            .filter((b) => b.blockerUserId === viewer.bladerId)
            .map((b) => b.blockedUserId),
        )
      : new Set<string>();

    const announcements = this.getClubAnnouncementsArray()
      .filter((a) => a.clubId === club.clubId && !blockedAuthorIds.has(a.authorBladerId))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));

    const myMembership = viewer
      ? rawMembers.find((m) => m.bladerId === viewer.bladerId) ?? null
      : null;
    const myRole = myMembership?.role ?? null;
    const myPendingRequest = viewer
      ? this.getClubJoinRequestsArray().find(
          (r) => r.clubId === club.clubId && r.bladerId === viewer.bladerId && r.status === 'PENDING',
        ) ?? null
      : null;

    const joinRequests =
      myRole && canManageClub(myRole)
        ? this.getClubJoinRequestsArray()
            .filter((r) => r.clubId === club.clubId)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        : [];

    return {
      club: summary,
      members,
      announcements,
      leaderboardRow,
      myRole,
      myMembership,
      myPendingRequest,
      joinRequests,
    };
  }

  private requireClubRole(
    clubId: string,
    user: UserAccount,
    predicate: (role: ClubRole) => boolean,
    errorCode: string,
    message: string,
  ): ClubMemberRecord {
    const member = this.getClubMembersArray().find(
      (m) => m.clubId === clubId && m.bladerId === user.bladerId,
    );
    if (!member || !predicate(member.role)) {
      throw new HttpServiceError(403, errorCode, message);
    }
    return member;
  }

  async createClub(
    user: UserAccount,
    body: {
      name: string;
      tag: string;
      region: LeaderboardRegionCode;
      city: string;
      district: string;
      bio?: string;
      homeVenueName?: string | null;
      homeStoreId?: string | null;
      recruiting?: boolean;
      recruitmentNote?: string;
      socialChannels?: ClubSocialChannel[];
    },
  ): Promise<{ ok: true; club: ClubRecord; membership: ClubMemberRecord }> {
    const cleanName = this.requireSanitizedDisplayName(body.name, { minLength: 2, maxLength: 80 }, 'name');
    const cleanCity = this.requireSanitizedDisplayName(body.city, { minLength: 1, maxLength: 80 }, 'city');
    const cleanDistrict = this.requireSanitizedDisplayName(
      body.district,
      { minLength: 1, maxLength: 80 },
      'district',
    );
    const cleanBio = sanitizeDisplayText(body.bio ?? '', { maxLength: 600, allowNewlines: true });
    const cleanRecruitmentNote = sanitizeDisplayText(body.recruitmentNote ?? '', {
      maxLength: 400,
      allowNewlines: true,
    });
    const cleanHomeVenueName =
      body.homeVenueName !== undefined && body.homeVenueName !== null
        ? sanitizeDisplayText(body.homeVenueName, { maxLength: 160 }) || null
        : null;

    const textToModerate = [cleanName, cleanBio, cleanRecruitmentNote]
      .filter(Boolean)
      .join('\n');
    await this.moderateCommunityTextOrThrow(user.bladerId, user.displayName, textToModerate);

    const validatedChannels = this.validateAndNormalizeClubSocialChannels(
      body.socialChannels ?? [],
    );

    const nowIso = new Date().toISOString();
    const clubId = `club-${slugifyId(body.tag || cleanName)}`;
    const tag =
      sanitizeDisplayText(body.tag, { maxLength: 8 })
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 6) || 'CLUB';

    const club: ClubRecord = {
      clubId,
      name: cleanName,
      tag,
      region: body.region,
      city: cleanCity,
      district: cleanDistrict,
      bio: cleanBio,
      homeVenueName: cleanHomeVenueName,
      homeStoreId: body.homeStoreId?.trim() || null,
      recruiting: body.recruiting ?? true,
      recruitmentNote: cleanRecruitmentNote,
      socialChannels: validatedChannels,
      founderBladerId: user.bladerId,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const existingPrimary = this.resolveUserPrimaryClubId(user.bladerId);
    const isPrimaryClub = !existingPrimary;
    const membership: ClubMemberRecord = {
      membershipId: `mem-${crypto.randomBytes(5).toString('hex')}`,
      clubId,
      bladerId: user.bladerId,
      role: 'FOUNDER',
      isPrimaryClub,
      activeEventsLast90d: Math.max(1, user.linkedPlayerIds.length),
      joinedAt: nowIso,
    };

    this.getClubsArray().push(club);
    this.getClubMembersArray().push(membership);
    if (isPrimaryClub) {
      user.primaryClubId = clubId;
      user.primaryClubChangedAt = nowIso;
      user.updatedAt = nowIso;
    }

    this.persist();
    return { ok: true, club, membership };
  }

  async updateClub(
    user: UserAccount,
    clubId: string,
    body: {
      bio?: string;
      district?: string;
      homeVenueName?: string | null;
      recruiting?: boolean;
      recruitmentNote?: string;
      socialChannels?: ClubSocialChannel[];
    },
  ): Promise<{ ok: true; club: ClubRecord }> {
    const club = this.getClubOrThrow(clubId);
    this.requireClubRole(
      clubId,
      user,
      canManageClub,
      'CLUB_FORBIDDEN',
      'Only Club Founders or Officers can update club settings.',
    );

    const cleanBio =
      body.bio !== undefined
        ? sanitizeDisplayText(body.bio, { maxLength: 600, allowNewlines: true })
        : undefined;
    const cleanDistrict =
      body.district !== undefined
        ? this.requireSanitizedDisplayName(body.district, { minLength: 1, maxLength: 80 }, 'district')
        : undefined;
    const cleanHomeVenueName =
      body.homeVenueName !== undefined
        ? body.homeVenueName
          ? sanitizeDisplayText(body.homeVenueName, { maxLength: 160 }) || null
          : null
        : undefined;
    const cleanRecruitmentNote =
      body.recruitmentNote !== undefined
        ? sanitizeDisplayText(body.recruitmentNote, { maxLength: 400, allowNewlines: true })
        : undefined;

    const textToModerate = [cleanBio ?? '', cleanRecruitmentNote ?? ''].filter(Boolean).join('\n');
    await this.moderateCommunityTextOrThrow(user.bladerId, user.displayName, textToModerate);

    if (body.socialChannels !== undefined) {
      club.socialChannels = this.validateAndNormalizeClubSocialChannels(body.socialChannels);
    }
    if (cleanBio !== undefined) club.bio = cleanBio;
    if (cleanDistrict !== undefined) club.district = cleanDistrict;
    if (cleanHomeVenueName !== undefined) club.homeVenueName = cleanHomeVenueName;
    if (body.recruiting !== undefined) club.recruiting = body.recruiting;
    if (cleanRecruitmentNote !== undefined) club.recruitmentNote = cleanRecruitmentNote;

    club.updatedAt = new Date().toISOString();
    this.persist();
    return { ok: true, club };
  }

  reportClubAnnouncement(
    user: UserAccount,
    clubId: string,
    annId: string,
    input: {
      reason?: UgcReportReason;
      details?: string;
      blockAuthor?: boolean;
    },
  ): {
    ok: true;
    report: UgcReportDto;
    blocked: boolean;
  } {
    this.getClubOrThrow(clubId);
    const ann = this.getClubAnnouncementsArray().find(
      (a) => a.clubId === clubId && a.announcementId === annId,
    );
    if (!ann) {
      throw new HttpServiceError(
        404,
        'ANNOUNCEMENT_NOT_FOUND',
        `Club announcement "${annId}" not found.`,
      );
    }

    const reporterUserId = user.bladerId;
    const cleanDetails =
      input.details !== undefined
        ? sanitizeDisplayText(input.details, { maxLength: 1000, allowNewlines: true }) || undefined
        : undefined;
    const now = Date.now();
    const reportDto: UgcReportDto = {
      reportId: `rep-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      reporterUserId,
      targetUserId: ann.authorBladerId,
      contentKind: 'CLUB_ANNOUNCEMENT',
      contentId: ann.announcementId,
      reason: input.reason ?? 'HARASSMENT_OR_HATE',
      details: cleanDetails,
      createdAtUtc: now,
    };

    const validated = validateUgcReport(reportDto);
    this.store.ugcReports.push(validated);

    let blocked = false;
    if (input.blockAuthor && ann.authorBladerId !== reporterUserId) {
      this.store.ugcBlocks.push({
        blockerUserId: reporterUserId,
        blockedUserId: ann.authorBladerId,
        reason: cleanDetails ?? input.reason,
        createdAtUtc: now,
      });
      blocked = true;
    }

    this.persist();
    return { ok: true, report: validated, blocked };
  }

  async createClubAnnouncement(
    user: UserAccount,
    clubId: string,
    body: { title: string; body: string; pinned?: boolean },
  ): Promise<{
    ok: true;
    announcement: ClubAnnouncementRecord;
    announcements: ClubAnnouncementRecord[];
  }> {
    this.getClubOrThrow(clubId);
    this.requireClubRole(
      clubId,
      user,
      canManageClub,
      'CLUB_FORBIDDEN',
      'Only Club Founders or Officers can publish club announcements.',
    );

    const cleanTitle = this.requireSanitizedDisplayName(
      body.title,
      { minLength: 1, maxLength: 140 },
      'title',
    );
    const cleanBody = this.requireSanitizedText(
      body.body,
      { maxLength: 1500, allowNewlines: true },
      'body',
    );

    await this.moderateCommunityTextOrThrow(
      user.bladerId,
      user.displayName,
      `${cleanTitle}\n${cleanBody}`,
    );

    const announcement: ClubAnnouncementRecord = {
      announcementId: `ann-${crypto.randomBytes(5).toString('hex')}`,
      clubId,
      authorBladerId: user.bladerId,
      authorDisplayName: user.displayName,
      title: cleanTitle,
      body: cleanBody,
      pinned: body.pinned === true,
      createdAt: new Date().toISOString(),
    };

    const all = this.getClubAnnouncementsArray();
    all.unshift(announcement);
    this.persist();

    const clubAnnouncements = all
      .filter((a) => a.clubId === clubId)
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));

    return { ok: true, announcement, announcements: clubAnnouncements };
  }

  deleteClubAnnouncement(
    user: UserAccount,
    clubId: string,
    annId: string,
  ): { ok: true; deletedAnnouncementId: string } {
    this.getClubOrThrow(clubId);
    this.requireClubRole(
      clubId,
      user,
      canManageClub,
      'CLUB_FORBIDDEN',
      'Only Club Founders or Officers can delete club announcements.',
    );

    const all = this.getClubAnnouncementsArray();
    const idx = all.findIndex((a) => a.clubId === clubId && a.announcementId === annId);
    if (idx === -1) {
      throw new HttpServiceError(
        404,
        'ANNOUNCEMENT_NOT_FOUND',
        `Announcement "${annId}" not found in club "${clubId}".`,
      );
    }

    all.splice(idx, 1);
    this.persist();
    return { ok: true, deletedAnnouncementId: annId };
  }

  async createClubJoinRequest(
    user: UserAccount,
    clubId: string,
    body: { message?: string },
  ): Promise<{ ok: true; request: ClubJoinRequestRecord }> {
    this.getClubOrThrow(clubId);

    const alreadyMember = this.getClubMembersArray().some(
      (m) => m.clubId === clubId && m.bladerId === user.bladerId,
    );
    if (alreadyMember) {
      throw new HttpServiceError(
        409,
        'ALREADY_CLUB_MEMBER',
        `You are already a member of club "${clubId}".`,
      );
    }

    const existingPending = this.getClubJoinRequestsArray().find(
      (r) => r.clubId === clubId && r.bladerId === user.bladerId && r.status === 'PENDING',
    );
    if (existingPending) {
      throw new HttpServiceError(
        409,
        'JOIN_REQUEST_ALREADY_PENDING',
        'You already have a pending join request for this club.',
      );
    }

    const msg = sanitizeDisplayText(body.message ?? '', { maxLength: 400, allowNewlines: true });
    await this.moderateCommunityTextOrThrow(user.bladerId, user.displayName, msg);

    const request: ClubJoinRequestRecord = {
      requestId: `creq-${crypto.randomBytes(5).toString('hex')}`,
      clubId,
      bladerId: user.bladerId,
      handle: user.handle,
      displayName: user.displayName,
      message: msg,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
      reviewedByBladerId: null,
      reviewedAt: null,
    };

    this.getClubJoinRequestsArray().unshift(request);
    this.persist();
    return { ok: true, request };
  }

  reviewClubJoinRequest(
    user: UserAccount,
    clubId: string,
    requestId: string,
    body: { action: 'APPROVE' | 'REJECT' },
  ): {
    ok: true;
    request: ClubJoinRequestRecord;
    membership: ClubMemberRecord | null;
  } {
    this.getClubOrThrow(clubId);
    this.requireClubRole(
      clubId,
      user,
      canManageClub,
      'CLUB_FORBIDDEN',
      'Only Club Founders or Officers can review join requests.',
    );

    const req = this.getClubJoinRequestsArray().find(
      (r) => r.clubId === clubId && r.requestId === requestId,
    );
    if (!req) {
      throw new HttpServiceError(
        404,
        'JOIN_REQUEST_NOT_FOUND',
        `Join request "${requestId}" not found in club "${clubId}".`,
      );
    }
    if (req.status !== 'PENDING') {
      throw new HttpServiceError(
        409,
        'REQUEST_ALREADY_REVIEWED',
        `Join request "${requestId}" was already ${req.status}.`,
      );
    }

    const nowIso = new Date().toISOString();
    req.status = body.action === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    req.reviewedByBladerId = user.bladerId;
    req.reviewedAt = nowIso;

    let membership: ClubMemberRecord | null = null;
    if (body.action === 'APPROVE') {
      const existing = this.getClubMembersArray().find(
        (m) => m.clubId === clubId && m.bladerId === req.bladerId,
      );
      if (existing) {
        membership = existing;
      } else {
        const applicant = this.getUsersMap()[req.bladerId];
        const hasPrimary = Boolean(this.resolveUserPrimaryClubId(req.bladerId));
        const isPrimaryClub = !hasPrimary;
        membership = {
          membershipId: `mem-${crypto.randomBytes(5).toString('hex')}`,
          clubId,
          bladerId: req.bladerId,
          role: 'MEMBER',
          isPrimaryClub,
          activeEventsLast90d: Math.max(1, applicant?.linkedPlayerIds.length ?? 1),
          joinedAt: nowIso,
        };
        this.getClubMembersArray().push(membership);
        if (isPrimaryClub && applicant) {
          applicant.primaryClubId = clubId;
          applicant.primaryClubChangedAt = nowIso;
          applicant.updatedAt = nowIso;
        }
      }
    }

    this.persist();
    return { ok: true, request: req, membership };
  }

  setPrimaryClub(
    user: UserAccount,
    clubId: string,
  ): {
    ok: true;
    primaryClubId: string;
    primaryClubChangedAt: string;
  } {
    this.getClubOrThrow(clubId);
    const members = this.getClubMembersArray();
    const target = members.find((m) => m.clubId === clubId && m.bladerId === user.bladerId);
    if (!target) {
      throw new HttpServiceError(
        403,
        'NOT_CLUB_MEMBER',
        `You must be a member of club "${clubId}" before setting it as your Primary Club.`,
      );
    }

    // Strict Primary-Club Attribution Lock: ensure EXACTLY ONE isPrimaryClub=true for this bladerId!
    for (const m of members) {
      if (m.bladerId === user.bladerId) {
        m.isPrimaryClub = m.clubId === clubId;
      }
    }
    const nowIso = new Date().toISOString();
    user.primaryClubId = clubId;
    user.primaryClubChangedAt = nowIso;
    user.updatedAt = nowIso;
    this.persist();

    return {
      ok: true,
      primaryClubId: clubId,
      primaryClubChangedAt: nowIso,
    };
  }

  transferClubFounder(
    user: UserAccount,
    clubId: string,
    body: { targetBladerId: string },
  ): {
    ok: true;
    club: ClubRecord;
    newFounderBladerId: string;
  } {
    const club = this.getClubOrThrow(clubId);
    const callerMem = this.requireClubRole(
      clubId,
      user,
      canTransferFounder,
      'FOUNDER_REQUIRED',
      'Only the Club Founder can transfer founder ownership.',
    );

    if (body.targetBladerId === user.bladerId) {
      throw new HttpServiceError(
        400,
        'INVALID_TARGET',
        'Target member must be another member of the club.',
      );
    }

    const targetMem = this.getClubMembersArray().find(
      (m) => m.clubId === clubId && m.bladerId === body.targetBladerId,
    );
    if (!targetMem) {
      throw new HttpServiceError(
        404,
        'MEMBER_NOT_FOUND',
        `Blader "${body.targetBladerId}" is not a member of club "${clubId}".`,
      );
    }

    callerMem.role = 'OFFICER';
    targetMem.role = 'FOUNDER';
    club.founderBladerId = targetMem.bladerId;
    club.updatedAt = new Date().toISOString();
    this.persist();

    return {
      ok: true,
      club,
      newFounderBladerId: targetMem.bladerId,
    };
  }

  leaveClub(
    user: UserAccount,
    clubId: string,
  ): {
    ok: true;
    leftClubId: string;
    primaryClubId: string | null;
  } {
    this.getClubOrThrow(clubId);
    const members = this.getClubMembersArray();
    const idx = members.findIndex((m) => m.clubId === clubId && m.bladerId === user.bladerId);
    if (idx === -1) {
      throw new HttpServiceError(
        404,
        'NOT_CLUB_MEMBER',
        `You are not a member of club "${clubId}".`,
      );
    }

    const myMem = members[idx]!;
    if (myMem.role === 'FOUNDER') {
      const foundersCount = members.filter(
        (m) => m.clubId === clubId && m.role === 'FOUNDER',
      ).length;
      if (foundersCount <= 1) {
        throw new HttpServiceError(
          409,
          'LAST_FOUNDER_TRANSFER_REQUIRED',
          'You are the last Founder of this club. Transfer Founder ownership to another member before leaving.',
        );
      }
    }

    members.splice(idx, 1);
    const nowIso = new Date().toISOString();

    if (user.primaryClubId === clubId || myMem.isPrimaryClub) {
      const remaining = members.find((m) => m.bladerId === user.bladerId);
      if (remaining) {
        remaining.isPrimaryClub = true;
        user.primaryClubId = remaining.clubId;
      } else {
        user.primaryClubId = null;
      }
      user.primaryClubChangedAt = nowIso;
    }

    user.updatedAt = nowIso;
    this.persist();

    return {
      ok: true,
      leftClubId: clubId,
      primaryClubId: user.primaryClubId ?? null,
    };
  }

  // ==========================================================================
  // --- 15. v5 Certified Referee Registry & Non-Custodial Witness Booking ---
  // ==========================================================================

  private getRefereeProfilesArray(): RefereeProfileRecord[] {
    if (!this.store.refereeProfiles) this.store.refereeProfiles = [];
    return this.store.refereeProfiles;
  }

  private getWitnessBookingsArray(): WitnessBookingRecord[] {
    if (!this.store.witnessBookings) this.store.witnessBookings = [];
    return this.store.witnessBookings;
  }

  private computeLiveRefereeActivityStats(profile: RefereeProfileRecord): RefereeActivityStats {
    let liveMatches = 0;
    const liveTournamentIds = new Set<string>();
    let liveDisputed = 0;
    let latestIso: string | null = profile.baseActivityStats.lastOfficiatedAtIso;

    for (const t of Object.values(this.store.tournaments)) {
      let officiatedInTournament = false;
      for (const ledger of Object.values(t.matchLedgers)) {
        if (ledger.officiatedByBladerId === profile.bladerId && ledger.events.length > 0) {
          liveMatches += 1;
          officiatedInTournament = true;
          const ts = ledger.events[ledger.events.length - 1]!.timestamp;
          if (!latestIso || ts > latestIso) {
            latestIso = ts;
          }
        }
      }
      if (officiatedInTournament) {
        liveTournamentIds.add(t.id);
      }
      for (const corr of t.correctionRequests ?? []) {
        if (corr.status === 'APPROVED' && corr.originalScorerBladerId === profile.bladerId) {
          liveDisputed += 1;
        }
      }
    }

    return {
      officiatedMatches: profile.baseActivityStats.officiatedMatches + liveMatches,
      officiatedTournaments:
        profile.baseActivityStats.officiatedTournaments + liveTournamentIds.size,
      headJudgeEvents: profile.baseActivityStats.headJudgeEvents,
      disputedMatches: profile.baseActivityStats.disputedMatches + liveDisputed,
      quizScorePct: profile.baseActivityStats.quizScorePct,
      lastOfficiatedAtIso: latestIso,
    };
  }

  private toRefereeDirectoryEntry(profile: RefereeProfileRecord): RefereeDirectoryEntry {
    const liveStats = this.computeLiveRefereeActivityStats(profile);
    const evalRes = computeRefereeCertLevel(liveStats);
    const user = this.getUsersMap()[profile.bladerId];
    const primaryClubId = this.resolveUserPrimaryClubId(profile.bladerId);
    const primaryClub = primaryClubId
      ? this.getClubsArray().find((c) => c.clubId === primaryClubId) ?? null
      : null;

    return {
      bladerId: profile.bladerId,
      handle: user?.handle ?? profile.handle,
      displayName: user?.displayName ?? profile.displayName,
      primaryClubId,
      primaryClubName: primaryClub?.name ?? null,
      primaryClubTag: primaryClub?.tag ?? null,
      districts: [...profile.districts],
      languages: [...profile.languages],
      bio: profile.bio,
      certLevel: evalRes.level,
      disputeRate: Number(evalRes.disputeRate.toFixed(4)),
      isActiveWithin12Months: evalRes.isActiveWithin12Months,
      officiatedMatches: liveStats.officiatedMatches,
      officiatedTournaments: liveStats.officiatedTournaments,
      headJudgeEvents: liveStats.headJudgeEvents,
      disputedMatches: liveStats.disputedMatches,
      quizScorePct: liveStats.quizScorePct,
      lastOfficiatedAtIso: liveStats.lastOfficiatedAtIso,
      nextLevelProgress: evalRes.nextLevelProgress,
      rateCard: {
        ...profile.rateCard,
        settlementMode: 'OFFLINE_DIRECT_NON_CUSTODIAL',
      },
      settlementDisclaimer: REFEREE_SETTLEMENT_DISCLAIMER,
      certifiedAt: profile.certifiedAt ?? null,
    };
  }

  getRefereeQuiz(): {
    passThresholdPct: number;
    totalQuestions: number;
    certificationFeeHkd: 0;
    questions: Array<{
      id: string;
      topic: string;
      promptZh: string;
      optionsZh: readonly [string, string, string, string];
    }>;
  } {
    // STRICTLY strip `correctIndex` and `explanationZh` so answers cannot be scraped!
    return {
      passThresholdPct: REFEREE_QUIZ_PASS_THRESHOLD_PCT,
      totalQuestions: OFFICIAL_REFEREE_QUIZ.length,
      certificationFeeHkd: 0,
      questions: OFFICIAL_REFEREE_QUIZ.map((q) => ({
        id: q.id,
        topic: q.topic,
        promptZh: q.promptZh,
        optionsZh: q.optionsZh,
      })),
    };
  }

  listReferees(
    params: { district?: string; minLevel?: string; availableOnly?: boolean } = {},
  ): {
    total: number;
    certificationFeeHkd: 0;
    settlementDisclaimer: string;
    referees: RefereeDirectoryEntry[];
  } {
    const levelRank: Record<RefereeCertLevel, number> = {
      APPLICANT: 0,
      L1_TABLE: 1,
      L2_HEAD: 2,
      L3_WITNESS: 3,
    };

    let referees = this.getRefereeProfilesArray().map((p) => this.toRefereeDirectoryEntry(p));

    const districtFilter = params.district?.trim().toLowerCase();
    if (districtFilter && districtFilter !== 'all') {
      referees = referees.filter((r) =>
        r.districts.some((d) => d.toLowerCase().includes(districtFilter)),
      );
    }

    const minLevelUpper = params.minLevel?.trim().toUpperCase() as RefereeCertLevel | undefined;
    if (minLevelUpper && minLevelUpper in levelRank) {
      const minRank = levelRank[minLevelUpper];
      referees = referees.filter((r) => levelRank[r.certLevel] >= minRank);
    }

    if (params.availableOnly === true) {
      referees = referees.filter((r) => r.rateCard.availableForWitness);
    }

    referees.sort(
      (a, b) =>
        levelRank[b.certLevel] - levelRank[a.certLevel] ||
        b.officiatedMatches - a.officiatedMatches ||
        a.disputeRate - b.disputeRate,
    );

    return {
      total: referees.length,
      certificationFeeHkd: 0,
      settlementDisclaimer: REFEREE_SETTLEMENT_DISCLAIMER,
      referees,
    };
  }

  getMyRefereeDashboard(user: UserAccount): {
    profile: RefereeDirectoryEntry | null;
    nextLevelProgress: RefereeDirectoryEntry['nextLevelProgress'] | null;
    incomingBookings: WitnessBookingRecord[];
    outgoingBookings: WitnessBookingRecord[];
    certificationFeeHkd: 0;
    settlementDisclaimer: string;
  } {
    const raw = this.getRefereeProfilesArray().find((p) => p.bladerId === user.bladerId) ?? null;
    const profile = raw ? this.toRefereeDirectoryEntry(raw) : null;
    const allBookings = this.getWitnessBookingsArray();

    const incomingBookings = allBookings
      .filter((b) => b.refereeBladerId === user.bladerId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const outgoingBookings = allBookings
      .filter((b) => b.requesterBladerId === user.bladerId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return {
      profile,
      nextLevelProgress: profile?.nextLevelProgress ?? null,
      incomingBookings,
      outgoingBookings,
      certificationFeeHkd: 0,
      settlementDisclaimer: REFEREE_SETTLEMENT_DISCLAIMER,
    };
  }

  async applyReferee(
    user: UserAccount,
    body: {
      quizAnswers: number[];
      districts: string[];
      languages: string[];
      bio?: string;
      rateCard: Omit<RefereeRateCard, 'settlementMode'> & { settlementMode?: string };
    },
  ): Promise<{
    ok: true;
    feeHkd: 0;
    quizResult: ReturnType<typeof gradeRefereeQuiz>;
    profile: RefereeDirectoryEntry;
  }> {
    const cleanDistricts = body.districts
      .map((d) => sanitizeDisplayText(d, { maxLength: 80 }))
      .filter(Boolean);
    const cleanLanguages = body.languages
      .map((l) => sanitizeDisplayText(l, { maxLength: 32 }))
      .filter(Boolean);
    if (cleanDistricts.length === 0) {
      throw new HttpServiceError(
        400,
        'INVALID_DISPLAY_NAME',
        'At least one non-empty service district is required.',
      );
    }
    if (cleanLanguages.length === 0) {
      throw new HttpServiceError(
        400,
        'INVALID_DISPLAY_NAME',
        'At least one non-empty language is required.',
      );
    }
    const cleanBio = sanitizeDisplayText(body.bio ?? '', { maxLength: 500, allowNewlines: true });
    const cleanTravelNote =
      body.rateCard.travelNote !== undefined
        ? sanitizeDisplayText(body.rateCard.travelNote, { maxLength: 160 }) || undefined
        : undefined;

    const textToModerate = [cleanBio, cleanTravelNote ?? '']
      .filter(Boolean)
      .join('\n');
    await this.moderateCommunityTextOrThrow(user.bladerId, user.displayName, textToModerate);

    const quizResult = gradeRefereeQuiz(body.quizAnswers);
    const nowIso = new Date().toISOString();
    const rateCard: RefereeRateCard = {
      billingUnit: body.rateCard.billingUnit,
      amountHkd: body.rateCard.amountHkd,
      travelNote: cleanTravelNote,
      availableForWitness: body.rateCard.availableForWitness,
      settlementMode: 'OFFLINE_DIRECT_NON_CUSTODIAL',
    };

    const profiles = this.getRefereeProfilesArray();
    let existing = profiles.find((p) => p.bladerId === user.bladerId);
    if (existing) {
      existing.handle = user.handle;
      existing.displayName = user.displayName;
      existing.districts = cleanDistricts;
      existing.languages = cleanLanguages;
      existing.bio = body.bio !== undefined ? cleanBio : existing.bio;
      existing.rateCard = rateCard;
      existing.baseActivityStats = {
        ...existing.baseActivityStats,
        quizScorePct: Math.max(existing.baseActivityStats.quizScorePct, quizResult.scorePct),
      };
      if (quizResult.passed && !existing.quizPassedAt) {
        existing.quizPassedAt = nowIso;
      }
      if (quizResult.passed && !existing.certifiedAt) {
        existing.certifiedAt = nowIso;
      }
      existing.updatedAt = nowIso;
    } else {
      existing = {
        bladerId: user.bladerId,
        handle: user.handle,
        displayName: user.displayName,
        districts: cleanDistricts,
        languages: cleanLanguages,
        bio: cleanBio,
        rateCard,
        baseActivityStats: {
          officiatedMatches: 0,
          officiatedTournaments: 0,
          headJudgeEvents: 0,
          disputedMatches: 0,
          quizScorePct: quizResult.scorePct,
          lastOfficiatedAtIso: null,
        },
        quizPassedAt: quizResult.passed ? nowIso : null,
        certifiedAt: quizResult.passed ? nowIso : null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      profiles.push(existing);
    }

    this.persist();
    // Always derive certLevel server-side from verified stats & quiz score!
    const directoryEntry = this.toRefereeDirectoryEntry(existing);

    return {
      ok: true,
      feeHkd: 0,
      quizResult,
      profile: directoryEntry,
    };
  }

  updateRefereeRateCard(
    user: UserAccount,
    body: {
      billingUnit?: RefereeRateCard['billingUnit'];
      amountHkd?: number | null;
      travelNote?: string;
      availableForWitness?: boolean;
    },
  ): { ok: true; profile: RefereeDirectoryEntry } {
    const profile = this.getRefereeProfilesArray().find((p) => p.bladerId === user.bladerId);
    if (!profile) {
      throw new HttpServiceError(
        404,
        'REFEREE_PROFILE_NOT_FOUND',
        'No referee profile found for your account. Complete the free referee quiz first.',
      );
    }

    profile.rateCard = {
      billingUnit: body.billingUnit ?? profile.rateCard.billingUnit,
      amountHkd: body.amountHkd !== undefined ? body.amountHkd : profile.rateCard.amountHkd,
      travelNote:
        body.travelNote !== undefined
          ? sanitizeDisplayText(body.travelNote, { maxLength: 160 }) || undefined
          : profile.rateCard.travelNote,
      availableForWitness:
        body.availableForWitness !== undefined
          ? body.availableForWitness
          : profile.rateCard.availableForWitness,
      settlementMode: 'OFFLINE_DIRECT_NON_CUSTODIAL',
    };
    profile.updatedAt = new Date().toISOString();
    this.persist();

    return {
      ok: true,
      profile: this.toRefereeDirectoryEntry(profile),
    };
  }

  createWitnessBooking(
    user: UserAccount,
    body: {
      refereeBladerId: string;
      bookingKind: WitnessBookingKind;
      tournamentId?: string;
      opponentHandle?: string;
      eventName: string;
      venue: string;
      scheduledAt: string;
      estimatedHours?: number;
      feeSplitMode: WitnessFeeSplitMode;
      notes?: string;
    },
  ): { ok: true; booking: WitnessBookingRecord } {
    const refProfile = this.getRefereeProfilesArray().find(
      (p) => p.bladerId === body.refereeBladerId,
    );
    if (!refProfile) {
      throw new HttpServiceError(
        404,
        'REFEREE_NOT_FOUND',
        `Referee "${body.refereeBladerId}" not found in the certified registry.`,
      );
    }

    const refereePrimaryClubId = this.resolveUserPrimaryClubId(refProfile.bladerId);
    const requesterPrimaryClubId = this.resolveUserPrimaryClubId(user.bladerId);

    let tournament: TournamentRecord | null = null;
    if (body.tournamentId) {
      tournament = this.getTournamentOrThrow(body.tournamentId);
    }

    let opponentUser: UserAccount | null = null;
    if (body.opponentHandle?.trim()) {
      const oppKey = normalizeHandleInput(body.opponentHandle);
      opponentUser =
        Object.values(this.getUsersMap()).find((u) => u.handle.toLowerCase() === oppKey) ?? null;
    }

    const playerBladerIds: Array<string | null | undefined> = [];
    if (tournament) {
      for (const p of tournament.players) {
        playerBladerIds.push(this.resolvePlayerBladerId(tournament, p.playerId));
      }
      for (const w of tournament.waitlist ?? []) {
        playerBladerIds.push(w.bladerId);
      }
    }
    if (body.bookingKind === 'WITNESSED_CHALLENGE') {
      playerBladerIds.push(user.bladerId);
      if (opponentUser) playerBladerIds.push(opponentUser.bladerId);
    }

    // Hard COI check: organizer / requester self-booking / player / same club as tournament or challenger
    const organizerBladerId =
      refProfile.bladerId === user.bladerId
        ? user.bladerId
        : tournament?.organizerBladerId ?? user.bladerId;

    const challengerClubIds: Array<string | null | undefined> = [requesterPrimaryClubId];
    if (opponentUser) {
      challengerClubIds.push(this.resolveUserPrimaryClubId(opponentUser.bladerId));
    }

    const coi = checkWitnessBookingConflict({
      refereeBladerId: refProfile.bladerId,
      refereePrimaryClubId,
      organizerBladerId,
      playerBladerIds,
      tournamentClubId: tournament?.clubId ?? null,
      challengerClubIds,
    });

    if (!coi.ok) {
      throw new HttpServiceError(409, 'WITNESS_COI_VIOLATION', coi.message, {
        reason: coi.reason,
        refereeBladerId: refProfile.bladerId,
        refereePrimaryClubId,
        tournamentClubId: tournament?.clubId ?? null,
      });
    }

    const estimatedHours = Math.max(1, Math.min(12, body.estimatedHours ?? 2));
    let quotedFeeHkd: number | null = null;
    if (refProfile.rateCard.amountHkd !== null) {
      quotedFeeHkd =
        refProfile.rateCard.billingUnit === 'HOURLY'
          ? refProfile.rateCard.amountHkd * estimatedHours
          : refProfile.rateCard.billingUnit === 'PER_EVENT'
            ? refProfile.rateCard.amountHkd
            : null;
    }

    const nowIso = new Date().toISOString();
    const scheduledAtIso = this.normalizeStartsAtIso(body.scheduledAt, nowIso);
    const refUser = this.getUsersMap()[refProfile.bladerId];

    const booking: WitnessBookingRecord = {
      bookingId: `wb-${crypto.randomBytes(5).toString('hex')}`,
      bookingKind: body.bookingKind,
      requesterBladerId: user.bladerId,
      requesterHandle: user.handle,
      requesterDisplayName: user.displayName,
      refereeBladerId: refProfile.bladerId,
      refereeHandle: refUser?.handle ?? refProfile.handle,
      refereeDisplayName: refUser?.displayName ?? refProfile.displayName,
      tournamentId: tournament?.id ?? null,
      opponentBladerId: opponentUser?.bladerId ?? null,
      opponentHandle: opponentUser?.handle ?? (body.opponentHandle?.trim() || null),
      eventName: this.requireSanitizedDisplayName(
        body.eventName,
        { minLength: 1, maxLength: 160 },
        'eventName',
      ),
      venue: this.requireSanitizedDisplayName(body.venue, { minLength: 1, maxLength: 200 }, 'venue'),
      scheduledAt: scheduledAtIso,
      estimatedHours,
      feeSplitMode: body.feeSplitMode,
      quotedFeeHkd,
      settlementMode: 'OFFLINE_DIRECT_NON_CUSTODIAL',
      settlementDisclaimer: REFEREE_SETTLEMENT_DISCLAIMER,
      notes: sanitizeDisplayText(body.notes ?? '', { maxLength: 600, allowNewlines: true }),
      status: 'PENDING',
      responseNote: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.getWitnessBookingsArray().unshift(booking);
    this.persist();

    return { ok: true, booking };
  }

  respondWitnessBooking(
    user: UserAccount,
    bookingId: string,
    body: {
      action: 'ACCEPT' | 'DECLINE' | 'CANCEL' | 'COMPLETE_SETTLED';
      note?: string;
    },
  ): {
    ok: true;
    booking: WitnessBookingRecord;
    refereeProfile: RefereeDirectoryEntry | null;
    boundJudge: JudgeAssignment | null;
  } {
    const booking = this.getWitnessBookingsArray().find((b) => b.bookingId === bookingId);
    if (!booking) {
      throw new HttpServiceError(
        404,
        'BOOKING_NOT_FOUND',
        `Witness booking "${bookingId}" not found.`,
      );
    }

    const isTargetReferee = booking.refereeBladerId === user.bladerId;
    const isRequester = booking.requesterBladerId === user.bladerId;

    if (body.action === 'ACCEPT' || body.action === 'DECLINE') {
      if (!isTargetReferee) {
        throw new HttpServiceError(
          403,
          'REFEREE_ONLY_ACTION',
          'Only the invited referee can accept or decline this witness booking.',
        );
      }
      if (booking.status !== 'PENDING') {
        throw new HttpServiceError(
          409,
          'INVALID_BOOKING_TRANSITION',
          `Booking "${bookingId}" cannot be ${body.action} from status "${booking.status}".`,
        );
      }
    } else if (body.action === 'CANCEL') {
      if (!isTargetReferee && !isRequester) {
        throw new HttpServiceError(
          403,
          'BOOKING_FORBIDDEN',
          'Only the requester or invited referee can cancel this booking.',
        );
      }
      if (booking.status === 'COMPLETED_SETTLED' || booking.status === 'DECLINED') {
        throw new HttpServiceError(
          409,
          'INVALID_BOOKING_TRANSITION',
          `Cannot cancel booking in status "${booking.status}".`,
        );
      }
    } else if (body.action === 'COMPLETE_SETTLED') {
      if (!isTargetReferee && !isRequester) {
        throw new HttpServiceError(
          403,
          'BOOKING_FORBIDDEN',
          'Only the requester or invited referee can confirm offline settlement completion.',
        );
      }
      if (booking.status !== 'ACCEPTED') {
        throw new HttpServiceError(
          409,
          'BOOKING_NOT_ACCEPTED',
          `Booking must be ACCEPTED before marking COMPLETE_SETTLED (current: "${booking.status}").`,
        );
      }
    }

    const nowIso = new Date().toISOString();
    let boundJudge: JudgeAssignment | null = null;

    if (body.action === 'ACCEPT') {
      booking.status = 'ACCEPTED';
      // Auto-bind referee into tournament.judges as WITNESS_REFEREE so it appears in managed[]!
      if (booking.tournamentId) {
        const t = this.store.tournaments[booking.tournamentId];
        if (t) {
          if (!t.judges || t.judges.length === 0) {
            t.judges = buildDefaultJudges(t.createdAt, t.organizerBladerId ?? null);
          }
          const existingJudge = t.judges.find(
            (j) => j.bladerId === booking.refereeBladerId && j.role === 'WITNESS_REFEREE',
          );
          if (existingJudge) {
            boundJudge = existingJudge;
          } else {
            boundJudge = {
              judgeId: `judge-witness-${booking.bookingId.slice(-6)}`,
              displayName: `見證裁判 ${booking.refereeDisplayName}`,
              role: 'WITNESS_REFEREE',
              assignedTables: 'ALL',
              joinedAt: nowIso,
              isAlsoPlayer: false,
              bladerId: booking.refereeBladerId,
            };
            t.judges.push(boundJudge);
            t.updatedAt = nowIso;
          }
        }
      }
    } else if (body.action === 'DECLINE') {
      booking.status = 'DECLINED';
    } else if (body.action === 'CANCEL') {
      booking.status = 'CANCELLED';
    } else if (body.action === 'COMPLETE_SETTLED') {
      booking.status = 'COMPLETED_SETTLED';
      const refProfile = this.getRefereeProfilesArray().find(
        (p) => p.bladerId === booking.refereeBladerId,
      );
      if (refProfile) {
        refProfile.baseActivityStats = {
          ...refProfile.baseActivityStats,
          officiatedMatches:
            refProfile.baseActivityStats.officiatedMatches +
            (booking.bookingKind === 'TOURNAMENT_WITNESS' ? 6 : 1),
          officiatedTournaments:
            refProfile.baseActivityStats.officiatedTournaments +
            (booking.bookingKind === 'TOURNAMENT_WITNESS' ? 1 : 0),
          lastOfficiatedAtIso: nowIso,
        };
        refProfile.updatedAt = nowIso;
      }
    }

    if (body.note !== undefined) {
      booking.responseNote = body.note.trim() || null;
    }
    booking.updatedAt = nowIso;
    this.persist();

    const refProfile = this.getRefereeProfilesArray().find(
      (p) => p.bladerId === booking.refereeBladerId,
    );

    return {
      ok: true,
      booking,
      refereeProfile: refProfile ? this.toRefereeDirectoryEntry(refProfile) : null,
      boundJudge,
    };
  }

  // ============================================================================
  // v9 Cross-Platform Account Linking (Email <-> WeChat Unified bladerId)
  // ============================================================================

  private getAccountLinkCodesMap(): Record<string, AccountLinkCodeRecord> {
    if (!this.store.accountLinkCodes) {
      this.store.accountLinkCodes = {};
    }
    return this.store.accountLinkCodes;
  }

  generateAccountLinkCode(
    user: UserAccount,
    nowMs: number = Date.now(),
  ): {
    ok: true;
    code: string;
    expiresAt: string;
    primaryBladerId: string;
    primaryHandle: string;
    primaryEmail: string;
    hasWechatBound: boolean;
  } {
    const codes = this.getAccountLinkCodesMap();

    // Invalidate any previous unused codes issued by this user
    for (const [existingCode, rec] of Object.entries(codes)) {
      if (rec.issuerBladerId === user.bladerId && !rec.consumedAt) {
        delete codes[existingCode];
      }
    }

    let code = generateSixDigitOtp();
    let attempts = 0;
    while (codes[code] && attempts < 20) {
      code = generateSixDigitOtp();
      attempts += 1;
    }

    const createdAt = new Date(nowMs).toISOString();
    const expiresAtMs = nowMs + ACCOUNT_LINK_CODE_TTL_MS;
    const expiresAt = new Date(expiresAtMs).toISOString();

    codes[code] = {
      code,
      issuerBladerId: user.bladerId,
      createdAt,
      expiresAt,
      expiresAtMs,
      consumedAt: null,
      consumedByBladerId: null,
    };

    this.persist();

    return {
      ok: true,
      code,
      expiresAt,
      primaryBladerId: user.bladerId,
      primaryHandle: user.handle,
      primaryEmail: user.email,
      hasWechatBound: Boolean(user.wechatOpenId),
    };
  }

  claimAccountLinkCode(
    claimant: UserAccount,
    input: { code: string },
    nowMs: number = Date.now(),
  ): {
    ok: true;
    user: AuthUserDto;
    mergedFromBladerId: string;
    unified: true;
  } {
    const normalizedCode = input.code.trim();
    const codes = this.getAccountLinkCodesMap();
    const rec = codes[normalizedCode];
    if (!rec || rec.consumedAt) {
      throw new HttpServiceError(
        404,
        'INVALID_LINK_CODE',
        'Account link code is invalid or has already been used.',
      );
    }

    if (nowMs > rec.expiresAtMs) {
      throw new HttpServiceError(
        410,
        'LINK_CODE_EXPIRED',
        'Account link code has expired. Generate a fresh 6-digit code and try again.',
      );
    }

    const users = this.getUsersMap();
    const issuer = users[rec.issuerBladerId];
    if (!issuer) {
      throw new HttpServiceError(
        404,
        'INVALID_LINK_CODE',
        'Account link code issuer no longer exists.',
      );
    }

    if (issuer.bladerId === claimant.bladerId) {
      throw new HttpServiceError(
        409,
        'CANNOT_LINK_SELF',
        'Cannot link an account to itself. Sign in with your second platform account to claim this code.',
      );
    }

    if (
      issuer.wechatOpenId &&
      claimant.wechatOpenId &&
      issuer.wechatOpenId !== claimant.wechatOpenId
    ) {
      throw new HttpServiceError(
        409,
        'WECHAT_ALREADY_BOUND',
        'Both accounts already have different WeChat identities bound.',
      );
    }

    const issuerSynthetic = isWechatSyntheticEmail(issuer.email);
    const claimantSynthetic = isWechatSyntheticEmail(claimant.email);

    let primary: UserAccount;
    let secondary: UserAccount;
    if (!issuerSynthetic && claimantSynthetic) {
      primary = issuer;
      secondary = claimant;
    } else if (issuerSynthetic && !claimantSynthetic) {
      primary = claimant;
      secondary = issuer;
    } else {
      // Both real emails (or both synthetic): code issuer survives
      primary = issuer;
      secondary = claimant;
    }

    const nowIso = new Date(nowMs).toISOString();
    const fromId = secondary.bladerId;
    const toId = primary.bladerId;

    // 1. Merge user account fields cleanly onto surviving primary account
    primary.wechatOpenId = primary.wechatOpenId ?? secondary.wechatOpenId ?? null;
    primary.linkedPlayerIds = [
      ...new Set([...primary.linkedPlayerIds, ...secondary.linkedPlayerIds]),
    ];

    const hiddenMap = new Map<string, HiddenEventRef>();
    for (const ref of [...(primary.hiddenEventRefs ?? []), ...(secondary.hiddenEventRefs ?? [])]) {
      hiddenMap.set(`${ref.tournamentId}:${ref.scope}`, ref);
    }
    primary.hiddenEventRefs = [...hiddenMap.values()];

    const garageById = new Map<string, SavedLoadout>();
    for (const loadout of [...primary.garage, ...secondary.garage]) {
      if (!garageById.has(loadout.loadoutId)) {
        garageById.set(loadout.loadoutId, loadout);
      }
    }
    primary.garage = [...garageById.values()];

    const passkeyById = new Map(primary.passkeyCredentials.map((c) => [c.credentialId, c]));
    for (const cred of secondary.passkeyCredentials) {
      if (!passkeyById.has(cred.credentialId)) {
        passkeyById.set(cred.credentialId, cred);
      }
    }
    primary.passkeyCredentials = [...passkeyById.values()];

    primary.glickoRatingHistory = [
      ...primary.glickoRatingHistory,
      ...secondary.glickoRatingHistory,
    ].sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));

    const prevHandles = new Set<string>([
      ...primary.previousHandles,
      ...secondary.previousHandles,
      secondary.handle,
    ]);
    prevHandles.delete(primary.handle);
    primary.previousHandles = [...prevHandles];

    primary.catalogContributorCount =
      (primary.catalogContributorCount ?? 0) + (secondary.catalogContributorCount ?? 0);
    primary.seasonalCommunityPoints =
      (primary.seasonalCommunityPoints ?? 0) + (secondary.seasonalCommunityPoints ?? 0);
    if (!primary.primaryClubId && secondary.primaryClubId) {
      primary.primaryClubId = secondary.primaryClubId;
      primary.primaryClubChangedAt = secondary.primaryClubChangedAt ?? null;
    }
    primary.updatedAt = nowIso;

    // 2. Re-point all tournament organizer, player, waitlist, judge, officiation & ops audit refs
    const fromOrgId = `org-user-${fromId}`;
    const toOrgId = `org-user-${toId}`;
    if (this.store.organizers?.[fromOrgId]) {
      if (!this.store.organizers[toOrgId]) {
        const fromOrg = this.store.organizers[fromOrgId]!;
        this.store.organizers[toOrgId] = {
          ...fromOrg,
          organizerId: toOrgId,
          displayName: primary.displayName,
          name: primary.displayName,
          handle: primary.handle.startsWith('@') ? primary.handle : `@${primary.handle}`,
        };
      }
      delete this.store.organizers[fromOrgId];
    }

    for (const t of Object.values(this.store.tournaments)) {
      let touched = false;
      if (t.organizerId === fromOrgId && this.store.organizers?.[toOrgId]) {
        t.organizerId = toOrgId;
        if (t.pinId && this.store.globePins[t.pinId]) {
          this.store.globePins[t.pinId] = {
            ...this.store.globePins[t.pinId]!,
            organizerId: toOrgId,
            organizerName: this.store.organizers[toOrgId]!.name,
          };
        }
        touched = true;
      }
      if (t.organizerBladerId === fromId) {
        t.organizerBladerId = toId;
        touched = true;
      }
      for (const p of t.players) {
        if (p.bladerId === fromId) {
          p.bladerId = toId;
          touched = true;
        }
        if (p.userId === fromId) {
          p.userId = toId;
          touched = true;
        }
      }
      for (const w of t.waitlist ?? []) {
        if (w.bladerId === fromId) {
          w.bladerId = toId;
          touched = true;
        }
      }
      for (const j of t.judges ?? []) {
        if (j.bladerId === fromId) {
          j.bladerId = toId;
          touched = true;
        }
      }
      for (const ledger of Object.values(t.matchLedgers)) {
        if (ledger.officiatedByBladerId === fromId) {
          ledger.officiatedByBladerId = toId;
          touched = true;
        }
      }
      for (const trm of t.timedRankedMatches ?? []) {
        if (trm.officiatedByBladerId === fromId) {
          trm.officiatedByBladerId = toId;
          touched = true;
        }
      }
      for (const corr of t.correctionRequests ?? []) {
        if (corr.originalScorerBladerId === fromId) {
          corr.originalScorerBladerId = toId;
          touched = true;
        }
      }
      for (const audit of t.opsAuditLog ?? []) {
        if (audit.actorBladerId === fromId) {
          audit.actorBladerId = toId;
          touched = true;
        }
      }
      if (touched) {
        t.updatedAt = nowIso;
      }
    }

    // 3. Re-point club founder, memberships (deduplicating (clubId, bladerId) PK), announcements & join requests
    for (const club of this.store.clubs ?? []) {
      if (club.founderBladerId === fromId) {
        club.founderBladerId = toId;
        club.updatedAt = nowIso;
      }
    }
    const clubMembers = this.store.clubMembers ?? [];
    const rolePriority: Record<ClubRole, number> = {
      FOUNDER: 3,
      OFFICER: 2,
      MEMBER: 1,
    };
    const mergedMembers: ClubMemberRecord[] = [];
    const existingPrimaryClubs = new Map<string, ClubMemberRecord>();
    for (const m of clubMembers) {
      if (m.bladerId === toId) {
        existingPrimaryClubs.set(m.clubId, m);
      }
    }
    const primaryHasPrimaryClub = [...existingPrimaryClubs.values()].some((m) => m.isPrimaryClub);
    for (const m of clubMembers) {
      if (m.bladerId !== fromId) {
        mergedMembers.push(m);
        continue;
      }
      const existing = existingPrimaryClubs.get(m.clubId);
      if (existing) {
        if (rolePriority[m.role] > rolePriority[existing.role]) {
          existing.role = m.role;
        }
        existing.activeEventsLast90d = Math.max(
          existing.activeEventsLast90d,
          m.activeEventsLast90d,
        );
        existing.isPrimaryClub = existing.isPrimaryClub || (!primaryHasPrimaryClub && m.isPrimaryClub);
      } else {
        const repointed: ClubMemberRecord = {
          ...m,
          bladerId: toId,
          isPrimaryClub: primaryHasPrimaryClub ? false : m.isPrimaryClub,
        };
        existingPrimaryClubs.set(repointed.clubId, repointed);
        mergedMembers.push(repointed);
      }
    }
    this.store.clubMembers = mergedMembers;

    for (const ann of this.store.clubAnnouncements ?? []) {
      if (ann.authorBladerId === fromId) {
        ann.authorBladerId = toId;
      }
    }
    for (const req of this.store.clubJoinRequests ?? []) {
      if (req.bladerId === fromId) {
        req.bladerId = toId;
      }
      if (req.reviewedByBladerId === fromId) {
        req.reviewedByBladerId = toId;
      }
    }

    // 4. Re-point referee profiles (deduplicating bladerId PK) & witness bookings
    const refProfiles = this.store.refereeProfiles ?? [];
    const primaryRef = refProfiles.find((r) => r.bladerId === toId);
    const secondaryRefIdx = refProfiles.findIndex((r) => r.bladerId === fromId);
    if (secondaryRefIdx >= 0) {
      const secondaryRef = refProfiles[secondaryRefIdx]!;
      if (primaryRef) {
        primaryRef.baseActivityStats = {
          officiatedMatches:
            primaryRef.baseActivityStats.officiatedMatches +
            secondaryRef.baseActivityStats.officiatedMatches,
          officiatedTournaments:
            primaryRef.baseActivityStats.officiatedTournaments +
            secondaryRef.baseActivityStats.officiatedTournaments,
          headJudgeEvents:
            primaryRef.baseActivityStats.headJudgeEvents +
            secondaryRef.baseActivityStats.headJudgeEvents,
          disputedMatches:
            primaryRef.baseActivityStats.disputedMatches +
            secondaryRef.baseActivityStats.disputedMatches,
          quizScorePct: Math.max(
            primaryRef.baseActivityStats.quizScorePct,
            secondaryRef.baseActivityStats.quizScorePct,
          ),
          lastOfficiatedAtIso:
            primaryRef.baseActivityStats.lastOfficiatedAtIso &&
            secondaryRef.baseActivityStats.lastOfficiatedAtIso
              ? primaryRef.baseActivityStats.lastOfficiatedAtIso >=
                secondaryRef.baseActivityStats.lastOfficiatedAtIso
                ? primaryRef.baseActivityStats.lastOfficiatedAtIso
                : secondaryRef.baseActivityStats.lastOfficiatedAtIso
              : (primaryRef.baseActivityStats.lastOfficiatedAtIso ??
                secondaryRef.baseActivityStats.lastOfficiatedAtIso),
        };
        primaryRef.updatedAt = nowIso;
        refProfiles.splice(secondaryRefIdx, 1);
      } else {
        secondaryRef.bladerId = toId;
        secondaryRef.handle = primary.handle;
        secondaryRef.displayName = primary.displayName;
        secondaryRef.updatedAt = nowIso;
      }
    }

    for (const booking of this.store.witnessBookings ?? []) {
      if (booking.requesterBladerId === fromId) {
        booking.requesterBladerId = toId;
        booking.requesterHandle = primary.handle;
        booking.requesterDisplayName = primary.displayName;
      }
      if (booking.refereeBladerId === fromId) {
        booking.refereeBladerId = toId;
        booking.refereeHandle = primary.handle;
        booking.refereeDisplayName = primary.displayName;
      }
      if (booking.opponentBladerId === fromId) {
        booking.opponentBladerId = toId;
        booking.opponentHandle = primary.handle;
      }
    }

    // 5. Re-point discussions, stores, sparring beacons, UGC records
    for (const post of this.store.discussions) {
      if (post.authorId === fromId) {
        post.authorId = toId;
      }
    }
    for (const store of this.store.stores ?? []) {
      if (store.submittedByBladerId === fromId) {
        store.submittedByBladerId = toId;
      }
    }
    for (const beacon of this.store.sparringBeacons ?? []) {
      if (beacon.hostBladerId === fromId) {
        beacon.hostBladerId = toId;
        beacon.hostHandle = primary.handle;
        beacon.hostDisplayName = primary.displayName;
      }
    }

    // 6. Re-point ALL active sessions of the merged secondary account to surviving primary bladerId
    const sessions = this.getSessionsMap();
    for (const session of Object.values(sessions)) {
      if (session.bladerId === fromId) {
        session.bladerId = toId;
      }
    }

    // 7. Mark code consumed, remove other unused codes from merged account, delete secondary user
    rec.consumedAt = nowIso;
    rec.consumedByBladerId = claimant.bladerId;
    for (const [otherCode, otherRec] of Object.entries(codes)) {
      if (otherCode !== normalizedCode && otherRec.issuerBladerId === fromId && !otherRec.consumedAt) {
        delete codes[otherCode];
      }
    }
    delete users[fromId];

    this.persist();

    return {
      ok: true,
      user: toAuthUserDto(primary),
      mergedFromBladerId: fromId,
      unified: true,
    };
  }

  // ============================================================================
  // v9 Reversible Tournament Ops (Forfeit, Edit Score, Rollbacks, Bracket Swap)
  // ============================================================================

  private appendOpsAuditEntry(
    t: TournamentRecord,
    actor: UserAccount,
    entry: {
      type: OpsAuditEntryType;
      summary: string;
      matchId?: string | null;
      affectedMatchIds?: string[];
      reason?: string | null;
      createdAt?: string;
    },
  ): OpsAuditEntry {
    const record: OpsAuditEntry = {
      auditId: `ops_${crypto.randomBytes(6).toString('hex')}`,
      type: entry.type,
      actorBladerId: actor.bladerId,
      actorHandle: actor.handle,
      summary: entry.summary,
      matchId: entry.matchId ?? null,
      ...(entry.affectedMatchIds !== undefined
        ? { affectedMatchIds: entry.affectedMatchIds }
        : {}),
      reason: entry.reason ?? null,
      createdAt: entry.createdAt ?? new Date().toISOString(),
    };
    if (!t.opsAuditLog) t.opsAuditLog = [];
    t.opsAuditLog.push(record);
    return record;
  }

  private resolveTournamentMatchTarget(
    t: TournamentRecord,
    matchId: string,
  ):
    | {
        kind: 'SWISS';
        roundRec: SwissRoundRecord;
        pairing: SwissPairing;
        existingResult: SwissMatchResult | null;
        p1Id: string;
        p2Id: string;
        tableNumber: number;
        roundLabel: string;
        targetScore: number;
      }
    | {
        kind: 'ROUND_ROBIN';
        roundRec: RoundRobinRound;
        pairing: RoundRobinRound['pairings'][number];
        existingResult: RoundRobinMatchResult | null;
        p1Id: string;
        p2Id: string;
        tableNumber: number;
        roundLabel: string;
        targetScore: number;
      }
    | {
        kind: 'TIMED_RANKED';
        activeMatch: TimedRankedActiveMatch | null;
        completedMatch: TimedRankedMatchRecord | null;
        p1Id: string;
        p2Id: string;
        tableNumber: number;
        roundLabel: string;
        targetScore: number;
      }
    | {
        kind: 'TOPCUT';
        node: BracketMatchNode;
        p1Id: string;
        p2Id: string;
        tableNumber: number | undefined;
        roundLabel: string;
        targetScore: number;
      } {
    // 1. Swiss (searches ALL rounds including past rounds!)
    for (const roundRec of t.swissRoundRecords) {
      const pairing = roundRec.pairings.find((p) => p.matchId === matchId);
      if (pairing) {
        if (pairing.isBye || pairing.p2Id === null) {
          throw new HttpServiceError(
            409,
            'CANNOT_MODIFY_BYE',
            `Match "${matchId}" is a Swiss BYE and cannot be forfeited or score-edited.`,
          );
        }
        const existingResult = roundRec.results.find((r) => r.matchId === matchId) ?? null;
        const ledger = t.matchLedgers[matchId];
        return {
          kind: 'SWISS',
          roundRec,
          pairing,
          existingResult,
          p1Id: pairing.p1Id,
          p2Id: pairing.p2Id,
          tableNumber: pairing.tableNumber,
          roundLabel: `Swiss Round ${roundRec.round} - Table ${pairing.tableNumber}`,
          targetScore: resolvePhaseTargetScore(
            t.matchFormat,
            'SWISS',
            ledger?.config.targetScore ?? 4,
          ),
        };
      }
    }

    // 2. Round Robin
    for (const roundRec of t.roundRobinRounds ?? []) {
      const pairing = roundRec.pairings.find((p) => p.matchId === matchId);
      if (pairing) {
        const existingResult =
          (t.roundRobinResults ?? []).find((r) => r.matchId === matchId) ?? null;
        return {
          kind: 'ROUND_ROBIN',
          roundRec,
          pairing,
          existingResult,
          p1Id: pairing.p1Id,
          p2Id: pairing.p2Id,
          tableNumber: pairing.tableNumber,
          roundLabel: `單循環 第 ${roundRec.round} 輪 · 桌號 #${pairing.tableNumber}`,
          targetScore: resolvePhaseTargetScore(
            t.matchFormat,
            'ROUND_ROBIN',
            pairing.targetScore ?? 4,
          ),
        };
      }
    }

    // 3. Timed Ranked (active or already recorded)
    const activeMatch =
      (t.timedRankedActiveMatches ?? []).find((m) => m.matchId === matchId) ?? null;
    const completedMatch =
      (t.timedRankedMatches ?? []).find((m) => m.matchId === matchId) ?? null;
    if (activeMatch || completedMatch) {
      const ledger = t.matchLedgers[matchId];
      const p1Id = activeMatch?.p1Id ?? completedMatch!.p1Id;
      const p2Id = activeMatch?.p2Id ?? completedMatch!.p2Id;
      const tableNumber = activeMatch?.tableNumber ?? ledger?.tableNumber ?? 1;
      return {
        kind: 'TIMED_RANKED',
        activeMatch,
        completedMatch,
        p1Id,
        p2Id,
        tableNumber,
        roundLabel:
          ledger?.roundLabel ??
          (completedMatch ? `排位賽 #${completedMatch.sequence}` : `排位賽 · 桌號 #${tableNumber}`),
        targetScore: resolvePhaseTargetScore(
          t.matchFormat,
          'TIMED_RANKED',
          ledger?.config.targetScore ?? 4,
        ),
      };
    }

    // 4. Top Cut Bracket
    const node = t.topCutBracket?.matches[matchId];
    if (node) {
      if (!node.p1Id || !node.p2Id || node.status === 'SKIPPED') {
        throw new HttpServiceError(
          409,
          'MATCH_NOT_READY',
          `Top Cut match "${matchId}" does not have two active participants assigned.`,
        );
      }
      const ledger = t.matchLedgers[matchId];
      const tableNumber = ledger ? this.resolveLedgerTableNumber(t, ledger) : undefined;
      return {
        kind: 'TOPCUT',
        node,
        p1Id: node.p1Id,
        p2Id: node.p2Id,
        tableNumber,
        roundLabel: node.roundLabel,
        targetScore: resolvePhaseTargetScore(
          t.matchFormat,
          'TOPCUT',
          ledger?.config.targetScore ?? 4,
        ),
      };
    }

    throw new HttpServiceError(
      404,
      'MATCH_NOT_FOUND',
      `Match "${matchId}" not found in tournament "${t.id}".`,
    );
  }

  private ensureMatchLedger(
    t: TournamentRecord,
    params: {
      matchId: string;
      phase: 'SWISS' | 'TOPCUT' | 'TIMED_RANKED' | 'ROUND_ROBIN';
      round: number;
      roundLabel: string;
      tableNumber?: number;
      p1Id: string;
      p2Id: string;
      targetScore: number;
    },
  ): MatchLedgerRecord {
    const existing = t.matchLedgers[params.matchId];
    if (
      existing &&
      existing.config.p1Id === params.p1Id &&
      existing.config.p2Id === params.p2Id
    ) {
      return existing;
    }

    const regMap = new Map(t.deckRegistrations.map((r) => [r.playerId, r]));
    const p1Reg = regMap.get(params.p1Id);
    const p2Reg = regMap.get(params.p2Id);
    const p1SnapId =
      params.phase === 'TOPCUT'
        ? (p1Reg?.phase2Snapshot?.snapshotId ?? p1Reg?.phase1Snapshot?.snapshotId ?? `snap-${params.p1Id}`)
        : (p1Reg?.phase1Snapshot?.snapshotId ?? `snap-${params.p1Id}`);
    const p2SnapId =
      params.phase === 'TOPCUT'
        ? (p2Reg?.phase2Snapshot?.snapshotId ?? p2Reg?.phase1Snapshot?.snapshotId ?? `snap-${params.p2Id}`)
        : (p2Reg?.phase1Snapshot?.snapshotId ?? `snap-${params.p2Id}`);

    const ledger: MatchLedgerRecord = {
      matchId: params.matchId,
      phase: params.phase,
      round: params.round,
      roundLabel: params.roundLabel,
      ...(params.tableNumber !== undefined ? { tableNumber: params.tableNumber } : {}),
      config: {
        matchId: params.matchId,
        p1Id: params.p1Id,
        p2Id: params.p2Id,
        p1DeckSnapshotId: p1SnapId,
        p2DeckSnapshotId: p2SnapId,
        targetScore: params.targetScore,
      },
      events: [],
    };
    t.matchLedgers[params.matchId] = ledger;
    return ledger;
  }

  private formatPlayerLabel(t: TournamentRecord, playerId: string): string {
    const p = t.players.find((x) => x.playerId === playerId);
    return p ? p.name : playerId;
  }

  forfeitTournamentMatch(
    tournamentId: string,
    matchId: string,
    body: {
      absentSide: ForfeitSide;
      dropAbsentPlayer?: boolean;
      reason?: string;
      judgeId?: string;
    },
    sessionUser: UserAccount,
  ): TournamentDetailResponse & {
    ok: true;
    matchId: string;
    isForfeit: true;
    absentSide: ForfeitSide;
    droppedPlayerIds: string[];
    auditEntry: OpsAuditEntry;
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    const resolved = this.resolveTournamentMatchTarget(t, matchId);

    // 1. Self-match COI check first (always 403)
    this.assertNoRefereeSelfMatchConflict(t, resolved.p1Id, resolved.p2Id, undefined, sessionUser);

    // 2. Verify Organizer / Head Judge / authorized table judge permission
    const effectiveJudge = this.resolveAndAssertJudgePermission(
      t,
      sessionUser,
      body.judgeId,
      resolved.tableNumber,
    );

    // 3. Re-check COI on effective judge binding
    const officiatedByBladerId =
      this.assertNoRefereeSelfMatchConflict(
        t,
        resolved.p1Id,
        resolved.p2Id,
        effectiveJudge.judgeId,
        sessionUser,
      ) ?? sessionUser.bladerId;

    const cleanReason = body.reason
      ? sanitizeDisplayText(body.reason, { maxLength: 500 }) || null
      : null;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const targetScore = resolved.targetScore;
    let winnerId: string | null = null;
    let winnerSide: MatchSide | null = null;
    let p1Score = 0;
    let p2Score = 0;
    let absentPlayerIds: string[] = [];

    if (body.absentSide === 'P1') {
      winnerId = resolved.p2Id;
      winnerSide = 'P2';
      p1Score = 0;
      p2Score = targetScore;
      absentPlayerIds = [resolved.p1Id];
    } else if (body.absentSide === 'P2') {
      winnerId = resolved.p1Id;
      winnerSide = 'P1';
      p1Score = targetScore;
      p2Score = 0;
      absentPlayerIds = [resolved.p2Id];
    } else {
      winnerId = null;
      winnerSide = null;
      p1Score = 0;
      p2Score = 0;
      absentPlayerIds = [resolved.p1Id, resolved.p2Id];
    }

    // Validate Top Cut state before mutating player drop flags
    if (resolved.kind === 'TOPCUT') {
      if (resolved.node.status === 'COMPLETED') {
        throw new HttpServiceError(
          409,
          'MATCH_ALREADY_COMPLETED',
          `Top Cut match "${matchId}" is already completed; edit its score instead.`,
        );
      }
      if (resolved.node.status !== 'READY' && resolved.node.status !== 'IN_PROGRESS') {
        throw new HttpServiceError(
          409,
          'MATCH_NOT_READY',
          `Top Cut match "${matchId}" cannot be forfeited in status "${resolved.node.status}".`,
        );
      }
    }

    // Drop absent player(s) when dropAbsentPlayer !== false (BEFORE Swiss auto-pairing!)
    const shouldDrop = body.dropAbsentPlayer !== false;
    const droppedPlayerIds: string[] = [];
    if (shouldDrop) {
      const dropRound =
        resolved.kind === 'SWISS'
          ? resolved.roundRec.round
          : resolved.kind === 'TIMED_RANKED'
            ? (t.timedRankedMatches?.length ?? 0)
            : Math.max(0, t.currentSwissRound);

      for (const pid of absentPlayerIds) {
        const player = t.players.find((p) => p.playerId === pid);
        if (!player) continue;
        if (player.droppedAfterRound === null) {
          player.droppedAfterRound = dropRound;
          player.dropReason = cleanReason ?? 'Forfeit / No-show';
        }
        droppedPlayerIds.push(pid);

        if (t.entryStage === 'TIMED_RANKED_TO_TOPCUT' || t.timedRankedQueue) {
          if (!t.timedRankedQueue) t.timedRankedQueue = {};
          t.timedRankedQueue[pid] = {
            status: 'DROPPED',
            queuedAtMs: null,
            activeMatchId: null,
            activeTableNumber: null,
          };
        }
      }
    }

    // Record walkover in match ledger using JUDGE_OVERRIDE + MATCH_CONFIRMED (zero fake bouts, zero Glicko delta)
    const roundNum =
      resolved.kind === 'SWISS'
        ? resolved.roundRec.round
        : resolved.kind === 'ROUND_ROBIN'
          ? resolved.roundRec.round
          : resolved.kind === 'TOPCUT'
            ? resolved.node.round
            : (resolved.completedMatch?.sequence ??
              (t.timedRankedMatches?.reduce((max, m) => Math.max(max, m.sequence), 0) ?? 0) + 1);

    const ledger = this.ensureMatchLedger(t, {
      matchId,
      phase: resolved.kind,
      round: roundNum,
      roundLabel: resolved.roundLabel,
      tableNumber: resolved.tableNumber,
      p1Id: resolved.p1Id,
      p2Id: resolved.p2Id,
      targetScore,
    });

    ledger.events = [
      {
        eventId: `${matchId}-forfeit-${nowMs}`,
        seq: 1,
        matchId,
        timestamp: nowIso,
        actorId: effectiveJudge.judgeId,
        type: 'JUDGE_OVERRIDE',
        p1Score,
        p2Score,
        winnerSide,
        reason: cleanReason ?? `Walkover / Forfeit (${body.absentSide} absent)`,
      },
      {
        eventId: `${matchId}-forfeit-confirm-${nowMs}`,
        seq: 2,
        matchId,
        timestamp: new Date(nowMs + 1).toISOString(),
        actorId: effectiveJudge.judgeId,
        type: 'MATCH_CONFIRMED',
        confirmedByRole: effectiveJudge.role === 'HEAD_JUDGE' ? 'HEAD_JUDGE' : 'JUDGE',
      },
    ];
    ledger.isForfeit = true;
    ledger.forfeitSide = body.absentSide;
    ledger.forfeitReason = cleanReason;
    ledger.officiatedByBladerId = officiatedByBladerId;

    // Apply phase-specific match result & advancement (NO applyGlickoMatchOutcome — FIDE walkover semantics!)
    let bracketUpdated = false;
    if (resolved.kind === 'SWISS') {
      const resultObj: SwissMatchResult = {
        matchId,
        round: resolved.roundRec.round,
        p1Id: resolved.p1Id,
        p2Id: resolved.p2Id,
        winnerId,
        p1Points: p1Score,
        p2Points: p2Score,
        isBye: false,
        isForfeit: true,
        forfeitSide: body.absentSide,
        forfeitReason: cleanReason,
      };
      const existingIdx = resolved.roundRec.results.findIndex((r) => r.matchId === matchId);
      if (existingIdx >= 0) {
        resolved.roundRec.results[existingIdx] = resultObj;
      } else {
        resolved.roundRec.results.push(resultObj);
      }

      this.releaseStadiumForMatch(t, matchId);

      const nonByePairings = resolved.roundRec.pairings.filter((p) => !p.isBye && p.p2Id !== null);
      const completedIds = new Set(resolved.roundRec.results.map((r) => r.matchId));
      const roundCompleted = nonByePairings.every((p) => completedIds.has(p.matchId));

      if (roundCompleted) {
        resolved.roundRec.status = 'COMPLETED';
        if (
          resolved.roundRec.round === t.currentSwissRound &&
          t.currentSwissRound < t.swissRounds
        ) {
          this.pairAndDispatchNextSwissRound(t);
        }
      } else if (resolved.roundRec.round === t.currentSwissRound) {
        const remaining = nonByePairings.filter((p) => !completedIds.has(p.matchId));
        t.stadiums = dispatchNextMatches(
          t.stadiums,
          remaining.map((p) => ({
            matchId: p.matchId,
            p1Id: p.p1Id,
            p2Id: p.p2Id!,
            priority: 50 - p.tableNumber,
            readySinceIso: nowIso,
          })),
          nowIso,
        ).stadiums;
      }
    } else if (resolved.kind === 'ROUND_ROBIN') {
      if (!t.roundRobinResults) t.roundRobinResults = [];
      const rrObj: RoundRobinMatchResult = {
        matchId,
        round: resolved.roundRec.round,
        p1Id: resolved.p1Id,
        p2Id: resolved.p2Id,
        winnerId,
        p1Points: p1Score,
        p2Points: p2Score,
        isForfeit: true,
        forfeitSide: body.absentSide,
        forfeitReason: cleanReason,
      };
      const existingIdx = t.roundRobinResults.findIndex((r) => r.matchId === matchId);
      if (existingIdx >= 0) {
        t.roundRobinResults[existingIdx] = rrObj;
      } else {
        t.roundRobinResults.push(rrObj);
      }
      this.releaseStadiumForMatch(t, matchId);
      this.syncRoundRobinStateAndDispatch(t);
    } else if (resolved.kind === 'TIMED_RANKED') {
      const queueMap = this.ensureTimedRankedQueueMap(t);
      const activeMatches = t.timedRankedActiveMatches!;
      const activeIdx = activeMatches.findIndex((m) => m.matchId === matchId);
      if (activeIdx >= 0) {
        activeMatches.splice(activeIdx, 1);
      }
      if (!t.timedRankedMatches) t.timedRankedMatches = [];
      const existingIdx = t.timedRankedMatches.findIndex((m) => m.matchId === matchId);
      const recordObj: TimedRankedMatchRecord = {
        matchId,
        sequence:
          existingIdx >= 0
            ? t.timedRankedMatches[existingIdx]!.sequence
            : t.timedRankedMatches.reduce((max, m) => Math.max(max, m.sequence), 0) + 1,
        p1Id: resolved.p1Id,
        p2Id: resolved.p2Id,
        winnerId,
        p1Points: p1Score,
        p2Points: p2Score,
        playedAt: nowIso,
        officiatedByBladerId,
        isForfeit: true,
        forfeitSide: body.absentSide,
        forfeitReason: cleanReason,
      };
      if (existingIdx >= 0) {
        t.timedRankedMatches[existingIdx] = recordObj;
      } else {
        t.timedRankedMatches.push(recordObj);
      }
      this.releaseStadiumForMatch(t, matchId);

      const playerById = new Map(t.players.map((p) => [p.playerId, p]));
      for (const pid of [resolved.p1Id, resolved.p2Id]) {
        const isDropped = playerById.get(pid)?.droppedAfterRound !== null;
        queueMap[pid] = {
          status: isDropped ? 'DROPPED' : 'IDLE',
          queuedAtMs: null,
          activeMatchId: null,
          activeTableNumber: null,
        };
      }
    } else if (resolved.kind === 'TOPCUT' && t.topCutBracket) {
      try {
        t.topCutBracket = forfeitBracketMatch(
          t.topCutBracket,
          matchId,
          body.absentSide,
          cleanReason,
        );
      } catch (err) {
        if (err instanceof BracketOperationError) {
          throw new HttpServiceError(409, err.code, err.message, err.details);
        }
        throw err;
      }
      bracketUpdated = true;
      this.releaseStadiumForMatch(t, matchId);
      if (t.status === 'TOPCUT') {
        this.ensureReadyTopCutLedgersAndDispatch(t);
      }
      if (t.topCutBracket.completed) {
        t.status = 'COMPLETED';
        t.currentPhase = 'COMPLETED';
        if (t.pinId && this.store.globePins[t.pinId]) {
          this.store.globePins[t.pinId] = {
            ...this.store.globePins[t.pinId]!,
            status: 'COMPLETED',
          };
        }
      }
    }

    const p1Label = this.formatPlayerLabel(t, resolved.p1Id);
    const p2Label = this.formatPlayerLabel(t, resolved.p2Id);
    const summary =
      body.absentSide === 'BOTH'
        ? `Forfeit (W.O. 0:0): ${p1Label} & ${p2Label} both absent on ${matchId}`
        : `Forfeit (W.O. ${p1Score}:${p2Score}): ${body.absentSide === 'P1' ? p1Label : p2Label} absent vs ${body.absentSide === 'P1' ? p2Label : p1Label} on ${matchId}`;

    const auditEntry = this.appendOpsAuditEntry(t, sessionUser, {
      type: 'MATCH_FORFEIT',
      summary,
      matchId,
      affectedMatchIds: [matchId],
      reason: cleanReason,
      createdAt: nowIso,
    });

    t.updatedAt = nowIso;
    this.persist();

    const detail = this.getTournamentDetail(t.id, { sessionUser });
    const matchState = detail.matchStates[matchId];

    this.realtime.broadcast(t.id, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId: t.id,
        latestEventSeq: this.processor.getLatestSeq(t.id),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
        matchId,
        matchState,
        bracketUpdated,
        topCutBracket: bracketUpdated ? t.topCutBracket : undefined,
        stadiums: t.stadiums,
        currentSwissRound: t.currentSwissRound,
        swissStandings: detail.swissStandings,
        roundRobinStandings: detail.roundRobinStandings,
        timedRankedStandings: detail.timedRankedStandings,
        opsAuditLog: detail.opsAuditLog,
      },
      serverTs: Date.now(),
    });

    return {
      ...detail,
      ok: true,
      matchId,
      isForfeit: true,
      absentSide: body.absentSide,
      droppedPlayerIds,
      auditEntry,
    };
  }

  editTournamentMatchScore(
    tournamentId: string,
    matchId: string,
    body: {
      winnerId: string;
      p1Score: number;
      p2Score: number;
      reason?: string;
      confirmCascadeReset?: boolean;
      judgeId?: string;
    },
    sessionUser: UserAccount,
  ): TournamentDetailResponse & {
    ok: true;
    matchId: string;
    cascadedResetMatchIds: string[];
    auditEntry: OpsAuditEntry;
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    const resolved = this.resolveTournamentMatchTarget(t, matchId);

    // 1. Self-match COI check on authenticated actor first
    this.assertNoRefereeSelfMatchConflict(t, resolved.p1Id, resolved.p2Id, undefined, sessionUser);

    const isOrgOrHead = this.isTournamentOrganizerOrHeadJudge(t, sessionUser);

    // Past Swiss round edits strictly require Organizer / Head Judge
    if (resolved.kind === 'SWISS' && resolved.roundRec.round < t.currentSwissRound) {
      this.assertOrganizerOrHeadJudge(
        t,
        sessionUser,
        'ORGANIZER_REQUIRED',
        'Only the tournament organizer or Head Judge can edit scores from past Swiss rounds.',
      );
    }

    // Top Cut cascade check (also enforce Organizer/Head Judge if cascade needed)
    if (resolved.kind === 'TOPCUT' && t.topCutBracket) {
      const node = resolved.node;
      if (node.status === 'COMPLETED' && node.winnerId !== body.winnerId) {
        const downstreamIds = collectDownstreamBracketMatchIds(t.topCutBracket, [matchId]);
        const completedDownstream = downstreamIds.filter(
          (id) => t.topCutBracket!.matches[id]!.status === 'COMPLETED',
        );
        if (completedDownstream.length > 0 && !isOrgOrHead) {
          throw new HttpServiceError(
            403,
            'ORGANIZER_REQUIRED',
            'Only the tournament organizer or Head Judge can perform Top Cut score edits that trigger a cascade reset.',
          );
        }
      }
    }

    // Verify table/judge permission & COI on effective judge
    const effectiveJudge = this.resolveAndAssertJudgePermission(
      t,
      sessionUser,
      body.judgeId,
      resolved.tableNumber,
    );
    const officiatedByBladerId =
      this.assertNoRefereeSelfMatchConflict(
        t,
        resolved.p1Id,
        resolved.p2Id,
        effectiveJudge.judgeId,
        sessionUser,
      ) ?? sessionUser.bladerId;

    // Validate score integrity using exact v6 rules
    const targetScore = this.validateMatchScoreOrThrow({
      tournament: t,
      phase: resolved.kind,
      p1Id: resolved.p1Id,
      p2Id: resolved.p2Id,
      winnerId: body.winnerId,
      p1Score: body.p1Score,
      p2Score: body.p2Score,
      fallbackTarget: resolved.targetScore,
    });

    const cleanReason = body.reason
      ? sanitizeDisplayText(body.reason, { maxLength: 500 }) || null
      : null;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const winnerSide: MatchSide = body.winnerId === resolved.p1Id ? 'P1' : 'P2';

    let cascadedResetMatchIds: string[] = [];
    let bracketUpdated = false;

    if (resolved.kind === 'TOPCUT' && t.topCutBracket) {
      let editRes;
      try {
        editRes = editBracketMatchResult(t.topCutBracket, matchId, body.winnerId, {
          confirmCascadeReset: body.confirmCascadeReset,
        });
      } catch (err) {
        if (err instanceof BracketOperationError) {
          const status = err.code === 'CASCADE_RESET_REQUIRED' ? 409 : 400;
          throw new HttpServiceError(status, err.code, err.message, err.details);
        }
        throw err;
      }

      t.topCutBracket = editRes.bracket;
      cascadedResetMatchIds = editRes.cascadedResetMatchIds;
      bracketUpdated = true;

      // Clear stale ledgers & release stadiums for all reset downstream nodes
      this.releaseStadiumForMatch(t, matchId);
      for (const resetId of editRes.resetNodeIds) {
        this.releaseStadiumForMatch(t, resetId);
        delete t.matchLedgers[resetId];
      }

      const ledger = this.ensureMatchLedger(t, {
        matchId,
        phase: 'TOPCUT',
        round: resolved.node.round,
        roundLabel: resolved.roundLabel,
        tableNumber: resolved.tableNumber,
        p1Id: resolved.p1Id,
        p2Id: resolved.p2Id,
        targetScore,
      });
      ledger.events = buildSyntheticBoutsForScore({
        config: ledger.config,
        p1Score: body.p1Score,
        p2Score: body.p2Score,
        winnerSide,
        actorId: effectiveJudge.judgeId,
        baseTimeMs: nowMs,
      });
      delete ledger.isForfeit;
      delete ledger.forfeitSide;
      delete ledger.forfeitReason;
      ledger.officiatedByBladerId = officiatedByBladerId;

      if (t.topCutBracket.completed) {
        t.status = 'COMPLETED';
        t.currentPhase = 'COMPLETED';
        if (t.pinId && this.store.globePins[t.pinId]) {
          this.store.globePins[t.pinId] = {
            ...this.store.globePins[t.pinId]!,
            status: 'COMPLETED',
          };
        }
      } else if (t.status === 'COMPLETED') {
        t.status = 'TOPCUT';
        t.currentPhase = 'PHASE_2_TOPCUT';
        if (t.pinId && this.store.globePins[t.pinId]) {
          this.store.globePins[t.pinId] = {
            ...this.store.globePins[t.pinId]!,
            status: 'LIVE_PULSING',
            lastHeartbeatAtUtc: nowMs,
          };
        }
      }

      if (t.status === 'TOPCUT') {
        this.ensureReadyTopCutLedgersAndDispatch(t);
      }
    } else if (resolved.kind === 'SWISS') {
      const resultObj: SwissMatchResult = {
        matchId,
        round: resolved.roundRec.round,
        p1Id: resolved.p1Id,
        p2Id: resolved.p2Id,
        winnerId: body.winnerId,
        p1Points: body.p1Score,
        p2Points: body.p2Score,
        isBye: false,
      };
      const existingIdx = resolved.roundRec.results.findIndex((r) => r.matchId === matchId);
      if (existingIdx >= 0) {
        resolved.roundRec.results[existingIdx] = resultObj;
      } else {
        resolved.roundRec.results.push(resultObj);
      }

      const ledger = this.ensureMatchLedger(t, {
        matchId,
        phase: 'SWISS',
        round: resolved.roundRec.round,
        roundLabel: resolved.roundLabel,
        tableNumber: resolved.tableNumber,
        p1Id: resolved.p1Id,
        p2Id: resolved.p2Id,
        targetScore,
      });
      ledger.events = buildSyntheticBoutsForScore({
        config: ledger.config,
        p1Score: body.p1Score,
        p2Score: body.p2Score,
        winnerSide,
        actorId: effectiveJudge.judgeId,
        baseTimeMs: nowMs,
      });
      delete ledger.isForfeit;
      delete ledger.forfeitSide;
      delete ledger.forfeitReason;
      ledger.officiatedByBladerId = officiatedByBladerId;

      this.releaseStadiumForMatch(t, matchId);
      if (resolved.roundRec.round === t.currentSwissRound) {
        const nonByePairings = resolved.roundRec.pairings.filter(
          (p) => !p.isBye && p.p2Id !== null,
        );
        const completedIds = new Set(resolved.roundRec.results.map((r) => r.matchId));
        if (nonByePairings.every((p) => completedIds.has(p.matchId))) {
          resolved.roundRec.status = 'COMPLETED';
        }
      }
    } else if (resolved.kind === 'ROUND_ROBIN') {
      if (!t.roundRobinResults) t.roundRobinResults = [];
      const rrObj: RoundRobinMatchResult = {
        matchId,
        round: resolved.roundRec.round,
        p1Id: resolved.p1Id,
        p2Id: resolved.p2Id,
        winnerId: body.winnerId,
        p1Points: body.p1Score,
        p2Points: body.p2Score,
      };
      const existingIdx = t.roundRobinResults.findIndex((r) => r.matchId === matchId);
      if (existingIdx >= 0) {
        t.roundRobinResults[existingIdx] = rrObj;
      } else {
        t.roundRobinResults.push(rrObj);
      }

      const ledger = this.ensureMatchLedger(t, {
        matchId,
        phase: 'ROUND_ROBIN',
        round: resolved.roundRec.round,
        roundLabel: resolved.roundLabel,
        tableNumber: resolved.tableNumber,
        p1Id: resolved.p1Id,
        p2Id: resolved.p2Id,
        targetScore,
      });
      ledger.events = buildSyntheticBoutsForScore({
        config: ledger.config,
        p1Score: body.p1Score,
        p2Score: body.p2Score,
        winnerSide,
        actorId: effectiveJudge.judgeId,
        baseTimeMs: nowMs,
      });
      delete ledger.isForfeit;
      delete ledger.forfeitSide;
      delete ledger.forfeitReason;
      ledger.officiatedByBladerId = officiatedByBladerId;

      this.releaseStadiumForMatch(t, matchId);
      this.syncRoundRobinStateAndDispatch(t);
    } else if (resolved.kind === 'TIMED_RANKED') {
      const queueMap = this.ensureTimedRankedQueueMap(t);
      const activeMatches = t.timedRankedActiveMatches!;
      const activeIdx = activeMatches.findIndex((m) => m.matchId === matchId);
      if (activeIdx >= 0) {
        activeMatches.splice(activeIdx, 1);
      }

      if (!t.timedRankedMatches) t.timedRankedMatches = [];
      const existingIdx = t.timedRankedMatches.findIndex((m) => m.matchId === matchId);
      const seq =
        existingIdx >= 0
          ? t.timedRankedMatches[existingIdx]!.sequence
          : t.timedRankedMatches.reduce((max, m) => Math.max(max, m.sequence), 0) + 1;
      const updatedRecord: TimedRankedMatchRecord = {
        matchId,
        sequence: seq,
        p1Id: resolved.p1Id,
        p2Id: resolved.p2Id,
        winnerId: body.winnerId,
        p1Points: body.p1Score,
        p2Points: body.p2Score,
        playedAt: existingIdx >= 0 ? t.timedRankedMatches[existingIdx]!.playedAt : nowIso,
        officiatedByBladerId,
      };
      if (existingIdx >= 0) {
        t.timedRankedMatches[existingIdx] = updatedRecord;
      } else {
        t.timedRankedMatches.push(updatedRecord);
      }

      const ledger = this.ensureMatchLedger(t, {
        matchId,
        phase: 'TIMED_RANKED',
        round: seq,
        roundLabel: resolved.roundLabel,
        tableNumber: resolved.tableNumber,
        p1Id: resolved.p1Id,
        p2Id: resolved.p2Id,
        targetScore,
      });
      ledger.events = buildSyntheticBoutsForScore({
        config: ledger.config,
        p1Score: body.p1Score,
        p2Score: body.p2Score,
        winnerSide,
        actorId: effectiveJudge.judgeId,
        baseTimeMs: nowMs,
      });
      delete ledger.isForfeit;
      delete ledger.forfeitSide;
      delete ledger.forfeitReason;
      ledger.officiatedByBladerId = officiatedByBladerId;

      this.releaseStadiumForMatch(t, matchId);
      if (activeIdx >= 0) {
        const playerById = new Map(t.players.map((p) => [p.playerId, p]));
        for (const pid of [resolved.p1Id, resolved.p2Id]) {
          const isDropped = playerById.get(pid)?.droppedAfterRound !== null;
          queueMap[pid] = {
            status: isDropped ? 'DROPPED' : 'IDLE',
            queuedAtMs: null,
            activeMatchId: null,
            activeTableNumber: null,
          };
        }
      }
    }

    const p1Label = this.formatPlayerLabel(t, resolved.p1Id);
    const p2Label = this.formatPlayerLabel(t, resolved.p2Id);
    const winnerLabel = this.formatPlayerLabel(t, body.winnerId);
    const cascadeSuffix =
      cascadedResetMatchIds.length > 0
        ? ` (cascade-reset ${cascadedResetMatchIds.join(', ')})`
        : '';
    const auditEntry = this.appendOpsAuditEntry(t, sessionUser, {
      type: 'SCORE_EDITED',
      summary: `Edited ${matchId} (${p1Label} vs ${p2Label}) -> ${body.p1Score}:${body.p2Score} (Winner: ${winnerLabel})${cascadeSuffix}`,
      matchId,
      affectedMatchIds: cascadedResetMatchIds,
      reason: cleanReason,
      createdAt: nowIso,
    });

    t.updatedAt = nowIso;
    this.persist();

    const detail = this.getTournamentDetail(t.id, { sessionUser });
    const matchState = detail.matchStates[matchId];

    this.realtime.broadcast(t.id, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId: t.id,
        latestEventSeq: this.processor.getLatestSeq(t.id),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
        matchId,
        matchState,
        bracketUpdated,
        topCutBracket: bracketUpdated ? t.topCutBracket : undefined,
        stadiums: t.stadiums,
        currentSwissRound: t.currentSwissRound,
        swissStandings: detail.swissStandings,
        roundRobinStandings: detail.roundRobinStandings,
        timedRankedStandings: detail.timedRankedStandings,
        opsAuditLog: detail.opsAuditLog,
      },
      serverTs: Date.now(),
    });

    return {
      ...detail,
      ok: true,
      matchId,
      cascadedResetMatchIds,
      auditEntry,
    };
  }

  rollbackSwissRound(
    tournamentId: string,
    body: { confirm?: boolean; reason?: string } = {},
    sessionUser: UserAccount,
  ): TournamentDetailResponse & {
    ok: true;
    rolledBackFromRound: number;
    currentSwissRound: number;
    discardedResultCount: number;
    auditEntry: OpsAuditEntry;
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    this.assertOrganizerOrHeadJudge(
      t,
      sessionUser,
      'ORGANIZER_REQUIRED',
      'Only the tournament organizer or Head Judge can roll back a Swiss round.',
    );

    if (
      t.status === 'PHASE_2_UNLOCK_WINDOW' ||
      t.status === 'TOPCUT' ||
      (t.status === 'COMPLETED' && t.topCutBracket !== null)
    ) {
      throw new HttpServiceError(
        409,
        'ROLLBACK_TOPCUT_FIRST',
        'Tournament is currently in Top Cut or Top Cut deck lock. Roll back Top Cut to Swiss first.',
      );
    }

    if (t.swissRoundRecords.length === 0 || t.currentSwissRound <= 1) {
      throw new HttpServiceError(
        409,
        'CANNOT_ROLLBACK_ROUND_1',
        'Cannot roll back Swiss Round 1.',
      );
    }

    const currentRound = t.currentSwissRound;
    const targetRound = currentRound - 1;
    const currentRecIdx = t.swissRoundRecords.findIndex((r) => r.round === currentRound);
    const prevRec = t.swissRoundRecords.find((r) => r.round === targetRound);
    if (currentRecIdx === -1 || !prevRec) {
      throw new HttpServiceError(
        409,
        'CANNOT_ROLLBACK_ROUND_1',
        `Cannot roll back from Round ${currentRound} to Round ${targetRound}.`,
      );
    }

    const currentRec = t.swissRoundRecords[currentRecIdx]!;
    const discardedResultCount = currentRec.results.filter((r) => !r.isBye).length;
    if (discardedResultCount > 0 && body.confirm !== true) {
      throw new HttpServiceError(
        409,
        'CONFIRM_ROLLBACK_REQUIRED',
        `Rolling back Swiss Round ${currentRound} to Round ${targetRound} will discard ${discardedResultCount} recorded match result(s). Confirm to proceed.`,
        {
          currentRound,
          targetRound,
          discardedResultCount,
        },
      );
    }

    const cleanReason = body.reason
      ? sanitizeDisplayText(body.reason, { maxLength: 500 }) || null
      : null;
    const nowIso = new Date().toISOString();

    const discardedMatchIds = currentRec.pairings.map((p) => p.matchId);
    for (const mId of discardedMatchIds) {
      delete t.matchLedgers[mId];
    }

    t.swissRoundRecords = t.swissRoundRecords.filter((r) => r.round <= targetRound);
    t.currentSwissRound = targetRound;
    prevRec.status = 'IN_PROGRESS';
    t.status = 'SWISS';
    t.currentPhase = 'PHASE_1_SWISS';

    // Refresh stadium pool cleanly and dispatch any unplayed pairings in restored round
    t.stadiums = createStadiumPool(
      t.stadiums.map((s) => ({ stadiumId: s.stadiumId, name: s.name })),
    );
    const completedPrevIds = new Set(prevRec.results.map((r) => r.matchId));
    const unplayedPrev = prevRec.pairings.filter(
      (p) => !p.isBye && p.p2Id !== null && !completedPrevIds.has(p.matchId),
    );
    if (unplayedPrev.length > 0) {
      t.stadiums = dispatchNextMatches(
        t.stadiums,
        unplayedPrev.map((p) => ({
          matchId: p.matchId,
          p1Id: p.p1Id,
          p2Id: p.p2Id!,
          priority: 50 - p.tableNumber,
          readySinceIso: nowIso,
        })),
        nowIso,
      ).stadiums;
    }

    const auditEntry = this.appendOpsAuditEntry(t, sessionUser, {
      type: 'SWISS_ROUND_ROLLED_BACK',
      summary: `Rolled back Swiss Round ${currentRound} -> Round ${targetRound} (discarded ${discardedResultCount} result(s))`,
      matchId: null,
      affectedMatchIds: discardedMatchIds,
      reason: cleanReason,
      createdAt: nowIso,
    });

    t.updatedAt = nowIso;
    this.persist();

    const detail = this.getTournamentDetail(t.id, { sessionUser });

    this.realtime.broadcast(t.id, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId: t.id,
        latestEventSeq: this.processor.getLatestSeq(t.id),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
        stadiums: t.stadiums,
        currentSwissRound: t.currentSwissRound,
        swissStandings: detail.swissStandings,
        opsAuditLog: detail.opsAuditLog,
      },
      serverTs: Date.now(),
    });

    return {
      ...detail,
      ok: true,
      rolledBackFromRound: currentRound,
      currentSwissRound: targetRound,
      discardedResultCount,
      auditEntry,
    };
  }

  rollbackTopCutToSwiss(
    tournamentId: string,
    body: { confirm?: boolean; reason?: string } = {},
    sessionUser: UserAccount,
  ): TournamentDetailResponse & {
    ok: true;
    currentSwissRound: number;
    discardedTopCutMatches: number;
    auditEntry: OpsAuditEntry;
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    this.assertOrganizerOrHeadJudge(
      t,
      sessionUser,
      'ORGANIZER_REQUIRED',
      'Only the tournament organizer or Head Judge can roll back Top Cut to Swiss.',
    );

    const isInTopCut =
      t.topCutBracket !== null &&
      (t.status === 'PHASE_2_UNLOCK_WINDOW' ||
        t.status === 'TOPCUT' ||
        t.status === 'COMPLETED');

    if (!isInTopCut || t.swissRoundRecords.length === 0) {
      throw new HttpServiceError(
        409,
        'NOT_IN_TOPCUT',
        'Tournament is not in Top Cut or has no Swiss rounds to roll back to.',
      );
    }

    const bracket = t.topCutBracket!;
    const completedTopCutIds = bracket.matchOrder.filter(
      (id) => bracket.matches[id]!.status === 'COMPLETED',
    );
    const discardedTopCutMatches = completedTopCutIds.length;

    if (discardedTopCutMatches > 0 && body.confirm !== true) {
      throw new HttpServiceError(
        409,
        'CONFIRM_ROLLBACK_REQUIRED',
        `Rolling back Top Cut to Swiss will discard ${discardedTopCutMatches} completed Top Cut match(es). Confirm to proceed.`,
        {
          discardedTopCutMatches,
        },
      );
    }

    const cleanReason = body.reason
      ? sanitizeDisplayText(body.reason, { maxLength: 500 }) || null
      : null;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    // Clear Top Cut bracket & Top Cut match ledgers
    t.topCutBracket = null;
    for (const [mId, ledger] of Object.entries(t.matchLedgers)) {
      if (ledger.phase === 'TOPCUT') {
        delete t.matchLedgers[mId];
      }
    }

    // Restore Phase 2 deck registrations cleanly back to PHASE_1_LOCKED so re-advancing to Top Cut succeeds
    t.deckRegistrations = t.deckRegistrations.map((reg) => {
      if (reg.status === 'PHASE_2_UNLOCK_WINDOW' || reg.status === 'PHASE_2_LOCKED') {
        return {
          ...reg,
          status: 'PHASE_1_LOCKED',
          phase2DraftSlots: null,
          phase2Snapshot: null,
          phase2UnlockOpenedAt: null,
          phase2UnlockDeadlineAt: null,
        };
      }
      return reg;
    });

    // Restore Swiss phase & final Swiss round to IN_PROGRESS
    const finalSwissRound = t.swissRoundRecords[t.swissRoundRecords.length - 1]!;
    finalSwissRound.status = 'IN_PROGRESS';
    t.currentSwissRound = finalSwissRound.round;
    t.status = 'SWISS';
    t.currentPhase = 'PHASE_1_SWISS';

    if (t.pinId && this.store.globePins[t.pinId] && this.store.globePins[t.pinId]!.status === 'COMPLETED') {
      this.store.globePins[t.pinId] = {
        ...this.store.globePins[t.pinId]!,
        status: 'LIVE_PULSING',
        lastHeartbeatAtUtc: nowMs,
      };
    }

    // Reset stadium pool cleanly & dispatch any unplayed pairings in final Swiss round
    t.stadiums = createStadiumPool(
      t.stadiums.map((s) => ({ stadiumId: s.stadiumId, name: s.name })),
    );
    const completedFinalIds = new Set(finalSwissRound.results.map((r) => r.matchId));
    const unplayedFinal = finalSwissRound.pairings.filter(
      (p) => !p.isBye && p.p2Id !== null && !completedFinalIds.has(p.matchId),
    );
    if (unplayedFinal.length > 0) {
      t.stadiums = dispatchNextMatches(
        t.stadiums,
        unplayedFinal.map((p) => ({
          matchId: p.matchId,
          p1Id: p.p1Id,
          p2Id: p.p2Id!,
          priority: 50 - p.tableNumber,
          readySinceIso: nowIso,
        })),
        nowIso,
      ).stadiums;
    }

    const auditEntry = this.appendOpsAuditEntry(t, sessionUser, {
      type: 'TOPCUT_ROLLED_BACK',
      summary: `Rolled back Top Cut -> Swiss Round ${t.currentSwissRound} (discarded ${discardedTopCutMatches} Top Cut match(es))`,
      matchId: null,
      affectedMatchIds: completedTopCutIds,
      reason: cleanReason,
      createdAt: nowIso,
    });

    t.updatedAt = nowIso;
    this.persist();

    const detail = this.getTournamentDetail(t.id, { sessionUser });

    this.realtime.broadcast(t.id, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId: t.id,
        latestEventSeq: this.processor.getLatestSeq(t.id),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
        bracketUpdated: true,
        topCutBracket: null,
        stadiums: t.stadiums,
        currentSwissRound: t.currentSwissRound,
        swissStandings: detail.swissStandings,
        opsAuditLog: detail.opsAuditLog,
      },
      serverTs: Date.now(),
    });

    return {
      ...detail,
      ok: true,
      currentSwissRound: t.currentSwissRound,
      discardedTopCutMatches,
      auditEntry,
    };
  }

  swapTournamentBracketSlots(
    tournamentId: string,
    body: {
      from: BracketSlotRef;
      to: BracketSlotRef;
      confirmCascadeReset?: boolean;
      reason?: string;
    },
    sessionUser: UserAccount,
  ): TournamentDetailResponse & {
    ok: true;
    swapped: { from: BracketSlotRef; to: BracketSlotRef };
    cascadedResetMatchIds: string[];
    auditEntry: OpsAuditEntry;
  } {
    const t = this.getTournamentOrThrow(tournamentId);
    this.assertOrganizerOrHeadJudge(
      t,
      sessionUser,
      'ORGANIZER_REQUIRED',
      'Only the tournament organizer or Head Judge can swap Top Cut bracket slots.',
    );

    if (!t.topCutBracket) {
      throw new HttpServiceError(
        409,
        'NO_TOPCUT_BRACKET',
        `Tournament "${tournamentId}" does not have an active Top Cut bracket.`,
      );
    }

    let swapResult;
    try {
      swapResult = swapBracketSlots(t.topCutBracket, body.from, body.to, {
        confirmCascadeReset: body.confirmCascadeReset,
      });
    } catch (err) {
      if (err instanceof BracketOperationError) {
        const status =
          err.code === 'CASCADE_RESET_REQUIRED'
            ? 409
            : err.code === 'MATCH_NOT_FOUND'
              ? 404
              : 400;
        throw new HttpServiceError(status, err.code, err.message, err.details);
      }
      throw err;
    }

    const cleanReason = body.reason
      ? sanitizeDisplayText(body.reason, { maxLength: 500 }) || null
      : null;
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    t.topCutBracket = swapResult.bracket;

    // Release stadiums & purge stale ledgers for swapped and downstream reset nodes
    for (const resetId of swapResult.resetNodeIds) {
      this.releaseStadiumForMatch(t, resetId);
      delete t.matchLedgers[resetId];
    }

    if (!t.topCutBracket.completed && t.status === 'COMPLETED') {
      t.status = 'TOPCUT';
      t.currentPhase = 'PHASE_2_TOPCUT';
      if (t.pinId && this.store.globePins[t.pinId]) {
        this.store.globePins[t.pinId] = {
          ...this.store.globePins[t.pinId]!,
          status: 'LIVE_PULSING',
          lastHeartbeatAtUtc: nowMs,
        };
      }
    }

    if (t.status === 'TOPCUT') {
      this.ensureReadyTopCutLedgersAndDispatch(t);
    }

    const cascadeSuffix =
      swapResult.cascadedResetMatchIds.length > 0
        ? ` (cascade-reset ${swapResult.cascadedResetMatchIds.join(', ')})`
        : '';
    const auditEntry = this.appendOpsAuditEntry(t, sessionUser, {
      type: 'BRACKET_SLOTS_SWAPPED',
      summary: `Swapped bracket slots ${body.from.matchId}.${body.from.side} <-> ${body.to.matchId}.${body.to.side}${cascadeSuffix}`,
      matchId: body.from.matchId,
      affectedMatchIds: swapResult.cascadedResetMatchIds,
      reason: cleanReason,
      createdAt: nowIso,
    });

    t.updatedAt = nowIso;
    this.persist();

    const detail = this.getTournamentDetail(t.id, { sessionUser });

    this.realtime.broadcast(t.id, {
      type: 'TOURNAMENT_PATCH',
      tournamentPatch: {
        tournamentId: t.id,
        latestEventSeq: this.processor.getLatestSeq(t.id),
        tournamentStatus: t.status,
        currentPhase: t.currentPhase,
        bracketUpdated: true,
        topCutBracket: t.topCutBracket,
        stadiums: t.stadiums,
        opsAuditLog: detail.opsAuditLog,
      },
      serverTs: Date.now(),
    });

    return {
      ...detail,
      ok: true,
      swapped: { from: body.from, to: body.to },
      cascadedResetMatchIds: swapResult.cascadedResetMatchIds,
      auditEntry,
    };
  }
}
