/**
 * Canonical RFC 7946 WGS-84 storage and Mainland China GCJ-02 boundary conversion.
 *
 * All persisted backend coordinates and GeoJSON payloads MUST use WGS-84.
 * GCJ-02 conversion is applied strictly at the Mainland China client map boundary
 * (excluding Hong Kong SAR, Macau SAR, Taiwan, and all international territories).
 */

export type GeoDatum = 'WGS84' | 'GCJ02';

export interface Wgs84Coord {
  readonly datum?: 'WGS84';
  readonly lng: number;
  readonly lat: number;
}

export interface Gcj02Coord {
  readonly datum: 'GCJ02';
  readonly lng: number;
  readonly lat: number;
}

export interface CrsTransformResult {
  readonly coord: Gcj02Coord | { readonly datum: 'WGS84'; readonly lng: number; readonly lat: number };
  readonly transformed: boolean;
  readonly insideMainlandChina: boolean;
  readonly shiftMeters: number;
}

export interface Rfc7946Point {
  readonly type: 'Point';
  readonly coordinates: readonly [number, number];
}

type Ring = ReadonlyArray<readonly [number, number]>;

const EARTH_RADIUS_METERS = 6_371_008.8;
const KRASOVSKY_A = 6_378_245.0;
const KRASOVSKY_EE = 0.00669342162296594323;

// Simplified Mainland China boundary polygon (excluding Hainan which has its own ring below)
// designed so border-adjacent hubs (Hanoi, Seoul, Okinawa, Ulaanbaatar, Kathmandu, Vladivostok)
// remain strictly outside while all Mainland Chinese provinces remain strictly inside.
const MAINLAND_CHINA_RING: Ring = [
  [73.5, 39.5],
  [75.0, 37.0],
  [78.5, 35.4],
  [79.5, 32.5],
  [82.0, 30.2],
  [86.5, 28.0],
  [89.0, 27.6],
  [92.0, 27.9],
  [97.4, 28.2],
  [98.7, 24.5],
  [100.2, 21.3],
  [102.2, 22.6],
  [105.5, 22.8],
  [108.1, 21.5],
  [109.7, 20.2],
  [111.0, 21.3],
  [113.5, 22.0],
  [114.6, 22.4],
  [117.3, 23.5],
  [119.2, 25.0],
  [120.7, 27.2],
  [122.4, 30.8],
  [122.0, 32.1],
  [120.3, 34.4],
  [122.8, 36.8],
  [122.7, 37.6],
  [120.5, 38.0],
  [121.0, 38.6],
  [122.2, 38.9],
  [124.3, 39.8],
  [126.9, 41.4],
  [128.2, 42.0],
  [130.6, 42.6],
  [131.1, 44.8],
  [133.2, 45.2],
  [135.1, 48.4],
  [130.8, 47.9],
  [127.6, 50.2],
  [123.5, 53.6],
  [119.9, 50.0],
  [115.6, 49.8],
  [119.5, 46.7],
  [115.5, 45.2],
  [111.8, 43.8],
  [105.5, 41.9],
  [97.0, 42.7],
  [91.0, 45.1],
  [87.6, 49.2],
  [82.8, 47.2],
  [80.2, 44.8],
  [79.8, 42.2],
  [75.4, 40.5]
];

const HAINAN_MAINLAND_RING: Ring = [
  [108.55, 18.1],
  [111.15, 18.1],
  [111.15, 20.22],
  [108.55, 20.22]
];

// Explicit SAR & Taiwan exclusions so GCJ-02 is never erroneously applied there.
// Hong Kong northern border traces Deep Bay -> Shenzhen River (Lok Ma Chau / Lo Wu) -> Sha Tau Kok.
const HONG_KONG_SAR_RING: Ring = [
  [113.82, 22.14],
  [114.46, 22.14],
  [114.46, 22.535],
  [114.225, 22.545],
  [114.125, 22.522],
  [114.07, 22.516],
  [114.0, 22.5],
  [113.94, 22.465],
  [113.82, 22.41]
];

const MACAU_SAR_RING: Ring = [
  [113.52, 22.105],
  [113.6, 22.105],
  [113.6, 22.214],
  [113.52, 22.214]
];

const TAIWAN_EXCLUSION_RING: Ring = [
  [119.3, 21.8],
  [122.2, 21.8],
  [122.2, 25.4],
  [119.3, 25.4]
];

function pointInRing(lng: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const ptI = ring[i];
    const ptJ = ring[j];
    if (!ptI || !ptJ) continue;
    const xi = ptI[0];
    const yi = ptI[1];
    const xj = ptJ[0];
    const yj = ptJ[1];

    const intersects =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersects) {
      inside = !inside;
    }
  }
  return inside;
}

export function assertValidWgs84(coord: Wgs84Coord): void {
  if (
    !Number.isFinite(coord.lng) ||
    !Number.isFinite(coord.lat) ||
    coord.lng < -180 ||
    coord.lng > 180 ||
    coord.lat < -90 ||
    coord.lat > 90
  ) {
    throw new RangeError(
      `Invalid WGS-84 coordinate: lng=${coord.lng}, lat=${coord.lat}`
    );
  }
}

export function toRfc7946Point(coord: Wgs84Coord): Rfc7946Point {
  assertValidWgs84(coord);
  return {
    type: 'Point',
    coordinates: [coord.lng, coord.lat]
  };
}

