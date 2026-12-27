import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowRight,
  ArrowsLeftRight,
  ChartBar,
  ChatCircleText,
  Check,
  Copy,
  Crown,
  Flag,
  GlobeHemisphereEast,
  Image,
  PaperPlaneRight,
  Prohibit,
  Rows,
  ShieldCheck,
  Sparkle,
  Trophy,
  WarningCircle,
} from '@phosphor-icons/react';
import type { MatchupCell, PartTelemetryEntry, SegmentTelemetryReport } from '@beyblade-x/domain';
import {
  filterBlockedUserContent,
  type UgcBlockUserDto,
  type UgcReportReason,
} from '@beyblade-x-arena/sync-protocol';
import { api } from '../lib/api.ts';
import { useI18n } from '../lib/i18n.tsx';
import { buildMetaReportPosterInput } from '../lib/metaPosterHelper.ts';
import { makeZhText } from '../lib/zhText.ts';
import type { DiscussionPost, MetaApiResponse, TournamentSummary } from '../lib/types.ts';
import { ComboThumbStrip, PartThumbnail } from '../components/PartThumbnail.tsx';
import { ResultPosterSheet } from '../components/ResultPosterSheet.tsx';
import {
  CATEGORY_LABELS,
  LINE_LABELS,
  PART_BY_ID,
  PART_BY_MOLD,
  formatComboDisplay,
  formatPartName,
  formatSignatureDisplay,
  resolveSignatureToParts,
} from '../lib/partsHelpers.ts';

interface MetaViewProps {
  tournamentId: string;
  initialDiscussionFilter?: {
    targetType: 'ALL' | 'PART' | 'DECK' | 'TOURNAMENT';
    targetId: string;
  } | null;
  onSelectTournament: (id: string) => void;
  onNavigate: (path: string) => void;
}

type SegmentKey = 'ALL' | 'SWISS' | 'TOPCUT';
type TierKey = 'S' | 'A' | 'B' | 'C';

const VIEWER_USER_ID = 'viewer-hk-local';
const TIER_STORAGE_KEY = 'bxa_tier_list_v2';

const DEFAULT_TIERS: Record<TierKey, string[]> = {
  S: ['ux20-glory-valkyrie', 'ux03-wizard-rod', 'ux14-shark-scale', 'cx-chip-emperor'],
  A: ['cx13-metal-blitz', 'bit-tr', 'bit-h', 'bit-e'],
  B: ['ux19-bullet-griffon', 'ux21-hells-nether', 'ux22-vanish-lucifer', 'bit-lr'],
  C: ['bx49-dran-strike', 'ux16-clock-mirage', 'ratchet-9-60', 'ratchet-1-60'],
};

const TIER_STYLES: Record<TierKey, { label: string; badge: string; border: string }> = {
  S: {
    label: 'S 級 · 環境核心',
    badge: 'bg-[#FFB020] text-[#05070B]',
    border: 'border-[#FFB020]/35',
  },
  A: {
    label: 'A 級 · 賽場主力',
    badge: 'bg-[#00D4FF] text-[#05070B]',
    border: 'border-[#00D4FF]/35',
  },
  B: {
    label: 'B 級 · 戰術奇兵',
    badge: 'bg-[#10B981] text-[#05070B]',
    border: 'border-[#10B981]/35',
  },
  C: {
    label: 'C 級 · 特定對局',
    badge: 'bg-white/20 text-[#F4F7FA]',
    border: 'border-white/12',
  },
};

