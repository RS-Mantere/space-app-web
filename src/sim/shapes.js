// Irregular shape models for small bodies. A model is a radius function r(d) in units of the
// body's mean radius for a unit direction d in the body frame (X = long axis / prime meridian,
// Y = spin pole, Z = completes the right-handed frame). The same function builds the mesh and
// places landers, so surface objects sit exactly on the rendered ground.
import { mulberry32, hashRand } from '../astro/core.js';

const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
// approximate signed distance to an ellipsoid (centre c, semi-axes r)
function sdEll(x, y, z, c, r) {
  const px = x - c[0], py = y - c[1], pz = z - c[2];
  const k0 = Math.hypot(px / r[0], py / r[1], pz / r[2]);
  const k1 = Math.hypot(px / (r[0] * r[0]), py / (r[1] * r[1]), pz / (r[2] * r[2]));
  return k1 > 0 ? (k0 * (k0 - 1)) / k1 : -Math.min(...r);
}
const ellR = (x, y, z, a, b, c) => 1 / Math.sqrt((x / a) ** 2 + (y / b) ** 2 + (z / c) ** 2);

// Outermost surface crossing along the ray from the centre (shapes are close to star-shaped).
function radialFromSdf(sdf, rMax) {
  return (x, y, z) => {
    let hi = rMax, lo = 0;
    const N = 48;
    for (let i = N; i >= 0; i--) {
      const t = (rMax * i) / N;
      if (sdf(x * t, y * t, z * t) < 0) { lo = t; hi = Math.min(rMax, t + rMax / N); break; }
    }
    for (let i = 0; i < 22; i++) {
      const m = (lo + hi) / 2;
      if (sdf(x * m, y * m, z * m) < 0) lo = m; else hi = m;
    }
    return (lo + hi) / 2;
  };
}

// Surface features: craters (bowl + raised rim) and lumps, as relative radius changes.
function featureField(features) {
  return (x, y, z) => {
    let f = 0;
    for (const ft of features) {
      const cosA = x * ft.c[0] + y * ft.c[1] + z * ft.c[2];
      if (cosA < ft.cosMax) continue;
      const s = Math.acos(Math.min(1, cosA)) / ft.w;
      if (ft.crater) {
        if (s < 1) f -= ft.a * (1 - s * s);
        f += ft.a * 0.3 * Math.exp(-(((s - 1) / 0.28) ** 2));
        if (ft.peak && s < 0.3) f += ft.a * 0.5 * (1 - s / 0.3) ** 2;
      } else f += ft.a * Math.exp(-s * s);
    }
    return f;
  };
}

function dir(latDeg, lonDeg) {
  const la = (latDeg * Math.PI) / 180, lo = (lonDeg * Math.PI) / 180;
  return [Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)];
}
function feature(c, w, a, extra = {}) {
  return { c, w, a, cosMax: Math.cos(Math.min(Math.PI, w * (extra.crater ? 1.6 : 2.6))), ...extra };
}
function randomFeatures(seed, { lumps = 10, lumpAmp = 0.07, craters = 24, craterDepth = 0.05, craterMax = 0.35 } = {}) {
  const r = mulberry32(seed);
  const rdir = () => {
    const u = r() * 2 - 1, t = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    return [s * Math.cos(t), u, s * Math.sin(t)];
  };
  const out = [];
  for (let i = 0; i < lumps; i++) out.push(feature(rdir(), 0.35 + r() * 0.6, (r() * 2 - 1) * lumpAmp));
  for (let i = 0; i < craters; i++) {
    const w = 0.04 + Math.pow(r(), 2.2) * craterMax;
    out.push(feature(rdir(), w, craterDepth * (0.4 + w * 2.2) * (0.6 + r() * 0.6), { crater: true }));
  }
  return out;
}

