/**
 * Beyblade X Arena — WeChat Mini Program Production API Client.
 *
 * Pure WeChat runtime APIs only (`wx.request`, `wx.login`, `wx.getStorageSync`,
 * `wx.setStorageSync`, `wx.removeStorageSync`). Zero DOM or Node globals.
 *
 * Defaults to `https://beyblade.xtradereverse.com` across all environments,
 * while supporting runtime override via `setApiBaseUrl('http://127.0.0.1:4000')`.
 */

const DEFAULT_API_BASE_URL = 'https://beyblade.xtradereverse.com';
const LOCAL_DEV_API_BASE_URL = 'http://127.0.0.1:4000';
const DEFAULT_DEV_API_BASE_URL = DEFAULT_API_BASE_URL;
const RELEASE_API_BASE_URL = DEFAULT_API_BASE_URL;
const CLIENT_SURFACE = 'WECHAT_MINIPROGRAM';

const STORAGE_KEYS = {
  API_BASE_URL: 'bxa_mp_api_base_url',
  SESSION_TOKEN: 'bxa_mp_session_token',
  SESSION_USER: 'bxa_mp_session_user'
};

const FINISH_POINTS_MAP = {
  SPIN: 1,
  OVER: 2,
  BURST: 2,
  XTREME: 3
};

const DEMO_ROLE_HANDLE_MAP = {
  organizer: 'benj_hk',
  host: 'benj_hk',
  to: 'benj_hk',
  head_judge: 'benj_hk',
  referee: 'ref_ken_hk',
  judge: 'ref_ken_hk',
  player: 'qa_player',
  participant: 'qa_player',
  nam: 'nam_mk'
};

let commandCounter = 0;

function normalizeBaseUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  return rawUrl.trim().replace(/\/+$/, '');
}

function detectDefaultApiBaseUrl() {
  return DEFAULT_API_BASE_URL;
}

const API_BASE_URL = detectDefaultApiBaseUrl();

function getApiBaseUrl() {
  try {
    const saved = normalizeBaseUrl(wx.getStorageSync(STORAGE_KEYS.API_BASE_URL));
    if (saved) return saved;
  } catch (_err) {
    // Ignore storage read errors
  }
  return detectDefaultApiBaseUrl();
}

function setApiBaseUrl(nextUrl) {
  const clean = normalizeBaseUrl(nextUrl);
  try {
    if (!clean) {
      if (typeof wx.removeStorageSync === 'function') {
        wx.removeStorageSync(STORAGE_KEYS.API_BASE_URL);
      } else {
        wx.setStorageSync(STORAGE_KEYS.API_BASE_URL, '');
      }
      return detectDefaultApiBaseUrl();
    }
    wx.setStorageSync(STORAGE_KEYS.API_BASE_URL, clean);
  } catch (_err) {
    // Ignore storage write errors
  }
  return clean || detectDefaultApiBaseUrl();
}

function getSessionToken() {
  try {
    const token = wx.getStorageSync(STORAGE_KEYS.SESSION_TOKEN);
    return typeof token === 'string' && token.trim().length > 0 ? token.trim() : '';
  } catch (_err) {
    return '';
  }
}

function setSessionToken(token) {
  try {
    if (typeof token === 'string' && token.trim().length > 0) {
      wx.setStorageSync(STORAGE_KEYS.SESSION_TOKEN, token.trim());
    } else if (typeof wx.removeStorageSync === 'function') {
      wx.removeStorageSync(STORAGE_KEYS.SESSION_TOKEN);
    } else {
      wx.setStorageSync(STORAGE_KEYS.SESSION_TOKEN, '');
    }
  } catch (_err) {
    // Ignore storage write errors
  }
}

function getSessionUser() {
  try {
    const user = wx.getStorageSync(STORAGE_KEYS.SESSION_USER);
    return user && typeof user === 'object' ? user : null;
  } catch (_err) {
    return null;
  }
}

function setSessionUser(user) {
  try {
    if (user && typeof user === 'object') {
      wx.setStorageSync(STORAGE_KEYS.SESSION_USER, user);
    } else if (typeof wx.removeStorageSync === 'function') {
      wx.removeStorageSync(STORAGE_KEYS.SESSION_USER);
    } else {
      wx.setStorageSync(STORAGE_KEYS.SESSION_USER, null);
    }
  } catch (_err) {
    // Ignore storage write errors
  }
}

