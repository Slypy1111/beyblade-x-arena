import { describe, expect, it } from 'vitest';
import {
  buildGlobeFeatureCollection,
  canPublishToGlobalGlobe,
  clusterGlobePins,
  createOrganizerProfile,
  DEFAULT_HEARTBEAT_TTL_MS,
  flagOrganizerFraudAndDemote,
  recordCompletedEventForTrustLadder,
  refreshPinHeartbeat,
  sweepStaleLivePins,
  verifyOfficialShopForTrustLadder,
  type TournamentPin
} from '../geo/globe.js';

function makePin(overrides: Partial<TournamentPin> & { id: string }): TournamentPin {
  const now = 1_750_000_000_000;
  return {
    name: `Beyblade X Cup ${overrides.id}`,
    localeNames: { en: `Beyblade X Cup ${overrides.id}`, 'zh-HK': `爆旋陀螺賽 ${overrides.id}` },
    location: { datum: 'WGS84', lng: 114.1694, lat: 22.3193 },
    isoCountry: 'HK',
    ianaTimezone: 'Asia/Hong_Kong',
    organizerId: 'org-1',
    trustTier: 'TIER_1_VERIFIED_TO',
    status: 'LIVE_PULSING',
    startsAtUtc: now - 3_600_000,
    lastHeartbeatAtUtc: now - 60_000,
    checkedInPlayers: 35,
    maxPlayers: 64,
    venueTags: ['OFFICIAL_STADIUMS', 'THREE_ON_THREE'],
    homeRegion: 'GLOBAL_HK',
    ...overrides
  };
}

