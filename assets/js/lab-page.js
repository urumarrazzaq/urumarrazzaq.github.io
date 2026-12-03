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
let pendingMode = 'patrol';
let pendingExplode = 0;
let pendingCam = null;
let pendingFinish = 'obsidian';
let audioOn = false;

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

window.addEventListener('keydown', e => {
  if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if (e.key === 'h' || e.key === 'H') {
    setDockCollapsed(!dock?.classList.contains('is-collapsed'));
  }
});

// Behavior mode selector
$$('[data-rig-mode]').forEach(btn => {
  btn.addEventListener('click', () => {
    pendingMode = btn.dataset.rigMode;
    $$('[data-rig-mode]').forEach(el => el.setAttribute('aria-pressed', String(el === btn)));
    rig?.setMode(pendingMode);
  });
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
  theme: root.dataset.theme === 'light' ? 'light' : 'dark',
  accent: root.dataset.accent || 'vermilion',
  onInspectPart: showInspector
}).then(controller => {
  rig = controller;
  if (!rig) return;
  rig.setTheme(root.dataset.theme === 'light' ? 'light' : 'dark', root.dataset.accent || 'vermilion');
  if (pendingMode !== 'patrol') rig.setMode(pendingMode);
  if (pendingExplode > 0) rig.setExplode(pendingExplode);
  if (pendingFinish !== 'obsidian') rig.setFinish(pendingFinish);
  if (pendingCam) rig.setCameraPreset(pendingCam);
  if (audioOn) rig.setAudioEnabled(true);
});
