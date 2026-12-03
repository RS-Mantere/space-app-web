// Trajectory builders for the historic mission replays (data in ../data/missions.js).
// Each builder takes the simulated Solar System and a mission's parameters and returns, per craft,
// a Track (positions relative to a base body), the frames it moves between, its vehicle stages,
// engine burns and attitude modes. Key times that the builder solves for (e.g. the TLI burn,
// placed on the parking-orbit pass that reaches the Moon on the historical date) are returned
// in `times` so the replay script can refer to them.
import { v3, jdFromISO, AU_KM } from '../astro/core.js';
import * as TJ from './trajectory.js';

const { MU } = TJ;
const T = (s) => (typeof s === 'number' ? s : jdFromISO(s));
const SEC = 1 / 86400, MIN = 60 * SEC, HOUR = 3600 * SEC;
const TAU = Math.PI * 2;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

// ------------------------------------------------------------------ craft state & path
export function makeCraft(sys, track, frames = []) {
  const base = sys.get(track.base);
  const fs = frames.map((f) => ({ ...f, body: sys.get(f.id) }));
  const state = (jd) => {
    const g = track.pos(jd);
    for (const f of fs) {
      if (f.id === 'sun') {
        const d = v3.len(g);
        if (d <= f.near) continue;
        const w = TJ.smooth((d - f.near) / (f.far - f.near));
        const alt = { parent: f.body, local: v3.add(g, sys.helioAt(base, jd)) };
        return w >= 1 ? alt : { parent: base, local: g, alt, w };
      }
      const loc = v3.sub(g, f.body.state(jd).local);
      const d = v3.len(loc);
      if (d >= f.far) continue;
      const w = 1 - TJ.smooth((d - f.near) / (f.far - f.near));
      const alt = { parent: f.body, local: loc };
      return w >= 1 ? alt : { parent: base, local: g, alt, w };
    }
    return { parent: base, local: g };
  };
  const frameAt = (jd) => { const s = state(jd); return s.alt && s.w > 0.5 ? s.alt.parent : s.parent; };
  const cache = new Map();
  // trajectory line in the craft's current frame: the whole flight in the base frame, else the
  // part flown in that frame (e.g. the lunar orbits, drawn around the Moon)
  const path = (jd, cur) => {
    const fb = cur || frameAt(jd);
    if (cache.has(fb.id)) return cache.get(fb.id);
    let times = track.sampleTimes();
    if (fb !== base) times = times.filter((t) => frameAt(t) === fb);
    let out = null;
    if (times.length >= 2) {
      const t0 = times[0], t1 = times[times.length - 1];
      const pts = [], ts = [];
      for (const t of times) {
        const g = track.pos(t);
        pts.push(fb === base ? g : fb.id === 'sun' ? v3.scale(v3.add(g, sys.helioAt(base, t)), 1 / AU_KM) : v3.sub(g, fb.state(t).local));
        ts.push((t - t0) / (t1 - t0));
      }
      out = { parent: fb, helio: fb.id === 'sun', pts, ts, static: true, trajectory: true, t0, t1 };
    }
    cache.set(fb.id, out);
    return out;
  };
  return { state, path, frameAt, track };
}

// ------------------------------------------------------------------ helpers
export function latLonOf(sys, body, v, jd) {
  const B = sys.orientation(body, jd);
  const u = v3.norm(v);
  const dx = v3.dot(u, B.m), dy = v3.dot(u, B.p), dz = -v3.dot(u, B.e);
  const lat = (Math.asin(Math.max(-1, Math.min(1, dy))) * 180) / Math.PI;
  const lon = (Math.atan2(-dz, dx) * 180) / Math.PI;
  const R = v3.len(sys.surfacePoint(body, lat, lon, jd));
  return { lat, lon, h: v3.len(v) - R };
}
const wrap180 = (d) => d - 360 * Math.round(d / 360);

// Launch into a parking orbit. With a target direction, the azimuth is solved so the orbit plane
// contains it (the Moon-bound transfer then stays in that plane).
function launch(sys, body, L, targetDir = null) {
  const t0 = T(L.t);
  const mk = (az) => TJ.ascent(sys, body, { lat: L.lat, lon: L.lon, az, t0, T: L.T, h1: L.h1, v1: L.v1 || 7.4, stand: L.stand || 0 });
  const plane = (fn) => {
    const r = fn(fn.t1), r0 = fn(fn.t1 - 2 * SEC);
    const v = v3.scale(v3.sub(r, r0), 0.5);
    return { r, v, h: v3.norm(v3.cross(r, v)) };
  };
  let az = L.az;
  if (targetDir) {
    const g = (a) => v3.dot(plane(mk(a)).h, targetDir);
    const lo = L.azMin ?? 40, hi = L.azMax ?? 120;
    let best = null, bestAbs = Infinity, bestA = az, prev = g(lo);
    for (let a = lo + 1; a <= hi; a++) {
      const cur = g(a);
      if (Math.abs(cur) < bestAbs) { bestAbs = Math.abs(cur); bestA = a; }
      if (Math.sign(cur) !== Math.sign(prev)) {
        const root = TJ.bisect(g, a - 1, a);
        if (best === null || Math.abs(root - L.az) < Math.abs(best - L.az)) best = root;
      }
      prev = cur;
    }
    az = best !== null ? best : bestA;
  }
  const ascent = mk(az);
  const { r, h } = plane(ascent);
  const F = TJ.planeFrame(r, h);
  const R = v3.len(r);
  const n = TJ.meanMotion(MU[body.id], R);
  return { t0, az, ascent, t1: ascent.t1, F, R, n, park: TJ.ring(F, R, [[ascent.t1, 0, n]]) };
}

