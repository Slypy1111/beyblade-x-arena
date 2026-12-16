const apiClient = require('./utils/api-client');

const WECHAT_BG_CUTOFF_MS = 5000;
const CURSOR_STORAGE_KEY = 'bxa_mp_event_seq_cursor';

App({
  globalData: {
    apiBaseUrl: apiClient.getApiBaseUrl(),
    tournamentId: 'T-2026-GLOBAL-FEED',
    sessionUser: null,
    lastEventSeq: 0,
    lastHideTimestamp: 0,
    lastBackgroundDurationMs: 0,
    lastCutoffTriggered: false,
    resumeListeners: []
  },

  onLaunch() {
    this.globalData.apiBaseUrl = apiClient.getApiBaseUrl();
    this.globalData.sessionUser = apiClient.getSessionUser();

    try {
      const savedSeq = wx.getStorageSync(CURSOR_STORAGE_KEY);
      if (typeof savedSeq === 'number' && savedSeq >= 0) {
        this.globalData.lastEventSeq = savedSeq;
      }
    } catch (err) {
      console.warn('[BXA] Failed to hydrate cursor from storage', err);
    }
  },

  onHide() {
    this.globalData.lastHideTimestamp = Date.now();
  },

  onShow() {
    const hiddenAt = this.globalData.lastHideTimestamp;
    const bgDurationMs = hiddenAt > 0 ? Date.now() - hiddenAt : 0;
    this.globalData.lastBackgroundDurationMs = bgDurationMs;
    this.globalData.lastCutoffTriggered = bgDurationMs >= WECHAT_BG_CUTOFF_MS;

    const payload = {
      afterSeq: this.globalData.lastEventSeq,
      bgDurationMs,
      cutoffTriggered: this.globalData.lastCutoffTriggered
    };

    const listeners = this.globalData.resumeListeners.slice();
    for (let i = 0; i < listeners.length; i++) {
      try {
        listeners[i](payload);
      } catch (err) {
        console.warn('[BXA] Resume listener error', err);
      }
    }
  },

  subscribeAppShow(listener) {
    this.globalData.resumeListeners.push(listener);
    return () => {
      const idx = this.globalData.resumeListeners.indexOf(listener);
      if (idx !== -1) {
        this.globalData.resumeListeners.splice(idx, 1);
      }
    };
  },

  advanceCursor(seq) {
    if (typeof seq === 'number' && seq > this.globalData.lastEventSeq) {
      this.globalData.lastEventSeq = seq;
      try {
        wx.setStorageSync(CURSOR_STORAGE_KEY, seq);
      } catch (err) {
        console.warn('[BXA] Failed to persist cursor', err);
      }
    }
  },

  setSessionUser(user) {
    this.globalData.sessionUser = user || null;
  }
});
