// Aurora Courier — renderer. A hand-rolled pseudo-3D projection draws
// the golden-hour archipelago (sea, island domes, peaks, trees,
// lighthouses, villages, runway), the glowing courier rings, clouds,
// contrails and the player's plane, then the flight HUD. Everything is
// canvas vector art: no images, no libraries, no network.

import { CLOUDS, ISLANDS, RUNWAY, SPARKLES, islandScatter, rng, terrainHeight } from './world.js';
import { clamp, compass, formatTime, headingDeg, nextTarget } from './flight.js';
import { drawCockpit } from './cockpit.js';

const TAU = Math.PI * 2;

function makeCamera(state, W, H) {
  const p = state.plane, cockpit = state.view === 'cockpit';
  const back = cockpit ? 0 : 48, up = cockpit ? 2.5 : 16;
  const cam = {
    x: p.x - Math.sin(p.heading) * back,
    z: p.z - Math.cos(p.heading) * back,
    y: p.y + up,
    heading: p.heading,
    pitch: cockpit ? p.pitch * 0.92 : p.pitch * 0.5 - 0.115,
    roll: p.bank * (cockpit ? 0.88 : 0.52),
    f: H * 1.06, cx: W / 2, cy: H * (cockpit ? 0.46 : 0.5),
  };
  cam.sinH = Math.sin(cam.heading); cam.cosH = Math.cos(cam.heading);
  cam.sinP = Math.sin(cam.pitch); cam.cosP = Math.cos(cam.pitch);
  cam.toCam = (x, y, z) => {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const right = dx * cam.cosH - dz * cam.sinH;
    const fwd = dx * cam.sinH + dz * cam.cosH;
    return { r: right, u: dy * cam.cosP - fwd * cam.sinP, d: fwd * cam.cosP + dy * cam.sinP };
  };
  cam.fromCam = ({ r, u, d }) => {
    let sx = cam.f * r / d, sy = -cam.f * u / d;
    const cr = Math.cos(-cam.roll), sr = Math.sin(-cam.roll);
    return { x: cam.cx + sx * cr - sy * sr, y: cam.cy + sx * sr + sy * cr, depth: d, scale: cam.f / d };
  };
  cam.project = (x, y, z) => {
    const c = cam.toCam(x, y, z);
    if (c.d < 5) return null;
    return cam.fromCam(c);
  };
  cam.horizonY = cam.cy + cam.f * Math.tan(cam.pitch);
  return cam;
}

function poly(ctx, pts, fill, stroke, width = 1) {
  if (pts.some((q) => !q)) return false;
  ctx.beginPath();
  pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  return true;
}

// Polygon from world points, clipped against the near plane so big
// ground shapes still draw when the camera is inside / above them.
function polyCam(ctx, cam, pts3, fill, stroke, width = 1) {
  let pts = pts3.map(([x, y, z]) => cam.toCam(x, y, z));
  const clipped = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    if (a.d >= 6) clipped.push(a);
    if ((a.d >= 6) !== (b.d >= 6)) {
      const t = (6 - a.d) / (b.d - a.d);
      clipped.push({ r: a.r + (b.r - a.r) * t, u: a.u + (b.u - a.u) * t, d: 6 });
    }
  }
  if (clipped.length < 3) return false;
  return poly(ctx, clipped.map((c) => cam.fromCam(c)), fill, stroke, width);
}

function discPoints(isl, scale, y, ox = 0, oz = 0) {
  const pts = [];
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * TAU;
    const wobble = 1 + Math.sin(a * 3 + isl.seed) * 0.07 + Math.cos(a * 5 + isl.seed * 2) * 0.045;
    pts.push([isl.x + ox + Math.cos(a) * isl.rx * scale * wobble, y,
      isl.z + oz + Math.sin(a) * isl.rz * scale * wobble]);
  }
  return pts;
}

function drawSkySea(ctx, W, H, cam, state, now) {
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(1, cam.horizonY));
  sky.addColorStop(0, '#2b4a7d'); sky.addColorStop(0.42, '#7d7fb8');
  sky.addColorStop(0.72, '#e8907c'); sky.addColorStop(1, '#ffd9a0');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

  // Sun low in the north-west, with a warm halo.
  const rel = (( -0.96 - cam.heading) % TAU + TAU * 1.5) % TAU - Math.PI;
  if (Math.abs(rel) < 1.25) {
    const sx = cam.cx + Math.tan(rel) * cam.f, sy = cam.horizonY - H * 0.16;
    const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, H * 0.55);
    glow.addColorStop(0, 'rgba(255,240,200,0.95)');
    glow.addColorStop(0.12, 'rgba(255,205,140,0.55)');
    glow.addColorStop(1, 'rgba(255,180,120,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.arc(sx, sy, H * 0.045, 0, TAU); ctx.fill();
  }

  // Sea below the (rolled) horizon.
  ctx.save();
  ctx.translate(cam.cx, cam.horizonY); ctx.rotate(-cam.roll);
  const sea = ctx.createLinearGradient(0, 0, 0, H);
  sea.addColorStop(0, '#e8a37c'); sea.addColorStop(0.08, '#4f8fae');
  sea.addColorStop(0.35, '#1f6f96'); sea.addColorStop(1, '#0d4a70');
  ctx.fillStyle = sea; ctx.fillRect(-W, 0, W * 2, H * 1.6);
  ctx.fillStyle = 'rgba(255,220,170,0.5)'; ctx.fillRect(-W, -1.5, W * 2, 3);
  ctx.restore();

  // Sun glitter + wave sparkles on the water.
  const p = state.plane;
  ctx.fillStyle = 'rgba(255,230,190,0.75)';
  for (const s of SPARKLES) {
    const dx = s.x - p.x, dz = s.z - p.z;
    if (dx * dx + dz * dz > 3400 * 3400) continue;
    const q = cam.project(s.x, 0.6, s.z);
    if (!q || q.y < cam.horizonY - 4) continue;
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(now * 1.7 + s.p));
    ctx.globalAlpha = tw * clamp(900 / q.depth, 0.15, 0.9);
    ctx.fillRect(q.x - s.s * q.scale * 0.5, q.y, Math.max(1.5, s.s * q.scale), Math.max(1, q.scale * 0.8));
  }
  ctx.globalAlpha = 1;
}

