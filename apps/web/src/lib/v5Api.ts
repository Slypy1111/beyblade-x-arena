import type {
  ClubLeaderboardContributor,
  ClubLeaderboardRow,
  ClubRole,
  ClubSocialChannel,
  ClubSocialChannelKind,
  ClubSocialPlatform,
  CommunityEventTier,
  JudgeAssignment,
  LeaderboardVerificationLevel,
  RefereeBillingUnit,
  RefereeCertLevel,
  RefereeNextLevelProgress,
  RefereeQuizGradeResult,
  RefereeRateCard,
} from '@beyblade-x/domain';
import { buildAuthHeaders, resolveApiUrl } from './runtimeConfig.ts';

export type {
  ClubLeaderboardContributor,
  ClubLeaderboardRow,
  ClubRole,
  ClubSocialChannel,
  ClubSocialChannelKind,
  ClubSocialPlatform,
  CommunityEventTier,
  JudgeAssignment,
  LeaderboardVerificationLevel,
  RefereeBillingUnit,
  RefereeCertLevel,
  RefereeNextLevelProgress,
  RefereeQuizGradeResult,
  RefereeRateCard,
};

export type V5RegionCode = 'HK' | 'TW' | 'JP' | 'SEA' | 'CN';

export class V5ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly body: unknown;

  constructor(status: number, message: string, code = 'API_ERROR', body?: unknown) {
    super(message);
    this.name = 'V5ApiError';
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

async function v5RequestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const extraHeaders: Record<string, string> = {};
  if (init?.body !== undefined) {
    extraHeaders['Content-Type'] = 'application/json';
  }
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
    const code =
      typeof parsed === 'object' && parsed !== null && 'error' in parsed
        ? String((parsed as { error: unknown }).error)
        : `HTTP_${res.status}`;
    const msg =
      typeof parsed === 'object' && parsed !== null && 'message' in parsed
        ? String((parsed as { message: unknown }).message)
        : code;
    throw new V5ApiError(res.status, msg, code, parsed);
  }

  return parsed as T;
}

// ============================================================================
// Club Ecosystem Types
// ============================================================================