function build(base, features, rMax) {
  const field = featureField(features);
  const raw = (x, y, z) => base(x, y, z) * (1 + field(x, y, z));
  // normalise to a volume-equivalent radius of 1 (mean of r³ over the sphere) and find the extent
  const N = 1500;
  let m3 = 0, ext = 0;
  for (let i = 0; i < N; i++) {
    const u = ((i + 0.5) / N) * 2 - 1, t = i * 2.39996323, s = Math.sqrt(1 - u * u);
    const r = raw(s * Math.cos(t), u, s * Math.sin(t));
    m3 += r * r * r; ext = Math.max(ext, r);
  }
  const k = 1 / Math.cbrt(m3 / N);
  void rMax;
  return { r: (x, y, z) => raw(x, y, z) * k, extent: ext * k * 1.02 };
}

// spinning top (Ryugu, Bennu, Didymos): superellipse in (ρ, y) gives an equatorial ridge
function top(a, b, p) {
  return (x, y, z) => {
    const rho = Math.hypot(x, z), yy = Math.abs(y);
    return 1 / Math.pow(Math.pow(rho / a, p) + Math.pow(yy / b, p), 1 / p);
  };
}
function lobes(parts, k, rMax) {
  const sdf = (x, y, z) => {
    let d = Infinity;
    for (const [c, r] of parts) d = d === Infinity ? sdEll(x, y, z, c, r) : smin(d, sdEll(x, y, z, c, r), k);
    return d;
  };
  return radialFromSdf(sdf, rMax);
}

const SPECIFIC = {
  ryugu: (s) => build(top(1.06, 0.92, 1.35), [
    ...randomFeatures(s, { lumps: 6, lumpAmp: 0.04, craters: 14, craterDepth: 0.04, craterMax: 0.25 }),
    feature(dir(-80, 0), 0.22, 0.05), // Otohime boulder near the south pole
    feature(dir(0, 160), 0.32, 0.05, { crater: true }), // Urashima
  ]),
  bennu: (s) => build(top(1.04, 0.94, 1.6), [
    ...randomFeatures(s, { lumps: 8, lumpAmp: 0.035, craters: 10, craterDepth: 0.03, craterMax: 0.25 }),
    feature(dir(-45, 125), 0.16, 0.05), // Benben Saxum
  ]),
  didymos: (s) => build(top(1.05, 0.88, 1.7), randomFeatures(s, { lumps: 6, lumpAmp: 0.03, craters: 8, craterDepth: 0.03 })),
  dimorphos: (s) => build((x, y, z) => ellR(x, y, z, 1.12, 0.78, 1.05), randomFeatures(s, { lumps: 8, lumpAmp: 0.05, craters: 6 })),
  '67p': (s) => build(lobes([
    [[-0.55, -0.05, 0.0], [1.3, 0.78, 1.05]], // body
    [[0.95, 0.35, 0.05], [0.78, 0.62, 0.72]], // head
  ], 0.35, 2.4), randomFeatures(s, { lumps: 14, lumpAmp: 0.06, craters: 10, craterDepth: 0.03, craterMax: 0.2 })),
  arrokoth: (s) => build(lobes([
    [[-1.0, 0, 0], [1.15, 0.5, 1.05]], // Wenu
    [[0.75, 0, 0.05], [0.78, 0.55, 0.72]], // Weeyo
  ], 0.18, 2.4), [
    ...randomFeatures(s, { lumps: 10, lumpAmp: 0.04, craters: 4, craterDepth: 0.03, craterMax: 0.2 }),
    feature(dir(0, 0), 0.2, 0.06, { crater: true }), // Sky crater on the small lobe
  ]),
  eros: (s) => build(lobes([
    [[-0.95, 0, 0.12], [1.12, 0.62, 0.66]],
    [[0.95, 0, 0.12], [1.02, 0.6, 0.62]],
  ], 0.6, 2.6), [
    ...randomFeatures(s, { lumps: 10, lumpAmp: 0.05, craters: 20, craterDepth: 0.05, craterMax: 0.3 }),
    feature(dir(0, 90), 0.5, 0.12, { crater: true }), // Himeros saddle
    feature(dir(10, -90), 0.35, 0.08, { crater: true }), // Psyche crater
  ]),
  apophis: (s) => build(lobes([
    [[-0.55, 0, 0], [0.9, 0.75, 0.8]],
    [[0.75, 0, 0], [0.75, 0.68, 0.7]],
  ], 0.45, 2.0), randomFeatures(s, { lumps: 8, lumpAmp: 0.05, craters: 6 })),
  halley: (s) => build(lobes([
    [[-0.6, 0, 0], [0.95, 0.72, 0.78]],
    [[0.65, 0.05, 0], [0.85, 0.7, 0.72]],
  ], 0.5, 2.0), randomFeatures(s, { lumps: 14, lumpAmp: 0.08, craters: 6, craterDepth: 0.03 })),
  phobos: (s) => build((x, y, z) => ellR(x, y, z, 1.15, 0.81, 1.01), [
    ...randomFeatures(s, { lumps: 8, lumpAmp: 0.04, craters: 30, craterDepth: 0.05, craterMax: 0.3 }),
    feature(dir(-1, -49), 0.36, 0.16, { crater: true }), // Stickney
  ]),
  deimos: (s) => build((x, y, z) => ellR(x, y, z, 1.26, 0.82, 0.97), randomFeatures(s, { lumps: 12, lumpAmp: 0.08, craters: 10, craterDepth: 0.03 })),
  ida: (s) => build(lobes([
    [[-0.9, 0, 0.1], [1.0, 0.55, 0.62]],
    [[0.85, 0, -0.1], [1.0, 0.5, 0.58]],
  ], 0.55, 2.4), randomFeatures(s, { lumps: 12, lumpAmp: 0.07, craters: 30, craterDepth: 0.05 })),
  vesta: (s) => build((x, y, z) => ellR(x, y, z, 1.09, 0.85, 1.06), [
    ...randomFeatures(s, { lumps: 6, lumpAmp: 0.02, craters: 16, craterDepth: 0.03, craterMax: 0.25 }),
    feature([0, -1, 0], 0.75, 0.1, { crater: true, peak: true }), // Rheasilvia
  ]),
  hyperion: (s) => build((x, y, z) => ellR(x, y, z, 1.33, 0.76, 0.98), randomFeatures(s, { lumps: 6, lumpAmp: 0.05, craters: 60, craterDepth: 0.09, craterMax: 0.35 })),
};

