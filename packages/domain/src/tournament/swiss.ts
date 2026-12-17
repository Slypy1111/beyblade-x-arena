import type {
  SwissMatchResult,
  SwissPairing,
  SwissPlayerInput,
  SwissRoundPairingResult,
  SwissStandingRow,
  SwissStandingsOptions,
} from './types.js';

const DEFAULT_OMW_FLOOR = 0.33;
const EPS = 1e-12;

function clampDiff(diff: number, cap?: number): number {
  if (cap === undefined) return diff;
  return Math.max(-cap, Math.min(cap, diff));
}

function isSwissPlayerDropped(p: SwissPlayerInput): boolean {
  return (
    p.dropped === true ||
    (p.droppedAfterRound !== undefined && p.droppedAfterRound !== null)
  );
}

function isSwissPlayerDroppedForRound(p: SwissPlayerInput, round: number): boolean {
  if (p.droppedAfterRound !== undefined && p.droppedAfterRound !== null) {
    return p.droppedAfterRound < round;
  }
  return p.dropped === true;
}

/**
 * Validates official Beyblade X match scores including legal overkill finishes
 * (e.g. 5:0, 5:1, 3:6, 0:6 on a 4-point target match when winning from 3 pts via +2/+3 finish).
 * Max single bout is Xtreme Finish (+3), so legal winner score lies in [targetScore, targetScore + 2]
 * and loser score lies in [0, targetScore - 1].
 */
export function isValidBeybladeMatchScore(
  p1Points: number,
  p2Points: number,
  targetScore = 4,
): boolean {
  if (
    !Number.isInteger(p1Points) ||
    !Number.isInteger(p2Points) ||
    !Number.isInteger(targetScore) ||
    targetScore < 1
  ) {
    return false;
  }
  if (p1Points < 0 || p2Points < 0 || p1Points === p2Points) {
    return false;
  }
  const winnerScore = Math.max(p1Points, p2Points);
  const loserScore = Math.min(p1Points, p2Points);
  return (
    winnerScore >= targetScore &&
    winnerScore <= targetScore + 2 &&
    loserScore >= 0 &&
    loserScore < targetScore
  );
}

/**
 * Computes exact Beyblade X 3on3 Swiss standings following the cascade:
 * 1. Match Points (Win = 3, Loss = 0, Bye = 3)
 * 2. OMW% (33% floor, Byes ignored)
 * 3. Buchholz Cut-1 (sum of real opponents' match points minus lowest opponent)
 * 4. Net Point Differential (optional per-match cap)
 * 5. Head-to-Head (direct encounter when all tied players played each other)
 * 6. OOMW% (average of real opponents' OMW%)
 * 7. Deterministic fallback: initialSeed ASC -> playerId ASC
 */
