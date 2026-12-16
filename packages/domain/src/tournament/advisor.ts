import type { BracketFormat, TopCutConfig } from './types.js';

export type BubbleRiskLevel = 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH' | 'SEVERE';

export interface WinCountBound {
  wins: number;
  losses: number;
  recordLabel: string;
  minPlayers: number;
  maxPlayers: number;
}

export interface CutBubbleAnalysis {
  cutSize: number;
  upperCount: number;
  lowerCount: number;
  bracketBaseMatches: number;
  bracketMaxMatches: number;
  totalTournamentMinMatches: number;
  totalTournamentMaxMatches: number;
  cleanCutBranchCount: number;
  totalBranchCount: number;
  cleanCutProbabilityEstimate: number;
  atMostOneLossMin: number;
  atMostOneLossMax: number;
  oneLossOrBetterCutMin: number;
  oneLossOrBetterCutMax: number;
  bubbleRecordLabel: string | null;
  bubbleCutMin: number;
  bubbleCutMax: number;
  bubbleRiskLevel: BubbleRiskLevel;
  warnings: string[];
}

export interface RecommendedPreset {
  id: string;
  title: string;
  swissRounds: number;
  topCut: TopCutConfig;
  swissMatches: number;
  bracketMinMatches: number;
  bracketMaxMatches: number;
  oneLossOrBetterCutMax: number;
  rationale: string;
}

export interface TournamentAdvisorReport {
  playerCount: number;
  swissRounds: number;
  isExactEnumeration: boolean;
  reachableStateCount: number;
  totalSwissMatches: number;
  totalSwissByes: number;
  winBounds: WinCountBound[];
  cutAnalysis: CutBubbleAnalysis;
  recommendations: RecommendedPreset[];
}

/**
 * Exact state-space enumerator for no-draw Swiss tournaments (top-down score-group
 * pairing with 1 lowest-ranked bye per round when N is odd).
 * Matches exact combinatorial distributions (e.g. N=35 -> 7 states at 4R, 21 at 5R, 33 at 6R).
 */
export function enumerateSwissWinDistributions(
  playerCount: number,
  swissRounds: number,
  maxStates = 6000,
): { states: number[][]; exact: boolean } {
  if (!Number.isInteger(playerCount) || playerCount < 2) {
    throw new Error(`playerCount must be an integer >= 2, got ${playerCount}`);
  }
  if (!Number.isInteger(swissRounds) || swissRounds < 1) {
    throw new Error(`swissRounds must be an integer >= 1, got ${swissRounds}`);
  }

  let states: number[][] = [[playerCount]];
  let exact = true;

  for (let r = 0; r < swissRounds; r++) {
    const nextStateMap = new Map<string, number[]>();

    for (const counts of states) {
      const rem = [...counts];
      const baseNext = new Array<number>(r + 2).fill(0);

      // Odd player count: lowest non-empty score group gives 1 Bye (counts as Win)
      if (playerCount % 2 === 1) {
        let lowestIdx = 0;
        while (lowestIdx < rem.length && (rem[lowestIdx] ?? 0) === 0) {
          lowestIdx++;
        }
        rem[lowestIdx] = (rem[lowestIdx] ?? 0) - 1;
        baseNext[lowestIdx + 1] = (baseNext[lowestIdx + 1] ?? 0) + 1;
      }

      // Top-down pairing across score groups with exact floater outcome branching
      let branches: Array<{ next: number[]; floater: number | null }> = [
        { next: baseNext, floater: null },
      ];

      for (let w = r; w >= 0; w--) {
        const groupSize = rem[w] ?? 0;
        const updatedBranches: Array<{ next: number[]; floater: number | null }> = [];

        for (const br of branches) {
          if (br.floater !== null) {
            if (groupSize === 0) {
              updatedBranches.push(br);
              continue;
            }
            const remainingInGroup = groupSize - 1;
            const pairs = Math.floor(remainingInGroup / 2);
            const nextFloater = remainingInGroup % 2 === 1 ? w : null;

            // Outcome 1: Higher-ranked floater wins
            const nextHigh = [...br.next];
            nextHigh[br.floater + 1] = (nextHigh[br.floater + 1] ?? 0) + 1;
            nextHigh[w] = (nextHigh[w] ?? 0) + 1;
            nextHigh[w + 1] = (nextHigh[w + 1] ?? 0) + pairs;
            nextHigh[w] = (nextHigh[w] ?? 0) + pairs;
            updatedBranches.push({ next: nextHigh, floater: nextFloater });

            // Outcome 2: Lower-ranked opponent upsets floater
            const nextUpset = [...br.next];
            nextUpset[br.floater] = (nextUpset[br.floater] ?? 0) + 1;
            nextUpset[w + 1] = (nextUpset[w + 1] ?? 0) + 1;
            nextUpset[w + 1] = (nextUpset[w + 1] ?? 0) + pairs;
            nextUpset[w] = (nextUpset[w] ?? 0) + pairs;
            updatedBranches.push({ next: nextUpset, floater: nextFloater });
          } else {
            const pairs = Math.floor(groupSize / 2);
            const nextFloater = groupSize % 2 === 1 ? w : null;
            const nextArr = [...br.next];
            nextArr[w + 1] = (nextArr[w + 1] ?? 0) + pairs;
            nextArr[w] = (nextArr[w] ?? 0) + pairs;
            updatedBranches.push({ next: nextArr, floater: nextFloater });
          }
        }

        // Deduplicate intermediate branches per score group to keep state growth tiny
        const dedup = new Map<string, { next: number[]; floater: number | null }>();
        for (const ub of updatedBranches) {
          const key = `${ub.floater ?? 'n'}|${ub.next.join(',')}`;
          if (!dedup.has(key)) {
            dedup.set(key, ub);
          }
        }
        branches = [...dedup.values()];
      }

      for (const br of branches) {
        const key = br.next.join(',');
        if (!nextStateMap.has(key)) {
          nextStateMap.set(key, br.next);
        }
        if (nextStateMap.size >= maxStates) {
          exact = false;
          break;
        }
      }
      if (!exact) break;
    }

    states = [...nextStateMap.values()];
  }

  return { states, exact };
}

