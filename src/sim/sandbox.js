// Orbit sandbox: a test spacecraft around Earth under two-body gravity. Its flight is a list of
// coasting segments, one per executed burn; each segment is an exact Kepler orbit (universal
// variables), so positions are exact at any time and any speed of the clock.
import { v3, eqToEcl } from '../astro/core.js';
import { kepler, MU } from './trajectory.js';

const DAY = 86400;
const mu = MU.earth;
export const EARTH_POLE = eqToEcl([0, 0, 1]);
const EQUINOX = eqToEcl([1, 0, 0]);

export function rotateAbout(v, k, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return v3.add(v3.add(v3.scale(v, c), v3.scale(v3.cross(k, v), s)), v3.scale(k, v3.dot(k, v) * (1 - c)));
}

// classical elements of a state (km, km/s) about Earth; inclination against the equator
export function elements(R, V, radiusKm = 6378.137) {
  const r = v3.len(R), v2 = v3.dot(V, V);
  const H = v3.cross(R, V), h = v3.len(H);
  const E = v3.sub(v3.scale(v3.cross(V, H), 1 / mu), v3.scale(R, 1 / r));
  const e = v3.len(E);
  const energy = v2 / 2 - mu / r;
  const a = Math.abs(energy) > 1e-12 ? -mu / (2 * energy) : Infinity;
  const p = (h * h) / mu;
  const rp = p / (1 + e), ra = e < 1 ? p / (1 - e) : Infinity;
  const inc = Math.acos(Math.max(-1, Math.min(1, v3.dot(H, EARTH_POLE) / h))) * 180 / Math.PI;
  return {
    a, e, rp, ra, inc, h: H, E, energy,
    periAlt: rp - radiusKm, apoAlt: ra - radiusKm,
    period: e < 1 ? 2 * Math.PI * Math.sqrt(a ** 3 / mu) : Infinity, // s
    vEsc: Math.sqrt((2 * mu) / r), v: Math.sqrt(v2), r,
  };
}

export class SandboxOrbit {
  constructor(radiusKm = 6378.137) { this.Re = radiusKm; this.segs = []; this.rev = 0; }

  // circular orbit at altitude alt (km), inclination inc (deg), starting at jd
  reset(jd, alt = 400, inc = 51.6, phase = 0) {
    const r = this.Re + alt;
    const n = EQUINOX;
    const hHat = rotateAbout(EARTH_POLE, n, (inc * Math.PI) / 180);
    const R = v3.scale(rotateAbout(n, hHat, phase), r);
    const V = v3.scale(v3.norm(v3.cross(hHat, R)), Math.sqrt(mu / r));
    this.segs = [{ t0: jd, R, V }];
    this.rev++;
    this.crash = null;
  }

  segAt(jd) {
    let s = this.segs[0];
    for (const x of this.segs) if (x.t0 <= jd) s = x;
    return s;
  }

  // raw Kepler state at jd (may be below ground)
  raw(jd) {
    const s = this.segAt(jd);
    const k = kepler(mu, s.R, s.V, (jd - s.t0) * DAY);
    return { R: k.r, V: k.v };
  }

  // state with ground impact handled: after the first impact the craft rests at the impact point
  state(jd) {
    const s = this.segAt(jd);
    const imp = this.impactTime(s);
    if (imp !== null && jd > imp) return { R: this.raw(imp).R, V: [0, 0, 0], landed: true };
    return { ...this.raw(jd), landed: false };
  }

