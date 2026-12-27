import type {
  BeyComboInput,
  ComboValidationResult,
  CommunityEventTier,
  Deck3on3Input,
  Deck3on3ValidationResult,
  HardwareSlot,
  HardwareTopology,
  JudgeAssignedTables,
  JudgeAssignment,
  PartDefinition,
  RoundAdvanceGuardResult,
  RoundRobinMatchResult,
  ScoreCorrectionRequest,
  StadiumUnit,
  TimedRankedAssignment,
  TopCutConfig,
  TournamentAdvisorReport,
  WizardAnswers,
  WizardAnswersInput,
} from '@beyblade-x/domain';
import type {
  ConflictRecord,
  EventCatchupResponse,
  OutboxCommand,
  UgcReportReason,
} from '@beyblade-x-arena/sync-protocol';
import type {
  ApplyOrganizerRequest,
  ApplyOrganizerResponse,
  AuthLinkClaimResponse,
  AuthLinkCodeResponse,
  AuthUserDto,
  BracketSlotRef,
  CascadeResetDetails,
  ClubSummaryLite,
  CommandSubmitExtendedAck,
  CommunityLeaderboardResponse,
  CommunityLeaderboardSubmission,
  ConfirmRollbackDetails,
  CreateTournamentPayload,
  DiscussionPost,
  EditMatchScoreResponse,
  EnrichedMatchState,
  EnrichedRoundRobinStandingRow,
  EnrichedSwissStandingRow,
  EnrichedTimedRankedStandingRow,
  EventSquareResponse,
  ForfeitMatchResponse,
  ForfeitMetadata,
  ForfeitSide,
  GlobeTournamentsResponse,
  HealthResponse,
  HiddenEventRef,
  HonestEcosystemPulseResponse,
  JoinPreviewResponse,
  JoinRegisterResponse,
  LeaderboardRegionCode,
  MetaApiResponse,
  MyTournamentsHubResponse,
  PartSynergyResponse,
  PlayerMatchHistoryResponse,
  PublicBladerProfile,
  RollbackSwissRoundResponse,
  RollbackTopCutResponse,
  SavedLoadout,
  SparringBeacon,
  StoreDistrictFacet,
  StoreGeoJsonFeatureCollection,
  StoreListing,
  StoreRegionCode,
  StoreType,
  StoreVerificationTier,
  SwapBracketSlotsResponse,
  SwissRoundRecord,
  TimedRankedActiveMatch,
  TimedRankedQueueEntry,
  TournamentDetailResponse,
  TournamentPlayer,
  TournamentSummary,
  TournamentWaitlistEntry,
  ViewerRole,
  VisibleDeckRegistration,
  WizardAdviseResponse,
} from './types.ts';
import {
  buildAuthHeaders,
  hydrateNativeAuthStorage,
  isNativeCapacitor,
  resolveApiUrl,
  setNativeBearerToken,
} from './runtimeConfig.ts';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly errorCode: string;
  readonly details?: Record<string, unknown>;
  readonly body: unknown;

  constructor(
    status: number,
    message: string,
    code = 'API_ERROR',
    body?: unknown,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.errorCode = code;
    this.details = details;
    this.body = body;
  }
}

export function extractCascadeResetDetails(err: unknown): CascadeResetDetails | null {
  if (!(err instanceof ApiError)) return null;
  if (err.status !== 409 || err.errorCode !== 'CASCADE_RESET_REQUIRED') return null;
  const raw = err.details ?? {};
  const affectedMatchIds = Array.isArray(raw.affectedMatchIds)
    ? raw.affectedMatchIds.map((id) => String(id))
    : [];
  const affectedCount =
    typeof raw.affectedCount === 'number' && Number.isFinite(raw.affectedCount)
      ? raw.affectedCount
      : affectedMatchIds.length;
  return { affectedMatchIds, affectedCount };
}

export function extractConfirmRollbackDetails(err: unknown): ConfirmRollbackDetails | null {
  if (!(err instanceof ApiError)) return null;
  if (err.status !== 409 || err.errorCode !== 'CONFIRM_ROLLBACK_REQUIRED') return null;
  const raw = err.details ?? {};
  return {
    currentRound: typeof raw.currentRound === 'number' ? raw.currentRound : undefined,
    targetRound: typeof raw.targetRound === 'number' ? raw.targetRound : undefined,
    discardedResultCount:
      typeof raw.discardedResultCount === 'number' ? raw.discardedResultCount : undefined,
    discardedTopCutMatches:
      typeof raw.discardedTopCutMatches === 'number' ? raw.discardedTopCutMatches : undefined,
  };
}

