// Building blocks for replayed mission trajectories. A Track is a chain of segments, each a
// function of the Julian date returning the position (km, ecliptic) relative to a base body
// (Earth for lunar missions). Segments are patched conics and ground-track profiles:
//   - ascent / entry: great-circle profiles over the rotating planet (start/end on the real pad
//     or splashdown point)
//   - circular parking / lunar orbits with angle knots (pass over the landing site on time)
//   - Earth-centred transfer conics solved between two points (tof from Kepler's equation)
//   - Moon-centred hyperbolas for the approach and departure
// Consecutive segments are cross-faded over short windows, so the path is continuous.
import { v3 } from '../astro/core.js';

export const MU = { earth: 398600.4418, moon: 4902.8, mars: 42828.37 };
export const DAY = 86400;
const TAU = Math.PI * 2;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
export const smoother = (x) => { x = clamp01(x); return x * x * x * (x * (6 * x - 15) + 10); };
export const wrapPi = (a) => a - TAU * Math.round(a / TAU);
const mod2pi = (a) => ((a % TAU) + TAU) % TAU;

// orthonormal in-plane frame: e1 (angle 0), e2 (angle 90°), h (normal, motion is +angle)
export function planeFrame(e1, h) {
  const n = v3.norm(h);
  const a = v3.norm(v3.sub(e1, v3.scale(n, v3.dot(e1, n))));
  return { e1: a, e2: v3.cross(n, a), h: n };
}
export const inPlane = (F, r, ang) => v3.add(v3.scale(F.e1, r * Math.cos(ang)), v3.scale(F.e2, r * Math.sin(ang)));
export const angleIn = (F, v) => Math.atan2(v3.dot(v, F.e2), v3.dot(v, F.e1));
export function rotate(v, k, ang) { // Rodrigues, k unit
  const c = Math.cos(ang), s = Math.sin(ang);
  const kxv = v3.cross(k, v), kdv = v3.dot(k, v);
  return [v[0] * c + kxv[0] * s + k[0] * kdv * (1 - c), v[1] * c + kxv[1] * s + k[1] * kdv * (1 - c), v[2] * c + kxv[2] * s + k[2] * kdv * (1 - c)];
}
export const velocity = (fn, jd, dtSec = 1) => v3.scale(v3.sub(fn(jd + dtSec / DAY), fn(jd - dtSec / DAY)), 0.5 / dtSec);

// ------------------------------------------------------------------ planet surface frames
// local frame at a surface site (rotating with the body): position P, up U, east E, north N
export function siteFrame(sys, body, lat, lon, jd) {
  const P = sys.surfacePoint(body, lat, lon, jd);
  const P2 = sys.surfacePoint(body, lat, lon + 0.01, jd);
  const R = v3.len(P);
  const U = v3.scale(P, 1 / R);
  const E = v3.norm(v3.sub(P2, P));
  return { P, R, U, E, N: v3.cross(U, E) };
}
// point `dist` km along a great circle from the site toward azimuth az (deg), altitude h km
export function groundPoint(S, azDeg, dist, h) {
  const az = (azDeg * Math.PI) / 180;
  const D = v3.add(v3.scale(S.N, Math.cos(az)), v3.scale(S.E, Math.sin(az)));
  const th = dist / S.R;
  return v3.scale(v3.add(v3.scale(S.U, Math.cos(th)), v3.scale(D, Math.sin(th))), S.R + h);
}

