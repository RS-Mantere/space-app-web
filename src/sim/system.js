// The simulated Solar System: builds every body from the data tables and evaluates
// positions/orientations at any Julian date.
import { ephemCovers, ephemPhase, ephemState, ephemPath } from './ephem.js';
import { SandboxOrbit } from './sandbox.js';
import {
  AU_KM, DEG, J2000, GM_SUN, GAUSS_K_DEG, v3, jdFromISO, orbitalPosition, orbitalPositionTrue,
  iauBasis, poleFromRaDec, planeBasis, fromPlane, hashRand, moonGeocentric, eqToEcl, toSpherical, sphericalEcl,
} from '../astro/core.js';
import { SUN, PLANETS, PLUTO } from '../data/planets.js';
import { MOONS, MOON_STYLES } from '../data/moons.js';
import { DWARFS, ASTEROIDS, COMETS } from '../data/smallBodies.js';
import { SPACECRAFT, SURFACE } from '../data/spacecraft.js';
import { dispRadius, compRadius, helioDisp, localDisp } from './scale.js';
import { shapeModel } from './shapes.js';
import { MISSIONS } from '../data/missions.js';
import { BUILDERS } from './missions.js';
import { chain } from './blocks.js';
const ALL_BUILDERS = { ...BUILDERS, chain };

const G = 6.674e-20; // km^3 kg^-1 s^-2
const EARTH_MOON_RATIO = 81.30057;
const TWO_PI = Math.PI * 2;
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[^\w]+/g, '');

export class Body {
  constructor(def) {
    Object.assign(this, def);
    this.children = [];
    this.true = [0, 0, 0]; // heliocentric km
    this.disp = [0, 0, 0]; // display units (heliocentric frame)
    this.dispR = 1;
    this.curParent = null;
    this.visible = true;
    this.basis = null;
    this._frame = -1;
  }
}

export class SolarSystem {
  constructor() {
    this.bodies = new Map();
    this.list = [];
    this.frame = 0;
    this.s = 1;
    this.tleLookup = () => null;
    this.build();
  }

  add(def) {
    const b = new Body(def);
    if (this.bodies.has(b.id)) b.id = b.id + '_' + this.list.length;
    this.bodies.set(b.id, b);
    this.list.push(b);
    return b;
  }
  get(id) { return this.bodies.get(id); }

  // ------------------------------------------------------------------ construction
  build() {
    const sun = this.add({ ...SUN, parentId: null, category: 'star' });
    sun.state = () => ({ parent: null, local: [0, 0, 0] });

    for (const p of [...PLANETS, PLUTO]) {
      const b = this.add({ ...p, parentId: 'sun', category: p.type === 'dwarf' ? 'dwarf' : 'planet' });
      b.state = (jd) => ({ parent: sun, local: this.planetHelio(b, jd) });
      b.orbitPath = (jd) => this.planetOrbitPath(b, jd);
    }

    for (const d of DWARFS) this.addSmallBody(d, 'dwarf');
    for (const a of ASTEROIDS) this.addSmallBody(a, 'asteroid');
    for (const c of COMETS) this.addSmallBody(c, c.interstellar ? 'interstellar' : 'comet');

    // moons
    for (const row of MOONS) this.addMoon(row);

    // Earth is offset from the Earth–Moon barycenter
    const earth = this.get('earth');
    const emb = earth.state;
    earth.state = (jd) => {
      const s = emb(jd);
      const m = moonGeocentric(jd);
      return { parent: sun, local: v3.sub(s.local, v3.scale(m, 1 / (EARTH_MOON_RATIO + 1))) };
    };

    for (const sc of SPACECRAFT) this.addSpacecraft(sc);
    for (const su of SURFACE) this.addSurface(su);
    this.addSandbox();
    // historic mission replays: their craft, and the ISS orbit during Demo-2
    for (const m of MISSIONS) {
      if (!m.craft) continue;
      m._w0 = Math.min(...m.craft.map((c) => jdFromISO(c.window[0])));
      m._w1 = Math.max(...m.craft.map((c) => jdFromISO(c.window[1])));
      for (const c of m.craft) this.addMissionCraft(m, c);
      // existing bodies that follow a replay track during the mission (the ISS during Demo-2…)
      const patches = { ...(m.params.patchWindows || {}) };
      if (m.params.issWindow) patches.iss = m.params.issWindow;
      for (const [bid, win] of Object.entries(patches)) {
        const body = this.get(bid);
        if (!body || !body.phaseList) continue;
        const [a, z] = win.map(jdFromISO);
        const ph = body.phaseList.find((x) => (x.start ?? -Infinity) <= a && (x.end ?? Infinity) > a) || body.phaseList[0];
        const i = body.phaseList.indexOf(ph);
        body.phaseList.splice(i, 1, { ...ph, end: a }, { start: a, end: z, replay: m }, { ...ph, start: z });
      }
    }

    for (const b of this.list) {
      const p = b.parentId && this.get(b.parentId);
      if (p) p.children.push(b);
    }
    // compressed-scale radius, relative to the home parent for satellites
    const comp = (b) => {
      if (b.compR !== undefined) return b.compR;
      const p = b.parentId && b.parentId !== 'sun' ? this.get(b.parentId) : null;
      b.compR = p ? compRadius(b.radiusKm, p.radiusKm, comp(p)) : compRadius(b.radiusKm);
      return b.compR;
    };
    this.list.forEach(comp);
    for (const b of this.list) if (b.replay) b.compR0 = b.compR;
    // irregular shape models for small bodies (asteroids, comet nuclei, small moons)
    for (const b of this.list) {
      if (['asteroid', 'comet', 'interstellar', 'moon', 'dwarf'].includes(b.category)) {
        const m = shapeModel(b.id, b.radiusKm, b.shape, b.category);
        if (m) { b.model = m; b.shape = null; }
      }
    }
  }

