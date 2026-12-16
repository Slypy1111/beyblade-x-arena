const apiClient = require('../../utils/api-client');

function extractHostLabel(url) {
  if (typeof url !== 'string') return 'beyblade.xtradereverse.com';
  return url.replace(/^https?:\/\//i, '').replace(/\/.*$/, '') || 'beyblade.xtradereverse.com';
}

Page({
  data: {
    apiBaseUrl: '',
    apiHostLabel: 'beyblade.xtradereverse.com',
    isLocalEndpoint: false,
    connectionState: 'checking',
    connectionLabel: '連線檢查中…',
    healthLatencyMs: 0,
    sessionUser: null,
    loggingIn: false,
    statusError: '',
    lastEventSeq: 0,
    lastBackgroundDurationMs: 0,
    lastCutoffTriggered: false
  },

  onShow() {
    const app = getApp();
    const user = apiClient.getSessionUser();
    const apiBaseUrl = apiClient.getApiBaseUrl();
    this.setData({
      apiBaseUrl: apiBaseUrl,
      apiHostLabel: extractHostLabel(apiBaseUrl),
      isLocalEndpoint: apiBaseUrl.indexOf('127.0.0.1') !== -1 || apiBaseUrl.indexOf('localhost') !== -1,
      sessionUser: user,
      lastEventSeq: app && app.globalData ? app.globalData.lastEventSeq : 0,
      lastBackgroundDurationMs: app && app.globalData ? app.globalData.lastBackgroundDurationMs : 0,
      lastCutoffTriggered: app && app.globalData ? app.globalData.lastCutoffTriggered : false
    });
    this.checkServerConnection();
  },

  checkServerConnection() {
    const startMs = Date.now();
    const self = this;
    this.setData({
      connectionState: 'checking',
      connectionLabel: '檢查中…'
    });

    apiClient
      .getHealth()
      .then(function (res) {
        const latency = Math.max(1, Date.now() - startMs);
        const ok = Boolean(res && res.ok);
        self.setData({
          connectionState: ok ? 'online' : 'degraded',
          connectionLabel: ok ? '已連線 · ' + String(latency) + 'ms' : '伺服器異常',
          healthLatencyMs: latency
        });
      })
      .catch(function () {
        self.setData({
          connectionState: 'offline',
          connectionLabel: '無法連線（點擊重試）',
          healthLatencyMs: 0
        });
      });
  },

  onToggleEndpoint() {
    const nextUrl = this.data.isLocalEndpoint
      ? apiClient.DEFAULT_API_BASE_URL
      : apiClient.LOCAL_DEV_API_BASE_URL;
    const applied = apiClient.setApiBaseUrl(nextUrl);
    const app = getApp();
    if (app && app.globalData) {
      app.globalData.apiBaseUrl = applied;
    }
    this.setData({
      apiBaseUrl: applied,
      apiHostLabel: extractHostLabel(applied),
      isLocalEndpoint: applied.indexOf('127.0.0.1') !== -1 || applied.indexOf('localhost') !== -1,
      statusError: ''
    });
    wx.showToast({
      title: '已切換節點：' + extractHostLabel(applied),
      icon: 'none'
    });
    this.checkServerConnection();
  },

  onWechatLogin() {
    if (this.data.loggingIn) return;
    this.setData({ loggingIn: true, statusError: '' });

    apiClient
      .ensureAuthenticated({ fallbackRole: 'organizer' })
      .then((res) => {
        const user = res && res.user ? res.user : apiClient.getSessionUser();
        const app = getApp();
        if (app && typeof app.setSessionUser === 'function') {
          app.setSessionUser(user);
        }
        this.setData({
          sessionUser: user,
          loggingIn: false
        });
        wx.showToast({
          title: '登入成功',
          icon: 'success'
        });
      })
      .catch((err) => {
        this.setData({
          loggingIn: false,
          statusError: err && err.message ? err.message : '無法連線至賽事伺服器'
        });
      });
  },

  onDemoOrganizerLogin() {
    if (this.data.loggingIn) return;
    this.setData({ loggingIn: true, statusError: '' });

    apiClient
      .demoLogin('organizer')
      .then((res) => {
        const user = res && res.user ? res.user : apiClient.getSessionUser();
        const app = getApp();
        if (app && typeof app.setSessionUser === 'function') {
          app.setSessionUser(user);
        }
        this.setData({
          sessionUser: user,
          loggingIn: false
        });
        wx.showToast({
          title: 'Demo 主辦登入成功',
          icon: 'success'
        });
      })
      .catch((err) => {
        this.setData({
          loggingIn: false,
          statusError: err && err.message ? err.message : 'Demo 登入未開啟或連線失敗'
        });
      });
  },

  onLogout() {
    apiClient.clearSession();
    const app = getApp();
    if (app && typeof app.setSessionUser === 'function') {
      app.setSessionUser(null);
    }
    this.setData({ sessionUser: null, statusError: '' });
    wx.showToast({
      title: '已登出帳號',
      icon: 'none'
    });
  },

  openHost() {
    wx.navigateTo({
      url: '/pages/host/host'
    });
  },

  openJoin() {
    wx.navigateTo({
      url: '/pages/join/join'
    });
  },

  openEvents() {
    wx.navigateTo({
      url: '/pages/events/events'
    });
  },

  openGlobe() {
    wx.navigateTo({
      url: '/subpackages/globe/pages/earth/earth'
    });
  },

  onQuickScanJoin() {
    wx.scanCode({
      onlyFromCamera: false,
      success: (res) => {
        const parsedCode = apiClient.extractJoinCodeFromScan(res && res.result ? res.result : '');
        const targetUrl = parsedCode
          ? '/pages/join/join?code=' + encodeURIComponent(parsedCode)
          : '/pages/join/join';
        wx.navigateTo({ url: targetUrl });
      },
      fail: () => {
        wx.navigateTo({ url: '/pages/join/join' });
      }
    });
  }
});