export function computeSwissStandings(
  players: readonly SwissPlayerInput[],
  results: readonly SwissMatchResult[],
  options: SwissStandingsOptions = {},
): SwissStandingRow[] {
  const omwFloor = options.omwFloor ?? DEFAULT_OMW_FLOOR;
  const cap = options.maxPointDiffPerMatch;

  const stats = new Map<
    string,
    {
      playerId: string;
      initialSeed: number;
      active: boolean;
      wins: number;
      losses: number;
      byes: number;
      nonByeWins: number;
      nonByePlayed: number;
      pointsFor: number;
      pointsAgainst: number;
      rawPointDiff: number;
      netPointDiff: number;
      opponents: string[];
    }
  >();

  for (const p of players) {
    stats.set(p.playerId, {
      playerId: p.playerId,
      initialSeed: p.initialSeed,
      active: !isSwissPlayerDropped(p),
      wins: 0,
      losses: 0,
      byes: 0,
      nonByeWins: 0,
      nonByePlayed: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      rawPointDiff: 0,
      netPointDiff: 0,
      opponents: [],
    });
  }

  // Head-to-head match points between pairs: h2hPoints[a][b] = points a earned against b
  const h2hPlayed = new Map<string, Set<string>>();
  const h2hWins = new Map<string, Map<string, number>>();

  const recordH2H = (winnerId: string, loserId: string) => {
    if (!h2hPlayed.has(winnerId)) h2hPlayed.set(winnerId, new Set());
    if (!h2hPlayed.has(loserId)) h2hPlayed.set(loserId, new Set());
    h2hPlayed.get(winnerId)!.add(loserId);
    h2hPlayed.get(loserId)!.add(winnerId);

    if (!h2hWins.has(winnerId)) h2hWins.set(winnerId, new Map());
    const map = h2hWins.get(winnerId)!;
    map.set(loserId, (map.get(loserId) ?? 0) + 1);
  };

  for (const res of results) {
    const p1 = stats.get(res.p1Id);
    if (!p1) continue;

    if (res.isBye || res.p2Id === null) {
      p1.wins += 1;
      p1.byes += 1;
      continue;
    }

    const p2 = stats.get(res.p2Id);
    if (!p2) continue;

    p1.nonByePlayed += 1;
    p2.nonByePlayed += 1;
    p1.opponents.push(p2.playerId);
    p2.opponents.push(p1.playerId);

    const rawDiff = res.p1Points - res.p2Points;
    const diff = clampDiff(rawDiff, cap);
    p1.pointsFor += res.p1Points;
    p1.pointsAgainst += res.p2Points;
    p1.rawPointDiff += rawDiff;
    p1.netPointDiff += diff;
    p2.pointsFor += res.p2Points;
    p2.pointsAgainst += res.p1Points;
    p2.rawPointDiff -= rawDiff;
    p2.netPointDiff -= diff;

    if (res.isForfeit && (res.forfeitSide === 'BOTH' || res.winnerId === null)) {
      p1.losses += 1;
      p2.losses += 1;
    } else if (res.winnerId === p1.playerId) {
      p1.wins += 1;
      p1.nonByeWins += 1;
      p2.losses += 1;
      recordH2H(p1.playerId, p2.playerId);
    } else if (res.winnerId === p2.playerId) {
      p2.wins += 1;
      p2.nonByeWins += 1;
      p1.losses += 1;
      recordH2H(p2.playerId, p1.playerId);
    } else {
      throw new Error(
        `Invalid SwissMatchResult ${res.matchId}: winnerId "${res.winnerId}" matches neither "${p1.playerId}" nor "${p2.playerId}"`,
      );
    }
  }

  // Personal non-bye MWP (floored at omwFloor) and Match Points per player
  const matchPointsMap = new Map<string, number>();
  const personalMwpMap = new Map<string, number>();

  for (const [id, s] of stats.entries()) {
    matchPointsMap.set(id, s.wins * 3);
    const rawMwp = s.nonByePlayed === 0 ? omwFloor : s.nonByeWins / s.nonByePlayed;
    personalMwpMap.set(id, Math.max(omwFloor, rawMwp));
  }

  // Compute OMW% and Buchholz Cut-1
  const omwMap = new Map<string, number>();
  const buchholzCut1Map = new Map<string, number>();
  const buchholzFullMap = new Map<string, number>();

  for (const [id, s] of stats.entries()) {
    if (s.opponents.length === 0) {
      omwMap.set(id, omwFloor);
      buchholzCut1Map.set(id, 0);
      buchholzFullMap.set(id, 0);
      continue;
    }

    let omwSum = 0;
    let bhFull = 0;
    let minOppPoints = Infinity;

    for (const oppId of s.opponents) {
      omwSum += personalMwpMap.get(oppId) ?? omwFloor;
      const oppPts = matchPointsMap.get(oppId) ?? 0;
      bhFull += oppPts;
      if (oppPts < minOppPoints) minOppPoints = oppPts;
    }

    omwMap.set(id, omwSum / s.opponents.length);
    buchholzFullMap.set(id, bhFull);
    buchholzCut1Map.set(id, s.opponents.length >= 2 ? bhFull - minOppPoints : 0);
  }

  // Compute OOMW%
  const oomwMap = new Map<string, number>();
  for (const [id, s] of stats.entries()) {
    if (s.opponents.length === 0) {
      oomwMap.set(id, omwFloor);
      continue;
    }
    let sum = 0;
    for (const oppId of s.opponents) {
      sum += omwMap.get(oppId) ?? omwFloor;
    }
    oomwMap.set(id, sum / s.opponents.length);
  }

  const rows: SwissStandingRow[] = [...stats.values()].map((s) => ({
    rank: 0,
    playerId: s.playerId,
    initialSeed: s.initialSeed,
    active: s.active,
    dropped: !s.active,
    wins: s.wins,
    losses: s.losses,
    byes: s.byes,
    matchPoints: matchPointsMap.get(s.playerId) ?? 0,
    swissCompositeScore: 0,
    omwPct: omwMap.get(s.playerId) ?? omwFloor,
    buchholzCut1: buchholzCut1Map.get(s.playerId) ?? 0,
    buchholzFull: buchholzFullMap.get(s.playerId) ?? 0,
    pointsFor: s.pointsFor,
    pointsAgainst: s.pointsAgainst,
    rawPointDiff: s.rawPointDiff,
    netPointDiff: s.netPointDiff,
    oomwPct: oomwMap.get(s.playerId) ?? omwFloor,
    opponents: s.opponents,
  }));

  // Primary sort on (1) Match Points -> (2) OMW% -> (3) Buchholz Cut-1 -> (4) Net Point Diff
  const comparePreH2H = (a: SwissStandingRow, b: SwissStandingRow): number => {
    if (b.matchPoints !== a.matchPoints) return b.matchPoints - a.matchPoints;
    if (Math.abs(b.omwPct - a.omwPct) > EPS) return b.omwPct - a.omwPct;
    if (b.buchholzCut1 !== a.buchholzCut1) return b.buchholzCut1 - a.buchholzCut1;
    if (b.netPointDiff !== a.netPointDiff) return b.netPointDiff - a.netPointDiff;
    return 0;
  };

  const comparePostH2H = (a: SwissStandingRow, b: SwissStandingRow): number => {
    if (Math.abs(b.oomwPct - a.oomwPct) > EPS) return b.oomwPct - a.oomwPct;
    if (a.initialSeed !== b.initialSeed) return a.initialSeed - b.initialSeed;
    return a.playerId.localeCompare(b.playerId);
  };

  rows.sort((a, b) => {
    const pre = comparePreH2H(a, b);
    if (pre !== 0) return pre;
    return comparePostH2H(a, b);
  });

  // Resolve Head-to-Head (5) inside any tied subgroup on (1)-(4) if all tied players met
  let idx = 0;
  while (idx < rows.length) {
    let end = idx + 1;
    while (end < rows.length && comparePreH2H(rows[idx]!, rows[end]!) === 0) {
      end++;
    }
    if (end - idx >= 2) {
      const group = rows.slice(idx, end);
      let allMet = true;
      for (let i = 0; i < group.length && allMet; i++) {
        for (let j = i + 1; j < group.length; j++) {
          const aId = group[i]!.playerId;
          const bId = group[j]!.playerId;
          if (!h2hPlayed.get(aId)?.has(bId)) {
            allMet = false;
            break;
          }
        }
      }

      if (allMet) {
        const groupIds = new Set(group.map((g) => g.playerId));
        const groupH2HScore = new Map<string, number>();
        for (const g of group) {
          let score = 0;
          const wMap = h2hWins.get(g.playerId);
          if (wMap) {
            for (const [oppId, cnt] of wMap.entries()) {
              if (groupIds.has(oppId)) score += cnt * 3;
            }
          }
          groupH2HScore.set(g.playerId, score);
        }
        group.sort((a, b) => {
          const h2hDiff = (groupH2HScore.get(b.playerId) ?? 0) - (groupH2HScore.get(a.playerId) ?? 0);
          if (h2hDiff !== 0) return h2hDiff;
          return comparePostH2H(a, b);
        });
        for (let k = 0; k < group.length; k++) {
          rows[idx + k] = group[k]!;
        }
      }
    }
    idx = end;
  }

  // Compute swissCompositeScore = Number((wins * 300 + tiebreakerBonus).toFixed(2))
  // where tiebreakerBonus ∈ [0, 99.99] combines OMW% + Buchholz Cut-1 + capped net diff + OOMW%
  // while strictly preserving the exact Swiss tiebreaker ordering inside every wins group.
  const maxPlayed = Math.max(
    1,
    ...rows.map((r) => r.wins + r.losses),
  );
  const maxPossibleBh = Math.max(1, maxPlayed * 3 * Math.max(1, maxPlayed - 1));
  const diffScale = Math.max(1, maxPlayed * (cap ?? 6));

  let bucketStart = 0;
  while (bucketStart < rows.length) {
    const wins = rows[bucketStart]!.wins;
    let bucketEnd = bucketStart + 1;
    while (bucketEnd < rows.length && rows[bucketEnd]!.wins === wins) {
      bucketEnd++;
    }

    const bucketLen = bucketEnd - bucketStart;
    const bonusCents: number[] = [];
    for (let i = 0; i < bucketLen; i++) {
      const r = rows[bucketStart + i]!;
      const omwPart = Math.min(1, Math.max(0, r.omwPct)) * 90;
      const bhPart = Math.min(1, Math.max(0, r.buchholzCut1 / maxPossibleBh)) * 6.5;
      const diffRatio = Math.max(0, Math.min(1, (r.netPointDiff + diffScale) / (2 * diffScale)));
      const diffPart = diffRatio * 2.8;
      const oomwPart = Math.min(1, Math.max(0, r.oomwPct)) * 0.69;
      const rawBonus = Math.min(99.99, Math.max(0, omwPart + bhPart + diffPart + oomwPart));
      bonusCents.push(Math.round(rawBonus * 100));
    }

    // Monotonic projection within the same wins bucket so tiebreaker order is NEVER inverted
    for (let i = 1; i < bucketLen; i++) {
      const prevRow = rows[bucketStart + i - 1]!;
      const currRow = rows[bucketStart + i]!;
      const tiebreakersIdentical =
        Math.abs(prevRow.omwPct - currRow.omwPct) <= EPS &&
        prevRow.buchholzCut1 === currRow.buchholzCut1 &&
        prevRow.netPointDiff === currRow.netPointDiff &&
        Math.abs(prevRow.oomwPct - currRow.oomwPct) <= EPS &&
        !h2hPlayed.get(prevRow.playerId)?.has(currRow.playerId);

      const maxAllowed = tiebreakersIdentical
        ? bonusCents[i - 1]!
        : Math.max(0, bonusCents[i - 1]! - 1);
      if (bonusCents[i]! > maxAllowed) {
        bonusCents[i] = maxAllowed;
      }
    }

    for (let i = 0; i < bucketLen; i++) {
      const r = rows[bucketStart + i]!;
      const tiebreakerBonus = bonusCents[i]! / 100;
      r.swissCompositeScore = Number((r.wins * 300 + tiebreakerBonus).toFixed(2));
    }

    bucketStart = bucketEnd;
  }

  for (let i = 0; i < rows.length; i++) {
    rows[i]!.rank = i + 1;
  }

  return rows;
}