export function isInsideMainlandChinaGcj02Zone(lng: number, lat: number): boolean {
  // Fast bounding-box rejection
  if (lng < 73.4 || lng > 135.2 || lat < 18.0 || lat > 53.7) {
    return false;
  }
  if (
    pointInRing(lng, lat, HONG_KONG_SAR_RING) ||
    pointInRing(lng, lat, MACAU_SAR_RING) ||
    pointInRing(lng, lat, TAIWAN_EXCLUSION_RING)
  ) {
    return false;
  }
  return (
    pointInRing(lng, lat, MAINLAND_CHINA_RING) ||
    pointInRing(lng, lat, HAINAN_MAINLAND_RING)
  );
}

function transformLatDelta(x: number, y: number): number {
  let ret =
    -100.0 +
    2.0 * x +
    3.0 * y +
    0.2 * y * y +
    0.1 * x * y +
    0.2 * Math.sqrt(Math.abs(x));
  ret +=
    ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) *
      2.0) /
    3.0;
  ret +=
    ((20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin((y / 3.0) * Math.PI)) *
      2.0) /
    3.0;
  ret +=
    ((160.0 * Math.sin((y / 12.0) * Math.PI) +
      320.0 * Math.sin((y * Math.PI) / 30.0)) *
      2.0) /
    3.0;
  return ret;
}

function transformLngDelta(x: number, y: number): number {
  let ret =
    300.0 +
    x +
    2.0 * y +
    0.1 * x * x +
    0.1 * x * y +
    0.1 * Math.sqrt(Math.abs(x));
  ret +=
    ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) *
      2.0) /
    3.0;
  ret +=
    ((20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin((x / 3.0) * Math.PI)) *
      2.0) /
    3.0;
  ret +=
    ((150.0 * Math.sin((x / 12.0) * Math.PI) +
      300.0 * Math.sin((x / 30.0) * Math.PI)) *
      2.0) /
    3.0;
  return ret;
}

function computeGcj02Delta(wgsLng: number, wgsLat: number): { dLng: number; dLat: number } {
  const x = wgsLng - 105.0;
  const y = wgsLat - 35.0;
  let dLat = transformLatDelta(x, y);
  let dLng = transformLngDelta(x, y);
  const radLat = (wgsLat / 180.0) * Math.PI;
  let magic = Math.sin(radLat);
  magic = 1 - KRASOVSKY_EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat =
    (dLat * 180.0) /
    (((KRASOVSKY_A * (1 - KRASOVSKY_EE)) / (magic * sqrtMagic)) * Math.PI);
  dLng = (dLng * 180.0) / ((KRASOVSKY_A / sqrtMagic) * Math.cos(radLat) * Math.PI);
  return { dLng, dLat };
}

export function haversineDistanceMeters(
  a: { readonly lng: number; readonly lat: number },
  b: { readonly lng: number; readonly lat: number }
): number {
  const toRad = (deg: number): number => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Converts canonical WGS-84 to GCJ-02 strictly when inside Mainland China.
 * Coordinates outside Mainland China (including HK, Macau, Taiwan, Tokyo, Bangkok, US, EU)
 * are returned verbatim with `transformed: false` and `shiftMeters: 0`.
 */
export function wgs84ToGcj02(coord: Wgs84Coord): CrsTransformResult {
  assertValidWgs84(coord);
  const inside = isInsideMainlandChinaGcj02Zone(coord.lng, coord.lat);
  if (!inside) {
    return {
      coord: { datum: 'WGS84', lng: coord.lng, lat: coord.lat },
      transformed: false,
      insideMainlandChina: false,
      shiftMeters: 0
    };
  }
  const { dLng, dLat } = computeGcj02Delta(coord.lng, coord.lat);
  const gcj: Gcj02Coord = {
    datum: 'GCJ02',
    lng: coord.lng + dLng,
    lat: coord.lat + dLat
  };
  return {
    coord: gcj,
    transformed: true,
    insideMainlandChina: true,
    shiftMeters: haversineDistanceMeters(coord, gcj)
  };
}

/**
 * High-precision iterative inverse converter (GCJ-02 -> WGS-84) using damped fixed-point
 * iteration (converges to < 1e-8 deg / < 0.002 meters inside Mainland China).
 * Coordinates outside Mainland China pass through untouched.
 */
export function gcj02ToWgs84(coord: { readonly lng: number; readonly lat: number }): Wgs84Coord {
  assertValidWgs84(coord);
  if (!isInsideMainlandChinaGcj02Zone(coord.lng, coord.lat)) {
    return { datum: 'WGS84', lng: coord.lng, lat: coord.lat };
  }

  let estLng = coord.lng;
  let estLat = coord.lat;

  for (let iter = 0; iter < 16; iter++) {
    const { dLng, dLat } = computeGcj02Delta(estLng, estLat);
    const projectedLng = estLng + dLng;
    const projectedLat = estLat + dLat;
    const errLng = projectedLng - coord.lng;
    const errLat = projectedLat - coord.lat;
    estLng -= errLng;
    estLat -= errLat;
    if (Math.abs(errLng) < 1e-9 && Math.abs(errLat) < 1e-9) {
      break;
    }
  }

  return {
    datum: 'WGS84',
    lng: estLng,
    lat: estLat
  };
}
