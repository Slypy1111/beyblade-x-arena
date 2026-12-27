import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowsClockwise,
  Minus,
  Pause,
  Play,
  Plus,
} from '@phosphor-icons/react';
import type { GlobeEventPin } from '../../lib/types.ts';
import { useI18n, type AppLocale } from '../../lib/i18n.tsx';
import { normalizeGlobeBeacons, type GlobeHubBeacon } from './globeBeacons.ts';

const GLOBE_HUD_COPY: Record<
  AppLocale,
  {
    zoomIn: string;
    zoomOut: string;
    resetView: string;
    resumeSpin: string;
    pauseSpin: string;
    hint: string;
  }
> = {
  'zh-HK': {
    zoomIn: '放大地球',
    zoomOut: '縮小地球',
    resetView: '重置視角',
    resumeSpin: '恢復自轉',
    pauseSpin: '暫停自轉',
    hint: '滾輪縮放地球 · 點擊光點看實況 · 移開捲動頁面',
  },
  'zh-TW': {
    zoomIn: '放大地球',
    zoomOut: '縮小地球',
    resetView: '重設視角',
    resumeSpin: '恢復自轉',
    pauseSpin: '暫停自轉',
    hint: '滾輪縮放地球 · 點擊光點看賽況 · 移開捲動頁面',
  },
  'zh-CN': {
    zoomIn: '放大地球',
    zoomOut: '缩小地球',
    resetView: '重置视角',
    resumeSpin: '恢复自转',
    pauseSpin: '暂停自转',
    hint: '滚轮缩放地球 · 点击光点看实况 · 移开滚动页面',
  },
  en: {
    zoomIn: 'Zoom in globe',
    zoomOut: 'Zoom out globe',
    resetView: 'Reset globe view',
    resumeSpin: 'Resume orbit',
    pauseSpin: 'Pause orbit',
    hint: 'Scroll to zoom globe · Click beacon for live event · Move away to scroll page',
  },
  ja: {
    zoomIn: '地球儀を拡大',
    zoomOut: '地球儀を縮小',
    resetView: '視点をリセット',
    resumeSpin: '回転を再開',
    pauseSpin: '回転を一時停止',
    hint: 'ホイールで拡大縮小 · 光点クリックで実況へ · 外へ移動でページスクロール',
  },
  th: {
    zoomIn: 'ซูมเข้าลูกโลก',
    zoomOut: 'ซูมออกลูกโลก',
    resetView: 'รีเซ็ตมุมมอง',
    resumeSpin: 'หมุนต่อ',
    pauseSpin: 'หยุดหมุน',
    hint: 'เลื่อนเพื่อซูมลูกโลก · แตะจุดแสงดูแข่งสด · เลื่อนออกเพื่อเลื่อนหน้า',
  },
};

export type { GlobeHubBeacon };

interface ThreeSpaceGlobeProps {
  pins: GlobeEventPin[];
  selectedId: string | null;
  drawerOpen?: boolean;
  onSelectBeacon: (beacon: GlobeHubBeacon) => void;
  onReady?: () => void;
}

const ARC_COORDS: Array<{
  from: [number, number];
  to: [number, number];
  loft: number;
  colA: number;
  colB: number;
}> = [
  { from: [22.3193, 114.1694], to: [35.6984, 139.7731], loft: 0.25, colA: 0xffb020, colB: 0x00d4ff },
  { from: [22.3193, 114.1694], to: [25.0478, 121.517], loft: 0.14, colA: 0xffb020, colB: 0x00d4ff },
  { from: [22.3193, 114.1694], to: [13.7445, 100.5302], loft: 0.18, colA: 0x00d4ff, colB: 0x67e8f9 },
  { from: [22.3193, 114.1694], to: [1.3521, 103.8198], loft: 0.22, colA: 0x00d4ff, colB: 0x38bdf8 },
  { from: [35.6984, 139.7731], to: [37.5563, 126.9236], loft: 0.14, colA: 0xffb020, colB: 0x38bdf8 },
  { from: [35.6984, 139.7731], to: [-33.8688, 151.2093], loft: 0.36, colA: 0x00d4ff, colB: 0x38bdf8 },
  { from: [35.6984, 139.7731], to: [34.0522, -118.2437], loft: 0.44, colA: 0x00d4ff, colB: 0xffb020 },
  { from: [22.3193, 114.1694], to: [51.5072, -0.1276], loft: 0.48, colA: 0x00d4ff, colB: 0x60a5fa },
];

const R_MIN = 1.38;
const R_MAX = 3.6;
const ORIGIN = new THREE.Vector3(0, 0, 0);
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const DEG2RAD = Math.PI / 180;