function clearSession() {
  setSessionToken('');
  setSessionUser(null);
}

function buildQueryString(params) {
  if (!params || typeof params !== 'object') return '';
  const keys = Object.keys(params);
  const parts = [];
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const val = params[key];
    if (val !== undefined && val !== null && val !== '') {
      parts.push(encodeURIComponent(key) + '=' + encodeURIComponent(String(val)));
    }
  }
  return parts.length > 0 ? '?' + parts.join('&') : '';
}

function nextCommandId(prefix) {
  commandCounter += 1;
  const rand = Math.floor(Math.random() * 1000000).toString(36);
  return (prefix || 'mp-cmd') + '-' + String(Date.now()) + '-' + String(commandCounter) + '-' + rand;
}

function requestApi(options) {
  const opts = options || {};
  const method = (opts.method || 'GET').toUpperCase();
  const baseUrl = normalizeBaseUrl(opts.apiBaseUrl) || getApiBaseUrl();
  const pathStr = opts.path || '/';
  const queryStr = buildQueryString(opts.query);
  const fullUrl = baseUrl + pathStr + queryStr;

  const header = {
    'Content-Type': 'application/json',
    'X-Client-Surface': CLIENT_SURFACE
  };

  if (opts.header && typeof opts.header === 'object') {
    const extraKeys = Object.keys(opts.header);
    for (let i = 0; i < extraKeys.length; i++) {
      header[extraKeys[i]] = opts.header[extraKeys[i]];
    }
  }

  const token = typeof opts.authToken === 'string' ? opts.authToken.trim() : getSessionToken();
  if (token) {
    header.Authorization = 'Bearer ' + token;
  }

  return new Promise(function (resolve, reject) {
    wx.request({
      url: fullUrl,
      method: method,
      data: opts.data,
      header: header,
      timeout: opts.timeout || 10000,
      success: function (res) {
        const statusCode = res && typeof res.statusCode === 'number' ? res.statusCode : 0;
        const body = res ? res.data : null;

        if (statusCode >= 200 && statusCode < 300) {
          resolve(body);
          return;
        }

        if (statusCode === 401 && opts.clearOnUnauthorized !== false) {
          clearSession();
        }

        const errMsg =
          body && typeof body === 'object' && typeof body.message === 'string'
            ? body.message
            : 'Request failed with HTTP ' + String(statusCode);
        const apiError = new Error(errMsg);
        apiError.statusCode = statusCode;
        apiError.code =
          body && typeof body === 'object' && typeof body.error === 'string'
            ? body.error
            : 'HTTP_' + String(statusCode);
        apiError.details =
          body && typeof body === 'object' && body.details && typeof body.details === 'object'
            ? body.details
            : null;
        apiError.payload = body;
        reject(apiError);
      },
      fail: function (err) {
        const errMsg = err && err.errMsg ? err.errMsg : 'Network request failed';
        const netError = new Error(errMsg);
        netError.statusCode = 0;
        netError.code = 'NETWORK_ERROR';
        reject(netError);
      }
    });
  });
}

function getHealth(options) {
  const opts = options || {};
  return requestApi({
    method: 'GET',
    path: '/api/health',
    apiBaseUrl: opts.apiBaseUrl,
    timeout: opts.timeout || 6000,
    clearOnUnauthorized: false
  });
}

function wxLoginWithServer(options) {
  const opts = options || {};
  return new Promise(function (resolve, reject) {
    wx.login({
      timeout: 8000,
      success: function (loginRes) {
        if (!loginRes || !loginRes.code) {
          const missingErr = new Error('wx.login returned empty code');
          missingErr.code = 'WX_LOGIN_EMPTY_CODE';
          reject(missingErr);
          return;
        }

        const payload = { code: loginRes.code };
        if (typeof opts.displayName === 'string' && opts.displayName.trim().length > 0) {
          payload.displayName = opts.displayName.trim();
        }

        requestApi({
          method: 'POST',
          path: '/api/auth/wechat/code2session',
          data: payload,
          apiBaseUrl: opts.apiBaseUrl,
          clearOnUnauthorized: false
        })
          .then(function (data) {
            if (data && typeof data.sessionToken === 'string' && data.sessionToken.length > 0) {
              setSessionToken(data.sessionToken);
            }
            if (data && data.user) {
              setSessionUser(data.user);
            }
            resolve(data);
          })
          .catch(reject);
      },
      fail: function (err) {
        const msg = err && err.errMsg ? err.errMsg : 'wx.login failed';
        const loginErr = new Error(msg);
        loginErr.code = 'WX_LOGIN_FAILED';
        reject(loginErr);
      }
    });
  });
}

