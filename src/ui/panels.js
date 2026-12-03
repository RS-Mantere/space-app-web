// Object browser, info panel, layer toggles and time controls.
import { AIR, airDensity, plasmaIntensity } from '../render/effects.js';
import { AU_KM, v3, formatJD, dateFromJD, jdFromDate } from '../astro/core.js';
import { SAT_TYPES } from '../render/satellites.js';

const $ = (id) => document.getElementById(id);
const fmt = (x, d = 0) => x.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });

export const SPEEDS = [-31557600, -2629800, -604800, -86400, -3600, -60, -1, 1, 60, 600, 3600, 21600, 86400, 604800, 2629800, 31557600];
export function speedLabel(s) {
  const a = Math.abs(s), sign = s < 0 ? '−' : '';
  const u = a >= 31557600 ? [a / 31557600, 'yr'] : a >= 2629800 ? [a / 2629800, 'mo'] : a >= 604800 ? [a / 604800, 'wk'] : a >= 86400 ? [a / 86400, 'day'] : a >= 3600 ? [a / 3600, 'h'] : a >= 60 ? [a / 60, 'min'] : [a, 's'];
  if (a === 1) return s < 0 ? 'real time, reversed' : 'real time';
  return `${sign}${fmt(u[0], 0)} ${u[1]}/s`;
}

function distStr(km) {
  if (km < 1) return `${fmt(km * 1000, 0)} m`;
  if (km < 1e6) return `${fmt(km, 0)} km`;
  if (km < 0.1 * AU_KM) return `${fmt(km / 1e6, 2)} million km`;
  return `${fmt(km / AU_KM, km > 10 * AU_KM ? 1 : 3)} AU`;
}
function lightTime(km) {
  const s = km / 299792.458;
  if (s < 60) return `${fmt(s, 2)} s`;
  if (s < 3600) return `${fmt(s / 60, 1)} min`;
  if (s < 86400 * 2) return `${fmt(s / 3600, 2)} h`;
  return `${fmt(s / 86400, 1)} days`;
}
const CAT_NAME = { star: 'Star', planet: 'Planet', dwarf: 'Dwarf planet', moon: 'Moon', asteroid: 'Asteroid', comet: 'Comet', interstellar: 'Interstellar object', spacecraft: 'Spacecraft', surface: 'Surface object' };

export class Panels {
  constructor(app) {
    this.app = app;
    this.sys = app.system;
    this.buildTree();
    this.buildToggles();
    this.bindTime();
    $('info-close').onclick = () => $('info').classList.add('hidden');
    $('help-btn').onclick = () => $('help').classList.toggle('hidden');
    $('help-close').onclick = () => $('help').classList.add('hidden');
    $('search').addEventListener('input', () => this.filterTree($('search').value));
    this.lastInfo = 0;
  }

