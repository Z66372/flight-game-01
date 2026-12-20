// Aurora Courier — flight model and game state. A forgiving arcade
// model with real consequences: bank turns you, pitch trades speed for
// height, slow flight stalls, and the landing is judged on touchdown
// speed, sink rate and runway alignment.

import { COURSES, RUNWAY, START, makeRings, terrainHeight } from './world.js';

const DEG = Math.PI / 180;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
// Shortest signed angle difference, radians.
export const angDiff = (a, b) => {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};
export const headingDeg = (h) => ((h / DEG) % 360 + 360) % 360;
export const compass = (h) => {
  const d = headingDeg(h);
  return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(d / 45) % 8];
};

export function createState(courseIdx = 0) {
  const course = COURSES[courseIdx];
  return {
    mode: 'title',            // title | play | pause | help | complete | crash
    prevMode: 'title',
    courseIdx, course,
    rings: makeRings(course),
    ringIdx: 0,
    plane: {
      x: START.x, z: START.z, y: START.y, heading: START.heading,
      pitch: 0, bank: 0, speed: START.speed, throttle: START.throttle,
      vy: 0, onGround: false,
    },
    view: 'chase',            // chase | cockpit
    mouseSteer: false,
    time: 0, score: 0, hull: 100,
    msg: '', msgT: 0, msgKind: '',
    warning: '', warnT: 0,
    trail: [], particles: [],
    breakdown: null, crashReason: '',
    landing: null, best: null,
    demoT: 0, shake: 0, flash: 0,
    ringsHit: 0, centreHits: 0, ringPoints: 0,
  };
}

export function resetRun(state, courseIdx = state.courseIdx) {
  const fresh = createState(courseIdx);
  fresh.view = state.view; fresh.mouseSteer = state.mouseSteer;
  fresh.best = state.best;
  Object.assign(state, fresh);
  state.mode = 'play';
  say(state, `${state.course.name} — through the gold ring!`, 'go');
  return state;
}

export function say(state, msg, kind = '') {
  state.msg = msg; state.msgKind = kind; state.msgT = 3.2;
}

