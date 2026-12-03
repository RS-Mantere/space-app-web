// Orbit lab panel: plan and execute burns for the sandbox spacecraft (src/sim/sandbox.js).
// The burn point is a marker on the current orbit that can be dragged along it; the orbit after
// the planned burn is drawn as a second, orange line.
import * as THREE from 'three';
import { v3 } from '../astro/core.js';
import { localDisp } from '../sim/scale.js';
import { OrbitLine } from '../render/orbits.js';
import { SandboxOrbit, elements } from '../sim/sandbox.js';

const $ = (id) => document.getElementById(id);
const DAY = 86400;
const km = (x) => (!isFinite(x) ? '∞' : Math.abs(x) >= 1e5 ? `${(x / 1000).toLocaleString('en-US', { maximumFractionDigits: 0 })}k km` : `${x.toLocaleString('en-US', { maximumFractionDigits: 0 })} km`);
const dur = (s) => (!isFinite(s) ? 'escape' : s < 7200 ? `${(s / 60).toFixed(1)} min` : s < 172800 ? `${(s / 3600).toFixed(2)} h` : `${(s / 86400).toFixed(2)} d`);

export class OrbitLab {
  constructor(app) {
    this.app = app;
    this.sys = app.system;
    this.sb = this.sys.sandbox;
    this.body = this.sys.get('sandbox');
    this.earth = this.sys.get('earth');
    this.open = false;
    this.dv = [0, 0, 0];
    this.tFrac = 0; // burn time as a fraction of the current period ahead of "now"
    this.totalDv = 0;
    // preview line and burn marker
    this.preview = new OrbitLine('#ffb347', 0.85);
    this.preview.line.visible = false;
    app.sceneMgr.scene.add(this.preview.line);
    this.marker = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffb347, depthTest: false, transparent: true }));
    this.marker.renderOrder = 10;
    this.marker.visible = false;
    app.sceneMgr.scene.add(this.marker);
    this._bind();
  }

  _bind() {
    $('lab-btn').onclick = () => this.toggle();
    $('lab-close').onclick = () => this.toggle(false);
    const sl = { 'lab-pro': 0, 'lab-nor': 1, 'lab-rad': 2 };
    for (const [id, k] of Object.entries(sl)) $(id).oninput = (e) => { this.dv[k] = +e.target.value; this.refresh(); };
    $('lab-t').oninput = (e) => { this.tFrac = e.target.value / 1000; this.refresh(); };
    $('lab-burn').onclick = () => this.execute();
    $('lab-reset').onclick = () => { this.sb.reset(this.app.jd); this.totalDv = 0; this.zero(); this.refresh(); };
    document.querySelectorAll('.lab-presets button').forEach((b) => (b.onclick = () => this.preset(b.dataset.p)));
    // drag the burn marker along the orbit (captured before the camera sees the pointer)
    const el = this.app.renderer.domElement;
    el.addEventListener('pointerdown', (e) => {
      if (!this.open || !this.marker.visible) return;
      const p = this.screenOf(this.marker.position);
      if (p && Math.hypot(p.x - e.clientX, p.y - e.clientY) < 16) {
        this.dragging = true;
        e.stopImmediatePropagation();
        el.setPointerCapture(e.pointerId);
      }
    }, true);
    el.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      e.stopImmediatePropagation();
      this.dragTo(e.clientX, e.clientY);
    }, true);
    el.addEventListener('pointerup', (e) => { if (this.dragging) { this.dragging = false; e.stopImmediatePropagation(); } }, true);
  }

  toggle(on = !this.open) {
    this.open = on;
    $('lab').classList.toggle('hidden', !on);
    document.body.classList.toggle('lab-open', on);
    if (on) {
      if (!this.sb.active || this.sb.state(this.app.jd).landed) { this.sb.reset(this.app.jd); this.totalDv = 0; }
      this.sb.active = true;
      this.app.select(this.body, false, this.earth.dispR * 4);
      this.zero();
    }
    this.refresh();
  }

  zero() {
    this.dv = [0, 0, 0];
    for (const id of ['lab-pro', 'lab-nor', 'lab-rad']) $(id).value = 0;
  }

  period(jd) {
    const { R, V } = this.sb.raw(jd);
    const el = elements(R, V, this.earth.radiusKm);
    return isFinite(el.period) ? el.period : 2 * DAY;
  }

  // burns are planned after the last one already scheduled (or from now)
  base() {
    const segs = this.sb.segs, last = segs.length ? segs[segs.length - 1].t0 : -Infinity;
    return Math.max(this.app.jd, last) + 2 / DAY;
  }

  burnTime() { const b = this.base(); return b + (this.tFrac * this.period(b)) / DAY; }

  preset(p) {
    const sb = this.sb, now = this.base();
    let t = now, dv = [0, 0, 0];
    const at = (which) => sb.nextApsis(now, which) ?? now;
    if (p === 'circ-apo') { t = at(1); dv = sb.circularizeAt(t); }
    else if (p === 'circ-peri') { t = at(0); dv = sb.circularizeAt(t); }
    else if (p === 'geo') { t = at(0); dv = sb.raiseTo(t, 42164); }
    else if (p === 'moon') { t = at(0); dv = sb.raiseTo(t, 384400); }
    else if (p === 'deorbit') { t = at(1); dv = sb.raiseTo(t, this.earth.radiusKm + 40); }
    else if (p === 'plane') { t = now; dv = sb.planeChange(t, -10); }
    else if (p === 'escape') { t = at(0); dv = sb.escape(t); }
    const per = this.period(now);
    this.tFrac = Math.max(0, Math.min(1, ((t - now) * DAY) / per));
    $('lab-t').value = Math.round(this.tFrac * 1000);
    this.dv = dv.map((x) => Math.round(x));
    $('lab-pro').value = this.dv[0]; $('lab-nor').value = this.dv[1]; $('lab-rad').value = this.dv[2];
    this.refresh();
  }

  execute() {
    const t = this.burnTime();
    if (!this.dv.some((x) => x)) return;
    this.sb.burn(t, this.dv);
    this.totalDv += Math.hypot(...this.dv);
    this.zero();
    this.tFrac = 0; $('lab-t').value = 0;
    this.refresh();
  }

  refresh() {
    if (!this.open) return;
    const jd = this.app.jd, t = this.burnTime();
    const now = this.sb.state(jd);
    const after = this.sb.afterBurn(t, this.dv);
    const Re = this.earth.radiusKm;
    const e0 = now.landed ? null : elements(now.R, now.V, Re), e1 = elements(after.R, after.V, Re);
    const rows = [
      ['Periapsis alt.', (e) => km(e.periAlt)], ['Apoapsis alt.', (e) => km(e.apoAlt)], ['Eccentricity', (e) => e.e.toFixed(4)],
      ['Inclination', (e) => `${e.inc.toFixed(2)}°`], ['Period', (e) => dur(e.period)], ['Speed', (e) => `${e.v.toFixed(3)} km/s`],
    ];
    $('lab-els').innerHTML = rows.map(([n, f]) => {
      const a = e0 ? f(e0) : '—', b = f(e1);
      return `<tr><td>${n}</td><td>${a}</td><td class="${a !== b ? 'chg' : ''}">${b}</td></tr>`;
    }).join('');
    const mag = Math.hypot(...this.dv);
    $('lab-pro-o').textContent = `${this.dv[0]} m/s`;
    $('lab-nor-o').textContent = `${this.dv[1]} m/s`;
    $('lab-rad-o').textContent = `${this.dv[2]} m/s`;
    $('lab-t-o').textContent = `T+${dur((t - jd) * DAY)}`;
    const crash = e1.periAlt < 0 ? ' · re-enters!' : !isFinite(e1.period) ? ' · escapes Earth' : '';
    $('lab-total').textContent = `Δv ${mag.toFixed(0)} m/s${crash} · spent so far ${this.totalDv.toFixed(0)} m/s${now.landed ? ' · landed' : ''}`;
    this.previewPts = mag > 0 ? SandboxOrbit.path(after.R, after.V, Re) : null;
    if (this.previewPts) this.preview.setPath({ parent: this.earth, helio: false, pts: this.previewPts, static: true });
    this.app.wake = 30;
  }

  // display position of a point given in km relative to Earth
  dispOf(v, out) {
    const s = this.app.s;
    const d = localDisp(v, this.earth.radiusKm, this.earth.dispR, s);
    const er = this.app.sceneMgr.byId.get('earth').render;
    return out.set(er.x + d[0], er.y + d[2], er.z - d[1]);
  }

  screenOf(p) {
    const v = p.clone().project(this.app.camera);
    if (v.z > 1) return null;
    return { x: (v.x * 0.5 + 0.5) * window.innerWidth, y: (-v.y * 0.5 + 0.5) * window.innerHeight };
  }

  dragTo(x, y) {
    const b = this.base(), per = this.period(b);
    let best = null;
    const tmp = new THREE.Vector3();
    for (let k = 0; k <= 400; k++) {
      const f = k / 400;
      const R = this.sb.raw(b + (f * per) / DAY).R;
      const p = this.screenOf(this.dispOf(R, tmp));
      if (!p) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (!best || d < best.d) best = { d, f };
    }
    if (best) { this.tFrac = best.f; $('lab-t').value = Math.round(best.f * 1000); this.refresh(); }
  }

  // per frame: marker and preview line follow Earth; refresh the table now and then
  update() {
    const show = this.open && this.sb.active && !this.sb.state(this.app.jd).landed;
    this.marker.visible = show;
    this.preview.line.visible = show && !!this.previewPts;
    if (!show) return;
    const t = this.burnTime();
    this.dispOf(this.sb.raw(t).R, this.marker.position);
    const d = this.marker.position.distanceTo(this.app.camera.position);
    this.marker.scale.setScalar(d * 0.008);
    const u = this.preview.mat.uniforms, er = this.app.sceneMgr.byId.get('earth');
    u.uS.value = this.app.s; u.uParentPos.value.copy(er.render); u.uParentRkm.value = this.earth.radiusKm; u.uParentRdisp.value = this.earth.dispR;
    const now = performance.now();
    if (this.app.playing && (!this.lastRefresh || now - this.lastRefresh > 500)) { this.lastRefresh = now; this.refresh(); }
  }
}