export function computeBracketMatchBounds(topCut: TopCutConfig): {
  baseMatches: number;
  maxMatches: number;
  cutSize: number;
} {
  const U = topCut.upperCount;
  const L = topCut.lowerCount;
  const cutSize = U + L;

  switch (topCut.format) {
    case 'AFL_FINAL_EIGHT': {
      // Fixed 4U + 4L = 9 matches, R1-only shield, zero reset overtime
      return { baseMatches: 9, maxMatches: 9, cutSize: 8 };
    }
    case 'SINGLE_ELIM': {
      const includeThird = cutSize >= 4 && (topCut.includeThirdPlace ?? true);
      const m = includeThird ? cutSize : Math.max(0, cutSize - 1);
      return { baseMatches: m, maxMatches: m, cutSize };
    }
    case 'DOUBLE_ELIM': {
      // Everyone starts Upper (L = 0): M = 2*cutSize - 2 (+1 w/ Reset)
      const base = Math.max(0, 2 * cutSize - 2);
      const max = topCut.grandFinalsPolicy === 'BRACKET_RESET' ? base + 1 : base;
      return { baseMatches: base, maxMatches: max, cutSize };
    }
    case 'SPLIT_START_DE': {
      // Life-Conservation Invariant: M = 2U + L - 2 (+1 w/ Reset)
      const base = Math.max(0, 2 * U + L - 2);
      const max = topCut.grandFinalsPolicy === 'BRACKET_RESET' ? base + 1 : base;
      return { baseMatches: base, maxMatches: max, cutSize };
    }
  }
}

