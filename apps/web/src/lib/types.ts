import type {
  AdvantageType,
  BeyComboInput,
  BracketFormat,
  BracketState,
  CommunityEventTier,
  Deck3on3Input,
  Deck3on3ValidationResult,
  DeckPhase,
  DeckSnapshot,
  DeckVisibilityPolicy,
  DirectElimByeWarning,
  Glicko2Rating,
  GrandFinalsPolicy,
  JudgeAssignedTables,
  JudgeAssignment,
  LegalFormatsForCutResult,
  LegalTopCutOptionsResult,
  MakespanEstimate,
  MetagameTelemetryReport,
  PartDefinition,
  PartSynergyEntry,
  PlayerDeckRegistration,
  PlayerMatchHistoryCard,
  ReducedMatchState,
  RoundAdvanceGuardResult,
  RoundRobinMatchResult,
  RoundRobinRound,
  RoundRobinStandingRow,
  ScoreCorrectionRequest,
  StadiumUnit,
  SwissMatchResult,
  SwissPairing,
  SwissStandingRow,
  TimedRankedAssignment,
  TimedRankedQueueStatus,
  TimedRankedStandingRow,
  TopCutConfig,
  UnifiedFinalRankingRow,
  WizardActiveStepsResult,
  WizardAdjustment,
  WizardAnswers,
  WizardEntryStage,
  WizardMatchFormat,
  WizardRecommendationResult,
} from '@beyblade-x/domain';
import type {
  CommandSubmitAck,
  ConflictRecord,
  GlobeFeatureCollection,
  HexClusterCell,
  MatchEvent,
  OrganizerProfile,
  OrganizerTrustTier,
  SurfaceKind,
  TournamentPin,
  VenueFeatureTag,
} from '@beyblade-x-arena/sync-protocol';

export type ViewerRole = 'ORGANIZER' | 'PLAYER' | 'SPECTATOR';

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

export interface HealthResponse {
  ok: boolean;
  version?: string;
  uptimeMs?: number;
  eventSeq?: number;
  seedMode?: 'production' | 'demo';
  cleanSlateCutoverId?: string | null;
  minClientVersions?: {
    ios: string;
    android: string;
    miniprogram: string;
  };
  clientReleases?: ClientReleasesInfo;
}

export interface GlobeEventPin extends TournamentPin {
  city?: string;
  countryCode?: string;
  timezone?: string;
  lat?: number;
  lng?: number;
  venueAddress?: string;
  stadiumCount?: number;
  languages?: readonly string[];
  region?: string;
  organizerName?: string;
  tournamentId?: string;
  joinCode?: string;
}

export interface GlobeTournamentsResponse {
  geojson: GlobeFeatureCollection;
  clusters: HexClusterCell[];
  events: GlobeEventPin[];
  organizers: OrganizerProfile[];
}

export interface ApplyOrganizerRequest {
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
  venueTags?: VenueFeatureTag[];
}

export interface ApplyOrganizerResponse {
  organizer: OrganizerProfile;
  pin?: GlobeEventPin;
  message?: string;
}

export type TournamentStatus =
  | 'REGISTRATION_OPEN'
  | 'CHECK_IN'
  | 'SWISS'
  | 'PHASE_2_UNLOCK_WINDOW'
  | 'TOPCUT'
  | 'COMPLETED';

export type TournamentVisibility = 'PUBLIC_GLOBE' | 'PRIVATE_INVITE_ONLY';

export type TournamentStartMode = 'REGISTRATION_OPEN' | 'IMMEDIATE_DEMO';

export type PlayerOperationalStatus =
  | 'REGISTERED'
  | 'CHECKED_IN'
  | 'WAITING_PAIRING'
  | 'PLAYING_TABLE'
  | 'DROPPED';

export interface TournamentWaitlistEntry {
  waitlistId: string;
  bladerId: string;
  name: string;
  handle: string;
  position: number;
  joinedAt: string;
  deckSlots?: readonly [BeyComboInput, BeyComboInput, BeyComboInput];
}

