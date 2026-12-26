import { useEffect, useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowRight,
  CheckCircle,
  CloudCheck,
  CloudSlash,
  Lock,
  MagnifyingGlass,
  NotePencil,
  PencilSimple,
  Prohibit,
  Ranking,
  Trophy,
  Warning,
  WarningCircle,
} from '@phosphor-icons/react';
import {
  canJudgeScoreTable,
  type JudgeAssignment,
  type RoundAdvanceGuardResult,
} from '@beyblade-x/domain';
import { extractForfeitMeta } from '../../lib/api.ts';
import { useI18n } from '../../lib/i18n.tsx';
import { makeZhText } from '../../lib/zhText.ts';
import type {
  EnrichedSwissStandingRow,
  EnrichedTimedRankedStandingRow,
  SwissRoundRecord,
  TournamentStatus,
} from '../../lib/types.ts';
import type { ScoreCorrectionTarget } from './JudgeCollabBar.tsx';
import {
  WoBadge,
  type EditMatchScoreTarget,
  type ForfeitMatchTarget,
} from './MatchOpsModals.tsx';

type TableFilterMode = 'ALL' | 'ODD' | 'EVEN' | 'PENDING';

interface SwissStandingsTabProps {
  tournamentId: string;
  tournamentStatus: TournamentStatus;
  currentSwissRound: number;
  totalSwissRounds: number;
  upperCount: number;
  lowerCount: number;
  standings: EnrichedSwissStandingRow[];
  timedRankedStandings?: EnrichedTimedRankedStandingRow[];
  rounds: SwissRoundRecord[];
  roundAdvanceGuard?: RoundAdvanceGuardResult;
  playerNames: ReadonlyMap<string, string>;
  activeJudge: JudgeAssignment;
  offlineSimulated: boolean;
  canDirectEditScore?: boolean;
  onRecordSwiss: (
    matchId: string,
    winnerId: string,
    p1Score: number,
    p2Score: number,
  ) => Promise<void>;
  onUndoSwiss: (matchId: string) => Promise<void>;
  onAdvanceSwissRound: () => Promise<void>;
  onRequestCorrection: (target: ScoreCorrectionTarget) => void;
  onOpenForfeit?: (target: ForfeitMatchTarget) => void;
  onOpenEditScore?: (target: EditMatchScoreTarget) => void;
  onAdvanceToTopCut: () => Promise<void>;
  onLockTopCutDecks: () => Promise<void>;
  onSelectPlayerHistory?: (playerId: string) => void;
}