export function extractForfeitMeta(source: unknown): ForfeitMetadata {
  if (!source || typeof source !== 'object') return {};
  const obj = source as Record<string, unknown>;
  const isForfeit = obj.isForfeit === true;
  const sideRaw = obj.forfeitSide;
  const forfeitSide: ForfeitSide | undefined =
    sideRaw === 'P1' || sideRaw === 'P2' || sideRaw === 'BOTH' ? sideRaw : undefined;
  const forfeitReason =
    typeof obj.forfeitReason === 'string'
      ? obj.forfeitReason
      : obj.forfeitReason === null
        ? null
        : undefined;
  return { isForfeit, forfeitSide, forfeitReason };
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const extraHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (init?.headers) {
    const incoming = new Headers(init.headers);
    incoming.forEach((value, key) => {
      extraHeaders[key] = value;
    });
  }

  const res = await fetch(resolveApiUrl(url), {
    credentials: 'include',
    ...init,
    headers: buildAuthHeaders(extraHeaders),
  });

  const text = await res.text();
  let parsed: unknown = undefined;
  if (text.length > 0) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  if (!res.ok) {
    const parsedObj =
      typeof parsed === 'object' && parsed !== null
        ? (parsed as Record<string, unknown>)
        : null;
    const code =
      parsedObj && 'error' in parsedObj
        ? String(parsedObj.error)
        : `HTTP_${res.status}`;
    const msg =
      parsedObj && 'message' in parsedObj
        ? String(parsedObj.message)
        : code;
    const details =
      parsedObj && typeof parsedObj.details === 'object' && parsedObj.details !== null
        ? (parsedObj.details as Record<string, unknown>)
        : undefined;
    throw new ApiError(res.status, msg, code, parsed, details);
  }

  return parsed as T;
}

export function normalizeDeckRegistrations(
  raw: TournamentDetailResponse['deckRegistrations'] | undefined,
): Record<string, VisibleDeckRegistration> {
  if (!raw) return {};
  if (Array.isArray(raw)) {
    const out: Record<string, VisibleDeckRegistration> = {};
    for (const reg of raw) {
      out[reg.playerId] = reg;
    }
    return out;
  }
  return raw;
}

