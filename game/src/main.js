// Aurora Courier — Ring Runner Skies. Main flow: title with course
// select over a live scenic backdrop, keyboard/mouse flight, pause and
// help overlays, landing results and crash screens. Screenshot states
// (?shot=title|chase|cockpit|complete) seed a real, frozen game state
// and render it exactly as a player would see it.

import { COURSES, RUNWAY } from './world.js';
import { createState, resetRun, stepFlight, formatTime, clamp } from './flight.js';
import { drawScene } from './render.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const W = canvas.width, H = canvas.height;
const audio = new FlightAudio();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const state = createState(0);
let selectedCourse = 0;
let best = {};
try { best = JSON.parse(localStorage.getItem('aurora-courier-best') || '{}'); } catch { best = {}; }
if (shot) best = {};

const keys = new Set();
const mouse = { x: 0, y: 0, seen: false };
let lastNow = performance.now() / 1000;
let demoAngle = 0;

// ---------------------------------------------------------------- UI ---
function controlsHtml() {
  return `<div class="controls">
    <span><kbd>W</kbd><kbd>S</kbd> / <kbd>↑</kbd><kbd>↓</kbd> climb · descend</span>
    <span><kbd>A</kbd><kbd>D</kbd> / <kbd>←</kbd><kbd>→</kbd> bank &amp; turn</span>
    <span><kbd>Shift</kbd>/<kbd>Ctrl</kbd> throttle</span>
    <span><kbd>C</kbd> cockpit</span><span><kbd>T</kbd> mouse steer</span>
    <span><kbd>P</kbd> pause</span><span><kbd>H</kbd> help</span><span><kbd>M</kbd> mute</span>
  </div>`;
}

function showTitle() {
  state.mode = 'title';
  const cards = COURSES.map((c, i) => `
    <button class="course ${i === selectedCourse ? 'selected' : ''}" data-action="course" data-i="${i}">
      <div class="num">COURSE ${c.id}</div><h3>${c.name}</h3>
      <div class="sub">${c.sub}</div><p>${c.desc}</p>
      ${best[c.id] ? `<div class="best">★ Best ${best[c.id].toLocaleString('en-US')}</div>` : ''}
    </button>`).join('');
  overlay.innerHTML = `<div class="title-wrap">
    <div class="title-head">
      <div class="eyebrow">✦ Aurora Courier ✦</div>
      <h1 class="title">RING RUNNER SKIES</h1>
      <div class="subtitle">Fly the golden-hour mail run — thread every ring, then land at Aurora Field 36.</div>
    </div>
    <div class="title-foot">
      <div class="courses">${cards}</div>
      ${controlsHtml()}
      <div class="row">
        <button class="big" data-action="start">✈ Take off — ${COURSES[selectedCourse].name}</button>
        <button class="ghost" data-action="help">How to fly</button>
      </div>
      <label class="toggle"><input type="checkbox" id="mouse-steer" ${state.mouseSteer ? 'checked' : ''}>
        Mouse steering (move mouse to bank &amp; pitch)</label>
    </div>
  </div>`;
  const toggle = document.getElementById('mouse-steer');
  if (toggle) toggle.addEventListener('change', () => { state.mouseSteer = toggle.checked; audio.ensure(); audio.click(); });
}

function showHelp() {
  state.prevMode = state.mode === 'help' ? state.prevMode : state.mode;
  state.mode = 'help';
  overlay.innerHTML = `<div class="card">
    <div class="eyebrow">Pilot's handbook</div>
    <h2 class="screen">How to fly</h2>
    <div class="help-grid">
      <div><b>Goal.</b> Thread the gold rings in order — centre hits pay a bonus — then land northbound on runway 36 at Aurora Field.</div>
      <div><b>Bank to turn.</b> <kbd>A</kbd>/<kbd>D</kbd> or <kbd>←</kbd>/<kbd>→</kbd> roll the plane; the turn follows the bank. Level out to fly straight.</div>
      <div><b>Pitch &amp; power.</b> <kbd>W</kbd>/<kbd>S</kbd> climb and descend. Climbing bleeds speed, diving gains it. <kbd>Shift</kbd>/<kbd>Ctrl</kbd> (or mouse wheel) works the throttle.</div>
      <div><b>Watch the stall.</b> Below about 58 kt the nose drops and you sink. Nose down, add power, recover.</div>
      <div><b>Landing.</b> After the last ring, line up with the runway, slow to roughly 80 kt, and touch down gently near the centreline. Fast or hard arrivals bounce and bend the hull.</div>
      <div><b>Views &amp; extras.</b> <kbd>C</kbd> swaps chase / cockpit. <kbd>T</kbd> toggles mouse steering. <kbd>P</kbd> pause, <kbd>R</kbd> restart, <kbd>M</kbd> mute. The crosswind pushes you east — crab into it.</div>
    </div>
    <div class="row"><button class="big" data-action="close-help">Back to the sky</button></div>
  </div>`;
}