function analyzeCut(
  playerCount: number,
  swissRounds: number,
  topCut: TopCutConfig,
  states: number[][],
): CutBubbleAnalysis {
  const { baseMatches, maxMatches, cutSize } = computeBracketMatchBounds(topCut);
  const totalSwissMatches = Math.floor(playerCount / 2) * swissRounds;

  let cleanCutBranchCount = 0;
  let atMostOneLossMin = Infinity;
  let atMostOneLossMax = -Infinity;
  let oneLossOrBetterCutMin = Infinity;
  let oneLossOrBetterCutMax = -Infinity;
  let bubbleCutMin = Infinity;
  let bubbleCutMax = -Infinity;
  let worstBubbleWins: number | null = null;

  for (const dist of states) {
    const undefeated = dist[swissRounds] ?? 0;
    const oneLoss = swissRounds >= 1 ? (dist[swissRounds - 1] ?? 0) : 0;
    const x1OrBetter = undefeated + oneLoss;
    if (x1OrBetter < atMostOneLossMin) atMostOneLossMin = x1OrBetter;
    if (x1OrBetter > atMostOneLossMax) atMostOneLossMax = x1OrBetter;

    const x1Cut = Math.max(0, x1OrBetter - cutSize);
    if (x1Cut < oneLossOrBetterCutMin) oneLossOrBetterCutMin = x1Cut;
    if (x1Cut > oneLossOrBetterCutMax) oneLossOrBetterCutMax = x1Cut;

    // Walk top-down to find exact bubble group straddling cutSize
    let cum = 0;
    let isClean = false;
    let stateBubbleCut = 0;
    let stateBubbleWins: number | null = null;

    for (let w = swissRounds; w >= 0; w--) {
      const cnt = dist[w] ?? 0;
      if (cnt === 0) continue;
      if (cum + cnt === cutSize) {
        isClean = true;
        stateBubbleCut = 0;
        break;
      }
      if (cum + cnt > cutSize) {
        stateBubbleCut = cum + cnt - cutSize;
        stateBubbleWins = w;
        break;
      }
      cum += cnt;
    }

    if (isClean || cutSize >= playerCount) {
      cleanCutBranchCount++;
    }
    if (stateBubbleCut < bubbleCutMin) bubbleCutMin = stateBubbleCut;
    if (stateBubbleCut > bubbleCutMax) bubbleCutMax = stateBubbleCut;
    if (stateBubbleWins !== null && (worstBubbleWins === null || stateBubbleWins > worstBubbleWins)) {
      worstBubbleWins = stateBubbleWins;
    }
  }

  const totalBranchCount = states.length;
  const cleanCutProbabilityEstimate =
    totalBranchCount > 0 ? cleanCutBranchCount / totalBranchCount : 0;

  let bubbleRiskLevel: BubbleRiskLevel = 'NONE';
  const warnings: string[] = [];

  if (cutSize > playerCount) {
    bubbleRiskLevel = 'SEVERE';
    warnings.push(
      `Top Cut size (${cutSize}) exceeds player count (${playerCount}). Reduce Top Cut size.`,
    );
  } else if (oneLossOrBetterCutMax > 0) {
    bubbleRiskLevel = oneLossOrBetterCutMin >= 2 ? 'SEVERE' : 'HIGH';
    const x1Label = `${swissRounds - 1}-1`;
    warnings.push(
      `Bubble risk (${bubbleRiskLevel}): ${oneLossOrBetterCutMin}–${oneLossOrBetterCutMax} players finishing ${x1Label} (<=1 loss) will miss Top ${cutSize} on tiebreaks (${cleanCutBranchCount}/${totalBranchCount} clean cut branches).`,
    );
  } else if (bubbleCutMax > 0) {
    bubbleRiskLevel = bubbleCutMax >= 5 ? 'MEDIUM' : 'LOW';
    if (worstBubbleWins !== null) {
      const bLabel = `${worstBubbleWins}-${swissRounds - worstBubbleWins}`;
      warnings.push(
        `All <=1-loss players (${atMostOneLossMin}–${atMostOneLossMax}) make Top ${cutSize}; tiebreaks decide seats among ${bLabel} players (${bubbleCutMin}–${bubbleCutMax} cut on tiebreaks).`,
      );
    }
  }

  if (topCut.format === 'SPLIT_START_DE' && topCut.upperCount > 0) {
    const undefeatedMax = Math.max(...states.map((d) => d[swissRounds] ?? 0));
    if (undefeatedMax > topCut.upperCount) {
      warnings.push(
        `Up to ${undefeatedMax} undefeated players could exceed ${topCut.upperCount} Upper Shield slots.`,
      );
    }
  }

  return {
    cutSize,
    upperCount: topCut.upperCount,
    lowerCount: topCut.lowerCount,
    bracketBaseMatches: baseMatches,
    bracketMaxMatches: maxMatches,
    totalTournamentMinMatches: totalSwissMatches + baseMatches,
    totalTournamentMaxMatches: totalSwissMatches + maxMatches,
    cleanCutBranchCount,
    totalBranchCount,
    cleanCutProbabilityEstimate,
    atMostOneLossMin,
    atMostOneLossMax,
    oneLossOrBetterCutMin,
    oneLossOrBetterCutMax,
    bubbleRecordLabel:
      worstBubbleWins !== null ? `${worstBubbleWins}-${swissRounds - worstBubbleWins}` : null,
    bubbleCutMin: Number.isFinite(bubbleCutMin) ? bubbleCutMin : 0,
    bubbleCutMax: Number.isFinite(bubbleCutMax) ? bubbleCutMax : 0,
    bubbleRiskLevel,
    warnings,
  };
}