function resolveDemoHandle(role) {
  if (typeof role !== 'string' || !role.trim()) {
    return DEMO_ROLE_HANDLE_MAP.organizer;
  }
  const normalized = role.trim().toLowerCase().replace(/^@+/, '');
  return DEMO_ROLE_HANDLE_MAP[normalized] || normalized;
}

function demoLogin(role, options) {
  const opts = options || {};
  const handle = resolveDemoHandle(role);
  return requestApi({
    method: 'POST',
    path: '/api/auth/demo-login',
    data: { handle: handle },
    apiBaseUrl: opts.apiBaseUrl,
    clearOnUnauthorized: false
  }).then(function (data) {
    if (data && typeof data.sessionToken === 'string' && data.sessionToken.length > 0) {
      setSessionToken(data.sessionToken);
    }
    if (data && data.user) {
      setSessionUser(data.user);
    }
    return data;
  });
}

function ensureAuthenticated(options) {
  const opts = options || {};
  const existingToken = getSessionToken();
  if (existingToken) {
    return Promise.resolve({
      ok: true,
      sessionToken: existingToken,
      user: getSessionUser(),
      source: 'cached'
    });
  }

  return wxLoginWithServer(opts).catch(function (wxErr) {
    const code = wxErr && wxErr.code ? wxErr.code : '';
    const allowFallback = opts.fallbackToDemo !== false;
    const canFallback =
      code === 'WECHAT_CONFIG_MISSING' ||
      code === 'WX_LOGIN_FAILED' ||
      code === 'WX_LOGIN_EMPTY_CODE' ||
      (wxErr && wxErr.statusCode === 503);

    if (!allowFallback || !canFallback) {
      return Promise.reject(wxErr);
    }
    return demoLogin(opts.fallbackRole || 'organizer', opts);
  });
}

function getEventSquare(options) {
  const opts = options || {};
  return requestApi({
    method: 'GET',
    path: '/api/events/square',
    apiBaseUrl: opts.apiBaseUrl
  });
}

function getMyTournaments(options) {
  const opts = options || {};
  return requestApi({
    method: 'GET',
    path: '/api/me/tournaments',
    apiBaseUrl: opts.apiBaseUrl
  });
}

function getTournament(id, params, options) {
  const opts = options || {};
  const cleanId = typeof id === 'string' ? id.trim() : '';
  if (!cleanId) {
    return Promise.reject(new Error('缺少賽事 ID'));
  }
  const query = params && typeof params === 'object' ? params : undefined;
  return requestApi({
    method: 'GET',
    path: '/api/tournaments/' + encodeURIComponent(cleanId),
    query: query,
    apiBaseUrl: opts.apiBaseUrl
  });
}

function createTournament(payload, options) {
  const opts = options || {};
  return requestApi({
    method: 'POST',
    path: '/api/tournaments',
    data: payload || {},
    apiBaseUrl: opts.apiBaseUrl
  });
}

function startTournament(tournamentId, payload, options) {
  const opts = options || {};
  const cleanId = typeof tournamentId === 'string' ? tournamentId.trim() : '';
  if (!cleanId) {
    return Promise.reject(new Error('缺少賽事 ID'));
  }
  return requestApi({
    method: 'POST',
    path: '/api/tournaments/' + encodeURIComponent(cleanId) + '/start-swiss',
    data: payload || { requireCheckedIn: false, autoFillMissingDecksForDemo: true },
    apiBaseUrl: opts.apiBaseUrl
  });
}

function decomposePointsToFinishes(score) {
  const finishes = [];
  let rem = Math.max(0, Number(score) || 0);
  while (rem >= 3) {
    finishes.push('XTREME');
    rem -= 3;
  }
  while (rem >= 2) {
    finishes.push(finishes.length % 2 === 0 ? 'OVER' : 'BURST');
    rem -= 2;
  }
  while (rem >= 1) {
    finishes.push('SPIN');
    rem -= 1;
  }
  return finishes;
}