// Transfer from the parking orbit to point Q at time tB: the burn is placed on the pass nearest
// the historical time whose Kepler time of flight to Q matches.
function transfer(P, Q, tB, tGuess, mu = MU.earth) {
  const rQ = v3.len(Q), aQ = TJ.angleIn(P.F, Q);
  let t = tGuess;
  for (let it = 0; it < 6; it++) {
    const dnu = TJ.solve((d) => TJ.tofFromPeri(mu, P.R, rQ, d), 1.2, 3.135, tB - t);
    t += TJ.wrapPi(aQ - dnu - P.park.angle(t)) / P.n;
  }
  while (t < P.t1 + 20 * MIN) t += TAU / P.n;
  return { t, fn: TJ.conic(mu, P.park(t), Q, t, tB, { periAt: 'start', hint: P.F.h }) };
}

// Earth entry flown over the rotating ground from the entry interface to splashdown. Starts with the
// arriving trajectory's velocity (descent rate, ground speed); the altitude follows a lunar-return
// style glide (peak deceleration, level flight in the upper atmosphere, drogues at 7 km five and a
// half minutes before splashdown, mains at 3 km five minutes before); ground speed decays so the
// range flown equals x0.
export function earthEntry(sys, earth, arrive, { lat, lon, az, tEI, tS, x0, h0 = 122, stand = 0.002, profile = 'capsule' }) {
  const T = (tS - tEI) * 86400;
  const er = TJ.entryRates(sys, earth, arrive, tEI, T, h0, x0);
  const glider = profile === 'glider';
  const hk = glider
    // Space Shuttle: long hypersonic glide, terminal area energy management at 25 km, final approach
    ? [[0, h0], [300, 80], [700, 70], [1300, 55], [T - 480, 25], [T - 240, 10], [T - 60, 0.6], [T, 0]]
    : [[0, h0], [60, 80], [120, 62], [240, 55], [Math.min(360, T - 450), 40], [T - 420, 18], [T - 350, 7.3], [T - 300, 3], [T, 0]];
  const hKnots = [];
  for (const [t, h] of hk) if (t > (hKnots.length ? hKnots[hKnots.length - 1][0] : -1) && (!hKnots.length || h < hKnots[hKnots.length - 1][1])) hKnots.push([t, h]);
  // ground speed v(t) = vh / (1 + t/τ)^2, tapering to ~100 m/s by drogue deployment and to zero at
  // splashdown; τ chosen so the range is x0
  const vh = Math.max(er.vh, (x0 / T) * 1.5), N = 240, tDr = T - 350;
  const taper = glider ? (t) => 1 - 0.985 * TJ.smooth(t / T) : (t) => {
    if (t < tDr - 150) return 1;
    if (t < tDr) { const u = TJ.smooth((t - tDr + 150) / 150); return 1 - u * 0.97; }
    return 0.03 * (1 - (t - tDr) / (T - tDr));
  };
  const range = (tau) => {
    const xs = [0];
    for (let i = 1; i <= N; i++) {
      const t = ((i - 0.5) / N) * T;
      xs.push(xs[i - 1] + ((vh * taper(t)) / (1 + t / tau) ** 2) * (T / N));
    }
    return xs;
  };
  const tauC = TJ.solve((tau) => range(tau)[N], 1, 1e5, x0);
  const xs = range(tauC);
  const xKnots = xs.filter((_, i) => i % 12 === 0).map((x, i) => [(i * 12) / N, x0 - x]);
  return TJ.entry(sys, earth, {
    lat, lon, az, t0: tEI, t1: tS, h0, x0, stand,
    hKnots: hKnots.map(([t, h]) => [t / T, h]), hRate0: er.vr * T,
    xKnots, xRate0: -vh * T,
  });
}

