import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ArenaRepository, ArenaStoreSnapshot, StorageStats } from './types.js';

export class MemoryArenaRepository implements ArenaRepository {
  private snapshot: ArenaStoreSnapshot | null = null;

  load(): ArenaStoreSnapshot | null {
    return this.snapshot ? structuredClone(this.snapshot) : null;
  }

  save(snapshot: ArenaStoreSnapshot): void {
    this.snapshot = structuredClone(snapshot);
  }

  clear(): void {
    this.snapshot = null;
  }

  getStorageStats(): StorageStats {
    return {
      storageEngine: 'memory',
      sqliteJournalMode: null,
      dbSizeBytes: null,
      tableCounts: null,
    };
  }
}

/**
 * Pure-JS JSON file-backed repository adapter (`data/store.json`) with atomic
 * UUID temp-file rename writes, corrupt-file quarantine, and zero native C++ addon dependencies.
 */
export class JsonFileArenaRepository implements ArenaRepository {
  private readonly filePath: string;

  constructor(filePath: string) {
    this.filePath = filePath;
  }

  getFilePath(): string {
    return this.filePath;
  }

  load(): ArenaStoreSnapshot | null {
    if (!fs.existsSync(this.filePath)) {
      return null;
    }

    let raw: string;
    try {
      raw = fs.readFileSync(this.filePath, 'utf8');
    } catch (err) {
      if (process.env.NODE_ENV === 'production') {
        throw err;
      }
      return null;
    }

    if (!raw.trim()) {
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as ArenaStoreSnapshot;
      if (parsed && parsed.schemaVersion === 1 && parsed.tournaments && parsed.globePins) {
        return parsed;
      }
      throw new Error('Store snapshot schema validation failed.');
    } catch (err) {
      const basePath = this.filePath.replace(/\.json$/i, '');
      const corruptPath = `${basePath}.corrupt.${Date.now()}.json`;
      try {
        fs.copyFileSync(this.filePath, corruptPath);
      } catch {
        // Best-effort quarantine copy if disk permissions or races prevent copying
      }
      if (process.env.NODE_ENV === 'production') {
        throw new Error(
          `Corrupt store file quarantined to "${corruptPath}"; refusing to wipe production data: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      }
      return null;
    }
  }

  save(snapshot: ArenaStoreSnapshot): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${this.filePath}.${process.pid}.${crypto.randomUUID()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(snapshot, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.filePath);
  }

  clear(): void {
    if (fs.existsSync(this.filePath)) {
      fs.unlinkSync(this.filePath);
    }
  }

  getStorageStats(): StorageStats {
    let dbSizeBytes = 0;
    try {
      if (fs.existsSync(this.filePath)) {
        dbSizeBytes = fs.statSync(this.filePath).size;
      }
    } catch {
      dbSizeBytes = 0;
    }
    return {
      storageEngine: 'json',
      sqliteJournalMode: null,
      dbSizeBytes,
      tableCounts: null,
    };
  }
}