  // ---------------- tree ----------------
  buildTree() {
    const sys = this.sys;
    const tree = $('tree');
    this.treeEls = new Map();
    const item = (b, meta = '') => {
      const el = document.createElement('div');
      el.className = 'item leaf';
      el.innerHTML = `<span>${b.name}</span><span class="meta">${meta}</span>`;
      el.onclick = (e) => { e.preventDefault(); e.stopPropagation(); this.app.select(b); };
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); this.app.select(b); } };
      this.treeEls.set(b.id, el);
      el.dataset.name = b.name.toLowerCase();
      return el;
    };
    const node = (b, kids, meta = '', open = false) => {
      if (!kids.length) return item(b, meta);
      const d = document.createElement('details');
      if (open) d.open = true;
      const s = document.createElement('summary');
      s.innerHTML = `<span>${b.name}</span><span class="meta">${meta}</span>`;
      s.onclick = (e) => { if (e.target.closest('summary') && e.offsetX > 14) { e.preventDefault(); this.app.select(b); d.open = true; } };
      s.dataset.name = b.name.toLowerCase();
      this.treeEls.set(b.id, s);
      d.appendChild(s);
      const k = document.createElement('div');
      k.className = 'kids';
      kids.forEach((c) => k.appendChild(c));
      d.appendChild(k);
      return d;
    };
    const group = (title, children, open = true) => {
      const d = document.createElement('details');
      d.className = 'group';
      d.open = open;
      d.innerHTML = `<summary>${title}</summary>`;
      const k = document.createElement('div');
      children.forEach((c) => k.appendChild(c));
      d.appendChild(k);
      tree.appendChild(d);
    };
    const childrenOf = (b) => {
      const moons = b.children.filter((c) => c.category === 'moon').sort((x, y) => x.aKm - y.aKm);
      const craft = b.children.filter((c) => c.category === 'spacecraft' && !c.replay && !c.sandbox);
      const surf = b.children.filter((c) => c.category === 'surface');
      const out = [];
      if (moons.length) out.push(subgroup(`Moons (${moons.length})`, moons.map((m) => node(m, childrenOf(m)))));
      if (craft.length) out.push(subgroup(`Spacecraft (${craft.length})`, craft.map((c) => item(c))));
      if (surf.length) out.push(subgroup(`Rovers & landers (${surf.length})`, surf.map((c) => item(c, c.kind.startsWith('rover') || c.kind === 'lrv' || c.kind === 'lunokhod' ? 'rover' : c.kind === 'heli' ? 'heli' : 'lander'))));
      return out;
    };
    const subgroup = (title, kids) => {
      const d = document.createElement('details');
      d.innerHTML = `<summary class="meta">${title}</summary>`;
      const k = document.createElement('div');
      k.className = 'kids';
      kids.forEach((c) => k.appendChild(c));
      d.appendChild(k);
      return d;
    };
    const sun = sys.get('sun');
    const planets = sys.list.filter((b) => b.category === 'planet');
    group('Sun & planets', [item(sun), ...planets.map((p) => node(p, childrenOf(p)))]);
    group('Dwarf planets', sys.list.filter((b) => b.category === 'dwarf').map((p) => node(p, childrenOf(p))));
    group('Asteroids & comets', [
      ...sys.list.filter((b) => b.category === 'asteroid').map((p) => node(p, childrenOf(p))),
      ...sys.list.filter((b) => b.category === 'comet' || b.category === 'interstellar').map((p) => node(p, childrenOf(p), p.category === 'interstellar' ? 'interstellar' : '')),
    ], false);
    group('Spacecraft in deep space', sys.list.filter((b) => b.category === 'spacecraft' && !b.replay && b.parentId === 'sun').map((b) => item(b, b.agency)), false);
    const surfParents = [...new Set(sys.list.filter((b) => b.category === 'surface').map((b) => b.parentId))];
    group('Rovers & landers', surfParents.map((pid) => subgroup(sys.get(pid).name, sys.list.filter((b) => b.category === 'surface' && b.parentId === pid).map((b) => item(b, b.landed.slice(0, 4))))), false);
  }

  filterTree(q) {
    q = q.trim().toLowerCase();
    const tree = $('tree');
    tree.querySelectorAll('.item, summary').forEach((el) => {
      if (!el.dataset.name) return;
      const hit = !q || el.dataset.name.includes(q);
      (el.tagName === 'SUMMARY' ? el.parentElement : el).style.display = hit || !q ? '' : 'none';
    });
    if (q) {
      tree.querySelectorAll('details').forEach((d) => (d.open = true));
      // keep parents of hits visible
      tree.querySelectorAll('.item, summary').forEach((el) => {
        if (!el.dataset.name || !el.dataset.name.includes(q)) return;
        let p = el.parentElement;
        while (p && p !== tree) { if (p.tagName === 'DETAILS') p.style.display = ''; p = p.parentElement; }
      });
    }
  }

  markSelected(b) {
    for (const el of this.treeEls.values()) el.classList.remove('sel');
    const el = this.treeEls.get(b.id);
    if (el) {
      el.classList.add('sel');
      let p = el.parentElement;
      while (p && p.id !== 'tree') { if (p.tagName === 'DETAILS') p.open = true; p = p.parentElement; }
      el.scrollIntoView({ block: 'nearest' });
    }
    $('info').classList.remove('hidden');
    this.lastInfo = 0;
  }

  // ---------------- info ----------------
  updateInfo(now) {
    if (now - this.lastInfo < 250) return;
    this.lastInfo = now;
    const b = this.app.focus;
    if (!b || $('info').classList.contains('hidden')) return;
    const sys = this.sys;
    const jd = this.app.jd;
    const earth = sys.get('earth');
    const rows = [];
    const r = (k, v) => rows.push(`<tr><td>${k}</td><td>${v}</td></tr>`);
    const parent = b.curParent;
    if (b.category !== 'star') {
      if (parent && parent.id !== 'sun') r(b.category === 'surface' ? 'Located on' : 'Orbiting', parent.name);
      r('Distance from Sun', distStr(v3.len(b.true)));
      if (b.id !== 'earth') {
        const de = v3.len(v3.sub(b.true, earth.true));
        r('Distance from Earth', distStr(de));
        r('Light time from Earth', lightTime(de));
      }
      if (b.category !== 'surface') {
        const vel = sys.velocity(b, jd);
        r('Heliocentric speed', `${fmt(v3.len(vel), 2)} km/s`);
        if (parent && parent.id !== 'sun') {
          const vp = sys.velocity(parent, jd);
          r(`Speed relative to ${parent.name}`, `${fmt(v3.len(v3.sub(vel, vp)), 3)} km/s`);
        }
      }
    }
    if (b.category === 'spacecraft' || b.category === 'surface') {
      if (b.agency) r('Operator', b.agency);
      if (b.launch) r('Launched', b.launch);
      if (b.landed) r('Landed', b.landed);
      if (b.end) r('Ended', b.end);
      if (b.lat !== undefined) r('Location', `${fmt(Math.abs(b.lat), 2)}° ${b.lat >= 0 ? 'N' : 'S'}, ${fmt(b.lon, 2)}° E`);
      if (b.replay) {
        const rp = this.app.replay.active === b.replay ? document.getElementById('rp-title').textContent : '';
        r('Current phase', rp || 'Reconstructed historic trajectory');
        if (b.status_ && b.status_.burn) r('Engines', 'Burning');
        const fl = b.flight_, A = fl && AIR[fl.par];
        if (A && fl.alt < 120) {
          const q = 0.5 * airDensity(fl.par, fl.alt) * (fl.sp * 1000) ** 2;
          r('Air speed', `${fmt(fl.sp * 1000, 0)} m/s · Mach ${fmt(fl.sp / A.a, 1)}`);
          r('Dynamic pressure', `${fmt(q / 1000, 1)} kPa${q > 20000 && fl.alt < 20 ? ' — near Max Q' : ''}`);
          const heat = plasmaIntensity(fl.par, fl.alt, fl.sp);
          if (heat > 0.05) r('Heating', heat > 0.7 ? 'Peak — plasma blackout' : heat > 0.3 ? 'Strong plasma sheath' : 'Building');
        }
      } else if (b.category === 'spacecraft') {
        const ph = sys.phaseAt(b, jd);
        const cap = (x) => x === '67p' ? 'comet 67P' : x[0].toUpperCase() + x.slice(1);
        const kind = ph.sandbox ? 'Two-body Earth orbit (sandbox)' : ph.ephem ? (ph.ephem.c === 'sun' ? 'Interplanetary cruise (JPL trajectory)' : ph.ephem.tour ? `Orbit around ${cap(ph.ephem.c)} (JPL trajectory)` : `Flyby of ${cap(ph.ephem.c)} (JPL trajectory)`) : ph.cruise ? 'Interplanetary cruise' : ph.orbit ? `Orbit around ${ph.orbit.parent[0].toUpperCase() + ph.orbit.parent.slice(1)}` : ph.tle ? (sys.tleLookup(ph.tle) ? 'Earth orbit (live TLE)' : 'Earth orbit (approx.)') : ph.lagrange ? `${ph.lagrange === 'EML2' ? 'Earth–Moon' : 'Sun–Earth'} ${ph.lagrange.replace('EM', '')} halo orbit` : ph.helio ? 'Heliocentric orbit' : 'On surface';
        r('Current phase', kind);
        if (parent && parent.id !== 'sun' && b.category === 'spacecraft') r('Altitude', distStr(Math.max(0, v3.len(b.local) - parent.radiusKm)));
      }
    } else {
      r('Radius', b.radiusKm >= 1 ? `${fmt(b.radiusKm, 1)} km` : `${fmt(b.radiusKm * 1000, 0)} m`);
      if (b.massKg) r('Mass', `${b.massKg.toExponential(3).replace('e+', ' × 10^')} kg`);
      if (b.periodDays) r('Orbital period', b.periodDays < 2 ? `${fmt(b.periodDays * 24, 2)} h` : `${fmt(b.periodDays, 2)} days`);
      if (b.aKm) r('Semi-major axis', distStr(b.aKm));
      if (b.el && b.el.a && b.category !== 'moon') {
        if (b.el.e < 1) r('Orbital period', `${fmt(Math.pow(Math.abs(b.el.a), 1.5), 2)} years`);
        r('Eccentricity', fmt(b.el.e, 4));
      }
      if (b.category === 'planet' || b.id === 'pluto') {
        const T = (jd - 2451545) / 36525;
        const a = b.el[0] + b.rate[0] * T;
        r('Orbital period', `${fmt(Math.pow(a, 1.5), 3)} years`);
        r('Moons in simulation', String(b.children.filter((c) => c.category === 'moon').length));
      }
    }
    const craft = b.children.filter((c) => !c.replay && !c.sandbox && (c.category === 'spacecraft' || c.category === 'surface'));
    const links = [...b.children.filter((c) => c.category === 'moon').sort((x, y) => y.radiusKm - x.radiusKm).slice(0, 8), ...craft];
    $('info-body').innerHTML = `
      <h2>${b.name}</h2>
      <div class="sub">${CAT_NAME[b.category] || ''}${b.status ? ` · <span class="badge">${b.status}</span>` : ''}</div>
      ${b.desc ? `<p>${b.desc}</p>` : ''}
      <table>${rows.join('')}</table>
      ${links.length ? `<div class="hint">Nearby</div><div class="links">${links.map((c) => `<button data-id="${c.id}">${c.name}</button>`).join('')}</div>` : ''}
      ${b.category === 'surface' && this.app.focus === b ? `<div class="links"><button id="btn-fp">${this.app.cam.firstPerson ? '⤴ Leave eye-level view' : '👁 Eye-level view (G)'}</button></div>` : ''}
      ${parent && parent.id !== 'sun' ? `<div class="links"><button data-id="${parent.id}">↑ ${parent.name}</button></div>` : ''}`;
    $('info-body').querySelectorAll('button[data-id]').forEach((el) => (el.onclick = () => this.app.select(sys.get(el.dataset.id))));
    const fp = $('btn-fp');
    if (fp) fp.onclick = () => this.app.toggleGroundView();
  }

  // ---------------- toggles ----------------
  buildToggles() {
    const T = this.app.sceneMgr.toggles;
    const L = this.app.labels;
    const defs = [
      ['Labels', () => L.enabled, (v) => (L.enabled = v)],
      ['Orbits', () => T.orbits, (v) => (T.orbits = v)],
      ['Moon orbits', () => T.moonOrbits, (v) => (T.moonOrbits = v)],
      ['Small-body orbits', () => T.smallOrbits, (v) => (T.smallOrbits = v)],
      ['Asteroid belt', () => T.asteroids, (v) => (T.asteroids = v)],
      ['Kuiper belt', () => T.kuiper, (v) => (T.kuiper = v)],
      ['Oort cloud', () => T.oort, (v) => (T.oort = v)],
      ['Comets', () => T.comets, (v) => (T.comets = v)],
      ['Spacecraft', () => T.spacecraft, (v) => (T.spacecraft = v)],
      ['Rovers & landers', () => T.surface, (v) => (T.surface = v)],
      ['Earth satellites', () => T.satellites, (v) => (T.satellites = v)],
      ['Stars', () => T.stars, (v) => (T.stars = v)],
      ['Constellations', () => T.constellations, (v) => (T.constellations = v)],
      ['All trajectories', () => T.trajectories === 'all', (v) => (T.trajectories = v ? 'all' : 'selected')],
      ['Auto-rotate', () => this.app.cam.autoRotate, (v) => (this.app.cam.autoRotate = v)],
    ];
    const box = $('toggles');
    this.toggleEls = [];
    for (const [name, get, set] of defs) {
      const l = document.createElement('label');
      const c = document.createElement('input');
      c.type = 'checkbox';
      c.checked = get();
      c.onchange = () => set(c.checked);
      l.append(c, name);
      box.appendChild(l);
      this.toggleEls.push([c, get]);
    }
    const sl = $('scale');
    sl.oninput = () => this.app.setScale(sl.value / 100, true);
  }
  syncToggles() {
    for (const [c, get] of this.toggleEls) c.checked = get();
    $('scale').value = Math.round(this.app.targetS * 100);
    $('scale-hint').textContent = this.app.targetS > 0.99 ? 'Sizes & distances compressed for readability' : this.app.targetS < 0.01 ? 'True scale: real sizes and distances' : 'Blend between true and readable scale';
  }

  satsLoaded(layer) {
    $('sat-count').textContent = `${fmt(layer.total)} objects`;
    $('sat-source').textContent = `Source: ${layer.source}`;
    const box = $('sat-types');
    const T = this.app.sceneMgr.toggles.satTypes;
    box.innerHTML = '';
    for (const t of SAT_TYPES) {
      const n = layer.counts[t.key] || 0;
      if (!n) continue;
      const l = document.createElement('label');
      const c = document.createElement('input');
      c.type = 'checkbox';
      c.checked = T[t.key] !== false;
      c.onchange = () => (T[t.key] = c.checked);
      l.append(c);
      l.insertAdjacentHTML('beforeend', `<span class="sw" style="background:${t.color}"></span>${t.label} <span class="meta hint">${fmt(n)}</span>`);
      box.appendChild(l);
    }
  }

  // ---------------- time ----------------
  bindTime() {
    const app = this.app;
    $('t-play').onclick = () => app.togglePlay();
    $('t-faster').onclick = () => app.changeSpeed(1);
    $('t-slower').onclick = () => app.changeSpeed(-1);
    $('t-now').onclick = () => app.goNow();
    $('t-date').onchange = () => {
      const v = $('t-date').value;
      if (v) app.setJD(jdFromDate(new Date(v + 'Z')));
    };
  }
  updateTime() {
    const app = this.app;
    $('date').textContent = formatJD(app.jd);
    $('speed').textContent = app.playing ? speedLabel(app.speed) : 'paused';
    $('t-play').textContent = app.playing ? '⏸' : '▶';
    if (document.activeElement !== $('t-date')) {
      const d = dateFromJD(app.jd);
      if (!isNaN(d)) $('t-date').value = d.toISOString().slice(0, 16);
    }
  }
}