// Return from D (time tD) to a splashdown: Kepler arc to the entry interface, then the entry profile.
export function earthReturn(sys, earth, D, tD, sp, hint) {
  const tS = T(sp.t), tEI = sp.ei ? T(sp.ei) : tS - (sp.eiMin || 14) * MIN;
  const h0 = sp.h0 || 122;
  let x0 = sp.x0 || 2200, az = sp.az ?? 60, fn;
  const Ss = TJ.siteFrame(sys, earth, sp.lat, sp.lon, tEI);
  let nrm = hint;
  const build = () => fn = TJ.lambertArc(MU.earth, D, TJ.groundPoint(Ss, az + 180, x0, h0), tD, tEI, nrm);
  // direction of the entry ground track at the entry interface (great circle toward the site)
  const gcDir = () => v3.norm(v3.sub(TJ.groundPoint(Ss, az + 180, x0 - 1, h0), TJ.groundPoint(Ss, az + 180, x0, h0)));
  const aim = () => {
    for (let it = 0; it < 3; it++) {
      build();
      // heading of the arriving arc at the entry interface
      const EI = fn(tEI), v = v3.sub(fn.v1, TJ.groundVelocity(sys, earth, EI, tEI));
      const U = v3.norm(EI), pole = sys.orientation(earth, tEI).p;
      const E = v3.norm(v3.cross(pole, U)), N = v3.cross(U, E);
      const gc = gcDir();
      const hv = Math.atan2(v3.dot(v, E), v3.dot(v, N)), hg = Math.atan2(v3.dot(gc, E), v3.dot(gc, N));
      az += (TJ.wrapPi(hv - hg) * 180) / Math.PI;
    }
    build();
    const EI = fn(tEI);
    return (Math.asin(v3.dot(v3.norm(EI), v3.norm(fn.v1))) * 180) / Math.PI;
  };
  // entry range chosen so the flight-path angle at the entry interface is the historical one (~ -6.5°)
  const want = sp.fpa ?? -6.5;
  let best = { err: Infinity };
  for (const n of [hint, v3.scale(hint, -1)]) {
    nrm = n; az = sp.az ?? 60;
    for (let x = 600; x <= 6000; x += 200) { x0 = x; const f = aim(); if (Math.abs(f - want) < best.err) best = { err: Math.abs(f - want), x, az, n }; }
  }
  x0 = best.x; az = best.az; nrm = best.n; aim();
  // midcourse correction: the last 12 h are the Kepler arc flown back from an entry state with the
  // historical flight-path angle and heading; the arc from D joins it at tM (blended over ±3 h)
  {
    const EI = fn(tEI), U = v3.norm(EI), pole = sys.orientation(earth, tEI).p;
    const E = v3.norm(v3.cross(pole, U)), N = v3.cross(U, E);
    const vg = TJ.groundVelocity(sys, earth, EI, tEI);
    const vrel0 = v3.sub(fn.v1, vg), sp0 = v3.len(vrel0);
    const g = (want * Math.PI) / 180, a = (az * Math.PI) / 180;
    const gc = gcDir(), H = v3.norm(v3.sub(gc, v3.scale(U, v3.dot(gc, U))));
    const V = v3.add(v3.scale(v3.add(v3.scale(H, Math.cos(g)), v3.scale(U, Math.sin(g))), sp0), vg);
    const back = (jd) => TJ.kepler(MU.earth, EI, V, (jd - tEI) * 86400).r;
    const tM = Math.max(tD + 0.3, tEI - 0.5), bw = Math.min(0.125, (tM - tD) / 3);
    const arc1 = TJ.lambertArc(MU.earth, D, back(tM), tD, tM, nrm);
    const comp = (jd) => {
      if (jd <= tM - bw) return arc1(jd);
      if (jd >= tM + bw) return back(jd);
      return v3.lerp(arc1(jd), back(jd), TJ.smoother((jd - tM + bw) / (2 * bw)));
    };
    comp.v1 = V; comp.v0 = arc1.v0;
    fn = comp;
  }
  const entry = earthEntry(sys, earth, fn, { lat: sp.lat, lon: sp.lon, az, tEI, tS, x0, h0, stand: sp.stand || 0.002, profile: sp.profile });
  return { conic: fn, entry, tEI, tS, az, x0 };
}

// stage list: [[until, kind, sizeKm]] with times resolved
const stages = (list) => list.map(([until, kind, size]) => ({ end: until === null ? Infinity : T(until), kind, size }));