  planetHelio(b, jd) {
    const T = (jd - J2000) / 36525;
    const e = b.el.map((x, i) => x + b.rate[i] * T);
    const [a, ecc, inc, L, varpi, node] = e;
    const peri = varpi - node;
    const M = (L - varpi) * DEG;
    return v3.scale(orbitalPosition(a, ecc, inc * DEG, node * DEG, peri * DEG, M), AU_KM);
  }
  planetOrbitPath(b, jd) {
    const T = (jd - J2000) / 36525;
    const [a, ecc, inc, , varpi, node] = b.el.map((x, i) => x + b.rate[i] * T);
    return { parent: this.get('sun'), helio: true, pts: ellipse(a, ecc, inc * DEG, node * DEG, (varpi - node) * DEG, 360) };
  }

  // Heliocentric Kepler elements object -> {a(AU), e, i, node, peri (rad), M0 (rad) at jd0, n (rad/day)}
  prepareHelio(def, id) {
    const e = def.e;
    const a = def.a !== undefined ? def.a : def.q / (1 - e);
    const n = (GAUSS_K_DEG / Math.pow(Math.abs(a), 1.5)) * DEG;
    const el = { a, e, i: def.i * DEG, node: def.node * DEG, peri: def.peri * DEG, n, M0: 0, jd0: J2000 };
    if (def.T !== undefined) {
      el.jd0 = jdFromISO(def.T);
      el.M0 = 0;
    } else if (def.M !== undefined) {
      el.jd0 = def.jd || J2000;
      el.M0 = def.M * DEG;
    } else if (def.calib) {
      const jd = jdFromISO(def.calib.date);
      let targetLon;
      if (def.calib.to) {
        const t = this.get(def.calib.to).state(jd).local;
        targetLon = Math.atan2(t[1], t[0]) + (def.calib.offset || 0) * DEG;
      } else targetLon = def.calib.lon * DEG;
      el.jd0 = jd;
      el.M0 = solveForLongitude(el, targetLon);
    } else {
      el.M0 = hashRand(id) * TWO_PI;
    }
    return el;
  }
  helioFromEl(el, jd) {
    const M = el.M0 + el.n * (jd - el.jd0);
    return v3.scale(orbitalPosition(el.a, el.e, el.i, el.node, el.peri, M), AU_KM);
  }
  helioPath(el) {
    if (el.e < 1) return ellipse(el.a, el.e, el.i, el.node, el.peri, el.e > 0.9 ? 720 : 360);
    // hyperbola: limit to r < 60 AU
    const pts = [];
    const p = el.a * (1 - el.e * el.e);
    const nuMax = Math.acos(Math.min(1, Math.max(-1, (p / 60 - 1) / el.e)));
    for (let k = 0; k <= 400; k++) {
      const nu = -nuMax + (2 * nuMax * k) / 400;
      pts.push(orbitalPositionTrue(el.a, el.e, el.i, el.node, el.peri, nu));
    }
    return pts;
  }

