// The six circuits. Each is a closed loop of control points in the 1280x720
// playfield (below the 64px HUD bar), smoothed into a sampled centreline.
// A track also carries its width, palette, weather and scenery flavour.
import { createRandom, range, pick } from './rng.js';
import { HUD_H } from './config.js';

/** Samples per centreline: dense enough that the nearest-sample projection is smooth. */
export const SAMPLES = 480;

export const TRACK_DEFS = [
  {
    id: 'ember',
    name: 'Ember Ring',
    tag: 'Fast oval with a hairpin bite',
    ctrl: [[640, 150], [950, 150], [1130, 260], [1160, 420], [1040, 580], [760, 600], [600, 540], [470, 600], [300, 580], [150, 500], [110, 360], [180, 190]],
    width: 96,
    weather: 'clear',
    seed: 101,
    palette: {
      ground: '#3d2b1e', ground2: '#46331f', asphalt: '#3a3f47', edge: '#e8e4da',
      line: '#f2c94c', curbA: '#e5534b', curbB: '#f2f5fa', sky: '#2a1a2e',
    },
    scenery: 'sunset',
    boosts: [0.18, 0.55, 0.82],
  },
  {
    id: 'tidebreak',
    name: 'Tidebreak Coast',
    tag: 'Long sweepers beside the sea',
    ctrl: [[200, 200], [500, 140], [850, 150], [1120, 220], [1180, 380], [1060, 520], [820, 600], [520, 620], [260, 560], [120, 430], [130, 300]],
    width: 92,
    weather: 'rain',
    seed: 202,
    palette: {
      ground: '#1d3a2f', ground2: '#245040', asphalt: '#3c4149', edge: '#e8e4da',
      line: '#ffffff', curbA: '#4fc3f7', curbB: '#f2f5fa', sky: '#12202c',
    },
    scenery: 'sea',
    boosts: [0.22, 0.61],
  },
  {
    id: 'aurora',
    name: 'Aurora Pass',
    tag: 'Mountain switchbacks in the snow',
    ctrl: [[300, 180], [700, 150], [1050, 180], [1150, 300], [900, 330], [1080, 420], [900, 520], [1100, 600], [700, 620], [350, 600], [150, 520], [350, 420], [150, 330], [280, 260]],
    width: 88,
    weather: 'rain',
    seed: 303,
    palette: {
      ground: '#dfe8f2', ground2: '#c9d8ea', asphalt: '#3a3f47', edge: '#7fae8a',
      line: '#f2c94c', curbA: '#e5534b', curbB: '#f2f5fa', sky: '#0e1a2e',
    },
    scenery: 'snow',
    boosts: [0.3, 0.72],
  },
  {
    id: 'dune',
    name: 'Dune Spiral',
    tag: 'A tight spiral through the sand',
    ctrl: [[200, 180], [640, 140], [1060, 180], [1160, 360], [1060, 560], [640, 600], [220, 560], [140, 360], [200, 260], [420, 240], [700, 260], [880, 360], [840, 470], [640, 500], [440, 470], [380, 360], [480, 280]],
    width: 86,
    weather: 'clear',
    seed: 404,
    palette: {
      ground: '#d9a75f', ground2: '#c9974f', asphalt: '#4a4238', edge: '#8a6a3f',
      line: '#ffffff', curbA: '#e5534b', curbB: '#f2c94c', sky: '#2e2118',
    },
    scenery: 'desert',
    boosts: [0.12, 0.48, 0.9],
  },
  {
    id: 'canopy',
    name: 'Canopy Loop',
    tag: 'Forest esses under the leaves',
    ctrl: [[220, 300], [500, 180], [800, 200], [1080, 180], [1160, 330], [950, 420], [1120, 520], [850, 600], [550, 580], [380, 480], [160, 520], [120, 400]],
    width: 92,
    weather: 'clear',
    seed: 505,
    palette: {
      ground: '#1e4d26', ground2: '#265c2f', asphalt: '#3c4149', edge: '#d8e4c8',
      line: '#f2c94c', curbA: '#58d68d', curbB: '#f2f5fa', sky: '#0f2412',
    },
    scenery: 'forest',
    boosts: [0.25, 0.66],
  },
  {
    id: 'summit',
    name: 'Summit Hairpin',
    tag: 'Elevation hairpins at dusk',
    ctrl: [[300, 160], [800, 150], [1120, 200], [1150, 320], [950, 340], [1120, 430], [1000, 560], [650, 600], [400, 580], [180, 520], [140, 380], [260, 330], [180, 240]],
    width: 88,
    weather: 'clear',
    seed: 606,
    palette: {
      ground: '#4a2c4d', ground2: '#5a3560', asphalt: '#3a3f47', edge: '#e8e4da',
      line: '#f2c94c', curbA: '#e5534b', curbB: '#f2f5fa', sky: '#1c1024',
    },
    scenery: 'dusk',
    boosts: [0.2, 0.58, 0.85],
  },
];