// ------------------------------------------------------------------ Apollo / Artemis
// p: { launch: {t, lat, lon, T, h1, az, stand}, tli, site?, arrive: {t, alt, coast, vinf},
//      orbit?: {tei, alt}, flyby?: true, landing?: {...}, splash: {...}, ids: {csm, lm} }
function lunar(sys, p) {
  const earth = sys.get('earth'), moon = sys.get('moon');
  const Rm = moon.radiusKm;
  const mg = (jd) => moon.state(jd).local;
  const site = p.site || { lat: 0, lon: 0 };
  const tArr = T(p.arrive.t);
  const L = p.landing;
  const tRef = L ? T(L.land) : tArr;
  // retrograde lunar orbit passing westward over the (landing) site
  const S0 = TJ.siteFrame(sys, moon, site.lat, site.lon, tRef);
  const FL = TJ.planeFrame(S0.U, v3.cross(S0.E, S0.U));
  const far = (jd) => TJ.angleIn(FL, mg(jd)); // the Moon's far side, seen from Earth
  const rp = Rm + p.arrive.alt;
  const tB = tArr - (p.arrive.coast || 12) * HOUR;
  let vinf = p.arrive.vinf || 1.0, Hin, P, tli;
  for (let it = 0; it < 3; it++) {
    Hin = TJ.hyperbola(MU.moon, FL, rp, vinf, far(tArr) + (p.arrive.dphi || 0), tArr, mg);
    const Q = Hin(tB);
    P = launch(sys, earth, p.launch, v3.norm(Q));
    tli = transfer(P, Q, tB, T(p.tli));
    vinf = Math.min(1.6, Math.max(0.5, v3.len(v3.sub(TJ.velocity(tli.fn, tB), TJ.velocity(mg, tB, 60)))));
  }
  const fade = (p.arrive.fade || 3) * HOUR;
  const tr = new TJ.Track('earth');
  tr.add(P.t0 - 30 * MIN, P.t1, P.ascent, 0, 90);
  tr.add(P.t1, tli.t, P.park, 0, 140);
  tr.add(tli.t, tB, tli.fn, 0, 260);
  const times = { launch: P.t0, orbit: P.t1, tli: tli.t, arrive: tArr };
  let tD, D, csmRing = null, Hout;
  if (p.flyby) {
    tr.add(tB, tArr + (p.depart?.coast || 12) * HOUR, Hin, fade, 260);
    tD = tArr + (p.depart?.coast || 12) * HOUR;
    D = Hin(tD);
  } else {
    const rL = Rm + (p.orbit.alt || p.arrive.alt);
    const nL = TJ.meanMotion(MU.moon, rL);
    const tTEI = T(p.orbit.tei);
    const knots = [[tArr, far(tArr) + (p.arrive.dphi || 0)]];
    let phiPDI = 0;
    if (L) {
      const Sl = TJ.siteFrame(sys, moon, site.lat, site.lon, T(L.land));
      phiPDI = TJ.angleIn(FL, Sl.U) - (L.rangeKm || 480) / Sl.R;
      knots.push([T(L.pdi), phiPDI - 0.004]);
    }
    knots.push([tTEI, far(tTEI)]);
    csmRing = TJ.ring(FL, rL, TJ.unwrapKnots(nL, knots), mg);
    tr.add(tB, tArr, Hin, fade, 200);
    tr.add(tArr, tTEI, csmRing, 0, Math.min(1500, ((tTEI - tArr) / (TAU / nL)) * 48));
    tD = tTEI + (p.depart?.coast || 12) * HOUR;
    Hout = TJ.hyperbola(MU.moon, FL, rL, p.depart?.vinf || vinf, csmRing.angle(tTEI), tTEI, mg);
    tr.add(tTEI, tD, Hout, 0, 200);
    D = Hout(tD);
    times.tei = tTEI;
  }
  const ret = earthReturn(sys, earth, D, tD, p.splash, P.F.h);
  tr.add(tD, ret.tEI, ret.conic, fade, 260);
  tr.add(ret.tEI, ret.tS, ret.entry, 2 * SEC, 120);
  tr.add(ret.tS, ret.tS + 2, ret.entry, 0, 4);
  Object.assign(times, { ei: ret.tEI, splash: ret.tS });

  const frames = [{ id: 'moon', near: p.moonNear || 20000, far: p.moonFar || 50000 }];
  const out = { times, craft: {} };
  const t = (k, dt = 0) => times[k] + dt;
  const csmStages = p.stages(t);
  out.craft[p.ids.csm] = {
    craft: makeCraft(sys, tr, frames),
    stages: stages(csmStages),
    burns: p.burns(t),
    attitude: [[ret.tEI - 1 * MIN, 'prograde'], [ret.tS - 6 * MIN, 'retro'], [null, 'radial']],
  };

  if (L) {
    const tUnd = T(L.undock), tDOI = T(L.doi), tPDI = T(L.pdi), tLand = T(L.land), tLift = T(L.lift);
    const tDock = T(L.dock), tJett = T(L.jettison);
    const rL = Rm + (p.orbit.alt || p.arrive.alt);
    const range = L.rangeKm || 480, hPDI = 15, stand = 0.0032, stand2 = 0.0052;
    const rLM = (jd) => rL + (Rm + hPDI - rL) * TJ.smooth((jd - tDOI) / (tPDI - tDOI));
    const dLM = (jd) => 0.004 * TJ.smooth((jd - tUnd) / (tPDI - tUnd));
    const coast = (jd) => v3.add(mg(jd), TJ.inPlane(FL, rLM(jd), csmRing.angle(jd) + dLM(jd)));
    const descent = (jd) => {
      const tau = clamp01((jd - tPDI) / (tLand - tPDI));
      const S = TJ.siteFrame(sys, moon, site.lat, site.lon, jd);
      const ang = (range / S.R) * Math.pow(1 - tau, 2);
      const h = hPDI * Math.pow(1 - tau, 1.7) + stand;
      return v3.add(mg(jd), v3.scale(TJ.rotate(S.U, FL.h, -ang), S.R + h));
    };
    const surface = (jd) => { const S = TJ.siteFrame(sys, moon, site.lat, site.lon, jd); return v3.add(mg(jd), v3.scale(S.U, S.R + stand2)); };
    // ascent into a low orbit through the site as it is at liftoff, then rendezvous with the CSM
    const S1 = TJ.siteFrame(sys, moon, site.lat, site.lon, tLift);
    const h1 = v3.norm(v3.cross(S1.E, S1.U));
    const tIns = tLift + 7.2 * MIN;
    const climb = (jd) => {
      const tau = clamp01((jd - tLift) / (tIns - tLift));
      const ang = (330 / S1.R) * Math.pow(tau, 2.2);
      const h = 18 * (1 - Math.pow(1 - tau, 2.5)) * (tau / (tau + 0.03)) * 1.03 + stand2;
      return v3.add(mg(jd), v3.scale(TJ.rotate(S1.U, h1, ang), S1.R + h));
    };
    const F1 = TJ.planeFrame(S1.U, h1);
    const r1 = v3.len(v3.sub(climb(tIns), mg(tIns)));
    const own = TJ.ring(F1, r1, [[tIns, TJ.angleIn(F1, v3.sub(climb(tIns), mg(tIns))), TJ.meanMotion(MU.moon, r1)]]);
    const port = 0.012 / rL;
    const dockRing = TJ.ring(FL, rL, [[tDock, csmRing.angle(tDock) + port], [tDock + 1, csmRing.angle(tDock + 1) + port]]);
    const rend = TJ.ringTransfer(own, dockRing, tIns, tDock, mg);
    const docked = (jd) => v3.add(mg(jd), TJ.inPlane(FL, rL, csmRing.angle(jd) + port + Math.max(0, jd - tJett) * 0.4));
    const lm = new TJ.Track('earth');
    lm.add(tUnd - 1 * HOUR, tPDI, coast, 0, 200);
    lm.add(tPDI, tLand, descent, 20 * SEC, 120);
    lm.add(tLand, tLift, surface, 0, 4);
    lm.add(tLift, tIns, climb, 0, 60);
    lm.add(tIns, tDock, rend, 0, 160);
    lm.add(tDock, tJett + 2 * HOUR, docked, 0, 40);
    Object.assign(times, { undock: tUnd, pdi: tPDI, land: tLand, lift: tLift, dock: tDock, jettison: tJett });
    out.craft[p.ids.lm] = {
      craft: makeCraft(sys, lm, frames),
      stages: stages([[tLand, 'lmfull', 0.0094], [null, 'lmascent', 0.0043]]),
      burns: [[tPDI - 3 * SEC, tLand, 0], [tLift, tIns, 0]],
      hidden: [[-Infinity, tUnd - 2 * MIN], [tLand + 1 * MIN, tLift - 1 * MIN], [tJett + 1 * HOUR, Infinity]],
      attitude: [[null, 'radial']],
    };
  }
  return out;
}

