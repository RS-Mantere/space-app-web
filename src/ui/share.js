// Share links (the full view state in the URL hash) and video recording of the canvas.
import { SPEEDS } from './panels.js';
import { MISSIONS } from '../data/missions.js';

const $ = (id) => document.getElementById(id);
const r6 = (x) => +x.toPrecision(7);

export function toast(msg, ms = 2600) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.add('hidden'), ms);
}

const TOGGLES = ['orbits', 'moonOrbits', 'smallOrbits', 'asteroids', 'kuiper', 'oort', 'comets', 'spacecraft', 'surface', 'satellites', 'stars', 'constellations'];

export function stateHash(app) {
  const c = app.cam, T = app.sceneMgr.toggles;
  const p = new URLSearchParams();
  p.set('t', app.jd.toFixed(6));
  p.set('f', app.focus.id);
  p.set('d', r6(c.tDist / app.viewDistances(app.focus).view));
  p.set('th', c.tTheta.toFixed(3));
  p.set('ph', c.tPhi.toFixed(3));
  p.set('s', app.targetS.toFixed(2));
  p.set('v', app.speed);
  p.set('p', app.playing ? 1 : 0);
  p.set('l', TOGGLES.map((k) => (T[k] ? 1 : 0)).join('') + (app.labels.enabled ? 1 : 0) + (T.trajectories === 'all' ? 1 : 0));
  if (c.firstPerson) { p.set('fp', 1); p.set('yw', c.tYaw.toFixed(3)); p.set('pt', c.tPitch.toFixed(3)); p.set('fov', c.tFov.toFixed(1)); }
  if (app.replay.active) p.set('r', app.replay.active.id);
  return '#' + p.toString();
}

// returns true when the hash held a full view state
export function applyHash(app, hash) {
  if (!hash.includes('=')) return false;
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const num = (k, d) => (p.has(k) && isFinite(+p.get(k)) ? +p.get(k) : d);
  const replay = p.get('r') && MISSIONS.find((m) => m.id === p.get('r'));
  if (replay) app.replay.start(replay);
  app.setJD(num('t', app.jd));
  app.setScale(num('s', app.targetS), true);
  const v = num('v', app.speed);
  app.speed = v;
  const i = SPEEDS.indexOf(v);
  if (i >= 0) app.speedIndex = i;
  app.playing = num('p', 1) === 1;
  const T = app.sceneMgr.toggles, bits = p.get('l') || '';
  TOGGLES.forEach((k, j) => { if (bits[j] !== undefined) T[k] = bits[j] === '1'; });
  if (bits[TOGGLES.length] !== undefined) app.labels.enabled = bits[TOGGLES.length] === '1';
  if (bits[TOGGLES.length + 1] !== undefined) T.trajectories = bits[TOGGLES.length + 1] === '1' ? 'all' : 'selected';
  const f = app.system.get(p.get('f') || 'sun');
  if (f) {
    if (f.sandbox) app.lab.toggle(true);
    app.system.update(app.jd, app.s);
    app.select(f, true, app.viewDistances(f).view * num('d', 1));
    app.cam.theta = app.cam.tTheta = num('th', app.cam.tTheta);
    app.cam.phi = app.cam.tPhi = num('ph', app.cam.tPhi);
    if (p.get('fp') === '1' && f.category === 'surface') {
      app.cam.setFirstPerson(true);
      app.cam.yaw = app.cam.tYaw = num('yw', app.cam.tYaw);
      app.cam.pitch = app.cam.tPitch = num('pt', app.cam.tPitch);
      app.cam.fov = app.cam.tFov = num('fov', app.cam.tFov);
    }
  }
  app.panels.syncToggles();
  return true;
}

export function bindShare(app) {
  $('share-btn').onclick = async () => {
    const url = location.href.split('#')[0] + stateHash(app);
    history.replaceState(null, '', stateHash(app));
    try { await navigator.clipboard.writeText(url); toast('Link to this view copied to the clipboard'); }
    catch { toast('Copy the address bar to share this view'); }
  };
}

// ---------------- video recording ----------------
export class Recorder {
  constructor(app) {
    this.app = app;
    this.rec = null;
    $('rec-btn').onclick = () => this.toggle();
  }

  toggle() { if (this.rec) this.stop(); else this.start(); }

  start() {
    const canvas = this.app.renderer.domElement;
    if (!canvas.captureStream || typeof MediaRecorder === 'undefined') { toast('Video recording is not supported in this browser'); return; }
    const types = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
    const type = types.find((t) => MediaRecorder.isTypeSupported(t)) || '';
    const stream = canvas.captureStream(60);
    const chunks = [];
    this.rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 12e6 });
    this.rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    this.rec.onstop = () => {
      const blob = new Blob(chunks, { type: type || 'video/webm' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `solar-system-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${type.includes('mp4') ? 'mp4' : 'webm'}`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
      toast(`Saved ${a.download} (${(blob.size / 1e6).toFixed(1)} MB)`);
    };
    this.rec.start(1000);
    this.t0 = performance.now();
    $('rec-btn').classList.add('recording');
    $('rec-btn').textContent = '⏹';
    toast('Recording… press R or ⏹ to stop');
  }

  stop() {
    if (!this.rec) return;
    this.rec.stop();
    this.rec = null;
    $('rec-btn').classList.remove('recording');
    $('rec-btn').textContent = '⏺';
  }

  // keep every frame drawn while recording (the app normally skips identical frames)
  get active() { return !!this.rec; }
}
