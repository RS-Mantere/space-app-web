// Historic mission replays: a mission picker and a player that drives the clock, the time rate
// and the camera from a mission's script, with captions and a timeline of its events.
import { MISSIONS } from '../data/missions.js';
import { jdFromISO } from '../astro/core.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function met(days) {
  const sign = days < 0 ? '−' : '+';
  let s = Math.abs(days) * 86400;
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600); s -= h * 3600;
  const m = Math.floor(s / 60); s = Math.floor(s - m * 60);
  const p = (n) => String(n).padStart(2, '0');
  return `T${sign} ${d ? d + 'd ' : ''}${p(h)}:${p(m)}:${p(s)}`;
}

export class Replay {
  constructor(app) {
    this.app = app;
    this.active = null;
    this.idx = -1;
    this.buildPicker();
    $('missions-btn').onclick = () => $('missions').classList.toggle('hidden');
    $('missions-close').onclick = () => $('missions').classList.add('hidden');
    $('rp-exit').onclick = () => this.stop();
    $('rp-play').onclick = () => {
      if (this.done) { this.start(this.active); return; }
      app.playing = !app.playing;
    };
    $('rp-prev').onclick = () => this.jump(this.idx - (this.app.jd - this.ev(this.idx).jd > 3 / 86400 * Math.max(1, app.speed) ? 0 : 1));
    $('rp-next').onclick = () => this.jump(this.idx + 1);
    const scrub = $('rp-scrub');
    scrub.addEventListener('input', () => {
      const m = this.active;
      if (!m) return;
      const x = (scrub.value / 1000) * (m._events.length - 1);
      const i = Math.min(m._events.length - 2, Math.floor(x));
      const a = m._events[i].jd, b = m._events[i + 1].jd;
      this.done = false;
      app.setJD(a + (b - a) * (x - i));
      app.system.update(app.jd, app.s);
    });
  }

  buildPicker() {
    const list = $('mission-list');
    for (const m of MISSIONS) {
      const el = document.createElement('div');
      el.className = 'mission';
      el.innerHTML = `<div class="m-head"><b>${esc(m.name)}</b><span class="meta">${esc(m.agency)} · ${esc(m.date)}</span></div><div class="m-blurb">${esc(m.blurb)}</div>`;
      el.onclick = () => this.start(m);
      list.appendChild(el);
    }
  }

  // event times, resolved against the times the trajectory builder solved for
  resolve(m) {
    const built = m.craft ? this.app.system.missionBuild(m) : null;
    const at = (t, dt = 0) => {
      const base = typeof t === 'string' && t.startsWith('@') ? built.times[t.slice(1)] : jdFromISO(t);
      return base + dt / 86400;
    };
    m._events = m.events.map((e) => ({ ...e, jd: at(e.t, e.dt) })).sort((a, b) => a.jd - b.jd);
    m._end = at(m.end || m._events[m._events.length - 1].t, m.endDt || 60);
    m._events.push({ jd: m._end, title: 'End of replay', text: '', end: true });
    m._t0 = built && built.times.launch ? built.times.launch : m._events[0].jd;
  }
  ev(i) { return this.active._events[Math.max(0, Math.min(this.active._events.length - 1, i))]; }

  start(m) {
    const app = this.app;
    if (!this.active) this.saved = { s: app.targetS, speed: app.speed, speedIndex: app.speedIndex };
    this.resolve(m);
    this.active = m;
    this.done = false;
    this.idx = -1;
    app.sceneMgr.replayMission = m;
    app.setScale(0, true);
    app.setJD(m._events[0].jd);
    app.speed = m._events[0].rate || 1;
    app.playing = true;
    app.system.update(app.jd, app.s);
    $('missions').classList.add('hidden');
    $('replay').classList.remove('hidden');
    document.body.classList.add('replaying');
    $('rp-name').textContent = m.name;
    // timeline ticks, one per event, evenly spaced
    const ticks = $('rp-ticks');
    ticks.innerHTML = '';
    const n = m._events.length - 1;
    m._events.forEach((e, i) => {
      if (e.end) return;
      const t = document.createElement('button');
      t.className = 'tick';
      t.style.left = `${(i / n) * 100}%`;
      t.title = e.title;
      t.onclick = () => this.jump(i);
      ticks.appendChild(t);
    });
    this.update(0);
  }

