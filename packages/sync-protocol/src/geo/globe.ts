import {
  assertValidWgs84,
  toRfc7946Point,
  type Rfc7946Point,
  type Wgs84Coord
} from './crs.js';

export type OrganizerTrustTier =
  | 'TIER_0_LINK_ONLY'
  | 'TIER_1_VERIFIED_TO'
  | 'TIER_2_OFFICIAL_SHOP';

export type TournamentPinStatus =
  | 'UPCOMING'
  | 'REGISTRATION_OPEN'
  | 'CHECK_IN'
  | 'LIVE_PULSING'
  | 'COMPLETED'
  | 'STALE_DEMOTED';

export type VenueFeatureTag =
  | 'OFFICIAL_STADIUMS'
  | 'CX_EXPAND_LEGAL'
  | 'THREE_ON_THREE'
  | 'MULTILINGUAL_STAFF'
  | 'TRANSIT_ACCESS'
  | 'PARKING_AVAILABLE'
  | 'LIVESTREAM_STAGE';

export type HomeRegion = 'CN_MAINLAND' | 'GLOBAL_HK';

export const DEFAULT_HEARTBEAT_TTL_MS = 15 * 60 * 1000;

export interface TournamentPin {
  readonly id: string;
  readonly name: string;
  readonly localeNames: Readonly<Record<string, string>>;
  readonly location: Wgs84Coord;
  readonly isoCountry: string;
  readonly ianaTimezone: string;
  readonly organizerId: string;
  readonly trustTier: OrganizerTrustTier;
  readonly status: TournamentPinStatus;
  readonly startsAtUtc: number;
  readonly lastHeartbeatAtUtc: number;
  readonly heartbeatTtlMs?: number;
  readonly checkedInPlayers: number;
  readonly maxPlayers: number;
  readonly venueTags: readonly VenueFeatureTag[];
  readonly homeRegion: HomeRegion;
}

export interface GlobePinProperties {
  readonly id: string;
  readonly name: string;
  readonly localeNames: Readonly<Record<string, string>>;
  readonly isoCountry: string;
  readonly ianaTimezone: string;
  readonly organizerId: string;
  readonly trustTier: OrganizerTrustTier;
  readonly status: TournamentPinStatus;
  readonly startsAtUtc: number;
  readonly lastHeartbeatAtUtc: number;
  readonly checkedInPlayers: number;
  readonly maxPlayers: number;
  readonly venueTags: readonly VenueFeatureTag[];
  readonly homeRegion: HomeRegion;
}

export interface GlobePinFeature {
  readonly type: 'Feature';
  readonly id: string;
  readonly geometry: Rfc7946Point;
  readonly properties: GlobePinProperties;
}

export interface GlobeFeatureCollection {
  readonly type: 'FeatureCollection';
  readonly metadata: {
    readonly crs: 'WGS84';
    readonly rfc7946Compliant: true;
    readonly generatedAtUtc: number;
    readonly excludedLinkOnlyCount: number;
  };
  readonly features: readonly GlobePinFeature[];
}

export function canPublishToGlobalGlobe(tier: OrganizerTrustTier): boolean {
  return tier === 'TIER_1_VERIFIED_TO' || tier === 'TIER_2_OFFICIAL_SHOP';
}

export function evaluateHeartbeatTtl(
  pin: TournamentPin,
  nowUtcMs: number
): TournamentPin {
  if (pin.status !== 'LIVE_PULSING') {
    return pin;
  }
  const ttl = pin.heartbeatTtlMs ?? DEFAULT_HEARTBEAT_TTL_MS;
  if (nowUtcMs - pin.lastHeartbeatAtUtc > ttl) {
    return {
      ...pin,
      status: 'STALE_DEMOTED'
    };
  }
  return pin;
}

export function refreshPinHeartbeat(
  pin: TournamentPin,
  heartbeatAtUtc: number
): TournamentPin {
  const nextStatus: TournamentPinStatus =
    pin.status === 'STALE_DEMOTED' || pin.status === 'CHECK_IN'
      ? 'LIVE_PULSING'
      : pin.status;
  return {
    ...pin,
    status: nextStatus,
    lastHeartbeatAtUtc: heartbeatAtUtc
  };
}

export function sweepStaleLivePins(
  pins: readonly TournamentPin[],
  nowUtcMs: number
): { pins: TournamentPin[]; demotedIds: string[] } {
  const demotedIds: string[] = [];
  const nextPins = pins.map((pin) => {
    const evaluated = evaluateHeartbeatTtl(pin, nowUtcMs);
    if (pin.status === 'LIVE_PULSING' && evaluated.status === 'STALE_DEMOTED') {
      demotedIds.push(pin.id);
    }
    return evaluated;
  });
  return { pins: nextPins, demotedIds };
}

