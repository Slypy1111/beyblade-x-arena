import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SPIKE_ROOT = path.resolve(__dirname, '..');
const SUBPKG_ROOT = path.join(SPIKE_ROOT, 'subpackages', 'globe');
const DIST_DIR = path.join(SPIKE_ROOT, 'dist');
const SUBPKG_ZIP_PATH = path.join(DIST_DIR, 'subpackages-globe.zip');

const WECHAT_HARD_CAP_BYTES = 2 * 1024 * 1024; // 2,097,152 bytes (2 MB)
const PASS_PREDICATE_MAX_BYTES = Math.floor(1.5 * 1024 * 1024); // 1,572,864 bytes (1.5 MB)

// --- Minimal RFC-1951 DEFLATE ZIP Builder (zero external npm dependencies) ---

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function collectFilesRecursive(dir, baseDir = dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFilesRecursive(full, baseDir));
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, full).replace(/\\/g, '/');
      results.push({ fullPath: full, relPath: rel });
    }
  }
  return results.sort((a, b) => a.relPath.localeCompare(b.relPath));
}

function createDeflateZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const raw = fs.readFileSync(entry.fullPath);
    const compressed = zlib.deflateRawSync(raw, { level: 9 });
    const nameBuf = Buffer.from(entry.relPath, 'utf8');
    const checksum = crc32(raw);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(8, 8); // DEFLATE
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

// --- Static Audit for Banned DOM / Node Globals in WeChat Mini Program JS ---

const BANNED_IDENTIFIERS = [
  'window',
  'document',
  'navigator',
  'localStorage',
  'sessionStorage',
  'XMLHttpRequest',
  'WebSocket',
  'fetch',
  'process',
  'Buffer',
  'eval'
];