  addSmallBody(def, category) {
    const sun = this.get('sun');
    const b = this.add({ ...def, type: category, category, parentId: 'sun' });
    b.el = this.prepareHelio(def, def.id);
    b.state = (jd) => ({ parent: sun, local: this.helioFromEl(b.el, jd) });
    const path = this.helioPath(b.el);
    b.orbitPath = () => ({ parent: sun, helio: true, pts: path, static: true });
    if (!b.style) {
      b.style = category === 'comet' || category === 'interstellar'
        // comet nuclei are among the darkest objects known (albedo ~4%)
        ? { kind: 'rocky', c1: '#3e3a37', c2: '#24211f', c3: '#57514c', scale: 2.5, craters: 0.3, maria: 0.4, boulders: 0.6, relief: 3 }
        : { kind: 'rocky', c1: '#8a8078', c2: '#5a524a', c3: '#a89e94', scale: 2.5, craters: 0.9, maria: 0.3, relief: def.radiusKm < 50 ? 2.5 : 1.5 };
    }
    if (!b.orient) b.rotHours = def.spinHours || 4 + hashRand(def.id, 3) * 20;
    b.orbitColor = category === 'comet' ? '#7fd6c8' : category === 'interstellar' ? '#ff7fd0' : category === 'dwarf' ? '#c8a888' : '#a09080';
    return b;
  }

  addMoon(row) {
    const [name, parentId, radiusKm, aKm, e, iDeg, period, plane, styleKey, extra = {}] = row;
    const parent = this.get(parentId);
    if (!parent) return;
    const id = slug(name) === 'moon' ? 'moon' : slug(name);
    const b = this.add({
      id, name, type: 'moon', category: 'moon', parentId, radiusKm, style: { ...MOON_STYLES[styleKey] },
      shape: extra.shape, desc: extra.desc || `Moon of ${parent.name}.`, locked: !extra.tumble, tumble: extra.tumble,
      periodDays: period, aKm, ecc: e, inc: iDeg, plane,
    });
    b.orbitColor = '#7f8fa8';
    if (extra.lunar) {
      b.state = (jd) => ({ parent, local: moonGeocentric(jd) });
      b.orbitPath = (jd) => {
        const T = (jd - J2000) / 36525;
        const node = (125.0446 - 1934.1363 * T) * DEG;
        const varpi = (83.3532 + 4069.0137 * T) * DEG;
        return { parent, helio: false, pts: ellipse(384400, 0.0549, 5.145 * DEG, node, varpi - node, 360), dynamicDays: 5 };
      };
      return;
    }
    const pole = plane === 'eq' && parent.orient ? poleFromRaDec(parent.orient.ra, parent.orient.dec) : [0, 0, 1];
    const basis = planeBasis(pole);
    const node = (extra.node !== undefined ? extra.node : hashRand(name, 1) * 360) * DEG;
    const peri = (extra.peri !== undefined ? extra.peri : hashRand(name, 2) * 360) * DEG;
    const n = TWO_PI / period;
    let M0, jd0 = J2000;
    if (extra.L0 !== undefined) {
      jd0 = extra.L0jd;
      M0 = extra.L0 * DEG - node - peri;
    } else M0 = hashRand(name, 4) * TWO_PI;
    const el = { a: aKm, e, i: iDeg * DEG, node, peri, M0, jd0, n };
    if (extra.coorbital) {
      const host = this.get(slug(extra.coorbital[0]));
      Object.assign(el, { node: host.el.node, peri: host.el.peri, i: host.el.i, M0: host.el.M0 + extra.coorbital[1] * DEG, jd0: host.el.jd0 });
    }
    b.el = el;
    b.state = (jd) => ({ parent, local: fromPlane(basis, orbitalPosition(el.a, el.e, el.i, el.node, el.peri, el.M0 + el.n * (jd - el.jd0))) });
    const path = ellipse(el.a, el.e, el.i, el.node, el.peri, el.e > 0.3 ? 360 : 240).map((p) => fromPlane(basis, p));
    b.orbitPath = () => ({ parent, helio: false, pts: path, static: true });
  }

  // ------------------------------------------------------------------ spacecraft
  addSpacecraft(def) {
    const b = this.add({ ...def, type: 'spacecraft', category: 'spacecraft', radiusKm: def.sizeKm / 2 });
    b.launchJD = jdFromISO(def.launch);
    b.endJD = def.end ? jdFromISO(def.end) : Infinity;
    // resolve phase time ranges
    let start = b.launchJD;
    b.phaseList = def.phases.map((p) => {
      const end = p.until ? jdFromISO(p.until) : Infinity;
      const ph = { ...p, start, end };
      start = end;
      return ph;
    });
    // home parent for the UI tree
    const p0 = def.phases[def.phases.length - 1];
    b.parentId = p0.orbit ? p0.orbit.parent : p0.surface ? p0.surface.parent : p0.tle ? 'earth' : p0.lagrange ? (p0.lagrange === 'EML2' ? 'moon' : 'earth') : 'sun';
    if (p0.surface) b.parentId = p0.surface.parent;
    b.orbitColor = '#ffd36b';
    b.state = (jd) => this.spacecraftState(b, jd);
    b.orbitPath = (jd) => this.spacecraftPath(b, jd);
    b.visibleAt = (jd) => jd >= b.launchJD && jd < b.endJD;
  }

