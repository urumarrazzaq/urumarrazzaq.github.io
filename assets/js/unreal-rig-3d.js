let threeBundlePromise = null;

async function loadThreeModules() {
  if (!threeBundlePromise) {
    threeBundlePromise = (async () => {
      const cdnBase = 'https://esm.sh/three@0.187.0';
      const loadPostFx = async (base, isCdn) => {
        try {
          const pfx = isCdn ? `${base}/examples/jsm/postprocessing/` : base;
          const [
            { EffectComposer },
            { RenderPass },
            { UnrealBloomPass },
            { OutputPass }
          ] = await Promise.all([
            import(`${pfx}EffectComposer.js`),
            import(`${pfx}RenderPass.js`),
            import(`${pfx}UnrealBloomPass.js`),
            import(`${pfx}OutputPass.js`)
          ]);
          return { EffectComposer, RenderPass, UnrealBloomPass, OutputPass };
        } catch {
          return null;
        }
      };

      try {
        const localBase = new URL('../vendor/three/', import.meta.url).href;
        const [THREE, { OrbitControls }, { RoomEnvironment }, { RectAreaLightUniformsLib }] = await Promise.all([
          import(`${localBase}three.module.js`),
          import(`${localBase}OrbitControls.js`),
          import(`${localBase}RoomEnvironment.js`),
          import(`${localBase}RectAreaLightUniformsLib.js`)
        ]);
        const postfx = await loadPostFx(localBase, false);
        return { THREE, OrbitControls, RoomEnvironment, RectAreaLightUniformsLib, postfx };
      } catch {
        const [THREE, { OrbitControls }, { RoomEnvironment }, { RectAreaLightUniformsLib }] = await Promise.all([
          import(cdnBase),
          import(`${cdnBase}/examples/jsm/controls/OrbitControls.js`),
          import(`${cdnBase}/examples/jsm/environments/RoomEnvironment.js`),
          import(`${cdnBase}/examples/jsm/lights/RectAreaLightUniformsLib.js`)
        ]);
        const postfx = await loadPostFx(cdnBase, true);
        return { THREE, OrbitControls, RoomEnvironment, RectAreaLightUniformsLib, postfx };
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

const LIGHTING_DEFAULTS = {
  sunIntensity: 2.4,
  colorTemp: 5600,
  bloomExposure: 1.0
};

const LIGHTING_PRESETS = {
  studio: { sunIntensity: 2.4, colorTemp: 5600, bloomExposure: 1.0 },
  golden: { sunIntensity: 3.1, colorTemp: 3100, bloomExposure: 1.25 },
  arctic: { sunIntensity: 2.0, colorTemp: 8800, bloomExposure: 0.9 },
  overdrive: { sunIntensity: 3.8, colorTemp: 5200, bloomExposure: 1.65 }
};

function kelvinToRgb(kelvin) {
  const temp = Math.min(12000, Math.max(1800, Number(kelvin) || 5600)) / 100;
  let r;
  let g;
  let b;
  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }
  return [
    Math.min(1, Math.max(0, r / 255)),
    Math.min(1, Math.max(0, g / 255)),
    Math.min(1, Math.max(0, b / 255))
  ];
}

const FINISH_PRESETS = {
  obsidian: {
    chassis: 0x1a1e29,
    chassisRoughness: 0.42,
    chassisMetalness: 0.7,
    yoke: 0x252b38,
    yokeRoughness: 0.54,
    yokeMetalness: 0.36,
    metal: 0x959fb2,
    metalRoughness: 0.2,
    metalMetalness: 0.94,
    plinth: 0x151821
  },
  titanium: {
    chassis: 0x737d8c,
    chassisRoughness: 0.3,
    chassisMetalness: 0.86,
    yoke: 0x454d5b,
    yokeRoughness: 0.42,
    yokeMetalness: 0.65,
    metal: 0xd0d8e4,
    metalRoughness: 0.15,
    metalMetalness: 0.96,
    plinth: 0x232833
  },
  sandstone: {
    chassis: 0x8a7d6a,
    chassisRoughness: 0.62,
    chassisMetalness: 0.2,
    yoke: 0x4a463f,
    yokeRoughness: 0.7,
    yokeMetalness: 0.16,
    metal: 0xbcb09d,
    metalRoughness: 0.24,
    metalMetalness: 0.86,
    plinth: 0x2c2924
  },
  cobalt: {
    chassis: 0x203554,
    chassisRoughness: 0.34,
    chassisMetalness: 0.74,
    yoke: 0x182538,
    yokeRoughness: 0.5,
    yokeMetalness: 0.44,
    metal: 0x9cb6db,
    metalRoughness: 0.19,
    metalMetalness: 0.92,
    plinth: 0x131b29
  }
};

const CAMERA_PRESETS = {
  hero: { pos: [4.8, 2.95, 5.4], target: [0, 1.38, 0] },
  optics: { pos: [1.95, 1.85, 2.75], target: [0, 1.52, 0.25] },
  tactical: { pos: [0.01, 7.6, 4.4], target: [0, 0.9, 0] },
  low: { pos: [-4.1, 1.12, 4.55], target: [0, 1.55, 0] }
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

  actx.fillStyle = '#d4d8df';
  actx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    const shade = 205 + Math.round(Math.sin(y * 0.37) * 10 + ((y * 17) % 13) - 6);
    actx.fillStyle = `rgb(${shade},${shade + 2},${shade + 5})`;
    actx.fillRect(0, y, size, 1);

    const bShade = 122 + ((y * 23) % 18);
    bctx.fillStyle = `rgb(${bShade},${bShade},${bShade})`;
    bctx.fillRect(0, y, size, 1);
  }

  actx.strokeStyle = 'rgba(26, 30, 38, 0.36)';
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
    for (const [bx, by] of [[x + 14, y + 14], [x + w - 14, y + 14], [x + 14, y + h - 14], [x + w - 14, y + h - 14]]) {
      actx.fillStyle = 'rgba(55, 62, 74, 0.58)';
      actx.beginPath();
      actx.arc(bx, by, 4, 0, Math.PI * 2);
      actx.fill();

      bctx.fillStyle = '#dadada';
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

  ctx.fillStyle = isLight ? '#d8d3c8' : '#0f131c';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = isLight ? 'rgba(20, 22, 26, 0.075)' : 'rgba(220, 228, 244, 0.06)';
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

  const cx = size * 0.5;
  const cy = size * 0.5;
  for (let r = 64; r <= 448; r += 64) {
    ctx.strokeStyle = r === 64
      ? (isLight ? 'rgba(18, 18, 17, 0.24)' : 'rgba(255, 255, 255, 0.18)')
      : (isLight ? 'rgba(18, 18, 17, 0.085)' : 'rgba(255, 255, 255, 0.075)');
    ctx.lineWidth = r === 64 ? 2.5 : 1.25;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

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
  constructor(initialEnabled = true) {
    this.ctx = null;
    this.noiseBuffer = null;
    this.enabled = Boolean(initialEnabled);
    this.lastDetentStep = -1;
    this.lastDetentMs = 0;
  }

  unlock() {
    if (!this.enabled) return false;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.noiseBuffer = this.#createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx.state !== 'closed';
  }

  #createNoiseBuffer(ctx) {
    const length = Math.floor(ctx.sampleRate * 0.45);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  #canPlay(requireRunning = false) {
    if (!this.enabled || !this.ctx || this.ctx.state === 'closed') return false;
    if (requireRunning && this.ctx.state !== 'running') return false;
    return true;
  }

  setEnabled(next, silent = false) {
    this.enabled = Boolean(next);
    if (!this.enabled || silent) return;
    if (this.unlock()) {
      this.playClick(560, 0.05);
    }
  }

  playClick(freq = 440, duration = 0.055) {
    if (!this.#canPlay()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.62), now + duration);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  playRadarPing() {
    if (!this.#canPlay(true)) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.34);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  playLaser(fromUserGesture = false) {
    if (fromUserGesture) this.unlock();
    if (!this.#canPlay(!fromUserGesture)) return;
    const now = this.ctx.currentTime;

    // Resonant lowpass filter sweeping down for crisp laser bite
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(6.5, now);
    filter.frequency.setValueAtTime(3600, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.16);
    filter.connect(this.ctx.destination);

    // Dual detuned sawtooth/triangle laser carrier sweep
    const carrier = this.ctx.createOscillator();
    const subCarrier = this.ctx.createOscillator();
    const laserGain = this.ctx.createGain();
    carrier.type = 'sawtooth';
    subCarrier.type = 'triangle';
    carrier.frequency.setValueAtTime(1420, now);
    carrier.frequency.exponentialRampToValueAtTime(155, now + 0.155);
    subCarrier.frequency.setValueAtTime(940, now);
    subCarrier.frequency.exponentialRampToValueAtTime(110, now + 0.155);

    laserGain.gain.setValueAtTime(0.0001, now);
    laserGain.gain.linearRampToValueAtTime(0.09, now + 0.006);
    laserGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

    carrier.connect(laserGain);
    subCarrier.connect(laserGain);
    laserGain.connect(filter);
    carrier.start(now);
    subCarrier.start(now);
    carrier.stop(now + 0.18);
    subCarrier.stop(now + 0.18);

    // Sub-kinetic barrel recoil thump
    const thump = this.ctx.createOscillator();
    const thumpGain = this.ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(175, now);
    thump.frequency.exponentialRampToValueAtTime(46, now + 0.09);
    thumpGain.gain.setValueAtTime(0.095, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    thump.connect(thumpGain);
    thumpGain.connect(this.ctx.destination);
    thump.start(now);
    thump.stop(now + 0.11);
  }

  playPlasmaFire(fromUserGesture = false) {
    this.playLaser(fromUserGesture);
  }

  playMechanical(expanding = true) {
    this.unlock();
    if (!this.#canPlay()) return;
    const now = this.ctx.currentTime;

    // 1. Pneumatic hydraulic hiss via filtered white noise burst
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.setValueAtTime(2.6, now);
      bp.frequency.setValueAtTime(expanding ? 980 : 1750, now);
      bp.frequency.exponentialRampToValueAtTime(expanding ? 2100 : 720, now + 0.17);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.065, now + 0.015);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
      src.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.19);
    }

    // 2. Electric servo actuator whine
    const servo = this.ctx.createOscillator();
    const servoGain = this.ctx.createGain();
    servo.type = 'triangle';
    servo.frequency.setValueAtTime(expanding ? 135 : 310, now);
    servo.frequency.exponentialRampToValueAtTime(expanding ? 320 : 120, now + 0.16);
    servoGain.gain.setValueAtTime(0.0001, now);
    servoGain.gain.linearRampToValueAtTime(0.06, now + 0.018);
    servoGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.175);
    servo.connect(servoGain);
    servoGain.connect(this.ctx.destination);
    servo.start(now);
    servo.stop(now + 0.185);

    // 3. Crisp metallic latch / clamp detent at actuation peak
    const latchTime = now + (expanding ? 0.075 : 0.125);
    const latch = this.ctx.createOscillator();
    const latchGain = this.ctx.createGain();
    latch.type = 'square';
    latch.frequency.setValueAtTime(expanding ? 520 : 185, latchTime);
    latch.frequency.exponentialRampToValueAtTime(expanding ? 260 : 72, latchTime + 0.045);
    latchGain.gain.setValueAtTime(0.045, latchTime);
    latchGain.gain.exponentialRampToValueAtTime(0.0001, latchTime + 0.05);
    latch.connect(latchGain);
    latchGain.connect(this.ctx.destination);
    latch.start(latchTime);
    latch.stop(latchTime + 0.055);
  }

  playMechanicalTick(amount) {
    this.unlock();
    if (!this.#canPlay()) return;
    const step = Math.round(amount * 12);
    const nowMs = performance.now();
    if (step === this.lastDetentStep || nowMs - this.lastDetentMs < 48) return;
    this.lastDetentStep = step;
    this.lastDetentMs = nowMs;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = 220 + step * 26;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, now + 0.028);
    gain.gain.setValueAtTime(0.038, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.035);
  }

  playTargetHit() {
    if (!this.#canPlay(true)) return;
    const now = this.ctx.currentTime;
    for (const [i, freq] of [587.33, 880].entries()) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.035);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.15, now + i * 0.035 + 0.14);
      gain.gain.setValueAtTime(0.065, now + i * 0.035);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.035 + 0.16);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.035);
      osc.stop(now + i * 0.035 + 0.17);
    }
  }

  dispose() {
    this.enabled = false;
    this.noiseBuffer = null;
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

  const { THREE, OrbitControls, RoomEnvironment, RectAreaLightUniformsLib, postfx } = libs;

  // Pre-allocated scratch math helpers — zero allocations inside the render loop
  const _vec3A = new THREE.Vector3();
  const _vec3B = new THREE.Vector3();
  const _vec3C = new THREE.Vector3();
  const _muzzleWorld = new THREE.Vector3();
  const _muzzleDir = new THREE.Vector3();
  const _targetWorld = new THREE.Vector3(0, 1.35, 4.2);
  const _dummy = new THREE.Object3D();
  const _rayPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const _ndc = new THREE.Vector2();
  const _raycaster = new THREE.Raycaster();
  const _accentColor = new THREE.Color(0xff5724);
  const _sunColor = new THREE.Color(0xfff1dc);
  const _tmpColor = new THREE.Color();

  const compact = Boolean(options.compact);
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let isLight = (options.theme || document.documentElement.dataset.theme) === 'light';
  let accentName = options.accent || document.documentElement.dataset.accent || 'vermilion';
  let finishName = options.finish || 'obsidian';
  const lightingState = {
    sunIntensity: THREE.MathUtils.clamp(Number(options.sunIntensity ?? LIGHTING_DEFAULTS.sunIntensity), 0.2, 4.5),
    colorTemp: THREE.MathUtils.clamp(Number(options.colorTemp ?? LIGHTING_DEFAULTS.colorTemp), 2400, 10000),
    bloomExposure: THREE.MathUtils.clamp(Number(options.bloomExposure ?? LIGHTING_DEFAULTS.bloomExposure), 0.4, 2.0)
  };
  let behaviorMode = ['patrol', 'intercept', 'track', 'scan'].includes(options.mode)
    ? options.mode
    : (compact ? 'patrol' : 'intercept');
  let targetExplode = Number(options.explode || 0);
  let currentExplode = targetExplode;
  let inView = true;
  let disposed = false;
  let hitCount = 0;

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
  renderer.toneMappingExposure = 1.08;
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
  scene.fog = new THREE.FogExp2(getSkyColor(), compact ? 0.028 : 0.022);

  // Studio environment reflections
  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const envRenderTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRenderTarget.texture;
  pmremGenerator.dispose();

  const initWidth = Math.max(240, mountEl.clientWidth || window.innerWidth);
  const initHeight = Math.max(200, mountEl.clientHeight || window.innerHeight);
  const camera = new THREE.PerspectiveCamera(compact ? 42 : 44, initWidth / initHeight, 0.1, 160);
  camera.position.set(...CAMERA_PRESETS.hero.pos);
  renderer.setSize(initWidth, initHeight, false);

  // GPU HDR Bloom Pipeline (strictly bypassed on software WebGL)
  let composer = null;
  let bloomPass = null;
  if (!isSoftwareGl && postfx) {
    try {
      const { EffectComposer, RenderPass, UnrealBloomPass, OutputPass } = postfx;
      composer = new EffectComposer(renderer);
      composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      composer.setSize(initWidth, initHeight);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(initWidth, initHeight),
        isLight ? 0.18 : 0.36,
        0.42,
        isLight ? 1.15 : 0.92
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
    } catch {
      composer = null;
      bloomPass = null;
    }
  }

  const renderFrame = () => {
    if (composer) composer.render();
    else renderer.render(scene, camera);
  };

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(...CAMERA_PRESETS.hero.target);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.065;
  controls.minDistance = 2.8;
  controls.maxDistance = 17.5;
  controls.maxPolarAngle = Math.PI * 0.475;
  controls.minPolarAngle = 0.16;
  controls.enablePan = !compact;
  controls.update();

  // Warm key light + cool Hemisphere fill + rim backlight + muzzle flash light
  const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.4);
  keyLight.position.set(6.5, 9.5, 5.5);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 28;
  const shadowSpan = 7.5;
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
    0.95
  );
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight(getAccentHex(), 1.25);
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

  const muzzleLight = new THREE.PointLight(getAccentHex(), 0, 9, 2);
  scene.add(muzzleLight);

  // Track disposable resources cleanly
  const disposables = [];
  const trackGeo = g => { disposables.push(g); return g; };
  const trackMat = m => { disposables.push(m); return m; };
  const trackTex = t => { disposables.push(t); return t; };

  // Procedural Atmospheric Sky Dome + Starfield (Dark) / Studio Sky (Light)
  const skyUniforms = {
    uZenith: { value: new THREE.Color(isLight ? 0xb9cde2 : 0x05070d) },
    uHorizon: { value: new THREE.Color(isLight ? 0xe8e4da : 0x121a2b) },
    uAccent: { value: _accentColor.clone() },
    uIsLight: { value: isLight ? 1.0 : 0.0 },
    uTime: { value: 0 }
  };
  const skyDomeMat = trackMat(new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldDir;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uAccent;
      uniform float uIsLight;
      uniform float uTime;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      void main() {
        float h = clamp(vWorldDir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uZenith, pow(h, 0.62));
        float horizonGlow = pow(1.0 - h, 4.5) * (1.0 - uIsLight * 0.65);
        col += uAccent * horizonGlow * 0.18;

        if (uIsLight < 0.5 && h > 0.05) {
          vec2 uv = vWorldDir.xz / (h + 0.35) * 42.0;
          vec2 cell = floor(uv);
          vec2 fracUv = fract(uv) - 0.5;
          float rnd = hash21(cell);
          if (rnd > 0.965) {
            float d = length(fracUv);
            float twinkle = 0.65 + 0.35 * sin(uTime * 1.8 + rnd * 90.0);
            float star = smoothstep(0.16, 0.01, d) * smoothstep(0.05, 0.25, h) * twinkle;
            col += vec3(0.88, 0.92, 1.0) * star * 0.72;
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `
  }));
  const skyDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(68, 32, 20)), skyDomeMat);
  scene.add(skyDome);

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const armorMaps = createProceduralArmorMaps(THREE, maxAniso);
  trackTex(armorMaps.map);
  trackTex(armorMaps.bumpMap);

  let terrainTex = trackTex(createTerrainContourMap(THREE, maxAniso, isLight));
  const contactTex = trackTex(createContactShadowTexture(THREE));

  // Open undulating terrain with Topographic Elevation Contours + Radar Wave (onBeforeCompile)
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
    uAccentColor: { value: _accentColor.clone() },
    uIsLight: { value: isLight ? 1.0 : 0.0 }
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
    shader.uniforms.uIsLight = terrainUniforms.uIsLight;
    shader.vertexShader = 'varying vec3 vWorldPos;\n' + shader.vertexShader.replace(
      '#include <worldpos_vertex>',
      '#include <worldpos_vertex>\nvWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
    );
    shader.fragmentShader = 'varying vec3 vWorldPos;\nuniform float uScanRadius;\nuniform float uScanStrength;\nuniform vec3 uAccentColor;\nuniform float uIsLight;\n' + shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float distR = length(vWorldPos.xz);
      float ringBand = smoothstep(0.95, 0.0, abs(distR - uScanRadius));
      float innerTrail = smoothstep(4.2, 0.0, max(0.0, uScanRadius - distR)) * step(distR, uScanRadius);
      float slopeMask = smoothstep(3.6, 5.4, distR);
      float contourWave = abs(fract(vWorldPos.y * 2.2) - 0.5);
      float contourLine = smoothstep(0.045, 0.01, contourWave) * slopeMask * (uIsLight > 0.5 ? 0.14 : 0.24);
      totalEmissiveRadiance += uAccentColor * (ringBand * 1.6 + innerTrail * 0.3) * uScanStrength;
      totalEmissiveRadiance += uAccentColor * contourLine;`
    );
  };

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // Soft radial contact shadow plane directly beneath the rig
  const contactShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(4.4, 4.4)),
    trackMat(new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      opacity: 0.58,
      depthWrite: false
    }))
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.02;
  scene.add(contactShadow);

  // Instanced rock outcrops framing the outdoor horizon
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
    roughness: 0.96,
    metalness: 0.04,
    envMapIntensity: 0.15,
    flatShading: true
  }));
  const ROCK_COUNT = 48;
  const rockInstanced = new THREE.InstancedMesh(rockGeo, rockMat, ROCK_COUNT);
  rockInstanced.castShadow = !isSoftwareGl;
  rockInstanced.receiveShadow = true;
  for (let i = 0; i < ROCK_COUNT; i++) {
    const angle = (i / ROCK_COUNT) * Math.PI * 2 + Math.sin(i * 1.9) * 0.14;
    const dist = 8.4 + ((i * 7) % 19) * 0.95;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    const gy = groundHeightAt(x, z);
    const s = 0.85 + ((i * 13) % 10) * 0.032;
    _dummy.position.set(x, gy + 0.12 * s, z);
    _dummy.rotation.set(((i * 5) % 7) * 0.08, angle + i, ((i * 3) % 5) * 0.07);
    _dummy.scale.set(s * 1.25, s * (0.85 + (i % 3) * 0.22), s);
    _dummy.updateMatrix();
    rockInstanced.setMatrixAt(i, _dummy.matrix);
    const shade = (isLight ? 0.34 : 0.011) + ((i * 11) % 7) * (isLight ? 0.018 : 0.0022);
    _tmpColor.setRGB(shade, shade * 1.02, shade * 1.06);
    rockInstanced.setColorAt(i, _tmpColor);
  }
  rockInstanced.instanceMatrix.needsUpdate = true;
  if (rockInstanced.instanceColor) rockInstanced.instanceColor.needsUpdate = true;
  rockInstanced.computeBoundingSphere();
  scene.add(rockInstanced);

  // Materials for the 11-part Composite Autonomous Sentinel Rig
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
    clearcoatRoughness: 0.18,
    anisotropy: 0.85,
    anisotropyRotation: Math.PI * 0.25
  }));
  const conduitMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x161922,
    roughness: 0.82,
    metalness: 0.14
  }));
  const lensMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0xdff6ff,
    roughness: 0.04,
    metalness: 0.0,
    ior: 1.77,
    thickness: 0.9,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transmission: isSoftwareGl ? 0 : 0.92,
    transparent: true,
    opacity: isSoftwareGl ? 0.38 : 1.0
  }));
  const emissiveAccentMat = trackMat(new THREE.MeshStandardMaterial({
    color: getAccentHex(),
    emissive: getAccentHex(),
    emissiveIntensity: 1.85,
    roughness: 0.22,
    metalness: 0.2
  }));

  // 6 Grounded Perimeter Tactical Beacons
  const beaconPostGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.095, 0.76, 6));
  const beaconCollarGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 6));
  const beaconTipGeo = trackGeo(new THREE.OctahedronGeometry(0.065, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const x = Math.cos(a) * 6.1;
    const z = Math.sin(a) * 6.1;
    const gy = groundHeightAt(x, z);
    const beacon = new THREE.Group();
    beacon.position.set(x, gy - 0.02, z);
    beacon.lookAt(0, gy - 0.02, 0);

    const post = new THREE.Mesh(beaconPostGeo, yokeMat);
    post.position.y = 0.38;
    post.castShadow = !isSoftwareGl;
    post.receiveShadow = true;
    beacon.add(post);

    const collar = new THREE.Mesh(beaconCollarGeo, machinedMetalMat);
    collar.position.y = 0.76;
    beacon.add(collar);

    const tip = new THREE.Mesh(beaconTipGeo, emissiveAccentMat);
    tip.position.y = 0.87;
    beacon.add(tip);

    scene.add(beacon);
  }

  // Instanced atmospheric telemetry motes
  const MOTE_COUNT = 54;
  const moteGeo = trackGeo(new THREE.OctahedronGeometry(0.03, 0));
  const moteMat = trackMat(new THREE.MeshBasicMaterial({
    color: getAccentHex(),
    transparent: true,
    opacity: 0.72
  }));
  const moteInstanced = new THREE.InstancedMesh(moteGeo, moteMat, MOTE_COUNT);
  moteInstanced.frustumCulled = false;
  const moteSeeds = Array.from({ length: MOTE_COUNT }, (_, i) => ({
    angle: (i / MOTE_COUNT) * Math.PI * 2,
    radius: 2.3 + ((i * 17) % 13) * 0.45,
    baseY: 0.48 + ((i * 11) % 15) * 0.19,
    speed: 0.14 + (i % 6) * 0.045,
    phase: i * 0.71
  }));
  scene.add(moteInstanced);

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

  // 1. Armored Foundation Plinth (beveled octagon + recessed energy ring + anchor bolts)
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

  const plinthRingMat = trackMat(new THREE.MeshStandardMaterial({
    color: getAccentHex(),
    emissive: getAccentHex(),
    emissiveIntensity: 1.5,
    roughness: 0.3,
    metalness: 0.2,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1
  }));
  const plinthRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(1.06, 1.13, 8)), plinthRingMat);
  plinthRing.rotation.x = -Math.PI / 2;
  plinthRing.rotation.z = Math.PI / 8;
  plinthRing.position.y = 0.292;
  plinthGroup.add(plinthRing);

  const boltGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.08, 0.09, 6));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bolt = new THREE.Mesh(boltGeo, machinedMetalMat);
    bolt.position.set(Math.cos(a) * 1.24, 0.29, Math.sin(a) * 1.24);
    plinthGroup.add(bolt);
  }
  rigRoot.add(plinthGroup);
  registerPart(
    plinthGroup,
    'plinth',
    'Armored Foundation Plinth',
    'Beveled octagonal anchor pad with 6 hex tie-down lugs and integrated telemetry collar.',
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
  const driveCore = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.47, 0.47, 0.26, 32)), yokeMat);
  driveCore.position.y = 0.15;
  yawGroup.add(driveCore);
  registerPart(
    swivelMesh,
    'swivel',
    'Azimuth Bearing Race',
    'CNC-lathed dual-stepped brushed titanium raceway driving 360° damped yaw rotation.',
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

  // 4. Composite Armored Core Chassis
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
    [0, 0.6, -0.3],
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

  // 6. Machined Optical Shroud & Cooling Barrel (with inner recoil slide & 8-blade iris)
  const barrelGroup = new THREE.Group();
  barrelGroup.position.set(0, 0.04, 0.56);
  const barrelRecoilGroup = new THREE.Group();
  barrelGroup.add(barrelRecoilGroup);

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
  barrelRecoilGroup.add(shroudMesh);

  // 8-blade mechanical aperture ring
  const apertureBlades = [];
  const bladeGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.032, 0.014));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.position.set(0, 0, 0.67);
    holder.rotation.z = a;
    const blade = new THREE.Mesh(bladeGeo, yokeMat);
    blade.position.set(0.145, 0, 0);
    holder.add(blade);
    barrelRecoilGroup.add(holder);
    apertureBlades.push(blade);
  }

  pitchGroup.add(barrelGroup);
  registerPart(
    barrelGroup,
    'optics-shroud',
    'Optical Rail Shroud & Iris',
    'Anisotropic brushed titanium muzzle sleeve with recoil damper and 8-blade optical iris.',
    [0, 0, 1],
    0.78
  );

  // 7. Recessed Sapphire Optical Sensor Lens (Physical Glass + Reticle Core + Muzzle Flash Cone)
  const opticsGroup = new THREE.Group();
  opticsGroup.position.set(0, 0.04, 1.12);
  const irisCore = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.135, 0.135, 0.06, 24)),
    emissiveAccentMat
  );
  irisCore.rotation.x = Math.PI / 2;
  opticsGroup.add(irisCore);

  const lensDomeGeo = trackGeo(new THREE.SphereGeometry(0.195, 28, 20, 0, Math.PI * 2, 0, Math.PI * 0.52));
  lensDomeGeo.rotateX(Math.PI / 2);
  const lensDome = new THREE.Mesh(lensDomeGeo, lensMat);
  lensDome.renderOrder = 4;
  opticsGroup.add(lensDome);

  const flashMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  }));
  const flashCone = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.16, 0.55, 16)), flashMat);
  flashCone.rotation.x = Math.PI / 2;
  flashCone.position.z = 0.34;
  flashCone.visible = false;
  opticsGroup.add(flashCone);

  pitchGroup.add(opticsGroup);
  registerPart(
    opticsGroup,
    'sapphire-lens',
    'Sapphire Optical Array',
    'Transmissive physical glass lens (IOR 1.77, clearcoat 1.0) over plasma emitter core.',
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

  // 9. Dorsal Telemetry Fin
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

  // 10. Side Laser Rangefinder & Ballistic Lead Pod
  const rangefinderGroup = new THREE.Group();
  rangefinderGroup.position.set(0.58, 0.22, 0.14);
  rangefinderGroup.add(new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 0.18, 0.46)), yokeMat));
  const rfLensTube = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.058, 0.068, 0.16, 16)), machinedMetalMat);
  rfLensTube.rotation.x = Math.PI / 2;
  rfLensTube.position.set(0, 0, 0.25);
  rangefinderGroup.add(rfLensTube);
  const rfEye = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 0.02, 16)), emissiveAccentMat);
  rfEye.rotation.x = Math.PI / 2;
  rfEye.position.set(0, 0, 0.33);
  rangefinderGroup.add(rfEye);
  pitchGroup.add(rangefinderGroup);
  registerPart(
    rangefinderGroup,
    'rangefinder',
    'Ballistic Laser Rangefinder',
    'Co-axial predictive lead compute pod feeding real-time velocity intercepts.',
    [1, 0.35, 0.35],
    0.76
  );

  // 11. Rear Reactor Cooling Heatsink Fins
  const heatsinkGroup = new THREE.Group();
  heatsinkGroup.position.set(0, 0.04, -0.62);
  const finBladeGeo = trackGeo(new THREE.BoxGeometry(0.045, 0.44, 0.24));
  for (let i = -2; i <= 2; i++) {
    const blade = new THREE.Mesh(finBladeGeo, machinedMetalMat);
    blade.position.set(i * 0.125, 0, 0);
    heatsinkGroup.add(blade);
  }
  const reactorCore = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.26, 20)), emissiveAccentMat);
  reactorCore.rotation.z = Math.PI / 2;
  reactorCore.position.set(0, 0, 0.04);
  heatsinkGroup.add(reactorCore);
  pitchGroup.add(heatsinkGroup);
  registerPart(
    heatsinkGroup,
    'heatsink',
    'Reactor Cooling Manifold',
    '5-vane brushed titanium thermal array venting plasma capacitor heat.',
    [0, 0.2, -1],
    0.82
  );

  // Target Lock Laser Beam & Dynamic Reticle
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
    trackGeo(new THREE.RingGeometry(0.24, 0.32, 32)),
    trackMat(new THREE.MeshBasicMaterial({
      color: getAccentHex(),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9
    }))
  );
  lockReticle.visible = false;
  scene.add(lockReticle);

  // Autonomous Recon Target Drones (4 hovering drones)
  const DRONE_COUNT = 4;
  const droneBodyGeo = trackGeo(new THREE.OctahedronGeometry(0.32, 1));
  const droneRingGeo = trackGeo(new THREE.TorusGeometry(0.46, 0.032, 8, 28));
  const droneWingGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.045, 0.16));
  const droneEyeGeo = trackGeo(new THREE.SphereGeometry(0.11, 14, 10));
  const droneShellMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x262d3d,
    roughness: 0.34,
    metalness: 0.82
  }));
  const droneHitMat = trackMat(new THREE.MeshStandardMaterial({
    color: getAccentHex(),
    emissive: getAccentHex(),
    emissiveIntensity: 2.1,
    roughness: 0.2,
    metalness: 0.2
  }));

  const drones = [];
  const droneHitMeshes = [];
  for (let i = 0; i < DRONE_COUNT; i++) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(droneBodyGeo, droneShellMat);
    body.scale.set(1.15, 0.72, 1.35);
    body.castShadow = !isSoftwareGl;
    body.userData.droneIndex = i;
    group.add(body);
    droneHitMeshes.push(body);

    const wing = new THREE.Mesh(droneWingGeo, machinedMetalMat);
    wing.userData.droneIndex = i;
    group.add(wing);

    const ring = new THREE.Mesh(droneRingGeo, droneHitMat);
    ring.rotation.x = Math.PI * 0.45;
    ring.userData.droneIndex = i;
    group.add(ring);

    const eye = new THREE.Mesh(droneEyeGeo, droneHitMat);
    eye.position.z = 0.26;
    eye.userData.droneIndex = i;
    group.add(eye);

    scene.add(group);
    drones.push({
      group,
      ring,
      radius: 5.5 + i * 1.15,
      speed: (i % 2 === 0 ? 1 : -1) * (0.42 + i * 0.09),
      phase: i * ((Math.PI * 2) / DRONE_COUNT) + 0.4,
      baseHeight: 1.9 + (i % 2) * 0.72,
      active: true,
      respawnTimer: 0,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      prevPos: new THREE.Vector3()
    });
  }

  // Zero-GC Plasma Bolt Pool, Impact Sparks (InstancedMesh), Shockwaves
  const BOLT_SPEED = 24.0;
  const plasmaBoltGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.055, 0.75, 10));
  plasmaBoltGeo.rotateX(Math.PI / 2);
  const plasmaBoltMat = trackMat(new THREE.MeshBasicMaterial({
    color: getAccentHex()
  }));
  const BOLT_POOL = 8;
  const bolts = Array.from({ length: BOLT_POOL }, () => {
    const mesh = new THREE.Mesh(plasmaBoltGeo, plasmaBoltMat);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, active: false, vel: new THREE.Vector3(), life: 0 };
  });

  const SPARK_COUNT = 48;
  const sparkGeo = trackGeo(new THREE.OctahedronGeometry(0.055, 0));
  const sparkMat = trackMat(new THREE.MeshBasicMaterial({
    color: getAccentHex(),
    transparent: true,
    opacity: 0.92
  }));
  const sparkInstanced = new THREE.InstancedMesh(sparkGeo, sparkMat, SPARK_COUNT);
  sparkInstanced.frustumCulled = false;
  scene.add(sparkInstanced);
  const sparks = Array.from({ length: SPARK_COUNT }, () => ({
    active: false,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    life: 0,
    maxLife: 0.5
  }));

  const SHOCK_POOL = 4;
  const shockGeo = trackGeo(new THREE.RingGeometry(0.25, 0.36, 28));
  const shockwaves = Array.from({ length: SHOCK_POOL }, () => {
    const mat = trackMat(new THREE.MeshBasicMaterial({
      color: getAccentHex(),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0
    }));
    const mesh = new THREE.Mesh(shockGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, mat, active: false, age: 0 };
  });

  const audio = new ProceduralRigAudio(options.audioEnabled !== false);
  let camTransition = null;
  let recoilOffset = 0;
  let pitchKick = 0;
  let flashTimer = 0;
  let fireCooldown = 0;
  let lockedDroneIndex = 0;

  controls.addEventListener('start', () => {
    camTransition = null;
  });

  function spawnImpact(point, count = 14) {
    let spawned = 0;
    for (let i = 0; i < SPARK_COUNT && spawned < count; i++) {
      const s = sparks[i];
      if (!s.active) {
        s.active = true;
        s.pos.copy(point);
        const theta = ((i * 2.39996) + elapsed * 3.1) % (Math.PI * 2);
        const up = 0.25 + ((i * 7) % 10) * 0.08;
        const speed = 2.8 + ((i * 11) % 9) * 0.48;
        s.vel.set(Math.cos(theta) * speed, up * speed, Math.sin(theta) * speed);
        s.life = 0.42 + (i % 4) * 0.08;
        s.maxLife = s.life;
        spawned++;
      }
    }
    const wave = shockwaves.find(w => !w.active) || shockwaves[0];
    wave.active = true;
    wave.age = 0;
    wave.mesh.visible = true;
    wave.mesh.position.copy(point);
    wave.mesh.lookAt(camera.position);
    wave.mesh.scale.setScalar(0.5);
    wave.mat.opacity = 0.9;
  }

  function firePulse(explicitTarget = null, fromUserGesture = false) {
    if (currentExplode > 0.35 || fireCooldown > 0) return false;
    const slot = bolts.find(b => !b.active);
    if (!slot) return false;

    opticsGroup.getWorldPosition(_muzzleWorld);
    if (explicitTarget) {
      _muzzleDir.copy(explicitTarget).sub(_muzzleWorld).normalize();
    } else {
      opticsGroup.getWorldDirection(_muzzleDir);
    }

    slot.active = true;
    slot.life = 1.35;
    slot.mesh.visible = true;
    slot.mesh.position.copy(_muzzleWorld).addScaledVector(_muzzleDir, 0.25);
    _vec3A.copy(slot.mesh.position).add(_muzzleDir);
    slot.mesh.lookAt(_vec3A);
    slot.vel.copy(_muzzleDir).multiplyScalar(BOLT_SPEED);

    recoilOffset = 0.17;
    pitchKick = -0.095;
    flashTimer = 0.11;
    fireCooldown = 0.24;
    muzzleLight.position.copy(_muzzleWorld).addScaledVector(_muzzleDir, 0.3);
    muzzleLight.intensity = 5.5;
    flashCone.visible = true;
    flashMat.opacity = 0.92;
    audio.playLaser(fromUserGesture);
    return true;
  }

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
      mesh.material.emissiveIntensity = 0.2;
    }
    audio.unlock();
    audio.playClick(640, 0.06);
    options.onInspectPart?.(mesh.userData.inspect);
  }

  // Pointer tracking, hover feedback & click inspection / firing
  let pointerDownX = 0;
  let pointerDownY = 0;
  let hasPointerTarget = false;
  let hoveredDroneIdx = -1;
  let lastHoverCheckMs = 0;

  const updateNDC = event => {
    const rect = renderer.domElement.getBoundingClientRect();
    _ndc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  };

  const aimAtPointer = () => {
    _raycaster.setFromCamera(_ndc, camera);
    const activeDrones = droneHitMeshes.filter((_, idx) => drones[idx].active);
    const droneHits = activeDrones.length ? _raycaster.intersectObjects(activeDrones, false) : [];
    if (droneHits.length > 0) {
      hoveredDroneIdx = droneHits[0].object.userData.droneIndex ?? -1;
      if (hoveredDroneIdx >= 0) {
        _targetWorld.copy(drones[hoveredDroneIdx].pos);
        return true;
      }
    }
    hoveredDroneIdx = -1;
    if (_raycaster.ray.intersectPlane(_rayPlane, _vec3A)) {
      _vec3A.x = THREE.MathUtils.clamp(_vec3A.x, -10.5, 10.5);
      _vec3A.z = THREE.MathUtils.clamp(_vec3A.z, -10.5, 10.5);
      _vec3A.y = groundHeightAt(_vec3A.x, _vec3A.z) + 0.05;
      _targetWorld.copy(_vec3A);
      return true;
    }
    return false;
  };

  const onPointerDown = e => {
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
  };

  const onPointerMove = e => {
    updateNDC(e);
    hasPointerTarget = true;
    const nowMs = performance.now();
    if (behaviorMode === 'track') {
      aimAtPointer();
    }
    if (nowMs - lastHoverCheckMs > 48) {
      lastHoverCheckMs = nowMs;
      _raycaster.setFromCamera(_ndc, camera);
      const rigHits = _raycaster.intersectObjects(inspectableMeshes, false);
      const activeDrones = droneHitMeshes.filter((_, idx) => drones[idx].active);
      const droneHits = activeDrones.length ? _raycaster.intersectObjects(activeDrones, false) : [];
      if (rigHits.length > 0) {
        renderer.domElement.style.cursor = 'pointer';
      } else if (droneHits.length > 0 || behaviorMode === 'track') {
        renderer.domElement.style.cursor = 'crosshair';
      } else {
        renderer.domElement.style.cursor = '';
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
      return;
    }
    const hadSelection = Boolean(selectedMesh);
    selectPartMesh(null);
    if (hadSelection && behaviorMode !== 'track') return;
    if (aimAtPointer() && (behaviorMode === 'track' || hoveredDroneIdx >= 0)) {
      firePulse(_targetWorld, true);
    } else if (behaviorMode === 'track') {
      _raycaster.ray.at(12, _vec3A);
      _targetWorld.copy(_vec3A);
      firePulse(_targetWorld, true);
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

  // Resize observer keeps aspect and composer dimensions crisp
  const resizeObserver = new ResizeObserver(() => {
    if (disposed) return;
    const w = Math.max(240, mountEl.clientWidth);
    const h = Math.max(200, mountEl.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    composer?.setSize(w, h);
    if (reducedMotionQuery.matches) renderFrame();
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

  if (!isSoftwareGl) renderer.compile(scene, camera);

  // Animation loop with software WebGL afterDraw GPU sync pacing
  let lastTimeMs = performance.now();
  let frameId = 0;
  let elapsed = 0;
  let scanCycle = 0;
  let lastScanCycleIndex = -1;
  let autoFireClock = 0;
  let apertureOpen = 0.25;

  function updateDrones(dt) {
    for (let i = 0; i < DRONE_COUNT; i++) {
      const d = drones[i];
      if (!d.active) {
        d.respawnTimer -= dt;
        if (d.respawnTimer <= 0) {
          d.active = true;
          d.group.visible = true;
          d.group.scale.setScalar(0.15);
        }
        continue;
      }

      const ang = elapsed * d.speed + d.phase;
      const radialMod = Math.sin(elapsed * 0.7 + i) * 0.75;
      const x = Math.cos(ang) * (d.radius + radialMod);
      const z = Math.sin(ang) * (d.radius - radialMod * 0.65);
      const y = groundHeightAt(x, z) + d.baseHeight + Math.sin(elapsed * 1.45 + i * 1.3) * 0.42;

      d.prevPos.copy(d.pos);
      d.pos.set(x, y, z);
      if (dt > 0.0001) {
        d.vel.copy(d.pos).sub(d.prevPos).divideScalar(dt);
      }

      d.group.position.copy(d.pos);
      const nextScale = THREE.MathUtils.damp(d.group.scale.x, 1.0, 6.5, dt);
      d.group.scale.setScalar(nextScale);

      _vec3A.copy(d.pos).add(d.vel);
      if (d.vel.lengthSq() > 0.01) d.group.lookAt(_vec3A);
      d.group.rotation.z += Math.sin(elapsed * 1.3 + i) * 0.24;
      d.ring.rotation.y += dt * 2.2;
    }
  }

  function updateProjectilesAndParticles(dt) {
    for (const b of bolts) {
      if (!b.active) continue;
      b.life -= dt;
      b.mesh.position.addScaledVector(b.vel, dt);

      let hit = false;
      for (let i = 0; i < DRONE_COUNT; i++) {
        const d = drones[i];
        if (!d.active) continue;
        if (b.mesh.position.distanceToSquared(d.pos) <= 0.42) {
          d.active = false;
          d.respawnTimer = 1.9;
          d.group.visible = false;
          hitCount++;
          spawnImpact(d.pos, 16);
          audio.playTargetHit();
          options.onHit?.(hitCount);
          hit = true;
          break;
        }
      }

      if (!hit && b.mesh.position.y <= groundHeightAt(b.mesh.position.x, b.mesh.position.z) + 0.06) {
        spawnImpact(b.mesh.position, 8);
        hit = true;
      }

      if (hit || b.life <= 0) {
        b.active = false;
        b.mesh.visible = false;
      }
    }

    for (let i = 0; i < SPARK_COUNT; i++) {
      const s = sparks[i];
      if (!s.active) {
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        sparkInstanced.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        sparkInstanced.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      s.vel.y -= 9.5 * dt;
      s.pos.addScaledVector(s.vel, dt);
      const t = s.life / s.maxLife;
      _dummy.position.copy(s.pos);
      _dummy.rotation.set(s.life * 8, s.life * 5, 0);
      _dummy.scale.setScalar(t * 1.15);
      _dummy.updateMatrix();
      sparkInstanced.setMatrixAt(i, _dummy.matrix);
    }
    sparkInstanced.instanceMatrix.needsUpdate = true;

    for (const w of shockwaves) {
      if (!w.active) continue;
      w.age += dt;
      const p = w.age / 0.42;
      if (p >= 1) {
        w.active = false;
        w.mesh.visible = false;
      } else {
        w.mesh.scale.setScalar(0.6 + p * 3.8);
        w.mesh.lookAt(camera.position);
        w.mat.opacity = (1 - p) * 0.85;
      }
    }
  }

  function updateScene(dt) {
    elapsed += dt;
    skyUniforms.uTime.value = elapsed;
    fireCooldown = Math.max(0, fireCooldown - dt);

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

    // Recoil spring & muzzle light decay
    recoilOffset = THREE.MathUtils.damp(recoilOffset, 0, 14, dt);
    pitchKick = THREE.MathUtils.damp(pitchKick, 0, 12, dt);
    barrelRecoilGroup.position.z = -recoilOffset;

    if (flashTimer > 0) {
      flashTimer -= dt;
      muzzleLight.intensity = THREE.MathUtils.damp(muzzleLight.intensity, 0, 18, dt);
      flashMat.opacity = Math.max(0, flashTimer / 0.11);
      if (flashTimer <= 0) {
        flashCone.visible = false;
        muzzleLight.intensity = 0;
      }
    }

    updateDrones(dt);

    // Turret yaw & pitch kinematics
    let desiredYaw = Math.sin(elapsed * 0.55) * 0.72;
    let desiredPitch = Math.sin(elapsed * 0.9) * 0.09 - 0.05;
    let desiredAperture = 0.25;

    if (behaviorMode === 'intercept') {
      desiredAperture = 0.88;
      // Pick closest active drone
      let targetDrone = drones[lockedDroneIndex];
      if (!targetDrone || !targetDrone.active) {
        let bestDist = Infinity;
        for (let i = 0; i < DRONE_COUNT; i++) {
          if (!drones[i].active) continue;
          const dist = drones[i].pos.lengthSq();
          if (dist < bestDist) {
            bestDist = dist;
            lockedDroneIndex = i;
          }
        }
        targetDrone = drones[lockedDroneIndex];
      }

      if (targetDrone && targetDrone.active) {
        opticsGroup.getWorldPosition(_vec3A);
        const tof = targetDrone.pos.distanceTo(_vec3A) / BOLT_SPEED;
        _targetWorld.copy(targetDrone.pos).addScaledVector(targetDrone.vel, tof);

        desiredYaw = Math.atan2(_targetWorld.x, _targetWorld.z);
        const horizDist = Math.max(0.6, Math.hypot(_targetWorld.x, _targetWorld.z));
        const heightDelta = 1.38 - _targetWorld.y;
        desiredPitch = THREE.MathUtils.clamp(Math.atan2(heightDelta, horizDist) * 0.9, -0.62, 0.42);

        const posAttr = laserGeo.attributes.position;
        posAttr.setXYZ(0, _vec3A.x, _vec3A.y, _vec3A.z);
        posAttr.setXYZ(1, targetDrone.pos.x, targetDrone.pos.y, targetDrone.pos.z);
        posAttr.needsUpdate = true;
        laserLine.visible = true;

        lockReticle.visible = true;
        lockReticle.position.copy(targetDrone.pos);
        lockReticle.lookAt(camera.position);
        lockReticle.rotateZ(elapsed * 1.8);

        const yawErr = Math.abs(Math.atan2(Math.sin(desiredYaw - yawGroup.rotation.y), Math.cos(desiredYaw - yawGroup.rotation.y)));
        const pitchErr = Math.abs(desiredPitch - pitchGroup.rotation.x);
        autoFireClock += dt;
        if (autoFireClock >= 1.15 && yawErr < 0.14 && pitchErr < 0.14 && currentExplode < 0.25) {
          autoFireClock = 0;
          firePulse(_targetWorld);
        }
      } else {
        laserLine.visible = false;
        lockReticle.visible = false;
      }
    } else if (behaviorMode === 'track') {
      desiredAperture = 0.72;
      if (!hasPointerTarget) {
        const px = Math.sin(elapsed * 0.7) * 4.4;
        const pz = 3.6 + Math.cos(elapsed * 0.5) * 1.6;
        _targetWorld.set(px, groundHeightAt(px, pz) + 0.05, pz);
      } else if (hoveredDroneIdx >= 0 && drones[hoveredDroneIdx]?.active) {
        _targetWorld.copy(drones[hoveredDroneIdx].pos);
      }
      desiredYaw = Math.atan2(_targetWorld.x, _targetWorld.z);
      const horizDist = Math.max(0.6, Math.hypot(_targetWorld.x, _targetWorld.z));
      const heightDelta = 1.38 - _targetWorld.y;
      desiredPitch = THREE.MathUtils.clamp(Math.atan2(heightDelta, horizDist) * 0.85, -0.62, 0.42);

      opticsGroup.getWorldPosition(_vec3A);
      const posAttr = laserGeo.attributes.position;
      posAttr.setXYZ(0, _vec3A.x, _vec3A.y, _vec3A.z);
      posAttr.setXYZ(1, _targetWorld.x, _targetWorld.y + 0.02, _targetWorld.z);
      posAttr.needsUpdate = true;
      laserLine.visible = true;

      lockReticle.visible = true;
      lockReticle.position.set(_targetWorld.x, _targetWorld.y + 0.04, _targetWorld.z);
      if (hoveredDroneIdx >= 0) lockReticle.lookAt(camera.position);
      else lockReticle.rotation.set(-Math.PI / 2, 0, elapsed * 1.5);
    } else {
      laserLine.visible = false;
      lockReticle.visible = false;
    }

    if (behaviorMode === 'scan') {
      desiredYaw = elapsed * 0.95;
      desiredPitch = -0.06 + Math.sin(elapsed * 2.2) * 0.12;
      desiredAperture = 0.52;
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

    // 8-blade iris actuation
    apertureOpen = THREE.MathUtils.damp(apertureOpen, desiredAperture + (recoilOffset * 1.6), 9, dt);
    const bladeDist = 0.115 + THREE.MathUtils.clamp(apertureOpen, 0, 1) * 0.068;
    for (const blade of apertureBlades) {
      blade.position.x = bladeDist;
    }

    // Wrap shortest yaw angle cleanly
    const yawDiff = Math.atan2(Math.sin(desiredYaw - yawGroup.rotation.y), Math.cos(desiredYaw - yawGroup.rotation.y));
    yawGroup.rotation.y += yawDiff * (1 - Math.exp(-7.2 * dt));
    pitchGroup.rotation.x = THREE.MathUtils.damp(pitchGroup.rotation.x, desiredPitch + pitchKick, 7.2, dt);

    // Gyro stabilizer continuous spin
    gyroRing.rotation.z += dt * (behaviorMode === 'scan' ? 2.4 : behaviorMode === 'intercept' ? 1.55 : 0.85);

    updateProjectilesAndParticles(dt);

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
    renderFrame();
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
      renderFrame();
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

  const applyLighting = () => {
    const sunNorm = lightingState.sunIntensity / LIGHTING_DEFAULTS.sunIntensity;
    const [sr, sg, sb] = kelvinToRgb(lightingState.colorTemp);
    _sunColor.setRGB(sr, sg, sb, THREE.SRGBColorSpace);

    keyLight.color.copy(_sunColor);
    keyLight.intensity = isLight
      ? Math.min(lightingState.sunIntensity, 1.8 + Math.max(0, lightingState.sunIntensity - 1.8) * 0.55)
      : lightingState.sunIntensity;

    _tmpColor.setHex(isLight ? 0xcfe0ff : 0x92b4f2).lerp(_sunColor, 0.28);
    hemiLight.color.copy(_tmpColor);
    hemiLight.intensity = isLight ? (0.42 + sunNorm * 0.34) : (0.48 + sunNorm * 0.47);

    if (softboxLight) {
      _tmpColor.setHex(0xffffff).lerp(_sunColor, 0.22);
      softboxLight.color.copy(_tmpColor);
      softboxLight.intensity = 0.9 + sunNorm * 1.5;
    }

    _tmpColor.setHex(isLight ? 0xe8e4da : 0x121a2b).lerp(_sunColor, isLight ? 0.14 : 0.08);
    skyUniforms.uHorizon.value.copy(_tmpColor);
    _tmpColor.setHex(isLight ? 0xb9cde2 : 0x05070d).lerp(_sunColor, isLight ? 0.08 : 0.04);
    skyUniforms.uZenith.value.copy(_tmpColor);

    renderer.toneMappingExposure = isLight
      ? 0.98 * (0.68 + 0.32 * lightingState.bloomExposure)
      : 1.08 * (0.58 + 0.42 * lightingState.bloomExposure);

    if (bloomPass) {
      const baseStrength = isLight ? 0.18 : 0.36;
      const baseThreshold = isLight ? 1.15 : 0.92;
      bloomPass.strength = baseStrength * Math.pow(lightingState.bloomExposure, 1.35);
      bloomPass.threshold = THREE.MathUtils.clamp(
        baseThreshold - (lightingState.bloomExposure - 1.0) * 0.22,
        0.45,
        1.45
      );
    }

    plinthRingMat.emissiveIntensity = 1.5 * (0.65 + 0.35 * lightingState.bloomExposure);
    moteMat.opacity = THREE.MathUtils.clamp(0.45 + lightingState.bloomExposure * 0.27, 0.35, 1.0);
  };

  // Initial draw & start
  applyLighting();
  updateScene(0.016);
  renderFrame();
  syncLoop();

  return {
    setMode(mode, silent = false) {
      if (!['patrol', 'intercept', 'track', 'scan'].includes(mode)) return;
      behaviorMode = mode;
      lastScanCycleIndex = -1;
      autoFireClock = 0.65;
      if (!silent) {
        audio.unlock();
        audio.playClick(mode === 'scan' ? 740 : mode === 'intercept' ? 620 : 480, 0.06);
      }
      if (reducedMotionQuery.matches) { updateScene(0); renderFrame(); }
    },
    fire() {
      audio.unlock();
      const target = (behaviorMode === 'intercept' || behaviorMode === 'track') ? _targetWorld : null;
      const fired = firePulse(target, true);
      if (!fired) audio.playLaser(true);
      return fired;
    },
    getHits() {
      return hitCount;
    },
    setExplode(value, silent = false) {
      const prevExplode = targetExplode;
      targetExplode = THREE.MathUtils.clamp(Number(value) || 0, 0, 1);
      if (!silent && Math.abs(targetExplode - prevExplode) > 0.001) {
        if (Math.abs(targetExplode - prevExplode) >= 0.25) {
          audio.playMechanical(targetExplode > prevExplode);
        } else {
          audio.playMechanicalTick(targetExplode);
        }
      }
      if (reducedMotionQuery.matches) { currentExplode = targetExplode; updateScene(0); renderFrame(); }
    },
    setCameraPreset(name, silent = false) {
      const preset = CAMERA_PRESETS[name];
      if (!preset) return;
      if (!silent) {
        audio.unlock();
        audio.playClick(540, 0.05);
      }
      if (reducedMotionQuery.matches) {
        camera.position.set(...preset.pos);
        controls.target.set(...preset.target);
        controls.update();
        renderFrame();
      } else {
        camTransition = {
          pos: new THREE.Vector3(...preset.pos),
          target: new THREE.Vector3(...preset.target)
        };
      }
    },
    setFinish(name, silent = false) {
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
      if (!silent) {
        audio.unlock();
        audio.playClick(600, 0.05);
      }
      if (reducedMotionQuery.matches) renderFrame();
    },
    setTheme(mode, accent = accentName) {
      isLight = mode === 'light';
      if (accent) accentName = accent;
      const sky = getSkyColor();
      scene.background.setHex(sky);
      scene.fog.color.setHex(sky);
      hemiLight.groundColor.setHex(isLight ? 0x8a8172 : 0x1a1e2b);

      skyUniforms.uIsLight.value = isLight ? 1.0 : 0.0;

      const accentHex = getAccentHex();
      _accentColor.setHex(accentHex);
      skyUniforms.uAccent.value.copy(_accentColor);
      rimLight.color.setHex(accentHex);
      muzzleLight.color.setHex(accentHex);
      emissiveAccentMat.color.setHex(accentHex);
      emissiveAccentMat.emissive.setHex(accentHex);
      plinthRingMat.color.setHex(accentHex);
      plinthRingMat.emissive.setHex(accentHex);
      droneHitMat.color.setHex(accentHex);
      droneHitMat.emissive.setHex(accentHex);
      plasmaBoltMat.color.setHex(accentHex);
      sparkMat.color.setHex(accentHex);
      moteMat.color.setHex(accentHex);
      laserMat.color.setHex(accentHex);
      lockReticle.material.color.setHex(accentHex);
      for (const w of shockwaves) w.mat.color.setHex(accentHex);
      terrainUniforms.uAccentColor.value.copy(_accentColor);
      terrainUniforms.uIsLight.value = isLight ? 1.0 : 0.0;

      applyLighting();

      const prevTerrainTex = terrainTex;
      terrainTex = trackTex(createTerrainContourMap(THREE, maxAniso, isLight));
      terrainMat.map = terrainTex;
      terrainMat.needsUpdate = true;
      prevTerrainTex?.dispose();

      for (let i = 0; i < ROCK_COUNT; i++) {
        const shade = (isLight ? 0.34 : 0.011) + ((i * 11) % 7) * (isLight ? 0.018 : 0.0022);
        _tmpColor.setRGB(shade, shade * 1.02, shade * 1.06);
        rockInstanced.setColorAt(i, _tmpColor);
      }
      if (rockInstanced.instanceColor) rockInstanced.instanceColor.needsUpdate = true;

      if (reducedMotionQuery.matches) renderFrame();
    },
    setLighting(next = {}, silent = true) {
      if (typeof next === 'string' && LIGHTING_PRESETS[next]) {
        Object.assign(lightingState, LIGHTING_PRESETS[next]);
      } else if (next && typeof next === 'object') {
        if (next.sunIntensity !== undefined) {
          lightingState.sunIntensity = THREE.MathUtils.clamp(Number(next.sunIntensity) || LIGHTING_DEFAULTS.sunIntensity, 0.2, 4.5);
        }
        if (next.colorTemp !== undefined) {
          lightingState.colorTemp = THREE.MathUtils.clamp(Number(next.colorTemp) || LIGHTING_DEFAULTS.colorTemp, 2400, 10000);
        }
        if (next.bloomExposure !== undefined) {
          lightingState.bloomExposure = THREE.MathUtils.clamp(Number(next.bloomExposure) || LIGHTING_DEFAULTS.bloomExposure, 0.4, 2.0);
        }
      }
      applyLighting();
      if (!silent) {
        audio.unlock();
        audio.playClick(620, 0.045);
      }
      if (reducedMotionQuery.matches) renderFrame();
      return { ...lightingState };
    },
    resetLighting(silent = false) {
      Object.assign(lightingState, LIGHTING_DEFAULTS);
      applyLighting();
      if (!silent) {
        audio.unlock();
        audio.playClick(520, 0.05);
      }
      if (reducedMotionQuery.matches) renderFrame();
      return { ...lightingState };
    },
    getLighting() {
      return { ...lightingState };
    },
    setAudioEnabled(enabled, silent = false) {
      audio.setEnabled(enabled, silent);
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
      composer?.dispose?.();
      envRenderTarget.dispose();
      for (const item of disposables) item.dispose?.();
      renderer.dispose();
      mountEl.replaceChildren();
    }
  };
}