/**
 * Builds an RFC 7946 WGS-84 GeoJSON FeatureCollection for public globe discovery.
 * Automatically filters out `TIER_0_LINK_ONLY` sandboxes and demotes stale live beacons.
 */
export function buildGlobeFeatureCollection(
  pins: readonly TournamentPin[],
  nowUtcMs: number = Date.now()
): GlobeFeatureCollection {
  let excludedLinkOnlyCount = 0;
  const features: GlobePinFeature[] = [];

  for (const rawPin of pins) {
    assertValidWgs84(rawPin.location);
    if (!canPublishToGlobalGlobe(rawPin.trustTier)) {
      excludedLinkOnlyCount += 1;
      continue;
    }
    const pin = evaluateHeartbeatTtl(rawPin, nowUtcMs);
    features.push({
      type: 'Feature',
      id: pin.id,
      geometry: toRfc7946Point(pin.location),
      properties: {
        id: pin.id,
        name: pin.name,
        localeNames: pin.localeNames,
        isoCountry: pin.isoCountry,
        ianaTimezone: pin.ianaTimezone,
        organizerId: pin.organizerId,
        trustTier: pin.trustTier,
        status: pin.status,
        startsAtUtc: pin.startsAtUtc,
        lastHeartbeatAtUtc: pin.lastHeartbeatAtUtc,
        checkedInPlayers: pin.checkedInPlayers,
        maxPlayers: pin.maxPlayers,
        venueTags: pin.venueTags,
        homeRegion: pin.homeRegion
      }
    });
  }

  return {
    type: 'FeatureCollection',
    metadata: {
      crs: 'WGS84',
      rfc7946Compliant: true,
      generatedAtUtc: nowUtcMs,
      excludedLinkOnlyCount
    },
    features
  };
}

export interface HexClusterCell {
  readonly clusterId: string;
  readonly resolutionTier: number;
  readonly centroid: Wgs84Coord;
  readonly count: number;
  readonly livePulsingCount: number;
  readonly highestTrustTier: OrganizerTrustTier;
  readonly isoCountries: readonly string[];
  readonly pinIds: readonly string[];
  readonly bounds: {
    readonly minLng: number;
    readonly maxLng: number;
    readonly minLat: number;
    readonly maxLat: number;
  };
}

/**
 * Maps Web/Globe zoom levels (0..16) to H3-equivalent resolution tiers (1..7)
 * and cell angular radii in degrees (pure TypeScript, zero native binaries).
 */
export function zoomToHexResolution(zoom: number): {
  resolutionTier: number;
  cellSizeDeg: number;
} {
  if (zoom < 2.5) return { resolutionTier: 1, cellSizeDeg: 14.0 };
  if (zoom < 4.5) return { resolutionTier: 2, cellSizeDeg: 6.5 };
  if (zoom < 6.5) return { resolutionTier: 3, cellSizeDeg: 2.8 };
  if (zoom < 8.5) return { resolutionTier: 4, cellSizeDeg: 1.1 };
  if (zoom < 10.5) return { resolutionTier: 5, cellSizeDeg: 0.4 };
  if (zoom < 12.5) return { resolutionTier: 6, cellSizeDeg: 0.14 };
  return { resolutionTier: 7, cellSizeDeg: 0.045 };
}

function axialHexRound(qf: number, rf: number): { q: number; r: number } {
  const sf = -qf - rf;
  let q = Math.round(qf);
  let r = Math.round(rf);
  const s = Math.round(sf);

  const qDiff = Math.abs(q - qf);
  const rDiff = Math.abs(r - rf);
  const sDiff = Math.abs(s - sf);

  if (qDiff > rDiff && qDiff > sDiff) {
    q = -r - s;
  } else if (rDiff > sDiff) {
    r = -q - s;
  }
  return { q, r };
}

function latLngToHexCellKey(
  lng: number,
  lat: number,
  resolutionTier: number,
  cellSizeDeg: number
): string {
  // Flat-top axial hexagonal projection over degrees.
  const qf = ((2 / 3) * lng) / cellSizeDeg;
  const rf = ((-1 / 3) * lng + (Math.sqrt(3) / 3) * lat) / cellSizeDeg;
  const { q, r } = axialHexRound(qf, rf);
  return `h3sim-r${resolutionTier}:${q}:${r}`;
}

