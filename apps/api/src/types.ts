import type {
  BeyComboInput,
  BracketState,
  ClubLeaderboardRow,
  ClubRole,
  ClubSocialChannel,
  CommunityEventTier,
  DeckPhase,
  DeckSnapshot,
  DeckVisibilityPolicy,
  ForfeitSide,
  Glicko2Rating,
  JudgeAssignment,
  LeaderboardVerificationLevel,
  MatchEvent as DomainMatchEvent,
  MatchLedgerConfig,
  MetagameTelemetryReport,
  MoldGroup,
  OpsAuditEntry,
  PartDefinition,
  PlayerDeckRegistration,
  PlayerMatchHistoryCard,
  ReducedMatchState,
  RefereeActivityStats,
  RefereeCertLevel,
  RefereeNextLevelProgress,
  RefereeRateCard,
  RoundAdvanceGuardResult,
  RoundRobinMatchResult,
  RoundRobinRound,
  RoundRobinStandingRow,
  ScoreCorrectionRequest,
  StadiumUnit,
  SwissMatchResult,
  SwissPairing,
  SwissStandingRow,
  TimedRankedQueueStatus,
  TimedRankedStandingRow,
  TopCutConfig,
  UnifiedFinalRankingRow,
} from '@beyblade-x/domain';
import type {
  ConflictRecord,
  MatchEvent as SyncMatchEvent,
  OrganizerProfile,
  OrganizerTrustTier,
  SurfaceKind,
  TournamentPin,
  UgcBlockUserDto,
  UgcReportDto,
} from '@beyblade-x-arena/sync-protocol';

export type PartWithSvg = PartDefinition & {
  svgMarkup: string;
};

export type TournamentStatus =
  | 'REGISTRATION_OPEN'
  | 'CHECK_IN'
  | 'SWISS'
  | 'PHASE_2_UNLOCK_WINDOW'
  | 'TOPCUT'
  | 'COMPLETED';

export type TournamentVisibility = 'PUBLIC_GLOBE' | 'PRIVATE_INVITE_ONLY';

export type TournamentStartMode = 'REGISTRATION_OPEN' | 'IMMEDIATE_DEMO';

export type GlobeRegionCode =
  | 'EAST_ASIA'
  | 'SEA'
  | 'NORTH_AMERICA'
  | 'EUROPE'
  | 'OCEANIA'
  | 'OTHER';

export type PlayerOperationalStatus =
  | 'REGISTERED'
  | 'CHECKED_IN'
  | 'WAITING_PAIRING'
  | 'PLAYING_TABLE'
  | 'DROPPED';

export interface TournamentPlayer {
  playerId: string;
  userId?: string;
  bladerId?: string;
  name: string;
  handle: string;
  initialSeed: number;
  droppedAfterRound: number | null;
  dropReason?: string | null;
  checkedIn?: boolean;
  checkedInAt?: string | null;
  checkInTicketCode?: string;
  registeredAt?: string;
}

export interface TournamentWaitlistEntry {
  waitlistId: string;
  bladerId: string;
  name: string;
  handle: string;
  position: number;
  joinedAt: string;
  deckSlots?: readonly [BeyComboInput, BeyComboInput, BeyComboInput];
}

export interface MatchLedgerRecord {
  matchId: string;
  phase: 'SWISS' | 'TOPCUT' | 'TIMED_RANKED' | 'ROUND_ROBIN';
  round: number;
  roundLabel: string;
  tableNumber?: number;
  officiatedByBladerId?: string | null;
  boutProvenance?: 'VERIFIED_BOUTS' | 'SCORE_ONLY';
  isForfeit?: boolean;
  forfeitSide?: ForfeitSide;
  forfeitReason?: string | null;
  config: MatchLedgerConfig;
  events: DomainMatchEvent[];
}

export interface TimedRankedMatchRecord {
  matchId: string;
  sequence: number;
  p1Id: string;
  p2Id: string;
  winnerId: string | null;
  p1Points: number;
  p2Points: number;
  playedAt: string;
  officiatedByBladerId?: string | null;
  isForfeit?: boolean;
  forfeitSide?: ForfeitSide;
  forfeitReason?: string | null;
}

export interface TimedRankedConfigRecord {
  initialRating: number;
  maxDelta: number;
  minValidMatches: number;
  durationMinutes?: number;
}

