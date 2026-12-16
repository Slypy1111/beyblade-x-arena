const apiClient = require('../../utils/api-client');

const FORMAT_OPTIONS = [
  {
    key: 'SWISS_TOPCUT',
    title: '瑞士輪 → 淘汰賽',
    tag: '推薦主流',
    desc: '積分瑞士輪後晉級 8/16 強淘汰賽，支援勝敗分組復活甲'
  },
  {
    key: 'SINGLE_ELIM',
    title: '單敗淘汰賽',
    tag: '快節奏',
    desc: '直接進入單敗淘汰樹（含季軍戰），適合小型快閃賽事'
  },
  {
    key: 'DOUBLE_ELIM',
    title: '雙敗淘汰賽',
    tag: '復活甲',
    desc: '直接雙敗淘汰樹（4–16人），全員勝者組起跑擁有復活甲'
  },
  {
    key: 'ROUND_ROBIN',
    title: '單循環賽',
    tag: '3–16人',
    desc: '每位選手兩兩交手一次，依勝場與淨勝分排名'
  },
  {
    key: 'TIMED_RANKED',
    title: '限時排位賽',
    tag: '自由配對',
    desc: '即時佇列配對 ELO 排位池，時段結束晉級淘汰賽'
  }
];

const CITY_PRESETS = [
  { label: '香港', city: 'Hong Kong', countryCode: 'HK', timezone: 'Asia/Hong_Kong', lat: 22.3193, lng: 114.1694, venue: '旺角信和中心 14/F 陀螺道場' },
  { label: '台北', city: 'Taipei', countryCode: 'TW', timezone: 'Asia/Taipei', lat: 25.0330, lng: 121.5654, venue: '西門町萬年大樓 4/F 陀螺基地' },
  { label: '深圳', city: 'Shenzhen', countryCode: 'CN', timezone: 'Asia/Shanghai', lat: 22.5431, lng: 114.0579, venue: '福田車公廟 BeyX 競技館' },
  { label: '東京', city: 'Tokyo', countryCode: 'JP', timezone: 'Asia/Tokyo', lat: 35.6984, lng: 139.7731, venue: '秋葉原ラジオ会館 B4 認定店' }
];

const MATCH_FORMAT_OPTIONS = [
  { key: '3ON3_4_7', label: '3on3 (初賽4分 / 淘汰7分)' },
  { key: '3ON3_4_4', label: '3on3 (全程4分)' },
  { key: '1ON1_4', label: '1on1 (4分制)' }
];

const STADIUM_OPTIONS = [2, 4, 6, 8];

function getPlayerCountsForFormat(formatKey) {
  if (formatKey === 'ROUND_ROBIN' || formatKey === 'DOUBLE_ELIM') {
    return [4, 6, 8, 10, 12, 16];
  }
  return [8, 12, 16, 24, 32, 48, 64];
}

function getRecommendedSwissRounds(playerCount) {
  if (playerCount <= 8) return 3;
  if (playerCount <= 16) return 4;
  if (playerCount <= 32) return 5;
  return 6;
}

function clampTopCutSize(requestedCut, playerCount) {
  if (playerCount < 8) return 4;
  if (playerCount < 16 && requestedCut >= 16) return 8;
  return requestedCut;
}

function generateSampleRosterText(count) {
  const lines = [];
  for (let i = 1; i <= count; i++) {
    const padded = i < 10 ? '0' + String(i) : String(i);
    lines.push('陀螺手 #' + padded);
  }
  return lines.join('\n');
}

