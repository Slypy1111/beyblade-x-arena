import { useMemo, useState } from 'react';
import {
  CheckCircle,
  Coffee,
  Lightning,
  Lock,
  PencilSimple,
  Play,
  Prohibit,
  Queue,
  SignOut,
  Trophy,
  UsersThree,
} from '@phosphor-icons/react';
import {
  canJudgeScoreTable,
  type JudgeAssignment,
  type TimedRankedQueueStatus,
} from '@beyblade-x/domain';
import { extractForfeitMeta } from '../../lib/api.ts';
import { useI18n } from '../../lib/i18n.tsx';
import { makeZhText } from '../../lib/zhText.ts';
import type {
  EnrichedMatchState,
  TimedRankedActiveMatch,
  TimedRankedQueueEntry,
  TournamentPlayer,
} from '../../lib/types.ts';
import {
  WoBadge,
  type EditMatchScoreTarget,
  type ForfeitMatchTarget,
} from './MatchOpsModals.tsx';

interface TimedRankedQueuePanelProps {
  stadiumCount: number;
  players: TournamentPlayer[];
  playerNames: ReadonlyMap<string, string>;
  queue: Record<string, TimedRankedQueueEntry>;
  activeMatches: TimedRankedActiveMatch[];
  completedMatches?: EnrichedMatchState[];
  activeJudge: JudgeAssignment;
  canDirectEditScore?: boolean;
  onUpdateQueue: (playerId: string, status: 'QUEUED' | 'RESTING' | 'IDLE') => Promise<void>;
  onMatchmake: (opts: { allowRematches: boolean }) => Promise<{
    assignedCount: number;
    waitingCount: number;
  }>;
  onRecordRankedMatch: (
    matchId: string,
    winnerId: string,
    p1Score: number,
    p2Score: number,
  ) => Promise<void>;
  onOpenForfeit?: (target: ForfeitMatchTarget) => void;
  onOpenEditScore?: (target: EditMatchScoreTarget) => void;
}

const QUEUE_STATUS_META: Record<
  TimedRankedQueueStatus,
  { label: string; badgeClass: string; order: number }
> = {
  QUEUED: {
    label: '排隊中 (QUEUED)',
    badgeClass: 'border-[#00D4FF]/45 bg-[#00D4FF]/15 text-[#00D4FF]',
    order: 1,
  },
  IN_MATCH: {
    label: '對戰中 (IN_MATCH)',
    badgeClass: 'border-[#FFB020]/45 bg-[#FFB020]/15 text-[#FFB020]',
    order: 2,
  },
  RESTING: {
    label: '休息中 (RESTING)',
    badgeClass: 'border-purple-400/40 bg-purple-500/15 text-purple-300',
    order: 3,
  },
  IDLE: {
    label: '未入隊 (IDLE)',
    badgeClass: 'border-white/14 bg-white/8 text-[#94A3B8]',
    order: 4,
  },
  DROPPED: {
    label: '已退賽 (DROPPED)',
    badgeClass: 'border-[#FF3B5C]/45 bg-[#FF3B5C]/12 text-[#FF8CA0]',
    order: 5,
  },
};

