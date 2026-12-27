import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowCounterClockwise,
  ArrowRight,
  ArrowUpRight,
  ArrowsClockwise,
  CalendarBlank,
  CaretDown,
  CaretUp,
  CheckSquare,
  Crown,
  EnvelopeSimple,
  MapPin,
  NavigationArrow,
  PlusCircle,
  ShieldCheck,
  Sparkle,
  Square,
  Ticket,
  Users,
  X,
} from '@phosphor-icons/react';
import { api } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';
import { useI18n, type AppLocale, type TranslationKey } from '../lib/i18n.tsx';
import { useTheme } from '../lib/theme.tsx';
import type {
  EventLifecycleBucket,
  EventSquareItem,
  MyManagedEventItem,
  MyRegisteredEventItem,
  MyTournamentsHubResponse,
} from '../lib/types.ts';

interface MyEventsViewProps {
  onNavigate: (path: string) => void;
}

interface ArchivedMetaEntry {
  tournamentId: string;
  scope: 'REGISTERED' | 'MANAGED';
  name: string;
  hiddenAt: string;
}

const BUCKET_ORDER: EventLifecycleBucket[] = ['IN_PROGRESS', 'UPCOMING_PREP', 'COMPLETED'];

const BUCKET_META_KEYS: Record<
  EventLifecycleBucket,
  { titleKey: TranslationKey; dotClass: string; descKey: TranslationKey }
> = {
  IN_PROGRESS: {
    titleKey: 'events.bucketLiveTitle',
    dotClass: 'bg-[#10B981] animate-pulse',
    descKey: 'events.bucketLiveDesc',
  },
  UPCOMING_PREP: {
    titleKey: 'events.bucketPrepTitle',
    dotClass: 'bg-[#38BDF8]',
    descKey: 'events.bucketPrepDesc',
  },
  COMPLETED: {
    titleKey: 'events.bucketDoneTitle',
    dotClass: 'bg-[#8FA1B9]',
    descKey: 'events.bucketDoneDesc',
  },
};

function formatClockHHmm(iso: string | null | undefined, locale: AppLocale): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

function formatEventDateTime(
  iso: string | null | undefined,
  fallbackCity: string | undefined,
  locale: AppLocale,
  t: (k: TranslationKey) => string,
): string {
  if (!iso) return fallbackCity ? `${fallbackCity} · ${t('common.timeTbd')}` : t('common.timeTbd');
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(locale, {
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

function formatStageLabel(
  entryStage: string | undefined,
  registrationMode: 'ADVANCE_SIGNUP' | 'ONSITE_WALKIN' | undefined,
  t: (k: TranslationKey) => string,
): string {
  const stageText = (() => {
    switch (entryStage) {
      case 'TIMED_RANKED_TO_TOPCUT':
        return t('events.stageTimedRanked');
      case 'ROUND_ROBIN':
        return t('events.stageRoundRobin');
      case 'DIRECT_ELIM':
        return t('events.stageDirectElim');
      default:
        return t('events.stageSwiss');
    }
  })();
  if (entryStage === 'TIMED_RANKED_TO_TOPCUT') {
    return stageText;
  }
  const modePrefix =
    registrationMode === 'ONSITE_WALKIN' ? t('events.modeWalkIn') : t('events.modeAdvance');
  return `${modePrefix} · ${stageText}`;
}

function buildDirectionsUrl(lat: number, lng: number, venueAddress?: string | null): string {
  if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${lat},${lng}`)}`;
  }
  if (venueAddress) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venueAddress)}`;
  }
  return 'https://www.google.com/maps';
}

function readArchivedMeta(bladerId: string): ArchivedMetaEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(`bxa_archived_events_${bladerId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ArchivedMetaEntry[]) : [];
  } catch {
    return [];
  }
}

function writeArchivedMeta(bladerId: string, entries: ArchivedMetaEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`bxa_archived_events_${bladerId}`, JSON.stringify(entries));
  } catch {
    // ignore storage limits
  }
}

const EVENTS_EXTRA_COPY: Record<
  AppLocale,
  {
    loadFailed: string;
    archivedNotice: (n: number) => string;
    archiveFailed: string;
    restoredNotice: (n: number) => string;
    restoreFailed: string;
    closeNoticeAria: string;
    roleTabsAria: string;
  }
