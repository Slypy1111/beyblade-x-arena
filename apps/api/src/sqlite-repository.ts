import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite';
import { computeRefereeCertLevel, type Glicko2Rating } from '@beyblade-x/domain';
import type {
  ConflictRecord,
  MatchEvent as SyncMatchEvent,
  UgcBlockUserDto,
  UgcReportDto,
} from '@beyblade-x-arena/sync-protocol';
import type {
  AccountLinkCodeRecord,
  ArenaRepository,
  ArenaStoreSnapshot,
  ClubAnnouncementRecord,
  ClubJoinRequestRecord,
  ClubMemberRecord,
  ClubRecord,
  CommunityLeaderboardEntry,
  CommunityLeaderboardSubmission,
  DiscussionPost,
  GlobalTournamentPin,
  OrganizerRecord,
  RefereeProfileRecord,
  SessionRecord,
  SparringBeacon,
  SqliteSaveStats,
  StorageStats,
  StoreListing,
  TournamentRecord,
  UserAccount,
  WitnessBookingRecord,
} from './types.js';

type TrackedTableName =
  | 'kv_meta'
  | 'users'
  | 'sessions'
  | 'tournaments'
  | 'globe_pins'
  | 'organizers'
  | 'discussions'
  | 'sync_events'
  | 'conflicts'
  | 'stores'
  | 'sparring_beacons'
  | 'clubs'
  | 'club_members'
  | 'club_announcements'
  | 'club_join_requests'
  | 'referee_profiles'
  | 'witness_bookings'
  | 'community_leaderboard'
  | 'account_link_codes';