export interface TimedRankedQueueEntry {
  status: TimedRankedQueueStatus;
  queuedAtMs: number | null;
  activeMatchId?: string | null;
  activeTableNumber?: number | null;
}

export interface TimedRankedActiveMatch {
  matchId: string;
  tableNumber: number;
  p1Id: string;
  p2Id: string;
  startedAt: string;
}

export interface SwissRoundRecord {
  round: number;
  status: 'IN_PROGRESS' | 'COMPLETED';
  pairings: SwissPairing[];
  results: SwissMatchResult[];
  byePlayerId: string | null;
}

export interface TournamentRecord {
  id: string;
  joinCode: string;
  visibility: TournamentVisibility;
  name: string;
  city: string;
  countryCode: string;
  timezone: string;
  venueAddress?: string | null;
  lat: number;
  lng: number;
  status: TournamentStatus;
  currentPhase: DeckPhase | 'COMPLETED';
  entryStage?: string;
  matchFormat?: string;
  swissRounds: number;
  currentSwissRound: number;
  topCutConfig: TopCutConfig;
  deckVisibility: DeckVisibilityPolicy;
  stadiumCount: number;
  seatCap: number;
  waitlist: TournamentWaitlistEntry[];
  checkInDeadline: string | null;
  onSiteFeeNote: string | null;
  startsAt?: string | null;
  creationMode?: 'CUSTOM' | 'WIZARD';
  registrationMode?: 'ADVANCE_SIGNUP' | 'ONSITE_WALKIN';
  clubId?: string | null;
  eventTier?: CommunityEventTier | null;
  storeId?: string | null;
  wizardConfig?: Record<string, unknown> | null;
  makespanEstimate?: Record<string, unknown> | null;
  organizerId: string;
  organizerBladerId?: string | null;
  pinId: string | null;
  createdAt: string;
  updatedAt: string;
  players: TournamentPlayer[];
  swissRoundRecords: SwissRoundRecord[];
  roundRobinRounds?: RoundRobinRound[];
  roundRobinResults?: RoundRobinMatchResult[];
  timedRankedConfig?: TimedRankedConfigRecord | null;
  timedRankedMatches?: TimedRankedMatchRecord[];
  timedRankedQueue?: Record<string, TimedRankedQueueEntry>;
  timedRankedActiveMatches?: TimedRankedActiveMatch[];
  judges?: JudgeAssignment[];
  correctionRequests?: ScoreCorrectionRequest[];
  opsAuditLog?: OpsAuditEntry[];
  topCutBracket: BracketState | null;
  stadiums: StadiumUnit[];
  deckRegistrations: PlayerDeckRegistration[];
  matchLedgers: Record<string, MatchLedgerRecord>;
}