// Artemis I: outbound powered flyby → distant retrograde orbit → return flyby → splashdown
function artemis(sys, p) {
  const earth = sys.get('earth'), moon = sys.get('moon');
  const Rm = moon.radiusKm;
  const mg = (jd) => moon.state(jd).local;
  const tF1 = T(p.flyby1), tF2 = T(p.flyby2), tIn = T(p.droIn), tOut = T(p.droOut);
  const S0 = TJ.siteFrame(sys, moon, 0, 180, tF1);
  const FL = TJ.planeFrame(S0.U, v3.cross(S0.E, S0.U));
  const far = (jd) => TJ.angleIn(FL, mg(jd));
  const tB = tF1 - 1.2;
  let vinf = 0.8, H1, P, tli;
  for (let it = 0; it < 3; it++) {
    H1 = TJ.hyperbola(MU.moon, FL, Rm + 130, vinf, far(tF1), tF1, mg);
    const Q = H1(tB);
    P = launch(sys, earth, p.launch, v3.norm(Q));
    tli = transfer(P, Q, tB, T(p.tli));
    vinf = Math.min(1.4, Math.max(0.4, v3.len(v3.sub(TJ.velocity(tli.fn, tB), TJ.velocity(mg, tB, 60)))));
  }
  // DRO in the rotating Earth–Moon frame: retrograde, half a revolution between insertion and departure
  const tMid = (tIn + tOut) / 2, om = Math.PI / (tOut - tIn), Ax = p.dro.ax, Ay = p.dro.ay;
  const dro = (jd) => {
    const m = mg(jd), x = v3.norm(m);
    const z = v3.norm(v3.cross(m, TJ.velocity(mg, jd, 600)));
    const y = v3.cross(z, x);
    const th = om * (jd - tMid);
    return v3.add(m, v3.add(v3.scale(x, Ax * Math.cos(th)), v3.scale(y, -Ay * Math.sin(th))));
  };
  const H2 = TJ.hyperbola(MU.moon, FL, Rm + 127, 0.38, far(tF2), tF2, mg);
  const tD = tF2 + 1.0;
  const tr = new TJ.Track('earth');
  tr.add(P.t0 - 30 * MIN, P.t1, P.ascent, 0, 90);
  tr.add(P.t1, tli.t, P.park, 0, 140);
  tr.add(tli.t, tB, tli.fn, 0, 260);
  tr.add(tB, tF1 + 0.5, H1, 8 * HOUR, 240);
  tr.add(tF1 + 0.5, tOut, dro, tIn - tF1 - 0.5, 500);
  tr.add(tOut, tD, H2, tF2 - 0.4 - tOut, 400);
  const ret = earthReturn(sys, earth, H2(tD), tD, p.splash, P.F.h);
  tr.add(tD, ret.tEI, ret.conic, 8 * HOUR, 300);
  tr.add(ret.tEI, ret.tS, ret.entry, 2 * SEC, 120);
  tr.add(ret.tS, ret.tS + 2, ret.entry, 0, 4);
  const times = { launch: P.t0, orbit: P.t1, tli: tli.t, ei: ret.tEI, splash: ret.tS };
  const t = (k, dt = 0) => times[k] + dt;
  return {
    times,
    craft: {
      [p.ids.orion]: {
        craft: makeCraft(sys, tr, [{ id: 'moon', near: 110000, far: 150000 }]),
        stages: stages(p.stages(t)),
        burns: p.burns(t),
        attitude: [[ret.tEI - 1 * MIN, 'prograde'], [ret.tS - 6 * MIN, 'retro'], [null, 'radial']],
      },
    },
  };
}