function buildBoutsForScore(p1Score, p2Score, winnerSide, preferredFinish) {
  const normalizedFinish =
    typeof preferredFinish === 'string' && FINISH_POINTS_MAP[preferredFinish.toUpperCase()]
      ? preferredFinish.toUpperCase()
      : '';
  const winnerTotal = winnerSide === 'P1' ? p1Score : p2Score;
  const loserTotal = winnerSide === 'P1' ? p2Score : p1Score;
  const loserSide = winnerSide === 'P1' ? 'P2' : 'P1';

  let winnerFinishes = [];
  let finalBoutFinish = null;
  if (normalizedFinish && winnerTotal >= FINISH_POINTS_MAP[normalizedFinish]) {
    finalBoutFinish = normalizedFinish;
    winnerFinishes = decomposePointsToFinishes(winnerTotal - FINISH_POINTS_MAP[normalizedFinish]);
  } else {
    winnerFinishes = decomposePointsToFinishes(winnerTotal);
    if (winnerFinishes.length > 0) {
      finalBoutFinish = winnerFinishes.pop();
    }
  }

  const loserFinishes = decomposePointsToFinishes(loserTotal);
  const bouts = [];
  let wIdx = 0;
  let lIdx = 0;
  let boutNo = 0;

  while (wIdx < winnerFinishes.length || lIdx < loserFinishes.length) {
    if (wIdx < winnerFinishes.length) {
      const slot = (boutNo % 3) + 1;
      bouts.push({
        winnerSide: winnerSide,
        finishType: winnerFinishes[wIdx],
        p1Slot: slot,
        p2Slot: slot
      });
      wIdx += 1;
      boutNo += 1;
    }
    if (lIdx < loserFinishes.length) {
      const slot = (boutNo % 3) + 1;
      bouts.push({
        winnerSide: loserSide,
        finishType: loserFinishes[lIdx],
        p1Slot: slot,
        p2Slot: slot
      });
      lIdx += 1;
      boutNo += 1;
    }
  }

  if (finalBoutFinish) {
    const finalSlot = (boutNo % 3) + 1;
    bouts.push({
      winnerSide: winnerSide,
      finishType: finalBoutFinish,
      p1Slot: finalSlot,
      p2Slot: finalSlot
    });
  }

  return bouts;
}

function submitTopCutCommandSequence(tournamentId, matchId, payload, options) {
  const opts = options || {};
  const p1Score = Number(payload.p1Score);
  const p2Score = Number(payload.p2Score);
  const winnerSide =
    payload.winnerSide === 'P1' || payload.winnerSide === 'P2'
      ? payload.winnerSide
      : p1Score > p2Score
        ? 'P1'
        : 'P2';
  const sessionUser = getSessionUser();
  const actorId = payload.actorId || (sessionUser && sessionUser.bladerId) || 'judge-head';
  const actorRole = payload.actorRole || 'HEAD_JUDGE';
  const finishTag = payload.finishType ? ' (' + String(payload.finishType).toUpperCase() + ')' : '';
  const reason = payload.reason || 'Mini Program score entry' + finishTag;
  const baseVersion =
    typeof payload.expectedVersion === 'number' && payload.expectedVersion >= 0
      ? payload.expectedVersion
      : 0;

  function sendCommand(expectedVersion, cmdPayload) {
    return requestApi({
      method: 'POST',
      path: '/api/tournaments/' + encodeURIComponent(tournamentId) + '/commands',
      data: {
        commandId: nextCommandId('mp-tc'),
        tournamentId: tournamentId,
        matchId: matchId,
        expectedVersion: expectedVersion,
        actorId: actorId,
        actorRole: actorRole,
        payload: cmdPayload,
        clientTs: Date.now()
      },
      apiBaseUrl: opts.apiBaseUrl
    });
  }

  function runOverride(ver, retried) {
    return sendCommand(ver, {
      type: 'JUDGE_OVERRIDE',
      overrideScoreP1: p1Score,
      overrideScoreP2: p2Score,
      winnerSide: winnerSide,
      reason: reason
    }).then(function (ack1) {
      if (ack1 && ack1.outcome === 'CONFLICT' && !retried && typeof ack1.actualVersion === 'number') {
        return runOverride(ack1.actualVersion, true);
      }
      if (ack1 && (ack1.outcome === 'CONFLICT' || ack1.outcome === 'REJECTED')) {
        const err = new Error('淘汰賽分數提交版本衝突，請重新整理後再試');
        err.code = ack1.outcome;
        err.payload = ack1;
        return Promise.reject(err);
      }
      const nextVer =
        ack1 && typeof ack1.matchVersion === 'number' ? ack1.matchVersion : ver + 1;
      return sendCommand(nextVer, {
        type: 'CONFIRM_MATCH',
        winnerSide: winnerSide,
        finalScoreP1: p1Score,
        finalScoreP2: p2Score
      });
    });
  }

  return runOverride(baseVersion, false);
}

