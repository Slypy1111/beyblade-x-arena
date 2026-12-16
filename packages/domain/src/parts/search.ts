import { OFFICIAL_PARTS_CATALOG, type PartCatalogMap } from './catalog.js';
import type {
  BeyType,
  HardwareSlot,
  MoldGroup,
  PartCategory,
  PartDefinition,
  PartLine,
  RatchetKind,
  SpinDirection,
  TypeColorToken,
} from './types.js';
import { getCompatiblePartsForSlot } from './validator.js';

export interface PartSearchOptions {
  slot?: HardwareSlot;
  category?: PartCategory;
  categories?: readonly PartCategory[];
  line?: PartLine;
  beyType?: BeyType;
  spinDirection?: SpinDirection;
  ratchetKind?: RatchetKind;
  compatibleWithPartIds?: readonly string[];
  excludedMoldIds?: ReadonlySet<string>;
  limit?: number;
}

export interface PartSearchHit {
  part: PartDefinition;
  score: number;
  matchedTerm: string;
}

interface IndexedTerm {
  term: string;
  normalized: string;
  compact: string;
  compactTokens: string[];
  weight: number;
}

function normalizeQuery(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Strips hyphens, spaces, underscores, and common delimiters so
 * "960" matches "9-60", "wizardrod" matches "Wizard Rod", and "ux20" matches "UX-20".
 */
export function compactNormalizePartTerm(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[\s\-_.'()（）【】/]+/g, '');
}

/**
 * Bounded Damerau-Levenshtein edit distance with early exit once every cell exceeds maxDist.
 * Supports adjacent transpositions (e.g. "pheonix" -> "phoenix" = 1 edit).
 */
function boundedEditDistance(a: string, b: string, maxDist: number): number {
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
  if (a === b) return 0;
  if (lenA === 0) return lenB;
  if (lenB === 0) return lenA;

  let prev2 = new Array<number>(lenB + 1).fill(0);
  let prev1 = new Array<number>(lenB + 1);
  let curr = new Array<number>(lenB + 1);
  for (let j = 0; j <= lenB; j++) prev1[j] = j;

  for (let i = 1; i <= lenA; i++) {
    curr[0] = i;
    let rowMin = curr[0]!;
    const chA = a.charCodeAt(i - 1);

    for (let j = 1; j <= lenB; j++) {
      const chB = b.charCodeAt(j - 1);
      const cost = chA === chB ? 0 : 1;
      let val = Math.min(
        prev1[j]! + 1,
        curr[j - 1]! + 1,
        prev1[j - 1]! + cost,
      );
      if (
        i > 1 &&
        j > 1 &&
        chA === b.charCodeAt(j - 2) &&
        a.charCodeAt(i - 2) === chB
      ) {
        val = Math.min(val, prev2[j - 2]! + 1);
      }
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }

    if (rowMin > maxDist) return maxDist + 1;

    const tmp = prev2;
    prev2 = prev1;
    prev1 = curr;
    curr = tmp;
  }

  return prev1[lenB]!;
}

function collectSearchTerms(part: PartDefinition): IndexedTerm[] {
  const raw: Array<{ term: string; weight: number }> = [
    { term: part.id, weight: 1.0 },
    { term: part.canonicalMoldId, weight: 0.9 },
    { term: part.aliases.en, weight: 1.0 },
    { term: part.aliases.ja, weight: 1.0 },
    { term: part.aliases.zhCN, weight: 1.0 },
    { term: part.aliases.zhHK, weight: 1.0 },
  ];
  if (part.aliases.zhTW) {
    raw.push({ term: part.aliases.zhTW, weight: 1.02 });
  }
  if (part.aliases.th) {
    raw.push({ term: part.aliases.th, weight: 1.0 });
  }
  if (part.aliases.hasbro) {
    raw.push({ term: part.aliases.hasbro, weight: 0.95 });
  }
  for (const code of part.aliases.shortCodes) {
    raw.push({ term: code, weight: 1.15 });
  }
  for (const sku of part.aliases.productCodes) {
    raw.push({ term: sku, weight: 1.1 });
  }
  for (const extra of part.aliases.extraAliases) {
    raw.push({ term: extra, weight: 0.9 });
  }

  return raw.map((entry) => {
    const normalized = normalizeQuery(entry.term);
    const compact = compactNormalizePartTerm(entry.term);
    const compactTokens = normalized
      .split(/[\s\-_/()（）]+/)
      .map((tok) => compactNormalizePartTerm(tok))
      .filter((tok) => tok.length > 0);
    return {
      term: entry.term,
      normalized,
      compact,
      compactTokens,
      weight: entry.weight,
    };
  });
}

export class PartSearchIndex {
  private readonly entries: Array<{
    part: PartDefinition;
    terms: IndexedTerm[];
    combinedNormalized: string;
    combinedCompact: string;
  }>;
  private readonly catalogMap: PartCatalogMap;

  constructor(parts: readonly PartDefinition[] = OFFICIAL_PARTS_CATALOG) {
    const map = new Map<string, PartDefinition>();
    this.entries = parts.map((part) => {
      map.set(part.id, part);
      const terms = collectSearchTerms(part);
      return {
        part,
        terms,
        combinedNormalized: terms.map((t) => t.normalized).join(' '),
        combinedCompact: terms.map((t) => t.compact).join(' '),
      };
    });
    this.catalogMap = map;
  }

  search(query: string, options: PartSearchOptions = {}): PartSearchHit[] {
    const normalizedQuery = normalizeQuery(query);
    const compactQuery = compactNormalizePartTerm(query);
    const tokens = normalizedQuery.length > 0 ? normalizedQuery.split(' ') : [];
    const compactTokens = tokens
      .map((tok) => compactNormalizePartTerm(tok))
      .filter((tok) => tok.length > 0);

    let compatibleIdSet: Set<string> | null = null;
    if (options.compatibleWithPartIds && options.slot) {
      const compatible = getCompatiblePartsForSlot(
        options.compatibleWithPartIds,
        options.slot,
        this.catalogMap,
        options.excludedMoldIds,
      );
      compatibleIdSet = new Set(compatible.map((p) => p.id));
    }

    const hits: PartSearchHit[] = [];
    const allowFuzzy = compactQuery.length >= 3;
    const maxEditDist = compactQuery.length >= 6 ? 2 : 1;

    for (const entry of this.entries) {
      const { part, terms, combinedNormalized, combinedCompact } = entry;
      if (options.slot && !part.providesSlots.includes(options.slot)) continue;
      if (options.category && part.category !== options.category) continue;
      if (options.categories && !options.categories.includes(part.category)) continue;
      if (options.line && part.line !== options.line) continue;
      if (options.beyType && part.beyType !== options.beyType) continue;
      if (options.spinDirection && part.spinDirection !== options.spinDirection) continue;
      if (options.ratchetKind && part.ratchetKind !== options.ratchetKind) continue;
      if (options.excludedMoldIds?.has(part.canonicalMoldId)) continue;
      if (compatibleIdSet && !compatibleIdSet.has(part.id)) continue;

      if (normalizedQuery.length === 0) {
        hits.push({ part, score: 1, matchedTerm: part.aliases.en });
        continue;
      }

      let bestScore = 0;
      let bestTerm = '';

      for (const t of terms) {
        let score = 0;
        if (t.normalized === normalizedQuery) {
          score = 100 * t.weight;
        } else if (compactQuery.length > 0 && t.compact === compactQuery) {
          // Exact hyphen-free / space-free match (e.g. "960" -> "9-60", "wizardrod" -> "Wizard Rod")
          score = 96 * t.weight;
        } else if (t.normalized.startsWith(normalizedQuery)) {
          score = 75 * t.weight;
        } else if (compactQuery.length >= 2 && t.compact.startsWith(compactQuery)) {
          score = 70 * t.weight;
        } else if (t.normalized.includes(normalizedQuery)) {
          score = 50 * t.weight;
        } else if (compactQuery.length >= 2 && t.compact.includes(compactQuery)) {
          score = 46 * t.weight;
        } else if (tokens.length > 1 && tokens.every((tok) => t.normalized.includes(tok))) {
          score = 40 * t.weight;
        } else if (
          compactTokens.length > 1 &&
          compactTokens.every((tok) => t.compact.includes(tok))
        ) {
          score = 38 * t.weight;
        }

        if (score > bestScore) {
          bestScore = score;
          bestTerm = t.term;
        }
      }

      // Cross-field multi-token fallback (e.g. "UX-20 荣耀" or "CX13 blitz")
      if (bestScore === 0 && tokens.length > 1) {
        if (tokens.every((tok) => combinedNormalized.includes(tok))) {
          bestScore = 30;
          bestTerm = part.aliases.en;
        } else if (
          compactTokens.length > 1 &&
          compactTokens.every((tok) => combinedCompact.includes(tok))
        ) {
          bestScore = 28;
          bestTerm = part.aliases.en;
        }
      }

      // 1-2 edit Damerau-Levenshtein fuzzy fallback (e.g. "wizrd rod", "pheonix wing", "dran bustr")
      if (bestScore === 0 && allowFuzzy) {
        let bestFuzzyDist = maxEditDist + 1;
        let fuzzyScore = 0;
        let fuzzyTerm = '';

        for (const t of terms) {
          // Full compact term comparison
          if (t.compact.length >= 3) {
            const dist = boundedEditDistance(compactQuery, t.compact, maxEditDist);
            if (dist <= maxEditDist) {
              const s = (dist === 1 ? 24 : 14) * t.weight;
              if (dist < bestFuzzyDist || (dist === bestFuzzyDist && s > fuzzyScore)) {
                bestFuzzyDist = dist;
                fuzzyScore = s;
                fuzzyTerm = t.term;
              }
            }
          }
          // Single-token comparison for multi-word names (e.g. "pheonix" vs "phoenix")
          if (compactTokens.length === 1) {
            for (const tok of t.compactTokens) {
              if (tok.length < 3) continue;
              const tokMax = Math.min(maxEditDist, tok.length >= 6 ? 2 : 1);
              const dist = boundedEditDistance(compactQuery, tok, tokMax);
              if (dist <= tokMax) {
                const s = (dist === 1 ? 20 : 11) * t.weight;
                if (dist < bestFuzzyDist || (dist === bestFuzzyDist && s > fuzzyScore)) {
                  bestFuzzyDist = dist;
                  fuzzyScore = s;
                  fuzzyTerm = t.term;
                }
              }
            }
          }
        }

        if (fuzzyScore > 0) {
          bestScore = fuzzyScore;
          bestTerm = fuzzyTerm;
        }
      }

      if (bestScore > 0) {
        hits.push({ part, score: bestScore, matchedTerm: bestTerm });
      }
    }

    hits.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.part.id.localeCompare(b.part.id);
    });

    if (options.limit !== undefined && options.limit >= 0) {
      return hits.slice(0, options.limit);
    }
    return hits;
  }
}

