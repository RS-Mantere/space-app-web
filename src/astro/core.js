// Core astronomy helpers: time, Kepler solver, reference frames.
// Internal frame everywhere in the simulation: heliocentric ecliptic J2000,
// arrays [x, y, z] in kilometres. Conversion to three.js happens only when
// pushing positions to the GPU (see toThree).

export const AU_KM = 149597870.7;
export const DEG = Math.PI / 180;
export const J2000 = 2451545.0;
export const OBLIQUITY = 23.4392911 * DEG;
export const GM_SUN = 1.32712440018e11; // km^3/s^2
export const GAUSS_K_DEG = 0.98560767; // deg/day mean motion at 1 AU

// ---------- time ----------
export const jdFromDate = (d) => d.getTime() / 86400000 + 2440587.5;
export const dateFromJD = (jd) => new Date((jd - 2440587.5) * 86400000);
export function jdFromISO(s) {
  // Accepts YYYY-MM-DD or full ISO; treated as UTC.
  if (typeof s === 'number') return s;
  const iso = /T/.test(s) ? (/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s + 'Z') : s + 'T00:00:00Z';
  return jdFromDate(new Date(iso));
}
export function formatJD(jd) {
  const d = dateFromJD(jd);
  if (isNaN(d.getTime())) return '—';
  const p = (n) => String(n).padStart(2, '0');
  const y = d.getUTCFullYear();
  return `${y < 0 ? '-' : ''}${String(Math.abs(y)).padStart(4, '0')}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} UTC`;
}

// ---------- vectors ----------
export const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};

// ecliptic -> three.js (Y up). Proper rotation, so cross products survive.
export const toThree = (v, out) => out.set(v[0], v[2], -v[1]);

// equatorial (ICRF) -> ecliptic J2000
export function eqToEcl(v) {
  const c = Math.cos(OBLIQUITY), s = Math.sin(OBLIQUITY);
  return [v[0], v[1] * c + v[2] * s, -v[1] * s + v[2] * c];
}
export function radecToVec(raDeg, decDeg) {
  const a = raDeg * DEG, d = decDeg * DEG;
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];
}
export function sphericalEcl(lonDeg, latDeg, r = 1) {
  const l = lonDeg * DEG, b = latDeg * DEG;
  return [r * Math.cos(b) * Math.cos(l), r * Math.cos(b) * Math.sin(l), r * Math.sin(b)];
}
export function toSpherical(v) {
  const r = v3.len(v);
  return { r, lon: Math.atan2(v[1], v[0]), lat: r > 0 ? Math.asin(v[2] / r) : 0 };
}

// ---------- Kepler ----------
export function solveKepler(M, e) {
  if (e < 1) {
    M = M % (2 * Math.PI);
    if (M > Math.PI) M -= 2 * Math.PI;
    if (M < -Math.PI) M += 2 * Math.PI;
    let E = e < 0.8 ? M : (M >= 0 ? Math.PI : -Math.PI);
    for (let k = 0; k < 50; k++) {
      const dE = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
      E -= dE;
      if (Math.abs(dE) < 1e-12) break;
    }
    return E;
  }
  // hyperbolic: M = e sinh H - H
  let H = Math.asinh(M / e);
  for (let k = 0; k < 60; k++) {
    const dH = (e * Math.sinh(H) - H - M) / (e * Math.cosh(H) - 1);
    H -= dH;
    if (Math.abs(dH) < 1e-12) break;
  }
  return H;
}

// Position in the reference plane frame. a in any length unit (negative for hyperbola),
// angles in radians, M mean anomaly (radians).
export function orbitalPosition(a, e, i, node, peri, M) {
  let xp, yp;
  if (e < 1) {
    const E = solveKepler(M, e);
    xp = a * (Math.cos(E) - e);
    yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  } else {
    const H = solveKepler(M, e);
    xp = a * (Math.cosh(H) - e); // a < 0
    yp = -a * Math.sqrt(e * e - 1) * Math.sinh(H);
  }
  return rotateOrbit(xp, yp, i, node, peri);
}

// Position from true anomaly (for drawing orbits evenly).
export function orbitalPositionTrue(a, e, i, node, peri, nu) {
  const p = a * (1 - e * e);
  const r = p / (1 + e * Math.cos(nu));
  return rotateOrbit(r * Math.cos(nu), r * Math.sin(nu), i, node, peri);
}

