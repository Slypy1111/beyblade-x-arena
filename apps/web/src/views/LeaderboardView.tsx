import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CaretDown,
  CaretUp,
  CheckCircle,
  Crown,
  Info,
  MagnifyingGlass,
  Medal,
  PaperPlaneTilt,
  Scales,
  SealCheck,
  ShieldCheck,
  Trophy,
  UsersThree,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import {
  COMMUNITY_TIER_POINTS,
  computeVerifiedCommunityPoints,
  type CommunityEventTier,
  type LeaderboardVerificationLevel,
} from '@beyblade-x/domain';
import { api } from '../lib/api.ts';
import { useI18n, type AppLocale } from '../lib/i18n.tsx';
import {
  v5Api,
  type ClubLeaderboardResponse,
  type ClubLeaderboardRow,
  type EnrichedClubMember,
} from '../lib/v5Api.ts';
import type {
  CommunityLeaderboardEntry,
  CommunityLeaderboardResponse,
  LeaderboardRegionCode,
} from '../lib/types.ts';

interface LeaderboardViewProps {
  initialTab?: 'players' | 'clubs';
  onNavigate: (path: string) => void;
}

const REGION_OPTIONS: Array<{ id: 'ALL' | LeaderboardRegionCode; label: string }> = [
  { id: 'ALL', label: '全部地區' },
  { id: 'HK', label: '香港 HK' },
  { id: 'TW', label: '台灣 TW' },
  { id: 'JP', label: '日本 JP' },
  { id: 'SEA', label: '東南亞 SEA' },
  { id: 'CN', label: '大陸 CN' },
];

const TIER_OPTIONS: Array<{ id: 'ALL' | CommunityEventTier; label: string }> = [
  { id: 'ALL', label: '全部級別' },
  { id: 'GP', label: 'GP 大獎賽' },
  { id: 'G1', label: 'G1 區域大賽' },
  { id: 'G2', label: 'G2 公開賽' },
  { id: 'G3', label: 'G3 門店賽' },
  { id: 'S1', label: 'S1 社群賽' },
];

const REGION_LABELS: Record<LeaderboardRegionCode, string> = {
  HK: '香港 HK',
  TW: '台灣 TW',
  JP: '日本 JP',
  SEA: '東南亞 SEA',
  CN: '大陸 CN',
};

const TIER_BADGE_STYLES: Record<CommunityEventTier, string> = {
  GP: 'border-[#FFB020]/50 bg-[#FFB020]/16 text-[#FFB020]',
  G1: 'border-[#00D4FF]/50 bg-[#00D4FF]/15 text-[#00D4FF]',
  G2: 'border-[#10B981]/45 bg-[#10B981]/14 text-[#10B981]',
  G3: 'border-[#00D4FF]/35 bg-[#00D4FF]/10 text-[#00D4FF]',
  S1: 'border-white/18 bg-white/8 text-[#A6B4C8]',
};

const VERIFICATION_OPTIONS: Array<{
  id: LeaderboardVerificationLevel;
  label: string;
  hint: string;
}> = [
  {
    id: 'WITNESS_CERTIFIED',
    label: '獨立見證裁判核驗 (L2/L3 Witness)',
    hint: 'GP/G1 滿 8 人解鎖 100% 滿額積分',
  },
  {
    id: 'HOST_VERIFIED',
    label: '主辦方戰報核驗 (Host Verified)',
    hint: 'G2/G3/S1 獲 100%，GP/G1 無見證折算 75%',
  },
  {
    id: 'SELF_REPORTED',
    label: '選手自行申報 (Self Reported)',
    hint: 'G2/G3/S1 折算 75%，GP/G1 上限 50%',
  },
];

function formatWeightPct(weight: number): string {
  return `${Math.round(weight * 100)}%`;
}

function getRegionLabel(code: string): string {
  return (REGION_LABELS as Record<string, string>)[code] ?? code;
}

function formatRegionLabelLocalized(
  id: 'ALL' | LeaderboardRegionCode,
  locale: AppLocale,
): string {
  if (id === 'ALL') {
    if (locale === 'zh-CN') return '全部地区';
    if (locale === 'en') return 'All Regions';
    if (locale === 'ja') return '全地域';
    if (locale === 'th') return 'ทุกภูมิภาค';
    return '全部地區';
  }
  const map: Record<AppLocale, Record<LeaderboardRegionCode, string>> = {
    'zh-HK': { HK: '香港 HK', TW: '台灣 TW', JP: '日本 JP', SEA: '東南亞 SEA', CN: '大陸 CN' },
    'zh-TW': { HK: '香港 HK', TW: '台灣 TW', JP: '日本 JP', SEA: '東南亞 SEA', CN: '中國大陸 CN' },
    'zh-CN': { HK: '香港 HK', TW: '台湾 TW', JP: '日本 JP', SEA: '东南亚 SEA', CN: '大陆 CN' },
    en: { HK: 'Hong Kong', TW: 'Taiwan', JP: 'Japan', SEA: 'SE Asia', CN: 'Mainland CN' },
    ja: { HK: '香港 HK', TW: '台湾 TW', JP: '日本 JP', SEA: '東南アジア SEA', CN: '中国本土 CN' },
    th: { HK: 'ฮ่องกง HK', TW: 'ไต้หวัน TW', JP: 'ญี่ปุ่น JP', SEA: 'เอเชียตะวันออกเฉียงใต้', CN: 'จีน CN' },
  };
  return (map[locale] ?? map['zh-HK'])[id];
}

