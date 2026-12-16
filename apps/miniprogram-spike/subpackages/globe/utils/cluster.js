/**
 * Zero-dependency axial hex spatial clusterer for WeChat Mini Program 3D Globe.
 * Mirrors H3 resolution tiers so 200+ global tournament pins stay fast on mobile GPUs.
 */

function zoomToHexResolution(zoom) {
  if (zoom < 2.5) return { resolutionTier: 1, cellSizeDeg: 14.0 };
  if (zoom < 4.5) return { resolutionTier: 2, cellSizeDeg: 6.5 };
  if (zoom < 6.5) return { resolutionTier: 3, cellSizeDeg: 2.8 };
  if (zoom < 8.5) return { resolutionTier: 4, cellSizeDeg: 1.1 };
  if (zoom < 10.5) return { resolutionTier: 5, cellSizeDeg: 0.4 };
  return { resolutionTier: 6, cellSizeDeg: 0.14 };
}

function axialHexRound(qf, rf) {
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

function latLngToHexCellKey(lng, lat, resolutionTier, cellSizeDeg) {
  const qf = ((2 / 3) * lng) / cellSizeDeg;
  const rf = ((-1 / 3) * lng + (Math.sqrt(3) / 3) * lat) / cellSizeDeg;
  const rounded = axialHexRound(qf, rf);
  return 'h3sim-r' + resolutionTier + ':' + rounded.q + ':' + rounded.r;
}

function clusterTournamentPins(pins, zoom) {
  const res = zoomToHexResolution(zoom);
  const buckets = Object.create(null);
  const keys = [];

  for (let i = 0; i < pins.length; i++) {
    const pin = pins[i];
    if (pin.trustTier === 'TIER_0_LINK_ONLY') continue;
    const key = latLngToHexCellKey(pin.lng, pin.lat, res.resolutionTier, res.cellSizeDeg);
    if (!buckets[key]) {
      buckets[key] = [];
      keys.push(key);
    }
    buckets[key].push(pin);
  }

  const clusters = [];
  for (let k = 0; k < keys.length; k++) {
    const clusterId = keys[k];
    const items = buckets[clusterId];
    let sumLng = 0;
    let sumLat = 0;
    let liveCount = 0;
    let hasOfficialShop = false;
    const cityCounts = Object.create(null);

    for (let j = 0; j < items.length; j++) {
      const p = items[j];
      sumLng += p.lng;
      sumLat += p.lat;
      if (p.status === 'LIVE_PULSING') liveCount += 1;
      if (p.trustTier === 'TIER_2_OFFICIAL_SHOP') hasOfficialShop = true;
      cityCounts[p.city] = (cityCounts[p.city] || 0) + 1;
    }

    let primaryCity = items[0].city;
    let topCityCount = 0;
    const cities = Object.keys(cityCounts);
    for (let c = 0; c < cities.length; c++) {
      if (cityCounts[cities[c]] > topCityCount) {
        topCityCount = cityCounts[cities[c]];
        primaryCity = cities[c];
      }
    }

    clusters.push({
      clusterId,
      resolutionTier: res.resolutionTier,
      primaryCity,
      isoCountry: items[0].isoCountry,
      lng: Number((sumLng / items.length).toFixed(6)),
      lat: Number((sumLat / items.length).toFixed(6)),
      count: items.length,
      liveCount,
      hasOfficialShop,
      pins: items
    });
  }

  clusters.sort(function (a, b) {
    return b.count - a.count;
  });
  return clusters;
}

module.exports = {
  zoomToHexResolution,
  clusterTournamentPins
};
