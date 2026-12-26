import { useEffect, useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  CheckCircle,
  CloudCheck,
  CloudSlash,
  Lock,
  MagnifyingGlass,
  NotePencil,
  PencilSimple,
  Prohibit,
  Trophy,
} from '@phosphor-icons/react';
import {
  canJudgeScoreTable,
  type JudgeAssignment,
  type RoundRobinMatchResult,
  type RoundRobinRound,
} from '@beyblade-x/domain';
import { extractForfeitMeta } from '../../lib/api.ts';
import { useI18n } from '../../lib/i18n.tsx';
import { makeZhText } from '../../lib/zhText.ts';
import type { EnrichedRoundRobinStandingRow, ForfeitMetadata } from '../../lib/types.ts';
import type { ScoreCorrectionTarget } from './JudgeCollabBar.tsx';
import {
  WoBadge,
  type EditMatchScoreTarget,
  type ForfeitMatchTarget,
} from './MatchOpsModals.tsx';

type TableFilterMode = 'ALL' | 'ODD' | 'EVEN' | 'PENDING';

interface RoundRobinTabProps {
  tournamentId: string;
  rounds: RoundRobinRound[];
  results: Array<RoundRobinMatchResult & ForfeitMetadata>;
  standings: EnrichedRoundRobinStandingRow[];
  playerNames: ReadonlyMap<string, string>;
  activeJudge: JudgeAssignment;
  offlineSimulated: boolean;
  canDirectEditScore?: boolean;
  onRecordMatch: (
    matchId: string,
    winnerId: string,
    p1Score: number,
    p2Score: number,
  ) => Promise<void>;
  onUndoMatch: (matchId: string) => Promise<void>;
  onRequestCorrection: (target: ScoreCorrectionTarget) => void;
  onOpenForfeit?: (target: ForfeitMatchTarget) => void;
  onOpenEditScore?: (target: EditMatchScoreTarget) => void;
  onSelectPlayerHistory?: (playerId: string) => void;
}

