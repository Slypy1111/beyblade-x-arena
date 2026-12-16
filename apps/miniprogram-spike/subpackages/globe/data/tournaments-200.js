/**
 * 200 global Beyblade X tournament pins stored strictly in canonical RFC 7946 WGS-84.
 * Covers Greater Bay Area (HK/Shenzhen/Guangzhou), Mainland China, Japan, SEA, NA, EU, and OCE.
 */

const REGIONAL_HUBS = [
  { city: 'Hong Kong', zh: '香港', cc: 'HK', tz: 'Asia/Hong_Kong', lng: 114.1694, lat: 22.3193, homeRegion: 'GLOBAL_HK', count: 14 },
  { city: 'Shenzhen', zh: '深圳', cc: 'CN', tz: 'Asia/Shanghai', lng: 114.0579, lat: 22.5431, homeRegion: 'CN_MAINLAND', count: 14 },
  { city: 'Guangzhou', zh: '广州', cc: 'CN', tz: 'Asia/Shanghai', lng: 113.3249, lat: 23.1353, homeRegion: 'CN_MAINLAND', count: 14 },
  { city: 'Shanghai', zh: '上海', cc: 'CN', tz: 'Asia/Shanghai', lng: 121.4737, lat: 31.2304, homeRegion: 'CN_MAINLAND', count: 14 },
  { city: 'Beijing', zh: '北京', cc: 'CN', tz: 'Asia/Shanghai', lng: 116.4074, lat: 39.9042, homeRegion: 'CN_MAINLAND', count: 10 },
  { city: 'Chengdu', zh: '成都', cc: 'CN', tz: 'Asia/Shanghai', lng: 104.0668, lat: 30.5728, homeRegion: 'CN_MAINLAND', count: 10 },
  { city: 'Hangzhou', zh: '杭州', cc: 'CN', tz: 'Asia/Shanghai', lng: 120.1551, lat: 30.2741, homeRegion: 'CN_MAINLAND', count: 8 },
  { city: 'Tokyo', zh: '东京', cc: 'JP', tz: 'Asia/Tokyo', lng: 139.7731, lat: 35.6984, homeRegion: 'GLOBAL_HK', count: 14 },
  { city: 'Osaka', zh: '大阪', cc: 'JP', tz: 'Asia/Tokyo', lng: 135.5013, lat: 34.6659, homeRegion: 'GLOBAL_HK', count: 10 },
  { city: 'Taipei', zh: '台北', cc: 'TW', tz: 'Asia/Taipei', lng: 121.5654, lat: 25.0330, homeRegion: 'GLOBAL_HK', count: 10 },
  { city: 'Bangkok', zh: '曼谷', cc: 'TH', tz: 'Asia/Bangkok', lng: 100.5347, lat: 13.7466, homeRegion: 'GLOBAL_HK', count: 10 },
  { city: 'Singapore', zh: '新加坡', cc: 'SG', tz: 'Asia/Singapore', lng: 103.8559, lat: 1.3009, homeRegion: 'GLOBAL_HK', count: 10 },
  { city: 'Seoul', zh: '首尔', cc: 'KR', tz: 'Asia/Seoul', lng: 127.0276, lat: 37.4979, homeRegion: 'GLOBAL_HK', count: 8 },
  { city: 'Kuala Lumpur', zh: '吉隆坡', cc: 'MY', tz: 'Asia/Kuala_Lumpur', lng: 101.6869, lat: 3.1390, homeRegion: 'GLOBAL_HK', count: 6 },
  { city: 'Los Angeles', zh: '洛杉矶', cc: 'US', tz: 'America/Los_Angeles', lng: -118.2437, lat: 34.0522, homeRegion: 'GLOBAL_HK', count: 10 },
  { city: 'New York', zh: '纽约', cc: 'US', tz: 'America/New_York', lng: -73.9855, lat: 40.7580, homeRegion: 'GLOBAL_HK', count: 8 },
  { city: 'London', zh: '伦敦', cc: 'GB', tz: 'Europe/London', lng: -0.1276, lat: 51.5074, homeRegion: 'GLOBAL_HK', count: 10 },
  { city: 'Paris', zh: '巴黎', cc: 'FR', tz: 'Europe/Paris', lng: 2.3522, lat: 48.8566, homeRegion: 'GLOBAL_HK', count: 6 },
  { city: 'Berlin', zh: '柏林', cc: 'DE', tz: 'Europe/Berlin', lng: 13.4050, lat: 52.5200, homeRegion: 'GLOBAL_HK', count: 6 },
  { city: 'Sydney', zh: '悉尼', cc: 'AU', tz: 'Australia/Sydney', lng: 151.2093, lat: -33.8688, homeRegion: 'GLOBAL_HK', count: 8 }
];

const FORMATS = ['3on3 CX Expand', '3on3 Standard', '5R Swiss -> Top 8 (4U+4L)', 'AFL Final Eight'];
const STATUSES = ['LIVE_PULSING', 'CHECK_IN', 'REGISTRATION_OPEN', 'UPCOMING'];

function seededOffset(seed, scale) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  const frac = x - Math.floor(x);
  return (frac - 0.5) * 2 * scale;
}

function buildGlobalTournamentPins() {
  const pins = [];
  let seq = 0;

  for (let h = 0; h < REGIONAL_HUBS.length; h++) {
    const hub = REGIONAL_HUBS[h];
    for (let i = 0; i < hub.count; i++) {
      seq += 1;
      // Keep jitter tight (~0.015 deg ~= 1.5km) so Shenzhen & Hong Kong pins never cross the border
      const dLng = seededOffset(seq * 3 + 1, 0.014);
      const dLat = seededOffset(seq * 7 + 5, 0.011);
      const isOfficial = i % 3 === 0;
      const status = STATUSES[(seq + i) % STATUSES.length];
      const maxPlayers = i % 2 === 0 ? 64 : 35;
      const checkedIn = status === 'LIVE_PULSING' ? maxPlayers : Math.min(maxPlayers, 12 + (seq % 24));

      pins.push({
        id: 'pin-' + (seq < 10 ? '00' : seq < 100 ? '0' : '') + seq,
        name: hub.city + ' Beyblade X Arena #' + (i + 1),
        zhName: hub.zh + ' 爆旋陀螺X赛事 #' + (i + 1),
        city: hub.city,
        isoCountry: hub.cc,
        ianaTimezone: hub.tz,
        homeRegion: hub.homeRegion,
        lng: Number((hub.lng + dLng).toFixed(6)),
        lat: Number((hub.lat + dLat).toFixed(6)),
        trustTier: isOfficial ? 'TIER_2_OFFICIAL_SHOP' : 'TIER_1_VERIFIED_TO',
        status,
        format: FORMATS[seq % FORMATS.length],
        checkedInPlayers: checkedIn,
        maxPlayers,
        stadiumCount: isOfficial ? 8 : 4,
        venueTags: isOfficial
          ? ['OFFICIAL_STADIUMS', 'CX_EXPAND_LEGAL', 'THREE_ON_THREE', 'TRANSIT_ACCESS']
          : ['THREE_ON_THREE']
      });
    }
  }

  return pins;
}

const GLOBAL_TOURNAMENTS_200 = buildGlobalTournamentPins();

module.exports = {
  REGIONAL_HUBS,
  GLOBAL_TOURNAMENTS_200
};
