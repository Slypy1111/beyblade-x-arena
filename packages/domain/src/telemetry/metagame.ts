import { DEFAULT_PART_CATALOG, type PartCatalogMap } from '../parts/catalog.js';
import { getCanonicalComboSignature } from '../parts/validator.js';
import {
  FINISH_POINTS,
  type ActiveBoutRecord,
  type DeckSnapshot,
  type FinishType,
} from '../ledger/types.js';
import { wilsonScoreLowerBound } from './wilson.js';

export type TelemetryPhaseSegment = 'SWISS' | 'TOPCUT' | 'ALL';

export interface TelemetryMatchRecord {
  matchId: string;
  phase: 'SWISS' | 'TOPCUT';
  p1Id: string;
  p2Id: string;
  p1DeckSnapshotId: string;
  p2DeckSnapshotId: string;
  winnerId: string;
  bouts: readonly ActiveBoutRecord[];
}

export type FinishDistribution = Record<FinishType, number>;

export interface ComboTelemetryEntry {
  canonicalSignature: string;
  usageCount: number; // number of deck slots in segment containing this combo
  usageShare: number;
  boutWins: number;
  boutLosses: number;
  totalBouts: number;
  winRate: number;
  wilsonLower95: number;
  finishCounts: FinishDistribution;
  finishShares: FinishDistribution;
  avgPointsPerWin: number;
  swissPlayers: number;
  topCutPlayers: number;
  topCutConversionRate: number;
}

export interface PartTelemetryEntry {
  canonicalMoldId: string;
  usageCount: number;
  usageShare: number;
  boutWins: number;
  boutLosses: number;
  totalBouts: number;
  winRate: number;
  wilsonLower95: number;
  finishCounts: FinishDistribution;
  swissPlayers: number;
  topCutPlayers: number;
  topCutConversionRate: number;
}

export interface MatchupCell {
  comboA: string;
  comboB: string;
  wins: number;
  losses: number;
  total: number;
  winRate: number;
  wilsonLower95: number;
  finishCounts: FinishDistribution;
}

export interface SegmentTelemetryReport {
  segment: TelemetryPhaseSegment;
  totalSnapshots: number;
  totalDeckSlots: number;
  totalMatches: number;
  totalBouts: number;
  globalFinishCounts: FinishDistribution;
  globalFinishShares: FinishDistribution;
  combos: ComboTelemetryEntry[];
  parts: PartTelemetryEntry[];
  matchupMatrix: Record<string, Record<string, MatchupCell>>;
}

export interface MetagameTelemetryReport {
  swiss: SegmentTelemetryReport;
  topCut: SegmentTelemetryReport;
  all: SegmentTelemetryReport;
}

function emptyFinishes(): FinishDistribution {
  return { SPIN: 0, OVER: 0, BURST: 0, XTREME: 0 };
}

function finishSharesOf(counts: FinishDistribution): FinishDistribution {
  const total = counts.SPIN + counts.OVER + counts.BURST + counts.XTREME;
  if (total === 0) return emptyFinishes();
  return {
    SPIN: counts.SPIN / total,
    OVER: counts.OVER / total,
    BURST: counts.BURST / total,
    XTREME: counts.XTREME / total,
  };
}

interface ResolvedSnapshotSlots {
  snapshot: DeckSnapshot;
  slotSignatures: [string, string, string];
  slotMolds: [string[], string[], string[]];
}

function resolveSnapshot(
  snap: DeckSnapshot,
  catalog: PartCatalogMap,
): ResolvedSnapshotSlots {
  const sigs: string[] = [];
  const molds: string[][] = [];

  for (let i = 0; i < 3; i++) {
    const slot = snap.slots[i]!;
    const resolvedParts = slot.partIds
      .map((id) => catalog.get(id))
      .filter((p) => p !== undefined);
    const sig =
      snap.canonicalSignatures[i] ??
      getCanonicalComboSignature(resolvedParts);
    sigs.push(sig);
    molds.push(resolvedParts.map((p) => p.canonicalMoldId));
  }

  return {
    snapshot: snap,
    slotSignatures: [sigs[0]!, sigs[1]!, sigs[2]!],
    slotMolds: [molds[0]!, molds[1]!, molds[2]!],
  };
}

