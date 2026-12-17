const apiClient = require('../../utils/api-client');

function extractHostLabel(url) {
  if (typeof url !== 'string') return 'beyblade.xtradereverse.com';
  return url.replace(/^https?:\/\//i, '').replace(/\/.*$/, '') || 'beyblade.xtradereverse.com';
}

function isSyntheticWechatEmail(email) {
  return typeof email === 'string' && email.toLowerCase().indexOf('@wechat.miniprogram.local') !== -1;
}

function isAccountUnified(user, localUnified) {
  if (localUnified === true) return true;
  if (!user || typeof user !== 'object') return false;
  const synthetic = user.isWechatSyntheticEmail === true || isSyntheticWechatEmail(user.email);
  return user.hasWechatBound === true && !synthetic;
}

function formatExpiryLabel(isoStr) {
  if (typeof isoStr !== 'string' || !isoStr) {
    return '10 分鐘內有效 · 單次使用';
  }
  const ts = Date.parse(isoStr);
  if (isNaN(ts)) {
    return '10 分鐘內有效 · 單次使用';
  }
  const d = new Date(ts);
  const hh = d.getHours() < 10 ? '0' + String(d.getHours()) : String(d.getHours());
  const mm = d.getMinutes() < 10 ? '0' + String(d.getMinutes()) : String(d.getMinutes());
  return '10 分鐘內有效（至 ' + hh + ':' + mm + '）· 單次使用';
}

function formatLinkError(err) {
  const code = err && err.code ? err.code : '';
  if (code === 'INVALID_LINK_CODE') return '綁定碼無效，請確認 6 位數字後重試';
  if (code === 'LINK_CODE_EXPIRED') return '綁定碼已過期，請重新生成新的綁定碼';
  if (code === 'CANNOT_LINK_SELF') return '無法綁定同一個帳號，請於另一端帳號輸入此碼';
  if (code === 'WECHAT_ALREADY_BOUND') return '此郵箱帳號已綁定其他微信帳號，無法重複綁定';
  return err && err.message ? err.message : '跨端帳號綁定失敗，請稍後再試';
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
    isAccountLinked: false,
    linkUnified: false,
    linkCodeInput: '',
    claimingLink: false,
    generatingLink: false,
    generatedLinkCode: '',
    generatedLinkExpiresLabel: '',
    linkSuccessMsg: '',
    linkErrorMsg: '',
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
      isAccountLinked: isAccountUnified(user, this.data.linkUnified),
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
          isAccountLinked: isAccountUnified(user, false),
          linkUnified: false,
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
          isAccountLinked: isAccountUnified(user, false),
          linkUnified: false,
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
    this.setData({
      sessionUser: null,
      isAccountLinked: false,
      linkUnified: false,
      linkCodeInput: '',
      generatedLinkCode: '',
      generatedLinkExpiresLabel: '',
      linkSuccessMsg: '',
      linkErrorMsg: '',
      statusError: ''
    });
    wx.showToast({
      title: '已登出帳號',
      icon: 'none'
    });
  },

  // --- Cross-Platform Account Linking (WeChat <-> Email) ---

  onLinkCodeInput(evt) {
    const raw = evt && evt.detail ? String(evt.detail.value || '') : '';
    const digits = raw.replace(/\D+/g, '').slice(0, 6);
    this.setData({
      linkCodeInput: digits,
      linkErrorMsg: ''
    });
  },

  onClaimLinkCode() {
    if (this.data.claimingLink) return;
    const code = String(this.data.linkCodeInput || '').replace(/\D+/g, '').trim();
    if (code.length !== 6) {
      this.setData({ linkErrorMsg: '請輸入完整的 6 位數字綁定碼' });
      return;
    }

    const self = this;
    this.setData({
      claimingLink: true,
      linkErrorMsg: '',
      linkSuccessMsg: ''
    });

    apiClient
      .ensureAuthenticated({ fallbackRole: 'organizer' })
      .then(function () {
        return apiClient.claimLinkCode(code);
      })
      .then(function (res) {
        const user = (res && res.user) || apiClient.getSessionUser();
        const app = getApp();
        if (app && typeof app.setSessionUser === 'function') {
          app.setSessionUser(user);
        }
        const unified = Boolean(res && res.unified !== false);
        const handleLabel = user && user.handle ? '@' + user.handle : '已同步帳號';
        self.setData({
          sessionUser: user,
          linkUnified: unified,
          isAccountLinked: isAccountUnified(user, unified),
          linkCodeInput: '',
          generatedLinkCode: '',
          generatedLinkExpiresLabel: '',
          claimingLink: false,
          linkErrorMsg: '',
          linkSuccessMsg: '✓ 跨端帳號已成功互通！目前身份：' + handleLabel
        });
        wx.showToast({
          title: '帳號已成功互通',
          icon: 'success'
        });
      })
      .catch(function (err) {
        self.setData({
          claimingLink: false,
          linkErrorMsg: formatLinkError(err)
        });
      });
  },

  onGenerateLinkCode() {
    if (this.data.generatingLink) return;
    const self = this;
    this.setData({
      generatingLink: true,
      linkErrorMsg: '',
      linkSuccessMsg: ''
    });

    apiClient
      .ensureAuthenticated({ fallbackRole: 'organizer' })
      .then(function (authRes) {
        const currentUser = (authRes && authRes.user) || apiClient.getSessionUser();
        const app = getApp();
        if (currentUser && app && typeof app.setSessionUser === 'function') {
          app.setSessionUser(currentUser);
        }
        return apiClient.generateLinkCode().then(function (linkRes) {
          return { user: currentUser, linkRes: linkRes };
        });
      })
      .then(function (bundle) {
        const user = bundle.user || apiClient.getSessionUser();
        const res = bundle.linkRes || {};
        const linked =
          isAccountUnified(user, self.data.linkUnified) ||
          Boolean(
            res.hasWechatBound === true &&
              user &&
              user.isWechatSyntheticEmail !== true &&
              !isSyntheticWechatEmail(user.email)
          );
        self.setData({
          sessionUser: user,
          isAccountLinked: linked,
          generatingLink: false,
          generatedLinkCode: res.code ? String(res.code) : '',
          generatedLinkExpiresLabel: formatExpiryLabel(res.expiresAt),
          linkErrorMsg: ''
        });
        wx.showToast({
          title: '已生成 6 位綁定碼',
          icon: 'success'
        });
      })
      .catch(function (err) {
        self.setData({
          generatingLink: false,
          linkErrorMsg: formatLinkError(err)
        });
      });
  },

  onCopyGeneratedLinkCode() {
    const code = this.data.generatedLinkCode;
    if (!code) return;
    wx.setClipboardData({
      data: code,
      success: function () {
        wx.showToast({
          title: '已複製綁定碼 ' + code,
          icon: 'success'
        });
      }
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