describe('Global Tournament Globe Contracts, Spatial Clustering & 3-Tier Trust Ladder', () => {
  it('builds RFC 7946 WGS-84 FeatureCollection and excludes TIER_0_LINK_ONLY sandboxes', () => {
    const now = 1_750_000_000_000;
    const pins: TournamentPin[] = [
      makePin({ id: 'tier0-spam', trustTier: 'TIER_0_LINK_ONLY' }),
      makePin({ id: 'tier1-hk', trustTier: 'TIER_1_VERIFIED_TO' }),
      makePin({
        id: 'tier2-tokyo',
        trustTier: 'TIER_2_OFFICIAL_SHOP',
        location: { datum: 'WGS84', lng: 139.7731, lat: 35.6984 },
        isoCountry: 'JP',
        ianaTimezone: 'Asia/Tokyo'
      })
    ];

    const fc = buildGlobeFeatureCollection(pins, now);
    expect(fc.type).toBe('FeatureCollection');
    expect(fc.metadata.crs).toBe('WGS84');
    expect(fc.metadata.rfc7946Compliant).toBe(true);
    expect(fc.metadata.excludedLinkOnlyCount).toBe(1);
    expect(fc.features.map((f) => f.id)).toEqual(['tier1-hk', 'tier2-tokyo']);
    expect(fc.features[1]?.geometry.coordinates).toEqual([139.7731, 35.6984]);
  });

  it('clusters 200 global pins across planet, regional, and city zoom tiers while conserving total pin counts', () => {
    const now = 1_750_000_000_000;
    const hubs = [
      { lng: 114.17, lat: 22.32, cc: 'HK', tz: 'Asia/Hong_Kong' },
      { lng: 114.06, lat: 22.54, cc: 'CN', tz: 'Asia/Shanghai' },
      { lng: 121.47, lat: 31.23, cc: 'CN', tz: 'Asia/Shanghai' },
      { lng: 139.77, lat: 35.7, cc: 'JP', tz: 'Asia/Tokyo' },
      { lng: 100.53, lat: 13.75, cc: 'TH', tz: 'Asia/Bangkok' },
      { lng: 103.85, lat: 1.3, cc: 'SG', tz: 'Asia/Singapore' },
      { lng: -118.24, lat: 34.05, cc: 'US', tz: 'America/Los_Angeles' },
      { lng: -0.13, lat: 51.51, cc: 'GB', tz: 'Europe/London' }
    ];

    const pins: TournamentPin[] = Array.from({ length: 200 }, (_, i) => {
      const hub = hubs[i % hubs.length]!;
      const jitterLng = ((i * 17) % 100 - 50) * 0.004;
      const jitterLat = ((i * 31) % 100 - 50) * 0.004;
      return makePin({
        id: `global-pin-${i + 1}`,
        location: { datum: 'WGS84', lng: hub.lng + jitterLng, lat: hub.lat + jitterLat },
        isoCountry: hub.cc,
        ianaTimezone: hub.tz,
        trustTier: i % 3 === 0 ? 'TIER_2_OFFICIAL_SHOP' : 'TIER_1_VERIFIED_TO',
        status: i % 4 === 0 ? 'LIVE_PULSING' : 'REGISTRATION_OPEN'
      });
    });

    const planetClusters = clusterGlobePins(pins, 1.5, now);
    const regionalClusters = clusterGlobePins(pins, 6.0, now);
    const cityClusters = clusterGlobePins(pins, 13.0, now);

    const sumCount = (cells: ReturnType<typeof clusterGlobePins>): number =>
      cells.reduce((acc, c) => acc + c.count, 0);

    expect(sumCount(planetClusters)).toBe(200);
    expect(sumCount(regionalClusters)).toBe(200);
    expect(sumCount(cityClusters)).toBe(200);

    // Finer zoom must increase spatial granularity (more clusters than planet view)
    expect(planetClusters.length).toBeLessThanOrEqual(10);
    expect(cityClusters.length).toBeGreaterThan(regionalClusters.length);
  });

  it('runs 3-Tier Organizer Trust Ladder auto-promotion (Tier 0 -> Tier 1 -> Tier 2) and fraud demotion', () => {
    let org = createOrganizerProfile('org-hk-01', 'Kowloon X Bey Club');
    expect(org.tier).toBe('TIER_0_LINK_ONLY');
    expect(canPublishToGlobalGlobe(org.tier)).toBe(false);

    // Incomplete event (80%) must NOT promote Tier 0 -> Tier 1
    const attempt1 = recordCompletedEventForTrustLadder(org, {
      tournamentId: 'T-1',
      completionRate: 0.8,
      verifiedCheckIns: 16,
      timestampUtc: 1000
    });
    expect(attempt1.promoted).toBe(false);
    expect(attempt1.profile.tier).toBe('TIER_0_LINK_ONLY');

    // Too few real check-ins (< 4) must NOT promote
    const attempt2 = recordCompletedEventForTrustLadder(attempt1.profile, {
      tournamentId: 'T-2',
      completionRate: 1.0,
      verifiedCheckIns: 2,
      timestampUtc: 2000
    });
    expect(attempt2.promoted).toBe(false);

    // 100% completed event with 35 verified check-ins auto-promotes Tier 0 -> Tier 1!
    const promoted1 = recordCompletedEventForTrustLadder(attempt2.profile, {
      tournamentId: 'T-3',
      completionRate: 1.0,
      verifiedCheckIns: 35,
      timestampUtc: 3000
    });
    expect(promoted1.promoted).toBe(true);
    expect(promoted1.profile.tier).toBe('TIER_1_VERIFIED_TO');
    expect(canPublishToGlobalGlobe(promoted1.profile.tier)).toBe(true);

    // Tier 2 requires BOTH business doc AND venue video walkthrough
    const partialShop = verifyOfficialShopForTrustLadder(promoted1.profile, {
      businessDocVerified: true,
      venueWalkthroughVideoVerified: false,
      venueTags: ['OFFICIAL_STADIUMS'],
      timestampUtc: 4000
    });
    expect(partialShop.promoted).toBe(false);
    expect(partialShop.profile.tier).toBe('TIER_1_VERIFIED_TO');

    const verifiedShop = verifyOfficialShopForTrustLadder(partialShop.profile, {
      businessDocVerified: true,
      venueWalkthroughVideoVerified: true,
      venueTags: ['OFFICIAL_STADIUMS', 'CX_EXPAND_LEGAL', 'TRANSIT_ACCESS'],
      timestampUtc: 5000
    });
    expect(verifiedShop.promoted).toBe(true);
    expect(verifiedShop.profile.tier).toBe('TIER_2_OFFICIAL_SHOP');
    expect(verifiedShop.profile.venueTags).toContain('CX_EXPAND_LEGAL');

    // Fraud flag demotes back to TIER_0_LINK_ONLY immediately
    org = flagOrganizerFraudAndDemote(verifiedShop.profile, 'Fake check-in farm', 6000);
    expect(org.tier).toBe('TIER_0_LINK_ONLY');
    expect(canPublishToGlobalGlobe(org.tier)).toBe(false);
  });

  it('auto-demotes stale LIVE_PULSING pins when heartbeat TTL expires and recovers on fresh heartbeat', () => {
    const baseNow = 1_750_000_000_000;
    const freshPin = makePin({
      id: 'live-fresh',
      status: 'LIVE_PULSING',
      lastHeartbeatAtUtc: baseNow - 5 * 60 * 1000
    });
    const stalePin = makePin({
      id: 'live-stale',
      status: 'LIVE_PULSING',
      lastHeartbeatAtUtc: baseNow - (DEFAULT_HEARTBEAT_TTL_MS + 60_000)
    });

    const swept = sweepStaleLivePins([freshPin, stalePin], baseNow);
    expect(swept.demotedIds).toEqual(['live-stale']);
    expect(swept.pins.find((p) => p.id === 'live-fresh')?.status).toBe('LIVE_PULSING');
    expect(swept.pins.find((p) => p.id === 'live-stale')?.status).toBe('STALE_DEMOTED');

    const revived = refreshPinHeartbeat(swept.pins[1]!, baseNow + 1000);
    expect(revived.status).toBe('LIVE_PULSING');
  });
});
