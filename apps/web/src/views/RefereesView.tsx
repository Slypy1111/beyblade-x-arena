import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarCheck,
  Certificate,
  CheckCircle,
  Clock,
  CurrencyDollar,
  GraduationCap,
  Handshake,
  Info,
  MagnifyingGlass,
  MapPin,
  Scales,
  SealCheck,
  ShieldCheck,
  ShieldWarning,
  SignIn,
  Sparkle,
  WarningCircle,
  Wrench,
  X,
} from '@phosphor-icons/react';
import type {
  RefereeBillingUnit,
  RefereeCertLevel,
  RefereeQuizGradeResult,
} from '@beyblade-x/domain';
import { useAuth } from '../lib/auth.tsx';
import { useI18n, type AppLocale } from '../lib/i18n.tsx';
import {
  V5ApiError,
  v5Api,
  type MyRefereeDashboardResponse,
  type RefereeDirectoryEntry,
  type RefereeQuizResponse,
  type WitnessBookingKind,
  type WitnessBookingRecord,
  type WitnessBookingStatus,
  type WitnessFeeSplitMode,
  type WitnessTournamentOption,
} from '../lib/v5Api.ts';
import { ToolsView } from './ToolsView.tsx';

interface RefereesViewProps {
  initialTab?: 'directory' | 'apply' | 'tools';
  onNavigate: (path: string) => void;
}

type RefTab = 'directory' | 'apply' | 'tools';

const CERT_LEVEL_META: Record<
  RefereeCertLevel,
  { label: string; shortLabel: string; badgeClass: string; accentClass: string }
> = {
  L3_WITNESS: {
    label: 'L3 認證見證裁判',
    shortLabel: 'L3 認證見證',
    badgeClass: 'border-[#FFB020]/55 bg-[#FFB020]/16 text-[#FFB020]',
    accentClass: 'text-[#FFB020]',
  },
  L2_HEAD: {
    label: 'L2 主裁',
    shortLabel: 'L2 主裁',
    badgeClass: 'border-[#00D4FF]/55 bg-[#00D4FF]/15 text-[#00D4FF]',
    accentClass: 'text-[#00D4FF]',
  },
  L1_TABLE: {
    label: 'L1 桌裁',
    shortLabel: 'L1 桌裁',
    badgeClass: 'border-[#10B981]/50 bg-[#10B981]/14 text-[#10B981]',
    accentClass: 'text-[#10B981]',
  },
  APPLICANT: {
    label: '見習申請中',
    shortLabel: '見習',
    badgeClass: 'border-white/16 bg-white/8 text-[#A6B4C8]',
    accentClass: 'text-[#A6B4C8]',
  },
};

const LEVEL_FILTER_OPTIONS: Array<{ id: 'ALL' | RefereeCertLevel; label: string }> = [
  { id: 'ALL', label: '全部級別' },
  { id: 'L3_WITNESS', label: 'L3 認證見證' },
  { id: 'L2_HEAD', label: 'L2 主裁' },
  { id: 'L1_TABLE', label: 'L1 桌裁' },
];

const DISTRICT_QUICK_CHIPS = [
  '全部',
  '旺角',
  '觀塘',
  '灣仔',
  '銅鑼灣',
  '深水埗',
  '台北',
];

const APPLY_DISTRICT_PRESETS = [
  '旺角 Mong Kok',
  '觀塘 Kwun Tong',
  '灣仔 Wan Chai',
  '銅鑼灣 Causeway Bay',
  '深水埗 Sham Shui Po',
  '沙田 Sha Tin',
  '台北 · 西門町',
];

const LANGUAGE_OPTIONS = [
  { id: 'zh-HK', label: '廣東話 zh-HK' },
  { id: 'zh-TW', label: '繁體國語 zh-TW' },
  { id: 'zh-CN', label: '普通話 zh-CN' },
  { id: 'en', label: 'English' },
  { id: 'ja', label: '日本語' },
];

const BOOKING_STATUS_META: Record<WitnessBookingStatus, { label: string; className: string }> = {
  PENDING: {
    label: '待裁判回覆',
    className: 'border-[#FFB020]/50 bg-[#FFB020]/15 text-[#FFB020]',
  },
  ACCEPTED: {
    label: '已接受 · 已鎖定檔期',
    className: 'border-[#00D4FF]/50 bg-[#00D4FF]/15 text-[#00D4FF]',
  },
  COMPLETED_SETTLED: {
    label: '已完賽並線下結算',
    className: 'border-[#10B981]/50 bg-[#10B981]/15 text-[#10B981]',
  },
  DECLINED: {
    label: '裁判已婉拒',
    className: 'border-[#FF3B5C]/45 bg-[#FF3B5C]/12 text-[#FF3B5C]',
  },
  CANCELLED: {
    label: '已取消',
    className: 'border-white/15 bg-white/8 text-[#8B97A8]',
  },
};

const COI_REASON_ZH: Record<string, string> = {
  REFEREE_IS_ORGANIZER: '利益衝突：該裁判為此賽事或約戰的主辦人／發起人，不得擔任獨立見證裁判。',
  REFEREE_IS_PLAYER: '利益衝突：該裁判本人為此賽事或對戰的參賽選手，依法必須迴避。',
  SAME_CLUB_AS_TOURNAMENT:
    '利益衝突：該裁判與賽事主辦俱樂部屬於同一個「主俱樂部 (Primary Club)」，請改約其他無隸屬衝突的獨立裁判（如獨立 L3 裁判 Miki）。',
  SAME_CLUB_AS_CHALLENGER:
    '利益衝突：該裁判與發起人或挑戰對手同屬一個「主俱樂部 (Primary Club)」，請改約無同隊關係的獨立見證裁判。',
};

function formatRateCard(
  rateCard: RefereeDirectoryEntry['rateCard'],
  locale: AppLocale = 'zh-HK',
): string {
  if (rateCard.billingUnit === 'NEGOTIABLE' || rateCard.amountHkd === null) {
    if (locale === 'zh-CN') return '面议（线下直接结算）';
    if (locale === 'en') return 'Negotiable (Direct Offline)';
    if (locale === 'ja') return '要相談（現地直接精算）';
    if (locale === 'th') return 'ตกลงหน้างาน (ชำระโดยตรง)';
    return '面議（線下直接結算）';
  }
  if (rateCard.billingUnit === 'HOURLY') {
    if (locale === 'zh-CN') return `HK$${rateCard.amountHkd} / 小时`;
    if (locale === 'en') return `HK$${rateCard.amountHkd} / hr`;
    if (locale === 'ja') return `HK$${rateCard.amountHkd} / 時間`;
    if (locale === 'th') return `HK$${rateCard.amountHkd} / ชม.`;
    return `HK$${rateCard.amountHkd} / 小時`;
  }
  if (locale === 'zh-CN') return `HK$${rateCard.amountHkd} / 场`;
  if (locale === 'en') return `HK$${rateCard.amountHkd} / event`;
  if (locale === 'ja') return `HK$${rateCard.amountHkd} / 大会`;
  if (locale === 'th') return `HK$${rateCard.amountHkd} / รายการ`;
  return `HK$${rateCard.amountHkd} / 場`;
}