> = {
  'zh-HK': {
    loadFailed: '載入賽事資料失敗',
    archivedNotice: (n) => `已歸檔 ${n} 場賽事（可隨時展開「恢復已歸檔」還原）。`,
    archiveFailed: '歸檔賽事失敗',
    restoredNotice: (n) => `已恢復 ${n} 場已歸檔賽事。`,
    restoreFailed: '恢復已歸檔賽事失敗',
    closeNoticeAria: '關閉提示',
    roleTabsAria: '我的賽事角色切換',
  },
  'zh-TW': {
    loadFailed: '載入賽事資料失敗',
    archivedNotice: (n) => `已封存 ${n} 場賽事（可隨時展開「恢復已封存」還原）。`,
    archiveFailed: '封存賽事失敗',
    restoredNotice: (n) => `已恢復 ${n} 場已封存賽事。`,
    restoreFailed: '恢復已封存賽事失敗',
    closeNoticeAria: '關閉提示',
    roleTabsAria: '我的賽事角色切換',
  },
  'zh-CN': {
    loadFailed: '加载赛事数据失败',
    archivedNotice: (n) => `已归档 ${n} 场赛事（可随时展开「恢复已归档」还原）。`,
    archiveFailed: '归档赛事失败',
    restoredNotice: (n) => `已恢复 ${n} 场已归档赛事。`,
    restoreFailed: '恢复已归档赛事失败',
    closeNoticeAria: '关闭提示',
    roleTabsAria: '我的赛事角色切换',
  },
  en: {
    loadFailed: 'Failed to load tournaments',
    archivedNotice: (n) => `Archived ${n} tournament(s). You can restore them anytime.`,
    archiveFailed: 'Failed to archive tournaments',
    restoredNotice: (n) => `Restored ${n} archived tournament(s).`,
    restoreFailed: 'Failed to restore archived tournaments',
    closeNoticeAria: 'Dismiss notice',
    roleTabsAria: 'My Events role switcher',
  },
  ja: {
    loadFailed: '大会データの読み込みに失敗しました',
    archivedNotice: (n) => `${n} 件の大会をアーカイブしました（いつでも復元可能）。`,
    archiveFailed: 'アーカイブに失敗しました',
    restoredNotice: (n) => `${n} 件のアーカイブ大会を復元しました。`,
    restoreFailed: '復元に失敗しました',
    closeNoticeAria: '通知を閉じる',
    roleTabsAria: 'マイ大会の役割切替',
  },
  th: {
    loadFailed: 'โหลดข้อมูลการแข่งขันไม่สำเร็จ',
    archivedNotice: (n) => `เก็บถาวรแล้ว ${n} รายการ (สามารถกู้คืนได้ทุกเมื่อ)`,
    archiveFailed: 'เก็บถาวรไม่สำเร็จ',
    restoredNotice: (n) => `กู้คืนแล้ว ${n} รายการ`,
    restoreFailed: 'กู้คืนไม่สำเร็จ',
    closeNoticeAria: 'ปิดการแจ้งเตือน',
    roleTabsAria: 'สลับบทบาทการแข่งขันของฉัน',
  },
};

