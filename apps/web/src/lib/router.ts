export type LeaderboardTab = 'players' | 'clubs';
export type RefereesTab = 'directory' | 'apply' | 'tools';
export type HostMode = 'custom' | 'wizard';

export type RouteMatch =
  | { name: 'home' }
  | { name: 'events' }
  | { name: 'clubs'; clubId?: string }
  | { name: 'stores' }
  | { name: 'leaderboard'; tab?: LeaderboardTab }
  | { name: 'referees'; tab?: RefereesTab }
  | { name: 'host'; mode?: HostMode }
  | { name: 'tournament'; id: string }
  | { name: 'join'; code: string }
  | {
      name: 'meta';
      tournamentId?: string;
      targetType?: 'ALL' | 'PART' | 'DECK' | 'TOURNAMENT';
      targetId?: string;
    }
  | { name: 'me' }
  | { name: 'profile'; handle: string }
  | { name: 'mobile' }
  | { name: 'privacy' }
  | { name: 'support' };

const SAFE_RETURN_PREFIXES = [
  '/',
  '/events',
  '/clubs',
  '/clubs/',
  '/stores',
  '/leaderboard',
  '/referees',
  '/referees/',
  '/tools',
  '/host',
  '/tournaments/',
  '/join/',
  '/meta',
  '/me',
  '/u/',
  '/mobile',
  '/privacy',
  '/support',
];

export const RETURN_TO_QUERY_ALLOWLIST: ReadonlySet<string> = new Set([
  'ref',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'lang',
  'tab',
  'mode',
  'tournament',
  'player',
]);

export const REFERRAL_STORAGE_KEY = 'bxa_ref';

export function sanitizeReturnTo(raw: string | null | undefined): string {
  if (!raw) return '/';
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return '/';
  }
  const withoutHash = trimmed.split('#')[0] ?? '/';
  const qIdx = withoutHash.indexOf('?');
  const pathOnly = qIdx >= 0 ? withoutHash.slice(0, qIdx) : withoutHash;
  const rawQuery = qIdx >= 0 ? withoutHash.slice(qIdx + 1) : '';

  const allowed = SAFE_RETURN_PREFIXES.some(
    (prefix) => pathOnly === prefix || (prefix.endsWith('/') && pathOnly.startsWith(prefix)),
  );
  if (!allowed) return '/';

  if (!rawQuery) return pathOnly;

  const incoming = new URLSearchParams(rawQuery);
  const kept = new URLSearchParams();
  for (const [key, value] of incoming.entries()) {
    if (!RETURN_TO_QUERY_ALLOWLIST.has(key)) continue;
    const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 64);
    if (cleaned) {
      kept.set(key, cleaned);
    }
  }
  const qs = kept.toString();
  return qs ? `${pathOnly}?${qs}` : pathOnly;
}

export function captureReferralFromLocation(search?: string): string | null {
  if (typeof window === 'undefined' && search === undefined) return null;
  try {
    const rawSearch = search ?? window.location.search;
    const refRaw = new URLSearchParams(rawSearch).get('ref');
    if (!refRaw) return null;
    const cleaned = refRaw
      .trim()
      .replace(/^@/, '')
      .replace(/[^a-zA-Z0-9._-]/g, '')
      .slice(0, 48);
    if (!cleaned) return null;
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem(REFERRAL_STORAGE_KEY, cleaned);
      } catch {
        // ignore storage restrictions
      }
    }
    return cleaned;
  } catch {
    return null;
  }
}

