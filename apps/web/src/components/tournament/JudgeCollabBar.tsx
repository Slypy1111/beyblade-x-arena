import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle,
  Copy,
  Key,
  ShieldCheck,
  Trash,
  UserPlus,
  WarningCircle,
  X,
  XCircle,
} from '@phosphor-icons/react';
import type {
  JudgeAssignedTables,
  JudgeAssignment,
  ScoreCorrectionRequest,
} from '@beyblade-x/domain';

export interface ScoreCorrectionTarget {
  matchId: string;
  tableNumber?: number;
  roundLabel: string;
  p1Id: string;
  p2Id: string;
  p1Name: string;
  p2Name: string;
  currentScoreP1: number;
  currentScoreP2: number;
}

interface JudgeCollabBarProps {
  tournamentId: string;
  stadiumCount: number;
  judges: JudgeAssignment[];
  activeJudgeId: string;
  onSelectActiveJudge: (judgeId: string) => void;
  correctionRequests: ScoreCorrectionRequest[];
  playerNames: ReadonlyMap<string, string>;
  onInviteJudge: (body: {
    displayName: string;
    assignedTables: JudgeAssignedTables;
    isAlsoPlayer?: boolean;
  }) => Promise<{ judge: JudgeAssignment; inviteCode: string; inviteUrl: string }>;
  onJoinJudge: (body: {
    inviteCode: string;
    displayName?: string;
  }) => Promise<{ judge: JudgeAssignment }>;
  onUpdateJudgeTables: (judgeId: string, assignedTables: JudgeAssignedTables) => Promise<void>;
  onRemoveJudge: (judgeId: string) => Promise<void>;
  onReviewCorrection: (
    requestId: string,
    action: 'APPROVE' | 'REJECT',
    reviewNote?: string,
  ) => Promise<void>;
}

export function formatJudgeTablesLabel(assignedTables: JudgeAssignedTables): string {
  if (assignedTables === 'ALL') return '全部桌位';
  if (assignedTables.length === 0) return '未指派桌位';
  return `桌位 ${assignedTables.map((t) => `#${t}`).join('、')}`;
}

