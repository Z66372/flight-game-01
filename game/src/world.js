// Aurora Courier — world data: the archipelago, its runway, and the
// three courier courses. Everything is seeded, so the scenery (and the
// screenshots) are identical on every load. Units are metres; heading
// 0 is north (+z), x is east, y is altitude above the sea.

// Small deterministic PRNG (mulberry32) for scenery scatter.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Islands: centre, radii (east/north), peak height, hue seed, features.
export const ISLANDS = [
  { x: -650, z: 350, rx: 520, rz: 380, peak: 95, seed: 11, trees: 46, name: 'Gullrest' },
  { x: 720, z: 800, rx: 620, rz: 430, peak: 130, seed: 23, trees: 60, lighthouse: true, name: 'Lantern Isle' },
  { x: -980, z: 1500, rx: 700, rz: 500, peak: 175, seed: 37, trees: 72, name: 'Ember Peak' },
  { x: 900, z: 1950, rx: 560, rz: 460, peak: 110, seed: 41, trees: 54, village: true, name: 'Saltmarsh' },
  { x: -620, z: 2650, rx: 640, rz: 470, peak: 150, seed: 53, trees: 66, name: 'Pinefall' },
  { x: 780, z: 3200, rx: 600, rz: 440, peak: 120, seed: 67, trees: 58, lighthouse: true, name: 'Widow Rock' },
  { x: -1150, z: 3850, rx: 760, rz: 540, peak: 195, seed: 71, trees: 80, name: 'Cinder Crown' },
  { x: 1150, z: 4200, rx: 680, rz: 500, peak: 140, seed: 83, trees: 64, village: true, name: 'Harbourlight' },
  // Home island: long and flat, carries the runway.
  { x: 0, z: 4780, rx: 560, rz: 950, peak: 26, seed: 97, trees: 40, home: true, name: 'Aurora Field' },
  { x: -2100, z: 900, rx: 900, rz: 650, peak: 210, seed: 101, trees: 60, name: 'Far Shoulder' },
  { x: 2200, z: 2600, rx: 980, rz: 700, peak: 230, seed: 103, trees: 64, name: 'East Bastion' },
  { x: -1900, z: 4600, rx: 850, rz: 620, peak: 180, seed: 107, trees: 56, name: 'West Bastion' },
  { x: 300, z: -900, rx: 700, rz: 480, peak: 85, seed: 109, trees: 44, name: 'Departure Cay' },
];

// The runway on Aurora Field, heading north (360). Threshold is the
// south end; land heading north and roll toward the far end.
export const RUNWAY = {
  x: 0, z0: 4320, z1: 5120, width: 64, y: 14, heading: 0, name: 'Aurora Field 36',
};

// Sea sparkle + foam specks, pre-scattered once.
export const SPARKLES = (() => {
  const r = rng(20261220), out = [];
  for (let i = 0; i < 900; i++) {
    out.push({ x: (r() - 0.5) * 6400, z: -1200 + r() * 7200, s: 2 + r() * 7, p: r() * 6.28 });
  }
  return out;
})();

// Billowing golden-hour clouds, drifting slowly east.
export const CLOUDS = (() => {
  const r = rng(777), out = [];
  for (let i = 0; i < 46; i++) {
    out.push({
      x: (r() - 0.5) * 5600, z: -800 + r() * 6800, y: 380 + r() * 320,
      w: 260 + r() * 520, puffs: 4 + Math.floor(r() * 4), seed: Math.floor(r() * 1e6),
    });
  }
  return out;
})();

