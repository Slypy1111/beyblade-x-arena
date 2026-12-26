import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowsLeftRight,
  ArrowUpLeft,
  Broadcast,
  Gavel,
  Medal,
  Trophy,
  X,
} from '@phosphor-icons/react';
import type { BracketLane, BracketMatchNode, BracketState, StadiumUnit } from '@beyblade-x/domain';
import type { MatchProjection } from '@beyblade-x-arena/sync-protocol';
import { extractForfeitMeta } from '../../lib/api.ts';
import { useI18n, type AppLocale } from '../../lib/i18n.tsx';
import { makeZhText } from '../../lib/zhText.ts';
import type { BracketSlotRef, EnrichedMatchState } from '../../lib/types.ts';
import { ShieldBadge } from '../ShieldBadge.tsx';
import { WoBadge } from './MatchOpsModals.tsx';

interface BracketMobileSwimlanesProps {
  bracket: BracketState;
  playerNames: ReadonlyMap<string, string>;
  stadiumByMatchId: ReadonlyMap<string, StadiumUnit>;
  matchStates: Record<string, EnrichedMatchState>;
  projectionsByMatchId: ReadonlyMap<string, MatchProjection>;
  highlightedMatchIds: ReadonlySet<string>;
  selectedPlayerId: string | null;
  editPairingsMode?: boolean;
  selectedSwapSlot?: BracketSlotRef | null;
  onSelectSwapSlot?: (slot: BracketSlotRef | null) => void;
  onSwapSlots?: (from: BracketSlotRef, to: BracketSlotRef) => void;
  onOpenMatch: (node: BracketMatchNode) => void;
}

function localizeRoundLabel(node: BracketMatchNode, locale: AppLocale): string {
  const zh = makeZhText(locale);
  const id = node.matchId;
  if (id === 'THIRD_PLACE') return zh('季軍賽（第 3 / 4 名決賽）', '3rd Place Match (3rd / 4th)');
  if (id === 'GF_RESET') return zh('總決賽重置戰（復活甲加賽）', 'Grand Final Reset');
  if (id === 'GF' || id === 'GF1') {
    return node.roundLabel.includes('Set 1')
      ? zh('總決賽（首局）', 'Grand Final (Set 1)')
      : zh('總決賽', 'Grand Final');
  }
  if (id === 'UF') return zh('上位決賽', 'Upper Final');
  if (id === 'LF') return zh('下位決賽', 'Lower Final');
  if (id === 'LSF') return zh('下位準決賽', 'Lower Semifinal');
  const uqf = id.match(/^UQF(\d+)$/);
  if (uqf) return zh(`上位八強 第 ${uqf[1]} 場`, `Upper QF ${uqf[1]}`);
  const us = id.match(/^US(\d+)$/);
  if (us) return zh(`上位準決賽 第 ${us[1]} 場`, `Upper SF ${us[1]}`);
  const lr = id.match(/^LR(\d+)-(\d+)$/);
  if (lr) return zh(`下位第 ${lr[1]} 輪 · 場次 ${lr[2]}`, `Lower R${lr[1]} · M${lr[2]}`);
  if (id === 'LR1') return zh('下位首輪淘汰戰', 'Lower R1');
  const qf = id.match(/^QF(\d+)$/);
  if (qf) return zh(`上位資格賽 ${qf[1]}`, `Qualifying Final ${qf[1]}`);
  const ef = id.match(/^EF(\d+)$/);
  if (ef) return zh(`下位淘汰賽 ${ef[1]}`, `Elimination Final ${ef[1]}`);
  const sf = id.match(/^SF(\d+)$/);
  if (sf) return zh(`準決賽 ${sf[1]}`, `Semifinal ${sf[1]}`);
  const pf = id.match(/^PF(\d+)$/);
  if (pf) return zh(`預決賽 ${pf[1]}`, `Prelim Final ${pf[1]}`);
  const se = id.match(/^SE-R(\d+)-(\d+)$/);
  if (se) return zh(`第 ${se[1]} 輪 · 場次 ${se[2]}`, `R${se[1]} · M${se[2]}`);
  const ur = id.match(/^U-R(\d+)-(\d+)$/);
  if (ur) return zh(`上位第 ${ur[1]} 輪 · 場次 ${ur[2]}`, `Upper R${ur[1]} · M${ur[2]}`);
  const lrFull = id.match(/^L-R(\d+)-(\d+)$/);
  if (lrFull) return zh(`下位第 ${lrFull[1]} 輪 · 場次 ${lrFull[2]}`, `Lower R${lrFull[1]} · M${lrFull[2]}`);
  return zh(node.roundLabel);
}