export interface ClubRecord {
  clubId: string;
  name: string;
  tag: string;
  region: V5RegionCode;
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

export interface ClubListResponse {
  total: number;
  regions: V5RegionCode[];
  clubs: ClubSummaryItem[];
}

export interface MyClubsResponse {
  primaryClubId: string | null;
  myClubs: ClubSummaryItem[];
  pendingRequests: Array<ClubJoinRequestRecord & { clubName: string; clubTag: string }>;
}

export interface ClubLeaderboardResponse {
  disclaimer: string;
  weightingExplanation: string;
  activeQuorumMin: number;
  regions: V5RegionCode[];
  total: number;
  clubs: ClubLeaderboardRow[];
}

export interface CreateClubBody {
  name: string;
  tag: string;
  region: V5RegionCode;
  city: string;
  district: string;
  bio?: string;
  homeVenueName?: string | null;
  homeStoreId?: string | null;
  recruiting?: boolean;
  recruitmentNote?: string;
  socialChannels?: ClubSocialChannel[];
}

export interface UpdateClubBody {
  bio?: string;
  district?: string;
  homeVenueName?: string | null;
  recruiting?: boolean;
  recruitmentNote?: string;
  socialChannels?: ClubSocialChannel[];
}

// ============================================================================
// Verified Leaderboard Submission (v5 Extension)
// ============================================================================

export interface VerifiedLeaderboardSubmission {
  submissionId: string;
  playerName: string;
  handle?: string;
  region: V5RegionCode;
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

export interface SubmitVerifiedLeaderboardBody {
  playerName: string;
  handle?: string;
  region: V5RegionCode;
  district?: string;
  eventName: string;
  tier: CommunityEventTier;
  placement: number;
  verificationLevel?: LeaderboardVerificationLevel;
  fieldSize?: number;
  date?: string;
  proofUrl?: string;
  notes?: string;
}

// ============================================================================
// Certified Referee Registry & Witness Bookings Types
// ============================================================================

export interface RefereeQuizQuestionPublic {
  id: string;
  topic: string;
  promptZh: string;
  optionsZh: readonly [string, string, string, string];
}

export interface RefereeQuizResponse {
  passThresholdPct: number;
  totalQuestions: number;
  certificationFeeHkd: 0;
  questions: RefereeQuizQuestionPublic[];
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

export interface RefereeListResponse {
  total: number;
  certificationFeeHkd: 0;
  settlementDisclaimer: string;
  referees: RefereeDirectoryEntry[];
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

export interface MyRefereeDashboardResponse {
  profile: RefereeDirectoryEntry | null;
  nextLevelProgress: RefereeNextLevelProgress | null;
  incomingBookings: WitnessBookingRecord[];
  outgoingBookings: WitnessBookingRecord[];
  certificationFeeHkd: 0;
  settlementDisclaimer: string;
}

export interface ApplyRefereeBody {
  quizAnswers: number[];
  districts: string[];
  languages: string[];
  bio?: string;
  rateCard: {
    billingUnit: RefereeBillingUnit;
    amountHkd: number | null;
    travelNote?: string;
    availableForWitness: boolean;
    settlementMode?: string;
  };
}

export interface ApplyRefereeResponse {
  ok: true;
  feeHkd: 0;
  quizResult: RefereeQuizGradeResult;
  profile: RefereeDirectoryEntry;
}

export interface UpdateRefereeRateCardBody {
  billingUnit?: RefereeBillingUnit;
  amountHkd?: number | null;
  travelNote?: string;
  availableForWitness?: boolean;
}

export interface CreateWitnessBookingBody {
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
}

export interface RespondWitnessBookingBody {
  action: 'ACCEPT' | 'DECLINE' | 'CANCEL' | 'COMPLETE_SETTLED';
  note?: string;
}

export interface RespondWitnessBookingResponse {
  ok: true;
  booking: WitnessBookingRecord;
  refereeProfile: RefereeDirectoryEntry | null;
  boundJudge: JudgeAssignment | null;
}

export interface WitnessTournamentOption {
  id: string;
  name: string;
  city: string;
  venueAddress?: string | null;
  startsAt?: string | null;
  status: string;
  clubId?: string | null;
  eventTier?: CommunityEventTier | null;
}

// ============================================================================
// Club API Wrappers
// ============================================================================

export function listClubs(params?: {
  q?: string;
  region?: string;
  recruiting?: boolean;
}): Promise<ClubListResponse> {
  const sp = new URLSearchParams();
  if (params?.q && params.q.trim()) sp.set('q', params.q.trim());
  if (params?.region && params.region !== 'ALL') sp.set('region', params.region);
  if (params?.recruiting === true) sp.set('recruiting', 'true');
  const qs = sp.toString();
  return v5RequestJson<ClubListResponse>(`/api/clubs${qs ? `?${qs}` : ''}`);
}

export function getMyClubs(): Promise<MyClubsResponse> {
  return v5RequestJson<MyClubsResponse>('/api/me/clubs');
}

export function getClubDetail(clubId: string): Promise<ClubDetailResponse> {
  return v5RequestJson<ClubDetailResponse>(`/api/clubs/${encodeURIComponent(clubId)}`);
}

export function createClub(
  body: CreateClubBody,
): Promise<{ ok: true; club: ClubRecord; membership: ClubMemberRecord }> {
  return v5RequestJson('/api/clubs', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function updateClub(
  clubId: string,
  body: UpdateClubBody,
): Promise<{ ok: true; club: ClubRecord }> {
  return v5RequestJson(`/api/clubs/${encodeURIComponent(clubId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function createClubAnnouncement(
  clubId: string,
  body: { title: string; body: string; pinned?: boolean },
): Promise<{
  ok: true;
  announcement: ClubAnnouncementRecord;
  announcements: ClubAnnouncementRecord[];
}> {
  return v5RequestJson(`/api/clubs/${encodeURIComponent(clubId)}/announcements`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function deleteClubAnnouncement(
  clubId: string,
  annId: string,
): Promise<{ ok: true; deletedAnnouncementId: string }> {
  return v5RequestJson(
    `/api/clubs/${encodeURIComponent(clubId)}/announcements/${encodeURIComponent(annId)}`,
    {
      method: 'DELETE',
    },
  );
}

export function reportClubAnnouncement(
  clubId: string,
  annId: string,
  body: {
    reason?: 'SPAM_OR_FAKE_EVENT' | 'HARASSMENT_OR_HATE' | 'INAPPROPRIATE_MEDIA' | 'FRAUD_OR_SCAM' | 'ILLEGAL_CONTENT';
    details?: string;
    blockAuthor?: boolean;
  },
): Promise<{ ok: true; blocked: boolean }> {
  return v5RequestJson(
    `/api/clubs/${encodeURIComponent(clubId)}/announcements/${encodeURIComponent(annId)}/report`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );
}

export function requestJoinClub(
  clubId: string,
  body: { message?: string } = {},
): Promise<{ ok: true; request: ClubJoinRequestRecord }> {
  return v5RequestJson(`/api/clubs/${encodeURIComponent(clubId)}/join-requests`, {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function reviewClubJoinRequest(
  clubId: string,
  requestId: string,
  action: 'APPROVE' | 'REJECT',
): Promise<{
  ok: true;
  request: ClubJoinRequestRecord;
  membership: ClubMemberRecord | null;
}> {
  return v5RequestJson(
    `/api/clubs/${encodeURIComponent(clubId)}/join-requests/${encodeURIComponent(requestId)}/review`,
    {
      method: 'POST',
      body: JSON.stringify({ action }),
    },
  );
}

export function setPrimaryClub(
  clubId: string,
): Promise<{ ok: true; primaryClubId: string; primaryClubChangedAt: string }> {
  return v5RequestJson(`/api/clubs/${encodeURIComponent(clubId)}/primary`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function transferClubFounder(
  clubId: string,
  targetBladerId: string,
): Promise<{ ok: true; club: ClubRecord; newFounderBladerId: string }> {
  return v5RequestJson(`/api/clubs/${encodeURIComponent(clubId)}/transfer-founder`, {
    method: 'POST',
    body: JSON.stringify({ targetBladerId }),
  });
}

export function leaveClub(
  clubId: string,
): Promise<{ ok: true; leftClubId: string; primaryClubId: string | null }> {
  return v5RequestJson(`/api/clubs/${encodeURIComponent(clubId)}/leave`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

// ============================================================================
// Anti-Zerg Club Leaderboard & Verified Submission API Wrappers
// ============================================================================

export function getClubLeaderboard(params?: {
  region?: string;
}): Promise<ClubLeaderboardResponse> {
  const sp = new URLSearchParams();
  if (params?.region && params.region !== 'ALL') sp.set('region', params.region);
  const qs = sp.toString();
  return v5RequestJson<ClubLeaderboardResponse>(`/api/leaderboard/clubs${qs ? `?${qs}` : ''}`);
}

export function submitVerifiedLeaderboardResult(
  body: SubmitVerifiedLeaderboardBody,
): Promise<{
  ok: true;
  submission: VerifiedLeaderboardSubmission;
  pendingSubmissionsCount: number;
  message: string;
}> {
  return v5RequestJson('/api/leaderboard/submit', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

// ============================================================================
// Certified Referee & Non-Custodial Witness Booking API Wrappers
// ============================================================================

export function getRefereeQuiz(): Promise<RefereeQuizResponse> {
  return v5RequestJson<RefereeQuizResponse>('/api/referees/quiz');
}

export function listReferees(params?: {
  district?: string;
  minLevel?: string;
  availableOnly?: boolean;
}): Promise<RefereeListResponse> {
  const sp = new URLSearchParams();
  if (params?.district && params.district.trim() && params.district !== 'ALL') {
    sp.set('district', params.district.trim());
  }
  if (params?.minLevel && params.minLevel !== 'ALL') {
    sp.set('minLevel', params.minLevel);
  }
  if (params?.availableOnly === true) {
    sp.set('availableOnly', 'true');
  }
  const qs = sp.toString();
  return v5RequestJson<RefereeListResponse>(`/api/referees${qs ? `?${qs}` : ''}`);
}

export function getMyRefereeProfile(): Promise<MyRefereeDashboardResponse> {
  return v5RequestJson<MyRefereeDashboardResponse>('/api/referees/me');
}

export function applyReferee(body: ApplyRefereeBody): Promise<ApplyRefereeResponse> {
  return v5RequestJson<ApplyRefereeResponse>('/api/referees/apply', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function updateRefereeRateCard(
  body: UpdateRefereeRateCardBody,
): Promise<{ ok: true; profile: RefereeDirectoryEntry }> {
  return v5RequestJson('/api/referees/me/rate-card', {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export function createWitnessBooking(
  body: CreateWitnessBookingBody,
): Promise<{ ok: true; booking: WitnessBookingRecord }> {
  return v5RequestJson('/api/referees/bookings', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export function respondWitnessBooking(
  bookingId: string,
  body: RespondWitnessBookingBody,
): Promise<RespondWitnessBookingResponse> {
  return v5RequestJson<RespondWitnessBookingResponse>(
    `/api/referees/bookings/${encodeURIComponent(bookingId)}/respond`,
    {
      method: 'POST',
      body: JSON.stringify(body),
    },
  );
}

export function listWitnessTournaments(): Promise<{ tournaments: WitnessTournamentOption[] }> {
  return v5RequestJson<{ tournaments: WitnessTournamentOption[] }>(
    '/api/tournaments?publicOnly=true',
  );
}

export const v5Api = {
  listClubs,
  getMyClubs,
  getClubDetail,
  createClub,
  updateClub,
  createClubAnnouncement,
  deleteClubAnnouncement,
  reportClubAnnouncement,
  requestJoinClub,
  reviewClubJoinRequest,
  setPrimaryClub,
  transferClubFounder,
  leaveClub,
  getClubLeaderboard,
  submitVerifiedLeaderboardResult,
  getRefereeQuiz,
  listReferees,
  getMyRefereeProfile,
  applyReferee,
  updateRefereeRateCard,
  createWitnessBooking,
  respondWitnessBooking,
  listWitnessTournaments,
};
