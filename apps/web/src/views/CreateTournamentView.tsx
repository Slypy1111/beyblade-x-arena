import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  Buildings,
  CalendarBlank,
  CaretDown,
  CheckCircle,
  Clock,
  GitBranch,
  GlobeHemisphereEast,
  Lightning,
  LockKey,
  MagnifyingGlass,
  MapPin,
  Medal,
  QrCode,
  RocketLaunch,
  Shield,
  ShieldCheck,
  Skull,
  SlidersHorizontal,
  Sparkle,
  Storefront,
  Trophy,
  Warning,
  X,
} from '@phosphor-icons/react';
import {
  buildWizardRecommendation,
  computeRoundRobinSummary,
  createDefaultWizardAnswers,
  estimateTournamentMakespan,
  getLegalFormatsForCut,
  getLegalTopCutOptions,
  getPlayerCountChips,
  getWizardActiveSteps,
  normalizeWizardAnswers,
  wizardAnswersToTopCutConfig,
  type CommunityEventTier,
  type DeckVisibilityPolicy,
  type GrandFinalsPolicy,
  type WizardAnswers,
  type WizardDiscoveryMode,
  type WizardEntryStage,
  type WizardSeedingMode,
  type WizardStepId,
} from '@beyblade-x/domain';
import { api } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';
import { useI18n, type AppLocale } from '../lib/i18n.tsx';
import { saveLastHostConfig } from '../lib/workspaceMode.tsx';
import {
  HOST_UI_COPY,
  formatAdjustment,
  formatAutoSyncedNoteLocalized,
  formatDiffReason,
  formatFieldValue,
  formatFormatDisplayWithSplit,
  formatFriendlyApiError,
  formatMakespanWarnings,
  formatMitigation,
  formatPhaseLabel,
  formatRecommendationRationale,
  formatRerouteOptionLabel,
  getAllDefaultPresetNames,
  getDiffFieldLabel,
  getEntryStageLabels,
  getFormatLabels,
  getFormatShortLabels,
  getGrandFinalsLabels,
  getMatchFormatOptions,
  getMatchFormatShort,
  getOrganizerPresets,
  getSeedingLabels,
  type OrganizerPresetLocalized,
} from '../lib/createTournamentCopy.ts';
import type { InvitePosterInput } from '../lib/posterGenerator.ts';
import type { ClubSummaryLite, StoreListing, WizardAdviseResponse } from '../lib/types.ts';
import { QrPosterSheet } from '../components/QrPosterSheet.tsx';

interface CreateTournamentViewProps {
  initialMode?: 'custom' | 'wizard';
  onNavigate: (path: string) => void;
}

const COMMUNITY_TIERS: CommunityEventTier[] = ['GP', 'G1', 'G2', 'G3', 'S1'];

const REGION_TIMEZONE_MAP: Record<string, string> = {
  HK: 'Asia/Hong_Kong',
  TW: 'Asia/Taipei',
  JP: 'Asia/Tokyo',
  TH: 'Asia/Bangkok',
  SG: 'Asia/Singapore',
  KR: 'Asia/Seoul',
  MY: 'Asia/Kuala_Lumpur',
  CN: 'Asia/Shanghai',
  UK: 'Europe/London',
  GB: 'Europe/London',
  US: 'America/New_York',
  AU: 'Australia/Sydney',
};

const CITY_GEO_FALLBACKS: Array<{
  keywords: string[];
  city: string;
  countryCode: string;
  timezone: string;
  lat: number;
  lng: number;
}> = [
  { keywords: ['hong kong', '香港', '旺角', '觀塘', '观塘', '深水埗', '灣仔', '湾仔'], city: 'Hong Kong', countryCode: 'HK', timezone: 'Asia/Hong_Kong', lat: 22.3193, lng: 114.1694 },
  { keywords: ['tokyo', '東京', '东京', '秋葉原', '秋叶原', 'akiba', 'shinjuku', '涉谷', '渋谷'], city: 'Tokyo', countryCode: 'JP', timezone: 'Asia/Tokyo', lat: 35.6984, lng: 139.7731 },
  { keywords: ['osaka', '大阪', '難波', '难波'], city: 'Osaka', countryCode: 'JP', timezone: 'Asia/Tokyo', lat: 34.6655, lng: 135.5023 },
  { keywords: ['taipei', '台北', '臺北', '新北'], city: 'Taipei', countryCode: 'TW', timezone: 'Asia/Taipei', lat: 25.033, lng: 121.5654 },
  { keywords: ['taichung', '台中', '臺中'], city: 'Taichung', countryCode: 'TW', timezone: 'Asia/Taipei', lat: 24.1477, lng: 120.6736 },
  { keywords: ['kaohsiung', '高雄'], city: 'Kaohsiung', countryCode: 'TW', timezone: 'Asia/Taipei', lat: 22.6273, lng: 120.3014 },
  { keywords: ['bangkok', '曼谷'], city: 'Bangkok', countryCode: 'TH', timezone: 'Asia/Bangkok', lat: 13.7563, lng: 100.5018 },
  { keywords: ['singapore', '新加坡'], city: 'Singapore', countryCode: 'SG', timezone: 'Asia/Singapore', lat: 1.3521, lng: 103.8198 },
  { keywords: ['seoul', '首爾', '首尔', '弘大'], city: 'Seoul', countryCode: 'KR', timezone: 'Asia/Seoul', lat: 37.5665, lng: 126.978 },
  { keywords: ['kuala lumpur', '吉隆坡'], city: 'Kuala Lumpur', countryCode: 'MY', timezone: 'Asia/Kuala_Lumpur', lat: 3.139, lng: 101.6869 },
  { keywords: ['shenzhen', '深圳'], city: 'Shenzhen', countryCode: 'CN', timezone: 'Asia/Shanghai', lat: 22.5431, lng: 114.0579 },
  { keywords: ['shanghai', '上海'], city: 'Shanghai', countryCode: 'CN', timezone: 'Asia/Shanghai', lat: 31.2304, lng: 121.4737 },
  { keywords: ['guangzhou', '廣州', '广州'], city: 'Guangzhou', countryCode: 'CN', timezone: 'Asia/Shanghai', lat: 23.1291, lng: 113.2644 },
  { keywords: ['london', '倫敦', '伦敦'], city: 'London', countryCode: 'GB', timezone: 'Europe/London', lat: 51.5072, lng: -0.1276 },
  { keywords: ['sydney', '雪梨', '悉尼'], city: 'Sydney', countryCode: 'AU', timezone: 'Australia/Sydney', lat: -33.8688, lng: 151.2093 },
];

const ALL_DEFAULT_EVENT_NAMES = new Set(getAllDefaultPresetNames());
const ALL_DEFAULT_VENUES = new Set(
  (Object.keys(HOST_UI_COPY) as AppLocale[]).map((loc) => HOST_UI_COPY[loc].defaultVenueAddress),
);

function inferTimezoneFromStore(region?: string, countryCode?: string): string {
  const r = (region ?? '').toUpperCase();
  const cc = (countryCode ?? '').toUpperCase();
  return REGION_TIMEZONE_MAP[r] ?? REGION_TIMEZONE_MAP[cc] ?? 'Asia/Hong_Kong';
}