function submitMatchScore(tournamentId, matchId, payload, options) {
  const opts = options || {};
  const cleanTournamentId = typeof tournamentId === 'string' ? tournamentId.trim() : '';
  const cleanMatchId = typeof matchId === 'string' ? matchId.trim() : '';
  if (!cleanTournamentId || !cleanMatchId) {
    return Promise.reject(new Error('缺少賽事或場次 ID'));
  }

  const body = payload || {};
  const phase = typeof body.phase === 'string' ? body.phase.trim().toUpperCase() : 'SWISS';

  if (phase === 'TOPCUT') {
    return submitTopCutCommandSequence(cleanTournamentId, cleanMatchId, body, opts);
  }

  if (phase === 'ROUND_ROBIN') {
    const rrBody = {
      matchId: cleanMatchId,
      winnerId: body.winnerId,
      p1Score: Number(body.p1Score),
      p2Score: Number(body.p2Score)
    };
    if (body.judgeId) rrBody.judgeId = body.judgeId;
    return requestApi({
      method: 'POST',
      path: '/api/tournaments/' + encodeURIComponent(cleanTournamentId) + '/round-robin/record',
      data: rrBody,
      apiBaseUrl: opts.apiBaseUrl
    });
  }

  if (phase === 'TIMED_RANKED') {
    const rankedBody = {
      matchId: cleanMatchId,
      winnerId: body.winnerId,
      p1Score: Number(body.p1Score),
      p2Score: Number(body.p2Score)
    };
    if (body.judgeId) rankedBody.judgeId = body.judgeId;
    return requestApi({
      method: 'POST',
      path: '/api/tournaments/' + encodeURIComponent(cleanTournamentId) + '/ranked/record',
      data: rankedBody,
      apiBaseUrl: opts.apiBaseUrl
    });
  }

  // Default: SWISS match scoring via /swiss/record
  const p1Score = Number(body.p1Score);
  const p2Score = Number(body.p2Score);
  const winnerSide =
    body.winnerSide === 'P1' || body.winnerSide === 'P2'
      ? body.winnerSide
      : p1Score > p2Score
        ? 'P1'
        : 'P2';
  const swissBody = {
    matchId: cleanMatchId,
    winnerId: body.winnerId,
    p1Score: p1Score,
    p2Score: p2Score,
    autoAdvance: body.autoAdvance === true
  };
  if (body.judgeId) {
    swissBody.judgeId = body.judgeId;
  }
  if (Array.isArray(body.bouts) && body.bouts.length > 0) {
    swissBody.bouts = body.bouts;
  } else if (body.finishType) {
    swissBody.bouts = buildBoutsForScore(p1Score, p2Score, winnerSide, body.finishType);
  }

  return requestApi({
    method: 'POST',
    path: '/api/tournaments/' + encodeURIComponent(cleanTournamentId) + '/swiss/record',
    data: swissBody,
    apiBaseUrl: opts.apiBaseUrl
  });
}

function advanceRound(tournamentId, payload, options) {
  const opts = options || {};
  const cleanId = typeof tournamentId === 'string' ? tournamentId.trim() : '';
  if (!cleanId) {
    return Promise.reject(new Error('缺少賽事 ID'));
  }
  const body = payload && typeof payload === 'object' ? payload : {};
  return requestApi({
    method: 'POST',
    path: '/api/tournaments/' + encodeURIComponent(cleanId) + '/swiss/advance',
    data: body,
    apiBaseUrl: opts.apiBaseUrl
  });
}

function matchmakeTimedRanked(tournamentId, payload, options) {
  const opts = options || {};
  const cleanId = typeof tournamentId === 'string' ? tournamentId.trim() : '';
  if (!cleanId) {
    return Promise.reject(new Error('缺少賽事 ID'));
  }
  return requestApi({
    method: 'POST',
    path: '/api/tournaments/' + encodeURIComponent(cleanId) + '/ranked/matchmake',
    data: payload || {},
    apiBaseUrl: opts.apiBaseUrl
  });
}