// Tree / rock / house scatter for one island, derived from its seed.
export function islandScatter(isl) {
  if (isl._scatter) return isl._scatter;
  const r = rng(isl.seed * 1000 + 17), trees = [], houses = [];
  for (let i = 0; i < isl.trees; i++) {
    const a = r() * Math.PI * 2, d = Math.sqrt(r()) * 0.82;
    const x = isl.x + Math.cos(a) * isl.rx * d, z = isl.z + Math.sin(a) * isl.rz * d;
    if (isl.home && Math.abs(x - RUNWAY.x) < 90 && z > RUNWAY.z0 - 160 && z < RUNWAY.z1 + 120) continue;
    trees.push({ x, z, s: 14 + r() * 17, tone: r() });
  }
  if (isl.village || isl.home) {
    const n = isl.home ? 7 : 11;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, d = 0.35 + r() * 0.45;
      const x = isl.x + Math.cos(a) * isl.rx * d, z = isl.z + Math.sin(a) * isl.rz * d;
      if (isl.home && Math.abs(x) < 120) continue;
      houses.push({ x, z, s: 12 + r() * 10, tone: r(), rot: r() * 3.14 });
    }
  }
  isl._scatter = { trees, houses };
  return isl._scatter;
}

// Terrain height at a point: a smooth dome per island, sea elsewhere.
export function terrainHeight(x, z) {
  let h = 0;
  for (const isl of ISLANDS) {
    const dx = (x - isl.x) / isl.rx, dz = (z - isl.z) / isl.rz;
    const d2 = dx * dx + dz * dz;
    if (d2 < 1) {
      const dome = Math.pow(1 - d2, isl.home ? 0.55 : 1.25);
      h = Math.max(h, 3 + dome * isl.peak);
    }
  }
  // Flatten the runway strip so a good landing can roll out.
  if (Math.abs(x - RUNWAY.x) < RUNWAY.width * 1.7 && z > RUNWAY.z0 - 220 && z < RUNWAY.z1 + 220) {
    h = Math.min(h, RUNWAY.y);
  }
  return h;
}

// The three courier courses. Rings follow a gentle S-curve that
// straightens out for the final approach to Aurora Field.
export const COURSES = [
  {
    id: 1, name: 'Morning Post', sub: '6 rings · light breeze · wide gates',
    rings: 6, spacing: 540, amp: 340, ringR: 56, wind: 2.2, par: 150,
    altBase: 235, altVar: 45, desc: 'A gentle first run over Gullrest and Lantern Isle.',
  },
  {
    id: 2, name: 'Lantern Run', sub: '9 rings · crosswind · tighter gates',
    rings: 9, spacing: 430, amp: 520, ringR: 44, wind: 5.5, par: 165,
    altBase: 250, altVar: 80, desc: 'Weave the peaks. The crosswind off Ember Peak is real.',
  },
  {
    id: 3, name: 'Aurora Express', sub: '12 rings · strong gusts · needle gates',
    rings: 12, spacing: 355, amp: 640, ringR: 35, wind: 9, par: 180,
    altBase: 260, altVar: 115, desc: 'The full archipelago, low and fast, into a gusty final.',
  },
];

export function makeRings(course) {
  const rings = [];
  for (let i = 0; i < course.rings; i++) {
    const t = course.rings === 1 ? 1 : i / (course.rings - 1);
    const straighten = Math.min(1, Math.max(0, (t - 0.72) / 0.28)); // 0 -> 1 near the end
    const x = Math.sin(i * 1.05 + course.id) * course.amp * (1 - straighten * 0.96);
    const z = 620 + i * course.spacing;
    const y = course.altBase + Math.sin(i * 1.7 + course.id * 2) * course.altVar * (1 - straighten * 0.7)
      - straighten * 95;
    // Ring faces back along the course (normal points at the pilot).
    const nx = Math.sin((i + 1) * 1.05 + course.id) * course.amp * (1 - straighten) - x;
    rings.push({
      x, y: Math.max(95, y), z, r: course.ringR,
      heading: Math.atan2(nx, course.spacing), passed: false, accuracy: 0,
    });
  }
  return rings;
}

export const START = { x: 0, z: -260, y: 245, heading: 0, speed: 112, throttle: 0.62 };
