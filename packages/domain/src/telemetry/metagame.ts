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

export type BoutProvenance = 'VERIFIED_BOUTS' | 'SCORE_ONLY';

export interface TelemetryMatchRecord {
  matchId: string;
  phase: 'SWISS' | 'TOPCUT';
  p1Id: string;
  p2Id: string;
  p1DeckSnapshotId: string;
  p2DeckSnapshotId: string;
  winnerId: string;
  bouts: readonly ActiveBoutRecord[];
  /**
   * Data lineage tag:
   * - `VERIFIED_BOUTS`: real per-bout slot + finish logs (eligible for bout WR, finishes & H2H matrix)
   * - `SCORE_ONLY`: quick match score (e.g. 4:1) without real bout attribution (strictly quarantined
   *   to deck-level match WR, pick rate, top-cut conversion & champion share)
   */
  boutProvenance?: BoutProvenance;
}

export type FinishDistribution = Record<FinishType, number>;

export interface PartSynergyEntry {
  anchorMoldId: string;
  partnerMoldId: string;
  partnerCategory: string;
  coUsageCount: number;
  coMatchWins: number;
  coMatchLosses: number;
  coMatchWinRate: number;
  synergyLift: number;
  wilsonLower95: number;
  source: 'LIVE_TOURNAMENTS' | 'COMMUNITY_BASELINE';
}

export interface TechSwapEntry {
  kind: 'COMBO' | 'PART';
  id: string;
  swapInCount: number;
  swapOutCount: number;
  netSwapDelta: number;
  topCutAppearances: number;
}

export interface ComboTelemetryEntry {
  canonicalSignature: string;
  usageCount: number; // number of deck slots in segment containing this combo
  usageShare: number;
  uniquePlayers: number;
  weightedUsageShare: number;
  matchWins: number;
  matchLosses: number;
  totalMatches: number;
  matchWinRate: number;
  matchWilsonLower95: number;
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
  top4Players: number;
  championPlayers: number;
  championShare: number;
  phase2SwapInCount: number;
  lowSample: boolean;
  meetsPublicThreshold: boolean;
}

export interface PartTelemetryEntry {
  canonicalMoldId: string;
  usageCount: number;
  usageShare: number;
  uniquePlayers: number;
  weightedUsageShare: number;
  matchWins: number;
  matchLosses: number;
  totalMatches: number;
  matchWinRate: number;
  matchWilsonLower95: number;
  boutWins: number;
  boutLosses: number;
  totalBouts: number;
  winRate: number;
  wilsonLower95: number;
  finishCounts: FinishDistribution;
  swissPlayers: number;
  topCutPlayers: number;
  topCutConversionRate: number;
  top4Players: number;
  championPlayers: number;
  championShare: number;
  phase2SwapInCount: number;
  lowSample: boolean;
  meetsPublicThreshold: boolean;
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
  totalUniquePlayers: number;
  totalMatches: number;
  verifiedBoutMatches: number;
  scoreOnlyMatches: number;
  totalBouts: number;
  globalFinishCounts: FinishDistribution;
  globalFinishShares: FinishDistribution;
  combos: ComboTelemetryEntry[];
  parts: PartTelemetryEntry[];
  matchupMatrix: Record<string, Record<string, MatchupCell>>;
  partSynergies: Record<string, PartSynergyEntry[]>;
  phase2TechSwaps: TechSwapEntry[];
}

export interface MetagameTelemetryReport {
  swiss: SegmentTelemetryReport;
  topCut: SegmentTelemetryReport;
  all: SegmentTelemetryReport;
}

const ANCHOR_CATEGORIES = new Set<string>([
  'BLADE',
  'UX_EXPAND_BLADE',
  'CX_MAIN_BLADE',
  'CX_METAL_BLADE',
]);

const PARTNER_CATEGORIES = new Set<string>([
  'RATCHET',
  'BIT',
  'RATCHET_INTEGRATED_BIT',
  'CX_ASSIST_BLADE',
  'CX_LOCK_CHIP',
  'CX_OVER_BLADE',
]);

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

