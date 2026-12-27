import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowSquareOut,
  Broadcast,
  CaretDown,
  CheckCircle,
  Clock,
  Crosshair,
  GpsFix,
  List,
  MagnifyingGlass,
  MapPin,
  MapTrifold,
  NavigationArrow,
  Package,
  Plus,
  SealCheck,
  ShieldCheck,
  Sparkle,
  Storefront,
  Trophy,
  UsersThree,
  X,
} from '@phosphor-icons/react';
import { api } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';
import { useI18n, type TranslationKey } from '../lib/i18n.tsx';
import type {
  SparringBeacon,
  StoreDistrictFacet,
  StoreGeoJsonFeatureCollection,
  StoreListing,
  StoreRegionCode,
  StoreType,
  StoreVerificationTier,
} from '../lib/types.ts';

const StoreStreetMap = lazy(() => import('../components/stores/StoreStreetMap.tsx'));
const StorePinPickerMap = lazy(() =>
  import('../components/stores/StoreStreetMap.tsx').then((m) => ({
    default: m.StorePinPickerMap,
  })),
);

type RegionFilter = 'ALL' | StoreRegionCode;
type TypeFilter = 'ALL' | StoreType;
type TierFilter = 'ALL' | StoreVerificationTier;

interface RegionMeta {
  key: RegionFilter;
  label: string;
  center: { lng: number; lat: number; zoom: number };
  pickerCenter?: { lng: number; lat: number; city: string; district: string };
}

const REGION_CHIPS: RegionMeta[] = [
  { key: 'ALL', label: '全部', center: { lng: 118.0, lat: 22.8, zoom: 3.1 } },
  {
    key: 'HK',
    label: '香港',
    center: { lng: 114.1694, lat: 22.3193, zoom: 11.4 },
    pickerCenter: { lng: 114.1694, lat: 22.3193, city: 'Hong Kong', district: '旺角' },
  },
  {
    key: 'TW',
    label: '台灣',
    center: { lng: 120.95, lat: 23.85, zoom: 7.4 },
    pickerCenter: { lng: 121.5081, lat: 25.0422, city: 'Taipei', district: '萬華區西門町' },
  },
  {
    key: 'JP',
    label: '日本',
    center: { lng: 138.25, lat: 36.2, zoom: 5.5 },
    pickerCenter: { lng: 139.7731, lat: 35.6984, city: 'Tokyo', district: '秋葉原' },
  },
  {
    key: 'TH',
    label: '泰國',
    center: { lng: 100.531, lat: 13.744, zoom: 10.6 },
    pickerCenter: { lng: 100.5347, lat: 13.7466, city: 'Bangkok', district: 'Siam' },
  },
  {
    key: 'SG',
    label: '新加坡',
    center: { lng: 103.852, lat: 1.305, zoom: 11.5 },
    pickerCenter: { lng: 103.8559, lat: 1.3009, city: 'Singapore', district: 'Bugis' },
  },
  {
    key: 'KR',
    label: '韓國',
    center: { lng: 127.0, lat: 37.55, zoom: 9.8 },
    pickerCenter: { lng: 126.9237, lat: 37.5563, city: 'Seoul', district: '弘大' },
  },
  {
    key: 'MY',
    label: '馬來西亞',
    center: { lng: 101.6869, lat: 3.139, zoom: 10.2 },
    pickerCenter: { lng: 101.7118, lat: 3.1466, city: 'Kuala Lumpur', district: 'Bukit Bintang' },
  },
  {
    key: 'UK',
    label: '英國',
    center: { lng: -1.1743, lat: 52.3555, zoom: 5.8 },
    pickerCenter: { lng: -0.1276, lat: 51.5072, city: 'London', district: 'Soho' },
  },
  {
    key: 'US',
    label: '美國',
    center: { lng: -98.5795, lat: 39.8283, zoom: 3.6 },
    pickerCenter: { lng: -118.2398, lat: 34.0497, city: 'Los Angeles', district: 'Little Tokyo' },
  },
  {
    key: 'AU',
    label: '澳洲',
    center: { lng: 147.0, lat: -33.5, zoom: 4.8 },
    pickerCenter: { lng: 151.2093, lat: -33.8688, city: 'Sydney', district: 'CBD' },
  },
  {
    key: 'CN',
    label: '中國大陸',
    center: { lng: 114.0579, lat: 22.5431, zoom: 5.0 },
    pickerCenter: { lng: 114.0579, lat: 22.5431, city: 'Shenzhen', district: '福田區' },
  },
];

const APPLY_REGION_OPTIONS: Array<{ code: StoreRegionCode; label: string }> = [
  { code: 'HK', label: '香港 (HK)' },
  { code: 'TW', label: '台灣 (TW)' },
  { code: 'JP', label: '日本 (JP)' },
  { code: 'TH', label: '泰國 (TH)' },
  { code: 'SG', label: '新加坡 (SG)' },
  { code: 'KR', label: '韓國 (KR)' },
  { code: 'MY', label: '馬來西亞 (MY)' },
  { code: 'UK', label: '英國 (UK)' },
  { code: 'US', label: '美國 (US)' },
  { code: 'AU', label: '澳洲 (AU)' },
  { code: 'CN', label: '中國大陸 (CN)' },
];

const TYPE_CHIPS: Array<{ key: TypeFilter; label: string }> = [
  { key: 'ALL', label: '全部類型' },
  { key: 'TOURNAMENT_SHOP', label: '對戰卡店' },
  { key: 'HOBBY_STORE', label: '零售門市' },
  { key: 'RETAIL_COUNTER', label: '百貨專櫃' },
];

const TYPE_LABEL_MAP: Record<StoreType, string> = {
  TOURNAMENT_SHOP: '對戰卡店',
  HOBBY_STORE: '零售門市',
  RETAIL_COUNTER: '百貨專櫃',
};

interface QuickOriginPreset {
  id: string;
  label: string;
  region: StoreRegionCode;
  lat: number;
  lng: number;
}

const QUICK_ORIGIN_PRESETS: QuickOriginPreset[] = [
  { id: 'hk-mk', label: '香港旺角', region: 'HK', lat: 22.3193, lng: 114.1694 },
  { id: 'hk-cwb', label: '香港銅鑼灣', region: 'HK', lat: 22.2802, lng: 114.185 },
  { id: 'tw-ximen', label: '台北西門', region: 'TW', lat: 25.0422, lng: 121.5081 },
  { id: 'tw-taichung', label: '台中車站', region: 'TW', lat: 24.137, lng: 120.6869 },
  { id: 'jp-akiba', label: '東京秋葉原', region: 'JP', lat: 35.6984, lng: 139.7731 },
  { id: 'th-siam', label: '曼谷暹羅', region: 'TH', lat: 13.7466, lng: 100.5347 },
  { id: 'sg-bugis', label: '新加坡武吉士', region: 'SG', lat: 1.3009, lng: 103.8559 },
  { id: 'kr-hongdae', label: '首爾弘大', region: 'KR', lat: 37.5563, lng: 126.9237 },
];

const PAGE_SIZE = 60;

