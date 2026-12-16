#!/usr/bin/env node
/**
 * Safe online SQLite backup CLI for Beyblade X Arena.
 *
 * Uses Node 24's built-in `node:sqlite` (`DatabaseSync`) and `VACUUM INTO` to
 * produce a consistent, compacted snapshot without stopping the live API server.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function formatUtcTimestamp(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return [
    date.getUTCFullYear(),
    pad(date.getUTCMonth() + 1),
    pad(date.getUTCDate()),
    '-',
    pad(date.getUTCHours()),
    pad(date.getUTCMinutes()),
    pad(date.getUTCSeconds()),
  ].join('');
}

function defaultDbPath() {
  if (process.env.SQLITE_DB_PATH && process.env.SQLITE_DB_PATH.trim() !== '') {
    return path.resolve(process.env.SQLITE_DB_PATH.trim());
  }
  return path.resolve(REPO_ROOT, 'apps', 'api', 'data', 'arena.sqlite');
}

function defaultOutPath(sourcePath, now) {
  const stem = path.basename(sourcePath, path.extname(sourcePath)) || 'arena';
  return path.join(path.dirname(sourcePath), 'backups', `${stem}-${formatUtcTimestamp(now)}.sqlite`);
}

function printHelp() {
  const usage = {
    tool: 'backup-sqlite',
    description:
      'Safe online SQLite backup CLI using Node 24 built-in node:sqlite VACUUM INTO (zero downtime).',
    usage: 'node scripts/backup-sqlite.mjs [options]',
    options: {
      '--help, -h': 'Show this help message and exit 0',
      '--db <path>': 'Source SQLite database path (default: $SQLITE_DB_PATH or apps/api/data/arena.sqlite)',
      '--out <path>': 'Destination backup file path (default: <db-dir>/backups/<name>-YYYYMMDD-HHMMSS.sqlite)',
      '--dry-run': 'Validate arguments and paths and emit planned JSON action without writing to disk',
      '--overwrite': 'Replace an existing destination file instead of failing',
      '--busy-timeout <ms>': 'SQLite busy_timeout in milliseconds while waiting on live WAL writers (default: 5000)',
    },
    examples: [
      'node scripts/backup-sqlite.mjs --dry-run',
      'node scripts/backup-sqlite.mjs --db /app/data/arena.sqlite --out /app/data/backups/arena-manual.sqlite',
      'docker compose exec arena node scripts/backup-sqlite.mjs',
    ],
  };
  console.log(JSON.stringify(usage, null, 2));
}

function parseArgs(argv) {
  const opts = {
    help: false,
    dryRun: false,
    overwrite: false,
    db: null,
    out: null,
    busyTimeoutMs: 5000,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--overwrite') {
      opts.overwrite = true;
    } else if (arg === '--db') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('Missing value for --db <path>.');
      }
      opts.db = next;
      i += 1;
    } else if (arg.startsWith('--db=')) {
      opts.db = arg.slice('--db='.length);
    } else if (arg === '--out') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        throw new Error('Missing value for --out <path>.');
      }
      opts.out = next;
      i += 1;
    } else if (arg.startsWith('--out=')) {
      opts.out = arg.slice('--out='.length);
    } else if (arg === '--busy-timeout') {
      const next = argv[i + 1];
      const parsed = Number.parseInt(next ?? '', 10);
      if (!Number.isFinite(parsed) || parsed < 0) {
        throw new Error('Invalid integer value for --busy-timeout <ms>.');
      }
      opts.busyTimeoutMs = parsed;
      i += 1;
    } else if (arg.startsWith('--busy-timeout=')) {
      const parsed = Number.parseInt(arg.slice('--busy-timeout='.length), 10);
      if (!Number.isFinite(parsed) || parsed < 0) {
        throw new Error('Invalid integer value for --busy-timeout=<ms>.');
      }
      opts.busyTimeoutMs = parsed;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  return opts;
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  const buf = fs.readFileSync(filePath);
  hash.update(buf);
  return { sha256: hash.digest('hex'), bytes: buf.length };
}

function emitError(code, message, extra = {}) {
  console.log(
    JSON.stringify(
      {
        ok: false,
        error: code,
        message,
        ...extra,
      },
      null,
      2,
    ),
  );
  process.exit(1);
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    emitError('INVALID_ARGUMENTS', err instanceof Error ? err.message : String(err));
    return;
  }

  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  const now = new Date();
  const sourcePath = opts.db ? path.resolve(opts.db) : defaultDbPath();
  const destinationPath = opts.out ? path.resolve(opts.out) : defaultOutPath(sourcePath, now);

  if (sourcePath === destinationPath) {
    emitError('INVALID_DESTINATION', 'Destination backup path must differ from source SQLite path.', {
      sourcePath,
      destinationPath,
    });
    return;
  }

  const sourceExists = fs.existsSync(sourcePath);
  const sourceStat = sourceExists ? fs.statSync(sourcePath) : null;
  const destinationExists = fs.existsSync(destinationPath);
  const escapedDest = destinationPath.replace(/'/g, "''");
  const vacuumSql = `VACUUM INTO '${escapedDest}'`;

  if (opts.dryRun) {
    const plan = {
      ok: true,
      dryRun: true,
      engine: 'node:sqlite',
      method: 'VACUUM INTO',
      nodeVersion: process.version,
      sourcePath,
      sourceExists,
      sourceBytes: sourceStat && sourceStat.isFile() ? sourceStat.size : 0,
      destinationPath,
      destinationExists,
      wouldOverwrite: destinationExists && opts.overwrite,
      busyTimeoutMs: opts.busyTimeoutMs,
      sqlPreview: vacuumSql,
      warning: !sourceExists
        ? 'Source SQLite database does not exist yet at resolved path.'
        : destinationExists && !opts.overwrite
          ? 'Destination already exists; pass --overwrite or a new --out path for non-dry-run execution.'
          : null,
      timestampIso: now.toISOString(),
    };
    console.log(JSON.stringify(plan, null, 2));
    process.exit(0);
  }

  if (!sourceExists || !sourceStat || !sourceStat.isFile()) {
    emitError('SOURCE_DB_NOT_FOUND', `Source SQLite file not found: ${sourcePath}`, {
      sourcePath,
      destinationPath,
    });
    return;
  }

  if (destinationExists) {
    if (!opts.overwrite) {
      emitError(
        'DESTINATION_EXISTS',
        `Destination backup file already exists (use --overwrite to replace): ${destinationPath}`,
        { sourcePath, destinationPath },
      );
      return;
    }
    fs.unlinkSync(destinationPath);
  }

  fs.mkdirSync(path.dirname(destinationPath), { recursive: true });

  const t0 = performance.now();
  let sourceDb = null;
  let verifyDb = null;

  try {
    sourceDb = new DatabaseSync(sourcePath);
    sourceDb.exec(`PRAGMA busy_timeout = ${opts.busyTimeoutMs};`);
    const journalRow = sourceDb.prepare('PRAGMA journal_mode;').get();
    sourceDb.exec(vacuumSql);
    sourceDb.close();
    sourceDb = null;

    verifyDb = new DatabaseSync(destinationPath, { readOnly: true });
    const qcRow = verifyDb.prepare('PRAGMA quick_check;').get();
    const tableRow = verifyDb
      .prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%';")
      .get();
    verifyDb.close();
    verifyDb = null;

    const { sha256, bytes: backupBytes } = sha256File(destinationPath);
    const durationMs = Number((performance.now() - t0).toFixed(2));
    const quickCheck = qcRow && typeof qcRow.quick_check === 'string' ? qcRow.quick_check : 'unknown';

    if (quickCheck !== 'ok') {
      emitError('BACKUP_INTEGRITY_FAILED', `Backup quick_check returned "${quickCheck}"`, {
        sourcePath,
        destinationPath,
        quickCheck,
      });
      return;
    }

    console.log(
      JSON.stringify(
        {
          ok: true,
          dryRun: false,
          engine: 'node:sqlite',
          method: 'VACUUM INTO',
          nodeVersion: process.version,
          sourcePath,
          sourceJournalMode: journalRow && typeof journalRow.journal_mode === 'string' ? journalRow.journal_mode : null,
          sourceBytes: sourceStat.size,
          destinationPath,
          backupBytes,
          sha256,
          quickCheck,
          tableCount: tableRow && typeof tableRow.count === 'number' ? tableRow.count : 0,
          durationMs,
          timestampIso: new Date().toISOString(),
        },
        null,
        2,
      ),
    );
    process.exit(0);
  } catch (err) {
    emitError('BACKUP_FAILED', err instanceof Error ? err.message : String(err), {
      sourcePath,
      destinationPath,
    });
  } finally {
    if (sourceDb) {
      try {
        sourceDb.close();
      } catch {
        // ignore close error on failure path
      }
    }
    if (verifyDb) {
      try {
        verifyDb.close();
      } catch {
        // ignore close error on failure path
      }
    }
  }
}

main();
