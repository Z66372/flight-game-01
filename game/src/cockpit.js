// Aurora Courier — cockpit view: windshield frame, glareshield and a
// lit instrument panel (airspeed, artificial horizon, altimeter,
// heading, vertical speed, throttle) drawn over the live scene.

import { clamp, headingDeg } from './flight.js';

function gauge(ctx, x, y, r, label, drawFace) {
  // Bezel + glass + warm backlight.
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.1, x, y, r);
  g.addColorStop(0, '#2c3444'); g.addColorStop(0.8, '#141a26'); g.addColorStop(1, '#0a0e16');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#4a5468'; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r - 4, 0, 6.29); ctx.clip();
  drawFace(x, y, r - 4);
  // Glass sheen.
  const sheen = ctx.createLinearGradient(x - r, y - r, x + r * 0.4, y + r);
  sheen.addColorStop(0, 'rgba(255,255,255,0.16)'); sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
  ctx.fillStyle = '#ffd98a'; ctx.font = `700 ${Math.max(10, r * 0.24)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.fillText(label, x, y + r + 16);
}

function ticks(ctx, x, y, r, n, from, to, color = '#cfe3ff') {
  ctx.strokeStyle = color; ctx.lineWidth = 2;
  for (let i = 0; i <= n; i++) {
    const a = from + (to - from) * (i / n), long = i % 2 === 0;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * (long ? 0.8 : 0.88), y + Math.sin(a) * r * (long ? 0.8 : 0.88));
    ctx.lineTo(x + Math.cos(a) * r * 0.97, y + Math.sin(a) * r * 0.97);
    ctx.stroke();
  }
}

function needle(ctx, x, y, r, angle, color = '#ffb84d') {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(-r * 0.16, 3); ctx.lineTo(r * 0.86, 0); ctx.lineTo(-r * 0.16, -3); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#e8eef7'; ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 6.29); ctx.fill();
}

export function drawCockpit(ctx, W, H, state) {
  const p = state.plane;
  const panelY = H * 0.635;

  // Windshield pillars + centre post, dark against the sunset.
  ctx.fillStyle = '#10141d';
  const pillar = (x0, x1) => {
    ctx.beginPath();
    ctx.moveTo(x0, 0); ctx.lineTo(x1, 0); ctx.lineTo(x1 + (x1 < W / 2 ? 66 : -66), panelY + 30);
    ctx.lineTo(x0 - (x0 < W / 2 ? 30 : -30), panelY + 30); ctx.closePath(); ctx.fill();
  };
  pillar(0, 58); pillar(W - 58, W);
  ctx.fillRect(W / 2 - 6, 0, 12, 52);

  // Glareshield + panel body with a leather-and-metal gradient.
  const pg = ctx.createLinearGradient(0, panelY - 26, 0, H);
  pg.addColorStop(0, '#232b3a'); pg.addColorStop(0.12, '#161c28'); pg.addColorStop(1, '#0b0f17');
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, panelY + 18);
  ctx.quadraticCurveTo(W * 0.5, panelY - 44, W, panelY + 18);
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,201,120,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, panelY + 18);
  ctx.quadraticCurveTo(W * 0.5, panelY - 44, W, panelY + 18); ctx.stroke();

  const gy = panelY + H * 0.125, R = H * 0.088;
  const altFt = Math.max(0, p.y * 3.281);

  // Airspeed (knots), green arc + red line.
  gauge(ctx, W * 0.205, gy, R, 'AIRSPEED KT', (x, y, r) => {
    ctx.strokeStyle = '#39d98a'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(x, y, r * 0.9, Math.PI * 0.75 + (58 / 200) * Math.PI * 1.5, Math.PI * 0.75 + (165 / 200) * Math.PI * 1.5); ctx.stroke();
    ctx.strokeStyle = '#ff5a5a'; ctx.beginPath();
    ctx.arc(x, y, r * 0.9, Math.PI * 0.75 + (182 / 200) * Math.PI * 1.5, Math.PI * 2.25); ctx.stroke();
    ticks(ctx, x, y, r, 10, Math.PI * 0.75, Math.PI * 2.25);
    ctx.fillStyle = '#e8eef7'; ctx.font = `700 ${r * 0.3}px system-ui`; ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(p.speed)), x, y + r * 0.52);
    needle(ctx, x, y, r, Math.PI * 0.75 + clamp(p.speed / 200, 0, 1) * Math.PI * 1.5);
  });

  // Artificial horizon: sky/ground ball that banks and pitches for real.
  gauge(ctx, W * 0.375, gy, R * 1.12, 'HORIZON', (x, y, r) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(-p.bank);
    const pitchPx = clamp(p.pitch * 2.2, -1, 1) * r * 0.75;
    ctx.fillStyle = '#3f8fd2'; ctx.fillRect(-r * 1.4, -r * 1.4 + pitchPx, r * 2.8, r * 1.4);
    ctx.fillStyle = '#8a5a33'; ctx.fillRect(-r * 1.4, pitchPx, r * 2.8, r * 1.4);
    ctx.fillStyle = '#fff'; ctx.fillRect(-r * 1.4, pitchPx - 1.5, r * 2.8, 3);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2;
    for (const off of [-0.45, 0.45]) {
      ctx.beginPath(); ctx.moveTo(-r * 0.34, pitchPx + off * r); ctx.lineTo(r * 0.34, pitchPx + off * r); ctx.stroke();
    }
    ctx.restore();
    // Fixed aircraft symbol.
    ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.2, y); ctx.lineTo(x - r * 0.2, y + r * 0.16);
    ctx.moveTo(x + r * 0.62, y); ctx.lineTo(x + r * 0.2, y); ctx.lineTo(x + r * 0.2, y + r * 0.16);
    ctx.stroke();
    ctx.fillStyle = '#ffd23e'; ctx.beginPath(); ctx.arc(x, y, 4, 0, 6.29); ctx.fill();
  });

  // Altimeter (feet, drum readout).
  gauge(ctx, W * 0.545, gy, R, 'ALTITUDE FT', (x, y, r) => {
    ticks(ctx, x, y, r, 10, -Math.PI / 2, Math.PI * 1.5);
    ctx.fillStyle = '#0a0e16'; ctx.strokeStyle = '#4a5468'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.roundRect(x - r * 0.52, y + r * 0.3, r * 1.04, r * 0.36, 4); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7df0ff'; ctx.font = `700 ${r * 0.3}px ui-monospace, monospace`; ctx.textAlign = 'center';
    ctx.fillText(String(Math.round(altFt)).padStart(4, '0'), x, y + r * 0.58);
    needle(ctx, x, y, r, -Math.PI / 2 + ((altFt % 1000) / 1000) * Math.PI * 2, '#7df0ff');
  });

  // Heading indicator with compass letters.
  gauge(ctx, W * 0.7, gy, R, 'HEADING', (x, y, r) => {
    const hdg = headingDeg(p.heading);
    ctx.fillStyle = '#e8eef7'; ctx.font = `700 ${r * 0.3}px system-ui`; ctx.textAlign = 'center';
    for (let d = 0; d < 360; d += 30) {
      const a = -Math.PI / 2 + (d - hdg) * Math.PI / 180;
      const label = d === 0 ? 'N' : d === 90 ? 'E' : d === 180 ? 'S' : d === 270 ? 'W' : String(d / 10);
      ctx.fillStyle = d === 0 ? '#ff8a5a' : '#cfe3ff';
      ctx.fillText(label, x + Math.cos(a) * r * 0.74, y + Math.sin(a) * r * 0.74 + r * 0.11);
    }
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.moveTo(x - 7, y - r * 0.98); ctx.lineTo(x + 7, y - r * 0.98); ctx.lineTo(x, y - r * 0.8); ctx.closePath(); ctx.fill();
    // Little plane silhouette in the middle.
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath();
    ctx.moveTo(x, y - r * 0.34); ctx.lineTo(x + r * 0.09, y); ctx.lineTo(x + r * 0.44, y + r * 0.14);
    ctx.lineTo(x + r * 0.44, y + r * 0.26); ctx.lineTo(x + r * 0.09, y + r * 0.18);
    ctx.lineTo(x + r * 0.16, y + r * 0.38); ctx.lineTo(x, y + r * 0.3); ctx.lineTo(x - r * 0.16, y + r * 0.38);
    ctx.lineTo(x - r * 0.09, y + r * 0.18); ctx.lineTo(x - r * 0.44, y + r * 0.26);
    ctx.lineTo(x - r * 0.44, y + r * 0.14); ctx.lineTo(x - r * 0.09, y); ctx.closePath(); ctx.fill();
  });

  // Vertical speed.
  gauge(ctx, W * 0.845, gy, R * 0.82, 'CLIMB', (x, y, r) => {
    ticks(ctx, x, y, r, 8, Math.PI * 0.75, Math.PI * 2.25);
    const fpm = p.vy * 196.85;
    needle(ctx, x, y, r, Math.PI * 1.5 + clamp(fpm / 2000, -1, 1) * Math.PI * 0.72, '#39d98a');
    ctx.fillStyle = '#cfe3ff'; ctx.font = `600 ${r * 0.22}px system-ui`; ctx.textAlign = 'center';
    ctx.fillText('x100 FPM', x, y + r * 0.55);
  });

  // Throttle quadrant + mixture, right side.
  const tx = W * 0.945, ty0 = panelY + H * 0.045, ty1 = H * 0.94;
  ctx.fillStyle = '#0d1119'; ctx.strokeStyle = '#39445a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(tx - 30, ty0, 60, ty1 - ty0, 10); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#5a6a86'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(tx - 12, ty0 + 16); ctx.lineTo(tx - 12, ty1 - 16); ctx.stroke();
  const knobY = ty1 - 16 - p.throttle * (ty1 - ty0 - 32);
  ctx.fillStyle = '#e8eef7'; ctx.beginPath(); ctx.arc(tx - 12, knobY, 13, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#c33'; ctx.beginPath(); ctx.arc(tx - 12, knobY, 8, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#ffd98a'; ctx.font = '700 11px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('THR', tx - 12, ty0 - 6);
  ctx.fillStyle = '#7df0ff'; ctx.font = '700 13px ui-monospace, monospace';
  ctx.fillText(`${Math.round(p.throttle * 100)}%`, tx + 14, knobY + 4);

  // Yoke, bottom centre-left, tilting with the bank.
  ctx.save(); ctx.translate(W * 0.375, H * 1.1); ctx.rotate(p.bank * 0.75);
  ctx.strokeStyle = '#2c3444'; ctx.lineWidth = 17; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, W * 0.085, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  ctx.strokeStyle = '#46536c'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, 0, W * 0.085, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  ctx.restore();

  // Annunciator lamps: gear, stall, ring lock.
  const lamps = [
    ['GEAR', '#39d98a', true],
    ['STALL', '#ff5a5a', p.speed < 58 && !p.onGround],
    ['RING', '#ffd23e', state.ringIdx < state.rings.length],
    ['LAND', '#7df0ff', state.ringIdx >= state.rings.length],
  ];
  lamps.forEach(([label, color, on], i) => {
    const x = W * 0.04 + (i % 2) * 72, y = panelY + H * 0.04 + Math.floor(i / 2) * 34;
    ctx.fillStyle = on ? color : '#232b3a';
    ctx.shadowColor = on ? color : 'transparent'; ctx.shadowBlur = on ? 14 : 0;
    ctx.beginPath(); ctx.roundRect(x, y, 62, 24, 5); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = on ? '#10141d' : '#5a6a86';
    ctx.font = '800 12px system-ui'; ctx.textAlign = 'center';
    ctx.fillText(label, x + 31, y + 16);
  });

  // Placard.
  ctx.fillStyle = '#c9a86a'; ctx.font = '700 12px system-ui'; ctx.textAlign = 'left';
  ctx.fillText('AURORA COURIER · AC-07', W * 0.055, H - 18);
  ctx.fillStyle = '#5a6a86'; ctx.font = '600 11px system-ui';
  ctx.fillText('C chase view · Shift/Ctrl throttle', W * 0.055, H - 4);
}