function loadInitialTiers(): Record<TierKey, string[]> {
  try {
    const raw = localStorage.getItem(TIER_STORAGE_KEY);
    if (!raw) return DEFAULT_TIERS;
    const parsed = JSON.parse(raw) as Partial<Record<TierKey, string[]>>;
    if (parsed.S && parsed.A && parsed.B && parsed.C) {
      return {
        S: parsed.S,
        A: parsed.A,
        B: parsed.B,
        C: parsed.C,
      };
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_TIERS;
}

export function MetaView({
  tournamentId,
  initialDiscussionFilter,
  onSelectTournament,
  onNavigate,
}: MetaViewProps) {
  const { locale, t, formatDate } = useI18n();
  const zh = makeZhText(locale);
  const [pageTab, setPageTab] = useState<'analytics' | 'tierlist'>('analytics');
  const [tournaments, setTournaments] = useState<TournamentSummary[]>([]);
  const [scopeMode, setScopeMode] = useState<'TOURNAMENT' | 'GLOBAL'>(
    tournamentId ? 'TOURNAMENT' : 'GLOBAL',
  );
  const [segment, setSegment] = useState<SegmentKey>('ALL');
  const [regionFilter, setRegionFilter] = useState<string>('ALL');
  const [formatFilter, setFormatFilter] = useState<'ALL' | '3ON3' | '1ON1'>('ALL');
  const [windowDays, setWindowDays] = useState<number | null>(null);
  const [minPlayers, setMinPlayers] = useState<number>(0);
  const [skillTier, setSkillTier] = useState<'ALL' | 'HIGH_ELO'>('ALL');
  const [partCatFilter, setPartCatFilter] = useState<'ALL' | 'BLADE' | 'RATCHET' | 'BIT' | 'CX'>('ALL');
  const [meta, setMeta] = useState<MetaApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCell, setSelectedCell] = useState<MatchupCell | null>(null);
  const [metaPosterOpen, setMetaPosterOpen] = useState(false);

  // Interactive Drag-and-Drop Tier List State
  const [tiers, setTiers] = useState<Record<TierKey, string[]>>(loadInitialTiers);
  const [draggedPartId, setDraggedPartId] = useState<string | null>(null);
  const [dragOverTier, setDragOverTier] = useState<TierKey | null>(null);
  const [copiedTierText, setCopiedTierText] = useState(false);

  // Entity-Anchored Discussions
  const [discType, setDiscType] = useState<'ALL' | 'PART' | 'DECK' | 'TOURNAMENT'>(
    initialDiscussionFilter?.targetType ?? 'ALL',
  );
  const [discTargetId, setDiscTargetId] = useState<string>(
    initialDiscussionFilter?.targetId ?? '',
  );
  const [posts, setPosts] = useState<DiscussionPost[]>([]);
  const [blocks, setBlocks] = useState<UgcBlockUserDto[]>([]);
  const [authorName, setAuthorName] = useState('MK_Blader_HK');
  const [newPostType, setNewPostType] = useState<'PART' | 'DECK' | 'TOURNAMENT'>('TOURNAMENT');
  const [newPostTargetId, setNewPostTargetId] = useState('ux20-glory-valkyrie');
  const [newPostBody, setNewPostBody] = useState('');
  const [posting, setPosting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(TIER_STORAGE_KEY, JSON.stringify(tiers));
    } catch {
      // ignore
    }
  }, [tiers]);

  useEffect(() => {
    if (initialDiscussionFilter) {
      setDiscType(initialDiscussionFilter.targetType);
      setDiscTargetId(initialDiscussionFilter.targetId);
      if (initialDiscussionFilter.targetType !== 'ALL') {
        setNewPostType(initialDiscussionFilter.targetType);
      }
      if (initialDiscussionFilter.targetId) {
        setNewPostTargetId(initialDiscussionFilter.targetId);
      }
    }
  }, [initialDiscussionFilter]);

  const loadMeta = useCallback(async () => {
    setLoading(true);
    try {
      const listRes = await api.listTournaments();
      setTournaments(listRes.tournaments);
      const validId =
        listRes.tournaments.find((tr) => tr.id === tournamentId)?.id ??
        listRes.tournaments[0]?.id ??
        null;

      if (scopeMode === 'GLOBAL' || !validId) {
        const metaRes = await api.getMeta({
          segment,
          region: regionFilter,
          format: formatFilter,
          windowDays,
          minPlayers,
          skillTier,
        });
        setMeta(metaRes);
        return;
      }

      const metaRes = await api.getMeta({ tournamentId: validId, segment });
      setMeta(metaRes);
    } catch {
      setMeta(null);
    } finally {
      setLoading(false);
    }
  }, [tournamentId, scopeMode, segment, regionFilter, formatFilter, windowDays, minPlayers, skillTier]);

  const loadDiscussions = useCallback(async () => {
    try {
      const res = await api.getDiscussions({
        targetType: discType === 'ALL' ? undefined : discType,
        targetId: discTargetId.trim() || undefined,
        viewerUserId: VIEWER_USER_ID,
      });
      setPosts(res.discussions ?? res.posts ?? []);
    } catch {
      // ignore
    }
  }, [discType, discTargetId]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  useEffect(() => {
    void loadDiscussions();
  }, [loadDiscussions]);

  const movePartToTier = (partId: string, targetTier: TierKey) => {
    setTiers((prev) => {
      const next: Record<TierKey, string[]> = {
        S: prev.S.filter((id) => id !== partId),
        A: prev.A.filter((id) => id !== partId),
        B: prev.B.filter((id) => id !== partId),
        C: prev.C.filter((id) => id !== partId),
      };
      next[targetTier] = [...next[targetTier], partId];
      return next;
    });
  };

  const copyTierListSummary = async () => {
    const lines = (['S', 'A', 'B', 'C'] as TierKey[]).map((tier) => {
      const names = tiers[tier]
        .map((id) => {
          const part = PART_BY_ID.get(id);
          return part ? formatPartName(part, locale) : id;
        })
        .join(' / ');
      return `[${tier}] ${names}`;
    });
    try {
      await navigator.clipboard.writeText(`${t('meta.title')}\n${lines.join('\n')}`);
      setCopiedTierText(true);
      setTimeout(() => setCopiedTierText(false), 2400);
    } catch {
      // ignore
    }
  };

  const tierDesc = (tierKey: TierKey): string => {
    switch (tierKey) {
      case 'S':
        return t('meta.tierS');
      case 'A':
        return t('meta.tierA');
      case 'B':
        return t('meta.tierB');
      default:
        return t('meta.tierC');
    }
  };

  const activeSegmentReport: SegmentTelemetryReport | null = useMemo(() => {
    if (!meta) return null;
    if (segment === 'SWISS') return meta.swiss;
    if (segment === 'TOPCUT') return meta.topCut;
    return meta.all;
  }, [meta, segment]);

  const selectedTournament = useMemo(() => {
    if (scopeMode === 'GLOBAL') return null;
    return (
      tournaments.find((tr) => tr.id === tournamentId) ??
      tournaments[0] ??
      null
    );
  }, [scopeMode, tournaments, tournamentId]);

  const filteredParts: PartTelemetryEntry[] = useMemo(() => {
    const raw = activeSegmentReport?.parts ?? [];
    if (partCatFilter === 'ALL') return raw;
    return raw.filter((entry) => {
      const cat = PART_BY_MOLD.get(entry.canonicalMoldId)?.category;
      if (!cat) return false;
      if (partCatFilter === 'BLADE') {
        return (
          cat === 'BLADE' ||
          cat === 'UX_EXPAND_BLADE' ||
          cat === 'CX_MAIN_BLADE' ||
          cat === 'CX_METAL_BLADE'
        );
      }
      if (partCatFilter === 'RATCHET') return cat === 'RATCHET';
      if (partCatFilter === 'BIT') {
        return cat === 'BIT' || cat === 'RATCHET_INTEGRATED_BIT';
      }
      if (partCatFilter === 'CX') return cat.startsWith('CX_');
      return true;
    });
  }, [activeSegmentReport, partCatFilter]);

  const metaPosterInput = useMemo(() => {
    if (!meta) return null;
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://bxarena.com';
    const isGlobal = scopeMode === 'GLOBAL' || !selectedTournament;
    const regionText =
      regionFilter === 'ALL' ? zh('全球公開賽區', 'Global Public Events') : regionFilter;
    const title = isGlobal
      ? `${zh('Beyblade X 環境統計報告', 'Beyblade X Meta Report')} · ${regionText}`
      : selectedTournament.name;
    const subtitle = isGlobal
      ? `${regionText} · ${formatFilter === 'ALL' ? zh('全部賽制', 'All Formats') : formatFilter}${windowDays ? ` · ${zh(`近 ${windowDays} 天`, `Last ${windowDays}d`)}` : ''}${skillTier === 'HIGH_ELO' ? ' · High-Elo ≥1550' : ''}`
      : `${selectedTournament.city}${selectedTournament.venueAddress ? ` · ${selectedTournament.venueAddress}` : ''} ｜ ${selectedTournament.playerCount} ${zh('位陀螺手', 'bladers')}`;
    const shareUrl = isGlobal
      ? `${origin}/meta`
      : `${origin}/tournaments/${encodeURIComponent(selectedTournament.id)}`;

    return buildMetaReportPosterInput({
      meta,
      segment,
      title,
      subtitle,
      scopeBadge: isGlobal
        ? zh('全球分區環境報告', 'GLOBAL META REPORT')
        : zh('賽後冠軍 3on3 環境報', 'EVENT META REPORT'),
      shareUrl,
      joinCode: selectedTournament?.joinCode,
      locale,
    });
  }, [meta, scopeMode, selectedTournament, regionFilter, formatFilter, windowDays, skillTier, segment, locale]);

  const topMatrixCombos = useMemo(() => {
    return (activeSegmentReport?.combos ?? []).slice(0, 6);
  }, [activeSegmentReport]);

  const visiblePosts = useMemo(
    () => filterBlockedUserContent(posts, blocks, VIEWER_USER_ID),
    [posts, blocks],
  );

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostBody.trim()) return;
    setPosting(true);
    try {
      await api.createDiscussion({
        targetType: newPostType,
        targetId:
          newPostType === 'TOURNAMENT'
            ? tournamentId
            : newPostTargetId.trim() || 'ux20-glory-valkyrie',
        authorName: authorName.trim() || 'HK Blader',
        body: newPostBody.trim(),
      });
      setNewPostBody('');
      setToast('已通過內容安全檢查並發佈實戰筆記！');
      await loadDiscussions();
      setTimeout(() => setToast(null), 3500);
    } catch (err) {
      setToast(err instanceof Error ? err.message : '發佈失敗');
    } finally {
      setPosting(false);
    }
  };

  const handleReportPost = async (post: DiscussionPost, blockAuthor: boolean) => {
    try {
      const reason: UgcReportReason = blockAuthor ? 'HARASSMENT_OR_HATE' : 'SPAM_OR_FAKE_EVENT';
      await api.reportDiscussion(post.postId, {
        reporterUserId: VIEWER_USER_ID,
        targetUserId: post.authorId,
        reason,
        details: blockAuthor ? 'User blocked' : 'Flagged for moderation',
        blockAuthor,
      });
      if (blockAuthor) {
        setBlocks((prev) => [
          ...prev,
          {
            blockerUserId: VIEWER_USER_ID,
            blockedUserId: post.authorId,
            createdAtUtc: Date.now(),
          },
        ]);
        setToast(`已封鎖 ${post.authorName} 並隱藏其所有貼文`);
      } else {
        setToast('已送出內容舉報至社群審核佇列');
      }
      setTimeout(() => setToast(null), 4000);
    } catch {
      setToast('舉報提交失敗');
    }
  };

  const finishShares = activeSegmentReport?.globalFinishShares ?? {
    SPIN: 0,
    OVER: 0,
    BURST: 0,
    XTREME: 0,
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-8 space-y-6">
      {/* Header & Mode Switch */}
      <div className="bezel-outer">
        <div className="bezel-inner p-6 sm:p-8 space-y-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#F4F7FA] sm:text-4xl">
                {t('meta.title')}
              </h1>
              <p className="mt-1.5 text-sm text-[#A6B4C8]">
                {t('meta.sub')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-full border border-white/10 bg-[#05070B] p-1">
                <button
                  type="button"
                  onClick={() => setPageTab('analytics')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
                    pageTab === 'analytics'
                      ? 'bg-[#00D4FF] text-[#05070B]'
                      : 'text-[#A6B4C8] hover:text-white'
                  }`}
                >
                  <ChartBar size={15} weight="bold" />
                  <span>{t('meta.tabAnalytics')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPageTab('tierlist')}
                  className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold transition ${
                    pageTab === 'tierlist'
                      ? 'bg-[#FFB020] text-[#05070B]'
                      : 'text-[#A6B4C8] hover:text-white'
                  }`}
                >
                  <Rows size={15} weight="bold" />
                  <span>{t('meta.tabTierList')}</span>
                </button>
              </div>

              <button
                type="button"
                disabled={!metaPosterInput}
                onClick={() => setMetaPosterOpen(true)}
                data-testid="open-meta-poster-btn"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FFB020] px-4 py-2 text-xs font-extrabold text-[#05070B] transition hover:bg-[#FFC24D] disabled:opacity-45"
              >
                <Image size={15} weight="bold" />
                <span>{zh('生成冠軍 3on3＋環境實拍海報', 'Generate Meta Photo Poster')}</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('/leaderboard')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#FFB020]/45 bg-[#FFB020]/12 px-4 py-2 text-xs font-bold text-[#FFB020] transition hover:bg-[#FFB020] hover:text-[#05070B]"
              >
                <Trophy size={15} weight="fill" />
                <span>{t('meta.ranksBtn')}</span>
                <ArrowRight size={13} weight="bold" />
              </button>
            </div>
          </div>

          {pageTab === 'analytics' && (
            <div className="space-y-3 border-t border-white/8 pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Scope Switch: Global vs Single Tournament */}
                  <div className="inline-flex rounded-full border border-white/10 bg-[#05070B] p-1">
                    <button
                      type="button"
                      data-testid="meta-scope-global"
                      onClick={() => setScopeMode('GLOBAL')}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold transition ${
                        scopeMode === 'GLOBAL'
                          ? 'bg-[#00D4FF] text-[#05070B]'
                          : 'text-[#8B97A8] hover:text-white'
                      }`}
                    >
                      <GlobeHemisphereEast size={13} weight="bold" />
                      <span>{zh('全球／分區環境', 'Global Meta')}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="meta-scope-tournament"
                      disabled={tournaments.length === 0}
                      onClick={() => setScopeMode('TOURNAMENT')}
                      className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold transition disabled:opacity-40 ${
                        scopeMode === 'TOURNAMENT'
                          ? 'bg-[#FFB020] text-[#05070B]'
                          : 'text-[#8B97A8] hover:text-white'
                      }`}
                    >
                      <Trophy size={13} weight="bold" />
                      <span>{zh('單場賽事', 'Single Event')}</span>
                    </button>
                  </div>

                  {scopeMode === 'TOURNAMENT' && (
                    <select
                      value={tournaments.some((tr) => tr.id === tournamentId) ? tournamentId : (tournaments[0]?.id ?? '')}
                      onChange={(e) => e.target.value && onSelectTournament(e.target.value)}
                      aria-label={t('meta.tabAnalytics')}
                      className="rounded-full border border-white/12 bg-[#05070B] px-4 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
                    >
                      {tournaments.length === 0 && <option value="">—</option>}
                      {tournaments.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {tr.name}
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="inline-flex rounded-full border border-white/10 bg-[#05070B] p-1">
                    {(
                      [
                        { id: 'ALL', label: t('meta.segAll') },
                        { id: 'SWISS', label: t('meta.segSwiss') },
                        { id: 'TOPCUT', label: t('meta.segTopCut') },
                      ] as const
                    ).map((seg) => (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => setSegment(seg.id)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                          segment === seg.id
                            ? 'bg-[#00D4FF] text-[#05070B]'
                            : 'text-[#8B97A8] hover:text-white'
                        }`}
                      >
                        {seg.label}
                      </button>
                    ))}
                  </div>
                </div>

                {activeSegmentReport && (
                  <div className="flex flex-wrap items-center gap-3 font-mono-num text-xs">
                    <span className="text-[#10B981]">Spin {(finishShares.SPIN * 100).toFixed(1)}%</span>
                    <span className="text-[#00D4FF]">Over {(finishShares.OVER * 100).toFixed(1)}%</span>
                    <span className="text-[#FF3B5C]">
                      Burst {(finishShares.BURST * 100).toFixed(1)}%
                    </span>
                    <span className="text-[#FFB020]">
                      Xtreme {(finishShares.XTREME * 100).toFixed(1)}%
                    </span>
                  </div>
                )}
              </div>

              {/* Stratified Global Filters Row */}
              {scopeMode === 'GLOBAL' && (
                <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/8 bg-[#05070B]/80 px-3.5 py-2.5 text-xs">
                  <select
                    value={regionFilter}
                    onChange={(e) => setRegionFilter(e.target.value)}
                    aria-label={zh('篩選地區', 'Filter region')}
                    className="rounded-full border border-white/12 bg-[#0B0F17] px-3 py-1.5 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
                  >
                    <option value="ALL">{zh('全部地區 (Global)', 'All Regions')}</option>
                    <option value="HK">{zh('香港 (HK)', 'Hong Kong (HK)')}</option>
                    <option value="TW">{zh('台灣 (TW)', 'Taiwan (TW)')}</option>
                    <option value="JP">{zh('日本 (JP)', 'Japan (JP)')}</option>
                    <option value="SG">{zh('新加坡 (SG)', 'Singapore (SG)')}</option>
                    <option value="TH">{zh('泰國 (TH)', 'Thailand (TH)')}</option>
                    <option value="MY">{zh('馬來西亞 (MY)', 'Malaysia (MY)')}</option>
                    <option value="CN">{zh('中國內地 (CN)', 'Mainland China (CN)')}</option>
                  </select>

                  <div className="inline-flex rounded-full border border-white/10 bg-[#0B0F17] p-0.5">
                    {(
                      [
                        { id: 'ALL', label: zh('全部賽制', 'All') },
                        { id: '3ON3', label: '3on3' },
                        { id: '1ON1', label: '1on1' },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setFormatFilter(f.id)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                          formatFilter === f.id
                            ? 'bg-[#00D4FF] text-[#05070B]'
                            : 'text-[#8B97A8] hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  <select
                    value={windowDays ?? 0}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setWindowDays(v > 0 ? v : null);
                    }}
                    aria-label={zh('篩選時間窗', 'Filter time window')}
                    className="rounded-full border border-white/12 bg-[#0B0F17] px-3 py-1.5 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
                  >
                    <option value={0}>{zh('不限時間', 'All Time')}</option>
                    <option value={7}>{zh('近 7 天', 'Last 7 days')}</option>
                    <option value={30}>{zh('近 30 天', 'Last 30 days')}</option>
                    <option value={90}>{zh('近 90 天', 'Last 90 days')}</option>
                  </select>

                  <select
                    value={minPlayers}
                    onChange={(e) => setMinPlayers(Number(e.target.value))}
                    aria-label={zh('最低參賽人數', 'Min entrants')}
                    className="rounded-full border border-white/12 bg-[#0B0F17] px-3 py-1.5 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
                  >
                    <option value={0}>{zh('全部規模', 'Any Size')}</option>
                    <option value={8}>{zh('8人以上賽事', '8+ Entrants')}</option>
                    <option value={16}>{zh('16人以上大賽', '16+ Entrants')}</option>
                    <option value={32}>{zh('32人以上大賽', '32+ Entrants')}</option>
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      setSkillTier((cur) => (cur === 'HIGH_ELO' ? 'ALL' : 'HIGH_ELO'))
                    }
                    className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
                      skillTier === 'HIGH_ELO'
                        ? 'border-[#FFB020] bg-[#FFB020]/18 text-[#FFB020]'
                        : 'border-white/12 bg-[#0B0F17] text-[#8B97A8] hover:text-white'
                    }`}
                  >
                    <Sparkle size={12} weight="fill" />
                    <span>{zh('高分段 (Glicko ≥ 1550)', 'High-Elo ≥ 1550')}</span>
                  </button>
                </div>
              )}

              {/* Dual-Track Data-Lineage & Anti-Leakage Transparency Bar */}
              {activeSegmentReport && (
                <div
                  data-testid="meta-lineage-bar"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/8 bg-[#05070B]/70 px-3.5 py-2 text-[11px] text-[#A6B4C8]"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-num">
                    {meta?.includedTournamentCount !== undefined && (
                      <span>
                        {zh('收錄賽事', 'Events')}:{' '}
                        <strong className="text-[#F4F7FA]">{meta.includedTournamentCount}</strong>
                      </span>
                    )}
                    <span>
                      {zh('配置快照', 'Decks')}:{' '}
                      <strong className="text-[#F4F7FA]">{activeSegmentReport.totalSnapshots}</strong>
                    </span>
                    <span>
                      {zh('對局總數', 'Matches')}:{' '}
                      <strong className="text-[#00D4FF]">{activeSegmentReport.totalMatches}</strong>
                    </span>
                    <span className="text-[#10B981]">
                      {zh('實盤小局', 'Verified Bouts')}: {activeSegmentReport.verifiedBoutMatches} {zh('場', 'm')} /{' '}
                      {activeSegmentReport.totalBouts} {zh('局', 'bouts')}
                    </span>
                    {activeSegmentReport.scoreOnlyMatches > 0 && (
                      <span className="text-[#FFB020]">
                        {zh('快速計分隔離', 'Score-Only Isolated')}: {activeSegmentReport.scoreOnlyMatches}{' '}
                        {zh('場 (僅計配置與場勝率)', 'm (deck/match only)')}
                      </span>
                    )}
                  </div>

                  {(meta?.excludedInProgressCount ?? 0) > 0 && (
                    <span
                      data-testid="anti-leakage-badge"
                      className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#10B981]"
                    >
                      <ShieldCheck size={12} weight="fill" />
                      <span>
                        {zh(
                          `防洩密保護：已隱藏 ${meta?.excludedInProgressCount} 場進行中暗牌瑞士輪`,
                          `Anti-Leakage: ${meta?.excludedInProgressCount} live closed-deck Swiss hidden`,
                        )}
                      </span>
                    </span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* TAB 2: INTERACTIVE DRAG-AND-DROP TIER LIST (PURE TEXT) */}
      {pageTab === 'tierlist' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[#A6B4C8]">
              {t('meta.tierHint')}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void copyTierListSummary()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#00D4FF]/40 bg-[#00D4FF]/12 px-4 py-2 text-xs font-bold text-[#00D4FF]"
              >
                {copiedTierText ? <Check size={14} /> : <Copy size={14} />}
                <span>{copiedTierText ? t('meta.copiedTierBtn') : t('meta.copyTierBtn')}</span>
              </button>
              <button
                type="button"
                onClick={() => setTiers(DEFAULT_TIERS)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-[#0B0F17] px-3.5 py-2 text-xs font-semibold text-[#A6B4C8] hover:text-white"
              >
                <ArrowCounterClockwise size={14} />
                <span>{t('meta.resetTierBtn')}</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {(['S', 'A', 'B', 'C'] as TierKey[]).map((tierKey) => {
              const style = TIER_STYLES[tierKey];
              const isOver = dragOverTier === tierKey;
              return (
                <div
                  key={tierKey}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragOverTier(tierKey);
                  }}
                  onDragLeave={() => setDragOverTier((cur) => (cur === tierKey ? null : cur))}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id = e.dataTransfer.getData('text/plain') || draggedPartId;
                    if (id) movePartToTier(id, tierKey);
                    setDraggedPartId(null);
                    setDragOverTier(null);
                  }}
                  className={`rounded-3xl border p-4 transition ${
                    isOver ? 'border-[#00D4FF] bg-[#00D4FF]/10' : `${style.border} bg-[#0B0F17]`
                  }`}
                >
                  <div className="flex flex-col gap-3 md:flex-row md:items-center">
                    <div
                      className={`flex h-12 w-full shrink-0 items-center justify-center rounded-2xl px-4 text-sm font-black md:h-24 md:w-36 md:flex-col ${style.badge}`}
                    >
                      <span className="font-display text-2xl">{tierKey}</span>
                      <span className="ml-2 text-[11px] font-bold md:ml-0 md:mt-0.5">
                        {tierDesc(tierKey)}
                      </span>
                    </div>

                    <div className="flex flex-1 flex-wrap gap-2.5 min-h-[72px] items-center">
                      {tiers[tierKey].map((partId) => {
                        const part = PART_BY_ID.get(partId);
                        if (!part) return null;
                        const lineInfo = LINE_LABELS[part.line];
                        return (
                          <div
                            key={part.id}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.setData('text/plain', part.id);
                              setDraggedPartId(part.id);
                            }}
                            onDragEnd={() => {
                              setDraggedPartId(null);
                              setDragOverTier(null);
                            }}
                            className="group flex cursor-grab active:cursor-grabbing items-center gap-2.5 rounded-2xl border border-white/12 bg-[#111722] px-3 py-2.5 transition hover:border-[#00D4FF]/60"
                          >
                            <PartThumbnail part={part} size="xs" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-[#F4F7FA]">
                                  {formatPartName(part, locale)}
                                </span>
                                <span
                                  className={`rounded border px-1 py-0.5 font-mono-num text-[9px] font-bold ${lineInfo.badgeClass}`}
                                >
                                  {lineInfo.short}
                                </span>
                              </div>
                              <div className="mt-1 flex gap-1">
                                {(['S', 'A', 'B', 'C'] as TierKey[]).map((t) => (
                                  <button
                                    key={t}
                                    type="button"
                                    onClick={() => movePartToTier(part.id, t)}
                                    className={`rounded px-1.5 py-0.5 font-mono-num text-[9px] font-bold transition ${
                                      t === tierKey
                                        ? 'bg-[#00D4FF] text-[#05070B]'
                                        : 'bg-white/6 text-[#8B97A8] hover:bg-white/15 hover:text-white'
                                    }`}
                                  >
                                    {t}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      {tiers[tierKey].length === 0 && (
                        <div className="px-3 text-xs text-[#6E7E94]">{t('meta.dropHint')}</div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 1: METAGAME ANALYTICS & DISCUSSIONS */}
      {pageTab === 'analytics' && (
        <>
          {/* Champion 3on3 Photographed Showcase (when viewing a tournament with a champion deck) */}
          {meta?.championDeck && meta.championDeck.slots.length > 0 && (
            <div className="bezel-card rounded-3xl border border-[#FFB020]/35 bg-gradient-to-r from-[#FFB020]/10 via-[#0B0F17] to-[#0B0F17] p-5 sm:p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Crown size={20} weight="fill" className="text-[#FFB020]" />
                  <h2 className="text-base font-bold text-[#F4F7FA]">
                    {zh('本場冠軍 3on3 實拍配置', 'Champion 3on3 Loadout')} ·{' '}
                    <span className="text-[#FFB020]">{meta.championDeck.playerName}</span>
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setMetaPosterOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#FFB020]/50 bg-[#FFB020]/15 px-3 py-1 text-xs font-bold text-[#FFB020] transition hover:bg-[#FFB020] hover:text-[#05070B]"
                >
                  <Image size={13} weight="bold" />
                  <span>{zh('一鍵生成冠軍海報', 'Export Champion Poster')}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {meta.championDeck.slots.map((slot) => (
                  <div
                    key={slot.slotIndex}
                    className="flex items-center gap-3 rounded-2xl border border-white/10 bg-[#05070B]/90 p-3"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#FFB020] font-mono-num text-xs font-black text-[#05070B]">
                      #{slot.slotIndex}
                    </span>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <ComboThumbStrip partIds={slot.partIds} size="sm" />
                      <div className="truncate text-xs font-bold text-[#F4F7FA]">
                        {formatComboDisplay(slot.partIds, locale)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Top Parts Pick-Rate & Conversion Showcase (Real Photographed Part Sprites) */}
          <div className="bezel-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold text-[#F4F7FA]">
                  {zh('零件出場率與轉化率排行（實拍圖鑑）', 'Part Pick Rate & Top-Cut Conversion')}
                </h2>
                <p className="text-xs text-[#8B97A8]">
                  {zh(
                    '按模具 (Canonical Mold) 歸一化合併同模異色零件，顯示原始出場率、Glicko 加權出場率、大場勝率與晉級轉化率',
                    'Merged by canonical mold across recolors with pick share, Glicko-weighted share, match WR & Top-Cut conversion',
                  )}
                </p>
              </div>

              <div className="inline-flex flex-wrap rounded-full border border-white/10 bg-[#05070B] p-1">
                {(
                  [
                    { id: 'ALL', label: zh('全部零件', 'All') },
                    { id: 'BLADE', label: zh('旋刃', 'Blades') },
                    { id: 'RATCHET', label: zh('固鎖', 'Ratchets') },
                    { id: 'BIT', label: zh('軸心', 'Bits') },
                    { id: 'CX', label: 'CX' },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setPartCatFilter(cat.id)}
                    className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                      partCatFilter === cat.id
                        ? 'bg-[#00D4FF] text-[#05070B]'
                        : 'text-[#8B97A8] hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredParts.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 bg-[#05070B]/60 py-8 text-center text-xs text-[#6E7E94]">
                {zh(
                  '目前篩選條件下尚無已公開完賽的配置統計，等待更多賽事完賽後將自動累積出場率。',
                  'No completed public tournament telemetry matches these filters yet.',
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {filteredParts.slice(0, 10).map((entry, idx) => {
                  const partDef = PART_BY_MOLD.get(entry.canonicalMoldId);
                  return (
                    <div
                      key={entry.canonicalMoldId}
                      className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#05070B] p-3.5 transition hover:border-[#00D4FF]/45"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PartThumbnail part={partDef} size="md" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <span
                                className={`font-mono-num text-[10px] font-black ${
                                  idx === 0
                                    ? 'text-[#FFB020]'
                                    : idx < 3
                                      ? 'text-[#00D4FF]'
                                      : 'text-[#6E7E94]'
                                }`}
                              >
                                #{idx + 1}
                              </span>
                              {entry.championPlayers > 0 && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-[#FFB020]/15 px-1 py-0.5 font-mono-num text-[9px] font-bold text-[#FFB020]">
                                  👑×{entry.championPlayers}
                                </span>
                              )}
                            </div>
                            <div className="truncate text-xs font-bold text-[#F4F7FA]">
                              {partDef ? formatPartName(partDef, locale) : entry.canonicalMoldId}
                            </div>
                            <div className="truncate text-[10px] text-[#6E7E94]">
                              {partDef ? CATEGORY_LABELS[partDef.category] : entry.canonicalMoldId}
                            </div>
                          </div>
                        </div>
                        {entry.lowSample && (
                          <span
                            title={zh('對局樣本少於 10 場，數據僅供參考', 'Low sample (< 10 matches)')}
                            className="shrink-0 rounded-full border border-[#FFB020]/30 bg-[#FFB020]/10 px-1.5 py-0.5 text-[9px] font-semibold text-[#FFB020]"
                          >
                            {zh('小樣本', 'Low N')}
                          </span>
                        )}
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-white/6 pt-2.5 font-mono-num text-[10px]">
                        <div>
                          <div className="text-[#6E7E94]">{zh('出場率', 'Pick')}</div>
                          <div className="text-xs font-extrabold text-[#00D4FF]">
                            {(entry.usageShare * 100).toFixed(1)}%
                          </div>
                          <div className="text-[9px] text-[#6E7E94]">×{entry.usageCount}</div>
                        </div>
                        <div>
                          <div className="text-[#6E7E94]">{zh('場勝率', 'M-WR')}</div>
                          <div className="text-xs font-extrabold text-[#F4F7FA]">
                            {entry.totalMatches > 0
                              ? `${(entry.matchWinRate * 100).toFixed(0)}%`
                              : '—'}
                          </div>
                          <div className="text-[9px] text-[#6E7E94]">
                            {entry.matchWins}W-{entry.matchLosses}L
                          </div>
                        </div>
                        <div>
                          <div className="text-[#6E7E94]">{zh('晉級率', 'TopCut')}</div>
                          <div className="text-xs font-extrabold text-[#10B981]">
                            {(entry.topCutConversionRate * 100).toFixed(0)}%
                          </div>
                          <div className="text-[9px] text-[#6E7E94]">
                            {zh('加權', 'W')} {(entry.weightedUsageShare * 100).toFixed(0)}%
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Wilson 95% CI & Dual-Track Ranked Combo Table */}
          <div className="bezel-card overflow-hidden rounded-3xl">
            <div className="flex items-center justify-between border-b border-white/8 px-6 py-4">
              <div>
                <h2 className="text-base font-bold text-[#F4F7FA]">
                  {t('meta.wilsonTitle')}
                </h2>
                <p className="text-xs text-[#8B97A8]">
                  {t('meta.wilsonSub')}
                </p>
              </div>
              {loading && (
                <span className="font-mono-num text-xs text-[#00D4FF]">{t('meta.syncing')}</span>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/8 bg-[#05070B] font-mono-num text-[11px] uppercase text-[#8B97A8]">
                  <tr>
                    <th className="px-4 py-3">{t('meta.colCombo')}</th>
                    <th className="px-4 py-3 text-right">{zh('大場勝率 (Match)', 'Match WR')}</th>
                    <th className="px-4 py-3 text-right">Wilson 95%</th>
                    <th className="px-4 py-3 text-right">{t('meta.colWinRate')}</th>
                    <th className="px-4 py-3 text-right">{t('meta.colUsage')}</th>
                    <th className="px-4 py-3">{t('meta.colTopCut')}</th>
                    <th className="px-4 py-3">{t('meta.colFinish')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/6">
                  {(activeSegmentReport?.combos ?? []).slice(0, 12).map((combo, idx) => {
                    const parts = resolveSignatureToParts(combo.canonicalSignature);
                    const lead = parts[0];
                    const lineInfo = lead ? LINE_LABELS[lead.line] : null;
                    const hasVerifiedBouts = combo.totalBouts > 0;
                    return (
                      <tr key={combo.canonicalSignature} className="hover:bg-white/[0.03]">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <span className="w-6 shrink-0 font-mono-num font-bold text-[#6E7E94]">
                              #{idx + 1}
                            </span>
                            <ComboThumbStrip partIds={parts.map((p) => p.id)} size="xs" maxItems={5} />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate font-bold text-[#F4F7FA]">
                                  {formatSignatureDisplay(combo.canonicalSignature, locale)}
                                </span>
                                {lineInfo && (
                                  <span
                                    className={`shrink-0 rounded border px-1.5 py-0.5 font-mono-num text-[9px] font-bold ${lineInfo.badgeClass}`}
                                  >
                                    {lineInfo.short}
                                  </span>
                                )}
                                {combo.championPlayers > 0 && (
                                  <span className="shrink-0 rounded bg-[#FFB020]/15 px-1.5 py-0.5 font-mono-num text-[9px] font-bold text-[#FFB020]">
                                    👑 ×{combo.championPlayers}
                                  </span>
                                )}
                                {combo.lowSample && (
                                  <span className="shrink-0 rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[9px] text-[#8B97A8]">
                                    {zh('小樣本', 'Low N')}
                                  </span>
                                )}
                              </div>
                              <div className="font-mono-num text-[10px] text-[#8B97A8]">
                                {hasVerifiedBouts
                                  ? `${combo.boutWins}W-${combo.boutLosses}L (${zh('實盤小局', 'bouts')}) · ${zh('均分', 'avg')} ${combo.avgPointsPerWin.toFixed(2)}`
                                  : zh('僅快速計分（未拆錄小局）', 'Score-only matches (no bout splits)')}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num">
                          <div className="font-bold text-[#F4F7FA]">
                            {combo.totalMatches > 0
                              ? `${(combo.matchWinRate * 100).toFixed(1)}%`
                              : '—'}
                          </div>
                          <div className="text-[10px] text-[#8B97A8]">
                            {combo.matchWins}W-{combo.matchLosses}L
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num font-bold text-[#00D4FF]">
                          {((hasVerifiedBouts ? combo.wilsonLower95 : combo.matchWilsonLower95) * 100).toFixed(1)}%
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num text-[#F4F7FA]">
                          {hasVerifiedBouts ? `${(combo.winRate * 100).toFixed(1)}%` : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num text-[#A6B4C8]">
                          <div>{(combo.usageShare * 100).toFixed(1)}%</div>
                          <div className="text-[10px] text-[#6E7E94]">×{combo.usageCount}</div>
                        </td>
                        <td className="px-4 py-3 font-mono-num text-[#10B981]">
                          {(combo.topCutConversionRate * 100).toFixed(0)}%
                        </td>
                        <td className="px-4 py-3">
                          {hasVerifiedBouts ? (
                            <div className="flex h-2 w-24 overflow-hidden rounded-full bg-white/10">
                              <div
                                style={{ width: `${combo.finishShares.SPIN * 100}%` }}
                                className="bg-[#10B981]"
                              />
                              <div
                                style={{ width: `${combo.finishShares.OVER * 100}%` }}
                                className="bg-[#00D4FF]"
                              />
                              <div
                                style={{ width: `${combo.finishShares.BURST * 100}%` }}
                                className="bg-[#FF3B5C]"
                              />
                              <div
                                style={{ width: `${combo.finishShares.XTREME * 100}%` }}
                                className="bg-[#FFB020]"
                              />
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] text-[#6E7E94]">
                              <WarningCircle size={12} />
                              <span>{zh('待錄小局', 'No bouts')}</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {(activeSegmentReport?.combos ?? []).length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-6 py-10 text-center text-xs text-[#6E7E94]">
                        {zh(
                          '尚無符合條件的公開完賽配置資料。完成任意一場含 3on3 配置的賽事後即會自動出現在此。',
                          'No public completed combo data yet.',
                        )}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Phase-2 Tech-Swap Telemetry (Top Cut Swap-In / Swap-Out Trends) */}
          {(activeSegmentReport?.phase2TechSwaps?.length ?? 0) > 0 && (
            <div className="bezel-card rounded-3xl p-5 sm:p-6 space-y-3">
              <div className="flex items-center gap-2">
                <ArrowsLeftRight size={18} weight="bold" className="text-[#00D4FF]" />
                <div>
                  <h2 className="text-sm font-bold text-[#F4F7FA]">
                    {zh('淘汰賽 Phase-2 換裝風向 (Tech-Swap)', 'Top-Cut Phase-2 Tech Swaps')}
                  </h2>
                  <p className="text-xs text-[#8B97A8]">
                    {zh(
                      '追蹤晉級八強／淘汰賽選手在開鎖換裝窗口最常「針對性換入」與「棄用換出」的零件',
                      'Tracks which parts Top-Cut qualifiers swap IN vs swap OUT during the Phase-2 deck unlock window',
                    )}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {activeSegmentReport!.phase2TechSwaps.slice(0, 8).map((swap) => {
                  const partDef = swap.kind === 'PART' ? PART_BY_MOLD.get(swap.id) : null;
                  const comboParts = swap.kind === 'COMBO' ? resolveSignatureToParts(swap.id) : [];
                  return (
                    <div
                      key={`${swap.kind}-${swap.id}`}
                      className="flex items-center justify-between gap-2.5 rounded-2xl border border-white/10 bg-[#05070B] px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {swap.kind === 'PART' ? (
                          <PartThumbnail part={partDef} size="sm" />
                        ) : (
                          <ComboThumbStrip partIds={comboParts.map((p) => p.id)} size="xs" maxItems={3} />
                        )}
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-[#F4F7FA]">
                            {swap.kind === 'PART'
                              ? partDef
                                ? formatPartName(partDef, locale)
                                : swap.id
                              : formatSignatureDisplay(swap.id, locale)}
                          </div>
                          <div className="font-mono-num text-[10px] text-[#8B97A8]">
                            +{swap.swapInCount} {zh('換入', 'in')} · -{swap.swapOutCount}{' '}
                            {zh('換出', 'out')}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 font-mono-num text-xs font-black ${
                          swap.netSwapDelta > 0
                            ? 'bg-[#10B981]/15 text-[#10B981]'
                            : swap.netSwapDelta < 0
                              ? 'bg-[#FF3B5C]/15 text-[#FF3B5C]'
                              : 'bg-white/10 text-[#A6B4C8]'
                        }`}
                      >
                        {swap.netSwapDelta > 0 ? `+${swap.netSwapDelta}` : swap.netSwapDelta}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* H2H Matrix + Clickable Glicko-2 Leaderboard */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="bezel-card rounded-3xl p-5 lg:col-span-7 space-y-3">
              <div>
                <h2 className="text-sm font-bold text-[#F4F7FA]">
                  {t('meta.h2hTitle')}
                </h2>
                <p className="text-xs text-[#8B97A8]">
                  {t('meta.h2hSub')}
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr>
                      <th className="p-1.5 text-left text-[#6E7E94]">{t('meta.h2hRowVsCol')}</th>
                      {topMatrixCombos.map((c, idx) => (
                        <th
                          key={c.canonicalSignature}
                          className="p-1.5 text-center font-mono-num text-[#A6B4C8]"
                          title={formatSignatureDisplay(c.canonicalSignature, locale)}
                        >
                          C{idx + 1}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {topMatrixCombos.map((rowCombo, rIdx) => (
                      <tr key={rowCombo.canonicalSignature}>
                        <td className="max-w-[140px] truncate p-1.5 font-semibold text-[#F4F7FA]">
                          <span className="mr-1 font-mono-num text-[#00D4FF]">C{rIdx + 1}</span>
                          {formatSignatureDisplay(rowCombo.canonicalSignature, locale)}
                        </td>
                        {topMatrixCombos.map((colCombo) => {
                          const isMirror =
                            rowCombo.canonicalSignature === colCombo.canonicalSignature;
                          const cell =
                            activeSegmentReport?.matchupMatrix[rowCombo.canonicalSignature]?.[
                              colCombo.canonicalSignature
                            ];
                          const pct =
                            cell && cell.total > 0 ? Math.round(cell.winRate * 100) : null;
                          const bg = isMirror
                            ? 'bg-white/[0.04] text-[#6E7E94]'
                            : pct === null
                              ? 'bg-[#05070B] text-[#6E7E94]'
                              : pct >= 55
                                ? 'bg-[#10B981]/20 text-[#10B981]'
                                : pct <= 45
                                  ? 'bg-[#FF3B5C]/20 text-[#FF3B5C]'
                                  : 'bg-[#FFB020]/16 text-[#FFB020]';

                          return (
                            <td key={colCombo.canonicalSignature} className="p-1">
                              <button
                                type="button"
                                disabled={!cell || cell.total === 0}
                                onClick={() => cell && setSelectedCell(cell)}
                                className={`w-full rounded-lg border border-white/6 py-1.5 font-mono-num font-bold transition hover:border-[#00D4FF] ${bg}`}
                              >
                                {isMirror ? '-' : pct !== null ? `${pct}%` : '·'}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {selectedCell && (
                <div className="rounded-2xl border border-[#00D4FF]/35 bg-[#05070B] p-3.5 text-xs">
                  <div className="font-bold text-[#00D4FF]">
                    {formatSignatureDisplay(selectedCell.comboA, locale)} vs{' '}
                    {formatSignatureDisplay(selectedCell.comboB, locale)}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-3 font-mono-num text-[11px] text-[#A6B4C8]">
                    <span>
                      戰績：{selectedCell.wins}W-{selectedCell.losses}L (
                      {(selectedCell.winRate * 100).toFixed(1)}%)
                    </span>
                    <span className="text-[#10B981]">Spin {selectedCell.finishCounts.SPIN}</span>
                    <span className="text-[#00D4FF]">Over {selectedCell.finishCounts.OVER}</span>
                    <span className="text-[#FF3B5C]">Burst {selectedCell.finishCounts.BURST}</span>
                    <span className="text-[#FFB020]">
                      Xtreme {selectedCell.finishCounts.XTREME}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Glicko-2 Leaderboard */}
            <div className="bezel-card rounded-3xl p-5 lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Trophy size={18} weight="fill" className="text-[#FFB020]" />
                  <h2 className="text-sm font-bold text-[#F4F7FA]">{t('meta.glickoLadderTitle')}</h2>
                </div>
                <span className="font-mono-num text-[10px] text-[#6E7E94]">{t('meta.clickProfileHint')}</span>
              </div>

              <div className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
                {(meta?.glickoLeaderboard ?? []).slice(0, 15).map((entry, idx) => {
                  const targetHandle = entry.handle?.replace(/^@/, '') || 'nam_mk';
                  return (
                    <button
                      key={entry.playerId}
                      type="button"
                      onClick={() => onNavigate(`/u/${targetHandle}`)}
                      className="flex w-full items-center justify-between gap-2 rounded-2xl border border-white/6 bg-[#05070B] px-3.5 py-2.5 text-left text-xs transition hover:border-[#00D4FF]/50"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className={`w-6 font-mono-num font-bold ${
                            idx < 3 ? 'text-[#FFB020]' : 'text-[#6E7E94]'
                          }`}
                        >
                          #{entry.rank ?? idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-bold text-[#F4F7FA]">
                            {entry.playerName ?? entry.playerId}
                          </div>
                          <div className="font-mono-num text-[10px] text-[#8B97A8]">
                            @{targetHandle}
                            {entry.wins !== undefined
                              ? ` · ${entry.wins}W-${entry.losses ?? 0}L`
                              : ''}
                          </div>
                        </div>
                      </div>
                      <div className="text-right font-mono-num">
                        <div className="text-sm font-bold text-[#00D4FF]">
                          {Math.round(entry.rating)}
                        </div>
                        <div className="text-[10px] text-[#8B97A8]">±{Math.round(entry.rd)}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Entity-Anchored Discussion Feed */}
          <div className="bezel-card rounded-3xl p-6 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-white/8 pb-4">
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-[#F4F7FA]">
                  <ChatCircleText size={18} className="text-[#00D4FF]" />
                  <span>{t('meta.discTitle')}</span>
                </div>
                <p className="mt-0.5 text-xs text-[#8B97A8]">
                  {t('meta.discSub')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'ALL', label: t('meta.discAll') },
                    { id: 'TOURNAMENT', label: t('meta.discTournament') },
                    { id: 'DECK', label: t('meta.discDeck') },
                    { id: 'PART', label: t('meta.discPart') },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setDiscType(f.id);
                      if (f.id === 'ALL') setDiscTargetId('');
                    }}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      discType === f.id
                        ? 'border-[#00D4FF]/60 bg-[#00D4FF]/15 text-[#00D4FF]'
                        : 'border-white/10 bg-[#05070B] text-[#8B97A8] hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
                {discTargetId && (
                  <button
                    type="button"
                    onClick={() => setDiscTargetId('')}
                    className="rounded-full border border-[#FFB020]/40 bg-[#FFB020]/10 px-2.5 py-1 font-mono-num text-[11px] text-[#FFB020]"
                  >
                    錨點：{discTargetId} ×
                  </button>
                )}
              </div>
            </div>

            {toast && (
              <div className="flex items-center gap-2 rounded-2xl border border-[#10B981]/40 bg-[#10B981]/10 px-4 py-2.5 text-xs text-[#10B981]">
                <ShieldCheck size={16} weight="fill" />
                <span>{toast}</span>
              </div>
            )}

            <form
              onSubmit={handleCreatePost}
              className="rounded-2xl border border-white/10 bg-[#05070B] p-4 space-y-3"
            >
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <input
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder={t('meta.authorPlaceholder')}
                  className="rounded-xl border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white"
                />
                <select
                  value={newPostType}
                  onChange={(e) =>
                    setNewPostType(e.target.value as 'PART' | 'DECK' | 'TOURNAMENT')
                  }
                  className="rounded-xl border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white"
                >
                  <option value="TOURNAMENT">{t('meta.bindTournament')}</option>
                  <option value="DECK">{t('meta.bindDeck')}</option>
                  <option value="PART">{t('meta.bindPart')}</option>
                </select>
                <input
                  value={newPostType === 'TOURNAMENT' ? tournamentId : newPostTargetId}
                  onChange={(e) => setNewPostTargetId(e.target.value)}
                  disabled={newPostType === 'TOURNAMENT'}
                  placeholder="ux20-glory-valkyrie"
                  className="font-mono-num rounded-xl border border-white/10 bg-[#0B0F17] px-3 py-2 text-xs text-white disabled:opacity-60"
                />
              </div>
              <div className="flex gap-2">
                <input
                  value={newPostBody}
                  onChange={(e) => setNewPostBody(e.target.value)}
                  placeholder={t('meta.postPlaceholder')}
                  className="flex-1 rounded-full border border-white/12 bg-[#0B0F17] px-4 py-2 text-xs text-white placeholder-[#6E7E94] focus:border-[#00D4FF] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={posting || !newPostBody.trim()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#00D4FF] px-5 py-2 text-xs font-bold text-[#05070B] hover:bg-[#3CE0FF] disabled:opacity-45"
                >
                  <PaperPlaneRight size={14} weight="bold" />
                  <span>{t('meta.publishBtn')}</span>
                </button>
              </div>
            </form>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {visiblePosts.map((post) => {
                const embeddedParts = (post.embeddedComboPartIds ?? [])
                  .map((id) => PART_BY_ID.get(id))
                  .filter((p): p is NonNullable<typeof p> => Boolean(p));
                return (
                  <div
                    key={post.postId}
                    className="flex flex-col justify-between rounded-2xl border border-white/8 bg-[#05070B] p-4"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-2 py-0.5 font-mono-num text-[10px] font-bold text-[#00D4FF]">
                            {post.targetType}
                          </span>
                          <span className="text-xs font-semibold text-[#FFB020]">
                            {post.targetLabel ?? post.targetId}
                          </span>
                        </div>
                        <span className="font-mono-num text-[10px] text-[#6E7E94]">
                          {formatDate(post.createdAt)}
                        </span>
                      </div>

                      <p className="mt-2 text-xs leading-relaxed text-[#F4F7FA]">{post.body}</p>

                      {embeddedParts.length > 0 && (
                        <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-white/8 bg-[#0B0F17] px-3 py-2">
                          <span className="rounded bg-[#00D4FF]/15 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#00D4FF]">
                            COMBO
                          </span>
                          <span className="truncate text-[11px] font-semibold text-[#F4F7FA]">
                            {formatComboDisplay(embeddedParts.map((p) => p.id), locale)}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-white/8 pt-2.5 text-[11px] text-[#8B97A8]">
                      <span className="font-semibold text-[#A6B4C8]">@{post.authorName}</span>
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => void handleReportPost(post, false)}
                          className="inline-flex items-center gap-1 text-[10px] text-[#8B97A8] hover:text-[#FFB020]"
                        >
                          <Flag size={12} />
                          <span>{t('meta.reportBtn')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReportPost(post, true)}
                          className="inline-flex items-center gap-1 text-[10px] text-[#8B97A8] hover:text-[#FF3B5C]"
                        >
                          <Prohibit size={12} />
                          <span>{t('meta.blockBtn')}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
              {visiblePosts.length === 0 && (
                <div className="col-span-full py-10 text-center text-xs text-[#6E7E94]">
                  {t('meta.discEmpty')}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Post-Event / Global Meta Photo Poster Modal */}
      <ResultPosterSheet
        open={metaPosterOpen}
        metaPosterInput={metaPosterInput}
        initialStyle="meta"
        tournamentId={selectedTournament?.id}
        onClose={() => setMetaPosterOpen(false)}
      />
    </div>
  );
}
