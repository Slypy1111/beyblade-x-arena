import { describe, expect, it } from 'vitest';
import {
  gcj02ToWgs84,
  haversineDistanceMeters,
  isInsideMainlandChinaGcj02Zone,
  toRfc7946Point,
  wgs84ToGcj02
} from '../geo/crs.js';

const MAINLAND_CITIES = [
  { name: 'Shenzhen Futian', lng: 114.0579, lat: 22.5431 },
  { name: 'Shenzhen Nanshan', lng: 113.9304, lat: 22.5329 },
  { name: 'Guangzhou Tianhe', lng: 113.3249, lat: 23.1353 },
  { name: 'Zhuhai Downtown', lng: 113.5767, lat: 22.2707 },
  { name: 'Shanghai Xujiahui', lng: 121.4365, lat: 31.1945 },
  { name: 'Beijing Chaoyang', lng: 116.4431, lat: 39.9215 },
  { name: 'Chengdu Chunxi', lng: 104.0815, lat: 30.6574 },
  { name: 'Hangzhou West Lake', lng: 120.1551, lat: 30.2741 },
  { name: 'Xiamen Siming', lng: 118.0894, lat: 24.4798 },
  { name: 'Sanya Hainan', lng: 109.5119, lat: 18.2528 },
  { name: 'Harbin', lng: 126.535, lat: 45.8038 },
  { name: 'Urumqi', lng: 87.6168, lat: 43.8256 }
];

const NON_MAINLAND_CITIES = [
  { name: 'Hong Kong Mong Kok', lng: 114.1694, lat: 22.3193 },
  { name: 'Hong Kong Central', lng: 114.1588, lat: 22.2819 },
  { name: 'Hong Kong Sha Tin', lng: 114.188, lat: 22.3814 },
  { name: 'Hong Kong Sheung Shui (border)', lng: 114.1277, lat: 22.5011 },
  { name: 'Macau Peninsula', lng: 113.5439, lat: 22.1987 },
  { name: 'Taipei Ximending', lng: 121.5081, lat: 25.0423 },
  { name: 'Kaohsiung', lng: 120.3014, lat: 22.6273 },
  { name: 'Tokyo Akihabara', lng: 139.7731, lat: 35.6984 },
  { name: 'Osaka Namba', lng: 135.5013, lat: 34.6659 },
  { name: 'Okinawa Naha', lng: 127.6809, lat: 26.2124 },
  { name: 'Seoul Gangnam', lng: 127.0276, lat: 37.4979 },
  { name: 'Bangkok Siam', lng: 100.5347, lat: 13.7466 },
  { name: 'Singapore Bugis', lng: 103.8559, lat: 1.3009 },
  { name: 'Hanoi', lng: 105.8342, lat: 21.0278 },
  { name: 'Los Angeles', lng: -118.2437, lat: 34.0522 },
  { name: 'London', lng: -0.1276, lat: 51.5074 },
  { name: 'Sydney', lng: 151.2093, lat: -33.8688 }
];

describe('Dual-Datum CRS Normalization (WGS-84 <-> GCJ-02)', () => {
  it('applies GCJ-02 shift inside Mainland China and achieves < 1 meter roundtrip accuracy', () => {
    for (const city of MAINLAND_CITIES) {
      expect(isInsideMainlandChinaGcj02Zone(city.lng, city.lat), city.name).toBe(true);

      const forward = wgs84ToGcj02({ lng: city.lng, lat: city.lat });
      expect(forward.transformed, city.name).toBe(true);
      expect(forward.coord.datum, city.name).toBe('GCJ02');
      // Standard GCJ-02 offset inside China spans roughly 100m-800m depending on location
      expect(forward.shiftMeters, `${city.name} shift`).toBeGreaterThan(50);
      expect(forward.shiftMeters, `${city.name} shift`).toBeLessThan(900);

      const back = gcj02ToWgs84(forward.coord);
      const roundtripErrMeters = haversineDistanceMeters(city, back);
      expect(roundtripErrMeters, `${city.name} roundtrip error`).toBeLessThan(1.0);
    }
  });

  it('leaves Hong Kong, Macau, Taiwan, Tokyo, Bangkok, US, and EU strictly untouched (0m offset)', () => {
    for (const city of NON_MAINLAND_CITIES) {
      expect(isInsideMainlandChinaGcj02Zone(city.lng, city.lat), city.name).toBe(false);

      const forward = wgs84ToGcj02({ lng: city.lng, lat: city.lat });
      expect(forward.transformed, city.name).toBe(false);
      expect(forward.coord.datum, city.name).toBe('WGS84');
      expect(forward.shiftMeters, city.name).toBe(0);
      expect(forward.coord.lng).toBe(city.lng);
      expect(forward.coord.lat).toBe(city.lat);

      const back = gcj02ToWgs84(forward.coord);
      expect(haversineDistanceMeters(city, back)).toBe(0);
    }
  });

  it('serializes RFC 7946 GeoJSON Points as [longitude, latitude] and rejects out-of-range coordinates', () => {
    const pt = toRfc7946Point({ lng: 114.1694, lat: 22.3193 });
    expect(pt).toEqual({
      type: 'Point',
      coordinates: [114.1694, 22.3193]
    });

    expect(() => toRfc7946Point({ lng: 181, lat: 22 })).toThrow(RangeError);
    expect(() => toRfc7946Point({ lng: 114, lat: -91 })).toThrow(RangeError);
  });
});
