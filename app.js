'use strict';

/* ------------------------------------------------------------------ *
 *  Perigee — a celestial slingshot
 *  A 1000 × 625 gravity toy drawn as a paper star chart.
 * ------------------------------------------------------------------ */

const W = 1000;
const H = 625;
const START = { x: 112, y: 312 };
const PROBE_R = 6;
const GATE_R = 31;
const STAR_R = 19;
const MAX_PULL = 150;
const MIN_SPEED = 1.2;
const MAX_SPEED = 8.6;
const SUBSTEPS = 4;
const TIME_LIMIT = 60 * 28;
const MIN_PULL_POWER = 0.06;

const NAMES = [
  'Vesper', 'Halcyon', 'Meridian', 'Umbra', 'Tessera', 'Aster', 'Nadir', 'Cirrus',
  'Orion', 'Lyra', 'Vega', 'Altair', 'Rigel', 'Mira', 'Corvus', 'Cygnus',
];

const PLANET_COLORS = ['#2d4a5a', '#b5522b', '#5b4b8a', '#7a5c2e'];
const INK = '#202b36';
const PAPER = '#f8f3e8';
const RUST = '#b5522b';
const TEAL = '#0f766e';
const GOLD = '#a9761f';
const MUTED = '#706b60';

/* ------------------------------------------------------------------ *
 *  State
 * ------------------------------------------------------------------ */

const state = {
  system: 1,
  name: NAMES[0],
  phase: 'aiming',
  attempts: 1,
  collected: 0,
  level: null,
  probe: { x: START.x, y: START.y, vx: 0, vy: 0 },
  trail: [],
  bursts: [],
  time: 0,
  t: 0,
  aiming: false,
  pointer: null,
  launch: null,
  preview: null,
  overlayMode: null,
  overlayTimer: null,
  sound: true,
  scale: 1,
  dpr: 1,
};

/* ------------------------------------------------------------------ *
 *  DOM
 * ------------------------------------------------------------------ */

const canvas = document.getElementById('field');
const ctx = canvas.getContext('2d');
const systemLabel = document.getElementById('systemLabel');
const systemName = document.getElementById('systemName');
const attemptLabel = document.getElementById('attemptLabel');
const starsHud = document.getElementById('starsHud');
const overlay = document.getElementById('overlay');
const overlayEyebrow = document.getElementById('overlayEyebrow');
const overlayTitle = document.getElementById('overlayTitle');
const overlayBody = document.getElementById('overlayBody');
const overlayStars = document.getElementById('overlayStars');
const primaryBtn = document.getElementById('primaryBtn');
const secondaryBtn = document.getElementById('secondaryBtn');
const soundBtn = document.getElementById('soundBtn');
const newBtn = document.getElementById('newBtn');
const fieldSeed = document.getElementById('fieldSeed');

/* ------------------------------------------------------------------ *
 *  Helpers
 * ------------------------------------------------------------------ */

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

