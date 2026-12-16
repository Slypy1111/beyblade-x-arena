const { latLngToCartesian } = require('../../utils/webgl-globe');

Component({
  properties: {
    clusters: {
      type: Array,
      value: [],
      observer: 'syncBeacons'
    }
  },

  data: {
    beacons: []
  },

  methods: {
    handleReady(evt) {
      this.scene = evt.detail.value;
      this.syncBeacons(this.properties.clusters);
    },

    syncBeacons(clusters) {
      const list = Array.isArray(clusters) ? clusters : [];
      const beacons = [];
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        const xyz = latLngToCartesian(c.lng, c.lat, 1.09);
        const s = Math.min(0.085, 0.032 + Math.sqrt(c.count) * 0.011).toFixed(3);
        beacons.push({
          clusterId: c.clusterId,
          liveCount: c.liveCount,
          posAttr: xyz[0].toFixed(3) + ' ' + xyz[1].toFixed(3) + ' ' + xyz[2].toFixed(3),
          scaleAttr: s + ' ' + s + ' ' + s
        });
      }
      this.setData({ beacons });
    },

    handleBeaconTap(evt) {
      const clusterId = evt.currentTarget && evt.currentTarget.dataset
        ? evt.currentTarget.dataset.clusterId
        : '';
      if (clusterId) {
        this.triggerEvent('selectcluster', { clusterId });
      }
    }
  }
});