export function RoundRobinTab({
  tournamentId,
  rounds,
  results,
  standings,
  playerNames,
  activeJudge,
  offlineSimulated,
  canDirectEditScore = false,
  onRecordMatch,
  onUndoMatch,
  onRequestCorrection,
  onOpenForfeit,
  onOpenEditScore,
  onSelectPlayerHistory,
}: RoundRobinTabProps) {
  const { locale, t } = useI18n();
  const zh = makeZhText(locale);
  const resultsByMatchId = useMemo(
    () => new Map(results.map((r) => [r.matchId, r])),
    [results],
  );

  // Default to first round that still has unsubmitted matches, else round 1
  const defaultRound = useMemo(() => {
    const firstIncomplete = rounds.find((r) =>
      r.pairings.some((p) => !resultsByMatchId.has(p.matchId)),
    );
    return firstIncomplete?.round ?? rounds[0]?.round ?? 1;
  }, [rounds, resultsByMatchId]);

  const [selectedRound, setSelectedRound] = useState<number>(defaultRound);
  const [tableFilter, setTableFilter] = useState<TableFilterMode>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [draftScores, setDraftScores] = useState<Record<string, { p1: number; p2: number }>>({});
  const [busyMatchId, setBusyMatchId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setSelectedRound(defaultRound);
  }, [tournamentId, defaultRound]);

  const activeRound =
    rounds.find((r) => r.round === selectedRound) ?? rounds[0] ?? null;

  const filteredPairings = useMemo(() => {
    if (!activeRound) return [];
    const q = searchQuery.trim().toLowerCase();
    return activeRound.pairings.filter((p) => {
      const done = resultsByMatchId.has(p.matchId);
      if (tableFilter === 'ODD' && p.tableNumber % 2 === 0) return false;
      if (tableFilter === 'EVEN' && p.tableNumber % 2 === 1) return false;
      if (tableFilter === 'PENDING' && done) return false;
      if (!q) return true;
      const p1 = (playerNames.get(p.p1Id) ?? p.p1Id).toLowerCase();
      const p2 = (playerNames.get(p.p2Id) ?? p.p2Id).toLowerCase();
      return (
        p1.includes(q) ||
        p2.includes(q) ||
        String(p.tableNumber) === q ||
        `#${p.tableNumber}` === q ||
        `第${p.tableNumber}桌`.includes(q)
      );
    });
  }, [activeRound, resultsByMatchId, tableFilter, searchQuery, playerNames]);

  const getDraft = (matchId: string) => draftScores[matchId] ?? { p1: 4, p2: 2 };

  const setDraft = (matchId: string, next: { p1: number; p2: number }) => {
    setDraftScores((prev) => ({ ...prev, [matchId]: next }));
  };

  const handleRecord = async (
    matchId: string,
    p1Id: string,
    p2Id: string,
    p1Score: number,
    p2Score: number,
  ) => {
    if (p1Score === p2Score) {
      setErrorMsg('單循環對局需有勝負分差，請輸入非平手比分（如 4:2、5:0、6:0）。');
      return;
    }
    setErrorMsg(null);
    setBusyMatchId(matchId);
    try {
      const winnerId = p1Score > p2Score ? p1Id : p2Id;
      await onRecordMatch(matchId, winnerId, p1Score, p2Score);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '提交單循環比分失敗');
    } finally {
      setBusyMatchId(null);
    }
  };

  const handleUndo = async (matchId: string) => {
    setErrorMsg(null);
    setBusyMatchId(matchId);
    try {
      await onUndoMatch(matchId);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '撤銷比分失敗');
    } finally {
      setBusyMatchId(null);
    }
  };

  const totalMatches = rounds.reduce((sum, r) => sum + r.pairings.length, 0);
  const completedCount = results.length;

  return (
    <div className="space-y-5">
      {/* Live Round-Robin Standings Table */}
      <div className="bezel-card overflow-hidden rounded-3xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 px-5 py-3.5">
          <div>
            <h3 className="text-sm font-bold text-[#F4F7FA]">
              {zh(
                `單循環即時積分榜（${standings.length} 人 · 已完成 ${completedCount}/${totalMatches} 場）`,
                `Round-Robin Standings (${standings.length}P · ${completedCount}/${totalMatches} Matches)`,
              )}
            </h3>
            <p className="mt-0.5 text-[11px] text-[#8B97A8]">
              {zh(
                '同分序：勝場 → 兩人直接勝負 (H2H) → 淨分差 (PF-PA) → 總得分 (PF)',
                'Tiebreaks: Wins → Head-to-Head → Point Diff (PF-PA) → Points For (PF)',
              )}
            </p>
          </div>
          <span className="font-mono-num rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-3 py-1 text-xs font-bold text-[#00D4FF]">
            {zh('進度', 'Progress')} {totalMatches > 0 ? Math.round((completedCount / totalMatches) * 100) : 0}%
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/8 bg-[#090C10] text-[11px] font-semibold text-[#8B97A8]">
              <tr>
                <th className="px-4 py-2.5">{zh('名次', 'Rank')}</th>
                <th className="px-4 py-2.5">{zh('選手', 'Blader')}</th>
                <th className="px-4 py-2.5 text-right">{zh('勝 - 負', 'W - L')}</th>
                <th className="px-4 py-2.5 text-right">{zh('已賽', 'Played')}</th>
                <th className="px-4 py-2.5 text-right text-[#00D4FF]">{zh('淨分差 (PF-PA)', 'Diff')}</th>
                <th className="px-4 py-2.5 text-right">{zh('總得分 (PF)', 'PF')}</th>
                <th className="px-4 py-2.5 text-right">{zh('失分 (PA)', 'PA')}</th>
                <th className="px-4 py-2.5">{zh('狀態', 'Status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6">
              {standings.map((row) => (
                <tr key={row.playerId} className="transition hover:bg-white/[0.03]">
                  <td className="px-4 py-2.5 font-mono-num font-bold text-[#F4F7FA]">
                    #{row.rank}
                  </td>
                  <td className="px-4 py-2.5">
                    {onSelectPlayerHistory ? (
                      <button
                        type="button"
                        onClick={() => onSelectPlayerHistory(row.playerId)}
                        className="text-left font-bold text-[#F4F7FA] hover:text-[#00D4FF]"
                      >
                        {row.playerName ?? playerNames.get(row.playerId) ?? row.playerId}
                      </button>
                    ) : (
                      <span className="font-bold text-[#F4F7FA]">
                        {row.playerName ?? playerNames.get(row.playerId) ?? row.playerId}
                      </span>
                    )}
                    {row.handle && (
                      <span className="ml-1.5 font-mono-num text-[10px] text-[#6E7E94]">
                        @{row.handle}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-num font-bold text-[#10B981]">
                    {row.wins}-{row.losses}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-num text-[#A6B4C8]">
                    {row.matchesPlayed} {zh('場', '')}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-num font-extrabold text-[#00D4FF]">
                    {row.pointDiff >= 0 ? `+${row.pointDiff}` : row.pointDiff}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-num text-[#F4F7FA]">
                    {row.pointsFor}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono-num text-[#8B97A8]">
                    {row.pointsAgainst}
                  </td>
                  <td className="px-4 py-2.5">
                    {row.dropped ? (
                      <span className="rounded-full border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-2 py-0.5 text-[10px] font-bold text-[#FF8CA0]">
                        {zh('已退賽 (保留歷史)', 'Dropped')}
                      </span>
                    ) : (
                      <span className="rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-2 py-0.5 text-[10px] font-bold text-[#10B981]">
                        {zh('參賽中', 'Active')}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Round-by-Round Schedule & Fast Table Scoring */}
      <div className="bezel-card rounded-3xl p-5 space-y-4">
        <div className="flex flex-col gap-3 border-b border-white/8 pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#F4F7FA]">
              {zh('單循環各輪對陣與記分', 'Round-Robin Schedule & Scoring')}
            </h3>
            <p className="mt-0.5 text-[11px] text-[#8B97A8]">
              {zh(
                '支援超額比分（如 5:0 / 6:0）極速輸入、一鍵撤銷與申請主裁更正。',
                'Supports overkill scores (e.g. 5:0 / 6:0), 1-tap undo, and head-judge correction requests.',
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {rounds.map((r) => {
              const rDone = r.pairings.filter((p) => resultsByMatchId.has(p.matchId)).length;
              return (
                <button
                  key={r.round}
                  type="button"
                  onClick={() => setSelectedRound(r.round)}
                  className={`rounded-full border px-3 py-1 font-mono-num text-xs font-bold transition ${
                    activeRound?.round === r.round
                      ? 'border-[#00D4FF] bg-[#00D4FF]/16 text-[#00D4FF]'
                      : 'border-white/10 bg-[#05070B] text-[#8B97A8] hover:text-white'
                  }`}
                >
                  {zh(`第 ${r.round} 輪`, `R${r.round}`)} ({rDone}/{r.pairings.length})
                </button>
              );
            })}
          </div>
        </div>

        {/* Search & Table Filter Toolbar */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'ALL', label: zh('全部', 'All') },
                { id: 'ODD', label: zh('單數桌', 'Odd Tables') },
                { id: 'EVEN', label: zh('雙數桌', 'Even Tables') },
                { id: 'PENDING', label: zh('待提交', 'Pending') },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTableFilter(f.id)}
                className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                  tableFilter === f.id
                    ? 'border-[#00D4FF] bg-[#00D4FF]/15 text-[#00D4FF]'
                    : 'border-white/10 bg-[#05070B] text-[#8B97A8] hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
            <span className="ml-1 text-[10px] text-[#6E7E94]">
              {zh('篩選僅過濾顯示，不擴大裁判權限', 'Filter is view-only; judge table permissions still apply')}
            </span>
          </div>

          <div className="relative w-full sm:w-56">
            <MagnifyingGlass
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6E7E94]"
            />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={zh('搜尋桌號或選手名稱...', 'Search table or blader...')}
              className="w-full rounded-full border border-white/14 bg-[#05070B] py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-[#6E7E94] focus:border-[#00D4FF] focus:outline-none"
            />
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-3.5 py-2 text-xs text-[#FF8CA0]">
            {zh(errorMsg)}
          </div>
        )}

        {/* Rotating Bye Card (for odd player counts) */}
        {activeRound?.byePlayerId && (
          <div className="flex items-center justify-between rounded-2xl border border-white/10 bg-[#05070B] px-4 py-2.5 text-xs">
            <span className="text-[#8B97A8]">{zh('本輪輪空 (BYE)：', 'Round BYE: ')}</span>
            <span className="font-bold text-[#FFB020]">
              {playerNames.get(activeRound.byePlayerId) ?? activeRound.byePlayerId}
            </span>
          </div>
        )}

        {/* Table Cards */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {filteredPairings.map((p) => {
            const res = resultsByMatchId.get(p.matchId);
            const forfeitMeta = extractForfeitMeta(res);
            const p1Name = playerNames.get(p.p1Id) ?? p.p1Id;
            const p2Name = playerNames.get(p.p2Id) ?? p.p2Id;
            const authorized = canJudgeScoreTable(activeJudge, p.tableNumber);
            const draft = getDraft(p.matchId);
            const isBusy = busyMatchId === p.matchId;

            return (
              <div
                key={p.matchId}
                className={`rounded-2xl border p-4 text-xs space-y-3 ${
                  res
                    ? 'border-[#10B981]/30 bg-[#0A1314]'
                    : 'border-white/10 bg-[#080C12]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-num font-bold text-[#00D4FF]">
                      {zh(`第 ${p.tableNumber} 桌`, `Table ${p.tableNumber}`)} · R{p.round}
                    </span>
                    {forfeitMeta.isForfeit && (
                      <WoBadge title={forfeitMeta.forfeitReason ?? undefined} />
                    )}
                  </div>
                  {offlineSimulated ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/40 bg-[#FFB020]/14 px-2 py-0.5 text-[10px] font-bold text-[#FFB020]">
                      <CloudSlash size={11} />
                      <span>{zh('本機暫存待同步', 'Queued Offline')}</span>
                    </span>
                  ) : res ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/40 bg-[#10B981]/14 px-2 py-0.5 text-[10px] font-bold text-[#10B981]">
                      <CloudCheck size={12} weight="fill" />
                      <span>{zh('雲端已保存', 'Synced')}</span>
                    </span>
                  ) : (
                    <span className="rounded-full border border-white/12 bg-white/6 px-2 py-0.5 text-[10px] font-bold text-[#94A3B8]">
                      {zh('待提交', 'Pending')}
                    </span>
                  )}
                </div>

                {/* Matchup & Score Display */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`truncate ${
                        res?.winnerId === p.p1Id
                          ? 'font-extrabold text-[#10B981]'
                          : 'font-semibold text-[#F4F7FA]'
                      }`}
                    >
                      {res?.winnerId === p.p1Id && (
                        <Trophy size={13} weight="fill" className="mr-1 inline text-[#FFB020]" />
                      )}
                      {p1Name}
                    </span>
                    <span className="font-mono-num text-sm font-extrabold text-[#F4F7FA]">
                      {res ? res.p1Points : '—'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`truncate ${
                        res?.winnerId === p.p2Id
                          ? 'font-extrabold text-[#10B981]'
                          : 'font-semibold text-[#CBD5E1]'
                      }`}
                    >
                      {res?.winnerId === p.p2Id && (
                        <Trophy size={13} weight="fill" className="mr-1 inline text-[#FFB020]" />
                      )}
                      {p2Name}
                    </span>
                    <span className="font-mono-num text-sm font-extrabold text-[#CBD5E1]">
                      {res ? res.p2Points : '—'}
                    </span>
                  </div>
                </div>

                {/* Scoring Controls or Locked Banner */}
                {!authorized ? (
                  <div className="flex items-center gap-1.5 rounded-xl border border-[#FFB020]/35 bg-[#FFB020]/8 px-3 py-2 text-[11px] font-semibold text-[#FFB020]">
                    <Lock size={13} weight="fill" />
                    <span>{zh('僅主裁或該桌授權裁判可記分', 'Head judge or assigned table judge only')}</span>
                  </div>
                ) : res ? (
                  <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-white/8 pt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleUndo(p.matchId)}
                        className="inline-flex items-center gap-1 rounded-full border border-white/14 bg-[#05070B] px-3 py-1 text-[11px] font-bold text-[#CBD5E1] transition hover:border-[#FF3B5C]/60 hover:text-[#FF8CA0] disabled:opacity-40"
                      >
                        <ArrowCounterClockwise size={12} weight="bold" />
                        <span>{zh('撤銷', 'Undo')}</span>
                      </button>
                      {canDirectEditScore && onOpenEditScore && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            onOpenEditScore({
                              matchId: p.matchId,
                              roundLabel: zh(`單循環 第 ${p.round} 輪 · 第 ${p.tableNumber} 桌`, `Round Robin R${p.round} · Table ${p.tableNumber}`),
                              p1Id: p.p1Id,
                              p2Id: p.p2Id,
                              p1Name,
                              p2Name,
                              currentScoreP1: res.p1Points,
                              currentScoreP2: res.p2Points,
                              isForfeit: forfeitMeta.isForfeit,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-full border border-[#00D4FF]/45 bg-[#00D4FF]/12 px-3 py-1 text-[11px] font-bold text-[#00D4FF] hover:bg-[#00D4FF]/22 disabled:opacity-40"
                        >
                          <PencilSimple size={12} weight="bold" />
                          <span>{t('ops.editScoreBtn')}</span>
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onRequestCorrection({
                          matchId: p.matchId,
                          tableNumber: p.tableNumber,
                          roundLabel: zh(`單循環 第 ${p.round} 輪 · 第 ${p.tableNumber} 桌`, `Round Robin R${p.round} · Table ${p.tableNumber}`),
                          p1Id: p.p1Id,
                          p2Id: p.p2Id,
                          p1Name,
                          p2Name,
                          currentScoreP1: res.p1Points,
                          currentScoreP2: res.p2Points,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/40 bg-[#FFB020]/10 px-3 py-1 text-[11px] font-bold text-[#FFB020] hover:bg-[#FFB020]/20"
                    >
                      <NotePencil size={12} weight="bold" />
                      <span>{zh('申請更正', 'Correction')}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2 border-t border-white/8 pt-2.5">
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={20}
                        aria-label={`${p1Name} ${zh('比分', 'score')}`}
                        value={draft.p1}
                        onChange={(e) =>
                          setDraft(p.matchId, {
                            ...draft,
                            p1: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                          })
                        }
                        className="font-mono-num w-14 rounded-lg border border-white/14 bg-[#05070B] px-2 py-1 text-center text-xs font-bold text-[#00D4FF]"
                      />
                      <span className="font-mono-num text-[#6E7E94]">:</span>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        aria-label={`${p2Name} ${zh('比分', 'score')}`}
                        value={draft.p2}
                        onChange={(e) =>
                          setDraft(p.matchId, {
                            ...draft,
                            p2: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                          })
                        }
                        className="font-mono-num w-14 rounded-lg border border-white/14 bg-[#05070B] px-2 py-1 text-center text-xs font-bold text-[#FFB020]"
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void handleRecord(p.matchId, p.p1Id, p.p2Id, draft.p1, draft.p2)
                        }
                        className="ml-auto inline-flex items-center gap-1 rounded-full bg-[#00D4FF] px-3.5 py-1.5 text-[11px] font-extrabold text-[#05070B] hover:bg-[#3CE0FF] disabled:opacity-45"
                      >
                        <CheckCircle size={13} weight="fill" />
                        <span>{zh('提交', 'Submit')}</span>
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
                          onClick={() => void handleRecord(p.matchId, p.p1Id, p.p2Id, q.p1, q.p2)}
                          className="rounded-md border border-white/10 bg-[#05070B] px-2 py-0.5 font-mono-num text-[10px] font-semibold text-[#A6B4C8] hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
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
                              matchId: p.matchId,
                              roundLabel: zh(`單循環 第 ${p.round} 輪 · 第 ${p.tableNumber} 桌`, `Round Robin R${p.round} · Table ${p.tableNumber}`),
                              p1Id: p.p1Id,
                              p2Id: p.p2Id,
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

        {filteredPairings.length === 0 && (
          <div className="py-8 text-center text-xs text-[#6E7E94]">
            {zh('此篩選條件下無符合桌位或選手。', 'No matching tables or players.')}
          </div>
        )}
      </div>
    </div>
  );
}