function lighten(hex, amount) {
  const [r, g, b] = hexToRgb(hex);
  const mix = (v) => Math.round(v + (255 - v) * amount);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

function mulberry32(a) {
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ *
 *  Level generation
 * ------------------------------------------------------------------ */

function makeLevel(system, salt = 0, simple = false) {
  const rng = mulberry32(system * 7919 + salt * 104729 + 17);
  const start = { x: START.x, y: START.y };
  const gate = {
    x: 858 + rng() * 26,
    y: 226 + rng() * 168,
  };

  const planets = [];
  const count = simple ? 1 : 2 + Math.min(2, Math.floor((system - 1) / 4));

  for (let k = 0; k < count; k++) {
    let placed = false;
    for (let tries = 0; tries < 90 && !placed; tries++) {
      let x;
      let y;
      let r;
      if (k === 0) {
        x = 426 + rng() * 116;
        y = start.y + (rng() < 0.5 ? -1 : 1) * (46 + rng() * 78);
        r = 32 + rng() * 14;
        if (Math.abs(y - start.y) < r + 26) {
          y = start.y + (y >= start.y ? 1 : -1) * (r + 26);
        }
      } else {
        x = 270 + rng() * 450;
        y = 92 + rng() * 440;
        r = 24 + rng() * 20;
      }

      if (Math.hypot(x - start.x, y - start.y) < r + 150) continue;
      if (Math.hypot(x - gate.x, y - gate.y) < r + GATE_R + 38) continue;
      if (planets.some((p) => Math.hypot(x - p.x, y - p.y) < r + p.r + 68)) continue;

      planets.push({
        x,
        y,
        r,
        gm: r * r * 0.092,
        color: PLANET_COLORS[planets.length % PLANET_COLORS.length],
        label: String.fromCharCode(65 + planets.length),
      });
      placed = true;
    }
  }

  const stars = [];
  for (let tries = 0; tries < 260 && stars.length < 3; tries++) {
    const x = 235 + rng() * 530;
    const y = 70 + rng() * 485;
    if (Math.hypot(x - start.x, y - start.y) < 70) continue;
    if (Math.hypot(x - gate.x, y - gate.y) < 54) continue;
    if (planets.some((p) => Math.hypot(x - p.x, y - p.y) < p.r + 30)) continue;
    if (stars.some((s) => Math.hypot(x - s.x, y - s.y) < 55)) continue;
    stars.push({ x, y, collected: false });
  }

  // Extremely unlucky placements still get three stars somewhere useful.
  const fallbacks = [
    { x: 320, y: 140 }, { x: 520, y: 500 }, { x: 740, y: 120 },
    { x: 620, y: 300 }, { x: 400, y: 420 },
  ];
  for (const f of fallbacks) {
    if (stars.length >= 3) break;
    if (planets.some((p) => Math.hypot(f.x - p.x, f.y - p.y) < p.r + 20)) continue;
    if (!stars.some((s) => Math.hypot(f.x - s.x, f.y - s.y) < 40)) {
      stars.push({ x: f.x, y: f.y, collected: false });
    }
  }

  const bg = [];
  for (let i = 0; i < 32; i++) {
    bg.push({
      x: 26 + rng() * 948,
      y: 26 + rng() * 573,
      r: 0.5 + rng() * 1.2,
      a: 0.08 + rng() * 0.16,
    });
  }

  return {
    system,
    name: NAMES[(system - 1) % NAMES.length],
    start,
    gate,
    planets,
    stars,
    bg,
  };
}

/* Simulate a launch. Used both for validation and for the dotted preview. */
function simulateRun(level, vx, vy, options = {}) {
  const sub = options.sub || 3;
  const maxFrames = options.maxFrames || 1000;
  const record = Boolean(options.record);
  const gateBonus = options.gateBonus || 0;
  const points = [];

  const p = { x: level.start.x, y: level.start.y, vx, vy };

  for (let f = 0; f < maxFrames; f++) {
    for (let s = 0; s < sub; s++) {
      let ax = 0;
      let ay = 0;
      for (const pl of level.planets) {
        const dx = pl.x - p.x;
        const dy = pl.y - p.y;
        const d2 = dx * dx + dy * dy;
        const rr = pl.r + PROBE_R;
        if (d2 < rr * rr) return { win: false, hit: true, points };
        const d = Math.sqrt(d2) || 0.001;
        const a = pl.gm / (d2 + 90);
        ax += (dx / d) * a;
        ay += (dy / d) * a;
      }

      p.vx += (ax / sub);
      p.vy += (ay / sub);
      p.x += p.vx / sub;
      p.y += p.vy / sub;

      for (const pl of level.planets) {
        if (dist2(p.x, p.y, pl.x, pl.y) < (pl.r + PROBE_R) ** 2) {
          return { win: false, hit: true, points };
        }
      }
    }

    if (record && f % 2 === 0) points.push({ x: p.x, y: p.y });

    if (Math.hypot(p.x - level.gate.x, p.y - level.gate.y) < GATE_R + gateBonus) {
      return { win: true, points };
    }
    if (p.x < -70 || p.x > W + 70 || p.y < -70 || p.y > H + 70) {
      return { win: false, out: true, points };
    }
  }

  return { win: false, timeout: true, points };
}

function findSolution(level) {
  const angles = 48;
  const speeds = [2.4, 3.1, 3.8, 4.5, 5.2, 5.9, 6.6, 7.3, 8.0];

  for (let a = 0; a < angles; a++) {
    const angle = (a / angles) * Math.PI * 2;
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    for (const speed of speeds) {
      if (simulateRun(level, ca * speed, sa * speed, { sub: 3, maxFrames: 950, gateBonus: 5 }).win) {
        return true;
      }
    }
  }
  return false;
}

function generateLevel(system) {
  for (let salt = 0; salt < 8; salt++) {
    const level = makeLevel(system, salt);
    if (findSolution(level)) return level;
  }

  // A gentler fallback: one planet, then no planets.
  for (let salt = 0; salt < 16; salt++) {
    const level = makeLevel(system, 400 + salt, true);
    if (findSolution(level)) return level;
  }

  const level = makeLevel(system, 999, true);
  level.planets = [];
  return level;
}

/* ------------------------------------------------------------------ *
 *  Game flow
 * ------------------------------------------------------------------ */

function saveSystem() {
  try { localStorage.setItem('perigee-system', String(state.system)); } catch (_) { /* noop */ }
}

function readSystem() {
  try {
    const n = Number(localStorage.getItem('perigee-system'));
    if (Number.isInteger(n) && n >= 1 && n <= 999) return n;
  } catch (_) { /* noop */ }
  return 1;
}

function resetProbe() {
  const start = state.level.start;
  state.probe = { x: start.x, y: start.y, vx: 0, vy: 0 };
  state.trail = [];
  state.bursts = [];
  state.time = 0;
  state.t = 0;
  state.aiming = false;
  state.pointer = null;
  state.launch = null;
  state.preview = null;
  state.phase = 'aiming';
  for (const s of state.level.stars) s.collected = false;
  endAimListeners();
}

function loadSystem(system) {
  clearTimeout(state.overlayTimer);
  state.system = system;
  state.level = generateLevel(system);
  state.name = state.level.name;
  state.attempts = 1;
  state.collected = 0;
  hideOverlay();
  resetProbe();
  saveSystem();
  updateHud();
  draw();
}

function newSystem() {
  loadSystem(state.system + 1);
}

function retry() {
  clearTimeout(state.overlayTimer);
  state.attempts = Math.min(999, state.attempts + 1);
  state.collected = 0;
  hideOverlay();
  resetProbe();
  updateHud();
  draw();
}

function replaySystem() {
  clearTimeout(state.overlayTimer);
  state.attempts = 1;
  state.collected = 0;
  hideOverlay();
  resetProbe();
  updateHud();
  draw();
}

function launch(vx, vy) {
  const start = state.level.start;
  state.phase = 'flying';
  state.time = 0;
  state.probe = { x: start.x, y: start.y, vx, vy };
  state.trail = [{ x: start.x, y: start.y }];
  state.aiming = false;
  state.preview = null;
  state.launch = null;
  ensureAudio();
  soundLaunch();
  updateHud();
}

function win() {
  if (state.phase !== 'flying') return;
  state.phase = 'won';
  state.aiming = false;
  state.preview = null;
  state.bursts.push({ x: state.level.gate.x, y: state.level.gate.y, age: 0, color: TEAL, big: true });
  soundWin();
  scheduleOverlay('won');
  updateHud();
}

function lose(x, y) {
  if (state.phase !== 'flying') return;
  state.phase = 'lost';
  state.aiming = false;
  state.preview = null;
  state.bursts.push({ x, y, age: 0, color: RUST, big: true });
  soundCrash();
  scheduleOverlay('lost');
  updateHud();
}

function scheduleOverlay(kind) {
  clearTimeout(state.overlayTimer);
  state.overlayTimer = setTimeout(() => {
    if (state.phase === kind) showOverlay(kind);
  }, 420);
}

function showOverlay(kind) {
  state.overlayMode = kind;
  overlayEyebrow.textContent = `System ${pad(state.system)} · ${state.name}`;

  if (kind === 'won') {
    overlayTitle.textContent = state.collected === 3 ? 'Perfect orbit' : 'Gate reached';
    overlayBody.textContent = `${state.collected} of 3 stars · attempt ${pad(state.attempts)}`;
    primaryBtn.textContent = 'Next system';
    secondaryBtn.textContent = 'Replay system';
  } else {
    overlayTitle.textContent = 'Lost in the dark';
    overlayBody.textContent = `Attempt ${pad(state.attempts)} · ${state.collected} ${state.collected === 1 ? 'star' : 'stars'} found`;
    primaryBtn.textContent = 'Try again';
    secondaryBtn.textContent = 'New system';
  }

  overlayStars.querySelectorAll('.ostar').forEach((el, i) => {
    el.classList.toggle('is-filled', i < state.collected);
  });

  overlay.hidden = false;
  requestAnimationFrame(() => {
    overlay.classList.add('is-visible');
    primaryBtn.focus({ preventScroll: true });
  });
}

function hideOverlay() {
  overlay.classList.remove('is-visible');
  overlay.hidden = true;
  state.overlayMode = null;
}

/* ------------------------------------------------------------------ *
 *  HUD
 * ------------------------------------------------------------------ */

function updateHud() {
  systemLabel.textContent = pad(state.system);
  systemName.textContent = state.name;
  attemptLabel.textContent = pad(state.attempts);
  fieldSeed.textContent = `8:5 · ${pad(state.system)}`;
  starsHud.querySelectorAll('.star').forEach((el, i) => {
    el.classList.toggle('is-filled', i < state.collected);
  });
}

/* ------------------------------------------------------------------ *
 *  Update
 * ------------------------------------------------------------------ */

function updateBursts() {
  for (const b of state.bursts) b.age++;
  state.bursts = state.bursts.filter((b) => b.age < 36);
}

function update() {
  state.t++;

  if (state.phase !== 'flying') {
    updateBursts();
    return;
  }

  const p = state.probe;
  const level = state.level;
  state.time++;

  for (let s = 0; s < SUBSTEPS; s++) {
    let ax = 0;
    let ay = 0;

    for (const pl of level.planets) {
      const dx = pl.x - p.x;
      const dy = pl.y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < (pl.r + PROBE_R) ** 2) {
        lose(p.x, p.y);
        return;
      }
      const d = Math.sqrt(d2) || 0.001;
      const a = pl.gm / (d2 + 90);
      ax += (dx / d) * a;
      ay += (dy / d) * a;
    }

    p.vx += ax / SUBSTEPS;
    p.vy += ay / SUBSTEPS;
    p.x += p.vx / SUBSTEPS;
    p.y += p.vy / SUBSTEPS;

    for (const pl of level.planets) {
      if (dist2(p.x, p.y, pl.x, pl.y) < (pl.r + PROBE_R) ** 2) {
        lose(p.x, p.y);
        return;
      }
    }
  }

  if (state.time % 2 === 0) {
    state.trail.push({ x: p.x, y: p.y });
    if (state.trail.length > 150) state.trail.shift();
  }

  for (const star of level.stars) {
    if (!star.collected && Math.hypot(p.x - star.x, p.y - star.y) < STAR_R) {
      star.collected = true;
      state.collected++;
      soundStar();
      state.bursts.push({ x: star.x, y: star.y, age: 0, color: GOLD });
      updateHud();
    }
  }

  if (Math.hypot(p.x - level.gate.x, p.y - level.gate.y) < GATE_R) {
    win();
    return;
  }

  if (p.x < -70 || p.x > W + 70 || p.y < -70 || p.y > H + 70) {
    lose(clamp(p.x, 0, W), clamp(p.y, 0, H));
    return;
  }

  if (state.time > TIME_LIMIT) {
    lose(clamp(p.x, 0, W), clamp(p.y, 0, H));
    return;
  }

  updateBursts();
}

/* ------------------------------------------------------------------ *
 *  Aiming
 * ------------------------------------------------------------------ */

function toWorld(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * W,
    y: ((event.clientY - rect.top) / rect.height) * H,
  };
}

