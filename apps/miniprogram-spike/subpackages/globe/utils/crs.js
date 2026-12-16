/**
 * Dual-Datum CRS boundary converter (canonical WGS-84 <-> Mainland China GCJ-02).
 * Applied strictly at the WeChat native <map> client boundary inside Mainland China.
 * Leaves Hong Kong, Macau, Taiwan, Tokyo, Bangkok, US, EU untouched (0m offset).
 */

const EARTH_RADIUS_METERS = 6371008.8;
const KRASOVSKY_A = 6378245.0;
const KRASOVSKY_EE = 0.00669342162296594323;

const MAINLAND_CHINA_RING = [
  [73.5, 39.5], [75.0, 37.0], [78.5, 35.4], [79.5, 32.5], [82.0, 30.2],
  [86.5, 28.0], [89.0, 27.6], [92.0, 27.9], [97.4, 28.2], [98.7, 24.5],
  [100.2, 21.3], [102.2, 22.6], [105.5, 22.8], [108.1, 21.5], [109.7, 20.2],
  [111.0, 21.3], [113.5, 22.0], [114.6, 22.4], [117.3, 23.5], [119.2, 25.0],
  [120.7, 27.2], [122.4, 30.8], [122.0, 32.1], [120.3, 34.4], [122.8, 36.8],
  [122.7, 37.6], [120.5, 38.0], [121.0, 38.6], [122.2, 38.9], [124.3, 39.8],
  [126.9, 41.4], [128.2, 42.0], [130.6, 42.6], [131.1, 44.8], [133.2, 45.2],
  [135.1, 48.4], [130.8, 47.9], [127.6, 50.2], [123.5, 53.6], [119.9, 50.0],
  [115.6, 49.8], [119.5, 46.7], [115.5, 45.2], [111.8, 43.8], [105.5, 41.9],
  [97.0, 42.7], [91.0, 45.1], [87.6, 49.2], [82.8, 47.2], [80.2, 44.8],
  [79.8, 42.2], [75.4, 40.5]
];

const HAINAN_MAINLAND_RING = [
  [108.55, 18.1], [111.15, 18.1], [111.15, 20.22], [108.55, 20.22]
];

const HONG_KONG_SAR_RING = [
  [113.82, 22.14], [114.46, 22.14], [114.46, 22.535], [114.225, 22.545],
  [114.125, 22.522], [114.07, 22.516], [114.0, 22.5], [113.94, 22.465],
  [113.82, 22.41]
];

const MACAU_SAR_RING = [
  [113.52, 22.105], [113.6, 22.105], [113.6, 22.214], [113.52, 22.214]
];

const TAIWAN_EXCLUSION_RING = [
  [119.3, 21.8], [122.2, 21.8], [122.2, 25.4], [119.3, 25.4]
];

function pointInRing(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersects =
      (yi > lat) !== (yj > lat) &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function isInsideMainlandChinaGcj02Zone(lng, lat) {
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

function transformLatDelta(x, y) {
  let ret =
    -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin((y / 3.0) * Math.PI)) * 2.0) / 3.0;
  ret += ((160.0 * Math.sin((y / 12.0) * Math.PI) + 320.0 * Math.sin((y * Math.PI) / 30.0)) * 2.0) / 3.0;
  return ret;
}

function transformLngDelta(x, y) {
  let ret =
    300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  ret += ((20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin((x / 3.0) * Math.PI)) * 2.0) / 3.0;
  ret += ((150.0 * Math.sin((x / 12.0) * Math.PI) + 300.0 * Math.sin((x / 30.0) * Math.PI)) * 2.0) / 3.0;
  return ret;
}

function computeGcj02Delta(wgsLng, wgsLat) {
  const x = wgsLng - 105.0;
  const y = wgsLat - 35.0;
  let dLat = transformLatDelta(x, y);
  let dLng = transformLngDelta(x, y);
  const radLat = (wgsLat / 180.0) * Math.PI;
  let magic = Math.sin(radLat);
  magic = 1 - KRASOVSKY_EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180.0) / (((KRASOVSKY_A * (1 - KRASOVSKY_EE)) / (magic * sqrtMagic)) * Math.PI);
  dLng = (dLng * 180.0) / ((KRASOVSKY_A / sqrtMagic) * Math.cos(radLat) * Math.PI);
  return { dLng, dLat };
}

function haversineDistanceMeters(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sLat = Math.sin(dLat / 2);
  const sLng = Math.sin(dLng / 2);
  const h = sLat * sLat + Math.cos(lat1) * Math.cos(lat2) * sLng * sLng;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

function wgs84ToGcj02(lng, lat) {
  const inside = isInsideMainlandChinaGcj02Zone(lng, lat);
  if (!inside) {
    return {
      datum: 'WGS84',
      lng,
      lat,
      transformed: false,
      insideMainlandChina: false,
      shiftMeters: 0
    };
  }
  const delta = computeGcj02Delta(lng, lat);
  const gcjLng = lng + delta.dLng;
  const gcjLat = lat + delta.dLat;
  return {
    datum: 'GCJ02',
    lng: gcjLng,
    lat: gcjLat,
    transformed: true,
    insideMainlandChina: true,
    shiftMeters: haversineDistanceMeters({ lng, lat }, { lng: gcjLng, lat: gcjLat })
  };
}

function gcj02ToWgs84(lng, lat) {
  if (!isInsideMainlandChinaGcj02Zone(lng, lat)) {
    return { datum: 'WGS84', lng, lat };
  }
  let estLng = lng;
  let estLat = lat;
  for (let i = 0; i < 16; i++) {
    const delta = computeGcj02Delta(estLng, estLat);
    const errLng = estLng + delta.dLng - lng;
    const errLat = estLat + delta.dLat - lat;
    estLng -= errLng;
    estLat -= errLat;
    if (Math.abs(errLng) < 1e-9 && Math.abs(errLat) < 1e-9) {
      break;
    }
  }
  return { datum: 'WGS84', lng: estLng, lat: estLat };
}

module.exports = {
  isInsideMainlandChinaGcj02Zone,
  wgs84ToGcj02,
  gcj02ToWgs84,
  haversineDistanceMeters
};