  // the orbit-sandbox test craft (hidden until the sandbox panel is opened)
  addSandbox() {
    const earth = this.get('earth');
    const b = this.add({
      id: 'sandbox', name: 'Sandbox craft', agency: 'You', kind: 'orbiter', sizeKm: 0.008, type: 'spacecraft', category: 'spacecraft',
      parentId: 'earth', radiusKm: 0.004, status: 'Orbit sandbox', desc: 'Your test spacecraft. Plan burns in the Orbit lab panel.',
    });
    this.sandbox = new SandboxOrbit(earth.radiusKm);
    this.sandbox.reset(J2000);
    b.sandbox = true;
    b.launchJD = -Infinity; b.endJD = Infinity;
    b.phaseList = [{ start: -Infinity, end: Infinity, sandbox: true }];
    b.visibleAt = () => !!this.sandbox.active;
    b.state = (jd) => ({ parent: earth, local: this.sandbox.state(jd).R });
    b.orbitPath = (jd) => {
      const sb = this.sandbox, st = sb.state(jd);
      if (st.landed) return null;
      return { parent: earth, helio: false, pts: SandboxOrbit.path(st.R, st.V, earth.radiusKm), static: true };
    };
  }

  phaseAt(b, jd) {
    if (b.sandbox) { const s = this.sandbox.segAt(jd); return s.phase || (s.phase = { sandbox: true }); }
    let ph = b.phaseList[b.phaseList.length - 1];
    for (const x of b.phaseList) if (jd < x.end) { ph = x; break; }
    // real JPL trajectory where we have one (replay windows still take precedence)
    if (!ph.replay && b.ephem && ephemCovers(b.ephem, jd)) return ephemPhase(b.ephem, jd) || ph;
    return ph;
  }

  refPosition(ref, jd) {
    if (typeof ref === 'string') {
      if (ref.startsWith('L4:') || ref.startsWith('L5:')) {
        const p = this.helioAt(this.get(ref.slice(3)), jd);
        const ang = (ref[1] === '4' ? 60 : -60) * DEG;
        const c = Math.cos(ang), s = Math.sin(ang);
        return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
      }
      return this.helioAt(this.get(ref), jd);
    }
    return sphericalEcl(ref.lon, ref.lat, ref.r * AU_KM);
  }

  cruiseWaypoints(ph) {
    if (!ph._wp) {
      ph._wp = ph.cruise.map(([date, ref, opts]) => {
        const jd = jdFromISO(date);
        return { jd, ref, opts: opts || {}, pos: this.refPosition(ref, jd) };
      });
    }
    return ph._wp;
  }

  cruisePosition(ph, jd) {
    const wp = this.cruiseWaypoints(ph);
    if (jd <= wp[0].jd) return wp[0].pos;
    for (let k = 0; k < wp.length - 1; k++) {
      const a = wp[k], c = wp[k + 1];
      if (jd <= c.jd) {
        const s = (jd - a.jd) / (c.jd - a.jd);
        return interpPolar(a.pos, c.pos, s, c.opts);
      }
    }
    const last = wp[wp.length - 1];
    if (ph.tail) {
      const sph = toSpherical(last.pos);
      const r = sph.r + (ph.tail.speed * AU_KM * (jd - last.jd)) / 365.25;
      return v3.scale(last.pos, r / sph.r);
    }
    return typeof last.ref === 'string' ? this.refPosition(last.ref, jd) : last.pos;
  }

  orbitElements(b, ph) {
    if (ph._el) return ph._el;
    const o = ph.orbit;
    const parent = this.get(o.parent);
    let a = o.aKm, e = o.e || 0;
    if (o.periKm !== undefined) {
      const rp = parent.radiusKm + o.periKm, ra = parent.radiusKm + o.apoKm;
      a = (rp + ra) / 2;
      e = (ra - rp) / (ra + rp);
    }
    const gm = parent.gm || G * (4 / 3) * Math.PI * Math.pow(parent.radiusKm, 3) * 2e12; // 2 g/cm³ guess
    const pole = o.plane === 'eq' && parent.orient ? poleFromRaDec(parent.orient.ra, parent.orient.dec) : [0, 0, 1];
    ph._el = {
      parent, basis: planeBasis(pole), a, e, i: (o.i || 0) * DEG,
      node: (o.node !== undefined ? o.node : hashRand(b.id, 11) * 360) * DEG,
      peri: (o.peri !== undefined ? o.peri : hashRand(b.id, 12) * 360) * DEG,
      M0: hashRand(b.id, 13) * TWO_PI, n: Math.sqrt(gm / (a * a * a)) * 86400,
    };
    return ph._el;
  }