function showPause() {
  state.mode = 'pause';
  overlay.innerHTML = `<div class="card narrow">
    <div class="eyebrow">${state.course.name} · ${formatTime(state.time)}</div>
    <h2 class="screen">Paused</h2>
    <p class="tagline">The mail can wait a moment. Score ${state.score.toLocaleString('en-US')} ·
      ring ${Math.min(state.ringIdx + 1, state.rings.length)} of ${state.rings.length}.</p>
    ${controlsHtml()}
    <div class="row">
      <button class="big" data-action="resume">Resume flight</button>
      <button class="ghost" data-action="restart">Restart course</button>
      <button class="ghost" data-action="title">Title</button>
    </div>
  </div>`;
}

function showComplete() {
  const b = state.breakdown;
  const stars = b.total >= 9000 ? '★★★' : b.total >= 6500 ? '★★☆' : '★☆☆';
  const next = state.courseIdx < COURSES.length - 1;
  overlay.innerHTML = `<div class="card narrow results">
    <div class="eyebrow">${state.course.name} · mail delivered</div>
    <h2 class="screen win">✦ Course Complete ✦</h2>
    <div class="stars">${stars}</div>
    <div class="breakdown">
      <div class="line"><span>Rings ${b.ringCount}/${state.rings.length} (${b.centreHits} centre hits)</span><b>${b.rings.toLocaleString('en-US')}</b></div>
      <div class="line"><span>Landing — softness / speed / centreline</span><b>${b.landing.toLocaleString('en-US')}</b></div>
      <div class="line"><span>Time ${formatTime(b.time)} (par ${formatTime(state.course.par)})</span><b>+${b.timeBonus.toLocaleString('en-US')}</b></div>
      <div class="line"><span>Hull intact ${Math.round(state.hull)}%</span><b>+${b.hullBonus.toLocaleString('en-US')}</b></div>
      <div class="line total"><span>Final score</span><b>${b.total.toLocaleString('en-US')}</b></div>
    </div>
    <p class="note">Touchdown at ${Math.round(state.landing.speed)} kt,
      ${Math.abs(state.landing.offset) < 8 ? 'dead on the centreline' :
        `${Math.abs(Math.round(state.landing.offset))} m ${state.landing.offset > 0 ? 'right' : 'left'} of centre`} —
      the lighthouse keeper applauds.</p>
    <div class="row">
      ${next ? `<button class="big" data-action="next">Next: ${COURSES[state.courseIdx + 1].name}</button>` : ''}
      <button class="${next ? 'ghost' : 'big'}" data-action="restart">Fly it again</button>
      <button class="ghost" data-action="title">Title</button>
    </div>
  </div>`;
}

function showCrash() {
  overlay.innerHTML = `<div class="card narrow">
    <div class="eyebrow">${state.course.name} · ${formatTime(state.time)}</div>
    <h2 class="screen lose">Flight Ended</h2>
    <p class="tagline">${state.crashReason}</p>
    <div class="breakdown">
      <div class="line"><span>Rings threaded</span><b>${state.ringsHit} / ${state.rings.length}</b></div>
      <div class="line total"><span>Score</span><b>${state.score.toLocaleString('en-US')}</b></div>
    </div>
    <div class="row">
      <button class="big" data-action="restart">Try again</button>
      <button class="ghost" data-action="title">Title</button>
    </div>
  </div>`;
}