function updateAim(pointer) {
  if (!state.level) return;
  const start = state.level.start;
  const dx = start.x - pointer.x;
  const dy = start.y - pointer.y;
  const len = Math.hypot(dx, dy);

  if (len < 1) {
    state.launch = null;
    state.preview = null;
    return;
  }

  const power = Math.min(1, len / MAX_PULL);
  const ux = dx / len;
  const uy = dy / len;
  const speed = MIN_SPEED + power * (MAX_SPEED - MIN_SPEED);

  state.launch = { vx: ux * speed, vy: uy * speed, power };
  state.preview = simulateRun(state.level, state.launch.vx, state.launch.vy, {
    sub: 3,
    maxFrames: 80,
    record: true,
    gateBonus: 0,
  });
}

function onAimMove(event) {
  if (!state.aiming) return;
  state.pointer = toWorld(event);
  updateAim(state.pointer);
  event.preventDefault();
}

function onAimEnd() {
  if (!state.aiming) return;
  const launchData = state.launch;
  state.aiming = false;
  state.preview = null;
  state.launch = null;
  state.pointer = null;
  endAimListeners();

  if (launchData && launchData.power > MIN_PULL_POWER) {
    launch(launchData.vx, launchData.vy);
  } else {
    draw();
  }
}

function onAimCancel() {
  state.aiming = false;
  state.preview = null;
  state.launch = null;
  state.pointer = null;
  endAimListeners();
  draw();
}