export function JudgeCollabBar({
  stadiumCount,
  judges,
  activeJudgeId,
  onSelectActiveJudge,
  correctionRequests,
  playerNames,
  onInviteJudge,
  onJoinJudge,
  onUpdateJudgeTables,
  onRemoveJudge,
  onReviewCorrection,
}: JudgeCollabBarProps) {
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);

  // Invite form state
  const [inviteName, setInviteName] = useState('');
  const [assignAll, setAssignAll] = useState(false);
  const [selectedTables, setSelectedTables] = useState<number[]>([1, 2]);
  const [isAlsoPlayer, setIsAlsoPlayer] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [createdInvite, setCreatedInvite] = useState<{
    code: string;
    url: string;
    name: string;
  } | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Join form state
  const [joinCode, setJoinCode] = useState('');
  const [joinDisplayName, setJoinDisplayName] = useState('');
  const [joinBusy, setJoinBusy] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  // Correction review busy state
  const [reviewBusyId, setReviewBusyId] = useState<string | null>(null);

  const tableOptions = Array.from({ length: Math.max(stadiumCount, 4) }, (_, i) => i + 1);
  const effectiveJudges: JudgeAssignment[] =
    judges.length > 0
      ? judges
      : [
          {
            judgeId: 'judge-head',
            displayName: '主裁判',
            role: 'HEAD_JUDGE',
            assignedTables: 'ALL',
            joinedAt: new Date().toISOString(),
          },
        ];

  const activeJudge =
    effectiveJudges.find((j) => j.judgeId === activeJudgeId) ?? effectiveJudges[0]!;
  const isHeadJudge = activeJudge.role === 'HEAD_JUDGE';

  const pendingCorrections = correctionRequests.filter((c) => c.status === 'PENDING');

  const toggleTableSelection = (tableNum: number) => {
    setSelectedTables((prev) =>
      prev.includes(tableNum)
        ? prev.filter((t) => t !== tableNum)
        : [...prev, tableNum].sort((a, b) => a - b),
    );
  };

  const handleSubmitInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName.trim()) {
      setInviteError('請輸入協助裁判名稱。');
      return;
    }
    if (!assignAll && selectedTables.length === 0) {
      setInviteError('請至少指派一個授權桌位，或選擇全部桌位。');
      return;
    }
    setInviteBusy(true);
    setInviteError(null);
    try {
      const res = await onInviteJudge({
        displayName: inviteName.trim(),
        assignedTables: assignAll ? 'ALL' : selectedTables,
        isAlsoPlayer,
      });
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      setCreatedInvite({
        code: res.inviteCode,
        url: `${origin}${res.inviteUrl}`,
        name: res.judge.displayName,
      });
      setInviteName('');
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : '邀請協助裁判失敗');
    } finally {
      setInviteBusy(false);
    }
  };

  const handleSubmitJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) {
      setJoinError('請輸入邀請碼（如 JDG-XXXX）。');
      return;
    }
    setJoinBusy(true);
    setJoinError(null);
    try {
      const res = await onJoinJudge({
        inviteCode: joinCode.trim().toUpperCase(),
        displayName: joinDisplayName.trim() || undefined,
      });
      onSelectActiveJudge(res.judge.judgeId);
      setShowJoinModal(false);
      setJoinCode('');
      setJoinDisplayName('');
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : '邀請碼無效或已失效');
    } finally {
      setJoinBusy(false);
    }
  };

  const copyInviteText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2200);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-3">
      {/* Active Judge Role Selector & Collaboration Bar */}
      <div className="rounded-2xl border border-[#00D4FF]/30 bg-[#080D16] px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#00D4FF]">
              <ShieldCheck size={16} weight="fill" />
              <span>裁判協同工作台</span>
            </span>

            <select
              value={activeJudge.judgeId}
              onChange={(e) => onSelectActiveJudge(e.target.value)}
              aria-label="切換當前操作裁判身份"
              className="rounded-full border border-[#00D4FF]/45 bg-[#05070B] px-3.5 py-1.5 text-xs font-bold text-[#F4F7FA] focus:border-[#00D4FF] focus:outline-none"
            >
              {effectiveJudges.map((j) => (
                <option key={j.judgeId} value={j.judgeId}>
                  {j.role === 'HEAD_JUDGE'
                    ? `主裁判 · ${j.displayName} (全部桌位)`
                    : `協助裁判 · ${j.displayName} (授權${formatJudgeTablesLabel(j.assignedTables)})`}
                </option>
              ))}
            </select>

            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                isHeadJudge
                  ? 'border-[#10B981]/40 bg-[#10B981]/14 text-[#10B981]'
                  : 'border-[#FFB020]/45 bg-[#FFB020]/14 text-[#FFB020]'
              }`}
            >
              {isHeadJudge
                ? '全部桌位記分 + 審批權限'
                : `授權範圍：${formatJudgeTablesLabel(activeJudge.assignedTables)}`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCreatedInvite(null);
                setInviteError(null);
                setShowInviteModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#00D4FF]/45 bg-[#00D4FF]/14 px-3.5 py-1.5 text-xs font-bold text-[#00D4FF] transition hover:bg-[#00D4FF] hover:text-[#05070B]"
            >
              <UserPlus size={14} weight="bold" />
              <span>+ 邀請協助裁判</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setJoinError(null);
                setShowJoinModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-[#05070B] px-3.5 py-1.5 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/55 hover:text-[#00D4FF]"
            >
              <Key size={14} weight="bold" />
              <span>輸入邀請碼加入</span>
            </button>
          </div>
        </div>
      </div>

      {/* Pending Score Correction Requests Approval Card */}
      {pendingCorrections.length > 0 && (
        <div className="rounded-2xl border border-[#FFB020]/50 bg-[#FFB020]/10 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#FFB020]">
              <WarningCircle size={17} weight="fill" />
              <span>待主裁審批更正申請 ({pendingCorrections.length} 筆)</span>
            </div>
            {!isHeadJudge && (
              <span className="text-[11px] text-[#FDE68A]">
                目前為協助裁判身份 · 請切換回主裁判進行審批
              </span>
            )}
          </div>

          <div className="space-y-2">
            {pendingCorrections.map((req) => {
              const winnerName = playerNames.get(req.proposedWinnerId) ?? req.proposedWinnerId;
              return (
                <div
                  key={req.requestId}
                  className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#05070B]/90 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num rounded bg-[#FFB020]/20 px-2 py-0.5 text-[10px] font-bold text-[#FFB020]">
                        {req.roundLabel}
                      </span>
                      <span className="text-[#A6B4C8]">申請人：{req.requestedByName}</span>
                    </div>
                    <div className="font-mono-num text-sm font-bold text-[#F4F7FA]">
                      原比分 {req.previousScoreP1} : {req.previousScoreP2} → 提議更正{' '}
                      <span className="text-[#00D4FF]">
                        {req.proposedScoreP1} : {req.proposedScoreP2}
                      </span>
                      <span className="ml-2 text-xs font-normal text-[#10B981]">
                        （勝者：{winnerName}）
                      </span>
                    </div>
                    <div className="text-[11px] text-[#CBD5E1]">更正原因：{req.reason}</div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={!isHeadJudge || reviewBusyId === req.requestId}
                      onClick={async () => {
                        setReviewBusyId(req.requestId);
                        try {
                          await onReviewCorrection(req.requestId, 'APPROVE', '主裁核准更正並重算積分');
                        } finally {
                          setReviewBusyId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-[#10B981] px-3.5 py-1.5 text-xs font-extrabold text-[#05070B] transition hover:bg-[#34D399] disabled:opacity-40"
                    >
                      <CheckCircle size={14} weight="fill" />
                      <span>批准並重算</span>
                    </button>
                    <button
                      type="button"
                      disabled={!isHeadJudge || reviewBusyId === req.requestId}
                      onClick={async () => {
                        setReviewBusyId(req.requestId);
                        try {
                          await onReviewCorrection(req.requestId, 'REJECT', '維持原核定比分');
                        } finally {
                          setReviewBusyId(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-3 py-1.5 text-xs font-bold text-[#FF8CA0] transition hover:bg-[#FF3B5C]/25 disabled:opacity-40"
                    >
                      <XCircle size={14} weight="bold" />
                      <span>駁回</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Invite & Manage Assistant Judges Modal */}
      {showInviteModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={() => setShowInviteModal(false)}
        >
          <div
            className="bezel-outer max-h-[90dvh] w-full max-w-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bezel-inner max-h-[90dvh] overflow-y-auto p-6 space-y-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-extrabold text-[#F4F7FA]">
                    邀請與管理協助裁判
                  </h3>
                  <p className="mt-0.5 text-xs text-[#8B97A8]">
                    分桌指派協助裁判僅能為其授權桌位記分，防止多人誤觸其他賽道比分。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  className="rounded-full border border-white/12 p-1.5 text-[#A6B4C8] hover:text-white"
                >
                  <X size={15} />
                </button>
              </div>

              {createdInvite && (
                <div className="rounded-2xl border border-[#10B981]/45 bg-[#10B981]/10 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#10B981]">
                      已產生「{createdInvite.name}」的裁判邀請碼
                    </span>
                    <span className="font-mono-num rounded-lg bg-[#05070B] px-3 py-1 text-base font-black text-[#00D4FF]">
                      {createdInvite.code}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      readOnly
                      value={createdInvite.url}
                      className="font-mono-num flex-1 rounded-xl border border-white/10 bg-[#05070B] px-3 py-1.5 text-[11px] text-[#CBD5E1]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void copyInviteText(
                          `裁判邀請碼：${createdInvite.code}\n加入連結：${createdInvite.url}`,
                        )
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#00D4FF] px-3 py-1.5 text-xs font-bold text-[#05070B]"
                    >
                      {copiedCode ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copiedCode ? '已複製' : '複製邀請'}</span>
                    </button>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmitInvite} className="space-y-3.5">
                {inviteError && (
                  <div className="rounded-xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-3 py-2 text-xs text-[#FF8CA0]">
                    {inviteError}
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#F4F7FA]">協助裁判名稱 *</label>
                  <input
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="例如：阿明 (2號桌裁判)"
                    className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#F4F7FA]">授權記分桌位</span>
                    <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-[#00D4FF]">
                      <input
                        type="checkbox"
                        checked={assignAll}
                        onChange={(e) => setAssignAll(e.target.checked)}
                        className="accent-[#00D4FF]"
                      />
                      <span>授權全部桌位</span>
                    </label>
                  </div>

                  {!assignAll && (
                    <div className="flex flex-wrap gap-1.5">
                      {tableOptions.map((t) => {
                        const active = selectedTables.includes(t);
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => toggleTableSelection(t)}
                            className={`rounded-full border px-3 py-1 font-mono-num text-xs font-bold transition ${
                              active
                                ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                                : 'border-white/12 bg-[#05070B] text-[#A6B4C8] hover:text-white'
                            }`}
                          >
                            #{t} 桌
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-[#05070B] px-3.5 py-2.5 text-xs text-[#CBD5E1]">
                  <input
                    type="checkbox"
                    checked={isAlsoPlayer}
                    onChange={(e) => setIsAlsoPlayer(e.target.checked)}
                    className="accent-[#00D4FF]"
                  />
                  <span>此協助裁判同時參賽（於裁判名冊標示為選手兼裁判）</span>
                </label>

                <button
                  type="submit"
                  disabled={inviteBusy}
                  className="w-full rounded-full bg-[#00D4FF] py-2.5 text-xs font-extrabold text-[#05070B] hover:bg-[#3CE0FF] disabled:opacity-50"
                >
                  {inviteBusy ? '產生邀請碼中...' : '生成協助裁判邀請碼 (JDG-XXXX)'}
                </button>
              </form>

              {/* Existing Judges List */}
              <div className="border-t border-white/10 pt-4 space-y-2">
                <div className="text-xs font-bold text-[#A6B4C8]">
                  現有裁判名冊 ({effectiveJudges.length})
                </div>
                {effectiveJudges.map((j) => (
                  <div
                    key={j.judgeId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#05070B] px-3 py-2 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-1.5 font-bold text-[#F4F7FA]">
                        <span>{j.displayName}</span>
                        <span className="font-mono-num text-[10px] text-[#00D4FF]">
                          {j.role === 'HEAD_JUDGE' ? 'HEAD' : j.inviteCode ?? 'ASST'}
                        </span>
                        {j.isAlsoPlayer && (
                          <span className="rounded bg-[#FFB020]/15 px-1.5 py-0.5 text-[10px] text-[#FFB020]">
                            同時參賽
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#8B97A8]">
                        {formatJudgeTablesLabel(j.assignedTables)}
                      </div>
                    </div>

                    {j.role !== 'HEAD_JUDGE' && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void onUpdateJudgeTables(
                              j.judgeId,
                              j.assignedTables === 'ALL' ? [1, 2] : 'ALL',
                            )
                          }
                          className="rounded-full border border-white/14 px-2.5 py-1 text-[10px] font-semibold text-[#A6B4C8] hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                        >
                          {j.assignedTables === 'ALL' ? '改為 #1-#2 桌' : '授權全桌'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onRemoveJudge(j.judgeId)}
                          className="rounded-full border border-white/10 p-1.5 text-[#8B97A8] hover:text-[#FF3B5C]"
                          title="移除此協助裁判"
                        >
                          <Trash size={13} />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Join as Assistant Judge Modal */}
      {showJoinModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={() => setShowJoinModal(false)}
        >
          <div className="bezel-outer w-full max-w-sm" onClick={(e) => e.stopPropagation()}>
            <form onSubmit={handleSubmitJoin} className="bezel-inner p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-extrabold text-[#F4F7FA]">
                  輸入邀請碼加入裁判組
                </h3>
                <button
                  type="button"
                  onClick={() => setShowJoinModal(false)}
                  className="rounded-full border border-white/12 p-1.5 text-[#A6B4C8]"
                >
                  <X size={15} />
                </button>
              </div>
              {joinError && (
                <div className="rounded-xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-3 py-2 text-xs text-[#FF8CA0]">
                  {joinError}
                </div>
              )}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#F4F7FA]">裁判邀請碼 *</label>
                <input
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  placeholder="JDG-XXXX"
                  className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2 text-sm uppercase text-white focus:border-[#00D4FF] focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#F4F7FA]">
                  顯示名稱（選填，留空沿用主裁設定）
                </label>
                <input
                  value={joinDisplayName}
                  onChange={(e) => setJoinDisplayName(e.target.value)}
                  placeholder="現場裁判暱稱"
                  className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2 text-xs text-white"
                />
              </div>
              <button
                type="submit"
                disabled={joinBusy}
                className="w-full rounded-full bg-[#00D4FF] py-2.5 text-xs font-extrabold text-[#05070B] hover:bg-[#3CE0FF] disabled:opacity-50"
              >
                {joinBusy ? '驗證加入中...' : '驗證並切換至此裁判身份'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

interface ScoreCorrectionModalProps {
  target: ScoreCorrectionTarget | null;
  requestedByJudgeId: string;
  requestedByName: string;
  onClose: () => void;
  onSubmit: (body: {
    matchId: string;
    tableNumber?: number;
    roundLabel?: string;
    requestedByJudgeId: string;
    requestedByName?: string;
    proposedScoreP1: number;
    proposedScoreP2: number;
    proposedWinnerId: string;
    reason: string;
  }) => Promise<void>;
}

export function ScoreCorrectionModal({
  target,
  requestedByJudgeId,
  requestedByName,
  onClose,
  onSubmit,
}: ScoreCorrectionModalProps) {
  const [scoreP1, setScoreP1] = useState(0);
  const [scoreP2, setScoreP2] = useState(0);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setScoreP1(target.currentScoreP1);
    setScoreP2(target.currentScoreP2);
    setReason('');
    setError(null);
  }, [target]);

  if (!target) return null;

  const proposedWinnerId = scoreP1 >= scoreP2 ? target.p1Id : target.p2Id;
  const proposedWinnerName = scoreP1 >= scoreP2 ? target.p1Name : target.p2Name;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (scoreP1 === scoreP2) {
      setError('雙方提議比分不可平手，請填入決勝比分（如 4:2 或 5:0）。');
      return;
    }
    if (!reason.trim()) {
      setError('請簡要說明更正原因（例如：誤計極限終結為爆裂、雙方選手覆核確認）。');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit({
        matchId: target.matchId,
        tableNumber: target.tableNumber,
        roundLabel: target.roundLabel,
        requestedByJudgeId,
        requestedByName,
        proposedScoreP1: scoreP1,
        proposedScoreP2: scoreP2,
        proposedWinnerId,
        reason: reason.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '提交更正申請失敗');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div className="bezel-outer w-full max-w-md" onClick={(e) => e.stopPropagation()}>
        <form onSubmit={handleSubmit} className="bezel-inner p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-extrabold text-[#F4F7FA]">申請比分更正</h3>
              <p className="mt-0.5 text-xs text-[#8B97A8]">
                {target.roundLabel} · 原比分 {target.currentScoreP1} : {target.currentScoreP2}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-white/12 p-1.5 text-[#A6B4C8]"
            >
              <X size={15} />
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-3 py-2 text-xs text-[#FF8CA0]">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block truncate text-xs font-semibold text-[#F4F7FA]">
                {target.p1Name}
              </label>
              <input
                type="number"
                min={0}
                max={20}
                value={scoreP1}
                onChange={(e) => setScoreP1(Math.max(0, Math.min(20, Number(e.target.value) || 0)))}
                className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-center text-lg font-extrabold text-[#00D4FF]"
              />
            </div>
            <div className="space-y-1">
              <label className="block truncate text-xs font-semibold text-[#F4F7FA]">
                {target.p2Name}
              </label>
              <input
                type="number"
                min={0}
                max={20}
                value={scoreP2}
                onChange={(e) => setScoreP2(Math.max(0, Math.min(20, Number(e.target.value) || 0)))}
                className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-center text-lg font-extrabold text-[#FFB020]"
              />
            </div>
          </div>

          <div className="rounded-xl border border-white/8 bg-[#05070B] px-3 py-2 text-xs text-[#A6B4C8]">
            更正後判定勝者：
            <strong className="ml-1 text-[#10B981]">
              {scoreP1 === scoreP2 ? '請設定非平手比分' : proposedWinnerName}
            </strong>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#F4F7FA]">更正原因 *</label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="例如：尾局極限終結 +3 誤記為 +2，雙方選手確認為 5:2"
              className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-white/14 px-4 py-2 text-xs text-[#A6B4C8]"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-full bg-[#FFB020] px-5 py-2 text-xs font-extrabold text-[#05070B] hover:bg-[#FFC24D] disabled:opacity-50"
            >
              {busy ? '送出中...' : '送出主裁審批'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
