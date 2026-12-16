const { GLOBAL_TOURNAMENTS_200 } = require('../../data/tournaments-200');
const { wgs84ToGcj02 } = require('../../utils/crs');
const { clusterTournamentPins } = require('../../utils/cluster');
const { createWebGlGlobeController } = require('../../utils/webgl-globe');
const { createSyncResumeController } = require('../../utils/sync-resume');

Page({
  data: {
    viewMode: 'GLOBE',
    rendererMode: 'WEBGL',
    xrSupported: false,
    filter: 'ALL',
    totalPins: GLOBAL_TOURNAMENTS_200.length,
    clusters: [],
    syncStatusText: 'Cursor #0 live',
    mapCenterLng: 114.1694,
    mapCenterLat: 22.3193,
    mapScale: 12,
    mapMarkers: [],
    activeRegionLabel: 'Hong Kong',
    activeDatum: 'WGS84',
    activeShiftMeters: '0.0',
    selectedVenue: null
  },

  onLoad() {
    const xrSupported = typeof wx !== 'undefined' && typeof wx.canIUse === 'function'
      ? wx.canIUse('xr-frame')
      : false;
    this.setData({ xrSupported });

    this.touchStart = null;
    this.touchMoved = false;
    this.globeController = null;
    this.syncController = createSyncResumeController({
      dryRun: true,
      onStateUpdate: (state) => {
        this.setData({ syncStatusText: state.statusText });
      }
    });
    this.syncController.start();
    this.recomputeClusters();
  },

  onReady() {
    if (this.data.viewMode === 'GLOBE' && this.data.rendererMode === 'WEBGL') {
      this.mountWebGlGlobe();
    }
  },

  onUnload() {
    if (this.globeController) {
      this.globeController.destroy();
      this.globeController = null;
    }
    if (this.syncController) {
      this.syncController.stop();
    }
  },

  getFilteredPins() {
    const f = this.data.filter;
    if (f === 'LIVE') {
      return GLOBAL_TOURNAMENTS_200.filter(function (p) {
        return p.status === 'LIVE_PULSING';
      });
    }
    if (f === 'SHOP') {
      return GLOBAL_TOURNAMENTS_200.filter(function (p) {
        return p.trustTier === 'TIER_2_OFFICIAL_SHOP';
      });
    }
    return GLOBAL_TOURNAMENTS_200;
  },

  recomputeClusters() {
    const pins = this.getFilteredPins();
    const clusters = clusterTournamentPins(pins, 3.2);
    this.setData({ clusters, totalPins: pins.length });
    if (this.globeController) {
      this.globeController.setClusters(clusters);
    }
  },

  mountWebGlGlobe() {
    const query = wx.createSelectorQuery().in(this);
    query
      .select('#globeCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res || !res[0] || !res[0].node) return;
        const canvas = res[0].node;
        const width = res[0].width || 375;
        const height = res[0].height || 520;
        const sys = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
        const dpr = sys && sys.pixelRatio ? Math.min(2, sys.pixelRatio) : 2;
        if (this.globeController) {
          this.globeController.destroy();
        }
        this.globeController = createWebGlGlobeController(canvas, width, height, dpr);
        this.globeController.setClusters(this.data.clusters);
      });
  },

  onFilterTap(evt) {
    const filter = evt.currentTarget.dataset.filter;
    this.setData({ filter }, () => {
      this.recomputeClusters();
    });
  },

  toggleRenderer() {
    const next = this.data.rendererMode === 'WEBGL' ? 'XR_FRAME' : 'WEBGL';
    if (next === 'XR_FRAME' && this.globeController) {
      this.globeController.destroy();
      this.globeController = null;
    }
    this.setData({ rendererMode: next }, () => {
      if (next === 'WEBGL') {
        this.mountWebGlGlobe();
      }
    });
  },

  switchToGlobe() {
    if (this.data.viewMode === 'GLOBE') return;
    this.setData({ viewMode: 'GLOBE' }, () => {
      if (this.data.rendererMode === 'WEBGL') {
        this.mountWebGlGlobe();
      }
    });
  },

  switchToMap() {
    if (this.data.viewMode === 'MAP') return;
    const target = this.data.clusters[0];
    if (target) {
      this.handoffClusterToNativeMap(target);
    }
  },

  onGlobeTouchStart(evt) {
    const t = evt.touches && evt.touches[0];
    if (!t) return;
    this.touchStart = { x: t.x, y: t.y };
    this.touchMoved = false;
  },

  onGlobeTouchMove(evt) {
    const t = evt.touches && evt.touches[0];
    if (!t || !this.touchStart || !this.globeController) return;
    const dx = t.x - this.touchStart.x;
    const dy = t.y - this.touchStart.y;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      this.touchMoved = true;
    }
    this.globeController.applyDrag(dx, dy);
    this.touchStart = { x: t.x, y: t.y };
  },

  onGlobeTouchEnd() {
    if (!this.touchMoved && this.touchStart && this.globeController) {
      const hit = this.globeController.pickClusterAt(this.touchStart.x, this.touchStart.y);
      if (hit) {
        this.handoffClusterToNativeMap(hit);
      }
    }
    this.touchStart = null;
  },

  onXrClusterSelect(evt) {
    const clusterId = evt.detail && evt.detail.clusterId;
    const found = this.data.clusters.find(function (c) {
      return c.clusterId === clusterId;
    });
    if (found) {
      this.handoffClusterToNativeMap(found);
    }
  },

  onHubChipTap(evt) {
    const clusterId = evt.currentTarget.dataset.clusterId;
    const found = this.data.clusters.find(function (c) {
      return c.clusterId === clusterId;
    });
    if (found) {
      this.handoffClusterToNativeMap(found);
    }
  },

  /**
   * Progressive Dual-Layer handoff: converts canonical WGS-84 coordinates into GCJ-02
   * strictly inside Mainland China before passing markers to native WeChat `<map>`.
   */
  handoffClusterToNativeMap(cluster) {
    if (this.globeController) {
      this.globeController.destroy();
      this.globeController = null;
    }

    const centerConverted = wgs84ToGcj02(cluster.lng, cluster.lat);
    const markers = [];
    for (let i = 0; i < cluster.pins.length; i++) {
      const pin = cluster.pins[i];
      const converted = wgs84ToGcj02(pin.lng, pin.lat);
      markers.push({
        id: i + 1,
        pinId: pin.id,
        longitude: converted.lng,
        latitude: converted.lat,
        title: pin.name,
        width: 24,
        height: 24,
        callout: {
          content: pin.name + ' (' + pin.checkedInPlayers + '/' + pin.maxPlayers + ')',
          color: '#f8fafc',
          bgColor: '#0f172a',
          padding: 6,
          borderRadius: 6,
          display: 'BYCLICK'
        }
      });
    }

    this.activePins = cluster.pins;
    this.setData({
      viewMode: 'MAP',
      mapCenterLng: centerConverted.lng,
      mapCenterLat: centerConverted.lat,
      mapScale: 12,
      mapMarkers: markers,
      activeRegionLabel: cluster.primaryCity + ' (' + cluster.isoCountry + ')',
      activeDatum: centerConverted.datum,
      activeShiftMeters: centerConverted.shiftMeters.toFixed(1),
      selectedVenue: cluster.pins[0] || null
    });
  },

  onMarkerTap(evt) {
    const markerId = evt.detail && evt.detail.markerId;
    if (!this.activePins || !markerId) return;
    const pin = this.activePins[markerId - 1];
    if (pin) {
      this.setData({ selectedVenue: pin });
    }
  }
});