function lockTopCutDecks(tournamentId, options) {
  const opts = options || {};
  const cleanId = typeof tournamentId === 'string' ? tournamentId.trim() : '';
  if (!cleanId) {
    return Promise.reject(new Error('缺少賽事 ID'));
  }
  return requestApi({
    method: 'POST',
    path: '/api/tournaments/' + encodeURIComponent(cleanId) + '/phase/lock-topcut-decks',
    data: {},
    apiBaseUrl: opts.apiBaseUrl
  });
}

function launchTopCut(tournamentId, payload, options) {
  const opts = options || {};
  const cleanId = typeof tournamentId === 'string' ? tournamentId.trim() : '';
  if (!cleanId) {
    return Promise.reject(new Error('缺少賽事 ID'));
  }
  const body = payload && typeof payload === 'object' ? payload : {};
  const reqBody = {};
  if (typeof body.unlockMinutes === 'number' && body.unlockMinutes > 0) {
    reqBody.unlockMinutes = body.unlockMinutes;
  }

  return requestApi({
    method: 'POST',
    path: '/api/tournaments/' + encodeURIComponent(cleanId) + '/phase/advance-to-topcut',
    data: reqBody,
    apiBaseUrl: opts.apiBaseUrl
  }).then(function (advanceRes) {
    if (body.lockDecksImmediately === true) {
      return lockTopCutDecks(cleanId, opts);
    }
    return advanceRes;
  });
}

function bulkAddPlayers(tournamentId, rawText, options) {
  const opts = options || {};
  const cleanId = typeof tournamentId === 'string' ? tournamentId.trim() : '';
  const text = typeof rawText === 'string' ? rawText.trim() : '';
  if (!cleanId) {
    return Promise.reject(new Error('缺少賽事 ID'));
  }
  if (!text) {
    return Promise.reject(new Error('請輸入至少一位選手名稱'));
  }
  return requestApi({
    method: 'POST',
    path: '/api/tournaments/' + encodeURIComponent(cleanId) + '/roster/bulk-paste',
    data: {
      rawText: text,
      autoCheckIn: opts.autoCheckIn === true
    },
    apiBaseUrl: opts.apiBaseUrl
  });
}

function checkInPlayer(tournamentId, playerId, options) {
  const opts = options || {};
  const cleanId = typeof tournamentId === 'string' ? tournamentId.trim() : '';
  const cleanPlayerId = typeof playerId === 'string' ? playerId.trim() : '';
  if (!cleanId || !cleanPlayerId) {
    return Promise.reject(new Error('缺少賽事或選手 ID'));
  }
  const body = {
    playerId: cleanPlayerId
  };
  if (typeof opts.checkedIn === 'boolean') {
    body.checkedIn = opts.checkedIn;
  } else {
    body.action = opts.action || 'TOGGLE_CHECK_IN';
  }
  return requestApi({
    method: 'POST',
    path: '/api/tournaments/' + encodeURIComponent(cleanId) + '/check-in',
    data: body,
    apiBaseUrl: opts.apiBaseUrl
  });
}

function normalizeJoinCode(rawCode) {
  if (typeof rawCode !== 'string') return '';
  return rawCode.trim().toUpperCase();
}

function getJoinPreview(code, options) {
  const opts = options || {};
  const cleanCode = normalizeJoinCode(code);
  if (!cleanCode) {
    return Promise.reject(new Error('請輸入賽事邀請碼'));
  }
  return requestApi({
    method: 'GET',
    path: '/api/join/' + encodeURIComponent(cleanCode),
    apiBaseUrl: opts.apiBaseUrl
  });
}

function registerJoin(code, payload, options) {
  const opts = options || {};
  const cleanCode = normalizeJoinCode(code);
  if (!cleanCode) {
    return Promise.reject(new Error('請輸入賽事邀請碼'));
  }
  return requestApi({
    method: 'POST',
    path: '/api/join/' + encodeURIComponent(cleanCode) + '/register',
    data: payload || {},
    apiBaseUrl: opts.apiBaseUrl
  });
}

function generateLinkCode(options) {
  const opts = options || {};
  return requestApi({
    method: 'POST',
    path: '/api/auth/link/code',
    data: {},
    apiBaseUrl: opts.apiBaseUrl
  });
}

