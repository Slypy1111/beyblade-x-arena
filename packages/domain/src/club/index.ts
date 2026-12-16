import { z } from 'zod';

// ---------------------------------------------------------------------------
// Least-Privilege Club RBAC
// ---------------------------------------------------------------------------

export const ClubRoleSchema = z.enum(['FOUNDER', 'OFFICER', 'MEMBER']);
export type ClubRole = z.infer<typeof ClubRoleSchema>;

/**
 * Founders and Officers can manage club roster, events, and channels.
 */
export function canManageClub(role: ClubRole): boolean {
  return role === 'FOUNDER' || role === 'OFFICER';
}

/**
 * Only the current Founder may transfer club ownership or perform destructive founder actions.
 */
export function canTransferFounder(role: ClubRole): boolean {
  return role === 'FOUNDER';
}

// ---------------------------------------------------------------------------
// Allowlist-First Social Link Hygiene (Anti-Phishing / Anti-Quishing)
// ---------------------------------------------------------------------------

export const ClubSocialPlatformSchema = z.enum([
  'WHATSAPP',
  'WECHAT',
  'LINE',
  'FACEBOOK',
  'INSTAGRAM',
  'DISCORD',
]);
export type ClubSocialPlatform = z.infer<typeof ClubSocialPlatformSchema>;

export const ClubSocialChannelKindSchema = z.enum(['URL', 'HANDLE_OR_ID']);
export type ClubSocialChannelKind = z.infer<typeof ClubSocialChannelKindSchema>;

export const ClubSocialChannelSchema = z.object({
  id: z.string().min(1).optional(),
  platform: ClubSocialPlatformSchema,
  label: z.string().max(80).optional(),
  value: z.string().min(1),
  kind: ClubSocialChannelKindSchema,
});
export type ClubSocialChannel = z.infer<typeof ClubSocialChannelSchema>;

export const CLUB_SOCIAL_DOMAIN_ALLOWLIST: Readonly<
  Record<ClubSocialPlatform, readonly string[]>
> = {
  WHATSAPP: ['chat.whatsapp.com', 'wa.me'],
  DISCORD: ['discord.gg', 'discord.com'],
  LINE: ['line.me', 'lin.ee'],
  FACEBOOK: ['facebook.com', 'www.facebook.com', 'fb.com', 'm.facebook.com'],
  INSTAGRAM: ['instagram.com', 'www.instagram.com'],
  WECHAT: ['weixin.qq.com', 'work.weixin.qq.com'],
};

export const BLOCKED_SHORTENER_DOMAINS: readonly string[] = [
  'bit.ly',
  'tinyurl.com',
  't.co',
  'goo.gl',
  'shorturl.at',
  'reurl.cc',
];

export type ClubSocialValidationErrorCode =
  | 'INVALID_PROTOCOL'
  | 'BLOCKED_SHORTENER'
  | 'DOMAIN_NOT_ALLOWED'
  | 'INVALID_HANDLE';

export type ClubSocialValidationResult =
  | { ok: true; normalizedValue: string }
  | { ok: false; code: ClubSocialValidationErrorCode; message: string };

export interface ClubSocialChannelInput {
  id?: string;
  platform: ClubSocialPlatform;
  label?: string;
  value: string;
  kind: ClubSocialChannelKind;
}