function latLngToVec3(lat: number, lng: number, radius = 1.0): THREE.Vector3 {
  const phi = (90 - lat) * DEG2RAD;
  const theta = (lng + 180) * DEG2RAD;
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

/**
 * Computes an upright (zero-roll) quaternion rotating Earth so (lat, lng) faces +Z camera.
 */
function buildTargetQuaternionForLatLng(lat: number, lng: number): THREE.Quaternion {
  const theta = (lng + 180) * DEG2RAD;
  const yaw = Math.PI / 2 - theta;
  const pitch = THREE.MathUtils.clamp(lat * DEG2RAD, -1.12, 1.12);
  const qYaw = new THREE.Quaternion().setFromAxisAngle(Y_AXIS, yaw);
  const qPitch = new THREE.Quaternion().setFromAxisAngle(X_AXIS, pitch);
  return qPitch.multiply(qYaw);
}

interface HoverTooltipState {
  beacon: GlobeHubBeacon;
  x: number;
  y: number;
}

interface BeaconVisualRecord {
  beacon: GlobeHubBeacon;
  localPos: THREE.Vector3;
  dot: THREE.Mesh;
  hitMesh: THREE.Mesh;
  ring: THREE.Mesh;
  activeHalo: THREE.Mesh;
  baseScale: number;
  phase: number;
}

interface GlobeRuntimeControls {
  zoomByFactor: (factor: number) => void;
  resetView: () => void;
  flyToLatLng: (lat: number, lng: number, targetR?: number) => void;
  syncBeacons: (beacons: GlobeHubBeacon[], selectedId: string | null) => void;
  setManualPaused: (paused: boolean) => void;
  markInteraction: () => void;
}

function matchesSelectedId(beacon: GlobeHubBeacon, selectedId: string | null): boolean {
  if (!selectedId) return false;
  return beacon.id === selectedId || beacon.tournamentId === selectedId;
}

export default function ThreeSpaceGlobe({
  pins,
  selectedId,
  drawerOpen = false,
  onSelectBeacon,
  onReady,
}: ThreeSpaceGlobeProps) {
  const { locale } = useI18n();
  const hudCopy = GLOBE_HUD_COPY[locale] ?? GLOBE_HUD_COPY['zh-HK'];
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onSelectRef = useRef(onSelectBeacon);
  const onReadyRef = useRef(onReady);
  const selectedIdRef = useRef<string | null>(selectedId);
  const drawerOpenRef = useRef<boolean>(drawerOpen);
  const runtimeRef = useRef<GlobeRuntimeControls | null>(null);
  const lastFlownIdRef = useRef<string | null>(null);
  const webglInitCountRef = useRef<number>(0);

  const [manualPaused, setManualPaused] = useState(false);
  const [zoomPct, setZoomPct] = useState(35);
  const [hoverTooltip, setHoverTooltip] = useState<HoverTooltipState | null>(null);

  const beacons = normalizeGlobeBeacons(pins);
  const beaconsRef = useRef<GlobeHubBeacon[]>(beacons);

  onSelectRef.current = onSelectBeacon;
  onReadyRef.current = onReady;
  selectedIdRef.current = selectedId;
  drawerOpenRef.current = drawerOpen;
  beaconsRef.current = beacons;

  // Single WebGL Lifecycle (StrictMode-safe deferred init + forceContextLoss cleanup; NEVER tears down on pins/selectedId updates!)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let cancelled = false;
    let cleanupWebGL: (() => void) | null = null;

    const initWebGL = () => {
      if (cancelled) return;

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: true,
          powerPreference: 'high-performance',
        });
      } catch {
        return;
      }

      webglInitCountRef.current += 1;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(dpr);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.14;
      renderer.setClearColor(0x05070b, 0);

      const canvas = renderer.domElement;
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.display = 'block';
      canvas.style.touchAction = 'pan-y';
      canvas.dataset.webglInitCount = String(webglInitCountRef.current);
      container.innerHTML = '';
      container.appendChild(canvas);

    const scene = new THREE.Scene();
    // Calibrated FOV 42° + near 0.05 so r ∈ [1.38, 3.60] never clips Earth or halo!
    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.05, 100);

    const getDefaultRadius = (w: number) => (w >= 1024 ? 2.95 : w >= 768 ? 3.2 : 3.45);
    let viewWidth = container.clientWidth || window.innerWidth;
    let viewHeight = container.clientHeight || window.innerHeight;
    let currentRadius = getDefaultRadius(viewWidth);
    let targetRadius = currentRadius;
    canvas.dataset.cameraRadius = currentRadius.toFixed(3);
    canvas.dataset.spinState = 'IDLE_SPIN';
    let currentOffsetX = viewWidth >= 1024 ? -0.17 * viewWidth : 0;
    let currentOffsetY = viewWidth < 768 ? -0.08 * viewHeight : 0;

    camera.position.set(0, 0, currentRadius);
    camera.lookAt(ORIGIN);

    // 1. GPU 2,200-star twinkling deep-space starfield
    const starCount = 2200;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const starSizes = new Float32Array(starCount);
    const starPhases = new Float32Array(starCount);

    let seed = 20260711;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < starCount; i++) {
      const u = rand();
      const v = rand();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const r = 12 + rand() * 16;
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = -Math.abs(r * Math.sin(phi) * Math.sin(theta)) - 2.2;

      const tint = rand();
      const col =
        tint < 0.24
          ? new THREE.Color(0x9ad8ff)
          : tint < 0.36
            ? new THREE.Color(0xffe2b8)
            : new THREE.Color(0xe6f0ff);
      const lum = 0.4 + Math.pow(rand(), 1.8) * 0.6;
      starColors[i * 3] = col.r * lum;
      starColors[i * 3 + 1] = col.g * lum;
      starColors[i * 3 + 2] = col.b * lum;
      starSizes[i] = 2.1 + Math.pow(rand(), 2.8) * 5.6;
      starPhases[i] = rand() * Math.PI * 2;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhases, 1));

    const starMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
      uniforms: {
        uTime: { value: 0 },
        uDpr: { value: dpr },
      },
      vertexShader: `
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime;
        uniform float uDpr;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vColor = color;
          vTwinkle = 0.65 + 0.35 * sin(uTime * 1.4 + aPhase);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uDpr * (14.5 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float glow = pow(1.0 - d * 2.0, 2.2) * vTwinkle;
          gl_FragColor = vec4(vColor, glow);
        }
      `,
    });
    const starPoints = new THREE.Points(starGeo, starMat);
    scene.add(starPoints);

    // 2. Origin-centered Earth Group (orientation managed via Quaternion for geodesic slerp!)
    const earthGroup = new THREE.Group();
    // Default framing centers on East Asia / HK / Tokyo / Taipei (lat 20°, lng 122°)
    const defaultQuaternion = buildTargetQuaternionForLatLng(20, 122);
    earthGroup.quaternion.copy(defaultQuaternion);
    scene.add(earthGroup);

    const beaconsGroup = new THREE.Group();
    earthGroup.add(beaconsGroup);

    const sunDir = new THREE.Vector3(1.15, 0.36, -0.32).normalize();
    const disposables: Array<{ dispose: () => void }> = [starGeo, starMat];
    const beaconDisposables: Array<{ dispose: () => void }> = [];
    const textures: THREE.Texture[] = [];
    const arcPulseMaterials: THREE.ShaderMaterial[] = [];

    // 3. Static Great-Circle Orbital Arcs
    ARC_COORDS.forEach((arc, arcIdx) => {
      const v0 = latLngToVec3(arc.from[0], arc.from[1], 1.014);
      const v3 = latLngToVec3(arc.to[0], arc.to[1], 1.014);
      const chordDist = v0.distanceTo(v3);
      const altitude = 1.0 + arc.loft + chordDist * 0.14;

      const c1 = v0.clone().lerp(v3, 0.32).normalize().multiplyScalar(altitude);
      const c2 = v0.clone().lerp(v3, 0.68).normalize().multiplyScalar(altitude);

      const curve = new THREE.CubicBezierCurve3(v0, c1, c2, v3);
      const pts = curve.getPoints(64);
      const progress = new Float32Array(pts.length);
      for (let i = 0; i < pts.length; i++) {
        progress[i] = i / (pts.length - 1);
      }

      const arcGeo = new THREE.BufferGeometry().setFromPoints(pts);
      arcGeo.setAttribute('aProgress', new THREE.BufferAttribute(progress, 1));

      const arcMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uOffset: { value: arcIdx * 0.37 },
          uColorA: { value: new THREE.Color(arc.colA) },
          uColorB: { value: new THREE.Color(arc.colB) },
        },
        vertexShader: `
          attribute float aProgress;
          varying float vProgress;
          void main() {
            vProgress = aProgress;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uOffset;
          uniform vec3 uColorA;
          uniform vec3 uColorB;
          varying float vProgress;
          void main() {
            float head = fract(uTime * 0.22 + uOffset);
            float dist = abs(vProgress - head);
            float pulse = exp(-dist * 14.0);
            float arcMask = sin(vProgress * 3.14159265);
            vec3 col = mix(uColorA, uColorB, vProgress);
            float alpha = (0.20 + 0.78 * pulse) * smoothstep(0.0, 0.12, arcMask);
            gl_FragColor = vec4(col * (0.9 + pulse * 1.4), alpha);
          }
        `,
      });
      const arcLine = new THREE.Line(arcGeo, arcMat);
      earthGroup.add(arcLine);
      arcPulseMaterials.push(arcMat);
      disposables.push(arcGeo, arcMat);
    });

    // 4. Dynamic Beacons Group (rebuilt in-place when pins hydrate, zero WebGL teardown!)
    let beaconRecords: BeaconVisualRecord[] = [];
    let hitMeshes: THREE.Mesh[] = [];

    const clearBeacons = () => {
      while (beaconsGroup.children.length > 0) {
        beaconsGroup.remove(beaconsGroup.children[0]!);
      }
      for (const item of beaconDisposables) item.dispose();
      beaconDisposables.length = 0;
      beaconRecords = [];
      hitMeshes = [];
    };

    const syncBeacons = (list: GlobeHubBeacon[], activeId: string | null) => {
      clearBeacons();
      const unitHitGeo = new THREE.SphereGeometry(1.0, 12, 12);
      beaconDisposables.push(unitHitGeo);

      for (let i = 0; i < list.length; i++) {
        const b = list[i]!;
        const isSelected = matchesSelectedId(b, activeId);
        const pos = latLngToVec3(b.lat, b.lng, 1.015);
        const normal = pos.clone().normalize();
        const color = isSelected ? 0x00f0ff : b.live ? 0xffb020 : 0x00d4ff;

        const dotGeo = new THREE.SphereGeometry(
          isSelected ? 0.023 : b.live ? 0.018 : 0.012,
          16,
          16,
        );
        const dotMat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 1,
        });
        const dot = new THREE.Mesh(dotGeo, dotMat);
        dot.position.copy(pos);
        beaconsGroup.add(dot);
        beaconDisposables.push(dotGeo, dotMat);

        const hitMat = new THREE.MeshBasicMaterial({ visible: false });
        const hitMesh = new THREE.Mesh(unitHitGeo, hitMat);
        hitMesh.position.copy(pos);
        const initHitR = THREE.MathUtils.clamp(currentRadius * 0.022, 0.024, 0.072);
        hitMesh.scale.setScalar(initHitR);
        hitMesh.userData = { beacon: b };
        beaconsGroup.add(hitMesh);
        hitMeshes.push(hitMesh);
        beaconDisposables.push(hitMat);

        const ringGeo = new THREE.RingGeometry(
          b.live ? 0.024 : 0.017,
          b.live ? 0.036 : 0.024,
          32,
        );
        const ringMat = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: b.live ? 0.92 : 0.6,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.copy(latLngToVec3(b.lat, b.lng, 1.019));
        ring.quaternion.setFromUnitVectors(Z_AXIS, normal);
        beaconsGroup.add(ring);
        beaconDisposables.push(ringGeo, ringMat);

        // Selected beacon lock-on halo
        const haloGeo = new THREE.RingGeometry(0.038, 0.052, 36);
        const haloMat = new THREE.MeshBasicMaterial({
          color: 0x00f0ff,
          transparent: true,
          opacity: isSelected ? 0.95 : 0,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const activeHalo = new THREE.Mesh(haloGeo, haloMat);
        activeHalo.position.copy(latLngToVec3(b.lat, b.lng, 1.022));
        activeHalo.quaternion.setFromUnitVectors(Z_AXIS, normal);
        activeHalo.visible = isSelected;
        beaconsGroup.add(activeHalo);
        beaconDisposables.push(haloGeo, haloMat);

        beaconRecords.push({
          beacon: b,
          localPos: pos,
          dot,
          hitMesh,
          ring,
          activeHalo,
          baseScale: isSelected ? 1.2 : 1,
          phase: i * 0.67,
        });
      }
    };

    syncBeacons(beaconsRef.current, selectedIdRef.current);

    // 5. Camera Projection & ViewOffset Synchronization
    const applyCameraProjection = () => {
      const w = Math.max(1, viewWidth);
      const h = Math.max(1, viewHeight);
      camera.aspect = w / h;
      if (Math.abs(currentOffsetX) > 0.5 || Math.abs(currentOffsetY) > 0.5) {
        camera.setViewOffset(w, h, currentOffsetX, currentOffsetY, w, h);
      } else {
        camera.clearViewOffset();
      }
      camera.position.set(0, 0, currentRadius);
      camera.lookAt(ORIGIN);
    };

    const updateSize = () => {
      viewWidth = container.clientWidth || window.innerWidth;
      viewHeight = container.clientHeight || window.innerHeight;
      renderer.setSize(viewWidth, viewHeight, false);
      applyCameraProjection();
    };
    updateSize();

    const ro = new ResizeObserver(() => updateSize());
    ro.observe(container);

    // 6. Interaction State Machine (Orbit, Zoom, Pinch, Fly-To, Pause FSM)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    const tempWorldPos = new THREE.Vector3();
    const tempNormal = new THREE.Vector3();
    const tempToCam = new THREE.Vector3();
    const tempProj = new THREE.Vector3();
    const dqYaw = new THREE.Quaternion();
    const dqPitch = new THREE.Quaternion();

    let earthMesh: THREE.Mesh | null = null;
    let cloudMesh: THREE.Mesh | null = null;

    let isDragging = false;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let movedDistance = 0;
    let velYaw = 0;
    let velPitch = 0;

    // Multi-touch pinch state
    const activePointers = new Map<number, { x: number; y: number }>();
    let lastPinchDist = 0;

    // Spin pause & resume FSM
    let hoveredBeacon: GlobeHubBeacon | null = null;
    let manualPausedLocal = false;
    let lastInteractionAt = performance.now() - 5000;
    let spinRampStartAt: number | null = null;

    // Geodesic Quaternion.slerp Fly-To state (rotation + radius locked to same 750ms ease curve!)
    let flyActive = false;
    let flyStartTime = 0;
    const FLY_DURATION_MS = 750;
    const flyStartQ = new THREE.Quaternion();
    const flyTargetQ = new THREE.Quaternion();
    let flyStartRadius = currentRadius;
    let flyTargetRadius = currentRadius;

    const cancelFlight = () => {
      flyActive = false;
    };

    const markUserInteraction = () => {
      lastInteractionAt = performance.now();
      spinRampStartAt = null;
    };

    const computeZoomPercent = (r: number) =>
      Math.round(((R_MAX - r) / (R_MAX - R_MIN)) * 100);

    let lastReportedZoomPct = computeZoomPercent(currentRadius);

    const setPointerFromClient = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      return rect;
    };

    const rayIntersectsEarthDisc = (clientX: number, clientY: number): boolean => {
      setPointerFromClient(clientX, clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const distSq = raycaster.ray.distanceSqToPoint(ORIGIN);
      return distSq <= 1.22 * 1.22;
    };

    /**
     * Occlusion-culled, front-hemisphere raycast against distance-scaled hit spheres.
     * Prevents backside click-through through Earth.
     */
    const pickFrontBeacon = (clientX: number, clientY: number): {
      beacon: GlobeHubBeacon;
      screenX: number;
      screenY: number;
    } | null => {
      const rect = setPointerFromClient(clientX, clientY);
      raycaster.setFromCamera(pointerNdc, camera);

      // Measure Earth surface occlusion distance
      let earthOccludeDist = Infinity;
      if (earthMesh) {
        const earthHits = raycaster.intersectObject(earthMesh, false);
        if (earthHits.length > 0) {
          earthOccludeDist = earthHits[0]!.distance;
        }
      }

      // Filter strictly front-hemisphere hit meshes
      const frontCandidates: THREE.Mesh[] = [];
      for (const rec of beaconRecords) {
        rec.hitMesh.getWorldPosition(tempWorldPos);
        tempNormal.copy(tempWorldPos).normalize();
        tempToCam.copy(camera.position).sub(tempWorldPos).normalize();
        if (tempNormal.dot(tempToCam) > 0.08) {
          frontCandidates.push(rec.hitMesh);
        }
      }

      if (frontCandidates.length === 0) return null;
      const hits = raycaster.intersectObjects(frontCandidates, false);
      for (const h of hits) {
        // Must not be behind the Earth surface!
        if (h.distance <= earthOccludeDist + 0.08) {
          const hitBeacon = h.object.userData?.beacon as GlobeHubBeacon | undefined;
          if (hitBeacon) {
            h.object.getWorldPosition(tempProj);
            tempProj.project(camera);
            const sx = ((tempProj.x + 1) * 0.5) * rect.width;
            const sy = ((-tempProj.y + 1) * 0.5) * rect.height;
            return { beacon: hitBeacon, screenX: sx, screenY: sy };
          }
        }
      }
      return null;
    };

    const applyOrbitDelta = (deltaYaw: number, deltaPitch: number) => {
      // Apply world-Y yaw first, then world-X pitch, keeping Earth upright (zero roll)
      dqYaw.setFromAxisAngle(Y_AXIS, deltaYaw);
      earthGroup.quaternion.premultiply(dqYaw);

      if (Math.abs(deltaPitch) > 1e-6) {
        // Check current north pole tilt so we never flip upside down
        const northWorld = new THREE.Vector3(0, 1, 0).applyQuaternion(earthGroup.quaternion);
        const nextQ = earthGroup.quaternion
          .clone()
          .premultiply(dqPitch.setFromAxisAngle(X_AXIS, deltaPitch));
        const nextNorth = new THREE.Vector3(0, 1, 0).applyQuaternion(nextQ);
        if (nextNorth.y > 0.35 || nextNorth.y > northWorld.y) {
          earthGroup.quaternion.copy(nextQ);
        }
      }
      earthGroup.quaternion.normalize();
    };

    // Smart Wheel-Capture: ONLY capture wheel when pointer ray hits Earth disc/halo (R=1.22)
    // Wheeling over left text column or outer space margins scrolls the page cleanly!
    const onWheel = (e: WheelEvent) => {
      if (!rayIntersectsEarthDisc(e.clientX, e.clientY)) {
        return;
      }
      e.preventDefault();
      cancelFlight();
      markUserInteraction();

      const scaleFactor = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const rawDelta = e.deltaY * scaleFactor;
      const clampedDelta = THREE.MathUtils.clamp(rawDelta, -400, 400);
      targetRadius = THREE.MathUtils.clamp(
        targetRadius * Math.exp(clampedDelta * 0.00045),
        R_MIN,
        R_MAX,
      );
      scheduleRender();
    };

    const onPointerDown = (e: PointerEvent) => {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic events without active pointerId
      }

      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        lastPinchDist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
        isDragging = false;
        cancelFlight();
        markUserInteraction();
        return;
      }

      isDragging = true;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      movedDistance = 0;
      velYaw = 0;
      velPitch = 0;
      cancelFlight();
      markUserInteraction();
      canvas.style.cursor = 'grabbing';
      scheduleRender();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (activePointers.has(e.pointerId)) {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }

      // 2-finger pinch zoom
      if (activePointers.size === 2) {
        const pts = Array.from(activePointers.values());
        const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
        if (lastPinchDist > 4 && dist > 4) {
          const ratio = lastPinchDist / dist;
          targetRadius = THREE.MathUtils.clamp(targetRadius * ratio, R_MIN, R_MAX);
          markUserInteraction();
          scheduleRender();
        }
        lastPinchDist = dist;
        return;
      }

      if (isDragging) {
        const dx = e.clientX - lastPointerX;
        const dy = e.clientY - lastPointerY;
        movedDistance += Math.hypot(dx, dy);
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;

        // Scale drag sensitivity proportionally to camera distance so zoomed-in dragging feels silky
        const sensitivity = 0.0022 * (currentRadius / 2.6);
        const dYaw = dx * sensitivity * 2.1;
        const dPitch = dy * sensitivity * 1.5;
        applyOrbitDelta(dYaw, dPitch);
        velYaw = dYaw * 0.48;
        velPitch = dPitch * 0.42;
        markUserInteraction();
        if (hoveredBeacon) {
          hoveredBeacon = null;
          setHoverTooltip(null);
        }
        scheduleRender();
        return;
      }

      // Hover detection on front-hemisphere beacons (pauses spin immediately!)
      const picked = pickFrontBeacon(e.clientX, e.clientY);
      if (picked) {
        hoveredBeacon = picked.beacon;
        canvas.style.cursor = 'pointer';
        setHoverTooltip({
          beacon: picked.beacon,
          x: picked.screenX,
          y: picked.screenY,
        });
      } else {
        if (hoveredBeacon) {
          hoveredBeacon = null;
          setHoverTooltip(null);
        }
        canvas.style.cursor = rayIntersectsEarthDisc(e.clientX, e.clientY) ? 'grab' : 'default';
      }
    };

    const releasePointer = (e: PointerEvent, allowClick: boolean) => {
      activePointers.delete(e.pointerId);
      if (activePointers.size < 2) {
        lastPinchDist = 0;
      }
      try {
        if (canvas.hasPointerCapture(e.pointerId)) {
          canvas.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }

      if (!isDragging) return;
      isDragging = false;
      canvas.style.cursor = 'grab';
      markUserInteraction();

      if (
        allowClick &&
        movedDistance < 8 &&
        Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) < 8
      ) {
        const picked = pickFrontBeacon(e.clientX, e.clientY);
        if (picked) {
          onSelectRef.current(picked.beacon);
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => releasePointer(e, true);
    const onPointerCancel = (e: PointerEvent) => releasePointer(e, false);
    const onPointerLeave = () => {
      if (hoveredBeacon) {
        hoveredBeacon = null;
        setHoverTooltip(null);
      }
    };

    canvas.style.cursor = 'grab';
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);

    // Expose imperative controls for HUD buttons & selectedId fly-to
    const flyToLatLng = (lat: number, lng: number, zoomR = 1.75) => {
      const targetQ = buildTargetQuaternionForLatLng(lat, lng);
      velYaw = 0;
      velPitch = 0;
      targetRadius = THREE.MathUtils.clamp(zoomR, R_MIN, R_MAX);
      markUserInteraction();

      if (prefersReducedMotion) {
        earthGroup.quaternion.copy(targetQ);
        currentRadius = targetRadius;
        flyActive = false;
        applyCameraProjection();
        if (disposed || renderer.getContext().isContextLost()) return;
      renderer.render(scene, camera);
        return;
      }

      flyStartQ.copy(earthGroup.quaternion);
      flyTargetQ.copy(targetQ);
      flyStartRadius = currentRadius;
      flyTargetRadius = targetRadius;
      flyStartTime = performance.now();
      flyActive = true;
      scheduleRender();
    };

    runtimeRef.current = {
      zoomByFactor(factor: number) {
        cancelFlight();
        markUserInteraction();
        targetRadius = THREE.MathUtils.clamp(targetRadius * factor, R_MIN, R_MAX);
        scheduleRender();
      },
      resetView() {
        velYaw = 0;
        velPitch = 0;
        targetRadius = getDefaultRadius(viewWidth);
        markUserInteraction();
        if (prefersReducedMotion) {
          earthGroup.quaternion.copy(defaultQuaternion);
          currentRadius = targetRadius;
          flyActive = false;
          applyCameraProjection();
          if (disposed || renderer.getContext().isContextLost()) return;
          renderer.render(scene, camera);
          return;
        }
        flyStartQ.copy(earthGroup.quaternion);
        flyTargetQ.copy(defaultQuaternion);
        flyStartRadius = currentRadius;
        flyTargetRadius = targetRadius;
        flyStartTime = performance.now();
        flyActive = true;
        scheduleRender();
      },
      flyToLatLng,
      syncBeacons,
      setManualPaused(paused: boolean) {
        manualPausedLocal = paused;
        if (!paused) {
          spinRampStartAt = performance.now();
        }
        scheduleRender();
      },
      markInteraction() {
        markUserInteraction();
      },
    };

    // 7. Visibility + Intersection + Render Loop (Frame-rate independent dt!)
    let isVisibleInViewport = true;
    let isTabVisible = document.visibilityState !== 'hidden';
    let disposed = false;
    let rafId = 0;
    const startTime = performance.now();
    let lastFrameTime = startTime;

    const renderFrame = (now: number) => {
      if (disposed) return;
      const dt = Math.min(Math.max((now - lastFrameTime) * 0.001, 0), 0.1);
      lastFrameTime = now;
      const elapsed = (now - startTime) * 0.001;

      starMat.uniforms.uTime!.value = elapsed;
      for (const mat of arcPulseMaterials) {
        mat.uniforms.uTime!.value = elapsed;
      }

      // Geodesic Quaternion.slerp Fly-To-Beacon (synchronizes rotation + zoom cleanly in 750ms!)
      if (flyActive) {
        const rawT = Math.min(1, (now - flyStartTime) / FLY_DURATION_MS);
        const easedT = 1 - Math.pow(1 - rawT, 3);
        earthGroup.quaternion.copy(flyStartQ).slerp(flyTargetQ, easedT);
        currentRadius = THREE.MathUtils.lerp(flyStartRadius, flyTargetRadius, easedT);
        if (rawT >= 1) {
          earthGroup.quaternion.copy(flyTargetQ);
          currentRadius = flyTargetRadius;
          flyActive = false;
        }
      } else {
        // Exponentially damped spherical zoom
        const zoomAlpha = 1 - Math.exp(-11.0 * dt);
        currentRadius += (targetRadius - currentRadius) * zoomAlpha;
        if (Math.abs(targetRadius - currentRadius) < 0.0004) {
          currentRadius = targetRadius;
        }

        if (!isDragging) {
          // Post-drag inertia (frame-rate independent exponential decay)
          if (Math.abs(velYaw) > 0.00005 || Math.abs(velPitch) > 0.00005) {
            const decay = Math.exp(-7.5 * dt);
            applyOrbitDelta(velYaw * (dt * 60), velPitch * (dt * 60));
            velYaw *= decay;
            velPitch *= decay;
          } else {
            velYaw = 0;
            velPitch = 0;
          }
        }
      }

      // Smooth setViewOffset framing: off-center right at desktop overview -> centered as zoom increases!
      const defaultR = getDefaultRadius(viewWidth);
      const zoomProgress = THREE.MathUtils.clamp((defaultR - currentRadius) / (defaultR - 1.75), 0, 1);
      let desiredOffsetX = 0;
      let desiredOffsetY = 0;
      if (viewWidth >= 1024) {
        const overviewX = -0.17 * viewWidth;
        const inspectX = drawerOpenRef.current ? 0.04 * viewWidth : 0;
        desiredOffsetX = THREE.MathUtils.lerp(overviewX, inspectX, zoomProgress);
      } else if (viewWidth >= 768) {
        desiredOffsetX = THREE.MathUtils.lerp(-0.1 * viewWidth, 0, zoomProgress);
      } else {
        desiredOffsetY = THREE.MathUtils.lerp(-0.08 * viewHeight, 0, zoomProgress);
      }

      const offsetAlpha = 1 - Math.exp(-9.0 * dt);
      currentOffsetX += (desiredOffsetX - currentOffsetX) * offsetAlpha;
      currentOffsetY += (desiredOffsetY - currentOffsetY) * offsetAlpha;
      applyCameraProjection();

      // Auto-spin FSM: pause IMMEDIATELY on hover, drag, fly, selectedId, manualPaused, or <4s idle
      const idleElapsedMs = now - lastInteractionAt;
      const shouldSpin =
        !prefersReducedMotion &&
        !manualPausedLocal &&
        !isDragging &&
        !flyActive &&
        !hoveredBeacon &&
        selectedIdRef.current === null &&
        idleElapsedMs >= 4000;

      let spinStateLabel = 'IDLE_SPIN';
      if (manualPausedLocal) spinStateLabel = 'MANUAL_PAUSED';
      else if (flyActive) spinStateLabel = 'FLY_TO_BEACON';
      else if (isDragging) spinStateLabel = 'USER_DRAG_OR_ZOOM';
      else if (hoveredBeacon) spinStateLabel = 'HOVER_PAUSED';
      else if (selectedIdRef.current !== null) spinStateLabel = 'INSPECTING_SELECTED';
      else if (idleElapsedMs < 4000) spinStateLabel = 'POST_INTERACTION_DWELL';

      if (shouldSpin) {
        if (spinRampStartAt === null) spinRampStartAt = now;
        const rampT = Math.min(1, (now - spinRampStartAt) / 800);
        const smoothRamp = rampT * rampT * (3 - 2 * rampT);
        const omega = 0.032 * smoothRamp;
        applyOrbitDelta(omega * dt, 0);
      } else {
        spinRampStartAt = null;
      }

      if (cloudMesh && !prefersReducedMotion) {
        cloudMesh.rotation.y += 0.008 * dt;
      }

      // Update distance-scaled hit spheres & front-hemisphere visibility + pulse animation
      const hitRadius = THREE.MathUtils.clamp(currentRadius * 0.022, 0.024, 0.072);
      for (const rec of beaconRecords) {
        rec.hitMesh.scale.setScalar(hitRadius);
        rec.hitMesh.getWorldPosition(tempWorldPos);
        tempNormal.copy(tempWorldPos).normalize();
        tempToCam.copy(camera.position).sub(tempWorldPos).normalize();
        const frontDot = tempNormal.dot(tempToCam);
        const frontAlpha = THREE.MathUtils.smoothstep(frontDot, 0.02, 0.22);

        rec.dot.visible = frontAlpha > 0.01;
        (rec.dot.material as THREE.MeshBasicMaterial).opacity = frontAlpha;

        const isSelected = matchesSelectedId(rec.beacon, selectedIdRef.current);
        rec.activeHalo.visible = isSelected && frontAlpha > 0.05;
        if (isSelected) {
          const hs = 1.0 + 0.16 * Math.sin(elapsed * 3.8);
          rec.activeHalo.scale.set(hs, hs, 1);
          (rec.activeHalo.material as THREE.MeshBasicMaterial).opacity = 0.85 * frontAlpha;
        }

        if (!prefersReducedMotion) {
          const cycle = (elapsed * (rec.beacon.live ? 1.05 : 0.65) + rec.phase) % 1;
          const s = rec.baseScale + cycle * (rec.beacon.live ? 1.45 : 0.85);
          rec.ring.scale.set(s, s, 1);
          rec.ring.visible = frontAlpha > 0.01;
          (rec.ring.material as THREE.MeshBasicMaterial).opacity =
            (rec.beacon.live ? 0.9 : 0.55) * (1 - cycle) * frontAlpha;
        }
      }

      // Expose measured telemetry attributes for zero-flake verification
      canvas.dataset.cameraRadius = currentRadius.toFixed(3);
      canvas.dataset.spinState = spinStateLabel;

      const pct = computeZoomPercent(currentRadius);
      if (Math.abs(pct - lastReportedZoomPct) >= 2) {
        lastReportedZoomPct = pct;
        setZoomPct(pct);
      }

      if (disposed || renderer.getContext().isContextLost()) return;
      renderer.render(scene, camera);

      const needsMoreFrames =
        !prefersReducedMotion ||
        flyActive ||
        Math.abs(targetRadius - currentRadius) > 0.001 ||
        Math.abs(desiredOffsetX - currentOffsetX) > 1;

      if (needsMoreFrames && isVisibleInViewport && isTabVisible) {
        rafId = requestAnimationFrame(renderFrame);
      } else {
        rafId = 0;
      }
    };

    const scheduleRender = () => {
      if (disposed) return;
      if (isVisibleInViewport && isTabVisible && rafId === 0) {
        lastFrameTime = performance.now();
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        isVisibleInViewport = entries[0]?.isIntersecting ?? true;
        if (!isVisibleInViewport && rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        } else if (isVisibleInViewport) {
          scheduleRender();
        }
      },
      { threshold: 0.05 },
    );
    io.observe(container);

    const onVisibilityChange = () => {
      isTabVisible = document.visibilityState !== 'hidden';
      if (!isTabVisible && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (isTabVisible) {
        scheduleRender();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    // 8. Load self-hosted MIT Earth PBR textures (single mount!)
    const loader = new THREE.TextureLoader();
    const loadTex = (url: string, srgb: boolean): Promise<THREE.Texture> =>
      new Promise((resolve, reject) => {
        loader.load(
          url,
          (tex) => {
            if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
            tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
            textures.push(tex);
            resolve(tex);
          },
          undefined,
          reject,
        );
      });

    void Promise.all([
      loadTex('/textures/earth-night.jpg', true),
      loadTex('/textures/earth-day.jpg', true),
      loadTex('/textures/earth-normal.jpg', false),
      loadTex('/textures/earth-specular.jpg', false),
      loadTex('/textures/earth-clouds.png', true),
    ])
      .then(([nightTex, dayTex, normalTex, specTex, cloudsTex]) => {
        if (disposed) return;

        const earthGeo = new THREE.SphereGeometry(1.0, 96, 96);
        const earthMat = new THREE.ShaderMaterial({
          uniforms: {
            uDayMap: { value: dayTex },
            uNightMap: { value: nightTex },
            uSpecMap: { value: specTex },
            uNormalMap: { value: normalTex },
            uSunDir: { value: sunDir },
          },
          vertexShader: `
            varying vec2 vUv;
            varying vec3 vWorldNormal;
            varying vec3 vWorldPos;
            void main() {
              vUv = uv;
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vWorldPos = wp.xyz;
              vWorldNormal = normalize(mat3(modelMatrix) * normal);
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `,
          fragmentShader: `
            uniform sampler2D uDayMap;
            uniform sampler2D uNightMap;
            uniform sampler2D uSpecMap;
            uniform sampler2D uNormalMap;
            uniform vec3 uSunDir;
            varying vec2 vUv;
            varying vec3 vWorldNormal;
            varying vec3 vWorldPos;
            void main() {
              vec3 N = normalize(vWorldNormal);
              vec3 V = normalize(cameraPosition - vWorldPos);
              vec3 L = normalize(uSunDir);

              vec3 nSample = texture2D(uNormalMap, vUv).xyz * 2.0 - 1.0;
              float ndlRaw = dot(N, L);
              float relief = clamp(1.0 + nSample.x * 0.25 + nSample.y * 0.25, 0.72, 1.28);

              float dayFactor = smoothstep(-0.18, 0.32, ndlRaw);
              float nightFactor = smoothstep(0.18, -0.26, ndlRaw);
              float twilight = exp(-pow((ndlRaw + 0.02) * 5.2, 2.0));

              vec3 dayColor = texture2D(uDayMap, vUv).rgb;
              vec3 nightColor = texture2D(uNightMap, vUv).rgb;
              float oceanMask = texture2D(uSpecMap, vUv).r;

              vec3 darkLand = mix(vec3(0.036, 0.062, 0.118), dayColor * 0.22, 0.45);
              vec3 darkOcean = vec3(0.011, 0.024, 0.054);
              vec3 darkBase = mix(darkLand, darkOcean, oceanMask);
              vec3 litDay = dayColor * (0.16 + 0.96 * max(ndlRaw, 0.0)) * relief;
              litDay = mix(litDay, litDay * vec3(0.84, 0.94, 1.08), 0.34);

              vec3 H = normalize(L + V);
              float spec = pow(max(dot(N, H), 0.0), 38.0) * oceanMask * smoothstep(-0.08, 0.28, ndlRaw);
              vec3 specColor = vec3(0.55, 0.88, 1.0) * spec * 0.85;

              vec3 cityLights = pow(nightColor, vec3(1.05)) * vec3(2.15, 1.52, 0.88) * (0.18 + 1.65 * nightFactor);
              vec3 twilightTint = vec3(0.04, 0.34, 0.72) * twilight * 0.38;

              float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
              vec3 limbColor = mix(vec3(0.04, 0.38, 0.92), vec3(0.0, 0.88, 1.0), clamp(ndlRaw * 0.65 + 0.52, 0.0, 1.0));
              vec3 innerRim = limbColor * fresnel * (0.68 + 0.65 * dayFactor);

              vec3 col = mix(darkBase, litDay, dayFactor) + cityLights + specColor + twilightTint + innerRim;
              gl_FragColor = vec4(col, 1.0);
            }
          `,
        });
        earthMesh = new THREE.Mesh(earthGeo, earthMat);
        earthGroup.add(earthMesh);
        disposables.push(earthGeo, earthMat);

        // Volumetric Cloud Shell
        const cloudGeo = new THREE.SphereGeometry(1.012, 72, 72);
        const cloudMat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          uniforms: {
            uClouds: { value: cloudsTex },
            uSunDir: { value: sunDir },
          },
          vertexShader: `
            varying vec2 vUv;
            varying vec3 vWorldNormal;
            void main() {
              vUv = uv;
              vWorldNormal = normalize(mat3(modelMatrix) * normal);
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform sampler2D uClouds;
            uniform vec3 uSunDir;
            varying vec2 vUv;
            varying vec3 vWorldNormal;
            void main() {
              vec4 c = texture2D(uClouds, vUv);
              float ndl = dot(normalize(vWorldNormal), normalize(uSunDir));
              float light = smoothstep(-0.22, 0.42, ndl);
              vec3 col = mix(vec3(0.16, 0.28, 0.48), vec3(0.86, 0.95, 1.0), light);
              float alpha = c.a * mix(0.16, 0.46, light);
              gl_FragColor = vec4(col, alpha);
            }
          `,
        });
        cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
        cloudMesh.rotation.y = 0.06;
        earthGroup.add(cloudMesh);
        disposables.push(cloudGeo, cloudMat);

        // Outer Fresnel Atmospheric Halo
        const haloGeo = new THREE.SphereGeometry(1.16, 72, 72);
        const haloMat = new THREE.ShaderMaterial({
          side: THREE.BackSide,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uSunDir: { value: sunDir },
          },
          vertexShader: `
            varying vec3 vWorldNormal;
            varying vec3 vWorldPos;
            void main() {
              vec4 wp = modelMatrix * vec4(position, 1.0);
              vWorldPos = wp.xyz;
              vWorldNormal = normalize(mat3(modelMatrix) * normal);
              gl_Position = projectionMatrix * viewMatrix * wp;
            }
          `,
          fragmentShader: `
            uniform vec3 uSunDir;
            varying vec3 vWorldNormal;
            varying vec3 vWorldPos;
            void main() {
              vec3 N = normalize(vWorldNormal);
              vec3 V = normalize(cameraPosition - vWorldPos);
              float facing = clamp(dot(-N, V), 0.0, 1.0);
              float intensity = pow(smoothstep(0.02, 0.56, facing), 3.2);
              float sunBoost = 0.55 + 0.65 * smoothstep(-0.25, 0.65, dot(N, normalize(uSunDir)));
              vec3 col = mix(vec3(0.03, 0.26, 0.78), vec3(0.0, 0.86, 1.0), intensity);
              gl_FragColor = vec4(col * intensity * sunBoost * 1.15, intensity * 0.82);
            }
          `,
        });
        earthGroup.add(new THREE.Mesh(haloGeo, haloMat));
        disposables.push(haloGeo, haloMat);

        if (disposed || renderer.getContext().isContextLost()) return;
      renderer.render(scene, camera);
        onReadyRef.current?.();
        scheduleRender();
      })
      .catch(() => {
        // Static earth-poster.webp remains visible if texture load fails
      });

      // Flush any selectedId that arrived while WebGL was initializing!
      const pendingSelected = selectedIdRef.current;
      if (pendingSelected && pendingSelected !== lastFlownIdRef.current) {
        const pendingTarget = beaconsRef.current.find((b) =>
          matchesSelectedId(b, pendingSelected),
        );
        if (pendingTarget) {
          lastFlownIdRef.current = pendingSelected;
          flyToLatLng(pendingTarget.lat, pendingTarget.lng, 1.75);
        }
      }

      cleanupWebGL = () => {
        disposed = true;
        runtimeRef.current = null;
        if (rafId) cancelAnimationFrame(rafId);
        ro.disconnect();
        io.disconnect();
        document.removeEventListener('visibilitychange', onVisibilityChange);
        canvas.removeEventListener('wheel', onWheel);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointerleave', onPointerLeave);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerCancel);
        clearBeacons();
        for (const tex of textures) tex.dispose();
        for (const item of disposables) item.dispose();
        // Force immediate WebGL context reclamation so multi-viewport/route navigations never exhaust Chrome's context cap!
        try {
          renderer.forceContextLoss();
        } catch {
          // Non-fatal if context already lost
        }
        renderer.dispose();
        if (container.contains(canvas)) {
          container.removeChild(canvas);
        }
      };
    };

    const initRafId = requestAnimationFrame(initWebGL);

    return () => {
      cancelled = true;
      cancelAnimationFrame(initRafId);
      cleanupWebGL?.();
    };
  }, []);

  // In-place Beacon Group sync when pins hydrate or selectedId changes (ZERO WebGL recreation!)
  useEffect(() => {
    const rt = runtimeRef.current;
    if (!rt) return;

    rt.syncBeacons(beacons, selectedId);

    if (selectedId && selectedId !== lastFlownIdRef.current) {
      const target = beacons.find((b) => matchesSelectedId(b, selectedId));
      if (target) {
        lastFlownIdRef.current = selectedId;
        rt.flyToLatLng(target.lat, target.lng, 1.75);
      }
    } else if (!selectedId && lastFlownIdRef.current !== null) {
      lastFlownIdRef.current = null;
      rt.markInteraction();
    }
  }, [pins, selectedId]);

  const handleTogglePause = () => {
    setManualPaused((prev) => {
      const next = !prev;
      runtimeRef.current?.setManualPaused(next);
      return next;
    });
  };

  return (
    <div className="relative h-full w-full">
      <div
        ref={mountRef}
        className="h-full w-full"
        aria-label="互動式 3D 全球賽事地球"
      />

      {/* Projected 2D Hover Callout Pill (non-interactive) */}
      {hoverTooltip && (
        <div
          className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-[125%] whitespace-nowrap rounded-full border border-white/18 bg-[#05070B]/92 px-3 py-1.5 text-xs shadow-[0_12px_30px_rgba(0,0,0,0.65)] backdrop-blur-md"
          style={{
            left: `${Math.max(88, Math.min(hoverTooltip.x, (typeof window !== 'undefined' ? window.innerWidth : 1280) - 88))}px`,
            top: `${Math.max(88, hoverTooltip.y)}px`,
          }}
        >
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                hoverTooltip.beacon.live ? 'bg-[#FFB020] animate-pulse' : 'bg-[#00D4FF]'
              }`}
            />
            <span className="font-bold text-[#F4F7FA]">{hoverTooltip.beacon.label}</span>
            <span className="font-mono-num text-[11px] text-[#00D4FF]">
              {hoverTooltip.beacon.checkedInPlayers ?? 32}人
            </span>
          </div>
        </div>
      )}

      {/* Floating Orbital Zoom & Spin HUD (WCAG SC 2.5.7 / 2.5.8 >= 40x40px controls, clear of 56px header) */}
      <div
        className={`pointer-events-auto absolute top-[84px] z-20 hidden flex-col items-end gap-2 transition-all duration-300 sm:flex ${
          drawerOpen ? 'right-4 lg:right-[420px]' : 'right-4 sm:right-6'
        }`}
      >
        <div className="nav-island-glass flex items-center gap-1 rounded-full p-1">
          <button
            type="button"
            onClick={() => runtimeRef.current?.zoomByFactor(0.82)}
            aria-label={hudCopy.zoomIn}
            title={`${hudCopy.zoomIn} (+)`}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#F4F7FA] transition hover:bg-white/10 hover:text-[#00D4FF] active:scale-95"
          >
            <Plus size={16} weight="bold" />
          </button>
          <span className="font-mono-num min-w-[40px] text-center text-[11px] font-bold text-[#A6B4C8]">
            {zoomPct}%
          </span>
          <button
            type="button"
            onClick={() => runtimeRef.current?.zoomByFactor(1.22)}
            aria-label={hudCopy.zoomOut}
            title={`${hudCopy.zoomOut} (-)`}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#F4F7FA] transition hover:bg-white/10 hover:text-[#00D4FF] active:scale-95"
          >
            <Minus size={16} weight="bold" />
          </button>
          <div className="mx-0.5 h-5 w-px bg-white/12" />
          <button
            type="button"
            onClick={() => runtimeRef.current?.resetView()}
            aria-label={hudCopy.resetView}
            title={hudCopy.resetView}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[#A6B4C8] transition hover:bg-white/10 hover:text-[#F4F7FA] active:scale-95"
          >
            <ArrowsClockwise size={16} weight="bold" />
          </button>
          <button
            type="button"
            onClick={handleTogglePause}
            aria-label={manualPaused ? hudCopy.resumeSpin : hudCopy.pauseSpin}
            title={manualPaused ? hudCopy.resumeSpin : hudCopy.pauseSpin}
            className={`flex h-10 w-10 items-center justify-center rounded-full transition active:scale-95 ${
              manualPaused
                ? 'bg-[#FFB020]/18 text-[#FFB020]'
                : 'text-[#A6B4C8] hover:bg-white/10 hover:text-[#F4F7FA]'
            }`}
          >
            {manualPaused ? <Play size={15} weight="fill" /> : <Pause size={15} weight="fill" />}
          </button>
        </div>

        <div className="hidden rounded-full border border-white/10 bg-[#05070B]/75 px-3 py-1 text-[11px] text-[#8B97A8] backdrop-blur-md sm:block">
          {hudCopy.hint}
        </div>
      </div>
    </div>
  );
}
