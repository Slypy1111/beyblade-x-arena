import type { GlobeEventPin } from '../../lib/types.ts';

export interface GlobeHubBeacon {
  id: string;
  code: string;
  label: string;
  city: string;
  countryCode?: string;
  timezone?: string;
  lat: number;
  lng: number;
  live: boolean;
  tournamentId?: string;
  joinCode?: string;
  venueAddress?: string;
  stadiumCount?: number;
  checkedInPlayers?: number;
  pin?: GlobeEventPin;
}

export const DEFAULT_HUBS: GlobeHubBeacon[] = [
  {
    id: 'pin-hk-mk-gp-35',
    code: 'HK',
    label: '香港旺角 Beyblade X 3on3 公開賽 (35人實戰賽)',
    city: 'Hong Kong - Mong Kok',
    countryCode: 'HK',
    timezone: 'Asia/Hong_Kong',
    lat: 22.3193,
    lng: 114.1694,
    live: true,
    tournamentId: 'hk-mk-gp-35',
    joinCode: 'MK35-X9A2',
    venueAddress: '旺角彌敦道582號信和中心14樓',
    stadiumCount: 4,
    checkedInPlayers: 35,
  },
  {
    id: 'pin-hk-ssp-afl-32',
    code: 'HK',
    label: '深水埗卡店 AFL Final Eight 週賽 (固定9場首輪復活甲)',
    city: 'Hong Kong - Sham Shui Po',
    countryCode: 'HK',
    timezone: 'Asia/Hong_Kong',
    lat: 22.3307,
    lng: 114.1622,
    live: true,
    tournamentId: 'hk-ssp-afl-32',
    joinCode: 'SSP8-K4M7',
    venueAddress: '深水埗長沙灣道226號金華大廈2樓',
    stadiumCount: 4,
    checkedInPlayers: 32,
  },
  {
    id: 'pin-jp-akiba-live',
    code: 'JP',
    label: '東京秋葉原 B4 公式 3on3 G2 錦標賽 (16強 8U+8L 復活甲)',
    city: 'Tokyo - Akihabara',
    countryCode: 'JP',
    timezone: 'Asia/Tokyo',
    lat: 35.6984,
    lng: 139.7731,
    live: true,
    tournamentId: 'jp-akiba-16u8l',
    joinCode: 'JP16-A8K2',
    venueAddress: '東京都千代田区外神田1-15-16 ラジオ会館6F',
    stadiumCount: 8,
    checkedInPlayers: 32,
  },
  {
    id: 'pin-tw-taipei-ximen',
    code: 'TW',
    label: '台北西門萬年 3on3 復活甲排位賽',
    city: 'Taipei',
    countryCode: 'TW',
    timezone: 'Asia/Taipei',
    lat: 25.0422,
    lng: 121.5081,
    live: true,
    tournamentId: 'tw-tpe-open-32',
    joinCode: 'TW32-X7M4',
    venueAddress: '台北市萬華區西寧南路70號萬年商業大樓4樓',
    stadiumCount: 6,
    checkedInPlayers: 32,
  },
  {
    id: 'pin-th-bkk-iconsiam',
    code: 'TH',
    label: '曼谷 ICONSIAM GP Final 東南亞總決賽 (64人 Top 16)',
    city: 'Bangkok',
    countryCode: 'TH',
    timezone: 'Asia/Bangkok',
    lat: 13.7267,
    lng: 100.5101,
    live: true,
    tournamentId: 'th-bkk-gp-64',
    joinCode: 'TH64-B8K5',
    venueAddress: 'ICONSIAM 6F Attraction Hall, Charoen Nakhon Rd',
    stadiumCount: 12,
    checkedInPlayers: 64,
  },
  {
    id: 'pin-sz-futian-live',
    code: 'CN',
    label: '深圳福田華強北 3on3 極限積分賽',
    city: 'Shenzhen',
    countryCode: 'CN',
    timezone: 'Asia/Shanghai',
    lat: 22.5431,
    lng: 114.0579,
    live: true,
    tournamentId: 'cn-sz-open-32',
    joinCode: 'SZ32-F6N8',
    venueAddress: '深圳市福田區華強北路賽格廣場4樓',
    stadiumCount: 6,
    checkedInPlayers: 32,
  },
  {
    id: 'pin-kr-seoul-live',
    code: 'KR',
    label: '首爾龍山 I-Park Beyblade X 冠軍賽',
    city: 'Seoul',
    countryCode: 'KR',
    timezone: 'Asia/Seoul',
    lat: 37.5298,
    lng: 126.9648,
    live: true,
    tournamentId: 'kr-seoul-gp-32',
    joinCode: 'KR32-S5P9',
    venueAddress: 'Yongsan I-Park Mall Living Park 6F, Seoul',
    stadiumCount: 6,
    checkedInPlayers: 32,
  },
];

export function normalizeGlobeBeacons(pins: GlobeEventPin[]): GlobeHubBeacon[] {
  if (!pins || pins.length === 0) return DEFAULT_HUBS;
  return pins.map((pin) => {
    const lat = pin.lat ?? pin.location.lat;
    const lng = pin.lng ?? pin.location.lng;
    return {
      id: pin.id,
      code: pin.countryCode ?? 'EV',
      label: pin.name,
      city: pin.city ?? 'Global',
      countryCode: pin.countryCode,
      timezone: pin.timezone,
      lat,
      lng,
      live: pin.status === 'LIVE_PULSING',
      tournamentId: pin.tournamentId,
      joinCode: pin.joinCode,
      venueAddress: pin.venueAddress,
      stadiumCount: pin.stadiumCount ?? 4,
      checkedInPlayers: pin.checkedInPlayers,
      pin,
    };
  });
}
