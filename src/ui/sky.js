// "What's up tonight": planets and the Moon above the horizon for an observer on Earth, and the
// visible ISS passes over the next nights (from the same live TLE orbit the 3-D view uses).
import { v3 } from '../astro/core.js';

const $ = (id) => document.getElementById(id);
const DEG = Math.PI / 180;
const MIN = 1 / 1440;
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const dirName = (az) => COMPASS[Math.round((((az % 360) + 360) % 360) / 22.5) % 16];
// absolute magnitudes and phase coefficients (mag/deg) for a rough brightness estimate
const PLANETS = {
  mercury: [-0.6, 0.036], venus: [-4.47, 0.013], mars: [-1.52, 0.016], jupiter: [-9.4, 0.005],
  saturn: [-8.88, 0.044], uranus: [-7.19, 0.002], neptune: [-6.87, 0.0],
};
const AU = 149597870.7;

export class SkyTonight {
  constructor(app) {
    this.app = app;
    this.sys = app.system;
    $('sky-btn').onclick = () => this.toggle();
    $('sky-close').onclick = () => this.toggle(false);
    for (const id of ['sky-lat', 'sky-lon']) $(id).onchange = () => this.compute();
    $('sky-geo').onclick = () => {
      if (!navigator.geolocation) return;
      navigator.geolocation.getCurrentPosition((p) => {
        $('sky-lat').value = p.coords.latitude.toFixed(2);
        $('sky-lon').value = p.coords.longitude.toFixed(2);
        this.compute();
      }, () => { $('sky-when').textContent = 'Location not available — enter latitude and longitude.'; });
    };
    try { const s = JSON.parse(localStorage.getItem('sky-loc') || 'null'); if (s) { $('sky-lat').value = s[0]; $('sky-lon').value = s[1]; } } catch { /* storage unavailable */ }
  }

  toggle(on = $('sky').classList.contains('hidden')) {
    $('sky').classList.toggle('hidden', !on);
    document.body.classList.toggle('sky-open', on);
    if (on) this.compute();
  }

  // observer frame (km, ecliptic): position relative to Earth's centre, up / north / east
  observer(jd) {
    const earth = this.sys.get('earth');
    const P = this.sys.surfacePoint(earth, this.lat, this.lon, jd);
    const up = v3.norm(P);
    const pole = this.sys.orientation(earth, jd).p || [0, 0, 1];
    const east = v3.norm(v3.cross(pole, up));
    const north = v3.cross(up, east);
    return { P, up, east, north };
  }

  // altitude / azimuth (deg) of a geocentric vector
  altAz(O, G) {
    const d = v3.norm(v3.sub(G, O.P));
    return { alt: Math.asin(v3.dot(d, O.up)) / DEG, az: Math.atan2(v3.dot(d, O.east), v3.dot(d, O.north)) / DEG };
  }

  geo(b, jd) {
    const sys = this.sys, E = sys.helioAt(sys.get('earth'), jd);
    if (b.id === 'sun') return v3.scale(E, -1);
    if (b.curParent && b.curParent.id === 'earth' || b.parentId === 'earth') {
      const s = b.state(jd);
      if (s.parent && s.parent.id === 'earth') return s.local;
    }
    return v3.sub(sys.helioAt(b, jd), E);
  }

  sunAlt(jd) { return this.altAz(this.observer(jd), this.geo(this.sys.get('sun'), jd)).alt; }

  fmt(jd) {
    const off = Math.round(this.lon / 15);
    const d = new Date((jd - 2440587.5 + off / 24) * 86400000);
    const hh = String(d.getUTCHours()).padStart(2, '0'), mm = String(d.getUTCMinutes()).padStart(2, '0');
    return `${d.toISOString().slice(5, 10)} ${hh}:${mm}`;
  }

