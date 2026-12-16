import { useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowsLeftRight,
  CheckCircle,
  ClipboardText,
  DiceFive,
  Lock,
  PencilSimple,
  Prohibit,
  UsersThree,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import type { DeckSnapshot } from '@beyblade-x/domain';
import type {
  PlayerOperationalStatus,
  TournamentPlayer,
  TournamentStatus,
  TournamentWaitlistEntry,
  VisibleDeckRegistration,
} from '../../lib/types.ts';
import {
  BEY_TYPE_LABELS,
  LINE_LABELS,
  PART_BY_ID,
  formatComboDisplay,
} from '../../lib/partsHelpers.ts';

interface PlayersDecksTabProps {
  tournamentStatus: TournamentStatus;
  players: TournamentPlayer[];
  waitlist: TournamentWaitlistEntry[];
  deckRegistrations: Record<string, VisibleDeckRegistration>;
  deckVisibility: string;
  onEditDeckForPlayer: (playerId: string) => void;
  onToggleCheckIn: (playerId: string) => Promise<void>;
  onBulkPasteRoster: (rawText: string, autoCheckIn: boolean) => Promise<{
    addedCount: number;
    waitlistedCount: number;
    skippedDuplicatesCount: number;
  }>;
  onDrawWaitlist: (count: number) => Promise<{ drawnNames: string[]; remaining: number }>;
  onDropOrRestorePlayer: (
    playerId: string,
    opts: { undo?: boolean; reason?: string },
  ) => Promise<void>;
  onOpenProfile?: (handle: string) => void;
}

function getOperationalStatusBadge(player: TournamentPlayer): {
  label: string;
  cls: string;
} {
  const status: PlayerOperationalStatus =
    player.playerStatus ??
    (player.droppedAfterRound !== null
      ? 'DROPPED'
      : player.activeTableNumber
        ? 'PLAYING_TABLE'
        : player.checkedIn
          ? 'CHECKED_IN'
          : 'REGISTERED');

  switch (status) {
    case 'PLAYING_TABLE':
      return {
        label: `第 ${player.activeTableNumber ?? '?'} 桌對戰中`,
        cls: 'border-[#FFB020]/50 bg-[#FFB020]/16 text-[#FFB020]',
      };
    case 'WAITING_PAIRING':
      return {
        label: '等待對陣',
        cls: 'border-[#00D4FF]/45 bg-[#00D4FF]/14 text-[#00D4FF]',
      };
    case 'CHECKED_IN':
      return {
        label: '已簽到',
        cls: 'border-[#10B981]/45 bg-[#10B981]/14 text-[#10B981]',
      };
    case 'DROPPED':
      return {
        label: '已退賽',
        cls: 'border-[#FF3B5C]/50 bg-[#FF3B5C]/14 text-[#FF8CA0]',
      };
    default:
      return {
        label: '已報名',
        cls: 'border-white/15 bg-white/8 text-[#CBD5E1]',
      };
  }
}

function renderPureTextSnapshotSlots(snap: DeckSnapshot | null, redacted?: boolean) {
  if (redacted) {
    return (
      <div className="flex items-center gap-1.5 rounded-xl border border-white/8 bg-[#05070B] px-3 py-2 text-xs text-[#8B97A8]">
        <Lock size={14} className="text-[#FFB020]" />
        <span>預賽封閉牌表（僅本人及裁判可見）</span>
      </div>
    );
  }
  if (!snap) {
    return (
      <div className="rounded-xl border border-white/6 bg-[#05070B]/60 px-3 py-2 text-xs text-[#6E7E94]">
        尚未填寫 3on3 配置
      </div>
    );
  }
  return (
    <div className="space-y-1.5">
      {snap.slots.map((slot, idx) => {
        const leadPart = slot.partIds
          .map((id) => PART_BY_ID.get(id))
          .find(
            (p) =>
              p &&
              (p.providesSlots.includes('BLADE_BODY') ||
                p.category === 'CX_MAIN_BLADE' ||
                p.category === 'CX_METAL_BLADE'),
          );
        const typeInfo = leadPart ? BEY_TYPE_LABELS[leadPart.beyType] : null;
        const lineInfo = leadPart ? LINE_LABELS[leadPart.line] : null;
        return (
          <div
            key={idx}
            className="flex items-center justify-between gap-2 rounded-xl border border-white/6 bg-[#05070B] px-2.5 py-1.5 text-xs"
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="font-mono-num text-[10px] font-bold text-[#00D4FF]">#{idx + 1}</span>
              {typeInfo && (
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: typeInfo.color }}
                />
              )}
              <span className="truncate text-[#F4F7FA]">{formatComboDisplay(slot.partIds)}</span>
            </div>
            {lineInfo && (
              <span
                className={`shrink-0 rounded border px-1.5 py-0.5 font-mono-num text-[9px] font-bold ${lineInfo.badgeClass}`}
              >
                {lineInfo.short}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function PlayersDecksTab({
  tournamentStatus,
  players,
  waitlist,
  deckRegistrations,
  deckVisibility,
  onEditDeckForPlayer,
  onToggleCheckIn,
  onBulkPasteRoster,
  onDrawWaitlist,
  onDropOrRestorePlayer,
  onOpenProfile,
}: PlayersDecksTabProps) {
  const [busyPlayerId, setBusyPlayerId] = useState<string | null>(null);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkRawText, setBulkRawText] = useState('');
  const [bulkAutoCheckIn, setBulkAutoCheckIn] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);

  const [drawCount, setDrawCount] = useState(1);
  const [drawBusy, setDrawBusy] = useState(false);

  const [dropTarget, setDropTarget] = useState<TournamentPlayer | null>(null);
  const [dropReason, setDropReason] = useState('');
  const [dropBusy, setDropBusy] = useState(false);

  const [actionBanner, setActionBanner] = useState<string | null>(null);

  const isRosterEditable =
    tournamentStatus === 'REGISTRATION_OPEN' || tournamentStatus === 'CHECK_IN';

  const statusCounts = useMemo(() => {
    let checkedIn = 0;
    let dropped = 0;
    for (const p of players) {
      if (p.droppedAfterRound !== null || p.playerStatus === 'DROPPED') dropped += 1;
      else if (p.checkedIn) checkedIn += 1;
    }
    return { checkedIn, dropped };
  }, [players]);

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkRawText.trim()) {
      setBulkError('請貼上接龍名單文字（每行一位選手）。');
      return;
    }
    setBulkBusy(true);
    setBulkError(null);
    try {
      const res = await onBulkPasteRoster(bulkRawText, bulkAutoCheckIn);
      setActionBanner(
        `批量匯入完成：新增正選 ${res.addedCount} 人、候補 ${res.waitlistedCount} 人、略過重複 ${res.skippedDuplicatesCount} 人。`,
      );
      setBulkRawText('');
      setShowBulkModal(false);
    } catch (err) {
      setBulkError(err instanceof Error ? err.message : '批量貼上匯入失敗');
    } finally {
      setBulkBusy(false);
    }
  };

  const handleWaitlistDraw = async () => {
    if (waitlist.length === 0) return;
    setDrawBusy(true);
    try {
      const res = await onDrawWaitlist(Math.max(1, Math.min(drawCount, waitlist.length)));
      setActionBanner(
        res.drawnNames.length > 0
          ? `候補抽籤完成！已補錄正選：${res.drawnNames.join('、')}（剩餘候補 ${res.remaining} 人）`
          : '目前無候補名單可抽選。',
      );
    } catch (err) {
      setActionBanner(err instanceof Error ? err.message : '候補抽選失敗');
    } finally {
      setDrawBusy(false);
    }
  };

  const handleConfirmDrop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dropTarget) return;
    setDropBusy(true);
    try {
      await onDropOrRestorePlayer(dropTarget.playerId, {
        undo: false,
        reason: dropReason.trim() || undefined,
      });
      setActionBanner(
        `已將 ${dropTarget.name} 標記為退賽（所有歷史對局比分與積分均完整保留）。`,
      );
      setDropTarget(null);
      setDropReason('');
    } catch (err) {
      setActionBanner(err instanceof Error ? err.message : '退賽操作失敗');
    } finally {
      setDropBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Operational Roster Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0B0F17] px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 font-bold text-[#F4F7FA]">
            <UsersThree size={16} className="text-[#00D4FF]" />
            <span>
              正選 {players.length} 人 · 已簽到 {statusCounts.checkedIn} 人
              {statusCounts.dropped > 0 ? ` · 已退賽 ${statusCounts.dropped} 人` : ''}
            </span>
          </span>
          <span className="rounded-full bg-[#00D4FF]/12 px-2.5 py-0.5 font-mono-num text-[11px] font-semibold text-[#00D4FF]">
            {deckVisibility}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!isRosterEditable}
            onClick={() => {
              setBulkError(null);
              setShowBulkModal(true);
            }}
            title={
              isRosterEditable ? '直接貼上微信 / WhatsApp 接龍名單' : '開賽後已鎖定名單匯入'
            }
            className="inline-flex items-center gap-1.5 rounded-full border border-[#00D4FF]/45 bg-[#00D4FF]/14 px-3.5 py-1.5 text-xs font-bold text-[#00D4FF] transition hover:bg-[#00D4FF] hover:text-[#05070B] disabled:opacity-40"
          >
            <ClipboardText size={14} weight="bold" />
            <span>批量貼上接龍名單</span>
          </button>
        </div>
      </div>

      {actionBanner && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#10B981]/40 bg-[#10B981]/12 px-4 py-2.5 text-xs font-semibold text-[#10B981]">
          <span>{actionBanner}</span>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="text-[#10B981]/80 hover:text-white"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Waitlist & Random Draw Card */}
      {waitlist.length > 0 && (
        <div className="rounded-2xl border border-[#FFB020]/45 bg-[#FFB020]/10 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-extrabold text-[#FFB020]">
                候補名單池 ({waitlist.length} 人等待補錄)
              </div>
              <p className="mt-0.5 text-[11px] text-[#FDE68A]">
                使用密碼學隨機抽籤從候補池公正抽出補錄名額，自動建立選手檔案與檢錄票號。
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                max={waitlist.length}
                value={drawCount}
                onChange={(e) =>
                  setDrawCount(Math.max(1, Math.min(waitlist.length, Number(e.target.value) || 1)))
                }
                aria-label="候補抽選人數"
                className="font-mono-num w-16 rounded-full border border-[#FFB020]/50 bg-[#05070B] px-3 py-1.5 text-center text-xs font-bold text-white"
              />
              <button
                type="button"
                disabled={drawBusy || !isRosterEditable}
                onClick={() => void handleWaitlistDraw()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FFB020] px-4 py-1.5 text-xs font-extrabold text-[#05070B] hover:bg-[#FFC24D] disabled:opacity-45"
              >
                <DiceFive size={15} weight="fill" />
                <span>{drawBusy ? '抽籤中...' : '抽選補錄名單'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {waitlist.map((w) => (
              <span
                key={w.waitlistId}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#FFB020]/30 bg-[#05070B]/85 px-3 py-1 text-xs text-[#F4F7FA]"
              >
                <span className="font-mono-num text-[10px] font-bold text-[#FFB020]">
                  #{w.position}
                </span>
                <span>{w.name}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Player Cards Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {players.map((player) => {
          const reg = deckRegistrations[player.playerId];
          const p1 = reg?.phase1Snapshot ?? null;
          const p2 = reg?.phase2Snapshot ?? null;
          const hasDiff =
            Boolean(reg?.phase2Changed) ||
            (Boolean(p1) && Boolean(p2) && p1?.contentHash !== p2?.contentHash);
          const statusBadge = getOperationalStatusBadge(player);
          const isDropped =
            player.droppedAfterRound !== null || player.playerStatus === 'DROPPED';
          const isBusy = busyPlayerId === player.playerId;

          return (
            <div
              key={player.playerId}
              className={`bezel-card rounded-3xl p-4 sm:p-5 ${isDropped ? 'opacity-80' : ''}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-white/8 pb-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-white/8 px-2 py-0.5 font-mono-num text-[10px] text-[#A6B4C8]">
                      #{player.initialSeed}
                    </span>
                    {onOpenProfile && player.handle ? (
                      <button
                        type="button"
                        onClick={() => onOpenProfile(player.handle)}
                        className="text-sm font-bold text-[#F4F7FA] hover:text-[#00D4FF]"
                      >
                        {player.name}
                      </button>
                    ) : (
                      <span className="text-sm font-bold text-[#F4F7FA]">{player.name}</span>
                    )}
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusBadge.cls}`}
                    >
                      {statusBadge.label}
                    </span>
                    {hasDiff && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/50 bg-[#FFB020]/14 px-2 py-0.5 text-[10px] font-bold text-[#FFB020]">
                        <ArrowsLeftRight size={11} />
                        Phase 2 已換裝
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 font-mono-num text-[10px] text-[#6E7E94]">
                    <span>@{player.handle}</span>
                    {player.glickoRating !== undefined && (
                      <span>· Glicko {Math.round(player.glickoRating)}</span>
                    )}
                    {player.dropReason && (
                      <span className="text-[#FF8CA0]">· 退賽備註：{player.dropReason}</span>
                    )}
                  </div>
                </div>

                {/* Inline Operational Action Buttons */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isBusy || isDropped || !isRosterEditable}
                    title={isRosterEditable ? '切換選手現場簽到狀態' : '開賽後已鎖定簽到狀態'}
                    onClick={async () => {
                      setBusyPlayerId(player.playerId);
                      try {
                        await onToggleCheckIn(player.playerId);
                      } catch (err) {
                        setActionBanner(err instanceof Error ? err.message : '更新簽到狀態失敗');
                      } finally {
                        setBusyPlayerId(null);
                      }
                    }}
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                      player.checkedIn
                        ? 'border-[#10B981]/45 bg-[#10B981]/14 text-[#10B981] hover:bg-[#10B981]/25'
                        : 'border-white/14 bg-[#05070B] text-[#CBD5E1] hover:border-[#10B981]/50 hover:text-[#10B981]'
                    }`}
                  >
                    <CheckCircle size={12} weight={player.checkedIn ? 'fill' : 'regular'} />
                    <span>{player.checkedIn ? '已簽到' : '簽到'}</span>
                  </button>

                  {isDropped ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={async () => {
                        setBusyPlayerId(player.playerId);
                        try {
                          await onDropOrRestorePlayer(player.playerId, { undo: true });
                          setActionBanner(`已恢復 ${player.name} 參賽資格！`);
                        } catch (err) {
                          setActionBanner(err instanceof Error ? err.message : '恢復參賽資格失敗');
                        } finally {
                          setBusyPlayerId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/45 bg-[#10B981]/12 px-2.5 py-1 text-[11px] font-bold text-[#10B981] hover:bg-[#10B981]/24"
                    >
                      <ArrowCounterClockwise size={12} weight="bold" />
                      <span>恢復參賽</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setDropTarget(player);
                        setDropReason('');
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[#FF3B5C]/35 bg-[#FF3B5C]/8 px-2.5 py-1 text-[11px] font-bold text-[#FF8CA0] hover:bg-[#FF3B5C]/20"
                    >
                      <Prohibit size={12} weight="bold" />
                      <span>退賽 (Drop)</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onEditDeckForPlayer(player.playerId)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#00D4FF]/45 bg-[#00D4FF]/12 px-3 py-1 text-[11px] font-bold text-[#00D4FF] hover:bg-[#00D4FF] hover:text-[#05070B]"
                  >
                    <PencilSimple size={12} weight="bold" />
                    <span>編輯 / 填寫 3on3 配置</span>
                  </button>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 text-[11px] font-mono-num text-[#8B97A8]">
                    Phase 1 · 預賽配置快照
                  </div>
                  {renderPureTextSnapshotSlots(p1, reg?.phase1Redacted)}
                </div>
                <div>
                  <div className="mb-1.5 text-[11px] font-mono-num text-[#00D4FF]">
                    Phase 2 · 淘汰賽配置 {reg?.phase2ClonedFromPhase1 ? '(自動沿用)' : ''}
                  </div>
                  {p2 || reg?.phase2Redacted ? (
                    renderPureTextSnapshotSlots(p2, reg?.phase2Redacted)
                  ) : (
                    <div className="rounded-xl border border-dashed border-white/8 bg-[#05070B]/40 px-3 py-2 text-xs text-[#6E7E94]">
                      未晉級淘汰賽或尚未解鎖 Phase 2
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Bulk Paste Roster Modal */}
      {showBulkModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={() => setShowBulkModal(false)}
        >
          <div className="bezel-outer w-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleBulkSubmit} className="bezel-inner p-6 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-extrabold text-[#F4F7FA]">
                    批量貼上接龍名單
                  </h3>
                  <p className="mt-0.5 text-xs text-[#8B97A8]">
                    直接貼上微信 / WhatsApp 接龍，自動剔除 1. / 1、/ (1) 序號並過濾重複名字；超出名額上限者自動進入候補池。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="rounded-full border border-white/12 p-1.5 text-[#A6B4C8]"
                >
                  <X size={15} />
                </button>
              </div>

              {bulkError && (
                <div className="rounded-xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-3 py-2 text-xs text-[#FF8CA0]">
                  {bulkError}
                </div>
              )}

              <textarea
                rows={8}
                value={bulkRawText}
                onChange={(e) => setBulkRawText(e.target.value)}
                placeholder={`1. 阿南 Nam\n2、林浩 LamH\n3) 阿健 Ken\n4. 小翼 Wing`}
                className="w-full rounded-2xl border border-white/14 bg-[#05070B] p-3.5 text-xs text-white placeholder:text-[#6E7E94] focus:border-[#00D4FF] focus:outline-none"
              />

              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#CBD5E1]">
                <input
                  type="checkbox"
                  checked={bulkAutoCheckIn}
                  onChange={(e) => setBulkAutoCheckIn(e.target.checked)}
                  className="accent-[#00D4FF]"
                />
                <span>匯入正選選手時同步標記為「已簽到」</span>
              </label>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="rounded-full border border-white/14 px-4 py-2 text-xs text-[#A6B4C8]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={bulkBusy}
                  className="rounded-full bg-[#00D4FF] px-5 py-2 text-xs font-extrabold text-[#05070B] hover:bg-[#3CE0FF] disabled:opacity-50"
                >
                  {bulkBusy ? '匯入中...' : '確認批量匯入'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Drop Player Confirmation Modal */}
      {dropTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={() => setDropTarget(null)}
        >
          <div className="bezel-outer w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleConfirmDrop} className="bezel-inner p-6 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 text-[#FF8CA0]">
                  <WarningCircle size={20} weight="fill" className="text-[#FF3B5C]" />
                  <h3 className="font-display text-lg font-extrabold text-[#F4F7FA]">
                    退賽確認：{dropTarget.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDropTarget(null)}
                  className="rounded-full border border-white/12 p-1.5 text-[#A6B4C8]"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="rounded-2xl border border-[#10B981]/35 bg-[#10B981]/10 px-3.5 py-2.5 text-xs text-[#A7F3D0]">
                退賽保護原則：該選手已完成的<strong>所有歷史對局比分、小分與對手 OMW% 均會完整保留</strong>，不會破壞既有積分榜，僅停止後續配對並可隨時撤銷退賽。
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#F4F7FA]">退賽原因（選填）</label>
                <input
                  value={dropReason}
                  onChange={(e) => setDropReason(e.target.value)}
                  placeholder="例如：個人行程提前離場"
                  className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2 text-xs text-white"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDropTarget(null)}
                  className="rounded-full border border-white/14 px-4 py-2 text-xs text-[#A6B4C8]"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={dropBusy}
                  className="rounded-full bg-[#FF3B5C] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#FF5573] disabled:opacity-50"
                >
                  {dropBusy ? '處理中...' : '確認標記退賽'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