export function SwissStandingsTab({
  tournamentId,
  tournamentStatus,
  currentSwissRound,
  totalSwissRounds,
  upperCount,
  lowerCount,
  standings,
  timedRankedStandings,
  rounds,
  roundAdvanceGuard,
  playerNames,
  activeJudge,
  offlineSimulated,
  canDirectEditScore = false,
  onRecordSwiss,
  onUndoSwiss,
  onAdvanceSwissRound,
  onRequestCorrection,
  onOpenForfeit,
  onOpenEditScore,
  onAdvanceToTopCut,
  onLockTopCutDecks,
  onSelectPlayerHistory,
}: SwissStandingsTabProps) {
  const { locale, t } = useI18n();
  const zh = makeZhText(locale);
  const [selectedRound, setSelectedRound] = useState<number>(
    rounds[rounds.length - 1]?.round ?? 1,
  );
  const [tableFilter, setTableFilter] = useState<TableFilterMode>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [draftScores, setDraftScores] = useState<Record<string, { p1: number; p2: number }>>({});
  const [busyMatchId, setBusyMatchId] = useState<string | null>(null);
  const [phaseBusy, setPhaseBusy] = useState(false);
  const [scoreError, setScoreError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedRound(rounds[rounds.length - 1]?.round ?? 1);
  }, [tournamentId, rounds.length]);

  const cutTotal = upperCount + lowerCount;
  const isTimedRanked = Boolean(timedRankedStandings && timedRankedStandings.length > 0);
  const currentRoundObj =
    rounds.find((r) => r.round === selectedRound) ?? rounds[rounds.length - 1];

  const resultsByMatchId = useMemo(
    () => new Map((currentRoundObj?.results ?? []).map((r) => [r.matchId, r])),
    [currentRoundObj],
  );

  const filteredPairings = useMemo(() => {
    const list = currentRoundObj?.pairings ?? [];
    const q = searchQuery.trim().toLowerCase();
    return list.filter((p) => {
      const done = resultsByMatchId.has(p.matchId) || p.isBye;
      if (tableFilter === 'ODD' && p.tableNumber % 2 === 0) return false;
      if (tableFilter === 'EVEN' && p.tableNumber % 2 === 1) return false;
      if (tableFilter === 'PENDING' && done) return false;
      if (!q) return true;
      const p1 = (playerNames.get(p.p1Id) ?? p.p1Id).toLowerCase();
      const p2 = p.p2Id ? (playerNames.get(p.p2Id) ?? p.p2Id).toLowerCase() : '輪空';
      return (
        p1.includes(q) ||
        p2.includes(q) ||
        String(p.tableNumber) === q ||
        `#${p.tableNumber}` === q ||
        `第${p.tableNumber}桌`.includes(q)
      );
    });
  }, [currentRoundObj, resultsByMatchId, tableFilter, searchQuery, playerNames]);

  const getDraft = (matchId: string) => draftScores[matchId] ?? { p1: 4, p2: 2 };
  const setDraft = (matchId: string, next: { p1: number; p2: number }) => {
    setDraftScores((prev) => ({ ...prev, [matchId]: next }));
  };

  const handleSubmitScore = async (
    matchId: string,
    p1Id: string,
    p2Id: string,
    p1Score: number,
    p2Score: number,
  ) => {
    if (p1Score === p2Score) {
      setScoreError('瑞士輪比分不可平手，請輸入決勝比分（支援超額比分如 5:0 / 6:0）。');
      return;
    }
    setScoreError(null);
    setBusyMatchId(matchId);
    try {
      const winnerId = p1Score > p2Score ? p1Id : p2Id;
      await onRecordSwiss(matchId, winnerId, p1Score, p2Score);
    } catch (err) {
      setScoreError(err instanceof Error ? err.message : '提交比分失敗');
    } finally {
      setBusyMatchId(null);
    }
  };

  const handleUndo = async (matchId: string) => {
    setScoreError(null);
    setBusyMatchId(matchId);
    try {
      await onUndoSwiss(matchId);
    } catch (err) {
      setScoreError(err instanceof Error ? err.message : '撤銷比分失敗');
    } finally {
      setBusyMatchId(null);
    }
  };

  const renderCutBadge = (rank: number, qualified = true) => {
    if (!qualified) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/45 bg-[#FFB020]/14 px-2 py-0.5 text-[10px] font-bold text-[#FFB020]">
          <WarningCircle size={12} weight="fill" />
          <span>{zh('未達最低場次', 'Min Matches Not Met')}</span>
        </span>
      );
    }
    if (cutTotal <= 0 || rank > cutTotal) {
      return <span className="text-[10px] text-[#6E7E94]">—</span>;
    }
    if (lowerCount === 0) {
      return (
        <span className="rounded-full border border-[#00D4FF]/40 bg-[#00D4FF]/12 px-2 py-0.5 text-[10px] font-bold text-[#00D4FF]">
          {zh(`晉級 ${cutTotal} 強`, `Top ${cutTotal}`)}
        </span>
      );
    }
    if (rank <= upperCount) {
      return (
        <span className="rounded-full border border-[#00D4FF]/40 bg-[#00D4FF]/12 px-2 py-0.5 text-[10px] font-bold text-[#00D4FF]">
          {zh('🛡️ 上位復活甲', '🛡️ Upper Cut')}
        </span>
      );
    }
    return (
      <span className="rounded-full border border-[#FFB020]/40 bg-[#FFB020]/12 px-2 py-0.5 text-[10px] font-bold text-[#FFB020]">
        {zh('☠️ 下位晉級', '☠️ Lower Cut')}
      </span>
    );
  };

  const showRoundAdvanceGuardBanner =
    !isTimedRanked &&
    tournamentStatus === 'SWISS' &&
    Boolean(roundAdvanceGuard) &&
    !roundAdvanceGuard!.allowed;

  const canAdvanceNextSwissRound =
    !isTimedRanked &&
    tournamentStatus === 'SWISS' &&
    currentSwissRound < totalSwissRounds &&
    (roundAdvanceGuard ? roundAdvanceGuard.allowed : true);

  const swissIncompleteForTopCut =
    !isTimedRanked &&
    tournamentStatus === 'SWISS' &&
    (Boolean(roundAdvanceGuard && !roundAdvanceGuard.allowed) ||
      currentSwissRound < totalSwissRounds);

  const topCutLockTooltip = (() => {
    if (!swissIncompleteForTopCut) return undefined;
    if (roundAdvanceGuard && !roundAdvanceGuard.allowed) {
      const pendingList =
        roundAdvanceGuard.pendingTables.length > 0
          ? zh(`第 ${roundAdvanceGuard.pendingTables.join('、')} 桌`, `Tables ${roundAdvanceGuard.pendingTables.join(', ')}`)
          : roundAdvanceGuard.pendingMatchIds.join('、');
      return zh(
        `尚有 ${roundAdvanceGuard.pendingCount} 場本輪對局未完賽（${pendingList}），完成全部預賽後解鎖推進淘汰賽`,
        `${roundAdvanceGuard.pendingCount} match(es) still pending (${pendingList}) — finish prelims before advancing`,
      );
    }
    const remainingRounds = Math.max(1, totalSwissRounds - currentSwissRound);
    return zh(
      `尚餘 ${remainingRounds} 輪瑞士積分賽未進行（目前第 ${currentSwissRound} / ${totalSwissRounds} 輪），請完成全部輪次後再推進至淘汰賽`,
      `${remainingRounds} Swiss round(s) remaining (${currentSwissRound}/${totalSwissRounds}) before Top Cut`,
    );
  })();

  return (
    <div className="space-y-4">
      {/* Round-Advance Safety Guard Banner */}
      {showRoundAdvanceGuardBanner && roundAdvanceGuard && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#FFB020]/55 bg-[#FFB020]/14 px-4 py-3 text-xs">
          <div className="flex items-start gap-2 text-[#FDE68A]">
            <Warning size={17} weight="fill" className="mt-0.5 shrink-0 text-[#FFB020]" />
            <span>
              <strong className="text-[#FFB020]">{zh('輪次推進防誤觸鎖定：', 'Round Advance Guard: ')}</strong>
              {zh('當前輪尚有', 'Still')} <strong>{roundAdvanceGuard.pendingCount}</strong>{' '}
              {zh(
                `桌未提交比分（${
                  roundAdvanceGuard.pendingTables.length > 0
                    ? `第 ${roundAdvanceGuard.pendingTables.join('、')} 桌`
                    : roundAdvanceGuard.pendingMatchIds.join('、')
                }），請完成本輪所有比賽後再推進下一輪。`,
                `table(s) pending (${
                  roundAdvanceGuard.pendingTables.length > 0
                    ? `Tables ${roundAdvanceGuard.pendingTables.join(', ')}`
                    : roundAdvanceGuard.pendingMatchIds.join(', ')
                }). Finish all matches before advancing.`,
              )}
            </span>
          </div>
          <button
            type="button"
            disabled
            className="shrink-0 cursor-not-allowed rounded-full border border-[#FFB020]/40 bg-[#05070B]/70 px-3.5 py-1.5 text-xs font-bold text-[#FFB020]/60"
          >
            {zh('推進下一輪（已鎖定）', 'Next Round (Locked)')}
          </button>
        </div>
      )}

      {/* Phase Transition & Advance Next Round Control Bar */}
      {(tournamentStatus === 'SWISS' || tournamentStatus === 'PHASE_2_UNLOCK_WINDOW') && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-4 py-3">
          <div className="text-xs text-[#F4F7FA]">
            {tournamentStatus === 'SWISS'
              ? isTimedRanked
                ? zh(
                    '當前階段：限時排位賽進行中。結束排位計時後可一鍵晉級淘汰賽並開啟第二階段換裝窗口。',
                    'Timed Ranked live. End timer to advance top bladers to Top Cut & Phase 2 deck unlock.',
                  )
                : zh(
                    `當前階段：瑞士輪第 ${currentSwissRound} / ${totalSwissRounds} 輪。本輪全部桌位提交後即可安全推進下一輪，或開啟淘汰賽換裝窗口。`,
                    `Swiss Round ${currentSwissRound} / ${totalSwissRounds}. Finish all tables to advance or open Top Cut.`,
                  )
              : zh(
                  '當前階段：淘汰賽第二階段配裝重填窗口開放中。鎖定後未重填選手將自動沿用原配置並派發賽道。',
                  'Phase 2 Top Cut deck unlock open. Locking carries over unchanged decks and starts Top Cut.',
                )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isTimedRanked &&
              tournamentStatus === 'SWISS' &&
              currentSwissRound < totalSwissRounds && (
                <button
                  type="button"
                  disabled={phaseBusy || !canAdvanceNextSwissRound}
                  onClick={async () => {
                    setPhaseBusy(true);
                    setScoreError(null);
                    try {
                      await onAdvanceSwissRound();
                    } catch (err) {
                      setScoreError(err instanceof Error ? err.message : '推進下一輪失敗');
                    } finally {
                      setPhaseBusy(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#FFB020] px-3.5 py-1.5 text-xs font-extrabold text-[#05070B] transition hover:bg-[#FFC24D] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span>{zh('推進下一輪', 'Next Round')}</span>
                  <ArrowRight size={14} weight="bold" />
                </button>
              )}

            {tournamentStatus === 'SWISS' && (
              <button
                type="button"
                disabled={phaseBusy || swissIncompleteForTopCut}
                title={topCutLockTooltip}
                aria-disabled={phaseBusy || swissIncompleteForTopCut}
                onClick={async () => {
                  if (swissIncompleteForTopCut) return;
                  setPhaseBusy(true);
                  setScoreError(null);
                  try {
                    await onAdvanceToTopCut();
                  } catch (err) {
                    setScoreError(err instanceof Error ? err.message : '推進至淘汰賽失敗');
                  } finally {
                    setPhaseBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#00D4FF] px-3.5 py-1.5 text-xs font-bold text-[#090C10] hover:bg-[#3CE0FF] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {swissIncompleteForTopCut && <Lock size={13} weight="bold" />}
                <span>
                  {swissIncompleteForTopCut
                    ? zh('開啟淘汰賽與換裝窗口（尚餘預賽）', 'Start Top Cut (Prelims Incomplete)')
                    : zh('開啟淘汰賽與換裝窗口', 'Start Top Cut & Deck Unlock')}
                </span>
                <ArrowRight size={14} weight="bold" />
              </button>
            )}
            {tournamentStatus === 'PHASE_2_UNLOCK_WINDOW' && (
              <button
                type="button"
                disabled={phaseBusy}
                onClick={async () => {
                  setPhaseBusy(true);
                  setScoreError(null);
                  try {
                    await onLockTopCutDecks();
                  } catch (err) {
                    setScoreError(err instanceof Error ? err.message : '鎖定淘汰賽配置失敗');
                  } finally {
                    setPhaseBusy(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981] px-3.5 py-1.5 text-xs font-bold text-[#090C10] hover:bg-[#34D399] disabled:opacity-50"
              >
                <Lock size={14} weight="bold" />
                <span>{zh('鎖定淘汰賽配置並開打', 'Lock Decks & Start Top Cut')}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Timed Ranked Final Standings Table */}
      {isTimedRanked && timedRankedStandings ? (
        <div className="bezel-card overflow-hidden rounded-3xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 px-5 py-3.5">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#F4F7FA]">
                <Ranking size={16} weight="bold" className="text-[#FFB020]" />
                <span>{zh(`排位賽即時排名（共 ${timedRankedStandings.length} 位陀螺手）`, `Live Ranked Standings (${timedRankedStandings.length} Bladers)`)}</span>
              </h3>
              <p className="mt-0.5 text-[11px] text-[#8B97A8]">
                {zh(
                  '初始積分 1500 · 單場浮動上限 ±21 · 達最低有效場次者依 ELO 積分嚴格排序於前',
                  'Starts at 1500 · Max ±21/match · Players meeting min matches rank above unqualified bladers',
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px]">
              {cutTotal > 0 && (
                <span className="inline-flex items-center gap-1.5 text-[#00D4FF]">
                  <span className="h-2 w-2 rounded-full bg-[#00D4FF]" />
                  <span>{zh(`前 ${cutTotal} 名晉級淘汰賽`, `Top ${cutTotal} advance`)}</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 text-[#FFB020]">
                <span className="h-2 w-2 rounded-full bg-[#FFB020]" />
                <span>{zh('未達最低場次排於達標者之後', 'Below min matches ranked after qualified')}</span>
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/8 bg-[#090C10] text-[11px] font-semibold text-[#8B97A8]">
                <tr>
                  <th className="px-4 py-2.5">{zh('名次', 'Rank')}</th>
                  <th className="px-4 py-2.5">{zh('選手', 'Blader')}</th>
                  <th className="px-4 py-2.5 text-right">{zh('排位積分 ELO', 'ELO')}</th>
                  <th className="px-4 py-2.5 text-right">{zh('戰績勝-負', 'W-L')}</th>
                  <th className="px-4 py-2.5 text-right">{zh('完賽場次', 'Matches')}</th>
                  <th className="px-4 py-2.5 text-right">{zh('勝率', 'WR')}</th>
                  <th className="px-4 py-2.5 text-right">{zh('淨分差', 'Diff')}</th>
                  <th className="px-4 py-2.5">{zh('晉級與資格', 'Cut')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {timedRankedStandings.map((row, idx) => {
                  const isCutline = cutTotal > 0 && row.rank === cutTotal;
                  const prevQualified =
                    idx > 0 ? timedRankedStandings[idx - 1]?.qualified ?? true : true;
                  const firstUnqualifiedDivider = !row.qualified && prevQualified;
                  const deltaPositive = row.ratingDelta > 0;
                  const deltaNegative = row.ratingDelta < 0;

                  return (
                    <tr
                      key={row.playerId}
                      className={`transition hover:bg-white/[0.03] ${
                        isCutline ? 'border-b-2 border-b-[#00D4FF]/60' : ''
                      } ${
                        firstUnqualifiedDivider ? 'border-t-2 border-t-[#FFB020]/55' : ''
                      } ${!row.qualified ? 'bg-[#FFB020]/[0.04]' : ''}`}
                    >
                      <td className="px-4 py-2.5 font-mono-num font-bold text-[#F4F7FA]">
                        #{row.rank}
                      </td>
                      <td className="px-4 py-2.5">
                        {onSelectPlayerHistory ? (
                          <button
                            type="button"
                            onClick={() => onSelectPlayerHistory(row.playerId)}
                            className="text-left font-semibold text-[#F4F7FA] transition hover:text-[#00D4FF]"
                          >
                            {row.playerName ?? playerNames.get(row.playerId) ?? row.playerId}
                          </button>
                        ) : (
                          <span className="font-semibold text-[#F4F7FA]">
                            {row.playerName ?? playerNames.get(row.playerId) ?? row.playerId}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5 font-mono-num">
                          <span className="text-sm font-extrabold text-[#F4F7FA]">
                            {row.rating}
                          </span>
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                              deltaPositive
                                ? 'bg-[#10B981]/15 text-[#10B981]'
                                : deltaNegative
                                  ? 'bg-[#FF3B5C]/15 text-[#FF8CA0]'
                                  : 'bg-white/8 text-[#8B97A8]'
                            }`}
                          >
                            {deltaPositive
                              ? `+${row.ratingDelta}`
                              : deltaNegative
                                ? `${row.ratingDelta}`
                                : '±0'}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-[#F4F7FA]">
                        {row.wins}-{row.losses}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-[#A6B4C8]">
                        {row.matchesPlayed} {zh('場', '')}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-[#A6B4C8]">
                        {(row.winRate * 100).toFixed(1)}%
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono-num text-[#A6B4C8]">
                        {row.netPointDiff >= 0 ? `+${row.netPointDiff}` : row.netPointDiff}
                      </td>
                      <td className="px-4 py-2.5">{renderCutBadge(row.rank, row.qualified)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Swiss Standings Table */
        <div className="bezel-card overflow-hidden rounded-3xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 px-5 py-3.5">
            <div>
              <h3 className="text-sm font-bold text-[#F4F7FA]">
                {zh(`瑞士輪即時積分榜（${standings.length} 人）`, `Swiss Live Standings (${standings.length}P)`)}
              </h3>
              <p className="mt-0.5 text-[11px] text-[#8B97A8]">
                {zh(
                  '同分序：勝場分 (3/0) → 瑞士綜合分 → 對手勝率 OMW% (33%下限) → 布赫霍爾茨 → 淨分差',
                  'Tiebreaks: Match Pts (3/0) → Composite → OMW% (33% floor) → Buchholz → Point Diff',
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
              {lowerCount > 0 ? (
                <>
                  <span className="inline-flex items-center gap-1 text-[#00D4FF]">
                    <span className="h-2 w-2 rounded-full bg-[#00D4FF]" /> {zh(`前 ${upperCount} 名上位復活甲`, `Top ${upperCount} Upper`)}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[#FFB020]">
                    <span className="h-2 w-2 rounded-full bg-[#FFB020]" /> {zh(`#${upperCount + 1}–${cutTotal} 下位單敗`, `#${upperCount + 1}–${cutTotal} Lower`)}
                  </span>
                </>
              ) : cutTotal > 0 ? (
                <span className="inline-flex items-center gap-1 text-[#00D4FF]">
                  <span className="h-2 w-2 rounded-full bg-[#00D4FF]" /> {zh(`前 ${cutTotal} 名晉級淘汰賽`, `Top ${cutTotal} advance`)}
                </span>
              ) : null}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/8 bg-[#090C10] text-[11px] font-semibold text-[#8B97A8]">
                <tr>
                  <th className="px-3.5 py-2.5">{zh('名次', 'Rank')}</th>
                  <th className="px-3.5 py-2.5">{zh('選手', 'Blader')}</th>
                  <th className="px-3.5 py-2.5 text-right">{zh('戰績勝-負', 'W-L')}</th>
                  <th className="px-3.5 py-2.5 text-right text-[#00D4FF]">{zh('瑞士綜合分', 'Composite')}</th>
                  <th className="px-3.5 py-2.5 text-right">{zh('勝場分', 'Pts')}</th>
                  <th className="px-3.5 py-2.5 text-right">{zh('對手勝率', 'OMW%')}</th>
                  <th className="px-3.5 py-2.5 text-right">{zh('布赫霍爾茨', 'Buchholz')}</th>
                  <th className="px-3.5 py-2.5 text-right">{zh('淨分差', 'Diff')}</th>
                  <th className="px-3.5 py-2.5">{zh('晉級線', 'Cut')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {standings.map((row) => {
                  const isCutline = cutTotal > 0 && row.rank === cutTotal;
                  return (
                    <tr
                      key={row.playerId}
                      className={`transition hover:bg-white/[0.03] ${
                        isCutline ? 'border-b-2 border-b-[#FFB020]/60' : ''
                      }`}
                    >
                      <td className="px-3.5 py-2.5 font-mono-num font-bold text-[#F4F7FA]">
                        #{row.rank}
                      </td>
                      <td className="px-3.5 py-2.5 font-medium text-[#F4F7FA]">
                        {onSelectPlayerHistory ? (
                          <button
                            type="button"
                            onClick={() => onSelectPlayerHistory(row.playerId)}
                            className="text-left font-semibold text-[#F4F7FA] transition hover:text-[#00D4FF]"
                          >
                            {row.playerName ?? playerNames.get(row.playerId) ?? row.playerId}
                          </button>
                        ) : (
                          <span>
                            {row.playerName ?? playerNames.get(row.playerId) ?? row.playerId}
                          </span>
                        )}
                        {row.byes > 0 && (
                          <span className="ml-1.5 rounded bg-white/8 px-1.5 py-0.5 font-mono-num text-[10px] text-[#8B97A8]">
                            {zh(`輪空×${row.byes}`, `BYE×${row.byes}`)}
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono-num text-[#F4F7FA]">
                        {row.wins}-{row.losses}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono-num text-sm font-extrabold text-[#00D4FF]">
                        {row.swissCompositeScore.toFixed(2)}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono-num font-semibold text-[#F4F7FA]">
                        {row.matchPoints}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono-num text-[#A6B4C8]">
                        {(row.omwPct * 100).toFixed(1)}%
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono-num text-[#A6B4C8]">
                        {row.buchholzCut1}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono-num text-[#A6B4C8]">
                        {row.netPointDiff >= 0 ? `+${row.netPointDiff}` : row.netPointDiff}
                      </td>
                      <td className="px-3.5 py-2.5">{renderCutBadge(row.rank, true)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Round-by-Round Swiss Pairings with Pro Ops Scoring, Filters, Undo & Corrections */}
      {rounds.length > 0 && (
        <div className="bezel-card rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-3">
            <h3 className="text-sm font-bold text-[#F4F7FA]">
              {zh('瑞士輪各輪對陣與桌位記分', 'Swiss Pairings & Table Scoring')}
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {rounds.map((r) => (
                <button
                  key={r.round}
                  type="button"
                  onClick={() => setSelectedRound(r.round)}
                  className={`rounded-full border px-3 py-1 font-mono-num text-xs font-semibold transition ${
                    (currentRoundObj?.round ?? 1) === r.round
                      ? 'border-[#00D4FF]/60 bg-[#00D4FF]/15 text-[#00D4FF]'
                      : 'border-white/10 bg-[#090C10] text-[#8B97A8] hover:text-white'
                  }`}
                >
                  {zh(`第 ${r.round} 輪`, `R${r.round}`)} ({r.pairings.length})
                </button>
              ))}
            </div>
          </div>

          {/* Search & Quick Table Filter Bar */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: zh('全部', 'All') },
                  { id: 'ODD', label: zh('單數桌', 'Odd') },
                  { id: 'EVEN', label: zh('雙數桌', 'Even') },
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
                {zh('篩選僅過濾顯示，不擴大裁判權限', 'Filter is view-only')}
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

          {scoreError && (
            <div className="rounded-xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-3.5 py-2 text-xs text-[#FF8CA0]">
              {zh(scoreError)}
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredPairings.map((p) => {
              const res = resultsByMatchId.get(p.matchId);
              const forfeitMeta = extractForfeitMeta(res);
              const p1 = playerNames.get(p.p1Id) ?? p.p1Id;
              const p2 = p.p2Id ? (playerNames.get(p.p2Id) ?? p.p2Id) : zh('輪空', 'BYE');
              const p1Pts = res?.p1Points ?? 0;
              const p2Pts = res?.p2Points ?? 0;
              const winnerId = res?.winnerId ?? (p.isBye ? p.p1Id : null);
              const done = Boolean(res) || p.isBye;
              const authorized = canJudgeScoreTable(activeJudge, p.tableNumber);
              const draft = getDraft(p.matchId);
              const isBusy = busyMatchId === p.matchId;
              const canUndoThisMatch =
                Boolean(res) &&
                !p.isBye &&
                (currentRoundObj?.round ?? 0) === currentSwissRound &&
                tournamentStatus === 'SWISS';

              return (
                <div
                  key={p.matchId}
                  className={`rounded-2xl border p-3.5 text-xs space-y-2.5 ${
                    done
                      ? 'border-[#10B981]/25 bg-[#091213]'
                      : 'border-white/8 bg-[#090C10]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-mono-num">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-[#00D4FF]">
                        {zh(`第 ${p.tableNumber} 桌`, `Table ${p.tableNumber}`)}
                      </span>
                      {forfeitMeta.isForfeit && (
                        <WoBadge title={forfeitMeta.forfeitReason ?? undefined} />
                      )}
                    </div>
                    {offlineSimulated ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/40 bg-[#FFB020]/14 px-2 py-0.5 text-[#FFB020]">
                        <CloudSlash size={11} /> {zh('本機暫存待同步', 'Queued Offline')}
                      </span>
                    ) : done ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/35 bg-[#10B981]/12 px-2 py-0.5 text-[#10B981]">
                        <CloudCheck size={12} weight="fill" /> {zh('雲端已保存', 'Synced')}
                      </span>
                    ) : (
                      <span className="rounded-full border border-white/12 bg-white/6 px-2 py-0.5 text-[#94A3B8]">
                        {zh('待提交', 'Pending')}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`truncate ${
                          winnerId === p.p1Id ? 'font-bold text-[#10B981]' : 'text-[#F4F7FA]'
                        }`}
                      >
                        {winnerId === p.p1Id && (
                          <Trophy size={13} weight="fill" className="mr-1 inline text-[#FFB020]" />
                        )}
                        {p1}
                      </span>
                      <span className="font-mono-num font-bold text-[#F4F7FA]">
                        {p.isBye ? zh('勝', 'W') : res ? p1Pts : '—'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`truncate ${
                          winnerId === p.p2Id
                            ? 'font-bold text-[#10B981]'
                            : p.isBye
                              ? 'italic text-[#6E7E94]'
                              : 'text-[#A6B4C8]'
                        }`}
                      >
                        {winnerId === p.p2Id && (
                          <Trophy size={13} weight="fill" className="mr-1 inline text-[#FFB020]" />
                        )}
                        {p2}
                      </span>
                      <span className="font-mono-num font-bold text-[#A6B4C8]">
                        {p.isBye ? '—' : res ? p2Pts : '—'}
                      </span>
                    </div>
                  </div>

                  {!p.isBye && p.p2Id && (
                    <>
                      {!authorized ? (
                        <div className="flex items-center gap-1.5 rounded-xl border border-[#FFB020]/35 bg-[#FFB020]/8 px-2.5 py-1.5 text-[11px] font-semibold text-[#FFB020]">
                          <Lock size={12} weight="fill" />
                          <span>{zh('僅主裁或該桌授權裁判可記分', 'Head judge or table judge only')}</span>
                        </div>
                      ) : done && res ? (
                        <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-white/8 pt-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {canUndoThisMatch && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleUndo(p.matchId)}
                                className="inline-flex items-center gap-1 rounded-full border border-white/14 bg-[#05070B] px-2.5 py-1 text-[10px] font-bold text-[#CBD5E1] hover:border-[#FF3B5C]/60 hover:text-[#FF8CA0] disabled:opacity-40"
                              >
                                <ArrowCounterClockwise size={11} weight="bold" />
                                <span>{zh('撤銷', 'Undo')}</span>
                              </button>
                            )}
                            {canDirectEditScore && onOpenEditScore && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  onOpenEditScore({
                                    matchId: p.matchId,
                                    roundLabel: zh(`瑞士輪 第 ${currentRoundObj?.round ?? 1} 輪 · 第 ${p.tableNumber} 桌`, `Swiss R${currentRoundObj?.round ?? 1} · Table ${p.tableNumber}`),
                                    p1Id: p.p1Id,
                                    p2Id: p.p2Id!,
                                    p1Name: p1,
                                    p2Name: p2,
                                    currentScoreP1: res.p1Points,
                                    currentScoreP2: res.p2Points,
                                    isForfeit: forfeitMeta.isForfeit,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-full border border-[#00D4FF]/45 bg-[#00D4FF]/12 px-2.5 py-1 text-[10px] font-bold text-[#00D4FF] hover:bg-[#00D4FF]/22 disabled:opacity-40"
                              >
                                <PencilSimple size={11} weight="bold" />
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
                                roundLabel: zh(`瑞士輪 第 ${currentRoundObj?.round ?? 1} 輪 · 第 ${p.tableNumber} 桌`, `Swiss R${currentRoundObj?.round ?? 1} · Table ${p.tableNumber}`),
                                p1Id: p.p1Id,
                                p2Id: p.p2Id!,
                                p1Name: p1,
                                p2Name: p2,
                                currentScoreP1: res.p1Points,
                                currentScoreP2: res.p2Points,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/40 bg-[#FFB020]/10 px-2.5 py-1 text-[10px] font-bold text-[#FFB020] hover:bg-[#FFB020]/20"
                          >
                            <NotePencil size={11} weight="bold" />
                            <span>{zh('申請更正', 'Correction')}</span>
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-1.5 border-t border-white/8 pt-2">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min={0}
                              max={20}
                              aria-label={`${p1} ${zh('得分', 'score')}`}
                              value={draft.p1}
                              onChange={(e) =>
                                setDraft(p.matchId, {
                                  ...draft,
                                  p1: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                                })
                              }
                              className="font-mono-num w-12 rounded-lg border border-white/14 bg-[#05070B] px-1.5 py-1 text-center text-xs font-bold text-[#00D4FF]"
                            />
                            <span className="font-mono-num text-[#6E7E94]">:</span>
                            <input
                              type="number"
                              min={0}
                              max={20}
                              aria-label={`${p2} ${zh('得分', 'score')}`}
                              value={draft.p2}
                              onChange={(e) =>
                                setDraft(p.matchId, {
                                  ...draft,
                                  p2: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                                })
                              }
                              className="font-mono-num w-12 rounded-lg border border-white/14 bg-[#05070B] px-1.5 py-1 text-center text-xs font-bold text-[#FFB020]"
                            />
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleSubmitScore(p.matchId, p.p1Id, p.p2Id!, draft.p1, draft.p2)
                              }
                              className="ml-auto inline-flex items-center gap-1 rounded-full bg-[#00D4FF] px-3 py-1 text-[11px] font-extrabold text-[#05070B] hover:bg-[#3CE0FF] disabled:opacity-45"
                            >
                              <CheckCircle size={12} weight="fill" />
                              <span>{zh('提交', 'Submit')}</span>
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {[
                              { label: '4:0', p1: 4, p2: 0 },
                              { label: '5:0', p1: 5, p2: 0 },
                              { label: '4:2', p1: 4, p2: 2 },
                              { label: '2:4', p1: 2, p2: 4 },
                              { label: '0:6', p1: 0, p2: 6 },
                            ].map((q) => (
                              <button
                                key={q.label}
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  void handleSubmitScore(p.matchId, p.p1Id, p.p2Id!, q.p1, q.p2)
                                }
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
                                    matchId: p.matchId,
                                    roundLabel: zh(`瑞士輪 第 ${currentRoundObj?.round ?? 1} 輪 · 第 ${p.tableNumber} 桌`, `Swiss R${currentRoundObj?.round ?? 1} · Table ${p.tableNumber}`),
                                    p1Id: p.p1Id,
                                    p2Id: p.p2Id!,
                                    p1Name: p1,
                                    p2Name: p2,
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
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {filteredPairings.length === 0 && (
            <div className="py-6 text-center text-xs text-[#6E7E94]">
              {zh('此篩選條件下無符合桌位或選手。', 'No matching tables or players.')}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