Page({
  data: {
    formatOptions: FORMAT_OPTIONS,
    cityPresets: CITY_PRESETS,
    matchFormatOptions: MATCH_FORMAT_OPTIONS,
    stadiumOptions: STADIUM_OPTIONS,

    selectedFormat: 'SWISS_TOPCUT',
    playerCountOptions: [8, 12, 16, 24, 32, 48, 64],
    playerCountIndex: 2,
    playerCount: 16,

    topCutEnabled: true,
    topCutSize: 8,
    resurrectionArmor: true,

    matchFormatIndex: 0,
    stadiumCount: 4,
    startMode: 'IMMEDIATE_DEMO',

    title: '',
    city: 'Hong Kong',
    countryCode: 'HK',
    timezone: 'Asia/Hong_Kong',
    lat: 22.3193,
    lng: 114.1694,
    venueAddress: '旺角信和中心 14/F 陀螺道場',

    sessionUser: null,
    submitting: false,
    errorText: '',
    formatSummaryText: ''
  },

  onLoad() {
    this.setData({
      sessionUser: apiClient.getSessionUser()
    });
    this.refreshSummary();
  },

  onShow() {
    this.setData({
      sessionUser: apiClient.getSessionUser()
    });
  },

  refreshSummary() {
    const d = this.data;
    const parts = [];
    if (d.selectedFormat === 'SWISS_TOPCUT') {
      const rounds = getRecommendedSwissRounds(d.playerCount);
      parts.push('瑞士輪 ' + String(rounds) + ' 輪');
      if (d.topCutEnabled) {
        parts.push('Top ' + String(d.topCutSize));
        parts.push(d.resurrectionArmor ? '復活甲勝敗分組雙敗' : '單敗淘汰含季軍戰');
      } else {
        parts.push('純瑞士輪排名');
      }
    } else if (d.selectedFormat === 'SINGLE_ELIM') {
      parts.push('直接單敗淘汰 (' + String(d.playerCount) + '人)');
      parts.push('含季軍戰');
    } else if (d.selectedFormat === 'DOUBLE_ELIM') {
      parts.push('直接雙敗淘汰 (' + String(d.playerCount) + '人)');
      parts.push('全員勝者組復活甲');
    } else if (d.selectedFormat === 'ROUND_ROBIN') {
      const rrRounds = d.playerCount % 2 === 0 ? d.playerCount - 1 : d.playerCount;
      parts.push('單循環 ' + String(rrRounds) + ' 輪');
      if (d.topCutEnabled) {
        parts.push('Top ' + String(d.topCutSize) + (d.resurrectionArmor ? ' 復活甲' : ' 單敗'));
      }
    } else if (d.selectedFormat === 'TIMED_RANKED') {
      parts.push('限時 ELO 排位池');
      parts.push('Top ' + String(d.topCutSize) + (d.resurrectionArmor ? ' 復活甲雙敗' : ' 單敗淘汰'));
    }
    this.setData({ formatSummaryText: parts.join(' · ') });
  },

  onSelectFormat(evt) {
    const nextFormat = evt.currentTarget && evt.currentTarget.dataset ? evt.currentTarget.dataset.key : '';
    if (!nextFormat) return;

    const counts = getPlayerCountsForFormat(nextFormat);
    let nextCount = this.data.playerCount;
    let nextIdx = counts.indexOf(nextCount);
    if (nextIdx === -1) {
      nextIdx = nextFormat === 'ROUND_ROBIN' ? 2 : nextFormat === 'DOUBLE_ELIM' ? 2 : 2;
      nextCount = counts[nextIdx];
    }

    const nextCut = clampTopCutSize(this.data.topCutSize, nextCount);
    const nextArmor = nextFormat === 'DOUBLE_ELIM' ? true : nextFormat === 'SINGLE_ELIM' ? false : this.data.resurrectionArmor;
    const nextTopCutEnabled = nextFormat === 'SINGLE_ELIM' || nextFormat === 'DOUBLE_ELIM' ? true : this.data.topCutEnabled;

    this.setData(
      {
        selectedFormat: nextFormat,
        playerCountOptions: counts,
        playerCountIndex: nextIdx,
        playerCount: nextCount,
        topCutSize: nextCut,
        resurrectionArmor: nextArmor,
        topCutEnabled: nextTopCutEnabled,
        errorText: ''
      },
      () => this.refreshSummary()
    );
  },

  onPlayerCountPickerChange(evt) {
    const idx = Number(evt.detail && evt.detail.value ? evt.detail.value : 0);
    const counts = this.data.playerCountOptions;
    const nextCount = counts[idx] || counts[0];
    const nextCut = clampTopCutSize(this.data.topCutSize, nextCount);
    this.setData(
      {
        playerCountIndex: idx,
        playerCount: nextCount,
        topCutSize: nextCut
      },
      () => this.refreshSummary()
    );
  },

  onSelectPlayerCountChip(evt) {
    const val = Number(evt.currentTarget && evt.currentTarget.dataset ? evt.currentTarget.dataset.count : 0);
    const idx = this.data.playerCountOptions.indexOf(val);
    if (idx === -1) return;
    const nextCut = clampTopCutSize(this.data.topCutSize, val);
    this.setData(
      {
        playerCountIndex: idx,
        playerCount: val,
        topCutSize: nextCut
      },
      () => this.refreshSummary()
    );
  },

  onToggleTopCut(evt) {
    const enabled = Boolean(evt && evt.detail ? evt.detail.value : false);
    this.setData({ topCutEnabled: enabled }, () => this.refreshSummary());
  },

  onSelectTopCutSize(evt) {
    const size = Number(evt.currentTarget && evt.currentTarget.dataset ? evt.currentTarget.dataset.size : 8);
    const clamped = clampTopCutSize(size, this.data.playerCount);
    if (clamped !== size) {
      wx.showToast({
        title: '參賽人數不足 ' + String(size) + ' 人，已調整為 Top ' + String(clamped),
        icon: 'none'
      });
    }
    this.setData({ topCutSize: clamped }, () => this.refreshSummary());
  },

  onToggleArmor(evt) {
    const enabled = Boolean(evt && evt.detail ? evt.detail.value : false);
    this.setData({ resurrectionArmor: enabled }, () => this.refreshSummary());
  },

  onMatchFormatChange(evt) {
    const idx = Number(evt.detail && evt.detail.value ? evt.detail.value : 0);
    this.setData({ matchFormatIndex: idx });
  },

  onSelectStadiumCount(evt) {
    const count = Number(evt.currentTarget && evt.currentTarget.dataset ? evt.currentTarget.dataset.count : 4);
    this.setData({ stadiumCount: count });
  },

  onSelectStartMode(evt) {
    const mode = evt.currentTarget && evt.currentTarget.dataset ? evt.currentTarget.dataset.mode : 'IMMEDIATE_DEMO';
    this.setData({ startMode: mode });
  },

  onTitleInput(evt) {
    this.setData({ title: evt && evt.detail ? String(evt.detail.value || '') : '' });
  },

  onCityInput(evt) {
    this.setData({ city: evt && evt.detail ? String(evt.detail.value || '') : '' });
  },

  onVenueInput(evt) {
    this.setData({ venueAddress: evt && evt.detail ? String(evt.detail.value || '') : '' });
  },

  onSelectCityPreset(evt) {
    const idx = Number(evt.currentTarget && evt.currentTarget.dataset ? evt.currentTarget.dataset.idx : 0);
    const preset = CITY_PRESETS[idx];
    if (!preset) return;
    this.setData({
      city: preset.city,
      countryCode: preset.countryCode,
      timezone: preset.timezone,
      lat: preset.lat,
      lng: preset.lng,
      venueAddress: preset.venue
    });
  },

  buildCreatePayload() {
    const d = this.data;
    const defaultTitle = (d.city || 'Hong Kong') + ' Beyblade X 3on3 公開賽';
    const cleanTitle = String(d.title || '').trim() || defaultTitle;
    const cleanCity = String(d.city || '').trim() || 'Hong Kong';
    const cleanVenue = String(d.venueAddress || '').trim();
    const matchFormat = MATCH_FORMAT_OPTIONS[d.matchFormatIndex]
      ? MATCH_FORMAT_OPTIONS[d.matchFormatIndex].key
      : '3ON3_4_7';

    const playerCount = d.playerCount;
    const effectiveCut = clampTopCutSize(d.topCutSize, playerCount);

    let entryStage = 'SWISS_TO_TOPCUT';
    let swissRounds = getRecommendedSwissRounds(playerCount);
    let topCutFormat = 'SPLIT_START_DE';
    let topCutUpperCount = Math.floor(effectiveCut / 2);
    let topCutLowerCount = Math.floor(effectiveCut / 2);
    let includeThirdPlace = false;

    if (d.selectedFormat === 'SINGLE_ELIM') {
      entryStage = 'DIRECT_ELIM';
      swissRounds = 0;
      topCutFormat = 'SINGLE_ELIM';
      topCutUpperCount = playerCount;
      topCutLowerCount = 0;
      includeThirdPlace = playerCount >= 4;
    } else if (d.selectedFormat === 'DOUBLE_ELIM') {
      entryStage = 'DIRECT_ELIM';
      swissRounds = 0;
      topCutFormat = 'DOUBLE_ELIM';
      topCutUpperCount = playerCount;
      topCutLowerCount = 0;
      includeThirdPlace = false;
    } else if (d.selectedFormat === 'ROUND_ROBIN') {
      entryStage = 'ROUND_ROBIN';
      swissRounds = 0;
      if (d.topCutEnabled && d.resurrectionArmor) {
        topCutFormat = 'SPLIT_START_DE';
        topCutUpperCount = Math.floor(effectiveCut / 2);
        topCutLowerCount = Math.floor(effectiveCut / 2);
      } else {
        topCutFormat = 'SINGLE_ELIM';
        topCutUpperCount = effectiveCut;
        topCutLowerCount = 0;
        includeThirdPlace = effectiveCut >= 4;
      }
    } else if (d.selectedFormat === 'TIMED_RANKED') {
      entryStage = 'TIMED_RANKED_TO_TOPCUT';
      swissRounds = 0;
      if (d.resurrectionArmor) {
        topCutFormat = 'SPLIT_START_DE';
        topCutUpperCount = Math.floor(effectiveCut / 2);
        topCutLowerCount = Math.floor(effectiveCut / 2);
      } else {
        topCutFormat = 'SINGLE_ELIM';
        topCutUpperCount = effectiveCut;
        topCutLowerCount = 0;
        includeThirdPlace = effectiveCut >= 4;
      }
    } else {
      // SWISS_TOPCUT
      entryStage = 'SWISS_TO_TOPCUT';
      swissRounds = getRecommendedSwissRounds(playerCount);
      if (d.topCutEnabled && d.resurrectionArmor) {
        topCutFormat = 'SPLIT_START_DE';
        topCutUpperCount = Math.floor(effectiveCut / 2);
        topCutLowerCount = Math.floor(effectiveCut / 2);
      } else {
        topCutFormat = 'SINGLE_ELIM';
        topCutUpperCount = effectiveCut;
        topCutLowerCount = 0;
        includeThirdPlace = effectiveCut >= 4;
      }
    }

    // DIRECT_ELIM creates bracket cleanly via REGISTRATION_OPEN -> bulkAdd -> startTournament
    const apiStartMode =
      entryStage === 'DIRECT_ELIM' ? 'REGISTRATION_OPEN' : d.startMode;

    return {
      apiStartMode: apiStartMode,
      wantsImmediateDirectElim: entryStage === 'DIRECT_ELIM' && d.startMode === 'IMMEDIATE_DEMO',
      wantsImmediateTimedRanked:
        entryStage === 'TIMED_RANKED_TO_TOPCUT' && d.startMode === 'IMMEDIATE_DEMO',
      payload: {
        name: cleanTitle,
        city: cleanCity,
        countryCode: d.countryCode || 'HK',
        timezone: d.timezone || 'Asia/Hong_Kong',
        venueAddress: cleanVenue || undefined,
        lat: d.lat,
        lng: d.lng,
        stadiumCount: d.stadiumCount,
        playerCount: playerCount,
        seatCap: playerCount,
        swissRounds: swissRounds,
        entryStage: entryStage,
        matchFormat: matchFormat,
        topCutFormat: topCutFormat,
        topCutUpperCount: topCutUpperCount,
        topCutLowerCount: topCutLowerCount,
        grandFinalsPolicy: 'BRACKET_RESET',
        advantageType: 'POINT_PLUS_ONE',
        includeThirdPlace: includeThirdPlace,
        deckVisibility: 'CLOSED_SWISS_OPEN_TOPCUT',
        startMode: apiStartMode,
        visibility: 'PUBLIC_GLOBE'
      }
    };
  },

  onSubmitHost() {
    if (this.data.submitting) return;
    this.setData({ submitting: true, errorText: '' });

    const plan = this.buildCreatePayload();
    const self = this;

    apiClient
      .ensureAuthenticated({ fallbackRole: 'organizer' })
      .then(function (authRes) {
        const user = (authRes && authRes.user) || apiClient.getSessionUser();
        const app = getApp();
        if (app && typeof app.setSessionUser === 'function') {
          app.setSessionUser(user);
        }
        self.setData({ sessionUser: user });
        return apiClient.createTournament(plan.payload);
      })
      .then(function (created) {
        const tournamentId =
          (created && created.id) ||
          (created && created.tournament && created.tournament.id) ||
          '';
        const joinCode =
          (created && created.joinCode) ||
          (created && created.tournament && created.tournament.joinCode) ||
          '';

        if (!tournamentId) {
          return Promise.reject(new Error('伺服器未回傳賽事 ID'));
        }

        let postChain = Promise.resolve();
        if (plan.wantsImmediateDirectElim) {
          const sampleText = generateSampleRosterText(self.data.playerCount);
          postChain = apiClient
            .bulkAddPlayers(tournamentId, sampleText, { autoCheckIn: true })
            .then(function () {
              return apiClient.startTournament(tournamentId, {
                requireCheckedIn: false,
                autoFillMissingDecksForDemo: true
              });
            });
        } else if (plan.wantsImmediateTimedRanked) {
          postChain = apiClient.matchmakeTimedRanked(tournamentId, {}).catch(function () {
            return null;
          });
        }

        return postChain.then(function () {
          return { tournamentId: tournamentId, joinCode: joinCode };
        });
      })
      .then(function (nav) {
        self.setData({ submitting: false });
        wx.showToast({
          title: '賽事建立成功！',
          icon: 'success'
        });
        const targetUrl =
          '/pages/tournament/tournament?id=' +
          encodeURIComponent(nav.tournamentId) +
          (nav.joinCode ? '&code=' + encodeURIComponent(nav.joinCode) : '');
        wx.navigateTo({ url: targetUrl });
      })
      .catch(function (err) {
        self.setData({
          submitting: false,
          errorText: err && err.message ? err.message : '開賽失敗，請確認網路與登入狀態'
        });
      });
  }
});
