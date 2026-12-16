/**
 * Lightweight zero-dependency WebGL 3D Earth renderer for WeChat Mini Program `<canvas type="webgl">`.
 * Renders an illuminated dark tactical globe with lat/lng graticule, atmospheric Fresnel rim glow,
 * clustered 3D Beyblade tournament beacons, touch rotation + inertia, and tap hit-testing.
 */

const GLOBE_VS = [
  'attribute vec3 aPos;',
  'attribute vec3 aNormal;',
  'attribute vec2 aUv;',
  'uniform mat4 uMvp;',
  'uniform mat4 uModel;',
  'varying vec3 vNormal;',
  'varying vec3 vWorldPos;',
  'varying vec2 vUv;',
  'void main() {',
  '  vec4 world = uModel * vec4(aPos, 1.0);',
  '  vWorldPos = world.xyz;',
  '  vNormal = normalize(mat3(uModel) * aNormal);',
  '  vUv = aUv;',
  '  gl_Position = uMvp * vec4(aPos, 1.0);',
  '}'
].join('\n');

const GLOBE_FS = [
  'precision mediump float;',
  'varying vec3 vNormal;',
  'varying vec3 vWorldPos;',
  'varying vec2 vUv;',
  'uniform float uTime;',
  'void main() {',
  '  vec3 N = normalize(vNormal);',
  '  vec3 L = normalize(vec3(0.6, 0.45, 0.85));',
  '  vec3 V = normalize(vec3(0.0, 0.0, 3.2) - vWorldPos);',
  '  float diff = max(dot(N, L), 0.14);',
  '  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);',
  '  float gridLon = abs(fract(vUv.x * 24.0) - 0.5);',
  '  float gridLat = abs(fract(vUv.y * 12.0) - 0.5);',
  '  float grid = smoothstep(0.47, 0.5, max(gridLon, gridLat));',
  '  vec3 ocean = vec3(0.04, 0.09, 0.18);',
  '  vec3 gridCol = vec3(0.11, 0.34, 0.56);',
  '  vec3 rimCol = vec3(0.22, 0.74, 0.97);',
  '  vec3 col = mix(ocean, gridCol, grid * 0.45) * diff + rimCol * fresnel * 0.72;',
  '  gl_FragColor = vec4(col, 1.0);',
  '}'
].join('\n');

const BEACON_VS = [
  'attribute vec3 aPos;',
  'attribute float aSize;',
  'attribute vec3 aColor;',
  'uniform mat4 uMvp;',
  'uniform float uPulse;',
  'varying vec3 vColor;',
  'void main() {',
  '  vColor = aColor;',
  '  gl_Position = uMvp * vec4(aPos, 1.0);',
  '  gl_PointSize = aSize * (1.0 + uPulse * 0.22);',
  '}'
].join('\n');

const BEACON_FS = [
  'precision mediump float;',
  'varying vec3 vColor;',
  'void main() {',
  '  vec2 d = gl_PointCoord - vec2(0.5, 0.5);',
  '  float dist = length(d);',
  '  if (dist > 0.5) discard;',
  '  float core = smoothstep(0.5, 0.12, dist);',
  '  gl_FragColor = vec4(vColor * (0.7 + core * 0.6), core);',
  '}'
].join('\n');

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error('WebGL shader compile failed: ' + info);
  }
  return shader;
}

function createProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error('WebGL program link failed: ' + gl.getProgramInfoLog(prog));
  }
  return prog;
}

function buildSphereGeometry(latSegs, lonSegs, radius) {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  for (let y = 0; y <= latSegs; y++) {
    const v = y / latSegs;
    const phi = v * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);

    for (let x = 0; x <= lonSegs; x++) {
      const u = x / lonSegs;
      const theta = u * Math.PI * 2;
      const nx = -Math.cos(theta) * sinPhi;
      const ny = cosPhi;
      const nz = Math.sin(theta) * sinPhi;
      positions.push(nx * radius, ny * radius, nz * radius);
      normals.push(nx, ny, nz);
      uvs.push(u, v);
    }
  }

  for (let y = 0; y < latSegs; y++) {
    for (let x = 0; x < lonSegs; x++) {
      const a = y * (lonSegs + 1) + x;
      const b = a + lonSegs + 1;
      indices.push(a, b, a + 1);
      indices.push(b, b + 1, a + 1);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint16Array(indices)
  };
}

function latLngToCartesian(lng, lat, radius) {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lng + 180) * Math.PI) / 180;
  return [
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  ];
}