function tierRank(tier: OrganizerTrustTier): number {
  switch (tier) {
    case 'TIER_2_OFFICIAL_SHOP':
      return 2;
    case 'TIER_1_VERIFIED_TO':
      return 1;
    case 'TIER_0_LINK_ONLY':
      return 0;
  }
}

export function clusterGlobePins(
  pins: readonly TournamentPin[],
  zoom: number,
  nowUtcMs: number = Date.now()
): HexClusterCell[] {
  const { resolutionTier, cellSizeDeg } = zoomToHexResolution(zoom);
  const buckets = new Map<string, TournamentPin[]>();

  for (const rawPin of pins) {
    if (!canPublishToGlobalGlobe(rawPin.trustTier)) continue;
    const pin = evaluateHeartbeatTtl(rawPin, nowUtcMs);
    const key = latLngToHexCellKey(
      pin.location.lng,
      pin.location.lat,
      resolutionTier,
      cellSizeDeg
    );
    const list = buckets.get(key);
    if (list) {
      list.push(pin);
    } else {
      buckets.set(key, [pin]);
    }
  }

  const clusters: HexClusterCell[] = [];
  for (const [clusterId, bucket] of buckets.entries()) {
    let sumLng = 0;
    let sumLat = 0;
    let minLng = Infinity;
    let maxLng = -Infinity;
    let minLat = Infinity;
    let maxLat = -Infinity;
    let livePulsingCount = 0;
    let highestTrustTier: OrganizerTrustTier = 'TIER_1_VERIFIED_TO';
    const countries = new Set<string>();
    const pinIds: string[] = [];

    for (const pin of bucket) {
      sumLng += pin.location.lng;
      sumLat += pin.location.lat;
      minLng = Math.min(minLng, pin.location.lng);
      maxLng = Math.max(maxLng, pin.location.lng);
      minLat = Math.min(minLat, pin.location.lat);
      maxLat = Math.max(maxLat, pin.location.lat);
      if (pin.status === 'LIVE_PULSING') {
        livePulsingCount += 1;
      }
      if (tierRank(pin.trustTier) > tierRank(highestTrustTier)) {
        highestTrustTier = pin.trustTier;
      }
      countries.add(pin.isoCountry);
      pinIds.push(pin.id);
    }

    clusters.push({
      clusterId,
      resolutionTier,
      centroid: {
        datum: 'WGS84',
        lng: Number((sumLng / bucket.length).toFixed(6)),
        lat: Number((sumLat / bucket.length).toFixed(6))
      },
      count: bucket.length,
      livePulsingCount,
      highestTrustTier,
      isoCountries: Array.from(countries).sort(),
      pinIds,
      bounds: { minLng, maxLng, minLat, maxLat }
    });
  }

  return clusters.sort((a, b) => b.count - a.count || a.clusterId.localeCompare(b.clusterId));
}

export interface OrganizerProfile {
  readonly organizerId: string;
  readonly displayName: string;
  readonly tier: OrganizerTrustTier;
  readonly completedEvents: number;
  readonly totalVerifiedCheckIns: number;
  readonly businessDocVerified: boolean;
  readonly venueWalkthroughVideoVerified: boolean;
  readonly venueTags: readonly VenueFeatureTag[];
  readonly unresolvedFraudFlags: number;
  readonly auditTrail: readonly TrustTransitionEvent[];
}

export interface TrustTransitionEvent {
  readonly fromTier: OrganizerTrustTier;
  readonly toTier: OrganizerTrustTier;
  readonly reason: string;
  readonly timestampUtc: number;
}

export interface CompletedEventProof {
  readonly tournamentId: string;
  readonly completionRate: number;
  readonly verifiedCheckIns: number;
  readonly timestampUtc: number;
}

export interface OfficialShopVerificationProof {
  readonly businessDocVerified: boolean;
  readonly venueWalkthroughVideoVerified: boolean;
  readonly venueTags: readonly VenueFeatureTag[];
  readonly timestampUtc: number;
}

export const MIN_VERIFIED_CHECKINS_FOR_TIER_1 = 4;

export function createOrganizerProfile(
  organizerId: string,
  displayName: string
): OrganizerProfile {
  return {
    organizerId,
    displayName,
    tier: 'TIER_0_LINK_ONLY',
    completedEvents: 0,
    totalVerifiedCheckIns: 0,
    businessDocVerified: false,
    venueWalkthroughVideoVerified: false,
    venueTags: [],
    unresolvedFraudFlags: 0,
    auditTrail: []
  };
}