// ------------------------------------------------------------------ SpaceX
// F9 first stage after separation: ballistic arc (apogee hApo) to a landing site, flown over the
// rotating Earth; lat/lon are interpolated from the separation point.
export function boosterReturn(sys, body, asc, tSep, tLand, to, hApo, stand) {
  const s = latLonOf(sys, body, asc(tSep), tSep);
  const ta = 0.38;
  return (jd) => {
    const tau = clamp01((jd - tSep) / (tLand - tSep));
    const a = 1 - Math.pow(1 - tau, 1.8);
    const lat = s.lat + (to.lat - s.lat) * a, lon = s.lon + wrap180(to.lon - s.lon) * a;
    const h = tau < ta ? s.h + (hApo - s.h) * (1 - ((ta - tau) / ta) ** 2) : hApo * Math.pow(1 - ((tau - ta) / (1 - ta)) ** 2, 1.5);
    const S = TJ.siteFrame(sys, body, lat, lon, jd);
    return v3.scale(S.U, S.R + h + stand);
  };
}
export function landingSite(sys, earth, L, P, spec, tLand) {
  if (spec.lat !== undefined) return spec;
  const pt = TJ.groundPoint(TJ.siteFrame(sys, earth, L.lat, L.lon, tLand), P.az, spec.downrange, 0);
  return latLonOf(sys, earth, pt, tLand);
}