function endAimListeners() {
  window.removeEventListener('pointermove', onAimMove);
  window.removeEventListener('pointerup', onAimEnd);
  window.removeEventListener('pointercancel', onAimCancel);
}

canvas.addEventListener('pointerdown', (event) => {
  if (state.phase !== 'aiming') return;
  const p = toWorld(event);
  if (Math.hypot(p.x - state.level.start.x, p.y - state.level.start.y) > 108) return;

  event.preventDefault();
  ensureAudio();
  state.aiming = true;
  state.pointer = p;
  updateAim(p);
  window.addEventListener('pointermove', onAimMove);
  window.addEventListener('pointerup', onAimEnd);
  window.addEventListener('pointercancel', onAimCancel);
});

/* ------------------------------------------------------------------ *
 *  Sound
 * ------------------------------------------------------------------ */

let audioCtx = null;
let masterGain = null;

function ensureAudio() {
  if (!state.sound) return;
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.16;
    masterGain.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

function playTone(freq, dur, type = 'sine', vol = 0.4, slideTo = null) {
  if (!state.sound || !audioCtx) return;
  const t = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(vol, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}

function soundLaunch() { playTone(170, 0.42, 'triangle', 0.5, 480); }
function soundStar() {
  playTone(880, 0.18, 'sine', 0.36);
  setTimeout(() => playTone(1320, 0.24, 'sine', 0.28), 65);
}
function soundWin() {
  [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => playTone(f, 0.45, 'sine', 0.3), i * 85));
}
function soundCrash() { playTone(150, 0.4, 'sawtooth', 0.4, 55); }

function toggleSound() {
  state.sound = !state.sound;
  soundBtn.dataset.muted = String(!state.sound);
  soundBtn.setAttribute('aria-pressed', String(state.sound));
  soundBtn.setAttribute('aria-label', state.sound ? 'Mute sound' : 'Enable sound');
  soundBtn.title = `${state.sound ? 'Mute' : 'Enable'} sound (M)`;
  if (state.sound) {
    ensureAudio();
    playTone(660, 0.1, 'sine', 0.18);
  }
}

/* ------------------------------------------------------------------ *
 *  Drawing
 * ------------------------------------------------------------------ */

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  if (rect.width < 20 || !state.level) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  state.dpr = dpr;
  state.scale = rect.width / W;
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  draw();
}