function formatTierOptionLocalized(id: CommunityEventTier, locale: AppLocale): string {
  const map: Record<AppLocale, Record<CommunityEventTier, string>> = {
    'zh-HK': { GP: 'GP 大獎賽', G1: 'G1 區域大賽', G2: 'G2 公開賽', G3: 'G3 門店賽', S1: 'S1 社群賽' },
    'zh-TW': { GP: 'GP 大獎賽', G1: 'G1 區域大賽', G2: 'G2 公開賽', G3: 'G3 門市賽', S1: 'S1 社群賽' },
    'zh-CN': { GP: 'GP 大奖赛', G1: 'G1 区域大赛', G2: 'G2 公开赛', G3: 'G3 门店赛', S1: 'S1 社群赛' },
    en: { GP: 'GP Major', G1: 'G1 Regional', G2: 'G2 Open', G3: 'G3 Shop', S1: 'S1 Community' },
    ja: { GP: 'GP グランプリ', G1: 'G1 地域大会', G2: 'G2 オープン', G3: 'G3 店舗戦', S1: 'S1 コミュニティ' },
    th: { GP: 'GP Major', G1: 'G1 ภูมิภาค', G2: 'G2 โอเพ่น', G3: 'G3 ร้านค้า', S1: 'S1 คอมมูนิตี้' },
  };
  return (map[locale] ?? map['zh-HK'])[id];
}

