import { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Crosshair, MapPin, NavigationArrow } from '@phosphor-icons/react';
import { useTheme, type ResolvedTheme } from '../../lib/theme.tsx';
import type {
  SparringBeacon,
  StoreGeoJsonFeature,
  StoreGeoJsonFeatureCollection,
  StoreListing,
} from '../../lib/types.ts';

export interface StoreStreetMapProps {
  mode: 'stores' | 'sparring';
  stores: StoreListing[];
  geojson?: StoreGeoJsonFeatureCollection | null;
  beacons: SparringBeacon[];
  selectedId: string | null;
  focusTarget: { lng: number; lat: number; zoom: number; seq: number } | null;
  onSelectStore: (storeId: string) => void;
  onSelectBeacon: (beaconId: string) => void;
  pickerMode?: boolean;
  pickedCoords?: { lat: number; lng: number };
  onPickCoords?: (coords: { lat: number; lng: number }) => void;
}

export interface StorePinPickerMapProps {
  lat: number;
  lng: number;
  zoom?: number;
  focusSeq?: number;
  onChange: (coords: { lat: number; lng: number }) => void;
}

interface HoverSummary {
  kind: 'cluster' | 'store' | 'beacon';
  title: string;
  subtitle: string;
}

const SOURCE_STORES = 'stores-source';
const SOURCE_BEACONS = 'beacons-source';

const LAYER_CLUSTERS_HALO = 'clusters-halo';
const LAYER_CLUSTERS = 'clusters';
const LAYER_CLUSTER_COUNT = 'cluster-count';
const LAYER_UNCLUSTERED_GLOW = 'unclustered-store-glow';
const LAYER_UNCLUSTERED_POINT = 'unclustered-store-point';
const LAYER_SELECTED_RING = 'selected-store-ring';

const LAYER_BEACONS_HALO = 'sparring-beacons-halo';
const LAYER_BEACONS_CORE = 'sparring-beacons-core';
const LAYER_BEACON_SELECTED_RING = 'sparring-beacon-selected-ring';

const STORE_LAYER_IDS = [
  LAYER_CLUSTERS_HALO,
  LAYER_CLUSTERS,
  LAYER_CLUSTER_COUNT,
  LAYER_UNCLUSTERED_GLOW,
  LAYER_UNCLUSTERED_POINT,
  LAYER_SELECTED_RING,
];

const DARK_VECTOR_STYLE = 'https://tiles.openfreemap.org/styles/fiord';
const LIGHT_VECTOR_STYLE = 'https://tiles.openfreemap.org/styles/positron';

function getVectorStyleForTheme(theme: ResolvedTheme): string {
  return theme === 'light' ? LIGHT_VECTOR_STYLE : DARK_VECTOR_STYLE;
}

const DARK_RASTER_FALLBACK_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
  sources: {
    osmFallback: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [
    {
      id: 'bg-canvas',
      type: 'background',
      paint: { 'background-color': '#101D33' },
    },
    {
      id: 'osm-dark-tiles',
      type: 'raster',
      source: 'osmFallback',
      minzoom: 0,
      maxzoom: 19,
      paint: {
        'raster-saturation': -0.75,
        'raster-brightness-max': 0.52,
        'raster-contrast': 0.28,
      },
    },
  ],
};

const LIGHT_RASTER_FALLBACK_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
  sources: {
    osmFallback: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [
    {
      id: 'bg-canvas',
      type: 'background',
      paint: { 'background-color': '#EDF2F9' },
    },
    {
      id: 'osm-light-tiles',
      type: 'raster',
      source: 'osmFallback',
      minzoom: 0,
      maxzoom: 19,
      paint: {
        'raster-saturation': -0.2,
      },
    },
  ],
};

function getFallbackStyleForTheme(theme: ResolvedTheme): maplibregl.StyleSpecification {
  return theme === 'light' ? LIGHT_RASTER_FALLBACK_STYLE : DARK_RASTER_FALLBACK_STYLE;
}