export function createPartSearchIndex(
  parts: readonly PartDefinition[] = OFFICIAL_PARTS_CATALOG,
): PartSearchIndex {
  return new PartSearchIndex(parts);
}

/**
 * Groups catalog parts by canonicalMoldId so sibling recolors/metal-coat editions
 * collapse under 1 Mold card with a `colorways[]` switcher.
 */
export function groupPartsByMold(parts: readonly PartDefinition[]): MoldGroup[] {
  const grouped = new Map<string, PartDefinition[]>();
  const order: string[] = [];

  for (const part of parts) {
    const existing = grouped.get(part.canonicalMoldId);
    if (existing) {
      existing.push(part);
    } else {
      grouped.set(part.canonicalMoldId, [part]);
      order.push(part.canonicalMoldId);
    }
  }

  return order.map((canonicalMoldId) => {
    const rawList = grouped.get(canonicalMoldId)!;
    // Choose base colorway first (preferring entries without variantLabel, then earliest releaseDate)
    const colorways = [...rawList].sort((a, b) => {
      const aHasVariant = a.variantLabel ? 1 : 0;
      const bHasVariant = b.variantLabel ? 1 : 0;
      if (aHasVariant !== bHasVariant) return aHasVariant - bHasVariant;
      if (a.releaseDate && b.releaseDate && a.releaseDate !== b.releaseDate) {
        return a.releaseDate.localeCompare(b.releaseDate);
      }
      return 0;
    });

    const primaryPart = colorways[0]!;
    const weights = colorways
      .map((p) => p.weightGrams)
      .filter((w): w is number => typeof w === 'number' && Number.isFinite(w));
    const dates = colorways
      .map((p) => p.releaseDate)
      .filter((d): d is string => typeof d === 'string' && d.length > 0)
      .sort();

    return {
      canonicalMoldId,
      primaryPart,
      colorways,
      line: primaryPart.line,
      category: primaryPart.category,
      beyType: primaryPart.beyType,
      spinDirection: primaryPart.spinDirection,
      weightRangeGrams:
        weights.length > 0 ? { min: Math.min(...weights), max: Math.max(...weights) } : null,
      latestReleaseDate: dates.length > 0 ? dates[dates.length - 1]! : null,
    };
  });
}