  tleElements(b, ph) {
    const live = this.tleLookup(ph.tle);
    if (live) return live;
    if (!ph._fallback) {
      const f = ph.fallback;
      ph._fallback = makeEarthSatEl({
        a: f.aKm, e: f.e, i: f.i * DEG, raan: hashRand(b.id, 21) * TWO_PI, argp: hashRand(b.id, 22) * TWO_PI,
        M0: hashRand(b.id, 23) * TWO_PI, epochJD: J2000 + 9000,
      });
    }
    return ph._fallback;
  }

  spacecraftState(b, jd) {
    const ph = this.phaseAt(b, jd);
    const sun = this.get('sun');
    if (ph.replay) return this.missionBuild(ph.replay).patch[b.id].state(jd);
    if (ph.ephem) return ephemState(this, b.ephem, jd);
    if (ph.cruise) return { parent: sun, local: this.cruisePosition(ph, jd) };
    if (ph.helio) {
      if (!ph._el) ph._el = this.prepareHelio(ph.helio, b.id);
      return { parent: sun, local: this.helioFromEl(ph._el, jd) };
    }
    if (ph.orbit) {
      const el = this.orbitElements(b, ph);
      const M = el.M0 + el.n * (jd - J2000);
      return { parent: el.parent, local: fromPlane(el.basis, orbitalPosition(el.a, el.e, el.i, el.node, el.peri, M)) };
    }
    if (ph.tle) return { parent: this.get('earth'), local: earthSatPosition(this.tleElements(b, ph), jd) };
    if (ph.lagrange) return this.lagrangeState(ph, jd, 0);
    if (ph.surface) {
      const parent = this.get(ph.surface.parent);
      return { parent, local: this.surfacePoint(parent, ph.surface.lat, ph.surface.lon, jd) };
    }
    return { parent: sun, local: [0, 0, 0] };
  }

  lagrangeState(ph, jd, dPhase) {
    const earth = this.get('earth');
    const phase = TWO_PI * ((jd - J2000) / ph.periodDays + (ph.phase || 0) + dPhase);
    const [ay, az] = ph.ampKm;
    if (ph.lagrange === 'EML2') {
      const moon = this.get('moon');
      const m = moonGeocentric(jd);
      const dir = v3.norm(m);
      const y = v3.norm(v3.cross([0, 0, 1], dir));
      const off = v3.add(v3.scale(dir, 64500), v3.add(v3.scale(y, ay * Math.sin(phase)), [0, 0, az * Math.cos(phase)]));
      return { parent: moon, local: off };
    }
    const eh = earth.state(jd).local;
    const toSun = v3.norm(v3.scale(eh, -1));
    const y = v3.norm(v3.cross([0, 0, 1], toSun));
    const base = ph.lagrange === 'L1' ? v3.scale(toSun, 1.4915e6) : v3.scale(toSun, -1.5015e6);
    const off = v3.add(base, v3.add(v3.scale(y, ay * Math.sin(phase)), [0, 0, az * Math.cos(phase)]));
    return { parent: earth, local: off };
  }

  spacecraftPath(b, jd) {
    const ph = this.phaseAt(b, jd);
    const sun = this.get('sun');
    if (ph.replay) return this.missionBuild(ph.replay).patch[b.id].path(jd);
    if (ph.ephem) return ephemPath(this, b.ephem, jd, AU_KM);
    if (ph.cruise) {
      const wp = this.cruiseWaypoints(ph);
      const t0 = wp[0].jd;
      const t1 = ph.tail ? Math.max(jd, wp[wp.length - 1].jd) : Math.min(ph.end, wp[wp.length - 1].jd);
      const N = 600;
      const pts = [];
      for (let k = 0; k <= N; k++) pts.push(v3.scale(this.cruisePosition(ph, t0 + ((t1 - t0) * k) / N), 1 / AU_KM));
      return { parent: sun, helio: true, pts, dynamicDays: ph.tail ? 30 : 1e9, trajectory: true, t0, t1, phase: ph };
    }
    if (ph.helio) {
      if (!ph._el) ph._el = this.prepareHelio(ph.helio, b.id);
      return { parent: sun, helio: true, pts: this.helioPath(ph._el), static: true };
    }
    if (ph.orbit) {
      const el = this.orbitElements(b, ph);
      return { parent: el.parent, helio: false, pts: ellipse(el.a, el.e, el.i, el.node, el.peri, 240).map((p) => fromPlane(el.basis, p)), static: true };
    }
    if (ph.tle) {
      const el = this.tleElements(b, ph);
      const pts = [];
      for (let k = 0; k <= 180; k++) {
        const M = (k / 180) * TWO_PI;
        pts.push(earthSatPositionAtM(el, jd, M));
      }
      return { parent: this.get('earth'), helio: false, pts, dynamicDays: 0.5 };
    }
    if (ph.lagrange) {
      const pts = [];
      for (let k = 0; k <= 120; k++) pts.push(this.lagrangeState(ph, jd, k / 120 - ((jd - J2000) / ph.periodDays + (ph.phase || 0))).local);
      return { parent: ph.lagrange === 'EML2' ? this.get('moon') : this.get('earth'), helio: false, pts, dynamicDays: ph.lagrange === 'EML2' ? 0.3 : 3 };
    }
    return null;
  }