function synthesizeStoresGeoJson(stores: StoreListing[]): StoreGeoJsonFeatureCollection {
  const features: StoreGeoJsonFeature[] = stores.map((s) => ({
    type: 'Feature',
    id: s.storeId,
    geometry: {
      type: 'Point',
      coordinates: [s.lng, s.lat],
    },
    properties: {
      storeId: s.storeId,
      name: s.name,
      localeName: s.localeName,
      region: s.region,
      city: s.city,
      district: s.district,
      storeType: s.storeType,
      stadiumCount: s.stadiumCount,
      verificationTier: s.verificationTier ?? 'VERIFIED_ARENA',
      verifiedTier: s.verifiedTier,
      dataSource: s.dataSource ?? 'COMMUNITY_VERIFIED',
      stockVerifications: s.stockVerifications ?? 0,
      ...(s.distanceKm !== undefined ? { distanceKm: s.distanceKm } : {}),
    },
  }));

  return {
    type: 'FeatureCollection',
    metadata: {
      crs: 'WGS84',
      rfc7946Compliant: true,
      totalFeatures: features.length,
      attributions: [
        '© OpenStreetMap contributors',
        'Overture Maps Foundation',
      ],
    },
    features,
  };
}

function buildBeaconsGeoJson(beacons: SparringBeacon[]): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: 'FeatureCollection',
    features: beacons.map((b) => ({
      type: 'Feature',
      id: b.beaconId,
      geometry: {
        type: 'Point',
        coordinates: [b.lng, b.lat],
      },
      properties: {
        beaconId: b.beaconId,
        title: b.title,
        venueName: b.venueName,
        district: b.district,
        city: b.city,
        format: b.format,
        openTables: b.openTables,
      },
    })),
  };
}

function detectStyleFontStack(map: maplibregl.Map): string[] | null {
  try {
    const style = map.getStyle();
    if (!style || !style.glyphs) return null;
    for (const layer of style.layers ?? []) {
      if (layer.type === 'symbol' && layer.layout && 'text-font' in layer.layout) {
        const tf = (layer.layout as Record<string, unknown>)['text-font'];
        if (Array.isArray(tf) && tf.length > 0 && typeof tf[0] === 'string') {
          return tf as string[];
        }
      }
    }
    if (style.glyphs.includes('demotiles.maplibre.org')) {
      return ['Open Sans Semibold', 'Open Sans Regular'];
    }
    return ['Noto Sans Bold', 'Noto Sans Regular'];
  } catch {
    return null;
  }
}

function applyDarkVectorTheme(map: maplibregl.Map) {
  try {
    if (map.getLayer('background')) {
      map.setPaintProperty('background', 'background-color', '#182436');
    }
    if (map.getLayer('water')) {
      map.setPaintProperty('water', 'fill-color', '#0C1628');
    }
  } catch {
    // Keep default Fiord style colors if upstream layer ids differ
  }
}

function OsmAttributionBar({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`pointer-events-auto flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-full border border-white/12 bg-[#05070B]/88 text-[#A6B4C8] backdrop-blur-sm ${
        compact ? 'px-2.5 py-0.5 text-[10px]' : 'px-3 py-1 text-[10.5px]'
      }`}
    >
      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noopener noreferrer"
        className="hover:text-[#00D4FF] transition-colors"
      >
        © OpenStreetMap contributors
      </a>
      <span className="text-white/25">·</span>
      <a
        href="https://overturemaps.org/"
        target="_blank"
        rel="noopener noreferrer"
        className="hover:text-[#00D4FF] transition-colors"
      >
        Overture Maps Foundation
      </a>
    </div>
  );
}