function computeSkillWeight(rating: number | undefined): number {
  if (typeof rating !== 'number' || !Number.isFinite(rating)) return 1;
  // Smooth logistic weighting centered at Glicko-2 default 1500 (Smogon-style high-skill weighting)
  const z = (rating - 1500) / 180;
  return 0.5 + 1.5 / (1 + Math.exp(-z));
}

interface ResolvedPartToken {
  canonicalMoldId: string;
  category: string;
}

interface ResolvedSnapshotSlots {
  snapshot: DeckSnapshot;
  slotSignatures: [string, string, string];
  slotMolds: [string[], string[], string[]];
  slotPartTokens: [ResolvedPartToken[], ResolvedPartToken[], ResolvedPartToken[]];
}

function resolveSnapshot(
  snap: DeckSnapshot,
  catalog: PartCatalogMap,
): ResolvedSnapshotSlots {
  const sigs: string[] = [];
  const molds: string[][] = [];
  const tokens: ResolvedPartToken[][] = [];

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
    tokens.push(
      resolvedParts.map((p) => ({
        canonicalMoldId: p.canonicalMoldId,
        category: p.category,
      })),
    );
  }

  return {
    snapshot: snap,
    slotSignatures: [sigs[0]!, sigs[1]!, sigs[2]!],
    slotMolds: [molds[0]!, molds[1]!, molds[2]!],
    slotPartTokens: [tokens[0]!, tokens[1]!, tokens[2]!],
  };
}

