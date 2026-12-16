#!/usr/bin/env node
/**
 * Deterministic Space-Grade Orbital Earth Hero Poster Baker
 * Renders 1280x720 static LCP poster (earth-poster.png + earth-poster.webp)
 * from self-hosted MIT Earth textures using Three.js WebGL2 in headless Chromium,
 * and writes verified file-size & license metadata to public/textures/ATTRIBUTION.json.
 *
 * Usage:
 *   node apps/web/scripts/bake-earth-poster.mjs [--dry-run] [--help]
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, '..');
const TEXTURES_DIR = path.join(WEB_ROOT, 'public', 'textures');
const THREE_PATH = path.join(__dirname, 'vendor', 'three.module.min.js');
const THREE_CORE_PATH = path.join(__dirname, 'vendor', 'three.core.min.js');

const args = new Set(process.argv.slice(2));
if (args.has('--help') || args.has('-h')) {
  console.log(`Usage: node apps/web/scripts/bake-earth-poster.mjs [--dry-run] [--help]

Renders a 1280x720 space-grade orbital Earth hero poster (PNG + WebP) from
self-hosted MIT textures in apps/web/public/textures/ and writes ATTRIBUTION.json.`);
  process.exit(0);
}

const DRY_RUN = args.has('--dry-run');

function findBrowserExecutable() {
  const localAppData = process.env.LOCALAPPDATA || '';
  const candidates = [
    path.join(localAppData, 'ms-playwright', 'chromium-1234', 'chrome-win64', 'chrome.exe'),
    path.join(localAppData, 'ms-playwright', 'chromium-1228', 'chrome-win64', 'chrome.exe'),
    path.join(localAppData, 'ms-playwright', 'chromium-1223', 'chrome-win64', 'chrome.exe'),
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  const found = candidates.find((p) => p && fs.existsSync(p));
  if (!found) {
    throw new Error('No Chromium/Chrome/Edge executable found for WebGL2 poster rendering.');
  }
  return found;
}

const REQUIRED_TEXTURES = [
  'earth-night.jpg',
  'earth-day.jpg',
  'earth-normal.jpg',
  'earth-specular.jpg',
  'earth-clouds.png',
];

for (const file of REQUIRED_TEXTURES) {
  const fullPath = path.join(TEXTURES_DIR, file);
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).size === 0) {
    throw new Error(`Missing or empty required Earth texture: ${fullPath}`);
  }
}

if (!fs.existsSync(THREE_PATH)) {
  throw new Error(`Missing local Three.js vendor module: ${THREE_PATH}`);
}

const POSTER_HTML = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>html,body{margin:0;padding:0;background:#05070B;overflow:hidden;}</style>
</head>
<body>
<canvas id="canvas" width="2560" height="1440"></canvas>
<script>
const reportErr = (msg) => fetch('/error', { method: 'POST', body: String(msg) }).catch(() => {});
window.addEventListener('error', (e) => reportErr('onerror: ' + e.message + ' @ ' + e.filename + ':' + e.lineno));
window.addEventListener('unhandledrejection', (e) => reportErr('rejection: ' + (e.reason && e.reason.stack || e.reason)));
</script>
<script type="module">
import * as THREE from '/three.module.min.js';
try {

const WIDTH = 2560;
const HEIGHT = 1440;

const canvas = document.getElementById('canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance',
});
renderer.setSize(WIDTH, HEIGHT, false);
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.setClearColor(0x05070b, 1);

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(32, WIDTH / HEIGHT, 0.1, 100);
camera.position.set(0, 0.12, 4.15);
camera.lookAt(0, 0, 0);

const loader = new THREE.TextureLoader();
const loadTex = (url, srgb = true) =>
  new Promise((resolve, reject) => {
    loader.load(
      url,
      (t) => {
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        resolve(t);
      },
      undefined,
      reject,
    );
  });

const [nightTex, dayTex, normalTex, specTex, cloudsTex] = await Promise.all([
  loadTex('/textures/earth-night.jpg', true),
  loadTex('/textures/earth-day.jpg', true),
  loadTex('/textures/earth-normal.jpg', false),
  loadTex('/textures/earth-specular.jpg', false),
  loadTex('/textures/earth-clouds.png', true),
]);

// Subtle deep-space backdrop glow behind Earth
const backdropCanvas = document.createElement('canvas');
backdropCanvas.width = 1024;
backdropCanvas.height = 576;
const bctx = backdropCanvas.getContext('2d');
bctx.fillStyle = '#05070B';
bctx.fillRect(0, 0, 1024, 576);
const g1 = bctx.createRadialGradient(710, 305, 40, 710, 305, 420);
g1.addColorStop(0, 'rgba(0, 175, 255, 0.17)');
g1.addColorStop(0.45, 'rgba(13, 46, 108, 0.14)');
g1.addColorStop(0.8, 'rgba(8, 18, 42, 0.06)');
g1.addColorStop(1, 'rgba(5, 7, 11, 0)');
bctx.fillStyle = g1;
bctx.fillRect(0, 0, 1024, 576);
const g2 = bctx.createRadialGradient(220, 140, 10, 220, 140, 340);
g2.addColorStop(0, 'rgba(14, 34, 72, 0.14)');
g2.addColorStop(1, 'rgba(5, 7, 11, 0)');
bctx.fillStyle = g2;
bctx.fillRect(0, 0, 1024, 576);
const bgTex = new THREE.CanvasTexture(backdropCanvas);
bgTex.colorSpace = THREE.SRGBColorSpace;
scene.background = bgTex;

// Deterministic PRNG for starfield
let seed = 20260711;
const rand = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

// Procedural 2400-star deep-space starfield
const starCount = 2400;
const starPositions = new Float32Array(starCount * 3);
const starColors = new Float32Array(starCount * 3);
const starSizes = new Float32Array(starCount);
for (let i = 0; i < starCount; i++) {
  const u = rand();
  const v = rand();
  const theta = 2 * Math.PI * u;
  const phi = Math.acos(2 * v - 1);
  const r = 12 + rand() * 14;
  starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
  starPositions[i * 3 + 1] = r * Math.cos(phi);
  starPositions[i * 3 + 2] = -Math.abs(r * Math.sin(phi) * Math.sin(theta)) - 2.0;

  const tint = rand();
  let col;
  if (tint < 0.22) col = new THREE.Color(0x9ad8ff);
  else if (tint < 0.35) col = new THREE.Color(0xffe2b8);
  else col = new THREE.Color(0xe6f0ff);
  const lum = 0.42 + Math.pow(rand(), 1.8) * 0.58;
  starColors[i * 3] = col.r * lum;
  starColors[i * 3 + 1] = col.g * lum;
  starColors[i * 3 + 2] = col.b * lum;
  starSizes[i] = 2.4 + Math.pow(rand(), 2.8) * 6.8;
}

const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSizes, 1));
const starMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexColors: true,
  vertexShader: \`
    attribute float aSize;
    varying vec3 vColor;
    void main() {
      vColor = color;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = aSize * (16.0 / -mv.z);
      gl_Position = projectionMatrix * mv;
    }
  \`,
  fragmentShader: \`
    varying vec3 vColor;
    void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      if (d > 0.5) discard;
      float glow = pow(1.0 - d * 2.0, 2.2);
      gl_FragColor = vec4(vColor, glow);
    }
  \`,
});
scene.add(new THREE.Points(starGeo, starMat));

// Earth positioned right-of-center for asymmetric editorial cover
// Outer tilt group applies latitude tilt & axial roll AFTER inner longitude rotation!
const earthTiltGroup = new THREE.Group();
earthTiltGroup.position.set(0.70, -0.05, 0);
earthTiltGroup.rotation.x = 20 * (Math.PI / 180);
earthTiltGroup.rotation.z = -0.11;
scene.add(earthTiltGroup);

const earthGroup = new THREE.Group();
// Exact Three.js SphereGeometry longitude alignment: bring 122E (HK / Taipei / Tokyo) directly to +Z!
const targetPhi = (122 + 180) * (Math.PI / 180);
earthGroup.rotation.y = Math.PI / 2 - targetPhi;
earthTiltGroup.add(earthGroup);

// Dramatic orbital terminator: sun from upper-right-rear illuminates Pacific limb while East Asia city lights blaze!
const sunDir = new THREE.Vector3(1.15, 0.36, -0.32).normalize();

// Custom Space-Grade Day/Night PBR Shader (Black Marble + Blue Marble + Ocean Specular + Relief + Twilight)
const earthGeo = new THREE.SphereGeometry(1.0, 128, 128);
const earthMat = new THREE.ShaderMaterial({
  uniforms: {
    uDayMap: { value: dayTex },
    uNightMap: { value: nightTex },
    uSpecMap: { value: specTex },
    uNormalMap: { value: normalTex },
    uSunDir: { value: sunDir },
  },
  vertexShader: \`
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
  \`,
  fragmentShader: \`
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

      // Subtle normal perturbation for terrain relief
      vec3 nSample = texture2D(uNormalMap, vUv).xyz * 2.0 - 1.0;
      float ndlRaw = dot(N, L);
      float relief = clamp(1.0 + nSample.x * 0.25 + nSample.y * 0.25, 0.72, 1.28);

      float dayFactor = smoothstep(-0.18, 0.32, ndlRaw);
      float nightFactor = smoothstep(0.18, -0.26, ndlRaw);
      float twilight = exp(-pow((ndlRaw + 0.02) * 5.2, 2.0));

      vec3 dayColor = texture2D(uDayMap, vUv).rgb;
      vec3 nightColor = texture2D(uNightMap, vUv).rgb;
      float oceanMask = texture2D(uSpecMap, vUv).r;

      // Deep orbital ocean bathymetry tone on night side so continents & coastlines stay crisp and readable
      vec3 darkLand = mix(vec3(0.036, 0.062, 0.118), dayColor * 0.22, 0.45);
      vec3 darkOcean = vec3(0.011, 0.024, 0.054);
      vec3 darkBase = mix(darkLand, darkOcean, oceanMask);
      vec3 litDay = dayColor * (0.16 + 0.96 * max(ndlRaw, 0.0)) * relief;
      // Cool orbital atmospheric grading on day side
      litDay = mix(litDay, litDay * vec3(0.84, 0.94, 1.08), 0.34);

      // Specular sun glint across oceans
      vec3 H = normalize(L + V);
      float spec = pow(max(dot(N, H), 0.0), 38.0) * oceanMask * smoothstep(-0.08, 0.28, ndlRaw);
      vec3 specColor = vec3(0.55, 0.88, 1.0) * spec * 0.85;

      // Glowing golden-amber Black Marble city lights blazing brightly on night side + twilight
      vec3 cityLights = pow(nightColor, vec3(1.05)) * vec3(2.15, 1.52, 0.88) * (0.18 + 1.65 * nightFactor);

      // Subtle cyan-cobalt Rayleigh twilight band
      vec3 twilightTint = vec3(0.04, 0.34, 0.72) * twilight * 0.38;

      // Fresnel inner atmospheric scattering rim (X-Rail Cyan to Royal Cobalt)
      float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
      vec3 limbColor = mix(vec3(0.04, 0.38, 0.92), vec3(0.0, 0.88, 1.0), clamp(ndlRaw * 0.65 + 0.52, 0.0, 1.0));
      vec3 innerRim = limbColor * fresnel * (0.68 + 0.65 * dayFactor);

      vec3 col = mix(darkBase, litDay, dayFactor) + cityLights + specColor + twilightTint + innerRim;
      gl_FragColor = vec4(col, 1.0);
    }
  \`,
});
const earthMesh = new THREE.Mesh(earthGeo, earthMat);
earthGroup.add(earthMesh);

// Volumetric Cloud Shell
const cloudGeo = new THREE.SphereGeometry(1.012, 96, 96);
const cloudMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  uniforms: {
    uClouds: { value: cloudsTex },
    uSunDir: { value: sunDir },
  },
  vertexShader: \`
    varying vec2 vUv;
    varying vec3 vWorldNormal;
    void main() {
      vUv = uv;
      vWorldNormal = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  \`,
  fragmentShader: \`
    uniform sampler2D uClouds;
    uniform vec3 uSunDir;
    varying vec2 vUv;
    varying vec3 vWorldNormal;
    void main() {
      vec4 c = texture2D(uClouds, vUv);
      float ndl = dot(normalize(vWorldNormal), normalize(uSunDir));
      float light = smoothstep(-0.22, 0.42, ndl);
      vec3 col = mix(vec3(0.16, 0.28, 0.48), vec3(0.86, 0.95, 1.0), light);
      // earth-clouds.png encodes 256-level wispy cloud opacity in the alpha channel (c.a)!
      float alpha = c.a * mix(0.16, 0.46, light);
      gl_FragColor = vec4(col, alpha);
    }
  \`,
});
const cloudMesh = new THREE.Mesh(cloudGeo, cloudMat);
cloudMesh.rotation.y = 0.06;
earthGroup.add(cloudMesh);

// Outer Fresnel Atmospheric Halo (BackSide)
const haloGeo = new THREE.SphereGeometry(1.16, 96, 96);
const haloMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  uniforms: {
    uSunDir: { value: sunDir },
  },
  vertexShader: \`
    varying vec3 vWorldNormal;
    varying vec3 vWorldPos;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vWorldNormal = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  \`,
  fragmentShader: \`
    uniform vec3 uSunDir;
    varying vec3 vWorldNormal;
    varying vec3 vWorldPos;
    void main() {
      vec3 N = normalize(vWorldNormal);
      vec3 V = normalize(cameraPosition - vWorldPos);
      // Smooth Rayleigh limb glow that fades strictly to 0.0 at outer BackSide sphere silhouette
      float facing = clamp(dot(-N, V), 0.0, 1.0);
      float intensity = pow(smoothstep(0.02, 0.56, facing), 3.2);
      float sunBoost = 0.55 + 0.65 * smoothstep(-0.25, 0.65, dot(N, normalize(uSunDir)));
      vec3 col = mix(vec3(0.03, 0.26, 0.78), vec3(0.0, 0.86, 1.0), intensity);
      gl_FragColor = vec4(col * intensity * sunBoost * 1.15, intensity * 0.82);
    }
  \`,
});
earthGroup.add(new THREE.Mesh(haloGeo, haloMat));

// Helper: lat/lng -> Three.js SphereGeometry coordinates
function latLngToVec3(lat, lng, radius = 1.0) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

const HUBS = [
  { name: 'HK', lat: 22.3193, lng: 114.1694, live: true },
  { name: 'TYO', lat: 35.6762, lng: 139.6503, live: true },
  { name: 'TPE', lat: 25.0330, lng: 121.5654, live: false },
  { name: 'SIN', lat: 1.3521, lng: 103.8198, live: false },
  { name: 'SEL', lat: 37.5665, lng: 126.9780, live: false },
  { name: 'BKK', lat: 13.7563, lng: 100.5018, live: false },
  { name: 'SYD', lat: -33.8688, lng: 151.2093, live: false },
  { name: 'LON', lat: 51.5072, lng: -0.1276, live: false },
];
const byName = Object.fromEntries(HUBS.map((h) => [h.name, h]));

// Glowing Beacons on Earth surface
for (const hub of HUBS) {
  const pos = latLngToVec3(hub.lat, hub.lng, 1.015);
  const normal = pos.clone().normalize();
  const color = hub.live ? 0xffb020 : 0x00d4ff;

  // Core glowing bead
  const dot = new THREE.Mesh(
    new THREE.SphereGeometry(hub.live ? 0.017 : 0.012, 16, 16),
    new THREE.MeshBasicMaterial({ color }),
  );
  dot.position.copy(pos);
  earthGroup.add(dot);

  // Outer pulse ring tangent to globe surface
  const ringMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: hub.live ? 0.92 : 0.65,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(hub.live ? 0.026 : 0.019, hub.live ? 0.036 : 0.025, 32),
    ringMat,
  );
  ring.position.copy(latLngToVec3(hub.lat, hub.lng, 1.018));
  ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
  earthGroup.add(ring);

  if (hub.live) {
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.048, 0.056, 32),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    outerRing.position.copy(latLngToVec3(hub.lat, hub.lng, 1.019));
    outerRing.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    earthGroup.add(outerRing);
  }
}

// Great-Circle 3D Lofted Orbital Arcs (CubicBezierCurve3)
const ARCS = [
  ['HK', 'TYO', 0.24, 0xffb020, 0x00d4ff],
  ['HK', 'TPE', 0.14, 0xffb020, 0x00d4ff],
  ['HK', 'SIN', 0.22, 0x00d4ff, 0x38bdf8],
  ['TYO', 'SEL', 0.15, 0x00d4ff, 0xffb020],
  ['SIN', 'BKK', 0.14, 0x00d4ff, 0x67e8f9],
  ['TYO', 'SYD', 0.36, 0x00d4ff, 0x38bdf8],
  ['HK', 'LON', 0.48, 0x00d4ff, 0x818cf8],
];

for (const [aName, bName, altitude, cStart, cEnd] of ARCS) {
  const a = byName[aName];
  const b = byName[bName];
  const p0 = latLngToVec3(a.lat, a.lng, 1.015);
  const p3 = latLngToVec3(b.lat, b.lng, 1.015);
  const mid1 = p0.clone().lerp(p3, 0.33).normalize().multiplyScalar(1.015 + altitude);
  const mid2 = p0.clone().lerp(p3, 0.67).normalize().multiplyScalar(1.015 + altitude);
  const curve = new THREE.CubicBezierCurve3(p0, mid1, mid2, p3);
  const tubeGeo = new THREE.TubeGeometry(curve, 72, 0.0046, 8, false);
  const tubeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColorA: { value: new THREE.Color(cStart) },
      uColorB: { value: new THREE.Color(cEnd) },
    },
    vertexShader: \`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    \`,
    fragmentShader: \`
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;
      void main() {
        vec3 col = mix(uColorA, uColorB, vUv.x);
        float pulse = 0.55 + 0.75 * exp(-pow((vUv.x - 0.62) * 5.0, 2.0));
        float edgeFade = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x);
        gl_FragColor = vec4(col * pulse * 1.4, edgeFade * 0.88);
      }
    \`,
  });
  earthGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
}

renderer.render(scene, camera);

const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
const ab = await blob.arrayBuffer();
await fetch('/save-poster', {
  method: 'POST',
  headers: { 'Content-Type': 'application/octet-stream' },
  body: ab,
});
} catch (err) {
  await reportErr('catch: ' + (err && err.stack || err));
}
</script>
</body>
</html>`;

async function renderPoster() {
  const pngRawPath = path.join(TEXTURES_DIR, 'earth-poster-2x.tmp.png');
  const pngFinalPath = path.join(TEXTURES_DIR, 'earth-poster.png');
  const webpFinalPath = path.join(TEXTURES_DIR, 'earth-poster.webp');

  if (DRY_RUN) {
    console.log(JSON.stringify({ dryRun: true, outputs: [pngFinalPath, webpFinalPath] }, null, 2));
    return;
  }

  const browserPath = findBrowserExecutable();
  let proc = null;
  await new Promise((resolve, reject) => {
    let timeoutId;
    const server = http.createServer((req, res) => {
      console.log('[http]', req.method, req.url);
      if (req.url === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(POSTER_HTML);
      } else if (req.url === '/three.module.min.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        fs.createReadStream(THREE_PATH).pipe(res);
      } else if (req.url === '/three.core.min.js') {
        res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
        fs.createReadStream(THREE_CORE_PATH).pipe(res);
      } else if (req.url && req.url.startsWith('/textures/')) {
        const name = path.basename(req.url);
        const target = path.join(TEXTURES_DIR, name);
        if (!fs.existsSync(target)) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        const ct = name.endsWith('.png') ? 'image/png' : 'image/jpeg';
        res.writeHead(200, { 'Content-Type': ct });
        fs.createReadStream(target).pipe(res);
      } else if (req.url === '/error' && req.method === 'POST') {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
          const msg = Buffer.concat(chunks).toString('utf8');
          console.error('BROWSER ERROR:', msg);
          res.writeHead(200);
          res.end('ok');
          if (proc) proc.kill();
          server.close();
          reject(new Error('Browser error: ' + msg));
        });
      } else if (req.url === '/save-poster' && req.method === 'POST') {
        const chunks = [];
        req.on('data', (c) => chunks.push(c));
        req.on('end', () => {
          fs.writeFileSync(pngRawPath, Buffer.concat(chunks));
          res.writeHead(200);
          res.end('ok');
          if (proc) proc.kill();
          clearTimeout(timeoutId);
          server.close();
          resolve();
        });
      } else {
        res.writeHead(404);
        res.end('Not found');
      }
    });

    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      proc = spawn(
        browserPath,
        [
          '--headless=new',
          '--no-sandbox',
          '--disable-gpu-sandbox',
          '--enable-webgl',
          '--ignore-gpu-blocklist',
          '--use-gl=angle',
          '--use-angle=swiftshader',
          '--enable-unsafe-swiftshader',
          `http://127.0.0.1:${port}/`,
        ],
        { stdio: ['ignore', 'pipe', 'pipe'] },
      );
      proc.on('error', (err) => {
        server.close();
        reject(err);
      });
    });

    timeoutId = setTimeout(() => {
      if (proc) proc.kill();
      server.close();
      reject(new Error('Timed out waiting for headless Chromium to render earth-poster'));
    }, 30000);
    timeoutId.unref();
  });

  // Downsample 2560x1440 -> 1280x720 with Lanczos antialiasing & export crisp PNG + WebP
  const pyCode = `
from PIL import Image
import os
raw = r'''${pngRawPath}'''
out_png = r'''${pngFinalPath}'''
out_webp = r'''${webpFinalPath}'''
im = Image.open(raw).convert('RGB')
im_1280 = im.resize((1280, 720), Image.Resampling.LANCZOS)
im_1280.save(out_png, format='PNG', optimize=True)
im_1280.save(out_webp, format='WEBP', quality=90, method=6)
os.remove(raw)
print('Saved poster:', os.path.getsize(out_png), 'bytes PNG,', os.path.getsize(out_webp), 'bytes WebP')
`;
  execFileSync('python', ['-c', pyCode], { stdio: 'inherit' });

  // Write verified ATTRIBUTION.json
  const textureMetadata = [
    {
      file: 'earth-night.jpg',
      role: 'Black Marble city lights (equirectangular night emissive)',
      dimensions: '4096x2048',
      bytes: fs.statSync(path.join(TEXTURES_DIR, 'earth-night.jpg')).size,
      sourceUrl: 'https://cdn.jsdelivr.net/npm/three-globe/example/img/earth-night.jpg',
      upstreamProject: 'three-globe (NASA Earth Observatory Black Marble derivative)',
      license: 'MIT / Public Domain (NASA imagery)',
      attribution: 'Earth at Night imagery derived from NASA Earth Observatory Black Marble via three-globe (MIT).',
    },
    {
      file: 'earth-day.jpg',
      role: 'Blue Marble surface albedo (equirectangular day map)',
      dimensions: '2048x1024',
      bytes: fs.statSync(path.join(TEXTURES_DIR, 'earth-day.jpg')).size,
      sourceUrl: 'https://threejs.org/examples/textures/planets/earth_atmos_2048.jpg',
      upstreamProject: 'Three.js Planetary Textures (NASA Blue Marble derivative)',
      license: 'MIT / Public Domain (NASA imagery)',
      attribution: 'Earth albedo imagery derived from NASA Blue Marble via Three.js examples (MIT).',
    },
    {
      file: 'earth-normal.jpg',
      role: 'Terrain relief normal map',
      dimensions: '2048x1024',
      bytes: fs.statSync(path.join(TEXTURES_DIR, 'earth-normal.jpg')).size,
      sourceUrl: 'https://threejs.org/examples/textures/planets/earth_normal_2048.jpg',
      upstreamProject: 'Three.js Planetary Textures',
      license: 'MIT',
      attribution: 'Earth normal relief map via Three.js examples (MIT).',
    },
    {
      file: 'earth-specular.jpg',
      role: 'Ocean specular reflection mask',
      dimensions: '2048x1024',
      bytes: fs.statSync(path.join(TEXTURES_DIR, 'earth-specular.jpg')).size,
      sourceUrl: 'https://threejs.org/examples/textures/planets/earth_specular_2048.jpg',
      upstreamProject: 'Three.js Planetary Textures',
      license: 'MIT',
      attribution: 'Earth specular ocean mask via Three.js examples (MIT).',
    },
    {
      file: 'earth-clouds.png',
      role: 'Volumetric cloud shell alpha map',
      dimensions: '1024x512',
      bytes: fs.statSync(path.join(TEXTURES_DIR, 'earth-clouds.png')).size,
      sourceUrl: 'https://threejs.org/examples/textures/planets/earth_clouds_1024.png',
      upstreamProject: 'Three.js Planetary Textures',
      license: 'MIT',
      attribution: 'Earth cloud cover layer via Three.js examples (MIT).',
    },
    {
      file: 'earth-poster.png',
      role: 'Static orbital hero LCP poster (PNG fallback)',
      dimensions: '1280x720',
      bytes: fs.statSync(pngFinalPath).size,
      sourceUrl: 'self-hosted://generated-by/apps/web/scripts/bake-earth-poster.mjs',
      upstreamProject: 'Beyblade X Arena v2 Orbital Cover Render',
      license: 'MIT (derived from self-hosted MIT/NASA Earth textures above)',
      attribution: 'Rendered locally with Three.js WebGL2 from MIT/NASA Earth textures.',
    },
    {
      file: 'earth-poster.webp',
      role: 'Static orbital hero LCP poster (primary compressed WebP)',
      dimensions: '1280x720',
      bytes: fs.statSync(webpFinalPath).size,
      sourceUrl: 'self-hosted://generated-by/apps/web/scripts/bake-earth-poster.mjs',
      upstreamProject: 'Beyblade X Arena v2 Orbital Cover Render',
      license: 'MIT (derived from self-hosted MIT/NASA Earth textures above)',
      attribution: 'Rendered locally with Three.js WebGL2 from MIT/NASA Earth textures.',
    },
  ];

  const attributionDoc = {
    schemaVersion: '1.0.0',
    generatedAt: new Date().toISOString(),
    hostingPolicy: 'SELF_HOSTED_LOCAL_ONLY_NO_RUNTIME_HOTLINK',
    totalBytes: textureMetadata.reduce((acc, t) => acc + t.bytes, 0),
    textures: textureMetadata,
  };

  fs.writeFileSync(
    path.join(TEXTURES_DIR, 'ATTRIBUTION.json'),
    JSON.stringify(attributionDoc, null, 2) + '\n',
    'utf8',
  );
  console.log('Wrote ATTRIBUTION.json successfully.');
}

renderPoster().catch((err) => {
  console.error(err);
  process.exit(1);
});
