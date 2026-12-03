// Real spacecraft trajectories (JPL Horizons state vectors, fetched by scripts/fetchEphem.mjs).
// Each file holds segments with their own centre body; samples are interpolated with cubic
// Hermite splines. Where two segments overlap (heliocentric cruise <-> planet-centred flyby
// window), positions are blended in the heliocentric frame and reported in the planet's frame.
import { v3 } from '../astro/core.js';

const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const TOUR_DAYS = 20; // planet-centred segments longer than this are orbital tours

// TDB − UTC in seconds (TT − TAI = 32.184 s plus the leap seconds so far)
const LEAPS = [[1972, 10], [1972.5, 11], [1973, 12], [1974, 13], [1975, 14], [1976, 15], [1977, 16], [1978, 17], [1979, 18], [1980, 19],
  [1981.5, 20], [1982.5, 21], [1983.5, 22], [1985.5, 23], [1988, 24], [1990, 25], [1991, 26], [1992.5, 27], [1993.5, 28], [1994.5, 29],
  [1996, 30], [1997.5, 31], [1999, 32], [2006, 33], [2009, 34], [2012.5, 35], [2015.5, 36], [2017, 37]];
function tdbMinusUtc(jd) {
  const y = 2000 + (jd - 2451545) / 365.25;
  let n = 10;
  for (const [yy, v] of LEAPS) if (y >= yy) n = v;
  return 32.184 + n;
}

export function prepareEphem(json) {
  const segs = json.segs.map((s, i) => {
    const n = s.t.length;
    const t = new Float64Array(n), d = new Float64Array(s.d);
    for (let k = 0; k < n; k++) { const jt = s.t0 + s.t[k]; t[k] = jt - tdbMinusUtc(jt) / 86400; } // Horizons vectors are in TDB
    for (let k = 0; k < n; k++) for (let j = 3; j < 6; j++) d[k * 6 + j] *= 86400; // km/s -> km/day
    return { i, c: s.c, t, d, start: t[0], end: t[n - 1], tour: s.c !== 'sun' && t[n - 1] - t[0] > TOUR_DAYS };
  });
  return { id: json.id, t0: json.t0, t1: json.t1, segs };
}

// position (km, relative to the segment's centre) at jd
export function segPos(seg, jd) {
  const { t, d } = seg;
  let lo = 0, hi = t.length - 1;
  if (jd <= t[0]) return [d[0], d[1], d[2]];
  if (jd >= t[hi]) return [d[hi * 6], d[hi * 6 + 1], d[hi * 6 + 2]];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m] <= jd) lo = m; else hi = m; }
  const h = t[hi] - t[lo], s = (jd - t[lo]) / h, s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = (s3 - 2 * s2 + s) * h, h01 = -2 * s3 + 3 * s2, h11 = (s3 - s2) * h;
  const a = lo * 6, b = hi * 6;
  return [0, 1, 2].map((k) => h00 * d[a + k] + h10 * d[a + 3 + k] + h01 * d[b + k] + h11 * d[b + 3 + k]);
}

export const ephemCovers = (E, jd) => E && jd >= E.t0 && jd <= E.t1;

// segments containing jd (one, or two in an overlap)
export function segsAt(E, jd) {
  const out = [];
  for (const s of E.segs) if (jd >= s.start && jd <= s.end) out.push(s);
  return out;
}

// the "phase" for the given time: the segment that owns it (the planet-centred one in overlaps)
export function ephemPhase(E, jd) {
  const ss = segsAt(E, jd);
  if (!ss.length) return null;
  const s = ss.find((x) => x.c !== 'sun') || ss[0];
  if (!s.phase) s.phase = { ephem: s, start: s.start, end: s.end };
  return s.phase;
}

export function ephemState(sys, E, jd) {
  const ss = segsAt(E, jd);
  if (!ss.length) return null;
  if (ss.length === 1) return { parent: sys.get(ss[0].c), local: segPos(ss[0], jd) };
  const [a, b] = ss[0].start <= ss[1].start ? ss : [ss[1], ss[0]];
  const helio = (s) => s.c === 'sun' ? segPos(s, jd) : v3.add(sys.helioAt(sys.get(s.c), jd), segPos(s, jd));
  const w = smooth((jd - b.start) / (a.end - b.start));
  const H = v3.add(v3.scale(helio(a), 1 - w), v3.scale(helio(b), w));
  const own = a.c !== 'sun' ? a : b;
  if (own.c === 'sun') return { parent: sys.get('sun'), local: H };
  const P = sys.get(own.c);
  return { parent: P, local: v3.sub(H, sys.helioAt(P, jd)) };
}

// knots of a segment between t0 and t1, each interval split in `sub`
function knotTimes(seg, t0, t1, sub = 3) {
  const out = [t0];
  for (let k = 0; k < seg.t.length - 1; k++) {
    const a = seg.t[k], b = seg.t[k + 1];
    if (b <= t0 || a >= t1) continue;
    for (let j = 1; j <= sub; j++) { const t = a + ((b - a) * j) / sub; if (t > t0 && t < t1) out.push(t); }
  }
  out.push(t1);
  return out;
}