  compute() {
    this.lat = +$('sky-lat').value || 0;
    this.lon = +$('sky-lon').value || 0;
    try { localStorage.setItem('sky-loc', JSON.stringify([this.lat, this.lon])); } catch { /* storage unavailable */ }
    const sys = this.sys;
    const jd0 = this.app.jd;
    // the coming night: from the next time the Sun is 12° below the horizon (or now, if it already is)
    let tn = jd0;
    for (let k = 0; k < 24 * 6 && this.sunAlt(tn) > -12; k++) tn += 10 * MIN;
    let te = tn;
    for (let k = 0; k < 24 * 6 && this.sunAlt(te) <= -12; k++) te += 10 * MIN;
    const polar = this.sunAlt(tn) > -12;
    const mid = polar ? jd0 : (tn + te) / 2;
    $('sky-when').textContent = polar
      ? 'No astronomical darkness here in the next day (polar summer) — showing positions now.'
      : `Dark sky ${this.fmt(tn)} – ${this.fmt(te)} (≈ local time, UTC${Math.round(this.lon / 15) >= 0 ? '+' : ''}${Math.round(this.lon / 15)}). Directions are for the middle of the dark hours.`;
    const items = [];
    const E = sys.helioAt(sys.get('earth'), mid);
    for (const id of ['moon', ...Object.keys(PLANETS)]) {
      const b = sys.get(id);
      // highest point during the night
      let best = { alt: -90 };
      for (let t = polar ? jd0 : tn; t <= (polar ? jd0 + 1 : te); t += 15 * MIN) {
        const a = this.altAz(this.observer(t), this.geo(b, t));
        if (a.alt > best.alt) best = { ...a, t };
      }
      const now = this.altAz(this.observer(mid), this.geo(b, mid));
      let mag = null, note = '';
      if (PLANETS[id]) {
        const H = sys.helioAt(b, mid), G = v3.sub(H, E);
        const r = v3.len(H) / AU, d = v3.len(G) / AU;
        const phase = Math.acos(Math.max(-1, Math.min(1, v3.dot(H, G) / (v3.len(H) * v3.len(G))))) / DEG;
        mag = PLANETS[id][0] + 5 * Math.log10(r * d) + (id === 'venus' ? 0.0103 * phase + 5.7e-5 * phase ** 2 + 1.3e-7 * phase ** 3 : PLANETS[id][1] * phase);
        const elong = Math.acos(Math.max(-1, Math.min(1, v3.dot(v3.scale(E, -1), G) / (v3.len(E) * v3.len(G))))) / DEG;
        if (elong < 15) note = `Too close to the Sun (${elong.toFixed(0)}°)`;
        else if (mag > 6) note = 'Binoculars or a telescope needed';
      } else {
        const S = v3.scale(E, -1), M = this.geo(b, mid);
        const elong = Math.acos(v3.dot(v3.norm(S), v3.norm(M))) / DEG;
        const illum = (1 - Math.cos(elong * DEG)) / 2;
        note = `${Math.round(illum * 100)}% lit`;
      }
      items.push({ b, now, best, mag, note });
    }
    items.sort((x, y) => y.best.alt - x.best.alt);
    const row = (it) => {
      const up = it.best.alt > 3 && !/Too close/.test(it.note);
      return `<div class="sky-item" data-id="${it.b.id}" data-t="${it.best.t || mid}" role="button" tabindex="0">
        <span class="s-name">${it.b.name}${it.mag !== null ? ` <span class="hint">mag ${it.mag.toFixed(1)}</span>` : ''}</span>
        <span class="s-alt">${up ? `${it.now.alt > 0 ? `${it.now.alt.toFixed(0)}° ${dirName(it.now.az)}` : 'below'}` : 'not up'}</span>
        <span class="s-note">${up ? `Highest ${it.best.alt.toFixed(0)}° in the ${dirName(it.best.az)} at ${this.fmt(it.best.t)}` : 'Below the horizon tonight'}${it.note ? ' · ' + it.note : ''}</span></div>`;
    };
    const visible = items.filter((i) => i.best.alt > 3 && !/Too close/.test(i.note));
    let html = `<div class="sky-sec">Planets and Moon</div>${visible.map(row).join('') || '<p class="hint">Nothing bright above the horizon tonight.</p>'}`;
    const hidden = items.filter((i) => !visible.includes(i));
    if (hidden.length) html += `<p class="hint">Not visible: ${hidden.map((i) => i.b.name).join(', ')}.</p>`;
    html += `<div class="sky-sec">ISS passes (next 3 days)</div>${this.issPasses(jd0)}`;
    $('sky-list').innerHTML = html;
    $('sky-list').querySelectorAll('.sky-item').forEach((el) => {
      const go = () => { this.app.setJD(+el.dataset.t); this.app.playing = false; this.app.select(sys.get(el.dataset.id)); };
      el.onclick = go;
      el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    });
  }

  // visible passes: ISS above 10°, sunlit, while the observer's sky is dark (Sun below −6°)
  issPasses(jd0) {
    const iss = this.sys.get('iss');
    if (!iss) return '';
    const sun = this.sys.get('sun'), earth = this.sys.get('earth');
    const passes = [];
    let cur = null;
    const step = 30 / 86400;
    for (let t = jd0; t < jd0 + 3; t += step) {
      const O = this.observer(t);
      const G = this.geo(iss, t);
      const a = this.altAz(O, G);
      if (a.alt > 10) {
        if (!cur) cur = { t0: t, az0: a.az, max: a, tMax: t, lit: false, dark: false };
        if (a.alt > cur.max.alt) { cur.max = a; cur.tMax = t; }
        cur.t1 = t; cur.az1 = a.az;
        const sunG = this.geo(sun, t);
        if (!cur.dark && this.altAz(O, sunG).alt < -6) {
          // sunlit: not inside Earth's shadow cylinder
          const s = v3.norm(sunG), along = v3.dot(G, s);
          const perp = v3.len(v3.sub(G, v3.scale(s, along)));
          cur.dark = true;
          cur.lit = along > 0 || perp > earth.radiusKm;
        } else if (cur.dark && !cur.lit) {
          const s = v3.norm(sunG), along = v3.dot(G, s);
          cur.lit = along > 0 || v3.len(v3.sub(G, v3.scale(s, along))) > earth.radiusKm;
        }
      } else if (cur) { passes.push(cur); cur = null; }
    }
    const vis = passes.filter((p) => p.dark && p.lit);
    if (!vis.length) return '<p class="hint">No visible ISS passes from here in the next three days.</p>';
    return vis.slice(0, 8).map((p) => `<div class="sky-item" data-id="iss" data-t="${p.tMax}" role="button" tabindex="0">
      <span class="s-name">${this.fmt(p.t0)}</span><span class="s-alt">max ${p.max.alt.toFixed(0)}°</span>
      <span class="s-note">${dirName(p.az0)} → ${dirName(p.az1)}, about ${Math.max(1, Math.round((p.t1 - p.t0) * 1440))} min</span></div>`).join('');
  }
}
