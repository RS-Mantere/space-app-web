// Mission building blocks: a craft's flight is a list of legs (launch, burns, rendezvous, docking,
// deorbit and entry, Moon transfer and landing, booster return…) chained into one Track. Between
// legs the craft coasts on real two-body (Kepler) orbits about the current centre body, so a mission
// file describes *what* happened and when, and the physics fills in the path.
//
// Mission params for type 'chain':
//   base: body the tracks are relative to (default 'earth')
//   order: craft ids in build order (targets before the craft that dock with them)
//   craft: { id: { legs: [...], stages(t), burns(t)?, attitude?, frames?, hidden? } }
//   patch: { bodyId: craftId }  — an existing body (e.g. Hubble) follows a chain craft's track
// Times in legs are ISO strings, Julian days, or '@key' / '@key+600' (seconds) references to
// times recorded by earlier legs (each leg records its own `key`).
import { v3, jdFromISO } from '../astro/core.js';
import * as TJ from './trajectory.js';
import { makeCraft, earthEntry, earthReturn, boosterReturn, landingSite, latLonOf } from './missions.js';

const { MU } = TJ;
const SEC = 1 / 86400, MIN = 60 * SEC, HOUR = 3600 * SEC, TAU = Math.PI * 2;
const D2R = Math.PI / 180;

export function parseTime(s, times) {
  if (typeof s === 'number') return s;
  const m = /^@([\w.-]+?)([+-]\d+(?:\.\d+)?)?$/.exec(s);
  if (m) {
    if (!(m[1] in times)) throw new Error(`unknown time @${m[1]}`);
    return times[m[1]] + (m[2] ? +m[2] * SEC : 0);
  }
  return jdFromISO(s);
}

// ------------------------------------------------------------------ Kepler arcs with orbit motion
// motion = { h, e1, angle(jd) (continuous, in the plane frame from e1), r(jd) } for ringTransfer
function orbitMotion(mu, R, V, t0, st) {
  const h = v3.norm(v3.cross(R, V));
  const F = TJ.planeFrame(R, h);
  const r0 = v3.len(R), v2 = v3.dot(V, V);
  const a = 1 / (2 / r0 - v2 / mu);
  const ev = v3.sub(v3.scale(R, v2 / mu - 1 / r0), v3.scale(V, v3.dot(R, V) / mu));
  const e = v3.len(ev);
  const r = (jd) => v3.len(st(jd).r);
  if (!(a > 0) || e >= 0.98) {
    // open orbit: angle unwrapped by sampling direction is never needed beyond half a turn
    return { h, e1: F.e1, angle: (jd) => TJ.angleIn(F, st(jd).r), r, a, e, n: 0 };
  }
  const n = Math.sqrt(mu / (a * a * a)); // rad/s
  const om = e > 1e-6 ? TJ.angleIn(F, ev) : 0;
  const nu0 = TJ.wrapPi(-om);
  const E0 = 2 * Math.atan(Math.sqrt((1 - e) / (1 + e)) * Math.tan(nu0 / 2));
  const M0 = E0 - e * Math.sin(E0);
  // true anomaly − mean anomaly stays within (−π, π): unwrap against the mean anomaly
  const angle = (jd) => {
    const M = M0 + n * (jd - t0) * 86400;
    const nu = TJ.angleIn(F, st(jd).r) - om;
    return om + M + TJ.wrapPi(nu - M);
  };
  // time of the periapsis (k = 0) / apoapsis (k = 0.5) pass nearest jd
  const apsis = (jd, half) => {
    const P = TAU / n / 86400;
    const tp = t0 + (-M0 / n) / 86400 + half * P;
    return tp + Math.round((jd - tp) / P) * P;
  };
  return { h, e1: F.e1, angle, r, a, e, n, apsis };
}