export const api = {
  health(): Promise<HealthResponse> {
    return requestJson<HealthResponse>('/api/health');
  },

  // --- Auth & Profile ---

  requestEmailOtp(body: {
    email: string;
    returnTo?: string;
  }): Promise<{ ok: true; expiresInSeconds: number; devOtpPreview?: string }> {
    return requestJson('/api/auth/otp/request', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async verifyEmailOtp(body: {
    email: string;
    code: string;
    displayName?: string;
    handle?: string;
    returnTo?: string;
  }): Promise<{
    ok: true;
    user: AuthUserDto;
    safeReturnTo: string;
    isNewAccount: boolean;
    sessionToken?: string;
  }> {
    const res = await requestJson<{
      ok: true;
      user: AuthUserDto;
      safeReturnTo: string;
      isNewAccount: boolean;
      sessionToken?: string;
    }>('/api/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    if (isNativeCapacitor() && res.sessionToken) {
      setNativeBearerToken(res.sessionToken);
    }
    return res;
  },

  async loginWithPassword(body: {
    email: string;
    password: string;
    returnTo?: string;
  }): Promise<{
    ok: true;
    user: AuthUserDto;
    safeReturnTo: string;
    sessionToken?: string;
  }> {
    const res = await requestJson<{
      ok: true;
      user: AuthUserDto;
      safeReturnTo: string;
      sessionToken?: string;
    }>('/api/auth/password/login', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    if (isNativeCapacitor() && res.sessionToken) {
      setNativeBearerToken(res.sessionToken);
    }
    return res;
  },

  async setAccountPassword(body: {
    newPassword: string;
    currentPassword?: string;
  }): Promise<{
    ok: true;
    user: AuthUserDto;
    revokedOtherSessions: number;
  }> {
    return requestJson('/api/auth/password/set', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async resetPasswordWithOtp(body: {
    email: string;
    code: string;
    newPassword: string;
    displayName?: string;
    returnTo?: string;
  }): Promise<{
    ok: true;
    user: AuthUserDto;
    safeReturnTo: string;
    isNewAccount: boolean;
    revokedSessions: number;
    sessionToken?: string;
  }> {
    const res = await requestJson<{
      ok: true;
      user: AuthUserDto;
      safeReturnTo: string;
      isNewAccount: boolean;
      revokedSessions: number;
      sessionToken?: string;
    }>('/api/auth/password/reset', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    if (isNativeCapacitor() && res.sessionToken) {
      setNativeBearerToken(res.sessionToken);
    }
    return res;
  },

  async demoLogin(handle?: string): Promise<{
    ok: true;
    user: AuthUserDto;
    safeReturnTo: string;
    sessionToken?: string;
  }> {
    const res = await requestJson<{
      ok: true;
      user: AuthUserDto;
      safeReturnTo: string;
      sessionToken?: string;
    }>('/api/auth/demo-login', {
      method: 'POST',
      body: JSON.stringify(handle ? { handle } : {}),
    });
    if (isNativeCapacitor() && res.sessionToken) {
      setNativeBearerToken(res.sessionToken);
    }
    return res;
  },

  async getAuthMe(): Promise<{
    authenticated: boolean;
    user: AuthUserDto | null;
    demoLoginEnabled?: boolean;
    sessionExpiresAt?: string;
  }> {
    if (isNativeCapacitor()) {
      await hydrateNativeAuthStorage();
    }
    const res = await requestJson<{
      authenticated: boolean;
      user: AuthUserDto | null;
      demoLoginEnabled?: boolean;
      sessionExpiresAt?: string;
    }>('/api/auth/me');
    if (isNativeCapacitor() && !res.authenticated) {
      setNativeBearerToken(null);
    }
    return res;
  },

  async logout(): Promise<{ ok: true }> {
    try {
      return await requestJson<{ ok: true }>('/api/auth/logout', {
        method: 'POST',
        body: JSON.stringify({}),
      });
    } finally {
      setNativeBearerToken(null);
    }
  },

  async deleteAccount(confirmPhrase: string): Promise<{ ok: true; deletedBladerId: string }> {
    try {
      return await requestJson<{ ok: true; deletedBladerId: string }>('/api/auth/account', {
        method: 'DELETE',
        body: JSON.stringify({ confirmPhrase }),
      });
    } finally {
      setNativeBearerToken(null);
    }
  },

  updateAuthProfile(body: {
    displayName?: string;
    handle?: string;
    homeDistrict?: string;
    bio?: string;
  }): Promise<{ ok: true; user: AuthUserDto }> {
    return requestJson('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  createPasskeyChallenge(): Promise<{
    ok: true;
    mode: 'register' | 'authenticate';
    challenge: string;
    rp?: { name: string; id: string };
    rpId?: string;
    timeout?: number;
  }> {
    return requestJson('/api/auth/passkey/challenge', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  createAuthLinkCode(): Promise<AuthLinkCodeResponse> {
    return requestJson<AuthLinkCodeResponse>('/api/auth/link/code', {
      method: 'POST',
      body: JSON.stringify({}),
    });
  },

  async claimAuthLinkCode(body: { code: string }): Promise<AuthLinkClaimResponse> {
    const res = await requestJson<AuthLinkClaimResponse>('/api/auth/link/claim', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    if (isNativeCapacitor() && res.sessionToken) {
      setNativeBearerToken(res.sessionToken);
    }
    return res;
  },

  getPublicProfile(handle: string): Promise<PublicBladerProfile> {
    return requestJson(`/api/users/${encodeURIComponent(handle.replace(/^@/, ''))}`);
  },

  listGarage(): Promise<{ loadouts: SavedLoadout[]; total: number }> {
    return requestJson('/api/me/garage');
  },

  saveGarageLoadout(body: {
    name: string;
    notes?: string;
    isPublic?: boolean;
    slots: [BeyComboInput, BeyComboInput, BeyComboInput];
  }): Promise<{ ok: true; loadout: SavedLoadout; validation: Deck3on3ValidationResult }> {
    return requestJson('/api/me/garage', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  deleteGarageLoadout(loadoutId: string): Promise<{ ok: true; deletedLoadoutId: string }> {
    return requestJson(`/api/me/garage/${encodeURIComponent(loadoutId)}`, {
      method: 'DELETE',
    });
  },

  // --- Lightweight Text Parts Autocomplete & 3on3 Validation ---

  getParts(params?: {
    q?: string;
    slot?: string;
    line?: string;
    category?: string;
    type?: string;
    beyType?: string;
    spin?: string;
    ratchetKind?: string;
    sort?: string;
  }): Promise<{
    parts: PartDefinition[];
    total: number;
  }> {
    const sp = new URLSearchParams();
    if (params?.q) sp.set('q', params.q);
    if (params?.slot) sp.set('slot', params.slot);
    if (params?.line) sp.set('line', params.line);
    if (params?.category) sp.set('category', params.category);
    if (params?.type) sp.set('type', params.type);
    if (params?.beyType) sp.set('beyType', params.beyType);
    if (params?.spin) sp.set('spin', params.spin);
    if (params?.ratchetKind) sp.set('ratchetKind', params.ratchetKind);
    if (params?.sort) sp.set('sort', params.sort);
    const qs = sp.toString();
    return requestJson(`/api/parts${qs ? `?${qs}` : ''}`);
  },

  validateCombo(
    input: BeyComboInput,
  ): Promise<
    ComboValidationResult & {
      requiredRemainingSlots: HardwareSlot[];
      topology: HardwareTopology;
    }
  > {
    return requestJson('/api/combos/validate', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  validateDeck(input: Deck3on3Input): Promise<Deck3on3ValidationResult> {
    return requestJson('/api/decks/validate', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  },

  // --- Globe, Stores & Open Stadium Sparring ---

  getGlobeTournaments(params?: {
    zoom?: number;
    status?: string;
    tier?: string;
    region?: string;
  }): Promise<GlobeTournamentsResponse> {
    const sp = new URLSearchParams();
    if (params?.zoom !== undefined) sp.set('zoom', String(params.zoom));
    if (params?.status) sp.set('status', params.status);
    if (params?.tier) sp.set('tier', params.tier);
    if (params?.region) sp.set('region', params.region);
    const qs = sp.toString();
    return requestJson<GlobeTournamentsResponse>(
      `/api/globe/tournaments${qs ? `?${qs}` : ''}`,
    );
  },

  applyOrganizer(payload: ApplyOrganizerRequest): Promise<ApplyOrganizerResponse> {
    return requestJson<ApplyOrganizerResponse>('/api/organizers/apply', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listStores(params?: {
    region?: string;
    district?: string;
    type?: string;
    tier?: string;
    q?: string;
    lat?: number;
    lng?: number;
    limit?: number;
    includePending?: boolean;
  }): Promise<{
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
  }> {
    const sp = new URLSearchParams();
    if (params?.region && params.region !== 'ALL') sp.set('region', params.region);
    if (params?.district && params.district !== 'ALL') sp.set('district', params.district);
    if (params?.type && params.type !== 'ALL') sp.set('type', params.type);
    if (params?.tier && params.tier !== 'ALL') sp.set('tier', params.tier);
    if (params?.q) sp.set('q', params.q);
    if (params?.lat !== undefined && Number.isFinite(params.lat)) sp.set('lat', String(params.lat));
    if (params?.lng !== undefined && Number.isFinite(params.lng)) sp.set('lng', String(params.lng));
    if (params?.limit !== undefined && Number.isFinite(params.limit)) sp.set('limit', String(params.limit));
    if (params?.includePending) sp.set('includePending', 'true');
    const qs = sp.toString();
    return requestJson(`/api/stores${qs ? `?${qs}` : ''}`);
  },

  verifyStoreStock(
    storeId: string,
    body: {
      hasBeybladeXStock?: boolean;
      stadiumCount?: number;
      isG3Venue?: boolean;
      note?: string;
    },
  ): Promise<{
    ok: true;
    upgraded: boolean;
    previousTier: StoreVerificationTier;
    store: StoreListing;
    verifiedByHandle: string;
  }> {
    return requestJson(`/api/stores/${encodeURIComponent(storeId)}/verify-stock`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  applyStore(body: {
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
  }): Promise<{ ok: true; store: StoreListing }> {
    return requestJson('/api/stores/apply', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  listSparring(params?: {
    region?: string;
    format?: string;
  }): Promise<{ beacons: SparringBeacon[]; total: number }> {
    const sp = new URLSearchParams();
    if (params?.region && params.region !== 'ALL') sp.set('region', params.region);
    if (params?.format && params.format !== 'all') sp.set('format', params.format);
    const qs = sp.toString();
    return requestJson(`/api/sparring${qs ? `?${qs}` : ''}`);
  },

  createSparring(body: {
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
  }): Promise<{ ok: true; beacon: SparringBeacon }> {
    return requestJson('/api/sparring', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  // --- Wizard, Tournaments, Check-In & /join/:code ---

  adviseWizard(
    answers: Partial<WizardAnswersInput>,
    changedField?: keyof WizardAnswers,
  ): Promise<WizardAdviseResponse> {
    return requestJson('/api/wizard/advise', {
      method: 'POST',
      body: JSON.stringify({ answers, changedField }),
    });
  },

  adviseTournament(body: {
    playerCount: number;
    swissRounds: number;
    topCutConfig: TopCutConfig;
  }): Promise<TournamentAdvisorReport> {
    return requestJson<TournamentAdvisorReport>('/api/tournaments/advise', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  listTournaments(): Promise<{ tournaments: TournamentSummary[] }> {
    return requestJson<{ tournaments: TournamentSummary[] }>('/api/tournaments');
  },

  createTournament(
    payload: CreateTournamentPayload,
  ): Promise<{ tournament: TournamentSummary } & Partial<TournamentDetailResponse>> {
    return requestJson('/api/tournaments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getTournament(
    id: string,
    opts?: { viewerPlayerId?: string; viewerRole?: ViewerRole; signal?: AbortSignal },
  ): Promise<TournamentDetailResponse> {
    const sp = new URLSearchParams();
    if (opts?.viewerPlayerId) sp.set('viewerPlayerId', opts.viewerPlayerId);
    if (opts?.viewerRole) sp.set('viewerRole', opts.viewerRole);
    const qs = sp.toString();
    return requestJson<TournamentDetailResponse>(
      `/api/tournaments/${encodeURIComponent(id)}${qs ? `?${qs}` : ''}`,
      opts?.signal ? { signal: opts.signal } : undefined,
    );
  },

  getPlayerMatchHistory(
    tournamentId: string,
    playerId: string,
  ): Promise<PlayerMatchHistoryResponse> {
    return requestJson(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/players/${encodeURIComponent(playerId)}/history`,
    );
  },

  getJoinPreview(code: string): Promise<JoinPreviewResponse> {
    return requestJson(`/api/join/${encodeURIComponent(code)}`);
  },

  registerByJoinCode(
    code: string,
    body: {
      displayName?: string;
      deck?: Deck3on3Input;
      slots?: [BeyComboInput, BeyComboInput, BeyComboInput];
      loadoutId?: string;
      reserveSeatWithoutDeck?: boolean;
    },
  ): Promise<JoinRegisterResponse> {
    return requestJson(`/api/join/${encodeURIComponent(code)}/register`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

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
  ): Promise<{
    ok: true;
    tournament: TournamentSummary;
    checkedInPlayer?: TournamentPlayer;
    promotedPlayerIds?: string[];
    checkedInCount: number;
  }> {
    return requestJson(`/api/tournaments/${encodeURIComponent(tournamentId)}/check-in`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  bulkPasteRoster(
    tournamentId: string,
    body: { rawText: string; autoCheckIn?: boolean },
  ): Promise<{
    ok: true;
    addedPlayers: TournamentPlayer[];
    waitlistedPlayers: TournamentWaitlistEntry[];
    skippedDuplicates: string[];
    tournament: TournamentSummary;
  }> {
    return requestJson(`/api/tournaments/${encodeURIComponent(tournamentId)}/roster/bulk-paste`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  drawFromWaitlist(
    tournamentId: string,
    body: { count: number },
  ): Promise<{
    ok: true;
    drawn: TournamentPlayer[];
    remainingWaitlistCount: number;
    tournament: TournamentSummary;
  }> {
    return requestJson(`/api/tournaments/${encodeURIComponent(tournamentId)}/waitlist/draw`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  dropOrRestorePlayer(
    tournamentId: string,
    playerId: string,
    body: { reason?: string; undo?: boolean } = {},
  ): Promise<TournamentDetailResponse & { ok: true; player: TournamentPlayer }> {
    return requestJson(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/players/${encodeURIComponent(playerId)}/drop`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
  },

  startTournamentFromRegistration(
    tournamentId: string,
    body?: {
      requireCheckedIn?: boolean;
      autoFillMissingDecksForDemo?: boolean;
    },
  ): Promise<TournamentDetailResponse & { ok: true }> {
    return requestJson(`/api/tournaments/${encodeURIComponent(tournamentId)}/start-swiss`, {
      method: 'POST',
      body: JSON.stringify(body ?? {}),
    });
  },

  submitPlayerDeck(
    tournamentId: string,
    playerId: string,
    body: { phase: 'PHASE_1' | 'PHASE_2'; deck: Deck3on3Input },
  ): Promise<{
    ok?: boolean;
    registration?: VisibleDeckRegistration;
    validation?: Deck3on3ValidationResult;
  }> {
    return requestJson(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/players/${encodeURIComponent(playerId)}/deck`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
  },

  // --- Swiss & Round-Robin Scoring, Undo & Round Advance ---

  recordSwissMatch(
    tournamentId: string,
    body: {
      matchId: string;
      winnerId: string;
      p1Score: number;
      p2Score: number;
      judgeId?: string;
      autoAdvance?: boolean;
      bouts?: unknown[];
    },
  ): Promise<{
    ok?: boolean;
    currentSwissRound?: number;
    swissStandings?: EnrichedSwissStandingRow[];
    stadiums?: StadiumUnit[];
    roundAdvanceGuard?: RoundAdvanceGuardResult;
  }> {
    return requestJson(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/swiss/record`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
  },

  undoSwissMatch(
    tournamentId: string,
    body: { matchId: string; judgeId?: string },
  ): Promise<{
    ok: true;
    undoneMatchId: string;
    currentSwissRound: number;
    swissStandings: EnrichedSwissStandingRow[];
    roundAdvanceGuard: RoundAdvanceGuardResult;
    stadiums: StadiumUnit[];
  }> {
    return requestJson(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/swiss/undo`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
  },

  advanceSwissRound(
    tournamentId: string,
    body: { force?: boolean } = {},
  ): Promise<{
    ok: true;
    currentSwissRound: number;
    pairedNextRound: boolean;
    alreadyFinalRound: boolean;
    guard: RoundAdvanceGuardResult;
    swissRounds: SwissRoundRecord[];
    swissStandings: EnrichedSwissStandingRow[];
    stadiums: StadiumUnit[];
  }> {
    return requestJson(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/swiss/advance`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
  },

  recordRoundRobinMatch(
    tournamentId: string,
    body: {
      matchId: string;
      winnerId: string;
      p1Score: number;
      p2Score: number;
      judgeId?: string;
    },
  ): Promise<{
    ok: true;
    matchId: string;
    result: RoundRobinMatchResult;
    matchState: EnrichedMatchState;
    roundRobinStandings: EnrichedRoundRobinStandingRow[];
    roundAdvanceGuard: RoundAdvanceGuardResult;
    tournament: TournamentSummary;
    stadiums: StadiumUnit[];
  }> {
    return requestJson(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/round-robin/record`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
  },

  undoRoundRobinMatch(
    tournamentId: string,
    body: { matchId: string; judgeId?: string },
  ): Promise<{
    ok: true;
    undoneMatchId: string;
    roundRobinStandings: EnrichedRoundRobinStandingRow[];
    roundAdvanceGuard: RoundAdvanceGuardResult;
    tournament: TournamentSummary;
    stadiums: StadiumUnit[];
  }> {
    return requestJson(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/round-robin/undo`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
  },

  // --- v4 Assistant Judges & Score Correction Requests ---

  inviteJudge(
    tournamentId: string,
    body: {
      displayName: string;
      assignedTables: JudgeAssignedTables;
      isAlsoPlayer?: boolean;
    },
  ): Promise<{
    ok: true;
    judge: JudgeAssignment;
    inviteCode: string;
    inviteUrl: string;
  }> {
    return requestJson(`/api/tournaments/${encodeURIComponent(tournamentId)}/judges/invite`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  joinJudge(
    tournamentId: string,
    body: { inviteCode: string; displayName?: string },
  ): Promise<{
    ok: true;
    judge: JudgeAssignment;
    tournamentId: string;
  }> {
    return requestJson(`/api/tournaments/${encodeURIComponent(tournamentId)}/judges/join`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  updateJudgeTables(
    tournamentId: string,
    judgeId: string,
    body: { assignedTables: JudgeAssignedTables },
  ): Promise<{
    ok: true;
    judge: JudgeAssignment;
    judges: JudgeAssignment[];
  }> {
    return requestJson(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/judges/${encodeURIComponent(judgeId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      },
    );
  },

  removeJudge(
    tournamentId: string,
    judgeId: string,
  ): Promise<{
    ok: true;
    removedJudgeId: string;
    judges: JudgeAssignment[];
  }> {
    return requestJson(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/judges/${encodeURIComponent(judgeId)}`,
      {
        method: 'DELETE',
      },
    );
  },

  createScoreCorrection(
    tournamentId: string,
    body: {
      matchId: string;
      tableNumber?: number;
      roundLabel?: string;
      requestedByJudgeId: string;
      requestedByName?: string;
      proposedScoreP1: number;
      proposedScoreP2: number;
      proposedWinnerId: string;
      reason: string;
    },
  ): Promise<{
    ok: true;
    request: ScoreCorrectionRequest;
    correctionRequests: ScoreCorrectionRequest[];
  }> {
    return requestJson(`/api/tournaments/${encodeURIComponent(tournamentId)}/corrections`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  reviewScoreCorrection(
    tournamentId: string,
    requestId: string,
    body: {
      action: 'APPROVE' | 'REJECT';
      reviewedByJudgeId?: string;
      reviewNote?: string;
    },
  ): Promise<{
    ok: true;
    request: ScoreCorrectionRequest;
    correctionRequests: ScoreCorrectionRequest[];
    swissStandings: EnrichedSwissStandingRow[];
    roundRobinStandings: EnrichedRoundRobinStandingRow[];
    timedRankedStandings: EnrichedTimedRankedStandingRow[];
    matchState: EnrichedMatchState | null;
  }> {
    return requestJson(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/corrections/${encodeURIComponent(requestId)}/review`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
  },

  // --- v4 Live Timed Ranked Queue Pool ---

  updateTimedRankedQueue(
    tournamentId: string,
    body: { playerId: string; status: 'QUEUED' | 'RESTING' | 'IDLE' },
  ): Promise<{
    ok: true;
    playerId: string;
    queueEntry: TimedRankedQueueEntry;
    timedRankedQueue: Record<string, TimedRankedQueueEntry>;
  }> {
    return requestJson(`/api/tournaments/${encodeURIComponent(tournamentId)}/ranked/queue`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  matchmakeTimedRanked(
    tournamentId: string,
    body: { allowRematches?: boolean; maxMatchesPerPlayer?: number } = {},
  ): Promise<{
    ok: true;
    assignments: Array<TimedRankedAssignment & { matchId: string }>;
    waitingPlayerIds: string[];
    detail: TournamentDetailResponse;
  }> {
    return requestJson(`/api/tournaments/${encodeURIComponent(tournamentId)}/ranked/matchmake`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  recordTimedRankedMatch(
    tournamentId: string,
    body: {
      matchId: string;
      winnerId: string;
      p1Score: number;
      p2Score: number;
      judgeId?: string;
    },
  ): Promise<{
    ok: true;
    matchId: string;
    timedRankedStandings: EnrichedTimedRankedStandingRow[];
    timedRankedQueue: Record<string, TimedRankedQueueEntry>;
    timedRankedActiveMatches: TimedRankedActiveMatch[];
    matchState: EnrichedMatchState;
  }> {
    return requestJson(`/api/tournaments/${encodeURIComponent(tournamentId)}/ranked/record`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  // --- Top Cut Phases & Event-Sourced Outbox Sync ---

  advanceToTopCut(tournamentId: string): Promise<unknown> {
    return requestJson(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/phase/advance-to-topcut`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      },
    );
  },

  lockTopCutDecks(tournamentId: string): Promise<unknown> {
    return requestJson(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/phase/lock-topcut-decks`,
      {
        method: 'POST',
        body: JSON.stringify({}),
      },
    );
  },

  submitCommand(
    tournamentId: string,
    command: OutboxCommand,
  ): Promise<CommandSubmitExtendedAck> {
    return requestJson<CommandSubmitExtendedAck>(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/commands`,
      {
        method: 'POST',
        body: JSON.stringify(command),
      },
    );
  },

  getEventsAfter(
    tournamentId: string,
    afterSeq: number,
  ): Promise<EventCatchupResponse> {
    return requestJson<EventCatchupResponse>(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/events?after_seq=${encodeURIComponent(String(afterSeq))}`,
    );
  },

  getConflicts(tournamentId: string): Promise<{ conflicts: ConflictRecord[] }> {
    return requestJson<{ conflicts: ConflictRecord[] }>(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/conflicts`,
    );
  },

  resolveConflict(
    tournamentId: string,
    conflictId: string,
    body: {
      action: 'DISCARD' | 'OVERRIDE';
      headJudgeId: string;
      overrideScoreP1?: number;
      overrideScoreP2?: number;
      winnerSide?: 'P1' | 'P2';
      reason?: string;
    },
  ): Promise<unknown> {
    return requestJson(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/conflicts/${encodeURIComponent(conflictId)}/resolve`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
  },

  // --- Meta & Discussions ---

  getMeta(params?: {
    tournamentId?: string;
    segment?: 'ALL' | 'SWISS' | 'TOPCUT';
    region?: string;
    format?: 'ALL' | '3ON3' | '1ON1';
    windowDays?: number | null;
    minPlayers?: number;
    skillTier?: 'ALL' | 'HIGH_ELO';
    includePrivate?: boolean;
  }): Promise<MetaApiResponse> {
    const sp = new URLSearchParams();
    if (params?.tournamentId) sp.set('tournamentId', params.tournamentId);
    if (params?.segment) sp.set('segment', params.segment);
    if (params?.region && params.region !== 'ALL') sp.set('region', params.region);
    if (params?.format && params.format !== 'ALL') sp.set('format', params.format);
    if (params?.windowDays && params.windowDays > 0) sp.set('windowDays', String(params.windowDays));
    if (params?.minPlayers && params.minPlayers > 0) sp.set('minPlayers', String(params.minPlayers));
    if (params?.skillTier && params.skillTier !== 'ALL') sp.set('skillTier', params.skillTier);
    if (params?.includePrivate) sp.set('includePrivate', 'true');
    const qs = sp.toString();
    return requestJson<MetaApiResponse>(`/api/meta${qs ? `?${qs}` : ''}`);
  },

  getPartSynergy(anchorPartId: string, region?: string): Promise<PartSynergyResponse> {
    const sp = new URLSearchParams();
    sp.set('anchorPartId', anchorPartId);
    if (region && region !== 'ALL') sp.set('region', region);
    return requestJson<PartSynergyResponse>(`/api/meta/synergy?${sp.toString()}`);
  },

  getDiscussions(params?: {
    targetType?: string;
    targetId?: string;
    viewerUserId?: string;
  }): Promise<{ discussions?: DiscussionPost[]; posts?: DiscussionPost[] }> {
    const sp = new URLSearchParams();
    if (params?.targetType) sp.set('targetType', params.targetType);
    if (params?.targetId) sp.set('targetId', params.targetId);
    if (params?.viewerUserId) sp.set('viewerUserId', params.viewerUserId);
    const qs = sp.toString();
    return requestJson(`/api/discussions${qs ? `?${qs}` : ''}`);
  },

  createDiscussion(body: {
    targetType: 'PART' | 'DECK' | 'TOURNAMENT' | 'MATCHUP';
    targetId: string;
    authorName: string;
    body: string;
    embeddedDeckSnapshotId?: string;
    embeddedComboPartIds?: string[];
  }): Promise<{ post?: DiscussionPost; discussion?: DiscussionPost }> {
    return requestJson('/api/discussions', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  reportDiscussion(
    postId: string,
    body: {
      reporterUserId: string;
      targetUserId: string;
      reason: UgcReportReason;
      details?: string;
      blockAuthor?: boolean;
    },
  ): Promise<{ ok?: boolean; report?: unknown }> {
    return requestJson(`/api/discussions/${encodeURIComponent(postId)}/report`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  // --- v4 Regional Community Leaderboard ---

  getLeaderboard(params?: {
    region?: string;
    tier?: string;
    q?: string;
  }): Promise<CommunityLeaderboardResponse> {
    const sp = new URLSearchParams();
    if (params?.region && params.region !== 'ALL') sp.set('region', params.region);
    if (params?.tier && params.tier !== 'ALL') sp.set('tier', params.tier);
    if (params?.q && params.q.trim()) sp.set('q', params.q.trim());
    const qs = sp.toString();
    return requestJson<CommunityLeaderboardResponse>(
      `/api/leaderboard${qs ? `?${qs}` : ''}`,
    );
  },

  submitLeaderboardResult(body: {
    playerName: string;
    handle?: string;
    region: LeaderboardRegionCode;
    district?: string;
    eventName: string;
    tier: CommunityEventTier;
    placement: number;
    date?: string;
    proofUrl?: string;
    notes?: string;
  }): Promise<{
    ok: true;
    submission: CommunityLeaderboardSubmission;
    pendingSubmissionsCount: number;
    message: string;
  }> {
    return requestJson('/api/leaderboard/submit', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  // --- v5 My Events Hub, Public Event Square, Honest Pulse & Host Club Selector ---

  getEcosystemPulse(): Promise<HonestEcosystemPulseResponse> {
    return requestJson<HonestEcosystemPulseResponse>('/api/pulse');
  },

  getEventSquare(): Promise<EventSquareResponse> {
    return requestJson<EventSquareResponse>('/api/events/square');
  },

  getMyTournaments(): Promise<MyTournamentsHubResponse> {
    return requestJson<MyTournamentsHubResponse>('/api/me/tournaments');
  },

  archiveMyTournaments(body: {
    tournamentIds: string[];
    scope: 'REGISTERED' | 'MANAGED';
    undo?: boolean;
  }): Promise<{
    ok: true;
    scope: 'REGISTERED' | 'MANAGED';
    archivedCount: number;
    hiddenEventRefs: HiddenEventRef[];
  }> {
    return requestJson('/api/me/tournaments/archive', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  listClubsForHost(): Promise<{
    total: number;
    regions: LeaderboardRegionCode[];
    clubs: ClubSummaryLite[];
  }> {
    return requestJson('/api/clubs');
  },

  // --- v9 Reversible Tournament Ops (Forfeit, Edit Score, Rollback, Swap Bracket Slots) ---

  forfeitMatch(
    tournamentId: string,
    matchId: string,
    body: {
      absentSide: ForfeitSide;
      dropAbsentPlayer?: boolean;
      reason?: string;
      judgeId?: string;
    },
  ): Promise<ForfeitMatchResponse> {
    return requestJson<ForfeitMatchResponse>(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/matches/${encodeURIComponent(matchId)}/forfeit`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
  },

  editMatchScore(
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
  ): Promise<EditMatchScoreResponse> {
    return requestJson<EditMatchScoreResponse>(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/matches/${encodeURIComponent(matchId)}/score`,
      {
        method: 'PATCH',
        body: JSON.stringify(body),
      },
    );
  },

  rollbackSwissRound(
    tournamentId: string,
    body: { confirm?: boolean; reason?: string } = {},
  ): Promise<RollbackSwissRoundResponse> {
    return requestJson<RollbackSwissRoundResponse>(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/swiss/rollback-round`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
  },

  rollbackTopCutToSwiss(
    tournamentId: string,
    body: { confirm?: boolean; reason?: string } = {},
  ): Promise<RollbackTopCutResponse> {
    return requestJson<RollbackTopCutResponse>(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/topcut/rollback-to-swiss`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
  },

  swapBracketSlots(
    tournamentId: string,
    body: {
      from: BracketSlotRef;
      to: BracketSlotRef;
      confirmCascadeReset?: boolean;
      reason?: string;
    },
  ): Promise<SwapBracketSlotsResponse> {
    return requestJson<SwapBracketSlotsResponse>(
      `/api/tournaments/${encodeURIComponent(tournamentId)}/bracket/swap-slots`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    );
  },
};