function drawIsland(ctx, cam, isl, now) {
  const centre = cam.project(isl.x, isl.peak * 0.4, isl.z);
  if (!centre) return;
  const dist = centre.depth;
  // Sandy shore, then grass dome in two tones.
  polyCam(ctx, cam, discPoints(isl, 1.04, 1.5), '#e8cf9e');
  polyCam(ctx, cam, discPoints(isl, 0.96, 5), isl.home ? '#5f9e57' : '#4d8f52');
  polyCam(ctx, cam, discPoints(isl, 0.72, isl.peak * 0.34), '#5da35c');
  polyCam(ctx, cam, discPoints(isl, 0.46, isl.peak * 0.62), '#6fae63');
  // Meadow / forest patches so the domes are not flat colour.
  polyCam(ctx, cam, discPoints(isl, 0.4, isl.peak * 0.4 + 4, isl.rx * 0.34, isl.rz * 0.2), 'rgba(38,104,58,0.55)');
  polyCam(ctx, cam, discPoints(isl, 0.34, isl.peak * 0.36 + 4, -isl.rx * 0.38, -isl.rz * 0.24), 'rgba(126,186,92,0.5)');
  polyCam(ctx, cam, discPoints(isl, 0.26, isl.peak * 0.5 + 4, isl.rx * 0.1, -isl.rz * 0.42), 'rgba(38,104,58,0.45)');

  if (!isl.home && isl.peak > 70) {
    // Rocky peak: two shaded faces and a snow cap on the tall ones.
    const r = rng(isl.seed * 31);
    const px = isl.x + (r() - 0.5) * isl.rx * 0.3, pz = isl.z + (r() - 0.5) * isl.rz * 0.3;
    const apex = cam.project(px, isl.peak + 14, pz);
    const baseL = cam.project(px - isl.rx * 0.44, isl.peak * 0.3, pz);
    const baseR = cam.project(px + isl.rx * 0.44, isl.peak * 0.3, pz);
    const baseM = cam.project(px, isl.peak * 0.22, pz + isl.rz * 0.3);
    polyCam(ctx, cam, [[px - isl.rx * 0.44, isl.peak * 0.3, pz], [px, isl.peak + 14, pz],
      [px, isl.peak * 0.22, pz + isl.rz * 0.3]], '#7a6a72');
    polyCam(ctx, cam, [[px, isl.peak + 14, pz], [px + isl.rx * 0.44, isl.peak * 0.3, pz],
      [px, isl.peak * 0.22, pz + isl.rz * 0.3]], '#5d525e');
    if (isl.peak > 135 && apex && baseL && baseR) {
      const capL = { x: apex.x + (baseL.x - apex.x) * 0.3, y: apex.y + (baseL.y - apex.y) * 0.3 };
      const capR = { x: apex.x + (baseR.x - apex.x) * 0.3, y: apex.y + (baseR.y - apex.y) * 0.3 };
      const capM = { x: apex.x, y: apex.y + (baseM.y - apex.y) * 0.34 };
      poly(ctx, [capL, apex, capM], '#fdf6ec');
      poly(ctx, [apex, capR, capM], '#e9dccf');
    }
  }

  if (dist > 3400) return;
  const { trees, houses } = islandScatter(isl);
  // Village / airfield houses: warm walls, terracotta roofs.
  for (const h of houses) {
    const gy = terrainHeight(h.x, h.z);
    const q = cam.project(h.x, gy, h.z);
    if (!q) continue;
    const w = h.s * q.scale, hh = h.s * 0.72 * q.scale;
    if (w < 2) continue;
    ctx.fillStyle = h.tone > 0.5 ? '#f3e2c2' : '#e8d3ae';
    ctx.fillRect(q.x - w / 2, q.y - hh, w, hh);
    ctx.fillStyle = '#b5563c';
    ctx.beginPath();
    ctx.moveTo(q.x - w * 0.62, q.y - hh); ctx.lineTo(q.x, q.y - hh * 1.55);
    ctx.lineTo(q.x + w * 0.62, q.y - hh); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,214,130,0.95)';
    ctx.fillRect(q.x - w * 0.14, q.y - hh * 0.62, w * 0.28, hh * 0.34);
  }
  // Pine trees as layered triangles.
  for (const t of trees) {
    const gy = terrainHeight(t.x, t.z);
    const q = cam.project(t.x, gy, t.z);
    if (!q) continue;
    const h = t.s * q.scale, w = h * 0.42;
    if (h < 2.5) continue;
    ctx.fillStyle = t.tone > 0.5 ? '#1f5c38' : '#2a7046';
    ctx.beginPath();
    ctx.moveTo(q.x, q.y - h); ctx.lineTo(q.x - w / 2, q.y - h * 0.32); ctx.lineTo(q.x + w / 2, q.y - h * 0.32);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(q.x, q.y - h * 0.78); ctx.lineTo(q.x - w * 0.62, q.y); ctx.lineTo(q.x + w * 0.62, q.y);
    ctx.closePath(); ctx.fill();
  }
  if (isl.lighthouse) {
    const lx = isl.x + isl.rx * 0.55, lz = isl.z + isl.rz * 0.3;
    const gy = terrainHeight(lx, lz);
    const base = cam.project(lx, gy, lz), top = cam.project(lx, gy + 52, lz);
    if (base && top) {
      const w = Math.max(3, 9 * base.scale);
      for (let i = 0; i < 4; i++) {
        const y0 = base.y + (top.y - base.y) * (i / 4), y1 = base.y + (top.y - base.y) * ((i + 1) / 4);
        ctx.fillStyle = i % 2 ? '#f6efe2' : '#c8433c';
        ctx.fillRect(base.x - w / 2 + i * w * 0.06, y1, w - i * w * 0.12, y0 - y1);
      }
      ctx.fillStyle = '#26303f'; ctx.fillRect(top.x - w * 0.42, top.y - w * 0.7, w * 0.84, w * 0.7);
      const beamA = now * 0.7 + isl.seed;
      ctx.save(); ctx.globalAlpha = 0.16; ctx.fillStyle = '#ffe9a3';
      ctx.beginPath(); ctx.moveTo(top.x, top.y - w * 0.35);
      ctx.lineTo(top.x + Math.cos(beamA) * 340 * top.scale * 8, top.y - w * 0.35 + Math.sin(beamA) * 60 * top.scale * 8 - 26);
      ctx.lineTo(top.x + Math.cos(beamA) * 340 * top.scale * 8, top.y - w * 0.35 + Math.sin(beamA) * 60 * top.scale * 8 + 26);
      ctx.closePath(); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#ffe9a3'; ctx.shadowColor = '#ffd23e'; ctx.shadowBlur = 16;
      ctx.beginPath(); ctx.arc(top.x, top.y - w * 0.35, Math.max(2, w * 0.3), 0, TAU); ctx.fill();
      ctx.shadowBlur = 0;
    }
  }
}