function formatMatchStatusZh(status: BracketMatchNode['status'], locale: AppLocale): string {
  const zh = makeZhText(locale);
  switch (status) {
    case 'COMPLETED':
      return zh('已完賽', 'Completed');
    case 'IN_PROGRESS':
      return zh('對戰中', 'Live');
    case 'READY':
      return zh('待開賽', 'Ready');
    case 'SKIPPED':
      return zh('輪空 / 跳過', 'BYE / Skipped');
    case 'PENDING':
      return zh('等待晉級', 'Pending');
  }
}

function formatSeedSource(
  source: BracketMatchNode['p1Source'],
  matches: BracketState['matches'],
  locale: AppLocale,
  isBye?: boolean,
): string {
  const zh = makeZhText(locale);
  if (isBye) return zh('首輪輪空', 'R1 BYE');
  if (source.type === 'SEED') return zh(`預賽種子 #${source.seed}`, `Seed #${source.seed}`);
  const ref = matches[source.matchId];
  const label = ref ? localizeRoundLabel(ref, locale) : source.matchId;
  return source.type === 'WINNER_OF'
    ? zh(`勝者 · ${label}`, `Winner · ${label}`)
    : zh(`敗者 · ${label}`, `Loser · ${label}`);
}

export function BracketMobileSwimlanes({
  bracket,
  playerNames,
  stadiumByMatchId,
  matchStates,
  projectionsByMatchId,
  highlightedMatchIds,
  selectedPlayerId,
  editPairingsMode = false,
  selectedSwapSlot = null,
  onSelectSwapSlot,
  onSwapSlots,
  onOpenMatch,
}: BracketMobileSwimlanesProps) {
  const { locale, t } = useI18n();
  const zh = makeZhText(locale);
  const [activeLane, setActiveLane] = useState<BracketLane>('UPPER');
  const [flashedMatchId, setFlashedMatchId] = useState<string | null>(null);

  const nodesByLane = useMemo(() => {
    const map: Record<BracketLane, BracketMatchNode[]> = {
      UPPER: [],
      LOWER: [],
      FINALS: [],
    };
    for (const id of bracket.matchOrder) {
      const m = bracket.matches[id];
      if (m) map[m.lane].push(m);
    }
    return map;
  }, [bracket]);

  const hasLower = nodesByLane.LOWER.length > 0;
  const hasThirdPlace = Boolean(bracket.matches.THIRD_PLACE);

  const laneTabs = useMemo(() => {
    const z = makeZhText(locale);
    const tabs: Array<{ lane: BracketLane; title: string; subtitle: string; color: string }> = [
      {
        lane: 'UPPER',
        title: bracket.format === 'SINGLE_ELIM' ? z('主賽程', 'Main Bracket') : z('上位組', 'Upper Bracket'),
        subtitle:
          bracket.format === 'SINGLE_ELIM'
            ? z('單敗晉級對陣', 'Single Elimination')
            : bracket.format === 'AFL_FINAL_EIGHT'
              ? z('🛡️ 首輪復活甲', '🛡️ R1 Shield')
              : z('🛡️ 復活甲保護', '🛡️ Shield Protected'),
        color: 'border-[#00D4FF] text-[#00D4FF] bg-[#00D4FF]/12',
      },
    ];
    if (hasLower) {
      tabs.push({
        lane: 'LOWER',
        title: z('下位組', 'Lower Bracket'),
        subtitle: z('☠️ 單敗 / 敗部', '☠️ Elimination Lane'),
        color: 'border-[#FF3B5C] text-[#FF3B5C] bg-[#FF3B5C]/12',
      });
    }
    tabs.push({
      lane: 'FINALS',
      title: hasThirdPlace ? z('總決賽與季軍賽', 'Finals & 3rd Place') : z('總決賽', 'Grand Finals'),
      subtitle: hasThirdPlace
        ? z('🏆 冠亞軍 · 🥉 季軍戰', '🏆 Title · 🥉 3rd Place')
        : z('🏆 冠軍決戰', '🏆 Championship'),
      color: 'border-[#FFB020] text-[#FFB020] bg-[#FFB020]/12',
    });
    return tabs;
  }, [bracket.format, hasLower, hasThirdPlace, locale]);

  // Ensure activeLane stays valid when switching between Single Elim and DE tournaments
  useEffect(() => {
    if (nodesByLane[activeLane].length === 0) {
      const firstNonEmpty = laneTabs.find((t) => nodesByLane[t.lane].length > 0);
      if (firstNonEmpty) setActiveLane(firstNonEmpty.lane);
    }
  }, [activeLane, laneTabs, nodesByLane]);

  const jumpToMatch = (matchId: string) => {
    const target = bracket.matches[matchId];
    if (!target) return;
    setActiveLane(target.lane);
    setFlashedMatchId(matchId);
    setTimeout(() => {
      const el = document.getElementById(`swimlane-match-${matchId}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
    setTimeout(() => {
      setFlashedMatchId((cur) => (cur === matchId ? null : cur));
    }, 2600);
  };

  const laneNodes = nodesByLane[activeLane];

  const groupedByRound = useMemo(() => {
    const groups = new Map<number, BracketMatchNode[]>();
    for (const n of laneNodes) {
      const arr = groups.get(n.round) ?? [];
      arr.push(n);
      groups.set(n.round, arr);
    }
    return Array.from(groups.entries()).sort((a, b) => a[0] - b[0]);
  }, [laneNodes]);

  const renderPlayerName = (
    playerId: string | null,
    source: BracketMatchNode['p1Source'],
    isBye?: boolean,
  ): string => {
    if (playerId) return playerNames.get(playerId) ?? playerId;
    return formatSeedSource(source, bracket.matches, locale, isBye);
  };

  const selectedSlotDisplayName = useMemo(() => {
    if (!selectedSwapSlot) return '';
    const node = bracket.matches[selectedSwapSlot.matchId];
    if (!node) return `${selectedSwapSlot.matchId} ${selectedSwapSlot.side}`;
    const pid = selectedSwapSlot.side === 'P1' ? node.p1Id : node.p2Id;
    if (pid) return playerNames.get(pid) ?? pid;
    const src = selectedSwapSlot.side === 'P1' ? node.p1Source : node.p2Source;
    const isBye = selectedSwapSlot.side === 'P1' ? node.p1Bye : node.p2Bye;
    return formatSeedSource(src, bracket.matches, locale, isBye);
  }, [selectedSwapSlot, bracket.matches, playerNames, locale]);

  const handleTapSlot = (matchId: string, side: 'P1' | 'P2') => {
    if (!editPairingsMode) return;
    if (!selectedSwapSlot) {
      onSelectSwapSlot?.({ matchId, side });
      return;
    }
    if (selectedSwapSlot.matchId === matchId && selectedSwapSlot.side === side) {
      onSelectSwapSlot?.(null);
      return;
    }
    const from = selectedSwapSlot;
    onSelectSwapSlot?.(null);
    onSwapSlots?.(from, { matchId, side });
  };

  return (
    <div className="space-y-4">
      {/* v9 Tap-to-Swap Helper Pill */}
      {editPairingsMode && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs ${
            selectedSwapSlot
              ? 'border-[#FFB020]/65 bg-[#FFB020]/16 text-[#FDE68A]'
              : 'border-[#00D4FF]/45 bg-[#00D4FF]/12 text-[#BAE6FD]'
          }`}
        >
          <div className="flex items-center gap-2 font-bold">
            <ArrowsLeftRight
              size={15}
              weight="bold"
              className={selectedSwapSlot ? 'shrink-0 text-[#FFB020]' : 'shrink-0 text-[#00D4FF]'}
            />
            <span>
              {selectedSwapSlot
                ? t('ops.swapHintSelected', { name: selectedSlotDisplayName })
                : t('ops.swapHintMobileIdle')}
            </span>
          </div>
          {selectedSwapSlot && (
            <button
              type="button"
              onClick={() => onSelectSwapSlot?.(null)}
              className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/50 bg-[#05070B] px-2.5 py-0.5 text-[11px] font-bold text-[#FFB020]"
            >
              <X size={12} weight="bold" />
              <span>{t('ops.swapClearBtn')}</span>
            </button>
          )}
        </div>
      )}

      {/* Lane Switcher Tabs */}
      <div className={`grid gap-2 ${laneTabs.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
        {laneTabs.map((tab) => {
          const count = nodesByLane[tab.lane].length;
          const active = activeLane === tab.lane;
          return (
            <button
              key={tab.lane}
              type="button"
              onClick={() => setActiveLane(tab.lane)}
              className={`rounded-xl border px-3 py-2.5 text-left transition ${
                active
                  ? tab.color
                  : 'border-white/8 bg-[#090C10] text-[#8B97A8] hover:border-white/20 hover:text-white'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-bold sm:text-sm">{tab.title}</span>
                <span className="font-mono-num text-[11px] opacity-80">{zh(`${count} 場`, `${count}M`)}</span>
              </div>
              <div className="mt-0.5 text-[10px] opacity-80">{tab.subtitle}</div>
            </button>
          );
        })}
      </div>

      {/* Round-Grouped Match Cards (makes 8U+8L 14-node Lower lane effortless to scan) */}
      <div className="space-y-4">
        {groupedByRound.map(([roundNum, roundNodes]) => (
          <div key={`${activeLane}-r${roundNum}`} className="space-y-2.5">
            {groupedByRound.length > 1 && (
              <div className="flex items-center gap-2 text-[11px] font-bold text-[#8B97A8]">
                <span className="h-px flex-1 bg-white/8" />
                <span>
                  {zh(`第 ${roundNum} 輪（${roundNodes.length} 場）`, `Round ${roundNum} (${roundNodes.length})`)}
                </span>
                <span className="h-px flex-1 bg-white/8" />
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {roundNodes.map((node) => {
                const proj = projectionsByMatchId.get(node.matchId);
                const stadium = stadiumByMatchId.get(node.matchId);
                const isHighlighted = highlightedMatchIds.has(node.matchId);
                const isFlashed = flashedMatchId === node.matchId;
                const isSkipped = node.status === 'SKIPPED';
                const isThirdPlace = node.matchId === 'THIRD_PLACE';
                const canScore =
                  node.p1Id !== null &&
                  node.p2Id !== null &&
                  node.status !== 'SKIPPED';

                const p1Win = node.winnerId !== null && node.winnerId === node.p1Id;
                const p2Win = node.winnerId !== null && node.winnerId === node.p2Id;
                const serverState = matchStates[node.matchId];
                const p1Score = proj?.scoreP1 ?? serverState?.p1Score ?? 0;
                const p2Score = proj?.scoreP2 ?? serverState?.p2Score ?? 0;
                const nodeForfeit = extractForfeitMeta(node);
                const stateForfeit = extractForfeitMeta(serverState);
                const isForfeit = Boolean(nodeForfeit.isForfeit || stateForfeit.isForfeit);
                const forfeitReasonText =
                  nodeForfeit.forfeitReason ?? stateForfeit.forfeitReason ?? undefined;

                const loserTarget = node.loserNextMatchId
                  ? bracket.matches[node.loserNextMatchId]
                  : null;
                const incomingSources = [node.p1Source, node.p2Source].filter(
                  (s): s is { type: 'LOSER_OF'; matchId: string } => s.type === 'LOSER_OF',
                );

                return (
                  <div
                    key={node.matchId}
                    id={`swimlane-match-${node.matchId}`}
                    className={`rounded-2xl border p-3.5 transition ${
                      isFlashed ? 'flash-target-node ' : ''
                    }${
                      isThirdPlace
                        ? 'border-[#D97706]/60 bg-[#191410] shadow-[0_0_24px_rgba(217,119,6,0.12)]'
                        : node.isConditionalReset
                          ? 'border-dashed border-[#FFB020]/45 bg-[#11161F]/80'
                          : isHighlighted
                            ? 'border-[#00D4FF]/70 bg-[#131C2A] shadow-[0_0_24px_rgba(0,212,255,0.12)]'
                            : 'border-white/10 bg-[#11161F]'
                    } ${isSkipped ? 'opacity-55' : ''}`}
                  >
                    {/* Match Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {isThirdPlace ? (
                          <span className="inline-flex items-center gap-1 rounded border border-[#D97706]/50 bg-[#D97706]/20 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#F59E0B]">
                            <Medal size={12} weight="fill" />
                            <span>3RD / 4TH</span>
                          </span>
                        ) : (
                          <span className="rounded bg-white/8 px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-[#F4F7FA]">
                            {node.matchId}
                          </span>
                        )}
                        <span
                          className={`text-xs font-bold ${
                            isThirdPlace ? 'text-[#F59E0B]' : 'text-[#F4F7FA]'
                          }`}
                        >
                          {localizeRoundLabel(node, locale)}
                        </span>
                        {node.isConditionalReset && (
                          <span className="rounded border border-[#FFB020]/40 bg-[#FFB020]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#FFB020]">
                            {zh('復活甲重置局', 'Reset Set')}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {isForfeit && <WoBadge compact title={forfeitReasonText} />}
                        {stadium && (
                          <span className="inline-flex items-center gap-1 rounded border border-[#FFB020]/45 bg-[#FFB020]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#FFB020]">
                            <Broadcast size={12} weight="bold" className="animate-pulse" />
                            {zh(stadium.name)}
                          </span>
                        )}
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            node.status === 'COMPLETED'
                              ? 'bg-[#10B981]/15 text-[#10B981]'
                              : node.status === 'READY' || node.status === 'IN_PROGRESS'
                                ? 'bg-[#00D4FF]/15 text-[#00D4FF]'
                                : 'bg-white/6 text-[#8B97A8]'
                          }`}
                        >
                          {formatMatchStatusZh(node.status, locale)}
                        </span>
                      </div>
                    </div>

                    {/* Players */}
                    <div className="mt-2.5 space-y-2">
                      {[
                        {
                          side: 'P1' as const,
                          id: node.p1Id,
                          source: node.p1Source,
                          isBye: node.p1Bye,
                          shield: node.p1ShieldState,
                          score: p1Score,
                          isWinner: p1Win,
                        },
                        {
                          side: 'P2' as const,
                          id: node.p2Id,
                          source: node.p2Source,
                          isBye: node.p2Bye,
                          shield: node.p2ShieldState,
                          score: p2Score,
                          isWinner: p2Win,
                        },
                      ].map((slot) => {
                        const isMyPlayer =
                          selectedPlayerId !== null && slot.id === selectedPlayerId;
                        const isSwapSelected =
                          editPairingsMode &&
                          selectedSwapSlot?.matchId === node.matchId &&
                          selectedSwapSlot.side === slot.side;
                        const canTapSwap = editPairingsMode && !isSkipped;
                        return (
                          <div
                            key={slot.side}
                            role={canTapSwap ? 'button' : undefined}
                            tabIndex={canTapSwap ? 0 : undefined}
                            onClick={
                              canTapSwap
                                ? () => handleTapSlot(node.matchId, slot.side)
                                : undefined
                            }
                            onKeyDown={
                              canTapSwap
                                ? (e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      handleTapSlot(node.matchId, slot.side);
                                    }
                                  }
                                : undefined
                            }
                            className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition ${
                              isSwapSelected
                                ? 'cursor-pointer border-[#FFB020] bg-[#FFB020]/18 ring-2 ring-[#FFB020]/60 shadow-[0_0_20px_rgba(255,176,32,0.22)]'
                                : canTapSwap
                                  ? 'cursor-pointer border-dashed border-[#00D4FF]/45 bg-[#090C10]/90 hover:border-[#FFB020] hover:bg-[#FFB020]/10'
                                  : isMyPlayer
                                    ? 'border-[#00D4FF]/60 bg-[#00D4FF]/12'
                                    : slot.isWinner
                                      ? isThirdPlace
                                        ? 'border-[#D97706]/50 bg-[#D97706]/12'
                                        : 'border-[#10B981]/35 bg-[#10B981]/8'
                                      : 'border-white/6 bg-[#090C10]/80'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono-num text-[10px] text-[#6E7E94]">
                                  {slot.side}
                                </span>
                                <span
                                  className={`truncate text-xs font-semibold sm:text-sm ${
                                    slot.id ? 'text-[#F4F7FA]' : 'italic text-[#6E7E94]'
                                  }`}
                                >
                                  {renderPlayerName(slot.id, slot.source, slot.isBye)}
                                </span>
                                {slot.isWinner && (
                                  isThirdPlace ? (
                                    <Medal size={14} weight="fill" className="shrink-0 text-[#F59E0B]" />
                                  ) : (
                                    <Trophy size={14} weight="fill" className="shrink-0 text-[#FFB020]" />
                                  )
                                )}
                                {isThirdPlace && node.status === 'COMPLETED' && slot.id && (
                                  <span
                                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                      slot.isWinner
                                        ? 'bg-[#D97706]/25 text-[#F59E0B]'
                                        : 'bg-white/8 text-[#A6B4C8]'
                                    }`}
                                  >
                                    {slot.isWinner ? zh('季軍', '3rd') : zh('殿軍', '4th')}
                                  </span>
                                )}
                              </div>
                              {bracket.format !== 'SINGLE_ELIM' && (
                                <div className="mt-1">
                                  <ShieldBadge state={slot.shield} compact />
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              {canTapSwap && (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                    isSwapSelected
                                      ? 'bg-[#FFB020] text-[#05070B]'
                                      : 'bg-[#00D4FF]/15 text-[#00D4FF]'
                                  }`}
                                >
                                  <ArrowsLeftRight size={11} weight="bold" />
                                </span>
                              )}
                              {proj?.hasPendingLocalCommands && (
                                <span className="rounded bg-[#FFB020]/20 px-1 py-0.5 text-[9px] font-bold text-[#FFB020]">
                                  {zh('待同步', 'Pending Sync')}
                                </span>
                              )}
                              <span
                                className={`font-mono-num text-lg font-bold ${
                                  slot.isWinner
                                    ? isThirdPlace
                                      ? 'text-[#F59E0B]'
                                      : 'text-[#10B981]'
                                    : node.status === 'PENDING' || isSkipped
                                      ? 'text-[#6E7E94]'
                                      : 'text-[#F4F7FA]'
                                }`}
                              >
                                {node.status === 'PENDING' || isSkipped ? '-' : slot.score}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Cross-Lane Drop-Route Pills + Judge Action */}
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {loserTarget && (
                          <button
                            type="button"
                            onClick={() => jumpToMatch(loserTarget.matchId)}
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition ${
                              loserTarget.matchId === 'THIRD_PLACE'
                                ? 'border-[#D97706]/45 bg-[#D97706]/12 text-[#F59E0B] hover:bg-[#D97706]/22'
                                : 'border-[#FFB020]/35 bg-[#FFB020]/10 text-[#FFB020] hover:bg-[#FFB020]/20'
                            }`}
                          >
                            <ArrowDownRight size={13} />
                            <span>
                              {zh('負者 →', 'Loser →')} {localizeRoundLabel(loserTarget, locale)}
                            </span>
                          </button>
                        )}
                        {incomingSources.map((src) => {
                          const fromNode = bracket.matches[src.matchId];
                          return (
                            <button
                              key={src.matchId}
                              type="button"
                              onClick={() => jumpToMatch(src.matchId)}
                              className="inline-flex items-center gap-1 rounded-md border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-2 py-1 text-[11px] font-medium text-[#00D4FF] transition hover:bg-[#00D4FF]/20"
                            >
                              <ArrowUpLeft size={13} />
                              <span>
                                {zh(
                                  `來自 ${fromNode ? localizeRoundLabel(fromNode, locale) : src.matchId} 敗者`,
                                  `From ${fromNode ? localizeRoundLabel(fromNode, locale) : src.matchId} loser`,
                                )}
                              </span>
                            </button>
                          );
                        })}
                        {!loserTarget && incomingSources.length === 0 && node.lane === 'LOWER' && (
                          <span className="text-[11px] text-[#FF3B5C]/85">
                            {zh('落敗即淘汰', 'Loss eliminates')}
                          </span>
                        )}
                      </div>

                      {canScore && (
                        <button
                          type="button"
                          onClick={() => onOpenMatch(node)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                            node.status === 'COMPLETED'
                              ? 'border border-white/15 bg-white/5 text-[#A6B4C8] hover:text-white'
                              : 'bg-[#00D4FF] text-[#090C10] hover:bg-[#3CE0FF]'
                          }`}
                        >
                          <Gavel size={14} weight="bold" />
                          <span>
                            {node.status === 'COMPLETED'
                              ? zh('檢視記錄', 'View Log')
                              : zh('裁判記分', 'Score Match')}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