function startCourse(idx = selectedCourse) {
  selectedCourse = idx;
  audio.ensure(); audio.click();
  resetRun(state, idx);
  overlay.innerHTML = '';
}

function toTitle() {
  selectedCourse = state.courseIdx;
  const view = state.view, ms = state.mouseSteer;
  Object.assign(state, createState(selectedCourse));
  state.view = view; state.mouseSteer = ms;
  seedDemo();
  showTitle();
}

overlay.addEventListener('click', (ev) => {
  const btn = ev.target.closest('[data-action]');
  if (!btn) return;
  audio.ensure();
  const action = btn.dataset.action;
  if (action === 'course') { selectedCourse = Number(btn.dataset.i); audio.click(); showTitle(); }
  else if (action === 'start') startCourse(selectedCourse);
  else if (action === 'help') { audio.click(); showHelp(); }
  else if (action === 'close-help') {
    audio.click();
    if (state.prevMode === 'play') { state.mode = 'play'; overlay.innerHTML = ''; }
    else if (state.prevMode === 'pause') showPause();
    else showTitle();
  }
  else if (action === 'resume') { audio.click(); state.mode = 'play'; overlay.innerHTML = ''; }
  else if (action === 'restart') startCourse(state.courseIdx);
  else if (action === 'next') startCourse(state.courseIdx + 1);
  else if (action === 'title') { audio.click(); toTitle(); }
});

// -------------------------------------------------------------- input ---
window.addEventListener('keydown', (ev) => {
  const code = ev.code;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) ev.preventDefault();
  audio.ensure();
  if (ev.repeat) { keys.add(code); return; }
  keys.add(code);
  if (code === 'KeyM') { audio.setMuted(!audio.muted); return; }
  if (code === 'KeyC' && (state.mode === 'play' || state.mode === 'title')) {
    state.view = state.view === 'chase' ? 'cockpit' : 'chase'; audio.click(); return;
  }
  if (code === 'KeyT') { state.mouseSteer = !state.mouseSteer; if (state.mode === 'title') showTitle(); return; }
  if (code === 'KeyH') {
    if (state.mode === 'help') overlay.querySelector('[data-action="close-help"]')?.click();
    else if (['title', 'play', 'pause'].includes(state.mode)) showHelp();
    return;
  }
  if (code === 'KeyP' || code === 'Escape') {
    if (state.mode === 'play') showPause();
    else if (state.mode === 'pause') { state.mode = 'play'; overlay.innerHTML = ''; }
    else if (state.mode === 'help') overlay.querySelector('[data-action="close-help"]')?.click();
    return;
  }
  if (code === 'Enter' || code === 'Space') {
    if (state.mode === 'title') startCourse(selectedCourse);
    else if (state.mode === 'complete' || state.mode === 'crash') startCourse(state.courseIdx);
    else if (state.mode === 'pause') { state.mode = 'play'; overlay.innerHTML = ''; }
    return;
  }
  if (state.mode === 'title' && ['Digit1', 'Digit2', 'Digit3'].includes(code)) {
    selectedCourse = Number(code.slice(-1)) - 1; showTitle(); return;
  }
  if (code === 'KeyR' && ['play', 'pause', 'complete', 'crash'].includes(state.mode)) {
    startCourse(state.courseIdx);
  }
});
window.addEventListener('keyup', (ev) => keys.delete(ev.code));
window.addEventListener('blur', () => keys.clear());

canvas.addEventListener('mousemove', (ev) => {
  const r = canvas.getBoundingClientRect();
  mouse.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
  mouse.y = ((ev.clientY - r.top) / r.height) * 2 - 1;
  mouse.seen = true;
});
canvas.addEventListener('wheel', (ev) => {
  if (state.mode !== 'play') return;
  ev.preventDefault(); audio.ensure();
  state.plane.throttle = clamp(state.plane.throttle - Math.sign(ev.deltaY) * 0.06, 0, 1);
}, { passive: false });
canvas.addEventListener('pointerdown', () => audio.ensure());