function buildSegmentReport(params: {
  segment: TelemetryPhaseSegment;
  snapshots: readonly ResolvedSnapshotSlots[];
  matches: readonly TelemetryMatchRecord[];
  snapshotMap: ReadonlyMap<string, ResolvedSnapshotSlots>;
  swissComboPlayers: ReadonlyMap<string, ReadonlySet<string>>;
  topCutComboPlayers: ReadonlyMap<string, ReadonlySet<string>>;
  swissPartPlayers: ReadonlyMap<string, ReadonlySet<string>>;
  topCutPartPlayers: ReadonlyMap<string, ReadonlySet<string>>;
}): SegmentTelemetryReport {
  const {
    segment,
    snapshots,
    matches,
    snapshotMap,
    swissComboPlayers,
    topCutComboPlayers,
    swissPartPlayers,
    topCutPartPlayers,
  } = params;

  const comboUsage = new Map<string, number>();
  const partUsage = new Map<string, number>();
  const totalDeckSlots = snapshots.length * 3;

  for (const rs of snapshots) {
    for (let i = 0; i < 3; i++) {
      const sig = rs.slotSignatures[i]!;
      comboUsage.set(sig, (comboUsage.get(sig) ?? 0) + 1);
      for (const mold of rs.slotMolds[i]!) {
        partUsage.set(mold, (partUsage.get(mold) ?? 0) + 1);
      }
    }
  }

  const comboStats = new Map<
    string,
    { wins: number; losses: number; finishes: FinishDistribution; pointsWon: number }
  >();
  const partStats = new Map<
    string,
    { wins: number; losses: number; finishes: FinishDistribution }
  >();
  const h2h = new Map<
    string,
    Map<string, { wins: number; losses: number; finishes: FinishDistribution }>
  >();

  const ensureCombo = (sig: string) => {
    let entry = comboStats.get(sig);
    if (!entry) {
      entry = { wins: 0, losses: 0, finishes: emptyFinishes(), pointsWon: 0 };
      comboStats.set(sig, entry);
    }
    return entry;
  };
  const ensurePart = (mold: string) => {
    let entry = partStats.get(mold);
    if (!entry) {
      entry = { wins: 0, losses: 0, finishes: emptyFinishes() };
      partStats.set(mold, entry);
    }
    return entry;
  };
  const ensureH2H = (a: string, b: string) => {
    let row = h2h.get(a);
    if (!row) {
      row = new Map();
      h2h.set(a, row);
    }
    let cell = row.get(b);
    if (!cell) {
      cell = { wins: 0, losses: 0, finishes: emptyFinishes() };
      row.set(b, cell);
    }
    return cell;
  };

  const globalFinishCounts = emptyFinishes();
  let totalBouts = 0;

  for (const match of matches) {
    const snap1 = snapshotMap.get(match.p1DeckSnapshotId);
    const snap2 = snapshotMap.get(match.p2DeckSnapshotId);
    if (!snap1 || !snap2) continue;

    for (const bout of match.bouts) {
      totalBouts += 1;
      globalFinishCounts[bout.finishType] += 1;

      const c1 = snap1.slotSignatures[bout.p1Slot - 1]!;
      const c2 = snap2.slotSignatures[bout.p2Slot - 1]!;
      const m1 = snap1.slotMolds[bout.p1Slot - 1]!;
      const m2 = snap2.slotMolds[bout.p2Slot - 1]!;

      const pts = FINISH_POINTS[bout.finishType];
      const winnerCombo = bout.winnerSide === 'P1' ? c1 : c2;
      const loserCombo = bout.winnerSide === 'P1' ? c2 : c1;
      const winnerMolds = bout.winnerSide === 'P1' ? m1 : m2;
      const loserMolds = bout.winnerSide === 'P1' ? m2 : m1;

      const wc = ensureCombo(winnerCombo);
      wc.wins += 1;
      wc.finishes[bout.finishType] += 1;
      wc.pointsWon += pts;

      const lc = ensureCombo(loserCombo);
      lc.losses += 1;

      for (const mold of winnerMolds) {
        const ps = ensurePart(mold);
        ps.wins += 1;
        ps.finishes[bout.finishType] += 1;
      }
      for (const mold of loserMolds) {
        const ps = ensurePart(mold);
        ps.losses += 1;
      }

      // Antisymmetric matchup matrix (skip mirror if winnerCombo === loserCombo? Record both sides symmetrically!)
      const winCell = ensureH2H(winnerCombo, loserCombo);
      winCell.wins += 1;
      winCell.finishes[bout.finishType] += 1;

      const loseCell = ensureH2H(loserCombo, winnerCombo);
      loseCell.losses += 1;
    }
  }

  const allCombos = new Set<string>([...comboUsage.keys(), ...comboStats.keys()]);
  const combos: ComboTelemetryEntry[] = [...allCombos]
    .map((sig) => {
      const usageCount = comboUsage.get(sig) ?? 0;
      const st = comboStats.get(sig) ?? {
        wins: 0,
        losses: 0,
        finishes: emptyFinishes(),
        pointsWon: 0,
      };
      const total = st.wins + st.losses;
      const swissPlayers = swissComboPlayers.get(sig)?.size ?? 0;
      const topCutPlayers = topCutComboPlayers.get(sig)?.size ?? 0;
      return {
        canonicalSignature: sig,
        usageCount,
        usageShare: totalDeckSlots > 0 ? usageCount / totalDeckSlots : 0,
        boutWins: st.wins,
        boutLosses: st.losses,
        totalBouts: total,
        winRate: total > 0 ? st.wins / total : 0,
        wilsonLower95: wilsonScoreLowerBound(st.wins, total),
        finishCounts: st.finishes,
        finishShares: finishSharesOf(st.finishes),
        avgPointsPerWin: st.wins > 0 ? st.pointsWon / st.wins : 0,
        swissPlayers,
        topCutPlayers,
        topCutConversionRate: swissPlayers > 0 ? topCutPlayers / swissPlayers : 0,
      };
    })
    .sort((a, b) => {
      if (b.wilsonLower95 !== a.wilsonLower95) return b.wilsonLower95 - a.wilsonLower95;
      if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
      return a.canonicalSignature.localeCompare(b.canonicalSignature);
    });

  const allParts = new Set<string>([...partUsage.keys(), ...partStats.keys()]);
  const parts: PartTelemetryEntry[] = [...allParts]
    .map((mold) => {
      const usageCount = partUsage.get(mold) ?? 0;
      const st = partStats.get(mold) ?? { wins: 0, losses: 0, finishes: emptyFinishes() };
      const total = st.wins + st.losses;
      const swissPlayers = swissPartPlayers.get(mold)?.size ?? 0;
      const topCutPlayers = topCutPartPlayers.get(mold)?.size ?? 0;
      return {
        canonicalMoldId: mold,
        usageCount,
        usageShare: totalDeckSlots > 0 ? usageCount / totalDeckSlots : 0,
        boutWins: st.wins,
        boutLosses: st.losses,
        totalBouts: total,
        winRate: total > 0 ? st.wins / total : 0,
        wilsonLower95: wilsonScoreLowerBound(st.wins, total),
        finishCounts: st.finishes,
        swissPlayers,
        topCutPlayers,
        topCutConversionRate: swissPlayers > 0 ? topCutPlayers / swissPlayers : 0,
      };
    })
    .sort((a, b) => {
      if (b.wilsonLower95 !== a.wilsonLower95) return b.wilsonLower95 - a.wilsonLower95;
      if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
      return a.canonicalMoldId.localeCompare(b.canonicalMoldId);
    });

  const matchupMatrix: Record<string, Record<string, MatchupCell>> = {};
  for (const [comboA, row] of h2h.entries()) {
    const outRow: Record<string, MatchupCell> = {};
    for (const [comboB, cell] of row.entries()) {
      const total = cell.wins + cell.losses;
      outRow[comboB] = {
        comboA,
        comboB,
        wins: cell.wins,
        losses: cell.losses,
        total,
        winRate: total > 0 ? cell.wins / total : 0,
        wilsonLower95: wilsonScoreLowerBound(cell.wins, total),
        finishCounts: cell.finishes,
      };
    }
    matchupMatrix[comboA] = outRow;
  }

  return {
    segment,
    totalSnapshots: snapshots.length,
    totalDeckSlots,
    totalMatches: matches.length,
    totalBouts,
    globalFinishCounts,
    globalFinishShares: finishSharesOf(globalFinishCounts),
    combos,
    parts,
    matchupMatrix,
  };
}