// Crew Dragon Demo-2: launch, 19 h chase, docking to the ISS, two months docked, return.
function crewDragon(sys, p) {
  const earth = sys.get('earth');
  const P = launch(sys, earth, p.launch);
  const tDock = T(p.dock), tUnd = T(p.undock), tDeo = T(p.deorbit);
  // the ISS for these weeks: circular orbit in the plane Dragon launched into, leading it so the
  // catch-up takes the historical 19 hours
  const rI = earth.radiusKm + 418, nI = TJ.meanMotion(MU.earth, rI);
  const lead = (P.n - nI) * (tDock - P.t1) - 0.15;
  const iss = TJ.ring(P.F, rI, [[P.t1, lead, nI]]);
  const port = 0.014 / rI;
  const own = TJ.ring(P.F, P.R, [[P.t1, 0, P.n]]);
  const target = TJ.ring(P.F, rI, [[tDock, iss.angle(tDock) + port], [tDock + 1, iss.angle(tDock + 1) + port]]);
  const chase = TJ.ringTransfer(own, target, P.t1, tDock);
  const tSep = tUnd + 2 * HOUR;
  const sepAng = (jd) => iss.angle(jd) + port + 0.03 * TJ.smooth((jd - tUnd) / (tSep - tUnd));
  const sepR = (jd) => rI - 4 * TJ.smooth((jd - tUnd) / (tSep - tUnd));
  const sep = TJ.ring(P.F, sepR, [[tUnd, sepAng(tUnd)], [tSep, sepAng(tSep)], [tSep + 1, sepAng(tSep) + nI * 1.005]]);
  // return: the deorbit orbit passes over the entry interface toward the splashdown point
  const sp = p.splash, tS = T(sp.t), tEI = tS - (sp.eiMin || 13) * MIN;
  const Ss = TJ.siteFrame(sys, earth, sp.lat, sp.lon, tEI);
  const EI = TJ.groundPoint(Ss, sp.az + 180, sp.x0, 120);
  const Fd = TJ.planeFrame(EI, v3.cross(EI, Ss.P));
  const rEI = v3.len(EI);
  const rDe = (jd) => rI - 4 + (rEI - rI + 4) * TJ.smooth((jd - tDeo) / (tEI - tDeo));
  const deo = TJ.ring(Fd, rDe, TJ.unwrapKnots(nI, [[tSep + 3 * HOUR, TJ.angleIn(Fd, sep(tSep + 3 * HOUR))], [tEI, 0]]));
  const plane = TJ.ringTransfer(sep, deo, tSep, tDeo - 30 * MIN);
  // deorbit arc: the Kepler orbit flown back from the entry state (flight-path angle -1.3°, heading
  // along the ground track toward the splashdown point) to the deorbit burn
  const U = v3.norm(EI), vg = TJ.groundVelocity(sys, earth, EI, tEI);
  const gc0 = v3.sub(TJ.groundPoint(Ss, sp.az + 180, sp.x0 - 1, 120), EI);
  const H = v3.norm(v3.sub(gc0, v3.scale(U, v3.dot(gc0, U))));
  const gam = (-1.3 * Math.PI) / 180, aT = (rI - 4 + rEI) / 2;
  const dir = v3.add(v3.scale(H, Math.cos(gam)), v3.scale(U, Math.sin(gam)));
  const spI = Math.sqrt(MU.earth * (2 / rEI - 1 / aT));
  const Vei = v3.add(v3.scale(dir, v3.len(v3.sub(v3.scale(dir, spI), vg))), vg);
  const deoArc = (jd) => TJ.kepler(MU.earth, EI, Vei, (jd - tEI) * 86400).r;
  const entry = earthEntry(sys, earth, deoArc, { lat: sp.lat, lon: sp.lon, az: sp.az, tEI, tS, x0: sp.x0, h0: 120 });
  const tr = new TJ.Track('earth');
  tr.add(P.t0 - 30 * MIN, P.t1, P.ascent, 0, 90);
  tr.add(P.t1, tDock, chase, 0, 600);
  tr.add(tDock, tUnd, (jd) => TJ.inPlane(P.F, rI, iss.angle(jd) + port), 0, 20);
  tr.add(tUnd, tSep, sep, 0, 60);
  tr.add(tSep, tDeo - 30 * MIN, plane, 0, 600);
  tr.add(tDeo - 30 * MIN, tDeo, deo, 0, 60);
  tr.add(tDeo, tEI, deoArc, 11 * MIN, 160);
  tr.add(tEI, tS, entry, 2 * SEC, 120);
  tr.add(tS, tS + 2, entry, 0, 4);
  const issTr = new TJ.Track('earth').add(P.t0 - 2, tUnd + 3, iss, 0, 200);
  // Falcon 9 first stage: separates at 2:36, lands on the drone ship ~540 km downrange
  const tBS = P.t0 + p.booster.sep * SEC, tBL = P.t0 + p.booster.land * SEC;
  const to = landingSite(sys, earth, p.launch, P, p.booster.to, tBL);
  const bTr = new TJ.Track('earth');
  bTr.add(P.t0 - 30 * MIN, tBS, P.ascent, 0, 40);
  bTr.add(tBS, tBL, boosterReturn(sys, earth, P.ascent, tBS, tBL, to, p.booster.apogee, 0.021), 30 * SEC, 120);
  bTr.add(tBL, tBL + 1, boosterReturn(sys, earth, P.ascent, tBS, tBL, to, p.booster.apogee, 0.021), 0, 4);
  const times = { launch: P.t0, orbit: P.t1, dock: tDock, undock: tUnd, deorbit: tDeo, ei: tEI, splash: tS, bsep: tBS, bland: tBL };
  const t = (k, dt = 0) => times[k] + dt;
  return {
    times,
    patch: { iss: makeCraft(sys, issTr) },
    craft: {
      [p.ids.dragon]: {
        craft: makeCraft(sys, tr), stages: stages(p.stages(t)), burns: p.burns(t),
        attitude: [[tDock - 2 * HOUR, 'prograde'], [tUnd + 10 * MIN, 'retro'], [tEI - 1 * MIN, 'prograde'], [tS - 5 * MIN, 'retro'], [null, 'radial']],
      },
      [p.ids.booster]: {
        craft: makeCraft(sys, bTr), stages: stages([[null, 'booster', 0.047]]),
        burns: [[tBS + 2 * SEC, tBS + 50 * SEC, 0], [tBL - 150 * SEC, tBL - 130 * SEC, 0], [tBL - 32 * SEC, tBL, 0]],
        hidden: [[-Infinity, tBS]], attitude: [[null, 'retro']],
      },
    },
  };
}