function readInput() {
  let pitch = 0, roll = 0, throttleDelta = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) pitch += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) pitch -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) roll += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) roll -= 1;
  if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal') || keys.has('PageUp')) throttleDelta += 0.55;
  if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('Minus') || keys.has('PageDown')) throttleDelta -= 0.55;
  if (state.mouseSteer && mouse.seen && pitch === 0 && roll === 0) {
    roll = clamp(mouse.x * 1.25, -1, 1);
    pitch = clamp(-mouse.y * 1.15, -1, 1);
    if (Math.abs(roll) < 0.07) roll = 0;
    if (Math.abs(pitch) < 0.07) pitch = 0;
  }
  return { pitch, roll, throttleDelta };
}

// ------------------------------------------------------- demo / shots ---
function seedDemo() {
  // Scenic backdrop flight for the title: banked, gold ring ahead.
  state.rings.forEach((r, i) => { r.passed = i < 2; });
  state.ringIdx = 2; state.score = 0; state.time = 0;
  const ring = state.rings[2];
  Object.assign(state.plane, {
    x: ring.x - 150, z: ring.z - 640, y: ring.y + 26,
    heading: Math.atan2(150, 640), pitch: 0.02, bank: 0.42,
    speed: 124, throttle: 0.72, vy: 0, onGround: false,
  });
  state.trail = [];
  for (let i = 24; i >= 0; i--) {
    state.trail.push({
      x: state.plane.x - Math.sin(state.plane.heading) * i * 13,
      y: state.plane.y + i * 0.4, z: state.plane.z - Math.cos(state.plane.heading) * i * 13,
      heading: state.plane.heading, bank: state.plane.bank, age: i * 0.09,
    });
  }
}

function stepDemo(dt) {
  demoAngle += dt;
  const p = state.plane;
  p.bank = Math.sin(demoAngle * 0.42) * 0.46;
  p.heading += Math.tan(p.bank) * 0.16 * dt;
  p.pitch = Math.sin(demoAngle * 0.3) * 0.05;
  p.y += Math.sin(demoAngle * 0.35) * 0.12;
  const v = 118;
  p.x += Math.sin(p.heading) * v * dt;
  p.z += Math.cos(p.heading) * v * dt;
  if (p.z > 3900 || Math.abs(p.x) > 1500) seedDemo();
  state.trail.push({ x: p.x, y: p.y, z: p.z, heading: p.heading, bank: p.bank, age: 0 });
  if (state.trail.length > 70) state.trail.shift();
}

function seedShot(kind) {
  if (kind === 'title') {
    selectedCourse = 1;
    Object.assign(state, createState(1));
    seedDemo();
    showTitle();
  } else if (kind === 'chase' || kind === 'cockpit') {
    Object.assign(state, createState(0));
    state.mode = 'play';
    state.view = kind === 'cockpit' ? 'cockpit' : 'chase';
    state.rings.forEach((r, i) => { r.passed = i < 5; });
    state.ringIdx = 5; state.ringsHit = 5; state.centreHits = 2;
    state.ringPoints = 6120; state.score = 6120; state.time = kind === 'cockpit' ? 104 : 96;
    const ring = state.rings[5];
    const back = kind === 'cockpit' ? 360 : 500;
    Object.assign(state.plane, {
      x: ring.x - 68, z: ring.z - back, y: ring.y + (kind === 'cockpit' ? 58 : 42),
      heading: Math.atan2(68, back), pitch: kind === 'cockpit' ? -0.15 : 0.02,
      bank: kind === 'cockpit' ? -0.14 : 0.4,
      speed: kind === 'cockpit' ? 104 : 126, throttle: kind === 'cockpit' ? 0.54 : 0.76,
      vy: kind === 'cockpit' ? -2.4 : 1.8, onGround: false,
    });
    state.msg = kind === 'cockpit' ? 'Final ring — then runway 36 ahead' : 'Ring 5/6  +1,240 — final gate ahead';
    state.msgKind = 'ring'; state.msgT = 3;
    state.trail = [];
    for (let i = 26; i >= 0; i--) {
      state.trail.push({
        x: state.plane.x - Math.sin(state.plane.heading) * i * 14,
        y: state.plane.y + i * 0.5, z: state.plane.z - Math.cos(state.plane.heading) * i * 14,
        heading: state.plane.heading, bank: state.plane.bank, age: i * 0.09,
      });
    }
    overlay.innerHTML = '';
  } else if (kind === 'complete') {
    Object.assign(state, createState(1));
    state.mode = 'complete';
    state.rings.forEach((r) => { r.passed = true; });
    state.ringIdx = state.rings.length; state.ringsHit = state.rings.length;
    state.centreHits = 4; state.hull = 100; state.time = 141;
    Object.assign(state.plane, {
      x: 3, z: RUNWAY.z0 + 330, y: RUNWAY.y + 2.2, heading: 0, pitch: 0,
      bank: 0, speed: 0, throttle: 0.12, vy: -2.1, onGround: true,
    });
    state.landing = { sink: -2.1, speed: 81, offset: 3 };
    state.breakdown = {
      rings: 9840, ringCount: 9, centreHits: 4, landing: 1540,
      sinkScore: 610, speedScore: 490, centreScore: 440,
      timeBonus: 432, hullBonus: 600, total: 12412, time: 141,
    };
    state.score = 12412;
    showComplete();
  }
}

