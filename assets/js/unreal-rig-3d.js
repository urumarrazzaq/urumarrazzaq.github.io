let threeBundlePromise = null;

async function loadThreeModules() {
  if (!threeBundlePromise) {
    threeBundlePromise = (async () => {
      try {
        const localBase = new URL('../vendor/three/', import.meta.url).href;
        const [THREE, { OrbitControls }, { RoomEnvironment }, { RectAreaLightUniformsLib }] = await Promise.all([
          import(`${localBase}three.module.js`),
          import(`${localBase}OrbitControls.js`),
          import(`${localBase}RoomEnvironment.js`),
          import(`${localBase}RectAreaLightUniformsLib.js`)
        ]);
        return { THREE, OrbitControls, RoomEnvironment, RectAreaLightUniformsLib };
      } catch {
        const cdnBase = 'https://esm.sh/three@0.187.0';
        const [THREE, { OrbitControls }, { RoomEnvironment }, { RectAreaLightUniformsLib }] = await Promise.all([
          import(cdnBase),
          import(`${cdnBase}/examples/jsm/controls/OrbitControls.js`),
          import(`${cdnBase}/examples/jsm/environments/RoomEnvironment.js`),
          import(`${cdnBase}/examples/jsm/lights/RectAreaLightUniformsLib.js`)
        ]);
        return { THREE, OrbitControls, RoomEnvironment, RectAreaLightUniformsLib };
      }
    })().catch(err => {
      threeBundlePromise = null;
      throw err;
    });
  }
  return threeBundlePromise;
}

const ACCENT_HEX = {
  vermilion: { dark: 0xff5724, light: 0xc93218 },
  cobalt: { dark: 0x3b82f6, light: 0x1d4ed8 },
  emerald: { dark: 0x10b981, light: 0x047857 },
  amber: { dark: 0xf59e0b, light: 0xb45309 },
  violet: { dark: 0x8b5cf6, light: 0x6d28d9 }
};

const FINISH_PRESETS = {
  obsidian: {
    chassis: 0x1a1e29,
    chassisRoughness: 0.44,
    chassisMetalness: 0.68,
    yoke: 0x252b38,
    yokeRoughness: 0.56,
    yokeMetalness: 0.34,
    metal: 0x8f98aa,
    metalRoughness: 0.22,
    metalMetalness: 0.92,
    plinth: 0x151821
  },
  titanium: {
    chassis: 0x737d8c,
    chassisRoughness: 0.32,
    chassisMetalness: 0.84,
    yoke: 0x454d5b,
    yokeRoughness: 0.45,
    yokeMetalness: 0.62,
    metal: 0xcad3e0,
    metalRoughness: 0.16,
    metalMetalness: 0.96,
    plinth: 0x232833
  },
  sandstone: {
    chassis: 0x8a7d6a,
    chassisRoughness: 0.64,
    chassisMetalness: 0.18,
    yoke: 0x4a463f,
    yokeRoughness: 0.72,
    yokeMetalness: 0.15,
    metal: 0xb7ab98,
    metalRoughness: 0.26,
    metalMetalness: 0.85,
    plinth: 0x2c2924
  },
  cobalt: {
    chassis: 0x203554,
    chassisRoughness: 0.36,
    chassisMetalness: 0.72,
    yoke: 0x182538,
    yokeRoughness: 0.52,
    yokeMetalness: 0.42,
    metal: 0x99b3d6,
    metalRoughness: 0.2,
    metalMetalness: 0.92,
    plinth: 0x131b29
  }
};

const CAMERA_PRESETS = {
  hero: { pos: [4.6, 2.85, 5.1], target: [0, 1.38, 0] },
  optics: { pos: [1.95, 1.85, 2.75], target: [0, 1.52, 0.25] },
  tactical: { pos: [0.01, 7.2, 4.1], target: [0, 0.9, 0] },
  low: { pos: [-3.9, 1.05, 4.35], target: [0, 1.55, 0] }
};

function detectSoftwareWebGL() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function smoothstep(x, min, max) {
  if (x <= min) return 0;
  if (x >= max) return 1;
  const t = (x - min) / (max - min);
  return t * t * (3 - 2 * t);
}

function groundHeightAt(x, z) {
  const r = Math.hypot(x, z);
  if (r <= 3.3) return 0;
  const blend = smoothstep(r, 3.3, 9.5);
  const ridgeA = Math.sin(x * 0.24 + 0.5) * Math.cos(z * 0.22 - 0.3) * 1.15;
  const ridgeB = Math.sin((x + z) * 0.42) * 0.42;
  const basin = Math.max(0, (r - 12) * 0.085);
  return (ridgeA + ridgeB + basin) * blend;
}