export function MyEventsView({ onNavigate }: MyEventsViewProps) {
  const { user, demoLogin, demoLoginEnabled, openAuthModal } = useAuth();
  const { resolvedTheme } = useTheme();
  const { locale, t, formatNumber } = useI18n();
  const extraCopy = EVENTS_EXTRA_COPY[locale] ?? EVENTS_EXTRA_COPY['zh-HK'];
  const isLight = resolvedTheme === 'light';
  const archiveBusyRef = useRef(false);

  const [roleTab, setRoleTab] = useState<'REGISTERED' | 'MANAGED'>('REGISTERED');
  const [squareExpanded, setSquareExpanded] = useState(true);

  const [squareEvents, setSquareEvents] = useState<EventSquareItem[]>([]);
  const [squareUpdatedAt, setSquareUpdatedAt] = useState<string | null>(null);
  const [hub, setHub] = useState<MyTournamentsHubResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Batch Archive Mode + Restore Drawer
  const [archiveMode, setArchiveMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [showRestorePanel, setShowRestorePanel] = useState(false);
  const [archivedMeta, setArchivedMeta] = useState<ArchivedMetaEntry[]>([]);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const loadData = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (opts?.silent) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        if (user) {
          const hubRes = await api.getMyTournaments();
          setHub(hubRes);
          setSquareEvents(hubRes.eventSquare);
          setSquareUpdatedAt(hubRes.updatedAt);
        } else {
          setHub(null);
          const sqRes = await api.getEventSquare();
          setSquareEvents(sqRes.events);
          setSquareUpdatedAt(sqRes.updatedAt);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : extraCopy.loadFailed);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user, extraCopy.loadFailed],
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (user) {
      setArchivedMeta(readArchivedMeta(user.bladerId));
    } else {
      setArchivedMeta([]);
    }
    setArchiveMode(false);
    setSelectedIds([]);
  }, [user]);

  useEffect(() => {
    setSelectedIds([]);
  }, [roleTab]);

  const handleQuickDemoLogin = async (handle: 'benj_hk' | 'qa_player' = 'benj_hk') => {
    if (!import.meta.env.DEV) return;
    setDemoBusy(true);
    setError(null);
    try {
      await demoLogin(handle);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.errDemoLogin'));
    } finally {
      setDemoBusy(false);
    }
  };

  const toggleSelectId = (tid: string) => {
    setSelectedIds((prev) =>
      prev.includes(tid) ? prev.filter((id) => id !== tid) : [...prev, tid],
    );
  };

  const handleConfirmArchive = async () => {
    if (!user || selectedIds.length === 0 || archiveBusyRef.current) return;
    archiveBusyRef.current = true;
    setArchiveBusy(true);
    setError(null);
    try {
      const currentItems =
        roleTab === 'REGISTERED' ? (hub?.registered ?? []) : (hub?.managed ?? []);
      const nameById = new Map(currentItems.map((it) => [it.tournament.id, it.tournament.name]));

      const res = await api.archiveMyTournaments({
        tournamentIds: selectedIds,
        scope: roleTab,
      });

      const mergedMeta: ArchivedMetaEntry[] = res.hiddenEventRefs.map((ref) => {
        const existing = archivedMeta.find(
          (m) => m.tournamentId === ref.tournamentId && m.scope === ref.scope,
        );
        return {
          tournamentId: ref.tournamentId,
          scope: ref.scope,
          name: existing?.name ?? nameById.get(ref.tournamentId) ?? ref.tournamentId,
          hiddenAt: ref.hiddenAt,
        };
      });
      setArchivedMeta(mergedMeta);
      writeArchivedMeta(user.bladerId, mergedMeta);

      setStatusNotice(extraCopy.archivedNotice(selectedIds.length));
      setSelectedIds([]);
      setArchiveMode(false);
      await loadData({ silent: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : extraCopy.archiveFailed);
    } finally {
      archiveBusyRef.current = false;
      setArchiveBusy(false);
    }
  };

  const handleRestoreArchived = async (entries: ArchivedMetaEntry[]) => {
    if (!user || entries.length === 0 || archiveBusyRef.current) return;
    archiveBusyRef.current = true;
    setArchiveBusy(true);
    setError(null);
    try {
      const regIds = entries.filter((e) => e.scope === 'REGISTERED').map((e) => e.tournamentId);
      const mgdIds = entries.filter((e) => e.scope === 'MANAGED').map((e) => e.tournamentId);

      let latestRefs: Array<{ tournamentId: string; scope: 'REGISTERED' | 'MANAGED'; hiddenAt: string }> =
        [];
      if (regIds.length > 0) {
        const r = await api.archiveMyTournaments({
          tournamentIds: regIds,
          scope: 'REGISTERED',
          undo: true,
        });
        latestRefs = r.hiddenEventRefs;
      }
      if (mgdIds.length > 0) {
        const r = await api.archiveMyTournaments({
          tournamentIds: mgdIds,
          scope: 'MANAGED',
          undo: true,
        });
        latestRefs = r.hiddenEventRefs;
      }

      const remaining = archivedMeta.filter((m) =>
        latestRefs.some((ref) => ref.tournamentId === m.tournamentId && ref.scope === m.scope),
      );
      setArchivedMeta(remaining);
      writeArchivedMeta(user.bladerId, remaining);
      setStatusNotice(extraCopy.restoredNotice(entries.length));
      if (remaining.length === 0) setShowRestorePanel(false);
      await loadData({ silent: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : extraCopy.restoreFailed);
    } finally {
      archiveBusyRef.current = false;
      setArchiveBusy(false);
    }
  };

  const totalOpenSeats = useMemo(
    () => squareEvents.reduce((sum, ev) => sum + Math.max(0, ev.seatsRemaining), 0),
    [squareEvents],
  );

  const groupedRegistered = useMemo(() => {
    const groups: Record<EventLifecycleBucket, MyRegisteredEventItem[]> = {
      IN_PROGRESS: [],
      UPCOMING_PREP: [],
      COMPLETED: [],
    };
    for (const item of hub?.registered ?? []) {
      groups[item.lifecycleBucket].push(item);
    }
    return groups;
  }, [hub]);

  const groupedManaged = useMemo(() => {
    const groups: Record<EventLifecycleBucket, MyManagedEventItem[]> = {
      IN_PROGRESS: [],
      UPCOMING_PREP: [],
      COMPLETED: [],
    };
    for (const item of hub?.managed ?? []) {
      groups[item.lifecycleBucket].push(item);
    }
    return groups;
  }, [hub]);

  const getPlayerStatusPill = (item: MyRegisteredEventItem) => {
    switch (item.playerOperationalStatus) {
      case 'PLAYING_TABLE':
      case 'WAITING_PAIRING':
        return {
          label: t('events.statusPlaying'),
          className: isLight
            ? 'border-emerald-700/35 bg-emerald-700/10 text-emerald-800'
            : 'border-[#10B981]/45 bg-[#10B981]/16 text-[#34D399]',
        };
      case 'CHECKED_IN':
        return {
          label: t('events.statusCheckedIn'),
          className: isLight
            ? 'border-blue-700/35 bg-blue-700/10 text-blue-800'
            : 'border-[#38BDF8]/45 bg-[#38BDF8]/16 text-[#38BDF8]',
        };
      case 'WAITLISTED':
        return {
          label: t('events.statusWaitlisted'),
          className: isLight
            ? 'border-amber-700/35 bg-amber-700/10 text-amber-800'
            : 'border-[#F5B942]/45 bg-[#F5B942]/16 text-[#F5B942]',
        };
      case 'DROPPED':
        return {
          label: t('events.statusDropped'),
          className: isLight
            ? 'border-rose-700/35 bg-rose-700/10 text-rose-800'
            : 'border-[#FB7185]/45 bg-[#FB7185]/16 text-[#FB7185]',
        };
      default:
        return {
          label: t('events.statusRegistered'),
          className: isLight
            ? 'border-blue-700/30 bg-blue-700/10 text-blue-800'
            : 'border-[#38BDF8]/40 bg-[#38BDF8]/14 text-[#38BDF8]',
        };
    }
  };

  const getManagementRoleBadge = (role: MyManagedEventItem['managementRole']) => {
    if (role === 'HEAD_JUDGE') {
      return {
        label: t('events.roleHeadJudge'),
        className: isLight
          ? 'border-[#BE123C]/35 bg-[#BE123C]/10 text-[#BE123C]'
          : 'border-[#FB7185]/45 bg-[#FB7185]/16 text-[#FB7185]',
      };
    }
    if (role === 'WITNESS_REFEREE') {
      return {
        label: t('events.roleWitness'),
        className: isLight
          ? 'border-[#B45309]/40 bg-[#B45309]/10 text-[#92400E]'
          : 'border-[#F5B942]/50 bg-[#F5B942]/18 text-[#F5B942]',
      };
    }
    return {
      label: t('events.roleAssistant'),
      className: isLight
        ? 'border-purple-700/35 bg-purple-700/10 text-purple-800'
        : 'border-purple-400/45 bg-purple-500/18 text-purple-300',
    };
  };

  const archivedCount = hub?.counts.archivedCount ?? archivedMeta.length;

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* 1. TOP DARK PRESTIGE BANNER — 賽事廣場 (Dark Island Anchor in BOTH Light & Dark Mode) */}
      <section
        data-theme="dark"
        data-testid="event-square-banner"
        className="theme-dark-island overflow-hidden rounded-3xl border border-white/14 bg-[#0E1525] bg-[radial-gradient(circle_at_88%_12%,rgba(56,189,248,0.18),transparent_48%),radial-gradient(circle_at_12%_90%,rgba(245,185,66,0.12),transparent_44%)] shadow-[0_22px_60px_rgba(3,8,20,0.42)]"
      >
        <div className="p-5 sm:p-7">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#38BDF8]/40 bg-[#38BDF8]/14 px-3 py-1 text-[11px] font-bold tracking-wider text-[#38BDF8]">
                <Sparkle size={13} weight="fill" />
                <span>{t('events.squareEyebrow')}</span>
              </div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#E6EDF3] sm:text-3xl">
                {t('events.squareTitle')}
              </h1>
              <p className="max-w-xl text-xs leading-relaxed text-[#A3B3C9] sm:text-sm">
                {t('events.squareSub')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="rounded-2xl border border-white/12 bg-[#162033]/85 px-3.5 py-2 text-right">
                <div className="text-[10px] font-semibold text-[#8FA1B9]">
                  {t('events.squareStatLabel')}
                </div>
                <div className="font-mono-num text-sm font-extrabold text-[#E6EDF3]">
                  {t('events.squareStatValue', {
                    count: formatNumber(squareEvents.length),
                    seats: formatNumber(totalOpenSeats),
                  })}
                </div>
              </div>

              <button
                type="button"
                data-testid="toggle-event-square-btn"
                onClick={() => setSquareExpanded((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#38BDF8]/45 bg-[#38BDF8]/16 px-4 py-2.5 text-xs font-bold text-[#38BDF8] transition hover:bg-[#38BDF8]/26"
              >
                <span>{squareExpanded ? t('events.squareCollapse') : t('events.squareExpand')}</span>
                {squareExpanded ? <CaretUp size={14} weight="bold" /> : <CaretDown size={14} weight="bold" />}
              </button>
            </div>
          </div>

          {/* Expandable Public Event Square Recruiting List */}
          {squareExpanded && (
            <div className="mt-5 border-t border-white/10 pt-5">
              {loading && squareEvents.length === 0 ? (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {[1, 2].map((n) => (
                    <div key={n} className="h-32 animate-pulse rounded-2xl bg-white/6" />
                  ))}
                </div>
              ) : squareEvents.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-[#162033]/75 px-4 py-6 text-center text-xs text-[#A3B3C9]">
                  {t('events.squareEmpty')}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {squareEvents.map((ev) => {
                    const alreadyIn =
                      ev.myRegistrationStatus === 'REGISTERED' ||
                      ev.myRegistrationStatus === 'CHECKED_IN' ||
                      ev.myRegistrationStatus === 'WAITLISTED';
                    return (
                      <div
                        key={ev.tournament.id}
                        data-testid={`event-square-card-${ev.tournament.id}`}
                        className="flex flex-col justify-between gap-3 rounded-2xl border border-white/12 bg-[#162033]/92 p-4 transition hover:border-[#38BDF8]/55"
                      >
                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-full border border-[#38BDF8]/35 bg-[#38BDF8]/14 px-2.5 py-0.5 text-[10px] font-bold text-[#38BDF8]">
                                {formatStageLabel(ev.tournament.entryStage, ev.registrationMode, t)}
                              </span>
                              {ev.eventTier && (
                                <span className="rounded-full border border-[#F5B942]/45 bg-[#F5B942]/16 px-2 py-0.5 font-mono-num text-[10px] font-bold text-[#F5B942]">
                                  {ev.eventTier}
                                </span>
                              )}
                            </div>
                            <span
                              className={`font-mono-num rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                ev.seatsRemaining > 0
                                  ? 'border-[#10B981]/45 bg-[#10B981]/16 text-[#34D399]'
                                  : 'border-[#F5B942]/45 bg-[#F5B942]/16 text-[#F5B942]'
                              }`}
                            >
                              {ev.seatsRemaining > 0
                                ? t('events.seatsRemaining', { n: ev.seatsRemaining })
                                : t('events.seatsFullWaitlist')}
                            </span>
                          </div>

                          <h2 className="font-display text-base font-bold text-[#E6EDF3]">
                            {ev.tournament.name}
                          </h2>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#A3B3C9]">
                            <span className="inline-flex items-center gap-1">
                              <CalendarBlank size={13} className="text-[#38BDF8]" />
                              <span>{formatEventDateTime(ev.startsAt, ev.tournament.city, locale, t)}</span>
                            </span>
                            <span className="inline-flex items-center gap-1 truncate">
                              <MapPin size={13} className="shrink-0 text-[#F5B942]" />
                              <span className="truncate">
                                {ev.venueAddress || ev.tournament.city}
                              </span>
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-3">
                          <span className="font-mono-num text-[11px] text-[#8FA1B9]">
                            {t('events.registeredSummary', {
                              registered: ev.tournament.playerCount,
                              cap: ev.tournament.seatCap ?? ev.tournament.playerCount,
                              stadiums: ev.tournament.stadiumCount,
                            })}
                          </span>

                          <div className="flex items-center gap-2">
                            {alreadyIn && (
                              <span className="rounded-full border border-[#10B981]/40 bg-[#10B981]/16 px-2.5 py-1 text-[10px] font-bold text-[#34D399]">
                                {ev.myRegistrationStatus === 'WAITLISTED'
                                  ? t('events.statusWaitlisted')
                                  : ev.myRegistrationStatus === 'CHECKED_IN'
                                    ? t('events.statusCheckedIn')
                                    : t('events.statusRegistered')}
                              </span>
                            )}
                            {ev.tournament.joinCode && !alreadyIn ? (
                              <button
                                type="button"
                                onClick={() => onNavigate(`/join/${ev.tournament.joinCode}`)}
                                className="inline-flex items-center gap-1.5 rounded-full bg-[#38BDF8] px-3.5 py-1.5 text-xs font-extrabold text-[#09111F] transition hover:bg-[#7DD3FC]"
                              >
                                <span>{t('events.joinNow')}</span>
                                <ArrowRight size={13} weight="bold" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => onNavigate(`/tournaments/${ev.tournament.id}`)}
                                className="inline-flex items-center gap-1.5 rounded-full border border-white/18 bg-[#1D2A40] px-3.5 py-1.5 text-xs font-bold text-[#E6EDF3] transition hover:border-[#38BDF8] hover:text-[#38BDF8]"
                              >
                                <span>{t('events.enterEvent')}</span>
                                <ArrowUpRight size={13} weight="bold" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-4 py-3 text-xs font-semibold text-[#FF8CA0]">
          {error}
        </div>
      )}

      {statusNotice && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#10B981]/40 bg-[#10B981]/12 px-4 py-2.5 text-xs font-semibold text-[#10B981]">
          <span>{statusNotice}</span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            aria-label={extraCopy.closeNoticeAria}
            className="rounded-full p-1 opacity-80 hover:opacity-100"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* 2. LOGGED-OUT INVITATION CARD OR LOGGED-IN ROLE-SEGMENTED MY EVENTS HUB */}
      {!user ? (
        <section
          data-testid="my-events-logged-out-card"
          className="bezel-outer"
        >
          <div className="bezel-inner flex flex-col items-start justify-between gap-5 p-6 sm:flex-row sm:items-center sm:p-8">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-3 py-1 text-[11px] font-bold text-[#00D4FF]">
                <Ticket size={14} weight="bold" />
                <span>{t('events.loggedOutBadge')}</span>
              </div>
              <h2 className="font-display text-xl font-extrabold text-[#F4F7FA] sm:text-2xl">
                {t('events.loggedOutTitle')}
              </h2>
              <p className="max-w-xl text-xs leading-relaxed text-[#A6B4C8] sm:text-sm">
                {t('events.loggedOutSub')}
              </p>
            </div>

            <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:min-w-[270px]">
              {import.meta.env.DEV && demoLoginEnabled && (
                <>
                  <button
                    type="button"
                    data-testid="my-events-demo-login-btn"
                    disabled={demoBusy}
                    onClick={() => void handleQuickDemoLogin('benj_hk')}
                    className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1D4ED8] px-5 py-3 text-xs font-extrabold text-white shadow-[0_10px_28px_rgba(29,78,216,0.32)] transition hover:bg-[#1E40AF] active:scale-[0.98] disabled:opacity-50"
                  >
                    <Sparkle size={15} weight="fill" />
                    <span>
                      {demoBusy ? t('auth.devSwitching') : t('events.demoOrganizerBtn')}
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="my-events-demo-player-btn"
                    disabled={demoBusy}
                    onClick={() => void handleQuickDemoLogin('qa_player')}
                    className="inline-flex items-center justify-center gap-2 rounded-full border border-[#00D4FF]/45 bg-[#00D4FF]/12 px-5 py-2.5 text-xs font-bold text-[#00D4FF] transition hover:bg-[#00D4FF]/20 disabled:opacity-50"
                  >
                    <span>{t('events.demoPlayerBtn')}</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() =>
                  openAuthModal({
                    title: t('events.loggedOutTitle'),
                    subtitle: t('events.loggedOutSub'),
                    returnTo: '/events',
                  })
                }
                className="inline-flex items-center justify-center gap-2 rounded-full border border-white/16 bg-[#0B0F17] px-5 py-2.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/55 hover:text-[#00D4FF]"
              >
                <EnvelopeSimple size={15} weight="bold" />
                <span>{t('events.emailLoginBtn')}</span>
              </button>
            </div>
          </div>
        </section>
      ) : (
        <section className="space-y-5">
          {/* Dual-Pill Role Switcher + Utility Toolbar */}
          <div className="bezel-card rounded-3xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              {/* Dual-Pill Role Switcher: Cobalt Blue Player vs Crimson Organizer/Judge */}
              <div
                role="tablist"
                aria-label={extraCopy.roleTabsAria}
                className="grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-[#05070B] p-1.5 sm:inline-grid sm:w-auto"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={roleTab === 'REGISTERED'}
                  data-testid="my-events-tab-registered"
                  onClick={() => setRoleTab('REGISTERED')}
                  className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-extrabold transition sm:text-sm ${
                    roleTab === 'REGISTERED'
                      ? 'bg-[#1D4ED8] text-white shadow-[0_6px_18px_rgba(29,78,216,0.35)]'
                      : 'text-[#A6B4C8] hover:text-[#F4F7FA]'
                  }`}
                >
                  <Ticket size={16} weight={roleTab === 'REGISTERED' ? 'fill' : 'regular'} />
                  <span>{t('events.tabRegistered', { n: hub?.counts.registered ?? 0 })}</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={roleTab === 'MANAGED'}
                  data-testid="my-events-tab-managed"
                  onClick={() => setRoleTab('MANAGED')}
                  className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs font-extrabold transition sm:text-sm ${
                    roleTab === 'MANAGED'
                      ? 'bg-[#BE123C] text-white shadow-[0_6px_18px_rgba(190,18,60,0.35)]'
                      : 'text-[#A6B4C8] hover:text-[#F4F7FA]'
                  }`}
                >
                  <Crown size={16} weight={roleTab === 'MANAGED' ? 'fill' : 'regular'} />
                  <span>{t('events.tabManaged', { n: hub?.counts.managed ?? 0 })}</span>
                </button>
              </div>

              {/* Utility Bar: Updated Timestamp + Refresh + Batch Archive + Restore */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono-num text-[11px] text-[#8B97A8]">
                  {t('events.updatedAt', {
                    time: formatClockHHmm(hub?.updatedAt ?? squareUpdatedAt, locale),
                  })}
                </span>

                <button
                  type="button"
                  onClick={() => void loadData({ silent: true })}
                  disabled={refreshing}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-[#0B0F17] px-3 py-1.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/55 hover:text-[#00D4FF] disabled:opacity-50"
                >
                  <ArrowsClockwise size={14} className={refreshing ? 'animate-spin' : ''} />
                  <span>{t('common.refresh')}</span>
                </button>

                <button
                  type="button"
                  data-testid="my-events-batch-archive-toggle"
                  onClick={() => {
                    setArchiveMode((prev) => !prev);
                    setSelectedIds([]);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                    archiveMode
                      ? 'border-[#FFB020] bg-[#FFB020]/16 text-[#FFB020]'
                      : 'border-white/14 bg-[#0B0F17] text-[#A6B4C8] hover:border-white/30 hover:text-[#F4F7FA]'
                  }`}
                >
                  <Archive size={14} weight="bold" />
                  <span>{archiveMode ? t('events.cancelArchive') : t('events.batchArchive')}</span>
                </button>

                {archivedCount > 0 && (
                  <button
                    type="button"
                    data-testid="my-events-restore-toggle"
                    onClick={() => setShowRestorePanel((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/40 bg-[#10B981]/12 px-3 py-1.5 text-xs font-bold text-[#10B981] transition hover:bg-[#10B981]/20"
                  >
                    <ArrowCounterClockwise size={14} weight="bold" />
                    <span>{t('events.restoreArchived', { n: archivedCount })}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Batch Archive Confirmation Bar */}
            {archiveMode && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FFB020]/40 bg-[#FFB020]/10 px-4 py-3 text-xs">
                <span className="font-semibold text-[#FFB020]">
                  {t('events.archiveHint', {
                    tab:
                      roleTab === 'REGISTERED'
                        ? t('events.scopeRegistered')
                        : t('events.scopeManaged'),
                    n: selectedIds.length,
                  })}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="my-events-confirm-archive-btn"
                    disabled={selectedIds.length === 0 || archiveBusy}
                    onClick={handleConfirmArchive}
                    className="rounded-full bg-[#FFB020] px-4 py-1.5 text-xs font-extrabold text-[#05070B] transition hover:bg-[#FFC24D] disabled:opacity-45"
                  >
                    {archiveBusy
                      ? t('events.processing')
                      : t('events.confirmArchive', { n: selectedIds.length })}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setArchiveMode(false);
                      setSelectedIds([]);
                    }}
                    className="rounded-full border border-white/15 bg-[#0B0F17] px-3 py-1.5 text-xs font-bold text-[#A6B4C8]"
                  >
                    {t('common.cancel')}
                  </button>
                </div>
              </div>
            )}

            {/* Collapsible Restore Archived Panel */}
            {showRestorePanel && archivedCount > 0 && (
              <div
                data-testid="my-events-restore-panel"
                className="space-y-3 rounded-2xl border border-[#10B981]/35 bg-[#10B981]/10 p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-[#10B981]">
                    {t('events.archivedListTitle', { n: archivedCount })}
                  </div>
                  {archivedMeta.length > 0 && (
                    <button
                      type="button"
                      disabled={archiveBusy}
                      onClick={() => void handleRestoreArchived(archivedMeta)}
                      className="rounded-full bg-[#10B981] px-3.5 py-1 text-[11px] font-bold text-white hover:opacity-90 disabled:opacity-50"
                    >
                      {t('events.restoreAll')}
                    </button>
                  )}
                </div>

                {archivedMeta.length > 0 ? (
                  <div className="space-y-2">
                    {archivedMeta.map((entry) => (
                      <div
                        key={`${entry.scope}-${entry.tournamentId}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B0F17] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <span className="mr-2 rounded-full border border-white/12 px-2 py-0.5 text-[10px] font-bold text-[#A6B4C8]">
                            {entry.scope === 'REGISTERED'
                              ? t('events.scopeRegistered')
                              : t('events.scopeManaged')}
                          </span>
                          <span className="font-bold text-[#F4F7FA]">{entry.name}</span>
                        </div>
                        <button
                          type="button"
                          disabled={archiveBusy}
                          onClick={() => void handleRestoreArchived([entry])}
                          className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/40 bg-[#10B981]/12 px-3 py-1 text-[11px] font-bold text-[#10B981] hover:bg-[#10B981]/22"
                        >
                          <ArrowCounterClockwise size={12} weight="bold" />
                          <span>{t('events.restore')}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-[#A6B4C8]">
                    帳號內尚有 {archivedCount} 筆於其他裝置歸檔的賽事紀錄。
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Lifecycle Grouped Event Cards */}
          {loading && !hub ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-28 animate-pulse rounded-3xl bg-white/6" />
              ))}
            </div>
          ) : roleTab === 'REGISTERED' ? (
            (hub?.registered.length ?? 0) === 0 ? (
              <div className="bezel-card rounded-3xl p-8 text-center space-y-3">
                <p className="text-sm font-bold text-[#F4F7FA]">{t('events.emptyRegisteredTitle')}</p>
                <p className="text-xs text-[#8B97A8]">{t('events.emptyRegisteredSub')}</p>
              </div>
            ) : (
              <div className="space-y-6">
                {BUCKET_ORDER.map((bucket) => {
                  const items = groupedRegistered[bucket];
                  if (items.length === 0) return null;
                  const meta = BUCKET_META_KEYS[bucket];
                  return (
                    <div key={bucket} className="space-y-3">
                      <div className="flex items-center justify-between px-1">
                        <div className="flex items-center gap-2">
                          <span className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`} />
                          <h3 className="font-display text-base font-extrabold text-[#F4F7FA]">
                            {t(meta.titleKey)}
                          </h3>
                          <span className="font-mono-num rounded-full border border-white/12 bg-[#0B0F17] px-2 py-0.5 text-[11px] font-bold text-[#A6B4C8]">
                            {items.length}
                          </span>
                        </div>
                        <span className="text-[11px] text-[#8B97A8]">{t(meta.descKey)}</span>
                      </div>

                      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                        {items.map((item) => {
                          const statusPill = getPlayerStatusPill(item);
                          const isSelected = selectedIds.includes(item.tournament.id);
                          return (
                            <article
                              key={item.tournament.id}
                              data-testid={`registered-event-card-${item.tournament.id}`}
                              className={`bezel-card flex flex-col justify-between gap-4 rounded-3xl p-5 transition ${
                                archiveMode && isSelected
                                  ? 'ring-2 ring-[#FFB020]'
                                  : 'hover:border-[#00D4FF]/45'
                              }`}
                            >
                              <div className="space-y-2.5">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    {archiveMode && (
                                      <button
                                        type="button"
                                        onClick={() => toggleSelectId(item.tournament.id)}
                                        aria-label={item.tournament.name}
                                        className="mr-1 text-[#FFB020]"
                                      >
                                        {isSelected ? (
                                          <CheckSquare size={20} weight="fill" />
                                        ) : (
                                          <Square size={20} />
                                        )}
                                      </button>
                                    )}
                                    <span className="rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#00D4FF]">
                                      {formatStageLabel(item.tournament.entryStage, item.registrationMode, t)}
                                    </span>
                                    <span className="font-mono-num rounded-full border border-white/12 bg-[#05070B] px-2.5 py-0.5 text-[11px] font-bold text-[#A6B4C8]">
                                      {item.isWaitlisted
                                        ? t('events.orderWaitlist', {
                                            n: item.waitlistPosition ?? item.registrationOrder,
                                          })
                                        : t('events.orderConfirmed', { n: item.registrationOrder })}
                                    </span>
                                  </div>

                                  <span
                                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusPill.className}`}
                                  >
                                    {statusPill.label}
                                  </span>
                                </div>

                                <h4 className="font-display text-lg font-extrabold leading-snug text-[#F4F7FA]">
                                  {item.tournament.name}
                                </h4>

                                <div className="space-y-1 text-xs text-[#A6B4C8]">
                                  <div className="flex items-center gap-1.5">
                                    <CalendarBlank size={14} className="shrink-0 text-[#00D4FF]" />
                                    <span>
                                      {formatEventDateTime(item.startsAt, item.tournament.city, locale, t)}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="inline-flex min-w-0 items-center gap-1.5">
                                      <MapPin size={14} className="shrink-0 text-[#FFB020]" />
                                      <span className="truncate">
                                        {item.venueAddress || item.tournament.city}
                                      </span>
                                    </span>
                                    <a
                                      href={buildDirectionsUrl(item.lat, item.lng, item.venueAddress)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex shrink-0 items-center gap-1 font-bold text-[#00D4FF] hover:underline"
                                    >
                                      <NavigationArrow size={12} weight="fill" />
                                      <span>{t('events.directions')}</span>
                                    </a>
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-3.5">
                                <div className="font-mono-num text-[11px] text-[#8B97A8]">
                                  {t('events.registeredAs', { name: item.registeredDisplayName })}
                                  {item.checkInTicketCode
                                    ? ` · ${t('events.ticketNo', { code: item.checkInTicketCode })}`
                                    : ''}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onNavigate(`/tournaments/${item.tournament.id}`)}
                                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1D4ED8] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#1E40AF] active:scale-[0.98]"
                                >
                                  <span>{t('events.enterEvent')}</span>
                                  <ArrowUpRight size={14} weight="bold" />
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (hub?.managed.length ?? 0) === 0 ? (
            <div className="bezel-card rounded-3xl p-8 text-center space-y-4">
              <p className="text-sm font-bold text-[#F4F7FA]">{t('events.emptyManagedTitle')}</p>
              <p className="text-xs text-[#8B97A8]">{t('events.emptyManagedSub')}</p>
              <button
                type="button"
                onClick={() => onNavigate('/host')}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#00D4FF] px-5 py-2.5 text-xs font-extrabold text-[#05070B]"
              >
                <PlusCircle size={15} weight="fill" />
                <span>{t('events.hostNowBtn')}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {BUCKET_ORDER.map((bucket) => {
                const items = groupedManaged[bucket];
                if (items.length === 0) return null;
                const meta = BUCKET_META_KEYS[bucket];
                return (
                  <div key={bucket} className="space-y-3">
                    <div className="flex items-center justify-between px-1">
                      <div className="flex items-center gap-2">
                        <span className={`h-2.5 w-2.5 rounded-full ${meta.dotClass}`} />
                        <h3 className="font-display text-base font-extrabold text-[#F4F7FA]">
                          {t(meta.titleKey)}
                        </h3>
                        <span className="font-mono-num rounded-full border border-white/12 bg-[#0B0F17] px-2 py-0.5 text-[11px] font-bold text-[#A6B4C8]">
                          {items.length}
                        </span>
                      </div>
                      <span className="text-[11px] text-[#8B97A8]">{t(meta.descKey)}</span>
                    </div>

                    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                      {items.map((item) => {
                        const roleBadge = getManagementRoleBadge(item.managementRole);
                        const isSelected = selectedIds.includes(item.tournament.id);
                        const isUpcoming = item.lifecycleBucket === 'UPCOMING_PREP';
                        return (
                          <article
                            key={item.tournament.id}
                            data-testid={`managed-event-card-${item.tournament.id}`}
                            className={`bezel-card flex flex-col justify-between gap-4 rounded-3xl p-5 transition ${
                              archiveMode && isSelected
                                ? 'ring-2 ring-[#FFB020]'
                                : 'hover:border-[#FF3B5C]/45'
                            }`}
                          >
                            <div className="space-y-2.5">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {archiveMode && (
                                    <button
                                      type="button"
                                      onClick={() => toggleSelectId(item.tournament.id)}
                                      aria-label={item.tournament.name}
                                      className="mr-1 text-[#FFB020]"
                                    >
                                      {isSelected ? (
                                        <CheckSquare size={20} weight="fill" />
                                      ) : (
                                        <Square size={20} />
                                      )}
                                    </button>
                                  )}
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${roleBadge.className}`}
                                  >
                                    <ShieldCheck size={12} weight="fill" />
                                    <span>{roleBadge.label}</span>
                                  </span>
                                  <span className="rounded-full border border-white/12 bg-[#05070B] px-2.5 py-0.5 text-[11px] font-bold text-[#A6B4C8]">
                                    {formatStageLabel(
                                      item.tournament.entryStage,
                                      item.tournament.registrationMode,
                                      t,
                                    )}
                                  </span>
                                </div>

                                {item.tournament.joinCode && (
                                  <span className="font-mono-num shrink-0 text-[11px] font-bold text-[#FFB020]">
                                    {item.tournament.joinCode}
                                  </span>
                                )}
                              </div>

                              <h4 className="font-display text-lg font-extrabold leading-snug text-[#F4F7FA]">
                                {item.tournament.name}
                              </h4>

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#A6B4C8]">
                                <span className="inline-flex items-center gap-1.5">
                                  <CalendarBlank size={14} className="text-[#00D4FF]" />
                                  <span>
                                    {formatEventDateTime(
                                      item.tournament.startsAt,
                                      item.tournament.city,
                                      locale,
                                      t,
                                    )}
                                  </span>
                                </span>
                                {item.tournament.venueAddress && (
                                  <span className="inline-flex items-center gap-1.5 truncate">
                                    <MapPin size={14} className="shrink-0 text-[#FFB020]" />
                                    <span className="truncate">{item.tournament.venueAddress}</span>
                                  </span>
                                )}
                              </div>

                              <div className="inline-flex flex-wrap items-center gap-2 rounded-2xl border border-white/8 bg-[#05070B] px-3 py-2 font-mono-num text-xs font-bold text-[#F4F7FA]">
                                <Users size={14} className="text-[#00D4FF]" />
                                <span>
                                  {item.registeredCount} / {item.seatCap} {t('common.playersUnit')} ·{' '}
                                  {t('events.statusCheckedIn')} {item.checkedInCount}
                                </span>
                                {item.waitlistCount > 0 && (
                                  <span className="text-[#FFB020]">
                                    · {t('events.statusWaitlisted')} {item.waitlistCount}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 border-t border-white/8 pt-3.5">
                              <span className="font-mono-num text-[11px] text-[#8B97A8]">
                                {item.tournament.stadiumCount} {t('common.stadiumsUnit')} ·{' '}
                                {item.tournament.visibility === 'PRIVATE_INVITE_ONLY'
                                  ? t('events.privateInviteOnly')
                                  : t('events.publicEvent')}
                              </span>
                              <button
                                type="button"
                                onClick={() => onNavigate(`/tournaments/${item.tournament.id}`)}
                                className="inline-flex items-center gap-1.5 rounded-full bg-[#BE123C] px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#9F1239] active:scale-[0.98]"
                              >
                                <span>
                                  {isUpcoming
                                    ? t('events.manageRegistration')
                                    : t('events.continueEvent')}
                                </span>
                                <ArrowUpRight size={14} weight="bold" />
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
