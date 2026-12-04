import { initUnrealRigLab } from './unreal-rig-3d.js';

const $ = sel => document.querySelector(sel);
const $$ = sel => [...document.querySelectorAll(sel)];

const mount = $('#lab-canvas-mount');
const root = document.documentElement;
const dock = $('#lab-dock');
const dockToggle = $('#lab-dock-toggle');
const inspector = $('#lab-inspector');
const inspectorTitle = $('#lab-inspector-title');
const inspectorSpec = $('#lab-inspector-spec');
const inspectorClose = $('#lab-inspector-close');
const explodeSlider = $('#lab-explode');
const explodeVal = $('#lab-explode-val');
const themeBtn = $('#lab-theme-toggle');
const audioBtn = $('#lab-audio-toggle');
const fireBtn = $('#lab-fire-btn');
const hitsCountEl = $('#lab-hits-count');

const showInspector = part => {
  if (!inspector || !inspectorTitle || !inspectorSpec) return;
  if (!part) {
    inspector.hidden = true;
    return;
  }
  inspectorTitle.textContent = part.title;
  inspectorSpec.textContent = part.spec;
  inspector.hidden = false;
};

let rig = null;
let pendingMode = 'intercept';
let pendingExplode = 0;
let pendingCam = null;
let pendingFinish = 'obsidian';
let audioOn = true;

inspectorClose?.addEventListener('click', () => {
  rig?.clearSelection();
  showInspector(null);
});

// Dock collapse / Cinema mode toggle
const setDockCollapsed = collapsed => {
  if (!dock || !dockToggle) return;
  dock.classList.toggle('is-collapsed', collapsed);
  dockToggle.setAttribute('aria-expanded', String(!collapsed));
  dockToggle.innerHTML = collapsed
    ? '<span aria-hidden="true">&#9652;</span> Show Controls'
    : '<span aria-hidden="true">&#9662;</span> Hide Controls';
};

dockToggle?.addEventListener('click', () => {
  setDockCollapsed(!dock?.classList.contains('is-collapsed'));
});

// Behavior mode selector helper
const selectMode = mode => {
  pendingMode = mode;
  $$('[data-rig-mode]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.rigMode === mode)));
  rig?.setMode(mode);
};

$$('[data-rig-mode]').forEach(btn => {
  btn.addEventListener('click', () => selectMode(btn.dataset.rigMode));
});

// Fire pulse action button
fireBtn?.addEventListener('click', () => {
  rig?.fire();
});

// Keyboard shortcuts: H toggle dock, Space fire, 1-4 modes, R reset camera
window.addEventListener('keydown', e => {
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if (e.key === 'h' || e.key === 'H') {
    setDockCollapsed(!dock?.classList.contains('is-collapsed'));
  } else if (e.code === 'Space') {
    e.preventDefault();
    rig?.fire();
  } else if (e.key === '1') {
    selectMode('patrol');
  } else if (e.key === '2') {
    selectMode('intercept');
  } else if (e.key === '3') {
    selectMode('track');
  } else if (e.key === '4') {
    selectMode('scan');
  } else if (e.key === 'r' || e.key === 'R') {
    $$('[data-rig-cam]').forEach(el => el.setAttribute('aria-pressed', String(el.dataset.rigCam === 'hero')));
    rig?.setCameraPreset('hero');
  }
});

// Exploded view slider
explodeSlider?.addEventListener('input', () => {
  const pct = Number(explodeSlider.value) || 0;
  pendingExplode = pct / 100;
  if (explodeVal) explodeVal.textContent = `${pct}%`;
  rig?.setExplode(pendingExplode);
});

// Camera presets
$$('[data-rig-cam]').forEach(btn => {
  btn.addEventListener('click', () => {
    pendingCam = btn.dataset.rigCam;
    $$('[data-rig-cam]').forEach(el => el.setAttribute('aria-pressed', String(el === btn)));
    rig?.setCameraPreset(pendingCam);
  });
});

// Chassis finishes
$$('[data-rig-finish]').forEach(btn => {
  btn.addEventListener('click', () => {
    pendingFinish = btn.dataset.rigFinish;
    $$('[data-rig-finish]').forEach(el => el.setAttribute('aria-pressed', String(el === btn)));
    rig?.setFinish(pendingFinish);
  });
});

// Theme toggle synced with portfolio storage
const syncThemeBtn = () => {
  if (!themeBtn) return;
  const isLight = root.dataset.theme === 'light';
  themeBtn.setAttribute('aria-pressed', String(isLight));
  themeBtn.textContent = isLight ? 'Dark Sky' : 'Light Sky';
};
syncThemeBtn();

themeBtn?.addEventListener('click', () => {
  const next = root.dataset.theme === 'light' ? 'dark' : 'light';
  root.dataset.theme = next;
  try {
    localStorage.setItem('portfolio-theme', next);
    localStorage.setItem('portfolio-theme-version', root.dataset.themeVersion || '1');
  } catch {}
  syncThemeBtn();
  rig?.setTheme(next, root.dataset.accent || 'vermilion');
});

// Procedural Web Audio toggle
audioBtn?.addEventListener('click', () => {
  audioOn = !audioOn;
  audioBtn.setAttribute('aria-pressed', String(audioOn));
  audioBtn.textContent = audioOn ? 'SFX: On' : 'SFX: Off';
  rig?.setAudioEnabled(audioOn);
});

window.addEventListener('pagehide', () => rig?.dispose());

initUnrealRigLab(mount, {
  compact: false,
  mode: pendingMode,
  audioEnabled: audioOn,
  theme: root.dataset.theme === 'light' ? 'light' : 'dark',
  accent: document.documentElement.dataset.accent || 'vermilion',
  onInspectPart: showInspector,
  onHit: count => {
    if (hitsCountEl) hitsCountEl.textContent = String(count);
  }
}).then(controller => {
  rig = controller;
  if (!rig) return;
  rig.setTheme(root.dataset.theme === 'light' ? 'light' : 'dark', root.dataset.accent || 'vermilion');
  rig.setMode(pendingMode, true);
  if (pendingExplode > 0) rig.setExplode(pendingExplode, true);
  if (pendingFinish !== 'obsidian') rig.setFinish(pendingFinish, true);
  if (pendingCam) rig.setCameraPreset(pendingCam, true);
  rig.setAudioEnabled(audioOn, true);
});