  // ------------------------------------------------------------------ mission replays
  // Craft of a replayed mission. Trajectories are built on first use (when time enters the
  // mission window or a replay starts), then evaluated like any other body.
  addMissionCraft(m, def) {
    const base = m.params.base || (m.type === 'marsLanding' ? 'mars' : 'earth');
    const b = this.add({
      id: def.id, name: def.name, agency: m.agency, kind: def.kind, sizeKm: def.sizeKm, launch: def.window[0],
      type: 'spacecraft', category: 'spacecraft', radiusKm: def.sizeKm / 2, parentId: base, replay: m,
      status: `${m.name} (replay)`, desc: m.blurb,
    });
    b.launchJD = jdFromISO(def.window[0]);
    b.endJD = jdFromISO(def.window[1]);
    b.phaseList = [{ start: b.launchJD, end: Infinity, mission: m }];
    b.orbitColor = '#7fe0ff';
    const spec = () => (m._built || (this.jd > m._w0 - 0.5 && this.jd < m._w1 + 0.5) ? this.missionBuild(m).craft[def.id] : null);
    b.mspec = spec;
    b.state = (jd) => {
      const c = m._built || (jd > m._w0 - 0.5 && jd < m._w1 + 0.5) ? this.missionBuild(m).craft[def.id] : null;
      if (!c) { const p = this.get(base); return { parent: p, local: [p.radiusKm * 3, 0, 0] }; }
      return c.craft.state(jd);
    };
    b.orbitPath = (jd) => { const c = spec(); return c ? c.craft.path(jd, b.curParent) : null; };
    b.visibleAt = (jd) => {
      if (jd < b.launchJD || jd >= b.endJD) return false;
      const c = spec();
      if (c && c.hidden) for (const [a, z] of c.hidden) if (jd >= a && jd < z) return false;
      return true;
    };
  }

  missionBuild(m) {
    if (!m._built) {
      const out = ALL_BUILDERS[m.type](this, m.params);
      for (const c of Object.values(out.craft)) {
        c.burns = (c.burns || []).map(([a, z, vac]) => [jdFromISO(a), jdFromISO(z), vac]);
        c.attitude = (c.attitude || [[null, 'prograde']]).map(([until, mode]) => [until === null ? Infinity : jdFromISO(until), mode]);
      }
      out.patch = out.patch || {};
      m._built = out;
    }
    return m._built;
  }

  // vehicle stage (model kind and size), engine burn and attitude mode of a replay craft
  replayStatus(b, jd) {
    const c = b.mspec && b.mspec();
    if (!c) return null;
    const st = c.stages.find((x) => jd < x.end) || c.stages[c.stages.length - 1];
    const burn = c.burns.find(([a, z]) => jd >= a && jd < z) || null;
    const att = (c.attitude.find(([until]) => jd < until) || c.attitude[c.attitude.length - 1])[1];
    return { kind: st.kind, size: st.size, burn, att, craft: c.craft };
  }

  // velocity (km/s) of a replay craft relative to its current frame; relative to the rotating
  // ground when low over a planet, so a rocket on the pad points up
  replayVelocity(b, jd, craft) {
    const f = b.curParent;
    const base = this.get(craft.track.base);
    const dt = 0.5 / 86400;
    const rel = (t) => { const g = craft.track.pos(t); return f === base || !f || f.id === 'sun' ? g : v3.sub(g, f.state(t).local); };
    let v = v3.sub(rel(jd + dt), rel(jd - dt));
    if (f && f.orient && b.local) {
      const alt = v3.len(b.local) - f.radiusKm;
      if (alt < 300) {
        const w = (f.orient.Wd * DEG) / 86400;
        const k = 1 - Math.min(1, Math.max(0, (alt - 100) / 200));
        v = v3.sub(v, v3.scale(v3.cross(this.orientation(f, jd).p, b.local), w * k));
      }
    }
    return v;
  }