function rotateOrbit(xp, yp, i, node, peri) {
  const cO = Math.cos(node), sO = Math.sin(node);
  const cw = Math.cos(peri), sw = Math.sin(peri);
  const ci = Math.cos(i), si = Math.sin(i);
  return [
    (cw * cO - sw * sO * ci) * xp + (-sw * cO - cw * sO * ci) * yp,
    (cw * sO + sw * cO * ci) * xp + (-sw * sO + cw * cO * ci) * yp,
    sw * si * xp + cw * si * yp,
  ];
}

// ---------- body orientation (IAU) ----------
// Returns orthonormal basis in ecliptic coords: m = prime meridian, p = north pole, e = east (lon 90)
export function poleFromRaDec(ra, dec) {
  return eqToEcl(radecToVec(ra, dec));
}
export function iauBasis(ra, dec, Wdeg) {
  const pe = radecToVec(ra, dec);
  let Q = [-Math.sin(ra * DEG), Math.cos(ra * DEG), 0]; // ascending node of body equator on ICRF equator
  const PQ = v3.cross(pe, Q);
  const W = Wdeg * DEG;
  const me = v3.add(v3.scale(Q, Math.cos(W)), v3.scale(PQ, Math.sin(W)));
  const m = eqToEcl(me), p = eqToEcl(pe);
  return { m, p, e: v3.cross(p, m) };
}
// Basis of an equatorial plane given a pole (ecliptic coords): node direction & complement.
export function planeBasis(p) {
  let n = v3.cross([0, 0, 1], p);
  if (v3.len(n) < 1e-9) n = [1, 0, 0];
  n = v3.norm(n);
  const q = v3.cross(p, n);
  return { n, q, p };
}
export function fromPlane(basis, v) {
  // v expressed in plane coords (x along node, z along pole) -> ecliptic
  return [
    basis.n[0] * v[0] + basis.q[0] * v[1] + basis.p[0] * v[2],
    basis.n[1] * v[0] + basis.q[1] * v[1] + basis.p[1] * v[2],
    basis.n[2] * v[0] + basis.q[2] * v[1] + basis.p[2] * v[2],
  ];
}

// Deterministic pseudo random from a string (used for unknown orbital phases).
export function hashRand(str, salt = 0) {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export function mulberry32(seed) {
  return function () {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Low-precision geocentric Moon (Meeus ch. 47, main terms). Returns km, ecliptic.
export function moonGeocentric(jd) {
  const T = (jd - J2000) / 36525;
  const Lp = 218.3164477 + 481267.88123421 * T;
  const D = (297.8501921 + 445267.1114034 * T) * DEG;
  const M = (357.5291092 + 35999.0502909 * T) * DEG;
  const Mp = (134.9633964 + 477198.8675055 * T) * DEG;
  const F = (93.272095 + 483202.0175233 * T) * DEG;
  const lon =
    Lp +
    6.288774 * Math.sin(Mp) +
    1.274027 * Math.sin(2 * D - Mp) +
    0.658314 * Math.sin(2 * D) +
    0.213618 * Math.sin(2 * Mp) -
    0.185116 * Math.sin(M) -
    0.114332 * Math.sin(2 * F) +
    0.058793 * Math.sin(2 * D - 2 * Mp) +
    0.057066 * Math.sin(2 * D - M - Mp) +
    0.053322 * Math.sin(2 * D + Mp) +
    0.045758 * Math.sin(2 * D - M);
  const lat =
    5.128122 * Math.sin(F) +
    0.280602 * Math.sin(Mp + F) +
    0.277693 * Math.sin(Mp - F) +
    0.173237 * Math.sin(2 * D - F) +
    0.055413 * Math.sin(2 * D - Mp + F) +
    0.046271 * Math.sin(2 * D - Mp - F);
  const dist =
    385000.56 -
    20905.355 * Math.cos(Mp) -
    3699.111 * Math.cos(2 * D - Mp) -
    2955.968 * Math.cos(2 * D) -
    569.925 * Math.cos(2 * Mp) +
    48.888 * Math.cos(M);
  // precession from ecliptic of date back to J2000 (approximate, longitude only)
  const prec = 1.3969713 * T;
  return sphericalEcl(lon - prec, lat, dist);
}