/**
 * start.gg-inspired Trust Ladder transition:
 * Auto-promotes `TIER_0_LINK_ONLY` -> `TIER_1_VERIFIED_TO` when the organizer finishes
 * their 1st tournament to 100% completion with real verified check-ins and zero fraud flags.
 */
export function recordCompletedEventForTrustLadder(
  profile: OrganizerProfile,
  proof: CompletedEventProof
): { profile: OrganizerProfile; promoted: boolean } {
  const isQualifyingCompletion =
    proof.completionRate >= 1.0 &&
    proof.verifiedCheckIns >= MIN_VERIFIED_CHECKINS_FOR_TIER_1;

  const updatedCompleted =
    profile.completedEvents + (isQualifyingCompletion ? 1 : 0);
  const updatedCheckIns =
    profile.totalVerifiedCheckIns + Math.max(0, proof.verifiedCheckIns);

  const shouldPromote =
    profile.tier === 'TIER_0_LINK_ONLY' &&
    isQualifyingCompletion &&
    profile.unresolvedFraudFlags === 0;

  if (!shouldPromote) {
    return {
      promoted: false,
      profile: {
        ...profile,
        completedEvents: updatedCompleted,
        totalVerifiedCheckIns: updatedCheckIns
      }
    };
  }

  return {
    promoted: true,
    profile: {
      ...profile,
      tier: 'TIER_1_VERIFIED_TO',
      completedEvents: updatedCompleted,
      totalVerifiedCheckIns: updatedCheckIns,
      auditTrail: [
        ...profile.auditTrail,
        {
          fromTier: 'TIER_0_LINK_ONLY',
          toTier: 'TIER_1_VERIFIED_TO',
          reason: `Auto-promoted after completing tournament ${proof.tournamentId} (100% completion, ${proof.verifiedCheckIns} verified check-ins)`,
          timestampUtc: proof.timestampUtc
        }
      ]
    }
  };
}

/**
 * WPN-inspired Brick-and-Mortar Official Shop verification:
 * Promotes to `TIER_2_OFFICIAL_SHOP` only when BOTH business ownership docs AND
 * store video walkthrough are verified with zero unresolved fraud flags.
 */
export function verifyOfficialShopForTrustLadder(
  profile: OrganizerProfile,
  proof: OfficialShopVerificationProof
): { profile: OrganizerProfile; promoted: boolean; denialReason?: string } {
  if (profile.unresolvedFraudFlags > 0) {
    return {
      profile,
      promoted: false,
      denialReason: 'Unresolved fraud flags prevent Tier 2 verification'
    };
  }
  if (!proof.businessDocVerified || !proof.venueWalkthroughVideoVerified) {
    return {
      profile: {
        ...profile,
        businessDocVerified: proof.businessDocVerified,
        venueWalkthroughVideoVerified: proof.venueWalkthroughVideoVerified
      },
      promoted: false,
      denialReason:
        'Both business ownership documentation and venue video walkthrough must be verified'
    };
  }

  const alreadyTier2 = profile.tier === 'TIER_2_OFFICIAL_SHOP';
  const nextTrail = alreadyTier2
    ? profile.auditTrail
    : [
        ...profile.auditTrail,
        {
          fromTier: profile.tier,
          toTier: 'TIER_2_OFFICIAL_SHOP' as const,
          reason: 'Verified business ownership documentation + venue walkthrough video',
          timestampUtc: proof.timestampUtc
        }
      ];

  return {
    promoted: !alreadyTier2,
    profile: {
      ...profile,
      tier: 'TIER_2_OFFICIAL_SHOP',
      businessDocVerified: true,
      venueWalkthroughVideoVerified: true,
      venueTags: Array.from(new Set([...profile.venueTags, ...proof.venueTags])),
      auditTrail: nextTrail
    }
  };
}

export function flagOrganizerFraudAndDemote(
  profile: OrganizerProfile,
  reason: string,
  timestampUtc: number
): OrganizerProfile {
  const nextFlags = profile.unresolvedFraudFlags + 1;
  const nextTrail =
    profile.tier === 'TIER_0_LINK_ONLY'
      ? profile.auditTrail
      : [
          ...profile.auditTrail,
          {
            fromTier: profile.tier,
            toTier: 'TIER_0_LINK_ONLY' as const,
            reason: `Demoted due to fraud flag: ${reason}`,
            timestampUtc
          }
        ];

  return {
    ...profile,
    tier: 'TIER_0_LINK_ONLY',
    unresolvedFraudFlags: nextFlags,
    auditTrail: nextTrail
  };
}