function hostMatchesDomain(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

const VALID_DNS_HOSTNAME_RE =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

interface ParsedStrictHttpsUrl {
  hostname: string;
  normalizedUrl: string;
}

/**
 * Pure ES2022 strict HTTPS URL parser (zero DOM / Node globals dependency).
 * Rejects non-https schemes, embedded credentials, backslashes in authority,
 * whitespace/control chars, and malformed hostnames or ports.
 */
function parseStrictHttpsUrl(
  raw: string,
): { ok: true; value: ParsedStrictHttpsUrl } | { ok: false; message: string } {
  if (raw.length === 0 || /\s/.test(raw) || /[\u0000-\u001F\u007F]/.test(raw)) {
    return {
      ok: false,
      message: 'Social URL must be a valid https:// URL with no whitespace or control characters.',
    };
  }

  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(raw);
  if (!schemeMatch) {
    return {
      ok: false,
      message: 'Malformed URL; must start with https://.',
    };
  }

  const scheme = schemeMatch[1]!.toLowerCase();
  if (scheme !== 'https') {
    return {
      ok: false,
      message: `Only https:// links are allowed (received "${scheme}:").`,
    };
  }

  if (!raw.slice(scheme.length + 1).startsWith('//')) {
    return {
      ok: false,
      message: 'Malformed https:// URL.',
    };
  }

  const afterSlashes = raw.slice(scheme.length + 3);
  const delimIndex = afterSlashes.search(/[/?#]/);
  const authority = delimIndex === -1 ? afterSlashes : afterSlashes.slice(0, delimIndex);
  const rest = delimIndex === -1 ? '' : afterSlashes.slice(delimIndex);

  if (authority.length === 0) {
    return {
      ok: false,
      message: 'URL is missing a valid hostname.',
    };
  }

  if (authority.includes('@')) {
    return {
      ok: false,
      message: 'URLs with embedded credentials are not allowed.',
    };
  }

  if (authority.includes('\\') || authority.includes('[') || authority.includes(']')) {
    return {
      ok: false,
      message: 'URL authority contains disallowed characters.',
    };
  }

  let rawHost = authority;
  let normalizedPort = '';
  const colonIdx = authority.indexOf(':');
  if (colonIdx !== -1) {
    if (authority.indexOf(':', colonIdx + 1) !== -1) {
      return {
        ok: false,
        message: 'Malformed host:port authority.',
      };
    }
    rawHost = authority.slice(0, colonIdx);
    const portStr = authority.slice(colonIdx + 1);
    if (!/^\d{1,5}$/.test(portStr)) {
      return {
        ok: false,
        message: 'Invalid URL port.',
      };
    }
    const portNum = Number(portStr);
    if (portNum < 1 || portNum > 65535) {
      return {
        ok: false,
        message: 'URL port out of range.',
      };
    }
    if (portNum !== 443) {
      normalizedPort = `:${portNum}`;
    }
  }

  const hostname = rawHost.toLowerCase().replace(/\.+$/, '');
  if (!VALID_DNS_HOSTNAME_RE.test(hostname)) {
    return {
      ok: false,
      message: `Invalid hostname "${rawHost}".`,
    };
  }

  return {
    ok: true,
    value: {
      hostname,
      normalizedUrl: `https://${hostname}${normalizedPort}${rest}`,
    },
  };
}

/**
 * Validates and normalizes an external club social link or handle/ID using an allowlist-first policy:
 * - `URL`: requires `https://`, blocks known URL shorteners, and enforces exact/subdomain match
 *   against the platform's allowlisted hosts.
 * - `HANDLE_OR_ID`: trims whitespace, enforces length 2..64, and rejects script/HTML/URL injection.
 */
export function validateClubSocialChannel(
  channel: ClubSocialChannelInput,
): ClubSocialValidationResult {
  const trimmed = channel.value.trim();

  if (channel.kind === 'URL') {
    const parsed = parseStrictHttpsUrl(trimmed);
    if (!parsed.ok) {
      return {
        ok: false,
        code: 'INVALID_PROTOCOL',
        message: parsed.message,
      };
    }

    const { hostname, normalizedUrl } = parsed.value;

    if (BLOCKED_SHORTENER_DOMAINS.some((blocked) => hostMatchesDomain(hostname, blocked))) {
      return {
        ok: false,
        code: 'BLOCKED_SHORTENER',
        message: `URL shortener domain "${hostname}" is blocked for community safety.`,
      };
    }

    const allowedDomains = CLUB_SOCIAL_DOMAIN_ALLOWLIST[channel.platform];
    if (!allowedDomains || !allowedDomains.some((allowed) => hostMatchesDomain(hostname, allowed))) {
      return {
        ok: false,
        code: 'DOMAIN_NOT_ALLOWED',
        message: `Host "${hostname}" is not allowlisted for platform ${channel.platform}.`,
      };
    }

    return {
      ok: true,
      normalizedValue: normalizedUrl,
    };
  }

  // kind === 'HANDLE_OR_ID'
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) {
    return {
      ok: false,
      code: 'INVALID_HANDLE',
      message: 'Handle/ID must not contain control characters.',
    };
  }

  if (trimmed.length < 2 || trimmed.length > 64) {
    return {
      ok: false,
      code: 'INVALID_HANDLE',
      message: 'Handle/ID must be between 2 and 64 characters after trimming.',
    };
  }

  if (
    /<script/i.test(trimmed) ||
    /[<>]/.test(trimmed) ||
    /javascript:/i.test(trimmed) ||
    /data:/i.test(trimmed) ||
    /https?:\/\//i.test(trimmed)
  ) {
    return {
      ok: false,
      code: 'INVALID_HANDLE',
      message: 'Handle/ID must not contain HTML/script markup or URL schemes.',
    };
  }

  return {
    ok: true,
    normalizedValue: trimmed,
  };
}

// ---------------------------------------------------------------------------
// Anti-Zerg Club Leaderboard (Primary-Club Lock + Decaying Top-K + Quorum)
// ---------------------------------------------------------------------------

export interface ClubDecayingWeightTier {
  readonly minRank: number;
  readonly maxRank: number | null;
  readonly weight: number;
}

export const CLUB_DECAYING_WEIGHT_TIERS: readonly ClubDecayingWeightTier[] = [
  { minRank: 1, maxRank: 5, weight: 1.0 },
  { minRank: 6, maxRank: 10, weight: 0.5 },
  { minRank: 11, maxRank: 20, weight: 0.2 },
  { minRank: 21, maxRank: null, weight: 0.0 },
];

export function getClubRosterRankWeight(rank1Based: number): number {
  if (!Number.isInteger(rank1Based) || rank1Based < 1) {
    return 0;
  }
  for (const tier of CLUB_DECAYING_WEIGHT_TIERS) {
    if (rank1Based >= tier.minRank && (tier.maxRank === null || rank1Based <= tier.maxRank)) {
      return tier.weight;
    }
  }
  return 0;
}

export interface ClubLeaderboardClubInput {
  clubId: string;
  name: string;
  tag: string;
  region: string;
  city: string;
  district: string;
}

export interface ClubLeaderboardMemberInput {
  clubId: string;
  bladerId: string;
  isPrimaryClub: boolean;
  activeEventsLast90d: number;
}

export interface ClubLeaderboardOptions {
  activeQuorumMin?: number;
}

export interface ClubLeaderboardContributor {
  bladerId: string;
  rawPoints: number;
  weight: number;
  weightedPoints: number;
}

export interface ClubLeaderboardRow {
  rank: number;
  clubId: string;
  name: string;
  tag: string;
  region: string;
  city: string;
  district: string;
  weightedScore: number;
  rawTop5Sum: number;
  avgTop5Points: number;
  primaryMemberCount: number;
  activeMembersCount: number;
  qualified: boolean;
  topContributors: ClubLeaderboardContributor[];
}

function roundTo1Decimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function readBladerPoints(
  pointsSource: ReadonlyMap<string, number> | Readonly<Record<string, number>>,
  bladerId: string,
): number {
  const value =
    pointsSource instanceof Map
      ? pointsSource.get(bladerId)
      : Object.prototype.hasOwnProperty.call(pointsSource, bladerId)
        ? (pointsSource as Readonly<Record<string, number>>)[bladerId]
        : undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  return value;
}

/**
 * Computes the Anti-Zerg Club Leaderboard:
 * - Primary-Club Attribution Lock: only `isPrimaryClub === true` members score, and each bladerId
 *   can only be attributed to a single primary club (zero double-counting).
 * - Decaying Top-K Roster Weighting: Ranks 1..5 -> 1.00, 6..10 -> 0.50, 11..20 -> 0.20, 21+ -> 0.00.
 * - Active Quorum Gate: clubs require at least `activeQuorumMin` (default 3) primary members with
 *   `activeEventsLast90d >= 1` to rank in the qualified tier.
 */
export function computeClubLeaderboard(
  clubs: readonly ClubLeaderboardClubInput[],
  members: readonly ClubLeaderboardMemberInput[],
  playerPointsByBladerId: ReadonlyMap<string, number> | Readonly<Record<string, number>>,
  opts?: ClubLeaderboardOptions,
): ClubLeaderboardRow[] {
  const activeQuorumMin = opts?.activeQuorumMin ?? 3;
  const knownClubIds = new Set(clubs.map((c) => c.clubId));

  // Enforce Primary-Club Attribution Lock (1 primary club per bladerId, zero double-counting)
  const primaryMembersByClub = new Map<string, ClubLeaderboardMemberInput[]>();
  const claimedPrimaryBladerIds = new Set<string>();

  for (const member of members) {
    if (!member.isPrimaryClub) continue;
    if (!knownClubIds.has(member.clubId)) continue;
    if (claimedPrimaryBladerIds.has(member.bladerId)) continue;

    claimedPrimaryBladerIds.add(member.bladerId);
    const list = primaryMembersByClub.get(member.clubId);
    if (list) {
      list.push(member);
    } else {
      primaryMembersByClub.set(member.clubId, [member]);
    }
  }

  const scored: Omit<ClubLeaderboardRow, 'rank'>[] = clubs.map((club) => {
    const primaryMembers = primaryMembersByClub.get(club.clubId) ?? [];
    const activeMembersCount = primaryMembers.filter((m) => m.activeEventsLast90d >= 1).length;
    const qualified = activeMembersCount >= activeQuorumMin;

    const rankedMembers = primaryMembers
      .map((member) => ({
        bladerId: member.bladerId,
        rawPoints: readBladerPoints(playerPointsByBladerId, member.bladerId),
        activeEventsLast90d: member.activeEventsLast90d,
      }))
      .sort((a, b) => {
        if (b.rawPoints !== a.rawPoints) return b.rawPoints - a.rawPoints;
        if (b.activeEventsLast90d !== a.activeEventsLast90d) {
          return b.activeEventsLast90d - a.activeEventsLast90d;
        }
        return a.bladerId < b.bladerId ? -1 : a.bladerId > b.bladerId ? 1 : 0;
      });

    let weightedSum = 0;
    let rawTop5Total = 0;
    const top5Count = Math.min(5, rankedMembers.length);
    const topContributors: ClubLeaderboardContributor[] = [];

    rankedMembers.forEach((entry, idx) => {
      const rank1Based = idx + 1;
      const weight = getClubRosterRankWeight(rank1Based);
      const exactWeighted = entry.rawPoints * weight;
      weightedSum += exactWeighted;

      if (rank1Based <= 5) {
        rawTop5Total += entry.rawPoints;
      }

      if (weight > 0) {
        topContributors.push({
          bladerId: entry.bladerId,
          rawPoints: entry.rawPoints,
          weight,
          weightedPoints: roundTo1Decimal(exactWeighted),
        });
      }
    });

    const rawTop5Sum = roundTo1Decimal(rawTop5Total);
    const avgTop5Points = top5Count > 0 ? roundTo1Decimal(rawTop5Total / top5Count) : 0;
    const weightedScore = roundTo1Decimal(weightedSum);

    return {
      clubId: club.clubId,
      name: club.name,
      tag: club.tag,
      region: club.region,
      city: club.city,
      district: club.district,
      weightedScore,
      rawTop5Sum,
      avgTop5Points,
      primaryMemberCount: primaryMembers.length,
      activeMembersCount,
      qualified,
      topContributors,
    };
  });

  scored.sort((a, b) => {
    if (a.qualified !== b.qualified) return a.qualified ? -1 : 1;
    if (b.weightedScore !== a.weightedScore) return b.weightedScore - a.weightedScore;
    if (b.avgTop5Points !== a.avgTop5Points) return b.avgTop5Points - a.avgTop5Points;
    if (b.activeMembersCount !== a.activeMembersCount) {
      return b.activeMembersCount - a.activeMembersCount;
    }
    return a.clubId < b.clubId ? -1 : a.clubId > b.clubId ? 1 : 0;
  });

  return scored.map((row, idx) => ({
    rank: idx + 1,
    ...row,
  }));
}