function claimLinkCode(code, options) {
  const opts = options || {};
  const cleanCode = typeof code === 'string' ? code.replace(/\s+/g, '').trim() : String(code || '').trim();
  if (!cleanCode) {
    return Promise.reject(new Error('請輸入 6 位綁定碼'));
  }
  return requestApi({
    method: 'POST',
    path: '/api/auth/link/claim',
    data: { code: cleanCode },
    apiBaseUrl: opts.apiBaseUrl
  }).then(function (data) {
    if (data && data.ok === true) {
      if (typeof data.sessionToken === 'string' && data.sessionToken.trim().length > 0) {
        setSessionToken(data.sessionToken);
      }
      if (data.user && typeof data.user === 'object') {
        setSessionUser(data.user);
      }
    }
    return data;
  });
}

function forfeitMatch(tournamentId, matchId, payload, options) {
  const opts = options || {};
  const cleanTournamentId = typeof tournamentId === 'string' ? tournamentId.trim() : '';
  const cleanMatchId = typeof matchId === 'string' ? matchId.trim() : '';
  if (!cleanTournamentId || !cleanMatchId) {
    return Promise.reject(new Error('缺少賽事或場次 ID'));
  }
  const body = payload && typeof payload === 'object' ? payload : {};
  const absentSide =
    typeof body.absentSide === 'string' ? body.absentSide.trim().toUpperCase() : 'P1';
  const reqBody = {
    absentSide: absentSide,
    dropAbsentPlayer: body.dropAbsentPlayer !== false
  };
  if (typeof body.reason === 'string' && body.reason.trim().length > 0) {
    reqBody.reason = body.reason.trim();
  }
  if (typeof body.judgeId === 'string' && body.judgeId.trim().length > 0) {
    reqBody.judgeId = body.judgeId.trim();
  }
  return requestApi({
    method: 'POST',
    path:
      '/api/tournaments/' +
      encodeURIComponent(cleanTournamentId) +
      '/matches/' +
      encodeURIComponent(cleanMatchId) +
      '/forfeit',
    data: reqBody,
    apiBaseUrl: opts.apiBaseUrl
  });
}

function editMatchScore(tournamentId, matchId, payload, options) {
  const opts = options || {};
  const cleanTournamentId = typeof tournamentId === 'string' ? tournamentId.trim() : '';
  const cleanMatchId = typeof matchId === 'string' ? matchId.trim() : '';
  if (!cleanTournamentId || !cleanMatchId) {
    return Promise.reject(new Error('缺少賽事或場次 ID'));
  }
  const body = payload && typeof payload === 'object' ? payload : {};
  const reqBody = {
    winnerId: body.winnerId,
    p1Score: Number(body.p1Score),
    p2Score: Number(body.p2Score),
    confirmCascadeReset: body.confirmCascadeReset === true
  };
  if (typeof body.reason === 'string' && body.reason.trim().length > 0) {
    reqBody.reason = body.reason.trim();
  }
  if (typeof body.judgeId === 'string' && body.judgeId.trim().length > 0) {
    reqBody.judgeId = body.judgeId.trim();
  }
  return requestApi({
    method: 'PATCH',
    path:
      '/api/tournaments/' +
      encodeURIComponent(cleanTournamentId) +
      '/matches/' +
      encodeURIComponent(cleanMatchId) +
      '/score',
    data: reqBody,
    apiBaseUrl: opts.apiBaseUrl
  });
}

function rollbackSwissRound(tournamentId, payload, options) {
  const opts = options || {};
  const cleanId = typeof tournamentId === 'string' ? tournamentId.trim() : '';
  if (!cleanId) {
    return Promise.reject(new Error('缺少賽事 ID'));
  }
  const body = payload && typeof payload === 'object' ? payload : {};
  const reqBody = {
    confirm: body.confirm === true
  };
  if (typeof body.reason === 'string' && body.reason.trim().length > 0) {
    reqBody.reason = body.reason.trim();
  }
  return requestApi({
    method: 'POST',
    path: '/api/tournaments/' + encodeURIComponent(cleanId) + '/swiss/rollback-round',
    data: reqBody,
    apiBaseUrl: opts.apiBaseUrl
  });
}