  // first time the segment's orbit dips below the surface (searched over a few revolutions)
  impactTime(s) {
    if (s._imp !== undefined) return s._imp;
    const el = elements(s.R, s.V, this.Re);
    s._imp = null;
    if (el.rp > this.Re) return null;
    const span = isFinite(el.period) ? el.period : 20 * DAY;
    const N = 600;
    let prev = s.t0;
    for (let k = 1; k <= N; k++) {
      const t = s.t0 + (span / DAY) * (k / N);
      const R = kepler(mu, s.R, s.V, (t - s.t0) * DAY).r;
      if (v3.len(R) < this.Re) {
        let lo = prev, hi = t;
        for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (v3.len(kepler(mu, s.R, s.V, (m - s.t0) * DAY).r) < this.Re) hi = m; else lo = m; }
        s._imp = hi;
        break;
      }
      prev = t;
    }
    return s._imp;
  }

  // local orbital frame at a state: prograde, normal (orbit pole), radial out
  static frame(R, V) {
    const pro = v3.norm(V), nor = v3.norm(v3.cross(R, V));
    return { pro, nor, rad: v3.cross(nor, pro) };
  }

  // state just after a burn of dv = [prograde, normal, radial] (m/s) at jd
  afterBurn(jd, dv) {
    const { R, V } = this.raw(jd);
    const f = SandboxOrbit.frame(R, V);
    const d = v3.add(v3.add(v3.scale(f.pro, dv[0] / 1000), v3.scale(f.nor, dv[1] / 1000)), v3.scale(f.rad, dv[2] / 1000));
    return { R, V: v3.add(V, d) };
  }

  burn(jd, dv) {
    const st = this.afterBurn(jd, dv);
    this.segs = this.segs.filter((s) => s.t0 < jd);
    this.segs.push({ t0: jd, R: st.R, V: st.V });
    this.rev++;
  }

  // points of the conic through (R, V) from t0: one revolution, or 3 days of a hyperbola,
  // stopping at the ground
  static path(R, V, Re, n = 360) {
    const el = elements(R, V, Re);
    const span = isFinite(el.period) ? el.period : 3 * DAY;
    const pts = [];
    for (let k = 0; k <= n; k++) {
      const p = kepler(mu, R, V, (span * k) / n).r;
      pts.push(p);
      if (v3.len(p) < Re) break;
    }
    return pts;
  }

  // ---- manoeuvre helpers (return [prograde, normal, radial] m/s and the burn time) ----
  // time of the next apsis after jd (0 = periapsis, 1 = apoapsis)
  nextApsis(jd, which) {
    const { R, V } = this.raw(jd);
    const el = elements(R, V, this.Re);
    if (!isFinite(el.period)) return null;
    const N = 720;
    let best = null;
    for (let k = 1; k <= N; k++) {
      const t = jd + (el.period / DAY) * (k / N);
      const r = v3.len(this.raw(t).R);
      if (!best || (which ? r > best.r : r < best.r)) best = { t, r };
    }
    return best.t;
  }

  circularizeAt(t) {
    const { R, V } = this.raw(t);
    const f = SandboxOrbit.frame(R, V);
    const r = v3.len(R), vc = Math.sqrt(mu / r);
    // circular velocity: horizontal, in the current orbit plane
    const d = v3.sub(v3.scale(v3.norm(v3.cross(f.nor, v3.norm(R))), vc), V);
    return [v3.dot(d, f.pro) * 1000, v3.dot(d, f.nor) * 1000, v3.dot(d, f.rad) * 1000];
  }

  // prograde burn at t that raises the opposite apsis to radius rTarget (Hohmann first burn)
  raiseTo(t, rTarget) {
    const { R, V } = this.raw(t);
    const r = v3.len(R);
    const a = (r + rTarget) / 2;
    const vNeed = Math.sqrt(mu * (2 / r - 1 / a));
    return [(vNeed - v3.len(V)) * 1000, 0, 0];
  }

  escape(t) {
    const { R, V } = this.raw(t);
    const vEsc = Math.sqrt((2 * mu) / v3.len(R));
    return [(vEsc * 1.02 - v3.len(V)) * 1000, 0, 0];
  }

  // rotate the orbit plane by dInc degrees at t (pure normal-direction change of the velocity)
  planeChange(t, dIncDeg) {
    const { R, V } = this.raw(t);
    const f = SandboxOrbit.frame(R, V);
    const Vn = rotateAbout(V, v3.norm(R), (dIncDeg * Math.PI) / 180);
    const d = v3.sub(Vn, V);
    return [v3.dot(d, f.pro) * 1000, v3.dot(d, f.nor) * 1000, v3.dot(d, f.rad) * 1000];
  }
}