export function StorePinPickerMap({
  lat,
  lng,
  zoom = 13.2,
  focusSeq = 0,
  onChange,
}: StorePinPickerMapProps) {
  const { resolvedTheme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const themeRef = useRef<ResolvedTheme>(resolvedTheme);
  themeRef.current = resolvedTheme;
  const appliedThemeRef = useRef<ResolvedTheme>(resolvedTheme);

  const initialCoordsRef = useRef({ lat, lng, zoom });
  const [liveCoords, setLiveCoords] = useState({ lat, lng });

  useEffect(() => {
    setLiveCoords({ lat, lng });
    if (markerRef.current) {
      markerRef.current.setLngLat([lng, lat]);
    }
  }, [lat, lng]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let map: maplibregl.Map | null = null;
    let marker: maplibregl.Marker | null = null;
    let switchedFallback = false;

    const createPinElement = () => {
      const wrap = document.createElement('div');
      wrap.style.width = '30px';
      wrap.style.height = '30px';
      wrap.style.borderRadius = '9999px';
      wrap.style.background = 'rgba(0, 212, 255, 0.24)';
      wrap.style.border = '2px solid #00D4FF';
      wrap.style.display = 'flex';
      wrap.style.alignItems = 'center';
      wrap.style.justifyContent = 'center';
      wrap.style.cursor = 'grab';
      wrap.style.boxShadow = '0 0 0 6px rgba(0, 212, 255, 0.18), 0 8px 20px rgba(0, 0, 0, 0.65)';

      const core = document.createElement('div');
      core.style.width = '10px';
      core.style.height = '10px';
      core.style.borderRadius = '9999px';
      core.style.background = '#F4F7FA';
      core.style.border = '2px solid #05070B';
      wrap.appendChild(core);
      return wrap;
    };

    try {
      const init = initialCoordsRef.current;
      const initTheme = themeRef.current;
      appliedThemeRef.current = initTheme;
      map = new maplibregl.Map({
        container,
        style: getVectorStyleForTheme(initTheme),
        center: [init.lng, init.lat],
        zoom: init.zoom,
        attributionControl: {
          compact: true,
          customAttribution: '© OpenStreetMap contributors · Overture Maps Foundation',
        },
      });

      mapRef.current = map;
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

      map.on('style.load', () => {
        if (!map || switchedFallback) return;
        if (themeRef.current === 'dark') {
          applyDarkVectorTheme(map);
        }
      });

      map.on('error', (ev) => {
        if (switchedFallback || !map) return;
        const status = (ev.error as { status?: number } | undefined)?.status;
        if (!map.isStyleLoaded() || status === 404 || status === 403 || status === 0) {
          switchedFallback = true;
          try {
            map.setStyle(getFallbackStyleForTheme(themeRef.current));
          } catch {
            // ignore fallback transition error
          }
        }
      });

      marker = new maplibregl.Marker({
        element: createPinElement(),
        draggable: true,
      })
        .setLngLat([init.lng, init.lat])
        .addTo(map);
      markerRef.current = marker;

      const emitPosition = (pos: maplibregl.LngLat) => {
        const nextLat = Number(pos.lat.toFixed(6));
        const nextLng = Number(pos.lng.toFixed(6));
        setLiveCoords({ lat: nextLat, lng: nextLng });
        onChangeRef.current({ lat: nextLat, lng: nextLng });
      };

      marker.on('drag', () => {
        if (!marker) return;
        const pos = marker.getLngLat();
        setLiveCoords({
          lat: Number(pos.lat.toFixed(6)),
          lng: Number(pos.lng.toFixed(6)),
        });
      });

      marker.on('dragend', () => {
        if (!marker) return;
        emitPosition(marker.getLngLat());
      });

      map.on('click', (e) => {
        if (!marker) return;
        marker.setLngLat(e.lngLat);
        emitPosition(e.lngLat);
      });
    } catch {
      // Headless WebGL unavailable fallback still preserves manual coordinates
    }

    return () => {
      marker?.remove();
      markerRef.current = null;
      mapRef.current = null;
      if (map) {
        try {
          map.remove();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || appliedThemeRef.current === resolvedTheme) return;
    appliedThemeRef.current = resolvedTheme;
    try {
      map.setStyle(getVectorStyleForTheme(resolvedTheme));
    } catch {
      // ignore style transition error
    }
  }, [resolvedTheme]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || focusSeq === 0) return;
    map.flyTo({
      center: [lng, lat],
      zoom,
      duration: 600,
      essential: true,
    });
  }, [focusSeq, lat, lng, zoom]);

  return (
    <div className="relative h-[230px] w-full overflow-hidden rounded-2xl border border-white/14 bg-[#080C14] sm:h-[250px]">
      <div ref={containerRef} className="h-full w-full" />

      <div className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-full border border-[#00D4FF]/35 bg-[#05070B]/88 px-3 py-1 text-[11px] font-semibold text-[#F4F7FA] backdrop-blur-sm">
        <Crosshair size={13} weight="bold" className="text-[#00D4FF]" />
        <span>點擊地圖或拖曳圖釘精準定位門市</span>
      </div>

      <div className="pointer-events-none absolute bottom-2 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-2">
        <OsmAttributionBar compact />
        <span className="font-mono-num rounded-full border border-white/12 bg-[#05070B]/90 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#00D4FF]">
          {liveCoords.lat.toFixed(6)}, {liveCoords.lng.toFixed(6)}
        </span>
      </div>
    </div>
  );
}

export default function StoreStreetMap(props: StoreStreetMapProps) {
  if (props.pickerMode && props.pickedCoords && props.onPickCoords) {
    return (
      <StorePinPickerMap
        lat={props.pickedCoords.lat}
        lng={props.pickedCoords.lng}
        zoom={props.focusTarget?.zoom ?? 13.2}
        focusSeq={props.focusTarget?.seq ?? 0}
        onChange={props.onPickCoords}
      />
    );
  }

  return <StoreClusterStreetMap {...props} />;
}

function StoreClusterStreetMap({
  mode,
  stores,
  geojson,
  beacons,
  selectedId,
  focusTarget,
  onSelectStore,
  onSelectBeacon,
}: StoreStreetMapProps) {
  const { resolvedTheme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const styleReadyRef = useRef(false);
  const themeRef = useRef<ResolvedTheme>(resolvedTheme);
  themeRef.current = resolvedTheme;
  const appliedThemeRef = useRef<ResolvedTheme>(resolvedTheme);
  const switchedFallbackRef = useRef(false);

  const [fallbackActive, setFallbackActive] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<HoverSummary | null>(null);

  const resolvedStoresGeoJson = useMemo<StoreGeoJsonFeatureCollection>(() => {
    if (geojson && geojson.type === 'FeatureCollection' && Array.isArray(geojson.features)) {
      return geojson;
    }
    return synthesizeStoresGeoJson(stores);
  }, [geojson, stores]);

  const resolvedBeaconsGeoJson = useMemo(() => buildBeaconsGeoJson(beacons), [beacons]);

  const storesGeoJsonRef = useRef(resolvedStoresGeoJson);
  const beaconsGeoJsonRef = useRef(resolvedBeaconsGeoJson);
  const modeRef = useRef(mode);
  const selectedIdRef = useRef(selectedId);
  const onSelectStoreRef = useRef(onSelectStore);
  const onSelectBeaconRef = useRef(onSelectBeacon);

  storesGeoJsonRef.current = resolvedStoresGeoJson;
  beaconsGeoJsonRef.current = resolvedBeaconsGeoJson;
  modeRef.current = mode;
  selectedIdRef.current = selectedId;
  onSelectStoreRef.current = onSelectStore;
  onSelectBeaconRef.current = onSelectBeacon;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let map: maplibregl.Map | null = null;

    const syncVisibilityAndSelection = (m: maplibregl.Map) => {
      const storeVis = modeRef.current === 'stores' ? 'visible' : 'none';
      for (const id of STORE_LAYER_IDS) {
        if (m.getLayer(id)) {
          m.setLayoutProperty(id, 'visibility', storeVis);
        }
      }

      if (m.getLayer(LAYER_SELECTED_RING)) {
        m.setFilter(LAYER_SELECTED_RING, [
          'all',
          ['!', ['has', 'point_count']],
          ['==', ['get', 'storeId'], selectedIdRef.current ?? '__none__'],
        ]);
      }

      if (m.getLayer(LAYER_BEACON_SELECTED_RING)) {
        m.setFilter(LAYER_BEACON_SELECTED_RING, [
          '==',
          ['get', 'beaconId'],
          selectedIdRef.current ?? '__none__',
        ]);
      }

      if (m.getLayer(LAYER_BEACONS_HALO)) {
        m.setPaintProperty(
          LAYER_BEACONS_HALO,
          'circle-radius',
          modeRef.current === 'sparring' ? 16 : 11,
        );
        m.setPaintProperty(
          LAYER_BEACONS_HALO,
          'circle-opacity',
          modeRef.current === 'sparring' ? 0.34 : 0.22,
        );
      }
      if (m.getLayer(LAYER_BEACONS_CORE)) {
        m.setPaintProperty(
          LAYER_BEACONS_CORE,
          'circle-radius',
          modeRef.current === 'sparring' ? 8 : 5.5,
        );
      }
    };

    const setupDataLayers = (m: maplibregl.Map) => {
      const isLight = themeRef.current === 'light';
      const clusterStroke = isLight ? '#FFFFFF' : '#05070B';
      const pointStroke = isLight ? '#0F172A' : '#F4F7FA';
      const verifiedColor = isLight ? '#1D4ED8' : '#38BDF8';
      const candidateColor = isLight ? '#D97706' : '#F5B942';
      const clusterTextColor = isLight ? '#FFFFFF' : '#05070B';

      if (!switchedFallbackRef.current && !isLight) {
        applyDarkVectorTheme(m);
      }

      if (!m.getSource(SOURCE_STORES)) {
        m.addSource(SOURCE_STORES, {
          type: 'geojson',
          data: storesGeoJsonRef.current as unknown as GeoJSON.FeatureCollection,
          cluster: true,
          clusterMaxZoom: 14,
          clusterRadius: 48,
        });
      } else {
        const src = m.getSource(SOURCE_STORES) as maplibregl.GeoJSONSource | undefined;
        src?.setData(storesGeoJsonRef.current as unknown as GeoJSON.FeatureCollection);
      }

      if (!m.getSource(SOURCE_BEACONS)) {
        m.addSource(SOURCE_BEACONS, {
          type: 'geojson',
          data: beaconsGeoJsonRef.current,
        });
      } else {
        const src = m.getSource(SOURCE_BEACONS) as maplibregl.GeoJSONSource | undefined;
        src?.setData(beaconsGeoJsonRef.current);
      }

      if (!m.getLayer(LAYER_CLUSTERS_HALO)) {
        m.addLayer({
          id: LAYER_CLUSTERS_HALO,
          type: 'circle',
          source: SOURCE_STORES,
          filter: ['has', 'point_count'],
          paint: {
            'circle-color': [
              'step',
              ['get', 'point_count'],
              '#00D4FF',
              15,
              '#10B981',
              50,
              '#FFB020',
            ],
            'circle-radius': [
              'step',
              ['get', 'point_count'],
              22,
              15,
              28,
              50,
              36,
            ],
            'circle-opacity': 0.24,
            'circle-blur': 0.45,
          },
        });
      }

      if (!m.getLayer(LAYER_CLUSTERS)) {
        m.addLayer({
          id: LAYER_CLUSTERS,
          type: 'circle',
          source: SOURCE_STORES,
          filter: ['has', 'point_count'],
          paint: {
            'circle-color': [
              'step',
              ['get', 'point_count'],
              verifiedColor,
              15,
              '#10B981',
              50,
              candidateColor,
            ],
            'circle-radius': [
              'step',
              ['get', 'point_count'],
              15,
              15,
              20,
              50,
              26,
            ],
            'circle-stroke-width': 2,
            'circle-stroke-color': clusterStroke,
            'circle-opacity': 0.94,
          },
        });
      }

      const fontStack = detectStyleFontStack(m);
      if (fontStack && !m.getLayer(LAYER_CLUSTER_COUNT)) {
        try {
          m.addLayer({
            id: LAYER_CLUSTER_COUNT,
            type: 'symbol',
            source: SOURCE_STORES,
            filter: ['has', 'point_count'],
            layout: {
              'text-field': ['get', 'point_count_abbreviated'],
              'text-font': fontStack,
              'text-size': 12,
              'text-allow-overlap': true,
            },
            paint: {
              'text-color': clusterTextColor,
              'text-halo-color': isLight ? 'rgba(15, 23, 42, 0.35)' : 'rgba(244, 247, 250, 0.3)',
              'text-halo-width': 0.4,
            },
          });
        } catch {
          // Gracefully skip text labels if active style cannot render symbol glyphs
        }
      }

      if (!m.getLayer(LAYER_UNCLUSTERED_GLOW)) {
        m.addLayer({
          id: LAYER_UNCLUSTERED_GLOW,
          type: 'circle',
          source: SOURCE_STORES,
          filter: ['!', ['has', 'point_count']],
          paint: {
            'circle-color': [
              'match',
              ['get', 'verificationTier'],
              'VERIFIED_ARENA',
              verifiedColor,
              candidateColor,
            ],
            'circle-radius': [
              'match',
              ['get', 'verificationTier'],
              'VERIFIED_ARENA',
              13,
              10,
            ],
            'circle-opacity': [
              'match',
              ['get', 'verificationTier'],
              'VERIFIED_ARENA',
              0.3,
              0.18,
            ],
            'circle-blur': 0.55,
          },
        });
      }

      if (!m.getLayer(LAYER_UNCLUSTERED_POINT)) {
        m.addLayer({
          id: LAYER_UNCLUSTERED_POINT,
          type: 'circle',
          source: SOURCE_STORES,
          filter: ['!', ['has', 'point_count']],
          paint: {
            'circle-color': [
              'match',
              ['get', 'verificationTier'],
              'VERIFIED_ARENA',
              verifiedColor,
              candidateColor,
            ],
            'circle-radius': [
              'match',
              ['get', 'verificationTier'],
              'VERIFIED_ARENA',
              7,
              5.5,
            ],
            'circle-stroke-width': 2,
            'circle-stroke-color': pointStroke,
          },
        });
      }

      if (!m.getLayer(LAYER_SELECTED_RING)) {
        m.addLayer({
          id: LAYER_SELECTED_RING,
          type: 'circle',
          source: SOURCE_STORES,
          filter: [
            'all',
            ['!', ['has', 'point_count']],
            ['==', ['get', 'storeId'], selectedIdRef.current ?? '__none__'],
          ],
          paint: {
            'circle-radius': 14,
            'circle-color': isLight ? 'rgba(29, 78, 216, 0.22)' : 'rgba(56, 189, 248, 0.22)',
            'circle-stroke-width': 2.5,
            'circle-stroke-color': pointStroke,
          },
        });
      }

      // Dedicated Emerald GeoJSON Layer for Live Sparring Beacons
      if (!m.getLayer(LAYER_BEACONS_HALO)) {
        m.addLayer({
          id: LAYER_BEACONS_HALO,
          type: 'circle',
          source: SOURCE_BEACONS,
          paint: {
            'circle-color': '#10B981',
            'circle-radius': modeRef.current === 'sparring' ? 16 : 11,
            'circle-opacity': modeRef.current === 'sparring' ? 0.34 : 0.22,
            'circle-blur': 0.45,
          },
        });
      }

      if (!m.getLayer(LAYER_BEACONS_CORE)) {
        m.addLayer({
          id: LAYER_BEACONS_CORE,
          type: 'circle',
          source: SOURCE_BEACONS,
          paint: {
            'circle-color': '#10B981',
            'circle-radius': modeRef.current === 'sparring' ? 8 : 5.5,
            'circle-stroke-width': 2,
            'circle-stroke-color': '#F4F7FA',
          },
        });
      }

      if (!m.getLayer(LAYER_BEACON_SELECTED_RING)) {
        m.addLayer({
          id: LAYER_BEACON_SELECTED_RING,
          type: 'circle',
          source: SOURCE_BEACONS,
          filter: ['==', ['get', 'beaconId'], selectedIdRef.current ?? '__none__'],
          paint: {
            'circle-radius': 15,
            'circle-color': 'rgba(16, 185, 129, 0.22)',
            'circle-stroke-width': 2.5,
            'circle-stroke-color': '#F4F7FA',
          },
        });
      }

      syncVisibilityAndSelection(m);
      styleReadyRef.current = true;
    };

    try {
      const initTheme = themeRef.current;
      appliedThemeRef.current = initTheme;
      switchedFallbackRef.current = false;
      map = new maplibregl.Map({
        container,
        style: getVectorStyleForTheme(initTheme),
        center: [114.1694, 22.3193],
        zoom: 4.2,
        attributionControl: {
          compact: true,
          customAttribution: '© OpenStreetMap contributors · Overture Maps Foundation',
        },
      });

      mapRef.current = map;
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

      map.on('style.load', () => {
        if (!map) return;
        setupDataLayers(map);
      });

      map.on('error', (ev) => {
        if (!map) return;
        const errMsg = ev.error?.message ?? '';
        const errStatus = (ev.error as { status?: number } | undefined)?.status;

        // If a glyph server fails after style load, gracefully drop symbol count layer rather than crashing
        if (errMsg.toLowerCase().includes('glyph') || errMsg.toLowerCase().includes('font')) {
          if (map.getLayer(LAYER_CLUSTER_COUNT)) {
            try {
              map.removeLayer(LAYER_CLUSTER_COUNT);
            } catch {
              // ignore
            }
          }
          return;
        }

        if (!switchedFallbackRef.current && (!map.isStyleLoaded() || errStatus === 404 || errStatus === 403 || errStatus === 0)) {
          switchedFallbackRef.current = true;
          styleReadyRef.current = false;
          setFallbackActive(true);
          try {
            map.setStyle(getFallbackStyleForTheme(themeRef.current));
          } catch {
            // ignore style switch error
          }
        }
      });

      // Cluster click -> smooth expansion zoom
      map.on('click', LAYER_CLUSTERS, (e) => {
        if (!map) return;
        const features = map.queryRenderedFeatures(e.point, { layers: [LAYER_CLUSTERS] });
        const clusterFeature = features[0];
        if (!clusterFeature) return;
        const clusterId = Number(clusterFeature.properties?.cluster_id);
        if (!Number.isFinite(clusterId)) return;
        const source = map.getSource(SOURCE_STORES) as maplibregl.GeoJSONSource | undefined;
        if (!source || typeof source.getClusterExpansionZoom !== 'function') return;

        const geom = clusterFeature.geometry;
        if (geom.type !== 'Point') return;
        const lng = geom.coordinates[0];
        const lat = geom.coordinates[1];
        if (typeof lng !== 'number' || typeof lat !== 'number') return;

        void source
          .getClusterExpansionZoom(clusterId)
          .then((expansionZoom) => {
            if (!map) return;
            map.easeTo({
              center: [lng, lat],
              zoom: Math.min(expansionZoom + 0.6, 16),
              duration: 550,
            });
          })
          .catch(() => {
            if (!map) return;
            map.easeTo({
              center: [lng, lat],
              zoom: Math.min(map.getZoom() + 2, 16),
              duration: 500,
            });
          });
      });

      // Unclustered store click
      map.on('click', LAYER_UNCLUSTERED_POINT, (e) => {
        const feature = e.features?.[0];
        const storeId = feature?.properties?.storeId;
        if (typeof storeId === 'string' && storeId.length > 0) {
          onSelectStoreRef.current(storeId);
        }
      });

      // Sparring beacon click
      map.on('click', LAYER_BEACONS_CORE, (e) => {
        const feature = e.features?.[0];
        const beaconId = feature?.properties?.beaconId;
        if (typeof beaconId === 'string' && beaconId.length > 0) {
          onSelectBeaconRef.current(beaconId);
        }
      });

      // Hover feedback for clusters
      map.on('mouseenter', LAYER_CLUSTERS, (e) => {
        if (!map) return;
        map.getCanvas().style.cursor = 'pointer';
        const props = e.features?.[0]?.properties;
        const count = props?.point_count_abbreviated ?? props?.point_count ?? '';
        setHoverInfo({
          kind: 'cluster',
          title: `此區域聚集 ${count} 間門市`,
          subtitle: '點擊自動放大展開細節',
        });
      });
      map.on('mouseleave', LAYER_CLUSTERS, () => {
        if (!map) return;
        map.getCanvas().style.cursor = '';
        setHoverInfo(null);
      });

      // Hover feedback for unclustered stores
      map.on('mouseenter', LAYER_UNCLUSTERED_POINT, (e) => {
        if (!map) return;
        map.getCanvas().style.cursor = 'pointer';
        const props = e.features?.[0]?.properties;
        if (props) {
          const isVerified = props.verificationTier === 'VERIFIED_ARENA';
          const stadiums = Number(props.stadiumCount ?? 0);
          const tierLabel = isVerified ? '已認證對戰館' : '待核實零售點';
          setHoverInfo({
            kind: 'store',
            title: String(props.name ?? ''),
            subtitle: `${String(props.district ?? '')} · ${tierLabel}${stadiums > 0 ? ` · ${stadiums} 盤` : ''}`,
          });
        }
      });
      map.on('mouseleave', LAYER_UNCLUSTERED_POINT, () => {
        if (!map) return;
        map.getCanvas().style.cursor = '';
        setHoverInfo(null);
      });

      // Hover feedback for sparring beacons
      map.on('mouseenter', LAYER_BEACONS_CORE, (e) => {
        if (!map) return;
        map.getCanvas().style.cursor = 'pointer';
        const props = e.features?.[0]?.properties;
        if (props) {
          setHoverInfo({
            kind: 'beacon',
            title: String(props.title ?? '即時開盤約戰'),
            subtitle: `${String(props.venueName ?? '')} · ${String(props.format ?? '3on3')} · ${String(props.openTables ?? 1)} 盤空位`,
          });
        }
      });
      map.on('mouseleave', LAYER_BEACONS_CORE, () => {
        if (!map) return;
        map.getCanvas().style.cursor = '';
        setHoverInfo(null);
      });
    } catch {
      setFallbackActive(true);
    }

    return () => {
      styleReadyRef.current = false;
      mapRef.current = null;
      if (map) {
        try {
          map.remove();
        } catch {
          // ignore cleanup error
        }
      }
    };
  }, []);

  // Hot-swap OpenFreeMap basemap when theme polarity changes (fiord <-> positron)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || appliedThemeRef.current === resolvedTheme) return;
    appliedThemeRef.current = resolvedTheme;
    switchedFallbackRef.current = false;
    styleReadyRef.current = false;
    setFallbackActive(false);
    try {
      map.setStyle(getVectorStyleForTheme(resolvedTheme));
    } catch {
      // ignore style transition error
    }
  }, [resolvedTheme]);

  // Sync GeoJSON data into live MapLibre sources without rebuilding map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    try {
      const storeSrc = map.getSource(SOURCE_STORES) as maplibregl.GeoJSONSource | undefined;
      storeSrc?.setData(resolvedStoresGeoJson as unknown as GeoJSON.FeatureCollection);
    } catch {
      // ignore if style is mid-transition
    }
  }, [resolvedStoresGeoJson]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    try {
      const beaconSrc = map.getSource(SOURCE_BEACONS) as maplibregl.GeoJSONSource | undefined;
      beaconSrc?.setData(resolvedBeaconsGeoJson);
    } catch {
      // ignore if style is mid-transition
    }
  }, [resolvedBeaconsGeoJson]);

  // Sync mode visibility and selected highlight ring
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleReadyRef.current) return;
    try {
      const storeVis = mode === 'stores' ? 'visible' : 'none';
      for (const id of STORE_LAYER_IDS) {
        if (map.getLayer(id)) {
          map.setLayoutProperty(id, 'visibility', storeVis);
        }
      }
      if (map.getLayer(LAYER_SELECTED_RING)) {
        map.setFilter(LAYER_SELECTED_RING, [
          'all',
          ['!', ['has', 'point_count']],
          ['==', ['get', 'storeId'], selectedId ?? '__none__'],
        ]);
      }
      if (map.getLayer(LAYER_BEACON_SELECTED_RING)) {
        map.setFilter(LAYER_BEACON_SELECTED_RING, [
          '==',
          ['get', 'beaconId'],
          selectedId ?? '__none__',
        ]);
      }
      if (map.getLayer(LAYER_BEACONS_HALO)) {
        map.setPaintProperty(LAYER_BEACONS_HALO, 'circle-radius', mode === 'sparring' ? 16 : 11);
        map.setPaintProperty(LAYER_BEACONS_HALO, 'circle-opacity', mode === 'sparring' ? 0.34 : 0.22);
      }
      if (map.getLayer(LAYER_BEACONS_CORE)) {
        map.setPaintProperty(LAYER_BEACONS_CORE, 'circle-radius', mode === 'sparring' ? 8 : 5.5);
      }
    } catch {
      // ignore if style is mid-transition
    }
  }, [mode, selectedId]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget) return;
    try {
      map.flyTo({
        center: [focusTarget.lng, focusTarget.lat],
        zoom: focusTarget.zoom,
        duration: 820,
        essential: true,
      });
    } catch {
      // ignore
    }
  }, [focusTarget]);

  const featureCount = resolvedStoresGeoJson.features.length;

  return (
    <div className="relative h-[460px] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#080C14] sm:h-[560px]">
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-left Status & Legend HUD */}
      <div className="pointer-events-none absolute left-3 top-3 flex max-w-[calc(100%-64px)] flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-[#05070B]/88 px-3 py-1 text-[11px] font-semibold text-[#F4F7FA] backdrop-blur-sm">
          <NavigationArrow size={12} weight="fill" className="text-[#00D4FF]" />
          <span>
            {mode === 'stores'
              ? `聚合街道地圖 · ${featureCount} 個據點`
              : `即時開盤地圖 · ${beacons.length} 場約戰`}
          </span>
          {fallbackActive && <span className="text-[#6E7E94]">· 街道底圖</span>}
        </div>

        <div className="hidden sm:inline-flex items-center gap-3 rounded-full border border-white/10 bg-[#05070B]/82 px-3 py-1 text-[11px] text-[#A6B4C8] backdrop-blur-sm">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#00D4FF] shadow-[0_0_8px_#00D4FF]" />
            已認證對戰館
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#FFB020]" />
            待核實零售點
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[#10B981] shadow-[0_0_8px_#10B981]" />
            即時開盤約戰
          </span>
        </div>
      </div>

      {/* Hover Preview Pill */}
      {hoverInfo && (
        <div className="pointer-events-none absolute bottom-11 left-3 z-10 max-w-xs rounded-2xl border border-white/14 bg-[#0B0F17]/94 px-3.5 py-2 shadow-xl backdrop-blur-md">
          <div className="flex items-center gap-1.5 text-xs font-bold text-[#F4F7FA]">
            <MapPin
              size={13}
              weight="fill"
              className={
                hoverInfo.kind === 'beacon'
                  ? 'text-[#10B981]'
                  : hoverInfo.kind === 'cluster'
                    ? 'text-[#FFB020]'
                    : 'text-[#00D4FF]'
              }
            />
            <span className="truncate">{hoverInfo.title}</span>
          </div>
          <div className="mt-0.5 truncate text-[11px] text-[#A6B4C8]">{hoverInfo.subtitle}</div>
        </div>
      )}

      {/* Mandatory Visible OSM / Overture Attribution Footer */}
      <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 flex items-end justify-between gap-2">
        <OsmAttributionBar />
      </div>
    </div>
  );
}