  addSurface(def) {
    const parent = this.get(def.parent);
    if (!parent) return;
    const b = this.add({ ...def, type: 'surface', category: 'surface', parentId: def.parent, radiusKm: def.sizeKm / 2 });
    b.landedJD = jdFromISO(def.landed);
    b.visibleAt = (jd) => jd >= b.landedJD;
    b.state = (jd) => ({ parent, local: this.surfacePoint(parent, def.lat, def.lon, jd) });
    b.surfaceUp = true;
  }

  surfacePoint(parent, lat, lon, jd) {
    const B = this.orientation(parent, jd);
    const la = lat * DEG, lo = lon * DEG;
    const cl = Math.cos(la);
    // direction in body frame (X = meridian, Y = pole, Z = -east)
    const dx = cl * Math.cos(lo), dy = Math.sin(la), dz = -cl * Math.sin(lo);
    let r = parent.radiusKm;
    if (parent.model) {
      r = parent.radiusKm * parent.model.r(dx, dy, dz);
    } else if (parent.shape) {
      const [ax, ay, az] = shapeAxes(parent.shape);
      r = 1 / Math.sqrt((dx / ax) ** 2 + (dy / ay) ** 2 + (dz / az) ** 2);
    } else if (parent.flattening) {
      const c = 1 - parent.flattening;
      r = parent.radiusKm / Math.sqrt(dx * dx + dz * dz + (dy / c) ** 2);
    }
    // body frame -> ecliptic: X->m, Y->p, Z->m×p = -e
    return [
      r * (dx * B.m[0] + dy * B.p[0] - dz * B.e[0]),
      r * (dx * B.m[1] + dy * B.p[1] - dz * B.e[1]),
      r * (dx * B.m[2] + dy * B.p[2] - dz * B.e[2]),
    ];
  }

  // ------------------------------------------------------------------ orientation
  orientation(b, jd) {
    if (b._oriJD === jd && b._ori) return b._ori;
    if (b.category === 'spacecraft' || b.category === 'surface') return null;
    let B;
    const d = jd - J2000;
    if (b.orient) {
      B = iauBasis(b.orient.ra, b.orient.dec, b.orient.W0 + b.orient.Wd * d);
    } else if (b.locked && b.state) {
      const s = b.state(jd);
      const parent = s.parent;
      const m = v3.norm(v3.scale(s.local, -1));
      let p = parent && parent.orient && b.plane === 'eq' ? poleFromRaDec(parent.orient.ra, parent.orient.dec) : [0, 0, 1];
      if (b.inc > 90) p = v3.scale(p, -1);
      let e = v3.cross(p, m);
      if (v3.len(e) < 1e-9) e = [0, 1, 0];
      e = v3.norm(e);
      p = v3.cross(m, e);
      B = { m, p, e };
    } else {
      const rotH = b.rotHours || 10 + hashRand(b.id, 31) * 20;
      const W = (d * 24 * 360) / rotH;
      const ra = hashRand(b.id, 32) * 360, dec = 90 - Math.acos(1 - 2 * hashRand(b.id, 33)) / DEG;
      B = iauBasis(ra, b.tumble ? dec * Math.sin(d * 0.3) : dec, W);
    }
    b._ori = B;
    b._oriJD = jd;
    return B;
  }

  // ------------------------------------------------------------------ evaluation
  helioAt(b, jd) {
    if (!b) return [0, 0, 0];
    const s = b.state(jd);
    return s.parent ? v3.add(this.helioAt(s.parent, jd), s.local) : s.local;
  }

  update(jd, s) {
    this.frame++;
    this.jd = jd;
    this.s = s;
    for (const b of this.list) {
      b.visible = b.visibleAt ? b.visibleAt(jd) : true;
      if (b.replay && b.visible) {
        const st = this.replayStatus(b, jd);
        if (st) {
          b.status_ = st;
          if (st.size * 0.5 !== b.radiusKm) { b.radiusKm = st.size / 2; b.compR = b.compR0 * Math.pow(st.size / b.sizeKm, 0.6); }
        }
      }
      b.dispR = dispRadius(b.radiusKm, s, b.compR);
    }
    for (const b of this.list) this.evaluate(b);
  }

