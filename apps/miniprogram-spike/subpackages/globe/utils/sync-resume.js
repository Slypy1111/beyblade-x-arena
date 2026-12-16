/**
 * Independent subpackage sync-resume controller for WeChat Mini Program.
 * Subscribes to `wx.onAppShow` / `wx.onAppHide`, detects the 5-second background cutoff,
 * and triggers monotonic `event_seq` cursor catch-up:
 * `GET /api/tournaments/:tournamentId/events?after_seq=N`.
 *
 * NOTE: Strictly self-contained inside `subpackages/globe` (independent subpackage).
 * Zero external `require()` calls and zero DOM/Node globals.
 */

const WECHAT_BG_CUTOFF_MS = 5000;
const CURSOR_KEY = 'bxa_globe_event_seq_cursor';
const API_BASE_URL_KEY = 'bxa_mp_api_base_url';
const SESSION_TOKEN_KEY = 'bxa_mp_session_token';
const DEFAULT_DEV_API_BASE_URL = 'https://beyblade.xtradereverse.com';
const RELEASE_API_BASE_URL = 'https://beyblade.xtradereverse.com';
const CLIENT_SURFACE = 'WECHAT_MINIPROGRAM';

function normalizeBaseUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  return rawUrl.trim().replace(/\/+$/, '');
}

function resolveDefaultBaseUrl() {
  try {
    if (typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function') {
      const saved = normalizeBaseUrl(wx.getStorageSync(API_BASE_URL_KEY));
      if (saved) return saved;
    }
  } catch (_err) {
    // Ignore storage read errors in independent cold launch
  }

  try {
    if (typeof wx !== 'undefined' && typeof wx.getAccountInfoSync === 'function') {
      const info = wx.getAccountInfoSync();
      if (info && info.miniProgram && info.miniProgram.envVersion === 'release') {
        return RELEASE_API_BASE_URL;
      }
    }
  } catch (_err) {
    // Fallback to local DevTools API base URL
  }

  return DEFAULT_DEV_API_BASE_URL;
}

function readSavedToken() {
  try {
    if (typeof wx !== 'undefined' && typeof wx.getStorageSync === 'function') {
      const token = wx.getStorageSync(SESSION_TOKEN_KEY);
      if (typeof token === 'string' && token.trim().length > 0) {
        return token.trim();
      }
    }
  } catch (_err) {
    // Ignore storage read errors
  }
  return '';
}

function readSavedCursor() {
  try {
    const val = wx.getStorageSync(CURSOR_KEY);
    return typeof val === 'number' && val >= 0 ? val : 0;
  } catch (_err) {
    return 0;
  }
}

function saveCursor(seq) {
  try {
    wx.setStorageSync(CURSOR_KEY, seq);
  } catch (_err) {
    // Ignore storage quota warning in spike mode
  }
}

function createSyncResumeController(options) {
  const opts = options || {};
  const apiBaseUrl = normalizeBaseUrl(opts.apiBaseUrl) || resolveDefaultBaseUrl();
  const tournamentId = opts.tournamentId || 'T-2026-GLOBAL-FEED';
  const onStateUpdate = opts.onStateUpdate || function () {};
  const dryRun = opts.dryRun !== false;

  let lastEventSeq = readSavedCursor();
  let hiddenAtMs = 0;

  function resolveAuthToken() {
    if (typeof opts.getAuthToken === 'function') {
      const dynamicToken = opts.getAuthToken();
      if (typeof dynamicToken === 'string' && dynamicToken.trim().length > 0) {
        return dynamicToken.trim();
      }
    }
    if (typeof opts.authToken === 'string' && opts.authToken.trim().length > 0) {
      return opts.authToken.trim();
    }
    return readSavedToken();
  }

  function buildCatchUpRequest(seq) {
    const url =
      apiBaseUrl +
      '/api/tournaments/' +
      encodeURIComponent(tournamentId) +
      '/events?after_seq=' +
      String(seq);

    const header = {
      'X-Client-Surface': CLIENT_SURFACE
    };
    const token = resolveAuthToken();
    if (token) {
      header.Authorization = 'Bearer ' + token;
    }

    return { url, header };
  }

  function performCursorCatchUp(reason, bgDurationMs) {
    const cutoffTriggered = bgDurationMs >= WECHAT_BG_CUTOFF_MS;
    if (dryRun) {
      // Offline-safe simulated catch-up for DevTools spike without live backend
      lastEventSeq += cutoffTriggered ? 3 : 1;
      saveCursor(lastEventSeq);
      onStateUpdate({
        lastEventSeq,
        reason,
        bgDurationMs,
        cutoffTriggered,
        statusText: cutoffTriggered
          ? '5s cutoff caught -> resumed after_seq=' + (lastEventSeq - 3)
          : 'Synced cursor #' + lastEventSeq
      });
      return;
    }

    const reqCfg = buildCatchUpRequest(lastEventSeq);
    wx.request({
      url: reqCfg.url,
      method: 'GET',
      header: reqCfg.header,
      timeout: 4500,
      success: function (res) {
        if (res && res.statusCode === 200 && res.data && typeof res.data.latestSeq === 'number') {
          if (res.data.latestSeq > lastEventSeq) {
            lastEventSeq = res.data.latestSeq;
            saveCursor(lastEventSeq);
          }
          onStateUpdate({
            lastEventSeq,
            reason,
            bgDurationMs,
            cutoffTriggered,
            events: Array.isArray(res.data.events) ? res.data.events : [],
            statusText: 'Synced cursor #' + lastEventSeq
          });
          return;
        }
        onStateUpdate({
          lastEventSeq,
          reason,
          bgDurationMs,
          cutoffTriggered,
          statusText: 'Sync HTTP ' + (res && res.statusCode ? res.statusCode : 'ERR')
        });
      },
      fail: function (err) {
        const msg = err && err.errMsg ? err.errMsg : 'request:fail';
        onStateUpdate({
          lastEventSeq,
          reason,
          bgDurationMs,
          cutoffTriggered,
          statusText: msg.indexOf('interrupted') !== -1
            ? 'WeChat interrupted — retry armed on foreground'
            : 'Offline — local pins cached'
        });
      }
    });
  }

  function handleHide() {
    hiddenAtMs = Date.now();
  }

  function handleShow() {
    const bgMs = hiddenAtMs > 0 ? Date.now() - hiddenAtMs : 0;
    hiddenAtMs = 0;
    performCursorCatchUp('wx.onAppShow', bgMs);
  }

  function start() {
    if (typeof wx !== 'undefined' && typeof wx.onAppHide === 'function') {
      wx.onAppHide(handleHide);
    }
    if (typeof wx !== 'undefined' && typeof wx.onAppShow === 'function') {
      wx.onAppShow(handleShow);
    }
    onStateUpdate({
      lastEventSeq,
      reason: 'init',
      bgDurationMs: 0,
      cutoffTriggered: false,
      statusText: 'Cursor #' + lastEventSeq + ' live'
    });
  }

  function stop() {
    if (typeof wx !== 'undefined' && typeof wx.offAppHide === 'function') {
      wx.offAppHide(handleHide);
    }
    if (typeof wx !== 'undefined' && typeof wx.offAppShow === 'function') {
      wx.offAppShow(handleShow);
    }
  }

  return {
    start,
    stop,
    buildCatchUpRequest,
    triggerManualCatchUp: function () {
      performCursorCatchUp('manual', 0);
    },
    getCursor: function () {
      return lastEventSeq;
    }
  };
}

module.exports = {
  WECHAT_BG_CUTOFF_MS,
  CLIENT_SURFACE,
  createSyncResumeController
};