export interface TournamentSummary {
  id: string;
  joinCode?: string;
  joinUrl?: string;
  visibility?: TournamentVisibility;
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
  seatCap?: number;
  waitlistCount?: number;
  checkedInCount?: number;
  checkInDeadline?: string | null;
  onSiteFeeNote?: string | null;
  startsAt?: string | null;
  creationMode?: 'CUSTOM' | 'WIZARD';
  registrationMode?: 'ADVANCE_SIGNUP' | 'ONSITE_WALKIN';
  clubId?: string | null;
  eventTier?: CommunityEventTier | null;
  storeId?: string | null;
  makespanEstimate?: Record<string, unknown> | null;
  swissRounds: number;
  currentSwissRound: number;
  completedSwissMatches?: number;
  totalSwissMatches?: number;
  topCutConfig: TopCutConfig;
  deckVisibility: DeckVisibilityPolicy;
  stadiumCount: number;
  activeStadiumCount?: number;
  organizerId?: string;
  organizerName?: string;
  trustTier?: OrganizerTrustTier;
  pinId?: string | null;
  championId?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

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
  glickoRating?: number;
  glickoRd?: number;
  playerStatus?: PlayerOperationalStatus;
  activeTableNumber?: number | null;
  activeMatchId?: string | null;
}

export interface SwissRoundRecord {
  round: number;
  status: 'IN_PROGRESS' | 'COMPLETED';
  pairings: SwissPairing[];
  results: Array<SwissMatchResult & ForfeitMetadata>;
  byePlayerId: string | null;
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

export interface EnrichedSwissStandingRow extends SwissStandingRow {
  playerName?: string;
  handle?: string;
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
  isForfeit?: boolean;
  forfeitSide?: ForfeitSide;
  forfeitReason?: string | null;
}

export interface PlayerMatchHistoryResponse {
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
}

export interface EnrichedMatchState extends ReducedMatchState {
  syncVersion: number;
  phase: 'SWISS' | 'TOPCUT' | 'TIMED_RANKED' | 'ROUND_ROBIN';
  round: number;
  roundLabel: string;
  stadiumId: string | null;
  isForfeit?: boolean;
  forfeitSide?: ForfeitSide;
  forfeitReason?: string | null;
}

export interface GlickoLeaderboardEntry extends Glicko2Rating {
  rank?: number;
  playerName?: string;
  handle?: string;
  wins?: number;
  losses?: number;
}

export interface VisibleDeckRegistration {
  registrationId: string;
  tournamentId: string;
  playerId: string;
  playerName?: string;
  status: PlayerDeckRegistration['status'];
  visibilityPolicy: DeckVisibilityPolicy;
  phase1Snapshot: DeckSnapshot | null;
  phase2Snapshot: DeckSnapshot | null;
  draftSlots?: readonly [BeyComboInput, BeyComboInput, BeyComboInput] | null;
  phase2DraftSlots: readonly [BeyComboInput, BeyComboInput, BeyComboInput] | null;
  phase1Visible: boolean;
  phase2Visible: boolean;
  phase1Redacted: boolean;
  phase2Redacted: boolean;
  draftRedacted?: boolean;
  hasDraftDeck?: boolean;
  hasPhase1Deck?: boolean;
  hasPhase2Deck?: boolean;
  phase2Changed?: boolean;
  phase2ClonedFromPhase1?: boolean;
  phase2UnlockOpenedAt: string | null;
  phase2UnlockDeadlineAt: string | null;
  autoDroppedForMissingDeck: boolean;
}

export interface TournamentDetailResponse {
  tournament: TournamentSummary;
  players: TournamentPlayer[];
  waitlist?: TournamentWaitlistEntry[];
  swissRounds: SwissRoundRecord[];
  swissStandings: EnrichedSwissStandingRow[];
  roundRobinRounds?: RoundRobinRound[];
  roundRobinResults?: Array<RoundRobinMatchResult & ForfeitMetadata>;
  roundRobinStandings?: EnrichedRoundRobinStandingRow[];
  timedRankedConfig?: TimedRankedConfigRecord | null;
  timedRankedStandings?: EnrichedTimedRankedStandingRow[];
  timedRankedQueue?: Record<string, TimedRankedQueueEntry>;
  timedRankedActiveMatches?: TimedRankedActiveMatch[];
  judges?: JudgeAssignment[];
  correctionRequests?: ScoreCorrectionRequest[];
  roundAdvanceGuard?: RoundAdvanceGuardResult;
  unifiedFinalRankings?: EnrichedUnifiedFinalRankingRow[];
  playerMatchHistories?: Record<string, EnrichedPlayerMatchHistoryCard[]>;
  topCutBracket: BracketState | null;
  matchStates: Record<string, EnrichedMatchState>;
  stadiums: StadiumUnit[];
  deckRegistrations: VisibleDeckRegistration[];
  metagame: MetagameTelemetryReport;
  glickoLeaderboard: GlickoLeaderboardEntry[];
  openConflicts?: ConflictRecord[];
  opsAuditLog?: OpsAuditEntry[];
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
}

export interface CreateTournamentPayload {
  name: string;
  city: string;
  countryCode: string;
  timezone: string;
  venueAddress?: string;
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
  entryStage?: WizardEntryStage;
  matchFormat?: WizardMatchFormat;
  wizardConfig?: Record<string, unknown> | null;
  makespanEstimate?: Record<string, unknown> | null;
}

export interface CommandSubmitExtendedAck extends CommandSubmitAck {
  matchState?: EnrichedMatchState;
  bracketUpdated?: boolean;
}

export interface MetaAppliedFilters {
  tournamentId?: string;
  segment: 'ALL' | 'SWISS' | 'TOPCUT';
  region: string;
  format: 'ALL' | '3ON3' | '1ON1';
  windowDays: number | null;
  minPlayers: number;
  skillTier: 'ALL' | 'HIGH_ELO';
  includePrivate: boolean;
}

export interface ChampionDeckSnapshotDto {
  tournamentId: string;
  tournamentName: string;
  playerId: string;
  playerName: string;
  handle?: string;
  phase: 'PHASE_1' | 'PHASE_2';
  slots: Array<{
    slotIndex: number;
    partIds: string[];
    canonicalSignature: string;
  }>;
}

export interface MetaApiResponse {
  swiss: MetagameTelemetryReport['swiss'];
  topCut: MetagameTelemetryReport['topCut'];
  all: MetagameTelemetryReport['all'];
  glickoLeaderboard: GlickoLeaderboardEntry[];
  appliedFilters?: MetaAppliedFilters;
  includedTournamentCount?: number;
  excludedInProgressCount?: number;
  championDeck?: ChampionDeckSnapshotDto | null;
}

export interface PartSynergyRecommendation extends PartSynergyEntry {
  partnerPartId: string;
}

export interface PartSynergyResponse {
  anchorPartId: string;
  anchorMoldId: string;
  recommendations: PartSynergyRecommendation[];
  liveMatchSampleSize: number;
}

export interface DiscussionPost {
  postId: string;
  targetType: 'PART' | 'DECK' | 'TOURNAMENT' | 'MATCHUP';
  targetId: string;
  targetLabel?: string;
  authorId: string;
  authorName: string;
  body: string;
  embeddedDeckSnapshotId?: string;
  embeddedComboPartIds?: string[];
  embeddedDeck?: DeckSnapshot | Deck3on3Input | null;
  createdAt: string;
  moderationTraceId?: string;
  reportCount: number;
}

// ============================================================================
// Identity, Blader Profile, Saved Garage, Stores, Sparring, Wizard & Join
// ============================================================================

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
  hasPassword?: boolean;
  passwordUpdatedAt?: string | null;
  hasPasskey: boolean;
  garageCount: number;
  catalogContributorCount?: number;
  contributorBadge?: string | null;
  primaryClubId?: string | null;
  hasWechatBound?: boolean;
  isWechatSyntheticEmail?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GlickoHistoryPoint {
  recordedAt: string;
  tournamentId: string;
  tournamentName: string;
  rating: number;
  rd: number;
  delta: number;
  placement?: string;
}

export interface FinishRadar {
  spin: number;
  over: number;
  burst: number;
  xtreme: number;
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
  lastUsedAt: string | null;
  matchMode: 'EXACT_DECK' | 'PARTIAL_COMBO' | 'UNPLAYED';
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
  createdAt: string;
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

export interface StoreGeoJsonFeature {
  type: 'Feature';
  id: string;
  geometry: {
    type: 'Point';
    coordinates: [number, number];
  };
  properties: {
    storeId: string;
    name: string;
    localeName?: string;
    region: StoreRegionCode;
    city: string;
    district: string;
    storeType: StoreType;
    stadiumCount: number;
    verificationTier: StoreVerificationTier;
    verifiedTier: OrganizerTrustTier;
    dataSource: StoreDataSource;
    stockVerifications: number;
    distanceKm?: number;
  };
}

export interface StoreGeoJsonFeatureCollection {
  type: 'FeatureCollection';
  metadata: {
    crs: 'WGS84';
    rfc7946Compliant: true;
    totalFeatures: number;
    attributions: string[];
  };
  features: StoreGeoJsonFeature[];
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

export interface JoinRegisterResponse {
  ok: true;
  status: 'CONFIRMED' | 'WAITLIST';
  alreadyRegistered: boolean;
  tournamentId: string;
  joinCode: string;
  playerId: string | null;
  checkInTicketCode: string | null;
  waitlistPosition: number | null;
  seatCap: number;
  registeredCount: number;
  waitlistCount: number;
  hasDeck: boolean;
  deckValidation?: Deck3on3ValidationResult;
}

export interface WizardAdviseResponse {
  answers: WizardAnswers;
  adjustments: WizardAdjustment[];
  autoSyncedNote?: string | null;
  directElimByeWarning?: DirectElimByeWarning | null;
  activeSteps: WizardActiveStepsResult;
  legalTopCutOptions: LegalTopCutOptionsResult;
  legalFormats: LegalFormatsForCutResult;
  topCutConfig: TopCutConfig | null;
  makespan: MakespanEstimate;
  recommendation: WizardRecommendationResult;
}

// ============================================================================
// v4 Regional Community Leaderboard & Pro Ops Response Types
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
  date: string;
  proofUrl?: string;
  notes?: string;
  status: 'PENDING_VERIFICATION';
  submittedAt: string;
}

export interface CommunityLeaderboardResponse {
  isUnofficialCommunityRanking: true;
  disclaimer: string;
  tierPointsTable: Readonly<Record<CommunityEventTier, Readonly<Record<number, number>>>>;
  regions: LeaderboardRegionCode[];
  tiers: CommunityEventTier[];
  total: number;
  pendingSubmissionsCount: number;
  entries: CommunityLeaderboardEntry[];
}

// ============================================================================
// v5 My Events Hub, Public Event Square, Honest Ecosystem Pulse & Host Linking
// ============================================================================

export type EventLifecycleBucket = 'IN_PROGRESS' | 'UPCOMING_PREP' | 'COMPLETED';

export interface HiddenEventRef {
  tournamentId: string;
  scope: 'REGISTERED' | 'MANAGED';
  hiddenAt: string;
}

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

export interface EventSquareResponse {
  updatedAt: string;
  total: number;
  events: EventSquareItem[];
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

export interface ClubSummaryLite {
  clubId: string;
  name: string;
  tag: string;
  region: LeaderboardRegionCode;
  city: string;
  district: string;
  homeVenueName?: string | null;
  memberCount: number;
}

export type {
  CommunityEventTier,
  JudgeAssignedTables,
  JudgeAssignment,
  PartDefinition,
  RoundAdvanceGuardResult,
  RoundRobinMatchResult,
  RoundRobinRound,
  ScoreCorrectionRequest,
  TimedRankedAssignment,
  TimedRankedQueueStatus,
};

// ============================================================================
// v9 Cross-Platform Account Linking & Reversible Tournament Ops
// ============================================================================

export type ForfeitSide = 'P1' | 'P2' | 'BOTH';

export interface ForfeitMetadata {
  isForfeit?: boolean;
  forfeitSide?: ForfeitSide;
  forfeitReason?: string | null;
}

export type OpsAuditEntryType =
  | 'MATCH_FORFEIT'
  | 'SCORE_EDITED'
  | 'SWISS_ROUND_ROLLED_BACK'
  | 'TOPCUT_ROLLED_BACK'
  | 'BRACKET_SLOTS_SWAPPED';

export interface OpsAuditEntry {
  auditId: string;
  type: OpsAuditEntryType;
  actorBladerId: string;
  actorHandle: string;
  summary: string;
  matchId?: string | null;
  affectedMatchIds?: string[];
  reason?: string | null;
  createdAt: string;
}

export interface BracketSlotRef {
  matchId: string;
  side: 'P1' | 'P2';
}

export interface CascadeResetDetails {
  affectedMatchIds: string[];
  affectedCount: number;
}

export interface ConfirmRollbackDetails {
  currentRound?: number;
  targetRound?: number;
  discardedResultCount?: number;
  discardedTopCutMatches?: number;
}

export interface AuthLinkCodeResponse {
  ok: true;
  code: string;
  expiresAt: string;
  primaryBladerId: string;
  primaryHandle: string;
  primaryEmail: string;
  hasWechatBound: boolean;
}

export interface AuthLinkClaimResponse {
  ok: true;
  user: AuthUserDto;
  mergedFromBladerId: string;
  unified: true;
  sessionToken?: string;
}

export interface ForfeitMatchResponse {
  ok: true;
  matchId: string;
  isForfeit: true;
  absentSide: ForfeitSide;
  droppedPlayerIds: string[];
  auditEntry: OpsAuditEntry;
  tournament?: TournamentDetailResponse | TournamentSummary;
}

export interface EditMatchScoreResponse {
  ok: true;
  matchId: string;
  cascadedResetMatchIds: string[];
  auditEntry: OpsAuditEntry;
  tournament?: TournamentDetailResponse | TournamentSummary;
}

export interface RollbackSwissRoundResponse {
  ok: true;
  rolledBackFromRound: number;
  currentSwissRound: number;
  discardedResultCount: number;
  auditEntry: OpsAuditEntry;
  tournament?: TournamentDetailResponse | TournamentSummary;
}

export interface RollbackTopCutResponse {
  ok: true;
  currentSwissRound: number;
  discardedTopCutMatches: number;
  auditEntry: OpsAuditEntry;
  tournament?: TournamentDetailResponse | TournamentSummary;
}

export interface SwapBracketSlotsResponse {
  ok: true;
  swapped: {
    from: BracketSlotRef;
    to: BracketSlotRef;
  };
  cascadedResetMatchIds: string[];
  auditEntry: OpsAuditEntry;
  tournament?: TournamentDetailResponse | TournamentSummary;
}

export type WsServerMessage =
  | {
      type: 'CONNECTED';
      tournamentId: string;
      surface: SurfaceKind;
      latestEventSeq: number;
      serverTs: number;
      event?: undefined;
      tournamentPatch?: undefined;
    }
  | {
      type: 'EVENT';
      event: MatchEvent;
      tournamentPatch: TournamentPatch;
    }
  | {
      type: 'TOURNAMENT_PATCH';
      tournamentPatch: TournamentPatch;
      serverTs: number;
      event?: undefined;
    }
  | {
      type: 'CONFLICT';
      conflict: ConflictRecord;
      tournamentId: string;
      event?: undefined;
      tournamentPatch?: undefined;
    }
  | {
      type: 'PONG';
      serverTs: number;
      event?: undefined;
      tournamentPatch?: undefined;
    };
