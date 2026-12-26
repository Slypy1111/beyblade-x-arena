import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowsLeftRight, ArrowsOutSimple, Minus, Plus, X } from '@phosphor-icons/react';
import type { BracketMatchNode, BracketState, StadiumUnit } from '@beyblade-x/domain';
import type { MatchProjection } from '@beyblade-x-arena/sync-protocol';
import { extractForfeitMeta } from '../../lib/api.ts';
import { useI18n, type AppLocale } from '../../lib/i18n.tsx';
import { makeZhText, zhLocaleText } from '../../lib/zhText.ts';
import type { BracketSlotRef, EnrichedMatchState } from '../../lib/types.ts';

interface BracketSvgDagProps {
  bracket: BracketState;
  tournamentId?: string;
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

const NODE_W = 224;
const NODE_H = 92;
const COL_GAP = 68;
const ROW_GAP = 24;
const PAD_X = 36;
const PAD_Y = 56;

interface PositionedNode {
  node: BracketMatchNode;
  x: number;
  y: number;
  col: number;
}

function shieldIcon(state: BracketMatchNode['p1ShieldState']): string {
  if (state === 'ACTIVE') return '🛡️';
  if (state === 'CONSUMED') return '💔';
  return '☠️';
}

function truncateName(name: string, max = 13): string {
  return name.length > max ? `${name.slice(0, max - 1)}…` : name;
}

function formatCompactStadiumBadge(stadium: StadiumUnit, locale: AppLocale): string {
  const numMatch = stadium.stadiumId.match(/s(\d+)$/i) ?? stadium.name.match(/(\d+)/);
  if (numMatch?.[1]) {
    return zhLocaleText(locale, `對戰中 · 賽道${numMatch[1]}`, `LIVE · T${numMatch[1]}`);
  }
  return zhLocaleText(locale, `對戰中 · ${stadium.name.slice(0, 5)}`, `LIVE · ${stadium.name.slice(0, 5)}`);
}

function localizeBracketRoundLabel(node: BracketMatchNode, locale: AppLocale): string {
  const zh = makeZhText(locale);
  const id = node.matchId;
  if (id === 'THIRD_PLACE') return zh('季軍賽 (3RD/4TH)', '3rd Place Match');
  if (id === 'GF_RESET') return zh('總決賽重置戰', 'Grand Final Reset');
  if (id === 'GF' || id === 'GF1') {
    return node.roundLabel.includes('Set 1')
      ? zh('總決賽（首局）', 'Grand Final (Set 1)')
      : zh('總決賽', 'Grand Final');
  }
  if (id === 'UF') return zh('上位決賽', 'Upper Final');
  if (id === 'LF') return zh('下位決賽', 'Lower Final');
  if (id === 'LSF') return zh('下位準決賽', 'Lower Semifinal');
  const uqf = id.match(/^UQF(\d+)$/);
  if (uqf) return zh(`上位八強 ${uqf[1]}`, `Upper QF ${uqf[1]}`);
  const us = id.match(/^US(\d+)$/);
  if (us) return zh(`上位準決賽 ${us[1]}`, `Upper SF ${us[1]}`);
  const lr = id.match(/^LR(\d+)-(\d+)$/);
  if (lr) return zh(`下位第 ${lr[1]} 輪-${lr[2]}`, `Lower R${lr[1]}-${lr[2]}`);
  if (id === 'LR1') return zh('下位首輪', 'Lower R1');
  const qf = id.match(/^QF(\d+)$/);
  if (qf) return zh(`上位資格賽 ${qf[1]}`, `Qualifying Final ${qf[1]}`);
  const ef = id.match(/^EF(\d+)$/);
  if (ef) return zh(`下位淘汰賽 ${ef[1]}`, `Elim Final ${ef[1]}`);
  const sf = id.match(/^SF(\d+)$/);
  if (sf) return zh(`準決賽 ${sf[1]}`, `Semifinal ${sf[1]}`);
  const pf = id.match(/^PF(\d+)$/);
  if (pf) return zh(`預決賽 ${pf[1]}`, `Prelim Final ${pf[1]}`);
  const se = id.match(/^SE-R(\d+)-(\d+)$/);
  if (se) return zh(`第 ${se[1]} 輪 · 場次 ${se[2]}`, `R${se[1]} · M${se[2]}`);
  const ur = id.match(/^U-R(\d+)-(\d+)$/);
  if (ur) return zh(`上位第 ${ur[1]} 輪-${ur[2]}`, `Upper R${ur[1]}-${ur[2]}`);
  const lrFull = id.match(/^L-R(\d+)-(\d+)$/);
  if (lrFull) return zh(`下位第 ${lrFull[1]} 輪-${lrFull[2]}`, `Lower R${lrFull[1]}-${lrFull[2]}`);
  return zh(node.roundLabel);
}

function formatSeedPlaceholder(
  source: BracketMatchNode['p1Source'],
  locale: AppLocale,
  isBye?: boolean,
): string {
  const zh = makeZhText(locale);
  if (isBye) return zh('輪空', 'BYE');
  if (source.type === 'SEED') return zh(`種子 #${source.seed}`, `Seed #${source.seed}`);
  if (source.type === 'LOSER_OF') return zh(`敗者 ${source.matchId}`, `Loser ${source.matchId}`);
  return zh(`勝者 ${source.matchId}`, `Winner ${source.matchId}`);
}

export function BracketSvgDag({
  bracket,
  tournamentId,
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
}: BracketSvgDagProps) {
  const { locale, t } = useI18n();
  const zh = makeZhText(locale);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [transform, setTransform] = useState({ x: 16, y: 16, scale: 0.72 });
  const transformRef = useRef(transform);
  transformRef.current = transform;

  // v9 Drag-and-Drop player slot state
  const [slotDrag, setSlotDrag] = useState<{
    pointerId: number;
    from: BracketSlotRef;
    label: string;
    startClientX: number;
    startClientY: number;
    worldX: number;
    worldY: number;
    isDragging: boolean;
    hoverTarget: BracketSlotRef | null;
  } | null>(null);
  const slotDragRef = useRef(slotDrag);
  slotDragRef.current = slotDrag;

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{
    active: boolean;
    initialDistance: number;
    worldX: number;
    worldY: number;
    origScale: number;
  }>({
    active: false,
    initialDistance: 1,
    worldX: 0,
    worldY: 0,
    origScale: 1,
  });
  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
    moved: false,
  });
  const lastAutoFitKeyRef = useRef<string | null>(null);

  const layout = useMemo(() => {
    const allNodes = bracket.matchOrder
      .map((id) => bracket.matches[id])
      .filter((m): m is BracketMatchNode => Boolean(m));

    const upper = allNodes.filter((n) => n.lane === 'UPPER');
    const lower = allNodes.filter((n) => n.lane === 'LOWER');
    const finalsMain = allNodes.filter(
      (n) => n.lane === 'FINALS' && n.matchId !== 'THIRD_PLACE',
    );
    const thirdPlaceNode = allNodes.find((n) => n.matchId === 'THIRD_PLACE') ?? null;

    const groupByRound = (list: BracketMatchNode[]) => {
      const map = new Map<number, BracketMatchNode[]>();
      for (const n of list) {
        const arr = map.get(n.round) ?? [];
        arr.push(n);
        map.set(n.round, arr);
      }
      return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
    };

    const upperRounds = groupByRound(upper);
    const lowerRounds = groupByRound(lower);
    const finalsRounds = groupByRound(finalsMain);

    // 1. Topological longest-path depth for clean left-to-right column placement
    const depthMemo = new Map<string, number>();
    const visiting = new Set<string>();
    const getDepth = (matchId: string): number => {
      const cached = depthMemo.get(matchId);
      if (cached !== undefined) return cached;
      if (visiting.has(matchId)) return 0;
      visiting.add(matchId);
      const node = bracket.matches[matchId];
      let d = 0;
      if (node) {
        for (const src of [node.p1Source, node.p2Source]) {
          if (src.type === 'WINNER_OF' || src.type === 'LOSER_OF') {
            if (bracket.matches[src.matchId]) {
              d = Math.max(d, getDepth(src.matchId) + 1);
            }
          }
        }
      }
      visiting.delete(matchId);
      depthMemo.set(matchId, d);
      return d;
    };
    for (const n of allNodes) getDepth(n.matchId);

    // 2. Assign column indices per lane
    const lowerColByRound = new Map<number, number>();
    const lowerNodeCol = new Map<string, number>();
    let prevLowerCol = -1;
    for (const [round, list] of lowerRounds) {
      const maxD = Math.max(...list.map((n) => getDepth(n.matchId)));
      const col = Math.max(maxD, prevLowerCol + 1);
      lowerColByRound.set(round, col);
      for (const n of list) lowerNodeCol.set(n.matchId, col);
      prevLowerCol = col;
    }

    const upperColByRound = new Map<number, number>();
    let prevUpperCol = -1;
    for (const [round, list] of upperRounds) {
      const maxD = Math.max(...list.map((n) => getDepth(n.matchId)));
      const col = Math.max(maxD, prevUpperCol + 1);
      upperColByRound.set(round, col);
      prevUpperCol = col;
    }

    // Align Upper columns directly before their Lower drop targets (eliminates long backward/crossing drops in 8U+8L & DE!)
    if (lower.length > 0 && bracket.format !== 'AFL_FINAL_EIGHT') {
      for (let i = upperRounds.length - 1; i >= 0; i--) {
        const [round, list] = upperRounds[i]!;
        const baseCol = upperColByRound.get(round) ?? i;
        const dropCols = list
          .map((n) => (n.loserNextMatchId ? lowerNodeCol.get(n.loserNextMatchId) : undefined))
          .filter((c): c is number => c !== undefined);
        if (dropCols.length === 0) continue;
        const minDropTarget = Math.min(...dropCols);
        const nextRoundCol =
          i < upperRounds.length - 1
            ? (upperColByRound.get(upperRounds[i + 1]![0]) ?? Infinity) - 1
            : Infinity;
        const desiredCol = Math.min(minDropTarget - 1, nextRoundCol);
        if (desiredCol > baseCol) {
          upperColByRound.set(round, desiredCol);
        }
      }
    }

    const positioned = new Map<string, PositionedNode>();

    const placeBand = (
      rounds: Array<[number, BracketMatchNode[]]>,
      colLookup: Map<number, number>,
      bandTop: number,
      maxRows: number,
      sameLane: BracketMatchNode['lane'],
    ): number => {
      const bandHeight = maxRows * NODE_H + Math.max(0, maxRows - 1) * ROW_GAP;
      let maxBottom = bandTop + bandHeight;

      for (const [round, list] of rounds) {
        const col = colLookup.get(round) ?? 0;
        const x = PAD_X + col * (NODE_W + COL_GAP);

        if (list.length === maxRows) {
          list.forEach((node, rowIdx) => {
            const y = bandTop + rowIdx * (NODE_H + ROW_GAP);
            positioned.set(node.matchId, { node, x, y, col });
            maxBottom = Math.max(maxBottom, y + NODE_H);
          });
          continue;
        }

        const totalH = list.length * NODE_H + Math.max(0, list.length - 1) * ROW_GAP;
        const fallbackStartY = bandTop + (bandHeight - totalH) / 2;

        const desiredYs = list.map((node, rowIdx) => {
          const feederYs: number[] = [];
          for (const src of [node.p1Source, node.p2Source]) {
            if (src.type === 'WINNER_OF' || src.type === 'LOSER_OF') {
              const feeder = positioned.get(src.matchId);
              if (feeder && feeder.node.lane === sameLane) {
                feederYs.push(feeder.y);
              }
            }
          }
          if (feederYs.length > 0) {
            return feederYs.reduce((a, b) => a + b, 0) / feederYs.length;
          }
          return fallbackStartY + rowIdx * (NODE_H + ROW_GAP);
        });

        // Guarantee strict non-overlapping Y spacing within column
        for (let idx = 1; idx < desiredYs.length; idx++) {
          const minAllowed = desiredYs[idx - 1]! + NODE_H + ROW_GAP;
          if (desiredYs[idx]! < minAllowed) {
            desiredYs[idx] = minAllowed;
          }
        }

        list.forEach((node, rowIdx) => {
          const y = Math.round(desiredYs[rowIdx]!);
          positioned.set(node.matchId, { node, x, y, col });
          maxBottom = Math.max(maxBottom, y + NODE_H);
        });
      }

      return maxBottom;
    };

    const maxUpperRows = Math.max(1, ...upperRounds.map(([, list]) => list.length));
    const upperBottom = placeBand(upperRounds, upperColByRound, PAD_Y, maxUpperRows, 'UPPER');

    const lowerTop = upperBottom + 76;
    const maxLowerRows = Math.max(1, ...lowerRounds.map(([, list]) => list.length));
    const lowerBottom =
      lower.length > 0
        ? placeBand(lowerRounds, lowerColByRound, lowerTop, maxLowerRows, 'LOWER')
        : upperBottom;

    const maxPreFinalsCol = Math.max(
      -1,
      ...Array.from(upperColByRound.values()),
      ...Array.from(lowerColByRound.values()),
    );
    const finalsStartCol = maxPreFinalsCol + 1;

    const totalMidY =
      lower.length > 0
        ? lowerTop - 38
        : PAD_Y + (upperBottom - PAD_Y) / 2;

    finalsRounds.forEach(([, list], idx) => {
      const col = finalsStartCol + idx;
      const x = PAD_X + col * (NODE_W + COL_GAP);
      const totalH = list.length * NODE_H + Math.max(0, list.length - 1) * ROW_GAP;
      const startY = totalMidY - totalH / 2;
      list.forEach((node, rowIdx) => {
        positioned.set(node.matchId, {
          node,
          x,
          y: Math.round(startY + rowIdx * (NODE_H + ROW_GAP)),
          col,
        });
      });
    });

    // Distinct bronze-accented Third Place node cleanly separated below Grand Finals (zero overlap!)
    let thirdPlacePos: PositionedNode | null = null;
    if (thirdPlaceNode) {
      const gfPos = positioned.get('GF') ?? positioned.get('GF1');
      const col = gfPos?.col ?? finalsStartCol;
      const x = PAD_X + col * (NODE_W + COL_GAP);
      const y = gfPos
        ? Math.round(gfPos.y + NODE_H + 74)
        : Math.round(totalMidY + NODE_H + 48);
      thirdPlacePos = { node: thirdPlaceNode, x, y, col };
      positioned.set(thirdPlaceNode.matchId, thirdPlacePos);
    }

    const totalCols = Math.max(1, finalsStartCol + Math.max(1, finalsRounds.length));
    const width = PAD_X * 2 + totalCols * NODE_W + Math.max(0, totalCols - 1) * COL_GAP;
    let contentMaxY = lower.length > 0 ? lowerBottom : upperBottom;
    for (const pos of positioned.values()) {
      contentMaxY = Math.max(contentMaxY, pos.y + NODE_H);
    }
    const height = Math.round(contentMaxY + PAD_Y);

    return {
      positioned,
      width,
      height,
      lowerTop,
      hasLower: lower.length > 0,
      maxBandRows: Math.max(maxUpperRows, lower.length > 0 ? maxLowerRows : 0),
      thirdPlacePos,
    };
  }, [bracket]);

  const computeFitTransform = useCallback(() => {
    const el = viewportRef.current;
    const cw = el?.clientWidth || 1200;
    const ch = el?.clientHeight || 560;
    const scaleX = (cw - 24) / layout.width;
    const scaleY = (ch - 24) / layout.height;
    const scale = Number(Math.max(0.24, Math.min(1.0, Math.min(scaleX, scaleY))).toFixed(3));
    const x = Math.round(Math.max(12, (cw - layout.width * scale) / 2));
    const y = Math.round(Math.max(12, (ch - layout.height * scale) / 2));
    const next = { x, y, scale };
    transformRef.current = next;
    setTransform(next);
  }, [layout.width, layout.height]);

  const bracketTournamentId =
    tournamentId ?? (bracket as BracketState & { tournamentId?: string }).tournamentId ?? '';
  const autoFitKey = `${bracketTournamentId}:${bracket.format}:${bracket.matchOrder.length}`;

  // Auto-fit ONLY on initial mount or when tournament / node count changes.
  // Intentionally omits ResizeObserver so mobile browser URL bar resizes do NOT wipe user pan/zoom.
  useEffect(() => {
    if (lastAutoFitKeyRef.current === autoFitKey) return;
    lastAutoFitKeyRef.current = autoFitKey;
    computeFitTransform();
  }, [autoFitKey, computeFitTransform]);

  // Non-passive wheel listener zooming smoothly toward the cursor position
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;
      const prev = transformRef.current;
      const zoomFactor = e.deltaY > 0 ? 0.91 : 1.1;
      const nextScale = Number(
        Math.max(0.24, Math.min(2.2, prev.scale * zoomFactor)).toFixed(3),
      );
      if (nextScale === prev.scale) return;

      const worldX = (cursorX - prev.x) / prev.scale;
      const worldY = (cursorY - prev.y) / prev.scale;
      const next = {
        x: Math.round(cursorX - worldX * nextScale),
        y: Math.round(cursorY - worldY * nextScale),
        scale: nextScale,
      };
      transformRef.current = next;
      setTransform(next);
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, []);

  const startPinchFromActivePointers = useCallback(() => {
    const el = viewportRef.current;
    const pts = Array.from(pointersRef.current.values());
    if (!el || pts.length < 2) return;
    const p1 = pts[0]!;
    const p2 = pts[1]!;
    const rect = el.getBoundingClientRect();
    const midX = (p1.x + p2.x) / 2 - rect.left;
    const midY = (p1.y + p2.y) / 2 - rect.top;
    const dist = Math.max(1, Math.hypot(p2.x - p1.x, p2.y - p1.y));
    const cur = transformRef.current;
    pinchRef.current = {
      active: true,
      initialDistance: dist,
      worldX: (midX - cur.x) / cur.scale,
      worldY: (midY - cur.y) / cur.scale,
      origScale: cur.scale,
    };
    dragRef.current.active = false;
    dragRef.current.moved = true;
  }, []);

  const releasePointer = useCallback(
    (pointerId: number, target: HTMLDivElement) => {
      pointersRef.current.delete(pointerId);
      try {
        if (target.hasPointerCapture(pointerId)) {
          target.releasePointerCapture(pointerId);
        }
      } catch {
        // Ignore if pointer already released
      }

      if (pointersRef.current.size < 2) {
        pinchRef.current.active = false;
      }

      if (pointersRef.current.size === 1) {
        const entry = Array.from(pointersRef.current.entries())[0];
        if (entry) {
          const [remId, remPt] = entry;
          const cur = transformRef.current;
          dragRef.current = {
            active: true,
            pointerId: remId,
            startX: remPt.x,
            startY: remPt.y,
            origX: cur.x,
            origY: cur.y,
            moved: true,
          };
        }
      } else if (pointersRef.current.size === 0) {
        dragRef.current.active = false;
        dragRef.current.pointerId = null;
      }
    },
    [],
  );

  const edges = useMemo(() => {
    const out: Array<{
      id: string;
      from: PositionedNode;
      to: PositionedNode;
      kind: 'WINNER' | 'DROP' | 'THIRD_PLACE';
      targetSlot: 'p1' | 'p2' | null;
      highlighted: boolean;
    }> = [];

    for (const item of layout.positioned.values()) {
      const { node } = item;
      if (node.winnerNextMatchId) {
        const target = layout.positioned.get(node.winnerNextMatchId);
        if (target) {
          out.push({
            id: `w-${node.matchId}-${target.node.matchId}`,
            from: item,
            to: target,
            kind: 'WINNER',
            targetSlot: node.winnerNextSlot,
            highlighted:
              highlightedMatchIds.has(node.matchId) &&
              highlightedMatchIds.has(target.node.matchId),
          });
        }
      }
      if (node.loserNextMatchId) {
        const target = layout.positioned.get(node.loserNextMatchId);
        if (target) {
          out.push({
            id: `d-${node.matchId}-${target.node.matchId}`,
            from: item,
            to: target,
            kind: target.node.matchId === 'THIRD_PLACE' ? 'THIRD_PLACE' : 'DROP',
            targetSlot: node.loserNextSlot,
            highlighted:
              highlightedMatchIds.has(node.matchId) &&
              highlightedMatchIds.has(target.node.matchId),
          });
        }
      }
    }
    return out;
  }, [layout, highlightedMatchIds]);

  const upperLaneTitle =
    bracket.format === 'SINGLE_ELIM'
      ? zh('單敗淘汰主賽區（落敗即止步）', 'Single Elimination Main Bracket')
      : bracket.format === 'AFL_FINAL_EIGHT'
        ? zh('上位資格賽區（首輪復活甲保護）', 'Qualifying Finals (Round 1 Shield)')
        : zh('上位復活甲區（首敗不淘汰，墜落至下位區）', 'Upper Bracket (First loss drops to Lower)');

  const lowerLaneTitle =
    bracket.format === 'AFL_FINAL_EIGHT'
      ? zh('下位淘汰與準決賽區（單敗決戰）', 'Elimination & Semifinal Lane')
      : zh('下位單敗淘汰區（再敗即止步）', 'Lower Bracket (Single Elimination)');

  const getSlotDisplayName = useCallback(
    (slot: BracketSlotRef): string => {
      const node = bracket.matches[slot.matchId];
      if (!node) return `${slot.matchId} ${slot.side}`;
      const pid = slot.side === 'P1' ? node.p1Id : node.p2Id;
      if (pid) return playerNames.get(pid) ?? pid;
      const src = slot.side === 'P1' ? node.p1Source : node.p2Source;
      const isBye = slot.side === 'P1' ? node.p1Bye : node.p2Bye;
      return `${formatSeedPlaceholder(src, locale, isBye)} (${slot.matchId})`;
    },
    [bracket.matches, playerNames, locale],
  );

  const clientToWorld = useCallback((clientX: number, clientY: number) => {
    const el = viewportRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    const cur = transformRef.current;
    return {
      x: (clientX - rect.left - cur.x) / cur.scale,
      y: (clientY - rect.top - cur.y) / cur.scale,
    };
  }, []);

  const hitTestSlot = useCallback(
    (worldX: number, worldY: number): BracketSlotRef | null => {
      for (const { node, x, y } of layout.positioned.values()) {
        if (node.status === 'SKIPPED') continue;
        if (worldX < x || worldX > x + NODE_W) continue;
        if (worldY >= y + 26 && worldY < y + 58) {
          return { matchId: node.matchId, side: 'P1' };
        }
        if (worldY >= y + 58 && worldY <= y + NODE_H) {
          return { matchId: node.matchId, side: 'P2' };
        }
      }
      return null;
    },
    [layout.positioned],
  );

  useEffect(() => {
    if (!editPairingsMode) {
      setSlotDrag(null);
    }
  }, [editPairingsMode]);

  // Window pointer listeners for reliable SVG drag-and-drop & click-to-swap fallback
  useEffect(() => {
    if (!slotDrag) return;
    const activePointerId = slotDrag.pointerId;

    const handleMove = (e: PointerEvent) => {
      if (e.pointerId !== activePointerId) return;
      const cur = slotDragRef.current;
      if (!cur) return;
      const dist = Math.hypot(e.clientX - cur.startClientX, e.clientY - cur.startClientY);
      const isDragging = cur.isDragging || dist > 6;
      const world = clientToWorld(e.clientX, e.clientY);
      const hit = isDragging ? hitTestSlot(world.x, world.y) : null;
      const hoverTarget =
        hit && !(hit.matchId === cur.from.matchId && hit.side === cur.from.side) ? hit : null;
      setSlotDrag({
        ...cur,
        isDragging,
        worldX: world.x,
        worldY: world.y,
        hoverTarget,
      });
    };

    const handleUp = (e: PointerEvent) => {
      if (e.pointerId !== activePointerId) return;
      const cur = slotDragRef.current;
      setSlotDrag(null);
      if (!cur) return;

      if (cur.isDragging) {
        if (cur.hoverTarget) {
          onSelectSwapSlot?.(null);
          onSwapSlots?.(cur.from, cur.hoverTarget);
        }
        return;
      }

      // Click-slot-A -> click-slot-B fallback
      if (!selectedSwapSlot) {
        onSelectSwapSlot?.(cur.from);
      } else if (
        selectedSwapSlot.matchId === cur.from.matchId &&
        selectedSwapSlot.side === cur.from.side
      ) {
        onSelectSwapSlot?.(null);
      } else {
        const from = selectedSwapSlot;
        onSelectSwapSlot?.(null);
        onSwapSlots?.(from, cur.from);
      }
    };

    const handleCancel = (e: PointerEvent) => {
      if (e.pointerId !== activePointerId) return;
      setSlotDrag(null);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleCancel);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleCancel);
    };
  }, [Boolean(slotDrag), slotDrag?.pointerId, clientToWorld, hitTestSlot, onSelectSwapSlot, onSwapSlots, selectedSwapSlot]);

  return (
    <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#05070B]">
      {/* Dedicated non-overlapping Header Bar (Legend + Shield Guide + Zoom/Fit Controls) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 bg-[#0B0F17] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#A6B4C8]">
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-[#00D4FF]" /> {zh('勝者晉級', 'Winner Path')}
          </span>
          {layout.hasLower && (
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 border-t border-dashed border-[#FFB020]" /> {zh('復活甲墜落路徑', 'Shield Drop Path')}
            </span>
          )}
          {layout.thirdPlacePos && (
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 border-t border-dashed border-[#D97706]" /> {zh('季軍賽席位', '3rd Place Slot')}
            </span>
          )}
          {bracket.format !== 'SINGLE_ELIM' && (
            <span className="hidden md:inline text-[11px] text-[#8B97A8]">
              {zh('🛡️ 復活甲生效 · 💔 甲已消耗 · ☠️ 單敗區', '🛡️ Shield Active · 💔 Broken · ☠️ Elim')}
            </span>
          )}
          <span className="hidden xl:inline text-[#6E7E94]">
            {zh('拖曳平移 · 雙指捏合 / 滾輪縮放 · 點擊場次開啟裁判記分', 'Drag to pan · Pinch / Wheel to zoom · Click match to score')}
          </span>
        </div>

        <div className="flex items-center gap-1 rounded-full border border-white/12 bg-[#05070B] p-0.5">
          <button
            type="button"
            onClick={() =>
              setTransform((t) => {
                const next = {
                  ...t,
                  scale: Math.min(2.2, Number((t.scale + 0.14).toFixed(2))),
                };
                transformRef.current = next;
                return next;
              })
            }
            className="rounded-full p-1.5 text-[#A6B4C8] hover:bg-white/10 hover:text-white"
            title={zh('放大', 'Zoom In')}
            aria-label={zh('放大淘汰樹', 'Zoom In Bracket')}
          >
            <Plus size={14} weight="bold" />
          </button>
          <button
            type="button"
            onClick={() =>
              setTransform((t) => {
                const next = {
                  ...t,
                  scale: Math.max(0.24, Number((t.scale - 0.14).toFixed(2))),
                };
                transformRef.current = next;
                return next;
              })
            }
            className="rounded-full p-1.5 text-[#A6B4C8] hover:bg-white/10 hover:text-white"
            title={zh('縮小', 'Zoom Out')}
            aria-label={zh('縮小淘汰樹', 'Zoom Out Bracket')}
          >
            <Minus size={14} weight="bold" />
          </button>
          <button
            type="button"
            onClick={computeFitTransform}
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-mono-num text-[#00D4FF] hover:bg-[#00D4FF]/15"
            title={zh('自動縮放以完整顯示淘汰樹', 'Fit full bracket to viewport')}
          >
            <ArrowsOutSimple size={13} weight="bold" />
            <span>{zh('自適應', 'Fit')} ({Math.round(transform.scale * 100)}%)</span>
          </button>
        </div>
      </div>

      {/* v9 Edit Pairings Helper Banner */}
      {editPairingsMode && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#FFB020]/35 bg-[#FFB020]/12 px-4 py-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-[#FDE68A]">
            <ArrowsLeftRight size={15} weight="bold" className="shrink-0 text-[#FFB020]" />
            <span>
              {selectedSwapSlot
                ? t('ops.swapHintSelected', { name: getSlotDisplayName(selectedSwapSlot) })
                : t('ops.swapHintDesktop')}
            </span>
          </div>
          {selectedSwapSlot && (
            <button
              type="button"
              onClick={() => onSelectSwapSlot?.(null)}
              className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/50 bg-[#05070B] px-2.5 py-0.5 text-[11px] font-bold text-[#FFB020] hover:bg-[#FFB020]/20"
            >
              <X size={12} weight="bold" />
              <span>{t('ops.swapClearBtn')}</span>
            </button>
          )}
        </div>
      )}

      {/* SVG Viewport */}
      <div
        ref={viewportRef}
        className={`${
          layout.hasLower && layout.maxBandRows >= 4
            ? 'h-[540px] sm:h-[620px]'
            : 'h-[480px] sm:h-[540px]'
        } w-full cursor-grab active:cursor-grabbing touch-none select-none`}
        onPointerDown={(e) => {
          pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

          if (pointersRef.current.size >= 2) {
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Ignore capture failures
            }
            startPinchFromActivePointers();
            return;
          }

          const cur = transformRef.current;
          dragRef.current = {
            active: true,
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            origX: cur.x,
            origY: cur.y,
            moved: false,
          };
        }}
        onPointerMove={(e) => {
          if (!pointersRef.current.has(e.pointerId)) return;
          pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

          if (pointersRef.current.size >= 2) {
            if (!pinchRef.current.active) {
              startPinchFromActivePointers();
            }
            const el = viewportRef.current;
            const pts = Array.from(pointersRef.current.values());
            if (!el || pts.length < 2) return;
            const p1 = pts[0]!;
            const p2 = pts[1]!;
            const rect = el.getBoundingClientRect();
            const curMidX = (p1.x + p2.x) / 2 - rect.left;
            const curMidY = (p1.y + p2.y) / 2 - rect.top;
            const curDist = Math.max(1, Math.hypot(p2.x - p1.x, p2.y - p1.y));
            const ratio = curDist / pinchRef.current.initialDistance;
            const nextScale = Number(
              Math.max(0.24, Math.min(2.2, pinchRef.current.origScale * ratio)).toFixed(3),
            );
            const next = {
              x: Math.round(curMidX - pinchRef.current.worldX * nextScale),
              y: Math.round(curMidY - pinchRef.current.worldY * nextScale),
              scale: nextScale,
            };
            transformRef.current = next;
            setTransform(next);
            return;
          }

          if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
          const dx = e.clientX - dragRef.current.startX;
          const dy = e.clientY - dragRef.current.startY;
          if (!dragRef.current.moved && Math.hypot(dx, dy) > 8) {
            dragRef.current.moved = true;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Ignore capture failures
            }
          }
          if (!dragRef.current.moved) return;
          const next = {
            ...transformRef.current,
            x: dragRef.current.origX + dx,
            y: dragRef.current.origY + dy,
          };
          transformRef.current = next;
          setTransform(next);
        }}
        onPointerUp={(e) => {
          releasePointer(e.pointerId, e.currentTarget);
        }}
        onPointerCancel={(e) => {
          releasePointer(e.pointerId, e.currentTarget);
        }}
      >
        <svg className="h-full w-full" role="img" aria-label={zh('淘汰賽全局拓撲樹', 'Tournament Bracket Topology Tree')}>
          <defs>
            <marker
              id="arrow-cyan"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#00D4FF" />
            </marker>
            <marker
              id="arrow-amber"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#FFB020" />
            </marker>
            <marker
              id="arrow-bronze"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#D97706" />
            </marker>
          </defs>

          <g transform={`translate(${transform.x}, ${transform.y}) scale(${transform.scale})`}>
            {/* Lane Swimlane Headers */}
            <text
              x={PAD_X}
              y={30}
              fill="#00D4FF"
              fontSize="13"
              fontWeight="700"
              fontFamily="Noto Sans TC, sans-serif"
            >
              {upperLaneTitle}
            </text>
            {layout.hasLower && (
              <>
                <line
                  x1={PAD_X}
                  y1={layout.lowerTop - 42}
                  x2={layout.width - PAD_X}
                  y2={layout.lowerTop - 42}
                  stroke="rgba(255,255,255,0.09)"
                  strokeDasharray="6 6"
                />
                <text
                  x={PAD_X}
                  y={layout.lowerTop - 18}
                  fill="#FF6B84"
                  fontSize="13"
                  fontWeight="700"
                  fontFamily="Noto Sans TC, sans-serif"
                >
                  {lowerLaneTitle}
                </text>
              </>
            )}

            {/* Bronze accent label directly above THIRD_PLACE node */}
            {layout.thirdPlacePos && (
              <>
                <line
                  x1={layout.thirdPlacePos.x}
                  y1={layout.thirdPlacePos.y - 34}
                  x2={layout.thirdPlacePos.x + NODE_W}
                  y2={layout.thirdPlacePos.y - 34}
                  stroke="rgba(217,119,6,0.45)"
                  strokeDasharray="4 4"
                />
                <text
                  x={layout.thirdPlacePos.x}
                  y={layout.thirdPlacePos.y - 12}
                  fill="#F59E0B"
                  fontSize="12"
                  fontWeight="700"
                  fontFamily="Noto Sans TC, sans-serif"
                >
                  🥉 {zh('季軍賽 · 第 3 / 4 名決賽', '3rd Place Match · 3rd / 4th')}
                </text>
              </>
            )}

            {/* Edges */}
            {edges.map((edge) => {
              const x1 = edge.from.x + NODE_W;
              const y1 = edge.from.y + NODE_H / 2;
              const x2 = edge.to.x;
              const y2Base = edge.to.y + NODE_H / 2;
              const slotOffset =
                edge.targetSlot === 'p1' ? -14 : edge.targetSlot === 'p2' ? 14 : 0;
              const y2 = edge.kind === 'WINNER' ? y2Base : y2Base + slotOffset;
              const dx = Math.max(24, x2 - x1);
              const ctrl = Math.min(54, dx * 0.45);
              const midX = x1 + dx / 2;

              const d =
                edge.kind === 'WINNER'
                  ? `M ${x1} ${y1} H ${midX} V ${y2Base} H ${x2}`
                  : `M ${x1} ${y1 + 14} C ${x1 + ctrl} ${y1 + 14}, ${x2 - ctrl} ${y2}, ${x2} ${y2}`;

              const dimmed =
                selectedPlayerId !== null && highlightedMatchIds.size > 0 && !edge.highlighted;

              const strokeColor =
                edge.kind === 'THIRD_PLACE'
                  ? '#D97706'
                  : edge.kind === 'DROP'
                    ? '#FFB020'
                    : '#00D4FF';

              const markerEnd =
                edge.kind === 'THIRD_PLACE'
                  ? 'url(#arrow-bronze)'
                  : edge.kind === 'DROP'
                    ? 'url(#arrow-amber)'
                    : 'url(#arrow-cyan)';

              return (
                <path
                  key={edge.id}
                  d={d}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={edge.highlighted ? 2.6 : edge.kind === 'WINNER' ? 1.7 : 1.45}
                  strokeDasharray={edge.kind === 'WINNER' ? undefined : '5 4'}
                  opacity={dimmed ? 0.14 : edge.kind === 'WINNER' ? 0.78 : 0.68}
                  markerEnd={markerEnd}
                />
              );
            })}

            {/* Match Nodes */}
            {Array.from(layout.positioned.values()).map(({ node, x, y }) => {
              const proj = projectionsByMatchId.get(node.matchId);
              const stadium = stadiumByMatchId.get(node.matchId);
              const isHighlighted = highlightedMatchIds.has(node.matchId);
              const dimmed =
                selectedPlayerId !== null && highlightedMatchIds.size > 0 && !isHighlighted;
              const isSkipped = node.status === 'SKIPPED';
              const isThirdPlace = node.matchId === 'THIRD_PLACE';

              const p1Label = node.p1Id
                ? truncateName(playerNames.get(node.p1Id) ?? node.p1Id)
                : formatSeedPlaceholder(node.p1Source, locale, node.p1Bye);

              const p2Label = node.p2Id
                ? truncateName(playerNames.get(node.p2Id) ?? node.p2Id)
                : formatSeedPlaceholder(node.p2Source, locale, node.p2Bye);

              const p1Win = node.winnerId !== null && node.winnerId === node.p1Id;
              const p2Win = node.winnerId !== null && node.winnerId === node.p2Id;
              const serverState = matchStates[node.matchId];
              const p1Score = proj?.scoreP1 ?? serverState?.p1Score ?? 0;
              const p2Score = proj?.scoreP2 ?? serverState?.p2Score ?? 0;
              const isForfeit = Boolean(
                extractForfeitMeta(node).isForfeit || extractForfeitMeta(serverState).isForfeit,
              );

              const localizedRound = localizeBracketRoundLabel(node, locale);
              const shortTag = isThirdPlace ? '3RD' : node.matchId;
              const headerTitle = `${shortTag} · ${truncateName(localizedRound, stadium || isForfeit ? 8 : 13)}`;

              const isP1Selected =
                editPairingsMode &&
                selectedSwapSlot?.matchId === node.matchId &&
                selectedSwapSlot.side === 'P1';
              const isP2Selected =
                editPairingsMode &&
                selectedSwapSlot?.matchId === node.matchId &&
                selectedSwapSlot.side === 'P2';
              const isP1Hover =
                editPairingsMode &&
                Boolean(slotDrag?.isDragging) &&
                slotDrag?.hoverTarget?.matchId === node.matchId &&
                slotDrag.hoverTarget.side === 'P1';
              const isP2Hover =
                editPairingsMode &&
                Boolean(slotDrag?.isDragging) &&
                slotDrag?.hoverTarget?.matchId === node.matchId &&
                slotDrag.hoverTarget.side === 'P2';
              const isP1DragSource =
                Boolean(slotDrag?.isDragging) &&
                slotDrag?.from.matchId === node.matchId &&
                slotDrag.from.side === 'P1';
              const isP2DragSource =
                Boolean(slotDrag?.isDragging) &&
                slotDrag?.from.matchId === node.matchId &&
                slotDrag.from.side === 'P2';

              const borderStroke = isHighlighted
                ? '#00D4FF'
                : editPairingsMode && (isP1Selected || isP2Selected || isP1Hover || isP2Hover)
                  ? '#FFB020'
                  : isThirdPlace
                    ? '#D97706'
                    : node.isConditionalReset
                      ? '#FFB020'
                      : stadium
                        ? '#FFB020'
                        : node.status === 'COMPLETED'
                          ? 'rgba(16,185,129,0.55)'
                          : 'rgba(255,255,255,0.14)';

              const cardFill = isThirdPlace ? '#191410' : '#11161F';
              const headerFill = isThirdPlace
                ? 'rgba(217,119,6,0.16)'
                : 'rgba(255,255,255,0.035)';

              const startSlotInteraction = (
                e: React.PointerEvent<SVGGElement>,
                side: 'P1' | 'P2',
                label: string,
              ) => {
                if (!editPairingsMode || isSkipped) return;
                e.stopPropagation();
                const world = clientToWorld(e.clientX, e.clientY);
                setSlotDrag({
                  pointerId: e.pointerId,
                  from: { matchId: node.matchId, side },
                  label,
                  startClientX: e.clientX,
                  startClientY: e.clientY,
                  worldX: world.x,
                  worldY: world.y,
                  isDragging: false,
                  hoverTarget: null,
                });
              };

              return (
                <g
                  key={node.matchId}
                  transform={`translate(${x}, ${y})`}
                  opacity={dimmed ? 0.3 : isSkipped ? 0.45 : 1}
                  className={editPairingsMode ? 'cursor-default' : 'cursor-pointer'}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (editPairingsMode) return;
                    if (!dragRef.current.moved && node.p1Id && node.p2Id && !isSkipped) {
                      onOpenMatch(node);
                    }
                  }}
                >
                  <rect
                    width={NODE_W}
                    height={NODE_H}
                    rx="11"
                    fill={cardFill}
                    stroke={borderStroke}
                    strokeWidth={isHighlighted ? 2.2 : isThirdPlace ? 1.6 : 1.2}
                    strokeDasharray={node.isConditionalReset ? '5 4' : undefined}
                  />
                  {/* Header strip */}
                  <rect width={NODE_W} height="24" rx="11" fill={headerFill} />
                  <text
                    x="10"
                    y="16"
                    fill={
                      isThirdPlace
                        ? '#F59E0B'
                        : node.isConditionalReset
                          ? '#FFB020'
                          : '#A6B4C8'
                    }
                    fontSize="10.5"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, Noto Sans TC, sans-serif"
                  >
                    {headerTitle}
                  </text>
                  {isForfeit && (
                    <g transform={`translate(${NODE_W - 42}, 4)`}>
                      <rect
                        width="35"
                        height="16"
                        rx="8"
                        fill="rgba(255,59,92,0.22)"
                        stroke="rgba(255,59,92,0.65)"
                        strokeWidth="1"
                      />
                      <text
                        x="17.5"
                        y="11.5"
                        textAnchor="middle"
                        fill="#FF8CA0"
                        fontSize="9"
                        fontWeight="800"
                        fontFamily="JetBrains Mono, sans-serif"
                      >
                        W.O.
                      </text>
                    </g>
                  )}
                  {stadium && !isForfeit && (
                    <text
                      x={NODE_W - 8}
                      y="16"
                      textAnchor="end"
                      fill="#FFB020"
                      fontSize="9.5"
                      fontWeight="700"
                      fontFamily="Noto Sans TC, sans-serif"
                    >
                      {formatCompactStadiumBadge(stadium, locale)}
                    </text>
                  )}

                  {/* P1 row */}
                  <line x1="8" y1="26" x2={NODE_W - 8} y2="26" stroke="rgba(255,255,255,0.07)" />
                  <g
                    className={editPairingsMode && !isSkipped ? 'cursor-grab active:cursor-grabbing' : undefined}
                    opacity={isP1DragSource ? 0.35 : 1}
                    onPointerDown={(e) => startSlotInteraction(e, 'P1', p1Label)}
                  >
                    {editPairingsMode && !isSkipped && (
                      <rect
                        x="4"
                        y="28"
                        width={NODE_W - 8}
                        height="28"
                        rx="7"
                        fill={
                          isP1Hover
                            ? 'rgba(0,212,255,0.22)'
                            : isP1Selected
                              ? 'rgba(255,176,32,0.2)'
                              : 'rgba(255,255,255,0.025)'
                        }
                        stroke={
                          isP1Hover
                            ? '#00D4FF'
                            : isP1Selected
                              ? '#FFB020'
                              : 'rgba(255,176,32,0.32)'
                        }
                        strokeWidth={isP1Hover || isP1Selected ? 2 : 1}
                        strokeDasharray={isP1Hover ? '4 2' : isP1Selected ? undefined : '3 3'}
                      />
                    )}
                    <text
                      x="10"
                      y="47"
                      fill={p1Win ? '#10B981' : node.p1Id === selectedPlayerId ? '#00D4FF' : '#F4F7FA'}
                      fontSize="12"
                      fontWeight={p1Win || node.p1Id === selectedPlayerId ? '700' : '500'}
                    >
                      {shieldIcon(node.p1ShieldState)} {p1Label}
                    </text>
                    <text
                      x={NODE_W - 10}
                      y="47"
                      textAnchor="end"
                      fill={editPairingsMode ? '#FFB020' : p1Win ? '#10B981' : '#A6B4C8'}
                      fontSize={editPairingsMode ? '11' : '12.5'}
                      fontWeight="700"
                      fontFamily="JetBrains Mono, sans-serif"
                    >
                      {editPairingsMode && !isSkipped
                        ? '⇄'
                        : node.status === 'PENDING' || isSkipped
                          ? '-'
                          : p1Score}
                    </text>
                  </g>

                  {/* P2 row */}
                  <line x1="8" y1="58" x2={NODE_W - 8} y2="58" stroke="rgba(255,255,255,0.06)" />
                  <g
                    className={editPairingsMode && !isSkipped ? 'cursor-grab active:cursor-grabbing' : undefined}
                    opacity={isP2DragSource ? 0.35 : 1}
                    onPointerDown={(e) => startSlotInteraction(e, 'P2', p2Label)}
                  >
                    {editPairingsMode && !isSkipped && (
                      <rect
                        x="4"
                        y="60"
                        width={NODE_W - 8}
                        height="28"
                        rx="7"
                        fill={
                          isP2Hover
                            ? 'rgba(0,212,255,0.22)'
                            : isP2Selected
                              ? 'rgba(255,176,32,0.2)'
                              : 'rgba(255,255,255,0.025)'
                        }
                        stroke={
                          isP2Hover
                            ? '#00D4FF'
                            : isP2Selected
                              ? '#FFB020'
                              : 'rgba(255,176,32,0.32)'
                        }
                        strokeWidth={isP2Hover || isP2Selected ? 2 : 1}
                        strokeDasharray={isP2Hover ? '4 2' : isP2Selected ? undefined : '3 3'}
                      />
                    )}
                    <text
                      x="10"
                      y="79"
                      fill={p2Win ? '#10B981' : node.p2Id === selectedPlayerId ? '#00D4FF' : '#F4F7FA'}
                      fontSize="12"
                      fontWeight={p2Win || node.p2Id === selectedPlayerId ? '700' : '500'}
                    >
                      {shieldIcon(node.p2ShieldState)} {p2Label}
                    </text>
                    <text
                      x={NODE_W - 10}
                      y="79"
                      textAnchor="end"
                      fill={editPairingsMode ? '#FFB020' : p2Win ? '#10B981' : '#A6B4C8'}
                      fontSize={editPairingsMode ? '11' : '12.5'}
                      fontWeight="700"
                      fontFamily="JetBrains Mono, sans-serif"
                    >
                      {editPairingsMode && !isSkipped
                        ? '⇄'
                        : node.status === 'PENDING' || isSkipped
                          ? '-'
                          : p2Score}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* Floating Ghost Label while dragging a player slot */}
            {slotDrag?.isDragging && (
              <g
                transform={`translate(${Math.round(slotDrag.worldX - 96)}, ${Math.round(slotDrag.worldY - 18)})`}
                pointerEvents="none"
              >
                <rect
                  width="192"
                  height="34"
                  rx="17"
                  fill="#0B1320"
                  stroke={slotDrag.hoverTarget ? '#00D4FF' : '#FFB020'}
                  strokeWidth="2.2"
                />
                <text
                  x="96"
                  y="21"
                  textAnchor="middle"
                  fill="#F4F7FA"
                  fontSize="12"
                  fontWeight="700"
                  fontFamily="Noto Sans TC, sans-serif"
                >
                  ⇄ {truncateName(slotDrag.label, 14)}
                </text>
              </g>
            )}
          </g>
        </svg>
      </div>
    </div>
  );
}