export function getCapturedReferral(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(REFERRAL_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function resolveLegacyHashRedirect(hash: string): string | null {
  const clean = hash.replace(/^#\/?/, '').trim();
  if (!clean) return null;
  switch (clean) {
    case 'globe':
      return '/';
    case 'events':
      return '/events';
    case 'clubs':
      return '/clubs';
    case 'referees':
      return '/referees';
    case 'tournament':
      return '/tournaments/hk-mk-gp-35';
    case 'create':
    case 'host':
      return '/host';
    case 'meta':
      return '/meta';
    case 'stores':
      return '/stores';
    case 'leaderboard':
      return '/leaderboard';
    case 'tools':
      return '/referees?tab=tools';
    case 'me':
      return '/me';
    case 'mobile':
      return '/mobile';
    default:
      if (clean.startsWith('clubs/')) return `/${clean}`;
      if (clean.startsWith('referees/')) return `/${clean}`;
      if (clean.startsWith('tournaments/')) return `/${clean}`;
      if (clean.startsWith('join/')) return `/${clean}`;
      if (clean.startsWith('u/')) return `/${clean}`;
      return null;
  }
}

export function parseLocation(pathname: string, search = ''): RouteMatch {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  if (cleanPath === '/' || cleanPath === '/index.html') return { name: 'home' };
  if (cleanPath === '/mobile') return { name: 'mobile' };
  if (cleanPath === '/privacy') return { name: 'privacy' };
  if (cleanPath === '/support') return { name: 'support' };
  if (cleanPath === '/events') return { name: 'events' };
  if (cleanPath === '/clubs') return { name: 'clubs' };

  const clubMatch = cleanPath.match(/^\/clubs\/([^/]+)$/);
  if (clubMatch?.[1]) {
    return { name: 'clubs', clubId: decodeURIComponent(clubMatch[1]) };
  }

  if (cleanPath === '/stores') return { name: 'stores' };

  if (cleanPath === '/leaderboard') {
    const rawTab = params.get('tab')?.toLowerCase();
    const tab: LeaderboardTab | undefined =
      rawTab === 'clubs' ? 'clubs' : rawTab === 'players' ? 'players' : undefined;
    return tab ? { name: 'leaderboard', tab } : { name: 'leaderboard' };
  }

  if (cleanPath === '/tools') {
    return { name: 'referees', tab: 'tools' };
  }

  if (cleanPath === '/referees') {
    const rawTab = params.get('tab')?.toLowerCase();
    const tab: RefereesTab | undefined =
      rawTab === 'apply'
        ? 'apply'
        : rawTab === 'tools'
          ? 'tools'
          : rawTab === 'directory'
            ? 'directory'
            : undefined;
    return tab ? { name: 'referees', tab } : { name: 'referees' };
  }

  const refereeSubMatch = cleanPath.match(/^\/referees\/([^/]+)$/);
  if (refereeSubMatch?.[1]) {
    const sub = refereeSubMatch[1].toLowerCase();
    if (sub === 'apply' || sub === 'tools' || sub === 'directory') {
      return { name: 'referees', tab: sub };
    }
    return { name: 'referees' };
  }

  if (cleanPath === '/host' || cleanPath === '/create') {
    const rawMode = params.get('mode')?.toLowerCase();
    const mode: HostMode | undefined =
      rawMode === 'custom' ? 'custom' : rawMode === 'wizard' ? 'wizard' : undefined;
    return mode ? { name: 'host', mode } : { name: 'host' };
  }

  if (cleanPath === '/me') return { name: 'me' };

  if (cleanPath === '/meta') {
    const tt = params.get('targetType')?.toUpperCase();
    const validType =
      tt === 'PART' || tt === 'DECK' || tt === 'TOURNAMENT' || tt === 'ALL' ? tt : undefined;
    return {
      name: 'meta',
      tournamentId: params.get('tournament') ?? undefined,
      targetType: validType,
      targetId: params.get('targetId') ?? undefined,
    };
  }

  const tourneyMatch = cleanPath.match(/^\/tournaments\/([^/]+)$/);
  if (tourneyMatch?.[1]) {
    return { name: 'tournament', id: decodeURIComponent(tourneyMatch[1]) };
  }

  const joinMatch = cleanPath.match(/^\/join\/([^/]+)$/);
  if (joinMatch?.[1]) {
    return { name: 'join', code: decodeURIComponent(joinMatch[1]) };
  }

  const userMatch = cleanPath.match(/^\/u\/([^/]+)$/);
  if (userMatch?.[1]) {
    return { name: 'profile', handle: decodeURIComponent(userMatch[1]).replace(/^@/, '') };
  }

  return { name: 'home' };
}

export function navigatePath(to: string, opts?: { replace?: boolean }): void {
  const target = to.startsWith('/') ? to : `/${to}`;
  if (typeof window === 'undefined') return;
  const current = `${window.location.pathname}${window.location.search}`;
  if (current !== target) {
    try {
      if (opts?.replace) {
        window.history.replaceState(null, '', target);
      } else {
        window.history.pushState(null, '', target);
      }
    } catch {
      window.location.hash = `#${target}`;
    }
  }
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: 'auto' });
}