const COLOR_HEX: Record<TypeColorToken, { primary: string; stroke: string }> = {
  'attack-cyan': { primary: '#0EA5E9', stroke: '#0369A1' },
  'defense-emerald': { primary: '#10B981', stroke: '#047857' },
  'stamina-amber': { primary: '#F59E0B', stroke: '#B45309' },
  'balance-crimson': { primary: '#EF4444', stroke: '#B91C1C' },
  'neutral-steel': { primary: '#64748B', stroke: '#334155' },
};

function buildPolygonPoints(cx: number, cy: number, outerR: number, innerR: number, prongs: number): string {
  const n = Math.max(3, prongs);
  const pts: string[] = [];
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI * i) / n - Math.PI / 2;
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`);
  }
  return pts.join(' ');
}

/**
 * Generates an original legal procedural SVG vector icon strictly from PartSvgSpec.
 * Zero scraped Takara Tomy / ADK art assets; zero DOM dependencies.
 */
export function renderPartSvgMarkup(part: PartDefinition, size = 64): string {
  const spec = part.svgSpec;
  const palette = COLOR_HEX[spec.typeColorToken];
  const half = size / 2;
  const outer = size * 0.42;
  const inner = size * 0.28;

  let bodyMarkup = '';
  if (spec.silhouette === 'blade-expand-fused') {
    const poly = buildPolygonPoints(half, half, outer, inner, Math.max(3, spec.prongCount));
    bodyMarkup = `<polygon points="${poly}" fill="${palette.primary}" stroke="${palette.stroke}" stroke-width="2.5"/><circle cx="${half}" cy="${half}" r="${(size * 0.19).toFixed(1)}" fill="none" stroke="#F8FAFC" stroke-width="2" stroke-dasharray="4 2"/><circle cx="${half}" cy="${half}" r="${(size * 0.09).toFixed(1)}" fill="${palette.stroke}"/>`;
  } else if (
    spec.silhouette.startsWith('blade-') ||
    spec.silhouette === 'cx-main-ring' ||
    spec.silhouette === 'cx-metal-core' ||
    spec.silhouette === 'cx-over-armor'
  ) {
    if (spec.prongCount === 0) {
      bodyMarkup = `<circle cx="${half}" cy="${half}" r="${outer.toFixed(1)}" fill="${palette.primary}" stroke="${palette.stroke}" stroke-width="2.5"/>`;
    } else {
      const poly = buildPolygonPoints(half, half, outer, inner, spec.prongCount);
      bodyMarkup = `<polygon points="${poly}" fill="${palette.primary}" stroke="${palette.stroke}" stroke-width="2.2"/>`;
    }
    bodyMarkup += `<circle cx="${half}" cy="${half}" r="${(size * 0.14).toFixed(1)}" fill="#0F172A" stroke="#F8FAFC" stroke-width="1.5"/>`;
  } else if (spec.silhouette === 'cx-chip-hex' || spec.silhouette === 'cx-chip-metal') {
    const poly = buildPolygonPoints(half, half, size * 0.32, size * 0.32, 6);
    const strokeW = spec.silhouette === 'cx-chip-metal' ? '3' : '2';
    bodyMarkup = `<polygon points="${poly}" fill="${palette.primary}" stroke="${palette.stroke}" stroke-width="${strokeW}"/>`;
  } else if (spec.silhouette === 'cx-assist-fin') {
    const poly = buildPolygonPoints(half, half, outer * 0.92, inner * 1.05, Math.max(3, spec.prongCount || 4));
    bodyMarkup = `<polygon points="${poly}" fill="none" stroke="${palette.primary}" stroke-width="3.5"/>`;
  } else if (spec.silhouette.startsWith('ratchet-')) {
    const poly = buildPolygonPoints(half, half, outer * 0.85, outer * 0.65, Math.max(3, spec.prongCount || 6));
    const dash = spec.silhouette === 'ratchet-simple' ? ' stroke-dasharray="3 2"' : '';
    bodyMarkup = `<polygon points="${poly}" fill="${palette.primary}" stroke="${palette.stroke}" stroke-width="2"${dash}/><circle cx="${half}" cy="${half}" r="${(size * 0.16).toFixed(1)}" fill="#FFFFFF"/>`;
  } else {
    // Bits (standard & ratchet-integrated)
    const r = spec.silhouette === 'bit-integrated' ? outer * 0.78 : outer * 0.56;
    const tipR =
      spec.tipGeometry === 'needle' ||
      spec.tipGeometry === 'wedge' ||
      spec.tipGeometry === 'spike'
        ? size * 0.06
        : spec.tipGeometry === 'ball' ||
            spec.tipGeometry === 'free-ball' ||
            spec.tipGeometry === 'orb' ||
            spec.tipGeometry === 'disc-ball' ||
            spec.tipGeometry === 'glide'
          ? size * 0.14
          : size * 0.2;
    bodyMarkup = `<circle cx="${half}" cy="${half}" r="${r.toFixed(1)}" fill="${palette.primary}" stroke="${palette.stroke}" stroke-width="2.2"/><circle cx="${half}" cy="${half}" r="${tipR.toFixed(1)}" fill="#F8FAFC"/>`;
  }

  const spinIndicator =
    spec.spinDirection === 'LEFT'
      ? `<text x="${size - 6}" y="12" font-size="9" text-anchor="end" fill="#F8FAFC">L</text>`
      : spec.spinDirection === 'RIGHT'
        ? `<text x="${size - 6}" y="12" font-size="9" text-anchor="end" fill="#F8FAFC">R</text>`
        : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${part.aliases.en}" data-part-id="${part.id}" data-silhouette="${spec.silhouette}">${bodyMarkup}${spinIndicator}</svg>`;
}