/**
 * Computes automated Swiss vs Top Cut segmented metagame telemetry from immutable deck snapshots
 * and event-sourced match bout logs.
 */
export function computeMetagameReport(params: {
  snapshots: readonly DeckSnapshot[];
  matches: readonly TelemetryMatchRecord[];
  catalog?: PartCatalogMap;
}): MetagameTelemetryReport {
  const catalog = params.catalog ?? DEFAULT_PART_CATALOG;
  const resolved = params.snapshots.map((s) => resolveSnapshot(s, catalog));
  const snapshotMap = new Map<string, ResolvedSnapshotSlots>();
  for (const r of resolved) {
    snapshotMap.set(r.snapshot.snapshotId, r);
  }

  const swissSnaps = resolved.filter((r) => r.snapshot.phase === 'PHASE_1_SWISS');
  const topCutSnaps = resolved.filter((r) => r.snapshot.phase === 'PHASE_2_TOPCUT');

  // Track unique players per combo and part in Swiss vs Top Cut for Top Cut Conversion Rate
  const swissComboPlayers = new Map<string, Set<string>>();
  const topCutComboPlayers = new Map<string, Set<string>>();
  const swissPartPlayers = new Map<string, Set<string>>();
  const topCutPartPlayers = new Map<string, Set<string>>();

  const addPlayer = (map: Map<string, Set<string>>, key: string, playerId: string) => {
    let set = map.get(key);
    if (!set) {
      set = new Set();
      map.set(key, set);
    }
    set.add(playerId);
  };

  for (const rs of swissSnaps) {
    for (let i = 0; i < 3; i++) {
      addPlayer(swissComboPlayers, rs.slotSignatures[i]!, rs.snapshot.playerId);
      for (const m of rs.slotMolds[i]!) addPlayer(swissPartPlayers, m, rs.snapshot.playerId);
    }
  }
  for (const rs of topCutSnaps) {
    for (let i = 0; i < 3; i++) {
      addPlayer(topCutComboPlayers, rs.slotSignatures[i]!, rs.snapshot.playerId);
      for (const m of rs.slotMolds[i]!) addPlayer(topCutPartPlayers, m, rs.snapshot.playerId);
    }
  }

  const swissMatches = params.matches.filter((m) => m.phase === 'SWISS');
  const topCutMatches = params.matches.filter((m) => m.phase === 'TOPCUT');

  return {
    swiss: buildSegmentReport({
      segment: 'SWISS',
      snapshots: swissSnaps,
      matches: swissMatches,
      snapshotMap,
      swissComboPlayers,
      topCutComboPlayers,
      swissPartPlayers,
      topCutPartPlayers,
    }),
    topCut: buildSegmentReport({
      segment: 'TOPCUT',
      snapshots: topCutSnaps,
      matches: topCutMatches,
      snapshotMap,
      swissComboPlayers,
      topCutComboPlayers,
      swissPartPlayers,
      topCutPartPlayers,
    }),
    all: buildSegmentReport({
      segment: 'ALL',
      snapshots: resolved,
      matches: params.matches,
      snapshotMap,
      swissComboPlayers,
      topCutComboPlayers,
      swissPartPlayers,
      topCutPartPlayers,
    }),
  };
}