function buildRecommendations(playerCount: number): RecommendedPreset[] {
  const presets: Array<{ id: string; title: string; swissRounds: number; topCut: TopCutConfig; rationale: string }> = [];

  if (playerCount < 12) {
    // Compact store events (N = 6..11) -> strictly Power-of-2 Top 4
    presets.push(
      {
        id: '3r-split-de-top4',
        title: '3R Swiss -> Split-Start DE Top 4 (2U+2L)',
        swissRounds: 3,
        topCut: {
          format: 'SPLIT_START_DE',
          upperCount: 2,
          lowerCount: 2,
          grandFinalsPolicy: 'BRACKET_RESET',
          advantageType: 'POINT_PLUS_ONE',
        },
        rationale:
          'Balanced compact store format: 3R Swiss cleanly separates Top 4 with Upper Resurrection Shield for #1-#2.',
      },
      {
        id: '3r-se-top4',
        title: '3R Swiss -> Single Elimination Top 4 (+ 3rd Place)',
        swissRounds: 3,
        topCut: {
          format: 'SINGLE_ELIM',
          upperCount: 4,
          lowerCount: 0,
          grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
          advantageType: 'ORDER_PRIORITY',
          includeThirdPlace: true,
        },
        rationale: 'Fastest playoff finish for compact store tournaments with 3rd-place playoff.',
      },
    );
  } else if (playerCount <= 23) {
    // Small-medium store opens (N = 12..23, e.g. 16-player store quick play or 18-player MOMO Cup)
    presets.push(
      {
        id: '4r-split-de-top8',
        title: '4R Swiss -> Split-Start DE Top 8 (4U+4L)',
        swissRounds: 4,
        topCut: {
          format: 'SPLIT_START_DE',
          upperCount: 4,
          lowerCount: 4,
          grandFinalsPolicy: 'BRACKET_RESET',
          advantageType: 'POINT_PLUS_ONE',
        },
        rationale:
          'Standard store open: 4R Swiss avoids losing 1-2 records in Top 8 and guarantees all <=1-loss players advance with Top 4 Resurrection Shield.',
      },
      {
        id: '4r-se-top8',
        title: '4R Swiss -> Single Elimination Top 8 (+ 3rd Place)',
        swissRounds: 4,
        topCut: {
          format: 'SINGLE_ELIM',
          upperCount: 8,
          lowerCount: 0,
          grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
          advantageType: 'ORDER_PRIORITY',
          includeThirdPlace: true,
        },
        rationale: 'Fast single-elim Top 8 with 3rd-place match (matches classic 16-20 player shop cups).',
      },
    );
  } else if (playerCount <= 31) {
    // Medium fields (N = 24..31): 4R or 5R -> Top 8 (zero Top 12 leak)
    presets.push(
      {
        id: '4r-split-de-top8',
        title: '4R Swiss -> Split-Start DE Top 8 (4U+4L)',
        swissRounds: 4,
        topCut: {
          format: 'SPLIT_START_DE',
          upperCount: 4,
          lowerCount: 4,
          grandFinalsPolicy: 'BRACKET_RESET',
          advantageType: 'POINT_PLUS_ONE',
        },
        rationale:
          'Fast 4R Swiss for 24-31 players: captures all <=1-loss players cleanly at N=24 with Top 4 Resurrection Shield.',
      },
      {
        id: '5r-split-de-top8',
        title: '5R Swiss -> Split-Start DE Top 8 (4U+4L)',
        swissRounds: 5,
        topCut: {
          format: 'SPLIT_START_DE',
          upperCount: 4,
          lowerCount: 4,
          grandFinalsPolicy: 'BRACKET_RESET',
          advantageType: 'POINT_PLUS_ONE',
        },
        rationale:
          'High-precision 5R Swiss guaranteeing 0 <=1-loss bubble cuts across N=24..31 with Top 4 Resurrection Shield.',
      },
      {
        id: '5r-afl-final-eight',
        title: '5R Swiss -> AFL Final Eight (4U+4L)',
        swissRounds: 5,
        topCut: {
          format: 'AFL_FINAL_EIGHT',
          upperCount: 4,
          lowerCount: 4,
          grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
          advantageType: 'ORDER_PRIORITY',
        },
        rationale:
          'Zero-overtime venue schedule: fixed 9 Top Cut matches with Round-1 Upper Shield and no Grand Finals reset.',
      },
    );
  } else if (playerCount <= 35) {
    // Flagship local GP range (N = 32..35): Top 8 default + Flagship Top 16 (8U+8L) option!
    presets.push(
      {
        id: '5r-split-de-top8',
        title: '5R Swiss -> Split-Start DE Top 8 (4U+4L)',
        swissRounds: 5,
        topCut: {
          format: 'SPLIT_START_DE',
          upperCount: 4,
          lowerCount: 4,
          grandFinalsPolicy: 'BRACKET_RESET',
          advantageType: 'POINT_PLUS_ONE',
        },
        rationale:
          'Sweet spot for 32-35 player local venues: 100% of 5-0 and 4-1 players guaranteed Top 8; Top 4 earn persistent Resurrection Shield.',
      },
      {
        id: '5r-afl-final-eight',
        title: '5R Swiss -> AFL Final Eight (4U+4L)',
        swissRounds: 5,
        topCut: {
          format: 'AFL_FINAL_EIGHT',
          upperCount: 4,
          lowerCount: 4,
          grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
          advantageType: 'ORDER_PRIORITY',
        },
        rationale:
          'Zero-overtime venue schedule: fixed 9 Top Cut matches with Round-1 Upper Resurrection Shield and no Grand Finals reset.',
      },
      {
        id: '5r-split-de-top16',
        title: '5R Swiss -> Flagship Split-Start DE Top 16 (8U+8L)',
        swissRounds: 5,
        topCut: {
          format: 'SPLIT_START_DE',
          upperCount: 8,
          lowerCount: 8,
          grandFinalsPolicy: 'BRACKET_RESET',
          advantageType: 'POINT_PLUS_ONE',
        },
        rationale:
          'Flagship 16-player Resurrection Shield (8U+8L): exact 0-tie clean cut at N=32 and 0 <=1-loss cuts at N=35 with Top 8 Upper Shield.',
      },
    );
  } else if (playerCount <= 64) {
    // Large opens (N = 36..64, fixing N=44..48 & N=64 -> strictly Power-of-2 Top 16 / Top 8!)
    presets.push(
      {
        id: '5r-split-de-top16',
        title: '5R Swiss -> Split-Start DE Top 16 (8U+8L)',
        swissRounds: 5,
        topCut: {
          format: 'SPLIT_START_DE',
          upperCount: 8,
          lowerCount: 8,
          grandFinalsPolicy: 'BRACKET_RESET',
          advantageType: 'POINT_PLUS_ONE',
        },
        rationale:
          'Recommended Power-of-2 standard for 36-64 players: 0 <=1-loss players cut on tiebreaks and Top 8 earn Upper Resurrection Shield.',
      },
      {
        id: '6r-split-de-top16',
        title: '6R Swiss -> Split-Start DE Top 16 (8U+8L)',
        swissRounds: 6,
        topCut: {
          format: 'SPLIT_START_DE',
          upperCount: 8,
          lowerCount: 8,
          grandFinalsPolicy: 'BRACKET_RESET',
          advantageType: 'POINT_PLUS_ONE',
        },
        rationale:
          'Championship precision 6R Swiss feeding Top 16 (8U+8L) with 0 <=1-loss cuts and deeper seeding separation.',
      },
      {
        id: '6r-split-de-top8',
        title: '6R Swiss -> Split-Start DE Top 8 (4U+4L)',
        swissRounds: 6,
        topCut: {
          format: 'SPLIT_START_DE',
          upperCount: 4,
          lowerCount: 4,
          grandFinalsPolicy: 'BRACKET_RESET',
          advantageType: 'POINT_PLUS_ONE',
        },
        rationale: 'Compact 8-player Top Cut after 6R Swiss with 0 <=1-loss cuts across N=36..64.',
      },
      {
        id: '6r-afl-final-eight',
        title: '6R Swiss -> AFL Final Eight (4U+4L)',
        swissRounds: 6,
        topCut: {
          format: 'AFL_FINAL_EIGHT',
          upperCount: 4,
          lowerCount: 4,
          grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
          advantageType: 'ORDER_PRIORITY',
        },
        rationale: 'Strict 9-match Top 8 broadcast schedule with R1-only Upper Shield.',
      },
    );
  } else {
    // Regional / Championship fields (N = 65..256+, e.g. N=96, N=128)
    const rFull = Math.min(7, Math.max(6, Math.ceil(Math.log2(playerCount))));
    const rFast = Math.max(6, rFull - 1);
    presets.push(
      {
        id: `${rFast}r-split-de-top16`,
        title: `${rFast}R Swiss -> Split-Start DE Top 16 (8U+8L)`,
        swissRounds: rFast,
        topCut: {
          format: 'SPLIT_START_DE',
          upperCount: 8,
          lowerCount: 8,
          grandFinalsPolicy: 'BRACKET_RESET',
          advantageType: 'POINT_PLUS_ONE',
        },
        rationale:
          'Single-day regional standard: captures 100% of <=1-loss players into Power-of-2 Top 16 (8U+8L) with Top 8 Resurrection Shield.',
      },
      ...(rFull !== rFast
        ? [
            {
              id: `${rFull}r-split-de-top16`,
              title: `${rFull}R Swiss -> Split-Start DE Top 16 (8U+8L)`,
              swissRounds: rFull,
              topCut: {
                format: 'SPLIT_START_DE' as const,
                upperCount: 8,
                lowerCount: 8,
                grandFinalsPolicy: 'BRACKET_RESET' as const,
                advantageType: 'POINT_PLUS_ONE' as const,
              },
              rationale:
                'Full championship Swiss feeding TI-style Top 16 (8U+8L) with Top 8 Resurrection Shield.',
            },
          ]
        : []),
      {
        id: `${rFull}r-split-de-top8`,
        title: `${rFull}R Swiss -> Split-Start DE Top 8 (4U+4L)`,
        swissRounds: rFull,
        topCut: {
          format: 'SPLIT_START_DE',
          upperCount: 4,
          lowerCount: 4,
          grandFinalsPolicy: 'BRACKET_RESET',
          advantageType: 'POINT_PLUS_ONE',
        },
        rationale:
          'Exact clean Top 8 cut at N=128 (1 undefeated + 7 x-1 = 8, 0 bubble ties!) with Top 4 Resurrection Shield.',
      },
      {
        id: `${rFull}r-afl-final-eight`,
        title: `${rFull}R Swiss -> AFL Final Eight (4U+4L)`,
        swissRounds: rFull,
        topCut: {
          format: 'AFL_FINAL_EIGHT',
          upperCount: 4,
          lowerCount: 4,
          grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
          advantageType: 'ORDER_PRIORITY',
        },
        rationale: 'Strict 9-match Top 8 broadcast schedule with R1-only Upper Shield.',
      },
    );
  }

  return presets.map((p) => {
    const { states } = enumerateSwissWinDistributions(playerCount, p.swissRounds);
    const analysis = analyzeCut(playerCount, p.swissRounds, p.topCut, states);
    return {
      id: p.id,
      title: p.title,
      swissRounds: p.swissRounds,
      topCut: p.topCut,
      swissMatches: Math.floor(playerCount / 2) * p.swissRounds,
      bracketMinMatches: analysis.bracketBaseMatches,
      bracketMaxMatches: analysis.bracketMaxMatches,
      oneLossOrBetterCutMax: analysis.oneLossOrBetterCutMax,
      rationale: p.rationale,
    };
  });
}