const cache = new Map();
// Returns { r(x,y,z), extent } or null. `shape` are optional semi-axes (km) for the generic model.
export function shapeModel(id, radiusKm, shape, category) {
  if (cache.has(id)) return cache.get(id);
  const seed = Math.floor(hashRand(id, 77) * 1e9);
  let m = null;
  if (SPECIFIC[id]) m = SPECIFIC[id](seed);
  else if (radiusKm < 300 && category !== 'dwarf' && id !== 'oumuamua') {
    // generic small body: its own ellipsoid (or a slightly flattened one) with lumps and craters
    let a = 1, b = 0.9, c = 0.95;
    if (shape) {
      const s = [...shape].sort((p, q) => q - p);
      const mean = Math.cbrt(s[0] * s[1] * s[2]);
      a = s[0] / mean; b = s[2] / mean; c = s[1] / mean;
    } else {
      const r = mulberry32(seed + 1);
      b = 0.82 + r() * 0.12; c = 0.88 + r() * 0.1; a = 1 / Math.sqrt(b * c);
    }
    const rough = radiusKm < 50 ? 1 : 0.6;
    m = build((x, y, z) => ellR(x, y, z, a, b, c), randomFeatures(seed, {
      lumps: 10, lumpAmp: 0.07 * rough, craters: 26, craterDepth: 0.05 * rough,
    }));
  }
  cache.set(id, m);
  return m;
}