// Powered ascent from a pad: altitude and downrange follow smooth profiles, flown over the
// rotating planet so the vehicle leaves the pad with it. T in seconds.
export function ascent(sys, body, { lat, lon, az, t0, T, h1, v1 = 7.4, hExp = 2.5, xExp = 2.6, stand = 0 }) {
  const x1 = (v1 * T) / xExp; // downrange such that the final ground speed is ≈ v1
  const prof = (tau) => {
    tau = clamp01(tau);
    // S-shaped climb: slow vertical rise off the pad, steepest after pitch-over, flattening into
    // orbit (fits a Falcon 9 profile: ~1.5 km at T+30 s, ~7 km at T+60 s, ~65 km at MECO)
    return { h: h1 * (1 - Math.pow(1 - tau, hExp)) * ((tau * tau) / (tau * tau + 0.063)) * 1.063, x: x1 * Math.pow(tau, xExp) };
  };
  const fn = (jd) => {
    const tau = ((jd - t0) * DAY) / T;
    const { h, x } = prof(tau);
    return groundPoint(siteFrame(sys, body, lat, lon, jd), az, x, h + stand);
  };
  fn.t1 = t0 + T / DAY;
  return fn;
}

// Atmospheric entry to a splashdown / landing point, the reverse of an ascent. The vehicle arrives
// from heading az (deg, direction of travel); x0 km uprange at h0 km when it starts.
// monotone cubic (Fritsch–Carlson) through knots [[x, y], ...]
export function monotone(knots, slope0 = null) {
  const n = knots.length, X = knots.map((k) => k[0]), Y = knots.map((k) => k[1]);
  const d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((Y[i + 1] - Y[i]) / (X[i + 1] - X[i]));
  m[0] = slope0 ?? d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    const w0 = X[i] - X[i - 1], w1 = X[i + 1] - X[i];
    m[i] = d[i - 1] * d[i] <= 0 ? 0 : (3 * (w0 + w1)) / ((2 * w1 + w0) / d[i - 1] + (w1 + 2 * w0) / d[i]);
  }
  return (x) => {
    if (x <= X[0]) return Y[0];
    if (x >= X[n - 1]) return Y[n - 1];
    let i = 0;
    while (x > X[i + 1]) i++;
    const h = X[i + 1] - X[i], t = (x - X[i]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * Y[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * Y[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

// exponents for entry() so it starts with the arriving trajectory's velocity relative to the rotating
// ground (descent rate -> hExp, ground speed -> xExp); fn is the arriving trajectory (body-centred)
// velocity (km/s) of the rotating ground (atmosphere) at body-centred point R
export function groundVelocity(sys, body, R, jd) {
  const B = sys.orientation(body, jd);
  const pa = sys.surfacePoint(body, 0, 0, jd), pb = sys.surfacePoint(body, 0, 0, jd + 1 / 86400);
  const w = v3.len(v3.sub(pb, pa)) / v3.len(pa); // rad/s, from a point on the equator
  return v3.scale(v3.cross(B.p, R), w);
}
export function entryRates(sys, body, fn, tEI, T_s, h0, x0) {
  const EI = fn(tEI), v = velocity(fn, tEI - 1 / 86400);
  const r = v3.len(EI), U = v3.scale(EI, 1 / r);
  const vrel = v3.sub(v, groundVelocity(sys, body, EI, tEI));
  const vr = v3.dot(vrel, U), vh = v3.len(v3.sub(vrel, v3.scale(U, vr)));
  const c = (x) => Math.min(10, Math.max(1.2, x));
  return { hExp: c((-vr * T_s) / h0), xExp: c((vh * T_s) / x0), vr, vh };
}

// hKnots: optional [[tau, altitude km], ...] profile replacing the power law
export function entry(sys, body, { lat, lon, az, t0, t1, h0, x0, hExp = 2.2, xExp = 2.6, stand = 0, hKnots = null, hRate0 = null, xKnots = null, xRate0 = null }) {
  const hk = hKnots ? monotone(hKnots, hRate0) : null;
  const xk = xKnots ? monotone(xKnots, xRate0) : null;
  return (jd) => {
    const tau = clamp01((jd - t0) / (t1 - t0));
    const h = hk ? hk(tau) : h0 * Math.pow(1 - tau, hExp);
    const x = xk ? xk(tau) : x0 * Math.pow(1 - tau, xExp);
    return groundPoint(siteFrame(sys, body, lat, lon, jd), az + 180, x, h + stand);
  };
}

// ------------------------------------------------------------------ two-body propagation (universal variables)
function stumpC(z) { return z > 1e-8 ? (1 - Math.cos(Math.sqrt(z))) / z : z < -1e-8 ? (Math.cosh(Math.sqrt(-z)) - 1) / -z : 0.5 - z / 24; }
function stumpS(z) {
  if (z > 1e-8) { const q = Math.sqrt(z); return (q - Math.sin(q)) / (q * q * q); }
  if (z < -1e-8) { const q = Math.sqrt(-z); return (Math.sinh(q) - q) / (q * q * q); }
  return 1 / 6 - z / 120;
}
// state after dt seconds on the Kepler orbit through (R0, V0); km, km/s
export function kepler(mu, R0, V0, dt) {
  const r0 = v3.len(R0), vr0 = v3.dot(R0, V0) / r0, v0s = v3.dot(V0, V0);
  const alpha = 2 / r0 - v0s / mu, sm = Math.sqrt(mu);
  // F(chi) increases monotonically (dF/dchi = r > 0): safeguarded Newton inside a bracket
  const Fd = (chi) => {
    const z = alpha * chi * chi, C = stumpC(z), S = stumpS(z);
    return [(r0 * vr0 / sm) * chi * chi * C + (1 - alpha * r0) * chi * chi * chi * S + r0 * chi - sm * dt,
      (r0 * vr0 / sm) * chi * (1 - z * S) + (1 - alpha * r0) * chi * chi * C + r0];
  };
  if (dt === 0) return { r: R0.slice(), v: V0.slice() };
  let chi = alpha > 1e-12 ? sm * alpha * dt : (sm * dt) / r0;
  let lo = dt > 0 ? 0 : null, hi = dt > 0 ? null : 0;
  let step = Math.abs(chi) || 1;
  // bracket
  for (let i = 0; i < 200 && (lo === null || hi === null); i++) {
    const x = dt > 0 ? (hi === null ? (lo || 0) + step : null) : (lo === null ? (hi || 0) - step : null);
    if (Fd(x)[0] < 0) lo = x; else hi = x;
    step *= 2;
  }
  chi = Math.min(hi, Math.max(lo, chi));
  for (let i = 0; i < 100; i++) {
    const [F, dF] = Fd(chi);
    if (!isFinite(F)) { chi = (lo + hi) / 2; continue; }
    if (F < 0) lo = chi; else hi = chi;
    let nx = chi - F / dF;
    if (!(nx > lo && nx < hi)) nx = (lo + hi) / 2;
    if (Math.abs(nx - chi) < 1e-10 * Math.max(1, Math.abs(chi))) { chi = nx; break; }
    chi = nx;
  }
  const z = alpha * chi * chi, C = stumpC(z), S = stumpS(z);
  const f = 1 - (chi * chi / r0) * C, g = dt - (chi * chi * chi * S) / sm;
  const R = v3.add(v3.scale(R0, f), v3.scale(V0, g));
  const r = v3.len(R);
  const fd = (sm / (r * r0)) * (alpha * chi * chi * chi * S - chi), gd = 1 - (chi * chi / r) * C;
  return { r: R, v: v3.add(v3.scale(R0, fd), v3.scale(V0, gd)) };
}
// Lambert's problem: velocities at R1 and R2 for a transfer taking tof seconds. The transfer goes the
// prograde way around `normal` (angular momentum direction hint).
export function lambert(mu, R1, R2, tof, normal) {
  const r1 = v3.len(R1), r2 = v3.len(R2);
  let th = Math.acos(Math.max(-1, Math.min(1, v3.dot(R1, R2) / (r1 * r2))));
  if (v3.dot(v3.cross(R1, R2), normal) < 0) th = 2 * Math.PI - th;
  const A = Math.sin(th) * Math.sqrt((r1 * r2) / (1 - Math.cos(th)));
  const y = (z) => r1 + r2 + (A * (z * stumpS(z) - 1)) / Math.sqrt(stumpC(z));
  const F = (z) => { const yy = y(z); return yy < 0 ? -Infinity : Math.pow(yy / stumpC(z), 1.5) * stumpS(z) + A * Math.sqrt(yy) - Math.sqrt(mu) * tof; };
  // F increases with z; bracket the root below the single-revolution limit 4π²
  let lo = -4 * Math.PI * Math.PI, hi = 4 * Math.PI * Math.PI - 1e-6;
  while (F(lo) > 0 && lo > -1e6) lo *= 2;
  let z = 0;
  for (let i = 0; i < 200; i++) {
    z = (lo + hi) / 2;
    const v = F(z);
    if (!isFinite(v) || v < 0) lo = z; else hi = z;
    if (hi - lo < 1e-12) break;
  }
  const yy = y(z);
  const f = 1 - yy / r1, g = A * Math.sqrt(yy / mu), gd = 1 - yy / r2;
  return { v1: v3.scale(v3.sub(R2, v3.scale(R1, f)), 1 / g), v2: v3.scale(v3.sub(v3.scale(R2, gd), R1), 1 / g) };
}
// coasting arc from A (time t0) to B (time t1) on the real Kepler orbit; defined for any jd
export function lambertArc(mu, A, B, t0, t1, normal) {
  const { v1, v2 } = lambert(mu, A, B, (t1 - t0) * 86400, normal);
  const fn = (jd) => kepler(mu, A, v1, (jd - t0) * 86400).r;
  fn.v0 = v1; fn.v1 = v2;
  fn.state = (jd) => kepler(mu, A, v1, (jd - t0) * 86400);
  return fn;
}

// ------------------------------------------------------------------ orbits
// circular orbit in frame F with angle knots [[jd, angle]] (piecewise linear, extrapolated)
export function ring(F, radius, knots, centre = null) {
  const k = knots;
  const ang = (jd) => {
    if (k.length === 1) return k[0][1] + k[0][2] * (jd - k[0][0]);
    let i = 0;
    while (i < k.length - 2 && jd > k[i + 1][0]) i++;
    const [ta, pa] = k[i], [tb, pb] = k[i + 1];
    return pa + ((pb - pa) * (jd - ta)) / (tb - ta);
  };
  const fn = (jd) => {
    const r = typeof radius === 'function' ? radius(jd) : radius;
    const p = inPlane(F, r, ang(jd));
    return centre ? v3.add(centre(jd), p) : p;
  };
  fn.angle = ang;
  fn.motion = { h: F.h, e1: F.e1, angle: ang, r: typeof radius === 'function' ? radius : () => radius };
  return fn;
}
// choose knot angles ≡ targets (mod 2π) so the angular rate stays as close as possible to n (rad/day)
export function unwrapKnots(n, targets) {
  const out = [[targets[0][0], targets[0][1]]];
  for (let i = 1; i < targets.length; i++) {
    const [t, a] = targets[i];
    const pred = out[i - 1][1] + n * (t - out[i - 1][0]);
    out.push([t, a + TAU * Math.round((pred - a) / TAU)]);
  }
  return out;
}
export const meanMotion = (mu, r) => Math.sqrt(mu / (r * r * r)) * DAY; // rad/day

// Conic through A (time t0) and B (time t1) with periapsis at A or B, in the plane of A and B.
// hint: preferred orbit normal (decides the sense of motion). The shape comes from the two
// radii and the sweep angle; time along it follows Kepler (dt = r²/h dν), scaled to t1 − t0.
export function conic(mu, A, B, t0, t1, { periAt = 'start', hint = [0, 0, 1] } = {}) {
  let h = v3.cross(A, B);
  if (v3.len(h) < 1e-9 * v3.len(A) * v3.len(B)) h = hint;
  if (v3.dot(h, hint) < 0) h = v3.scale(h, -1);
  const F = planeFrame(A, h);
  const rA = v3.len(A), rB = v3.len(B);
  const dnu = mod2pi(angleIn(F, B));
  let rp, e, phiP, nu0, nu1;
  if (periAt === 'start') { rp = rA; e = (rB - rp) / (rp - rB * Math.cos(dnu)); phiP = 0; nu0 = 0; nu1 = dnu; }
  else { rp = rB; e = (rA - rp) / (rp - rA * Math.cos(dnu)); phiP = dnu; nu0 = -dnu; nu1 = 0; }
  if (!(e >= 0)) e = 0;
  const p = rp * (1 + e);
  const hh = Math.sqrt(mu * p);
  // table over the arc, extended a little on both sides for cross-fades
  let lo = nu0 - (nu1 - nu0) * 0.08, hi = nu1 + (nu1 - nu0) * 0.08;
  if (e >= 1) { const lim = Math.acos(-1 / e) * 0.995; lo = Math.max(lo, -lim); hi = Math.min(hi, lim); }
  const N = 800;
  const nus = new Float64Array(N + 1), ts = new Float64Array(N + 1);
  const rOf = (nu) => p / (1 + e * Math.cos(nu));
  for (let i = 0; i <= N; i++) {
    nus[i] = lo + ((hi - lo) * i) / N;
    if (i) { const r0 = rOf(nus[i - 1]), r1 = rOf(nus[i]); ts[i] = ts[i - 1] + ((r0 * r0 + r1 * r1) / (2 * hh)) * (nus[i] - nus[i - 1]); }
  }
  const tAt = (nu) => { const f = ((nu - lo) / (hi - lo)) * N; const i = Math.min(N - 1, Math.max(0, Math.floor(f))); return ts[i] + (ts[i + 1] - ts[i]) * (f - i); };
  const ta = tAt(nu0), tb = tAt(nu1);
  const k = (tb - ta) / ((t1 - t0) * DAY); // table seconds per real second
  const fn = (jd) => {
    const tt = ta + (jd - t0) * DAY * k;
    // binary search the table
    let a = 0, b = N;
    if (tt <= ts[0]) a = b = 0; else if (tt >= ts[N]) a = b = N;
    else while (b - a > 1) { const m = (a + b) >> 1; if (ts[m] <= tt) a = m; else b = m; }
    const nu = a === b ? nus[a] : nus[a] + ((nus[b] - nus[a]) * (tt - ts[a])) / (ts[b] - ts[a]);
    return inPlane(F, rOf(nu), phiP + nu);
  };
  fn.tofKepler = (tb - ta) / DAY; // days
  fn.e = e;
  fn.F = F;
  return fn;
}

// Hyperbola about a body (centre(jd) gives the body position relative to the track base):
// periapsis radius rp at angle phiP in frame F at time tp, hyperbolic excess speed vinf (km/s).
export function hyperbola(mu, F, rp, vinf, phiP, tp, centre) {
  const a = mu / (vinf * vinf), e = 1 + rp / a;
  const n = Math.sqrt(mu / (a * a * a));
  const q = Math.sqrt((e + 1) / (e - 1));
  const fn = (jd) => {
    const M = n * (jd - tp) * DAY;
    let H = Math.asinh(M / e);
    for (let i = 0; i < 30; i++) {
      const f = e * Math.sinh(H) - H - M, d = e * Math.cosh(H) - 1;
      const dH = f / d;
      H -= dH;
      if (Math.abs(dH) < 1e-12) break;
    }
    const r = a * (e * Math.cosh(H) - 1);
    const nu = 2 * Math.atan(q * Math.tanh(H / 2));
    const p = inPlane(F, r, phiP + nu);
    return centre ? v3.add(centre(jd), p) : p;
  };
  fn.nuInf = Math.acos(-1 / e);
  return fn;
}

// time-of-flight of the conic from periapsis rp to radius rB over sweep dnu (days); for solving
export function tofFromPeri(mu, rp, rB, dnu) {
  const e = (rB - rp) / (rp - rB * Math.cos(dnu));
  if (!(e >= 0)) return NaN;
  if (e >= 1 && dnu >= Math.acos(-1 / e)) return NaN;
  const p = rp * (1 + e), hh = Math.sqrt(mu * p);
  let t = 0;
  const N = 400;
  for (let i = 0; i < N; i++) {
    const nu = ((i + 0.5) / N) * dnu;
    const r = p / (1 + e * Math.cos(nu));
    t += ((r * r) / hh) * (dnu / N);
  }
  return t / DAY;
}
// bisection for an increasing function (non-finite values count as "too small")
export function solve(f, lo, hi, target, it = 60) {
  for (let i = 0; i < it; i++) {
    const m = (lo + hi) / 2, fm = f(m);
    if (!isFinite(fm) || fm < target) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}
// root of f in [lo, hi] by sign change
export function bisect(f, lo, hi, it = 50) {
  const slo = Math.sign(f(lo));
  for (let i = 0; i < it; i++) {
    const m = (lo + hi) / 2;
    if (Math.sign(f(m)) === slo) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}

// Blend between two circular motions (possibly in different planes): the plane normal turns
// about the common node line while the phase angle catches up, ending exactly on b at t1.
// a, b: ring functions (from ring()).
export function ringTransfer(a, b, t0, t1, centre = null) {
  const ma = a.motion, mb = b.motion;
  let node = v3.cross(ma.h, mb.h);
  node = v3.len(node) < 1e-8 ? ma.e1 : v3.norm(node);
  const Fa = planeFrame(node, ma.h), Fb = planeFrame(node, mb.h);
  const offA = angleIn(Fa, ma.e1), offB = angleIn(Fb, mb.e1);
  const A = (jd) => ma.angle(jd) + offA, B = (jd) => mb.angle(jd) + offB;
  const k = Math.round((B(t1) - A(t1)) / TAU);
  return (jd) => {
    const w = smoother((jd - t0) / (t1 - t0));
    const phi = A(jd) + w * (B(jd) - A(jd) - TAU * k);
    const F = planeFrame(node, v3.norm(v3.lerp(ma.h, mb.h, w)));
    const p = inPlane(F, ma.r(jd) + (mb.r(jd) - ma.r(jd)) * w, phi);
    return centre ? v3.add(centre(jd), p) : p;
  };
}

// ------------------------------------------------------------------ track
// segments: { t0, t1, fn, fade } — fade (days) cross-fades from the previous segment's function.
export class Track {
  constructor(base) {
    this.base = base;
    this.segs = [];
  }
  add(t0, t1, fn, fade = 0, samples = 60) {
    this.segs.push({ t0, t1, fn, fade, samples });
    return this;
  }
  get t0() { return this.segs[0].t0; }
  get t1() { return this.segs[this.segs.length - 1].t1; }
  segAt(jd) {
    const s = this.segs;
    for (let i = 0; i < s.length; i++) if (jd < s[i].t1) return i;
    return s.length - 1;
  }
  pos(jd) {
    const i = this.segAt(jd);
    const s = this.segs[i];
    const p = s.fn(jd);
    if (i > 0 && s.fade > 0 && jd < s.t0 + s.fade) {
      const w = smoother((jd - s.t0) / s.fade);
      return v3.lerp(this.segs[i - 1].fn(jd), p, w);
    }
    return p;
  }
  // sample times: dense where segments are short
  sampleTimes(t0 = this.t0, t1 = this.t1) {
    const out = [];
    for (const s of this.segs) {
      const a = Math.max(s.t0, t0), b = Math.min(s.t1, t1);
      if (b <= a) continue;
      const n = Math.max(8, Math.min(1500, Math.round(s.samples || 60)));
      for (let k = 0; k < n; k++) out.push(a + ((b - a) * k) / n);
    }
    out.push(Math.min(t1, this.t1));
    return out;
  }
}