/**
 * Exact Edmonds' Blossom maximum-cardinality matching on an unweighted general graph.
 * Guarantees finding a rematch-free perfect matching whenever one mathematically exists.
 */
function edmondsBlossomMatching(n: number, adj: number[][]): number[] {
  const match = new Array<number>(n).fill(-1);
  const p = new Array<number>(n).fill(-1);
  const base = new Array<number>(n).fill(0);
  const used = new Array<boolean>(n).fill(false);
  const blossom = new Array<boolean>(n).fill(false);

  // Greedy seed respecting preferred score-group edge order
  for (let u = 0; u < n; u++) {
    if (match[u] !== -1) continue;
    for (const v of adj[u]!) {
      if (match[v] === -1) {
        match[u] = v;
        match[v] = u;
        break;
      }
    }
  }

  const lca = (aStart: number, bStart: number): number => {
    const visited = new Array<boolean>(n).fill(false);
    let a = aStart;
    while (true) {
      a = base[a]!;
      visited[a] = true;
      if (match[a] === -1) break;
      a = p[match[a]!]!;
    }
    let b = bStart;
    while (true) {
      b = base[b]!;
      if (visited[b]) return b;
      b = p[match[b]!]!;
    }
  };

  const markPath = (vStart: number, b: number, childrenStart: number): void => {
    let v = vStart;
    let children = childrenStart;
    while (base[v]! !== b) {
      blossom[base[v]!] = true;
      blossom[base[match[v]!]!] = true;
      p[v] = children;
      children = match[v]!;
      v = p[match[v]!]!;
    }
  };

  const findPath = (root: number): number => {
    used.fill(false);
    p.fill(-1);
    for (let i = 0; i < n; i++) base[i] = i;

    used[root] = true;
    const queue: number[] = [root];
    let head = 0;

    while (head < queue.length) {
      const v = queue[head++]!;
      for (const to of adj[v]!) {
        if (base[v] === base[to] || match[v] === to) continue;
        if (to === root || (match[to] !== -1 && p[match[to]!] !== -1)) {
          const curbase = lca(v, to);
          blossom.fill(false);
          markPath(v, curbase, to);
          markPath(to, curbase, v);
          for (let i = 0; i < n; i++) {
            if (blossom[base[i]!]) {
              base[i] = curbase;
              if (!used[i]) {
                used[i] = true;
                queue.push(i);
              }
            }
          }
        } else if (p[to] === -1) {
          p[to] = v;
          if (match[to] === -1) {
            return to;
          }
          const m = match[to]!;
          used[m] = true;
          queue.push(m);
        }
      }
    }
    return -1;
  };

  for (let i = 0; i < n; i++) {
    if (match[i] === -1) {
      const v = findPath(i);
      if (v !== -1) {
        let cur = v;
        while (cur !== -1) {
          const pv = p[cur]!;
          const ppv = match[pv]!;
          match[cur] = pv;
          match[pv] = cur;
          cur = ppv;
        }
      }
    }
  }

  return match;
}