const BANNED_PATTERNS = [
  { label: 'new Function', regex: /\bnew\s+Function\b/g },
  { label: 'node builtin require', regex: /\brequire\s*\(\s*['"](?:node:|fs|path|http|https|crypto|os|child_process|net|tls)['"]\s*\)/g }
];

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ');
}

function auditMpJsFiles() {
  const jsFiles = [
    path.join(SPIKE_ROOT, 'app.js'),
    ...collectFilesRecursive(path.join(SPIKE_ROOT, 'utils')).map((f) => f.fullPath),
    ...collectFilesRecursive(path.join(SPIKE_ROOT, 'pages')).map((f) => f.fullPath),
    ...collectFilesRecursive(SUBPKG_ROOT).map((f) => f.fullPath)
  ].filter((p) => p.endsWith('.js'));

  const violations = [];
  for (const filePath of jsFiles) {
    const raw = fs.readFileSync(filePath, 'utf8');
    const code = stripComments(raw);
    const rel = path.relative(SPIKE_ROOT, filePath).replace(/\\/g, '/');

    for (const ident of BANNED_IDENTIFIERS) {
      // Match standalone identifier (not preceded by `.` property access)
      const rx = new RegExp(`(?<!\\.)\\b${ident}\\b`, 'g');
      if (rx.test(code)) {
        violations.push({ file: rel, banned: ident });
      }
    }

    for (const pat of BANNED_PATTERNS) {
      if (pat.regex.test(code)) {
        violations.push({ file: rel, banned: pat.label });
      }
    }

    // Verify independent subpackage does not require outside `subpackages/globe`
    if (filePath.startsWith(SUBPKG_ROOT)) {
      const reqMatches = code.matchAll(/\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g);
      for (const m of reqMatches) {
        const resolved = path.resolve(path.dirname(filePath), m[1]);
        if (!resolved.startsWith(SUBPKG_ROOT)) {
          violations.push({ file: rel, banned: `external require outside independent subpackage: ${m[1]}` });
        }
      }
    }
  }

  return { scannedFiles: jsFiles.length, violations };
}

// --- Sandboxed Mini Program VM Loader (zero DOM/Node globals) ---

function createMpSandboxModuleLoader(mockWx) {
  const cache = new Map();
  function loadModule(absPath) {
    const withExt = absPath.endsWith('.js') ? absPath : absPath + '.js';
    if (cache.has(withExt)) return cache.get(withExt).exports;

    const code = fs.readFileSync(withExt, 'utf8');
    const mod = { exports: {} };
    cache.set(withExt, mod);

    const sandbox = {
      module: mod,
      exports: mod.exports,
      require: (spec) => loadModule(path.resolve(path.dirname(withExt), spec)),
      wx: mockWx,
      console,
      Math,
      Date,
      JSON,
      Object,
      Array,
      Number,
      String,
      Boolean,
      Error,
      Promise,
      RegExp,
      encodeURIComponent,
      decodeURIComponent,
      Float32Array,
      Uint16Array
    };
    vm.runInNewContext(code, sandbox, { filename: withExt });
    return mod.exports;
  }
  return loadModule;
}

// --- Execute All Experiment 1 + Production Alignment Checks ---

async function main() {
  const failures = [];

  // 1) Manifest check & declared pages existence
  const appJson = JSON.parse(fs.readFileSync(path.join(SPIKE_ROOT, 'app.json'), 'utf8'));
  const globeSubpkg = (appJson.subpackages || []).find((s) => s.root === 'subpackages/globe');
  if (!globeSubpkg || globeSubpkg.independent !== true) {
    failures.push('app.json must declare subpackages/globe with independent: true');
  }

  const expectedPages = [
    'pages/index/index',
    'pages/host/host',
    'pages/tournament/tournament',
    'pages/events/events',
    'pages/join/join'
  ];
  for (const pagePath of expectedPages) {
    if (!Array.isArray(appJson.pages) || !appJson.pages.includes(pagePath)) {
      failures.push(`app.json missing required page: ${pagePath}`);
    }
    for (const ext of ['.js', '.json', '.wxml', '.wxss']) {
      const fullPageFile = path.join(SPIKE_ROOT, pagePath + ext);
      if (!fs.existsSync(fullPageFile)) {
        failures.push(`Missing Mini Program page asset: ${pagePath}${ext}`);
      }
    }
  }

  const projectConfig = JSON.parse(
    fs.readFileSync(path.join(SPIKE_ROOT, 'project.config.json'), 'utf8')
  );
  if (!projectConfig.setting || projectConfig.setting.urlCheck !== false) {
    failures.push('project.config.json must set setting.urlCheck = false for DevTools & Preview QR');
  }

  // 2) Subpackage zip & exact byte measurement
  const subpkgFiles = collectFilesRecursive(SUBPKG_ROOT);
  let unzippedBytes = 0;
  const fileBreakdown = [];
  for (const f of subpkgFiles) {
    const st = fs.statSync(f.fullPath);
    unzippedBytes += st.size;
    fileBreakdown.push({ file: f.relPath, bytes: st.size });
  }

  fs.mkdirSync(DIST_DIR, { recursive: true });
  const zipBuf = createDeflateZipBuffer(subpkgFiles);
  fs.writeFileSync(SUBPKG_ZIP_PATH, zipBuf);
  const zippedBytes = zipBuf.length;

  const sizePass = zippedBytes < PASS_PREDICATE_MAX_BYTES;
  if (!sizePass) {
    failures.push(
      `Subpackage zip (${zippedBytes} bytes) exceeds 1.5 MB pass predicate (${PASS_PREDICATE_MAX_BYTES} bytes)`
    );
  }

  // 3) Static banned-globals audit (app.js, utils/**, pages/**, subpackages/globe/**)
  const audit = auditMpJsFiles();
  if (audit.violations.length > 0) {
    failures.push(`Banned globals found: ${JSON.stringify(audit.violations)}`);
  }

  // 4) Sandboxed runtime verification (200 pins, hex clustering, CRS accuracy, sync-resume, api-client)
  const storageMap = new Map();
  const capturedRequests = [];
  let showCb = null;
  let hideCb = null;
  const mockWx = {
    getStorageSync: (k) => storageMap.get(k),
    setStorageSync: (k, v) => storageMap.set(k, v),
    removeStorageSync: (k) => storageMap.delete(k),
    onAppShow: (cb) => { showCb = cb; },
    onAppHide: (cb) => { hideCb = cb; },
    offAppShow: () => { showCb = null; },
    offAppHide: () => { hideCb = null; },
    login: (opts) => {
      if (opts && typeof opts.success === 'function') {
        opts.success({ code: 'mock-wx-code-2026' });
      }
    },
    request: (opts) => {
      capturedRequests.push({
        url: opts.url,
        method: opts.method,
        header: opts.header,
        data: opts.data
      });
      if (opts.url.includes('/api/health')) {
        opts.success({ statusCode: 200, data: { ok: true, version: '0.1.0', uptimeMs: 1200, eventSeq: 42 } });
        return;
      }
      if (opts.url.includes('/api/auth/demo-login')) {
        opts.success({
          statusCode: 200,
          data: {
            ok: true,
            sessionToken: 'mock-demo-token-xyz',
            user: { bladerId: 'bld_hk_benj', handle: 'benj_hk', displayName: 'Benj' }
          }
        });
        return;
      }
      if (opts.url.includes('/api/auth/wechat/code2session')) {
        opts.success({
          statusCode: 200,
          data: {
            ok: true,
            sessionToken: 'mock-bearer-token-abc',
            openidBound: true,
            user: { bladerId: 'b_wx_1', handle: 'wx_blader', displayName: 'WeChat Blader' }
          }
        });
        return;
      }
      if (opts.url.includes('/api/tournaments/hk-mk-gp-35/swiss/record')) {
        opts.success({ statusCode: 200, data: { ok: true, matchId: 'sw-m1', roundCompleted: false } });
        return;
      }
      if (opts.url.includes('/api/tournaments/hk-mk-gp-35/swiss/advance')) {
        opts.success({ statusCode: 200, data: { ok: true, currentSwissRound: 2, pairedNextRound: true } });
        return;
      }
      if (opts.url.includes('/api/tournaments/hk-mk-gp-35/phase/advance-to-topcut')) {
        opts.success({ statusCode: 200, data: { ok: true, qualifiers: ['p1', 'p2', 'p3', 'p4'] } });
        return;
      }
      if (opts.url.includes('/api/tournaments/hk-mk-gp-35/phase/lock-topcut-decks')) {
        opts.success({ statusCode: 200, data: { ok: true, tournament: { id: 'hk-mk-gp-35', status: 'TOPCUT' } } });
        return;
      }
      if (opts.url.includes('/api/tournaments/hk-mk-gp-35/commands')) {
        opts.success({ statusCode: 200, data: { outcome: 'ACCEPTED', matchVersion: (opts.data.expectedVersion || 0) + 1 } });
        return;
      }
      if (opts.url.includes('/api/tournaments/hk-mk-gp-35/roster/bulk-paste')) {
        opts.success({ statusCode: 200, data: { ok: true, addedPlayers: [{ playerId: 'p99', name: 'Alice' }], waitlistedPlayers: [] } });
        return;
      }
      if (opts.url.includes('/api/tournaments/hk-mk-gp-35/check-in')) {
        opts.success({ statusCode: 200, data: { ok: true, checkedInCount: 12, checkedInPlayer: { playerId: 'p1', checkedIn: true } } });
        return;
      }
      if (opts.url.includes('/api/tournaments/') && opts.url.includes('/events')) {
        opts.success({
          statusCode: 200,
          data: { tournamentId: 'hk-mk-gp-35', afterSeq: 0, latestSeq: 42, events: [], hasMore: false }
        });
        return;
      }
      if (opts.method === 'POST' && /\/api\/tournaments$/.test(opts.url)) {
        opts.success({
          statusCode: 201,
          data: { id: 'hk-new-open', joinCode: 'HK16-AB12', tournament: { id: 'hk-new-open', joinCode: 'HK16-AB12' } }
        });
        return;
      }
      if (opts.method === 'GET' && /\/api\/tournaments\/hk-mk-gp-35$/.test(opts.url)) {
        opts.success({
          statusCode: 200,
          data: { tournament: { id: 'hk-mk-gp-35', joinCode: 'MK35-X9A2', status: 'SWISS' }, players: [], swissRounds: [] }
        });
        return;
      }
      if (opts.url.includes('/api/events/square')) {
        opts.success({ statusCode: 200, data: { updatedAt: '2026-12-16T00:00:00Z', total: 1, events: [] } });
        return;
      }
      if (opts.url.includes('/api/me/tournaments')) {
        opts.success({ statusCode: 200, data: { updatedAt: '2026-12-16T00:00:00Z', registered: [], managed: [], eventSquare: [] } });
        return;
      }
      if (opts.url.includes('/api/join/MK35-X9A2/register')) {
        opts.success({ statusCode: 201, data: { ok: true, status: 'CONFIRMED', checkInTicketCode: 'TKT-8899' } });
        return;
      }
      if (opts.url.includes('/api/join/MK35-X9A2')) {
        opts.success({ statusCode: 200, data: { tournamentId: 'hk-mk-gp-35', joinCode: 'MK35-X9A2', canRegister: true } });
        return;
      }
      if (opts.url.includes('/api/globe/tournaments')) {
        opts.success({ statusCode: 200, data: { geojson: {}, clusters: [], events: [], organizers: [] } });
        return;
      }
      opts.success({ statusCode: 404, data: { error: 'NOT_FOUND', message: 'Unknown mock route' } });
    }
  };

  const loadMp = createMpSandboxModuleLoader(mockWx);
  const { GLOBAL_TOURNAMENTS_200, REGIONAL_HUBS } = loadMp(
    path.join(SUBPKG_ROOT, 'data', 'tournaments-200.js')
  );
  const crs = loadMp(path.join(SUBPKG_ROOT, 'utils', 'crs.js'));
  const cluster = loadMp(path.join(SUBPKG_ROOT, 'utils', 'cluster.js'));
  const syncResume = loadMp(path.join(SUBPKG_ROOT, 'utils', 'sync-resume.js'));
  const apiClient = loadMp(path.join(SPIKE_ROOT, 'utils', 'api-client.js'));

  if (GLOBAL_TOURNAMENTS_200.length !== 200) {
    failures.push(`Expected 200 global tournament pins, got ${GLOBAL_TOURNAMENTS_200.length}`);
  }

  const tCluster0 = performance.now();
  const planetClusters = cluster.clusterTournamentPins(GLOBAL_TOURNAMENTS_200, 2.0);
  const regionalClusters = cluster.clusterTournamentPins(GLOBAL_TOURNAMENTS_200, 5.5);
  const cityClusters = cluster.clusterTournamentPins(GLOBAL_TOURNAMENTS_200, 11.0);
  const clusterTimeMs = Number((performance.now() - tCluster0).toFixed(3));

  const sumPins = (arr) => arr.reduce((acc, c) => acc + c.count, 0);
  if (
    sumPins(planetClusters) !== 200 ||
    sumPins(regionalClusters) !== 200 ||
    sumPins(cityClusters) !== 200
  ) {
    failures.push('Spatial clustering did not conserve all 200 tournament pins');
  }

  // Verify CRS accuracy on benchmark cities & all 200 tournament pins
  const benchmarkCities = [
    { name: 'Shenzhen', lng: 114.0579, lat: 22.5431, expectMainland: true },
    { name: 'Guangzhou', lng: 113.3249, lat: 23.1353, expectMainland: true },
    { name: 'Shanghai', lng: 121.4737, lat: 31.2304, expectMainland: true },
    { name: 'Beijing', lng: 116.4074, lat: 39.9042, expectMainland: true },
    { name: 'Chengdu', lng: 104.0668, lat: 30.5728, expectMainland: true },
    { name: 'Hong Kong', lng: 114.1694, lat: 22.3193, expectMainland: false },
    { name: 'Taipei', lng: 121.5654, lat: 25.0330, expectMainland: false },
    { name: 'Tokyo', lng: 139.7731, lat: 35.6984, expectMainland: false },
    { name: 'Bangkok', lng: 100.5347, lat: 13.7466, expectMainland: false },
    { name: 'Singapore', lng: 103.8559, lat: 1.3009, expectMainland: false },
    { name: 'Los Angeles', lng: -118.2437, lat: 34.0522, expectMainland: false },
    { name: 'London', lng: -0.1276, lat: 51.5074, expectMainland: false }
  ];

  const crsTelemetry = [];
  let maxRoundtripErrorMeters = 0;

  for (const c of benchmarkCities) {
    const fwd = crs.wgs84ToGcj02(c.lng, c.lat);
    const inv = crs.gcj02ToWgs84(fwd.lng, fwd.lat);
    const roundtripErrM = crs.haversineDistanceMeters({ lng: c.lng, lat: c.lat }, inv);
    maxRoundtripErrorMeters = Math.max(maxRoundtripErrorMeters, roundtripErrM);

    if (fwd.insideMainlandChina !== c.expectMainland) {
      failures.push(`CRS Mainland boundary mismatch for ${c.name}`);
    }
    if (c.expectMainland && (fwd.shiftMeters < 200 || fwd.shiftMeters > 800)) {
      failures.push(`Unexpected Mainland GCJ-02 shift for ${c.name}: ${fwd.shiftMeters.toFixed(2)}m`);
    }
    if (!c.expectMainland && fwd.shiftMeters !== 0) {
      failures.push(`Non-Mainland city ${c.name} must have 0m shift, got ${fwd.shiftMeters}m`);
    }
    if (roundtripErrM >= 1.0) {
      failures.push(`Roundtrip error for ${c.name} exceeded 1m: ${roundtripErrM}m`);
    }

    crsTelemetry.push({
      city: c.name,
      datum: fwd.datum,
      insideMainland: fwd.insideMainlandChina,
      shiftMeters: Number(fwd.shiftMeters.toFixed(2)),
      roundtripErrMeters: Number(roundtripErrM.toFixed(6))
    });
  }

  // Verify ALL 200 pins adhere strictly to Mainland vs Non-Mainland boundary rules
  let mainlandPinCount = 0;
  let nonMainlandPinCount = 0;
  for (const pin of GLOBAL_TOURNAMENTS_200) {
    const fwd = crs.wgs84ToGcj02(pin.lng, pin.lat);
    const inv = crs.gcj02ToWgs84(fwd.lng, fwd.lat);
    const errM = crs.haversineDistanceMeters(pin, inv);
    maxRoundtripErrorMeters = Math.max(maxRoundtripErrorMeters, errM);

    const expectMainland = pin.isoCountry === 'CN';
    if (fwd.insideMainlandChina !== expectMainland) {
      failures.push(`Pin ${pin.id} (${pin.city}/${pin.isoCountry}) CRS zone mismatch`);
    }
    if (expectMainland) {
      mainlandPinCount += 1;
    } else {
      nonMainlandPinCount += 1;
      if (fwd.shiftMeters !== 0) {
        failures.push(`Non-Mainland pin ${pin.id} (${pin.city}) was unexpectedly shifted`);
      }
    }
    if (errM >= 1.0) {
      failures.push(`Pin ${pin.id} roundtrip error >= 1m (${errM}m)`);
    }
  }

  // Verify `wx.onAppShow` dryRun resume hook in sandbox
  const syncStates = [];
  const resumeCtrl = syncResume.createSyncResumeController({
    dryRun: true,
    onStateUpdate: (st) => syncStates.push(st)
  });
  resumeCtrl.start();
  if (typeof hideCb !== 'function' || typeof showCb !== 'function') {
    failures.push('sync-resume failed to bind wx.onAppHide / wx.onAppShow');
  } else {
    hideCb();
    showCb();
    if (resumeCtrl.getCursor() < 1) {
      failures.push('sync-resume did not advance event_seq cursor on wx.onAppShow');
    }
  }
  resumeCtrl.stop();

  // Verify `api-client.js` & live `sync-resume.js` alignment (Bearer + X-Client-Surface + /api/* paths)
  if (apiClient.getApiBaseUrl() !== 'https://beyblade.xtradereverse.com') {
    failures.push(`Expected default apiBaseUrl https://beyblade.xtradereverse.com, got ${apiClient.getApiBaseUrl()}`);
  }
  apiClient.setApiBaseUrl('http://127.0.0.1:4000');
  if (apiClient.getApiBaseUrl() !== 'http://127.0.0.1:4000') {
    failures.push('api-client setApiBaseUrl override failed');
  }
  apiClient.setApiBaseUrl('');
  if (apiClient.getApiBaseUrl() !== 'https://beyblade.xtradereverse.com') {
    failures.push('api-client setApiBaseUrl reset failed');
  }

  await apiClient.getHealth();
  const demoRes = await apiClient.demoLogin('organizer');
  if (!demoRes || demoRes.sessionToken !== 'mock-demo-token-xyz') {
    failures.push('api-client demoLogin failed to obtain and persist sessionToken');
  }
  const loginResult = await apiClient.wxLoginWithServer();
  if (!loginResult || loginResult.sessionToken !== 'mock-bearer-token-abc') {
    failures.push('api-client wxLoginWithServer failed to obtain and persist sessionToken');
  }
  await apiClient.getEventSquare();
  await apiClient.getMyTournaments();
  const createdT = await apiClient.createTournament({ name: 'MP Smoke Cup', city: 'Hong Kong', playerCount: 16 });
  if (!createdT || createdT.id !== 'hk-new-open') {
    failures.push('api-client createTournament failed');
  }
  const fetchedT = await apiClient.getTournament('hk-mk-gp-35');
  if (!fetchedT || !fetchedT.tournament || fetchedT.tournament.id !== 'hk-mk-gp-35') {
    failures.push('api-client getTournament failed');
  }
  await apiClient.submitMatchScore('hk-mk-gp-35', 'sw-m1', {
    phase: 'SWISS',
    winnerId: 'p1',
    winnerSide: 'P1',
    p1Score: 4,
    p2Score: 2,
    finishType: 'XTREME'
  });
  await apiClient.submitMatchScore('hk-mk-gp-35', 'US1', {
    phase: 'TOPCUT',
    winnerId: 'p1',
    winnerSide: 'P1',
    p1Score: 7,
    p2Score: 4,
    finishType: 'BURST',
    expectedVersion: 0
  });
  await apiClient.advanceRound('hk-mk-gp-35');
  await apiClient.launchTopCut('hk-mk-gp-35', { lockDecksImmediately: true });
  await apiClient.bulkAddPlayers('hk-mk-gp-35', 'Alice\nBob', { autoCheckIn: true });
  await apiClient.checkInPlayer('hk-mk-gp-35', 'p1');
  await apiClient.getJoinPreview('mk35-x9a2');
  const regRes = await apiClient.registerJoin('mk35-x9a2', { displayName: 'Test Blader', reserveSeatWithoutDeck: true });
  if (!regRes || regRes.checkInTicketCode !== 'TKT-8899') {
    failures.push('api-client registerJoin did not return expected ticket code');
  }
  await apiClient.getLiveGlobePins({ zoom: 3 });

  const scannedCode = apiClient.extractJoinCodeFromScan('https://beyblade.xtradereverse.com/join/mk35-x9a2?ref=benj');
  if (scannedCode !== 'MK35-X9A2') {
    failures.push(`extractJoinCodeFromScan expected MK35-X9A2, got ${scannedCode}`);
  }

  // Verify live sync-resume request path & Authorization Bearer header
  const liveSyncCtrl = syncResume.createSyncResumeController({
    apiBaseUrl: 'http://127.0.0.1:4000/',
    tournamentId: 'hk-mk-gp-35',
    dryRun: false
  });
  liveSyncCtrl.triggerManualCatchUp();
  const syncReq = capturedRequests.find((r) => r.url.includes('/api/tournaments/hk-mk-gp-35/events?after_seq='));
  if (!syncReq) {
    failures.push('sync-resume live request did not target /api/tournaments/:id/events?after_seq=N');
  } else {
    if (syncReq.header['X-Client-Surface'] !== 'WECHAT_MINIPROGRAM') {
      failures.push('sync-resume missing X-Client-Surface: WECHAT_MINIPROGRAM header');
    }
    if (syncReq.header.Authorization !== 'Bearer mock-bearer-token-abc') {
      failures.push('sync-resume missing Authorization: Bearer header');
    }
  }
  if (liveSyncCtrl.getCursor() !== 42) {
    failures.push(`sync-resume live catch-up expected cursor 42, got ${liveSyncCtrl.getCursor()}`);
  }

  const myTournamentsReq = capturedRequests.find((r) => r.url.endsWith('/api/me/tournaments'));
  if (
    !myTournamentsReq ||
    myTournamentsReq.header.Authorization !== 'Bearer mock-bearer-token-abc' ||
    myTournamentsReq.header['X-Client-Surface'] !== 'WECHAT_MINIPROGRAM'
  ) {
    failures.push('api-client getMyTournaments missing Bearer auth or WECHAT_MINIPROGRAM surface header');
  }

  const report = {
    experiment: 'EXPERIMENT_1_WECHAT_MP_3D_GLOBE_SUBPACKAGE_SPIKE',
    verdict: failures.length === 0 ? 'PASS' : 'FAIL',
    pagesVerified: expectedPages,
    subpackage: {
      root: 'subpackages/globe',
      independent: Boolean(globeSubpkg && globeSubpkg.independent),
      fileCount: subpkgFiles.length,
      unzippedBytes,
      unzippedKB: Number((unzippedBytes / 1024).toFixed(2)),
      zippedBytes,
      zippedKB: Number((zippedBytes / 1024).toFixed(2)),
      zippedMB: Number((zippedBytes / (1024 * 1024)).toFixed(4)),
      passPredicateMaxBytes: PASS_PREDICATE_MAX_BYTES,
      wechatHardCapBytes: WECHAT_HARD_CAP_BYTES,
      headroomUnder2MbCapPct: Number((((WECHAT_HARD_CAP_BYTES - zippedBytes) / WECHAT_HARD_CAP_BYTES) * 100).toFixed(2)),
      zipArtifact: path.relative(SPIKE_ROOT, SUBPKG_ZIP_PATH).replace(/\\/g, '/'),
      files: fileBreakdown
    },
    staticAudit: {
      scannedJsFiles: audit.scannedFiles,
      bannedGlobalViolations: audit.violations.length,
      violations: audit.violations
    },
    apiAlignment: {
      defaultDevBaseUrl: apiClient.DEFAULT_DEV_API_BASE_URL,
      releaseBaseUrl: apiClient.RELEASE_API_BASE_URL,
      clientSurface: apiClient.CLIENT_SURFACE,
      verifiedEndpoints: capturedRequests.map((r) => `${r.method} ${r.url}`),
      liveSyncCursorAdvancedTo: liveSyncCtrl.getCursor()
    },
    globeRuntime: {
      totalPins: GLOBAL_TOURNAMENTS_200.length,
      regionalHubs: REGIONAL_HUBS.length,
      mainlandCnPins: mainlandPinCount,
      nonMainlandGlobalPins: nonMainlandPinCount,
      planetZoomClusters: planetClusters.length,
      regionalZoomClusters: regionalClusters.length,
      cityZoomClusters: cityClusters.length,
      threeTierClusterTimeMs: clusterTimeMs,
      onAppShowCursorResumedTo: resumeCtrl.getCursor()
    },
    crsAccuracy: {
      maxRoundtripErrorMeters: Number(maxRoundtripErrorMeters.toFixed(6)),
      roundtripPassThresholdMeters: 1.0,
      benchmarkCities: crsTelemetry
    },
    failures
  };

  console.log(JSON.stringify(report, null, 2));
  process.exit(failures.length === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