  evaluate(b) {
    if (b._frame === this.frame) return;
    b._frame = this.frame;
    const st = b.state(this.jd);
    b.curParent = st.parent;
    b.local = st.local;
    if (!st.parent) {
      b.true = st.local;
      b.disp = [0, 0, 0];
    } else {
      this.evaluate(st.parent);
      b.true = v3.add(st.parent.true, st.local);
      const off = st.parent.id === 'sun' ? helioDisp(st.local, this.s) : localDisp(st.local, st.parent.radiusKm, st.parent.dispR, this.s);
      b.disp = v3.add(st.parent.disp, off);
      if (st.alt) {
        // between two frames (e.g. Earth and Moon): blend the display positions, which differ in
        // the compressed scale
        const ap = st.alt.parent;
        this.evaluate(ap);
        const off2 = ap.id === 'sun' ? helioDisp(st.alt.local, this.s) : localDisp(st.alt.local, ap.radiusKm, ap.dispR, this.s);
        b.disp = v3.lerp(b.disp, v3.add(ap.disp, off2), st.w);
        if (st.w > 0.5) { b.curParent = ap; b.local = st.alt.local; }
      }
    }
    b.basis = this.orientation(b, this.jd);
  }

  velocity(b, jd) {
    const dt = 1 / 1440;
    const a = this.helioAt(b, jd - dt), c = this.helioAt(b, jd + dt);
    return v3.scale(v3.sub(c, a), 1 / (2 * dt * 86400));
  }
}

// ---------------------------------------------------------------- helpers
export function shapeAxes(shape) {
  const s = [...shape].sort((a, b) => b - a);
  return [s[0], s[2], s[1]]; // X longest, Y (pole) shortest, Z middle
}

function ellipse(a, e, i, node, peri, N) {
  const pts = [];
  for (let k = 0; k <= N; k++) {
    // sample eccentric anomaly so points cluster where curvature is high
    const E = (k / N) * TWO_PI;
    const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const nu = Math.atan2(yp, xp);
    pts.push(orbitalPositionTrue(a, e, i, node, peri, nu));
  }
  return pts;
}

function solveForLongitude(el, target) {
  const lonAt = (M) => {
    const p = orbitalPosition(el.a, el.e, el.i, el.node, el.peri, M);
    return Math.atan2(p[1], p[0]);
  };
  const diff = (M) => {
    let d = lonAt(M) - target;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    return Math.abs(d);
  };
  let best = 0, bestD = Infinity;
  for (let k = 0; k < 720; k++) {
    const M = (k / 720) * TWO_PI;
    const d = diff(M);
    if (d < bestD) { bestD = d; best = M; }
  }
  let step = TWO_PI / 720;
  for (let it = 0; it < 30; it++) {
    step /= 2;
    for (const M of [best - step, best + step]) {
      const d = diff(M);
      if (d < bestD) { bestD = d; best = M; }
    }
  }
  return best;
}

function interpPolar(p0, p1, s, opts) {
  const a = toSpherical(p0), b = toSpherical(p1);
  let dl = b.lon - a.lon;
  dl = ((dl % TWO_PI) + TWO_PI) % TWO_PI;
  dl += (opts.turns || 0) * TWO_PI;
  const ease = (1 - Math.cos(Math.PI * s)) / 2;
  const r = a.r + (b.r - a.r) * ease + (opts.bulge || 0) * AU_KM * Math.sin(Math.PI * s);
  const lon = a.lon + dl * s;
  const lat = a.lat + (b.lat - a.lat) * s;
  const cb = Math.cos(lat);
  return [r * cb * Math.cos(lon), r * cb * Math.sin(lon), r * Math.sin(lat)];
}

// ---------- Earth satellites (mean elements + J2 secular drift) ----------
const MU_E = 398600.4418, RE = 6378.137, J2 = 1.08263e-3;
export function makeEarthSatEl({ a, e, i, raan, argp, M0, epochJD, n }) {
  if (!n) n = Math.sqrt(MU_E / (a * a * a)) * 86400; // rad/day
  if (!a) a = Math.cbrt(MU_E / Math.pow(n / 86400, 2));
  const p = a * (1 - e * e);
  const k = 1.5 * J2 * (RE / p) ** 2 * n;
  return { a, e, i, raan, argp, M0, epochJD, n, raanDot: -k * Math.cos(i), argpDot: k * (2 - 2.5 * Math.sin(i) ** 2) };
}
export function earthSatPositionAtM(el, jd, M) {
  const dt = jd - el.epochJD;
  const raan = el.raan + el.raanDot * dt, argp = el.argp + el.argpDot * dt;
  return eqToEcl(orbitalPosition(el.a, el.e, el.i, raan, argp, M));
}
export function earthSatPosition(el, jd) {
  return earthSatPositionAtM(el, jd, el.M0 + el.n * (jd - el.epochJD));
}