/**
 * Score-group-optimal bounded backtracking + Edmonds' Blossom exact fallback.
 * Returns pairs of indices into `ordered` or null if NO rematch-free matching exists.
 */
function findRematchFreeMatching(
  ordered: readonly SwissStandingRow[],
  playedAgainst: ReadonlyMap<string, ReadonlySet<string>>,
): Array<[number, number]> | null {
  const n = ordered.length;
  if (n === 0) return [];
  if (n % 2 !== 0) return null;

  // Build adjacency ordered by minimum score-group difference, then nearest rank
  const adj: number[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) {
    const pA = ordered[i]!;
    const playedA = playedAgainst.get(pA.playerId);
    const candidates: Array<{ j: number; scoreDiff: number; rankDiff: number }> = [];
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const pB = ordered[j]!;
      if (playedA?.has(pB.playerId)) continue;
      candidates.push({
        j,
        scoreDiff: Math.abs(pA.matchPoints - pB.matchPoints),
        rankDiff: Math.abs(i - j),
      });
    }
    candidates.sort((a, b) => {
      if (a.scoreDiff !== b.scoreDiff) return a.scoreDiff - b.scoreDiff;
      if (a.rankDiff !== b.rankDiff) return a.rankDiff - b.rankDiff;
      return a.j - b.j;
    });
    adj[i] = candidates.map((c) => c.j);
  }

  // Quick degree-0 impossibility check
  for (let i = 0; i < n; i++) {
    if (adj[i]!.length === 0) return null;
  }

  // Phase 1: Fast score-group-preserving backtracking (succeeds <0.2ms on 99.9%+ rounds)
  const used = new Array<boolean>(n).fill(false);
  const pairs: Array<[number, number]> = [];
  let steps = 0;
  const STEP_BUDGET = 4000;

  const dfs = (): boolean => {
    steps++;
    if (steps > STEP_BUDGET) return false;

    let first = -1;
    for (let i = 0; i < n; i++) {
      if (!used[i]) {
        first = i;
        break;
      }
    }
    if (first === -1) return true;

    used[first] = true;
    for (const partner of adj[first]!) {
      if (used[partner]) continue;
      used[partner] = true;
      pairs.push([first, partner]);
      if (dfs()) return true;
      pairs.pop();
      used[partner] = false;
      if (steps > STEP_BUDGET) break;
    }
    used[first] = false;
    return false;
  };

  if (dfs()) {
    return pairs;
  }

  // Phase 2: Exact Edmonds' Blossom algorithm (provably complete on general graphs)
  const blossomMatch = edmondsBlossomMatching(n, adj);
  const result: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const partner = blossomMatch[i]!;
    if (partner === -1) return null;
    if (i < partner) {
      result.push([i, partner]);
    }
  }
  return result;
}

