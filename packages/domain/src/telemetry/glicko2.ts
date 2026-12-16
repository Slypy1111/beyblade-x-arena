/**
 * Mark Glickman's Glicko-2 rating system implementation (pure TypeScript).
 */

const GLICKO2_SCALE = 173.7178;
const DEFAULT_RATING = 1500;
const DEFAULT_RD = 350;
const DEFAULT_VOLATILITY = 0.06;
const DEFAULT_TAU = 0.5;
const CONVERGENCE_EPSILON = 1e-6;

export interface Glicko2Rating {
  playerId: string;
  rating: number;
  rd: number;
  volatility: number;
  matchesPlayed: number;
}

export interface Glicko2OpponentResult {
  opponentRating: number;
  opponentRd: number;
  score: number; // 1 = win, 0 = loss, 0.5 = draw
}

export interface Glicko2MatchOutcome {
  p1Id: string;
  p2Id: string;
  winnerId: string | null; // null = draw (unused in standard Beyblade X)
}

export interface Glicko2Options {
  tau?: number;
  maxRd?: number;
}

export function createDefaultGlicko2Rating(
  playerId: string,
  overrides?: Partial<Omit<Glicko2Rating, 'playerId'>>,
): Glicko2Rating {
  return {
    playerId,
    rating: overrides?.rating ?? DEFAULT_RATING,
    rd: overrides?.rd ?? DEFAULT_RD,
    volatility: overrides?.volatility ?? DEFAULT_VOLATILITY,
    matchesPlayed: overrides?.matchesPlayed ?? 0,
  };
}

function g(phi: number): number {
  return 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
}

function expectedScore(mu: number, muJ: number, phiJ: number): number {
  return 1 / (1 + Math.exp(-g(phiJ) * (mu - muJ)));
}

/**
 * Updates a single player's Glicko-2 rating over one rating period using
 * Mark Glickman's exact Illinois volatility convergence algorithm.
 */
export function updateGlicko2Player(
  player: Glicko2Rating,
  opponents: readonly Glicko2OpponentResult[],
  options: Glicko2Options = {},
): Glicko2Rating {
  const tau = options.tau ?? DEFAULT_TAU;
  const maxRd = options.maxRd ?? DEFAULT_RD;

  const mu = (player.rating - DEFAULT_RATING) / GLICKO2_SCALE;
  const phi = player.rd / GLICKO2_SCALE;
  const sigma = player.volatility;

  if (opponents.length === 0) {
    const phiStar = Math.sqrt(phi * phi + sigma * sigma);
    return {
      ...player,
      rd: Math.min(maxRd, phiStar * GLICKO2_SCALE),
    };
  }

  let vInv = 0;
  let deltaSum = 0;

  for (const opp of opponents) {
    const muJ = (opp.opponentRating - DEFAULT_RATING) / GLICKO2_SCALE;
    const phiJ = opp.opponentRd / GLICKO2_SCALE;
    const gJ = g(phiJ);
    const eJ = expectedScore(mu, muJ, phiJ);
    vInv += gJ * gJ * eJ * (1 - eJ);
    deltaSum += gJ * (opp.score - eJ);
  }

  const v = 1 / vInv;
  const delta = v * deltaSum;

  const a = Math.log(sigma * sigma);
  const phi2 = phi * phi;
  const delta2 = delta * delta;
  const tau2 = tau * tau;

  const f = (x: number): number => {
    const ex = Math.exp(x);
    const denom = phi2 + v + ex;
    return (ex * (delta2 - phi2 - v - ex)) / (2 * denom * denom) - (x - a) / tau2;
  };

  let A = a;
  let B: number;
  if (delta2 > phi2 + v) {
    B = Math.log(delta2 - phi2 - v);
  } else {
    let k = 1;
    while (f(a - k * tau) < 0 && k < 1000) {
      k++;
    }
    B = a - k * tau;
  }

  let fA = f(A);
  let fB = f(B);

  let iter = 0;
  while (Math.abs(B - A) > CONVERGENCE_EPSILON && iter < 1000) {
    iter++;
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else {
      fA = fA / 2;
    }
    B = C;
    fB = fC;
  }

  const sigmaPrime = Math.exp(A / 2);
  const phiStar = Math.sqrt(phi2 + sigmaPrime * sigmaPrime);
  const phiPrime = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  const muPrime = mu + phiPrime * phiPrime * deltaSum;

  return {
    playerId: player.playerId,
    rating: DEFAULT_RATING + GLICKO2_SCALE * muPrime,
    rd: Math.min(maxRd, GLICKO2_SCALE * phiPrime),
    volatility: sigmaPrime,
    matchesPlayed: player.matchesPlayed + opponents.length,
  };
}

/**
 * Batch rating-period update across all players from a tournament or round's match outcomes.
 * Simultaneously evaluates every player against opponents' pre-period ratings.
 */
export function updateGlicko2Ratings(
  ratings: ReadonlyMap<string, Glicko2Rating> | readonly Glicko2Rating[],
  outcomes: readonly Glicko2MatchOutcome[],
  options: Glicko2Options = {},
): Map<string, Glicko2Rating> {
  const prePeriod = new Map<string, Glicko2Rating>();
  if (Array.isArray(ratings)) {
    for (const r of ratings) prePeriod.set(r.playerId, r);
  } else {
    for (const [id, r] of (ratings as ReadonlyMap<string, Glicko2Rating>).entries()) {
      prePeriod.set(id, r);
    }
  }

  // Ensure every player appearing in outcomes has a baseline rating
  for (const m of outcomes) {
    if (!prePeriod.has(m.p1Id)) prePeriod.set(m.p1Id, createDefaultGlicko2Rating(m.p1Id));
    if (!prePeriod.has(m.p2Id)) prePeriod.set(m.p2Id, createDefaultGlicko2Rating(m.p2Id));
  }

  const oppLists = new Map<string, Glicko2OpponentResult[]>();
  for (const id of prePeriod.keys()) {
    oppLists.set(id, []);
  }

  for (const m of outcomes) {
    const r1 = prePeriod.get(m.p1Id)!;
    const r2 = prePeriod.get(m.p2Id)!;
    const s1 = m.winnerId === null ? 0.5 : m.winnerId === m.p1Id ? 1 : 0;
    const s2 = m.winnerId === null ? 0.5 : m.winnerId === m.p2Id ? 1 : 0;

    oppLists.get(m.p1Id)!.push({
      opponentRating: r2.rating,
      opponentRd: r2.rd,
      score: s1,
    });
    oppLists.get(m.p2Id)!.push({
      opponentRating: r1.rating,
      opponentRd: r1.rd,
      score: s2,
    });
  }

  const postPeriod = new Map<string, Glicko2Rating>();
  for (const [id, r] of prePeriod.entries()) {
    postPeriod.set(id, updateGlicko2Player(r, oppLists.get(id) ?? [], options));
  }
  return postPeriod;
}