export function TimedRankedQueuePanel({
  stadiumCount,
  players,
  playerNames,
  queue,
  activeMatches,
  completedMatches = [],
  activeJudge,
  canDirectEditScore = false,
  onUpdateQueue,
  onMatchmake,
  onRecordRankedMatch,
  onOpenForfeit,
  onOpenEditScore,
}: TimedRankedQueuePanelProps) {
  const { locale, t } = useI18n();
  const zh = makeZhText(locale);
  const [allowRematches, setAllowRematches] = useState(false);
  const [matchmaking, setMatchmaking] = useState(false);
  const [busyPlayerId, setBusyPlayerId] = useState<string | null>(null);
  const [busyMatchId, setBusyMatchId] = useState<string | null>(null);
  const [draftScores, setDraftScores] = useState<Record<string, { p1: number; p2: number }>>({});
  const [statusFilter, setStatusFilter] = useState<'ALL' | TimedRankedQueueStatus>('ALL');
  const [panelError, setPanelError] = useState<string | null>(null);

  const activeByTable = useMemo(() => {
    const m = new Map<number, TimedRankedActiveMatch>();
    for (const am of activeMatches) {
      m.set(am.tableNumber, am);
    }
    return m;
  }, [activeMatches]);

  const tableSlots = useMemo(
    () => Array.from({ length: Math.max(1, stadiumCount) }, (_, i) => i + 1),
    [stadiumCount],
  );

  const enrichedPlayers = useMemo(() => {
    return players
      .map((p) => {
        const entry = queue[p.playerId];
        const status: TimedRankedQueueStatus =
          p.droppedAfterRound !== null ? 'DROPPED' : (entry?.status ?? 'IDLE');
        return {
          player: p,
          status,
          queuedAtMs: entry?.queuedAtMs ?? null,
          activeTableNumber: entry?.activeTableNumber ?? null,
        };
      })
      .sort((a, b) => {
        const ordDiff = QUEUE_STATUS_META[a.status].order - QUEUE_STATUS_META[b.status].order;
        if (ordDiff !== 0) return ordDiff;
        if (a.status === 'QUEUED' && b.status === 'QUEUED') {
          return (a.queuedAtMs ?? 0) - (b.queuedAtMs ?? 0);
        }
        return a.player.initialSeed - b.player.initialSeed;
      });
  }, [players, queue]);

  const counts = useMemo(() => {
    const c: Record<TimedRankedQueueStatus, number> = {
      QUEUED: 0,
      IN_MATCH: 0,
      RESTING: 0,
      IDLE: 0,
      DROPPED: 0,
    };
    for (const item of enrichedPlayers) {
      c[item.status] += 1;
    }
    return c;
  }, [enrichedPlayers]);

  const visiblePlayers = useMemo(() => {
    if (statusFilter === 'ALL') return enrichedPlayers;
    return enrichedPlayers.filter((item) => item.status === statusFilter);
  }, [enrichedPlayers, statusFilter]);

  const freeTablesCount = tableSlots.filter((t) => !activeByTable.has(t)).length;

  const getDraft = (matchId: string) => draftScores[matchId] ?? { p1: 4, p2: 2 };

  const handleMatchmakeClick = async () => {
    setPanelError(null);
    setMatchmaking(true);
    try {
      await onMatchmake({ allowRematches });
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : '自動配對失敗');
    } finally {
      setMatchmaking(false);
    }
  };

  const handleRecord = async (
    am: TimedRankedActiveMatch,
    p1Score: number,
    p2Score: number,
  ) => {
    if (p1Score === p2Score) {
      setPanelError('排位賽必須有決勝比分（不可平手）。');
      return;
    }
    setPanelError(null);
    setBusyMatchId(am.matchId);
    try {
      const winnerId = p1Score > p2Score ? am.p1Id : am.p2Id;
      await onRecordRankedMatch(am.matchId, winnerId, p1Score, p2Score);
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : '排位比分提交失敗');
    } finally {
      setBusyMatchId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Live Table Cards & Auto-Matchmake CTA */}
      <div className="bezel-card rounded-3xl p-5 space-y-4">
        <div className="flex flex-col gap-3 border-b border-white/8 pb-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="flex items-center gap-2 text-base font-bold text-[#F4F7FA]">
                <Lightning size={18} weight="fill" className="text-[#FFB020]" />
                <span>{zh('限時排位賽 · 即時賽道與自動派桌', 'Timed Ranked · Live Tables & Auto-Matchmake')}</span>
              </h3>
              <span className="font-mono-num rounded-full border border-[#00D4FF]/40 bg-[#00D4FF]/14 px-2.5 py-0.5 text-[11px] font-bold text-[#00D4FF]">
                {zh(
                  `排隊中 ${counts.QUEUED} 人 · 空桌 ${freeTablesCount}/${stadiumCount}`,
                  `Queued ${counts.QUEUED} · Free Tables ${freeTablesCount}/${stadiumCount}`,
                )}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#8B97A8]">
              {zh(
                '依等待時長、已賽場數與 ELO 接近度優先配對非重複對手；完賽後雙方自動釋放回待命池。',
                'Matches waiting players by wait time, match count, and ELO; players return to idle pool after scoring.',
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex cursor-pointer items-center gap-1.5 rounded-full border border-white/12 bg-[#05070B] px-3 py-1.5 text-xs text-[#CBD5E1]">
              <input
                type="checkbox"
                checked={allowRematches}
                onChange={(e) => setAllowRematches(e.target.checked)}
                className="accent-[#00D4FF]"
              />
              <span>{zh('允許重複對戰', 'Allow Rematches')}</span>
            </label>

            <button
              type="button"
              disabled={matchmaking || counts.QUEUED < 2 || freeTablesCount === 0}
              onClick={() => void handleMatchmakeClick()}
              className="inline-flex items-center gap-2 rounded-full bg-[#00D4FF] px-5 py-2.5 text-xs font-extrabold text-[#05070B] shadow-[0_8px_24px_rgba(0,212,255,0.28)] transition hover:bg-[#3CE0FF] active:scale-[0.98] disabled:opacity-45"
            >
              <Play size={14} weight="fill" />
              <span>{matchmaking ? zh('派桌配對中...', 'Matchmaking...') : zh('自動配對空桌', 'Auto-Assign Free Tables')}</span>
            </button>
          </div>
        </div>

        {panelError && (
          <div className="rounded-xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-3.5 py-2 text-xs text-[#FF8CA0]">
            {zh(panelError)}
          </div>
        )}

        {/* Table Cards 1..N */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          {tableSlots.map((tableNum) => {
            const am = activeByTable.get(tableNum);
            const authorized = canJudgeScoreTable(activeJudge, tableNum);

            if (!am) {
              return (
                <div
                  key={tableNum}
                  className="flex flex-col justify-between rounded-2xl border border-dashed border-white/14 bg-[#05070B]/70 p-4 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono-num font-bold text-[#CBD5E1]">
                      {zh(`第 ${tableNum} 桌`, `Table ${tableNum}`)}
                    </span>
                    <span className="rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-2 py-0.5 text-[10px] font-bold text-[#10B981]">
                      {zh('空閒桌位', 'Free')}
                    </span>
                  </div>
                  <div className="py-6 text-center text-[11px] text-[#6E7E94]">
                    {zh('等待「自動配對空桌」派發對局', 'Waiting for Auto-Assign')}
                  </div>
                </div>
              );
            }

            const p1Name = playerNames.get(am.p1Id) ?? am.p1Id;
            const p2Name = playerNames.get(am.p2Id) ?? am.p2Id;
            const draft = getDraft(am.matchId);
            const isBusy = busyMatchId === am.matchId;

            return (
              <div
                key={tableNum}
                className="rounded-2xl border border-[#FFB020]/45 bg-[#0A1018] p-4 text-xs space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-num font-extrabold text-[#00D4FF]">
                    {zh(`第 ${tableNum} 桌`, `Table ${tableNum}`)}
                  </span>
                  <span className="rounded-full border border-[#FFB020]/45 bg-[#FFB020]/15 px-2 py-0.5 text-[10px] font-bold text-[#FFB020]">
                    {zh('對戰中 LIVE', 'LIVE')}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="truncate font-bold text-[#F4F7FA]">{p1Name}</div>
                  <div className="text-[10px] font-mono-num text-[#6E7E94]">VS</div>
                  <div className="truncate font-bold text-[#CBD5E1]">{p2Name}</div>
                </div>

                {!authorized ? (
                  <div className="flex items-center gap-1.5 rounded-xl border border-[#FFB020]/35 bg-[#FFB020]/8 px-2.5 py-1.5 text-[11px] font-semibold text-[#FFB020]">
                    <Lock size={12} weight="fill" />
                    <span>{zh('僅主裁或該桌授權裁判可記分', 'Head judge or table judge only')}</span>
                  </div>
                ) : (
                  <div className="space-y-2 border-t border-white/8 pt-2.5">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={draft.p1}
                        onChange={(e) =>
                          setDraftScores((prev) => ({
                            ...prev,
                            [am.matchId]: {
                              ...draft,
                              p1: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                            },
                          }))
                        }
                        className="font-mono-num w-12 rounded-lg border border-white/14 bg-[#05070B] px-1.5 py-1 text-center text-xs font-bold text-[#00D4FF]"
                      />
                      <span className="font-mono-num text-[#6E7E94]">:</span>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={draft.p2}
                        onChange={(e) =>
                          setDraftScores((prev) => ({
                            ...prev,
                            [am.matchId]: {
                              ...draft,
                              p2: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                            },
                          }))
                        }
                        className="font-mono-num w-12 rounded-lg border border-white/14 bg-[#05070B] px-1.5 py-1 text-center text-xs font-bold text-[#FFB020]"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRecord(am, draft.p1, draft.p2)}
                        className="ml-auto inline-flex items-center gap-1 rounded-full bg-[#10B981] px-3 py-1 text-[11px] font-extrabold text-[#05070B] hover:bg-[#34D399] disabled:opacity-45"
                      >
                        <CheckCircle size={12} weight="fill" />
                        <span>{zh('結算', 'Save')}</span>
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {[
                        { label: '4:0', p1: 4, p2: 0 },
                        { label: '5:0', p1: 5, p2: 0 },
                        { label: '4:2', p1: 4, p2: 2 },
                        { label: '2:4', p1: 2, p2: 4 },
                        { label: '0:5', p1: 0, p2: 5 },
                      ].map((q) => (
                        <button
                          key={q.label}
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleRecord(am, q.p1, q.p2)}
                          className="rounded border border-white/10 bg-[#05070B] px-1.5 py-0.5 font-mono-num text-[10px] text-[#A6B4C8] hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                        >
                          {q.label}
                        </button>
                      ))}
                      {onOpenForfeit && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            onOpenForfeit({
                              matchId: am.matchId,
                              roundLabel: zh(`排位賽 · 第 ${tableNum} 桌`, `Ranked · Table ${tableNum}`),
                              p1Id: am.p1Id,
                              p2Id: am.p2Id,
                              p1Name,
                              p2Name,
                            })
                          }
                          className="ml-auto inline-flex items-center gap-1 rounded-full border border-[#FF3B5C]/40 bg-[#FF3B5C]/10 px-2 py-0.5 text-[10px] font-bold text-[#FF8CA0] hover:bg-[#FF3B5C]/20 disabled:opacity-45"
                        >
                          <Prohibit size={10} weight="bold" />
                          <span>{t('ops.forfeitBtnShort')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Player Queue Pool */}
      <div className="bezel-card rounded-3xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#F4F7FA]">
            <UsersThree size={17} className="text-[#00D4FF]" />
            <span>{zh(`排位賽排隊池 (${players.length} 人)`, `Ranked Queue Pool (${players.length}P)`)}</span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'ALL', label: zh(`全部 (${players.length})`, `All (${players.length})`) },
                { id: 'QUEUED', label: zh(`排隊中 (${counts.QUEUED})`, `Queued (${counts.QUEUED})`) },
                { id: 'IN_MATCH', label: zh(`對戰中 (${counts.IN_MATCH})`, `In Match (${counts.IN_MATCH})`) },
                { id: 'RESTING', label: zh(`休息中 (${counts.RESTING})`, `Resting (${counts.RESTING})`) },
                { id: 'IDLE', label: zh(`未入隊 (${counts.IDLE})`, `Idle (${counts.IDLE})`) },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                  statusFilter === tab.id
                    ? 'border-[#00D4FF] bg-[#00D4FF]/15 text-[#00D4FF]'
                    : 'border-white/10 bg-[#05070B] text-[#8B97A8] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {visiblePlayers.map(({ player, status, activeTableNumber }) => {
            const meta = QUEUE_STATUS_META[status];
            const isBusy = busyPlayerId === player.playerId;
            const locked = status === 'IN_MATCH' || status === 'DROPPED';

            return (
              <div
                key={player.playerId}
                className="flex flex-col justify-between gap-2.5 rounded-2xl border border-white/8 bg-[#05070B] p-3.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-bold text-[#F4F7FA]">{player.name}</div>
                    <div className="font-mono-num text-[10px] text-[#6E7E94]">
                      @{player.handle}
                      {activeTableNumber ? ` · ${zh(`第 ${activeTableNumber} 桌`, `Table ${activeTableNumber}`)}` : ''}
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                  >
                    {zh(meta.label)}
                  </span>
                </div>

                {!locked && (
                  <div className="flex flex-wrap gap-1.5 border-t border-white/6 pt-2">
                    <button
                      type="button"
                      disabled={isBusy || status === 'QUEUED'}
                      onClick={async () => {
                        setBusyPlayerId(player.playerId);
                        try {
                          await onUpdateQueue(player.playerId, 'QUEUED');
                        } finally {
                          setBusyPlayerId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[#00D4FF]/40 bg-[#00D4FF]/12 px-2.5 py-1 text-[11px] font-bold text-[#00D4FF] hover:bg-[#00D4FF] hover:text-[#05070B] disabled:opacity-35"
                    >
                      <Queue size={12} weight="bold" />
                      <span>{zh('加入排隊', 'Queue')}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || status === 'RESTING'}
                      onClick={async () => {
                        setBusyPlayerId(player.playerId);
                        try {
                          await onUpdateQueue(player.playerId, 'RESTING');
                        } finally {
                          setBusyPlayerId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-purple-400/35 bg-purple-500/10 px-2.5 py-1 text-[11px] font-bold text-purple-300 hover:bg-purple-500/20 disabled:opacity-35"
                    >
                      <Coffee size={12} weight="bold" />
                      <span>{zh('休息', 'Rest')}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || status === 'IDLE'}
                      onClick={async () => {
                        setBusyPlayerId(player.playerId);
                        try {
                          await onUpdateQueue(player.playerId, 'IDLE');
                        } finally {
                          setBusyPlayerId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-[#A6B4C8] hover:text-white disabled:opacity-35"
                    >
                      <SignOut size={12} />
                      <span>{zh('離隊', 'Leave')}</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Completed Timed Ranked Matches (with W.O. badge + Direct Edit Score) */}
      {completedMatches.length > 0 && (
        <div className="bezel-card rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-white/8 pb-3">
            <span className="text-sm font-bold text-[#F4F7FA]">
              {zh(`已完成排位對局 (${completedMatches.length})`, `Completed Ranked Matches (${completedMatches.length})`)}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3">
            {completedMatches.slice(0, 12).map((ms) => {
              const p1Name = playerNames.get(ms.p1Id) ?? ms.p1Id;
              const p2Name = playerNames.get(ms.p2Id) ?? ms.p2Id;
              const forfeitMeta = extractForfeitMeta(ms);
              const p1Win = ms.winnerId === ms.p1Id;
              const p2Win = ms.winnerId === ms.p2Id;
              return (
                <div
                  key={ms.matchId}
                  className="rounded-2xl border border-white/8 bg-[#05070B] p-3 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="font-mono-num text-[10px] font-bold text-[#FFB020]">
                      {ms.roundLabel || ms.matchId}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {forfeitMeta.isForfeit && (
                        <WoBadge title={forfeitMeta.forfeitReason ?? undefined} />
                      )}
                      {canDirectEditScore && onOpenEditScore && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenEditScore({
                              matchId: ms.matchId,
                              roundLabel: ms.roundLabel || ms.matchId,
                              p1Id: ms.p1Id,
                              p2Id: ms.p2Id,
                              p1Name,
                              p2Name,
                              currentScoreP1: ms.p1Score,
                              currentScoreP2: ms.p2Score,
                              isForfeit: forfeitMeta.isForfeit,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-full border border-[#00D4FF]/45 bg-[#00D4FF]/12 px-2 py-0.5 text-[10px] font-bold text-[#00D4FF] hover:bg-[#00D4FF]/22"
                        >
                          <PencilSimple size={10} weight="bold" />
                          <span>{t('ops.editScoreBtn')}</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`truncate ${p1Win ? 'font-bold text-[#10B981]' : 'text-[#F4F7FA]'}`}>
                        {p1Win && <Trophy size={12} weight="fill" className="mr-1 inline text-[#FFB020]" />}
                        {p1Name}
                      </span>
                      <span className="font-mono-num font-bold text-[#F4F7FA]">{ms.p1Score}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className={`truncate ${p2Win ? 'font-bold text-[#10B981]' : 'text-[#A6B4C8]'}`}>
                        {p2Win && <Trophy size={12} weight="fill" className="mr-1 inline text-[#FFB020]" />}
                        {p2Name}
                      </span>
                      <span className="font-mono-num font-bold text-[#A6B4C8]">{ms.p2Score}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