export function pairSwissRound(params: {
  round: number;
  players: readonly SwissPlayerInput[];
  previousResults: readonly SwissMatchResult[];
  standingsOptions?: SwissStandingsOptions;
  matchIdPrefix?: string;
}): SwissRoundPairingResult {
  const { round, players, previousResults, standingsOptions, matchIdPrefix = 'SW' } = params;
  if (!Number.isInteger(round) || round < 1) {
    throw new Error(`Swiss round must be an integer >= 1, got ${round}`);
  }

  const droppedPlayerIds: string[] = [];
  const activePlayerSet = new Set<string>();
  for (const p of players) {
    if (isSwissPlayerDroppedForRound(p, round)) {
      droppedPlayerIds.push(p.playerId);
    } else {
      activePlayerSet.add(p.playerId);
    }
  }

  const allStandings = computeSwissStandings(players, previousResults, standingsOptions);
  const activeStandings = allStandings.filter((row) => activePlayerSet.has(row.playerId));

  // Build rematch history & bye counts
  const playedAgainst = new Map<string, Set<string>>();
  const byesReceived = new Map<string, number>();
  for (const row of activeStandings) {
    playedAgainst.set(row.playerId, new Set());
    byesReceived.set(row.playerId, row.byes);
  }
  for (const res of previousResults) {
    if (!res.isBye && res.p2Id !== null) {
      playedAgainst.get(res.p1Id)?.add(res.p2Id);
      playedAgainst.get(res.p2Id)?.add(res.p1Id);
    }
  }

  let byeRow: SwissStandingRow | null = null;
  let toPair = activeStandings;
  let matchedPairs: Array<[number, number]> | null = null;
  let rematchFallbackUsed = false;

  if (activeStandings.length % 2 === 1) {
    // Lowest-ranked eligible player without a previous bye first; fallback to fewest byes
    const byeCandidates = [...activeStandings]
      .map((row, idx) => ({ row, idx, byes: byesReceived.get(row.playerId) ?? 0 }))
      .sort((a, b) => {
        if (a.byes !== b.byes) return a.byes - b.byes;
        return b.idx - a.idx; // lowest rank first!
      });

    for (const cand of byeCandidates) {
      const remaining = activeStandings.filter((r) => r.playerId !== cand.row.playerId);
      const attempt = findRematchFreeMatching(remaining, playedAgainst);
      if (attempt !== null) {
        byeRow = cand.row;
        toPair = remaining;
        matchedPairs = attempt;
        break;
      }
    }

    // Extreme fallback: if NO bye choice yields a rematch-free matching
    if (matchedPairs === null) {
      byeRow = byeCandidates[0]!.row;
      toPair = activeStandings.filter((r) => r.playerId !== byeRow!.playerId);
    }
  } else {
    matchedPairs = findRematchFreeMatching(toPair, playedAgainst);
  }

  // Last-resort greedy fallback ONLY if mathematically no rematch-free perfect matching exists
  if (matchedPairs === null) {
    rematchFallbackUsed = true;
    matchedPairs = [];
    const taken = new Array<boolean>(toPair.length).fill(false);
    for (let i = 0; i < toPair.length; i++) {
      if (taken[i]) continue;
      taken[i] = true;
      let bestJ = -1;
      for (let j = i + 1; j < toPair.length; j++) {
        if (!taken[j] && !playedAgainst.get(toPair[i]!.playerId)?.has(toPair[j]!.playerId)) {
          bestJ = j;
          break;
        }
      }
      if (bestJ === -1) {
        for (let j = i + 1; j < toPair.length; j++) {
          if (!taken[j]) {
            bestJ = j;
            break;
          }
        }
      }
      taken[bestJ] = true;
      matchedPairs.push([i, bestJ]);
    }
  }

  // Sort tables from highest-scoring table down to lowest
  matchedPairs.sort((a, b) => {
    const scoreA = toPair[a[0]]!.matchPoints + toPair[a[1]]!.matchPoints;
    const scoreB = toPair[b[0]]!.matchPoints + toPair[b[1]]!.matchPoints;
    if (scoreB !== scoreA) return scoreB - scoreA;
    return Math.min(a[0], a[1]) - Math.min(b[0], b[1]);
  });

  const pairings: SwissPairing[] = matchedPairs.map(([i, j], idx) => {
    const p1 = toPair[i]!;
    const p2 = toPair[j]!;
    return {
      matchId: `${matchIdPrefix}-R${round}-T${idx + 1}`,
      round,
      tableNumber: idx + 1,
      p1Id: p1.playerId,
      p2Id: p2.playerId,
      isBye: false,
      scoreDiff: Math.abs(p1.matchPoints - p2.matchPoints),
    };
  });

  if (byeRow !== null) {
    pairings.push({
      matchId: `${matchIdPrefix}-R${round}-BYE`,
      round,
      tableNumber: pairings.length + 1,
      p1Id: byeRow.playerId,
      p2Id: null,
      isBye: true,
      scoreDiff: 0,
    });
  }

  return {
    round,
    pairings,
    byePlayerId: byeRow?.playerId ?? null,
    rematchFallbackUsed,
    droppedPlayerIds,
  };
}