/** One Catmull-Rom segment between p1 and p2, closed loop. */
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline, cumulative lengths, boost pads and scenery. */
export function buildTrack(def) {
  const ctrl = def.ctrl;
  const n = ctrl.length;
  const per = SAMPLES / n;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = ctrl[(i - 1 + n) % n];
    const p1 = ctrl[i];
    const p2 = ctrl[(i + 1) % n];
    const p3 = ctrl[(i + 2) % n];
    for (let k = 0; k < per; k += 1) {
      const [x, y] = catmull(p0, p1, p2, p3, k / per);
      samples.push({ x, y, ang: 0, cum: 0 });
    }
  }
  let length = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    a.ang = Math.atan2(dy, dx);
    a.cum = length;
    length += Math.hypot(dx, dy);
  }
  const track = { ...def, samples, length, top: HUD_H + 8 };
  track.boostPads = def.boosts.map((f) => {
    const s = sampleAt(track, f * length);
    return { x: s.x, y: s.y, ang: s.ang, prog: f * length };
  });
  track.scenery = buildScenery(track);
  return track;
}

/** Centreline sample at distance d along the track (wraps). */
export function sampleAt(track, d) {
  const len = track.length;
  let dist = ((d % len) + len) % len;
  // Binary search the cumulative lengths.
  let lo = 0;
  let hi = track.samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.samples[mid].cum <= dist) lo = mid;
    else hi = mid - 1;
  }
  const a = track.samples[lo];
  const b = track.samples[(lo + 1) % track.samples.length];
  const seg = (b.cum - a.cum + len) % len || 1;
  const t = Math.min(1, Math.max(0, (dist - a.cum) / seg));
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    ang: a.ang,
    index: lo,
  };
}

/**
 * Project a point onto the centreline near a hint sample index. Returns the
 * nearest sample index, the distance along the track, and the signed lateral
 * offset (positive to the left of the driving direction).
 */
export function projectOntoTrack(track, x, y, hint) {
  const n = track.samples.length;
  const window = 28;
  let best = hint;
  let bestD = Infinity;
  for (let o = -window; o <= window; o += 1) {
    const i = (hint + o + n) % n;
    const s = track.samples[i];
    const dx = x - s.x;
    const dy = y - s.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const s = track.samples[best];
  const nx = Math.cos(s.ang);
  const ny = Math.sin(s.ang);
  const along = (x - s.x) * nx + (y - s.y) * ny;
  const lateral = (x - s.x) * -ny + (y - s.y) * nx;
  return { index: best, prog: s.cum + along, lateral };
}

/** Curvature ahead: how much the track turns over the next `dist` metres. */
export function curvatureAhead(track, index, dist) {
  const step = Math.max(2, Math.round((dist / track.length) * track.samples.length));
  const a = track.samples[index].ang;
  const b = track.samples[(index + step) % track.samples.length].ang;
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Scattered scenery items kept clear of the road, seeded per track. */
function buildScenery(track) {
  const rng = createRandom(track.seed * 7919 + 13);
  const items = [];
  const kinds = {
    sunset: ['tree', 'rock', 'cactus'],
    sea: ['palm', 'rock', 'umbrella'],
    snow: ['pine', 'rock', 'pine'],
    desert: ['cactus', 'rock', 'dune'],
    forest: ['tree', 'tree', 'pine', 'rock'],
    dusk: ['tree', 'rock', 'lamp'],
  }[track.scenery] || ['tree', 'rock'];
  const count = track.scenery === 'forest' ? 170 : 120;
  for (let i = 0; i < count; i += 1) {
    const x = range(rng, 30, 1250);
    const y = range(rng, HUD_H + 20, 700);
    // Keep off the road: nearest sample must be well outside the asphalt.
    let clear = true;
    for (let s = 0; s < track.samples.length; s += 6) {
      const sm = track.samples[s];
      const dx = x - sm.x;
      const dy = y - sm.y;
      if (dx * dx + dy * dy < (track.width / 2 + 26) * (track.width / 2 + 26)) {
        clear = false;
        break;
      }
    }
    if (!clear) continue;
    items.push({
      x, y,
      kind: pick(rng, kinds),
      size: range(rng, 0.7, 1.5),
      shade: range(rng, 0.75, 1.05),
    });
  }
  // Crowd stands along the start straight.
  const start = track.samples[0];
  for (let i = 0; i < 26; i += 1) {
    const t = (i - 13) * 14;
    const nx = Math.cos(start.ang + Math.PI / 2);
    const ny = Math.sin(start.ang + Math.PI / 2);
    items.push({ x: start.x + nx * (track.width / 2 + 34) + Math.cos(start.ang) * t, y: start.y + ny * (track.width / 2 + 34) + Math.sin(start.ang) * t, kind: 'crowd', size: 1, shade: 1 });
  }
  return items;
}
