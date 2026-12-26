import { useEffect, useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowUUpLeft,
  CheckCircle,
  CloudSlash,
  Lock,
  PencilSimple,
  Prohibit,
  ShieldWarning,
  Sun,
  Warning,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import type { BracketMatchNode, StadiumUnit } from '@beyblade-x/domain';
import type {
  BoutFinishType,
  DeckSlotIndex,
  MatchCommandPayload,
  MatchEvent,
  MatchProjection,
  MatchSide,
  OutboxCommand,
} from '@beyblade-x-arena/sync-protocol';
import { extractCascadeResetDetails, extractForfeitMeta } from '../../lib/api.ts';
import { useI18n } from '../../lib/i18n.tsx';
import { makeZhText } from '../../lib/zhText.ts';
import type {
  CascadeResetDetails,
  EnrichedMatchState,
  ForfeitSide,
  VisibleDeckRegistration,
} from '../../lib/types.ts';
import {
  BEY_TYPE_LABELS,
  LINE_LABELS,
  PART_BY_ID,
  formatComboDisplay,
} from '../../lib/partsHelpers.ts';
import { ShieldBadge } from '../ShieldBadge.tsx';
import {
  requestScreenWakeLock,
  triggerScoreHaptic,
  triggerSuccessHaptic,
} from '../../lib/venueFeedback.ts';
import { WoBadge } from './MatchOpsModals.tsx';

interface JudgeScorerDrawerProps {
  match: BracketMatchNode | null;
  playerNames: ReadonlyMap<string, string>;
  deckRegistrations: Record<string, VisibleDeckRegistration>;
  stadium?: StadiumUnit;
  projection: MatchProjection | null;
  committedEvents: MatchEvent[];
  pendingCommands: OutboxCommand[];
  serverMatchLedger?: EnrichedMatchState;
  targetPoints?: number;
  offlineSimulated: boolean;
  canDirectEditScore?: boolean;
  onClose: () => void;
  onDispatchCommand: (matchId: string, payload: MatchCommandPayload) => Promise<void>;
  onForfeitMatch?: (
    matchId: string,
    body: { absentSide: ForfeitSide; dropAbsentPlayer: boolean; reason?: string },
  ) => Promise<void>;
  onEditMatchScore?: (
    matchId: string,
    body: {
      winnerId: string;
      p1Score: number;
      p2Score: number;
      reason?: string;
      confirmCascadeReset?: boolean;
    },
  ) => Promise<void>;
}

const FINISH_BUTTONS: Array<{
  type: BoutFinishType;
  label: string;
  pts: number;
  classes: string;
}> = [
  {
    type: 'SPIN',
    label: 'Spin +1',
    pts: 1,
    classes: 'border-[#10B981]/40 bg-[#10B981]/12 text-[#10B981] hover:bg-[#10B981]/22',
  },
  {
    type: 'OVER',
    label: 'Over +2',
    pts: 2,
    classes: 'border-[#00D4FF]/45 bg-[#00D4FF]/14 text-[#00D4FF] hover:bg-[#00D4FF]/24',
  },
  {
    type: 'BURST',
    label: 'Burst +2',
    pts: 2,
    classes: 'border-[#FF3B5C]/45 bg-[#FF3B5C]/14 text-[#FF3B5C] hover:bg-[#FF3B5C]/24',
  },
  {
    type: 'XTREME',
    label: 'Xtreme +3',
    pts: 3,
    classes: 'border-[#FFB020]/55 bg-[#FFB020]/16 text-[#FFB020] hover:bg-[#FFB020]/26',
  },
];

export function JudgeScorerDrawer({
  match,
  playerNames,
  deckRegistrations,
  stadium,
  projection,
  committedEvents,
  pendingCommands,
  serverMatchLedger,
  targetPoints,
  offlineSimulated,
  canDirectEditScore = true,
  onClose,
  onDispatchCommand,
  onForfeitMatch,
  onEditMatchScore,
}: JudgeScorerDrawerProps) {
  const { locale, t } = useI18n();
  const zh = makeZhText(locale);
  const [p1Slot, setP1Slot] = useState<DeckSlotIndex>(0);
  const [p2Slot, setP2Slot] = useState<DeckSlotIndex>(0);
  const [busy, setBusy] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [dispatchError, setDispatchError] = useState<string | null>(null);

  // v9 Walkover / Forfeit controls
  const [dropAbsentPlayer, setDropAbsentPlayer] = useState(true);
  const [forfeitReason, setForfeitReason] = useState('');
  const [forfeitBusySide, setForfeitBusySide] = useState<ForfeitSide | null>(null);

  // v9 Inline Edit Score for completed Top Cut match
  const [editOpen, setEditOpen] = useState(false);
  const [editScoreP1, setEditScoreP1] = useState(0);
  const [editScoreP2, setEditScoreP2] = useState(0);
  const [editReason, setEditReason] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [editCascade, setEditCascade] = useState<CascadeResetDetails | null>(null);

  useEffect(() => {
    setDropAbsentPlayer(true);
    setForfeitReason('');
    setForfeitBusySide(null);
    setEditOpen(false);
    setEditReason('');
    setEditCascade(null);
    setDispatchError(null);
  }, [match?.matchId]);

  useEffect(() => {
    if (!match) {
      setWakeLockActive(false);
      return;
    }
    let active = true;
    let releaseFn: (() => void) | null = null;
    void requestScreenWakeLock().then((release) => {
      if (!active) {
        release?.();
        return;
      }
      releaseFn = release;
      setWakeLockActive(Boolean(release));
    });
    return () => {
      active = false;
      releaseFn?.();
      setWakeLockActive(false);
    };
  }, [match?.matchId]);

  const p1Id = match?.p1Id ?? '';
  const p2Id = match?.p2Id ?? '';
  const p1Name = playerNames.get(p1Id) ?? p1Id;
  const p2Name = playerNames.get(p2Id) ?? p2Id;

  const p1Reg = deckRegistrations[p1Id];
  const p2Reg = deckRegistrations[p2Id];

  const p1Snap = p1Reg?.phase2Snapshot ?? p1Reg?.phase1Snapshot ?? null;
  const p2Snap = p2Reg?.phase2Snapshot ?? p2Reg?.phase1Snapshot ?? null;

  const effectiveVersion = Math.max(
    projection?.version ?? 0,
    (serverMatchLedger?.syncVersion ?? 0) + pendingCommands.length,
  );

  const scoreP1 = projection ? projection.scoreP1 : (serverMatchLedger?.p1Score ?? 0);
  const scoreP2 = projection ? projection.scoreP2 : (serverMatchLedger?.p2Score ?? 0);
  const boutsRecorded = projection
    ? projection.boutsRecorded
    : (serverMatchLedger?.activeBouts.length ?? 0);

  const ledgerConfigTarget = (
    serverMatchLedger as
      | (EnrichedMatchState & { config?: { targetPoints?: number } })
      | undefined
  )?.config?.targetPoints;
  const matchTarget = (
    match as (BracketMatchNode & { targetPoints?: number }) | null
  )?.targetPoints;
  const targetScore =
    ledgerConfigTarget ??
    serverMatchLedger?.targetScore ??
    matchTarget ??
    targetPoints ??
    4;

  const isConfirmed =
    Boolean(projection?.confirmed) ||
    match?.status === 'COMPLETED' ||
    serverMatchLedger?.confirmed === true;

  const nodeForfeit = extractForfeitMeta(match);
  const ledgerForfeit = extractForfeitMeta(serverMatchLedger);
  const isForfeit = Boolean(nodeForfeit.isForfeit || ledgerForfeit.isForfeit);
  const forfeitReasonText = nodeForfeit.forfeitReason ?? ledgerForfeit.forfeitReason ?? null;

  const canConfirm =
    !isConfirmed &&
    (scoreP1 >= targetScore || scoreP2 >= targetScore) &&
    scoreP1 !== scoreP2;

  const lastCommandId = useMemo(() => {
    const allIds: string[] = [];
    for (const ev of committedEvents) {
      if (ev.payload.type === 'RECORD_BOUT' || ev.payload.type === 'PENALTY') {
        allIds.push(ev.commandId);
      }
    }
    for (const cmd of pendingCommands) {
      if (cmd.status === 'PENDING' && (cmd.payload.type === 'RECORD_BOUT' || cmd.payload.type === 'PENALTY')) {
        allIds.push(cmd.commandId);
      }
    }
    return allIds[allIds.length - 1] ?? null;
  }, [committedEvents, pendingCommands]);

  if (!match) return null;

  const fire = async (payload: MatchCommandPayload) => {
    setBusy(true);
    setDispatchError(null);
    try {
      if (payload.type === 'RECORD_BOUT') {
        triggerScoreHaptic(payload.finishType);
      } else if (payload.type === 'CONFIRM_MATCH') {
        triggerSuccessHaptic();
      }
      await onDispatchCommand(match.matchId, payload);
      if (payload.type === 'RECORD_BOUT') {
        setP1Slot((s) => ((s + 1) % 3) as DeckSlotIndex);
        setP2Slot((s) => ((s + 1) % 3) as DeckSlotIndex);
      }
    } catch (err) {
      setDispatchError(err instanceof Error ? err.message : '記分同步失敗，請確認裁判權限');
    } finally {
      setBusy(false);
    }
  };

  const handleForfeitAction = async (absentSide: ForfeitSide) => {
    if (!onForfeitMatch) return;
    setForfeitBusySide(absentSide);
    setDispatchError(null);
    try {
      await onForfeitMatch(match.matchId, {
        absentSide,
        dropAbsentPlayer,
        reason: forfeitReason.trim() || undefined,
      });
      setForfeitReason('');
    } catch (err) {
      setDispatchError(err instanceof Error ? err.message : t('ops.forfeitErr'));
    } finally {
      setForfeitBusySide(null);
    }
  };

  const handleOpenEditScore = () => {
    setEditScoreP1(scoreP1);
    setEditScoreP2(scoreP2);
    setEditReason('');
    setEditCascade(null);
    setDispatchError(null);
    setEditOpen(true);
  };

  const handleSaveEditedScore = async (confirmCascadeReset: boolean) => {
    if (!onEditMatchScore) return;
    if (editScoreP1 === editScoreP2) {
      setDispatchError(t('ops.editScoreTieErr'));
      return;
    }
    setEditBusy(true);
    setDispatchError(null);
    try {
      const winnerId = editScoreP1 > editScoreP2 ? p1Id : p2Id;
      await onEditMatchScore(match.matchId, {
        winnerId,
        p1Score: editScoreP1,
        p2Score: editScoreP2,
        reason: editReason.trim() || undefined,
        confirmCascadeReset: confirmCascadeReset || undefined,
      });
      setEditOpen(false);
      setEditCascade(null);
    } catch (err) {
      const cascade = extractCascadeResetDetails(err);
      if (cascade && !confirmCascadeReset) {
        setEditCascade(cascade);
        return;
      }
      setDispatchError(err instanceof Error ? err.message : t('ops.editScoreErr'));
    } finally {
      setEditBusy(false);
    }
  };

  const renderDeckStrip = (
    label: string,
    snap: typeof p1Snap,
    reg: VisibleDeckRegistration | undefined,
    selectedSlot: DeckSlotIndex,
    onSelect: (slot: DeckSlotIndex) => void,
  ) => {
    const redacted = reg?.phase2Redacted && reg?.phase1Redacted;
    return (
      <div className="rounded-lg border border-white/8 bg-[#090C10] p-2">
        <div className="mb-1.5 flex items-center justify-between text-[10px]">
          <span className="truncate font-semibold text-[#A6B4C8]">{label}</span>
          <span className="font-mono-num text-[#6E7E94]">3on3 SLOT</span>
        </div>
        {redacted || !snap ? (
          <div className="flex items-center gap-1.5 rounded border border-white/6 bg-white/[0.03] px-2 py-2 text-[11px] text-[#8B97A8]">
            <Lock size={14} className="text-[#FFB020]" />
            <span>{zh('封閉牌表（依當前角色權限隱藏）', 'Closed Decklist (Hidden for role)')}</span>
          </div>
        ) : (
          <div className="space-y-1">
            {([0, 1, 2] as DeckSlotIndex[]).map((idx) => {
              const combo = snap.slots[idx];
              const bladePart = combo?.partIds
                .map((id) => PART_BY_ID.get(id))
                .find(
                  (p) =>
                    p &&
                    (p.providesSlots.includes('BLADE_BODY') ||
                      p.category === 'CX_MAIN_BLADE' ||
                      p.category === 'CX_METAL_BLADE'),
                );
              const typeInfo = bladePart ? BEY_TYPE_LABELS[bladePart.beyType] : null;
              const lineInfo = bladePart ? LINE_LABELS[bladePart.line] : null;
              const active = selectedSlot === idx;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onSelect(idx)}
                  className={`flex w-full items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left transition ${
                    active
                      ? 'border-[#00D4FF]/65 bg-[#00D4FF]/14 text-white'
                      : 'border-white/6 bg-[#11161F]/70 text-[#A6B4C8] hover:border-white/20'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="font-mono-num text-[10px] font-bold text-[#00D4FF]">
                      #{idx + 1}
                    </span>
                    {typeInfo && (
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{ backgroundColor: typeInfo.color }}
                      />
                    )}
                    <span className="truncate text-[11px]">
                      {combo ? formatComboDisplay(combo.partIds, locale) : zh('未配置', 'Empty')}
                    </span>
                  </div>
                  {lineInfo && (
                    <span
                      className={`shrink-0 rounded border px-1 py-0.5 font-mono-num text-[9px] font-bold ${lineInfo.badgeClass}`}
                    >
                      {lineInfo.short}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-end bg-black/70 backdrop-blur-sm">
      <div className="bezel-card-elevated safe-pb flex max-h-[calc(100dvh-var(--safe-top)-0.5rem)] w-full flex-col rounded-t-3xl sm:h-full sm:max-h-none sm:max-w-xl sm:rounded-none sm:rounded-l-3xl border-l border-white/12">
        {/* Header */}
        <div className="safe-drawer-header flex items-center justify-between gap-2 border-b border-white/10 px-4 pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded bg-[#00D4FF]/15 px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-[#00D4FF]">
                {match.matchId}
              </span>
              <span className="text-sm font-bold text-[#F4F7FA]">{zh(match.roundLabel)}</span>
              {stadium && (
                <span className="rounded border border-[#FFB020]/40 bg-[#FFB020]/12 px-1.5 py-0.5 font-mono-num text-[10px] text-[#FFB020]">
                  {zh(stadium.name)}
                </span>
              )}
              {isForfeit && <WoBadge title={forfeitReasonText ?? undefined} />}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] font-mono-num text-[#8B97A8]">
              <span>VER v{effectiveVersion}</span>
              <span>·</span>
              <span>BOUTS {boutsRecorded}</span>
              <span>·</span>
              <span className="text-[#00D4FF]">TARGET {targetScore} PTS</span>
              {wakeLockActive && (
                <span className="inline-flex items-center gap-1 rounded bg-[#10B981]/15 px-1.5 py-0.5 text-[#10B981]">
                  <Sun size={11} weight="fill" /> {zh('螢幕常亮', 'Wake Lock')}
                </span>
              )}
              {offlineSimulated && (
                <span className="inline-flex items-center gap-1 text-[#FFB020]">
                  <CloudSlash size={13} /> {zh('飛行模式離線佇列中', 'Offline Queue Active')}
                </span>
              )}
              {pendingCommands.length > 0 && (
                <span className="rounded bg-[#FFB020]/20 px-1.5 py-0.5 text-[#FFB020]">
                  {zh(`待同步 ${pendingCommands.length} 筆 (0ms 樂觀更新)`, `${pendingCommands.length} Pending Sync`)}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/10 p-1.5 text-[#8B97A8] hover:text-white"
            aria-label={zh('關閉記分抽屜', 'Close Scorer')}
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {dispatchError && (
            <div className="flex items-center gap-2 rounded-lg border border-[#FF3B5C]/50 bg-[#FF3B5C]/12 px-3 py-2 text-xs text-[#FF8CA0]">
              <Warning size={16} className="shrink-0 text-[#FF3B5C]" />
              <span>{zh(dispatchError)}</span>
            </div>
          )}

          {projection?.hasUnresolvedConflict && (
            <div className="flex items-center gap-2 rounded-lg border border-[#FF3B5C]/50 bg-[#FF3B5C]/12 px-3 py-2 text-xs text-[#FF3B5C]">
              <Warning size={16} className="shrink-0" />
              <span>{zh('偵測到多裁判版本衝突，已轉交主審 (Head Judge) 仲裁佇列。', 'Multi-judge conflict detected — escalated to Head Judge.')}</span>
            </div>
          )}

          {/* Giant Scoreboard */}
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/10 bg-[#090C10] p-3 text-center">
              <div className="truncate text-xs font-bold text-[#F4F7FA]">{p1Name}</div>
              <div className="mt-1 flex justify-center">
                <ShieldBadge state={match.p1ShieldState} compact />
              </div>
              <div className="mt-2 font-mono-num text-4xl font-black text-[#00D4FF]">
                {scoreP1}
              </div>
              <div className="text-[10px] font-mono-num text-[#6E7E94]">
                TARGET {targetScore} PTS
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#090C10] p-3 text-center">
              <div className="truncate text-xs font-bold text-[#F4F7FA]">{p2Name}</div>
              <div className="mt-1 flex justify-center">
                <ShieldBadge state={match.p2ShieldState} compact />
              </div>
              <div className="mt-2 font-mono-num text-4xl font-black text-[#FFB020]">
                {scoreP2}
              </div>
              <div className="text-[10px] font-mono-num text-[#6E7E94]">
                TARGET {targetScore} PTS
              </div>
            </div>
          </div>

          {/* 3on3 Locked Deck Side-by-Side Picker */}
          <div className="grid grid-cols-2 gap-2.5">
            {renderDeckStrip(p1Name, p1Snap, p1Reg, p1Slot, setP1Slot)}
            {renderDeckStrip(p2Name, p2Snap, p2Reg, p2Slot, setP2Slot)}
          </div>

          {/* 1-Tap Giant Finish Buttons (P1 & P2 side-by-side) */}
          {!isConfirmed ? (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                {(['P1', 'P2'] as MatchSide[]).map((side) => (
                  <div key={side} className="space-y-2">
                    <div className="text-center text-[11px] font-bold text-[#A6B4C8]">
                      {side === 'P1' ? `${p1Name} ${zh('得分', 'Scores')}` : `${p2Name} ${zh('得分', 'Scores')}`}
                    </div>
                    {FINISH_BUTTONS.map((btn) => (
                      <button
                        key={`${side}-${btn.type}`}
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void fire({
                            type: 'RECORD_BOUT',
                            boutIndex: boutsRecorded + 1,
                            winnerSide: side,
                            finishType: btn.type,
                            p1Slot,
                            p2Slot,
                            p1DeckSnapshotId: p1Snap?.snapshotId,
                            p2DeckSnapshotId: p2Snap?.snapshotId,
                          })
                        }
                        className={`flex w-full items-center justify-between rounded-xl border px-3 py-3 text-sm font-bold active:scale-[0.98] transition disabled:opacity-50 ${btn.classes}`}
                      >
                        <span>{btn.label}</span>
                        <span className="font-mono-num text-xs opacity-80">+{btn.pts}</span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>

              {/* Tactical Judge Actions */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void fire({
                      type: 'RELAUNCH',
                      reason: zh('同時停轉 / 無效發射重射', 'Simultaneous spin-stop / invalid launch'),
                    })
                  }
                  className="flex items-center justify-center gap-1 rounded-lg border border-white/12 bg-[#090C10] px-2.5 py-2 text-xs text-[#A6B4C8] hover:border-white/30 hover:text-white"
                >
                  <ArrowCounterClockwise size={14} />
                  <span>{zh('重射', 'Relaunch')}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void fire({
                      type: 'PENALTY',
                      targetSide: 'P1',
                      pointsAwardedToOpponent: 1,
                      reason: zh('P1 發射違規 / 偷步', 'P1 launch penalty'),
                    })
                  }
                  className="flex items-center justify-center gap-1 rounded-xl border border-[#FF3B5C]/30 bg-[#FF3B5C]/8 px-2.5 py-2 text-xs text-[#FF3B5C] hover:bg-[#FF3B5C]/15"
                >
                  <ShieldWarning size={14} />
                  <span>{zh('P1 犯規', 'P1 Penalty')}</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void fire({
                      type: 'PENALTY',
                      targetSide: 'P2',
                      pointsAwardedToOpponent: 1,
                      reason: zh('P2 發射違規 / 偷步', 'P2 launch penalty'),
                    })
                  }
                  className="flex items-center justify-center gap-1 rounded-xl border border-[#FF3B5C]/30 bg-[#FF3B5C]/8 px-2.5 py-2 text-xs text-[#FF3B5C] hover:bg-[#FF3B5C]/15"
                >
                  <ShieldWarning size={14} />
                  <span>{zh('P2 犯規', 'P2 Penalty')}</span>
                </button>
                <button
                  type="button"
                  disabled={busy || !lastCommandId}
                  onClick={() =>
                    lastCommandId &&
                    void fire({
                      type: 'UNDO_LAST',
                      targetCommandId: lastCommandId,
                    })
                  }
                  className="flex items-center justify-center gap-1 rounded-xl border border-white/12 bg-[#05070B] px-2.5 py-2 text-xs text-[#A6B4C8] hover:border-white/30 hover:text-white disabled:opacity-40"
                >
                  <ArrowUUpLeft size={14} />
                  <span>{zh('撤回', 'Undo')}</span>
                </button>
              </div>

              {/* Confirm Match CTA */}
              <button
                type="button"
                disabled={busy || !canConfirm}
                onClick={() =>
                  void fire({
                    type: 'CONFIRM_MATCH',
                    winnerSide: scoreP1 > scoreP2 ? 'P1' : 'P2',
                    finalScoreP1: scoreP1,
                    finalScoreP2: scoreP2,
                  })
                }
                className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition ${
                  canConfirm
                    ? 'bg-[#10B981] text-[#090C10] hover:bg-[#34D399]'
                    : 'border border-white/10 bg-white/5 text-[#6E7E94] cursor-not-allowed'
                }`}
              >
                <CheckCircle size={17} weight="bold" />
                <span>
                  {canConfirm
                    ? zh(
                        `確認賽果並推進淘汰樹（勝者：${scoreP1 > scoreP2 ? p1Name : p2Name}）`,
                        `Confirm Match & Advance (${scoreP1 > scoreP2 ? p1Name : p2Name})`,
                      )
                    : zh(
                        `達 ${targetScore} 分後解鎖「確認賽果」`,
                        `Reach ${targetScore} pts to confirm match`,
                      )}
                </span>
              </button>

              {/* v9 1-Tap Walkover / Forfeit (W.O.) Section */}
              {onForfeitMatch && (
                <div className="rounded-2xl border border-[#FF3B5C]/30 bg-[#140B10] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#FF8CA0]">
                      <Prohibit size={14} weight="bold" />
                      <span>{t('ops.forfeitSectionTitle')}</span>
                    </span>
                    <span className="font-mono-num text-[10px] text-[#8B97A8]">FIDE W.O.</span>
                  </div>

                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                    <button
                      type="button"
                      disabled={busy || forfeitBusySide !== null}
                      onClick={() => void handleForfeitAction('P1')}
                      className="rounded-xl border border-[#FFB020]/45 bg-[#FFB020]/12 px-2.5 py-2 text-[11px] font-bold text-[#FFB020] transition hover:bg-[#FFB020]/22 disabled:opacity-45"
                    >
                      {forfeitBusySide === 'P1' ? '...' : t('ops.forfeitP1AbsentShort')}
                    </button>
                    <button
                      type="button"
                      disabled={busy || forfeitBusySide !== null}
                      onClick={() => void handleForfeitAction('P2')}
                      className="rounded-xl border border-[#00D4FF]/45 bg-[#00D4FF]/12 px-2.5 py-2 text-[11px] font-bold text-[#00D4FF] transition hover:bg-[#00D4FF]/22 disabled:opacity-45"
                    >
                      {forfeitBusySide === 'P2' ? '...' : t('ops.forfeitP2AbsentShort')}
                    </button>
                    <button
                      type="button"
                      disabled={busy || forfeitBusySide !== null}
                      onClick={() => void handleForfeitAction('BOTH')}
                      className="rounded-xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-2.5 py-2 text-[11px] font-bold text-[#FF8CA0] transition hover:bg-[#FF3B5C]/22 disabled:opacity-45"
                    >
                      {forfeitBusySide === 'BOTH' ? '...' : t('ops.forfeitBoth')}
                    </button>
                  </div>

                  <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#CBD5E1]">
                    <input
                      type="checkbox"
                      checked={dropAbsentPlayer}
                      onChange={(e) => setDropAbsentPlayer(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#FF3B5C]"
                    />
                    <span>{t('ops.forfeitDropCheckbox')}</span>
                  </label>

                  <input
                    value={forfeitReason}
                    onChange={(e) => setForfeitReason(e.target.value)}
                    placeholder={t('ops.forfeitReasonPlaceholder')}
                    className="w-full rounded-lg border border-white/12 bg-[#05070B] px-2.5 py-1.5 text-[11px] text-white placeholder:text-[#6E7E94] focus:border-[#FF3B5C] focus:outline-none"
                  />
                </div>
              )}
            </>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 px-4 py-3 text-center text-xs font-semibold text-[#10B981] space-y-2">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span>
                    {zh('本場比賽已鎖定結算 · 勝者：', 'Match finalized · Winner: ')}
                    {match.winnerId ? (playerNames.get(match.winnerId) ?? match.winnerId) : zh('無', 'None')}
                  </span>
                  {isForfeit && <WoBadge title={forfeitReasonText ?? undefined} />}
                </div>
                {forfeitReasonText && (
                  <div className="text-[11px] font-normal text-[#A6B4C8]">{forfeitReasonText}</div>
                )}
                {canDirectEditScore && onEditMatchScore && !editOpen && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={handleOpenEditScore}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#00D4FF]/50 bg-[#05070B] px-3.5 py-1.5 text-xs font-bold text-[#00D4FF] transition hover:bg-[#00D4FF]/15"
                    >
                      <PencilSimple size={13} weight="bold" />
                      <span>{t('ops.editScoreBtn')}</span>
                    </button>
                  </div>
                )}
              </div>

              {editOpen && onEditMatchScore && (
                <div className="rounded-2xl border border-[#00D4FF]/40 bg-[#090F18] p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 font-extrabold text-[#00D4FF]">
                      <PencilSimple size={14} weight="bold" />
                      <span>{t('ops.editScoreTitle')}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditOpen(false);
                        setEditCascade(null);
                      }}
                      className="text-[11px] text-[#8B97A8] hover:text-white"
                    >
                      {t('common.cancel')}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="block truncate text-[11px] font-semibold text-[#F4F7FA]">
                        {p1Name}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={editScoreP1}
                        onChange={(e) => {
                          setEditCascade(null);
                          setEditScoreP1(Math.max(0, Math.min(20, Number(e.target.value) || 0)));
                        }}
                        className="font-mono-num w-full rounded-lg border border-white/14 bg-[#05070B] px-2.5 py-1.5 text-center text-base font-extrabold text-[#00D4FF]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block truncate text-[11px] font-semibold text-[#F4F7FA]">
                        {p2Name}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={editScoreP2}
                        onChange={(e) => {
                          setEditCascade(null);
                          setEditScoreP2(Math.max(0, Math.min(20, Number(e.target.value) || 0)));
                        }}
                        className="font-mono-num w-full rounded-lg border border-white/14 bg-[#05070B] px-2.5 py-1.5 text-center text-base font-extrabold text-[#FFB020]"
                      />
                    </div>
                  </div>

                  <input
                    value={editReason}
                    onChange={(e) => setEditReason(e.target.value)}
                    placeholder={t('ops.editScoreReasonPlaceholder')}
                    className="w-full rounded-lg border border-white/12 bg-[#05070B] px-2.5 py-1.5 text-[11px] text-white placeholder:text-[#6E7E94] focus:border-[#00D4FF] focus:outline-none"
                  />

                  {editCascade && (
                    <div className="rounded-xl border border-[#FFB020]/55 bg-[#FFB020]/12 p-3 space-y-1.5">
                      <div className="flex items-center gap-1.5 font-extrabold text-[#FFB020]">
                        <Warning size={15} weight="fill" />
                        <span>{t('ops.cascadeTitle')}</span>
                      </div>
                      <p className="text-[11px] text-[#FDE68A]">
                        {t('ops.cascadeDesc', { count: editCascade.affectedCount })}
                      </p>
                      {editCascade.affectedMatchIds.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {editCascade.affectedMatchIds.map((id) => (
                            <span
                              key={id}
                              className="rounded bg-[#05070B] px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#FFB020]"
                            >
                              {id}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      disabled={editBusy}
                      onClick={() => void handleSaveEditedScore(Boolean(editCascade))}
                      className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-extrabold transition disabled:opacity-45 ${
                        editCascade
                          ? 'bg-[#FFB020] text-[#05070B] hover:bg-[#FFC24D]'
                          : 'bg-[#00D4FF] text-[#05070B] hover:bg-[#3CE0FF]'
                      }`}
                    >
                      {editCascade ? (
                        <WarningCircle size={14} weight="fill" />
                      ) : (
                        <CheckCircle size={14} weight="fill" />
                      )}
                      <span>
                        {editBusy
                          ? t('ops.editScoreSaving')
                          : editCascade
                            ? t('ops.cascadeConfirmBtn', { count: editCascade.affectedCount })
                            : t('ops.editScoreSubmit')}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Bout-by-Bout Audit Log */}
          <div className="rounded-xl border border-white/8 bg-[#090C10] p-3">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#F4F7FA]">
              <span>{zh('逐局事件審計帳本 (Event-Sourced Ledger)', 'Event-Sourced Bout Ledger')}</span>
              <span className="font-mono-num text-[10px] text-[#6E7E94]">
                {committedEvents.length + pendingCommands.length} EVENTS
              </span>
            </div>
            <div className="max-h-44 space-y-1.5 overflow-y-auto text-xs">
              {committedEvents.length === 0 &&
              pendingCommands.length === 0 &&
              (!serverMatchLedger || serverMatchLedger.auditLog.length === 0) ? (
                <div className="py-3 text-center text-[11px] text-[#6E7E94]">
                  {zh('尚無記分事件，點擊上方終結按鈕開始計分。', 'No bouts logged yet — tap a finish button above.')}
                </div>
              ) : (
                <>
                  {serverMatchLedger &&
                    committedEvents.length === 0 &&
                    serverMatchLedger.auditLog.map((entry) => (
                      <div
                        key={entry.eventId}
                        className="flex items-center justify-between gap-2 rounded border border-white/6 bg-[#11161F] px-2.5 py-1.5"
                      >
                        <span className="truncate text-[#A6B4C8]">{zh(entry.summary)}</span>
                        <span className="shrink-0 font-mono-num text-[10px] text-[#10B981]">
                          COMMITTED
                        </span>
                      </div>
                    ))}
                  {committedEvents.map((ev) => (
                    <div
                      key={ev.commandId}
                      className="flex items-center justify-between gap-2 rounded border border-white/6 bg-[#11161F] px-2.5 py-1.5"
                    >
                      <span className="truncate text-[#F4F7FA]">
                        {ev.payload.type === 'RECORD_BOUT'
                          ? `Bout #${ev.payload.boutIndex}: ${ev.payload.winnerSide} ${ev.payload.finishType} (Slot #${ev.payload.p1Slot + 1} vs #${ev.payload.p2Slot + 1})`
                          : ev.payload.type}
                      </span>
                      <span className="shrink-0 font-mono-num text-[10px] text-[#10B981]">
                        SYNCED · #{ev.eventSeq}
                      </span>
                    </div>
                  ))}
                  {pendingCommands.map((cmd) => (
                    <div
                      key={cmd.commandId}
                      className="flex items-center justify-between gap-2 rounded border border-[#FFB020]/35 bg-[#FFB020]/10 px-2.5 py-1.5"
                    >
                      <span className="truncate text-[#FFB020]">
                        {cmd.payload.type === 'RECORD_BOUT'
                          ? `Bout #${cmd.payload.boutIndex}: ${cmd.payload.winnerSide} ${cmd.payload.finishType}`
                          : cmd.payload.type}
                      </span>
                      <span className="shrink-0 font-mono-num text-[10px] text-[#FFB020]">
                        PENDING LOCAL
                      </span>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