function defaultFutureDatetimeLocal(hoursAhead = 48): string {
  const dt = new Date(Date.now() + hoursAhead * 3_600_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:00`;
}

function formatDateTimeDisplay(iso: string, locale: AppLocale = 'zh-HK'): string {
  try {
    return new Date(iso).toLocaleString(locale, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return iso;
  }
}

function ProgressMetricRow({
  label,
  current,
  target,
  unit,
  met,
}: {
  label: string;
  current: number;
  target: number;
  unit: string;
  met: boolean;
}) {
  const pct = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 100;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#A6B4C8]">{label}</span>
        <span className={`font-mono-num font-bold ${met ? 'text-[#10B981]' : 'text-[#F4F7FA]'}`}>
          {current} / {target} {unit} {met ? '✓' : ''}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full transition-all ${met ? 'bg-[#10B981]' : 'bg-[#00D4FF]'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function RefereesView({ initialTab, onNavigate }: RefereesViewProps) {
  const { user, openAuthModal, requireAuth } = useAuth();
  const { locale, t } = useI18n();

  const certLabel = (level: RefereeCertLevel): string => {
    switch (level) {
      case 'L3_WITNESS':
        return t('refs.levelL3');
      case 'L2_HEAD':
        return t('refs.levelL2');
      case 'L1_TABLE':
        return t('refs.levelL1');
      default:
        return t('refs.levelApplicant');
    }
  };

  const bookingStatusLabel = (status: WitnessBookingStatus): string => {
    switch (status) {
      case 'PENDING':
        return t('refs.bookingPending');
      case 'ACCEPTED':
        return t('refs.bookingAccepted');
      case 'COMPLETED_SETTLED':
        return t('refs.bookingSettled');
      case 'DECLINED':
        return t('refs.bookingDeclined');
      default:
        return t('refs.bookingCancelled');
    }
  };

  const [activeTab, setActiveTab] = useState<RefTab>(initialTab ?? 'directory');

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Tab 1: Directory state
  const [districtFilter, setDistrictFilter] = useState('');
  const [minLevelFilter, setMinLevelFilter] = useState<'ALL' | RefereeCertLevel>('ALL');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [referees, setReferees] = useState<RefereeDirectoryEntry[]>([]);
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const [directoryError, setDirectoryError] = useState<string | null>(null);

  // Witness Booking Modal state
  const [bookingReferee, setBookingReferee] = useState<RefereeDirectoryEntry | null>(null);
  const [tournamentOptions, setTournamentOptions] = useState<WitnessTournamentOption[]>([]);
  const [bookingForm, setBookingForm] = useState({
    bookingKind: 'TOURNAMENT_WITNESS' as WitnessBookingKind,
    tournamentId: '',
    opponentHandle: '',
    eventName: '',
    venue: '',
    scheduledAt: defaultFutureDatetimeLocal(48),
    estimatedHours: 2,
    feeSplitMode: 'SPLIT_50_50' as WitnessFeeSplitMode,
    notes: '',
  });
  const [bookingBusy, setBookingBusy] = useState(false);
  const [bookingError, setBookingError] = useState<{ code?: string; message: string } | null>(null);
  const [bookingSuccess, setBookingSuccess] = useState<WitnessBookingRecord | null>(null);

  // Tab 2: My Referee Dashboard + Apply Quiz state
  const [myDashboard, setMyDashboard] = useState<MyRefereeDashboardResponse | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [dashboardFeedback, setDashboardFeedback] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  const [quizData, setQuizData] = useState<RefereeQuizResponse | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [showQuizRetake, setShowQuizRetake] = useState(false);
  const [applyDistricts, setApplyDistricts] = useState<string[]>(['旺角 Mong Kok']);
  const [customDistrict, setCustomDistrict] = useState('');
  const [applyLanguages, setApplyLanguages] = useState<string[]>(['zh-HK', 'en']);
  const [applyBio, setApplyBio] = useState('');
  const [applyRateCard, setApplyRateCard] = useState<{
    billingUnit: RefereeBillingUnit;
    amountHkd: number;
    travelNote: string;
    availableForWitness: boolean;
  }>({
    billingUnit: 'PER_EVENT',
    amountHkd: 250,
    travelNote: '九龍／港島沿線場地支援，線下 FPS / PayMe 直接結算。',
    availableForWitness: true,
  });
  const [applyBusy, setApplyBusy] = useState(false);
  const [applyResult, setApplyResult] = useState<{
    quizResult: RefereeQuizGradeResult;
    profile: RefereeDirectoryEntry;
  } | null>(null);

  // Editable Rate Card form (for existing referees)
  const [rateCardForm, setRateCardForm] = useState<{
    billingUnit: RefereeBillingUnit;
    amountHkd: number;
    travelNote: string;
    availableForWitness: boolean;
  }>({
    billingUnit: 'PER_EVENT',
    amountHkd: 250,
    travelNote: '',
    availableForWitness: true,
  });
  const [rateCardBusy, setRateCardBusy] = useState(false);
  const [respondBusyId, setRespondBusyId] = useState<string | null>(null);

  // Load Directory
  const loadReferees = useCallback(async () => {
    setDirectoryLoading(true);
    setDirectoryError(null);
    try {
      const res = await v5Api.listReferees({
        district: districtFilter.trim() || undefined,
        minLevel: minLevelFilter === 'ALL' ? undefined : minLevelFilter,
        availableOnly: availableOnly ? true : undefined,
      });
      setReferees(res.referees);
    } catch (err) {
      setDirectoryError(err instanceof Error ? err.message : '讀取認證裁判名錄失敗');
    } finally {
      setDirectoryLoading(false);
    }
  }, [districtFilter, minLevelFilter, availableOnly]);

  // Load My Referee Dashboard & Quiz
  const loadMyDashboard = useCallback(async () => {
    if (!user) {
      setMyDashboard(null);
      return;
    }
    setDashboardLoading(true);
    setDashboardError(null);
    try {
      const [dash, quiz] = await Promise.all([
        v5Api.getMyRefereeProfile(),
        v5Api.getRefereeQuiz(),
      ]);
      setMyDashboard(dash);
      setQuizData(quiz);
      if (dash.profile) {
        setRateCardForm({
          billingUnit: dash.profile.rateCard.billingUnit,
          amountHkd: dash.profile.rateCard.amountHkd ?? 200,
          travelNote: dash.profile.rateCard.travelNote ?? '',
          availableForWitness: dash.profile.rateCard.availableForWitness,
        });
      }
    } catch (err) {
      setDashboardError(err instanceof Error ? err.message : '讀取個人裁判資料失敗');
    } finally {
      setDashboardLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (activeTab !== 'directory') return;
    const timer = setTimeout(() => {
      void loadReferees();
    }, 120);
    return () => clearTimeout(timer);
  }, [activeTab, loadReferees]);

  useEffect(() => {
    if (activeTab !== 'apply') return;
    void loadMyDashboard();
  }, [activeTab, loadMyDashboard]);

  // Open Witness Booking Modal
  const openWitnessBookingModal = async (ref: RefereeDirectoryEntry) => {
    setBookingReferee(ref);
    setBookingError(null);
    setBookingSuccess(null);
    setBookingForm({
      bookingKind: 'TOURNAMENT_WITNESS',
      tournamentId: '',
      opponentHandle: '',
      eventName: '',
      venue: ref.districts[0] ? `${ref.districts[0]} 對戰場地` : '旺角信和中心 14/F',
      scheduledAt: defaultFutureDatetimeLocal(48),
      estimatedHours: 2,
      feeSplitMode: 'SPLIT_50_50',
      notes: '',
    });
    try {
      const res = await v5Api.listWitnessTournaments();
      setTournamentOptions(res.tournaments.filter((t) => t.status !== 'COMPLETED'));
    } catch {
      setTournamentOptions([]);
    }
  };

  const estimatedQuote = useMemo(() => {
    if (!bookingReferee) return null;
    const { billingUnit, amountHkd } = bookingReferee.rateCard;
    if (billingUnit === 'NEGOTIABLE' || amountHkd === null) {
      return { totalHkd: null, perSideHkd: null, label: '現場面議' };
    }
    const totalHkd =
      billingUnit === 'HOURLY'
        ? amountHkd * Math.max(1, bookingForm.estimatedHours)
        : amountHkd;
    const perSideHkd =
      bookingForm.feeSplitMode === 'SPLIT_50_50' ? Math.ceil(totalHkd / 2) : totalHkd;
    return {
      totalHkd,
      perSideHkd,
      label: `HK$${totalHkd}`,
    };
  }, [bookingReferee, bookingForm.estimatedHours, bookingForm.feeSplitMode]);

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingReferee) return;
    if (!bookingForm.eventName.trim() || !bookingForm.venue.trim()) {
      setBookingError({ message: '請填寫賽事 / 見證名稱與比賽地點。' });
      return;
    }

    let scheduledIso = new Date().toISOString();
    try {
      const parsed = new Date(bookingForm.scheduledAt);
      if (!Number.isNaN(parsed.getTime())) {
        scheduledIso = parsed.toISOString();
      }
    } catch {
      // fallback
    }

    setBookingBusy(true);
    setBookingError(null);
    try {
      const res = await v5Api.createWitnessBooking({
        refereeBladerId: bookingReferee.bladerId,
        bookingKind: bookingForm.bookingKind,
        tournamentId:
          bookingForm.bookingKind === 'TOURNAMENT_WITNESS' && bookingForm.tournamentId
            ? bookingForm.tournamentId
            : undefined,
        opponentHandle:
          bookingForm.bookingKind === 'WITNESSED_CHALLENGE' && bookingForm.opponentHandle.trim()
            ? bookingForm.opponentHandle.trim().replace(/^@/, '')
            : undefined,
        eventName: bookingForm.eventName.trim(),
        venue: bookingForm.venue.trim(),
        scheduledAt: scheduledIso,
        estimatedHours: Math.max(1, Math.min(12, Number(bookingForm.estimatedHours) || 2)),
        feeSplitMode: bookingForm.feeSplitMode,
        notes: bookingForm.notes.trim() || undefined,
      });
      setBookingSuccess(res.booking);
      if (user) {
        void loadMyDashboard();
      }
    } catch (err) {
      if (err instanceof V5ApiError && err.code === 'WITNESS_COI_VIOLATION') {
        const reason =
          typeof err.body === 'object' && err.body !== null && 'reason' in err.body
            ? String((err.body as { reason: unknown }).reason)
            : '';
        const friendly = COI_REASON_ZH[reason] ?? err.message;
        setBookingError({
          code: 'WITNESS_COI_VIOLATION',
          message: `${friendly}（系統原碼：409 ${reason || err.code}）`,
        });
      } else {
        setBookingError({
          message: err instanceof Error ? err.message : '建立見證預約失敗',
        });
      }
    } finally {
      setBookingBusy(false);
    }
  };

  const handleApplyReferee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quizData || applyBusy) return;

    const orderedAnswers: number[] = [];
    for (let i = 0; i < quizData.questions.length; i++) {
      const ans = quizAnswers[i];
      if (ans === undefined) {
        setDashboardFeedback({
          tone: 'error',
          text: `請先作答第 ${i + 1} 題規則測驗後再送出評分。`,
        });
        return;
      }
      orderedAnswers.push(ans);
    }

    const districts = [...applyDistricts];
    if (customDistrict.trim() && !districts.includes(customDistrict.trim())) {
      districts.push(customDistrict.trim());
    }
    if (districts.length === 0) {
      setDashboardFeedback({ tone: 'error', text: '請至少選擇一個服務分區。' });
      return;
    }
    if (applyLanguages.length === 0) {
      setDashboardFeedback({ tone: 'error', text: '請至少選擇一種執裁語言。' });
      return;
    }

    setApplyBusy(true);
    setDashboardFeedback(null);
    try {
      const res = await v5Api.applyReferee({
        quizAnswers: orderedAnswers,
        districts,
        languages: applyLanguages,
        bio: applyBio.trim() || undefined,
        rateCard: {
          billingUnit: applyRateCard.billingUnit,
          amountHkd:
            applyRateCard.billingUnit === 'NEGOTIABLE'
              ? null
              : Math.max(0, Number(applyRateCard.amountHkd) || 0),
          travelNote: applyRateCard.travelNote.trim() || undefined,
          availableForWitness: applyRateCard.availableForWitness,
          settlementMode: 'OFFLINE_DIRECT_NON_CUSTODIAL',
        },
      });
      setApplyResult({ quizResult: res.quizResult, profile: res.profile });
      setShowQuizRetake(false);
      await Promise.all([loadMyDashboard(), loadReferees()]);
    } catch (err) {
      setDashboardFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : '提交裁判測驗申請失敗',
      });
    } finally {
      setApplyBusy(false);
    }
  };

  const handleSaveRateCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setRateCardBusy(true);
    setDashboardFeedback(null);
    try {
      await v5Api.updateRefereeRateCard({
        billingUnit: rateCardForm.billingUnit,
        amountHkd:
          rateCardForm.billingUnit === 'NEGOTIABLE'
            ? null
            : Math.max(0, Number(rateCardForm.amountHkd) || 0),
        travelNote: rateCardForm.travelNote.trim(),
        availableForWitness: rateCardForm.availableForWitness,
      });
      await Promise.all([loadMyDashboard(), loadReferees()]);
      setDashboardFeedback({
        tone: 'success',
        text: '我的公開出場費價目表已更新並同步至認證裁判名錄。',
      });
    } catch (err) {
      setDashboardFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : '更新價目表失敗',
      });
    } finally {
      setRateCardBusy(false);
    }
  };

  const handleRespondBooking = async (
    bookingId: string,
    action: 'ACCEPT' | 'DECLINE' | 'CANCEL' | 'COMPLETE_SETTLED',
  ) => {
    setRespondBusyId(bookingId);
    setDashboardFeedback(null);
    try {
      const res = await v5Api.respondWitnessBooking(bookingId, { action });
      const msgMap: Record<typeof action, string> = {
        ACCEPT: res.boundJudge
          ? '已接受見證預約，並已自動以「認證見證裁判 (WITNESS_REFEREE)」綁定至該賽事工作台！'
          : '已接受見證預約！請準時到場執法並於現場直接線下結算。',
        DECLINE: '已婉拒該見證預約。',
        CANCEL: '已取消該見證預約。',
        COMPLETE_SETTLED:
          '已確認線下結算完賽！系統已即時累計你的執裁實績並重新計算裁判認證等級。',
      };
      setDashboardFeedback({ tone: 'success', text: msgMap[action] });
      await Promise.all([loadMyDashboard(), loadReferees()]);
    } catch (err) {
      setDashboardFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : '更新預約狀態失敗',
      });
    } finally {
      setRespondBusyId(null);
    }
  };

  const toggleDistrictPreset = (d: string) => {
    setApplyDistricts((prev) =>
      prev.includes(d) ? prev.filter((item) => item !== d) : [...prev, d],
    );
  };

  const toggleLanguage = (lang: string) => {
    setApplyLanguages((prev) =>
      prev.includes(lang) ? prev.filter((item) => item !== lang) : [...prev, lang],
    );
  };

  const renderBookingCard = (booking: WitnessBookingRecord, perspective: 'incoming' | 'outgoing') => {
    const statusMeta = BOOKING_STATUS_META[booking.status];
    const isBusy = respondBusyId === booking.bookingId;
    return (
      <div
        key={booking.bookingId}
        className="rounded-2xl border border-white/10 bg-[#05070B] p-4 space-y-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${statusMeta.className}`}
              >
                {bookingStatusLabel(booking.status)}
              </span>
              <span className="rounded-full border border-white/14 bg-white/6 px-2 py-0.5 text-[10px] font-bold text-[#A6B4C8]">
                {booking.bookingKind === 'TOURNAMENT_WITNESS'
                  ? '賽事獨立見證'
                  : '1v1 見證挑戰賽'}
              </span>
            </div>
            <h4 className="text-sm font-extrabold text-[#F4F7FA]">{booking.eventName}</h4>
          </div>

          <div className="text-right font-mono-num">
            <div className="text-sm font-black text-[#FFB020]">
              {booking.quotedFeeHkd !== null ? `HK$${booking.quotedFeeHkd}` : '面議'}
            </div>
            <div className="text-[10px] text-[#8B97A8]">
              {booking.feeSplitMode === 'SPLIT_50_50' ? '50/50 雙方平攤' : '主辦方承擔'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-1.5 text-xs text-[#A6B4C8] sm:grid-cols-2">
          <div className="flex items-center gap-1.5">
            <MapPin size={13} className="shrink-0 text-[#00D4FF]" />
            <span className="truncate">{booking.venue}</span>
          </div>
          <div className="flex items-center gap-1.5 font-mono-num">
            <Clock size={13} className="shrink-0 text-[#00D4FF]" />
            <span>
              {formatDateTimeDisplay(booking.scheduledAt, locale)} ({booking.estimatedHours}h)
            </span>
          </div>
          <div className="text-[11px] text-[#8B97A8]">
            {perspective === 'incoming' ? (
              <>
                發起人：
                <strong className="text-[#F4F7FA]">
                  {booking.requesterDisplayName} (@{booking.requesterHandle})
                </strong>
                {booking.opponentHandle ? ` vs @${booking.opponentHandle}` : ''}
              </>
            ) : (
              <>
                預約裁判：
                <strong className="text-[#F4F7FA]">
                  {booking.refereeDisplayName} (@{booking.refereeHandle})
                </strong>
                {booking.opponentHandle ? ` · 對手 @${booking.opponentHandle}` : ''}
              </>
            )}
          </div>
          <div className="text-[11px] text-[#10B981]">
            線下直付（FPS / PayMe / 現金 · 平台零抽成）
          </div>
        </div>

        {booking.notes && (
          <p className="rounded-xl border border-white/8 bg-[#0B0F17] px-3 py-2 text-xs text-[#A6B4C8]">
            {booking.notes}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-3">
          {booking.tournamentId ? (
            <button
              type="button"
              onClick={() => onNavigate(`/t/${booking.tournamentId}`)}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#00D4FF] hover:underline"
            >
              <span>{t('refs.openWorkbench')}</span>
              <ArrowRight size={12} weight="bold" />
            </button>
          ) : (
            <span className="font-mono-num text-[10px] text-[#6E7E94]">
              #{booking.bookingId}
            </span>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {perspective === 'incoming' && booking.status === 'PENDING' && (
              <>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleRespondBooking(booking.bookingId, 'ACCEPT')}
                  className="rounded-full bg-[#10B981] px-4 py-1.5 text-xs font-extrabold text-[#05070B] hover:opacity-90 disabled:opacity-50"
                >
                  {isBusy ? t('common.loading') : t('refs.acceptBooking')}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleRespondBooking(booking.bookingId, 'DECLINE')}
                  className="rounded-full border border-[#FF3B5C]/45 bg-[#FF3B5C]/10 px-3.5 py-1.5 text-xs font-bold text-[#FF3B5C] hover:bg-[#FF3B5C]/20 disabled:opacity-50"
                >
                  {t('refs.declineBooking')}
                </button>
              </>
            )}

            {booking.status === 'ACCEPTED' && (
              <>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleRespondBooking(booking.bookingId, 'COMPLETE_SETTLED')}
                  className="rounded-full bg-[#00D4FF] px-4 py-1.5 text-xs font-extrabold text-[#05070B] hover:bg-[#3CE0FF] disabled:opacity-50"
                >
                  {isBusy ? t('common.loading') : t('refs.confirmSettled')}
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleRespondBooking(booking.bookingId, 'CANCEL')}
                  className="rounded-full border border-white/14 px-3 py-1.5 text-xs text-[#A6B4C8] hover:text-[#FF3B5C] disabled:opacity-50"
                >
                  {t('common.cancel')}
                </button>
              </>
            )}

            {perspective === 'outgoing' && booking.status === 'PENDING' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleRespondBooking(booking.bookingId, 'CANCEL')}
                className="rounded-full border border-white/14 px-3.5 py-1.5 text-xs text-[#A6B4C8] hover:border-[#FF3B5C]/50 hover:text-[#FF3B5C] disabled:opacity-50"
              >
                {t('refs.cancelBooking')}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Unified Referees Hub Header & 3 Top Tabs */}
      <div className="mx-auto max-w-[1400px] px-4 pt-8 sm:px-8 space-y-6">
        <div className="bezel-outer">
          <div className="bezel-inner p-6 sm:p-8 space-y-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FFB020]/40 bg-[#FFB020]/12 px-3 py-1 text-[11px] font-bold text-[#FFB020]">
                  <Scales size={14} weight="fill" />
                  <span>CERTIFIED REFEREE REGISTRY · NON-CUSTODIAL WITNESS · OFFLINE TOOLS</span>
                </div>
                <h1 className="font-display mt-3 text-3xl font-extrabold tracking-tight text-[#F4F7FA] sm:text-4xl">
                  {t('refs.title')}
                </h1>
                <p className="mt-1.5 max-w-2xl text-sm text-[#A6B4C8]">
                  {t('refs.sub')}
                </p>
              </div>
            </div>

            {/* 3 Top Tabs */}
            <div className="flex flex-wrap gap-2 border-t border-white/8 pt-4">
              <button
                type="button"
                onClick={() => setActiveTab('directory')}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-extrabold transition ${
                  activeTab === 'directory'
                    ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B] shadow-[0_6px_18px_rgba(0,212,255,0.28)]'
                    : 'border-white/12 bg-[#05070B] text-[#A6B4C8] hover:border-[#00D4FF]/50 hover:text-[#F4F7FA]'
                }`}
              >
                <Certificate size={15} weight={activeTab === 'directory' ? 'fill' : 'bold'} />
                <span>{t('refs.tabDirectory')}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('apply')}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-extrabold transition ${
                  activeTab === 'apply'
                    ? 'border-[#FFB020] bg-[#FFB020] text-[#05070B] shadow-[0_6px_18px_rgba(255,176,32,0.28)]'
                    : 'border-white/12 bg-[#05070B] text-[#A6B4C8] hover:border-[#FFB020]/50 hover:text-[#F4F7FA]'
                }`}
              >
                <GraduationCap size={15} weight={activeTab === 'apply' ? 'fill' : 'bold'} />
                <span>{t('refs.tabApply')}</span>
                {myDashboard && myDashboard.incomingBookings.filter((b) => b.status === 'PENDING').length > 0 && (
                  <span className="font-mono-num rounded-full bg-[#FF3B5C] px-1.5 py-0.5 text-[10px] font-black text-white">
                    {myDashboard.incomingBookings.filter((b) => b.status === 'PENDING').length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('tools')}
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-extrabold transition ${
                  activeTab === 'tools'
                    ? 'border-[#10B981] bg-[#10B981] text-[#05070B] shadow-[0_6px_18px_rgba(16,185,129,0.28)]'
                    : 'border-white/12 bg-[#05070B] text-[#A6B4C8] hover:border-[#10B981]/50 hover:text-[#F4F7FA]'
                }`}
              >
                <Wrench size={15} weight={activeTab === 'tools' ? 'fill' : 'bold'} />
                <span>{t('refs.tabTools')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: CERTIFIED REFEREE DIRECTORY & WITNESS BOOKING                  */}
      {/* ===================================================================== */}
      {activeTab === 'directory' && (
        <div className="mx-auto max-w-[1400px] px-4 pb-8 sm:px-8 space-y-6">
          {/* Apple 3.1.3(e) & Non-Custodial Direct Settlement Transparent Info Strip */}
          <div className="flex items-start gap-3 rounded-2xl border border-[#10B981]/40 bg-[#10B981]/10 px-4 py-3.5 text-xs">
            <ShieldCheck size={18} weight="fill" className="mt-0.5 shrink-0 text-[#10B981]" />
            <div className="space-y-0.5">
              <div className="font-bold text-[#10B981]">
                {t('refs.complianceTitle')}
              </div>
              <p className="leading-relaxed text-[#A6B4C8]">
                {t('refs.complianceDesc')}
              </p>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="bezel-card rounded-3xl p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {LEVEL_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMinLevelFilter(opt.id)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                      minLevelFilter === opt.id
                        ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                        : 'border-white/12 bg-[#05070B] text-[#A6B4C8] hover:border-[#00D4FF]/50 hover:text-[#F4F7FA]'
                    }`}
                  >
                    {opt.id === 'ALL' ? t('refs.allLevels') : certLabel(opt.id)}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/12 bg-[#05070B] px-3.5 py-1.5 text-xs font-semibold text-[#F4F7FA]">
                  <input
                    type="checkbox"
                    checked={availableOnly}
                    onChange={(e) => setAvailableOnly(e.target.checked)}
                    className="accent-[#10B981]"
                  />
                  <span>{t('refs.availableOnly')}</span>
                </label>

                <div className="relative flex-1 sm:w-60 sm:flex-none">
                  <MagnifyingGlass
                    size={14}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E7E94]"
                  />
                  <input
                    value={districtFilter}
                    onChange={(e) => setDistrictFilter(e.target.value)}
                    placeholder={t('refs.districtPlaceholder')}
                    className="w-full rounded-full border border-white/14 bg-[#05070B] py-2 pl-9 pr-4 text-xs text-[#F4F7FA] placeholder:text-[#6E7E94] focus:border-[#00D4FF] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-semibold text-[#6E7E94]">{t('refs.popularDistricts')}</span>
              {DISTRICT_QUICK_CHIPS.map((chip) => {
                const isAll = chip === '全部';
                const active = isAll ? districtFilter === '' : districtFilter === chip;
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setDistrictFilter(isAll ? '' : chip)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                      active
                        ? 'border-[#FFB020] bg-[#FFB020]/18 text-[#FFB020]'
                        : 'border-white/10 bg-[#05070B] text-[#8B97A8] hover:text-[#F4F7FA]'
                    }`}
                  >
                    {isAll ? t('common.all') : chip}
                  </button>
                );
              })}
            </div>
          </div>

          {directoryError && (
            <div className="rounded-2xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/10 px-4 py-3 text-xs text-[#FF3B5C]">
              {directoryError}
            </div>
          )}

          {directoryLoading ? (
            <div className="bezel-card rounded-3xl py-12 text-center font-mono-num text-xs text-[#00D4FF]">
              {t('refs.loadingDir')}
            </div>
          ) : referees.length === 0 ? (
            <div className="bezel-card rounded-3xl py-12 text-center text-xs text-[#8B97A8]">
              {t('refs.emptyDir')}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {referees.map((ref) => {
                const certMeta = CERT_LEVEL_META[ref.certLevel];
                const disputePct = (ref.disputeRate * 100).toFixed(1);
                return (
                  <div
                    key={ref.bladerId}
                    className="bezel-card flex flex-col justify-between gap-4 rounded-3xl p-5 transition hover:-translate-y-0.5 hover:border-[#00D4FF]/40"
                  >
                    <div className="space-y-3.5">
                      {/* Level & Availability Badges */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${certMeta.badgeClass}`}
                        >
                          <SealCheck size={13} weight="fill" />
                          <span>{certLabel(ref.certLevel)}</span>
                        </span>

                        {ref.rateCard.availableForWitness ? (
                          <span className="rounded-full border border-[#10B981]/40 bg-[#10B981]/12 px-2.5 py-0.5 text-[10px] font-bold text-[#10B981]">
                            {t('refs.statusAvailable')}
                          </span>
                        ) : (
                          <span className="rounded-full border border-white/14 bg-white/5 px-2.5 py-0.5 text-[10px] font-bold text-[#8B97A8]">
                            {t('refs.statusUnavailable')}
                          </span>
                        )}
                      </div>

                      {/* Identity & Club Affiliation */}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onNavigate(`/u/${ref.handle}`)}
                            className="font-display text-xl font-extrabold text-[#F4F7FA] hover:text-[#00D4FF]"
                          >
                            {ref.displayName}
                          </button>
                          <span className="font-mono-num text-xs text-[#8B97A8]">
                            @{ref.handle}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                          {ref.primaryClubName ? (
                            <button
                              type="button"
                              onClick={() =>
                                ref.primaryClubId && onNavigate(`/clubs/${ref.primaryClubId}`)
                              }
                              className="rounded-full border border-white/12 bg-[#05070B] px-2.5 py-0.5 text-[#A6B4C8] hover:border-[#00D4FF]/45 hover:text-[#00D4FF]"
                            >
                              主俱樂部：[{ref.primaryClubTag}] {ref.primaryClubName}
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/45 bg-[#10B981]/12 px-2.5 py-0.5 font-bold text-[#10B981]">
                              <ShieldCheck size={11} weight="fill" />
                              <span>獨立無球會隸屬 · 零球會 COI</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Verified Track Record Metrics */}
                      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-white/8 bg-[#05070B] p-3 text-center font-mono-num">
                        <div>
                          <div className="text-base font-black text-[#00D4FF]">
                            {ref.officiatedMatches}
                          </div>
                          <div className="text-[10px] text-[#8B97A8]">實績執裁場次</div>
                        </div>
                        <div>
                          <div className="text-base font-black text-[#F4F7FA]">
                            {ref.officiatedTournaments}
                          </div>
                          <div className="text-[10px] text-[#8B97A8]">執裁賽事數</div>
                        </div>
                        <div>
                          <div
                            className={`text-base font-black ${
                              ref.disputeRate <= 0.05 ? 'text-[#10B981]' : 'text-[#FFB020]'
                            }`}
                          >
                            {disputePct}%
                          </div>
                          <div className="text-[10px] text-[#8B97A8]">爭議率</div>
                        </div>
                      </div>

                      {/* Districts & Languages */}
                      <div className="space-y-1.5 text-[11px]">
                        <div className="flex flex-wrap gap-1.5">
                          {ref.districts.map((d) => (
                            <span
                              key={d}
                              className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-[#05070B] px-2.5 py-0.5 text-[#A6B4C8]"
                            >
                              <MapPin size={10} className="text-[#00D4FF]" />
                              <span>{d}</span>
                            </span>
                          ))}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-[#8B97A8]">
                          <span>語言：</span>
                          {ref.languages.map((l) => (
                            <span
                              key={l}
                              className="font-mono-num rounded bg-white/8 px-1.5 py-0.5 text-[10px] text-[#A6B4C8]"
                            >
                              {l}
                            </span>
                          ))}
                        </div>
                      </div>

                      {ref.bio && (
                        <p className="line-clamp-2 text-xs leading-relaxed text-[#A6B4C8]">
                          {ref.bio}
                        </p>
                      )}

                      {/* Transparent Rate Card */}
                      <div className="rounded-2xl border border-[#FFB020]/30 bg-[#FFB020]/8 p-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#FFB020]">
                            <CurrencyDollar size={13} weight="fill" />
                            <span>公開出場費價目表</span>
                          </span>
                          <span className="font-mono-num text-sm font-black text-[#F4F7FA]">
                            {formatRateCard(ref.rateCard, locale)}
                          </span>
                        </div>
                        {ref.rateCard.travelNote && (
                          <p className="text-[11px] text-[#A6B4C8]">{ref.rateCard.travelNote}</p>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!ref.rateCard.availableForWitness}
                      onClick={() =>
                        requireAuth(
                          () => {
                            void openWitnessBookingModal(ref);
                          },
                          {
                            title: '登入以預約見證裁判',
                            subtitle: `驗證 Blader 帳號後即可預約 ${ref.displayName} 擔任獨立見證裁判。`,
                          },
                        )
                      }
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#00D4FF] py-2.5 text-xs font-extrabold text-[#05070B] shadow-[0_8px_20px_rgba(0,212,255,0.22)] transition hover:bg-[#3CE0FF] disabled:opacity-45"
                    >
                      <Handshake size={16} weight="bold" />
                      <span>
                        {ref.rateCard.availableForWitness ? '預約見證比賽' : '目前暫停預約'}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: BECOME A REFEREE / MY REFEREE DASHBOARD                        */}
      {/* ===================================================================== */}
      {activeTab === 'apply' && (
        <div className="mx-auto max-w-[1400px] px-4 pb-8 sm:px-8 space-y-6">
          {!user ? (
            <div className="bezel-card rounded-3xl p-10 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#FFB020]/45 bg-[#FFB020]/14 text-[#FFB020]">
                <GraduationCap size={26} weight="fill" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-2xl font-extrabold text-[#F4F7FA]">
                  {t('refs.loggedOutTitle')}
                </h2>
                <p className="mx-auto max-w-lg text-xs leading-relaxed text-[#A6B4C8]">
                  {t('refs.loggedOutSub')}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  openAuthModal({
                    title: t('refs.loggedOutTitle'),
                    subtitle: t('refs.loggedOutSub'),
                  })
                }
                className="inline-flex items-center gap-2 rounded-full bg-[#FFB020] px-6 py-2.5 text-xs font-extrabold text-[#05070B] hover:opacity-95"
              >
                <SignIn size={15} weight="bold" />
                <span>{t('refs.loginNowBtn')}</span>
              </button>
            </div>
          ) : (
            <>
              {dashboardFeedback && (
                <div
                  className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold ${
                    dashboardFeedback.tone === 'success'
                      ? 'border-[#10B981]/45 bg-[#10B981]/12 text-[#10B981]'
                      : 'border-[#FF3B5C]/45 bg-[#FF3B5C]/12 text-[#FF3B5C]'
                  }`}
                >
                  <span>{dashboardFeedback.text}</span>
                  <button type="button" onClick={() => setDashboardFeedback(null)}>
                    <X size={14} />
                  </button>
                </div>
              )}

              {dashboardError && (
                <div className="rounded-2xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/10 px-4 py-3 text-xs text-[#FF3B5C]">
                  {dashboardError}
                </div>
              )}

              {/* Quiz Result Banner */}
              {applyResult && (
                <div
                  className={`rounded-3xl border p-5 space-y-2 ${
                    applyResult.quizResult.passed
                      ? 'border-[#10B981]/50 bg-[#10B981]/12'
                      : 'border-[#FFB020]/50 bg-[#FFB020]/12'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-extrabold text-[#F4F7FA]">
                      {applyResult.quizResult.passed ? (
                        <CheckCircle size={20} weight="fill" className="text-[#10B981]" />
                      ) : (
                        <WarningCircle size={20} weight="fill" className="text-[#FFB020]" />
                      )}
                      <span>
                        官方規則測驗評分：{applyResult.quizResult.scorePct}%（答對{' '}
                        {applyResult.quizResult.correctCount} /{' '}
                        {applyResult.quizResult.totalQuestions} 題）
                      </span>
                    </div>
                    <span
                      className={`rounded-full border px-3 py-0.5 text-xs font-extrabold ${CERT_LEVEL_META[applyResult.profile.certLevel].badgeClass}`}
                    >
                      系統核定等級：{CERT_LEVEL_META[applyResult.profile.certLevel].label}
                    </span>
                  </div>
                  <p className="text-xs text-[#A6B4C8]">
                    {applyResult.quizResult.passed
                      ? '恭喜通過官方規則認證測驗（費用 HK$0）！你的認證裁判證件與公開價目表已即時上架至認證裁判名錄。'
                      : '尚未達 80% 及格門檻（至少答對 4/5 題）。你可以隨時免費重考測驗，或透過累積實績場次晉級！'}
                  </p>
                </div>
              )}

              {dashboardLoading ? (
                <div className="bezel-card rounded-3xl py-12 text-center font-mono-num text-xs text-[#00D4FF]">
                  載入個人裁判資料中...
                </div>
              ) : (
                <>
                  {/* EXISTING REFEREE PROFILE DASHBOARD */}
                  {myDashboard?.profile && !showQuizRetake && (
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                      {/* Left: Certified Referee ID Card + Progression Bars */}
                      <div className="space-y-6 lg:col-span-7">
                        <div className="bezel-outer">
                          <div className="bezel-inner p-6 space-y-5">
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-0.5 text-xs font-extrabold ${CERT_LEVEL_META[myDashboard.profile.certLevel].badgeClass}`}
                                  >
                                    <SealCheck size={14} weight="fill" />
                                    <span>
                                      {certLabel(myDashboard.profile.certLevel)}
                                    </span>
                                  </span>
                                  <span
                                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                                      myDashboard.profile.isActiveWithin12Months
                                        ? 'border-[#10B981]/45 bg-[#10B981]/12 text-[#10B981]'
                                        : 'border-[#FFB020]/45 bg-[#FFB020]/12 text-[#FFB020]'
                                    }`}
                                  >
                                    {myDashboard.profile.isActiveWithin12Months
                                      ? '12 個月活躍有效'
                                      : '待累積近 12 個月執裁紀錄'}
                                  </span>
                                </div>
                                <h2 className="font-display text-2xl font-extrabold text-[#F4F7FA]">
                                  {myDashboard.profile.displayName}{' '}
                                  <span className="font-mono-num text-sm font-semibold text-[#8B97A8]">
                                    @{myDashboard.profile.handle}
                                  </span>
                                </h2>
                                <p className="text-xs text-[#A6B4C8]">
                                  官方裁判證件編號：REF-{myDashboard.profile.bladerId.toUpperCase()} ·
                                  測驗成績 {myDashboard.profile.quizScorePct}% · 認證費用 HK$0
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={() => {
                                  setApplyDistricts(myDashboard.profile?.districts ?? []);
                                  setApplyLanguages(myDashboard.profile?.languages ?? ['zh-HK']);
                                  setApplyBio(myDashboard.profile?.bio ?? '');
                                  setShowQuizRetake(true);
                                }}
                                className="rounded-full border border-white/14 bg-[#05070B] px-3.5 py-1.5 text-[11px] font-bold text-[#A6B4C8] hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                              >
                                重考測驗 / 編輯資歷
                              </button>
                            </div>

                            {/* Verified Track Record Grid */}
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono-num">
                              <div className="rounded-2xl border border-white/10 bg-[#05070B] p-3.5 text-center">
                                <div className="text-2xl font-black text-[#00D4FF]">
                                  {myDashboard.profile.officiatedMatches}
                                </div>
                                <div className="text-[10px] text-[#8B97A8]">已核驗執裁場次</div>
                              </div>
                              <div className="rounded-2xl border border-white/10 bg-[#05070B] p-3.5 text-center">
                                <div className="text-2xl font-black text-[#F4F7FA]">
                                  {myDashboard.profile.officiatedTournaments}
                                </div>
                                <div className="text-[10px] text-[#8B97A8]">執裁賽事數</div>
                              </div>
                              <div className="rounded-2xl border border-white/10 bg-[#05070B] p-3.5 text-center">
                                <div className="text-2xl font-black text-[#FFB020]">
                                  {myDashboard.profile.headJudgeEvents}
                                </div>
                                <div className="text-[10px] text-[#8B97A8]">擔任主裁場次</div>
                              </div>
                              <div className="rounded-2xl border border-white/10 bg-[#05070B] p-3.5 text-center">
                                <div className="text-2xl font-black text-[#10B981]">
                                  {(myDashboard.profile.disputeRate * 100).toFixed(1)}%
                                </div>
                                <div className="text-[10px] text-[#8B97A8]">
                                  爭議率 ({myDashboard.profile.disputedMatches} 宗)
                                </div>
                              </div>
                            </div>

                            {/* Progression Bar toward Next Cert Level */}
                            <div className="rounded-2xl border border-[#00D4FF]/30 bg-[#05070B] p-4 space-y-3.5">
                              {myDashboard.profile.nextLevelProgress.nextLevel ? (
                                <>
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#00D4FF]">
                                      <Sparkle size={14} weight="fill" />
                                      <span>
                                        晉級下一級進度：目標{' '}
                                        {
                                          CERT_LEVEL_META[
                                            myDashboard.profile.nextLevelProgress.nextLevel
                                          ].label
                                        }
                                      </span>
                                    </span>
                                    <span className="text-[11px] text-[#8B97A8]">
                                      全由伺服器依真實完賽紀錄自動核定
                                    </span>
                                  </div>

                                  {myDashboard.profile.nextLevelProgress.nextLevel ===
                                    'L3_WITNESS' && (
                                    <div className="space-y-2.5">
                                      <ProgressMetricRow
                                        label="已核驗執裁場次（需 ≥ 30 場）"
                                        current={myDashboard.profile.officiatedMatches}
                                        target={30}
                                        unit="場"
                                        met={myDashboard.profile.officiatedMatches >= 30}
                                      />
                                      <ProgressMetricRow
                                        label="執裁正式賽事數（需 ≥ 5 場）"
                                        current={myDashboard.profile.officiatedTournaments}
                                        target={5}
                                        unit="場"
                                        met={myDashboard.profile.officiatedTournaments >= 5}
                                      />
                                      <ProgressMetricRow
                                        label="主裁判經歷（需 ≥ 2 場）"
                                        current={myDashboard.profile.headJudgeEvents}
                                        target={2}
                                        unit="場"
                                        met={myDashboard.profile.headJudgeEvents >= 2}
                                      />
                                    </div>
                                  )}

                                  {myDashboard.profile.nextLevelProgress.nextLevel ===
                                    'L2_HEAD' && (
                                    <div className="space-y-2.5">
                                      <ProgressMetricRow
                                        label="已核驗執裁場次（需 ≥ 12 場）"
                                        current={myDashboard.profile.officiatedMatches}
                                        target={12}
                                        unit="場"
                                        met={myDashboard.profile.officiatedMatches >= 12}
                                      />
                                      <ProgressMetricRow
                                        label="執裁正式賽事數（需 ≥ 2 場）"
                                        current={myDashboard.profile.officiatedTournaments}
                                        target={2}
                                        unit="場"
                                        met={myDashboard.profile.officiatedTournaments >= 2}
                                      />
                                    </div>
                                  )}

                                  {myDashboard.profile.nextLevelProgress.nextLevel ===
                                    'L1_TABLE' && (
                                    <div className="space-y-2.5">
                                      <ProgressMetricRow
                                        label="官方規則測驗分數（需 ≥ 80%）"
                                        current={myDashboard.profile.quizScorePct}
                                        target={80}
                                        unit="%"
                                        met={myDashboard.profile.quizScorePct >= 80}
                                      />
                                      <ProgressMetricRow
                                        label="或完成 3 場實績執裁"
                                        current={myDashboard.profile.officiatedMatches}
                                        target={3}
                                        unit="場"
                                        met={myDashboard.profile.officiatedMatches >= 3}
                                      />
                                    </div>
                                  )}

                                  {myDashboard.profile.nextLevelProgress.unmetRequirements.length >
                                    0 && (
                                    <div className="border-t border-white/8 pt-2.5 space-y-1">
                                      <div className="text-[11px] font-semibold text-[#8B97A8]">
                                        尚待達成條件：
                                      </div>
                                      <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[#A6B4C8]">
                                        {myDashboard.profile.nextLevelProgress.unmetRequirements.map(
                                          (reqText, idx) => (
                                            <li key={idx}>{reqText}</li>
                                          ),
                                        )}
                                      </ul>
                                    </div>
                                  )}
                                </>
                              ) : (
                                <div className="flex items-center gap-2 text-xs font-bold text-[#FFB020]">
                                  <SealCheck size={16} weight="fill" />
                                  <span>
                                    已達最高級別 L3 認證見證裁判！持續保持近 12 個月活躍執裁即可維持認證資格。
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Right: Editable Rate Card Form */}
                      <div className="lg:col-span-5">
                        <form
                          onSubmit={handleSaveRateCard}
                          className="bezel-card rounded-3xl p-6 space-y-4"
                        >
                          <div>
                            <h3 className="flex items-center gap-2 font-display text-lg font-bold text-[#F4F7FA]">
                              <CurrencyDollar size={18} weight="fill" className="text-[#FFB020]" />
                              <span>{t('refs.rateCardTitle')}</span>
                            </h3>
                            <p className="mt-0.5 text-xs text-[#8B97A8]">
                              {t('refs.rateCardSub')}
                            </p>
                          </div>

                          <div className="space-y-3">
                            <div className="space-y-1">
                              <label className="text-xs font-semibold text-[#F4F7FA]">
                                計費方式
                              </label>
                              <select
                                value={rateCardForm.billingUnit}
                                onChange={(e) =>
                                  setRateCardForm((f) => ({
                                    ...f,
                                    billingUnit: e.target.value as RefereeBillingUnit,
                                  }))
                                }
                                className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA]"
                              >
                                <option value="PER_EVENT">按場計費 (HK$ / 場)</option>
                                <option value="HOURLY">按小時計費 (HK$ / 小時)</option>
                                <option value="NEGOTIABLE">現場面議 (NEGOTIABLE)</option>
                              </select>
                            </div>

                            {rateCardForm.billingUnit !== 'NEGOTIABLE' && (
                              <div className="space-y-1">
                                <label className="text-xs font-semibold text-[#F4F7FA]">
                                  參考金額 (HK$)
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={5000}
                                  value={rateCardForm.amountHkd}
                                  onChange={(e) =>
                                    setRateCardForm((f) => ({
                                      ...f,
                                      amountHkd: Math.max(0, Number(e.target.value) || 0),
                                    }))
                                  }
                                  className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-sm font-bold text-[#FFB020]"
                                />
                              </div>
                            )}

                            <div className="space-y-1">
                              <label className="text-xs font-semibold text-[#F4F7FA]">
                                交通補貼 / 線下結算說明
                              </label>
                              <textarea
                                rows={2}
                                value={rateCardForm.travelNote}
                                onChange={(e) =>
                                  setRateCardForm((f) => ({ ...f, travelNote: e.target.value }))
                                }
                                placeholder="例如：九龍區免車馬費，現場 PayMe / FPS 結算"
                                className="w-full rounded-xl border border-white/14 bg-[#05070B] p-3 text-xs text-[#F4F7FA]"
                              />
                            </div>

                            <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-white/10 bg-[#05070B] px-3.5 py-2.5 text-xs font-semibold text-[#F4F7FA]">
                              <input
                                type="checkbox"
                                checked={rateCardForm.availableForWitness}
                                onChange={(e) =>
                                  setRateCardForm((f) => ({
                                    ...f,
                                    availableForWitness: e.target.checked,
                                  }))
                                }
                                className="accent-[#10B981]"
                              />
                              <span>開放接受社群賽事與 1v1 見證預約</span>
                            </label>
                          </div>

                          <button
                            type="submit"
                            disabled={rateCardBusy}
                            className="w-full rounded-full bg-[#00D4FF] py-2.5 text-xs font-extrabold text-[#05070B] hover:bg-[#3CE0FF] disabled:opacity-50"
                          >
                            {rateCardBusy ? '更新中...' : '儲存出場費價目表'}
                          </button>
                        </form>
                      </div>
                    </div>
                  )}

                  {/* FREE OFFICIAL REFEREE QUIZ & APPLICATION FORM */}
                  {(!myDashboard?.profile || showQuizRetake) && quizData && (
                    <div className="bezel-outer">
                      <form
                        onSubmit={handleApplyReferee}
                        className="bezel-inner p-6 sm:p-8 space-y-6"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/45 bg-[#10B981]/14 px-3 py-1 text-[11px] font-bold text-[#10B981]">
                              <GraduationCap size={14} weight="fill" />
                              <span>
                                認證費用 HK$0（100% 免費） · 達 {quizData.passThresholdPct}% 即獲頒
                                L1 桌裁
                              </span>
                            </div>
                            <h2 className="font-display mt-2.5 text-2xl font-extrabold text-[#F4F7FA]">
                              官方 Beyblade X 裁判規則認證測驗（共 {quizData.totalQuestions} 題）
                            </h2>
                            <p className="mt-1 text-xs text-[#A6B4C8]">
                              涵蓋得分規則、3on3 牌組零重複、合法 Overkill 記分、自爆跌袋判決與利益衝突迴避（COI）。答對 4 題以上即由系統自動核發 L1 認證桌裁資格。
                            </p>
                          </div>
                          {showQuizRetake && (
                            <button
                              type="button"
                              onClick={() => setShowQuizRetake(false)}
                              className="rounded-full border border-white/14 px-4 py-1.5 text-xs text-[#A6B4C8]"
                            >
                              返回我的裁判證件
                            </button>
                          )}
                        </div>

                        {/* 5 Quiz Questions */}
                        <div className="space-y-4">
                          {quizData.questions.map((q, qIdx) => (
                            <div
                              key={q.id}
                              className="rounded-2xl border border-white/10 bg-[#05070B] p-4 sm:p-5 space-y-3"
                            >
                              <div className="flex items-start gap-2.5">
                                <span className="font-mono-num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#00D4FF]/15 text-xs font-black text-[#00D4FF]">
                                  {qIdx + 1}
                                </span>
                                <div className="text-sm font-bold leading-relaxed text-[#F4F7FA]">
                                  {q.promptZh}
                                </div>
                              </div>
                              <div className="grid grid-cols-1 gap-2 pl-0 sm:pl-8">
                                {q.optionsZh.map((opt, oIdx) => {
                                  const selected = quizAnswers[qIdx] === oIdx;
                                  return (
                                    <label
                                      key={oIdx}
                                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs transition ${
                                        selected
                                          ? 'border-[#00D4FF] bg-[#00D4FF]/14 text-[#F4F7FA] font-semibold'
                                          : 'border-white/10 bg-[#0B0F17] text-[#A6B4C8] hover:border-white/25'
                                      }`}
                                    >
                                      <input
                                        type="radio"
                                        name={`quiz-${q.id}`}
                                        checked={selected}
                                        onChange={() =>
                                          setQuizAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                                        }
                                        className="mt-0.5 accent-[#00D4FF]"
                                      />
                                      <span>{opt}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Profile & Initial Rate Card Fields */}
                        <div className="grid grid-cols-1 gap-5 border-t border-white/8 pt-5 lg:grid-cols-2">
                          <div className="space-y-4">
                            <div className="space-y-2">
                              <label className="text-xs font-bold text-[#F4F7FA]">
                                可支援執裁分區 *
                              </label>
                              <div className="flex flex-wrap gap-1.5">
                                {APPLY_DISTRICT_PRESETS.map((d) => {
                                  const active = applyDistricts.includes(d);
                                  return (
                                    <button
                                      key={d}
                                      type="button"
                                      onClick={() => toggleDistrictPreset(d)}
                                      className={`rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                                        active
                                          ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                                          : 'border-white/12 bg-[#05070B] text-[#A6B4C8]'
                                      }`}
                                    >
                                      {d}
                                    </button>
                                  );
                                })}
                              </div>
                              <input
                                value={customDistrict}
                                onChange={(e) => setCustomDistrict(e.target.value)}
                                placeholder="其他自訂分區（選填，例如：荃灣 Tsuen Wan）"
                                className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA]"
                              />
                            </div>

                            <div className="space-y-2">
                              <label className="text-xs font-bold text-[#F4F7FA]">執裁語言 *</label>
                              <div className="flex flex-wrap gap-1.5">
                                {LANGUAGE_OPTIONS.map((lang) => {
                                  const active = applyLanguages.includes(lang.id);
                                  return (
                                    <button
                                      key={lang.id}
                                      type="button"
                                      onClick={() => toggleLanguage(lang.id)}
                                      className={`rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                                        active
                                          ? 'border-[#10B981] bg-[#10B981]/20 text-[#10B981]'
                                          : 'border-white/12 bg-[#05070B] text-[#A6B4C8]'
                                      }`}
                                    >
                                      {lang.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <label className="text-xs font-bold text-[#F4F7FA]">
                                裁判自我介紹（選填）
                              </label>
                              <textarea
                                rows={3}
                                value={applyBio}
                                onChange={(e) => setApplyBio(e.target.value)}
                                placeholder="簡述你的 Beyblade X 參賽或執裁經驗..."
                                className="w-full rounded-xl border border-white/14 bg-[#05070B] p-3 text-xs text-[#F4F7FA]"
                              />
                            </div>
                          </div>

                          <div className="rounded-2xl border border-white/10 bg-[#05070B] p-5 space-y-3.5">
                            <div className="text-xs font-bold text-[#FFB020]">
                              初始公開出場費價目表（線下直付 · 平台零抽成）
                            </div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              <div className="space-y-1">
                                <label className="text-xs font-semibold text-[#A6B4C8]">
                                  計費單位
                                </label>
                                <select
                                  value={applyRateCard.billingUnit}
                                  onChange={(e) =>
                                    setApplyRateCard((r) => ({
                                      ...r,
                                      billingUnit: e.target.value as RefereeBillingUnit,
                                    }))
                                  }
                                  className="w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs text-[#F4F7FA]"
                                >
                                  <option value="PER_EVENT">按場 (HK$ / 場)</option>
                                  <option value="HOURLY">按小時 (HK$ / 小時)</option>
                                  <option value="NEGOTIABLE">現場面議</option>
                                </select>
                              </div>
                              {applyRateCard.billingUnit !== 'NEGOTIABLE' && (
                                <div className="space-y-1">
                                  <label className="text-xs font-semibold text-[#A6B4C8]">
                                    參考金額 (HK$)
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={5000}
                                    value={applyRateCard.amountHkd}
                                    onChange={(e) =>
                                      setApplyRateCard((r) => ({
                                        ...r,
                                        amountHkd: Math.max(0, Number(e.target.value) || 0),
                                      }))
                                    }
                                    className="font-mono-num w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs font-bold text-[#FFB020]"
                                  />
                                </div>
                              )}
                            </div>
                            <div className="space-y-1">
                              <label className="text-xs font-semibold text-[#A6B4C8]">
                                車馬費與結算備註
                              </label>
                              <input
                                value={applyRateCard.travelNote}
                                onChange={(e) =>
                                  setApplyRateCard((r) => ({ ...r, travelNote: e.target.value }))
                                }
                                className="w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs text-[#F4F7FA]"
                              />
                            </div>
                            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#F4F7FA]">
                              <input
                                type="checkbox"
                                checked={applyRateCard.availableForWitness}
                                onChange={(e) =>
                                  setApplyRateCard((r) => ({
                                    ...r,
                                    availableForWitness: e.target.checked,
                                  }))
                                }
                                className="accent-[#10B981]"
                              />
                              <span>通過測驗後立即開放接受見證預約</span>
                            </label>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-3 border-t border-white/8 pt-4">
                          <button
                            type="submit"
                            disabled={applyBusy}
                            className="inline-flex items-center gap-2 rounded-full bg-[#FFB020] px-6 py-2.5 text-xs font-extrabold text-[#05070B] shadow-[0_8px_24px_rgba(255,176,32,0.28)] hover:opacity-95 disabled:opacity-50"
                          >
                            <GraduationCap size={16} weight="fill" />
                            <span>{applyBusy ? '系統評分核定中...' : '送出測驗並免費申請認證'}</span>
                          </button>
                        </div>
                      </form>
                    </div>
                  )}

                  {/* WITNESS BOOKINGS MANAGEMENT (Incoming + Outgoing) */}
                  {myDashboard && (
                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                      {/* Incoming Witness Bookings */}
                      <div className="bezel-card rounded-3xl p-6 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="flex items-center gap-2 font-display text-lg font-bold text-[#F4F7FA]">
                            <CalendarCheck size={19} weight="fill" className="text-[#10B981]" />
                            <span>收到的見證預約 ({myDashboard.incomingBookings.length})</span>
                          </h3>
                        </div>

                        {myDashboard.incomingBookings.length > 0 ? (
                          <div className="space-y-3">
                            {myDashboard.incomingBookings.map((b) =>
                              renderBookingCard(b, 'incoming'),
                            )}
                          </div>
                        ) : (
                          <div className="rounded-2xl border border-dashed border-white/12 bg-[#05070B] py-10 text-center text-xs text-[#6E7E94]">
                            目前尚無收到的見證預約。
                          </div>
                        )}
                      </div>

                      {/* Outgoing Witness Bookings */}
                      <div className="bezel-card rounded-3xl p-6 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="flex items-center gap-2 font-display text-lg font-bold text-[#F4F7FA]">
                            <Handshake size={19} weight="fill" className="text-[#00D4FF]" />
                            <span>我發起的見證預約 ({myDashboard.outgoingBookings.length})</span>
                          </h3>
                          <button
                            type="button"
                            onClick={() => setActiveTab('directory')}
                            className="text-xs font-bold text-[#00D4FF] hover:underline"
                          >
                            + 預約新裁判
                          </button>
                        </div>

                        {myDashboard.outgoingBookings.length > 0 ? (
                          <div className="space-y-3">
                            {myDashboard.outgoingBookings.map((b) =>
                              renderBookingCard(b, 'outgoing'),
                            )}
                          </div>
                        ) : (
                          <div className="rounded-2xl border border-dashed border-white/12 bg-[#05070B] py-10 text-center text-xs text-[#6E7E94]">
                            你尚未發起過獨立裁判見證預約。可於「認證裁判與見證約賽」挑選無利益衝突裁判！
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: EMBEDDED OFFLINE TOOLS VIEW                                    */}
      {/* ===================================================================== */}
      {activeTab === 'tools' && <ToolsView />}

      {/* ===================================================================== */}
      {/* WITNESS BOOKING MODAL                                                 */}
      {/* ===================================================================== */}
      {bookingReferee && (
        <div
          className="safe-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 backdrop-blur-md"
          onClick={() => setBookingReferee(null)}
        >
          <div
            className="bezel-outer my-auto max-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-2rem)] w-full max-w-xl overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleCreateBooking} className="bezel-inner p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${CERT_LEVEL_META[bookingReferee.certLevel].badgeClass}`}
                    >
                      {certLabel(bookingReferee.certLevel)}
                    </span>
                    <span className="font-mono-num text-xs font-bold text-[#FFB020]">
                      {formatRateCard(bookingReferee.rateCard, locale)}
                    </span>
                  </div>
                  <h2 className="mt-2 font-display text-xl font-extrabold text-[#F4F7FA]">
                    預約見證裁判：{bookingReferee.displayName} (@{bookingReferee.handle})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setBookingReferee(null)}
                  className="rounded-full border border-white/12 p-1.5 text-[#8B97A8] hover:text-[#F4F7FA]"
                >
                  <X size={15} />
                </button>
              </div>

              {/* Explicit COI Guardrail Warning */}
              <div className="flex items-start gap-2.5 rounded-2xl border border-[#FFB020]/40 bg-[#FFB020]/10 px-3.5 py-2.5 text-[11px] text-[#A6B4C8]">
                <ShieldWarning size={16} weight="fill" className="mt-0.5 shrink-0 text-[#FFB020]" />
                <span>
                  <strong className="text-[#FFB020]">COI 利益衝突自動審核：</strong>
                  系統會自動攔截本人參賽、主辦本人或同俱樂部裁判之利益衝突預約。
                </span>
              </div>

              {bookingSuccess ? (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-[#10B981]/45 bg-[#10B981]/12 p-4 space-y-1.5 text-xs">
                    <div className="flex items-center gap-2 font-extrabold text-[#10B981]">
                      <CheckCircle size={18} weight="fill" />
                      <span>已成功送出獨立見證預約！</span>
                    </div>
                    <div className="font-mono-num text-[#F4F7FA]">
                      預約單號：{bookingSuccess.bookingId} · 預估線下結算：
                      {bookingSuccess.quotedFeeHkd !== null
                        ? `HK$${bookingSuccess.quotedFeeHkd}`
                        : '現場面議'}
                    </div>
                    <p className="text-[#A6B4C8]">
                      待 {bookingSuccess.refereeDisplayName} 接受預約後，若綁定賽事將自動加入賽事見證裁判工作台。
                    </p>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setBookingReferee(null);
                        setActiveTab('apply');
                      }}
                      className="rounded-full bg-[#00D4FF] px-5 py-2 text-xs font-extrabold text-[#05070B]"
                    >
                      查看我的預約紀錄
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {bookingError && (
                    <div className="rounded-2xl border border-[#FF3B5C]/50 bg-[#FF3B5C]/12 p-3.5 text-xs text-[#FF3B5C] space-y-1">
                      <div className="flex items-center gap-1.5 font-extrabold">
                        <ShieldWarning size={15} weight="fill" />
                        <span>
                          {bookingError.code === 'WITNESS_COI_VIOLATION'
                            ? '預約已被 COI 防護規則攔截（409 WITNESS_COI_VIOLATION）'
                            : '預約提交失敗'}
                        </span>
                      </div>
                      <p className="leading-relaxed">{bookingError.message}</p>
                    </div>
                  )}

                  {/* Booking Kind Segmented Buttons */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setBookingForm((f) => ({ ...f, bookingKind: 'TOURNAMENT_WITNESS' }))
                      }
                      className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                        bookingForm.bookingKind === 'TOURNAMENT_WITNESS'
                          ? 'border-[#00D4FF] bg-[#00D4FF]/15 text-[#00D4FF]'
                          : 'border-white/12 bg-[#05070B] text-[#A6B4C8]'
                      }`}
                    >
                      賽事獨立見證 (Tournament)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setBookingForm((f) => ({ ...f, bookingKind: 'WITNESSED_CHALLENGE' }))
                      }
                      className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                        bookingForm.bookingKind === 'WITNESSED_CHALLENGE'
                          ? 'border-[#00D4FF] bg-[#00D4FF]/15 text-[#00D4FF]'
                          : 'border-white/12 bg-[#05070B] text-[#A6B4C8]'
                      }`}
                    >
                      1v1 個人見證挑戰賽
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {bookingForm.bookingKind === 'TOURNAMENT_WITNESS' ? (
                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-xs font-semibold text-[#F4F7FA]">
                          選擇現有賽事（選填，接受後自動綁定工作台）
                        </label>
                        <select
                          value={bookingForm.tournamentId}
                          onChange={(e) => {
                            const tid = e.target.value;
                            const found = tournamentOptions.find((t) => t.id === tid);
                            setBookingForm((f) => ({
                              ...f,
                              tournamentId: tid,
                              eventName: found ? found.name : f.eventName,
                              venue: found?.venueAddress || found?.city || f.venue,
                            }));
                          }}
                          className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA]"
                        >
                          <option value="">— 不綁定現有賽事（手動填寫賽事名稱）—</option>
                          {tournamentOptions.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name} ({t.city})
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-xs font-semibold text-[#F4F7FA]">
                          挑戰對手 @handle（選填）
                        </label>
                        <input
                          value={bookingForm.opponentHandle}
                          onChange={(e) =>
                            setBookingForm((f) => ({ ...f, opponentHandle: e.target.value }))
                          }
                          placeholder="例如：wanchai_yau"
                          className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA]"
                        />
                      </div>
                    )}

                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-xs font-semibold text-[#F4F7FA]">
                        賽事 / 見證名稱 *
                      </label>
                      <input
                        required
                        value={bookingForm.eventName}
                        onChange={(e) =>
                          setBookingForm((f) => ({ ...f, eventName: e.target.value }))
                        }
                        placeholder="例如：旺角週六 3on3 獨立見證對決"
                        className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA]"
                      />
                    </div>

                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-xs font-semibold text-[#F4F7FA]">比賽場地 *</label>
                      <input
                        required
                        value={bookingForm.venue}
                        onChange={(e) => setBookingForm((f) => ({ ...f, venue: e.target.value }))}
                        placeholder="例如：灣仔莊士敦道181號大有商場3樓"
                        className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#F4F7FA]">預約日期與時間 *</label>
                      <input
                        required
                        type="datetime-local"
                        value={bookingForm.scheduledAt}
                        onChange={(e) =>
                          setBookingForm((f) => ({ ...f, scheduledAt: e.target.value }))
                        }
                        className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA]"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-xs font-semibold text-[#F4F7FA]">預計時數（小時）</label>
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={bookingForm.estimatedHours}
                        onChange={(e) =>
                          setBookingForm((f) => ({
                            ...f,
                            estimatedHours: Math.max(1, Math.min(12, Number(e.target.value) || 1)),
                          }))
                        }
                        className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA]"
                      />
                    </div>

                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-xs font-semibold text-[#F4F7FA]">費用分擔方式</label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setBookingForm((f) => ({ ...f, feeSplitMode: 'SPLIT_50_50' }))
                          }
                          className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                            bookingForm.feeSplitMode === 'SPLIT_50_50'
                              ? 'border-[#10B981] bg-[#10B981]/14 text-[#10B981]'
                              : 'border-white/12 bg-[#05070B] text-[#A6B4C8]'
                          }`}
                        >
                          50/50 雙方平攤
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setBookingForm((f) => ({ ...f, feeSplitMode: 'HOST_PAID' }))
                          }
                          className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                            bookingForm.feeSplitMode === 'HOST_PAID'
                              ? 'border-[#10B981] bg-[#10B981]/14 text-[#10B981]'
                              : 'border-white/12 bg-[#05070B] text-[#A6B4C8]'
                          }`}
                        >
                          主辦方承擔
                        </button>
                      </div>
                    </div>

                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-xs font-semibold text-[#F4F7FA]">
                        備註（賽制 / 桌數 / 聯絡方式）
                      </label>
                      <textarea
                        rows={2}
                        value={bookingForm.notes}
                        onChange={(e) => setBookingForm((f) => ({ ...f, notes: e.target.value }))}
                        placeholder="例如：3on3 7分制長盤見證，現場 PayMe / 現金結算"
                        className="w-full rounded-xl border border-white/14 bg-[#05070B] p-3 text-xs text-[#F4F7FA]"
                      />
                    </div>
                  </div>

                  {/* Live Estimated HKD Quote */}
                  {estimatedQuote && (
                    <div className="rounded-2xl border border-[#00D4FF]/35 bg-[#00D4FF]/10 p-4 space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#A6B4C8]">
                          即時預估見證出場費（線下現場直付）：
                        </span>
                        <span className="font-mono-num text-lg font-black text-[#00D4FF]">
                          {estimatedQuote.label}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8B97A8]">
                        <span className="inline-flex items-center gap-1">
                          <Info size={12} className="text-[#00D4FF]" />
                          <span>FPS / PayMe / 現金直接結算 · 平台零託管零抽成</span>
                        </span>
                        {estimatedQuote.totalHkd !== null &&
                          bookingForm.feeSplitMode === 'SPLIT_50_50' && (
                            <span className="font-mono-num font-bold text-[#10B981]">
                              50/50 各付約 HK${estimatedQuote.perSideHkd}
                            </span>
                          )}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setBookingReferee(null)}
                      className="rounded-full border border-white/14 px-4 py-2 text-xs text-[#A6B4C8]"
                    >
                      取消
                    </button>
                    <button
                      type="submit"
                      disabled={bookingBusy}
                      className="rounded-full bg-[#00D4FF] px-5 py-2 text-xs font-extrabold text-[#05070B] hover:bg-[#3CE0FF] disabled:opacity-50"
                    >
                      {bookingBusy ? '校驗 COI 並送出中...' : '確認送出見證預約'}
                    </button>
                  </div>
                </>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