// input: { pitch: -1..1 (climb +), roll: -1..1 (bank right +),
//          throttleDelta: per-second change }
export function stepFlight(state, input, dt) {
  const events = [];
  const p = state.plane, course = state.course;
  state.time += dt;
  if (state.msgT > 0) state.msgT -= dt;
  if (state.warnT > 0) state.warnT -= dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.2);
  if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 1.6);

  // --- controls -> attitude -------------------------------------------
  p.throttle = clamp(p.throttle + input.throttleDelta * dt, 0, 1);
  const targetPitch = input.pitch * 26 * DEG;
  const targetBank = input.roll * 58 * DEG;
  p.pitch += clamp(targetPitch - p.pitch, -1.5 * dt, 1.5 * dt);
  p.bank += clamp(targetBank - p.bank, -2.4 * dt, 2.4 * dt);
  if (Math.abs(input.roll) < 0.05) p.bank = lerp(p.bank, 0, dt * 1.1);

  // --- speed: thrust vs drag vs gravity along the flight path --------
  const thrust = p.throttle * 46;
  const drag = 0.0016 * p.speed * p.speed + 4;
  const gravity = Math.sin(p.pitch) * 34;
  p.speed = clamp(p.speed + (thrust - drag - gravity) * dt, 0, 215);

  const stalled = p.speed < 58 && !p.onGround;
  if (stalled) {
    p.pitch = lerp(p.pitch, -16 * DEG, dt * 1.6); // nose drops
    if (state.warnT <= 0) { state.warning = 'STALL — nose down, add power'; state.warnT = 1.4; events.push({ type: 'warn' }); }
  } else if (p.speed > 182) {
    if (state.warnT <= 0) { state.warning = 'OVERSPEED — ease the throttle'; state.warnT = 1.4; events.push({ type: 'warn' }); }
  } else if (p.y - terrainHeight(p.x, p.z) < 42 && p.vy < -6 && !p.onGround) {
    if (state.warnT <= 0) { state.warning = 'TERRAIN — pull up'; state.warnT = 1.4; events.push({ type: 'warn' }); }
  } else state.warning = '';

  // --- motion ----------------------------------------------------------
  const turnRate = Math.tan(p.bank) * 0.42 * clamp(p.speed / 110, 0.4, 1.25);
  p.heading += turnRate * dt;
  const v = p.speed * 0.514 * 2.05;               // knots -> m/s, world-scaled
  const gust = Math.sin(state.time * 0.9 + p.z * 0.002) * course.wind * 0.35;
  const windX = course.wind + gust;               // crosswind from the west
  const prev = { x: p.x, y: p.y, z: p.z };
  p.x += (Math.sin(p.heading) * Math.cos(p.pitch) * v + windX) * dt;
  p.z += Math.cos(p.heading) * Math.cos(p.pitch) * v * dt;
  p.vy = Math.sin(p.pitch) * v * 0.62 - (stalled ? 13 : 0);
  p.y += p.vy * dt;
  p.y = Math.min(p.y, 980);

  // Wingtip contrails + exhaust puffs.
  state.trail.push({ x: p.x, y: p.y, z: p.z, heading: p.heading, bank: p.bank, age: 0 });
  if (state.trail.length > 90) state.trail.shift();
  for (const t of state.trail) t.age += dt;
  for (const pt of state.particles) { pt.age += dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt; }
  state.particles = state.particles.filter((pt) => pt.age < pt.life);

  // --- rings ------------------------------------------------------------
  const ring = state.rings[state.ringIdx];
  if (ring && !p.onGround) {
    const dx = p.x - ring.x, dy = p.y - ring.y, dz = p.z - ring.z;
    const dist = Math.hypot(dx, dy, dz);
    // Signed distance to the ring plane along its facing.
    const nx = Math.sin(ring.heading), nz = Math.cos(ring.heading);
    const planePrev = (prev.x - ring.x) * nx + (prev.z - ring.z) * nz;
    const planeNow = dx * nx + dz * nz;
    const crossed = planePrev < 0 && planeNow >= 0;
    if (dist < ring.r * 0.98 || (crossed && Math.hypot(dx, dy, dz) < ring.r)) {
      const accuracy = clamp(1 - dist / ring.r, 0, 1);
      const points = Math.round(600 + accuracy * 900 + (accuracy > 0.8 ? 500 : 0));
      ring.passed = true; ring.accuracy = accuracy;
      state.ringIdx++; state.ringsHit++; state.ringPoints += points;
      if (accuracy > 0.8) state.centreHits++;
      state.score += points; state.flash = 0.55;
      burst(state, ring.x, ring.y, ring.z, accuracy > 0.8 ? '#ffe9a3' : '#7df0ff', 42);
      const left = state.rings.length - state.ringIdx;
      say(state, accuracy > 0.8 ? `CENTRE HIT +${points}` :
        left > 0 ? `Ring ${state.ringsHit}/${state.rings.length}  +${points}` :
          `Final ring +${points} — land at Aurora Field 36`, 'ring');
      events.push({ type: 'ring', accuracy, points });
    } else if (crossed && dist < ring.r * 2.6) {
      say(state, 'Missed the gate — loop back through the gold ring', 'miss');
      events.push({ type: 'miss' });
    }
  }

  // --- ground contact: landing or crash --------------------------------
  const ground = terrainHeight(p.x, p.z);
  if (p.y <= ground + 2.2) {
    const onRunway = Math.abs(p.x - RUNWAY.x) < RUNWAY.width / 2 + 6
      && p.z > RUNWAY.z0 - 40 && p.z < RUNWAY.z1;
    const aligned = Math.abs(angDiff(p.heading, RUNWAY.heading)) < 24 * DEG;
    const gentle = p.vy > -9, slowEnough = p.speed < 128;
    if (state.ringIdx >= state.rings.length && onRunway && aligned && gentle && slowEnough) {
      finishLanding(state, events);
    } else if (onRunway && aligned && gentle && p.speed < 150 && state.ringIdx < state.rings.length) {
      // Touch-and-go before the rings are done: bounce back into the air.
      p.y = ground + 3; p.pitch = Math.max(p.pitch, 7 * DEG); p.speed = Math.max(p.speed, 96);
      say(state, 'Touch-and-go! Finish the rings first', 'miss');
      events.push({ type: 'thud' });
    } else if (onRunway && aligned && p.vy > -16 && p.speed < 165) {
      state.hull -= 34; state.shake = 1;
      p.y = ground + 4; p.pitch = 9 * DEG; p.speed = Math.max(p.speed * 0.92, 104);
      say(state, p.speed >= 128 ? 'Too fast — ballooned off the runway!' : 'Hard bounce! Hull damaged', 'miss');
      events.push({ type: 'thud', hard: true });
      if (state.hull <= 0) crash(state, events, 'The airframe gave up after one bounce too many.');
    } else {
      const why = ground <= 4 ? 'You ditched in the sea. The mail is soggy, the pilot is fine.'
        : onRunway && !aligned ? 'You touched down across the runway and slewed into the grass.'
        : 'You flew into the island. The lighthouse keeper saw everything.';
      crash(state, events, why);
    }
  }
  return events;
}