  stop() {
    const app = this.app;
    if (!this.active) return;
    this.active = null;
    app.sceneMgr.replayMission = null;
    $('replay').classList.add('hidden');
    document.body.classList.remove('replaying');
    const s = this.saved;
    if (s) { app.setScale(s.s); app.speedIndex = s.speedIndex; app.speed = s.speed; }
    app.playing = true;
  }

  jump(i) {
    const m = this.active;
    if (!m) return;
    i = Math.max(0, Math.min(m._events.length - 2, i));
    this.done = false;
    this.app.setJD(m._events[i].jd);
    this.app.speed = m._events[i].rate || this.app.speed;
    this.app.playing = true;
    this.idx = -1;
    this.app.system.update(this.app.jd, this.app.s);
    this.update(0);
  }

  // clock step: never run past the next event (it is applied exactly on time) or the end
  advance(jd, step) {
    const m = this.active;
    if (!m || step <= 0) return jd + step;
    let t = jd + step;
    const next = m._events[this.idx + 1];
    if (next && t > next.jd) t = next.jd;
    return Math.min(t, m._end);
  }

  update(dt) {
    const m = this.active;
    if (!m) return;
    const app = this.app, evs = m._events, jd = app.jd;
    const eps = 1e-9;
    let i = Math.max(0, this.idx);
    while (i + 1 < evs.length && jd >= evs[i + 1].jd - eps) i++;
    while (i > 0 && jd < evs[i].jd - eps) i--;
    if (i !== this.idx) this.apply(i);
    if (evs[i].end || jd >= m._end - eps) {
      if (!this.done) { this.done = true; app.playing = false; }
    } else if (app.playing && dt > 0) {
      // time rate: ease up to the event's rate; slow down smoothly before a slower next event
      let target = this.rate;
      const next = evs[i + 1];
      if (next && next.rate && next.rate < target) target = Math.max(next.rate, Math.min(target, ((next.jd - jd) * 86400) / 1.2));
      if (target < app.speed) app.speed = target;
      else app.speed = Math.exp(Math.log(app.speed) + (Math.log(target) - Math.log(app.speed)) * (1 - Math.exp(-dt * 2.5)));
    }
    // UI
    const n = evs.length - 1;
    const a = evs[Math.min(i, n - 1)], b = evs[Math.min(i + 1, n)];
    const frac = b.jd > a.jd ? Math.min(1, Math.max(0, (jd - a.jd) / (b.jd - a.jd))) : 1;
    if (document.activeElement !== $('rp-scrub')) $('rp-scrub').value = Math.round(((Math.min(i, n - 1) + (i >= n ? 1 : frac)) / n) * 1000);
    $('rp-clock').textContent = met(jd - m._t0);
    $('rp-play').textContent = this.done ? '↻' : app.playing ? '⏸' : '▶';
    $('rp-play').title = this.done ? 'Replay again' : 'Play / pause';
  }

  apply(i) {
    const m = this.active, e = m._events[i];
    this.idx = i;
    if (e.rate) this.rate = e.rate;
    else if (this.rate === undefined) this.rate = 60;
    if (!e.end) {
      $('rp-title').textContent = e.title;
      $('rp-text').textContent = e.text;
      const cap = $('rp-caption');
      cap.classList.remove('fresh'); void cap.offsetWidth; cap.classList.add('fresh');
    } else {
      $('rp-title').textContent = 'End of replay';
      $('rp-text').textContent = 'Press ↻ to watch again, drag the timeline to revisit a moment, or Exit to explore freely from here.';
    }
    [...$('rp-ticks').children].forEach((t, k) => t.classList.toggle('on', k <= i));
    // the latest camera cue at or before this event (so jumping into the middle frames correctly)
    let cam = null;
    for (let k = i; k >= 0 && !cam; k--) if (m._events[k].cam) cam = m._events[k].cam;
    if (cam && (e.cam || this.lastCam !== cam)) this.camera(cam);
  }

  camera(c) {
    const app = this.app, b = app.system.get(c.target);
    this.lastCam = c;
    if (!b || (b.visibleAt && !b.visibleAt(app.jd))) return;
    const dist = c.km ? (c.km * b.dispR) / b.radiusKm : (c.dist || 6) * b.dispR;
    if (app.focus !== b) app.select(b, false, dist);
    else app.cam.tDist = dist;
    if (c.phi !== undefined) app.cam.tPhi = c.phi;
    if (c.theta !== undefined) app.cam.tTheta = c.theta;
  }
}