function getDefaultLocalDateTimeValue(): string {
  const now = new Date();
  const target = new Date(now.getTime());
  const daysUntilSat = (6 - target.getDay() + 7) % 7 || 7;
  target.setDate(target.getDate() + daysUntilSat);
  target.setHours(14, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}T${pad(target.getHours())}:${pad(target.getMinutes())}`;
}

function localDateTimeToIso(localVal: string): string | null {
  const trimmed = localVal.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function formatReadableStartTime(
  isoOrLocal: string | null,
  locale: AppLocale = 'zh-HK',
): string | null {
  if (!isoOrLocal) return null;
  const d = new Date(isoOrLocal);
  if (Number.isNaN(d.getTime())) return isoOrLocal;
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export function CreateTournamentView({ initialMode, onNavigate }: CreateTournamentViewProps) {
  const { requireAuth } = useAuth();
  const { locale, t } = useI18n();

  const copy = HOST_UI_COPY[locale] ?? HOST_UI_COPY['zh-HK'];
  const entryStageLabels = useMemo(() => getEntryStageLabels(locale), [locale]);
  const formatLabels = useMemo(() => getFormatLabels(locale), [locale]);
  const formatShortLabels = useMemo(() => getFormatShortLabels(locale), [locale]);
  const grandFinalsLabels = useMemo(() => getGrandFinalsLabels(locale), [locale]);
  const seedingLabels = useMemo(() => getSeedingLabels(locale), [locale]);
  const matchFormatOptions = useMemo(() => getMatchFormatOptions(locale), [locale]);
  const matchFormatShort = useMemo(() => getMatchFormatShort(locale), [locale]);
  const organizerPresets = useMemo(() => getOrganizerPresets(locale), [locale]);

  const [hostMode, setHostMode] = useState<'custom' | 'wizard'>(() =>
    initialMode === 'wizard' ? 'wizard' : 'custom',
  );

  useEffect(() => {
    if (initialMode === 'custom' || initialMode === 'wizard') {
      setHostMode(initialMode);
    }
  }, [initialMode]);

  const [answers, setAnswers] = useState<WizardAnswers>(() =>
    createDefaultWizardAnswers({
      entryStage: 'SWISS_TO_TOPCUT',
      playerCount: 35,
      swissRounds: 5,
      topCutSize: 8,
      topCutFormat: 'SPLIT_START_DE',
      stadiumCount: 4,
      matchFormat: '3ON3_4_7',
      seatCap: 35,
      includeThirdPlace: true,
    }),
  );

  const [customPlayerInput, setCustomPlayerInput] = useState<string>('35');
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [showSummary, setShowSummary] = useState(false);

  // Event logistics & venue metadata (shared across BOTH Custom and Wizard modes!)
  const [name, setName] = useState(() => (HOST_UI_COPY[locale] ?? HOST_UI_COPY['zh-HK']).defaultEventName);
  const [registrationMode, setRegistrationMode] = useState<'ADVANCE_SIGNUP' | 'ONSITE_WALKIN'>(
    'ADVANCE_SIGNUP',
  );
  const [city, setCity] = useState('Hong Kong');
  const [countryCode, setCountryCode] = useState('HK');
  const [timezone, setTimezone] = useState('Asia/Hong_Kong');
  const [venueAddress, setVenueAddress] = useState(
    () => (HOST_UI_COPY[locale] ?? HOST_UI_COPY['zh-HK']).defaultVenueAddress,
  );
  const [lat, setLat] = useState<number>(22.3193);
  const [lng, setLng] = useState<number>(114.1694);
  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [selectedStoreName, setSelectedStoreName] = useState<string | null>(null);
  const [startsAtLocal, setStartsAtLocal] = useState<string>(getDefaultLocalDateTimeValue);

  // Sync untouched default title & venue string when user switches UI locale
  useEffect(() => {
    setName((prev) => (ALL_DEFAULT_EVENT_NAMES.has(prev) ? copy.defaultEventName : prev));
    setVenueAddress((prev) => (ALL_DEFAULT_VENUES.has(prev) ? copy.defaultVenueAddress : prev));
    // Clear stale localized toast messages from previous locale
    setAutoSyncToast(null);
    setLastAdjustments([]);
  }, [locale, copy.defaultEventName, copy.defaultVenueAddress]);

  // Optional Club & Community Tier link
  const [clubs, setClubs] = useState<ClubSummaryLite[]>([]);
  const [clubId, setClubId] = useState<string>('');
  const [eventTier, setEventTier] = useState<CommunityEventTier | ''>('');

  // Certified Store Venue Picker state
  const [storeQuery, setStoreQuery] = useState('');
  const [storeOptions, setStoreOptions] = useState<StoreListing[]>([]);
  const [storesLoading, setStoresLoading] = useState(false);
  const [storeDropdownOpen, setStoreDropdownOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void api
      .listClubsForHost()
      .then((res) => {
        if (active) setClubs(res.clubs);
      })
      .catch(() => {
        // Club linking is optional
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setStoresLoading(true);
    const timer = window.setTimeout(() => {
      void api
        .listStores({ q: storeQuery.trim() || undefined, limit: 15 })
        .then((res) => {
          if (active) setStoreOptions(res.stores);
        })
        .catch(() => {
          // Keep previous options
        })
        .finally(() => {
          if (active) setStoresLoading(false);
        });
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [storeQuery]);

  // Auto-Sync Toast & Server parity
  const [autoSyncToast, setAutoSyncToast] = useState<string | null>(null);
  const [lastAdjustments, setLastAdjustments] = useState<string[]>([]);
  const [serverAdviseState, setServerAdviseState] = useState<{
    key: string;
    data: WizardAdviseResponse;
  } | null>(null);
  const lastRawAdviseRef = useRef<{
    raw: Partial<WizardAnswers>;
    changedField?: keyof WizardAnswers;
  }>({ raw: answers });

  const [creating, setCreating] = useState(false);
  const creatingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  // Created Poster Modal State
  const [createdPoster, setCreatedPoster] = useState<{
    tournamentId: string;
    posterInput: InvitePosterInput;
  } | null>(null);

  useEffect(() => {
    setCustomPlayerInput(String(answers.playerCount));
  }, [answers.playerCount]);

  // Local instantaneous domain FSM computations (0ms latency)
  const answersKey = useMemo(() => JSON.stringify(answers), [answers]);
  const localActiveSteps = useMemo(() => getWizardActiveSteps(answers), [answers]);
  const localLegalCuts = useMemo(
    () =>
      getLegalTopCutOptions(answers.entryStage, answers.playerCount, {
        includeAdvancedCuts: answers.includeAdvancedCuts,
      }),
    [answers.entryStage, answers.playerCount, answers.includeAdvancedCuts],
  );
  const localLegalFormats = useMemo(
    () => getLegalFormatsForCut(answers.entryStage, answers.playerCount, answers.topCutSize),
    [answers.entryStage, answers.playerCount, answers.topCutSize],
  );
  const localMakespan = useMemo(() => estimateTournamentMakespan(answers), [answers]);
  const localRecommendation = useMemo(() => buildWizardRecommendation(answers), [answers]);

  // Sync with live POST /api/wizard/advise in background for parity
  useEffect(() => {
    let active = true;
    const { raw, changedField } = lastRawAdviseRef.current;
    const timer = setTimeout(() => {
      void api
        .adviseWizard(raw, changedField)
        .then((res) => {
          if (!active) return;
          setServerAdviseState({ key: answersKey, data: res });
          if (changedField === 'playerCount' && res.autoSyncedNote) {
            setAutoSyncToast(formatAutoSyncedNoteLocalized(res.answers ?? answers, locale));
          }
        })
        .catch(() => {
          // Local domain engine remains authoritative seamlessly
        });
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [answersKey, locale]);

  const syncedServerAdvise =
    serverAdviseState && serverAdviseState.key === answersKey ? serverAdviseState.data : null;

  const activeSteps = syncedServerAdvise?.activeSteps ?? localActiveSteps;
  const legalCuts = syncedServerAdvise?.legalTopCutOptions ?? localLegalCuts;
  const legalFormats = syncedServerAdvise?.legalFormats ?? localLegalFormats;
  const makespan = syncedServerAdvise?.makespan ?? localMakespan;
  const recommendation = syncedServerAdvise?.recommendation ?? localRecommendation;
  const directElimByeWarning =
    syncedServerAdvise?.directElimByeWarning ?? localRecommendation.directElimByeWarning ?? null;

  const clampedStepIdx = Math.min(activeStepIdx, Math.max(0, activeSteps.steps.length - 1));
  const currentStep = activeSteps.steps[clampedStepIdx];

  const switchHostMode = (nextMode: 'custom' | 'wizard') => {
    setError(null);
    // Normalize answers cleanly on mode switch so no illegal field combination survives
    const norm = normalizeWizardAnswers(answers);
    setAnswers(norm.answers);
    setCustomPlayerInput(String(norm.answers.playerCount));
    setHostMode(nextMode);
    if (typeof window !== 'undefined') {
      const targetUrl = `/host?mode=${nextMode}`;
      if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
        window.history.replaceState(null, '', targetUrl);
      }
    }
  };

  const updateAnswers = (
    patch: Partial<WizardAnswers>,
    changedField?: keyof WizardAnswers,
  ) => {
    setError(null);
    const merged: WizardAnswers = { ...answers, ...patch };
    if (patch.playerCount !== undefined && patch.seatCap === undefined) {
      merged.seatCap = patch.playerCount;
    }

    // Canonical illegal-combo normalization shared identically by BOTH Custom and Wizard modes:
    // Round Robin only supports 3..16 players; raising N > 16 auto-routes to Swiss -> Top Cut!
    let customNormalizationNote: string | null = null;
    if (merged.entryStage === 'ROUND_ROBIN' && merged.playerCount > 16) {
      if (changedField === 'entryStage') {
        merged.playerCount = 6;
        merged.seatCap = 6;
        customNormalizationNote = copy.rrCapAdjustedTo6;
      } else {
        merged.entryStage = 'SWISS_TO_TOPCUT';
        customNormalizationNote = copy.rrCapSwitchedToSwissFmt(merged.playerCount);
      }
    }

    lastRawAdviseRef.current = { raw: merged, changedField };

    const norm = normalizeWizardAnswers(merged, changedField);
    setAnswers(norm.answers);

    if (customNormalizationNote) {
      setAutoSyncToast(customNormalizationNote);
    } else if (changedField === 'playerCount' && norm.autoSyncedNote) {
      setAutoSyncToast(formatAutoSyncedNoteLocalized(norm.answers, locale));
    } else if (changedField && changedField !== 'playerCount') {
      setAutoSyncToast(null);
    }

    if (norm.adjustments.length > 0 && !(changedField === 'playerCount' && norm.autoSyncedNote)) {
      setLastAdjustments(norm.adjustments.map((adj) => formatAdjustment(adj, locale)));
    } else {
      setLastAdjustments([]);
    }
  };

  const handleCityManualChange = (nextCity: string) => {
    setError(null);
    setCity(nextCity);
    setSelectedStoreId(null);
    setSelectedStoreName(null);
    const lower = nextCity.trim().toLowerCase();
    if (!lower) return;
    const matched = CITY_GEO_FALLBACKS.find((entry) =>
      entry.keywords.some((kw) => lower.includes(kw)),
    );
    if (matched) {
      setCountryCode(matched.countryCode);
      setTimezone(matched.timezone);
      setLat(matched.lat);
      setLng(matched.lng);
    }
  };

  const handleSelectCertifiedStore = (store: StoreListing) => {
    setError(null);
    setSelectedStoreId(store.storeId);
    setSelectedStoreName(store.name);
    setVenueAddress(`${store.name} · ${store.address}`);
    setCity(store.city);
    setCountryCode(store.countryCode || store.region);
    setTimezone(inferTimezoneFromStore(store.region, store.countryCode));
    setLat(store.lat);
    setLng(store.lng);
    setStoreQuery(store.name);
    setStoreDropdownOpen(false);
    if (store.stadiumCount > 0) {
      const clampedStadiums = Math.max(1, Math.min(32, store.stadiumCount));
      updateAnswers({ stadiumCount: clampedStadiums }, 'stadiumCount');
    }
    setAutoSyncToast(
      copy.storeAppliedFmt(store.name, store.city, store.stadiumCount, store.lat, store.lng),
    );
  };

  const applyOrganizerPreset = (preset: OrganizerPresetLocalized) => {
    setError(null);
    const next = createDefaultWizardAnswers({ ...answers, ...preset.patch });
    lastRawAdviseRef.current = { raw: next, changedField: undefined };
    setAnswers(next);
    setAutoSyncToast(copy.presetAppliedFmt(preset.label));
    setLastAdjustments([]);
    if (ALL_DEFAULT_EVENT_NAMES.has(name) || !name.trim()) {
      setName(preset.defaultName);
    }
  };

  const handleLaunchTournament = (useRecommended: boolean) => {
    if (creatingRef.current || creating) return;
    requireAuth(
      async () => {
        if (creatingRef.current) return;
        creatingRef.current = true;
        setCreating(true);
        setError(null);
        try {
          const baseAnswers = useRecommended ? recommendation.recommendedAnswers : answers;
          const finalAnswers = normalizeWizardAnswers(baseAnswers).answers;
          const isRoundRobin = finalAnswers.entryStage === 'ROUND_ROBIN';
          const finalTopCut = wizardAnswersToTopCutConfig(finalAnswers) ?? {
            format: 'SINGLE_ELIM' as const,
            upperCount: isRoundRobin ? 0 : Math.min(4, finalAnswers.playerCount),
            lowerCount: 0,
            grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE' as const,
            advantageType: 'POINT_PLUS_ONE' as const,
            includeThirdPlace: finalAnswers.includeThirdPlace,
          };
          const finalMakespan = estimateTournamentMakespan(finalAnswers);
          const isoStartsAt = localDateTimeToIso(startsAtLocal);
          const cleanCity = city.trim() || copy.defaultCity;
          const cleanName = name.trim() || `${cleanCity} ${copy.fallbackEventSuffix}`;

          const res = await api.createTournament({
            name: cleanName,
            city: cleanCity,
            countryCode: countryCode.trim() || 'HK',
            timezone: timezone.trim() || 'Asia/Hong_Kong',
            venueAddress: venueAddress.trim() || undefined,
            lat,
            lng,
            stadiumCount: finalAnswers.stadiumCount,
            playerCount: finalAnswers.playerCount,
            seatCap: finalAnswers.seatCap,
            swissRounds: isRoundRobin ? 0 : finalAnswers.swissRounds,
            topCutFormat: finalTopCut.format,
            topCutUpperCount: finalTopCut.upperCount,
            topCutLowerCount: finalTopCut.lowerCount,
            grandFinalsPolicy: finalTopCut.grandFinalsPolicy,
            advantageType: finalTopCut.advantageType,
            includeThirdPlace:
              finalTopCut.format === 'SINGLE_ELIM' ? finalAnswers.includeThirdPlace : undefined,
            deckVisibility: finalAnswers.deckVisibility,
            startMode: 'REGISTRATION_OPEN',
            visibility:
              finalAnswers.discoveryMode === 'PUBLIC_GLOBE'
                ? 'PUBLIC_GLOBE'
                : 'PRIVATE_INVITE_ONLY',
            checkInDeadline: copy.checkInDeadlineFmt(finalAnswers.checkInLeadMinutes),
            onSiteFeeNote: finalAnswers.onSiteFeeNote.trim() || null,
            startsAt: isoStartsAt,
            creationMode: hostMode === 'custom' ? 'CUSTOM' : 'WIZARD',
            registrationMode,
            clubId: clubId || null,
            eventTier: eventTier || null,
            storeId: selectedStoreId,
            entryStage: finalAnswers.entryStage,
            matchFormat: finalAnswers.matchFormat,
            wizardConfig: finalAnswers as unknown as Record<string, unknown>,
            makespanEstimate: finalMakespan as unknown as Record<string, unknown>,
          });

          const created = res.tournament;
          saveLastHostConfig({
            savedAt: new Date().toISOString(),
            name: cleanName,
            city: cleanCity,
            countryCode: countryCode.trim() || 'HK',
            timezone: timezone.trim() || 'Asia/Hong_Kong',
            entryStage: finalAnswers.entryStage,
            matchFormat: finalAnswers.matchFormat,
            playerCount: finalAnswers.playerCount,
            seatCap: finalAnswers.seatCap,
            swissRounds: isRoundRobin ? 0 : finalAnswers.swissRounds,
            stadiumCount: finalAnswers.stadiumCount,
            topCutFormat: finalTopCut.format,
            topCutUpperCount: finalTopCut.upperCount,
            topCutLowerCount: finalTopCut.lowerCount,
            grandFinalsPolicy: finalTopCut.grandFinalsPolicy,
            includeThirdPlace:
              finalTopCut.format === 'SINGLE_ELIM' ? finalAnswers.includeThirdPlace : undefined,
            deckVisibility: finalAnswers.deckVisibility,
            registrationMode,
          });
          const joinCode = created.joinCode ?? 'BX26-OPEN';
          const origin =
            typeof window !== 'undefined' ? window.location.origin : 'https://bxarena.com';

          setCreatedPoster({
            tournamentId: created.id,
            posterInput: {
              tournamentName: created.name,
              joinCode,
              joinUrl: `${origin}/join/${joinCode}`,
              city: created.city,
              venueAddress: created.venueAddress ?? venueAddress,
              startsAt: formatReadableStartTime(created.startsAt ?? isoStartsAt, locale),
              entryStageLabel: entryStageLabels[finalAnswers.entryStage].title,
              formatLabel: formatFormatDisplayWithSplit(finalAnswers, locale),
              stadiumCount: finalAnswers.stadiumCount,
              seatCap: finalAnswers.seatCap,
              durationLabel: copy.durationRangeFmt(finalMakespan.minMinutes, finalMakespan.maxMinutes),
              onSiteFeeNote: finalAnswers.onSiteFeeNote || null,
              checkInDeadline: copy.checkInShortFmt(finalAnswers.checkInLeadMinutes),
            },
          });
        } catch (err) {
          setError(formatFriendlyApiError(err, copy.createFailed));
        } finally {
          creatingRef.current = false;
          setCreating(false);
        }
      },
      {
        title: copy.authPromptTitle,
        subtitle: copy.authPromptSubtitle,
        returnTo: '/host',
      },
    );
  };

  const severityStyle =
    makespan.overtimeSeverity === 'RED'
      ? 'border-[#FF3B5C]/50 bg-[#FF3B5C]/14 text-[#FF8CA0]'
      : makespan.overtimeSeverity === 'AMBER'
        ? 'border-[#FFB020]/50 bg-[#FFB020]/14 text-[#FFB020]'
        : 'border-[#10B981]/45 bg-[#10B981]/12 text-[#10B981]';

  const makespanWarnings = useMemo(
    () => formatMakespanWarnings(answers, makespan, locale),
    [answers, makespan, locale],
  );

  const renderSplitStartSchematic = () => {
    const selectedOpt = legalFormats.legalFormats.find((f) => f.format === 'SPLIT_START_DE');
    const upper = selectedOpt?.upperCount ?? (answers.topCutSize === 16 ? 8 : answers.topCutSize === 4 ? 2 : 4);
    const lower = selectedOpt?.lowerCount ?? (answers.topCutSize === 12 ? 8 : upper);
    const total = upper + lower;
    const is8U8L = upper === 8 && lower === 8;
    const is4U4L = upper === 4 && lower === 4;
    const is4U8L = upper === 4 && lower === 8;

    return (
      <div className="rounded-2xl border border-[#00D4FF]/30 bg-[#070B12] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#00D4FF]">
            <GitBranch size={15} weight="bold" />
            <span>{copy.schematicTitle(total, upper, lower)}</span>
          </div>
          <span className="rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#10B981]">
            {is8U8L ? copy.schematicBadge8u8l : copy.schematicBadgeDefault}
          </span>
        </div>

        {/* Upper vs Lower Visual Split */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="rounded-xl border border-[#00D4FF]/35 bg-[#00D4FF]/8 p-3">
            <div className="flex items-center justify-between text-xs font-bold text-[#00D4FF]">
              <span className="inline-flex items-center gap-1.5">
                <Shield size={14} weight="fill" />
                <span>{copy.schematicUpperTitle}</span>
              </span>
              <span className="font-mono-num">{copy.schematicUpperSeeds(upper)}</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#CBD5E1]">
              {copy.schematicUpperDesc}
            </p>
          </div>

          <div className="rounded-xl border border-[#FF3B5C]/35 bg-[#FF3B5C]/8 p-3">
            <div className="flex items-center justify-between text-xs font-bold text-[#FF8CA0]">
              <span className="inline-flex items-center gap-1.5">
                <Skull size={14} weight="fill" />
                <span>{copy.schematicLowerTitle}</span>
              </span>
              <span className="font-mono-num">{copy.schematicLowerSeeds(upper + 1, total)}</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#CBD5E1]">
              {copy.schematicLowerDesc}
            </p>
          </div>
        </div>

        {/* Cross-Zone Drop Routing Flow */}
        <div className="rounded-xl border border-white/8 bg-[#0B101A] p-3 space-y-2">
          <div className="text-[11px] font-bold text-[#FFB020]">{copy.schematicRoutingTitle}</div>
          {is8U8L ? (
            <div className="space-y-1.5 text-[11px] text-[#CBD5E1]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-[#00D4FF]/15 px-2 py-0.5 font-mono-num font-bold text-[#00D4FF]">
                  {copy.schematicUqfLoser}
                </span>
                <ArrowDownRight size={13} className="text-[#FFB020]" />
                <span className="rounded bg-[#FFB020]/15 px-2 py-0.5 font-mono-num font-bold text-[#FFB020]">
                  LR2-1..4
                </span>
                <span className="text-[#8B97A8]">{copy.schematicUqfNote}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-[#00D4FF]/15 px-2 py-0.5 font-mono-num font-bold text-[#00D4FF]">
                  {copy.schematicUsCross}
                </span>
                <ArrowDownRight size={13} className="text-[#FFB020]" />
                <span className="rounded bg-[#FFB020]/15 px-2 py-0.5 font-mono-num font-bold text-[#FFB020]">
                  LR4-2 / LR4-1
                </span>
                <span className="text-[#10B981]">{copy.schematicUsCrossNote}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-[#00D4FF]/15 px-2 py-0.5 font-mono-num font-bold text-[#00D4FF]">
                  {copy.schematicUfLoser}
                </span>
                <ArrowDownRight size={13} className="text-[#FFB020]" />
                <span className="rounded bg-[#FFB020]/15 px-2 py-0.5 font-mono-num font-bold text-[#FFB020]">
                  {copy.schematicLfLabel}
                </span>
                <span className="text-[#8B97A8]">{copy.schematicLfNote}</span>
              </div>
            </div>
          ) : is4U4L ? (
            <div className="space-y-1.5 text-[11px] text-[#CBD5E1]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-[#00D4FF]/15 px-2 py-0.5 font-mono-num font-bold text-[#00D4FF]">
                  {copy.schematic4u4lUsLoser}
                </span>
                <ArrowDownRight size={13} className="text-[#FFB020]" />
                <span className="rounded bg-[#FFB020]/15 px-2 py-0.5 font-mono-num font-bold text-[#FFB020]">
                  LR2-1 / LR2-2
                </span>
                <span className="text-[#8B97A8]">{copy.schematic4u4lNote}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-[#00D4FF]/15 px-2 py-0.5 font-mono-num font-bold text-[#00D4FF]">
                  {copy.schematicUfLoser}
                </span>
                <ArrowDownRight size={13} className="text-[#FFB020]" />
                <span className="rounded bg-[#FFB020]/15 px-2 py-0.5 font-mono-num font-bold text-[#FFB020]">
                  {copy.schematicLfLabel}
                </span>
                <span className="text-[#8B97A8]">{copy.schematic4u4lLfNote}</span>
              </div>
            </div>
          ) : is4U8L ? (
            <div className="space-y-1.5 text-[11px] text-[#CBD5E1]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-[#00D4FF]/15 px-2 py-0.5 font-mono-num font-bold text-[#00D4FF]">
                  {copy.schematicUsCross}
                </span>
                <ArrowDownRight size={13} className="text-[#FFB020]" />
                <span className="rounded bg-[#FFB020]/15 px-2 py-0.5 font-mono-num font-bold text-[#FFB020]">
                  LR3-2 / LR3-1
                </span>
                <span className="text-[#8B97A8]">{copy.schematic4u8lNote}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="rounded bg-[#00D4FF]/15 px-2 py-0.5 font-mono-num font-bold text-[#00D4FF]">
                  {copy.schematicUfLoser}
                </span>
                <ArrowDownRight size={13} className="text-[#FFB020]" />
                <span className="rounded bg-[#FFB020]/15 px-2 py-0.5 font-mono-num font-bold text-[#FFB020]">
                  {copy.schematicLfLabel}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#CBD5E1]">
              <span className="rounded bg-[#00D4FF]/15 px-2 py-0.5 font-mono-num font-bold text-[#00D4FF]">
                {copy.schematic2u2lUfLoser}
              </span>
              <ArrowDownRight size={13} className="text-[#FFB020]" />
              <span className="rounded bg-[#FFB020]/15 px-2 py-0.5 font-mono-num font-bold text-[#FFB020]">
                {copy.schematicLfLabel}
              </span>
              <span className="text-[#8B97A8]">{copy.schematic2u2lNote}</span>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderVenueAndLogisticsFields = (prefix: 'custom' | 'wizard') => (
    <div className="space-y-4">
      {/* Visibility Selector */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {(
          [
            {
              val: 'PUBLIC_GLOBE',
              label: t('host.pubGlobeTitle'),
              desc: t('host.pubGlobeDesc'),
              icon: GlobeHemisphereEast,
            },
            {
              val: 'PRIVATE_QR_ONLY',
              label: t('host.privQrTitle'),
              desc: t('host.privQrDesc'),
              icon: LockKey,
            },
          ] as Array<{
            val: WizardDiscoveryMode;
            label: string;
            desc: string;
            icon: typeof GlobeHemisphereEast;
          }>
        ).map((d) => {
          const Icon = d.icon;
          const active = answers.discoveryMode === d.val;
          return (
            <button
              key={d.val}
              type="button"
              onClick={() => updateAnswers({ discoveryMode: d.val }, 'discoveryMode')}
              className={`rounded-2xl border p-3.5 text-left transition ${
                active
                  ? 'border-[#00D4FF] bg-[#00D4FF]/12'
                  : 'border-white/10 bg-[#05070B] hover:border-white/25'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#F4F7FA]">
                <Icon size={15} weight="bold" className={active ? 'text-[#00D4FF]' : 'text-[#8B97A8]'} />
                <span>{d.label}</span>
              </div>
              <div className="mt-1 text-[11px] leading-relaxed text-[#8B97A8]">{d.desc}</div>
            </button>
          );
        })}
      </div>

      {/* Event Name + Start DateTime (Real ISO datetime-local) */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor={`${prefix}-event-name`} className="block text-xs font-semibold text-[#F4F7FA]">
            {t('host.eventNameLabel')}
          </label>
          <input
            id={`${prefix}-event-name`}
            value={name}
            onChange={(e) => {
              setError(null);
              setName(e.target.value);
            }}
            placeholder={copy.defaultEventName}
            className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white focus:border-[#00D4FF] focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor={`${prefix}-starts-at`} className="block text-xs font-semibold text-[#F4F7FA]">
            {t('host.startTimeLabel')}
          </label>
          <div className="relative">
            <CalendarBlank
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#00D4FF]"
            />
            <input
              id={`${prefix}-starts-at`}
              data-testid="host-starts-at-input"
              type="datetime-local"
              value={startsAtLocal}
              onChange={(e) => {
                setError(null);
                setStartsAtLocal(e.target.value);
              }}
              className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] py-2.5 pl-9 pr-3 text-sm text-white focus:border-[#00D4FF] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Registration Mode Pills */}
      <div className="space-y-1.5">
        <div className="text-xs font-semibold text-[#F4F7FA]">{t('host.regModeLabel')}</div>
        <div className="grid grid-cols-2 gap-2.5">
          {(
            [
              {
                value: 'ADVANCE_SIGNUP' as const,
                label: copy.regModeAdvanceLabel,
                desc: copy.regModeAdvanceDesc,
              },
              {
                value: 'ONSITE_WALKIN' as const,
                label: copy.regModeWalkinLabel,
                desc: copy.regModeWalkinDesc,
              },
            ] as const
          ).map((rm) => {
            const active = registrationMode === rm.value;
            return (
              <button
                key={rm.value}
                type="button"
                onClick={() => {
                  setError(null);
                  setRegistrationMode(rm.value);
                }}
                className={`rounded-2xl border p-3 text-left transition ${
                  active
                    ? 'border-[#00D4FF] bg-[#00D4FF]/12'
                    : 'border-white/10 bg-[#05070B] hover:border-white/25'
                }`}
              >
                <div className="text-xs font-bold text-[#F4F7FA]">{rm.label}</div>
                <div className="mt-0.5 text-[11px] text-[#8B97A8]">{rm.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Certified Store Venue Picker */}
      <div className="space-y-2 rounded-2xl border border-[#00D4FF]/30 bg-[#05070B]/80 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor={`${prefix}-store-picker`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#00D4FF]"
          >
            <Storefront size={15} weight="bold" />
            <span>{copy.storePickerLabel}</span>
          </label>
          {selectedStoreName && (
            <button
              type="button"
              onClick={() => {
                setSelectedStoreId(null);
                setSelectedStoreName(null);
                setStoreQuery('');
              }}
              className="text-[11px] font-semibold text-[#A6B4C8] hover:text-[#F4F7FA]"
            >
              {copy.storePickerClear}
            </button>
          )}
        </div>

        <div className="relative">
          <MagnifyingGlass
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6E7E94]"
          />
          <input
            id={`${prefix}-store-picker`}
            data-testid="host-store-picker-input"
            type="text"
            value={storeQuery}
            onFocus={() => setStoreDropdownOpen(true)}
            onChange={(e) => {
              setStoreQuery(e.target.value);
              setStoreDropdownOpen(true);
            }}
            placeholder={copy.storePickerPlaceholder}
            className="w-full rounded-xl border border-white/14 bg-[#0B0F17] py-2.5 pl-9 pr-9 text-xs text-white placeholder-[#6E7E94] focus:border-[#00D4FF] focus:outline-none"
          />
          {storeDropdownOpen && (
            <button
              type="button"
              onClick={() => setStoreDropdownOpen(false)}
              aria-label={copy.storePickerCloseAria}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[#8B97A8] hover:text-white"
            >
              <X size={13} />
            </button>
          )}

          {storeDropdownOpen && (
            <div
              data-testid="host-store-picker-dropdown"
              className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-56 overflow-y-auto rounded-2xl border border-white/16 bg-[#0B0F17] p-1.5 shadow-2xl"
            >
              {storesLoading && storeOptions.length === 0 ? (
                <div className="px-3 py-3 text-center text-xs text-[#8B97A8]">
                  {copy.storePickerLoading}
                </div>
              ) : storeOptions.length === 0 ? (
                <div className="px-3 py-3 text-center text-xs text-[#8B97A8]">
                  {copy.storePickerEmpty}
                </div>
              ) : (
                storeOptions.map((store) => (
                  <button
                    key={store.storeId}
                    type="button"
                    onClick={() => handleSelectCertifiedStore(store)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition hover:bg-[#00D4FF]/14"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-bold text-[#F4F7FA]">{store.name}</div>
                      <div className="truncate text-[11px] text-[#8B97A8]">
                        {store.city} · {store.district} · {store.address}
                      </div>
                    </div>
                    <div className="shrink-0 text-right font-mono-num">
                      <div className="text-[11px] font-bold text-[#00D4FF]">
                        {store.stadiumCount > 0
                          ? `${store.stadiumCount} ${t('common.stadiumsUnit')}`
                          : store.region}
                      </div>
                      <div className="text-[10px] text-[#10B981]">
                        {store.verificationTier === 'VERIFIED_ARENA'
                          ? copy.storeTierArena
                          : copy.storeTierRetail}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-[#A6B4C8]">{copy.cityLabel}</label>
            <input
              value={city}
              onChange={(e) => handleCityManualChange(e.target.value)}
              placeholder="Hong Kong / Tokyo / Taipei"
              className="w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-[#A6B4C8]">
              {copy.venueAddressLabel}
            </label>
            <input
              value={venueAddress}
              onChange={(e) => {
                setError(null);
                setVenueAddress(e.target.value);
              }}
              className="w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8B97A8]">
          <span className="inline-flex items-center gap-1 font-mono-num">
            <MapPin size={12} className="text-[#FFB020]" />
            <span>
              {copy.coordsPrefix} {lat.toFixed(4)}, {lng.toFixed(4)} · {countryCode} · {timezone}
            </span>
          </span>
          {selectedStoreName && (
            <span className="rounded-full border border-[#10B981]/35 bg-[#10B981]/12 px-2 py-0.5 text-[10px] font-bold text-[#10B981]">
              {copy.lockedStorePrefix}
              {selectedStoreName}
            </span>
          )}
        </div>
      </div>

      {/* Optional Club Link, Community Tier & On-site Fee Note */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <label
            htmlFor={`${prefix}-club-select`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#F4F7FA]"
          >
            <Buildings size={13} className="text-[#00D4FF]" />
            <span>{copy.clubSelectLabel}</span>
          </label>
          <select
            id={`${prefix}-club-select`}
            value={clubId}
            onChange={(e) => {
              setError(null);
              setClubId(e.target.value);
            }}
            className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2.5 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
          >
            <option value="">{copy.clubSelectNone}</option>
            {clubs.map((c) => (
              <option key={c.clubId} value={c.clubId}>
                [{c.tag}] {c.name} ({c.city})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label
            htmlFor={`${prefix}-tier-select`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#F4F7FA]"
          >
            <Trophy size={13} className="text-[#FFB020]" />
            <span>{copy.tierSelectLabel}</span>
          </label>
          <select
            id={`${prefix}-tier-select`}
            value={eventTier}
            onChange={(e) => {
              setError(null);
              setEventTier((e.target.value as CommunityEventTier | '') || '');
            }}
            className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2.5 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
          >
            <option value="">{copy.tierSelectNone}</option>
            {COMMUNITY_TIERS.map((tier) => (
              <option key={tier} value={tier}>
                {tier} {copy.tierOptionSuffix}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor={`${prefix}-fee-note`} className="block text-xs font-semibold text-[#F4F7FA]">
            {copy.feeNoteLabel}
          </label>
          <input
            id={`${prefix}-fee-note`}
            value={answers.onSiteFeeNote}
            onChange={(e) => updateAnswers({ onSiteFeeNote: e.target.value }, 'onSiteFeeNote')}
            placeholder={copy.feeNotePlaceholder}
            className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2.5 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
          />
        </div>
      </div>
    </div>
  );

  const renderStepBody = (stepId: WizardStepId) => {
    switch (stepId) {
      case 'Q1':
        return (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F4F7FA]">{copy.q1Title}</h2>
            <p className="text-xs text-[#A6B4C8]">{copy.q1Desc}</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(Object.keys(entryStageLabels) as WizardEntryStage[]).map((stage) => {
                const info = entryStageLabels[stage];
                const active = answers.entryStage === stage;
                return (
                  <button
                    key={stage}
                    type="button"
                    data-testid={`wizard-stage-${stage}`}
                    onClick={() => {
                      if (stage === 'ROUND_ROBIN' && answers.playerCount > 16) {
                        updateAnswers(
                          { entryStage: stage, playerCount: 6, seatCap: 6 },
                          'entryStage',
                        );
                      } else {
                        updateAnswers({ entryStage: stage }, 'entryStage');
                      }
                    }}
                    className={`rounded-2xl border p-4 text-left transition ${
                      active
                        ? 'border-[#00D4FF] bg-[#00D4FF]/12'
                        : 'border-white/10 bg-[#05070B] hover:border-white/25'
                    }`}
                  >
                    <div className="text-sm font-bold text-[#F4F7FA]">{info.title}</div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#A6B4C8]">{info.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>
        );

      case 'Q2': {
        const isDirectElim = answers.entryStage === 'DIRECT_ELIM';
        const isRoundRobin = answers.entryStage === 'ROUND_ROBIN';
        const chips = isDirectElim
          ? [4, 8, 16, 32, 64, 128]
          : isRoundRobin
            ? [4, 6, 8, 12]
            : getPlayerCountChips(answers.entryStage);
        const minN = isDirectElim ? 4 : isRoundRobin ? 3 : 6;
        const maxN = isDirectElim ? 128 : 256;
        const parsedInput = Number(customPlayerInput);
        const inputOutOfRange =
          customPlayerInput.trim() === '' ||
          !Number.isInteger(parsedInput) ||
          parsedInput < minN ||
          parsedInput > maxN;
        const rrSummary = isRoundRobin
          ? (recommendation.roundRobinSummary ?? computeRoundRobinSummary(answers.playerCount))
          : null;

        return (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F4F7FA]">{copy.q2Title}</h2>
            <p className="text-xs text-[#A6B4C8]">
              {isDirectElim
                ? copy.q2DescDirect
                : isRoundRobin
                  ? copy.q2DescRr
                  : copy.q2DescSwiss}
            </p>
            <div className="flex flex-wrap gap-2">
              {chips.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => updateAnswers({ playerCount: n, seatCap: n }, 'playerCount')}
                  className={`rounded-full border px-4 py-2 font-mono-num text-sm font-bold transition ${
                    answers.playerCount === n
                      ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                      : 'border-white/12 bg-[#05070B] text-[#F4F7FA] hover:border-[#00D4FF]/50'
                  }`}
                >
                  {n} {t('common.playersUnit')}
                </button>
              ))}
            </div>

            <div className="max-w-xs space-y-1.5 pt-2">
              <label
                htmlFor="wizard-custom-player-count"
                className="block text-xs font-semibold text-[#A6B4C8]"
              >
                {copy.q2CustomCountLabel(minN, maxN)}
              </label>
              <input
                id="wizard-custom-player-count"
                type="number"
                min={minN}
                max={maxN}
                value={customPlayerInput}
                onChange={(e) => {
                  const raw = e.target.value;
                  setError(null);
                  setCustomPlayerInput(raw);
                  const parsed = Number(raw);
                  if (Number.isInteger(parsed) && parsed >= minN && parsed <= maxN) {
                    updateAnswers({ playerCount: parsed, seatCap: parsed }, 'playerCount');
                  }
                }}
                onBlur={() => {
                  const parsed = Number(customPlayerInput);
                  const clamped = Number.isFinite(parsed) && customPlayerInput.trim() !== ''
                    ? Math.max(minN, Math.min(maxN, Math.round(parsed)))
                    : answers.playerCount;
                  setCustomPlayerInput(String(clamped));
                  if (clamped !== answers.playerCount) {
                    updateAnswers({ playerCount: clamped, seatCap: clamped }, 'playerCount');
                  }
                }}
                className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-4 py-2.5 text-base font-bold text-white focus:border-[#00D4FF] focus:outline-none"
              />
              {inputOutOfRange && (
                <p className="text-[11px] text-[#FFB020]">{copy.q2CountRangeHint(minN, maxN)}</p>
              )}
            </div>

            {/* Direct Elim Non-Power-of-2 Guardrail Warning Card with 1-click reroutes */}
            {isDirectElim && directElimByeWarning && (
              <div className="rounded-2xl border border-[#FFB020]/50 bg-[#FFB020]/10 p-4 space-y-3">
                <div className="flex items-start gap-2">
                  <Warning size={18} weight="fill" className="mt-0.5 shrink-0 text-[#FFB020]" />
                  <div>
                    <div className="text-sm font-bold text-[#FFB020]">{copy.q2ByeWarnTitle}</div>
                    <p className="mt-1 text-xs leading-relaxed text-[#FDE68A]">
                      {copy.q2ByeWarnMsg(directElimByeWarning)}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl border border-[#FFB020]/30 bg-[#05070B]/80 px-2.5 py-2">
                    <div className="text-[10px] text-[#A6B4C8]">{copy.q2ByeBracketSize}</div>
                    <div className="font-mono-num mt-0.5 text-sm font-bold text-[#F4F7FA]">
                      {directElimByeWarning.bracketSize} {copy.q2ByeSlotsUnit}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#FFB020]/30 bg-[#05070B]/80 px-2.5 py-2">
                    <div className="text-[10px] text-[#A6B4C8]">{copy.q2ByeR1Byes}</div>
                    <div className="font-mono-num mt-0.5 text-sm font-bold text-[#FFB020]">
                      {directElimByeWarning.r1Byes} {t('common.playersUnit')}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#FFB020]/30 bg-[#05070B]/80 px-2.5 py-2">
                    <div className="text-[10px] text-[#A6B4C8]">{copy.q2ByeR1Real}</div>
                    <div className="font-mono-num mt-0.5 text-sm font-bold text-[#00D4FF]">
                      {directElimByeWarning.r1RealMatches} {t('common.matchesUnit')}
                    </div>
                  </div>
                </div>

                {directElimByeWarning.rerouteOptions.length > 0 && (
                  <div className="space-y-2 border-t border-[#FFB020]/25 pt-2.5">
                    <div className="text-[11px] font-bold text-[#F4F7FA]">
                      {copy.q2ByeRerouteHeading}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {directElimByeWarning.rerouteOptions.map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => updateAnswers(opt.patch, 'entryStage')}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#FFB020] px-3.5 py-1.5 text-xs font-bold text-[#05070B] transition hover:bg-[#FFC24D]"
                        >
                          <span>{formatRerouteOptionLabel(opt, locale)}</span>
                          <ArrowRight size={13} weight="bold" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Live Round-Robin Summary from /api/wizard/advise */}
            {isRoundRobin && rrSummary && (
              <div className="rounded-2xl border border-[#00D4FF]/35 bg-[#00D4FF]/10 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#00D4FF]">
                    {copy.q2RrPreviewHeader(rrSummary.playerCount)}
                  </span>
                  {rrSummary.hasRotatingBye && (
                    <span className="rounded-full border border-[#FFB020]/45 bg-[#FFB020]/15 px-2.5 py-0.5 text-[10px] font-bold text-[#FFB020]">
                      {copy.q2RrOddByeBadge}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 text-center">
                  <div className="rounded-xl border border-white/10 bg-[#05070B]/85 p-2.5">
                    <div className="text-[10px] text-[#8B97A8]">{copy.q2RrTotalRounds}</div>
                    <div className="font-mono-num mt-0.5 text-base font-extrabold text-[#F4F7FA]">
                      {rrSummary.rounds} {t('common.roundsUnit')}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#05070B]/85 p-2.5">
                    <div className="text-[10px] text-[#8B97A8]">{copy.q2RrMatchesPerRound}</div>
                    <div className="font-mono-num mt-0.5 text-base font-extrabold text-[#00D4FF]">
                      {rrSummary.matchesPerRound} {t('common.matchesUnit')}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#05070B]/85 p-2.5">
                    <div className="text-[10px] text-[#8B97A8]">{copy.q2RrTotalMatches}</div>
                    <div className="font-mono-num mt-0.5 text-base font-extrabold text-[#10B981]">
                      {rrSummary.totalMatches} {t('common.matchesUnit')}
                    </div>
                  </div>
                  <div className="rounded-xl border border-white/10 bg-[#05070B]/85 p-2.5">
                    <div className="text-[10px] text-[#8B97A8]">{copy.q2RrEstCmax}</div>
                    <div className="font-mono-num mt-0.5 text-sm font-extrabold text-[#FFB020]">
                      {makespan.minMinutes}–{makespan.maxMinutes} {t('common.minsUnit')}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Round Robin > 12 players warning */}
            {isRoundRobin && answers.playerCount > 12 && (
              <div className="rounded-2xl border border-[#FFB020]/45 bg-[#FFB020]/10 p-3.5 text-xs text-[#FDE68A]">
                {copy.q2RrOver12Warn(
                  answers.playerCount,
                  Math.floor((answers.playerCount * (answers.playerCount - 1)) / 2),
                )}
              </div>
            )}
          </div>
        );
      }

      case 'Q3': {
        const standardCuts = legalCuts.legalCutSizes.filter((k) => k !== 12);
        const hasAdvancedTop12 =
          (legalCuts.advancedCutSizes?.includes(12) ?? false) || answers.playerCount > 12;

        return (
          <div className="space-y-5">
            <div>
              <h2 className="font-display text-xl font-bold text-[#F4F7FA]">{copy.q3Title}</h2>
              <p className="mt-1 text-xs text-[#A6B4C8]">{copy.q3Desc(answers.playerCount)}</p>
            </div>

            {activeSteps.controls.showRoundRobinPlayoffToggle && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#F4F7FA]">{copy.q3RrFinishLabel}</div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {[
                    { cut: 0, title: copy.q3RrPureTitle, desc: copy.q3RrPureDesc },
                    { cut: 4, title: copy.q3RrTop4Title, desc: copy.q3RrTop4Desc },
                  ].map((opt) => (
                    <button
                      key={opt.cut}
                      type="button"
                      onClick={() => updateAnswers({ topCutSize: opt.cut }, 'topCutSize')}
                      className={`rounded-2xl border p-3.5 text-left transition ${
                        answers.topCutSize === opt.cut
                          ? 'border-[#00D4FF] bg-[#00D4FF]/12'
                          : 'border-white/10 bg-[#05070B] hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs font-bold text-[#F4F7FA]">{opt.title}</div>
                      <div className="mt-1 text-[11px] text-[#8B97A8]">{opt.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeSteps.controls.showTopCutSize && (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-[#F4F7FA]">{copy.q3StandardCutsLabel}</div>
                <div className="flex flex-wrap gap-2">
                  {standardCuts.map((k) => {
                    const isFlagship = legalCuts.flagshipCutSize === k;
                    const active = answers.topCutSize === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() =>
                          updateAnswers(
                            { topCutSize: k, includeAdvancedCuts: false },
                            'topCutSize',
                          )
                        }
                        className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-bold transition ${
                          active
                            ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                            : isFlagship
                              ? 'border-[#FFB020]/55 bg-[#FFB020]/12 text-[#FFB020] hover:border-[#FFB020]'
                              : 'border-white/12 bg-[#05070B] text-[#F4F7FA] hover:border-[#00D4FF]/50'
                        }`}
                      >
                        <span className="font-mono-num">
                          {k === 0 ? copy.q3NoTopCut : copy.q3TopCutChip(k)}
                        </span>
                        {isFlagship && (
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                              active
                                ? 'bg-[#05070B]/20 text-[#05070B]'
                                : 'bg-[#FFB020]/20 text-[#FFB020]'
                            }`}
                          >
                            {copy.q3FlagshipBadge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Collapsed Advanced Disclosure for Top 12 (4U+8L) */}
                {hasAdvancedTop12 && (
                  <details
                    open={answers.topCutSize === 12}
                    className="rounded-2xl border border-white/10 bg-[#05070B]/80 px-4 py-2.5"
                  >
                    <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-semibold text-[#A6B4C8] hover:text-white">
                      <span>{copy.q3AdvancedTop12Summary}</span>
                      <CaretDown size={14} weight="bold" />
                    </summary>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-3">
                      <p className="text-[11px] text-[#8B97A8]">{copy.q3AdvancedTop12Desc}</p>
                      <button
                        type="button"
                        onClick={() =>
                          updateAnswers(
                            {
                              includeAdvancedCuts: true,
                              topCutSize: 12,
                              topCutFormat: 'SPLIT_START_DE',
                            },
                            'topCutSize',
                          )
                        }
                        className={`rounded-full border px-4 py-1.5 text-xs font-bold transition ${
                          answers.topCutSize === 12
                            ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                            : 'border-white/14 bg-[#111722] text-[#F4F7FA] hover:border-[#00D4FF]/50'
                        }`}
                      >
                        {copy.q3AdvancedTop12Btn}
                      </button>
                    </div>
                  </details>
                )}
              </div>
            )}

            {activeSteps.controls.showTopCutFormat && (
              <div className="space-y-2.5">
                <div className="text-xs font-semibold text-[#F4F7FA]">{copy.q3FormatArchLabel}</div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {legalFormats.legalFormats.map((opt) => {
                    const active = answers.topCutFormat === opt.format;
                    return (
                      <button
                        key={opt.format}
                        type="button"
                        onClick={() => updateAnswers({ topCutFormat: opt.format }, 'topCutFormat')}
                        className={`rounded-2xl border p-3.5 text-left transition ${
                          active
                            ? 'border-[#00D4FF] bg-[#00D4FF]/12'
                            : 'border-white/10 bg-[#05070B] hover:border-white/25'
                        }`}
                      >
                        <div className="text-xs font-bold text-[#F4F7FA]">
                          {formatLabels[opt.format]}
                        </div>
                        <div className="mt-1 font-mono-num text-[11px] text-[#8B97A8]">
                          {opt.lowerCount > 0
                            ? copy.q3FormatUpperLowerFmt(opt.upperCount, opt.lowerCount)
                            : copy.q3FormatTotalFmt(opt.upperCount)}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Split-Start DE Visual Schematic */}
            {answers.topCutFormat === 'SPLIT_START_DE' && renderSplitStartSchematic()}

            {/* Single Elim Third-Place Playoff Toggle */}
            {answers.topCutFormat === 'SINGLE_ELIM' && answers.topCutSize >= 4 && (
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#D97706]/40 bg-[#D97706]/10 p-4">
                <input
                  type="checkbox"
                  checked={answers.includeThirdPlace}
                  onChange={(e) =>
                    updateAnswers({ includeThirdPlace: e.target.checked }, 'includeThirdPlace')
                  }
                  className="mt-0.5 accent-[#FFB020]"
                />
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#F59E0B]">
                    <Medal size={15} weight="fill" />
                    <span>{copy.q3ThirdPlaceTitle}</span>
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#CBD5E1]">
                    {copy.q3ThirdPlaceDesc}
                  </p>
                </div>
              </label>
            )}

            {activeSteps.controls.showGrandFinalsPolicy && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#F4F7FA]">{copy.q3GfPolicyLabel}</div>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { value: 'BRACKET_RESET', label: grandFinalsLabels.BRACKET_RESET },
                      { value: 'SINGLE_SET_ADVANTAGE', label: grandFinalsLabels.SINGLE_SET_ADVANTAGE },
                    ] as Array<{ value: GrandFinalsPolicy; label: string }>
                  ).map((p) => (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() =>
                        updateAnswers({ grandFinalsPolicy: p.value }, 'grandFinalsPolicy')
                      }
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                        answers.grandFinalsPolicy === p.value
                          ? 'border-[#FFB020] bg-[#FFB020]/16 text-[#FFB020]'
                          : 'border-white/12 bg-[#05070B] text-[#A6B4C8]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeSteps.controls.showSeedingMode && (
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#F4F7FA]">{copy.q3SeedingLabel}</div>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { value: 'RANDOM', label: seedingLabels.RANDOM },
                      { value: 'GLICKO2', label: seedingLabels.GLICKO2 },
                    ] as Array<{ value: WizardSeedingMode; label: string }>
                  ).map((s) => (
                    <button
                      key={s.value}
                      type="button"
                      onClick={() => updateAnswers({ seedingMode: s.value }, 'seedingMode')}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                        answers.seedingMode === s.value
                          ? 'border-[#00D4FF] bg-[#00D4FF]/14 text-[#00D4FF]'
                          : 'border-white/12 bg-[#05070B] text-[#A6B4C8]'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      }

      case 'Q4':
        return (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F4F7FA]">
              {activeSteps.controls.q4Mode === 'TIMED_WINDOW'
                ? copy.q4TitleTimed
                : copy.q4TitleSwiss}
            </h2>

            {activeSteps.controls.q4Mode === 'TIMED_WINDOW' ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#F4F7FA]">
                    {copy.q4TimedMinsLabel}
                  </label>
                  <input
                    type="number"
                    min={30}
                    max={240}
                    value={answers.timedMinutes}
                    onChange={(e) =>
                      updateAnswers(
                        { timedMinutes: Math.max(30, Math.min(240, Number(e.target.value) || 60)) },
                        'timedMinutes',
                      )
                    }
                    className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#F4F7FA]">
                    {copy.q4MinMatchesLabel}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={answers.minMatchesToQualify}
                    onChange={(e) =>
                      updateAnswers(
                        { minMatchesToQualify: Math.max(1, Math.min(12, Number(e.target.value) || 4)) },
                        'minMatchesToQualify',
                      )
                    }
                    className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white"
                  />
                </div>
              </div>
            ) : (
              <>
                <p className="text-xs text-[#A6B4C8]">
                  {copy.q4SwissDesc(answers.playerCount, answers.topCutSize)}
                </p>
                <div className="flex flex-wrap gap-2">
                  {[3, 4, 5, 6, 7].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => updateAnswers({ swissRounds: r }, 'swissRounds')}
                      className={`rounded-full border px-5 py-2 font-mono-num text-sm font-bold transition ${
                        answers.swissRounds === r
                          ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                          : 'border-white/12 bg-[#05070B] text-[#F4F7FA] hover:border-[#00D4FF]/50'
                      }`}
                    >
                      {r} {t('common.roundsUnit')}
                    </button>
                  ))}
                </div>
                {recommendation.manualAdvisorReport &&
                  recommendation.manualAdvisorReport.cutAnalysis.oneLossOrBetterCutMax > 0 && (
                    <div className="space-y-1.5 rounded-2xl border border-[#FFB020]/45 bg-[#FFB020]/10 p-4 text-xs text-[#FFB020]">
                      <div className="flex items-center gap-1.5 font-bold">
                        <Warning size={16} weight="fill" />
                        <span>{copy.q4TieRiskTitle}</span>
                      </div>
                      <p className="leading-relaxed text-[#FDE68A]">
                        {copy.q4TieRiskDesc(
                          answers.playerCount,
                          answers.swissRounds,
                          answers.topCutSize,
                          recommendation.manualAdvisorReport.cutAnalysis.oneLossOrBetterCutMin,
                          recommendation.manualAdvisorReport.cutAnalysis.oneLossOrBetterCutMax,
                        )}
                      </p>
                    </div>
                  )}
              </>
            )}
          </div>
        );

      case 'Q5':
        return (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F4F7FA]">{copy.q5Title}</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {matchFormatOptions.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updateAnswers({ matchFormat: opt.value }, 'matchFormat')}
                  className={`rounded-2xl border p-4 text-left transition ${
                    answers.matchFormat === opt.value
                      ? 'border-[#00D4FF] bg-[#00D4FF]/12'
                      : 'border-white/10 bg-[#05070B] hover:border-white/25'
                  }`}
                >
                  <div className="text-sm font-bold text-[#F4F7FA]">{opt.label}</div>
                  <div className="mt-1 text-xs text-[#8B97A8]">{opt.desc}</div>
                </button>
              ))}
            </div>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-white/10 bg-[#05070B] p-3.5 text-xs text-[#F4F7FA]">
              <input
                type="checkbox"
                checked={answers.use2026Banlist}
                onChange={(e) =>
                  updateAnswers({ use2026Banlist: e.target.checked }, 'use2026Banlist')
                }
                className="accent-[#00D4FF]"
              />
              <span>{copy.q5BanlistText}</span>
            </label>
          </div>
        );

      case 'Q6':
        return (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F4F7FA]">{copy.q6Title}</h2>
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-[#F4F7FA]">{copy.q6VisibilityLabel}</div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {(
                  [
                    { val: 'CLOSED_SWISS_OPEN_TOPCUT', label: copy.q6VisClosedOpen },
                    { val: 'OPEN_ALL_PHASES', label: copy.q6VisOpenAll },
                    { val: 'CLOSED_ALL_PHASES', label: copy.q6VisJudgeOnly },
                  ] as Array<{ val: DeckVisibilityPolicy; label: string }>
                ).map((p) => (
                  <button
                    key={p.val}
                    type="button"
                    onClick={() => updateAnswers({ deckVisibility: p.val }, 'deckVisibility')}
                    className={`rounded-2xl border p-3.5 text-xs font-bold transition ${
                      answers.deckVisibility === p.val
                        ? 'border-[#00D4FF] bg-[#00D4FF]/12 text-[#00D4FF]'
                        : 'border-white/10 bg-[#05070B] text-[#A6B4C8]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {activeSteps.controls.showPhase2Resubmit && (
              <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-white/10 bg-[#05070B] p-3.5 text-xs text-[#F4F7FA]">
                <input
                  type="checkbox"
                  checked={answers.allowPhase2Resubmit}
                  onChange={(e) =>
                    updateAnswers(
                      { allowPhase2Resubmit: e.target.checked },
                      'allowPhase2Resubmit',
                    )
                  }
                  className="accent-[#00D4FF]"
                />
                <span>{copy.q6Phase2Resubmit}</span>
              </label>
            )}
          </div>
        );

      case 'Q7':
        return (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F4F7FA]">{copy.q7Title}</h2>
            <p className="text-xs text-[#A6B4C8]">{copy.q7Desc}</p>
            <div className="flex flex-wrap gap-2">
              {[2, 3, 4, 6, 8, 12].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => updateAnswers({ stadiumCount: s }, 'stadiumCount')}
                  className={`rounded-full border px-5 py-2 font-mono-num text-sm font-bold transition ${
                    answers.stadiumCount === s
                      ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                      : 'border-white/12 bg-[#05070B] text-[#F4F7FA] hover:border-[#00D4FF]/50'
                  }`}
                >
                  {copy.q7StadiumChip(s)}
                </button>
              ))}
            </div>

            <div className="max-w-xs space-y-1.5 pt-2">
              <label className="block text-xs font-semibold text-[#A6B4C8]">
                {copy.q7VenueCapLabel}
              </label>
              <input
                type="number"
                min={60}
                max={720}
                placeholder={copy.q7VenueCapPlaceholder}
                value={answers.venueTimeCapMinutes ?? ''}
                onChange={(e) =>
                  updateAnswers(
                    {
                      venueTimeCapMinutes: e.target.value ? Number(e.target.value) : null,
                    },
                    'venueTimeCapMinutes',
                  )
                }
                className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-sm text-white"
              />
            </div>

            {makespan.mitigations.length > 0 && (
              <div className="space-y-2 rounded-2xl border border-[#FFB020]/40 bg-[#FFB020]/10 p-4">
                <div className="text-xs font-bold text-[#FFB020]">{copy.q7MitigationTitle}</div>
                {makespan.mitigations.map((m) => {
                  const localized = formatMitigation(m, locale);
                  return (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#05070B]/80 p-3 text-xs"
                    >
                      <div>
                        <div className="font-bold text-[#F4F7FA]">{localized.title}</div>
                        <div className="text-[11px] text-[#A6B4C8]">
                          {copy.q7MitigationSavedFmt(
                            m.estimatedMinSaved,
                            m.estimatedMaxSaved,
                            localized.desc,
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateAnswers(m.patch)}
                        className="rounded-full bg-[#FFB020] px-3.5 py-1.5 text-xs font-bold text-[#05070B] hover:bg-[#FFC24D]"
                      >
                        {copy.q7MitigationApplyBtn}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );

      case 'Q8':
        return (
          <div className="space-y-4">
            <h2 className="font-display text-xl font-bold text-[#F4F7FA]">{copy.q8Title}</h2>
            {renderVenueAndLogisticsFields('wizard')}
          </div>
        );
    }
  };

  const renderCustomSingleScreen = () => {
    const isRoundRobin = answers.entryStage === 'ROUND_ROBIN';
    const isDirectElim = answers.entryStage === 'DIRECT_ELIM';
    const isTimedRanked = answers.entryStage === 'TIMED_RANKED_TO_TOPCUT';
    const isSwiss = answers.entryStage === 'SWISS_TO_TOPCUT';
    const standardCuts = legalCuts.legalCutSizes.filter((k) => k !== 12);
    const hasAdvancedTop12 =
      !isRoundRobin &&
      !isDirectElim &&
      ((legalCuts.advancedCutSizes?.includes(12) ?? false) || answers.playerCount > 12);
    const customPlayerChips = isRoundRobin
      ? [4, 6, 8, 12, 16, 20]
      : isDirectElim
        ? [4, 8, 16, 32, 64]
        : [8, 16, 20, 32, 35, 64];
    const parsedCustom = Number(customPlayerInput);
    const customCountOutOfRange =
      customPlayerInput.trim() === '' ||
      !Number.isInteger(parsedCustom) ||
      parsedCustom < 3 ||
      parsedCustom > 256;

    return (
      <div data-testid="host-custom-form" className="bezel-card rounded-3xl p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-4">
          <div>
            <h2 className="font-display text-xl font-extrabold text-[#F4F7FA]">
              {t('host.customCardTitle')}
            </h2>
            <p className="mt-0.5 text-xs text-[#A6B4C8]">{t('host.customCardSub')}</p>
          </div>
          <span className="rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-3 py-1 text-[11px] font-bold text-[#00D4FF]">
            {t('host.sharedStateBadge')}
          </span>
        </div>

        {/* Section 1: Entry Stage Format Pills */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-[#F4F7FA]">{t('host.sec1Title')}</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(
              [
                { stage: 'SWISS_TO_TOPCUT' as const, short: t('host.stageSwissShort') },
                { stage: 'TIMED_RANKED_TO_TOPCUT' as const, short: t('host.stageTimedShort') },
                { stage: 'ROUND_ROBIN' as const, short: t('host.stageRRShort') },
                { stage: 'DIRECT_ELIM' as const, short: t('host.stageDirectShort') },
              ] as const
            ).map((opt) => {
              const active = answers.entryStage === opt.stage;
              return (
                <button
                  key={opt.stage}
                  type="button"
                  data-testid={`custom-stage-${opt.stage}`}
                  onClick={() => updateAnswers({ entryStage: opt.stage }, 'entryStage')}
                  className={`rounded-2xl border px-3 py-2.5 text-xs font-bold transition ${
                    active
                      ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                      : 'border-white/12 bg-[#05070B] text-[#F4F7FA] hover:border-[#00D4FF]/55'
                  }`}
                >
                  {opt.short}
                </button>
              );
            })}
          </div>
        </div>

        {/* Section 2: Player Count + Prelim Rounds / Timed Window + Stadiums */}
        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-white/8 bg-[#05070B]/70 p-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label htmlFor="custom-player-count" className="block text-xs font-bold text-[#F4F7FA]">
              {t('host.sec2Title')}
            </label>
            <div className="flex flex-wrap gap-1.5">
              {customPlayerChips.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => updateAnswers({ playerCount: n, seatCap: n }, 'playerCount')}
                  className={`rounded-full border px-3 py-1 font-mono-num text-xs font-bold transition ${
                    answers.playerCount === n
                      ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                      : 'border-white/12 bg-[#0B0F17] text-[#F4F7FA] hover:border-[#00D4FF]/50'
                  }`}
                >
                  {n}
                  {t('common.playersUnit')}
                </button>
              ))}
            </div>
            <input
              id="custom-player-count"
              data-testid="custom-player-count-input"
              type="number"
              min={3}
              max={256}
              value={customPlayerInput}
              onChange={(e) => {
                const raw = e.target.value;
                setError(null);
                setCustomPlayerInput(raw);
                const parsed = Number(raw);
                if (Number.isInteger(parsed) && parsed >= 3 && parsed <= 256) {
                  updateAnswers({ playerCount: parsed, seatCap: parsed }, 'playerCount');
                }
              }}
              onBlur={() => {
                const parsed = Number(customPlayerInput);
                const clamped =
                  Number.isFinite(parsed) && customPlayerInput.trim() !== ''
                    ? Math.max(3, Math.min(256, Math.round(parsed)))
                    : answers.playerCount;
                setCustomPlayerInput(String(clamped));
                if (clamped !== answers.playerCount) {
                  updateAnswers({ playerCount: clamped, seatCap: clamped }, 'playerCount');
                }
              }}
              className="font-mono-num w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3.5 py-2 text-sm font-bold text-white focus:border-[#00D4FF] focus:outline-none"
            />
            {customCountOutOfRange && (
              <p className="text-[11px] text-[#FFB020]">{copy.q2CountRangeHint(3, 256)}</p>
            )}
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold text-[#F4F7FA]">{t('host.sec3Title')}</div>
            <div className="flex flex-wrap gap-1.5">
              {[2, 3, 4, 6, 8, 12].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => updateAnswers({ stadiumCount: s }, 'stadiumCount')}
                  className={`rounded-full border px-3 py-1 font-mono-num text-xs font-bold transition ${
                    answers.stadiumCount === s
                      ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                      : 'border-white/12 bg-[#0B0F17] text-[#F4F7FA] hover:border-[#00D4FF]/50'
                  }`}
                >
                  {s}
                  {t('common.stadiumsUnit')}
                </button>
              ))}
            </div>

            {isSwiss && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <span className="text-[11px] font-semibold text-[#8B97A8]">
                  {t('host.swissRoundsLabel')}
                </span>
                {[3, 4, 5, 6, 7].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => updateAnswers({ swissRounds: r }, 'swissRounds')}
                    className={`rounded-full border px-2.5 py-1 font-mono-num text-xs font-bold transition ${
                      answers.swissRounds === r
                        ? 'border-[#FFB020] bg-[#FFB020] text-[#05070B]'
                        : 'border-white/12 bg-[#0B0F17] text-[#A6B4C8]'
                    }`}
                  >
                    {r}R
                  </button>
                ))}
              </div>
            )}

            {isTimedRanked && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <label className="block text-[10px] text-[#8B97A8]">
                    {t('host.timedMinLabel')}
                  </label>
                  <input
                    type="number"
                    min={30}
                    max={240}
                    value={answers.timedMinutes}
                    onChange={(e) =>
                      updateAnswers(
                        { timedMinutes: Math.max(30, Math.min(240, Number(e.target.value) || 60)) },
                        'timedMinutes',
                      )
                    }
                    className="font-mono-num mt-0.5 w-full rounded-lg border border-white/14 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-[#8B97A8]">
                    {t('host.minMatchesLabel')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={answers.minMatchesToQualify}
                    onChange={(e) =>
                      updateAnswers(
                        { minMatchesToQualify: Math.max(1, Math.min(12, Number(e.target.value) || 4)) },
                        'minMatchesToQualify',
                      )
                    }
                    className="font-mono-num mt-0.5 w-full rounded-lg border border-white/14 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
              </div>
            )}

            {isRoundRobin && (
              <div className="rounded-xl border border-[#00D4FF]/30 bg-[#00D4FF]/10 px-3 py-1.5 text-[11px] font-semibold text-[#00D4FF]">
                {copy.customRrSummaryFmt(
                  Math.floor((answers.playerCount * (answers.playerCount - 1)) / 2),
                  answers.playerCount % 2 === 1,
                )}
              </div>
            )}
          </div>
        </div>

        {/* Section 3: Target Score / Match Format & Deck Policy */}
        <div className="space-y-3">
          <div className="text-xs font-bold text-[#F4F7FA]">{t('host.sec4Title')}</div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {matchFormatOptions.map((opt) => {
              const active = answers.matchFormat === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => updateAnswers({ matchFormat: opt.value }, 'matchFormat')}
                  className={`rounded-2xl border p-2.5 text-left transition ${
                    active
                      ? 'border-[#00D4FF] bg-[#00D4FF]/14'
                      : 'border-white/10 bg-[#05070B] hover:border-white/25'
                  }`}
                >
                  <div className="text-xs font-bold text-[#F4F7FA]">
                    {matchFormatShort[opt.value]}
                  </div>
                  <div className="mt-0.5 text-[10px] text-[#8B97A8]">{opt.desc}</div>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/8 bg-[#05070B]/70 px-3.5 py-2.5 text-xs">
            <label className="flex cursor-pointer items-center gap-2 text-[#F4F7FA]">
              <input
                type="checkbox"
                checked={answers.use2026Banlist}
                onChange={(e) =>
                  updateAnswers({ use2026Banlist: e.target.checked }, 'use2026Banlist')
                }
                className="accent-[#00D4FF]"
              />
              <span>{t('host.banlistLabel')}</span>
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { val: 'CLOSED_SWISS_OPEN_TOPCUT' as const, label: t('host.visClosedOpen') },
                  { val: 'OPEN_ALL_PHASES' as const, label: t('host.visOpenAll') },
                  { val: 'CLOSED_ALL_PHASES' as const, label: t('host.visJudgeOnly') },
                ] as const
              ).map((p) => (
                <button
                  key={p.val}
                  type="button"
                  onClick={() => updateAnswers({ deckVisibility: p.val }, 'deckVisibility')}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                    answers.deckVisibility === p.val
                      ? 'border-[#00D4FF] bg-[#00D4FF]/14 text-[#00D4FF]'
                      : 'border-white/12 bg-[#0B0F17] text-[#A6B4C8]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Section 4: Top Cut & Resurrection Shield */}
        <div className="space-y-3 rounded-2xl border border-white/8 bg-[#05070B]/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold text-[#F4F7FA]">{t('host.sec5Title')}</div>
            <span className="font-mono-num text-[11px] font-bold text-[#FFB020]">
              {formatFormatDisplayWithSplit(answers, locale)}
            </span>
          </div>

          {!isDirectElim && (
            <div className="flex flex-wrap items-center gap-1.5">
              {standardCuts.map((k) => {
                const active = answers.topCutSize === k;
                return (
                  <button
                    key={k}
                    type="button"
                    onClick={() =>
                      updateAnswers({ topCutSize: k, includeAdvancedCuts: false }, 'topCutSize')
                    }
                    className={`rounded-full border px-3.5 py-1.5 font-mono-num text-xs font-bold transition ${
                      active
                        ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                        : 'border-white/12 bg-[#0B0F17] text-[#F4F7FA] hover:border-[#00D4FF]/55'
                    }`}
                  >
                    {k === 0 ? copy.q3NoTopCut : `Top ${k}`}
                  </button>
                );
              })}
              {hasAdvancedTop12 && (
                <button
                  type="button"
                  onClick={() =>
                    updateAnswers(
                      {
                        includeAdvancedCuts: true,
                        topCutSize: 12,
                        topCutFormat: 'SPLIT_START_DE',
                      },
                      'topCutSize',
                    )
                  }
                  className={`rounded-full border px-3.5 py-1.5 font-mono-num text-xs font-bold transition ${
                    answers.topCutSize === 12
                      ? 'border-[#FFB020] bg-[#FFB020] text-[#05070B]'
                      : 'border-white/12 bg-[#0B0F17] text-[#A6B4C8] hover:border-[#FFB020]/60'
                  }`}
                >
                  Top 12 (4U+8L)
                </button>
              )}
            </div>
          )}

          {legalFormats.legalFormats.length > 0 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {legalFormats.legalFormats.map((opt) => {
                const active = answers.topCutFormat === opt.format;
                return (
                  <button
                    key={opt.format}
                    type="button"
                    onClick={() => updateAnswers({ topCutFormat: opt.format }, 'topCutFormat')}
                    className={`rounded-xl border px-3 py-2.5 text-left transition ${
                      active
                        ? 'border-[#00D4FF] bg-[#00D4FF]/14'
                        : 'border-white/10 bg-[#0B0F17] hover:border-white/25'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#F4F7FA]">
                      {formatShortLabels[opt.format]}
                      {opt.lowerCount > 0 ? ` (${opt.upperCount}U+${opt.lowerCount}L)` : ''}
                    </div>
                    <div className="mt-0.5 text-[10px] text-[#8B97A8]">
                      {formatLabels[opt.format]}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {answers.topCutFormat === 'SPLIT_START_DE' && renderSplitStartSchematic()}

          {answers.topCutFormat === 'SINGLE_ELIM' && answers.topCutSize >= 4 && (
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#F4F7FA]">
              <input
                type="checkbox"
                checked={answers.includeThirdPlace}
                onChange={(e) =>
                  updateAnswers({ includeThirdPlace: e.target.checked }, 'includeThirdPlace')
                }
                className="accent-[#FFB020]"
              />
              <span>{t('host.thirdPlaceLabel')}</span>
            </label>
          )}

          {(answers.topCutFormat === 'SPLIT_START_DE' || answers.topCutFormat === 'DOUBLE_ELIM') && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-[11px] font-semibold text-[#8B97A8]">
                {t('host.gfPolicyLabel')}
              </span>
              {(
                [
                  { value: 'BRACKET_RESET' as const, label: t('host.gfReset') },
                  { value: 'SINGLE_SET_ADVANTAGE' as const, label: t('host.gfAdvantage') },
                ] as const
              ).map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() =>
                    updateAnswers({ grandFinalsPolicy: p.value }, 'grandFinalsPolicy')
                  }
                  className={`rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                    answers.grandFinalsPolicy === p.value
                      ? 'border-[#FFB020] bg-[#FFB020]/16 text-[#FFB020]'
                      : 'border-white/12 bg-[#0B0F17] text-[#A6B4C8]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Section 5: Venue Picker, ISO DateTime, Club, Tier & Visibility */}
        <div className="space-y-3">
          <div className="text-xs font-bold text-[#F4F7FA]">{t('host.sec6Title')}</div>
          {renderVenueAndLogisticsFields('custom')}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 p-3 text-xs text-[#FF8CA0]"
          >
            {error}
          </div>
        )}

        {/* 1-Click Create Action Bar */}
        <div className="flex flex-col gap-3 border-t border-white/8 pt-4 sm:flex-row sm:items-center">
          <button
            type="button"
            data-testid="custom-create-submit-btn"
            disabled={creating}
            onClick={() => handleLaunchTournament(false)}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#00D4FF] px-6 py-3.5 text-sm font-extrabold text-[#05070B] shadow-[0_12px_32px_rgba(0,212,255,0.28)] transition hover:bg-[#3CE0FF] active:scale-[0.98] disabled:opacity-50"
          >
            <RocketLaunch size={18} weight="bold" />
            <span>{creating ? t('host.creatingBtn') : t('host.createAndPosterBtn')}</span>
          </button>

          {!recommendation.matchesRecommendation && (
            <button
              type="button"
              disabled={creating}
              onClick={() => handleLaunchTournament(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#FFB020]/50 bg-[#FFB020]/14 px-5 py-3.5 text-xs font-bold text-[#FFB020] transition hover:bg-[#FFB020]/22 disabled:opacity-50"
            >
              <Sparkle size={15} weight="fill" />
              <span>{t('host.adoptRecommendedBtn')}</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-8 space-y-6">
      {/* Header + Prominent Dual-Mode Selector + Organizer Presets */}
      <div className="bezel-outer">
        <div className="bezel-inner p-6 sm:p-8 space-y-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#F4F7FA] sm:text-4xl">
                {hostMode === 'custom' ? t('host.customTitle') : t('host.wizardTitle')}
              </h1>
              <p className="mt-2 text-sm text-[#A6B4C8]">{t('host.subtitle')}</p>
            </div>
          </div>

          {/* Prominent Top Dual-Mode Selector BEFORE form steps */}
          <div
            role="tablist"
            aria-label={t('host.customTitle')}
            className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={hostMode === 'custom'}
              data-testid="host-mode-custom"
              onClick={() => switchHostMode('custom')}
              className={`flex items-start gap-3.5 rounded-2xl border p-4 text-left transition ${
                hostMode === 'custom'
                  ? 'border-[#00D4FF] bg-[#00D4FF]/14 shadow-[0_8px_24px_rgba(0,212,255,0.14)]'
                  : 'border-white/12 bg-[#05070B] hover:border-white/25'
              }`}
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  hostMode === 'custom'
                    ? 'bg-[#00D4FF] text-[#05070B]'
                    : 'border border-white/12 bg-[#0B0F17] text-[#A6B4C8]'
                }`}
              >
                <SlidersHorizontal size={20} weight="bold" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold text-[#F4F7FA]">
                    {t('host.modeCustomTitle')}
                  </span>
                  <span className="rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/12 px-2 py-0.5 text-[10px] font-bold text-[#00D4FF]">
                    {t('host.modeCustomBadge')}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#A6B4C8]">
                  {t('host.modeCustomDesc')}
                </p>
              </div>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={hostMode === 'wizard'}
              data-testid="host-mode-wizard"
              onClick={() => switchHostMode('wizard')}
              className={`flex items-start gap-3.5 rounded-2xl border p-4 text-left transition ${
                hostMode === 'wizard'
                  ? 'border-[#FFB020] bg-[#FFB020]/14 shadow-[0_8px_24px_rgba(255,176,32,0.14)]'
                  : 'border-white/12 bg-[#05070B] hover:border-white/25'
              }`}
            >
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  hostMode === 'wizard'
                    ? 'bg-[#FFB020] text-[#05070B]'
                    : 'border border-white/12 bg-[#0B0F17] text-[#A6B4C8]'
                }`}
              >
                <Sparkle size={20} weight="fill" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-extrabold text-[#F4F7FA]">
                    {t('host.modeWizardTitle')}
                  </span>
                  <span className="rounded-full border border-[#FFB020]/40 bg-[#FFB020]/12 px-2 py-0.5 text-[10px] font-bold text-[#FFB020]">
                    {t('host.modeWizardBadge')}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#A6B4C8]">
                  {t('host.modeWizardDesc')}
                </p>
              </div>
            </button>
          </div>

          {/* 5 Authentic Organizer Presets */}
          <div className="flex flex-wrap items-center gap-2 border-t border-white/8 pt-4">
            <span className="text-xs font-semibold text-[#8B97A8]">{t('host.presetsLabel')}</span>
            {organizerPresets.map((preset) => {
              const isMatch =
                answers.entryStage === preset.patch.entryStage &&
                answers.playerCount === preset.patch.playerCount &&
                answers.swissRounds === preset.patch.swissRounds &&
                answers.topCutSize === preset.patch.topCutSize &&
                answers.topCutFormat === preset.patch.topCutFormat;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-testid={`host-preset-${preset.id}`}
                  onClick={() => applyOrganizerPreset(preset)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                    isMatch
                      ? 'border-[#00D4FF] bg-[#00D4FF]/18 text-[#00D4FF]'
                      : 'border-white/14 bg-[#05070B] text-[#CBD5E1] hover:border-[#00D4FF]/50 hover:text-white'
                  }`}
                >
                  <span>{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Split: Left Custom Single-Screen OR Adaptive Wizard Steps | Right Live Makespan & Advisor */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-4">
          {/* Non-intrusive Auto-Sync Toast */}
          {autoSyncToast && (
            <div
              role="status"
              data-testid="host-autosync-toast"
              className="flex items-center justify-between gap-3 rounded-2xl border border-[#10B981]/40 bg-[#10B981]/12 px-4 py-2.5 text-xs font-semibold text-[#6EE7B7]"
            >
              <div className="flex items-center gap-2">
                <Sparkle size={15} weight="fill" className="shrink-0 text-[#10B981]" />
                <span>{autoSyncToast}</span>
              </div>
              <button
                type="button"
                onClick={() => setAutoSyncToast(null)}
                aria-label={copy.closeToastAria}
                className="rounded-full p-0.5 text-[#6EE7B7]/80 hover:text-white"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {lastAdjustments.length > 0 && (
            <div className="rounded-2xl border border-[#00D4FF]/30 bg-[#00D4FF]/10 px-4 py-2.5 text-xs text-[#A6E8FF]">
              {copy.systemValidationPrefix}
              {lastAdjustments[0]}
            </div>
          )}

          {hostMode === 'custom' ? (
            renderCustomSingleScreen()
          ) : (
            <>
              {/* Interactive Step Progress Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {activeSteps.steps.map((step, idx) => {
                  const isCurrent = !showSummary && idx === clampedStepIdx;
                  const isDone = showSummary || idx < clampedStepIdx;
                  return (
                    <button
                      key={step.id}
                      type="button"
                      data-testid={`wizard-step-${step.id}`}
                      onClick={() => {
                        setError(null);
                        setShowSummary(false);
                        setActiveStepIdx(idx);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono-num text-xs font-bold transition ${
                        isCurrent
                          ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                          : isDone
                            ? 'border-[#10B981]/40 bg-[#10B981]/10 text-[#10B981]'
                            : 'border-white/10 bg-[#0B0F17] text-[#8B97A8] hover:text-white'
                      }`}
                    >
                      <span>{step.id}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  data-testid="wizard-summary-tab"
                  onClick={() => {
                    setError(null);
                    setShowSummary(true);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    showSummary
                      ? 'border-[#FFB020] bg-[#FFB020] text-[#05070B]'
                      : 'border-white/12 bg-[#0B0F17] text-[#A6B4C8] hover:text-white'
                  }`}
                >
                  <Sparkle size={13} weight="fill" />
                  <span>{t('host.wizardSummaryTab')}</span>
                </button>
              </div>

              {/* Active Step Card OR Final Recommendation Summary */}
              <div className="bezel-card rounded-3xl p-6 sm:p-7">
                {!showSummary && currentStep ? (
                  <>
                    {renderStepBody(currentStep.id)}

                    <div className="mt-8 flex items-center justify-between border-t border-white/8 pt-5">
                      <button
                        type="button"
                        data-testid="wizard-back-btn"
                        disabled={clampedStepIdx === 0}
                        onClick={() => {
                          setError(null);
                          setActiveStepIdx(Math.max(0, clampedStepIdx - 1));
                        }}
                        className="inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-[#05070B] px-4 py-2 text-xs font-bold text-[#F4F7FA] hover:border-white/30 disabled:opacity-40"
                      >
                        <ArrowLeft size={14} weight="bold" />
                        <span>{t('host.prevStep')}</span>
                      </button>

                      {clampedStepIdx < activeSteps.steps.length - 1 ? (
                        <button
                          type="button"
                          data-testid="wizard-next-btn"
                          onClick={() => {
                            setError(null);
                            setActiveStepIdx(Math.min(activeSteps.steps.length - 1, clampedStepIdx + 1));
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#00D4FF] px-5 py-2.5 text-xs font-bold text-[#05070B] hover:bg-[#3CE0FF]"
                        >
                          <span>{t('host.nextStep')}</span>
                          <ArrowRight size={14} weight="bold" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          data-testid="wizard-view-summary-btn"
                          onClick={() => {
                            setError(null);
                            setShowSummary(true);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#FFB020] px-5 py-2.5 text-xs font-bold text-[#05070B] hover:bg-[#FFC24D]"
                        >
                          <span>{t('host.viewSummaryBtn')}</span>
                          <ArrowRight size={14} weight="bold" />
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="space-y-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="font-display text-2xl font-bold text-[#F4F7FA]">
                          {t('host.summaryTitle')}
                        </h2>
                        <p className="mt-1 text-xs leading-relaxed text-[#A6B4C8]">
                          {formatRecommendationRationale(recommendation, locale)}
                        </p>
                      </div>
                      <CheckCircle size={24} weight="fill" className="shrink-0 text-[#10B981]" />
                    </div>

                    {recommendation.diffs.length > 0 && (
                      <div className="rounded-2xl border border-[#FFB020]/40 bg-[#FFB020]/10 p-4 space-y-2.5">
                        <div className="text-xs font-bold text-[#FFB020]">
                          {copy.summaryDiffsFound(recommendation.diffs.length)}
                        </div>
                        {recommendation.diffs.map((d) => (
                          <div
                            key={String(d.field)}
                            className="rounded-xl border border-white/10 bg-[#05070B]/80 p-3 text-xs"
                          >
                            <div className="font-bold text-[#F4F7FA]">
                              {getDiffFieldLabel(d.field, locale)}：
                              <span className="text-[#CBD5E1]">
                                {formatFieldValue(d.field, d.manualValue, locale)}
                              </span>{' '}
                              →{' '}
                              <span className="text-[#10B981]">
                                {formatFieldValue(d.field, d.recommendedValue, locale)}
                              </span>
                            </div>
                            <div className="mt-1 text-[11px] text-[#A6B4C8]">
                              {formatDiffReason(d.field, recommendation, locale)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div className="rounded-2xl border border-white/10 bg-[#05070B] p-4">
                        <div className="text-[#6E7E94]">{t('host.manualDuration')}</div>
                        <div className="font-mono-num mt-1 text-xl font-bold text-[#F4F7FA]">
                          {recommendation.manualMakespan.minMinutes}–
                          {recommendation.manualMakespan.maxMinutes} {t('common.minsUnit')}
                        </div>
                      </div>
                      <div className="rounded-2xl border border-[#10B981]/35 bg-[#10B981]/10 p-4">
                        <div className="text-[#10B981]">{t('host.recommendedDuration')}</div>
                        <div className="font-mono-num mt-1 text-xl font-bold text-[#F4F7FA]">
                          {recommendation.recommendedMakespan.minMinutes}–
                          {recommendation.recommendedMakespan.maxMinutes} {t('common.minsUnit')}
                        </div>
                      </div>
                    </div>

                    {error && (
                      <div
                        role="alert"
                        className="rounded-2xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 p-3 text-xs text-[#FF8CA0]"
                      >
                        {error}
                      </div>
                    )}

                    <div className="flex flex-col gap-3 sm:flex-row">
                      <button
                        type="button"
                        data-testid="wizard-summary-back-btn"
                        disabled={creating}
                        onClick={() => {
                          setError(null);
                          setShowSummary(false);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/14 bg-[#05070B] px-4 py-3.5 text-xs font-bold text-[#F4F7FA] hover:border-white/30 disabled:opacity-50"
                      >
                        <ArrowLeft size={14} weight="bold" />
                        <span>{copy.summaryBackToEditBtn}</span>
                      </button>

                      <button
                        type="button"
                        data-testid="wizard-launch-recommended-btn"
                        disabled={creating}
                        onClick={() => handleLaunchTournament(true)}
                        className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#00D4FF] px-6 py-3.5 text-sm font-bold text-[#05070B] transition hover:bg-[#3CE0FF] active:scale-[0.98] disabled:opacity-50"
                      >
                        <RocketLaunch size={18} weight="bold" />
                        <span>{creating ? t('host.creatingBtn') : t('host.launchRecommendedBtn')}</span>
                      </button>

                      {!recommendation.matchesRecommendation && (
                        <button
                          type="button"
                          data-testid="wizard-launch-manual-btn"
                          disabled={creating}
                          onClick={() => handleLaunchTournament(false)}
                          className="inline-flex items-center justify-center gap-2 rounded-full border border-white/18 bg-[#05070B] px-5 py-3.5 text-xs font-bold text-[#F4F7FA] hover:border-[#00D4FF]/50 disabled:opacity-50"
                        >
                          <span>{t('host.launchManualBtn')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Right Sticky Real-Time Makespan & Advisor Column */}
        <div className="lg:col-span-5 lg:sticky lg:top-[calc(var(--safe-top)+84px)] lg:self-start space-y-4">
          <div className="bezel-outer">
            <div className="bezel-inner p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-bold text-[#F4F7FA]">
                  <Clock size={18} weight="bold" className="text-[#00D4FF]" />
                  <span>{t('host.makespanTitle')}</span>
                </div>
                <span className={`rounded-full border px-3 py-0.5 text-xs font-bold ${severityStyle}`}>
                  {makespan.overtimeSeverity === 'OK'
                    ? t('host.severityOk')
                    : makespan.overtimeSeverity === 'AMBER'
                      ? t('host.severityAmber')
                      : t('host.severityRed')}
                </span>
              </div>

              <div>
                <div className="font-mono-num text-4xl font-extrabold tracking-tight text-[#F4F7FA]">
                  {makespan.minMinutes} - {makespan.maxMinutes}
                  <span className="ml-1.5 text-base font-medium text-[#8B97A8]">
                    {t('common.minsUnit')}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#A6B4C8]">
                  {answers.playerCount} {t('common.playersUnit')} · {answers.stadiumCount}{' '}
                  {t('common.stadiumsUnit')} · {entryStageLabels[answers.entryStage].title}
                </p>
              </div>

              {/* Phase Breakdown */}
              <div className="space-y-2.5 border-t border-white/8 pt-4 text-xs">
                {(
                  [
                    { key: 'prelim' as const, data: makespan.breakdown.prelim },
                    { key: 'phase2Unlock' as const, data: makespan.breakdown.phase2Unlock },
                    { key: 'topCut' as const, data: makespan.breakdown.topCut },
                  ]
                )
                  .filter((p) => p.data.maxMinutes > 0)
                  .map((phase) => (
                    <div
                      key={phase.key}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-white/8 bg-[#05070B] px-3.5 py-2.5"
                    >
                      <span className="text-[#A6B4C8]">
                        {formatPhaseLabel(phase.key, answers, locale)}
                      </span>
                      <span className="shrink-0 font-mono-num font-bold text-[#F4F7FA]">
                        {Math.round(phase.data.minMinutes)}–{Math.round(phase.data.maxMinutes)}{' '}
                        {t('common.minsUnit')}
                      </span>
                    </div>
                  ))}
              </div>

              {/* Localized Warnings */}
              {makespanWarnings.length > 0 && (
                <div className="space-y-1.5 rounded-2xl border border-[#FF3B5C]/40 bg-[#FF3B5C]/10 p-3.5 text-xs text-[#FF8CA0]">
                  {makespanWarnings.map((w) => (
                    <div key={w} className="flex items-start gap-2">
                      <Lightning size={14} weight="fill" className="mt-0.5 shrink-0 text-[#FF3B5C]" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Current Configuration Snapshot */}
              <div className="rounded-2xl border border-white/8 bg-[#05070B] p-4 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-[#F4F7FA]">
                  <ShieldCheck size={15} className="text-[#10B981]" />
                  <span>{t('host.snapshotTitle')}</span>
                </div>
                <div className="flex justify-between gap-2 text-[#A6B4C8]">
                  <span>{t('host.snapshotFormat')}</span>
                  <span className="text-right font-semibold text-[#F4F7FA]">
                    {formatFormatDisplayWithSplit(answers, locale)}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-[#A6B4C8]">
                  <span>{t('host.snapshotScoring')}</span>
                  <span className="text-right font-semibold text-[#F4F7FA]">
                    {matchFormatShort[answers.matchFormat]}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-[#A6B4C8]">
                  <span>{t('host.snapshotFlow')}</span>
                  <span className="text-[#00D4FF]">{t('host.snapshotFlowVal')}</span>
                </div>
                <div className="flex items-center gap-1.5 pt-1 text-[11px] text-[#6E7E94]">
                  <QrCode size={13} />
                  <span>{t('host.snapshotQrNote')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Instant White-Backed QR & Group Poster Modal */}
      <QrPosterSheet
        open={Boolean(createdPoster)}
        posterInput={createdPoster?.posterInput ?? null}
        tournamentId={createdPoster?.tournamentId}
        onClose={() => setCreatedPoster(null)}
        onOpenTournamentControl={(tid) => onNavigate(`/tournaments/${tid}`)}
        onOpenJoinPage={(code) => onNavigate(`/join/${code}`)}
      />
    </div>
  );
}
