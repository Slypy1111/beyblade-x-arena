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
  return map[status] || status || '進行中';
}

function formatRoleLabel(role) {
  const map = {
    HEAD_JUDGE: '主辦 / 主裁判',
    ASSISTANT_JUDGE: '協作裁判',
    WITNESS_REFEREE: '見證裁判'
  };
  return map[role] || role || '協作';
}

function normalizeRegisteredItem(item) {
  const t = item && item.tournament ? item.tournament : {};
  return {
    tournamentId: t.id || '',
    joinCode: t.joinCode || '',
    name: t.name || '未命名賽事',
    city: t.city || '',
    venueAddress: item.venueAddress || t.venueAddress || '',
    status: t.status || '',
    statusLabel: formatStatusLabel(t.status),
    isWaitlisted: Boolean(item.isWaitlisted),
    waitlistPosition: item.waitlistPosition || null,
    checkInTicketCode: item.checkInTicketCode || '',
    registeredDisplayName: item.registeredDisplayName || '',
    startsAt: item.startsAt || t.startsAt || ''
  };
}

function normalizeManagedItem(item) {
  const t = item && item.tournament ? item.tournament : {};
  return {
    tournamentId: t.id || '',
    joinCode: t.joinCode || '',
    name: t.name || '未命名賽事',
    city: t.city || '',
    status: t.status || '',
    statusLabel: formatStatusLabel(t.status),
    managementRoleLabel: formatRoleLabel(item.managementRole),
    registeredCount: typeof item.registeredCount === 'number' ? item.registeredCount : (t.playerCount || 0),
    seatCap: typeof item.seatCap === 'number' ? item.seatCap : (t.seatCap || 0),
    checkedInCount: typeof item.checkedInCount === 'number' ? item.checkedInCount : (t.checkedInCount || 0)
  };
}

function normalizeSquareItem(item) {
  const t = item && item.tournament ? item.tournament : {};
  const seatsRemaining = typeof item.seatsRemaining === 'number'
    ? item.seatsRemaining
    : Math.max(0, (t.seatCap || 0) - (t.playerCount || 0));
  return {
    tournamentId: t.id || '',
    joinCode: t.joinCode || '',
    name: t.name || '未命名賽事',
    city: t.city || '',
    countryCode: t.countryCode || '',
    venueAddress: item.venueAddress || t.venueAddress || '',
    status: t.status || '',
    statusLabel: formatStatusLabel(t.status),
    playerCount: t.playerCount || 0,
    seatCap: t.seatCap || 0,
    seatsRemaining: seatsRemaining,
    myRegistrationStatus: item.myRegistrationStatus || 'NONE',
    startsAt: item.startsAt || t.startsAt || ''
  };
}

Page({
  data: {
    sessionUser: null,
    loading: false,
    loggingIn: false,
    errorText: '',
    registeredList: [],
    managedList: [],
    squareList: [],
    updatedAt: ''
  },

  onShow() {
    this.setData({
      sessionUser: apiClient.getSessionUser()
    });
    this.loadAllEvents();
  },

  onPullDownRefresh() {
    this.loadAllEvents().then(() => {
      wx.stopPullDownRefresh();
    });
  },

  loadAllEvents() {
    const hasToken = Boolean(apiClient.getSessionToken());
    this.setData({ loading: true, errorText: '' });

    const squarePromise = apiClient.getEventSquare();
    const myPromise = hasToken
      ? apiClient.getMyTournaments().catch((err) => {
          if (err && err.statusCode === 401) {
            this.setData({ sessionUser: null });
          }
          return null;
        })
      : Promise.resolve(null);

    return Promise.all([squarePromise, myPromise])
      .then((results) => {
        const squareRes = results[0] || {};
        const myRes = results[1];
        const rawSquare = Array.isArray(squareRes.events) ? squareRes.events : [];
        const rawRegistered = myRes && Array.isArray(myRes.registered) ? myRes.registered : [];
        const rawManaged = myRes && Array.isArray(myRes.managed) ? myRes.managed : [];

        this.setData({
          loading: false,
          squareList: rawSquare.map(normalizeSquareItem),
          registeredList: rawRegistered.map(normalizeRegisteredItem),
          managedList: rawManaged.map(normalizeManagedItem),
          updatedAt: squareRes.updatedAt || (myRes && myRes.updatedAt) || ''
        });
      })
      .catch((err) => {
        this.setData({
          loading: false,
          errorText: err && err.message ? err.message : '賽事資料載入失敗，請確認 API 伺服器連線'
        });
      });
  },

  onWechatSignIn() {
    if (this.data.loggingIn) return;
    this.setData({ loggingIn: true, errorText: '' });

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
        return this.loadAllEvents();
      })
      .catch((err) => {
        this.setData({
          loggingIn: false,
          errorText: err && err.message ? err.message : '登入失敗'
        });
      });
  },

  onTournamentTap(evt) {
    const ds = evt.currentTarget && evt.currentTarget.dataset ? evt.currentTarget.dataset : {};
    const tournamentId = ds.id || '';
    const code = ds.code || '';
    if (tournamentId) {
      const targetUrl =
        '/pages/tournament/tournament?id=' +
        encodeURIComponent(tournamentId) +
        (code ? '&code=' + encodeURIComponent(code) : '');
      wx.navigateTo({ url: targetUrl });
      return;
    }
    if (code) {
      wx.navigateTo({
        url: '/pages/tournament/tournament?code=' + encodeURIComponent(code)
      });
      return;
    }
    wx.showToast({
      title: '找不到此賽事 ID',
      icon: 'none'
    });
  },

  onOpenJoinWithCode(evt) {
    const code = evt.currentTarget && evt.currentTarget.dataset ? evt.currentTarget.dataset.code : '';
    const url = code ? '/pages/join/join?code=' + encodeURIComponent(code) : '/pages/join/join';
    wx.navigateTo({ url: url });
  },

  onOpenHostPage() {
    wx.navigateTo({
      url: '/pages/host/host'
    });
  },

  onOpenJoinPage() {
    wx.navigateTo({
      url: '/pages/join/join'
    });
  },

  onRetry() {
    this.loadAllEvents();
  }
});