// trajectory line: orbital tours -> a month of the tour around the moon/planet; flyby windows ->
// the flyby itself in the planet's frame; cruise -> the whole heliocentric flight (in AU)
export function ephemPath(sys, E, jd, AU_KM) {
  const ph = ephemPhase(E, jd);
  if (!ph) return null;
  const seg = ph.ephem;
  const mk = (ts, fn, parent, helio, extra = {}) => {
    const t0 = ts[0], t1 = ts[ts.length - 1];
    return { parent, helio, pts: ts.map(fn), ts: ts.map((t) => (t - t0) / (t1 - t0)), trajectory: true, t0, t1, ...extra };
  };
  if (seg.c !== 'sun') {
    const P = sys.get(seg.c);
    const [t0, t1] = seg.tour ? [Math.max(seg.start, jd - 15), Math.min(seg.end, jd + 15)] : [seg.start, seg.end];
    return mk(knotTimes(seg, t0, t1, seg.tour ? 4 : 3), (t) => segPos(seg, t), P, false, seg.tour ? { dynamicDays: 4 } : { static: true });
  }
  // whole heliocentric flight up to the first orbital tour
  const tour = E.segs.find((s) => s.tour);
  const tEnd = tour ? tour.start : E.t1;
  const ts = [];
  for (const s of E.segs) {
    if (s.start >= tEnd) break;
    const k = knotTimes(s, Math.max(s.start, ts.length ? ts[ts.length - 1] : -Infinity), Math.min(s.end, tEnd), s.c === 'sun' ? 2 : 1);
    for (const t of k) if (!ts.length || t > ts[ts.length - 1] + 1e-6) ts.push(t);
  }
  const sun = sys.get('sun');
  return mk(ts, (t) => v3.scale(ephemState(sys, E, t) ? helioOf(sys, E, t) : [0, 0, 0], 1 / AU_KM), sun, true, { static: true });
}

function helioOf(sys, E, jd) {
  const s = ephemState(sys, E, jd);
  return s.parent.id === 'sun' ? s.local : v3.add(sys.helioAt(s.parent, jd), s.local);
}

export async function loadEphemerides(sys, onLoad) {
  const base = import.meta.env.BASE_URL || '/';
  let ids;
  try { ids = await (await fetch(`${base}ephem/index.json`)).json(); } catch { return; }
  for (const id of ids) {
    const b = sys.get(id);
    if (!b) continue;
    try {
      const json = await (await fetch(`${base}ephem/${id}.json`)).json();
      b.ephem = prepareEphem(json);
      // missions that ended on a world (Cassini's plunge, MESSENGER's impact...): the real track
      // knows the end to the second, the catalogue only to the day
      const last = b.ephem.segs[b.ephem.segs.length - 1].end;
      if (isFinite(b.endJD) && Math.abs(last - b.endJD) < 2) b.endJD = last;
      // DART's real track ends on Dimorphos: put our (otherwise unphased) moonlet where it was hit
      if (id === 'dart') alignMoonTo(sys, 'dimorphos', b.ephem, b.endJD);
      onLoad && onLoad(b);
    } catch (e) { console.warn(`ephemeris ${id}:`, e); }
  }
}

// shift a moon's orbital phase so it sits at the end point of a trajectory (an impact)
function alignMoonTo(sys, moonId, E, tHit) {
  const m = sys.get(moonId), last = E.segs[E.segs.length - 1];
  if (!m || !m.el || last.c !== m.parentId) return;
  // the impact is where the track crosses the moonlet's orbit (the UTC timestamp includes the
  // signal light-time); the craft disappears there
  const a = m.el.a;
  // first time inside the orbit radius (1 s scan), then bisect
  let lo = null, hi = null;
  for (let tt = last.start, step = 1 / 86400; tt <= last.end;) {
    const r = v3.len(segPos(last, tt));
    if (r <= a) { hi = tt; break; }
    lo = tt;
    tt += Math.max(1, (r - a) / 30) * step; // can't close faster than 30 km/s
  }
  if (hi === null) return;
  for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (v3.len(segPos(last, mid)) > a) lo = mid; else hi = mid; }
  const t = hi, P = segPos(last, t);
  const craft = sys.list.find((b) => b.ephem === E);
  if (craft) craft.endJD = t;
  const dir = v3.norm(P);
  let best = 0, bd = -2;
  const M0 = m.el.M0;
  for (let k = 0; k < 720; k++) {
    m.el.M0 = M0 + (k / 720) * Math.PI * 2;
    const d = v3.dot(v3.norm(m.state(t).local), dir);
    if (d > bd) { bd = d; best = m.el.M0; }
  }
  m.el.M0 = best;
}