function computePhase2TechSwaps(
  swissSnaps: readonly ResolvedSnapshotSlots[],
  topCutSnaps: readonly ResolvedSnapshotSlots[],
): {
  entries: TechSwapEntry[];
  comboSwapInMap: Map<string, number>;
  partSwapInMap: Map<string, number>;
} {
  const swissByPlayer = new Map<string, ResolvedSnapshotSlots>();
  for (const rs of swissSnaps) {
    swissByPlayer.set(rs.snapshot.playerId, rs);
  }

  const comboSwapIn = new Map<string, number>();
  const comboSwapOut = new Map<string, number>();
  const comboTopCutCount = new Map<string, number>();
  const partSwapIn = new Map<string, number>();
  const partSwapOut = new Map<string, number>();
  const partTopCutCount = new Map<string, number>();

  for (const tc of topCutSnaps) {
    const key = tc.snapshot.playerId;
    const p2Combos = new Set<string>(tc.slotSignatures);
    const p2Parts = new Set<string>(tc.slotMolds.flat());

    for (const c of p2Combos) comboTopCutCount.set(c, (comboTopCutCount.get(c) ?? 0) + 1);
    for (const m of p2Parts) partTopCutCount.set(m, (partTopCutCount.get(m) ?? 0) + 1);

    const sw = swissByPlayer.get(key);
    if (!sw) continue;

    const p1Combos = new Set<string>(sw.slotSignatures);
    const p1Parts = new Set<string>(sw.slotMolds.flat());

    for (const c of p2Combos) {
      if (!p1Combos.has(c)) comboSwapIn.set(c, (comboSwapIn.get(c) ?? 0) + 1);
    }
    for (const c of p1Combos) {
      if (!p2Combos.has(c)) comboSwapOut.set(c, (comboSwapOut.get(c) ?? 0) + 1);
    }
    for (const m of p2Parts) {
      if (!p1Parts.has(m)) partSwapIn.set(m, (partSwapIn.get(m) ?? 0) + 1);
    }
    for (const m of p1Parts) {
      if (!p2Parts.has(m)) partSwapOut.set(m, (partSwapOut.get(m) ?? 0) + 1);
    }
  }

  const entries: TechSwapEntry[] = [];
  const allComboIds = new Set<string>([...comboSwapIn.keys(), ...comboSwapOut.keys()]);
  for (const id of allComboIds) {
    const inC = comboSwapIn.get(id) ?? 0;
    const outC = comboSwapOut.get(id) ?? 0;
    if (inC === 0 && outC === 0) continue;
    entries.push({
      kind: 'COMBO',
      id,
      swapInCount: inC,
      swapOutCount: outC,
      netSwapDelta: inC - outC,
      topCutAppearances: comboTopCutCount.get(id) ?? 0,
    });
  }
  const allPartIds = new Set<string>([...partSwapIn.keys(), ...partSwapOut.keys()]);
  for (const id of allPartIds) {
    const inC = partSwapIn.get(id) ?? 0;
    const outC = partSwapOut.get(id) ?? 0;
    if (inC === 0 && outC === 0) continue;
    entries.push({
      kind: 'PART',
      id,
      swapInCount: inC,
      swapOutCount: outC,
      netSwapDelta: inC - outC,
      topCutAppearances: partTopCutCount.get(id) ?? 0,
    });
  }

  entries.sort((a, b) => {
    if (b.swapInCount !== a.swapInCount) return b.swapInCount - a.swapInCount;
    if (b.netSwapDelta !== a.netSwapDelta) return b.netSwapDelta - a.netSwapDelta;
    return a.id.localeCompare(b.id);
  });

  return { entries, comboSwapInMap: comboSwapIn, partSwapInMap: partSwapIn };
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
  playerRatings: Readonly<Record<string, number>>;
  championPlayerIds: ReadonlySet<string>;
  topFourPlayerIds: ReadonlySet<string>;
  comboSwapInMap: ReadonlyMap<string, number>;
  partSwapInMap: ReadonlyMap<string, number>;
  phase2TechSwaps: TechSwapEntry[];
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
    playerRatings,
    championPlayerIds,
    topFourPlayerIds,
    comboSwapInMap,
    partSwapInMap,
    phase2TechSwaps,
  } = params;

  const comboUsage = new Map<string, number>();
  const comboWeightedUsage = new Map<string, number>();
  const comboUniquePlayers = new Map<string, Set<string>>();
  const comboTop4Players = new Map<string, Set<string>>();
  const comboChampionPlayers = new Map<string, Set<string>>();

  const partUsage = new Map<string, number>();
  const partWeightedUsage = new Map<string, number>();
  const partUniquePlayers = new Map<string, Set<string>>();
  const partTop4Players = new Map<string, Set<string>>();
  const partChampionPlayers = new Map<string, Set<string>>();

  const segmentUniquePlayers = new Set<string>();
  const totalDeckSlots = snapshots.length * 3;
  let totalWeightedSlots = 0;

  // Co-occurrence map: anchorMoldId -> partnerMoldId -> stats
  const pairStats = new Map<
    string,
    Map<string, { category: string; coUsage: number; matchWins: number; matchLosses: number }>
  >();

  const ensurePair = (anchor: string, partner: string, partnerCategory: string) => {
    let row = pairStats.get(anchor);
    if (!row) {
      row = new Map();
      pairStats.set(anchor, row);
    }
    let cell = row.get(partner);
    if (!cell) {
      cell = { category: partnerCategory, coUsage: 0, matchWins: 0, matchLosses: 0 };
      row.set(partner, cell);
    }
    return cell;
  };

  const addSetMember = (map: Map<string, Set<string>>, key: string, value: string) => {
    let s = map.get(key);
    if (!s) {
      s = new Set();
      map.set(key, s);
    }
    s.add(value);
  };

  for (const rs of snapshots) {
    const pid = rs.snapshot.playerId;
    segmentUniquePlayers.add(pid);
    const weight = computeSkillWeight(playerRatings[pid]);
    const isChamp = championPlayerIds.has(pid);
    const isTop4 = topFourPlayerIds.has(pid) || isChamp;

    for (let i = 0; i < 3; i++) {
      totalWeightedSlots += weight;
      const sig = rs.slotSignatures[i]!;
      comboUsage.set(sig, (comboUsage.get(sig) ?? 0) + 1);
      comboWeightedUsage.set(sig, (comboWeightedUsage.get(sig) ?? 0) + weight);
      addSetMember(comboUniquePlayers, sig, pid);
      if (isTop4) addSetMember(comboTop4Players, sig, pid);
      if (isChamp) addSetMember(comboChampionPlayers, sig, pid);

      for (const mold of rs.slotMolds[i]!) {
        partUsage.set(mold, (partUsage.get(mold) ?? 0) + 1);
        partWeightedUsage.set(mold, (partWeightedUsage.get(mold) ?? 0) + weight);
        addSetMember(partUniquePlayers, mold, pid);
        if (isTop4) addSetMember(partTop4Players, mold, pid);
        if (isChamp) addSetMember(partChampionPlayers, mold, pid);
      }

      // Slot-level part co-occurrence (Anchor Blade x Partner Ratchet/Bit/Assist/LockChip)
      const tokens = rs.slotPartTokens[i]!;
      const anchors = tokens.filter((t) => ANCHOR_CATEGORIES.has(t.category));
      const partners = tokens.filter((t) => PARTNER_CATEGORIES.has(t.category));
      for (const a of anchors) {
        for (const p of partners) {
          if (a.canonicalMoldId === p.canonicalMoldId) continue;
          const cell = ensurePair(a.canonicalMoldId, p.canonicalMoldId, p.category);
          cell.coUsage += 1;
        }
      }
    }
  }

  const comboMatchStats = new Map<string, { wins: number; losses: number }>();
  const partMatchStats = new Map<string, { wins: number; losses: number }>();

  const comboBoutStats = new Map<
    string,
    { wins: number; losses: number; finishes: FinishDistribution; pointsWon: number }
  >();
  const partBoutStats = new Map<
    string,
    { wins: number; losses: number; finishes: FinishDistribution }
  >();
  const h2h = new Map<
    string,
    Map<string, { wins: number; losses: number; finishes: FinishDistribution }>
  >();

  const ensureComboMatch = (sig: string) => {
    let e = comboMatchStats.get(sig);
    if (!e) {
      e = { wins: 0, losses: 0 };
      comboMatchStats.set(sig, e);
    }
    return e;
  };
  const ensurePartMatch = (mold: string) => {
    let e = partMatchStats.get(mold);
    if (!e) {
      e = { wins: 0, losses: 0 };
      partMatchStats.set(mold, e);
    }
    return e;
  };
  const ensureComboBout = (sig: string) => {
    let entry = comboBoutStats.get(sig);
    if (!entry) {
      entry = { wins: 0, losses: 0, finishes: emptyFinishes(), pointsWon: 0 };
      comboBoutStats.set(sig, entry);
    }
    return entry;
  };
  const ensurePartBout = (mold: string) => {
    let entry = partBoutStats.get(mold);
    if (!entry) {
      entry = { wins: 0, losses: 0, finishes: emptyFinishes() };
      partBoutStats.set(mold, entry);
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
  let verifiedBoutMatches = 0;
  let scoreOnlyMatches = 0;

  for (const match of matches) {
    const snap1 = snapshotMap.get(match.p1DeckSnapshotId);
    const snap2 = snapshotMap.get(match.p2DeckSnapshotId);
    if (!snap1 || !snap2) continue;

    // --- Track 1: Deck-Level Match Attribution (100% valid for BOTH VERIFIED_BOUTS & SCORE_ONLY) ---
    const p1Won = match.winnerId === match.p1Id;
    const winnerSnap = p1Won ? snap1 : snap2;
    const loserSnap = p1Won ? snap2 : snap1;

    const winCombos = new Set<string>(winnerSnap.slotSignatures);
    const loseCombos = new Set<string>(loserSnap.slotSignatures);
    for (const sig of winCombos) ensureComboMatch(sig).wins += 1;
    for (const sig of loseCombos) ensureComboMatch(sig).losses += 1;

    const winMolds = new Set<string>(winnerSnap.slotMolds.flat());
    const loseMolds = new Set<string>(loserSnap.slotMolds.flat());
    for (const mold of winMolds) ensurePartMatch(mold).wins += 1;
    for (const mold of loseMolds) ensurePartMatch(mold).losses += 1;

    // Update pair match W/L for Synergy Lift
    const applyPairMatch = (snap: ResolvedSnapshotSlots, won: boolean) => {
      const seenPairs = new Set<string>();
      for (let i = 0; i < 3; i++) {
        const tokens = snap.slotPartTokens[i]!;
        const anchors = tokens.filter((t) => ANCHOR_CATEGORIES.has(t.category));
        const partners = tokens.filter((t) => PARTNER_CATEGORIES.has(t.category));
        for (const a of anchors) {
          for (const p of partners) {
            if (a.canonicalMoldId === p.canonicalMoldId) continue;
            const pk = `${a.canonicalMoldId}::${p.canonicalMoldId}`;
            if (seenPairs.has(pk)) continue;
            seenPairs.add(pk);
            const cell = ensurePair(a.canonicalMoldId, p.canonicalMoldId, p.category);
            if (won) cell.matchWins += 1;
            else cell.matchLosses += 1;
          }
        }
      }
    };
    applyPairMatch(winnerSnap, true);
    applyPairMatch(loserSnap, false);

    // --- Track 2: Verified Per-Bout Telemetry (STRICTLY quarantined from SCORE_ONLY synthetic splits) ---
    const provenance: BoutProvenance = match.boutProvenance ?? 'VERIFIED_BOUTS';
    if (provenance === 'SCORE_ONLY') {
      scoreOnlyMatches += 1;
      continue;
    }

    verifiedBoutMatches += 1;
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

      const wc = ensureComboBout(winnerCombo);
      wc.wins += 1;
      wc.finishes[bout.finishType] += 1;
      wc.pointsWon += pts;

      const lc = ensureComboBout(loserCombo);
      lc.losses += 1;

      for (const mold of winnerMolds) {
        const ps = ensurePartBout(mold);
        ps.wins += 1;
        ps.finishes[bout.finishType] += 1;
      }
      for (const mold of loserMolds) {
        const ps = ensurePartBout(mold);
        ps.losses += 1;
      }

      const winCell = ensureH2H(winnerCombo, loserCombo);
      winCell.wins += 1;
      winCell.finishes[bout.finishType] += 1;

      const loseCell = ensureH2H(loserCombo, winnerCombo);
      loseCell.losses += 1;
    }
  }

  const totalChampionCount = Math.max(0, championPlayerIds.size);

  const allCombos = new Set<string>([
    ...comboUsage.keys(),
    ...comboMatchStats.keys(),
    ...comboBoutStats.keys(),
  ]);
  const combos: ComboTelemetryEntry[] = [...allCombos]
    .map((sig) => {
      const usageCount = comboUsage.get(sig) ?? 0;
      const weightedUsage = comboWeightedUsage.get(sig) ?? 0;
      const uniquePlayers = comboUniquePlayers.get(sig)?.size ?? 0;
      const mst = comboMatchStats.get(sig) ?? { wins: 0, losses: 0 };
      const totalM = mst.wins + mst.losses;
      const bst = comboBoutStats.get(sig) ?? {
        wins: 0,
        losses: 0,
        finishes: emptyFinishes(),
        pointsWon: 0,
      };
      const totalB = bst.wins + bst.losses;
      const swissPlayers = swissComboPlayers.get(sig)?.size ?? 0;
      const topCutPlayers = topCutComboPlayers.get(sig)?.size ?? 0;
      const top4Players = comboTop4Players.get(sig)?.size ?? 0;
      const championPlayers = comboChampionPlayers.get(sig)?.size ?? 0;

      return {
        canonicalSignature: sig,
        usageCount,
        usageShare: totalDeckSlots > 0 ? usageCount / totalDeckSlots : 0,
        uniquePlayers,
        weightedUsageShare: totalWeightedSlots > 0 ? weightedUsage / totalWeightedSlots : 0,
        matchWins: mst.wins,
        matchLosses: mst.losses,
        totalMatches: totalM,
        matchWinRate: totalM > 0 ? mst.wins / totalM : 0,
        matchWilsonLower95: wilsonScoreLowerBound(mst.wins, totalM),
        boutWins: bst.wins,
        boutLosses: bst.losses,
        totalBouts: totalB,
        winRate: totalB > 0 ? bst.wins / totalB : 0,
        wilsonLower95: wilsonScoreLowerBound(bst.wins, totalB),
        finishCounts: bst.finishes,
        finishShares: finishSharesOf(bst.finishes),
        avgPointsPerWin: bst.wins > 0 ? bst.pointsWon / bst.wins : 0,
        swissPlayers,
        topCutPlayers,
        topCutConversionRate: swissPlayers > 0 ? topCutPlayers / swissPlayers : 0,
        top4Players,
        championPlayers,
        championShare: totalChampionCount > 0 ? championPlayers / totalChampionCount : 0,
        phase2SwapInCount: comboSwapInMap.get(sig) ?? 0,
        lowSample: totalB < 15 && totalM < 10,
        meetsPublicThreshold: uniquePlayers >= 3,
      };
    })
    .sort((a, b) => {
      const rankA = a.totalBouts > 0 ? a.wilsonLower95 : a.matchWilsonLower95;
      const rankB = b.totalBouts > 0 ? b.wilsonLower95 : b.matchWilsonLower95;
      if (rankB !== rankA) return rankB - rankA;
      if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
      return a.canonicalSignature.localeCompare(b.canonicalSignature);
    });

  const allParts = new Set<string>([
    ...partUsage.keys(),
    ...partMatchStats.keys(),
    ...partBoutStats.keys(),
  ]);
  const parts: PartTelemetryEntry[] = [...allParts]
    .map((mold) => {
      const usageCount = partUsage.get(mold) ?? 0;
      const weightedUsage = partWeightedUsage.get(mold) ?? 0;
      const uniquePlayers = partUniquePlayers.get(mold)?.size ?? 0;
      const mst = partMatchStats.get(mold) ?? { wins: 0, losses: 0 };
      const totalM = mst.wins + mst.losses;
      const bst = partBoutStats.get(mold) ?? { wins: 0, losses: 0, finishes: emptyFinishes() };
      const totalB = bst.wins + bst.losses;
      const swissPlayers = swissPartPlayers.get(mold)?.size ?? 0;
      const topCutPlayers = topCutPartPlayers.get(mold)?.size ?? 0;
      const top4Players = partTop4Players.get(mold)?.size ?? 0;
      const championPlayers = partChampionPlayers.get(mold)?.size ?? 0;

      return {
        canonicalMoldId: mold,
        usageCount,
        usageShare: totalDeckSlots > 0 ? usageCount / totalDeckSlots : 0,
        uniquePlayers,
        weightedUsageShare: totalWeightedSlots > 0 ? weightedUsage / totalWeightedSlots : 0,
        matchWins: mst.wins,
        matchLosses: mst.losses,
        totalMatches: totalM,
        matchWinRate: totalM > 0 ? mst.wins / totalM : 0,
        matchWilsonLower95: wilsonScoreLowerBound(mst.wins, totalM),
        boutWins: bst.wins,
        boutLosses: bst.losses,
        totalBouts: totalB,
        winRate: totalB > 0 ? bst.wins / totalB : 0,
        wilsonLower95: wilsonScoreLowerBound(bst.wins, totalB),
        finishCounts: bst.finishes,
        swissPlayers,
        topCutPlayers,
        topCutConversionRate: swissPlayers > 0 ? topCutPlayers / swissPlayers : 0,
        top4Players,
        championPlayers,
        championShare: totalChampionCount > 0 ? championPlayers / totalChampionCount : 0,
        phase2SwapInCount: partSwapInMap.get(mold) ?? 0,
        lowSample: totalB < 15 && totalM < 10,
        meetsPublicThreshold: uniquePlayers >= 3,
      };
    })
    .sort((a, b) => {
      const rankA = a.totalBouts > 0 ? a.wilsonLower95 : a.matchWilsonLower95;
      const rankB = b.totalBouts > 0 ? b.wilsonLower95 : b.matchWilsonLower95;
      if (rankB !== rankA) return rankB - rankA;
      if (b.usageCount !== a.usageCount) return b.usageCount - a.usageCount;
      return a.canonicalMoldId.localeCompare(b.canonicalMoldId);
    });

  // Build Anchor -> Top Partner Synergy Lift map
  const partBaselineWinRate = new Map<string, number>(
    parts.map((p) => [p.canonicalMoldId, p.totalMatches > 0 ? p.matchWinRate : 0.5]),
  );
  const partSynergies: Record<string, PartSynergyEntry[]> = {};
  for (const [anchorMoldId, partnerMap] of pairStats.entries()) {
    const baseline = partBaselineWinRate.get(anchorMoldId) ?? 0.5;
    const rows: PartSynergyEntry[] = [...partnerMap.entries()]
      .map(([partnerMoldId, st]) => {
        const total = st.matchWins + st.matchLosses;
        const coWr = total > 0 ? st.matchWins / total : 0;
        return {
          anchorMoldId,
          partnerMoldId,
          partnerCategory: st.category,
          coUsageCount: st.coUsage,
          coMatchWins: st.matchWins,
          coMatchLosses: st.matchLosses,
          coMatchWinRate: coWr,
          synergyLift: total > 0 ? coWr - baseline : 0,
          wilsonLower95: wilsonScoreLowerBound(st.matchWins, total),
          source: 'LIVE_TOURNAMENTS' as const,
        };
      })
      .sort((a, b) => {
        if (b.wilsonLower95 !== a.wilsonLower95) return b.wilsonLower95 - a.wilsonLower95;
        if (b.coUsageCount !== a.coUsageCount) return b.coUsageCount - a.coUsageCount;
        return b.synergyLift - a.synergyLift;
      });
    if (rows.length > 0) {
      partSynergies[anchorMoldId] = rows.slice(0, 12);
    }
  }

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
    totalUniquePlayers: segmentUniquePlayers.size,
    totalMatches: matches.length,
    verifiedBoutMatches,
    scoreOnlyMatches,
    totalBouts,
    globalFinishCounts,
    globalFinishShares: finishSharesOf(globalFinishCounts),
    combos,
    parts,
    matchupMatrix,
    partSynergies,
    phase2TechSwaps,
  };
}