function drawRunway(ctx, cam, state, now) {
  const hw = RUNWAY.width / 2, y = RUNWAY.y + 0.6;
  const corners = [
    [RUNWAY.x - hw, y, RUNWAY.z0], [RUNWAY.x + hw, y, RUNWAY.z0],
    [RUNWAY.x + hw, y, RUNWAY.z1], [RUNWAY.x - hw, y, RUNWAY.z1],
  ];
  // Apron + asphalt.
  polyCam(ctx, cam, [
    [RUNWAY.x - hw - 26, y - 0.3, RUNWAY.z0 - 30],
    [RUNWAY.x + hw + 26, y - 0.3, RUNWAY.z0 - 30],
    [RUNWAY.x + hw + 26, y - 0.3, RUNWAY.z1 + 30],
    [RUNWAY.x - hw - 26, y - 0.3, RUNWAY.z1 + 30],
  ], '#8f9a7d');
  polyCam(ctx, cam, corners, '#333a45', 'rgba(255,255,255,0.65)', 2);
  // Threshold piano keys.
  for (let i = 0; i < 6; i++) {
    const x = RUNWAY.x - hw + 7 + i * ((RUNWAY.width - 14) / 5);
    polyCam(ctx, cam, [
      [x - 2.2, y + 0.2, RUNWAY.z0 + 14], [x + 2.2, y + 0.2, RUNWAY.z0 + 14],
      [x + 2.2, y + 0.2, RUNWAY.z0 + 62], [x - 2.2, y + 0.2, RUNWAY.z0 + 62],
    ], '#f4f6f8');
  }
  // Centreline dashes.
  for (let z = RUNWAY.z0 + 110; z < RUNWAY.z1 - 60; z += 90) {
    polyCam(ctx, cam, [
      [RUNWAY.x - 1.6, y + 0.2, z], [RUNWAY.x + 1.6, y + 0.2, z],
      [RUNWAY.x + 1.6, y + 0.2, z + 46], [RUNWAY.x - 1.6, y + 0.2, z + 46],
    ], 'rgba(244,246,248,0.92)');
  }
  // Edge lights + PAPI, glowing harder on final.
  const onFinal = state.ringIdx >= state.rings.length;
  for (let z = RUNWAY.z0; z <= RUNWAY.z1; z += 100) {
    for (const side of [-1, 1]) {
      const q = cam.project(RUNWAY.x + side * (hw + 5), y + 1.5, z);
      if (!q) continue;
      ctx.fillStyle = '#ffe9a3'; ctx.shadowColor = '#ffd23e'; ctx.shadowBlur = onFinal ? 13 : 6;
      ctx.beginPath(); ctx.arc(q.x, q.y, clamp(2.6 * q.scale, 1.4, 5), 0, TAU); ctx.fill();
    }
  }
  ctx.shadowBlur = 0;
  for (let i = 0; i < 4; i++) {
    const q = cam.project(RUNWAY.x - hw - 16 - i * 9, y + 2, RUNWAY.z0 + 210);
    if (!q) continue;
    ctx.fillStyle = i < 2 ? '#ffffff' : '#ff5a5a';
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(q.x, q.y, clamp(3 * q.scale, 1.6, 6), 0, TAU); ctx.fill();
  }
  ctx.shadowBlur = 0;
  // Hangar + windsock beside the strip.
  const hg = cam.project(RUNWAY.x + 150, RUNWAY.y, RUNWAY.z0 + 260);
  if (hg) {
    const w = 74 * hg.scale, h = 30 * hg.scale;
    ctx.fillStyle = '#7d8aa0'; ctx.fillRect(hg.x - w / 2, hg.y - h, w, h);
    ctx.fillStyle = '#5a6a86';
    ctx.beginPath(); ctx.arc(hg.x, hg.y - h, w / 2, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#39445a'; ctx.fillRect(hg.x - w * 0.32, hg.y - h * 0.92, w * 0.64, h * 0.92);
  }
  const ws = cam.project(RUNWAY.x - 95, RUNWAY.y, RUNWAY.z0 + 150);
  const wsTop = cam.project(RUNWAY.x - 95, RUNWAY.y + 17, RUNWAY.z0 + 150);
  if (ws && wsTop) {
    ctx.strokeStyle = '#e8eef7'; ctx.lineWidth = Math.max(1.5, 2 * ws.scale);
    ctx.beginPath(); ctx.moveTo(ws.x, ws.y); ctx.lineTo(wsTop.x, wsTop.y); ctx.stroke();
    const flut = Math.sin(now * 6) * 3 * ws.scale;
    ctx.fillStyle = '#ff8a3c';
    ctx.beginPath();
    ctx.moveTo(wsTop.x, wsTop.y - 4 * ws.scale);
    ctx.lineTo(wsTop.x + 26 * ws.scale, wsTop.y + flut);
    ctx.lineTo(wsTop.x, wsTop.y + 4 * ws.scale); ctx.closePath(); ctx.fill();
  }
}

function drawRing(ctx, cam, ring, kind, now) {
  const centre = cam.project(ring.x, ring.y, ring.z);
  if (!centre) return;
  const rx = Math.cos(ring.heading), rz = -Math.sin(ring.heading);
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * TAU;
    pts.push(cam.project(
      ring.x + rx * Math.cos(a) * ring.r,
      ring.y + Math.sin(a) * ring.r,
      ring.z + rz * Math.cos(a) * ring.r));
  }
  if (pts.some((q) => !q)) return;
  const pulse = kind === 'next' ? 1 + Math.sin(now * 4.2) * 0.16 : 1;
  const colors = { next: '#ffd23e', upcoming: '#54d8f0', passed: '#39d98a' };
  const alphas = { next: 1, upcoming: 0.55, passed: 0.4 };
  ctx.save();
  ctx.globalAlpha = alphas[kind];
  ctx.lineJoin = 'round';
  const trace = () => {
    ctx.beginPath();
    pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y)));
  };
  // Outer glow, body, hot core.
  ctx.shadowColor = colors[kind]; ctx.shadowBlur = kind === 'next' ? 30 : 14;
  ctx.strokeStyle = colors[kind];
  ctx.lineWidth = clamp(ring.r * 0.16 * centre.scale, 3, 26) * pulse;
  trace(); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = kind === 'next' ? '#fff3c4' : colors[kind];
  ctx.lineWidth = clamp(ring.r * 0.055 * centre.scale, 1.2, 9) * pulse;
  trace(); ctx.stroke();
  if (kind === 'next') {
    // Orbiting sparkles + chevrons pointing through the gate.
    for (let i = 0; i < 8; i++) {
      const a = now * 1.6 + (i / 8) * TAU;
      const q = cam.project(ring.x + rx * Math.cos(a) * ring.r * 1.14,
        ring.y + Math.sin(a) * ring.r * 1.14, ring.z + rz * Math.cos(a) * ring.r * 1.14);
      if (q) {
        ctx.fillStyle = '#fff7d6';
        ctx.beginPath(); ctx.arc(q.x, q.y, clamp(3.2 * q.scale, 1.6, 6), 0, TAU); ctx.fill();
      }
    }
    const s = clamp(centre.scale * 16, 8, 30);
    ctx.fillStyle = 'rgba(255,210,62,0.9)';
    for (const off of [-1, 1]) {
      const cxp = centre.x + off * ring.r * centre.scale * 1.35;
      ctx.beginPath();
      ctx.moveTo(cxp - off * s * 0.4, centre.y - s);
      ctx.lineTo(cxp + off * s * 0.55, centre.y);
      ctx.lineTo(cxp - off * s * 0.4, centre.y + s);
      ctx.lineTo(cxp - off * s * 0.05, centre.y);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

function drawClouds(ctx, cam, state, now) {
  const p = state.plane;
  const list = CLOUDS
    .map((c) => ({ c, d: Math.hypot(c.x + now * 3 - p.x, c.z - p.z) }))
    .filter((e) => e.d < 5200).sort((a, b) => b.d - a.d);
  for (const { c } of list) {
    const q = cam.project(c.x + now * 3, c.y, c.z);
    if (!q) continue;
    const w = c.w * q.scale;
    if (w < 14) continue;
    const r = rng(c.seed);
    ctx.save();
    ctx.globalAlpha = clamp(1.15 - q.depth / 5200, 0.25, 0.92);
    for (let i = 0; i < c.puffs; i++) {
      const px = q.x + (r() - 0.5) * w, py = q.y + (r() - 0.5) * w * 0.16;
      const pr = w * (0.16 + r() * 0.15);
      const g = ctx.createRadialGradient(px, py - pr * 0.35, pr * 0.1, px, py, pr);
      g.addColorStop(0, '#fff6ea'); g.addColorStop(0.65, '#f6cdb4'); g.addColorStop(1, 'rgba(230,170,160,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(px, py, pr * 1.5, pr * 0.72, 0, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
}

function drawPlane(ctx, W, H, state, now) {
  const p = state.plane;
  const cx = (state.mode === 'title' ? W * 0.37 : W / 2) + Math.sin(p.bank) * 26;
  const cy = (state.mode === 'title' ? H * 0.4 : H * 0.7) - p.pitch * 150 + Math.sin(now * 2.1) * 2.5;
  const S = (H / 720) * (state.mode === 'title' ? 0.8 : 1);
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(p.bank * 0.92); ctx.scale(S, S);

  // Soft shadow blob is drawn in world space elsewhere; here the plane.
  // Main wing (behind fuselage), cream with coral tips.
  const wing = ctx.createLinearGradient(-215, 0, 215, 0);
  wing.addColorStop(0, '#d94f3d'); wing.addColorStop(0.14, '#f6ead2');
  wing.addColorStop(0.5, '#fdf6e3'); wing.addColorStop(0.86, '#f6ead2');
  wing.addColorStop(1, '#d94f3d');
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-218, 16); ctx.lineTo(-52, -14); ctx.lineTo(52, -14); ctx.lineTo(218, 16);
  ctx.lineTo(206, 40); ctx.lineTo(48, 26); ctx.lineTo(-48, 26); ctx.lineTo(-206, 40);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(120,70,40,0.45)'; ctx.lineWidth = 2; ctx.stroke();
  // Aileron hinge lines + flap tracks.
  ctx.strokeStyle = 'rgba(120,90,60,0.5)'; ctx.lineWidth = 1.6;
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(s * 96, 22); ctx.lineTo(s * 198, 34); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s * 60, 24); ctx.lineTo(s * 60, 2); ctx.stroke();
  }
  ctx.fillStyle = '#8a4a3a'; ctx.font = '800 19px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('AC-07', -138, 30);
  ctx.fillStyle = '#2b6f8e'; ctx.fillText('✦', 138, 31);

  // Tailplane.
  ctx.fillStyle = '#f1e2c4';
  ctx.beginPath();
  ctx.moveTo(-92, 96); ctx.lineTo(-24, 82); ctx.lineTo(24, 82); ctx.lineTo(92, 96);
  ctx.lineTo(84, 112); ctx.lineTo(-84, 112); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(120,70,40,0.45)'; ctx.stroke();
  ctx.fillStyle = '#d94f3d';
  ctx.fillRect(-92, 94, 20, 17); ctx.fillRect(72, 94, 20, 17);

  // Fuselage: nose away (up-screen), tail toward the viewer.
  const body = ctx.createLinearGradient(-34, 0, 34, 0);
  body.addColorStop(0, '#c9b18c'); body.addColorStop(0.32, '#fdf6e3');
  body.addColorStop(0.55, '#fffdf4'); body.addColorStop(1, '#bfa27c');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.bezierCurveTo(27, -104, 34, -52, 31, 6);
  ctx.bezierCurveTo(28, 58, 17, 96, 7, 116);
  ctx.lineTo(-7, 116);
  ctx.bezierCurveTo(-17, 96, -28, 58, -31, 6);
  ctx.bezierCurveTo(-34, -52, -27, -104, 0, -118);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(120,70,40,0.4)'; ctx.lineWidth = 2; ctx.stroke();
  // Coral cheatline.
  ctx.strokeStyle = '#d94f3d'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-29, -6); ctx.bezierCurveTo(-26, 52, -16, 92, -6, 112); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(29, -6); ctx.bezierCurveTo(26, 52, 16, 92, 6, 112); ctx.stroke();
  // Engine cowling + exhausts.
  ctx.fillStyle = '#d94f3d';
  ctx.beginPath(); ctx.ellipse(0, -102, 24, 20, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#8a3325';
  ctx.beginPath(); ctx.ellipse(-17, -84, 6, 10, 0.4, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(17, -84, 6, 10, -0.4, 0, TAU); ctx.fill();
  // Propeller blur disc + spinner.
  ctx.save(); ctx.globalAlpha = 0.34 + p.throttle * 0.2;
  const prop = ctx.createRadialGradient(0, -116, 4, 0, -116, 74);
  prop.addColorStop(0, 'rgba(60,50,45,0)'); prop.addColorStop(0.8, 'rgba(70,58,50,0.55)');
  prop.addColorStop(1, 'rgba(70,58,50,0)');
  ctx.fillStyle = prop;
  ctx.beginPath(); ctx.ellipse(0, -116, 76, 15, 0, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#f6ead2';
  ctx.beginPath(); ctx.ellipse(0, -116, 9, 7, 0, 0, TAU); ctx.fill();
  // Canopy with sunset glass.
  const glass = ctx.createLinearGradient(-18, -72, 18, -18);
  glass.addColorStop(0, '#bfe6f5'); glass.addColorStop(0.45, '#3f7fae'); glass.addColorStop(1, '#ffb37d');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(0, -74);
  ctx.bezierCurveTo(19, -68, 21, -34, 15, -12);
  ctx.bezierCurveTo(8, 2, -8, 2, -15, -12);
  ctx.bezierCurveTo(-21, -34, -19, -68, 0, -74);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(30,50,70,0.7)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-7, -52, 4.5, 13, 0.35, 0, TAU); ctx.fill();
  // Pilot helmet dot + mail satchel bulge behind the seat.
  ctx.fillStyle = '#f2c14e'; ctx.beginPath(); ctx.arc(0, -30, 7.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#8a5a33';
  ctx.beginPath(); ctx.roundRect(-15, 8, 30, 22, 6); ctx.fill();
  ctx.fillStyle = '#f6ead2'; ctx.font = '800 12px system-ui'; ctx.fillText('✉', 0, 24);
  // Vertical fin toward the viewer.
  const fin = ctx.createLinearGradient(0, 62, 0, 128);
  fin.addColorStop(0, '#e86a52'); fin.addColorStop(1, '#b53a2a');
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(0, 58); ctx.lineTo(11, 118); ctx.lineTo(4, 132); ctx.lineTo(-4, 132); ctx.lineTo(-11, 118);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff3d6'; ctx.font = '800 15px system-ui'; ctx.fillText('✦', 0, 108);
  // Nav lights: red left, green right, white strobe.
  const blink = Math.sin(now * 5.2) > 0.72;
  ctx.shadowBlur = 13;
  ctx.fillStyle = '#ff5a5a'; ctx.shadowColor = '#ff5a5a';
  ctx.beginPath(); ctx.arc(-214, 22, 5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#39d98a'; ctx.shadowColor = '#39d98a';
  ctx.beginPath(); ctx.arc(214, 22, 5, 0, TAU); ctx.fill();
  if (blink) {
    ctx.fillStyle = '#ffffff'; ctx.shadowColor = '#ffffff';
    ctx.beginPath(); ctx.arc(0, 128, 5.5, 0, TAU); ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.restore();
}

function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = 'rgba(10,18,30,0.62)';
  ctx.strokeStyle = 'rgba(160,205,255,0.35)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); ctx.stroke();
}

function drawHUD(ctx, W, H, state, cam, now) {
  const p = state.plane;
  ctx.textAlign = 'left';
  // Compass strip, top centre.
  const cw = 430, cx0 = W / 2 - cw / 2;
  panel(ctx, cx0, 14, cw, 46, 12);
  const hdg = headingDeg(p.heading);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(cx0 + 4, 16, cw - 8, 42, 10); ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const x = W / 2 + (deg - hdg > 180 ? deg - hdg - 360 : deg - hdg < -180 ? deg - hdg + 360 : deg - hdg) * 3.1;
    if (x < cx0 + 8 || x > cx0 + cw - 8) continue;
    const major = deg % 30 === 0;
    ctx.strokeStyle = major ? '#ffd98a' : 'rgba(207,227,255,0.55)';
    ctx.lineWidth = major ? 2.4 : 1.4;
    ctx.beginPath(); ctx.moveTo(x, 50); ctx.lineTo(x, major ? 38 : 44); ctx.stroke();
    if (major) {
      const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : deg === 270 ? 'W' : String(deg / 10).padStart(2, '0');
      ctx.fillStyle = deg === 0 ? '#ff9a6a' : '#e8eef7';
      ctx.font = '800 15px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(label, x, 34);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.moveTo(W / 2 - 8, 12); ctx.lineTo(W / 2 + 8, 12); ctx.lineTo(W / 2, 24); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#10141d'; ctx.font = '800 12px ui-monospace, monospace'; ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a3';
  ctx.fillText(`${String(Math.round(hdg)).padStart(3, '0')}° ${compass(p.heading)}`, W / 2, 76);

  // Score / rings / timer, top left.
  panel(ctx, 16, 14, 252, 96);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8fd8f0'; ctx.font = '800 12px system-ui';
  ctx.fillText(state.course.name.toUpperCase(), 32, 38);
  ctx.fillStyle = '#ffffff'; ctx.font = '800 30px system-ui';
  ctx.fillText(state.score.toLocaleString('en-US'), 32, 70);
  ctx.fillStyle = '#ffd98a'; ctx.font = '700 15px system-ui';
  const ringText = state.ringIdx >= state.rings.length
    ? '✦ LAND AT RUNWAY 36' : `◎ RING ${state.ringIdx + 1} / ${state.rings.length}`;
  ctx.fillText(ringText, 32, 94);
  ctx.fillStyle = '#cfe3ff'; ctx.font = '700 16px ui-monospace, monospace'; ctx.textAlign = 'right';
  ctx.fillText(formatTime(state.time), 252, 40);
  ctx.fillStyle = '#8fa8c8'; ctx.font = '600 11px system-ui';
  ctx.fillText(`par ${formatTime(state.course.par)}`, 252, 58);

  // Minimap, top right.
  const mx = W - 178, my = 14, ms = 162;
  panel(ctx, mx, my, ms, ms + 22);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(mx + 6, my + 6, ms - 12, ms - 12, 9); ctx.clip();
  ctx.fillStyle = '#155e86'; ctx.fillRect(mx, my, ms, ms);
  const mapX = (x) => mx + ms / 2 + x * 0.021;
  const mapZ = (z) => my + ms - 16 - (z + 500) * 0.021;
  ctx.fillStyle = '#5da35c';
  for (const isl of ISLANDS) {
    ctx.beginPath();
    ctx.ellipse(mapX(isl.x), mapZ(isl.z), isl.rx * 0.021, isl.rz * 0.021, 0, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = '#f4f6f8'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(mapX(RUNWAY.x), mapZ(RUNWAY.z0)); ctx.lineTo(mapX(RUNWAY.x), mapZ(RUNWAY.z1)); ctx.stroke();
  state.rings.forEach((ring, i) => {
    ctx.strokeStyle = ring.passed ? '#39d98a' : i === state.ringIdx ? '#ffd23e' : 'rgba(84,216,240,0.8)';
    ctx.lineWidth = i === state.ringIdx ? 3 : 2;
    ctx.beginPath(); ctx.arc(mapX(ring.x), mapZ(ring.z), i === state.ringIdx ? 6.5 : 4.5, 0, TAU); ctx.stroke();
  });
  ctx.save(); ctx.translate(mapX(p.x), mapZ(p.z)); ctx.rotate(p.heading);
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#d94f3d'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6, 7); ctx.closePath();
  ctx.fill(); ctx.stroke(); ctx.restore();
  ctx.restore();
  ctx.fillStyle = '#8fd8f0'; ctx.font = '800 11px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(`WIND ${state.course.wind.toFixed(0)} KT E`, mx + ms / 2, my + ms + 14);

  if (state.view !== 'cockpit') {
    // Altitude + speed, bottom left: big and thumbnail-readable.
    panel(ctx, 16, H - 118, 268, 102);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#8fd8f0'; ctx.font = '800 12px system-ui';
    ctx.fillText('ALTITUDE', 32, H - 92);
    ctx.fillText('AIRSPEED', 158, H - 92);
    ctx.fillStyle = '#ffffff'; ctx.font = '800 34px system-ui';
    ctx.fillText(String(Math.round(p.y * 3.281)), 32, H - 56);
    ctx.fillText(String(Math.round(p.speed)), 158, H - 56);
    ctx.fillStyle = '#ffd98a'; ctx.font = '700 13px system-ui';
    ctx.fillText('FT', 32, H - 34);
    ctx.fillText('KT', 158, H - 34);
    const agl = Math.max(0, Math.round((p.y - terrainHeight(p.x, p.z)) * 3.281));
    ctx.fillStyle = agl < 160 ? '#ff9a6a' : '#8fa8c8'; ctx.font = '700 13px system-ui';
    ctx.fillText(`AGL ${agl} FT`, 196, H - 34);
    // Speed tape ticks.
    ctx.fillStyle = p.speed < 58 ? '#ff5a5a' : '#39d98a';
    ctx.fillRect(158, H - 48, clamp(p.speed / 200, 0, 1) * 104, 5);

    // Throttle + hull, bottom right.
    panel(ctx, W - 252, H - 118, 236, 102);
    ctx.fillStyle = '#8fd8f0'; ctx.font = '800 12px system-ui';
    ctx.fillText('THROTTLE', W - 236, H - 92);
    ctx.fillStyle = '#26303f'; ctx.beginPath(); ctx.roundRect(W - 236, H - 84, 204, 16, 8); ctx.fill();
    const tg = ctx.createLinearGradient(W - 236, 0, W - 32, 0);
    tg.addColorStop(0, '#39d98a'); tg.addColorStop(0.7, '#ffd23e'); tg.addColorStop(1, '#ff8a3c');
    ctx.fillStyle = tg; ctx.beginPath();
    ctx.roundRect(W - 236, H - 84, Math.max(12, p.throttle * 204), 16, 8); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '800 15px ui-monospace, monospace'; ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(p.throttle * 100)}%`, W - 32, H - 92);
    ctx.textAlign = 'left'; ctx.fillStyle = '#8fd8f0'; ctx.font = '800 12px system-ui';
    ctx.fillText('HULL', W - 236, H - 44);
    ctx.fillStyle = '#26303f'; ctx.beginPath(); ctx.roundRect(W - 236, H - 36, 204, 13, 7); ctx.fill();
    ctx.fillStyle = state.hull > 55 ? '#54d8f0' : state.hull > 28 ? '#ffd23e' : '#ff5a5a';
    ctx.beginPath(); ctx.roundRect(W - 236, H - 36, Math.max(8, state.hull / 100 * 204), 13, 7); ctx.fill();
  }

  // Next-target marker, clamped to the screen with a direction arrow.
  const target = nextTarget(state);
  const dist = Math.hypot(target.x - p.x, target.y - p.y, target.z - p.z);
  let q = cam.project(target.x, target.y, target.z);
  const behind = !q;
  if (!q) q = { x: W / 2, y: H * 0.3 };
  const mxp = clamp(q.x, 86, W - 86), myp = clamp(q.y, 104, H - 150);
  const offscreen = behind || mxp !== q.x || myp !== q.y;
  ctx.save(); ctx.translate(mxp, myp);
  if (offscreen) {
    const ang = Math.atan2(q.y - H / 2, q.x - W / 2);
    ctx.rotate(ang);
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.moveTo(30, 0); ctx.lineTo(8, -13); ctx.lineTo(8, 13); ctx.closePath(); ctx.fill();
    ctx.rotate(-ang);
  }
  ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 3;
  ctx.shadowColor = '#ffd23e'; ctx.shadowBlur = 10;
  ctx.beginPath(); ctx.arc(0, 0, 17 + Math.sin(now * 4) * 2.5, 0, TAU); ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffd23e'; ctx.beginPath(); ctx.arc(0, 0, 3.5, 0, TAU); ctx.fill();
  ctx.font = '800 14px system-ui'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(10,18,30,0.72)';
  const label = `${target.label} · ${Math.round(dist)} m`;
  const tw = ctx.measureText(label).width + 18;
  ctx.beginPath(); ctx.roundRect(-tw / 2, 24, tw, 24, 8); ctx.fill();
  ctx.fillStyle = '#ffe9a3'; ctx.fillText(label, 0, 41);
  ctx.restore();

  // Centre message + warning.
  if (state.msgT > 0 && state.msg) {
    ctx.save();
    ctx.globalAlpha = clamp(state.msgT / 0.6, 0, 1);
    ctx.font = '800 27px system-ui'; ctx.textAlign = 'center';
    const w = ctx.measureText(state.msg).width + 44;
    ctx.fillStyle = state.msgKind === 'miss' ? 'rgba(90,26,20,0.78)' : 'rgba(10,40,34,0.78)';
    ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, H * 0.185, w, 46, 14); ctx.fill();
    ctx.strokeStyle = state.msgKind === 'miss' ? '#ff9a6a' : '#39d98a'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.fillText(state.msg, W / 2, H * 0.185 + 32);
    ctx.restore();
  }
  if (state.warning && Math.sin(now * 9) > -0.25) {
    ctx.font = '900 30px system-ui'; ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(120,18,14,0.85)';
    const w = ctx.measureText(state.warning).width + 48;
    ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, H * 0.27, w, 50, 12); ctx.fill();
    ctx.fillStyle = '#ffe1d6'; ctx.fillText(`⚠ ${state.warning}`, W / 2, H * 0.27 + 35);
  }
}

export function drawScene(ctx, W, H, state, now) {
  const cam = makeCamera(state, W, H);
  ctx.save();
  if (state.shake > 0) {
    ctx.translate(Math.sin(now * 61) * state.shake * 7, Math.cos(now * 53) * state.shake * 6);
  }
  drawSkySea(ctx, W, H, cam, state, now);

  // Islands far to near, then runway, rings, clouds.
  const p = state.plane;
  [...ISLANDS]
    .sort((a, b) => Math.hypot(b.x - p.x, b.z - p.z) - Math.hypot(a.x - p.x, a.z - p.z))
    .forEach((isl) => drawIsland(ctx, cam, isl, now));
  drawRunway(ctx, cam, state, now);

  // Plane shadow on sea / ground.
  if (state.view !== 'cockpit') {
    const gy = Math.max(0.8, terrainHeight(p.x, p.z));
    const sh = cam.project(p.x + 26, gy + 0.8, p.z + 10);
    if (sh && p.y - gy < 420) {
      ctx.save();
      ctx.globalAlpha = clamp(0.34 - (p.y - gy) / 1500, 0.05, 0.34);
      ctx.fillStyle = '#06283d';
      ctx.beginPath();
      ctx.ellipse(sh.x, sh.y, clamp(46 * sh.scale, 6, 90), clamp(13 * sh.scale, 2, 26), 0, 0, TAU);
      ctx.fill(); ctx.restore();
    }
  }

  // Contrails from the wingtips.
  if (state.trail.length > 2 && state.view !== 'cockpit') {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      let started = false;
      for (const t of state.trail.slice(-16)) {
        const wx = t.x + Math.cos(t.heading) * side * 17;
        const wz = t.z - Math.sin(t.heading) * side * 17;
        const q = cam.project(wx, t.y - 1, wz);
        if (!q) continue;
        if (!started) { ctx.moveTo(q.x, q.y); started = true; } else ctx.lineTo(q.x, q.y);
      }
      ctx.strokeStyle = 'rgba(255,248,238,0.5)';
      ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.stroke();
    }
  }

  // Rings far to near so the gold gate pops last.
  [...state.rings].map((ring, i) => ({ ring, i }))
    .sort((a, b) => Math.hypot(b.ring.x - p.x, b.ring.z - p.z) - Math.hypot(a.ring.x - p.x, a.ring.z - p.z))
    .forEach(({ ring, i }) => drawRing(ctx, cam, ring,
      ring.passed ? 'passed' : i === state.ringIdx ? 'next' : 'upcoming', now));

  drawClouds(ctx, cam, state, now);

  // Celebration / crash particles.
  for (const pt of state.particles) {
    const q = cam.project(pt.x, pt.y, pt.z);
    if (!q) continue;
    ctx.save();
    ctx.globalAlpha = clamp(1 - pt.age / pt.life, 0, 1);
    ctx.fillStyle = pt.color; ctx.shadowColor = pt.color; ctx.shadowBlur = 9;
    ctx.beginPath(); ctx.arc(q.x, q.y, clamp(pt.size * q.scale, 1.4, 7), 0, TAU); ctx.fill();
    ctx.restore();
  }

  if (state.view === 'cockpit') drawCockpit(ctx, W, H, state);
  else drawPlane(ctx, W, H, state, now);

  if (state.mode === 'play' || state.mode === 'pause' || state.mode === 'help') {
    drawHUD(ctx, W, H, state, cam, now);
  }

  // Golden flash on a ring, gentle vignette always.
  if (state.flash > 0) {
    ctx.fillStyle = `rgba(255,220,130,${state.flash * 0.22})`;
    ctx.fillRect(0, 0, W, H);
  }
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.98);
  vg.addColorStop(0, 'rgba(10,10,30,0)'); vg.addColorStop(1, 'rgba(10,10,30,0.34)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