export interface TournamentSummary {
  id: string;
  joinCode: string;
  joinUrl: string;
  visibility: TournamentVisibility;
  name: string;
  city: string;
  countryCode: string;
  timezone: string;
  venueAddress?: string | null;
  lat: number;
  lng: number;
  status: TournamentStatus;
  currentPhase: DeckPhase | 'COMPLETED';
  entryStage?: string;
  matchFormat?: string;
  playerCount: number;
  seatCap: number;
  waitlistCount: number;
  checkedInCount: number;
  checkInDeadline: string | null;
  onSiteFeeNote: string | null;
  startsAt?: string | null;
  creationMode?: 'CUSTOM' | 'WIZARD';
  registrationMode?: 'ADVANCE_SIGNUP' | 'ONSITE_WALKIN';
  clubId?: string | null;
  eventTier?: CommunityEventTier | null;
  storeId?: string | null;
  makespanEstimate?: Record<string, unknown> | null;
  swissRounds: number;
  currentSwissRound: number;
  completedSwissMatches: number;
  totalSwissMatches: number;
  topCutConfig: TopCutConfig;
  deckVisibility: DeckVisibilityPolicy;
  stadiumCount: number;
  activeStadiumCount: number;
  organizerId: string;
  organizerName: string;
  trustTier: OrganizerTrustTier;
  pinId: string | null;
  championId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GlobalTournamentPin extends TournamentPin {
  readonly city: string;
  readonly countryCode: string;
  readonly timezone: string;
  readonly lat: number;
  readonly lng: number;
  readonly venueAddress: string;
  readonly stadiumCount: number;
  readonly languages: readonly string[];
  readonly region: GlobeRegionCode;
  readonly organizerName: string;
  readonly tournamentId?: string;
  readonly joinCode?: string;
}

export interface OrganizerRecord extends OrganizerProfile {
  readonly name: string;
  readonly handle: string;
  readonly city: string;
  readonly countryCode: string;
  readonly timezone: string;
  readonly venueAddress?: string;
  readonly lat: number;
  readonly lng: number;
  readonly stadiumCount: number;
  readonly languages: readonly string[];
}

export type DiscussionTargetType = 'PART' | 'DECK' | 'TOURNAMENT' | 'MATCHUP';

export interface DiscussionPost {
  postId: string;
  targetType: DiscussionTargetType;
  targetId: string;
  targetLabel?: string;
  authorId: string;
  authorName: string;
  body: string;
  embeddedDeckSnapshotId?: string;
  embeddedComboPartIds?: string[];
  createdAt: string;
  moderationTraceId?: string;
  reportCount: number;
}

export interface GlickoLeaderboardEntry extends Glicko2Rating {
  rank: number;
  playerName: string;
  handle: string;
  wins: number;
  losses: number;
}

export interface FilteredDeckRegistration {
  registrationId: string;
  tournamentId: string;
  playerId: string;
  playerName: string;
  status: PlayerDeckRegistration['status'];
  visibilityPolicy: DeckVisibilityPolicy;
  phase1Snapshot: DeckSnapshot | null;
  phase2Snapshot: DeckSnapshot | null;
  phase2DraftSlots: readonly [BeyComboInput, BeyComboInput, BeyComboInput] | null;
  phase1Visible: boolean;
  phase2Visible: boolean;
  phase1Redacted: boolean;
  phase2Redacted: boolean;
  hasPhase1Deck: boolean;
  hasPhase2Deck: boolean;
  phase2Changed: boolean;
  phase2ClonedFromPhase1: boolean;
  phase2UnlockOpenedAt: string | null;
  phase2UnlockDeadlineAt: string | null;
  autoDroppedForMissingDeck: boolean;
}

export interface EnrichedMatchState extends ReducedMatchState {
  syncVersion: number;
  phase: 'SWISS' | 'TOPCUT' | 'TIMED_RANKED' | 'ROUND_ROBIN';
  round: number;
  roundLabel: string;
  stadiumId: string | null;
  officiatedByBladerId?: string | null;
  isForfeit?: boolean;
  forfeitSide?: ForfeitSide;
  forfeitReason?: string | null;
}

export interface EnrichedSwissStandingRow extends SwissStandingRow {
  playerName: string;
  handle: string;
}

export interface EnrichedRoundRobinStandingRow extends RoundRobinStandingRow {
  playerName: string;
  handle: string;
}

export interface EnrichedTimedRankedStandingRow extends TimedRankedStandingRow {
  playerName: string;
  handle: string;
}

export interface EnrichedUnifiedFinalRankingRow extends UnifiedFinalRankingRow {
  playerName: string;
  handle: string;
}

export interface EnrichedPlayerMatchHistoryCard extends PlayerMatchHistoryCard {
  playerName: string;
  playerHandle: string;
  opponentName: string | null;
  opponentHandle: string | null;
}

export interface TournamentDetailResponse {
  tournament: TournamentSummary;
  players: Array<
    TournamentPlayer & {
      glickoRating: number;
      glickoRd: number;
      playerStatus: PlayerOperationalStatus;
      activeTableNumber: number | null;
      activeMatchId: string | null;
    }
  >;
  waitlist: TournamentWaitlistEntry[];
  swissRounds: SwissRoundRecord[];
  swissStandings: EnrichedSwissStandingRow[];
  roundRobinRounds: RoundRobinRound[];
  roundRobinResults: RoundRobinMatchResult[];
  roundRobinStandings: EnrichedRoundRobinStandingRow[];
  timedRankedConfig: TimedRankedConfigRecord | null;
  timedRankedStandings: EnrichedTimedRankedStandingRow[];
  timedRankedQueue: Record<string, TimedRankedQueueEntry>;
  timedRankedActiveMatches: TimedRankedActiveMatch[];
  judges: JudgeAssignment[];
  correctionRequests: ScoreCorrectionRequest[];
  opsAuditLog: OpsAuditEntry[];
  roundAdvanceGuard: RoundAdvanceGuardResult;
  unifiedFinalRankings: EnrichedUnifiedFinalRankingRow[];
  playerMatchHistories: Record<string, EnrichedPlayerMatchHistoryCard[]>;
  topCutBracket: BracketState | null;
  matchStates: Record<string, EnrichedMatchState>;
  stadiums: StadiumUnit[];
  deckRegistrations: FilteredDeckRegistration[];
  metagame: MetagameTelemetryReport;
  glickoLeaderboard: GlickoLeaderboardEntry[];
  openConflicts: ConflictRecord[];
  latestEventSeq: number;
}

export interface TournamentPatch {
  tournamentId: string;
  latestEventSeq: number;
  tournamentStatus: TournamentStatus;
  currentPhase: DeckPhase | 'COMPLETED';
  matchId?: string;
  matchState?: EnrichedMatchState;
  bracketUpdated?: boolean;
  topCutBracket?: BracketState | null;
  stadiums?: StadiumUnit[];
  currentSwissRound?: number;
  swissStandings?: EnrichedSwissStandingRow[];
  roundRobinStandings?: EnrichedRoundRobinStandingRow[];
  timedRankedStandings?: EnrichedTimedRankedStandingRow[];
  opsAuditLog?: OpsAuditEntry[];
}

export type RealtimeBroadcastPayload =
  | {
      type: 'CONNECTED';
      tournamentId: string;
      surface: SurfaceKind;
      latestEventSeq: number;
      serverTs: number;
    }
  | {
      type: 'EVENT';
      event: SyncMatchEvent;
      tournamentPatch: TournamentPatch;
    }
  | {
      type: 'TOURNAMENT_PATCH';
      tournamentPatch: TournamentPatch;
      serverTs: number;
    }
  | {
      type: 'CONFLICT';
      conflict: ConflictRecord;
      tournamentId: string;
    }
  | {
      type: 'PONG';
      serverTs: number;
    };

// ============================================================================
// v2 Identity, Blader Profile, Saved Garage, Stores, Sparring & Media Types
// ============================================================================

export interface GlickoHistoryPoint {
  recordedAt: string;
  tournamentId: string;
  tournamentName: string;
  rating: number;
  rd: number;
  delta: number;
  placement?: string;
}

export interface LoadoutCombatStats {
  tournamentsEntered: number;
  matchesPlayed: number;
  matchWins: number;
  matchLosses: number;
  matchWinRate: number;
  verifiedBoutWins: number;
  verifiedBoutLosses: number;
  topFinishType: 'SPIN' | 'OVER' | 'BURST' | 'XTREME' | null;
  bestPlacement: string | null;
  matchMode: 'EXACT_DECK' | 'COMBO_OVERLAP' | 'UNPLAYED';
}

export interface MetaAppliedFilters {
  tournamentId: string | null;
  segment: 'ALL' | 'SWISS' | 'TOPCUT';
  region: string;
  format: 'ALL' | '3ON3' | '1ON1';
  windowDays: number;
  minPlayers: number;
  skillTier: 'ALL' | 'HIGH_ELO';
  antiLeakageActive: boolean;
}

export interface ChampionDeckSnapshotDto {
  playerId: string;
  playerName: string;
  handle: string;
  placementLabel: string;
  recordLabel: string;
  phase: 'PHASE_1_SWISS' | 'PHASE_2_TOPCUT';
  slots: readonly [BeyComboInput, BeyComboInput, BeyComboInput];
  canonicalSignatures: readonly [string, string, string];
}

export interface SavedLoadout {
  loadoutId: string;
  name: string;
  notes?: string;
  isPublic: boolean;
  slots: readonly [BeyComboInput, BeyComboInput, BeyComboInput];
  canonicalSignatures: readonly [string, string, string];
  combatStats?: LoadoutCombatStats;
  createdAt: string;
  updatedAt: string;
}

export interface PasskeyCredentialSummary {
  credentialId: string;
  label: string;
  createdAt: string;
}

export interface HiddenEventRef {
  tournamentId: string;
  scope: 'REGISTERED' | 'MANAGED';
  hiddenAt: string;
}

/**
 * Internal canonical account record. Contains private `email`; NEVER return raw
 * `UserAccount` directly from public routes — use `PublicBladerProfile` instead.
 */
export interface UserAccount {
  bladerId: string;
  email: string;
  emailVerifiedAt: string;
  passwordHash?: string | null;
  passwordUpdatedAt?: string | null;
  handle: string;
  previousHandles: string[];
  displayName: string;
  homeDistrict: string;
  bio: string;
  trustTier: OrganizerTrustTier;
  passkeyCredentials: PasskeyCredentialSummary[];
  linkedPlayerIds: string[];
  glickoRatingHistory: GlickoHistoryPoint[];
  garage: SavedLoadout[];
  catalogContributorCount?: number;
  hiddenEventRefs?: HiddenEventRef[];
  primaryClubId?: string | null;
  primaryClubChangedAt?: string | null;
  seasonalCommunityPoints?: number;
  wechatOpenId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthUserDto {
  bladerId: string;
  email: string;
  emailVerified: true;
  emailVerifiedAt: string;
  handle: string;
  displayName: string;
  homeDistrict: string;
  bio: string;
  trustTier: OrganizerTrustTier;
  hasPassword: boolean;
  passwordUpdatedAt?: string | null;
  hasPasskey: boolean;
  garageCount: number;
  catalogContributorCount: number;
  contributorBadge: string | null;
  primaryClubId?: string | null;
  hasWechatBound: boolean;
  isWechatSyntheticEmail: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AccountLinkCodeRecord {
  code: string;
  issuerBladerId: string;
  createdAt: string;
  expiresAt: string;
  expiresAtMs: number;
  consumedAt?: string | null;
  consumedByBladerId?: string | null;
}

export interface FinishRadar {
  spin: number;
  over: number;
  burst: number;
  xtreme: number;
}

export interface PublicBladerProfile {
  bladerId: string;
  handle: string;
  displayName: string;
  emailVerified: true;
  trustTier: OrganizerTrustTier;
  homeDistrict: string;
  bio: string;
  glickoRating: {
    rating: number;
    rd: number;
    volatility: number;
    matchesPlayed: number;
  };
  glickoRatingHistory: GlickoHistoryPoint[];
  finishRadar: FinishRadar;
  tournamentsJoined: Array<{
    tournamentId: string;
    name: string;
    city: string;
    status: TournamentStatus;
    joinCode: string;
    playerId: string;
    placement: string;
    wins: number;
    losses: number;
    checkedIn: boolean;
  }>;
  tournamentsOrganized: Array<{
    tournamentId: string;
    name: string;
    city: string;
    status: TournamentStatus;
    joinCode: string;
    playerCount: number;
    seatCap: number;
  }>;
  publicLoadouts: SavedLoadout[];
  catalogContributorCount: number;
  contributorBadge: string | null;
  createdAt: string;
}

export interface SessionRecord {
  sessionId: string;
  tokenHash: string;
  bladerId: string;
  createdAtMs: number;
  expiresAtMs: number;
  lastSeenAtMs: number;
}

export type StoreRegionCode =
  | 'HK'
  | 'TW'
  | 'JP'
  | 'TH'
  | 'SG'
  | 'KR'
  | 'MY'
  | 'UK'
  | 'US'
  | 'AU'
  | 'CN';

export type StoreType = 'TOURNAMENT_SHOP' | 'RETAIL_COUNTER' | 'HOBBY_STORE';

export type StoreVerificationTier = 'VERIFIED_ARENA' | 'CANDIDATE_RETAIL';

export type StoreDataSource =
  | 'OVERTURE_PLACES_CDLA2'
  | 'OSM_GEOFABRIK_ODBL'
  | 'COMMUNITY_VERIFIED';

export interface StoreVerifiedFeatures {
  hasBeybladeXStock?: boolean;
  isG3Venue?: boolean;
  stadiumCountConfirmed?: number;
  lastNote?: string;
}

export interface StoreListing {
  storeId: string;
  name: string;
  localeName?: string;
  region: StoreRegionCode;
  countryCode: string;
  city: string;
  district: string;
  address: string;
  lat: number;
  lng: number;
  storeType: StoreType;
  stadiumCount: number;
  hours: string;
  googleMapsUrl: string;
  amenities: string[];
  verifiedTier: OrganizerTrustTier;
  verificationTier?: StoreVerificationTier;
  dataSource?: StoreDataSource;
  licenseAttribution?: string;
  stockVerifications?: number;
  lastStockVerifiedAt?: string;
  verifiedFeatures?: StoreVerifiedFeatures;
  distanceKm?: number;
  status: 'APPROVED' | 'PENDING_REVIEW';
  submittedByBladerId?: string;
  createdAt: string;
}

export interface StoreDistrictFacet {
  district: string;
  city: string;
  region: StoreRegionCode;
  count: number;
  verifiedCount: number;
}

export interface SparringBeacon {
  beaconId: string;
  title: string;
  venueName: string;
  district: string;
  region: string;
  city: string;
  countryCode: string;
  lat: number;
  lng: number;
  openTables: number;
  format: '3on3' | '1on1';
  skillNote: string;
  hostBladerId: string;
  hostHandle: string;
  hostDisplayName: string;
  createdAt: string;
  expiresAt: string;
}

export interface MoldGroupWithSvg extends Omit<MoldGroup, 'primaryPart' | 'colorways'> {
  primaryPart: PartWithSvg;
  colorways: PartWithSvg[];
}

// ============================================================================
// v4 Regional Community Leaderboard Types
// ============================================================================

export type LeaderboardRegionCode = 'HK' | 'TW' | 'JP' | 'SEA' | 'CN';

export interface CommunityLeaderboardResultEntry {
  eventName: string;
  tier: CommunityEventTier;
  placement: number;
  points: number;
  date: string;
}

export interface CommunityLeaderboardEntry {
  rank: number;
  playerName: string;
  handle: string;
  region: LeaderboardRegionCode;
  district: string;
  totalPoints: number;
  validEventsCount: number;
  verified: true;
  recentResults: CommunityLeaderboardResultEntry[];
}

export interface CommunityLeaderboardSubmission {
  submissionId: string;
  playerName: string;
  handle?: string;
  region: LeaderboardRegionCode;
  district?: string;
  eventName: string;
  tier: CommunityEventTier;
  placement: number;
  estimatedPoints: number;
  basePoints?: number;
  verificationLevel?: LeaderboardVerificationLevel;
  fieldSize?: number;
  multiplier?: number;
  weightingReason?: string;
  date: string;
  proofUrl?: string;
  notes?: string;
  status: 'PENDING_VERIFICATION';
  submittedAt: string;
}

export interface JoinPreviewResponse {
  tournamentId: string;
  joinCode: string;
  joinUrl: string;
  ogImageUrl: string;
  name: string;
  city: string;
  countryCode: string;
  timezone: string;
  venueAddress: string | null;
  startsAt: string | null;
  status: TournamentStatus;
  visibility: TournamentVisibility;
  organizerName: string;
  trustTier: OrganizerTrustTier;
  stadiumCount: number;
  entryStage: string;
  matchFormat: string;
  swissRounds: number;
  topCutConfig: TopCutConfig;
  deckVisibility: DeckVisibilityPolicy;
  onSiteFeeNote: string | null;
  checkInDeadline: string | null;
  makespanEstimate: Record<string, unknown> | null;
  seatCap: number;
  registeredCount: number;
  checkedInCount: number;
  seatsRemaining: number;
  waitlistCount: number;
  canRegister: boolean;
  requiresAuthToRegister: true;
  rosterHiddenForPrivacy: boolean;
  rosterPreview: Array<{
    handle: string;
    displayName: string;
    checkedIn: boolean;
  }>;
  myRegistration: {
    status: 'CONFIRMED' | 'WAITLIST';
    playerId: string | null;
    checkInTicketCode: string | null;
    checkedIn: boolean;
    waitlistPosition: number | null;
    hasDeck: boolean;
  } | null;
}

// ============================================================================
// v5 My Events Hub, Honest Pulse, Club Ecosystem & Certified Referees Types
// ============================================================================

export type EventLifecycleBucket = 'IN_PROGRESS' | 'UPCOMING_PREP' | 'COMPLETED';

export interface MyRegisteredEventItem {
  tournament: TournamentSummary;
  lifecycleBucket: EventLifecycleBucket;
  registrationMode: 'ADVANCE_SIGNUP' | 'ONSITE_WALKIN';
  registeredDisplayName: string;
  registrationOrder: number;
  isWaitlisted: boolean;
  waitlistPosition: number | null;
  playerOperationalStatus: PlayerOperationalStatus | 'WAITLISTED';
  checkInTicketCode: string | null;
  venueAddress: string | null;
  lat: number;
  lng: number;
  startsAt: string | null;
  playerId: string | null;
}

export interface MyManagedEventItem {
  tournament: TournamentSummary;
  lifecycleBucket: EventLifecycleBucket;
  managementRole: 'HEAD_JUDGE' | 'ASSISTANT_JUDGE' | 'WITNESS_REFEREE';
  registeredCount: number;
  seatCap: number;
  checkedInCount: number;
  waitlistCount: number;
}

export interface EventSquareItem {
  tournament: TournamentSummary;
  lifecycleBucket: EventLifecycleBucket;
  seatsRemaining: number;
  myRegistrationStatus: 'NONE' | 'REGISTERED' | 'WAITLISTED' | 'CHECKED_IN';
  registrationMode: 'ADVANCE_SIGNUP' | 'ONSITE_WALKIN';
  startsAt: string | null;
  venueAddress: string | null;
  clubId: string | null;
  eventTier: CommunityEventTier | null;
}

export interface MyTournamentsHubResponse {
  updatedAt: string;
  registered: MyRegisteredEventItem[];
  managed: MyManagedEventItem[];
  eventSquare: EventSquareItem[];
  counts: {
    registered: number;
    managed: number;
    eventSquare: number;
    archivedCount: number;
  };
}

export interface PulseActivityItem {
  id: string;
  type: 'MATCH_COMPLETED' | 'TOURNAMENT_OPEN' | 'CLUB_ANNOUNCEMENT' | 'REFEREE_VERIFIED';
  title: string;
  detail: string;
  timestampIso: string;
  linkPath: string;
}

export interface HonestEcosystemPulseResponse {
  generatedAt: string;
  liveConcurrentSessions: number;
  liveHeadcountThreshold: 25;
  showLiveHeadcount: boolean;
  verifiedStoresCount: number;
  activeTournamentsCount: number;
  totalTournamentsCount: number;
  verifiedLeaderboardBladersCount: number;
  activeClubsCount: number;
  certifiedRefereesCount: number;
  totalRecordedMatchesCount: number;
  openSeatsUpcomingCount: number;
  recentActivities: PulseActivityItem[];
}

export interface ClubRecord {
  clubId: string;
  name: string;
  tag: string;
  region: LeaderboardRegionCode;
  city: string;
  district: string;
  bio: string;
  homeVenueName?: string | null;
  homeStoreId?: string | null;
  recruiting: boolean;
  recruitmentNote: string;
  socialChannels: ClubSocialChannel[];
  founderBladerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClubMemberRecord {
  membershipId: string;
  clubId: string;
  bladerId: string;
  role: ClubRole;
  isPrimaryClub: boolean;
  activeEventsLast90d: number;
  joinedAt: string;
}

export interface ClubAnnouncementRecord {
  announcementId: string;
  clubId: string;
  authorBladerId: string;
  authorDisplayName: string;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: string;
}

export interface ClubJoinRequestRecord {
  requestId: string;
  clubId: string;
  bladerId: string;
  handle: string;
  displayName: string;
  message: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  reviewedByBladerId?: string | null;
  reviewedAt?: string | null;
}

export interface EnrichedClubMember extends ClubMemberRecord {
  handle: string;
  displayName: string;
  homeDistrict: string;
  points: number;
}

export interface ClubSummaryItem extends ClubRecord {
  memberCount: number;
  primaryMemberCount: number;
  activeMembersCount: number;
  weightedScore: number;
  clubRank: number | null;
  qualified: boolean;
  latestPinnedAnnouncement: ClubAnnouncementRecord | null;
  myRole: ClubRole | null;
  myIsPrimaryClub: boolean;
  myJoinRequestStatus: 'PENDING' | 'APPROVED' | 'REJECTED' | null;
}

export interface ClubDetailResponse {
  club: ClubSummaryItem;
  members: EnrichedClubMember[];
  announcements: ClubAnnouncementRecord[];
  leaderboardRow: ClubLeaderboardRow | null;
  myRole: ClubRole | null;
  myMembership: ClubMemberRecord | null;
  myPendingRequest: ClubJoinRequestRecord | null;
  joinRequests: ClubJoinRequestRecord[];
}

export interface RefereeProfileRecord {
  bladerId: string;
  handle: string;
  displayName: string;
  districts: string[];
  languages: string[];
  bio: string;
  rateCard: RefereeRateCard;
  baseActivityStats: RefereeActivityStats;
  quizPassedAt?: string | null;
  certifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RefereeDirectoryEntry {
  bladerId: string;
  handle: string;
  displayName: string;
  primaryClubId: string | null;
  primaryClubName: string | null;
  primaryClubTag: string | null;
  districts: string[];
  languages: string[];
  bio: string;
  certLevel: RefereeCertLevel;
  disputeRate: number;
  isActiveWithin12Months: boolean;
  officiatedMatches: number;
  officiatedTournaments: number;
  headJudgeEvents: number;
  disputedMatches: number;
  quizScorePct: number;
  lastOfficiatedAtIso: string | null;
  nextLevelProgress: RefereeNextLevelProgress;
  rateCard: RefereeRateCard;
  settlementDisclaimer: string;
  certifiedAt: string | null;
}

export type WitnessBookingKind = 'TOURNAMENT_WITNESS' | 'WITNESSED_CHALLENGE';
export type WitnessFeeSplitMode = 'SPLIT_50_50' | 'HOST_PAID';
export type WitnessBookingStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'DECLINED'
  | 'CANCELLED'
  | 'COMPLETED_SETTLED';

export interface WitnessBookingRecord {
  bookingId: string;
  bookingKind: WitnessBookingKind;
  requesterBladerId: string;
  requesterHandle: string;
  requesterDisplayName: string;
  refereeBladerId: string;
  refereeHandle: string;
  refereeDisplayName: string;
  tournamentId: string | null;
  opponentBladerId: string | null;
  opponentHandle: string | null;
  eventName: string;
  venue: string;
  scheduledAt: string;
  estimatedHours: number;
  feeSplitMode: WitnessFeeSplitMode;
  quotedFeeHkd: number | null;
  settlementMode: 'OFFLINE_DIRECT_NON_CUSTODIAL';
  settlementDisclaimer: string;
  notes: string;
  status: WitnessBookingStatus;
  responseNote?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformReleasePolicy {
  minVersion: string;
  minBuild: number;
  latestVersion: string;
  latestBuild: number;
  downloadUrl: string;
  releaseNotes?: string;
}

export interface ClientReleasesInfo {
  android: PlatformReleasePolicy;
  ios: PlatformReleasePolicy;
  web: {
    version: string;
    buildId: string;
  };
}

export interface ArenaStoreSnapshot {
  schemaVersion: 1;
  updatedAt: string;
  cleanSlateCutoverId?: string | null;
  tournaments: Record<string, TournamentRecord>;
  organizers: Record<string, OrganizerRecord>;
  globePins: Record<string, GlobalTournamentPin>;
  discussions: DiscussionPost[];
  ugcReports: UgcReportDto[];
  ugcBlocks: UgcBlockUserDto[];
  glickoRatings: Record<string, Glicko2Rating>;
  syncEvents: SyncMatchEvent[];
  conflicts: ConflictRecord[];
  // v2 state collections (optional when loading legacy v1 JSON snapshots)
  users?: Record<string, UserAccount>;
  sessions?: Record<string, SessionRecord>;
  stores?: StoreListing[];
  sparringBeacons?: SparringBeacon[];
  // v4 Regional Community Leaderboard
  leaderboardEntries?: CommunityLeaderboardEntry[];
  leaderboardPendingSubmissions?: CommunityLeaderboardSubmission[];
  // v5 Community Clubs, Certified Referees & Witness Bookings
  clubs?: ClubRecord[];
  clubMembers?: ClubMemberRecord[];
  clubAnnouncements?: ClubAnnouncementRecord[];
  clubJoinRequests?: ClubJoinRequestRecord[];
  refereeProfiles?: RefereeProfileRecord[];
  witnessBookings?: WitnessBookingRecord[];
  // v9 Cross-Platform Account Linking
  accountLinkCodes?: Record<string, AccountLinkCodeRecord>;
}

export type StorageEngineKind = 'sqlite-wal' | 'json' | 'memory';

export interface StorageStats {
  storageEngine: StorageEngineKind;
  sqliteJournalMode: string | null;
  dbSizeBytes: number | null;
  tableCounts: Record<string, number> | null;
}

export interface SqliteSaveStats {
  rowsWritten: number;
  rowsUpserted: number;
  rowsDeleted: number;
  durationMs: number;
  totalTrackedRows: number;
}

/**
 * Repository boundary supporting ACID SQLite WAL, JSON file, or Postgres + PostGIS adapters.
 */
export interface ArenaRepository {
  load(): ArenaStoreSnapshot | null;
  save(snapshot: ArenaStoreSnapshot): void;
  clear(): void;
  close?(): void;
  backupTo?(destPath: string): void;
  getStorageStats?(): StorageStats;
}
