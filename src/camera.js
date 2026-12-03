// Orbit camera around the focused body (which sits at the floating origin).
// Zoom is logarithmic in altitude, so you can go from Voyager-scale views to a rover's wheels.
// For surface objects the orbit frame is aligned with the local vertical so you stay above ground.
import * as THREE from 'three';

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class CameraController {
  constructor(camera, dom) {
    this.camera = camera;
    this.dom = dom;
    this.theta = 0.6;
    this.phi = 1.1;
    this.dist = 60;
    this.tTheta = this.theta; this.tPhi = this.phi; this.tDist = this.dist;
    this.minDist = 0.01;
    this.frame = new THREE.Quaternion();
    this.tFrame = new THREE.Quaternion();
    this.transition = null;
    this.focus = null;
    this.autoRotate = false;
    // honour the OS "reduce motion" setting: short, direct camera flights
    this.reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    // first-person (eye-level) view for surface objects: look around from the mast
    this.firstPerson = false;
    this.yaw = 0; this.pitch = 0.05; this.tYaw = 0; this.tPitch = 0.05; this.fov = 50; this.tFov = 50;
    this._bind();
  }

  _bind() {
    const el = this.dom;
    let drag = null;
    const pointers = new Map();
    el.addEventListener('pointerdown', (e) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      drag = { x: e.clientX, y: e.clientY, moved: 0 };
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      const prev = pointers.get(e.pointerId);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d0 = Math.hypot(a.x - b.x, a.y - b.y);
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        const [c, d] = [...pointers.values()];
        const d1 = Math.hypot(c.x - d.x, c.y - d.y);
        if (d0 > 0) this.zoom(Math.log(d0 / d1) * 3);
        return;
      }
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (drag) drag.moved += Math.abs(dx) + Math.abs(dy);
      if (this.isFP()) {
        const g = 0.0035 * (this.fov / 50);
        this.tYaw += dx * g;
        this.tPitch = Math.min(1.4, Math.max(-0.9, this.tPitch + dy * g));
        return;
      }
      this.tTheta -= dx * 0.005;
      this.tPhi = Math.min(this.maxPhi(), Math.max(0.01, this.tPhi - dy * 0.005));
    });
    const up = (e) => {
      pointers.delete(e.pointerId);
      if (drag && drag.moved < 5 && pointers.size === 0) this.onClick?.(e.clientX, e.clientY);
      if (pointers.size === 0) drag = null;
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.isFP()) { this.tFov = Math.min(80, Math.max(8, this.tFov * Math.exp(Math.sign(e.deltaY) * 0.12))); return; }
      this.zoom(Math.sign(e.deltaY) * Math.min(Math.abs(e.deltaY), 120) / 120 * 0.35);
    }, { passive: false });
    el.addEventListener('dblclick', (e) => this.onDoubleClick?.(e.clientX, e.clientY));
  }

  isFP() { return this.firstPerson && this.focus && this.focus.category === 'surface' && !this.transition; }

  // enter eye-level view facing the current camera heading
  setFirstPerson(on) {
    this.firstPerson = on;
    if (on) { this.tYaw = this.yaw = this.theta + Math.PI; this.tPitch = this.pitch = 0.04; this.tFov = this.fov = 55; }
  }

  maxPhi() { return this.focus && this.focus.category === 'surface' ? Math.PI / 2 - 0.02 : Math.PI - 0.01; }

  zoom(amount) {
    // logarithmic in altitude above the body's surface
    const alt = Math.max(this.tDist - this.minDist, this.minDist * 1e-3);
    this.tDist = this.minDist + alt * Math.exp(amount);
    this.tDist = Math.min(this.tDist, 5e6);
  }

  // Animate to a new focus. getFrom/getTo return current display positions (doubles).
  startTransition(fromPos, toBody, toDist, getPos) {
    this.transition = { t: 0, from: fromPos.slice(), to: toBody, getPos, d0: this.dist, d1: toDist };
    this.tDist = toDist;
  }

  update(dt, focusPos) {
    // focusPos: current display position of the focus (array). Returns origin (array).
    const k = 1 - Math.exp(-dt * 8);
    this.theta += (this.tTheta - this.theta) * k;
    this.phi += (this.tPhi - this.phi) * k;
    if (this.autoRotate) this.tTheta += dt * 0.05;
    let origin = focusPos;
    if (this.transition) {
      const tr = this.transition;
      tr.t = Math.min(1, tr.t + dt / (this.reduced ? 0.6 : 2.0));
      const e = ease(tr.t);
      origin = [tr.from[0] + (focusPos[0] - tr.from[0]) * e, tr.from[1] + (focusPos[1] - tr.from[1]) * e, tr.from[2] + (focusPos[2] - tr.from[2]) * e];
      // zoom out in the middle of long flights
      const span = Math.hypot(focusPos[0] - tr.from[0], focusPos[1] - tr.from[1], focusPos[2] - tr.from[2]);
      const mid = this.reduced ? 0 : Math.sin(Math.PI * e) * Math.min(span * 0.6, 200);
      this.dist = Math.exp(Math.log(tr.d0) + (Math.log(tr.d1) - Math.log(tr.d0)) * e) + mid;
      if (tr.t >= 1) this.transition = null;
    } else {
      this.dist = Math.exp(Math.log(this.dist) + (Math.log(this.tDist) - Math.log(this.dist)) * k);
    }
    this.dist = Math.max(this.dist, this.minDist * 1.0005);
    this.tDist = Math.max(this.tDist, this.minDist * 1.0005);
    // blend into a new focus's frame over ~1.5 s, then follow it exactly (a lagging slerp would make
    // the view drift and wobble against a rotating ground when time runs fast)
    if (this.focus !== this._frameFocus || this.frameKey !== this._frameKey) {
      this._frameFocus = this.focus;
      this._frameKey = this.frameKey;
      this._frameFrom = this.frame.clone();
      this._frameT = 0;
    }
    if (this._frameT < 1) {
      this._frameT = Math.min(1, this._frameT + dt / 1.5);
      this.frame.slerpQuaternions(this._frameFrom, this.tFrame, ease(this._frameT));
    } else this.frame.copy(this.tFrame);

    if (this.isFP()) {
      this.yaw += (this.tYaw - this.yaw) * k;
      this.pitch += (this.tPitch - this.pitch) * k;
      this.fov += (this.tFov - this.fov) * k;
      const eye = Math.max(this.minDist, 1e-30) * 1.5; // ~mast height (minDist ≈ object radius)
      const cp = Math.cos(this.pitch);
      const dir = new THREE.Vector3(cp * Math.sin(this.yaw), Math.sin(this.pitch), cp * Math.cos(this.yaw)).applyQuaternion(this.frame);
      const upv = new THREE.Vector3(0, 1, 0).applyQuaternion(this.frame);
      this.camera.position.copy(upv).multiplyScalar(eye).addScaledVector(dir.clone().setY(0), 0);
      this.camera.up.copy(upv);
      this.camera.lookAt(this.camera.position.clone().add(dir));
      if (this.camera.fov !== this.fov) this.camera.fov = this.fov;
      this.camera.near = eye * 1e-3;
      this.camera.far = this.camera.near * 1e12;
      this.camera.updateProjectionMatrix();
      return origin;
    }
    if (this.camera.fov !== 50 && !this.isFP()) { this.camera.fov += (50 - this.camera.fov) * k; if (Math.abs(this.camera.fov - 50) < 0.05) this.camera.fov = 50; }
    const sp = Math.sin(this.phi);
    const off = new THREE.Vector3(sp * Math.sin(this.theta), Math.cos(this.phi), sp * Math.cos(this.theta)).multiplyScalar(this.dist);
    off.applyQuaternion(this.frame);
    this.camera.position.copy(off);
    this.camera.up.set(0, 1, 0).applyQuaternion(this.frame);
    this.camera.lookAt(0, 0, 0);
    // far/near must equal LOG_DEPTH_RATIO (see main.js)
    this.camera.near = Math.max(this.dist * 1e-5, 1e-20);
    this.camera.far = this.camera.near * 1e12;
    this.camera.updateProjectionMatrix();
    return origin;
  }
}