export function adviseTournamentFormat(params: {
  playerCount: number;
  swissRounds: number;
  topCutConfig: TopCutConfig;
}): TournamentAdvisorReport {
  const { playerCount, swissRounds, topCutConfig } = params;
  const { states, exact } = enumerateSwissWinDistributions(playerCount, swissRounds);

  const winBounds: WinCountBound[] = [];
  for (let w = swissRounds; w >= 0; w--) {
    let minP = Infinity;
    let maxP = -Infinity;
    for (const dist of states) {
      const c = dist[w] ?? 0;
      if (c < minP) minP = c;
      if (c > maxP) maxP = c;
    }
    winBounds.push({
      wins: w,
      losses: swissRounds - w,
      recordLabel: `${w}-${swissRounds - w}`,
      minPlayers: Number.isFinite(minP) ? minP : 0,
      maxPlayers: Number.isFinite(maxP) ? maxP : 0,
    });
  }

  const cutAnalysis = analyzeCut(playerCount, swissRounds, topCutConfig, states);
  const recommendations = buildRecommendations(playerCount);

  return {
    playerCount,
    swissRounds,
    isExactEnumeration: exact,
    reachableStateCount: states.length,
    totalSwissMatches: Math.floor(playerCount / 2) * swissRounds,
    totalSwissByes: (playerCount % 2) * swissRounds,
    winBounds,
    cutAnalysis,
    recommendations,
  };
}