export function LeaderboardView({ initialTab, onNavigate }: LeaderboardViewProps) {
  const { locale, t, formatNumber } = useI18n();
  const [activeTab, setActiveTab] = useState<'players' | 'clubs'>(initialTab ?? 'players');

  useEffect(() => {
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }, [initialTab]);

  // Shared Region Filter
  const [region, setRegion] = useState<'ALL' | LeaderboardRegionCode>('ALL');

  // Personal Leaderboard state
  const [tier, setTier] = useState<'ALL' | CommunityEventTier>('ALL');
  const [query, setQuery] = useState('');
  const [data, setData] = useState<CommunityLeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [expandedHandle, setExpandedHandle] = useState<string | null>(null);
  const [showPointsTable, setShowPointsTable] = useState(false);

  // Club Leaderboard state
  const [clubData, setClubData] = useState<ClubLeaderboardResponse | null>(null);
  const [clubLoading, setClubLoading] = useState(false);
  const [clubError, setClubError] = useState<string | null>(null);
  const [expandedClubId, setExpandedClubId] = useState<string | null>(null);
  const [clubMembersCache, setClubMembersCache] = useState<
    Record<string, Record<string, EnrichedClubMember>>
  >({});

  // Submit Verified Result Modal
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [form, setForm] = useState({
    playerName: '',
    handle: '',
    region: 'HK' as LeaderboardRegionCode,
    district: '旺角 Mong Kok',
    eventName: '',
    tier: 'G2' as CommunityEventTier,
    placement: 1,
    verificationLevel: 'HOST_VERIFIED' as LeaderboardVerificationLevel,
    fieldSize: 16,
    date: new Date().toISOString().slice(0, 10),
    proofUrl: '',
    notes: '',
  });

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getLeaderboard({
        region: region === 'ALL' ? undefined : region,
        tier: tier === 'ALL' ? undefined : tier,
        q: query.trim() || undefined,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : '讀取民間積分榜失敗');
    } finally {
      setLoading(false);
    }
  }, [region, tier, query]);

  const loadClubLeaderboard = useCallback(async () => {
    setClubLoading(true);
    setClubError(null);
    try {
      const res = await v5Api.getClubLeaderboard({
        region: region === 'ALL' ? undefined : region,
      });
      setClubData(res);
    } catch (err) {
      setClubError(err instanceof Error ? err.message : '讀取俱樂部排行榜失敗');
    } finally {
      setClubLoading(false);
    }
  }, [region]);

  useEffect(() => {
    if (activeTab !== 'players') return;
    const timer = setTimeout(() => {
      void loadLeaderboard();
    }, 120);
    return () => clearTimeout(timer);
  }, [activeTab, loadLeaderboard]);

  useEffect(() => {
    if (activeTab !== 'clubs') return;
    void loadClubLeaderboard();
  }, [activeTab, loadClubLeaderboard]);

  const handleToggleClubExpand = async (clubId: string) => {
    if (expandedClubId === clubId) {
      setExpandedClubId(null);
      return;
    }
    setExpandedClubId(clubId);
    if (!clubMembersCache[clubId]) {
      try {
        const detail = await v5Api.getClubDetail(clubId);
        const byBlader: Record<string, EnrichedClubMember> = {};
        for (const m of detail.members) {
          byBlader[m.bladerId] = m;
        }
        setClubMembersCache((prev) => ({ ...prev, [clubId]: byBlader }));
      } catch {
        // Fallback cleanly to bladerId display
      }
    }
  };

  const entries: CommunityLeaderboardEntry[] = data?.entries ?? [];
  const podium = useMemo(() => entries.slice(0, 3), [entries]);
  const pointsTable = data?.tierPointsTable ?? COMMUNITY_TIER_POINTS;

  const clubRows: ClubLeaderboardRow[] = clubData?.clubs ?? [];
  const clubPodium = useMemo(() => clubRows.slice(0, 3), [clubRows]);

  const weightedPreview = useMemo(
    () =>
      computeVerifiedCommunityPoints({
        tier: form.tier,
        placement: form.placement,
        verificationLevel: form.verificationLevel,
        fieldSize: form.fieldSize,
      }),
    [form.tier, form.placement, form.verificationLevel, form.fieldSize],
  );

  const handleSubmitResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!form.playerName.trim() || !form.eventName.trim()) {
      setSubmitError(
        locale === 'en'
          ? 'Please enter both player name and event name.'
          : locale === 'zh-CN'
            ? '请填写选手名称与赛事名称。'
            : '請填寫選手名稱與賽事名稱。',
      );
      return;
    }
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await v5Api.submitVerifiedLeaderboardResult({
        playerName: form.playerName.trim(),
        handle: form.handle.trim() ? form.handle.trim().replace(/^@/, '') : undefined,
        region: form.region,
        district: form.district.trim() || undefined,
        eventName: form.eventName.trim(),
        tier: form.tier,
        placement: Number(form.placement) || 1,
        verificationLevel: form.verificationLevel,
        fieldSize: Math.max(2, Number(form.fieldSize) || 16),
        date: form.date || undefined,
        proofUrl: form.proofUrl.trim() || undefined,
        notes: form.notes.trim() || undefined,
      });
      setSubmitFeedback(
        `${res.message}（核驗權重 ${Math.round((res.submission.multiplier ?? 1) * 100)}% · 預估積分 +${res.submission.estimatedPoints} pts · 單號 ${res.submission.submissionId}）`,
      );
      setShowSubmitModal(false);
      setForm((prev) => ({ ...prev, eventName: '', proofUrl: '', notes: '' }));
      await loadLeaderboard();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : '投稿提交失敗');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-8 space-y-6">
      {/* Transparent Unofficial Community Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FFB020]/35 bg-[#FFB020]/10 px-4 py-3 text-xs">
        <div className="flex items-start gap-2 text-[#A6B4C8]">
          <Info size={16} weight="fill" className="mt-0.5 shrink-0 text-[#FFB020]" />
          <div>
            <span className="font-bold text-[#FFB020]">
              {t('ranks.unofficialTitle')}
            </span>
            <span className="ml-2 text-[#A6B4C8]">
              {activeTab === 'clubs'
                ? (clubData?.disclaimer ?? t('ranks.clubsSub'))
                : (data?.disclaimer ?? t('ranks.playersSub'))}
            </span>
          </div>
        </div>
        {activeTab === 'players' && data && (
          <span className="font-mono-num shrink-0 rounded-full border border-[#FFB020]/35 bg-[#05070B] px-2.5 py-0.5 text-[11px] font-bold text-[#FFB020]">
            {t('ranks.pendingSubmissions', { n: data.pendingSubmissionsCount })}
          </span>
        )}
        {activeTab === 'clubs' && clubData && (
          <span className="font-mono-num shrink-0 rounded-full border border-[#00D4FF]/35 bg-[#05070B] px-2.5 py-0.5 text-[11px] font-bold text-[#00D4FF]">
            {t('ranks.clubQuorumStat', { total: clubData.total, min: clubData.activeQuorumMin })}
          </span>
        )}
      </div>

      {/* Hero Header & Segmented Switch */}
      <div className="bezel-outer">
        <div className="bezel-inner p-6 sm:p-8 space-y-5">
          {/* Prominent Segmented Toggle */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="tablist"
              aria-label={t('nav.leaderboard')}
              className="inline-flex w-full sm:w-auto rounded-full border border-white/14 bg-[#05070B] p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'players'}
                onClick={() => setActiveTab('players')}
                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-full px-5 py-2 text-xs font-extrabold transition ${
                  activeTab === 'players'
                    ? 'bg-[#00D4FF] text-[#05070B] shadow-[0_6px_18px_rgba(0,212,255,0.28)]'
                    : 'text-[#A6B4C8] hover:text-[#F4F7FA]'
                }`}
              >
                <Trophy size={15} weight={activeTab === 'players' ? 'fill' : 'bold'} />
                <span>{t('ranks.tabPlayers')}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'clubs'}
                onClick={() => setActiveTab('clubs')}
                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-full px-5 py-2 text-xs font-extrabold transition ${
                  activeTab === 'clubs'
                    ? 'bg-[#00D4FF] text-[#05070B] shadow-[0_6px_18px_rgba(0,212,255,0.28)]'
                    : 'text-[#A6B4C8] hover:text-[#F4F7FA]'
                }`}
              >
                <UsersThree size={15} weight={activeTab === 'clubs' ? 'fill' : 'bold'} />
                <span>{t('ranks.tabClubs')}</span>
              </button>
            </div>

            {activeTab === 'clubs' && (
              <button
                type="button"
                onClick={() => onNavigate('/clubs')}
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#00D4FF]/45 bg-[#00D4FF]/10 px-4 py-2 text-xs font-bold text-[#00D4FF] transition hover:bg-[#00D4FF]/20"
              >
                <span>{t('ranks.goClubSquare')}</span>
                <ArrowRight size={14} weight="bold" />
              </button>
            )}
          </div>

          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-3 py-1 text-[11px] font-bold text-[#00D4FF]">
                {activeTab === 'players' ? (
                  <>
                    <Trophy size={14} weight="fill" />
                    <span>HONG KONG &amp; APAC COMMUNITY RANKINGS</span>
                  </>
                ) : (
                  <>
                    <Scales size={14} weight="fill" />
                    <span>ANTI-ZERG DECAYING TOP-K CLUB RANKINGS</span>
                  </>
                )}
              </div>
              <h1 className="font-display mt-3 text-3xl font-extrabold tracking-tight text-[#F4F7FA] sm:text-4xl">
                {activeTab === 'players' ? t('ranks.playersTitle') : t('ranks.clubsTitle')}
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-[#A6B4C8]">
                {activeTab === 'players' ? t('ranks.playersSub') : t('ranks.clubsSub')}
              </p>
            </div>

            {activeTab === 'players' && (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowPointsTable((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-[#05070B] px-4 py-2 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/55 hover:text-[#00D4FF]"
                >
                  <ShieldCheck size={15} weight="bold" className="text-[#00D4FF]" />
                  <span>{t('ranks.pointsTableBtn')}</span>
                  {showPointsTable ? <CaretUp size={13} /> : <CaretDown size={13} />}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSubmitError(null);
                    setShowSubmitModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#00D4FF] px-5 py-2 text-xs font-extrabold text-[#05070B] shadow-[0_8px_24px_rgba(0,212,255,0.25)] transition hover:bg-[#3CE0FF] active:scale-[0.98]"
                >
                  <PaperPlaneTilt size={15} weight="fill" />
                  <span>{t('ranks.submitResultBtn')}</span>
                </button>
              </div>
            )}
          </div>

          {/* Collapsible Public Tier Points Weight Table (Players tab) */}
          {activeTab === 'players' && showPointsTable && (
            <div className="rounded-2xl border border-[#00D4FF]/30 bg-[#05070B] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-[#00D4FF]">
                  公開積分權重表（GP / G1 / G2 取前八名 · G3 / S1 取前四名）
                </div>
                <span className="text-[11px] text-[#8B97A8]">
                  GP/G1 賽事須達 ≥8 人並由獨立 L2/L3 見證裁判核驗方享 100% 滿額權重
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 font-mono-num text-[11px] text-[#8B97A8]">
                    <tr>
                      <th className="py-2 pr-4">賽事級別</th>
                      <th className="px-3 py-2 text-right">冠軍 1st</th>
                      <th className="px-3 py-2 text-right">亞軍 2nd</th>
                      <th className="px-3 py-2 text-right">季軍 3rd</th>
                      <th className="px-3 py-2 text-right">殿軍 4th</th>
                      <th className="px-3 py-2 text-right">5–8 名</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/6 font-mono-num">
                    {(['GP', 'G1', 'G2', 'G3', 'S1'] as CommunityEventTier[]).map((t) => {
                      const row = pointsTable[t] ?? {};
                      return (
                        <tr key={t}>
                          <td className="py-2 pr-4">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${TIER_BADGE_STYLES[t]}`}
                            >
                              {t}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right font-bold text-[#FFB020]">
                            +{row[1] ?? 0}
                          </td>
                          <td className="px-3 py-2 text-right text-[#F4F7FA]">+{row[2] ?? 0}</td>
                          <td className="px-3 py-2 text-right text-[#F4F7FA]">+{row[3] ?? 0}</td>
                          <td className="px-3 py-2 text-right text-[#A6B4C8]">+{row[4] ?? 0}</td>
                          <td className="px-3 py-2 text-right text-[#8B97A8]">
                            {row[5] ? `+${row[5]}` : '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Anti-Zerg Scoring Callout (Clubs tab) */}
          {activeTab === 'clubs' && (
            <div className="rounded-2xl border border-[#00D4FF]/30 bg-[#05070B] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold text-[#00D4FF]">
                <Scales size={16} weight="fill" />
                <span>{t('ranks.antiZergTitle')}</span>
              </div>
              <p className="text-xs font-semibold leading-relaxed text-[#F4F7FA]">
                {t('ranks.antiZergRule')}
              </p>
              <div className="flex flex-wrap gap-2 pt-0.5 text-[11px] font-mono-num">
                <span className="rounded-full border border-[#10B981]/40 bg-[#10B981]/12 px-2.5 py-0.5 font-bold text-[#10B981]">
                  Rank #1–#5 · 100%
                </span>
                <span className="rounded-full border border-[#00D4FF]/40 bg-[#00D4FF]/12 px-2.5 py-0.5 font-bold text-[#00D4FF]">
                  Rank #6–#10 · 50%
                </span>
                <span className="rounded-full border border-[#FFB020]/40 bg-[#FFB020]/12 px-2.5 py-0.5 font-bold text-[#FFB020]">
                  Rank #11–#20 · 20%
                </span>
                <span className="rounded-full border border-white/14 bg-white/5 px-2.5 py-0.5 font-bold text-[#8B97A8]">
                  Rank #21+ · 0%
                </span>
              </div>
            </div>
          )}

          {/* Shared Region Filter + Player-specific Tier & Search Filters */}
          <div className="space-y-3 border-t border-white/8 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {REGION_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRegion(opt.id)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                      region === opt.id
                        ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                        : 'border-white/12 bg-[#05070B] text-[#A6B4C8] hover:border-[#00D4FF]/50 hover:text-[#F4F7FA]'
                    }`}
                  >
                    {formatRegionLabelLocalized(opt.id, locale)}
                  </button>
                ))}
              </div>

              {activeTab === 'players' && (
                <div className="relative w-full sm:w-64">
                  <MagnifyingGlass
                    size={14}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E7E94]"
                  />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('ranks.searchPlaceholder')}
                    className="w-full rounded-full border border-white/14 bg-[#05070B] py-2 pl-9 pr-4 text-xs text-[#F4F7FA] placeholder:text-[#6E7E94] focus:border-[#00D4FF] focus:outline-none"
                  />
                </div>
              )}
            </div>

            {activeTab === 'players' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] font-semibold text-[#6E7E94]">
                  {t('ranks.tierLabel')}
                </span>
                {TIER_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTier(opt.id)}
                    className={`rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                      tier === opt.id
                        ? 'border-[#FFB020] bg-[#FFB020]/20 text-[#FFB020]'
                        : 'border-white/10 bg-[#05070B] text-[#8B97A8] hover:text-[#F4F7FA]'
                    }`}
                  >
                    {opt.id === 'ALL' ? t('ranks.allTiers') : formatTierOptionLocalized(opt.id, locale)}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: PERSONAL LEADERBOARD                                           */}
      {/* ===================================================================== */}
      {activeTab === 'players' && (
        <>
          {submitFeedback && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#10B981]/45 bg-[#10B981]/12 px-4 py-3 text-xs font-semibold text-[#10B981]">
              <div className="flex items-center gap-2">
                <CheckCircle size={16} weight="fill" />
                <span>{submitFeedback}</span>
              </div>
              <button
                type="button"
                onClick={() => setSubmitFeedback(null)}
                className="text-[#10B981]/80 hover:text-[#F4F7FA]"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {error && (
            <div className="rounded-2xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/10 px-4 py-3 text-xs text-[#FF3B5C]">
              {error}
            </div>
          )}

          {/* Top 3 Podium Cards */}
          {!loading && podium.length > 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {podium.map((entry, idx) => {
                const medalConfig =
                  idx === 0
                    ? {
                        label: 'RANK #1 · 榜首',
                        border: 'border-[#FFB020]/55',
                        accent: 'text-[#FFB020]',
                        icon: Crown,
                      }
                    : idx === 1
                      ? {
                          label: 'RANK #2 · 榜眼',
                          border: 'border-[#00D4FF]/45',
                          accent: 'text-[#00D4FF]',
                          icon: Medal,
                        }
                      : {
                          label: 'RANK #3 · 探花',
                          border: 'border-[#D97706]/50',
                          accent: 'text-[#F59E0B]',
                          icon: Medal,
                        };
                const Icon = medalConfig.icon;
                const topResult = entry.recentResults[0];
                return (
                  <div
                    key={entry.handle}
                    className={`bezel-card rounded-3xl border p-5 transition hover:-translate-y-0.5 ${medalConfig.border}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 font-mono-num text-xs font-extrabold ${medalConfig.accent}`}
                      >
                        <Icon size={16} weight="fill" />
                        <span>{medalConfig.label}</span>
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/40 bg-[#10B981]/14 px-2 py-0.5 text-[10px] font-bold text-[#10B981]">
                        <SealCheck size={12} weight="fill" />
                        <span>成績已核驗</span>
                      </span>
                    </div>

                    <div className="mt-4 flex items-end justify-between gap-3">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onNavigate(`/u/${entry.handle}`)}
                          className="truncate text-left font-display text-xl font-extrabold text-[#F4F7FA] hover:text-[#00D4FF]"
                        >
                          {entry.playerName}
                        </button>
                        <div className="mt-0.5 font-mono-num text-xs text-[#8B97A8]">
                          @{entry.handle} · {REGION_LABELS[entry.region]} · {entry.district}
                        </div>
                      </div>
                      <div className="shrink-0 text-right font-mono-num">
                        <div className={`text-3xl font-black ${medalConfig.accent}`}>
                          {entry.totalPoints}
                        </div>
                        <div className="text-[10px] text-[#8B97A8]">
                          {entry.validEventsCount} 場有效賽事
                        </div>
                      </div>
                    </div>

                    {topResult && (
                      <div className="mt-4 rounded-2xl border border-white/8 bg-[#05070B] px-3 py-2 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-semibold text-[#A6B4C8]">
                            代表戰績：{topResult.eventName}
                          </span>
                          <span className="font-mono-num shrink-0 font-bold text-[#10B981]">
                            #{topResult.placement} (+{topResult.points})
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Full Ranked Personal Table */}
          <div className="bezel-card overflow-hidden rounded-3xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-[#F4F7FA]">
                  {t('ranks.fullTableTitle', { n: formatNumber(entries.length) })}
                </h2>
                <p className="text-xs text-[#8B97A8]">{t('ranks.fullTableSub')}</p>
              </div>
              {loading && (
                <span className="font-mono-num text-xs text-[#00D4FF]">{t('common.loading')}</span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/8 bg-[#05070B] text-[11px] font-semibold text-[#8B97A8]">
                  <tr>
                    <th className="px-4 py-3">{t('ranks.colRank')}</th>
                    <th className="px-4 py-3">{t('ranks.colPlayer')}</th>
                    <th className="px-4 py-3">{t('ranks.colRegion')}</th>
                    <th className="px-4 py-3 text-right">{t('ranks.colEvents')}</th>
                    <th className="px-4 py-3 text-right">{t('ranks.colPoints')}</th>
                    <th className="px-4 py-3 text-right">{t('ranks.colRecent')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {entries.map((entry) => {
                    const isExpanded = expandedHandle === entry.handle;
                    return (
                      <tr
                        key={`${entry.rank}-${entry.handle}`}
                        className="group transition hover:bg-white/[0.03]"
                      >
                        <td colSpan={6} className="p-0">
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() =>
                              setExpandedHandle((cur) =>
                                cur === entry.handle ? null : entry.handle,
                              )
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setExpandedHandle((cur) =>
                                  cur === entry.handle ? null : entry.handle,
                                );
                              }
                            }}
                            className="grid cursor-pointer grid-cols-12 items-center gap-2 px-4 py-3.5"
                          >
                            <div className="col-span-2 sm:col-span-1 font-mono-num font-extrabold">
                              <span
                                className={
                                  entry.rank === 1
                                    ? 'text-[#FFB020]'
                                    : entry.rank === 2
                                      ? 'text-[#00D4FF]'
                                      : entry.rank === 3
                                        ? 'text-[#F59E0B]'
                                        : 'text-[#8B97A8]'
                                }
                              >
                                #{entry.rank}
                              </span>
                            </div>

                            <div className="col-span-5 sm:col-span-4 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onNavigate(`/u/${entry.handle}`);
                                  }}
                                  className="truncate text-sm font-bold text-[#F4F7FA] hover:text-[#00D4FF]"
                                >
                                  {entry.playerName}
                                </button>
                                <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/35 bg-[#10B981]/12 px-2 py-0.5 text-[10px] font-bold text-[#10B981]">
                                  <SealCheck size={11} weight="fill" />
                                  <span>成績已核驗</span>
                                </span>
                              </div>
                              <div className="mt-0.5 font-mono-num text-[11px] text-[#6E7E94]">
                                @{entry.handle}
                              </div>
                            </div>

                            <div className="hidden sm:block sm:col-span-3 text-[#A6B4C8]">
                              <span className="rounded bg-white/8 px-2 py-0.5 font-mono-num text-[10px] font-bold text-[#00D4FF]">
                                {entry.region}
                              </span>
                              <span className="ml-2 text-xs text-[#A6B4C8]">{entry.district}</span>
                            </div>

                            <div className="col-span-2 sm:col-span-1 text-right font-mono-num text-[#A6B4C8]">
                              {entry.validEventsCount} 場
                            </div>

                            <div className="col-span-2 sm:col-span-2 text-right font-mono-num">
                              <span className="text-base font-extrabold text-[#00D4FF]">
                                {entry.totalPoints}
                              </span>
                              <span className="ml-1 text-[10px] text-[#6E7E94]">pts</span>
                            </div>

                            <div className="col-span-1 flex justify-end text-[#8B97A8]">
                              {isExpanded ? <CaretUp size={15} /> : <CaretDown size={15} />}
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="border-t border-white/6 bg-[#05070B] px-5 py-3.5">
                              <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-[#8B97A8]">
                                <span>
                                  近期已核驗賽事明細（{REGION_LABELS[entry.region]} ·{' '}
                                  {entry.district}）
                                </span>
                                <span>共 {entry.recentResults.length} 筆記錄</span>
                              </div>
                              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                                {entry.recentResults.map((res, rIdx) => (
                                  <div
                                    key={`${entry.handle}-${rIdx}`}
                                    className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#0B0F17] px-3.5 py-2.5"
                                  >
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-1.5">
                                        <span
                                          className={`rounded border px-1.5 py-0.5 font-mono-num text-[10px] font-bold ${TIER_BADGE_STYLES[res.tier]}`}
                                        >
                                          {res.tier}
                                        </span>
                                        <span className="truncate text-xs font-bold text-[#F4F7FA]">
                                          {res.eventName}
                                        </span>
                                      </div>
                                      <div className="mt-1 font-mono-num text-[10px] text-[#6E7E94]">
                                        日期：{res.date} · 最終第 {res.placement} 名
                                      </div>
                                    </div>
                                    <div className="shrink-0 font-mono-num text-sm font-extrabold text-[#10B981]">
                                      +{res.points} pts
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {!loading && entries.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-xs text-[#6E7E94]">
                        此篩選條件下尚無已核驗積分記錄。歡迎點擊上方「投稿核驗成績」提交公開賽戰報。
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: ANTI-ZERG CLUB LEADERBOARD                                     */}
      {/* ===================================================================== */}
      {activeTab === 'clubs' && (
        <>
          {clubError && (
            <div className="rounded-2xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/10 px-4 py-3 text-xs text-[#FF3B5C]">
              {clubError}
            </div>
          )}

          {/* Top 3 Club Podium Cards */}
          {!clubLoading && clubPodium.length > 0 && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {clubPodium.map((club, idx) => {
                const medalConfig =
                  idx === 0
                    ? {
                        label: 'CLUB #1 · 冠軍球會',
                        border: 'border-[#FFB020]/55',
                        accent: 'text-[#FFB020]',
                        icon: Crown,
                      }
                    : idx === 1
                      ? {
                          label: 'CLUB #2 · 亞軍球會',
                          border: 'border-[#00D4FF]/45',
                          accent: 'text-[#00D4FF]',
                          icon: Medal,
                        }
                      : {
                          label: 'CLUB #3 · 季軍球會',
                          border: 'border-[#D97706]/50',
                          accent: 'text-[#F59E0B]',
                          icon: Medal,
                        };
                const Icon = medalConfig.icon;
                return (
                  <div
                    key={club.clubId}
                    className={`bezel-card rounded-3xl border p-5 flex flex-col justify-between gap-4 transition hover:-translate-y-0.5 ${medalConfig.border}`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 font-mono-num text-xs font-extrabold ${medalConfig.accent}`}
                        >
                          <Icon size={16} weight="fill" />
                          <span>{medalConfig.label}</span>
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                            club.qualified
                              ? 'border-[#10B981]/40 bg-[#10B981]/14 text-[#10B981]'
                              : 'border-[#FFB020]/40 bg-[#FFB020]/14 text-[#FFB020]'
                          }`}
                        >
                          {club.qualified ? (
                            <>
                              <SealCheck size={12} weight="fill" />
                              <span>已達標</span>
                            </>
                          ) : (
                            <>
                              <WarningCircle size={12} weight="fill" />
                              <span>未滿 3 人</span>
                            </>
                          )}
                        </span>
                      </div>

                      <div className="flex items-end justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num shrink-0 rounded-lg border border-[#00D4FF]/40 bg-[#00D4FF]/12 px-2 py-0.5 text-xs font-black text-[#00D4FF]">
                              [{club.tag}]
                            </span>
                            <button
                              type="button"
                              onClick={() => onNavigate(`/clubs/${club.clubId}`)}
                              className="truncate text-left font-display text-xl font-extrabold text-[#F4F7FA] hover:text-[#00D4FF]"
                            >
                              {club.name}
                            </button>
                          </div>
                          <div className="mt-1 font-mono-num text-xs text-[#8B97A8]">
                            {getRegionLabel(club.region)} · {club.city} · {club.district}
                          </div>
                        </div>

                        <div className="shrink-0 text-right font-mono-num">
                          <div className={`text-3xl font-black ${medalConfig.accent}`}>
                            {club.weightedScore.toFixed(1)}
                          </div>
                          <div className="text-[10px] text-[#8B97A8]">加權總分</div>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/8 bg-[#05070B] px-3.5 py-2.5 text-[11px]">
                      <div className="font-mono-num text-[#A6B4C8]">
                        Top-5 均分{' '}
                        <strong className="text-[#F4F7FA]">{club.avgTop5Points.toFixed(1)}</strong>
                        <span className="mx-1.5 text-[#6E7E94]">·</span>
                        活躍{' '}
                        <strong className="text-[#10B981]">
                          {club.activeMembersCount}/{club.primaryMemberCount}
                        </strong>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigate(`/clubs/${club.clubId}`)}
                        className="inline-flex shrink-0 items-center gap-1 font-bold text-[#00D4FF] hover:underline"
                      >
                        <span>查看俱樂部</span>
                        <ArrowRight size={12} weight="bold" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Full Ranked Club Table */}
          <div className="bezel-card overflow-hidden rounded-3xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-[#F4F7FA]">
                  {t('ranks.fullClubTableTitle', { n: formatNumber(clubRows.length) })}
                </h2>
                <p className="text-xs text-[#8B97A8]">{t('ranks.fullClubTableSub')}</p>
              </div>
              {clubLoading && (
                <span className="font-mono-num text-xs text-[#00D4FF]">{t('common.loading')}</span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/8 bg-[#05070B] text-[11px] font-semibold text-[#8B97A8]">
                  <tr>
                    <th className="px-4 py-3">{t('ranks.colRank')}</th>
                    <th className="px-4 py-3">{t('ranks.colClub')}</th>
                    <th className="px-4 py-3 text-right">{t('ranks.weightedScore')}</th>
                    <th className="px-4 py-3 text-right">{t('ranks.avgTop5')}</th>
                    <th className="px-4 py-3 text-right">{t('ranks.activeMembers')}</th>
                    <th className="px-4 py-3 text-right">{t('ranks.colAction')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {clubRows.map((club) => {
                    const isExpanded = expandedClubId === club.clubId;
                    const memberLookup = clubMembersCache[club.clubId] ?? {};
                    return (
                      <tr key={club.clubId} className="group transition hover:bg-white/[0.03]">
                        <td colSpan={6} className="p-0">
                          <div
                            role="button"
                            tabIndex={0}
                            onClick={() => void handleToggleClubExpand(club.clubId)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                void handleToggleClubExpand(club.clubId);
                              }
                            }}
                            className="grid cursor-pointer grid-cols-12 items-center gap-2 px-4 py-3.5"
                          >
                            <div className="col-span-2 sm:col-span-1 font-mono-num font-extrabold">
                              <span
                                className={
                                  club.rank === 1
                                    ? 'text-[#FFB020]'
                                    : club.rank === 2
                                      ? 'text-[#00D4FF]'
                                      : club.rank === 3
                                        ? 'text-[#F59E0B]'
                                        : 'text-[#8B97A8]'
                                }
                              >
                                #{club.rank}
                              </span>
                            </div>

                            <div className="col-span-5 sm:col-span-4 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono-num rounded border border-[#00D4FF]/40 bg-[#00D4FF]/12 px-1.5 py-0.5 text-[10px] font-black text-[#00D4FF]">
                                  [{club.tag}]
                                </span>
                                <span className="truncate text-sm font-bold text-[#F4F7FA]">
                                  {club.name}
                                </span>
                              </div>
                              <div className="mt-0.5 text-[11px] text-[#8B97A8]">
                                {getRegionLabel(club.region)} · {club.city} · {club.district}
                              </div>
                            </div>

                            <div className="col-span-2 sm:col-span-2 text-right font-mono-num">
                              <span className="text-base font-extrabold text-[#00D4FF]">
                                {club.weightedScore.toFixed(1)}
                              </span>
                              <span className="ml-1 text-[10px] text-[#6E7E94]">pts</span>
                            </div>

                            <div className="hidden sm:block sm:col-span-1 text-right font-mono-num text-[#A6B4C8]">
                              {club.avgTop5Points.toFixed(1)}
                            </div>

                            <div className="col-span-3 sm:col-span-2 text-right">
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                <span className="font-mono-num text-xs font-bold text-[#F4F7FA]">
                                  {club.activeMembersCount}/{club.primaryMemberCount} 人
                                </span>
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                    club.qualified
                                      ? 'border-[#10B981]/40 bg-[#10B981]/12 text-[#10B981]'
                                      : 'border-[#FFB020]/40 bg-[#FFB020]/12 text-[#FFB020]'
                                  }`}
                                >
                                  {club.qualified ? '已達標' : '未滿 3 人'}
                                </span>
                              </div>
                            </div>

                            <div className="hidden sm:flex sm:col-span-2 items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onNavigate(`/clubs/${club.clubId}`);
                                }}
                                className="inline-flex items-center gap-1 rounded-full border border-[#00D4FF]/40 bg-[#00D4FF]/10 px-3 py-1 text-[11px] font-bold text-[#00D4FF] transition hover:bg-[#00D4FF]/20"
                              >
                                <span>查看俱樂部 →</span>
                              </button>
                              <span className="text-[#8B97A8]">
                                {isExpanded ? <CaretUp size={15} /> : <CaretDown size={15} />}
                              </span>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="border-t border-white/6 bg-[#05070B] px-5 py-4 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                <span className="font-semibold text-[#8B97A8]">
                                  主屬成員貢獻明細（僅計算 Primary Club 唯一綁定成員 · Top-5 總分{' '}
                                  {club.rawTop5Sum.toFixed(1)}）
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onNavigate(`/clubs/${club.clubId}`)}
                                  className="inline-flex items-center gap-1 font-bold text-[#00D4FF] hover:underline"
                                >
                                  <span>開啟俱樂部詳情頁 →</span>
                                </button>
                              </div>

                              {club.topContributors.length > 0 ? (
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                  {club.topContributors.map((contrib, cIdx) => {
                                    const member = memberLookup[contrib.bladerId];
                                    const tierColor =
                                      contrib.weight >= 1
                                        ? 'border-[#10B981]/40 bg-[#10B981]/12 text-[#10B981]'
                                        : contrib.weight >= 0.5
                                          ? 'border-[#00D4FF]/40 bg-[#00D4FF]/12 text-[#00D4FF]'
                                          : 'border-[#FFB020]/40 bg-[#FFB020]/12 text-[#FFB020]';
                                    return (
                                      <div
                                        key={contrib.bladerId}
                                        className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#0B0F17] px-3.5 py-2.5"
                                      >
                                        <div className="min-w-0">
                                          <div className="flex items-center gap-1.5">
                                            <span className="font-mono-num text-[10px] font-bold text-[#6E7E94]">
                                              #{cIdx + 1}
                                            </span>
                                            {member ? (
                                              <button
                                                type="button"
                                                onClick={() => onNavigate(`/u/${member.handle}`)}
                                                className="truncate text-xs font-bold text-[#F4F7FA] hover:text-[#00D4FF]"
                                              >
                                                {member.displayName}
                                              </button>
                                            ) : (
                                              <span className="truncate font-mono-num text-xs font-bold text-[#F4F7FA]">
                                                {contrib.bladerId}
                                              </span>
                                            )}
                                            <span
                                              className={`rounded-full border px-1.5 py-0.5 font-mono-num text-[10px] font-bold ${tierColor}`}
                                            >
                                              {formatWeightPct(contrib.weight)}
                                            </span>
                                          </div>
                                          <div className="mt-0.5 font-mono-num text-[10px] text-[#6E7E94]">
                                            {member ? `@${member.handle} · ` : ''}
                                            原始 {contrib.rawPoints} pts ×{' '}
                                            {formatWeightPct(contrib.weight)}
                                          </div>
                                        </div>
                                        <div className="shrink-0 font-mono-num text-sm font-extrabold text-[#10B981]">
                                          +{contrib.weightedPoints.toFixed(1)}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <p className="text-xs text-[#6E7E94]">
                                  此俱樂部尚無主屬計分成員記錄。
                                </p>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}

                  {!clubLoading && clubRows.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-xs text-[#6E7E94]">
                        此地區目前尚無俱樂部排行數據。歡迎前往俱樂部廣場創辦新俱樂部。
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Submit Verified Result Modal */}
      {showSubmitModal && (
        <div
          className="safe-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 backdrop-blur-md"
          onClick={() => setShowSubmitModal(false)}
        >
          <div
            className="bezel-outer my-auto max-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-2rem)] w-full max-w-lg overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <form onSubmit={handleSubmitResult} className="bezel-inner p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-extrabold text-[#F4F7FA]">
                    投稿核驗成績
                  </h2>
                  <p className="mt-0.5 text-xs text-[#8B97A8]">
                    提交公開賽事名次與對陣證明，核驗通過後自動計入地區民間積分總榜。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="rounded-full border border-white/12 p-1.5 text-[#A6B4C8] hover:text-[#F4F7FA]"
                >
                  <X size={15} />
                </button>
              </div>

              {submitError && (
                <div className="rounded-xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-3.5 py-2 text-xs text-[#FF3B5C]">
                  {submitError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">選手名稱 *</label>
                  <input
                    required
                    value={form.playerName}
                    onChange={(e) => setForm((f) => ({ ...f, playerName: e.target.value }))}
                    placeholder="例如：阿南 Nam"
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA] focus:border-[#00D4FF] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">
                    代碼 @handle（選填）
                  </label>
                  <input
                    value={form.handle}
                    onChange={(e) => setForm((f) => ({ ...f, handle: e.target.value }))}
                    placeholder="nam_mk"
                    className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA] focus:border-[#00D4FF] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">地區</label>
                  <select
                    value={form.region}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, region: e.target.value as LeaderboardRegionCode }))
                    }
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA]"
                  >
                    {(['HK', 'TW', 'JP', 'SEA', 'CN'] as LeaderboardRegionCode[]).map((r) => (
                      <option key={r} value={r}>
                        {REGION_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">分區 / 城市</label>
                  <input
                    value={form.district}
                    onChange={(e) => setForm((f) => ({ ...f, district: e.target.value }))}
                    placeholder="例如：旺角 Mong Kok"
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA]"
                  />
                </div>
                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">賽事名稱 *</label>
                  <input
                    required
                    value={form.eventName}
                    onChange={(e) => setForm((f) => ({ ...f, eventName: e.target.value }))}
                    placeholder="例如：香港旺角週六 35 人公開賽"
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA] focus:border-[#00D4FF] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">賽事級別</label>
                  <select
                    value={form.tier}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, tier: e.target.value as CommunityEventTier }))
                    }
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA]"
                  >
                    <option value="GP">GP 大獎賽 (冠軍 100 pts)</option>
                    <option value="G1">G1 區域大賽 (冠軍 60 pts)</option>
                    <option value="G2">G2 公開賽 (冠軍 35 pts)</option>
                    <option value="G3">G3 門店賽 (冠軍 20 pts)</option>
                    <option value="S1">S1 社群賽 (冠軍 10 pts)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">最終名次</label>
                  <input
                    type="number"
                    min={1}
                    max={128}
                    value={form.placement}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        placement: Math.max(1, Number(e.target.value) || 1),
                      }))
                    }
                    className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA]"
                  />
                </div>

                {/* v5 Verification Level & Field Size */}
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">核驗級別（選填）</label>
                  <select
                    value={form.verificationLevel}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        verificationLevel: e.target.value as LeaderboardVerificationLevel,
                      }))
                    }
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA]"
                  >
                    {VERIFICATION_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">參賽總人數（選填）</label>
                  <input
                    type="number"
                    min={2}
                    max={512}
                    value={form.fieldSize}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        fieldSize: Math.max(2, Number(e.target.value) || 2),
                      }))
                    }
                    className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">比賽日期</label>
                  <input
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                    className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">戰報連結（選填）</label>
                  <input
                    type="url"
                    value={form.proofUrl}
                    onChange={(e) => setForm((f) => ({ ...f, proofUrl: e.target.value }))}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA]"
                  />
                </div>
              </div>

              {/* Independent L2/L3 Witness Weighting Hint & Live Preview */}
              <div className="rounded-2xl border border-[#00D4FF]/30 bg-[#00D4FF]/10 px-4 py-3 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#A6B4C8]">
                    依公開權重表預估積分（基礎 {weightedPreview.basePoints} ×{' '}
                    <strong className="font-mono-num text-[#00D4FF]">
                      {Math.round(weightedPreview.multiplier * 100)}%
                    </strong>
                    ）：
                  </span>
                  <span className="font-mono-num text-base font-extrabold text-[#00D4FF]">
                    +{weightedPreview.awardedPoints} pts
                  </span>
                </div>
                <p className="text-[11px] leading-relaxed text-[#8B97A8]">
                  <strong className="text-[#10B981]">L2/L3 獨立見證提示：</strong>
                  GP / G1 賽事須達 ≥ 8 人且邀請無利益衝突之獨立見證裁判核驗（WITNESS_CERTIFIED），方可解鎖{' '}
                  <strong className="text-[#F4F7FA]">100% 滿額積分</strong>；未見證之 GP/G1 將折算為 75%（主辦核驗）或 50%（自報 / 不滿 8 人）。
                </p>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="rounded-full border border-white/14 px-4 py-2 text-xs text-[#A6B4C8]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-full bg-[#00D4FF] px-5 py-2 text-xs font-extrabold text-[#05070B] hover:bg-[#3CE0FF] disabled:opacity-50"
                >
                  {submitting ? '提交中...' : '送出核驗申請'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