function drawStarShape(x, y, r, inner = r * 0.36) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : inner;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawField(level) {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(32, 43, 54, 0.05)';
  ctx.lineWidth = 1;
  for (let x = 50; x < W; x += 50) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 50; y < H; y += 50) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  for (const s of level.bg) {
    ctx.fillStyle = `rgba(32, 43, 54, ${s.a})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Map plate border and corner ticks.
  ctx.strokeStyle = 'rgba(32, 43, 54, 0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(16, 16, W - 32, H - 32);
  ctx.strokeStyle = 'rgba(32, 43, 54, 0.35)';
  const tick = 14;
  const inset = 16;
  for (const [x, y, sx, sy] of [
    [inset, inset, 1, 1],
    [W - inset, inset, -1, 1],
    [inset, H - inset, 1, -1],
    [W - inset, H - inset, -1, -1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x + sx * tick, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + sy * tick);
    ctx.stroke();
  }

  drawCompass(930, 550);
}

function drawCompass(cx, cy) {
  ctx.save();
  ctx.strokeStyle = 'rgba(32, 43, 54, 0.3)';
  ctx.fillStyle = 'rgba(32, 43, 54, 0.5)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(cx, cy, 15, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r1 = i % 2 === 0 ? 11 : 13;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * 15, cy + Math.sin(a) * 15);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(cx, cy + 5);
  ctx.lineTo(cx + 3.2, cy - 9);
  ctx.lineTo(cx - 3.2, cy - 9);
  ctx.closePath();
  ctx.fillStyle = RUST;
  ctx.fill();
  ctx.font = '7px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(32, 43, 54, 0.55)';
  ctx.fillText('N', cx, cy - 19);
  ctx.restore();
}

function drawPlanets(level, labelScale) {
  for (const pl of level.planets) {
    ctx.save();
    ctx.setLineDash([3, 6]);
    ctx.strokeStyle = rgba(pl.color, 0.28);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(pl.x, pl.y, pl.r * 1.55, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.shadowColor = 'rgba(32, 43, 54, 0.22)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    const grad = ctx.createRadialGradient(
      pl.x - pl.r * 0.32, pl.y - pl.r * 0.35, pl.r * 0.1,
      pl.x, pl.y, pl.r
    );
    grad.addColorStop(0, lighten(pl.color, 0.22));
    grad.addColorStop(1, pl.color);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(pl.x, pl.y, pl.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(32, 43, 54, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(pl.x, pl.y, pl.r, 0, Math.PI * 2);
    ctx.stroke();

    // A couple of quiet craters.
    ctx.fillStyle = 'rgba(32, 43, 54, 0.13)';
    ctx.beginPath();
    ctx.arc(pl.x + pl.r * 0.28, pl.y + pl.r * 0.18, pl.r * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pl.x - pl.r * 0.3, pl.y + pl.r * 0.35, pl.r * 0.1, 0, Math.PI * 2);
    ctx.fill();

    const bx = pl.x + pl.r * 0.72;
    const by = pl.y - pl.r * 0.72;
    const br = 8 * labelScale;
    ctx.fillStyle = PAPER;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(32, 43, 54, 0.3)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = `${7.5 * labelScale}px ui-monospace, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pl.label, bx, by + 0.4);
  }
}

