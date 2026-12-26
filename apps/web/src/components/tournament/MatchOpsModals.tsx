import { useEffect, useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowsLeftRight,
  CaretDown,
  CaretUp,
  CheckCircle,
  ClockCounterClockwise,
  PencilSimple,
  Prohibit,
  Warning,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { extractCascadeResetDetails } from '../../lib/api.ts';
import { useI18n } from '../../lib/i18n.tsx';
import type {
  CascadeResetDetails,
  ConfirmRollbackDetails,
  ForfeitSide,
  OpsAuditEntry,
  OpsAuditEntryType,
} from '../../lib/types.ts';

export interface ForfeitMatchTarget {
  matchId: string;
  roundLabel: string;
  p1Id: string;
  p2Id: string;
  p1Name: string;
  p2Name: string;
}

export interface EditMatchScoreTarget {
  matchId: string;
  roundLabel: string;
  p1Id: string;
  p2Id: string;
  p1Name: string;
  p2Name: string;
  currentScoreP1: number;
  currentScoreP2: number;
  isForfeit?: boolean;
}

export function WoBadge({ compact = false, title }: { compact?: boolean; title?: string }) {
  const { t } = useI18n();
  return (
    <span
      title={title}
      className="inline-flex items-center gap-1 rounded-full border border-[#FF3B5C]/50 bg-[#FF3B5C]/15 px-2 py-0.5 font-mono-num text-[10px] font-extrabold text-[#FF8CA0]"
    >
      <Prohibit size={10} weight="bold" />
      <span>{compact ? t('ops.woShort') : t('ops.woBadge')}</span>
    </span>
  );
}

interface ForfeitMatchModalProps {
  target: ForfeitMatchTarget | null;
  onClose: () => void;
  onSubmit: (
    matchId: string,
    body: { absentSide: ForfeitSide; dropAbsentPlayer: boolean; reason?: string },
  ) => Promise<void>;
}

export function ForfeitMatchModal({ target, onClose, onSubmit }: ForfeitMatchModalProps) {
  const { t } = useI18n();
  const [dropAbsentPlayer, setDropAbsentPlayer] = useState(true);
  const [reason, setReason] = useState('');
  const [busySide, setBusySide] = useState<ForfeitSide | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!target) return;
    setDropAbsentPlayer(true);
    setReason('');
    setBusySide(null);
    setError(null);
  }, [target]);

  if (!target) return null;

  const triggerForfeit = async (absentSide: ForfeitSide) => {
    setBusySide(absentSide);
    setError(null);
    try {
      await onSubmit(target.matchId, {
        absentSide,
        dropAbsentPlayer,
        reason: reason.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('ops.forfeitErr'));
    } finally {
      setBusySide(null);
    }
  };

  return (
    <div
      className="safe-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 backdrop-blur-md"
      onClick={onClose}
    >
      <div className="bezel-outer max-h-[90dvh] w-full max-w-md overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="bezel-inner max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Prohibit size={18} weight="bold" className="text-[#FF3B5C]" />
                <h3 className="font-display text-base font-extrabold text-[#F4F7FA]">
                  {t('ops.forfeitModalTitle')}
                </h3>
              </div>
              <p className="mt-1 text-xs text-[#8B97A8]">
                {target.roundLabel} · {target.p1Name} vs {target.p2Name}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-white/12 p-1.5 text-[#A6B4C8] hover:text-white"
              aria-label={t('common.close')}
            >
              <X size={15} />
            </button>
          </div>

          {error && (
            <div className="rounded-xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-3 py-2 text-xs text-[#FF8CA0]">
              {error}
            </div>
          )}

          <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-[#05070B] px-3.5 py-2.5 text-xs text-[#CBD5E1]">
            <input
              type="checkbox"
              checked={dropAbsentPlayer}
              onChange={(e) => setDropAbsentPlayer(e.target.checked)}
              className="h-4 w-4 accent-[#FF3B5C]"
            />
            <span>{t('ops.forfeitDropCheckbox')}</span>
          </label>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#F4F7FA]">
              {t('ops.forfeitReasonLabel')}
            </label>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('ops.forfeitReasonPlaceholder')}
              className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-white placeholder:text-[#6E7E94] focus:border-[#FF3B5C] focus:outline-none"
            />
          </div>

          <div className="space-y-2 pt-1">
            <button
              type="button"
              disabled={busySide !== null}
              onClick={() => void triggerForfeit('P1')}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#FFB020]/45 bg-[#FFB020]/12 px-3.5 py-2.5 text-left text-xs font-bold text-[#FFB020] transition hover:bg-[#FFB020]/22 disabled:opacity-45"
            >
              <span className="truncate">
                {t('ops.forfeitP1Absent', { p1: target.p1Name, p2: target.p2Name })}
              </span>
              <span className="shrink-0 font-mono-num text-[10px]">
                {busySide === 'P1' ? '...' : 'P1 W.O.'}
              </span>
            </button>

            <button
              type="button"
              disabled={busySide !== null}
              onClick={() => void triggerForfeit('P2')}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#00D4FF]/45 bg-[#00D4FF]/12 px-3.5 py-2.5 text-left text-xs font-bold text-[#00D4FF] transition hover:bg-[#00D4FF]/22 disabled:opacity-45"
            >
              <span className="truncate">
                {t('ops.forfeitP2Absent', { p2: target.p2Name, p1: target.p1Name })}
              </span>
              <span className="shrink-0 font-mono-num text-[10px]">
                {busySide === 'P2' ? '...' : 'P2 W.O.'}
              </span>
            </button>

            <button
              type="button"
              disabled={busySide !== null}
              onClick={() => void triggerForfeit('BOTH')}
              className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-3.5 py-2.5 text-left text-xs font-bold text-[#FF8CA0] transition hover:bg-[#FF3B5C]/22 disabled:opacity-45"
            >
              <span>{t('ops.forfeitBoth')}</span>
              <span className="shrink-0 font-mono-num text-[10px]">
                {busySide === 'BOTH' ? '...' : '0 : 0'}
              </span>
            </button>
          </div>

          <p className="text-[11px] text-[#6E7E94]">{t('ops.forfeitNote')}</p>
        </div>
      </div>
    </div>
  );
}

interface EditMatchScoreModalProps {
  target: EditMatchScoreTarget | null;
  onClose: () => void;
  onSubmit: (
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

export function EditMatchScoreModal({ target, onClose, onSubmit }: EditMatchScoreModalProps) {
  const { t } = useI18n();
  const [scoreP1, setScoreP1] = useState(0);
  const [scoreP2, setScoreP2] = useState(0);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cascadePending, setCascadePending] = useState<CascadeResetDetails | null>(null);

  useEffect(() => {
    if (!target) return;
    setScoreP1(target.currentScoreP1);
    setScoreP2(target.currentScoreP2);
    setReason('');
    setError(null);
    setCascadePending(null);
    setBusy(false);
  }, [target]);

  if (!target) return null;

  const winnerId = scoreP1 > scoreP2 ? target.p1Id : target.p2Id;
  const winnerName = scoreP1 > scoreP2 ? target.p1Name : target.p2Name;

  const submitScore = async (confirmCascadeReset: boolean) => {
    if (scoreP1 === scoreP2) {
      setError(t('ops.editScoreTieErr'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit(target.matchId, {
        winnerId,
        p1Score: scoreP1,
        p2Score: scoreP2,
        reason: reason.trim() || undefined,
        confirmCascadeReset: confirmCascadeReset || undefined,
      });
      onClose();
    } catch (err) {
      const cascade = extractCascadeResetDetails(err);
      if (cascade && !confirmCascadeReset) {
        setCascadePending(cascade);
        return;
      }
      setError(err instanceof Error ? err.message : t('ops.editScoreErr'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="safe-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 backdrop-blur-md"
      onClick={onClose}
    >
      <div className="bezel-outer max-h-[90dvh] w-full max-w-md overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitScore(Boolean(cascadePending));
          }}
          className="bezel-inner max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <PencilSimple size={17} weight="bold" className="text-[#00D4FF]" />
                <h3 className="font-display text-base font-extrabold text-[#F4F7FA]">
                  {t('ops.editScoreTitle')}
                </h3>
                {target.isForfeit && <WoBadge compact />}
              </div>
              <p className="mt-1 text-xs text-[#8B97A8]">
                {target.roundLabel} · {target.currentScoreP1} : {target.currentScoreP2}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-white/12 p-1.5 text-[#A6B4C8] hover:text-white"
              aria-label={t('common.close')}
            >
              <X size={15} />
            </button>
          </div>

          <p className="text-[11px] text-[#8B97A8]">{t('ops.editScoreSub')}</p>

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
                onChange={(e) => {
                  setCascadePending(null);
                  setScoreP1(Math.max(0, Math.min(20, Number(e.target.value) || 0)));
                }}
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
                onChange={(e) => {
                  setCascadePending(null);
                  setScoreP2(Math.max(0, Math.min(20, Number(e.target.value) || 0)));
                }}
                className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-center text-lg font-extrabold text-[#FFB020]"
              />
            </div>
          </div>

          <div className="rounded-xl border border-white/8 bg-[#05070B] px-3 py-2 text-xs text-[#A6B4C8]">
            {t('ops.editScoreWinnerPreview')}
            <strong className="ml-1.5 text-[#10B981]">
              {scoreP1 === scoreP2 ? t('ops.editScoreTieErr') : winnerName}
            </strong>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#F4F7FA]">
              {t('ops.forfeitReasonLabel')}
            </label>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('ops.editScoreReasonPlaceholder')}
              className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-white placeholder:text-[#6E7E94] focus:border-[#00D4FF] focus:outline-none"
            />
          </div>

          {cascadePending && (
            <div className="rounded-2xl border border-[#FFB020]/55 bg-[#FFB020]/12 p-3.5 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-extrabold text-[#FFB020]">
                <Warning size={16} weight="fill" />
                <span>{t('ops.cascadeTitle')}</span>
              </div>
              <p className="text-[#FDE68A]">
                {t('ops.cascadeDesc', { count: cascadePending.affectedCount })}
              </p>
              {cascadePending.affectedMatchIds.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                  <span className="text-[11px] text-[#CBD5E1]">{t('ops.cascadeAffectedLabel')}</span>
                  {cascadePending.affectedMatchIds.map((id) => (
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

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-white/14 px-4 py-2 text-xs text-[#A6B4C8] hover:text-white"
            >
              {t('common.cancel')}
            </button>
            {cascadePending ? (
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FFB020] px-5 py-2 text-xs font-extrabold text-[#05070B] hover:bg-[#FFC24D] disabled:opacity-45"
              >
                <WarningCircle size={14} weight="fill" />
                <span>
                  {busy
                    ? t('ops.editScoreSaving')
                    : t('ops.cascadeConfirmBtn', { count: cascadePending.affectedCount })}
                </span>
              </button>
            ) : (
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#00D4FF] px-5 py-2 text-xs font-extrabold text-[#05070B] hover:bg-[#3CE0FF] disabled:opacity-45"
              >
                <CheckCircle size={14} weight="fill" />
                <span>{busy ? t('ops.editScoreSaving') : t('ops.editScoreSubmit')}</span>
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

interface CascadeResetConfirmModalProps {
  open: boolean;
  details: CascadeResetDetails | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (reason?: string) => Promise<void>;
}

export function CascadeResetConfirmModal({
  open,
  details,
  busy,
  onCancel,
  onConfirm,
}: CascadeResetConfirmModalProps) {
  const { t } = useI18n();
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (open) setReason('');
  }, [open]);

  if (!open || !details) return null;

  return (
    <div
      className="safe-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 backdrop-blur-md"
      onClick={onCancel}
    >
      <div className="bezel-outer w-full max-w-md overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="bezel-inner p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-[#FFB020]">
              <Warning size={19} weight="fill" />
              <h3 className="font-display text-base font-extrabold text-[#F4F7FA]">
                {t('ops.cascadeTitle')}
              </h3>
            </div>
            <button
              type="button"
              onClick={onCancel}
              className="rounded-full border border-white/12 p-1.5 text-[#A6B4C8] hover:text-white"
              aria-label={t('common.close')}
            >
              <X size={15} />
            </button>
          </div>

          <p className="text-xs leading-relaxed text-[#CBD5E1]">
            {t('ops.cascadeDesc', { count: details.affectedCount })}
          </p>

          {details.affectedMatchIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#FFB020]/35 bg-[#FFB020]/10 p-3">
              <span className="text-[11px] font-semibold text-[#FDE68A]">
                {t('ops.cascadeAffectedLabel')}
              </span>
              {details.affectedMatchIds.map((id) => (
                <span
                  key={id}
                  className="rounded bg-[#05070B] px-2 py-0.5 font-mono-num text-[11px] font-bold text-[#FFB020]"
                >
                  {id}
                </span>
              ))}
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#F4F7FA]">
              {t('ops.forfeitReasonLabel')}
            </label>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('ops.rollbackReasonPlaceholder')}
              className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-white placeholder:text-[#6E7E94] focus:border-[#FFB020] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="rounded-full border border-white/14 px-4 py-2 text-xs text-[#A6B4C8] hover:text-white"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onConfirm(reason.trim() || undefined)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#FFB020] px-5 py-2 text-xs font-extrabold text-[#05070B] hover:bg-[#FFC24D] disabled:opacity-45"
            >
              <ArrowsLeftRight size={14} weight="bold" />
              <span>{t('ops.cascadeConfirmBtn', { count: details.affectedCount })}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface RollbackConfirmModalProps {
  kind: 'SWISS' | 'TOPCUT' | null;
  details: ConfirmRollbackDetails | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (reason?: string) => Promise<void>;
}

export function RollbackConfirmModal({
  kind,
  details,
  busy,
  onCancel,
  onConfirm,
}: RollbackConfirmModalProps) {
  const { t } = useI18n();
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (kind) setReason('');
  }, [kind]);

  if (!kind || !details) return null;

  const isSwiss = kind === 'SWISS';

  return (
    <div
      className="safe-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 backdrop-blur-md"
      onClick={onCancel}
    >
      <div className="bezel-outer w-full max-w-md overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="bezel-inner p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-[#FF8CA0]">
              <ArrowCounterClockwise size={19} weight="bold" />
              <h3 className="font-display text-base font-extrabold text-[#F4F7FA]">
                {isSwiss ? t('ops.rollbackSwissTitle') : t('ops.rollbackTopCutTitle')}
              </h3>
            </div>
            <button
              type="button"
              onClick={onCancel}
              className="rounded-full border border-white/12 p-1.5 text-[#A6B4C8] hover:text-white"
              aria-label={t('common.close')}
            >
              <X size={15} />
            </button>
          </div>

          <div className="rounded-2xl border border-[#FF3B5C]/40 bg-[#FF3B5C]/10 p-3.5 text-xs leading-relaxed text-[#FECDD3]">
            {isSwiss
              ? t('ops.rollbackSwissDesc', {
                  current: details.currentRound ?? 2,
                  target: details.targetRound ?? Math.max(1, (details.currentRound ?? 2) - 1),
                  count: details.discardedResultCount ?? 0,
                })
              : t('ops.rollbackTopCutDesc', {
                  count: details.discardedTopCutMatches ?? 0,
                })}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#F4F7FA]">
              {t('ops.forfeitReasonLabel')}
            </label>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t('ops.rollbackReasonPlaceholder')}
              className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-white placeholder:text-[#6E7E94] focus:border-[#FF3B5C] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="rounded-full border border-white/14 px-4 py-2 text-xs text-[#A6B4C8] hover:text-white"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onConfirm(reason.trim() || undefined)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#FF3B5C] px-5 py-2 text-xs font-extrabold text-white hover:bg-[#FF5573] disabled:opacity-45"
            >
              <ArrowCounterClockwise size={14} weight="bold" />
              <span>{busy ? t('ops.rollbackWorking') : t('ops.rollbackConfirmBtn')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

const AUDIT_BADGE_STYLES: Record<OpsAuditEntryType, string> = {
  MATCH_FORFEIT: 'border-[#FF3B5C]/45 bg-[#FF3B5C]/15 text-[#FF8CA0]',
  SCORE_EDITED: 'border-[#00D4FF]/45 bg-[#00D4FF]/15 text-[#00D4FF]',
  SWISS_ROUND_ROLLED_BACK: 'border-[#FFB020]/45 bg-[#FFB020]/15 text-[#FFB020]',
  TOPCUT_ROLLED_BACK: 'border-[#FF3B5C]/55 bg-[#FF3B5C]/20 text-[#FCA5A5]',
  BRACKET_SLOTS_SWAPPED: 'border-purple-400/45 bg-purple-500/15 text-purple-300',
};

export function OpsAuditTrailSection({ entries }: { entries?: OpsAuditEntry[] }) {
  const { t, formatDate } = useI18n();
  const [expanded, setExpanded] = useState(false);

  const sortedEntries = useMemo(() => {
    const list = entries ? [...entries] : [];
    return list.sort((a, b) => {
      const ta = Date.parse(a.createdAt) || 0;
      const tb = Date.parse(b.createdAt) || 0;
      return tb - ta;
    });
  }, [entries]);

  const badgeLabel = (type: OpsAuditEntryType): string => {
    switch (type) {
      case 'MATCH_FORFEIT':
        return t('ops.auditTypeForfeit');
      case 'SCORE_EDITED':
        return t('ops.auditTypeScoreEdit');
      case 'SWISS_ROUND_ROLLED_BACK':
        return t('ops.auditTypeSwissRollback');
      case 'TOPCUT_ROLLED_BACK':
        return t('ops.auditTypeTopCutRollback');
      case 'BRACKET_SLOTS_SWAPPED':
        return t('ops.auditTypeBracketSwap');
    }
  };

  return (
    <div className="bezel-card overflow-hidden rounded-3xl" data-testid="ops-audit-trail">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition hover:bg-white/[0.02]"
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <ClockCounterClockwise size={17} weight="bold" className="shrink-0 text-[#00D4FF]" />
          <span className="text-sm font-bold text-[#F4F7FA]">{t('ops.auditTitle')}</span>
          <span className="rounded-full border border-white/12 bg-[#05070B] px-2.5 py-0.5 font-mono-num text-[11px] font-bold text-[#A6B4C8]">
            {t('ops.auditCount', { count: sortedEntries.length })}
          </span>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-[#00D4FF]">
          <span>{expanded ? t('ops.auditCollapse') : t('ops.auditExpand')}</span>
          {expanded ? <CaretUp size={14} weight="bold" /> : <CaretDown size={14} weight="bold" />}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-white/8 px-5 py-4 space-y-3">
          <p className="text-xs text-[#8B97A8]">{t('ops.auditSubtitle')}</p>

          {sortedEntries.length === 0 ? (
            <div className="rounded-2xl border border-white/8 bg-[#05070B] py-6 text-center text-xs text-[#6E7E94]">
              {t('ops.auditEmpty')}
            </div>
          ) : (
            <div className="space-y-2">
              {sortedEntries.map((entry) => (
                <div
                  key={entry.auditId}
                  className="rounded-2xl border border-white/8 bg-[#05070B] p-3.5 text-xs space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-extrabold ${
                          AUDIT_BADGE_STYLES[entry.type] ?? 'border-white/15 bg-white/8 text-[#CBD5E1]'
                        }`}
                      >
                        {badgeLabel(entry.type)}
                      </span>
                      {entry.matchId && (
                        <span className="rounded bg-white/8 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#F4F7FA]">
                          {entry.matchId}
                        </span>
                      )}
                      {entry.affectedMatchIds && entry.affectedMatchIds.length > 0 && (
                        <span className="rounded bg-[#FFB020]/15 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#FFB020]">
                          {t('ops.auditAffected', { count: entry.affectedMatchIds.length })}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 font-mono-num text-[10px] text-[#6E7E94]">
                      <span>@{entry.actorHandle}</span>
                      <span>·</span>
                      <span>
                        {formatDate(entry.createdAt, {
                          month: '2-digit',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    </div>
                  </div>

                  <div className="font-medium text-[#F4F7FA]">{entry.summary}</div>

                  {entry.reason && (
                    <div className="text-[11px] text-[#A6B4C8]">{entry.reason}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