function mat4Multiply(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function mat4Perspective(fovRad, aspect, near, far) {
  const f = 1.0 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

function mat4TranslateZ(z) {
  const out = new Float32Array(16);
  out[0] = 1;
  out[5] = 1;
  out[10] = 1;
  out[15] = 1;
  out[14] = z;
  return out;
}

function mat4RotationXY(rotX, rotY) {
  const cx = Math.cos(rotX);
  const sx = Math.sin(rotX);
  const cy = Math.cos(rotY);
  const sy = Math.sin(rotY);

  const rx = new Float32Array([
    1, 0, 0, 0,
    0, cx, sx, 0,
    0, -sx, cx, 0,
    0, 0, 0, 1
  ]);
  const ry = new Float32Array([
    cy, 0, -sy, 0,
    0, 1, 0, 0,
    sy, 0, cy, 0,
    0, 0, 0, 1
  ]);
  return mat4Multiply(rx, ry);
}

function projectPoint(m, x, y, z) {
  const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
  const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
  const cz = m[2] * x + m[6] * y + m[10] * z + m[14];
  const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (cw <= 0.0001) return null;
  return { ndcX: cx / cw, ndcY: cy / cw, ndcZ: cz / cw };
}

function createWebGlGlobeController(canvas, width, height, dpr) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false });
  if (!gl) {
    throw new Error('WebGL context unavailable on WeChat canvas');
  }

  canvas.width = Math.max(1, Math.floor(width * dpr));
  canvas.height = Math.max(1, Math.floor(height * dpr));
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  const globeProgram = createProgram(gl, GLOBE_VS, GLOBE_FS);
  const beaconProgram = createProgram(gl, BEACON_VS, BEACON_FS);

  const sphere = buildSphereGeometry(28, 40, 1.0);
  const posBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
  gl.bufferData(gl.ARRAY_BUFFER, sphere.positions, gl.STATIC_DRAW);

  const normBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
  gl.bufferData(gl.ARRAY_BUFFER, sphere.normals, gl.STATIC_DRAW);

  const uvBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
  gl.bufferData(gl.ARRAY_BUFFER, sphere.uvs, gl.STATIC_DRAW);

  const idxBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, sphere.indices, gl.STATIC_DRAW);

  const beaconPosBuf = gl.createBuffer();
  const beaconSizeBuf = gl.createBuffer();
  const beaconColorBuf = gl.createBuffer();

  // Start focused over East Asia / Greater Bay Area (HK / Shenzhen / Tokyo)
  let rotX = 0.36;
  let rotY = -2.02;
  let velX = 0;
  let velY = 0.0025;
  let cameraZ = -3.15;
  let running = true;
  let startTime = Date.now();
  let clusters = [];
  let beaconCount = 0;
  let lastMvp = new Float32Array(16);
  let lastModel = new Float32Array(16);

  function setClusters(nextClusters) {
    clusters = nextClusters || [];
    beaconCount = clusters.length;
    const pos = new Float32Array(beaconCount * 3);
    const sizes = new Float32Array(beaconCount);
    const colors = new Float32Array(beaconCount * 3);

    for (let i = 0; i < beaconCount; i++) {
      const c = clusters[i];
      const xyz = latLngToCartesian(c.lng, c.lat, 1.028);
      pos[i * 3] = xyz[0];
      pos[i * 3 + 1] = xyz[1];
      pos[i * 3 + 2] = xyz[2];
      sizes[i] = Math.min(34, 10 + Math.sqrt(c.count) * 4.5) * dpr;

      if (c.liveCount > 0) {
        // Live pulsing coral-amber beacon
        colors[i * 3] = 1.0;
        colors[i * 3 + 1] = 0.42;
        colors[i * 3 + 2] = 0.24;
      } else if (c.hasOfficialShop) {
        // Official shop cyan-gold beacon
        colors[i * 3] = 0.22;
        colors[i * 3 + 1] = 0.84;
        colors[i * 3 + 2] = 0.98;
      } else {
        colors[i * 3] = 0.45;
        colors[i * 3 + 1] = 0.72;
        colors[i * 3 + 2] = 1.0;
      }
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, beaconPosBuf);
    gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, beaconSizeBuf);
    gl.bufferData(gl.ARRAY_BUFFER, sizes, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, beaconColorBuf);
    gl.bufferData(gl.ARRAY_BUFFER, colors, gl.DYNAMIC_DRAW);
  }

  function renderFrame() {
    if (!running) return;
    const t = (Date.now() - startTime) * 0.001;
    rotX = Math.max(-1.25, Math.min(1.25, rotX + velX));
    rotY += velY;
    velX *= 0.92;
    velY = Math.abs(velY) > 0.0015 ? velY * 0.95 : 0.0014;

    gl.clearColor(0.027, 0.043, 0.078, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const aspect = canvas.width / Math.max(1, canvas.height);
    const proj = mat4Perspective((42 * Math.PI) / 180, aspect, 0.1, 20.0);
    const view = mat4TranslateZ(cameraZ);
    const model = mat4RotationXY(rotX, rotY);
    const mvp = mat4Multiply(mat4Multiply(proj, view), model);
    lastMvp = mvp;
    lastModel = model;

    // 1) Draw Earth Sphere
    gl.useProgram(globeProgram);
    const aPos = gl.getAttribLocation(globeProgram, 'aPos');
    const aNormal = gl.getAttribLocation(globeProgram, 'aNormal');
    const aUv = gl.getAttribLocation(globeProgram, 'aUv');

    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
    gl.enableVertexAttribArray(aNormal);
    gl.vertexAttribPointer(aNormal, 3, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
    gl.enableVertexAttribArray(aUv);
    gl.vertexAttribPointer(aUv, 2, gl.FLOAT, false, 0, 0);

    gl.uniformMatrix4fv(gl.getUniformLocation(globeProgram, 'uMvp'), false, mvp);
    gl.uniformMatrix4fv(gl.getUniformLocation(globeProgram, 'uModel'), false, model);
    gl.uniform1f(gl.getUniformLocation(globeProgram, 'uTime'), t);

    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.drawElements(gl.TRIANGLES, sphere.indices.length, gl.UNSIGNED_SHORT, 0);

    // 2) Draw Clustered Tournament Beacons
    if (beaconCount > 0) {
      gl.useProgram(beaconProgram);
      const bPos = gl.getAttribLocation(beaconProgram, 'aPos');
      const bSize = gl.getAttribLocation(beaconProgram, 'aSize');
      const bCol = gl.getAttribLocation(beaconProgram, 'aColor');

      gl.bindBuffer(gl.ARRAY_BUFFER, beaconPosBuf);
      gl.enableVertexAttribArray(bPos);
      gl.vertexAttribPointer(bPos, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, beaconSizeBuf);
      gl.enableVertexAttribArray(bSize);
      gl.vertexAttribPointer(bSize, 1, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, beaconColorBuf);
      gl.enableVertexAttribArray(bCol);
      gl.vertexAttribPointer(bCol, 3, gl.FLOAT, false, 0, 0);

      gl.uniformMatrix4fv(gl.getUniformLocation(beaconProgram, 'uMvp'), false, mvp);
      gl.uniform1f(gl.getUniformLocation(beaconProgram, 'uPulse'), 0.5 + 0.5 * Math.sin(t * 4.2));
      gl.drawArrays(gl.POINTS, 0, beaconCount);
    }

    if (typeof canvas.requestAnimationFrame === 'function') {
      canvas.requestAnimationFrame(renderFrame);
    }
  }

  function applyDrag(dx, dy) {
    velY = dx * 0.008;
    velX = dy * 0.008;
    rotY += velY;
    rotX = Math.max(-1.25, Math.min(1.25, rotX + velX));
  }

  function setZoomFactor(delta) {
    cameraZ = Math.max(-4.6, Math.min(-1.85, cameraZ + delta));
  }

  function pickClusterAt(tapX, tapY) {
    let best = null;
    let bestDistPx = 38;

    for (let i = 0; i < clusters.length; i++) {
      const c = clusters[i];
      const xyz = latLngToCartesian(c.lng, c.lat, 1.028);
      // Skip beacons on the far side of the globe
      const worldZ = lastModel[2] * xyz[0] + lastModel[6] * xyz[1] + lastModel[10] * xyz[2];
      if (worldZ < 0.05) continue;

      const projected = projectPoint(lastMvp, xyz[0], xyz[1], xyz[2]);
      if (!projected) continue;
      const sx = (projected.ndcX * 0.5 + 0.5) * width;
      const sy = (0.5 - projected.ndcY * 0.5) * height;
      const dist = Math.hypot(sx - tapX, sy - tapY);
      if (dist < bestDistPx) {
        bestDistPx = dist;
        best = c;
      }
    }
    return best;
  }

  renderFrame();

  return {
    setClusters,
    applyDrag,
    setZoomFactor,
    pickClusterAt,
    destroy: function () {
      running = false;
    }
  };
}

module.exports = {
  latLngToCartesian,
  createWebGlGlobeController
};