function createProceduralArmorMaps(THREE, maxAniso) {
  const size = 512;
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');

  // Base surface
  actx.fillStyle = '#d4d8df';
  actx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Subtle brushed metal micro-grain
  for (let y = 0; y < size; y += 2) {
    const shade = 205 + Math.round(Math.sin(y * 0.37) * 10 + ((y * 17) % 13) - 6);
    actx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    actx.fillRect(0, y, size, 1);

    const bShade = 122 + ((y * 23) % 18);
    bctx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    bctx.fillRect(0, y, size, 1);
  }

  // Precision milled armor panel seams
  actx.strokeStyle = 'rgba(30, 34, 42, 0.34)';
  actx.lineWidth = 3;
  bctx.strokeStyle = '#303030';
  bctx.lineWidth = 4;

  const panels = [
    [28, 28, 212, 212],
    [268, 28, 216, 212],
    [28, 268, 456, 216]
  ];
  for (const [x, y, w, h] of panels) {
    actx.strokeRect(x, y, w, h);
    bctx.strokeRect(x, y, w, h);
    // Corner fastener bolts
    for (const [bx, by] of [[x + 14, y + 14], [x + w - 14, y + 14], [x + 14, y + h - 14], [x + w - 14, y + h - 14]]) {
      actx.fillStyle = 'rgba(55, 62, 74, 0.55)';
      actx.beginPath();
      actx.arc(bx, by, 4, 0, Math.PI * 2);
      actx.fill();

      bctx.fillStyle = '#d8d8d8';
      bctx.beginPath();
      bctx.arc(bx, by, 4, 0, Math.PI * 2);
      bctx.fill();
    }
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAniso;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAniso;

  return { map, bumpMap };
}

function createTerrainContourMap(THREE, maxAniso, isLight) {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = isLight ? '#d8d3c8' : '#10131c';
  ctx.fillRect(0, 0, size, size);

  // Subtle world grid
  ctx.strokeStyle = isLight ? 'rgba(20, 22, 26, 0.075)' : 'rgba(220, 228, 244, 0.065)';
  ctx.lineWidth = 1;
  const step = 32;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Concentric calibration rings around the centered plinth
  const cx = size * 0.5;
  const cy = size * 0.5;
  for (let r = 64; r <= 448; r += 64) {
    ctx.strokeStyle = r === 64
      ? (isLight ? 'rgba(18, 18, 17, 0.22)' : 'rgba(255, 255, 255, 0.16)')
      : (isLight ? 'rgba(18, 18, 17, 0.085)' : 'rgba(255, 255, 255, 0.075)');
    ctx.lineWidth = r === 64 ? 2.5 : 1.25;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Compass / range tick marks
  ctx.strokeStyle = isLight ? 'rgba(18, 18, 17, 0.2)' : 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  for (let a = 0; a < 36; a++) {
    const ang = (a / 36) * Math.PI * 2;
    const inner = a % 3 === 0 ? 114 : 120;
    const outer = 128;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
    ctx.lineTo(cx + Math.cos(ang) * outer, cy + Math.sin(ang) * outer);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createContactShadowTexture(THREE) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 18, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.5, 'rgba(0, 0, 0, 0.32)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPolygonShape(THREE, sides, radius) {
  const shape = new THREE.Shape();
  for (let i = 0; i < sides; i++) {
    const ang = (i / sides) * Math.PI * 2 + Math.PI / sides;
    const x = Math.cos(ang) * radius;
    const y = Math.sin(ang) * radius;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

class ProceduralRigAudio {
  constructor() {
    this.ctx = null;
    this.enabled = false;
  }

  setEnabled(next) {
    this.enabled = Boolean(next);
    if (!this.enabled) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!this.ctx) this.ctx = new AudioCtx();
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    this.playClick(520, 0.05);
  }

  playClick(freq = 440, duration = 0.055) {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.62, now + duration);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playRadarPing() {
    if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.32);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  dispose() {
    this.enabled = false;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export async function initUnrealRigLab(mountEl, options = {}) {
  if (!mountEl) return null;

  let libs;
  try {
    libs = await loadThreeModules();
  } catch {
    mountEl.innerHTML = '<div class="lab-fallback"><strong>3D Viewport Unavailable</strong><p>Could not load Three.js renderer resources.</p></div>';
    return null;
  }

  const { THREE, OrbitControls, RoomEnvironment, RectAreaLightUniformsLib } = libs;

  // Pre-allocated scratch math helpers — zero allocations inside the render loop
  const _vec3A = new THREE.Vector3();
  const _targetWorld = new THREE.Vector3(0, 1.35, 4.2);
  const _dummy = new THREE.Object3D();
  const _rayPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const _ndc = new THREE.Vector2();
  const _raycaster = new THREE.Raycaster();
  const _accentColor = new THREE.Color(0xff5724);
  const _tmpColor = new THREE.Color();

  const compact = Boolean(options.compact);
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let isLight = (options.theme || document.documentElement.dataset.theme) === 'light';
  let accentName = options.accent || document.documentElement.dataset.accent || 'vermilion';
  let finishName = options.finish || 'obsidian';
  let behaviorMode = options.mode || 'patrol'; // 'patrol' | 'track' | 'scan'
  let targetExplode = Number(options.explode || 0);
  let currentExplode = targetExplode;
  let inView = true;
  let disposed = false;

  const isSoftwareGl = detectSoftwareWebGL();
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance'
    });
  } catch {
    mountEl.innerHTML = '<div class="lab-fallback"><strong>3D Viewport Ready</strong><p>WebGL acceleration is unavailable in this browser context.</p></div>';
    return null;
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute('aria-label', 'Interactive 3D Autonomous Sentinel Rig viewport');
  mountEl.replaceChildren(renderer.domElement);

  const scene = new THREE.Scene();
  const getSkyColor = () => (isLight ? 0xe8e4da : 0x07080c);
  const getAccentHex = () => {
    const pair = ACCENT_HEX[accentName] || ACCENT_HEX.vermilion;
    return isLight ? pair.light : pair.dark;
  };
  _accentColor.setHex(getAccentHex());

  scene.background = new THREE.Color(getSkyColor());
  scene.fog = new THREE.FogExp2(getSkyColor(), compact ? 0.032 : 0.025);

  // Studio environment reflections on every device
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envRenderTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRenderTarget.texture;
  pmremGenerator.dispose();

  const initWidth = Math.max(240, mountEl.clientWidth || window.innerWidth);
  const initHeight = Math.max(200, mountEl.clientHeight || window.innerHeight);
  const camera = new THREE.PerspectiveCamera(compact ? 42 : 44, initWidth / initHeight, 0.1, 140);
  camera.position.set(...CAMERA_PRESETS.hero.pos);
  renderer.setSize(initWidth, initHeight, false);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...CAMERA_PRESETS.hero.target);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.065;
  controls.minDistance = 2.8;
  controls.maxDistance = 16.5;
  controls.maxPolarAngle = Math.PI * 0.475;
  controls.minPolarAngle = 0.18;
  controls.enablePan = !compact;
  controls.update();

  // Warm key light + cool Hemisphere fill + rim backlight
  const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.35);
  keyLight.position.set(6.5, 9.5, 5.5);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 28;
  const shadowSpan = 6.5;
  keyLight.shadow.camera.left = -shadowSpan;
  keyLight.shadow.camera.right = shadowSpan;
  keyLight.shadow.camera.top = shadowSpan;
  keyLight.shadow.camera.bottom = -shadowSpan;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const hemiLight = new THREE.HemisphereLight(
    isLight ? 0xcfe0ff : 0x92b4f2,
    isLight ? 0x8a8172 : 0x1a1e2b,
    0.92
  );
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight(getAccentHex(), 1.15);
  rimLight.position.set(-5.5, 4.2, -6.2);
  scene.add(rimLight);

  let softboxLight = null;
  if (!isSoftwareGl) {
    RectAreaLightUniformsLib.init();
    softboxLight = new THREE.RectAreaLight(0xffffff, 2.4, 5.5, 2.2);
    softboxLight.position.set(0, 6.2, 2.4);
    softboxLight.lookAt(0, 1.3, 0);
    scene.add(softboxLight);
  }

  // Track disposable resources cleanly
  const disposables = [];
  const trackGeo = g => { disposables.push(g); return g; };
  const trackMat = m => { disposables.push(m); return m; };
  const trackTex = t => { disposables.push(t); return t; };

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const armorMaps = createProceduralArmorMaps(THREE, maxAniso);
  trackTex(armorMaps.map);
  trackTex(armorMaps.bumpMap);

  let terrainTex = trackTex(createTerrainContourMap(THREE, maxAniso, isLight));
  const contactTex = trackTex(createContactShadowTexture(THREE));

  // Open undulating terrain with Radar Scan Shader Injection (onBeforeCompile)
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(78, 78, 96, 96));
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i);
    tPos.setY(i, groundHeightAt(x, z));
  }
  terrainGeo.computeVertexNormals();

  const terrainUniforms = {
    uScanRadius: { value: -10 },
    uScanStrength: { value: 0 },
    uAccentColor: { value: _accentColor.clone() }
  };

  const terrainMat = trackMat(new THREE.MeshStandardMaterial({
    map: terrainTex,
    roughness: 0.88,
    metalness: 0.08
  }));
  terrainMat.onBeforeCompile = shader => {
    shader.uniforms.uScanRadius = terrainUniforms.uScanRadius;
    shader.uniforms.uScanStrength = terrainUniforms.uScanStrength;
    shader.uniforms.uAccentColor = terrainUniforms.uAccentColor;
    shader.vertexShader = 'varying vec3 vWorldPos;\n' + shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
    );
    shader.fragmentShader = 'varying vec3 vWorldPos;\nuniform float uScanRadius;\nuniform float uScanStrength;\nuniform vec3 uAccentColor;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float distR = length(vWorldPos.xz);
      float ringBand = smoothstep(0.9, 0.0, abs(distR - uScanRadius));
      float innerTrail = smoothstep(3.8, 0.0, max(0.0, uScanRadius - distR)) * step(distR, uScanRadius);
      totalEmissiveRadiance += uAccentColor * (ringBand * 1.45 + innerTrail * 0.28) * uScanStrength;`
    );
  };

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // Soft radial contact shadow plane directly beneath the rig
  const contactShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(4.2, 4.2)),
    trackMat(new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      opacity: 0.56,
      depthWrite: false
    }))
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  scene.add(contactShadow);

  // Instanced rock outcrops framing the outdoor horizon (zero floating, deterministic heights)
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(0.95, 1));
  const rPos = rockGeo.attributes.position;
  for (let i = 0; i < rPos.count; i++) {
    const vx = rPos.getX(i);
    const vy = rPos.getY(i);
    const vz = rPos.getZ(i);
    const n = 0.84 + 0.24 * Math.sin(vx * 3.1 + vz * 2.7);
    rPos.setXYZ(i, vx * n, vy * (vy < 0 ? 0.55 : n * 1.15), vz * n);
  }
  rockGeo.computeVertexNormals();
  const rockMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.04,
    envMapIntensity: 0.28,
    flatShading: true
  }));
  const ROCK_COUNT = 48;
  const rockInstanced = new THREE.InstancedMesh(rockGeo, rockMat, ROCK_COUNT);
  rockInstanced.castShadow = !isSoftwareGl;
  rockInstanced.receiveShadow = true;
  for (let i = 0; i < ROCK_COUNT; i++) {
    const angle = (i / ROCK_COUNT) * Math.PI * 2 + Math.sin(i * 1.9) * 0.14;
    const dist = 7.4 + ((i * 7) % 19) * 0.95;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const gy = groundHeightAt(x, z);
    const s = 0.85 + ((i * 13) % 10) * 0.032; // ±15% natural scale variation
    _dummy.position.set(x, gy + 0.16 * s, z);
    _dummy.rotation.set(((i * 5) % 7) * 0.08, angle + i, ((i * 3) % 5) * 0.07);
    _dummy.scale.set(s * 1.25, s * (0.85 + (i % 3) * 0.22), s);
    _dummy.updateMatrix();
    rockInstanced.setMatrixAt(i, _dummy.matrix);
    const shade = (isLight ? 0.34 : 0.045) + ((i * 11) % 7) * (isLight ? 0.018 : 0.008);
    _tmpColor.setRGB(shade, shade * 1.01, shade * 1.04);
    rockInstanced.setColorAt(i, _tmpColor);
  }
  rockInstanced.instanceMatrix.needsUpdate = true;
  if (rockInstanced.instanceColor) rockInstanced.instanceColor.needsUpdate = true;
  rockInstanced.computeBoundingSphere();
  scene.add(rockInstanced);

  // Instanced atmospheric telemetry motes
  const MOTE_COUNT = 54;
  const moteGeo = trackGeo(new THREE.OctahedronGeometry(0.032, 0));
  const moteMat = trackMat(new THREE.MeshBasicMaterial({
    color: getAccentHex(),
    transparent: true,
    opacity: 0.7
  }));
  const moteInstanced = new THREE.InstancedMesh(moteGeo, moteMat, MOTE_COUNT);
  moteInstanced.frustumCulled = false;
  const moteSeeds = Array.from({ length: MOTE_COUNT }, (_, i) => ({
    angle: (i / MOTE_COUNT) * Math.PI * 2,
    radius: 2.3 + ((i * 17) % 13) * 0.45,
    baseY: 0.45 + ((i * 11) % 15) * 0.19,
    speed: 0.14 + (i % 6) * 0.045,
    phase: i * 0.71
  }));
  scene.add(moteInstanced);

  // Materials for the 10-part Composite Autonomous Sentinel Rig
  const finish = FINISH_PRESETS[finishName] || FINISH_PRESETS.obsidian;
  const plinthMat = trackMat(new THREE.MeshStandardMaterial({
    color: finish.plinth,
    roughness: 0.76,
    metalness: 0.32,
    bumpMap: armorMaps.bumpMap,
    bumpScale: 0.015
  }));
  const chassisMat = trackMat(new THREE.MeshStandardMaterial({
    color: finish.chassis,
    map: armorMaps.map,
    bumpMap: armorMaps.bumpMap,
    bumpScale: 0.024,
    roughness: finish.chassisRoughness,
    metalness: finish.chassisMetalness
  }));
  const yokeMat = trackMat(new THREE.MeshStandardMaterial({
    color: finish.yoke,
    roughness: finish.yokeRoughness,
    metalness: finish.yokeMetalness
  }));
  const machinedMetalMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: finish.metal,
    roughness: finish.metalRoughness,
    metalness: finish.metalMetalness,
    clearcoat: 0.35,
    clearcoatRoughness: 0.2
  }));
  const conduitMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x161922,
    roughness: 0.82,
    metalness: 0.14
  }));
  const lensMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0xdff6ff,
    roughness: 0.05,
    metalness: 0.0,
    ior: 1.77,
    thickness: 0.9,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transmission: isSoftwareGl ? 0 : 0.92,
    transparent: true,
    opacity: isSoftwareGl ? 0.38 : 1.0
  }));
  const emissiveAccentMat = trackMat(new THREE.MeshStandardMaterial({
    color: getAccentHex(),
    emissive: getAccentHex(),
    emissiveIntensity: 1.6,
    roughness: 0.25,
    metalness: 0.2
  }));

  // Composite Hero Root (bottom-center pivoted at y = 0)
  const rigRoot = new THREE.Group();
  scene.add(rigRoot);

  const inspectableMeshes = [];
  const explodedParts = [];
  let selectedMesh = null;

  function registerPart(object, key, title, spec, explodeDir, explodeDist) {
    const basePos = object.position.clone();
    explodedParts.push({
      object,
      basePos,
      dir: new THREE.Vector3(...explodeDir).normalize(),
      dist: explodeDist
    });
    object.traverse(child => {
      if (child.isMesh) {
        child.castShadow = !isSoftwareGl;
        child.receiveShadow = true;
        child.userData.inspect = { key, title, spec };
        inspectableMeshes.push(child);
      }
    });
    return object;
  }

  // 1. Armored Foundation Plinth (ExtrudeGeometry beveled octagon + anchor bolts)
  const plinthGroup = new THREE.Group();
  const baseShape = createPolygonShape(THREE, 8, 1.48);
  const baseGeo = trackGeo(new THREE.ExtrudeGeometry(baseShape, {
    depth: 0.2,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.055,
    bevelSegments: 2
  }));
  baseGeo.rotateX(-Math.PI / 2);
  baseGeo.translate(0, 0.045, 0);
  const plinthSlab = new THREE.Mesh(baseGeo, plinthMat);
  plinthGroup.add(plinthSlab);

  const boltGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.08, 0.09, 6));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bolt = new THREE.Mesh(boltGeo, machinedMetalMat);
    bolt.position.set(Math.cos(a) * 1.18, 0.29, Math.sin(a) * 1.18);
    plinthGroup.add(bolt);
  }
  rigRoot.add(plinthGroup);
  registerPart(
    plinthGroup,
    'plinth',
    'Armored Foundation Plinth',
    'Beveled octagonal anchor pad with 6 hex tie-down lugs seated flush at world ground.',
    [0, -1, 0],
    0.35
  );

  // 2. Stepped Yaw Swivel Bearing Collar (LatheGeometry)
  const yawGroup = new THREE.Group();
  yawGroup.position.set(0, 0.29, 0);
  rigRoot.add(yawGroup);

  const swivelProfile = [
    new THREE.Vector2(0.45, 0),
    new THREE.Vector2(0.95, 0),
    new THREE.Vector2(0.95, 0.08),
    new THREE.Vector2(0.84, 0.14),
    new THREE.Vector2(0.84, 0.24),
    new THREE.Vector2(0.72, 0.3),
    new THREE.Vector2(0.45, 0.3)
  ];
  const swivelGeo = trackGeo(new THREE.LatheGeometry(swivelProfile, 40));
  const swivelMesh = new THREE.Mesh(swivelGeo, machinedMetalMat);
  yawGroup.add(swivelMesh);
  registerPart(
    swivelMesh,
    'swivel',
    'Azimuth Bearing Race',
    'CNC-lathed dual-stepped titanium bearing ring driving 360° damped yaw rotation.',
    [0, -1, 0],
    0.25
  );

  // 3. Twin Articulated Yoke Arms (beveled ExtrudeGeometry)
  const yokeGroup = new THREE.Group();
  yokeGroup.position.set(0, 0.3, 0);
  yawGroup.add(yokeGroup);

  const armShape = new THREE.Shape();
  armShape.moveTo(-0.36, 0);
  armShape.lineTo(0.36, 0);
  armShape.lineTo(0.24, 0.92);
  armShape.lineTo(-0.18, 0.96);
  armShape.closePath();
  const armGeo = trackGeo(new THREE.ExtrudeGeometry(armShape, {
    depth: 0.13,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2
  }));
  armGeo.rotateY(Math.PI / 2);

  const leftArm = new THREE.Mesh(armGeo, yokeMat);
  leftArm.position.set(-0.74, 0, 0);
  yokeGroup.add(leftArm);
  registerPart(
    leftArm,
    'yoke-left',
    'Port Yoke Strut',
    'Beveled composite armor cheek absorbing recoil and housing the elevation trunnion.',
    [-1, 0.2, 0],
    0.72
  );

  const rightArm = new THREE.Mesh(armGeo, yokeMat);
  rightArm.position.set(0.61, 0, 0);
  yokeGroup.add(rightArm);
  registerPart(
    rightArm,
    'yoke-right',
    'Starboard Yoke Strut',
    'Symmetric armor yoke paired with internal rotary actuator bearings.',
    [1, 0.2, 0],
    0.72
  );

  // Elevation Pitch Assembly
  const pitchGroup = new THREE.Group();
  pitchGroup.position.set(0, 1.06, 0);
  yawGroup.add(pitchGroup);

  // 4. Composite Armored Core Chassis (ExtrudeGeometry + bump/albedo map)
  const chassisShape = new THREE.Shape();
  chassisShape.moveTo(-0.48, -0.32);
  chassisShape.lineTo(0.56, -0.32);
  chassisShape.lineTo(0.66, 0.06);
  chassisShape.lineTo(0.42, 0.38);
  chassisShape.lineTo(-0.46, 0.36);
  chassisShape.lineTo(-0.6, 0.04);
  chassisShape.closePath();
  const chassisGeo = trackGeo(new THREE.ExtrudeGeometry(chassisShape, {
    depth: 0.92,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.055,
    bevelSegments: 3
  }));
  chassisGeo.rotateY(Math.PI / 2);
  chassisGeo.translate(-0.46, 0, 0);
  const chassisMesh = new THREE.Mesh(chassisGeo, chassisMat);
  pitchGroup.add(chassisMesh);
  registerPart(
    chassisMesh,
    'chassis',
    'Composite Core Housing',
    'Procedural panel-seamed armor chassis with bump/roughness variation and IBL reflections.',
    [0, 0.6, -0.4],
    0.55
  );

  // 5. Hydraulic Elevation Pistons & Braided Tube Conduits
  const conduitsGroup = new THREE.Group();
  const pistonGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, 0.64, 16));
  const pistonSleeveGeo = trackGeo(new THREE.CylinderGeometry(0.082, 0.082, 0.34, 16));

  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.48, -0.22, -0.36),
      new THREE.Vector3(side * 0.62, -0.05, -0.58),
      new THREE.Vector3(side * 0.44, 0.24, -0.45),
      new THREE.Vector3(side * 0.28, 0.3, -0.22)
    ]);
    const tubeGeo = trackGeo(new THREE.TubeGeometry(curve, 24, 0.034, 10, false));
    conduitsGroup.add(new THREE.Mesh(tubeGeo, conduitMat));

    const rod = new THREE.Mesh(pistonGeo, machinedMetalMat);
    rod.position.set(side * 0.56, -0.15, 0.14);
    rod.rotation.x = 0.42;
    conduitsGroup.add(rod);

    const sleeve = new THREE.Mesh(pistonSleeveGeo, yokeMat);
    sleeve.position.set(side * 0.56, -0.26, 0.08);
    sleeve.rotation.x = 0.42;
    conduitsGroup.add(sleeve);
  }
  pitchGroup.add(conduitsGroup);
  registerPart(
    conduitsGroup,
    'hydraulics',
    'Hydraulic Conduits & Actuators',
    'Catmull-Rom spline braided pressure lines and high-polish chrome elevation dampers.',
    [0, -0.25, -1],
    0.65
  );

  // 6. Machined Optical Shroud & Cooling Barrel (LatheGeometry)
  const barrelGroup = new THREE.Group();
  barrelGroup.position.set(0, 0.04, 0.56);
  const shroudProfile = [
    new THREE.Vector2(0.28, 0),
    new THREE.Vector2(0.32, 0.04),
    new THREE.Vector2(0.32, 0.28),
    new THREE.Vector2(0.26, 0.34),
    new THREE.Vector2(0.26, 0.52),
    new THREE.Vector2(0.3, 0.56),
    new THREE.Vector2(0.3, 0.68),
    new THREE.Vector2(0.22, 0.72),
    new THREE.Vector2(0.22, 0.56)
  ];
  const shroudGeo = trackGeo(new THREE.LatheGeometry(shroudProfile, 32));
  shroudGeo.rotateX(Math.PI / 2);
  const shroudMesh = new THREE.Mesh(shroudGeo, machinedMetalMat);
  barrelGroup.add(shroudMesh);
  pitchGroup.add(barrelGroup);
  registerPart(
    barrelGroup,
    'optics-shroud',
    'Optical Rail Shroud',
    'Stepped LatheGeometry muzzle sleeve with machined thermal dissipation ribs.',
    [0, 0, 1],
    0.78
  );

  // 7. Recessed Sapphire Optical Sensor Lens (Physical Glass + Reticle Core)
  const opticsGroup = new THREE.Group();
  opticsGroup.position.set(0, 0.04, 1.12);
  const irisCore = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 24)),
    emissiveAccentMat
  );
  irisCore.rotation.x = Math.PI / 2;
  opticsGroup.add(irisCore);

  const lensDomeGeo = trackGeo(new THREE.SphereGeometry(0.195, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.52));
  lensDomeGeo.rotateX(Math.PI / 2);
  const lensDome = new THREE.Mesh(lensDomeGeo, lensMat);
  lensDome.renderOrder = 4;
  opticsGroup.add(lensDome);
  pitchGroup.add(opticsGroup);
  registerPart(
    opticsGroup,
    'sapphire-lens',
    'Sapphire Optical Array',
    'Transmissive physical glass lens (IOR 1.77, clearcoat 1.0) over active tracking iris.',
    [0, 0, 1],
    1.22
  );

  // 8. Orbital Gyro Stabilizer Ring
  const gyroGroup = new THREE.Group();
  gyroGroup.position.set(0, 0.06, -0.02);
  const gyroRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.86, 0.036, 12, 56)),
    machinedMetalMat
  );
  gyroRing.rotation.x = Math.PI * 0.38;
  gyroGroup.add(gyroRing);

  const nodeGeo = trackGeo(new THREE.BoxGeometry(0.1, 0.1, 0.12));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const node = new THREE.Mesh(nodeGeo, emissiveAccentMat);
    node.position.set(Math.cos(a) * 0.86, Math.sin(a) * 0.86 * Math.cos(Math.PI * 0.38), Math.sin(a) * 0.86 * Math.sin(Math.PI * 0.38));
    gyroGroup.add(node);
  }
  pitchGroup.add(gyroGroup);
  registerPart(
    gyroGroup,
    'gyro-ring',
    'Orbital Gyro Stabilizer',
    'Dynamic inertial counter-ring with cardinal telemetry nodes.',
    [0, 0.9, 0.2],
    0.84
  );

  // 9. Dorsal Telemetry Fin & Accent Emissive Conduit Strips
  const finGroup = new THREE.Group();
  finGroup.position.set(0, 0.42, -0.14);
  const finShape = new THREE.Shape();
  finShape.moveTo(-0.34, 0);
  finShape.lineTo(0.28, 0);
  finShape.lineTo(0.08, 0.32);
  finShape.lineTo(-0.28, 0.24);
  finShape.closePath();
  const finGeo = trackGeo(new THREE.ExtrudeGeometry(finShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.015,
    bevelSegments: 2
  }));
  finGeo.rotateY(Math.PI / 2);
  finGeo.translate(-0.035, 0, 0);
  finGroup.add(new THREE.Mesh(finGeo, yokeMat));

  const accentStrip = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.095, 0.045, 0.44)),
    emissiveAccentMat
  );
  accentStrip.position.set(0, 0.26, -0.04);
  finGroup.add(accentStrip);
  pitchGroup.add(finGroup);
  registerPart(
    finGroup,
    'telemetry-fin',
    'Dorsal Telemetry Fin',
    'Uplink antenna blade with theme-synced emissive diagnostic strips.',
    [0, 1, -0.2],
    0.72
  );

  // 10. Volumetric Target Beam & Ground Lock Reticle (visible during Target Track mode)
  const laserMat = trackMat(new THREE.LineBasicMaterial({
    color: getAccentHex(),
    transparent: true,
    opacity: 0.85
  }));
  const laserGeo = trackGeo(new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 1)
  ]));
  const laserLine = new THREE.Line(laserGeo, laserMat);
  laserLine.visible = false;
  scene.add(laserLine);

  const lockReticle = new THREE.Mesh(
    trackGeo(new THREE.RingGeometry(0.18, 0.27, 32)),
    trackMat(new THREE.MeshBasicMaterial({
      color: getAccentHex(),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88
    }))
  );
  lockReticle.rotation.x = -Math.PI / 2;
  lockReticle.visible = false;
  scene.add(lockReticle);

  // Highlight ring around selected inspection part
  const audio = new ProceduralRigAudio();
  let camTransition = null;

  controls.addEventListener('start', () => {
    camTransition = null;
  });

  function clearSelectionHighlight() {
    if (!selectedMesh) return;
    const prev = selectedMesh;
    selectedMesh = null;
    if (prev.userData.origEmissiveHex !== undefined && prev.material?.emissive) {
      prev.material.emissive.setHex(prev.userData.origEmissiveHex);
      prev.material.emissiveIntensity = prev.userData.origEmissiveIntensity ?? 1;
    }
  }

  function selectPartMesh(mesh) {
    clearSelectionHighlight();
    if (!mesh || !mesh.userData.inspect) {
      options.onInspectPart?.(null);
      return;
    }
    selectedMesh = mesh;
    if (mesh.material?.emissive && mesh.material !== emissiveAccentMat) {
      mesh.userData.origEmissiveHex = mesh.material.emissive.getHex();
      mesh.userData.origEmissiveIntensity = mesh.material.emissiveIntensity;
      mesh.material.emissive.setHex(getAccentHex());
      mesh.material.emissiveIntensity = 0.38;
    }
    audio.playClick(640, 0.06);
    options.onInspectPart?.(mesh.userData.inspect);
  }

  // Pointer tracking & click inspection
  let pointerDownX = 0;
  let pointerDownY = 0;
  let hasPointerTarget = false;

  const updateNDC = event => {
    const rect = renderer.domElement.getBoundingClientRect();
    _ndc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  };

  const onPointerDown = e => {
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
  };

  const onPointerMove = e => {
    updateNDC(e);
    hasPointerTarget = true;
    if (behaviorMode === 'track') {
      _raycaster.setFromCamera(_ndc, camera);
      if (_raycaster.ray.intersectPlane(_rayPlane, _vec3A)) {
        _vec3A.x = THREE.MathUtils.clamp(_vec3A.x, -9.5, 9.5);
        _vec3A.z = THREE.MathUtils.clamp(_vec3A.z, -9.5, 9.5);
        _vec3A.y = groundHeightAt(_vec3A.x, _vec3A.z) + 0.04;
        _targetWorld.copy(_vec3A);
      }
    }
  };

  const onPointerUp = e => {
    const dist = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
    if (dist > 6) return; // Dragging OrbitControls, not clicking
    updateNDC(e);
    _raycaster.setFromCamera(_ndc, camera);
    const hits = _raycaster.intersectObjects(inspectableMeshes, false);
    if (hits.length > 0) {
      selectPartMesh(hits[0].object);
    } else if (behaviorMode === 'track') {
      if (_raycaster.ray.intersectPlane(_rayPlane, _vec3A)) {
        _vec3A.x = THREE.MathUtils.clamp(_vec3A.x, -9.5, 9.5);
        _vec3A.z = THREE.MathUtils.clamp(_vec3A.z, -9.5, 9.5);
        _vec3A.y = groundHeightAt(_vec3A.x, _vec3A.z) + 0.04;
        _targetWorld.copy(_vec3A);
        audio.playClick(780, 0.05);
      }
    } else {
      selectPartMesh(null);
    }
  };

  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  renderer.domElement.addEventListener('pointermove', onPointerMove);
  renderer.domElement.addEventListener('pointerup', onPointerUp);

  // WebGL context loss guard
  const onContextLost = e => {
    e.preventDefault();
    stopLoop();
  };
  const onContextRestored = () => {
    if (!disposed) syncLoop();
  };
  renderer.domElement.addEventListener('webglcontextlost', onContextLost);
  renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

  // Resize observer keeps aspect crisp without forcing scrollbars
  const resizeObserver = new ResizeObserver(() => {
    if (disposed) return;
    const w = Math.max(240, mountEl.clientWidth);
    const h = Math.max(200, mountEl.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    if (reducedMotionQuery.matches) renderer.render(scene, camera);
  });
  resizeObserver.observe(mountEl);

  let intersectionObserver = null;
  if (compact && window.IntersectionObserver) {
    intersectionObserver = new IntersectionObserver(entries => {
      inView = entries[0]?.isIntersecting ?? true;
      syncLoop();
    }, { threshold: 0.05 });
    intersectionObserver.observe(mountEl);
  }

  // GPU shader warm-up once after scene setup
  if (!isSoftwareGl) renderer.compile(scene, camera);

  // Animation loop with software WebGL afterDraw GPU sync pacing
  let lastTimeMs = performance.now();
  let frameId = 0;
  let elapsed = 0;
  let scanCycle = 0;
  let lastScanCycleIndex = -1;

  function updateScene(dt) {
    elapsed += dt;

    // Smooth camera preset transition
    if (camTransition) {
      const alpha = 1 - Math.exp(-5.5 * dt);
      camera.position.lerp(camTransition.pos, alpha);
      controls.target.lerp(camTransition.target, alpha);
      if (camera.position.distanceTo(camTransition.pos) < 0.025 && controls.target.distanceTo(camTransition.target) < 0.025) {
        camera.position.copy(camTransition.pos);
        controls.target.copy(camTransition.target);
        camTransition = null;
      }
    }

    // Damped exploded view interpolation
    currentExplode = THREE.MathUtils.damp(currentExplode, targetExplode, 7.5, dt);
    for (const part of explodedParts) {
      part.object.position.copy(part.basePos).addScaledVector(part.dir, part.dist * currentExplode);
    }

    // Turret yaw & pitch kinematics
    let desiredYaw = Math.sin(elapsed * 0.55) * 0.72;
    let desiredPitch = Math.sin(elapsed * 0.9) * 0.09 - 0.05;

    if (behaviorMode === 'track') {
      if (!hasPointerTarget) {
        _targetWorld.set(Math.sin(elapsed * 0.7) * 4.4, groundHeightAt(Math.sin(elapsed * 0.7) * 4.4, 3.8) + 0.04, 3.6 + Math.cos(elapsed * 0.5) * 1.6);
      }
      desiredYaw = Math.atan2(_targetWorld.x, _targetWorld.z);
      const horizDist = Math.max(0.6, Math.hypot(_targetWorld.x, _targetWorld.z));
      const heightDelta = 1.38 - _targetWorld.y;
      desiredPitch = THREE.MathUtils.clamp(Math.atan2(heightDelta, horizDist) * 0.75, -0.35, 0.42);

      // Update laser sight from lens world origin to target point
      opticsGroup.getWorldPosition(_vec3A);
      const posAttr = laserGeo.attributes.position;
      posAttr.setXYZ(0, _vec3A.x, _vec3A.y, _vec3A.z);
      posAttr.setXYZ(1, _targetWorld.x, _targetWorld.y + 0.02, _targetWorld.z);
      posAttr.needsUpdate = true;
      laserLine.visible = true;
      lockReticle.visible = true;
      lockReticle.position.set(_targetWorld.x, _targetWorld.y + 0.04, _targetWorld.z);
      lockReticle.rotation.z = elapsed * 1.4;
    } else {
      laserLine.visible = false;
      lockReticle.visible = false;
    }

    if (behaviorMode === 'scan') {
      desiredYaw = elapsed * 0.95;
      desiredPitch = -0.06 + Math.sin(elapsed * 2.2) * 0.12;
      scanCycle = (elapsed * 0.42) % 1;
      const cycleIndex = Math.floor(elapsed * 0.42);
      if (cycleIndex !== lastScanCycleIndex) {
        lastScanCycleIndex = cycleIndex;
        audio.playRadarPing();
      }
      terrainUniforms.uScanRadius.value = 1.2 + scanCycle * 25.0;
      terrainUniforms.uScanStrength.value = Math.sin(scanCycle * Math.PI);
    } else {
      terrainUniforms.uScanStrength.value = THREE.MathUtils.damp(terrainUniforms.uScanStrength.value, 0, 5, dt);
    }

    // Wrap shortest yaw angle cleanly
    const yawDiff = Math.atan2(Math.sin(desiredYaw - yawGroup.rotation.y), Math.cos(desiredYaw - yawGroup.rotation.y));
    yawGroup.rotation.y += yawDiff * (1 - Math.exp(-6.5 * dt));
    pitchGroup.rotation.x = THREE.MathUtils.damp(pitchGroup.rotation.x, desiredPitch, 6.5, dt);

    // Gyro stabilizer continuous spin
    gyroRing.rotation.z += dt * (behaviorMode === 'scan' ? 2.4 : 0.85);

    // Zero-GC instanced motes animation
    for (let i = 0; i < MOTE_COUNT; i++) {
      const m = moteSeeds[i];
      const a = m.angle + elapsed * m.speed * 0.25;
      const y = m.baseY + Math.sin(elapsed * 1.2 + m.phase) * 0.18;
      _dummy.position.set(Math.cos(a) * m.radius, y, Math.sin(a) * m.radius);
      _dummy.rotation.set(elapsed + m.phase, elapsed * 0.7, 0);
      _dummy.scale.setScalar(0.75 + 0.35 * Math.sin(elapsed * 2.0 + m.phase));
      _dummy.updateMatrix();
      moteInstanced.setMatrixAt(i, _dummy.matrix);
    }
    moteInstanced.instanceMatrix.needsUpdate = true;

    controls.update();
  }

  function afterDraw(cb) {
    const gl = renderer.getContext();
    if (!gl || !gl.fenceSync) {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  function tick() {
    frameId = 0;
    if (disposed || document.hidden || !inView || reducedMotionQuery.matches) return;
    const now = performance.now();
    const dt = Math.min((now - lastTimeMs) * 0.001, 0.05);
    lastTimeMs = now;
    updateScene(dt);
    renderer.render(scene, camera);
    if (isSoftwareGl) afterDraw(tick);
    else frameId = requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (frameId) {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      frameId = 0;
    }
  }

  function syncLoop() {
    if (disposed) return;
    if (reducedMotionQuery.matches) {
      stopLoop();
      updateScene(0);
      renderer.render(scene, camera);
      return;
    }
    if (!document.hidden && inView && !frameId) {
      lastTimeMs = performance.now();
      frameId = requestAnimationFrame(tick);
    } else if ((document.hidden || !inView) && frameId) {
      stopLoop();
    }
  }

  const onVisibility = () => syncLoop();
  document.addEventListener('visibilitychange', onVisibility);
  reducedMotionQuery.addEventListener('change', syncLoop);

  // Initial draw & start
  updateScene(0.016);
  renderer.render(scene, camera);
  syncLoop();

  return {
    setMode(mode) {
      if (!['patrol', 'track', 'scan'].includes(mode)) return;
      behaviorMode = mode;
      lastScanCycleIndex = -1;
      audio.playClick(mode === 'scan' ? 740 : 480, 0.06);
      if (reducedMotionQuery.matches) { updateScene(0); renderer.render(scene, camera); }
    },
    setExplode(value) {
      targetExplode = THREE.MathUtils.clamp(Number(value) || 0, 0, 1);
      if (reducedMotionQuery.matches) { currentExplode = targetExplode; updateScene(0); renderer.render(scene, camera); }
    },
    setCameraPreset(name) {
      const preset = CAMERA_PRESETS[name];
      if (!preset) return;
      audio.playClick(540, 0.05);
      if (reducedMotionQuery.matches) {
        camera.position.set(...preset.pos);
        controls.target.set(...preset.target);
        controls.update();
        renderer.render(scene, camera);
      } else {
        camTransition = {
          pos: new THREE.Vector3(...preset.pos),
          target: new THREE.Vector3(...preset.target)
        };
      }
    },
    setFinish(name) {
      const next = FINISH_PRESETS[name];
      if (!next) return;
      finishName = name;
      chassisMat.color.setHex(next.chassis);
      chassisMat.roughness = next.chassisRoughness;
      chassisMat.metalness = next.chassisMetalness;
      yokeMat.color.setHex(next.yoke);
      yokeMat.roughness = next.yokeRoughness;
      yokeMat.metalness = next.yokeMetalness;
      machinedMetalMat.color.setHex(next.metal);
      machinedMetalMat.roughness = next.metalRoughness;
      machinedMetalMat.metalness = next.metalMetalness;
      plinthMat.color.setHex(next.plinth);
      audio.playClick(600, 0.05);
      if (reducedMotionQuery.matches) renderer.render(scene, camera);
    },
    setTheme(mode, accent = accentName) {
      isLight = mode === 'light';
      if (accent) accentName = accent;
      const sky = getSkyColor();
      scene.background.setHex(sky);
      scene.fog.color.setHex(sky);
      hemiLight.color.setHex(isLight ? 0xcfe0ff : 0x92b4f2);
      hemiLight.groundColor.setHex(isLight ? 0x8a8172 : 0x1a1e2b);

      const accentHex = getAccentHex();
      _accentColor.setHex(accentHex);
      rimLight.color.setHex(accentHex);
      emissiveAccentMat.color.setHex(accentHex);
      emissiveAccentMat.emissive.setHex(accentHex);
      moteMat.color.setHex(accentHex);
      laserMat.color.setHex(accentHex);
      lockReticle.material.color.setHex(accentHex);
      terrainUniforms.uAccentColor.value.copy(_accentColor);

      const prevTerrainTex = terrainTex;
      terrainTex = trackTex(createTerrainContourMap(THREE, maxAniso, isLight));
      terrainMat.map = terrainTex;
      terrainMat.needsUpdate = true;
      prevTerrainTex?.dispose();

      for (let i = 0; i < ROCK_COUNT; i++) {
        const shade = (isLight ? 0.34 : 0.045) + ((i * 11) % 7) * (isLight ? 0.018 : 0.008);
        _tmpColor.setRGB(shade, shade * 1.01, shade * 1.04);
        rockInstanced.setColorAt(i, _tmpColor);
      }
      if (rockInstanced.instanceColor) rockInstanced.instanceColor.needsUpdate = true;

      if (reducedMotionQuery.matches) renderer.render(scene, camera);
    },
    setAudioEnabled(enabled) {
      audio.setEnabled(enabled);
    },
    clearSelection() {
      selectPartMesh(null);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stopLoop();
      audio.dispose();
      resizeObserver.disconnect();
      intersectionObserver?.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      reducedMotionQuery.removeEventListener('change', syncLoop);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      controls.dispose();
      envRenderTarget.dispose();
      for (const item of disposables) item.dispose?.();
      renderer.dispose();
      mountEl.replaceChildren();
    }
  };
}