function formatDistanceKm(km: number): string {
  if (km < 0.1) return '< 0.1 km';
  if (km < 100) return `${km.toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

function getEffectiveTier(store: StoreListing): StoreVerificationTier {
  return store.verificationTier ?? 'VERIFIED_ARENA';
}

function getRegionPickerDefaults(code: StoreRegionCode) {
  const meta = REGION_CHIPS.find((r) => r.key === code);
  return (
    meta?.pickerCenter ?? {
      lng: 114.1694,
      lat: 22.3193,
      city: 'Hong Kong',
      district: '旺角',
    }
  );
}

export function StoresView() {
  const { requireAuth } = useAuth();
  const { locale, t, formatNumber } = useI18n();

  const regionLabel = (key: RegionFilter): string => {
    const map: Record<RegionFilter, TranslationKey> = {
      ALL: 'stores.regionALL',
      HK: 'stores.regionHK',
      TW: 'stores.regionTW',
      JP: 'stores.regionJP',
      TH: 'stores.regionTH',
      SG: 'stores.regionSG',
      KR: 'stores.regionKR',
      MY: 'stores.regionMY',
      UK: 'stores.regionUK',
      US: 'stores.regionUS',
      AU: 'stores.regionAU',
      CN: 'stores.regionCN',
    };
    return t(map[key]);
  };

  const typeLabel = (key: TypeFilter): string => {
    const map: Record<TypeFilter, TranslationKey> = {
      ALL: 'stores.typeAll',
      TOURNAMENT_SHOP: 'stores.typeTournament',
      HOBBY_STORE: 'stores.typeHobby',
      RETAIL_COUNTER: 'stores.typeRetail',
    };
    return t(map[key]);
  };

  const [activeTab, setActiveTab] = useState<'stores' | 'sparring'>('stores');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');

  // Filter states
  const [region, setRegion] = useState<RegionFilter>('ALL');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('ALL');
  const [storeType, setStoreType] = useState<TypeFilter>('ALL');
  const [verificationTier, setVerificationTier] = useState<TierFilter>('ALL');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [showAllDistricts, setShowAllDistricts] = useState(false);

  // Near-me geolocation / district anchor sorting
  const [userOrigin, setUserOrigin] = useState<{ lat: number; lng: number; label: string } | null>(
    null,
  );
  const [locating, setLocating] = useState(false);
  const [showOriginPicker, setShowOriginPicker] = useState(false);
  const [geoFallbackNotice, setGeoFallbackNotice] = useState<string | null>(null);

  // Store & sparring data
  const [stores, setStores] = useState<StoreListing[]>([]);
  const [totalStores, setTotalStores] = useState(0);
  const [geojson, setGeojson] = useState<StoreGeoJsonFeatureCollection | null>(null);
  const [districtFacets, setDistrictFacets] = useState<StoreDistrictFacet[]>([]);
  const [countsByRegion, setCountsByRegion] = useState<Record<string, number>>({});
  const [countsByTier, setCountsByTier] = useState<Record<StoreVerificationTier, number>>({
    VERIFIED_ARENA: 0,
    CANDIDATE_RETAIL: 0,
  });
  const [stableTierCounts, setStableTierCounts] = useState<Record<StoreVerificationTier, number>>({
    VERIFIED_ARENA: 0,
    CANDIDATE_RETAIL: 0,
  });
  const [sortedByDistance, setSortedByDistance] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const [beacons, setBeacons] = useState<SparringBeacon[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedStore, setSelectedStore] = useState<StoreListing | null>(null);
  const [selectedBeacon, setSelectedBeacon] = useState<SparringBeacon | null>(null);
  const [mapFocus, setMapFocus] = useState<{
    lng: number;
    lat: number;
    zoom: number;
    seq: number;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [recentlyUpgradedIds, setRecentlyUpgradedIds] = useState<Set<string>>(() => new Set());

  const requestSeqRef = useRef(0);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 5500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Debounce search text
  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQuery(query.trim()), 200);
    return () => window.clearTimeout(id);
  }, [query]);

  // 1-Tap Stock & Stadium Verification Modal State
  const [verifyTarget, setVerifyTarget] = useState<StoreListing | null>(null);
  const [verifyForm, setVerifyForm] = useState({
    hasBeybladeXStock: true,
    stadiumCount: 2,
    isG3Venue: false,
    note: '',
  });
  const [verifyBusy, setVerifyBusy] = useState(false);

  // Store Self-Application Modal State (with interactive Pin Picker Map)
  const [showStoreModal, setShowStoreModal] = useState(false);
  const [pickerFocusSeq, setPickerFocusSeq] = useState(0);
  const [storeForm, setStoreForm] = useState({
    name: '',
    region: 'HK' as StoreRegionCode,
    city: 'Hong Kong',
    district: '旺角',
    address: '',
    lat: 22.3193,
    lng: 114.1694,
    storeType: 'TOURNAMENT_SHOP' as StoreType,
    stadiumCount: 4,
    hours: 'Mon–Sun 13:00–22:00',
  });
  const [storeBusy, setStoreBusy] = useState(false);

  // Open Stadium Host Modal State
  const [showSparModal, setShowSparModal] = useState(false);
  const [sparForm, setSparForm] = useState({
    title: '旺角信和週末 3on3 練牌局',
    venueName: '信和中心對戰區',
    district: '旺角',
    region: 'HK',
    city: 'Hong Kong',
    openTables: 2,
    format: '3on3' as '3on3' | '1on1',
    skillNote: '歡迎測試 UX-20 與 CX Expand 新配裝',
    durationMinutes: 180,
  });
  const [sparBusy, setSparBusy] = useState(false);

  const loadStores = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    setLoading(true);
    try {
      const res = await api.listStores({
        region: region === 'ALL' ? undefined : region,
        district: selectedDistrict === 'ALL' ? undefined : selectedDistrict,
        type: storeType === 'ALL' ? undefined : storeType,
        tier: verificationTier === 'ALL' ? undefined : verificationTier,
        q: debouncedQuery || undefined,
        lat: userOrigin?.lat,
        lng: userOrigin?.lng,
      });
      if (seq !== requestSeqRef.current) return;

      setStores(res.stores);
      setTotalStores(res.total);
      setGeojson(res.geojson);
      setDistrictFacets(res.districtFacets);
      setCountsByRegion(res.countsByRegion);
      setCountsByTier(res.countsByTier);
      if (verificationTier === 'ALL') {
        setStableTierCounts(res.countsByTier);
      }
      setSortedByDistance(res.sortedByDistance);

      setSelectedStore((prev) => {
        if (!prev) return null;
        return res.stores.find((s) => s.storeId === prev.storeId) ?? prev;
      });
    } catch {
      // handled cleanly with empty state
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [region, selectedDistrict, storeType, verificationTier, debouncedQuery, userOrigin]);

  const loadSparring = useCallback(async () => {
    try {
      const spRes = await api.listSparring();
      setBeacons(spRes.beacons);
    } catch {
      // handled cleanly
    }
  }, []);

  useEffect(() => {
    void loadStores();
  }, [loadStores]);

  useEffect(() => {
    void loadSparring();
  }, [loadSparring]);

  // Reset pagination whenever filters change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [region, selectedDistrict, storeType, verificationTier, debouncedQuery, userOrigin]);

  const storesById = useMemo(() => {
    const map = new Map<string, StoreListing>();
    for (const s of stores) map.set(s.storeId, s);
    return map;
  }, [stores]);

  const globalStoreTotal = useMemo(() => {
    const sum = Object.values(countsByRegion).reduce((acc, n) => acc + n, 0);
    return sum > 0 ? sum : totalStores;
  }, [countsByRegion, totalStores]);

  const visibleRegionChips = useMemo(() => {
    return REGION_CHIPS.filter((chip) => {
      if (chip.key === 'ALL') return true;
      if (chip.key === 'CN') return (countsByRegion.CN ?? 0) > 0;
      return true;
    });
  }, [countsByRegion]);

  const regionDistrictFacets = useMemo(() => {
    if (region === 'ALL') return districtFacets;
    return districtFacets.filter((f) => f.region === region);
  }, [districtFacets, region]);

  const displayedDistrictFacets = useMemo(() => {
    if (region !== 'ALL' || showAllDistricts) return regionDistrictFacets;
    return regionDistrictFacets.slice(0, 14);
  }, [regionDistrictFacets, region, showAllDistricts]);

  const visibleStores = useMemo(() => stores.slice(0, visibleCount), [stores, visibleCount]);

  const filteredBeacons = useMemo(() => {
    const q = debouncedQuery.toLowerCase();
    return beacons.filter((b) => {
      if (region !== 'ALL' && b.region.toUpperCase() !== region) return false;
      if (q) {
        const hay = `${b.title} ${b.venueName} ${b.district} ${b.city} ${b.skillNote}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [beacons, region, debouncedQuery]);

  const handleRegionChange = (next: RegionFilter) => {
    setRegion(next);
    setSelectedDistrict('ALL');
    setShowAllDistricts(false);
    const meta = REGION_CHIPS.find((c) => c.key === next);
    if (meta) {
      setMapFocus({ ...meta.center, seq: Date.now() });
    }
  };

  const handleDistrictChange = (district: string) => {
    setSelectedDistrict(district);
    if (district !== 'ALL') {
      const match = stores.find(
        (s) => s.district.toLowerCase() === district.toLowerCase(),
      );
      if (match) {
        setMapFocus({ lng: match.lng, lat: match.lat, zoom: 13.4, seq: Date.now() });
      }
    } else {
      const meta = REGION_CHIPS.find((c) => c.key === region);
      if (meta) {
        setMapFocus({ ...meta.center, seq: Date.now() });
      }
    }
  };

  const applyOriginPreset = (preset: QuickOriginPreset) => {
    setUserOrigin({ lat: preset.lat, lng: preset.lng, label: preset.label });
    setShowOriginPicker(false);
    setGeoFallbackNotice(null);
    setMapFocus({ lng: preset.lng, lat: preset.lat, zoom: 13.0, seq: Date.now() });
    showToast(`已以「${preset.label}」為起點，依距離由近至遠排序門店。`);
  };

  const handleRequestNearMe = () => {
    setGeoFallbackNotice(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoFallbackNotice('目前裝置不支援自動定位，請選擇鄰近商圈計算距離：');
      setShowOriginPicker(true);
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setUserOrigin({ lat, lng, label: '目前位置' });
        setShowOriginPicker(false);
        setMapFocus({ lng, lat, zoom: 13.0, seq: Date.now() });
        showToast('已取得目前位置，門店已依距離由近至遠排序！');
      },
      () => {
        setLocating(false);
        setGeoFallbackNotice('未能取得定位權限，可直接點選常用商圈作為距離起點：');
        setShowOriginPicker(true);
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 },
    );
  };

  const clearUserOrigin = () => {
    setUserOrigin(null);
    setGeoFallbackNotice(null);
  };

  const focusStoreOnMap = (store: StoreListing) => {
    setSelectedStore(store);
    setActiveTab('stores');
    setViewMode('map');
    setMapFocus({ lng: store.lng, lat: store.lat, zoom: 15.2, seq: Date.now() });
  };

  const handleMapSelectStore = useCallback(
    (storeId: string) => {
      const found = storesById.get(storeId);
      if (found) {
        setSelectedStore(found);
        setActiveTab('stores');
        setMapFocus({ lng: found.lng, lat: found.lat, zoom: 15.2, seq: Date.now() });
      }
    },
    [storesById],
  );

  const handleMapSelectBeacon = useCallback(
    (beaconId: string) => {
      const found = beacons.find((b) => b.beaconId === beaconId);
      if (found) {
        setSelectedBeacon(found);
        setActiveTab('sparring');
        setMapFocus({ lng: found.lng, lat: found.lat, zoom: 15.0, seq: Date.now() });
      }
    },
    [beacons],
  );

  const openVerifyModal = (store: StoreListing) => {
    setVerifyTarget(store);
    setVerifyForm({
      hasBeybladeXStock: store.verifiedFeatures?.hasBeybladeXStock ?? true,
      stadiumCount: store.stadiumCount > 0 ? store.stadiumCount : 2,
      isG3Venue: Boolean(store.verifiedFeatures?.isG3Venue),
      note: '',
    });
  };

  const triggerVerifyStore = (store: StoreListing) => {
    requireAuth(() => openVerifyModal(store), {
      title: '核實門市現貨與對戰盤',
      subtitle: '驗證電郵後即可回報 Beyblade X 現貨與現場對戰盤，協助門店升級為認證對戰館。',
    });
  };

  const handleSubmitVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyTarget) return;
    setVerifyBusy(true);
    try {
      const res = await api.verifyStoreStock(verifyTarget.storeId, {
        hasBeybladeXStock: verifyForm.hasBeybladeXStock,
        stadiumCount: verifyForm.stadiumCount,
        isG3Venue: verifyForm.isG3Venue,
        note: verifyForm.note.trim() || undefined,
      });

      if (res.upgraded) {
        setRecentlyUpgradedIds((prev) => {
          const next = new Set(prev);
          next.add(res.store.storeId);
          return next;
        });
        setStableTierCounts((prev) => ({
          VERIFIED_ARENA: prev.VERIFIED_ARENA + 1,
          CANDIDATE_RETAIL: Math.max(0, prev.CANDIDATE_RETAIL - 1),
        }));
      }

      setSelectedStore((prev) =>
        prev && prev.storeId === res.store.storeId ? { ...prev, ...res.store } : prev,
      );
      setVerifyTarget(null);
      await loadStores();

      showToast(
        res.upgraded
          ? `感謝 @${res.verifiedByHandle} 實地核實！「${res.store.name}」已升級為認證對戰館！`
          : `感謝 @${res.verifiedByHandle} 回報，「${res.store.name}」現貨與對戰盤資料已即時更新！`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : '核實提交失敗，請稍後再試');
    } finally {
      setVerifyBusy(false);
    }
  };

  const openStoreApplyModal = () => {
    const initialRegion: StoreRegionCode = region === 'ALL' ? 'HK' : region;
    const defaults = getRegionPickerDefaults(initialRegion);
    setStoreForm((prev) => ({
      ...prev,
      region: initialRegion,
      city: defaults.city,
      district: defaults.district,
      lat: defaults.lat,
      lng: defaults.lng,
    }));
    setPickerFocusSeq((n) => n + 1);
    setShowStoreModal(true);
  };

  const handleApplyRegionChange = (nextRegion: StoreRegionCode) => {
    const defaults = getRegionPickerDefaults(nextRegion);
    setStoreForm((prev) => ({
      ...prev,
      region: nextRegion,
      city: defaults.city,
      district: defaults.district,
      lat: defaults.lat,
      lng: defaults.lng,
    }));
    setPickerFocusSeq((n) => n + 1);
  };

  const handleUseCurrentLocationForPicker = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showToast('目前裝置不支援自動定位，請直接點擊或拖曳地圖圖釘設定位置。');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setStoreForm((prev) => ({ ...prev, lat, lng }));
        setPickerFocusSeq((n) => n + 1);
      },
      () => {
        showToast('未能讀取定位，請直接點擊地圖或拖曳圖釘精準定位。');
      },
      { enableHighAccuracy: true, timeout: 6000 },
    );
  };

  const handleSubmitStore = async (e: React.FormEvent) => {
    e.preventDefault();
    setStoreBusy(true);
    try {
      await api.applyStore({
        name: storeForm.name.trim(),
        region: storeForm.region,
        city: storeForm.city.trim(),
        district: storeForm.district.trim(),
        address: storeForm.address.trim(),
        lat: Number(storeForm.lat.toFixed(6)),
        lng: Number(storeForm.lng.toFixed(6)),
        storeType: storeForm.storeType,
        stadiumCount: storeForm.stadiumCount,
        hours: storeForm.hours.trim() || 'Mon–Sun 12:00–21:30',
        amenities: ['官方 X 賽道', '冷氣座位'],
      });
      setShowStoreModal(false);
      const hkDefaults = getRegionPickerDefaults('HK');
      setStoreForm({
        name: '',
        region: 'HK',
        city: hkDefaults.city,
        district: hkDefaults.district,
        address: '',
        lat: hkDefaults.lat,
        lng: hkDefaults.lng,
        storeType: 'TOURNAMENT_SHOP',
        stadiumCount: 4,
        hours: 'Mon–Sun 13:00–22:00',
      });
      showToast('已收到門市收錄申請（含精準地圖座標），待社群審核後將顯示於地圖！');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '提交失敗，請檢查欄位');
    } finally {
      setStoreBusy(false);
    }
  };

  const handleSubmitSparring = async (e: React.FormEvent) => {
    e.preventDefault();
    setSparBusy(true);
    try {
      const defaults = getRegionPickerDefaults((sparForm.region as StoreRegionCode) || 'HK');
      const res = await api.createSparring({
        ...sparForm,
        lat: userOrigin?.lat ?? defaults.lat,
        lng: userOrigin?.lng ?? defaults.lng,
      });
      setBeacons((prev) => [res.beacon, ...prev]);
      setShowSparModal(false);
      setActiveTab('sparring');
      showToast('即時開盤約戰已上架！附近陀螺手現可查看並前來切磋。');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '發佈失敗');
    } finally {
      setSparBusy(false);
    }
  };

  const displayedTierAll =
    (verificationTier === 'ALL' ? countsByTier.VERIFIED_ARENA : stableTierCounts.VERIFIED_ARENA) +
    (verificationTier === 'ALL'
      ? countsByTier.CANDIDATE_RETAIL
      : stableTierCounts.CANDIDATE_RETAIL);
  const displayedTierVerified =
    verificationTier === 'ALL' ? countsByTier.VERIFIED_ARENA : stableTierCounts.VERIFIED_ARENA;
  const displayedTierCandidate =
    verificationTier === 'ALL' ? countsByTier.CANDIDATE_RETAIL : stableTierCounts.CANDIDATE_RETAIL;

  const renderTierBadge = (store: StoreListing) => {
    const tier = getEffectiveTier(store);
    const justUpgraded = recentlyUpgradedIds.has(store.storeId);
    if (justUpgraded) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/50 bg-[#10B981]/18 px-2.5 py-0.5 text-[11px] font-bold text-[#10B981]">
          <SealCheck size={13} weight="fill" />
          <span>{t('stores.badgeJustUpgraded')}</span>
        </span>
      );
    }
    if (tier === 'VERIFIED_ARENA') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[#00D4FF]/40 bg-[#00D4FF]/14 px-2.5 py-0.5 text-[11px] font-bold text-[#00D4FF]">
          <SealCheck size={13} weight="fill" />
          <span>{t('stores.tierVerified')}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/40 bg-[#FFB020]/14 px-2.5 py-0.5 text-[11px] font-bold text-[#FFB020]">
        <Sparkle size={12} weight="fill" />
        <span>{t('stores.tierCandidate')}</span>
      </span>
    );
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-8 space-y-6">
      {/* Header & Action Bar */}
      <div className="bezel-outer">
        <div className="bezel-inner p-5 sm:p-8 space-y-5">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#F4F7FA] sm:text-4xl">
                {t('stores.title')}
              </h1>
              <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-[#A6B4C8]">
                {t('stores.sub', {
                  count: globalStoreTotal > 0 ? formatNumber(globalStoreTotal) : '630+',
                })}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  requireAuth(openStoreApplyModal, {
                    title: t('stores.applyStoreBtn'),
                    subtitle: t('auth.defaultSubtitle'),
                  })
                }
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-white/15 bg-[#0B0F17] px-4 py-2.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/55 hover:text-[#00D4FF]"
              >
                <Storefront size={15} weight="bold" />
                <span>{t('stores.applyStoreBtn')}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  requireAuth(() => setShowSparModal(true), {
                    title: t('stores.postSparringBtn'),
                    subtitle: t('auth.defaultSubtitle'),
                  })
                }
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#00D4FF] px-5 py-2.5 text-xs font-bold text-[#05070B] transition hover:bg-[#3CE0FF] active:scale-[0.98]"
              >
                <Plus size={15} weight="bold" />
                <span>{t('stores.postSparringBtn')}</span>
              </button>
            </div>
          </div>

          {toast && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#10B981]/40 bg-[#10B981]/12 px-4 py-3 text-xs font-medium text-[#10B981]">
              <span>{toast}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="shrink-0 rounded-full p-0.5 text-[#10B981]/80 hover:text-[#10B981]"
                aria-label={t('common.close')}
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Primary Tabs + Search + Near Me + Map/List Toggle */}
          <div className="flex flex-col gap-3 border-t border-white/8 pt-5 xl:flex-row xl:items-center xl:justify-between">
            <div className="inline-flex w-fit rounded-full border border-white/10 bg-[#05070B] p-1">
              <button
                type="button"
                onClick={() => setActiveTab('stores')}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition ${
                  activeTab === 'stores'
                    ? 'bg-[#00D4FF] text-[#05070B]'
                    : 'text-[#A6B4C8] hover:text-white'
                }`}
              >
                <Storefront size={15} weight="bold" />
                <span>
                  {t('stores.tabStores')}{' '}
                  <span className="font-mono-num">
                    ({globalStoreTotal > 0 ? formatNumber(globalStoreTotal) : '630+'})
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('sparring')}
                className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition ${
                  activeTab === 'sparring'
                    ? 'bg-[#10B981] text-[#05070B]'
                    : 'text-[#A6B4C8] hover:text-white'
                }`}
              >
                <Broadcast size={15} weight="bold" />
                <span>
                  {t('stores.tabSparring')} <span className="font-mono-num">({beacons.length})</span>
                </span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1 sm:w-64 sm:flex-none">
                <MagnifyingGlass
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E7E94]"
                />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('stores.searchPlaceholder')}
                  className="w-full rounded-full border border-white/12 bg-[#05070B] py-2 pl-9 pr-8 text-xs text-white placeholder-[#6E7E94] focus:border-[#00D4FF] focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label={t('common.clear')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6E7E94] hover:text-white"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              {/* Near Me Geolocation & Quick Hub Anchor */}
              {activeTab === 'stores' && (
                <div className="inline-flex items-center rounded-full border border-white/12 bg-[#05070B] p-0.5">
                  <button
                    type="button"
                    onClick={handleRequestNearMe}
                    disabled={locating}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                      userOrigin
                        ? 'bg-[#00D4FF]/18 text-[#00D4FF]'
                        : 'text-[#F4F7FA] hover:text-[#00D4FF]'
                    }`}
                  >
                    <GpsFix size={14} weight="bold" className={locating ? 'animate-spin' : ''} />
                    <span>
                      {locating
                        ? t('stores.locating')
                        : userOrigin
                          ? t('stores.nearMePrefix', { label: userOrigin.label })
                          : t('stores.nearMe')}
                    </span>
                  </button>

                  {userOrigin ? (
                    <button
                      type="button"
                      onClick={clearUserOrigin}
                      title={t('common.clear')}
                      className="rounded-full p-1.5 text-[#8B97A8] hover:text-white"
                    >
                      <X size={13} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowOriginPicker((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-full border-l border-white/10 px-2.5 py-1.5 text-[11px] font-medium text-[#8B97A8] hover:text-white"
                    >
                      <span>{t('stores.districtsBtn')}</span>
                      <CaretDown size={12} />
                    </button>
                  )}
                </div>
              )}

              {/* View Mode Switch */}
              <div className="inline-flex rounded-full border border-white/10 bg-[#05070B] p-1">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                    viewMode === 'list'
                      ? 'bg-white/14 text-white'
                      : 'text-[#8B97A8] hover:text-white'
                  }`}
                >
                  <List size={14} weight="bold" />
                  <span>{t('stores.viewList')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('map')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                    viewMode === 'map'
                      ? 'bg-white/14 text-white'
                      : 'text-[#8B97A8] hover:text-white'
                  }`}
                >
                  <MapTrifold size={14} weight="bold" />
                  <span>{t('stores.viewMap')}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Quick District Origin Preset Drawer (Geolocation fallback or direct pick) */}
          {showOriginPicker && activeTab === 'stores' && (
            <div className="rounded-2xl border border-[#00D4FF]/25 bg-[#05070B] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F4F7FA]">
                  <NavigationArrow size={14} weight="fill" className="text-[#00D4FF]" />
                  <span>
                    {geoFallbackNotice ?? '選擇鄰近商圈作為起點，即時計算每間門店的步行 / 車程距離：'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOriginPicker(false)}
                  className="rounded-full p-1 text-[#8B97A8] hover:text-white"
                >
                  <X size={14} />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_ORIGIN_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyOriginPreset(preset)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      userOrigin?.label === preset.label
                        ? 'border-[#00D4FF]/60 bg-[#00D4FF]/16 text-[#00D4FF]'
                        : 'border-white/10 bg-[#0B0F17] text-[#A6B4C8] hover:border-[#00D4FF]/45 hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Region Filter Pills with Live Counts */}
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {visibleRegionChips.map((chip) => {
                const count =
                  chip.key === 'ALL' ? globalStoreTotal : (countsByRegion[chip.key] ?? 0);
                const active = region === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={() => handleRegionChange(chip.key)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-[#00D4FF]/65 bg-[#00D4FF]/15 text-[#00D4FF]'
                        : 'border-white/10 bg-[#05070B] text-[#A6B4C8] hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <span>{regionLabel(chip.key)}</span>
                    {count > 0 && (
                      <span
                        className={`font-mono-num rounded-full px-1.5 py-0.2 text-[10.5px] ${
                          active ? 'bg-[#00D4FF]/20 text-[#00D4FF]' : 'bg-white/6 text-[#8B97A8]'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Sub-District / County / City Filter Pills */}
            {activeTab === 'stores' && regionDistrictFacets.length > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-[#6E7E94]">
                  <span>
                    {region === 'HK'
                      ? `香港分區篩選（共 ${regionDistrictFacets.length} 區）`
                      : region === 'TW'
                        ? `台灣縣市篩選（共 ${regionDistrictFacets.length} 縣市）`
                        : region === 'JP'
                          ? `日本城市與商圈（共 ${regionDistrictFacets.length} 區）`
                          : `熱門區域篩選（共 ${regionDistrictFacets.length} 區）`}
                  </span>
                  {region === 'ALL' && regionDistrictFacets.length > 14 && (
                    <button
                      type="button"
                      onClick={() => setShowAllDistricts((v) => !v)}
                      className="font-semibold text-[#00D4FF] hover:underline"
                    >
                      {showAllDistricts
                        ? '收起部分區域'
                        : `展開全部 (${regionDistrictFacets.length})`}
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleDistrictChange('ALL')}
                    className={`rounded-full border px-3 py-1 text-[11.5px] font-semibold transition ${
                      selectedDistrict === 'ALL'
                        ? 'border-white/35 bg-white/14 text-[#F4F7FA]'
                        : 'border-white/8 bg-[#05070B] text-[#8B97A8] hover:text-white'
                    }`}
                  >
                    {t('stores.allDistricts')}
                  </button>
                  {displayedDistrictFacets.map((facet) => {
                    const isSelected = selectedDistrict === facet.district;
                    return (
                      <button
                        key={`${facet.region}-${facet.district}`}
                        type="button"
                        onClick={() => handleDistrictChange(facet.district)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11.5px] font-medium transition ${
                          isSelected
                            ? 'border-[#00D4FF]/60 bg-[#00D4FF]/15 text-[#00D4FF]'
                            : 'border-white/8 bg-[#05070B] text-[#A6B4C8] hover:border-white/20 hover:text-white'
                        }`}
                      >
                        {facet.verifiedCount > 0 && (
                          <span className="h-1.5 w-1.5 rounded-full bg-[#00D4FF]" />
                        )}
                        <span>{facet.district}</span>
                        <span className="font-mono-num text-[10px] text-[#6E7E94]">
                          {facet.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Verification Tier Filter + Store Type Filter */}
            {activeTab === 'stores' && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/8 pt-3">
                {/* Verification Tier Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setVerificationTier('ALL')}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                      verificationTier === 'ALL'
                        ? 'border-white/35 bg-white/14 text-[#F4F7FA]'
                        : 'border-white/8 bg-[#05070B] text-[#8B97A8] hover:text-white'
                    }`}
                  >
                    <span>{t('stores.tierAll')}</span>
                    <span className="font-mono-num text-[11px] opacity-80">{displayedTierAll}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVerificationTier('VERIFIED_ARENA')}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                      verificationTier === 'VERIFIED_ARENA'
                        ? 'border-[#00D4FF]/60 bg-[#00D4FF]/16 text-[#00D4FF]'
                        : 'border-white/8 bg-[#05070B] text-[#8B97A8] hover:border-[#00D4FF]/35 hover:text-[#00D4FF]'
                    }`}
                  >
                    <SealCheck size={14} weight="fill" />
                    <span>{t('stores.tierVerified')}</span>
                    <span className="font-mono-num text-[11px] opacity-85">
                      {displayedTierVerified}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVerificationTier('CANDIDATE_RETAIL')}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                      verificationTier === 'CANDIDATE_RETAIL'
                        ? 'border-[#FFB020]/60 bg-[#FFB020]/16 text-[#FFB020]'
                        : 'border-white/8 bg-[#05070B] text-[#8B97A8] hover:border-[#FFB020]/35 hover:text-[#FFB020]'
                    }`}
                  >
                    <Sparkle size={13} weight="fill" />
                    <span>{t('stores.tierCandidate')}</span>
                    <span className="font-mono-num text-[11px] opacity-85">
                      {displayedTierCandidate}
                    </span>
                  </button>
                </div>

                {/* Store Type Pills */}
                <div className="flex flex-wrap gap-1.5">
                  {TYPE_CHIPS.map((typeItem) => (
                    <button
                      key={typeItem.key}
                      type="button"
                      onClick={() => setStoreType(typeItem.key)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                        storeType === typeItem.key
                          ? 'border-white/35 bg-white/12 text-[#F4F7FA]'
                          : 'border-white/8 bg-[#05070B] text-[#8B97A8] hover:text-white'
                      }`}
                    >
                      {typeLabel(typeItem.key)}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MAP MODE */}
      {viewMode === 'map' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <Suspense
              fallback={
                <div className="flex h-[460px] w-full items-center justify-center rounded-2xl border border-white/10 bg-[#080C14] text-xs text-[#A6B4C8] sm:h-[560px]">
                  正在載入街道級互動地圖...
                </div>
              }
            >
              <StoreStreetMap
                mode={activeTab}
                stores={stores}
                geojson={geojson}
                beacons={filteredBeacons}
                selectedId={
                  activeTab === 'stores'
                    ? (selectedStore?.storeId ?? null)
                    : (selectedBeacon?.beaconId ?? null)
                }
                focusTarget={mapFocus}
                onSelectStore={handleMapSelectStore}
                onSelectBeacon={handleMapSelectBeacon}
              />
            </Suspense>
          </div>

          <div className="bezel-card rounded-3xl p-5 lg:col-span-4 max-h-[560px] overflow-y-auto space-y-3">
            {activeTab === 'stores' ? (
              selectedStore ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedStore(null)}
                      className="text-[11px] font-semibold text-[#8B97A8] hover:text-[#00D4FF]"
                    >
                      ← 返回附近門店清單
                    </button>
                    {selectedStore.distanceKm !== undefined && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/12 px-2.5 py-0.5 font-mono-num text-[11px] font-bold text-[#00D4FF]">
                        <NavigationArrow size={11} weight="fill" />
                        <span>{formatDistanceKm(selectedStore.distanceKm)}</span>
                      </span>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {renderTierBadge(selectedStore)}
                      <span className="rounded-full bg-white/8 px-2.5 py-0.5 text-[11px] font-semibold text-[#A6B4C8]">
                        {TYPE_LABEL_MAP[selectedStore.storeType]}
                      </span>
                    </div>
                    <h2 className="font-display text-lg font-bold text-[#F4F7FA]">
                      {selectedStore.name}
                    </h2>
                    {selectedStore.localeName && (
                      <div className="text-xs text-[#8B97A8]">{selectedStore.localeName}</div>
                    )}
                  </div>

                  <div className="space-y-2 text-xs text-[#A6B4C8]">
                    <div className="flex items-start gap-2">
                      <MapPin size={15} className="mt-0.5 shrink-0 text-[#00D4FF]" />
                      <span>
                        {selectedStore.city} · {selectedStore.district} · {selectedStore.address}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock size={15} className="shrink-0 text-[#FFB020]" />
                      <span>{selectedStore.hours}</span>
                    </div>
                    {(selectedStore.stockVerifications ?? 0) > 0 && (
                      <div className="flex items-center gap-2 text-[#10B981]">
                        <ShieldCheck size={15} weight="fill" className="shrink-0" />
                        <span>
                          已有{' '}
                          <span className="font-mono-num font-bold">
                            {selectedStore.stockVerifications}
                          </span>{' '}
                          位陀螺手實地核實現貨 / 對戰盤
                        </span>
                      </div>
                    )}
                    {selectedStore.verifiedFeatures?.lastNote && (
                      <div className="rounded-xl border border-white/8 bg-[#05070B] px-3 py-2 text-[11.5px] text-[#A6B4C8]">
                        最新現場回報：{selectedStore.verifiedFeatures.lastNote}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <span className="rounded-full border border-[#00D4FF]/30 bg-[#00D4FF]/10 px-2.5 py-1 font-mono-num text-xs font-semibold text-[#00D4FF]">
                      {selectedStore.stadiumCount} 座對戰盤
                    </span>
                    {selectedStore.verifiedFeatures?.isG3Venue && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/40 bg-[#10B981]/14 px-2.5 py-1 text-xs font-semibold text-[#10B981]">
                        <Trophy size={12} weight="fill" />
                        <span>官方 G3 認證賽點</span>
                      </span>
                    )}
                    {selectedStore.amenities.slice(0, 5).map((a) => (
                      <span
                        key={a}
                        className="rounded-full border border-white/10 bg-[#05070B] px-2.5 py-1 text-[11px] text-[#A6B4C8]"
                      >
                        {a}
                      </span>
                    ))}
                  </div>

                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => triggerVerifyStore(selectedStore)}
                      className={`inline-flex w-full items-center justify-center gap-2 rounded-full border px-4 py-2.5 text-xs font-bold transition ${
                        getEffectiveTier(selectedStore) === 'CANDIDATE_RETAIL'
                          ? 'border-[#FFB020]/55 bg-[#FFB020]/16 text-[#FFB020] hover:bg-[#FFB020]/26'
                          : 'border-[#10B981]/45 bg-[#10B981]/14 text-[#10B981] hover:bg-[#10B981]/24'
                      }`}
                    >
                      <CheckCircle size={15} weight="bold" />
                      <span>核實有貨 / 對戰盤</span>
                    </button>

                    <a
                      href={selectedStore.googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#00D4FF] px-4 py-2.5 text-xs font-bold text-[#05070B] hover:bg-[#3CE0FF]"
                    >
                      <span>在 Google Maps 開啟導航</span>
                      <ArrowSquareOut size={15} weight="bold" />
                    </a>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#A6B4C8]">
                    <span>點擊聚合氣泡展開，或點選門市定位（共 {totalStores} 間）</span>
                  </div>
                  {stores.slice(0, 18).map((s) => {
                    const isVerified = getEffectiveTier(s) === 'VERIFIED_ARENA';
                    return (
                      <button
                        key={s.storeId}
                        type="button"
                        onClick={() => focusStoreOnMap(s)}
                        className="flex w-full items-center justify-between gap-2 rounded-2xl border border-white/8 bg-[#05070B] px-3.5 py-2.5 text-left transition hover:border-[#00D4FF]/50"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                isVerified ? 'bg-[#00D4FF]' : 'bg-[#FFB020]'
                              }`}
                            />
                            <span className="truncate text-xs font-bold text-[#F4F7FA]">
                              {s.name}
                            </span>
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-[#8B97A8]">
                            {s.city} · {s.district}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          {s.distanceKm !== undefined ? (
                            <span className="font-mono-num block text-[11px] font-bold text-[#00D4FF]">
                              {formatDistanceKm(s.distanceKm)}
                            </span>
                          ) : (
                            <span className="font-mono-num block text-[11px] text-[#00D4FF]">
                              {s.stadiumCount} 盤
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                  {stores.length === 0 && !loading && (
                    <div className="py-8 text-center text-xs text-[#8B97A8]">
                      目前篩選條件下沒有符合的門市。
                    </div>
                  )}
                </div>
              )
            ) : selectedBeacon ? (
              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => setSelectedBeacon(null)}
                  className="text-[11px] font-semibold text-[#8B97A8] hover:text-[#10B981]"
                >
                  ← 返回約戰清單
                </button>
                <span className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/16 px-2.5 py-0.5 text-[11px] font-bold text-[#10B981]">
                  <Broadcast size={12} weight="bold" />
                  <span>{selectedBeacon.format} 開盤中</span>
                </span>
                <h2 className="font-display text-lg font-bold text-[#F4F7FA]">
                  {selectedBeacon.title}
                </h2>
                <p className="text-xs text-[#A6B4C8]">{selectedBeacon.skillNote}</p>
                <div className="text-xs text-[#8B97A8]">
                  場地：{selectedBeacon.venueName} ({selectedBeacon.city} · {selectedBeacon.district})
                </div>
                <div className="font-mono-num text-xs text-[#00D4FF]">
                  開放 {selectedBeacon.openTables} 盤 · 發起人 @{selectedBeacon.hostHandle}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-[#A6B4C8]">
                  點擊地圖上翠綠色光點或下方場次查看即時開盤約戰（共 {filteredBeacons.length} 場）
                </div>
                {filteredBeacons.map((b) => (
                  <button
                    key={b.beaconId}
                    type="button"
                    onClick={() => {
                      setSelectedBeacon(b);
                      setMapFocus({ lng: b.lng, lat: b.lat, zoom: 15.0, seq: Date.now() });
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-2xl border border-white/8 bg-[#05070B] px-3.5 py-2.5 text-left transition hover:border-[#10B981]/50"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-[#F4F7FA]">{b.title}</div>
                      <div className="truncate text-[11px] text-[#8B97A8]">
                        {b.venueName} · {b.district}
                      </div>
                    </div>
                    <span className="font-mono-num shrink-0 text-[11px] font-bold text-[#10B981]">
                      {b.openTables} 盤
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* LIST MODE: STORES */}
      {viewMode === 'list' && activeTab === 'stores' && (
        <div className="space-y-5">
          {/* Result Summary Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#8B97A8]">
            <div>
              符合條件共 <span className="font-mono-num font-bold text-[#F4F7FA]">{totalStores}</span>{' '}
              間門店
              {sortedByDistance && userOrigin && (
                <span className="ml-2 text-[#00D4FF]">
                  · 已依「{userOrigin.label}」距離由近至遠排序
                </span>
              )}
            </div>
            {stores.length > 0 && (
              <span className="font-mono-num text-[11px]">
                目前顯示 {visibleStores.length} / {totalStores}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {loading
              ? [1, 2, 3, 4, 5, 6].map((n) => (
                  <div key={n} className="h-60 animate-pulse rounded-3xl bg-white/5" />
                ))
              : visibleStores.map((store) => {
                  const isCandidate = getEffectiveTier(store) === 'CANDIDATE_RETAIL';
                  const justUpgraded = recentlyUpgradedIds.has(store.storeId);
                  return (
                    <div
                      key={store.storeId}
                      className={`bezel-card flex flex-col justify-between rounded-3xl p-5 transition-all duration-300 ease-kinetic ${
                        justUpgraded
                          ? 'border-[#10B981]/55 shadow-[0_0_24px_rgba(16,185,129,0.14)]'
                          : 'hover:border-[#00D4FF]/45'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {renderTierBadge(store)}
                            <span className="rounded-full bg-white/6 px-2.5 py-0.5 text-[11px] font-medium text-[#A6B4C8]">
                              {TYPE_LABEL_MAP[store.storeType]}
                            </span>
                          </div>

                          {store.distanceKm !== undefined ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/12 px-2.5 py-0.5 font-mono-num text-[11px] font-bold text-[#00D4FF]">
                              <NavigationArrow size={11} weight="fill" />
                              <span>{formatDistanceKm(store.distanceKm)}</span>
                            </span>
                          ) : (
                            <span className="shrink-0 rounded-full bg-white/6 px-2 py-0.5 font-mono-num text-[10.5px] text-[#8B97A8]">
                              {store.region}
                            </span>
                          )}
                        </div>

                        <h2 className="font-display mt-3 text-lg font-bold text-[#F4F7FA]">
                          {store.name}
                        </h2>
                        {store.localeName && (
                          <div className="text-xs text-[#8B97A8]">{store.localeName}</div>
                        )}

                        <div className="mt-3 space-y-1.5 text-xs text-[#A6B4C8]">
                          <div className="flex items-start gap-1.5">
                            <MapPin size={14} className="mt-0.5 shrink-0 text-[#00D4FF]" />
                            <span>
                              {store.city} · {store.district} · {store.address}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Clock size={14} className="shrink-0 text-[#6E7E94]" />
                            <span>{store.hours}</span>
                          </div>
                        </div>

                        <div className="mt-3.5 flex flex-wrap gap-1.5">
                          <span className="rounded-full border border-white/10 bg-[#05070B] px-2.5 py-0.5 font-mono-num text-[11px] font-semibold text-[#F4F7FA]">
                            {store.stadiumCount} 座對戰盤
                          </span>
                          {store.verifiedFeatures?.isG3Venue && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/35 bg-[#10B981]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[#10B981]">
                              <Trophy size={11} weight="fill" />
                              <span>官方 G3 賽點</span>
                            </span>
                          )}
                          {(store.stockVerifications ?? 0) > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/25 bg-[#10B981]/10 px-2.5 py-0.5 font-mono-num text-[11px] text-[#10B981]">
                              <Package size={11} weight="bold" />
                              <span>已核實 {store.stockVerifications} 次</span>
                            </span>
                          )}
                          {store.amenities.slice(0, 2).map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full border border-white/8 bg-[#05070B] px-2.5 py-0.5 text-[11px] text-[#8B97A8]"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="mt-5 space-y-2 border-t border-white/8 pt-4">
                        <button
                          type="button"
                          onClick={() => triggerVerifyStore(store)}
                          className={`inline-flex w-full items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs font-bold transition ${
                            isCandidate
                              ? 'border-[#FFB020]/50 bg-[#FFB020]/14 text-[#FFB020] hover:bg-[#FFB020]/24'
                              : 'border-[#10B981]/35 bg-[#10B981]/10 text-[#10B981] hover:bg-[#10B981]/20'
                          }`}
                        >
                          <CheckCircle size={14} weight="bold" />
                          <span>核實有貨 / 對戰盤</span>
                        </button>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => focusStoreOnMap(store)}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-white/12 bg-[#05070B] px-3 py-2 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                          >
                            <MapTrifold size={14} />
                            <span>地圖定位</span>
                          </button>
                          <a
                            href={store.googleMapsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/14 px-3 py-2 text-xs font-bold text-[#00D4FF] transition hover:bg-[#00D4FF]/24"
                          >
                            <span>Google 導航</span>
                            <ArrowSquareOut size={14} />
                          </a>
                        </div>
                      </div>
                    </div>
                  );
                })}

            {!loading && visibleStores.length === 0 && (
              <div className="col-span-full rounded-3xl border border-white/10 bg-[#0B0F17] py-14 text-center text-sm text-[#8B97A8]">
                沒有符合條件的實體門市，歡迎點擊右上角「申請收錄門市」補充當地賽點。
              </div>
            )}
          </div>

          {/* Smooth Client Pagination Bar */}
          {!loading && stores.length > visibleCount && (
            <div className="flex flex-col items-center justify-center gap-3 rounded-3xl border border-white/8 bg-[#0B0F17]/80 py-5 px-4 sm:flex-row">
              <span className="font-mono-num text-xs text-[#8B97A8]">
                已顯示 {visibleStores.length} / {totalStores} 間門店（地圖模式已同步載入全部據點）
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#00D4FF] px-5 py-2 text-xs font-bold text-[#05070B] transition hover:bg-[#3CE0FF] active:scale-[0.98]"
                >
                  <span>
                    載入更多門店 (+{Math.min(PAGE_SIZE, stores.length - visibleCount)})
                  </span>
                </button>
                {stores.length - visibleCount <= 180 && (
                  <button
                    type="button"
                    onClick={() => setVisibleCount(stores.length)}
                    className="rounded-full border border-white/14 bg-[#05070B] px-4 py-2 text-xs font-semibold text-[#A6B4C8] transition hover:text-white"
                  >
                    顯示全部
                  </button>
                )}
              </div>
            </div>
          )}
          {/* Open-Data Legal Attribution Footer (ODbL & CDLA-Permissive-2.0 compliance in List View) */}
          <div className="pt-1 text-center text-[11px] text-[#6E7E94]">
            門市開放數據來源：Overture Maps Foundation (CDLA-Permissive-2.0) · © OpenStreetMap contributors (ODbL) · 社群認證核實
          </div>
        </div>
      )}

      {/* LIST MODE: OPEN STADIUM SPARRING */}
      {viewMode === 'list' && activeTab === 'sparring' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredBeacons.map((beacon) => (
            <div
              key={beacon.beaconId}
              className="bezel-card flex flex-col justify-between rounded-3xl p-5 transition hover:border-[#10B981]/50"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/40 bg-[#10B981]/14 px-2.5 py-0.5 text-[11px] font-bold text-[#10B981]">
                    <Broadcast size={13} weight="bold" />
                    <span>現正開盤 · {beacon.format}</span>
                  </span>
                  <span className="font-mono-num text-xs font-bold text-[#00D4FF]">
                    {beacon.openTables} 盤空位
                  </span>
                </div>

                <h2 className="font-display mt-3 text-lg font-bold text-[#F4F7FA]">
                  {beacon.title}
                </h2>
                <p className="mt-2 text-xs leading-relaxed text-[#A6B4C8]">
                  {beacon.skillNote}
                </p>

                <div className="mt-4 space-y-1.5 text-xs text-[#8B97A8]">
                  <div className="flex items-center gap-1.5">
                    <MapPin size={14} className="text-[#00D4FF]" />
                    <span>
                      {beacon.venueName} · {beacon.city} {beacon.district}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <UsersThree size={14} className="text-[#10B981]" />
                    <span>
                      發起人：{beacon.hostDisplayName} (@{beacon.hostHandle})
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-white/8 pt-3.5 text-xs">
                <span className="font-mono-num text-[#6E7E94]">
                  截止{' '}
                  {new Date(beacon.expiresAt).toLocaleTimeString(locale, {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBeacon(beacon);
                    setViewMode('map');
                    setMapFocus({ lng: beacon.lng, lat: beacon.lat, zoom: 15.0, seq: Date.now() });
                  }}
                  className="font-bold text-[#10B981] hover:underline"
                >
                  在地圖查看位置
                </button>
              </div>
            </div>
          ))}

          {filteredBeacons.length === 0 && (
            <div className="col-span-full rounded-3xl border border-white/10 bg-[#0B0F17] py-14 text-center text-sm text-[#8B97A8]">
              目前此地區暫無進行中的開盤約戰，立即點擊右上角「發佈開盤約戰」揪團試盤！
            </div>
          )}
        </div>
      )}

      {/* 1-Tap Stock & Stadium Verification Modal */}
      {verifyTarget && (
        <div className="safe-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 backdrop-blur-md">
          <div className="bezel-outer my-auto w-full max-w-md">
            <form onSubmit={handleSubmitVerify} className="bezel-inner p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#10B981]">
                    <ShieldCheck size={14} weight="fill" />
                    <span>社群實地現貨與賽道核實</span>
                  </div>
                  <h2 className="font-display mt-1 text-lg font-bold text-[#F4F7FA]">
                    {verifyTarget.name}
                  </h2>
                  <p className="text-xs text-[#8B97A8]">
                    {verifyTarget.city} · {verifyTarget.district}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setVerifyTarget(null)}
                  className="rounded-full border border-white/10 p-1.5 text-[#A6B4C8] hover:text-white"
                >
                  <X size={16} />
                </button>
              </div>

              {getEffectiveTier(verifyTarget) === 'CANDIDATE_RETAIL' && (
                <div className="rounded-2xl border border-[#FFB020]/35 bg-[#FFB020]/10 px-3.5 py-2.5 text-xs text-[#FFB020]">
                  此門店目前為「待核實零售點」，送出實地確認後將即時升級為「已認證對戰館」！
                </div>
              )}

              <div className="space-y-3">
                <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-white/10 bg-[#05070B] px-4 py-3">
                  <div>
                    <div className="text-xs font-bold text-[#F4F7FA]">
                      確認現場有 Beyblade X 正版現貨
                    </div>
                    <div className="text-[11px] text-[#8B97A8]">
                      包含 BX / UX / CX 陀螺、發射器或改裝配件
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={verifyForm.hasBeybladeXStock}
                    onChange={(e) =>
                      setVerifyForm((f) => ({ ...f, hasBeybladeXStock: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#00D4FF]"
                  />
                </label>

                <div className="rounded-2xl border border-white/10 bg-[#05070B] px-4 py-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-[#F4F7FA]">現場確認對戰盤數量</label>
                    <span className="font-mono-num text-xs font-bold text-[#00D4FF]">
                      {verifyForm.stadiumCount} 座
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setVerifyForm((f) => ({
                          ...f,
                          stadiumCount: Math.max(0, f.stadiumCount - 1),
                        }))
                      }
                      className="h-9 w-9 rounded-xl border border-white/12 bg-[#0B0F17] text-sm font-bold text-white hover:border-[#00D4FF]/50"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min={0}
                      max={64}
                      value={verifyForm.stadiumCount}
                      onChange={(e) =>
                        setVerifyForm((f) => ({
                          ...f,
                          stadiumCount: Math.max(0, Math.min(64, Number(e.target.value) || 0)),
                        }))
                      }
                      className="font-mono-num flex-1 rounded-xl border border-white/12 bg-[#0B0F17] px-3 py-2 text-center text-sm font-bold text-white focus:border-[#00D4FF] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setVerifyForm((f) => ({
                          ...f,
                          stadiumCount: Math.min(64, f.stadiumCount + 1),
                        }))
                      }
                      className="h-9 w-9 rounded-xl border border-white/12 bg-[#0B0F17] text-sm font-bold text-white hover:border-[#00D4FF]/50"
                    >
                      +
                    </button>
                  </div>
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-white/10 bg-[#05070B] px-4 py-3">
                  <div>
                    <div className="text-xs font-bold text-[#F4F7FA]">官方 G3 認證賽點</div>
                    <div className="text-[11px] text-[#8B97A8]">
                      店內定期舉辦官方 G3 積分賽或地區大賽
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={verifyForm.isG3Venue}
                    onChange={(e) =>
                      setVerifyForm((f) => ({ ...f, isG3Venue: e.target.checked }))
                    }
                    className="h-4 w-4 accent-[#10B981]"
                  />
                </label>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">現場備註（選填）</label>
                  <input
                    value={verifyForm.note}
                    maxLength={240}
                    onChange={(e) => setVerifyForm((f) => ({ ...f, note: e.target.value }))}
                    placeholder="例如：剛補貨最新 UX/CX 盒裝，週末免費開放 4 盤試打"
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-xs text-white placeholder-[#6E7E94] focus:border-[#00D4FF] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={verifyBusy}
                className="w-full rounded-full bg-[#10B981] py-3 text-sm font-bold text-[#05070B] transition hover:bg-[#34D399] disabled:opacity-50"
              >
                {verifyBusy ? '核實提交中...' : '確認並更新門市狀態'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Store Application Modal with Interactive Click/Drag Pin Picker Map */}
      {showStoreModal && (
        <div className="safe-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 backdrop-blur-md">
          <div className="bezel-outer my-auto max-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-2rem)] w-full max-w-2xl overflow-hidden">
            <form
              onSubmit={handleSubmitStore}
              className="bezel-inner max-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-2.75rem)] overflow-y-auto p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#F4F7FA]">
                    申請收錄實體門市 / 對戰卡店
                  </h2>
                  <p className="text-xs text-[#8B97A8]">
                    填寫門店資料並在地圖上點擊或拖曳圖釘，精準標記門店實際位置。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowStoreModal(false)}
                  className="rounded-full border border-white/10 p-1.5 text-[#A6B4C8] hover:text-white"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Interactive Pin Picker Map */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F4F7FA]">
                    <Crosshair size={14} weight="bold" className="text-[#00D4FF]" />
                    <span>精準門市位置標記（支援點擊與拖曳圖釘）</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleUseCurrentLocationForPicker}
                    className="inline-flex items-center gap-1 rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-2.5 py-1 text-[11px] font-semibold text-[#00D4FF] hover:bg-[#00D4FF]/20"
                  >
                    <GpsFix size={12} weight="bold" />
                    <span>定位至目前所在位置</span>
                  </button>
                </div>

                <Suspense
                  fallback={
                    <div className="flex h-[230px] w-full items-center justify-center rounded-2xl border border-white/12 bg-[#080C14] text-xs text-[#A6B4C8]">
                      正在載入座標選點地圖...
                    </div>
                  }
                >
                  <StorePinPickerMap
                    lat={storeForm.lat}
                    lng={storeForm.lng}
                    focusSeq={pickerFocusSeq}
                    onChange={({ lat, lng }) => setStoreForm((f) => ({ ...f, lat, lng }))}
                  />
                </Suspense>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[#8B97A8]">已選緯度</label>
                    <input
                      type="number"
                      step="0.000001"
                      min={-90}
                      max={90}
                      required
                      value={storeForm.lat}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val)) {
                          setStoreForm((f) => ({ ...f, lat: val }));
                        }
                      }}
                      className="font-mono-num w-full rounded-xl border border-white/12 bg-[#05070B] px-3 py-2 text-xs text-[#00D4FF] focus:border-[#00D4FF] focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[#8B97A8]">已選經度</label>
                    <input
                      type="number"
                      step="0.000001"
                      min={-180}
                      max={180}
                      required
                      value={storeForm.lng}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val)) {
                          setStoreForm((f) => ({ ...f, lng: val }));
                        }
                      }}
                      className="font-mono-num w-full rounded-xl border border-white/12 bg-[#05070B] px-3 py-2 text-xs text-[#00D4FF] focus:border-[#00D4FF] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">門市名稱</label>
                  <input
                    required
                    value={storeForm.name}
                    onChange={(e) => setStoreForm((f) => ({ ...f, name: e.target.value }))}
                    placeholder="例如：大埔極速陀螺對戰館"
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white focus:border-[#00D4FF] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">國家 / 地區</label>
                  <select
                    value={storeForm.region}
                    onChange={(e) => handleApplyRegionChange(e.target.value as StoreRegionCode)}
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2.5 text-sm text-white"
                  >
                    {APPLY_REGION_OPTIONS.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">門市類型</label>
                  <select
                    value={storeForm.storeType}
                    onChange={(e) =>
                      setStoreForm((f) => ({ ...f, storeType: e.target.value as StoreType }))
                    }
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2.5 text-sm text-white"
                  >
                    <option value="TOURNAMENT_SHOP">對戰卡店</option>
                    <option value="HOBBY_STORE">零售門市</option>
                    <option value="RETAIL_COUNTER">百貨專櫃</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">城市</label>
                  <input
                    required
                    value={storeForm.city}
                    onChange={(e) => setStoreForm((f) => ({ ...f, city: e.target.value }))}
                    placeholder="例如：Hong Kong / Taipei / Tokyo"
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">所屬分區 / 縣市商圈</label>
                  <input
                    required
                    value={storeForm.district}
                    onChange={(e) => setStoreForm((f) => ({ ...f, district: e.target.value }))}
                    placeholder="例如：大埔區 / 信義區 / 秋葉原"
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">對戰盤數量</label>
                  <input
                    type="number"
                    min={0}
                    max={64}
                    value={storeForm.stadiumCount}
                    onChange={(e) =>
                      setStoreForm((f) => ({
                        ...f,
                        stadiumCount: Math.max(0, Math.min(64, Number(e.target.value) || 0)),
                      }))
                    }
                    className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">營業時間</label>
                  <input
                    required
                    value={storeForm.hours}
                    onChange={(e) => setStoreForm((f) => ({ ...f, hours: e.target.value }))}
                    placeholder="Mon–Sun 12:00–21:30"
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">詳細地址</label>
                  <input
                    required
                    value={storeForm.address}
                    onChange={(e) => setStoreForm((f) => ({ ...f, address: e.target.value }))}
                    placeholder="街道、商場大廈與樓層室號"
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={storeBusy}
                className="w-full rounded-full bg-[#00D4FF] py-3 text-sm font-bold text-[#05070B] hover:bg-[#3CE0FF] disabled:opacity-50"
              >
                {storeBusy ? '提交中...' : '送出門市收錄申請（含精準座標）'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Open Stadium Sparring Modal */}
      {showSparModal && (
        <div className="safe-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 backdrop-blur-md">
          <div className="bezel-outer my-auto w-full max-w-lg">
            <form onSubmit={handleSubmitSparring} className="bezel-inner p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-[#F4F7FA]">
                  發佈即時開盤約戰
                </h2>
                <button
                  type="button"
                  onClick={() => setShowSparModal(false)}
                  className="rounded-full border border-white/10 p-1.5 text-[#A6B4C8] hover:text-white"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">約戰標題</label>
                  <input
                    required
                    value={sparForm.title}
                    onChange={(e) => setSparForm((f) => ({ ...f, title: e.target.value }))}
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">場地 / 門店</label>
                  <input
                    required
                    value={sparForm.venueName}
                    onChange={(e) => setSparForm((f) => ({ ...f, venueName: e.target.value }))}
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">地區</label>
                  <input
                    required
                    value={sparForm.district}
                    onChange={(e) => setSparForm((f) => ({ ...f, district: e.target.value }))}
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">對戰形式</label>
                  <select
                    value={sparForm.format}
                    onChange={(e) =>
                      setSparForm((f) => ({ ...f, format: e.target.value as '3on3' | '1on1' }))
                    }
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white"
                  >
                    <option value="3on3">3on3 牌組切磋</option>
                    <option value="1on1">1on1 單顆試盤</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">開放盤數</label>
                  <input
                    type="number"
                    min={1}
                    max={16}
                    value={sparForm.openTables}
                    onChange={(e) =>
                      setSparForm((f) => ({ ...f, openTables: Number(e.target.value) || 1 }))
                    }
                    className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">備註說明</label>
                  <input
                    value={sparForm.skillNote}
                    onChange={(e) => setSparForm((f) => ({ ...f, skillNote: e.target.value }))}
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={sparBusy}
                className="w-full rounded-full bg-[#10B981] py-3 text-sm font-bold text-[#05070B] hover:bg-[#34D399] disabled:opacity-50"
              >
                {sparBusy ? '發佈中...' : '立即發佈開盤信號'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