const ALL_TABLES: readonly TrackedTableName[] = [
  'kv_meta',
  'users',
  'sessions',
  'tournaments',
  'globe_pins',
  'organizers',
  'discussions',
  'sync_events',
  'conflicts',
  'stores',
  'sparring_beacons',
  'clubs',
  'club_members',
  'club_announcements',
  'club_join_requests',
  'referee_profiles',
  'witness_bookings',
  'community_leaderboard',
  'account_link_codes',
];

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS kv_meta (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  blader_id TEXT PRIMARY KEY,
  email TEXT,
  handle TEXT,
  wechat_open_id TEXT,
  updated_at TEXT,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  blader_id TEXT,
  expires_at TEXT,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tournaments (
  id TEXT PRIMARY KEY,
  join_code TEXT,
  status TEXT,
  visibility TEXT,
  updated_at TEXT,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS globe_pins (
  pin_id TEXT PRIMARY KEY,
  tournament_id TEXT,
  status TEXT,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS organizers (
  organizer_id TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS discussions (
  post_id TEXT PRIMARY KEY,
  target_type TEXT,
  target_id TEXT,
  created_at TEXT,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_events (
  event_seq INTEGER PRIMARY KEY,
  tournament_id TEXT,
  match_id TEXT,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS conflicts (
  conflict_id TEXT PRIMARY KEY,
  tournament_id TEXT,
  match_id TEXT,
  resolved INTEGER NOT NULL,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS stores (
  store_id TEXT PRIMARY KEY,
  region TEXT,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sparring_beacons (
  beacon_id TEXT PRIMARY KEY,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS clubs (
  club_id TEXT PRIMARY KEY,
  slug TEXT,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS club_members (
  club_id TEXT NOT NULL,
  blader_id TEXT NOT NULL,
  is_primary INTEGER NOT NULL,
  payload_json TEXT NOT NULL,
  PRIMARY KEY (club_id, blader_id)
);

CREATE TABLE IF NOT EXISTS club_announcements (
  announcement_id TEXT PRIMARY KEY,
  club_id TEXT NOT NULL,
  pinned INTEGER NOT NULL,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS club_join_requests (
  request_id TEXT PRIMARY KEY,
  club_id TEXT NOT NULL,
  blader_id TEXT NOT NULL,
  status TEXT NOT NULL,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS referee_profiles (
  blader_id TEXT PRIMARY KEY,
  cert_level TEXT NOT NULL,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS witness_bookings (
  booking_id TEXT PRIMARY KEY,
  referee_blader_id TEXT NOT NULL,
  requester_blader_id TEXT NOT NULL,
  status TEXT NOT NULL,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS community_leaderboard (
  handle TEXT PRIMARY KEY,
  region TEXT,
  total_points INTEGER NOT NULL,
  payload_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS account_link_codes (
  code TEXT PRIMARY KEY,
  issuer_blader_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed INTEGER NOT NULL,
  payload_json TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_handle ON users(handle);
CREATE INDEX IF NOT EXISTS idx_sessions_blader ON sessions(blader_id);
CREATE INDEX IF NOT EXISTS idx_tournaments_join_code ON tournaments(join_code);
CREATE INDEX IF NOT EXISTS idx_globe_pins_tournament ON globe_pins(tournament_id);
CREATE INDEX IF NOT EXISTS idx_discussions_target ON discussions(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_sync_events_tournament ON sync_events(tournament_id, event_seq);
CREATE INDEX IF NOT EXISTS idx_conflicts_tournament ON conflicts(tournament_id, resolved);
CREATE INDEX IF NOT EXISTS idx_stores_region ON stores(region);
CREATE INDEX IF NOT EXISTS idx_club_members_blader ON club_members(blader_id);
CREATE INDEX IF NOT EXISTS idx_witness_bookings_referee ON witness_bookings(referee_blader_id);
CREATE INDEX IF NOT EXISTS idx_account_link_codes_issuer ON account_link_codes(issuer_blader_id);
`;

export interface SqliteArenaRepositoryOptions {
  /**
   * Optional path to a legacy `store.json` snapshot to auto-migrate when SQLite is empty.
   * Defaults to sibling `store.json` beside `dbPath` (for file-backed DBs). Pass `null` to disable.
   */
  legacyJsonPath?: string | null;
}

interface TableStatements {
  upsert: StatementSync;
  del: StatementSync;
}

interface DiffEntry {
  pk: string;
  cacheValue: string;
  params: SQLInputValue[];
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : String(value ?? '');
}

function asNumber(value: unknown): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'bigint') return Number(value);
  return Number(value ?? 0);
}

function clubSlug(club: ClubRecord): string {
  return club.tag.trim().toLowerCase() || club.clubId;
}

function clubMemberCompositeKey(clubId: string, bladerId: string): string {
  return `${clubId}\0${bladerId}`;
}

function splitClubMemberCompositeKey(pk: string): [string, string] {
  const idx = pk.indexOf('\0');
  if (idx === -1) return [pk, ''];
  return [pk.slice(0, idx), pk.slice(idx + 1)];
}

/**
 * ACID SQLite3 WAL-backed repository using Node 24's built-in `node:sqlite` (`DatabaseSync`).
 * Performs row-level diffed writes inside a single `BEGIN IMMEDIATE ... COMMIT` transaction
 * so incremental mutations (such as scoring 1 match) touch only the modified rows.
 */
export class SqliteArenaRepository implements ArenaRepository {
  private readonly dbPath: string;
  private readonly legacyJsonPath: string | null;
  private readonly db: DatabaseSync;
  private readonly tableCaches: Record<TrackedTableName, Map<string, string>>;
  private readonly stmts: Record<TrackedTableName, TableStatements>;
  private seededAt: string | null = null;
  private lastResetAt: string | null = null;
  private lastSaveStats: SqliteSaveStats = {
    rowsWritten: 0,
    rowsUpserted: 0,
    rowsDeleted: 0,
    durationMs: 0,
    totalTrackedRows: 0,
  };

  constructor(dbPath: string, options: SqliteArenaRepositoryOptions = {}) {
    this.dbPath = dbPath;
    if (options.legacyJsonPath === null) {
      this.legacyJsonPath = null;
    } else if (options.legacyJsonPath !== undefined) {
      this.legacyJsonPath = options.legacyJsonPath;
    } else {
      this.legacyJsonPath =
        dbPath === ':memory:' ? null : path.join(path.dirname(dbPath), 'store.json');
    }

    if (dbPath !== ':memory:') {
      const dir = path.dirname(dbPath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }

    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
    `);
    this.db.exec(SCHEMA_SQL);

    // Safe forward migration for pre-v9 SQLite databases missing users.wechat_open_id
    const userColumns = this.db.prepare('PRAGMA table_info(users)').all();
    const hasWechatCol = userColumns.some((col) => asString(col.name) === 'wechat_open_id');
    if (!hasWechatCol) {
      this.db.exec('ALTER TABLE users ADD COLUMN wechat_open_id TEXT');
    }
    this.db.exec(
      'CREATE INDEX IF NOT EXISTS idx_users_wechat_open_id ON users(wechat_open_id)',
    );

    this.tableCaches = {
      kv_meta: new Map(),
      users: new Map(),
      sessions: new Map(),
      tournaments: new Map(),
      globe_pins: new Map(),
      organizers: new Map(),
      discussions: new Map(),
      sync_events: new Map(),
      conflicts: new Map(),
      stores: new Map(),
      sparring_beacons: new Map(),
      clubs: new Map(),
      club_members: new Map(),
      club_announcements: new Map(),
      club_join_requests: new Map(),
      referee_profiles: new Map(),
      witness_bookings: new Map(),
      community_leaderboard: new Map(),
      account_link_codes: new Map(),
    };

    this.stmts = {
      kv_meta: {
        upsert: this.db.prepare(
          'INSERT OR REPLACE INTO kv_meta (key, value_json, updated_at) VALUES (?, ?, ?)',
        ),
        del: this.db.prepare('DELETE FROM kv_meta WHERE key = ?'),
      },
      users: {
        upsert: this.db.prepare(
          'INSERT OR REPLACE INTO users (blader_id, email, handle, wechat_open_id, updated_at, payload_json) VALUES (?, ?, ?, ?, ?, ?)',
        ),
        del: this.db.prepare('DELETE FROM users WHERE blader_id = ?'),
      },
      sessions: {
        upsert: this.db.prepare(
          'INSERT OR REPLACE INTO sessions (token_hash, blader_id, expires_at, payload_json) VALUES (?, ?, ?, ?)',
        ),
        del: this.db.prepare('DELETE FROM sessions WHERE token_hash = ?'),
      },
      tournaments: {
        upsert: this.db.prepare(
          'INSERT OR REPLACE INTO tournaments (id, join_code, status, visibility, updated_at, payload_json) VALUES (?, ?, ?, ?, ?, ?)',
        ),
        del: this.db.prepare('DELETE FROM tournaments WHERE id = ?'),
      },
      globe_pins: {
        upsert: this.db.prepare(
          'INSERT OR REPLACE INTO globe_pins (pin_id, tournament_id, status, payload_json) VALUES (?, ?, ?, ?)',
        ),
        del: this.db.prepare('DELETE FROM globe_pins WHERE pin_id = ?'),
      },
      organizers: {
        upsert: this.db.prepare(
          'INSERT OR REPLACE INTO organizers (organizer_id, payload_json) VALUES (?, ?)',
        ),
        del: this.db.prepare('DELETE FROM organizers WHERE organizer_id = ?'),
      },
      discussions: {
        upsert: this.db.prepare(
          'INSERT OR REPLACE INTO discussions (post_id, target_type, target_id, created_at, payload_json) VALUES (?, ?, ?, ?, ?)',
        ),
        del: this.db.prepare('DELETE FROM discussions WHERE post_id = ?'),
      },
      sync_events: {
        upsert: this.db.prepare(
          'INSERT OR REPLACE INTO sync_events (event_seq, tournament_id, match_id, payload_json) VALUES (?, ?, ?, ?)',
        ),
        del: this.db.prepare('DELETE FROM sync_events WHERE event_seq = ?'),
      },
      conflicts: {
        upsert: this.db.prepare(
          'INSERT OR REPLACE INTO conflicts (conflict_id, tournament_id, match_id, resolved, payload_json) VALUES (?, ?, ?, ?, ?)',
        ),
        del: this.db.prepare('DELETE FROM conflicts WHERE conflict_id = ?'),
      },
      stores: {
        upsert: this.db.prepare(
          'INSERT OR REPLACE INTO stores (store_id, region, payload_json) VALUES (?, ?, ?)',
        ),
        del: this.db.prepare('DELETE FROM stores WHERE store_id = ?'),
      },
      sparring_beacons: {
        upsert: this.db.prepare(
          'INSERT OR REPLACE INTO sparring_beacons (beacon_id, payload_json) VALUES (?, ?)',
        ),
        del: this.db.prepare('DELETE FROM sparring_beacons WHERE beacon_id = ?'),
      },
      clubs: {
        upsert: this.db.prepare(
          'INSERT OR REPLACE INTO clubs (club_id, slug, payload_json) VALUES (?, ?, ?)',
        ),
        del: this.db.prepare('DELETE FROM clubs WHERE club_id = ?'),
      },
      club_members: {
        upsert: this.db.prepare(
          'INSERT OR REPLACE INTO club_members (club_id, blader_id, is_primary, payload_json) VALUES (?, ?, ?, ?)',
        ),
        del: this.db.prepare('DELETE FROM club_members WHERE club_id = ? AND blader_id = ?'),
      },
      club_announcements: {
        upsert: this.db.prepare(
          'INSERT OR REPLACE INTO club_announcements (announcement_id, club_id, pinned, payload_json) VALUES (?, ?, ?, ?)',
        ),
        del: this.db.prepare('DELETE FROM club_announcements WHERE announcement_id = ?'),
      },
      club_join_requests: {
        upsert: this.db.prepare(
          'INSERT OR REPLACE INTO club_join_requests (request_id, club_id, blader_id, status, payload_json) VALUES (?, ?, ?, ?, ?)',
        ),
        del: this.db.prepare('DELETE FROM club_join_requests WHERE request_id = ?'),
      },
      referee_profiles: {
        upsert: this.db.prepare(
          'INSERT OR REPLACE INTO referee_profiles (blader_id, cert_level, payload_json) VALUES (?, ?, ?)',
        ),
        del: this.db.prepare('DELETE FROM referee_profiles WHERE blader_id = ?'),
      },
      witness_bookings: {
        upsert: this.db.prepare(
          'INSERT OR REPLACE INTO witness_bookings (booking_id, referee_blader_id, requester_blader_id, status, payload_json) VALUES (?, ?, ?, ?, ?)',
        ),
        del: this.db.prepare('DELETE FROM witness_bookings WHERE booking_id = ?'),
      },
      community_leaderboard: {
        upsert: this.db.prepare(
          'INSERT OR REPLACE INTO community_leaderboard (handle, region, total_points, payload_json) VALUES (?, ?, ?, ?)',
        ),
        del: this.db.prepare('DELETE FROM community_leaderboard WHERE handle = ?'),
      },
      account_link_codes: {
        upsert: this.db.prepare(
          'INSERT OR REPLACE INTO account_link_codes (code, issuer_blader_id, expires_at, consumed, payload_json) VALUES (?, ?, ?, ?, ?)',
        ),
        del: this.db.prepare('DELETE FROM account_link_codes WHERE code = ?'),
      },
    };
  }

  getDbPath(): string {
    return this.dbPath;
  }

  getLastSaveStats(): SqliteSaveStats {
    return { ...this.lastSaveStats };
  }

  private resetAllCaches(): void {
    for (const table of ALL_TABLES) {
      this.tableCaches[table].clear();
    }
  }

  private countTotalCachedRows(): number {
    let total = 0;
    for (const table of ALL_TABLES) {
      total += this.tableCaches[table].size;
    }
    return total;
  }

  private tryMigrateLegacyJson(): ArenaStoreSnapshot | null {
    if (!this.legacyJsonPath || !fs.existsSync(this.legacyJsonPath)) {
      return null;
    }

    let raw: string;
    try {
      raw = fs.readFileSync(this.legacyJsonPath, 'utf8');
    } catch {
      return null;
    }
    if (!raw.trim()) {
      return null;
    }

    let parsed: ArenaStoreSnapshot;
    try {
      parsed = JSON.parse(raw) as ArenaStoreSnapshot;
      if (!parsed || parsed.schemaVersion !== 1 || !parsed.tournaments || !parsed.globePins) {
        throw new Error('Legacy JSON snapshot failed schema validation.');
      }
    } catch (err) {
      if (process.env.NODE_ENV === 'production') {
        throw new Error(
          `Failed to migrate legacy store "${this.legacyJsonPath}": ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
      return null;
    }

    this.save(parsed);
    const migratedPath = `${this.legacyJsonPath}.migrated.${Date.now()}.bak`;
    try {
      fs.renameSync(this.legacyJsonPath, migratedPath);
    } catch {
      // Best-effort rename if external permissions prevent renaming
    }
    return structuredClone(parsed);
  }

  load(): ArenaStoreSnapshot | null {
    const metaRows = this.db
      .prepare('SELECT key, value_json, updated_at FROM kv_meta')
      .all();

    if (metaRows.length === 0) {
      return this.tryMigrateLegacyJson();
    }

    this.resetAllCaches();
    const metaMap = new Map<string, { valueJson: string; updatedAt: string }>();
    for (const row of metaRows) {
      const key = asString(row.key);
      const valueJson = asString(row.value_json);
      const updatedAt = asString(row.updated_at);
      metaMap.set(key, { valueJson, updatedAt });
      this.tableCaches.kv_meta.set(
        key,
        key === 'eventSeq' ? `${valueJson}\0${updatedAt}` : valueJson,
      );
    }

    const schemaVersionRow = metaMap.get('schemaVersion');
    const schemaVersion = schemaVersionRow ? (JSON.parse(schemaVersionRow.valueJson) as number) : 1;
    if (schemaVersion !== 1) {
      return null;
    }

    const seededAtRow = metaMap.get('seededAt');
    this.seededAt = seededAtRow ? (JSON.parse(seededAtRow.valueJson) as string | null) : null;
    const lastResetAtRow = metaMap.get('lastResetAt');
    this.lastResetAt = lastResetAtRow
      ? (JSON.parse(lastResetAtRow.valueJson) as string | null)
      : null;
    const cleanSlateCutoverRow = metaMap.get('cleanSlateCutoverId');
    const cleanSlateCutoverId = cleanSlateCutoverRow
      ? (JSON.parse(cleanSlateCutoverRow.valueJson) as string | null)
      : null;

    const eventSeqMeta = metaMap.get('eventSeq');
    const updatedAt =
      eventSeqMeta?.updatedAt ||
      schemaVersionRow?.updatedAt ||
      new Date().toISOString();

    const ugcReports = metaMap.has('ugcReports')
      ? (JSON.parse(metaMap.get('ugcReports')!.valueJson) as UgcReportDto[])
      : [];
    const ugcBlocks = metaMap.has('ugcBlocks')
      ? (JSON.parse(metaMap.get('ugcBlocks')!.valueJson) as UgcBlockUserDto[])
      : [];
    const glickoRatings = metaMap.has('glickoRatings')
      ? (JSON.parse(metaMap.get('glickoRatings')!.valueJson) as Record<string, Glicko2Rating>)
      : {};
    const leaderboardPendingSubmissions = metaMap.has('pendingLeaderboardSubmissions')
      ? (JSON.parse(
          metaMap.get('pendingLeaderboardSubmissions')!.valueJson,
        ) as CommunityLeaderboardSubmission[])
      : [];

    const users: Record<string, UserAccount> = {};
    for (const row of this.db
      .prepare('SELECT blader_id, wechat_open_id, payload_json FROM users')
      .all()) {
      const pk = asString(row.blader_id);
      const json = asString(row.payload_json);
      this.tableCaches.users.set(pk, json);
      const parsedUser = JSON.parse(json) as UserAccount;
      if (
        !parsedUser.wechatOpenId &&
        typeof row.wechat_open_id === 'string' &&
        row.wechat_open_id.length > 0
      ) {
        parsedUser.wechatOpenId = row.wechat_open_id;
      }
      users[pk] = parsedUser;
    }

    const sessions: Record<string, SessionRecord> = {};
    for (const row of this.db.prepare('SELECT token_hash, payload_json FROM sessions').all()) {
      const pk = asString(row.token_hash);
      const json = asString(row.payload_json);
      this.tableCaches.sessions.set(pk, json);
      sessions[pk] = JSON.parse(json) as SessionRecord;
    }

    const tournaments: Record<string, TournamentRecord> = {};
    for (const row of this.db.prepare('SELECT id, payload_json FROM tournaments').all()) {
      const pk = asString(row.id);
      const json = asString(row.payload_json);
      this.tableCaches.tournaments.set(pk, json);
      tournaments[pk] = JSON.parse(json) as TournamentRecord;
    }

    const globePins: Record<string, GlobalTournamentPin> = {};
    for (const row of this.db.prepare('SELECT pin_id, payload_json FROM globe_pins').all()) {
      const pk = asString(row.pin_id);
      const json = asString(row.payload_json);
      this.tableCaches.globe_pins.set(pk, json);
      globePins[pk] = JSON.parse(json) as GlobalTournamentPin;
    }

    const organizers: Record<string, OrganizerRecord> = {};
    for (const row of this.db.prepare('SELECT organizer_id, payload_json FROM organizers').all()) {
      const pk = asString(row.organizer_id);
      const json = asString(row.payload_json);
      this.tableCaches.organizers.set(pk, json);
      organizers[pk] = JSON.parse(json) as OrganizerRecord;
    }

    const discussions: DiscussionPost[] = [];
    for (const row of this.db
      .prepare('SELECT post_id, payload_json FROM discussions ORDER BY rowid ASC')
      .all()) {
      const pk = asString(row.post_id);
      const json = asString(row.payload_json);
      this.tableCaches.discussions.set(pk, json);
      discussions.push(JSON.parse(json) as DiscussionPost);
    }

    const syncEvents: SyncMatchEvent[] = [];
    for (const row of this.db
      .prepare('SELECT event_seq, payload_json FROM sync_events ORDER BY event_seq ASC')
      .all()) {
      const pk = String(asNumber(row.event_seq));
      const json = asString(row.payload_json);
      this.tableCaches.sync_events.set(pk, json);
      syncEvents.push(JSON.parse(json) as SyncMatchEvent);
    }

    const conflicts: ConflictRecord[] = [];
    for (const row of this.db
      .prepare('SELECT conflict_id, payload_json FROM conflicts ORDER BY rowid ASC')
      .all()) {
      const pk = asString(row.conflict_id);
      const json = asString(row.payload_json);
      this.tableCaches.conflicts.set(pk, json);
      conflicts.push(JSON.parse(json) as ConflictRecord);
    }

    const stores: StoreListing[] = [];
    for (const row of this.db
      .prepare('SELECT store_id, payload_json FROM stores ORDER BY rowid ASC')
      .all()) {
      const pk = asString(row.store_id);
      const json = asString(row.payload_json);
      this.tableCaches.stores.set(pk, json);
      stores.push(JSON.parse(json) as StoreListing);
    }

    const sparringBeacons: SparringBeacon[] = [];
    for (const row of this.db
      .prepare('SELECT beacon_id, payload_json FROM sparring_beacons ORDER BY rowid ASC')
      .all()) {
      const pk = asString(row.beacon_id);
      const json = asString(row.payload_json);
      this.tableCaches.sparring_beacons.set(pk, json);
      sparringBeacons.push(JSON.parse(json) as SparringBeacon);
    }

    const clubs: ClubRecord[] = [];
    for (const row of this.db
      .prepare('SELECT club_id, payload_json FROM clubs ORDER BY rowid ASC')
      .all()) {
      const pk = asString(row.club_id);
      const json = asString(row.payload_json);
      this.tableCaches.clubs.set(pk, json);
      clubs.push(JSON.parse(json) as ClubRecord);
    }

    const clubMembers: ClubMemberRecord[] = [];
    for (const row of this.db
      .prepare('SELECT club_id, blader_id, payload_json FROM club_members ORDER BY rowid ASC')
      .all()) {
      const pk = clubMemberCompositeKey(asString(row.club_id), asString(row.blader_id));
      const json = asString(row.payload_json);
      this.tableCaches.club_members.set(pk, json);
      clubMembers.push(JSON.parse(json) as ClubMemberRecord);
    }

    const clubAnnouncements: ClubAnnouncementRecord[] = [];
    for (const row of this.db
      .prepare('SELECT announcement_id, payload_json FROM club_announcements ORDER BY rowid ASC')
      .all()) {
      const pk = asString(row.announcement_id);
      const json = asString(row.payload_json);
      this.tableCaches.club_announcements.set(pk, json);
      clubAnnouncements.push(JSON.parse(json) as ClubAnnouncementRecord);
    }

    const clubJoinRequests: ClubJoinRequestRecord[] = [];
    for (const row of this.db
      .prepare('SELECT request_id, payload_json FROM club_join_requests ORDER BY rowid ASC')
      .all()) {
      const pk = asString(row.request_id);
      const json = asString(row.payload_json);
      this.tableCaches.club_join_requests.set(pk, json);
      clubJoinRequests.push(JSON.parse(json) as ClubJoinRequestRecord);
    }

    const refereeProfiles: RefereeProfileRecord[] = [];
    for (const row of this.db
      .prepare('SELECT blader_id, payload_json FROM referee_profiles ORDER BY rowid ASC')
      .all()) {
      const pk = asString(row.blader_id);
      const json = asString(row.payload_json);
      this.tableCaches.referee_profiles.set(pk, json);
      refereeProfiles.push(JSON.parse(json) as RefereeProfileRecord);
    }

    const witnessBookings: WitnessBookingRecord[] = [];
    for (const row of this.db
      .prepare('SELECT booking_id, payload_json FROM witness_bookings ORDER BY rowid ASC')
      .all()) {
      const pk = asString(row.booking_id);
      const json = asString(row.payload_json);
      this.tableCaches.witness_bookings.set(pk, json);
      witnessBookings.push(JSON.parse(json) as WitnessBookingRecord);
    }

    const leaderboardEntries: CommunityLeaderboardEntry[] = [];
    for (const row of this.db
      .prepare(
        'SELECT handle, payload_json FROM community_leaderboard ORDER BY total_points DESC, handle ASC',
      )
      .all()) {
      const pk = asString(row.handle);
      const json = asString(row.payload_json);
      this.tableCaches.community_leaderboard.set(pk, json);
      leaderboardEntries.push(JSON.parse(json) as CommunityLeaderboardEntry);
    }
    leaderboardEntries.sort((a, b) => a.rank - b.rank || b.totalPoints - a.totalPoints);

    const accountLinkCodes: Record<string, AccountLinkCodeRecord> = {};
    for (const row of this.db
      .prepare('SELECT code, payload_json FROM account_link_codes')
      .all()) {
      const pk = asString(row.code);
      const json = asString(row.payload_json);
      this.tableCaches.account_link_codes.set(pk, json);
      accountLinkCodes[pk] = JSON.parse(json) as AccountLinkCodeRecord;
    }

    return {
      schemaVersion: 1,
      updatedAt,
      cleanSlateCutoverId,
      tournaments,
      organizers,
      globePins,
      discussions,
      ugcReports,
      ugcBlocks,
      glickoRatings,
      syncEvents,
      conflicts,
      users,
      sessions,
      stores,
      sparringBeacons,
      leaderboardEntries,
      leaderboardPendingSubmissions,
      clubs,
      clubMembers,
      clubAnnouncements,
      clubJoinRequests,
      refereeProfiles,
      witnessBookings,
      accountLinkCodes,
    };
  }

  save(snapshot: ArenaStoreSnapshot): void {
    const startMs = performance.now();
    const nowIso = snapshot.updatedAt || new Date().toISOString();
    if (!this.seededAt) {
      this.seededAt = nowIso;
    }

    const maxEventSeq = snapshot.syncEvents.reduce(
      (max, ev) => (ev.eventSeq > max ? ev.eventSeq : max),
      0,
    );

    const stagedCacheCommits: Array<() => void> = [];
    let rowsUpserted = 0;
    let rowsDeleted = 0;

    const syncTable = (
      table: TrackedTableName,
      entries: DiffEntry[],
      deleteParamsForPk?: (pk: string) => SQLInputValue[],
    ): void => {
      const cache = this.tableCaches[table];
      const stmt = this.stmts[table];
      const nextKeys = new Set<string>();

      for (const entry of entries) {
        nextKeys.add(entry.pk);
        if (cache.get(entry.pk) !== entry.cacheValue) {
          stmt.upsert.run(...entry.params);
          rowsUpserted += 1;
          const pk = entry.pk;
          const cacheVal = entry.cacheValue;
          stagedCacheCommits.push(() => {
            cache.set(pk, cacheVal);
          });
        }
      }

      for (const existingPk of cache.keys()) {
        if (!nextKeys.has(existingPk)) {
          if (deleteParamsForPk) {
            stmt.del.run(...deleteParamsForPk(existingPk));
          } else {
            stmt.del.run(existingPk);
          }
          rowsDeleted += 1;
          const pk = existingPk;
          stagedCacheCommits.push(() => {
            cache.delete(pk);
          });
        }
      }
    };

    const kvMetaEntries: DiffEntry[] = [
      {
        pk: 'schemaVersion',
        cacheValue: JSON.stringify(snapshot.schemaVersion),
        params: ['schemaVersion', JSON.stringify(snapshot.schemaVersion), nowIso],
      },
      {
        pk: 'seededAt',
        cacheValue: JSON.stringify(this.seededAt),
        params: ['seededAt', JSON.stringify(this.seededAt), nowIso],
      },
      {
        pk: 'lastResetAt',
        cacheValue: JSON.stringify(this.lastResetAt),
        params: ['lastResetAt', JSON.stringify(this.lastResetAt), nowIso],
      },
      {
        pk: 'cleanSlateCutoverId',
        cacheValue: JSON.stringify(snapshot.cleanSlateCutoverId ?? null),
        params: ['cleanSlateCutoverId', JSON.stringify(snapshot.cleanSlateCutoverId ?? null), nowIso],
      },
      {
        pk: 'eventSeq',
        cacheValue: `${JSON.stringify(maxEventSeq)}\0${nowIso}`,
        params: ['eventSeq', JSON.stringify(maxEventSeq), nowIso],
      },
      {
        pk: 'ugcReports',
        cacheValue: JSON.stringify(snapshot.ugcReports ?? []),
        params: ['ugcReports', JSON.stringify(snapshot.ugcReports ?? []), nowIso],
      },
      {
        pk: 'ugcBlocks',
        cacheValue: JSON.stringify(snapshot.ugcBlocks ?? []),
        params: ['ugcBlocks', JSON.stringify(snapshot.ugcBlocks ?? []), nowIso],
      },
      {
        pk: 'pendingLeaderboardSubmissions',
        cacheValue: JSON.stringify(snapshot.leaderboardPendingSubmissions ?? []),
        params: [
          'pendingLeaderboardSubmissions',
          JSON.stringify(snapshot.leaderboardPendingSubmissions ?? []),
          nowIso,
        ],
      },
      {
        pk: 'glickoRatings',
        cacheValue: JSON.stringify(snapshot.glickoRatings ?? {}),
        params: ['glickoRatings', JSON.stringify(snapshot.glickoRatings ?? {}), nowIso],
      },
    ];

    const userEntries: DiffEntry[] = Object.values(snapshot.users ?? {}).map((u) => {
      const json = JSON.stringify(u);
      return {
        pk: u.bladerId,
        cacheValue: json,
        params: [u.bladerId, u.email, u.handle, u.wechatOpenId ?? null, u.updatedAt, json],
      };
    });

    const sessionEntries: DiffEntry[] = Object.values(snapshot.sessions ?? {}).map((s) => {
      const json = JSON.stringify(s);
      return {
        pk: s.tokenHash,
        cacheValue: json,
        params: [s.tokenHash, s.bladerId, new Date(s.expiresAtMs).toISOString(), json],
      };
    });

    const tournamentEntries: DiffEntry[] = Object.values(snapshot.tournaments).map((t) => {
      const json = JSON.stringify(t);
      return {
        pk: t.id,
        cacheValue: json,
        params: [t.id, t.joinCode, t.status, t.visibility, t.updatedAt, json],
      };
    });

    const globePinEntries: DiffEntry[] = Object.values(snapshot.globePins).map((p) => {
      const json = JSON.stringify(p);
      return {
        pk: p.id,
        cacheValue: json,
        params: [p.id, p.tournamentId ?? null, p.status, json],
      };
    });

    const organizerEntries: DiffEntry[] = Object.values(snapshot.organizers).map((o) => {
      const json = JSON.stringify(o);
      return {
        pk: o.organizerId,
        cacheValue: json,
        params: [o.organizerId, json],
      };
    });

    const discussionEntries: DiffEntry[] = snapshot.discussions.map((d) => {
      const json = JSON.stringify(d);
      return {
        pk: d.postId,
        cacheValue: json,
        params: [d.postId, d.targetType, d.targetId, d.createdAt, json],
      };
    });

    const syncEventEntries: DiffEntry[] = snapshot.syncEvents.map((ev) => {
      const json = JSON.stringify(ev);
      return {
        pk: String(ev.eventSeq),
        cacheValue: json,
        params: [ev.eventSeq, ev.tournamentId, ev.matchId, json],
      };
    });

    const conflictEntries: DiffEntry[] = snapshot.conflicts.map((c) => {
      const json = JSON.stringify(c);
      const resolved = c.status === 'OPEN' ? 0 : 1;
      return {
        pk: c.conflictId,
        cacheValue: json,
        params: [c.conflictId, c.tournamentId, c.matchId, resolved, json],
      };
    });

    const storeEntries: DiffEntry[] = (snapshot.stores ?? []).map((s) => {
      const json = JSON.stringify(s);
      return {
        pk: s.storeId,
        cacheValue: json,
        params: [s.storeId, s.region, json],
      };
    });

    const sparringEntries: DiffEntry[] = (snapshot.sparringBeacons ?? []).map((b) => {
      const json = JSON.stringify(b);
      return {
        pk: b.beaconId,
        cacheValue: json,
        params: [b.beaconId, json],
      };
    });

    const clubEntries: DiffEntry[] = (snapshot.clubs ?? []).map((c) => {
      const json = JSON.stringify(c);
      return {
        pk: c.clubId,
        cacheValue: json,
        params: [c.clubId, clubSlug(c), json],
      };
    });

    const clubMemberEntries: DiffEntry[] = (snapshot.clubMembers ?? []).map((m) => {
      const json = JSON.stringify(m);
      return {
        pk: clubMemberCompositeKey(m.clubId, m.bladerId),
        cacheValue: json,
        params: [m.clubId, m.bladerId, m.isPrimaryClub ? 1 : 0, json],
      };
    });

    const clubAnnouncementEntries: DiffEntry[] = (snapshot.clubAnnouncements ?? []).map((a) => {
      const json = JSON.stringify(a);
      return {
        pk: a.announcementId,
        cacheValue: json,
        params: [a.announcementId, a.clubId, a.pinned ? 1 : 0, json],
      };
    });

    const clubJoinRequestEntries: DiffEntry[] = (snapshot.clubJoinRequests ?? []).map((r) => {
      const json = JSON.stringify(r);
      return {
        pk: r.requestId,
        cacheValue: json,
        params: [r.requestId, r.clubId, r.bladerId, r.status, json],
      };
    });

    const refereeProfileEntries: DiffEntry[] = (snapshot.refereeProfiles ?? []).map((r) => {
      const json = JSON.stringify(r);
      const certLevel = computeRefereeCertLevel(r.baseActivityStats).level;
      return {
        pk: r.bladerId,
        cacheValue: json,
        params: [r.bladerId, certLevel, json],
      };
    });

    const witnessBookingEntries: DiffEntry[] = (snapshot.witnessBookings ?? []).map((w) => {
      const json = JSON.stringify(w);
      return {
        pk: w.bookingId,
        cacheValue: json,
        params: [w.bookingId, w.refereeBladerId, w.requesterBladerId, w.status, json],
      };
    });

    const leaderboardEntries: DiffEntry[] = (snapshot.leaderboardEntries ?? []).map((e) => {
      const json = JSON.stringify(e);
      return {
        pk: e.handle,
        cacheValue: json,
        params: [e.handle, e.region, e.totalPoints, json],
      };
    });

    const accountLinkCodeEntries: DiffEntry[] = Object.values(
      snapshot.accountLinkCodes ?? {},
    ).map((c) => {
      const json = JSON.stringify(c);
      return {
        pk: c.code,
        cacheValue: json,
        params: [c.code, c.issuerBladerId, c.expiresAt, c.consumedAt ? 1 : 0, json],
      };
    });

    this.db.exec('BEGIN IMMEDIATE');
    try {
      syncTable('kv_meta', kvMetaEntries);
      syncTable('users', userEntries);
      syncTable('sessions', sessionEntries);
      syncTable('tournaments', tournamentEntries);
      syncTable('globe_pins', globePinEntries);
      syncTable('organizers', organizerEntries);
      syncTable('discussions', discussionEntries);
      syncTable('sync_events', syncEventEntries, (pk) => [Number(pk)]);
      syncTable('conflicts', conflictEntries);
      syncTable('stores', storeEntries);
      syncTable('sparring_beacons', sparringEntries);
      syncTable('clubs', clubEntries);
      syncTable('club_members', clubMemberEntries, (pk) => splitClubMemberCompositeKey(pk));
      syncTable('club_announcements', clubAnnouncementEntries);
      syncTable('club_join_requests', clubJoinRequestEntries);
      syncTable('referee_profiles', refereeProfileEntries);
      syncTable('witness_bookings', witnessBookingEntries);
      syncTable('community_leaderboard', leaderboardEntries);
      syncTable('account_link_codes', accountLinkCodeEntries);
      this.db.exec('COMMIT');
    } catch (err) {
      if (this.db.isTransaction) {
        this.db.exec('ROLLBACK');
      }
      throw err;
    }

    for (const commitCacheChange of stagedCacheCommits) {
      commitCacheChange();
    }

    const durationMs = Number((performance.now() - startMs).toFixed(3));
    this.lastSaveStats = {
      rowsWritten: rowsUpserted + rowsDeleted,
      rowsUpserted,
      rowsDeleted,
      durationMs,
      totalTrackedRows: this.countTotalCachedRows(),
    };
  }

  markResetTimestamp(iso: string = new Date().toISOString()): void {
    this.lastResetAt = iso;
  }

  clear(): void {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      for (const table of ALL_TABLES) {
        this.db.exec(`DELETE FROM ${table}`);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      if (this.db.isTransaction) {
        this.db.exec('ROLLBACK');
      }
      throw err;
    }
    this.resetAllCaches();
    this.seededAt = null;
    this.lastResetAt = null;
  }

  /**
   * Produces a consistent, standalone SQLite backup snapshot using `VACUUM INTO`.
   */
  backupTo(destPath: string): void {
    const dir = path.dirname(destPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(destPath)) {
      this.db.prepare('VACUUM INTO ?').run(destPath);
      return;
    }
    const tmpPath = `${destPath}.${process.pid}.${crypto.randomUUID()}.tmp`;
    try {
      this.db.prepare('VACUUM INTO ?').run(tmpPath);
      fs.renameSync(tmpPath, destPath);
    } catch (err) {
      if (fs.existsSync(tmpPath)) {
        try {
          fs.unlinkSync(tmpPath);
        } catch {
          // ignore cleanup failure
        }
      }
      throw err;
    }
  }

  getStorageStats(): StorageStats {
    const jmRow = this.db.prepare('PRAGMA journal_mode').get();
    const sqliteJournalMode = jmRow ? asString(jmRow.journal_mode) : null;

    let dbSizeBytes: number | null = null;
    if (this.dbPath !== ':memory:') {
      let bytes = 0;
      for (const candidate of [this.dbPath, `${this.dbPath}-wal`, `${this.dbPath}-shm`]) {
        try {
          if (fs.existsSync(candidate)) {
            bytes += fs.statSync(candidate).size;
          }
        } catch {
          // ignore stat races
        }
      }
      dbSizeBytes = bytes;
    } else {
      const pageCount = asNumber(this.db.prepare('PRAGMA page_count').get()?.page_count);
      const pageSize = asNumber(this.db.prepare('PRAGMA page_size').get()?.page_size);
      dbSizeBytes = pageCount * pageSize;
    }

    const tableCounts: Record<string, number> = {};
    for (const table of ALL_TABLES) {
      const row = this.db.prepare(`SELECT COUNT(*) AS cnt FROM ${table}`).get();
      tableCounts[table] = asNumber(row?.cnt);
    }

    return {
      storageEngine: 'sqlite-wal',
      sqliteJournalMode,
      dbSizeBytes,
      tableCounts,
    };
  }

  close(): void {
    if (this.db.isOpen) {
      this.db.close();
    }
  }
}