/**
 * Computes dual-track Swiss vs Top Cut segmented metagame telemetry from immutable deck snapshots
 * and event-sourced match logs, quarantining `SCORE_ONLY` matches away from per-bout metrics.
 */
export function computeMetagameReport(params: {
  snapshots: readonly DeckSnapshot[];
  matches: readonly TelemetryMatchRecord[];
  catalog?: PartCatalogMap;
  playerRatings?: Readonly<Record<string, number>>;
  championPlayerIds?: ReadonlySet<string>;
  topFourPlayerIds?: ReadonlySet<string>;
}): MetagameTelemetryReport {
  const catalog = params.catalog ?? DEFAULT_PART_CATALOG;
  const playerRatings = params.playerRatings ?? {};
  const championPlayerIds = params.championPlayerIds ?? new Set<string>();
  const topFourPlayerIds = params.topFourPlayerIds ?? new Set<string>();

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

  const { entries: phase2TechSwaps, comboSwapInMap, partSwapInMap } = computePhase2TechSwaps(
    swissSnaps,
    topCutSnaps,
  );

  const swissMatches = params.matches.filter((m) => m.phase === 'SWISS');
  const topCutMatches = params.matches.filter((m) => m.phase === 'TOPCUT');

  const shared = {
    snapshotMap,
    swissComboPlayers,
    topCutComboPlayers,
    swissPartPlayers,
    topCutPartPlayers,
    playerRatings,
    championPlayerIds,
    topFourPlayerIds,
    comboSwapInMap,
    partSwapInMap,
    phase2TechSwaps,
  };

  return {
    swiss: buildSegmentReport({
      segment: 'SWISS',
      snapshots: swissSnaps,
      matches: swissMatches,
      ...shared,
    }),
    topCut: buildSegmentReport({
      segment: 'TOPCUT',
      snapshots: topCutSnaps,
      matches: topCutMatches,
      ...shared,
    }),
    all: buildSegmentReport({
      segment: 'ALL',
      snapshots: resolved,
      matches: params.matches,
      ...shared,
    }),
  };
}