function kepArc(sys, base, centre, R, V, t0) {
  const mu = MU[centre];
  const body = sys.get(centre);
  const cp = centre === base ? null : (jd) => body.state(jd).local;
  const st = (jd) => TJ.kepler(mu, R, V, (jd - t0) * 86400);
  const fn = (jd) => (cp ? v3.add(cp(jd), st(jd).r) : st(jd).r);
  fn.state = st;
  fn.centre = centre;
  fn.cp = cp;
  fn.motion = orbitMotion(mu, R, V, t0, st);
  return fn;
}

// ------------------------------------------------------------------ chain builder
export function chain(sys, p) {
  const base = p.base || 'earth';
  const B = sys.get(base);
  const times = {};
  const P = (s) => parseTime(s, times);
  const order = p.order || Object.keys(p.craft);
  const C = {}; // per craft: { tr, seg (open segment), cur, burns, hidden, info }
  for (const id of order) C[id] = { tr: new TJ.Track(base), seg: null, cur: null, burns: [], hidden: [], info: {}, frames: [], arcs: [] };

  const record = (id, key, t) => { if (key) { times[key] = t; } times[`${id}.${key}`] = t; };
  const open = (c, t0, fn, fade = 0, samples = 120) => { close(c, t0); c.seg = { t0, fn, fade, samples }; c.cur = fn; if (fn.motion) c.arcs.push({ t0, fn }); };
  // the orbit (Kepler arc or ring with motion) a craft was on at jd
  const arcAt = (c, jd) => { let a = null; for (const x of c.arcs) if (x.t0 <= jd) a = x.fn; return a || c.arcs[0]?.fn; };
  // motion for any path: its own, or a Kepler orbit fitted to its state at jd
  const motionOf = (c, jd) => {
    if (c.cur.motion) return c.cur;
    const s = stateAt(c, jd);
    return kepArc(sys, base, s.centre, s.R, s.V, jd);
  };
  const close = (c, t1) => { if (c.seg && t1 > c.seg.t0) c.tr.add(c.seg.t0, t1, c.seg.fn, c.seg.fade, c.seg.samples); c.seg = null; };
  const centreOf = (fn) => fn.centre || base;
  const cpos = (centre, jd) => (centre === base ? [0, 0, 0] : sys.get(centre).state(jd).local);
  // relative state (km, km/s) of the current path at jd
  const stateAt = (c, jd, centre = centreOf(c.cur)) => {
    if (c.cur.state && centreOf(c.cur) === centre) { const s = c.cur.state(jd); return { R: s.r, V: s.v, centre }; }
    const rel = (t) => v3.sub(c.cur(t), cpos(centre, t));
    return { R: rel(jd), V: TJ.velocity(rel, jd, 0.5), centre };
  };
  const horiz = (R, V) => { const U = v3.norm(R); const hh = v3.norm(v3.cross(R, V)); return { U, hh, H: v3.cross(hh, U) }; };

  // ---- legs
  const LEG = {
    // ascent from a launch site into orbit (apo: apoapsis altitude, or speed/fpa for suborbital)
    launch(id, c, L) {
      const t0 = P(L.t);
      const mk = (az) => TJ.ascent(sys, B, { lat: L.lat, lon: L.lon, az, t0, T: L.T, h1: L.h1, v1: L.v1 || 7.4, stand: L.stand || 0, hExp: L.hExp, xExp: L.xExp });
      const normalOf = (fn) => { const r = fn(fn.t1), r0 = fn(fn.t1 - 2 * SEC); return v3.norm(v3.cross(r, v3.sub(r, r0))); };
      let az = L.az;
      if (L.plane) {
        // match the orbital plane of another craft (its launch plane)
        const nT = C[L.plane].info.normal;
        let best = -2;
        for (let a = L.azMin ?? 20; a <= (L.azMax ?? 160); a += 0.5) { const d = v3.dot(normalOf(mk(a)), nT); if (d > best) { best = d; az = a; } }
        for (let a = az - 0.5; a <= az + 0.5; a += 0.02) { const d = v3.dot(normalOf(mk(a)), nT); if (d > best) { best = d; az = a; } }
      }
      const asc = mk(az), t1 = asc.t1;
      const r = asc(t1), rr = v3.len(r);
      const vA = TJ.velocity(asc, t1 - 1 * SEC);
      const U = v3.norm(r), H = v3.norm(v3.sub(vA, v3.scale(U, v3.dot(vA, U))));
      let V;
      if (L.speed) V = v3.scale(v3.add(v3.scale(H, Math.cos((L.fpa || 0) * D2R)), v3.scale(U, Math.sin((L.fpa || 0) * D2R))), L.speed);
      else {
        const ra = L.apo !== undefined ? B.radiusKm + L.apo : rr;
        V = v3.scale(H, Math.sqrt(MU[base] * (2 / rr - 2 / (rr + ra))));
      }
      open(c, t0 - (L.pre ?? 30) * MIN, asc, 0, 90);
      open(c, t1, kepArc(sys, base, base, r, V, t1), 0, 200);
      Object.assign(c.info, { asc, az, t0, t1, normal: v3.norm(v3.cross(r, V)), F: TJ.planeFrame(r, v3.cross(r, V)), n: c.cur.motion.n * 86400, lat: L.lat, lon: L.lon });
      record(id, L.key || 'launch', t0);
      record(id, L.orbitKey || 'orbit', t1);
    },
    // impulsive burn: circularise, set the opposite apsis, or a Δv (km/s: prograde, normal, radial)
    burn(id, c, Bn) {
      let t = P(Bn.t);
      const m = c.cur.motion;
      if (Bn.at && m && m.apsis) t = m.apsis(t, Bn.at === 'apo' ? 0.5 : 0);
      const s = stateAt(c, t);
      const mu = MU[s.centre], body = sys.get(s.centre);
      const r = v3.len(s.R), { U, hh, H } = horiz(s.R, s.V);
      let V;
      if (Bn.circ) V = v3.scale(H, Math.sqrt(mu / r));
      else if (Bn.apo !== undefined || Bn.peri !== undefined) {
        const other = body.radiusKm + (Bn.apo ?? Bn.peri);
        V = v3.scale(H, Math.sqrt(mu * (2 / r - 2 / (r + other))));
      } else {
        const [pro = 0, nor = 0, rad = 0] = Bn.dv || [];
        V = v3.add(s.V, v3.add(v3.scale(v3.norm(s.V), pro), v3.add(v3.scale(hh, nor), v3.scale(U, rad))));
      }
      open(c, t, kepArc(sys, base, s.centre, s.R, V, t), Bn.fade ? Bn.fade * SEC : 0, Bn.samples || 200);
      const dur = (Bn.dur || 60) * SEC;
      if (Bn.engine !== false) c.burns.push([t - dur / 2, t + dur / 2, Bn.vac ?? 1]);
      record(id, Bn.key, t);
    },
    // passive circular orbit (e.g. Hubble, a space station) in another craft's launch plane, phased so
    // that craft catches up between its orbit insertion and the docking time
    ring(id, c, R) {
      const ch = C[R.plane].info;
      const rT = B.radiusKm + R.alt, nT = TJ.meanMotion(MU[base], rT);
      const tDock = P(R.dock);
      const nC = ch.n;
      const lead = (nC - nT) * (tDock - ch.t1) - (R.slack ?? 0.15);
      const ring = TJ.ring(ch.F, rT, [[ch.t1, lead, nT]]);
      open(c, P(R.from || ch.t0) - 1, ring, 0, 200);
      c.info.normal = ch.normal;
    },
    // follow another craft (docked, or carried inside it) with an optional offset (km, along-track)
    follow(id, c, F) {
      const tgt = C[F.target];
      const t0 = P(F.t || F.from);
      const off = F.offset || 0;
      const fn = (jd) => {
        const p = tgt.tr.pos(jd);
        if (!off) return p;
        const v = v3.norm(v3.sub(tgt.tr.pos(jd + SEC), tgt.tr.pos(jd - SEC)));
        return v3.add(p, v3.scale(v, off));
      };
      open(c, t0, fn, (F.fade || 0) * SEC, F.samples || 60);
      c.info.followed = F.target;
      record(id, F.key, t0);
    },
    // phasing chase and docking: from the current orbit onto the target's orbit (plus a port offset)
    rendezvous(id, c, R) {
      const tgt = C[R.target];
      const t0 = R.from ? P(R.from) : c.seg.t0, t1 = P(R.t);
      const tA = arcAt(tgt, t1);
      const tm = tA.motion;
      const own = motionOf(c, t0).motion;
      const centre = centreOf(tA);
      const port = (R.offset ?? 0.012) / tm.r(t1);
      const dockM = { h: tm.h, e1: tm.e1, angle: (jd) => tm.angle(jd) + port, r: tm.r };
      const Fd = TJ.planeFrame(tm.e1, tm.h);
      const cp = centre === base ? null : (jd) => sys.get(centre).state(jd).local;
      const trans = TJ.ringTransfer({ motion: own }, { motion: dockM }, t0, t1, cp);
      const docked = (jd) => { const q = TJ.inPlane(Fd, tm.r(jd), dockM.angle(jd)); return cp ? v3.add(cp(jd), q) : q; };
      open(c, t0, trans, 0, R.samples || 600);
      open(c, t1, docked, 0, 40);
      c.cur.centre = centre;
      record(id, R.key || 'dock', t1);
    },
    // separation from a docked/carrying craft with a small Δv (km/s: prograde, normal, radial)
    undock(id, c, U) {
      const t = P(U.t);
      const s = stateAt(c, t, U.centre || centreOf(c.cur));
      const [pro = -0.0004, nor = 0, rad = 0.0002] = U.dv || [];
      const { U: up, hh } = horiz(s.R, s.V);
      const V = v3.add(s.V, v3.add(v3.scale(v3.norm(s.V), pro), v3.add(v3.scale(hh, nor), v3.scale(up, rad))));
      open(c, t, kepArc(sys, base, s.centre, s.R, V, t), 0, 200);
      record(id, U.key || 'undock', t);
    },
    // deorbit burn, then entry to a splashdown / landing (profile 'capsule' or 'glider')
    deorbit(id, c, D) {
      const tB = P(D.t), sp = D.splash || D.landing;
      const tS = P(sp.t), tEI = sp.ei ? P(sp.ei) : tS - (sp.eiMin || 13) * MIN;
      const h0 = sp.h0 || 120, x0 = sp.x0 || 1800;
      const Ss = TJ.siteFrame(sys, B, sp.lat, sp.lon, tEI);
      const EI = TJ.groundPoint(Ss, sp.az + 180, x0, h0), rEI = v3.len(EI);
      const U = v3.norm(EI), vg = TJ.groundVelocity(sys, B, EI, tEI);
      const gc0 = v3.sub(TJ.groundPoint(Ss, sp.az + 180, x0 - 1, h0), EI);
      const H = v3.norm(v3.sub(gc0, v3.scale(U, v3.dot(gc0, U))));
      const gam = (D.fpa ?? -1.3) * D2R;
      const rB = v3.len(stateAt(c, tB).R), aT = (rB + rEI) / 2;
      const dir = v3.add(v3.scale(H, Math.cos(gam)), v3.scale(U, Math.sin(gam)));
      const spI = Math.sqrt(MU[base] * (2 / rEI - 1 / aT));
      const Vei = v3.add(v3.scale(dir, v3.len(v3.sub(v3.scale(dir, spI), vg))), vg);
      const back = kepArc(sys, base, base, EI, Vei, tEI);
      const entry = earthEntry(sys, B, back, { lat: sp.lat, lon: sp.lon, az: sp.az, tEI, tS, x0, h0, stand: sp.stand ?? 0.002, profile: D.profile });
      const dur = (D.dur || 300) * SEC;
      // two-body orbits keep a fixed plane, the real ones precess: drift onto the deorbit orbit over a
      // few revolutions before the burn
      const tBl = tB - (D.blend ?? 6) * HOUR;
      const own = motionOf(c, tBl);
      open(c, tBl, TJ.ringTransfer(own, back, tBl, tB - dur / 2), 0, 500);
      open(c, tB - dur / 2, back, dur, 160);
      open(c, tEI, entry, 2 * SEC, 160);
      open(c, tS, entry, 0, 4);
      if (D.engine !== false) c.burns.push([tB - dur / 2, tB + dur / 2, 1]);
      record(id, D.key || 'deorbit', tB); record(id, 'ei', tEI); record(id, sp.key || 'splash', tS);
      c.info.ended = tS;
    },
    // unpowered entry of a suborbital trajectory: entry where the arc crosses h0, flying x0 km downrange
    entry(id, c, E) {
      const tS = P(E.t), h0 = E.h0 || 120, x0 = E.x0 || 2500;
      const arc = c.cur;
      const alt = (jd) => v3.len(arc.state(jd).r) - B.radiusKm;
      // first descending crossing of h0 after the coast starts
      let ta = c.seg.t0 + 1 * MIN, tb = null;
      for (let tt = ta, prev = alt(ta); tt < ta + 0.3; tt += 10 * SEC) {
        const a = alt(tt + 10 * SEC);
        if (a < h0 && a < prev) { tb = tt + 10 * SEC; ta = tt; break; }
        prev = a;
      }
      if (tb === null) throw new Error(`${id}: suborbital arc never comes down`);
      const tEI = TJ.bisect((x) => alt(x) - h0, ta, tb);
      const EI = arc.state(tEI).r;
      const ll = latLonOf(sys, B, EI, tEI);
      const S0 = TJ.siteFrame(sys, B, ll.lat, ll.lon, tEI);
      const v = v3.sub(arc.state(tEI).v, TJ.groundVelocity(sys, B, EI, tEI));
      const hd = Math.atan2(v3.dot(v, S0.E), v3.dot(v, S0.N)) / D2R;
      const site = latLonOf(sys, B, TJ.groundPoint(S0, hd, x0, 0), tEI);
      const S1 = TJ.siteFrame(sys, B, site.lat, site.lon, tEI);
      const d = v3.sub(EI, S1.P);
      const az = Math.atan2(v3.dot(d, S1.E), v3.dot(d, S1.N)) / D2R + 180;
      const entry = earthEntry(sys, B, arc, { lat: site.lat, lon: site.lon, az, tEI, tS, x0, h0: alt(tEI), stand: E.stand ?? 0.002, profile: E.profile });
      open(c, tEI, entry, 2 * SEC, 160);
      open(c, tS, entry, 0, 4);
      record(id, 'ei', tEI); record(id, E.key || 'splash', tS);
      c.info.ended = tS;
    },
    // first stage flying back to a landing zone, a drone ship or the launch tower
    booster(id, c, Bo) {
      const ch = C[Bo.of].info;
      const tBS = ch.t0 + Bo.sep * SEC, tBL = ch.t0 + Bo.land * SEC;
      const to = Bo.to === 'pad' ? { lat: ch.lat, lon: ch.lon } : landingSite(sys, B, { lat: ch.lat, lon: ch.lon }, { az: ch.az }, Bo.to, tBL);
      const fn = boosterReturn(sys, B, ch.asc, tBS, tBL, to, Bo.apogee, Bo.stand ?? 0.021);
      open(c, ch.t0 - 30 * MIN, ch.asc, 0, 40);
      open(c, tBS, fn, 30 * SEC, 140);
      open(c, tBL, fn, 0, 4);
      c.hidden.push([-Infinity, tBS]);
      c.burns.push([tBS + 2 * SEC, tBS + (Bo.boostback ?? 50) * SEC, 0], [tBL - (Bo.entryBurn ?? 150) * SEC, tBL - ((Bo.entryBurn ?? 150) - 20) * SEC, 0], [tBL - (Bo.landingBurn ?? 30) * SEC, tBL, 0]);
      record(id, Bo.key || 'bsep', tBS); record(id, Bo.landKey || 'bland', tBL);
    },
    // trans-lunar injection at a perigee pass, coast, capture into lunar orbit (periapsis alt, apoapsis apo)
    tli(id, c, L) {
      let t = P(L.t);
      if (c.cur.motion && c.cur.motion.apsis && L.atPerigee !== false) t = c.cur.motion.apsis(t, 0);
      const s = stateAt(c, t, base);
      const tA = P(L.arrive), moon = sys.get('moon'), Rm = moon.radiusKm;
      const mp = (jd) => moon.state(jd).local;
      const vM = TJ.velocity(mp, tA, 60);
      const rp = Rm + L.alt;
      let dir = v3.norm(v3.scale(vM, -1)), arc = null;
      for (let it = 0; it < 4; it++) {
        arc = TJ.lambertArc(MU[base], s.R, v3.add(mp(tA), v3.scale(dir, rp)), t, tA, v3.cross(s.R, s.V));
        const vrel = v3.norm(v3.sub(arc.v1, vM));
        dir = v3.norm(v3.sub(dir, v3.scale(vrel, v3.dot(dir, vrel))));
      }
      const vrel = v3.sub(arc.v1, vM);
      const pole = sys.orientation(moon, tA).p;
      let n = L.orbit === 'equatorial' ? v3.norm(v3.sub(pole, v3.scale(dir, v3.dot(pole, dir)))) : v3.norm(v3.cross(pole, dir));
      if (v3.dot(v3.cross(n, dir), vrel) < 0) n = v3.scale(n, -1);
      const ra = Rm + (L.apo ?? L.alt);
      const Vc = v3.scale(v3.norm(v3.cross(n, dir)), Math.sqrt(MU.moon * (2 / rp - 2 / (rp + ra))));
      open(c, t, arc, 0, 300);
      open(c, tA, kepArc(sys, base, 'moon', v3.scale(dir, rp), Vc, tA), 0, 400);
      c.burns.push([t - (L.dur || 300) * SEC / 2, t + (L.dur || 300) * SEC / 2, 1], [tA - (L.loiDur || 600) * SEC / 2, tA + (L.loiDur || 600) * SEC / 2, 1]);
      record(id, L.key || 'tli', t); record(id, L.arriveKey || 'loi', tA);
      if (!c.frames.length) c.frames.push({ id: 'moon', near: L.near || 30000, far: L.far || 60000 });
    },
    // powered descent from the current lunar orbit to a site, then stay on the surface
    landMoon(id, c, L) {
      const moon = sys.get('moon');
      const tP = P(L.pdi), tL = P(L.land);
      const s = stateAt(c, tP, 'moon');
      const Rp = s.R, hP = v3.len(Rp) - moon.radiusKm;
      const S0 = TJ.siteFrame(sys, moon, L.lat, L.lon, tP);
      const k = v3.norm(v3.cross(S0.U, Rp));
      const ang0 = Math.acos(Math.max(-1, Math.min(1, v3.dot(v3.norm(Rp), S0.U))));
      const sgn = v3.dot(TJ.rotate(S0.U, k, ang0), v3.norm(Rp)) > v3.dot(TJ.rotate(S0.U, k, -ang0), v3.norm(Rp)) ? 1 : -1;
      const stand = L.stand ?? 0.002;
      const mg = (jd) => moon.state(jd).local;
      const descent = (jd) => {
        const tau = Math.min(1, Math.max(0, (jd - tP) / (tL - tP)));
        const S = TJ.siteFrame(sys, moon, L.lat, L.lon, jd);
        const h = hP * Math.pow(1 - tau, 1.7) + stand;
        return v3.add(mg(jd), v3.scale(TJ.rotate(S.U, k, sgn * ang0 * Math.pow(1 - tau, 2)), S.R + h));
      };
      const surface = (jd) => { const S = TJ.siteFrame(sys, moon, L.lat, L.lon, jd); return v3.add(mg(jd), v3.scale(S.U, S.R + stand)); };
      open(c, tP, descent, 20 * SEC, 160);
      open(c, tL, surface, 0, 4);
      c.cur.centre = 'moon';
      c.burns.push([tP - 3 * SEC, tL, 0]);
      Object.assign(c.info, { site: L, tLand: tL });
      record(id, L.key || 'pdi', tP); record(id, L.landKey || 'land', tL);
    },
    // liftoff from the lunar surface into a low orbit, then rendezvous with a craft in lunar orbit
    liftMoon(id, c, L) {
      const moon = sys.get('moon'), mg = (jd) => moon.state(jd).local;
      const site = c.info.site || (c.info.followed && C[c.info.followed].info.site) || L;
      const tLift = P(L.t), tIns = tLift + (L.ascent || 6) * MIN, tDock = P(L.dock);
      const stand = L.stand ?? 0.003;
      const S1 = TJ.siteFrame(sys, moon, site.lat, site.lon, tLift);
      const tgt = C[L.target];
      const tA = arcAt(tgt, tDock);
      const hT = tA ? tA.motion.h : v3.norm(v3.cross(S1.E, S1.U));
      const h1 = v3.norm(v3.sub(hT, v3.scale(S1.U, v3.dot(hT, S1.U))));
      const climb = (jd) => {
        const tau = Math.min(1, Math.max(0, (jd - tLift) / (tIns - tLift)));
        const ang = (300 / S1.R) * Math.pow(tau, 2.2);
        const h = 15 * (1 - Math.pow(1 - tau, 2.5)) * (tau / (tau + 0.03)) * 1.03 + stand;
        return v3.add(mg(jd), v3.scale(TJ.rotate(S1.U, h1, ang), S1.R + h));
      };
      const F1 = TJ.planeFrame(S1.U, h1);
      const r1 = v3.len(v3.sub(climb(tIns), mg(tIns)));
      const ownRing = TJ.ring(F1, r1, [[tIns, TJ.angleIn(F1, v3.sub(climb(tIns), mg(tIns))), TJ.meanMotion(MU.moon, r1)]]);
      const tm = tA.motion;
      const port = (L.offset ?? 0.008) / tm.r(tDock);
      const dockM = { h: tm.h, e1: tm.e1, angle: (jd) => tm.angle(jd) + port, r: tm.r };
      const Fd = TJ.planeFrame(tm.e1, tm.h);
      const rend = TJ.ringTransfer(ownRing, { motion: dockM }, tIns, tDock, mg);
      const docked = (jd) => v3.add(mg(jd), TJ.inPlane(Fd, tm.r(jd), dockM.angle(jd)));
      open(c, tLift, climb, 0, 60);
      open(c, tIns, rend, 0, 300);
      open(c, tDock, docked, 0, 40);
      c.cur.centre = 'moon';
      c.burns.push([tLift, tIns, 0]);
      record(id, L.key || 'lift', tLift); record(id, L.dockKey || 'dock2', tDock);
    },
    // trans-Earth injection from lunar orbit and return to an Earth splashdown / landing
    returnEarth(id, c, R) {
      const tT = P(R.t);
      // leave lunar orbit on a Moon-centred hyperbola, then a Kepler arc about Earth from tD. The
      // Earth conic ignores the Moon, so try a few coasts / excess speeds until it stays clear of both.
      const moon = sys.get('moon'), mg = (jd) => moon.state(jd).local;
      const m = motionOf(c, tT).motion;
      const fade = (R.fade || 3) * HOUR;
      let best = null;
      search: for (const coast of [R.coast || 0.5, 0.5, 0.8, 0.3, 1.2]) for (const vinf of [R.vinf || 0.9, 1.2, 0.7, 1.5]) {
        const tD = tT + coast;
        const Hout = TJ.hyperbola(MU.moon, TJ.planeFrame(m.e1, m.h), m.r(tT), vinf, m.angle(tT), tT, mg);
        const Dp = Hout(tD);
        let ret;
        try { ret = earthReturn(sys, B, Dp, tD, R.splash, R.normal || v3.norm(v3.cross(Dp, TJ.velocity(Hout, tD, 60)))); } catch { continue; }
        let clear = Infinity;
        for (let t = tD; t < ret.tEI - HOUR; t += 0.02) {
          const p = ret.conic(t);
          clear = Math.min(clear, v3.len(v3.sub(p, mg(t))) - moon.radiusKm, v3.len(p) - B.radiusKm - 150);
        }
        if (!best || clear > best.clear) best = { clear, ret, Hout, tD };
        if (clear > 200) break search;
      }
      const { ret, Hout, tD } = best;
      open(c, tT, Hout, 0, 300);
      open(c, tD, ret.conic, fade, 300);
      open(c, ret.tEI, ret.entry, 2 * SEC, 160);
      open(c, ret.tS, ret.entry, 0, 4);
      c.burns.push([tT - (R.dur || 600) * SEC / 2, tT + (R.dur || 600) * SEC / 2, 1]);
      record(id, R.key || 'tei', tT); record(id, 'ei', ret.tEI); record(id, R.splashKey || 'splash', ret.tS);
      c.info.ended = ret.tS;
    },
    // keep the current path until t (no-op marker that can record a time)
    mark(id, c, M) { record(id, M.key, P(M.t)); },
    // hide the craft from t (and optionally until t1)
    hide(id, c, Hd) { c.hidden.push([P(Hd.t), Hd.until ? P(Hd.until) : Infinity]); },
  };

  // launches first (in order), so passive targets can be placed in a launch plane before the
  // craft that chases them is built
  for (const id of order) if (p.craft[id].legs[0].launch) { LEG.launch(id, C[id], p.craft[id].legs[0].launch); C[id].prelaunched = true; }
  // build each craft's legs in order
  for (const id of order) {
    const c = C[id], def = p.craft[id];
    for (const leg of def.legs.slice(c.prelaunched ? 1 : 0)) {
      const [type] = Object.keys(leg).filter((k) => LEG[k]);
      if (!type) throw new Error(`${id}: unknown leg ${JSON.stringify(Object.keys(leg))}`);
      LEG[type](id, c, leg[type]);
    }
    // close the last segment now so later craft can follow / dock with this one
    close(c, (c.info.ended ?? c.seg.t0) + (def.tail ?? 2));
  }
  const out = { times, craft: {}, patch: {} };
  const t = (k, dt = 0) => times[k] + dt;
  for (const id of order) {
    const c = C[id], def = p.craft[id];
    const stagesList = def.stages ? def.stages(t) : [[null, def.kind, def.size]];
    out.craft[id] = {
      craft: makeCraft(sys, c.tr, def.frames || c.frames),
      stages: stagesList.map(([until, kind, size]) => ({ end: until === null ? Infinity : parseTime(until, times), kind, size })),
      burns: [...c.burns, ...(def.burns ? def.burns(t) : [])],
      hidden: [...c.hidden, ...(def.hidden ? def.hidden(t) : [])].map(([a, z]) => [parseTime(a, times), parseTime(z, times)]),
      attitude: def.attitude ? def.attitude(t) : [[null, 'prograde']],
    };
  }
  for (const [bodyId, craftId] of Object.entries(p.patch || {})) out.patch[bodyId] = out.craft[craftId].craft;
  return out;
}
