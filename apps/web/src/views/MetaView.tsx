import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowRight,
  ChartBar,
  ChatCircleText,
  Check,
  Copy,
  Flag,
  PaperPlaneRight,
  Prohibit,
  Rows,
  ShieldCheck,
  Trophy,
} from '@phosphor-icons/react';
import type { MatchupCell, SegmentTelemetryReport } from '@beyblade-x/domain';
import {
  filterBlockedUserContent,
  type UgcBlockUserDto,
  type UgcReportReason,
} from '@beyblade-x-arena/sync-protocol';
import { api } from '../lib/api.ts';
import { useI18n } from '../lib/i18n.tsx';
import type { DiscussionPost, MetaApiResponse, TournamentSummary } from '../lib/types.ts';
import {
  BEY_TYPE_LABELS,
  LINE_LABELS,
  PART_BY_ID,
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
  const [pageTab, setPageTab] = useState<'analytics' | 'tierlist'>('analytics');
  const [tournaments, setTournaments] = useState<TournamentSummary[]>([]);
  const [segment, setSegment] = useState<SegmentKey>('ALL');
  const [meta, setMeta] = useState<MetaApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCell, setSelectedCell] = useState<MatchupCell | null>(null);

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
      if (!validId) {
        setMeta(null);
        return;
      }
      const metaRes = await api.getMeta({ tournamentId: validId, segment });
      setMeta(metaRes);
    } catch {
      setMeta(null);
    } finally {
      setLoading(false);
    }
  }, [tournamentId, segment]);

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
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/8 pt-4">
              <div className="flex flex-wrap items-center gap-2">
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
                        const typeInfo = BEY_TYPE_LABELS[part.beyType];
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
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: typeInfo.color }}
                            />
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
          {/* Wilson 95% CI Ranked Combo Table */}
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
                    const typeInfo = lead ? BEY_TYPE_LABELS[lead.beyType] : null;
                    const lineInfo = lead ? LINE_LABELS[lead.line] : null;
                    return (
                      <tr key={combo.canonicalSignature} className="hover:bg-white/[0.03]">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <span className="w-6 font-mono-num font-bold text-[#6E7E94]">
                              #{idx + 1}
                            </span>
                            {typeInfo && (
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: typeInfo.color }}
                              />
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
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
                              </div>
                              <div className="font-mono-num text-[10px] text-[#8B97A8]">
                                {combo.boutWins}W-{combo.boutLosses}L · 均分{' '}
                                {combo.avgPointsPerWin.toFixed(2)}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num font-bold text-[#00D4FF]">
                          {(combo.wilsonLower95 * 100).toFixed(1)}%
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num text-[#F4F7FA]">
                          {(combo.winRate * 100).toFixed(1)}%
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num text-[#A6B4C8]">
                          {(combo.usageShare * 100).toFixed(1)}%
                        </td>
                        <td className="px-4 py-3 font-mono-num text-[#10B981]">
                          {(combo.topCutConversionRate * 100).toFixed(0)}%
                        </td>
                        <td className="px-4 py-3">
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
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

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
    </div>
  );
}
