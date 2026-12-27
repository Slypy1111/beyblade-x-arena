import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OFFICIAL_PARTS_CATALOG, groupPartsByMold } from '@beyblade-x/domain';
import { buildApp, type BuiltArenaApp } from '../app.js';

function extractCookiePair(setCookieHeader: string | null): string {
  if (!setCookieHeader) return '';
  return setCookieHeader.split(';')[0] ?? '';
}

describe('Beyblade X Arena v3 Backend Capabilities', () => {
  let built: BuiltArenaApp;
  let baseUrl: string;
  let tempDir: string;
  let tempStorePath: string;

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bx-arena-api-v3-test-'));
    tempStorePath = path.join(tempDir, 'store.json');
    built = await buildApp({ storePath: tempStorePath, logger: false });
    const address = await built.app.listen({ port: 0, host: '127.0.0.1' });
    baseUrl = address;
  });

  afterAll(async () => {
    await built.app.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  async function apiReq<T>(
    method: string,
    urlPath: string,
    options: { body?: unknown; cookie?: string } = {},
  ): Promise<{ status: number; data: T; headers: Headers }> {
    const headers: Record<string, string> = {};
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    if (options.cookie) headers['Cookie'] = options.cookie;
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
    const data = (await res.json()) as T;
    return { status: res.status, data, headers: res.headers };
  }

  async function loginViaEmailOtp(email: string, handle: string, displayName: string): Promise<string> {
    const reqRes = await apiReq<{ devOtpPreview: string }>('POST', '/api/auth/otp/request', {
      body: { email },
    });
    expect(reqRes.status).toBe(200);
    const verifyRes = await apiReq<{ ok: boolean }>('POST', '/api/auth/otp/verify', {
      body: { email, code: reqRes.data.devOtpPreview, handle, displayName },
    });
    expect(verifyRes.status).toBe(200);
    return extractCookiePair(verifyRes.headers.get('set-cookie'));
  }

  it('14. serves 520+ open-data stores with HK 18-district / TW 19-county coverage, near-me Haversine sort, GeoJSON clustering, exact pin apply & stock verification upgrade', async () => {
    const all = await apiReq<{
      stores: Array<{
        storeId: string;
        region: string;
        district: string;
        verificationTier: string;
        dataSource: string;
        licenseAttribution: string;
      }>;
      total: number;
      returnedCount: number;
      regions: string[];
      districtFacets: Array<{ district: string; count: number; verifiedCount: number }>;
      countsByTier: { VERIFIED_ARENA: number; CANDIDATE_RETAIL: number };
      countsByRegion: Record<string, number>;
      geojson: {
        type: string;
        metadata: { crs: string; rfc7946Compliant: boolean; totalFeatures: number; attributions: string[] };
        features: Array<{ id: string; geometry: { type: string; coordinates: [number, number] } }>;
      };
    }>('GET', '/api/stores');

    expect(all.status).toBe(200);
    expect(all.data.total).toBeGreaterThanOrEqual(520);
    expect(all.data.geojson.type).toBe('FeatureCollection');
    expect(all.data.geojson.metadata.crs).toBe('WGS84');
    expect(all.data.geojson.metadata.rfc7946Compliant).toBe(true);
    expect(all.data.geojson.features).toHaveLength(all.data.total);
    expect(all.data.countsByTier.VERIFIED_ARENA).toBeGreaterThan(50);
    expect(all.data.countsByTier.CANDIDATE_RETAIL).toBeGreaterThan(300);
    expect(all.data.regions).toEqual(
      expect.arrayContaining(['HK', 'TW', 'JP', 'TH', 'SG', 'KR', 'MY', 'UK', 'US', 'AU']),
    );
    expect(all.data.geojson.metadata.attributions.join(' ')).toContain('Overture');
    expect(all.data.geojson.metadata.attributions.join(' ')).toContain('OpenStreetMap');

    // HK 18-district coverage & district filter
    const hk = await apiReq<{
      total: number;
      districtFacets: Array<{ district: string; count: number }>;
      stores: Array<{ district: string }>;
    }>('GET', '/api/stores?region=HK');
    expect(hk.status).toBe(200);
    expect(hk.data.total).toBeGreaterThanOrEqual(70);
    expect(hk.data.districtFacets.length).toBeGreaterThanOrEqual(18);
    const hkDistrictNames = hk.data.districtFacets.map((f) => f.district).join(' | ');
    for (const expected of ['旺角', '深水埗', '灣仔', '銅鑼灣', '觀塘', '沙田', '荃灣', '屯門', '元朗', '將軍澳', '葵青', '九龍城', '黃大仙', '中西區', '東區', '南區', '北區', '大埔', '離島']) {
      expect(hkDistrictNames).toContain(expected);
    }

    // TW 19-county/city coverage
    const tw = await apiReq<{
      total: number;
      stores: Array<{ city: string; district: string }>;
    }>('GET', '/api/stores?region=TW');
    expect(tw.status).toBe(200);
    expect(tw.data.total).toBeGreaterThanOrEqual(100);
    const twAllText = tw.data.stores.map((s) => `${s.city} ${s.district}`).join(' | ');
    for (const county of ['台北', '新北', '桃園', '台中', '台南', '高雄', '新竹市', '新竹縣', '基隆', '苗栗', '彰化', '南投', '雲林', '嘉義市', '嘉義縣', '屏東', '宜蘭', '花蓮', '台東']) {
      expect(twAllText).toContain(county);
    }

    // Near-me Haversine sorting ("離我最近") + limit paging while GeoJSON retains full filtered set
    const nearSino = await apiReq<{
      total: number;
      returnedCount: number;
      sortedByDistance: boolean;
      stores: Array<{ storeId: string; distanceKm?: number }>;
      geojson: { features: unknown[] };
    }>('GET', '/api/stores?region=HK&lat=22.3193&lng=114.1694&limit=10');
    expect(nearSino.status).toBe(200);
    expect(nearSino.data.sortedByDistance).toBe(true);
    expect(nearSino.data.returnedCount).toBe(10);
    expect(nearSino.data.total).toBeGreaterThan(10);
    expect(nearSino.data.geojson.features).toHaveLength(nearSino.data.total);
    expect(nearSino.data.stores[0]!.storeId).toBe('store-hk-mk-beylab');
    expect(nearSino.data.stores[0]!.distanceKm).toBe(0);
    for (let i = 1; i < nearSino.data.stores.length; i++) {
      expect(nearSino.data.stores[i]!.distanceKm!).toBeGreaterThanOrEqual(
        nearSino.data.stores[i - 1]!.distanceKm!,
      );
    }

    // Exact (lat, lng) & district persistence on POST /api/stores/apply (NO centroid overwrite!)
    const cookie = await loginViaEmailOtp('v3.store.host@example.com', 'v3_store_host', '大埔道場主');
    const applied = await apiReq<{
      ok: boolean;
      store: { storeId: string; lat: number; lng: number; district: string; verificationTier: string };
    }>('POST', '/api/stores/apply', {
      cookie,
      body: {
        name: '大埔太和精準坐標陀螺館',
        region: 'HK',
        city: 'Hong Kong',
        district: '大埔 Tai Po · 太和',
        address: '新界大埔太和廣場西翼2樓',
        lat: 22.450812,
        lng: 114.161234,
        storeType: 'TOURNAMENT_SHOP',
        stadiumCount: 5,
        hours: 'Mon–Sun 13:00–22:00',
      },
    });
    expect(applied.status).toBe(201);
    expect(applied.data.store.lat).toBeCloseTo(22.450812, 5);
    expect(applied.data.store.lng).toBeCloseTo(114.161234, 5);
    expect(applied.data.store.district).toBe('大埔 Tai Po · 太和');
    expect(applied.data.store.verificationTier).toBe('CANDIDATE_RETAIL');

    // Find a CANDIDATE_RETAIL store and upgrade it via email-authenticated 1-tap check-in!
    const candidates = await apiReq<{
      stores: Array<{ storeId: string; verificationTier: string; stockVerifications: number }>;
    }>('GET', '/api/stores?region=HK&tier=CANDIDATE_RETAIL&limit=5');
    expect(candidates.status).toBe(200);
    expect(candidates.data.stores.length).toBeGreaterThan(0);
    const targetCandidate = candidates.data.stores[0]!;
    expect(targetCandidate.verificationTier).toBe('CANDIDATE_RETAIL');

    // Unauthenticated verify-stock rejected 401
    const unauthVerify = await apiReq<{ error: string }>(
      'POST',
      `/api/stores/${targetCandidate.storeId}/verify-stock`,
      { body: { hasBeybladeXStock: true, stadiumCount: 3, isG3Venue: true } },
    );
    expect(unauthVerify.status).toBe(401);

    // Authenticated verify-stock upgrades CANDIDATE_RETAIL -> VERIFIED_ARENA!
    const verified = await apiReq<{
      ok: boolean;
      upgraded: boolean;
      previousTier: string;
      verifiedByHandle: string;
      store: {
        storeId: string;
        verificationTier: string;
        stadiumCount: number;
        stockVerifications: number;
        amenities: string[];
      };
    }>('POST', `/api/stores/${targetCandidate.storeId}/verify-stock`, {
      cookie,
      body: {
        hasBeybladeXStock: true,
        stadiumCount: 3,
        isG3Venue: true,
        note: 'UX-20 / CX-20 現貨齊全，現場 3 個 X-Stadium',
      },
    });
    expect(verified.status).toBe(200);
    expect(verified.data.ok).toBe(true);
    expect(verified.data.upgraded).toBe(true);
    expect(verified.data.previousTier).toBe('CANDIDATE_RETAIL');
    expect(verified.data.verifiedByHandle).toBe('v3_store_host');
    expect(verified.data.store.verificationTier).toBe('VERIFIED_ARENA');
    expect(verified.data.store.stadiumCount).toBe(3);
    expect(verified.data.store.stockVerifications).toBe(targetCandidate.stockVerifications + 1);
    expect(verified.data.store.amenities).toContain('Official G3 Venue');
  });

  it('15. serves lightweight /api/parts autocomplete (hyphen-free, zhTW, spin, sort, grouped molds) and returns 404 for removed Option B gallery/combo routes', async () => {
    // Hyphen-free search ("960" -> ratchet-9-60)
    const r960 = await apiReq<{ parts: Array<{ id: string }> }>('GET', '/api/parts?q=960');
    expect(r960.status).toBe(200);
    expect(r960.data.parts.some((p) => p.id === 'ratchet-9-60')).toBe(true);

    // zhTW search ("魔導神杖" -> ux03-wizard-rod)
    const zhTw = await apiReq<{ parts: Array<{ id: string }> }>(
      'GET',
      `/api/parts?q=${encodeURIComponent('魔導神杖')}`,
    );
    expect(zhTw.status).toBe(200);
    expect(zhTw.data.parts.some((p) => p.id === 'ux03-wizard-rod')).toBe(true);

    // Spin filter + sort + grouped=true Mold grouping
    const grouped = await apiReq<{
      total: number;
      moldGroups: Array<{ canonicalMoldId: string; colorways: Array<{ id: string }> }>;
      moldGroupCount: number;
    }>('GET', '/api/parts?grouped=true&sort=weight_desc');
    expect(grouped.status).toBe(200);
    expect(grouped.data.total).toBeGreaterThanOrEqual(240);
    expect(grouped.data.total).toBe(OFFICIAL_PARTS_CATALOG.length);
    expect(grouped.data.moldGroupCount).toBe(groupPartsByMold(OFFICIAL_PARTS_CATALOG).length);
    const gvGroup = grouped.data.moldGroups.find((g) => g.canonicalMoldId === 'blade:glory-valkyrie');
    expect(gvGroup?.colorways.length).toBeGreaterThanOrEqual(2);

    const leftSpin = await apiReq<{ parts: Array<{ spinDirection: string }> }>(
      'GET',
      '/api/parts?spin=L&type=ATTACK',
    );
    expect(leftSpin.status).toBe(200);
    expect(leftSpin.data.parts.length).toBeGreaterThan(0);
    expect(leftSpin.data.parts.every((p) => p.spinDirection === 'LEFT')).toBe(true);

    // Removed Option B dead routes return 404 cleanly
    const deadBoxed = await apiReq<Record<string, unknown>>('GET', '/api/parts/boxed');
    expect(deadBoxed.status).toBe(404);
    const deadCombos = await apiReq<Record<string, unknown>>('GET', '/api/combos');
    expect(deadCombos.status).toBe(404);
    const deadOverrides = await apiReq<Record<string, unknown>>('GET', '/api/parts/media-overrides');
    expect(deadOverrides.status).toBe(404);
  });

  it('16. links ALL 9 LIVE_PULSING globe pins to real tournaments, seeds MOMO杯 (Swiss composite + 季軍賽), UX10 (Timed Ranked ELO), and jp-akiba-16u8l (live 8U+8L)', async () => {
    // 1. ALL 9 LIVE_PULSING globe pins linked to real tournamentIds & joinCodes (incl. v4 hk-kt-rr-6 & hk-mk-ranked-live)
    const globe = await apiJsonCheck();
    async function apiJsonCheck() {
      return apiReq<{
        events: Array<{
          id: string;
          status: string;
          tournamentId?: string;
          joinCode?: string;
        }>;
      }>('GET', '/api/globe/tournaments?zoom=2');
    }
    expect(globe.status).toBe(200);
    const livePins = globe.data.events.filter((e) => e.status === 'LIVE_PULSING');
    expect(livePins).toHaveLength(9);
    for (const pin of livePins) {
      expect(pin.tournamentId).toBeTruthy();
      expect(pin.joinCode).toBeTruthy();
      const tRes = await apiReq<{ tournament: { id: string; status: string } }>(
        'GET',
        `/api/tournaments/${pin.tournamentId}`,
      );
      expect(tRes.status).toBe(200);
      expect(tRes.data.tournament.id).toBe(pin.tournamentId);
    }

    // 2. Verify hk-mk-gp-35 keeps live UF (卓楠 Nam 2-0 建邦 Pong) + swissCompositeScore
    const mk = await apiReq<{
      swissStandings: Array<{ swissCompositeScore: number; rank: number }>;
      players: Array<{ playerId: string; name: string }>;
      topCutBracket: { matches: Record<string, { p1Id: string; p2Id: string }> };
      matchStates: Record<string, { p1Score: number; p2Score: number; status: string }>;
    }>('GET', '/api/tournaments/hk-mk-gp-35');
    expect(mk.status).toBe(200);
    expect(mk.data.swissStandings[0]!.swissCompositeScore).toBeGreaterThan(1000);
    const ufNode = mk.data.topCutBracket.matches['UF']!;
    const ufP1 = mk.data.players.find((p) => p.playerId === ufNode.p1Id);
    const ufP2 = mk.data.players.find((p) => p.playerId === ufNode.p2Id);
    expect(ufP1?.name).toBe('卓楠 Nam');
    expect(ufP2?.name).toBe('建邦 Pong');
    expect(mk.data.matchStates['UF']!.p1Score).toBe(2);
    expect(mk.data.matchStates['UF']!.p2Score).toBe(0);

    // 3. Verify jp-akiba-16u8l live 16-player 8U+8L Split-Start DE showcase (Single-Inversion sum-17!)
    const akiba = await apiReq<{
      tournament: { id: string; status: string; playerCount: number };
      topCutBracket: {
        format: string;
        upperCount: number;
        lowerCount: number;
        totalEntrants: number;
        matches: Record<
          string,
          {
            status: string;
            p1ShieldState: string;
            p2ShieldState: string;
            loserNextMatchId: string | null;
          }
        >;
      };
      matchStates: Record<string, { p1Score: number; p2Score: number }>;
    }>('GET', '/api/tournaments/jp-akiba-16u8l');
    expect(akiba.status).toBe(200);
    expect(akiba.data.tournament.status).toBe('TOPCUT');
    expect(akiba.data.topCutBracket.format).toBe('SPLIT_START_DE');
    expect(akiba.data.topCutBracket.upperCount).toBe(8);
    expect(akiba.data.topCutBracket.lowerCount).toBe(8);
    expect(akiba.data.topCutBracket.totalEntrants).toBe(16);
    // Single-inversion drop parity check: UQF1..4 straight -> LR2-1..4, US2 -> LR4-1, US1 -> LR4-2
    expect(akiba.data.topCutBracket.matches['UQF1']!.loserNextMatchId).toBe('LR2-1');
    expect(akiba.data.topCutBracket.matches['UQF4']!.loserNextMatchId).toBe('LR2-4');
    expect(akiba.data.topCutBracket.matches['US1']!.loserNextMatchId).toBe('LR4-2');
    expect(akiba.data.topCutBracket.matches['US2']!.loserNextMatchId).toBe('LR4-1');
    expect(akiba.data.topCutBracket.matches['LR2-1']!.p1ShieldState).toBe('CONSUMED');
    expect(akiba.data.topCutBracket.matches['LR2-1']!.p2ShieldState).toBe('NONE');
    expect(akiba.data.matchStates['US1']!.p1Score).toBe(2);

    // 4. Verify hk-momo-s1-18 (MOMO杯 S1: 18P 5R Swiss w/ swissCompositeScore -> Top 8 SE + 季軍賽 + Unified Final Rankings + Match History)
    const momo = await apiReq<{
      tournament: { id: string; status: string; playerCount: number; swissRounds: number };
      swissStandings: Array<{ rank: number; playerId: string; swissCompositeScore: number }>;
      topCutBracket: {
        format: string;
        completed: boolean;
        championId: string | null;
        runnerUpId: string | null;
        thirdPlaceId: string | null;
        fourthPlaceId: string | null;
        matches: Record<string, { status: string; roundLabel: string }>;
      };
      unifiedFinalRankings: Array<{
        finalRank: number;
        rankLabel: string;
        playerId: string;
        playerName: string;
        stageLabelZh: string;
      }>;
      playerMatchHistories: Record<string, Array<{ matchId: string; stage: string; scoreLabel: string }>>;
    }>('GET', '/api/tournaments/hk-momo-s1-18');
    expect(momo.status).toBe(200);
    expect(momo.data.tournament.status).toBe('COMPLETED');
    expect(momo.data.tournament.playerCount).toBe(18);
    expect(momo.data.swissStandings).toHaveLength(18);
    // Monotonically non-increasing swissCompositeScore
    for (let i = 1; i < momo.data.swissStandings.length; i++) {
      expect(momo.data.swissStandings[i - 1]!.swissCompositeScore).toBeGreaterThanOrEqual(
        momo.data.swissStandings[i]!.swissCompositeScore,
      );
    }
    expect(momo.data.topCutBracket.completed).toBe(true);
    expect(momo.data.topCutBracket.matches['THIRD_PLACE']?.status).toBe('COMPLETED');
    expect(momo.data.topCutBracket.championId).toBeTruthy();
    expect(momo.data.topCutBracket.thirdPlaceId).toBeTruthy();
    expect(momo.data.topCutBracket.fourthPlaceId).toBeTruthy();
    expect(momo.data.unifiedFinalRankings).toHaveLength(18);
    expect(momo.data.unifiedFinalRankings[0]!.stageLabelZh).toBe('淘汰賽');
    expect(momo.data.unifiedFinalRankings[2]!.playerId).toBe(momo.data.topCutBracket.thirdPlaceId);
    expect(momo.data.unifiedFinalRankings[8]!.stageLabelZh).toBe('瑞士輪');

    // Dedicated player match history endpoint (`我的對戰紀錄` newest-first)
    const champId = momo.data.topCutBracket.championId!;
    const history = await apiReq<{
      playerId: string;
      matches: Array<{ stage: string; outcome: string; opponentName: string | null }>;
      summary: { totalMatches: number; wins: number };
    }>('GET', `/api/tournaments/hk-momo-s1-18/players/${champId}/history`);
    expect(history.status).toBe(200);
    expect(history.data.matches.length).toBeGreaterThanOrEqual(8); // 5 Swiss + 3 Top Cut
    expect(history.data.matches[0]!.stage).toBe('TOPCUT'); // newest-first!
    expect(history.data.summary.wins).toBeGreaterThanOrEqual(6);

    // 5. Verify hk-ux10-ranked-19 (UX10 19-player Timed Ranked ELO -> #19 撅 0-0 unqualified -> Top 8 SE + 季軍賽)
    const ux10 = await apiReq<{
      tournament: { id: string; status: string; entryStage: string; playerCount: number };
      timedRankedStandings: Array<{
        rank: number;
        playerId: string;
        playerName: string;
        rating: number;
        wins: number;
        losses: number;
        matchesPlayed: number;
        qualified: boolean;
      }>;
      topCutBracket: {
        completed: boolean;
        thirdPlaceId: string | null;
        matches: Record<string, { status: string }>;
      };
      unifiedFinalRankings: Array<{
        finalRank: number;
        playerName: string;
        stageLabelZh: string;
      }>;
    }>('GET', '/api/tournaments/hk-ux10-ranked-19');
    expect(ux10.status).toBe(200);
    expect(ux10.data.tournament.status).toBe('COMPLETED');
    expect(ux10.data.tournament.entryStage).toBe('TIMED_RANKED_TO_TOPCUT');
    expect(ux10.data.timedRankedStandings).toHaveLength(19);
    // #1..#18 qualified (>= 5 matches), #19 `撅` is 0-0 / 1500 unqualified sorted at bottom!
    const lastRanked = ux10.data.timedRankedStandings[18]!;
    expect(lastRanked.playerName).toBe('撅');
    expect(lastRanked.wins).toBe(0);
    expect(lastRanked.losses).toBe(0);
    expect(lastRanked.rating).toBe(1500);
    expect(lastRanked.qualified).toBe(false);
    expect(ux10.data.timedRankedStandings.slice(0, 18).every((r) => r.qualified)).toBe(true);
    expect(ux10.data.topCutBracket.completed).toBe(true);
    expect(ux10.data.topCutBracket.matches['THIRD_PLACE']?.status).toBe('COMPLETED');
    expect(ux10.data.unifiedFinalRankings).toHaveLength(19);
    expect(ux10.data.unifiedFinalRankings[0]!.stageLabelZh).toBe('淘汰賽');
    expect(ux10.data.unifiedFinalRankings[18]!.playerName).toBe('撅');
    expect(ux10.data.unifiedFinalRankings[18]!.stageLabelZh).toBe('排位賽');
  });

  it('17. enforces Power-of-2 Wizard guardrails via /api/wizard/advise (N=35 Direct Elim warning, N=46 no Top 12 hijack, playerCount autoSync, and includeThirdPlace)', async () => {
    // 1. N=35 DIRECT_ELIM emits explicit 29-bye warning + reroute options to Swiss/Timed Ranked
    const de35 = await apiReq<{
      directElimByeWarning: {
        bracketSize: number;
        r1Byes: number;
        r1RealMatches: number;
        rerouteOptions: Array<{ entryStage: string }>;
      } | null;
      recommendation: { recommendedAnswers: { entryStage: string; topCutSize: number } };
    }>('POST', '/api/wizard/advise', {
      body: {
        answers: {
          entryStage: 'DIRECT_ELIM',
          playerCount: 35,
          topCutFormat: 'SINGLE_ELIM',
        },
      },
    });
    expect(de35.status).toBe(200);
    expect(de35.data.directElimByeWarning).not.toBeNull();
    expect(de35.data.directElimByeWarning!.bracketSize).toBe(64);
    expect(de35.data.directElimByeWarning!.r1Byes).toBe(29);
    expect(de35.data.directElimByeWarning!.r1RealMatches).toBe(3);
    expect(
      de35.data.directElimByeWarning!.rerouteOptions.some(
        (r) => r.entryStage === 'SWISS_TO_TOPCUT',
      ),
    ).toBe(true);
    expect(de35.data.recommendation.recommendedAnswers.entryStage).toBe('SWISS_TO_TOPCUT');

    // 2. N=46 Swiss NEVER recommends non-power-of-2 Top 12; defaults to Power-of-2 Top 16
    const sw46 = await apiReq<{
      legalTopCutOptions: { legalCutSizes: number[]; defaultCutSize: number };
      recommendation: { recommendedAnswers: { topCutSize: number } };
    }>('POST', '/api/wizard/advise', {
      body: {
        answers: {
          entryStage: 'SWISS_TO_TOPCUT',
          playerCount: 46,
          swissRounds: 5,
          stadiumCount: 4,
          matchFormat: '3ON3_4_7',
        },
      },
    });
    expect(sw46.status).toBe(200);
    expect(sw46.data.legalTopCutOptions.legalCutSizes).not.toContain(12);
    expect(sw46.data.legalTopCutOptions.defaultCutSize).toBe(16);
    expect(sw46.data.recommendation.recommendedAnswers.topCutSize).not.toBe(12);

    // 3. changedField: 'playerCount' auto-syncs swissRounds & topCutSize and emits autoSyncedNote
    const synced = await apiReq<{
      answers: { playerCount: number; swissRounds: number; topCutSize: number };
      autoSyncedNote: string | null;
    }>('POST', '/api/wizard/advise', {
      body: {
        answers: {
          entryStage: 'SWISS_TO_TOPCUT',
          playerCount: 64,
          swissRounds: 5,
          topCutSize: 8,
        },
        changedField: 'playerCount',
      },
    });
    expect(synced.status).toBe(200);
    expect(synced.data.answers.topCutSize).toBe(16);
    expect(synced.data.autoSyncedNote).toBeTruthy();

    // 4. POST /api/tournaments with SINGLE_ELIM + includeThirdPlace creates bracket with THIRD_PLACE node!
    const organizerCookie = await loginViaEmailOtp(
      'v3.thirdplace.host@example.com',
      'v3_tp_host',
      '季軍賽主辦方',
    );
    const createdSe = await apiReq<{
      id: string;
      tournament: { topCutConfig: { format: string; includeThirdPlace?: boolean } };
    }>('POST', '/api/tournaments', {
      cookie: organizerCookie,
      body: {
        name: 'QA 季軍賽驗證盃',
        city: 'Hong Kong',
        countryCode: 'HK',
        timezone: 'Asia/Hong_Kong',
        lat: 22.3193,
        lng: 114.1694,
        stadiumCount: 2,
        playerCount: 8,
        swissRounds: 2,
        topCutFormat: 'SINGLE_ELIM',
        topCutUpperCount: 4,
        topCutLowerCount: 0,
        includeThirdPlace: true,
        startMode: 'IMMEDIATE_DEMO',
      },
    });
    expect(createdSe.status).toBe(201);
    expect(createdSe.data.tournament.topCutConfig.includeThirdPlace).toBe(true);

    const adv = await apiReq<{
      ok: boolean;
      topCutBracket: { matches: Record<string, { matchId: string }> };
    }>('POST', `/api/tournaments/${createdSe.data.id}/phase/advance-to-topcut`, {
      cookie: organizerCookie,
    });
    expect(adv.status).toBe(200);
    expect(adv.data.topCutBracket.matches['THIRD_PLACE']).toBeDefined();
  });

  it('18. preserves LIVE_PULSING on cold boot from >15m-old store.json for active tournaments while still demoting stale unbacked pins', async () => {
    // Write a simulated 3-hour-old store.json with stale timestamps on ALL globe pins + 1 unbacked LIVE pin
    const staleDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bx-arena-stale-pin-test-'));
    const staleStorePath = path.join(staleDir, 'store.json');
    try {
      const rawSnapshot = JSON.parse(fs.readFileSync(tempStorePath, 'utf8')) as {
        globePins: Record<string, Record<string, unknown>>;
      };
      const threeHoursAgo = Date.now() - 3 * 3_600_000;
      for (const pin of Object.values(rawSnapshot.globePins)) {
        pin.lastHeartbeatAtUtc = threeHoursAgo;
      }
      const samplePin = Object.values(rawSnapshot.globePins)[0]!;
      rawSnapshot.globePins['pin-stale-unbacked-test'] = {
        ...samplePin,
        id: 'pin-stale-unbacked-test',
        name: 'Stale Unbacked Test Pin',
        status: 'LIVE_PULSING',
        lastHeartbeatAtUtc: threeHoursAgo,
        tournamentId: undefined,
        joinCode: undefined,
      };
      fs.writeFileSync(staleStorePath, JSON.stringify(rawSnapshot), 'utf8');

      const coldApp = await buildApp({ storePath: staleStorePath, logger: false });
      try {
        const res = await coldApp.app.inject({
          method: 'GET',
          url: '/api/globe/tournaments?zoom=2',
        });
        expect(res.statusCode).toBe(200);
        const body = res.json() as {
          events: Array<{ id: string; status: string; tournamentId?: string }>;
          geojson: { features: Array<{ id: string; properties: { status: string } }> };
        };

        const liveBacked = body.events.filter((e) => e.status === 'LIVE_PULSING');
        expect(liveBacked.length).toBeGreaterThanOrEqual(7);
        for (const pinId of [
          'pin-hk-mk-gp-35',
          'pin-hk-ssp-afl-32',
          'pin-jp-akiba-live',
          'pin-tw-taipei-ximen',
          'pin-th-bkk-iconsiam',
          'pin-sz-futian-live',
          'pin-kr-seoul-live',
        ]) {
          expect(body.events.find((e) => e.id === pinId)?.status).toBe('LIVE_PULSING');
          expect(body.geojson.features.find((f) => f.id === pinId)?.properties.status).toBe(
            'LIVE_PULSING',
          );
        }

        // Unbacked standalone pin with 3-hour-old heartbeat MUST still demote to STALE_DEMOTED!
        const staleUnbacked = body.events.find((e) => e.id === 'pin-stale-unbacked-test');
        expect(staleUnbacked?.status).toBe('STALE_DEMOTED');
      } finally {
        await coldApp.app.close();
      }
    } finally {
      fs.rmSync(staleDir, { recursive: true, force: true });
    }
  });
});