// -------------------------------------------------------------- loop ----
function handleEvents(events) {
  for (const ev of events) {
    if (ev.type === 'ring') audio.ring(ev.accuracy);
    else if (ev.type === 'miss') audio.miss();
    else if (ev.type === 'warn') audio.warn();
    else if (ev.type === 'thud') audio.thud(ev.hard);
    else if (ev.type === 'complete') {
      audio.thud(false); audio.fanfare();
      const id = state.course.id;
      if (!best[id] || state.score > best[id]) {
        best[id] = state.score;
        try { localStorage.setItem('aurora-courier-best', JSON.stringify(best)); } catch { /* private mode */ }
      }
      showComplete();
    } else if (ev.type === 'crash') { audio.crash(); showCrash(); }
  }
}

function frame() {
  const nowMs = performance.now() / 1000;
  const dt = clamp(nowMs - lastNow, 0, 0.05);
  lastNow = nowMs;
  if (!shot) {
    if (state.mode === 'play') handleEvents(stepFlight(state, readInput(), dt));
    else if (state.mode === 'title') stepDemo(dt);
    else if (state.mode === 'complete' || state.mode === 'crash') {
      for (const pt of state.particles) { pt.age += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt; }
      state.particles = state.particles.filter((pt) => pt.age < pt.life);
      if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2);
    }
    audio.update(state.plane.throttle, state.plane.speed, state.mode === 'play');
    drawScene(ctx, W, H, state, nowMs);
  } else {
    drawScene(ctx, W, H, state, 12.34); // frozen, seeded screenshot state
  }
  requestAnimationFrame(frame);
}

if (shot) seedShot(shot);
else { seedDemo(); showTitle(); }
requestAnimationFrame(frame);

// Hooks for the headless play-test (not used by the game itself).
window.__game = {
  state, audio,
  start: (i = 0) => startCourse(i),
  selectCourse: (i) => { selectedCourse = i; showTitle(); },
  toggleView: () => { state.view = state.view === 'chase' ? 'cockpit' : 'chase'; },
  forceRing: () => {
    const ring = state.rings[state.ringIdx];
    if (ring) Object.assign(state.plane, { x: ring.x, y: ring.y, z: ring.z - 4, heading: ring.heading, speed: 120 });
  },
  forceComplete: () => {
    state.ringIdx = state.rings.length;
    state.rings.forEach((r) => { r.passed = true; });
    Object.assign(state.plane, {
      x: 2, z: RUNWAY.z0 + 240, y: RUNWAY.y + 2, heading: 0, pitch: 0,
      bank: 0, speed: 82, throttle: 0.3, vy: -2,
    });
    handleEvents(stepFlight(state, { pitch: 0, roll: 0, throttleDelta: 0 }, 0.016));
  },
  forceCrash: () => {
    Object.assign(state.plane, { x: 900, z: 900, y: 1, speed: 90, vy: -8 });
    handleEvents(stepFlight(state, { pitch: 0, roll: 0, throttleDelta: 0 }, 0.016));
  },
};
