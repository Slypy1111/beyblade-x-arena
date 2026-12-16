import type { OutboxCommand } from './types.js';
import { deepCloneJson, utf8ByteLength } from './runtime.js';

export interface OutboxStorageAdapter {
  readonly adapterName: string;
  loadCommands(): Promise<OutboxCommand[]>;
  saveCommands(commands: readonly OutboxCommand[]): Promise<void>;
  loadCursor(tournamentId: string): Promise<number>;
  saveCursor(tournamentId: string, eventSeq: number): Promise<void>;
  clear(): Promise<void>;
}

function cloneCommands(commands: readonly OutboxCommand[]): OutboxCommand[] {
  return deepCloneJson(Array.from(commands));
}

export class MemoryStorageAdapter implements OutboxStorageAdapter {
  readonly adapterName = 'MemoryStorageAdapter';
  private commands: OutboxCommand[] = [];
  private readonly cursors = new Map<string, number>();

  async loadCommands(): Promise<OutboxCommand[]> {
    return cloneCommands(this.commands);
  }

  async saveCommands(commands: readonly OutboxCommand[]): Promise<void> {
    this.commands = cloneCommands(commands);
  }

  async loadCursor(tournamentId: string): Promise<number> {
    return this.cursors.get(tournamentId) ?? 0;
  }

  async saveCursor(tournamentId: string, eventSeq: number): Promise<void> {
    const prev = this.cursors.get(tournamentId) ?? 0;
    this.cursors.set(tournamentId, Math.max(prev, eventSeq));
  }

  async clear(): Promise<void> {
    this.commands = [];
    this.cursors.clear();
  }
}

export interface WeChatSyncStorageLike {
  getStorageSync(key: string): unknown;
  setStorageSync(key: string, data: unknown): void;
  removeStorageSync(key: string): void;
}

export class WeChatStorageAdapter implements OutboxStorageAdapter {
  readonly adapterName = 'WeChatStorageAdapter';
  private readonly wxApi: WeChatSyncStorageLike;
  private readonly prefix: string;
  private readonly cursorKeys = new Set<string>();
  private lastSerializedBytes = 0;

  constructor(wxApi: WeChatSyncStorageLike, prefix = 'bxa_sync_v1:') {
    this.wxApi = wxApi;
    this.prefix = prefix;
  }

  getLastSerializedBytes(): number {
    return this.lastSerializedBytes;
  }

  private commandsKey(): string {
    return `${this.prefix}commands`;
  }

  private cursorKey(tournamentId: string): string {
    return `${this.prefix}cursor:${tournamentId}`;
  }

  async loadCommands(): Promise<OutboxCommand[]> {
    const raw = this.wxApi.getStorageSync(this.commandsKey());
    if (typeof raw === 'string' && raw.length > 0) {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as OutboxCommand[]) : [];
    }
    if (Array.isArray(raw)) {
      return cloneCommands(raw as OutboxCommand[]);
    }
    return [];
  }

  async saveCommands(commands: readonly OutboxCommand[]): Promise<void> {
    const serialized = JSON.stringify(commands);
    // WeChat Mini Program single storage key hard ceiling is 1 MB.
    this.lastSerializedBytes = utf8ByteLength(serialized);
    if (this.lastSerializedBytes > 1_048_576) {
      throw new Error(
        `WeChatStorageAdapter: outbox payload (${this.lastSerializedBytes} bytes) exceeds WeChat 1 MB single-key limit`
      );
    }
    this.wxApi.setStorageSync(this.commandsKey(), serialized);
  }

  async loadCursor(tournamentId: string): Promise<number> {
    const key = this.cursorKey(tournamentId);
    this.cursorKeys.add(key);
    const raw = this.wxApi.getStorageSync(key);
    return typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? raw : 0;
  }

  async saveCursor(tournamentId: string, eventSeq: number): Promise<void> {
    const key = this.cursorKey(tournamentId);
    this.cursorKeys.add(key);
    const current = await this.loadCursor(tournamentId);
    this.wxApi.setStorageSync(key, Math.max(current, eventSeq));
  }

  async clear(): Promise<void> {
    this.wxApi.removeStorageSync(this.commandsKey());
    for (const key of this.cursorKeys) {
      this.wxApi.removeStorageSync(key);
    }
    this.cursorKeys.clear();
    this.lastSerializedBytes = 0;
  }
}