function burst(state, x, y, z, color, n) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, sp = 14 + (i % 7) * 4;
    state.particles.push({
      x, y, z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz: (i % 5 - 2) * 4,
      age: 0, life: 0.9 + (i % 5) * 0.14, color, size: 2.4 + (i % 4),
    });
  }
}

function finishLanding(state, events) {
  const p = state.plane;
  p.onGround = true; p.y = RUNWAY.y + 2.2; p.pitch = 0; p.bank = 0;
  const sinkScore = Math.round(clamp(1 - Math.abs(p.vy) / 9, 0, 1) * 800);
  const speedScore = Math.round(clamp(1 - Math.abs(p.speed - 82) / 46, 0, 1) * 500);
  const centreScore = Math.round(clamp(1 - Math.abs(p.x - RUNWAY.x) / (RUNWAY.width / 2), 0, 1) * 400);
  const landingPoints = sinkScore + speedScore + centreScore;
  const timeBonus = Math.max(0, Math.round((state.course.par - state.time) * 18));
  const hullBonus = Math.round(state.hull * 6);
  state.score += landingPoints + timeBonus + hullBonus;
  state.landing = { sink: p.vy, speed: p.speed, offset: p.x - RUNWAY.x };
  state.breakdown = {
    rings: state.ringPoints, ringCount: state.ringsHit, centreHits: state.centreHits,
    landing: landingPoints, sinkScore, speedScore, centreScore,
    timeBonus, hullBonus, total: state.score, time: state.time,
  };
  state.mode = 'complete';
  burst(state, p.x, p.y + 12, p.z + 30, '#ffe9a3', 60);
  events.push({ type: 'complete' });
}

function crash(state, events, reason) {
  state.mode = 'crash'; state.crashReason = reason; state.shake = 1.4;
  state.plane.speed = 0;
  burst(state, state.plane.x, state.plane.y + 6, state.plane.z, '#ffb37d', 50);
  events.push({ type: 'crash' });
}

// Where the pilot should look next: the gold ring, else the runway.
export function nextTarget(state) {
  const ring = state.rings[state.ringIdx];
  if (ring) return { x: ring.x, y: ring.y, z: ring.z, label: `RING ${state.ringIdx + 1}` };
  return { x: RUNWAY.x, y: RUNWAY.y + 26, z: RUNWAY.z0 + 190, label: 'RUNWAY 36' };
}

export function formatTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