function drawStars(level) {
  for (const star of level.stars) {
    if (star.collected) continue;
    ctx.save();
    ctx.strokeStyle = rgba(GOLD, 0.25);
    ctx.setLineDash([2, 4]);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(star.x, star.y, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.shadowColor = rgba(GOLD, 0.7);
    ctx.shadowBlur = 10;
    ctx.fillStyle = GOLD;
    drawStarShape(star.x, star.y, 8.5);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = PAPER;
    ctx.beginPath();
    ctx.arc(star.x, star.y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGate(level, labelScale) {
  const g = level.gate;
  ctx.save();
  ctx.translate(g.x, g.y);
  ctx.rotate(state.t * 0.004);
  ctx.strokeStyle = rgba(TEAL, 0.55);
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, 33, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.shadowColor = rgba(TEAL, 0.25);
  ctx.shadowBlur = 8;
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(g.x, g.y, 23, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = rgba(TEAL, 0.16);
  ctx.beginPath();
  ctx.arc(g.x, g.y, 23, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = TEAL;
  ctx.beginPath();
  ctx.arc(g.x, g.y, 3, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.strokeStyle = rgba(TEAL, 0.7);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(g.x + Math.cos(a) * 26, g.y + Math.sin(a) * 26);
    ctx.lineTo(g.x + Math.cos(a) * 35, g.y + Math.sin(a) * 35);
    ctx.stroke();
  }

  ctx.fillStyle = TEAL;
  ctx.font = `${7.5 * labelScale}px ui-monospace, Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText('GATE', g.x, g.y - 43);
}

function drawStart(level, labelScale) {
  const s = level.start;

  if (state.phase === 'aiming') {
    const pulse = (state.t % 80) / 80;
    ctx.strokeStyle = rgba(RUST, 0.22 * (1 - pulse));
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 23 + pulse * 18, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.strokeStyle = rgba(RUST, 0.55);
  ctx.setLineDash([3, 5]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(s.x, s.y, 21, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = rgba(RUST, 0.7);
  ctx.font = `${7.5 * labelScale}px ui-monospace, Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText('LAUNCH', s.x, s.y + 43);
}

function drawTrail() {
  const n = state.trail.length;
  for (let i = 0; i < n; i++) {
    const t = state.trail[i];
    const a = 0.06 + 0.36 * (i / Math.max(1, n - 1));
    ctx.fillStyle = rgba(RUST, a);
    ctx.beginPath();
    ctx.arc(t.x, t.y, 1.15, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawProbe() {
  const p = state.probe;
  let angle = 0;
  if (state.aiming && state.launch) {
    angle = Math.atan2(state.launch.vy, state.launch.vx);
  } else if (Math.hypot(p.vx, p.vy) > 0.05) {
    angle = Math.atan2(p.vy, p.vx);
  }

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle + Math.PI / 2);
  ctx.beginPath();
  ctx.moveTo(0, -7.2);
  ctx.lineTo(5.4, 5.2);
  ctx.lineTo(0, 2.4);
  ctx.lineTo(-5.4, 5.2);
  ctx.closePath();
  ctx.fillStyle = RUST;
  ctx.fill();
  ctx.strokeStyle = 'rgba(32, 43, 54, 0.55)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.fillStyle = PAPER;
  ctx.beginPath();
  ctx.arc(0, -1.6, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawAim(level, labelScale) {
  if (!state.aiming || !state.launch || !state.pointer) return;
  const s = level.start;
  const launch = state.launch;

  // Pull line back to the pointer.
  ctx.save();
  ctx.strokeStyle = 'rgba(32, 43, 54, 0.24)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.moveTo(s.x, s.y);
  ctx.lineTo(state.pointer.x, state.pointer.y);
  ctx.stroke();
  ctx.restore();

  ctx.strokeStyle = 'rgba(32, 43, 54, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(state.pointer.x, state.pointer.y, 4, 0, Math.PI * 2);
  ctx.stroke();

  // Dotted preview.
  const pts = state.preview ? state.preview.points : [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = 0.55 * Math.pow(1 - i / Math.max(1, n), 1.2);
    ctx.fillStyle = rgba(RUST, a);
    ctx.beginPath();
    ctx.arc(pts[i].x, pts[i].y, 1.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Launch arrow.
  const angle = Math.atan2(launch.vy, launch.vx);
  const len = 18 + launch.power * 76;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(angle);
  ctx.strokeStyle = RUST;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(26, 0);
  ctx.lineTo(len, 0);
  ctx.stroke();
  ctx.fillStyle = RUST;
  ctx.beginPath();
  ctx.moveTo(len + 7, 0);
  ctx.lineTo(len - 2, -5);
  ctx.lineTo(len - 2, 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Power arc.
  const arcR = 31;
  ctx.strokeStyle = 'rgba(181, 82, 43, 0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(s.x, s.y, arcR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = RUST;
  ctx.beginPath();
  ctx.arc(s.x, s.y, arcR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * launch.power);
  ctx.stroke();

  ctx.fillStyle = RUST;
  ctx.font = `${8.5 * labelScale}px ui-monospace, Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.fillText(`${Math.round(launch.power * 100)}%`, s.x, s.y + 59);
}

function drawBursts(labelScale) {
  for (const b of state.bursts) {
    const t = b.age / 36;
    const r = 6 + t * (b.big ? 38 : 22);
    ctx.strokeStyle = rgba(b.color, (1 - t) * 0.55);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = rgba(b.color, (1 - t) * 0.4);
    ctx.lineWidth = 1;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + t * 0.6;
      ctx.beginPath();
      ctx.moveTo(b.x + Math.cos(a) * (r * 0.55), b.y + Math.sin(a) * (r * 0.55));
      ctx.lineTo(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r);
      ctx.stroke();
    }
  }
}

function draw() {
  if (!state.level) return;
  const k = state.dpr * state.scale;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.clearRect(0, 0, W, H);

  const labelScale = clamp(1 / state.scale, 1, 2.4);

  drawField(state.level);
  drawPlanets(state.level, labelScale);
  drawStars(state.level);
  drawGate(state.level, labelScale);
  drawStart(state.level, labelScale);
  drawTrail();
  drawProbe();
  drawAim(state.level, labelScale);
  drawBursts(labelScale);
}

/* ------------------------------------------------------------------ *
 *  Controls
 * ------------------------------------------------------------------ */

primaryBtn.addEventListener('click', () => {
  if (state.overlayMode === 'won') newSystem();
  else retry();
});

secondaryBtn.addEventListener('click', () => {
  if (state.overlayMode === 'won') replaySystem();
  else newSystem();
});

newBtn.addEventListener('click', newSystem);
soundBtn.addEventListener('click', toggleSound);

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const key = event.key.toLowerCase();
  if (key === 'r') {
    event.preventDefault();
    retry();
  } else if (key === 'n') {
    event.preventDefault();
    newSystem();
  } else if (key === 'm') {
    event.preventDefault();
    toggleSound();
  }
});

/* ------------------------------------------------------------------ *
 *  Main loop
 * ------------------------------------------------------------------ */

let lastTime = performance.now();
let accumulator = 0;

function loop(now) {
  const dt = Math.min(100, now - lastTime);
  lastTime = now;
  accumulator += dt;

  let steps = 0;
  while (accumulator >= 16.667 && steps < 4) {
    update();
    accumulator -= 16.667;
    steps++;
  }

  draw();
  requestAnimationFrame(loop);
}

function boot() {
  loadSystem(readSystem());
  resizeCanvas();
  requestAnimationFrame((now) => {
    lastTime = now;
    requestAnimationFrame(loop);
  });
}

const resizeObserver = new ResizeObserver(resizeCanvas);
resizeObserver.observe(canvas);

boot();