export interface IDBRequestLike<T = unknown> {
  result: T;
  error: unknown;
  onsuccess: ((ev: unknown) => void) | null;
  onerror: ((ev: unknown) => void) | null;
}

export interface IDBOpenDBRequestLike extends IDBRequestLike<IDBDatabaseLike> {
  onupgradeneeded: ((ev: unknown) => void) | null;
}

export interface IDBObjectStoreLike {
  get(key: string): IDBRequestLike<unknown>;
  put(value: unknown, key: string): IDBRequestLike<unknown>;
  clear(): IDBRequestLike<unknown>;
}

export interface IDBTransactionLike {
  objectStore(name: string): IDBObjectStoreLike;
  oncomplete: ((ev: unknown) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  error?: unknown;
}

export interface IDBDatabaseLike {
  readonly objectStoreNames: { contains(name: string): boolean };
  createObjectStore(name: string): IDBObjectStoreLike;
  transaction(storeNames: string | string[], mode: 'readonly' | 'readwrite'): IDBTransactionLike;
}

export interface IndexedDBFactoryLike {
  open(name: string, version?: number): IDBOpenDBRequestLike;
}

const STORE_NAME = 'bxa_outbox_kv';

function awaitRequest<T>(req: IDBRequestLike<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

export class BrowserIndexedDBAdapter implements OutboxStorageAdapter {
  readonly adapterName = 'BrowserIndexedDBAdapter';
  private readonly factory: IndexedDBFactoryLike;
  private readonly dbName: string;
  private dbPromise: Promise<IDBDatabaseLike> | null = null;

  constructor(factory?: IndexedDBFactoryLike, dbName = 'beyblade_x_arena_sync_v1') {
    const resolvedFactory =
      factory ?? (globalThis as unknown as { indexedDB?: IndexedDBFactoryLike }).indexedDB;
    if (!resolvedFactory) {
      throw new Error('BrowserIndexedDBAdapter: indexedDB is unavailable in this environment');
    }
    this.factory = resolvedFactory;
    this.dbName = dbName;
  }

  private openDb(): Promise<IDBDatabaseLike> {
    if (!this.dbPromise) {
      this.dbPromise = new Promise<IDBDatabaseLike>((resolve, reject) => {
        const req = this.factory.open(this.dbName, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
      });
    }
    return this.dbPromise;
  }

  async loadCommands(): Promise<OutboxCommand[]> {
    const db = await this.openDb();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const result = await awaitRequest(tx.objectStore(STORE_NAME).get('commands'));
    return Array.isArray(result) ? cloneCommands(result as OutboxCommand[]) : [];
  }

  async saveCommands(commands: readonly OutboxCommand[]): Promise<void> {
    const db = await this.openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    await awaitRequest(tx.objectStore(STORE_NAME).put(cloneCommands(commands), 'commands'));
  }

  async loadCursor(tournamentId: string): Promise<number> {
    const db = await this.openDb();
    const tx = db.transaction(STORE_NAME, 'readonly');
    const result = await awaitRequest(tx.objectStore(STORE_NAME).get(`cursor:${tournamentId}`));
    return typeof result === 'number' && Number.isFinite(result) && result >= 0 ? result : 0;
  }

  async saveCursor(tournamentId: string, eventSeq: number): Promise<void> {
    const current = await this.loadCursor(tournamentId);
    const db = await this.openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    await awaitRequest(
      tx.objectStore(STORE_NAME).put(Math.max(current, eventSeq), `cursor:${tournamentId}`)
    );
  }

  async clear(): Promise<void> {
    const db = await this.openDb();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    await awaitRequest(tx.objectStore(STORE_NAME).clear());
  }
}