function rollbackTopCutToSwiss(tournamentId, payload, options) {
  const opts = options || {};
  const cleanId = typeof tournamentId === 'string' ? tournamentId.trim() : '';
  if (!cleanId) {
    return Promise.reject(new Error('缺少賽事 ID'));
  }
  const body = payload && typeof payload === 'object' ? payload : {};
  const reqBody = {
    confirm: body.confirm === true
  };
  if (typeof body.reason === 'string' && body.reason.trim().length > 0) {
    reqBody.reason = body.reason.trim();
  }
  return requestApi({
    method: 'POST',
    path: '/api/tournaments/' + encodeURIComponent(cleanId) + '/topcut/rollback-to-swiss',
    data: reqBody,
    apiBaseUrl: opts.apiBaseUrl
  });
}

function swapBracketSlots(tournamentId, payload, options) {
  const opts = options || {};
  const cleanId = typeof tournamentId === 'string' ? tournamentId.trim() : '';
  if (!cleanId) {
    return Promise.reject(new Error('缺少賽事 ID'));
  }
  const body = payload && typeof payload === 'object' ? payload : {};
  const from = body.from && typeof body.from === 'object' ? body.from : null;
  const to = body.to && typeof body.to === 'object' ? body.to : null;
  if (!from || !from.matchId || !from.side || !to || !to.matchId || !to.side) {
    return Promise.reject(new Error('缺少互換對陣槽位資訊'));
  }
  const reqBody = {
    from: {
      matchId: String(from.matchId).trim(),
      side: String(from.side).trim().toUpperCase()
    },
    to: {
      matchId: String(to.matchId).trim(),
      side: String(to.side).trim().toUpperCase()
    },
    confirmCascadeReset: body.confirmCascadeReset === true
  };
  if (typeof body.reason === 'string' && body.reason.trim().length > 0) {
    reqBody.reason = body.reason.trim();
  }
  return requestApi({
    method: 'POST',
    path: '/api/tournaments/' + encodeURIComponent(cleanId) + '/bracket/swap-slots',
    data: reqBody,
    apiBaseUrl: opts.apiBaseUrl
  });
}

function getLiveGlobePins(params, options) {
  const opts = options || {};
  const query = params && typeof params === 'object' ? params : {};
  return requestApi({
    method: 'GET',
    path: '/api/globe/tournaments',
    query: query,
    apiBaseUrl: opts.apiBaseUrl
  });
}

/**
 * Extracts a tournament join code from raw QR / scan results:
 * - Direct join code: `MK35-X9A2`
 * - Web invite URL: `https://beyblade.xtradereverse.com/join/MK35-X9A2?ref=benj_hk`
 * - Mini Program route/query: `/pages/join/join?code=MK35-X9A2`
 */
function extractJoinCodeFromScan(rawText) {
  if (typeof rawText !== 'string') return '';
  const trimmed = rawText.trim();
  if (!trimmed) return '';

  const queryMatch = /[?&]code=([A-Za-z0-9_-]{4,24})/i.exec(trimmed);
  if (queryMatch && queryMatch[1]) {
    return queryMatch[1].toUpperCase();
  }

  const joinPathMatch = /\/join\/([A-Za-z0-9_-]{4,24})(?:[/?#]|$)/i.exec(trimmed);
  if (joinPathMatch && joinPathMatch[1]) {
    return joinPathMatch[1].toUpperCase();
  }

  const cleanDirect = trimmed.replace(/[^A-Za-z0-9-]/g, '').toUpperCase();
  return cleanDirect.slice(0, 24);
}

module.exports = {
  API_BASE_URL,
  DEFAULT_API_BASE_URL,
  LOCAL_DEV_API_BASE_URL,
  DEFAULT_DEV_API_BASE_URL,
  RELEASE_API_BASE_URL,
  CLIENT_SURFACE,
  STORAGE_KEYS,
  getApiBaseUrl,
  setApiBaseUrl,
  getSessionToken,
  setSessionToken,
  getSessionUser,
  setSessionUser,
  clearSession,
  requestApi,
  getHealth,
  wxLoginWithServer,
  demoLogin,
  ensureAuthenticated,
  generateLinkCode,
  claimLinkCode,
  getEventSquare,
  getMyTournaments,
  getTournament,
  createTournament,
  startTournament,
  submitMatchScore,
  forfeitMatch,
  editMatchScore,
  advanceRound,
  rollbackSwissRound,
  rollbackTopCutToSwiss,
  swapBracketSlots,
  matchmakeTimedRanked,
  launchTopCut,
  lockTopCutDecks,
  bulkAddPlayers,
  checkInPlayer,
  getJoinPreview,
  registerJoin,
  getLiveGlobePins,
  extractJoinCodeFromScan,
  buildBoutsForScore
};
