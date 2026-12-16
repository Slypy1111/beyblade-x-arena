const apiClient = require('../../utils/api-client');

function formatStatusLabel(status) {
  const map = {
    REGISTRATION_OPEN: '報名開放中',
    CHECK_IN: '現場報到中',
    SWISS: '瑞士輪進行中',
    PHASE_2_UNLOCK_WINDOW: '決賽換陣窗口',
    TOPCUT: '淘汰賽進行中',
    COMPLETED: '已完賽'
  };
  return map[status] || status || '';
}

function formatTrustTier(tier) {
  const map = {
    TIER_2_OFFICIAL_SHOP: '官方認證店舖',
    TIER_1_VERIFIED_TO: '認證主辦方',
    TIER_0_LINK_ONLY: '社群邀請賽'
  };
  return map[tier] || tier || '';
}

Page({
  data: {
    codeInput: '',
    displayNameInput: '',
    sessionUser: null,
    loadingPreview: false,
    submitting: false,
    loggingIn: false,
    errorText: '',
    preview: null,
    statusLabel: '',
    trustTierLabel: '',
    ticketResult: null
  },

  onLoad(options) {
    const user = apiClient.getSessionUser();
    const initialDisplayName = user && (user.displayName || user.handle) ? (user.displayName || user.handle) : '';
    let initialCode = '';

    if (options && typeof options.code === 'string' && options.code.trim()) {
      initialCode = apiClient.extractJoinCodeFromScan(decodeURIComponent(options.code));
    } else if (options && typeof options.scene === 'string' && options.scene.trim()) {
      initialCode = apiClient.extractJoinCodeFromScan(decodeURIComponent(options.scene));
    }

    this.setData({
      sessionUser: user,
      displayNameInput: initialDisplayName,
      codeInput: initialCode
    });

    if (initialCode) {
      this.loadJoinPreview(initialCode);
    }
  },

  onShow() {
    const user = apiClient.getSessionUser();
    const nextData = { sessionUser: user };
    if (user && !this.data.displayNameInput) {
      nextData.displayNameInput = user.displayName || user.handle || '';
    }
    this.setData(nextData);
  },

  onCodeInput(evt) {
    const raw = evt && evt.detail ? String(evt.detail.value || '') : '';
    this.setData({
      codeInput: raw.toUpperCase()
    });
  },

  onDisplayNameInput(evt) {
    const raw = evt && evt.detail ? String(evt.detail.value || '') : '';
    this.setData({
      displayNameInput: raw
    });
  },

  onLookupTap() {
    const cleanCode = apiClient.extractJoinCodeFromScan(this.data.codeInput);
    if (!cleanCode) {
      this.setData({ errorText: '請先輸入賽事邀請碼（例如 MK35-X9A2）或點擊掃碼' });
      return;
    }
    this.setData({ codeInput: cleanCode });
    this.loadJoinPreview(cleanCode);
  },

  onScanCodeTap() {
    wx.scanCode({
      onlyFromCamera: false,
      success: (res) => {
        const parsedCode = apiClient.extractJoinCodeFromScan(res && res.result ? res.result : '');
        if (!parsedCode) {
          this.setData({ errorText: '未能從 QR Code 識別有效的賽事邀請碼' });
          return;
        }
        this.setData({ codeInput: parsedCode, errorText: '' });
        this.loadJoinPreview(parsedCode);
      },
      fail: (err) => {
        if (err && err.errMsg && err.errMsg.indexOf('cancel') !== -1) {
          return;
        }
        this.setData({ errorText: '掃碼未完成，請手動輸入賽事邀請碼' });
      }
    });
  },

  loadJoinPreview(code) {
    const cleanCode = apiClient.extractJoinCodeFromScan(code);
    if (!cleanCode) return;

    this.setData({
      loadingPreview: true,
      errorText: '',
      ticketResult: null
    });

    apiClient
      .getJoinPreview(cleanCode)
      .then((preview) => {
        const existing = preview && preview.myRegistration ? preview.myRegistration : null;
        let existingTicket = null;
        if (existing) {
          existingTicket = {
            tournamentId: preview.tournamentId || '',
            status: existing.status,
            alreadyRegistered: true,
            joinCode: preview.joinCode,
            tournamentName: preview.name,
            checkInTicketCode: existing.checkInTicketCode || '',
            waitlistPosition: existing.waitlistPosition || null,
            displayName: this.data.displayNameInput || (this.data.sessionUser && this.data.sessionUser.displayName) || ''
          };
        }

        this.setData({
          loadingPreview: false,
          preview: preview,
          codeInput: preview && preview.joinCode ? preview.joinCode : cleanCode,
          statusLabel: formatStatusLabel(preview && preview.status),
          trustTierLabel: formatTrustTier(preview && preview.trustTier),
          ticketResult: existingTicket
        });
      })
      .catch((err) => {
        this.setData({
          loadingPreview: false,
          preview: null,
          errorText: err && err.message ? err.message : '找不到此賽事邀請碼或無法連線伺服器'
        });
      });
  },

  onWechatSignIn() {
    if (this.data.loggingIn) return;
    this.setData({ loggingIn: true, errorText: '' });

    apiClient
      .ensureAuthenticated({
        displayName: this.data.displayNameInput,
        fallbackRole: 'player'
      })
      .then((res) => {
        const user = res && res.user ? res.user : apiClient.getSessionUser();
        const app = getApp();
        if (app && typeof app.setSessionUser === 'function') {
          app.setSessionUser(user);
        }
        this.setData({
          sessionUser: user,
          displayNameInput: this.data.displayNameInput || (user && (user.displayName || user.handle)) || '',
          loggingIn: false
        });
        wx.showToast({
          title: '微信登入成功',
          icon: 'success'
        });
        if (this.data.codeInput) {
          this.loadJoinPreview(this.data.codeInput);
        }
      })
      .catch((err) => {
        this.setData({
          loggingIn: false,
          errorText: err && err.message ? err.message : '微信登入失敗'
        });
      });
  },

  onSubmitRegister() {
    if (this.data.submitting) return;
    const preview = this.data.preview;
    if (!preview || !preview.joinCode) {
      this.setData({ errorText: '請先查詢有效的賽事邀請碼' });
      return;
    }

    if (!apiClient.getSessionToken()) {
      this.setData({ errorText: '請先點擊「微信一鍵登入」再完成報名' });
      return;
    }

    const desiredName = String(this.data.displayNameInput || '').trim();
    const payload = {
      reserveSeatWithoutDeck: true
    };
    if (desiredName) {
      payload.displayName = desiredName;
    }

    this.setData({ submitting: true, errorText: '' });

    apiClient
      .registerJoin(preview.joinCode, payload)
      .then((result) => {
        this.setData({
          submitting: false,
          ticketResult: {
            tournamentId: result.tournamentId || preview.tournamentId || '',
            status: result.status,
            alreadyRegistered: Boolean(result.alreadyRegistered),
            joinCode: result.joinCode || preview.joinCode,
            tournamentName: preview.name,
            checkInTicketCode: result.checkInTicketCode || '',
            waitlistPosition: result.waitlistPosition || null,
            displayName: result.displayName || desiredName
          }
        });
        wx.showToast({
          title: result.status === 'WAITLIST' ? '已加入候補名單' : '報名成功！',
          icon: 'success'
        });
        // Refresh preview seat counts in background
        apiClient.getJoinPreview(preview.joinCode).then((fresh) => {
          this.setData({
            preview: fresh,
            statusLabel: formatStatusLabel(fresh && fresh.status)
          });
        }).catch(() => {});
      })
      .catch((err) => {
        this.setData({
          submitting: false,
          errorText: err && err.message ? err.message : '報名提交失敗，請重試'
        });
      });
  },

  onCopyTicket() {
    const code = this.data.ticketResult && this.data.ticketResult.checkInTicketCode;
    if (!code) return;
    wx.setClipboardData({
      data: code,
      success: () => {
        wx.showToast({
          title: '已複製報到票號',
          icon: 'success'
        });
      }
    });
  },

  onEnterTournament() {
    const ticket = this.data.ticketResult;
    const preview = this.data.preview;
    const id = (ticket && ticket.tournamentId) || (preview && preview.tournamentId) || '';
    const code = (ticket && ticket.joinCode) || (preview && preview.joinCode) || this.data.codeInput || '';
    if (!id && !code) {
      wx.navigateTo({ url: '/pages/events/events' });
      return;
    }
    const targetUrl =
      '/pages/tournament/tournament?' +
      (id ? 'id=' + encodeURIComponent(id) : '') +
      (id && code ? '&' : '') +
      (code ? 'code=' + encodeURIComponent(code) : '');
    wx.navigateTo({ url: targetUrl });
  },

  onGoEvents() {
    wx.navigateTo({
      url: '/pages/events/events'
    });
  }
});