// Falcon Heavy demo: launch, side boosters fly back to Cape Canaveral, the upper stage coasts and
// sends Starman's Roadster onto a heliocentric orbit reaching beyond Mars.
function falconHeavy(sys, p) {
  const earth = sys.get('earth'), car = sys.get('roadster');
  const P = launch(sys, earth, p.launch);
  const rGeo = (jd) => v3.sub(sys.helioAt(car, jd), sys.helioAt(earth, jd));
  const tE0 = T(p.escape), vinf = p.vinf || 3.3;
  const dir = v3.norm(rGeo(tE0 + 12));
  const e = 1 + (P.R * vinf * vinf) / MU.earth, nuInf = Math.acos(-1 / e);
  const tE = tE0 + TJ.wrapPi(TJ.angleIn(P.F, dir) - nuInf - P.park.angle(tE0)) / P.n;
  const H = TJ.hyperbola(MU.earth, P.F, P.R, vinf, P.park.angle(tE), tE, null);
  const tEnd = T(p.end);
  const tr = new TJ.Track('earth');
  tr.add(P.t0 - 30 * MIN, P.t1, P.ascent, 0, 90);
  tr.add(P.t1, tE, P.park, 0, 300);
  tr.add(tE, tE + 0.25, H, 0, 120);
  tr.add(tE + 0.25, tEnd + 1, rGeo, tEnd - tE - 0.25, 200);
  const times = { launch: P.t0, orbit: P.t1, escape: tE };
  const t = (k, dt = 0) => times[k] + dt;
  const craft = {
    [p.ids.stack]: { craft: makeCraft(sys, tr, [{ id: 'sun', near: 3e6, far: 5e6 }]), stages: stages(p.stages(t)), burns: p.burns(t), attitude: [[null, 'prograde']] },
  };
  const tBS = P.t0 + p.boosters.sep * SEC, tBL = P.t0 + p.boosters.land * SEC;
  for (const [id, to] of p.boosters.sites) {
    const fn = boosterReturn(sys, earth, P.ascent, tBS, tBL, to, p.boosters.apogee, 0.021);
    const b = new TJ.Track('earth');
    b.add(P.t0 - 30 * MIN, tBS, (jd) => v3.add(P.ascent(jd), [0, 0, 0]), 0, 40);
    b.add(tBS, tBL, fn, 30 * SEC, 120);
    b.add(tBL, tBL + 1, fn, 0, 4);
    craft[id] = {
      craft: makeCraft(sys, b), stages: stages([[null, 'sidebooster', 0.047]]),
      burns: [[tBS + 2 * SEC, tBS + 60 * SEC, 0], [tBL - 175 * SEC, tBL - 155 * SEC, 0], [tBL - 30 * SEC, tBL, 0]],
      hidden: [[-Infinity, tBS]], attitude: [[null, 'retro']],
    };
  }
  Object.assign(times, { bsep: tBS, bland: tBL });
  return { times, craft };
}

// ------------------------------------------------------------------ Mars landing
function marsLanding(sys, p) {
  const mars = sys.get('mars');
  const tE = T(p.entry), tL = T(p.land);
  const S = TJ.siteFrame(sys, mars, p.lat, p.lon, tE);
  const x0 = p.x0 || 650, h0 = 125;
  const EI = TJ.groundPoint(S, p.az + 180, x0, h0);
  const F = TJ.planeFrame(EI, v3.cross(EI, S.P));
  const rp = mars.radiusKm + 25, vinf = p.vinf || 2.65;
  const a = MU.mars / (vinf * vinf), e = 1 + rp / a, pp = a * (e * e - 1);
  const nuEI = -Math.acos((pp / v3.len(EI) - 1) / e);
  const q = Math.sqrt((e + 1) / (e - 1));
  const Hh = 2 * Math.atanh(Math.tan(nuEI / 2) / q);
  const M = e * Math.sinh(Hh) - Hh, n = Math.sqrt(MU.mars / (a * a * a));
  const tp = tE - M / n / 86400;
  const hyp = TJ.hyperbola(MU.mars, F, rp, vinf, -nuEI, tp, null);
  const er = TJ.entryRates(sys, mars, hyp, tE, (tL - tE) * 86400, h0, x0);
  const entry = TJ.entry(sys, mars, { lat: p.lat, lon: p.lon, az: p.az, t0: tE, t1: tL, h0, x0, hExp: er.hExp, xExp: er.xExp, stand: 0.0045,
    hKnots: p.hKnots ? p.hKnots.map(([s, h]) => [s / ((tL - tE) * 86400), h * h0 / p.hKnots[0][1]]) : null, hRate0: er.vr * (tL - tE) * 86400 });
  const tr = new TJ.Track('mars');
  tr.add(tE - 3, tE, hyp, 0, 200);
  tr.add(tE, tL, entry, 8 * SEC, 200);
  tr.add(tL, tL + 1, entry, 0, 4);
  const times = { entry: tE, land: tL };
  const t = (k, dt = 0) => times[k] + dt;
  return {
    times,
    craft: {
      [p.ids.edl]: {
        craft: makeCraft(sys, tr), stages: stages(p.stages(t)), burns: p.burns(t),
        hidden: [[tL + 15 * MIN, Infinity]], attitude: [[t('entry', 240), 'retro'], [null, 'radial']],
      },
    },
  };
}

export const BUILDERS = { lunar, artemis, crewDragon, falconHeavy, marsLanding };
