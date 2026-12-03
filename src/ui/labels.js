// Screen-space labels with priority-based decluttering and occlusion by planets.
import * as THREE from 'three';
import { skyReady, skyDir } from '../render/particles.js';

const PRIORITY = { star: 0, planet: 1, dwarf: 2, spacecraft: 4, moon: 3, asteroid: 5, comet: 5, interstellar: 5, surface: 6 };
const _v = new THREE.Vector3();

export class LabelLayer {
  constructor(root, sceneMgr) {
    this.root = root;
    this.sm = sceneMgr;
    this.items = [];
    this.enabled = true;
    this.filter = { star: true, planet: true, dwarf: true, moon: true, asteroid: true, comet: true, interstellar: true, spacecraft: true, surface: true };
    for (const rec of sceneMgr.records) {
      const b = rec.body;
      const el = document.createElement('div');
      el.className = `lbl cat-${b.category}`;
      el.innerHTML = `<span class="dot"></span><span class="txt">${b.name}</span>`;
      el.dataset.id = b.id;
      root.appendChild(el);
      const major = b.category === 'moon' ? (b.radiusKm > 700 ? 0 : b.radiusKm > 150 ? 0.5 : 1.5) : 0;
      this.items.push({ rec, el, prio: PRIORITY[b.category] + major, w: 14 + b.name.length * 6.6, shown: false, x: 0, y: 0 });
    }
    // constellation names and the brightest named stars (shown with the constellation toggle)
    this.sky = [];
    const addSky = (name, ra, dec, cls) => {
      const el = document.createElement('div');
      el.className = `skylbl ${cls}`;
      el.textContent = name;
      el.style.display = 'none';
      root.appendChild(el);
      this.sky.push({ el, dir: new THREE.Vector3(...skyDir(ra, dec)), shown: false });
    };
    skyReady.then((SKY) => {
      for (const [, name, ra, dec] of SKY.cons) addSky(name, ra, dec, 'con');
      for (const [i, name] of SKY.names) if (SKY.stars[i * 4 + 2] < 1.6) addSky(name, SKY.stars[i * 4], SKY.stars[i * 4 + 1], 'star');
    });
  }

  updateSky(camera, width, height, occ) {
    const on = this.sm.toggles.constellations && this.sm.toggles.stars;
    const m = camera.matrixWorldInverse, P = camera.projectionMatrix;
    for (const it of this.sky) {
      let show = false;
      if (on) {
        _v.copy(it.dir).transformDirection(m);
        if (_v.z < -1e-3) {
          _v.multiplyScalar(camera.near * 10).applyMatrix4(P);
          const x = (_v.x * 0.5 + 0.5) * width, y = (-_v.y * 0.5 + 0.5) * height;
          show = x > -40 && x < width + 40 && y > -20 && y < height + 20;
          // hidden behind planets that fill part of the screen
          if (show) for (const o of occ) if (Math.hypot(x - o.x, y - o.y) < o.pixR) { show = false; break; }
          if (show) it.el.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`;
        }
      }
      if (show !== it.shown) { it.el.style.display = show ? 'block' : 'none'; it.shown = show; }
    }
  }

  update(camera, width, height, focus) {
    const items = this.items;
    const cam = camera.position;
    // occluders: bodies that are big on screen
    const occ = [];
    for (const it of items) {
      const r = it.rec;
      const b = r.body;
      it.vis = false;
      if (!this.enabled || !r.shown || !this.filter[b.category] || !r.render) continue;
      // moons, orbiters and surface objects are only labelled near their parent
      const par = b.curParent;
      if (par && par.id !== 'sun' && b !== focus) {
        const near = focus === par || (focus && focus.curParent === par) || (focus && focus.curParent === b);
        if (!near && b.category !== 'spacecraft') {
          if (b.category === 'surface' || b.radiusKm < 150 || (b.plane === 'ecl' && b.aKm > par.radiusKm * 80)) continue;
        }
      }
      it.dist = r.render.distanceTo(cam);
      it.pixR = (b.dispR / it.dist) * (height / 2) / Math.tan((camera.fov * Math.PI) / 360);
      // big bodies hide labels behind them even when their centre is off-screen (e.g. standing on Mars)
      if (it.pixR > 6 && b.category !== 'spacecraft' && b.category !== 'surface') occ.push(it);
      _v.copy(r.render).project(camera);
      if (_v.z > 1 || _v.z < -1) continue;
      it.x = (_v.x * 0.5 + 0.5) * width;
      it.y = (-_v.y * 0.5 + 0.5) * height;
      if (it.x < -50 || it.x > width + 50 || it.y < -20 || it.y > height + 20) continue;
      it.vis = true;
    }
    for (const it of items) {
      if (!it.vis) continue;
      const p = it.rec.render;
      const onSurfaceOf = it.rec.body.category === 'surface' ? it.rec.body.curParent : null;
      for (const o of occ) {
        if (o === it) continue;
        const c = o.rec.render;
        const dx = p.x - cam.x, dy = p.y - cam.y, dz = p.z - cam.z;
        const L = Math.hypot(dx, dy, dz);
        const ux = dx / L, uy = dy / L, uz = dz / L;
        const ox = c.x - cam.x, oy = c.y - cam.y, oz = c.z - cam.z;
        const t = ox * ux + oy * uy + oz * uz;
        const d2 = ox * ox + oy * oy + oz * oz - t * t;
        if (onSurfaceOf === o.rec.body) {
          // a site on this body is hidden when the line of sight enters the ground before reaching
          // it: beyond the horizon or on the far side (sphere through the site itself)
          const Rs2 = (p.x - c.x) ** 2 + (p.y - c.y) ** 2 + (p.z - c.z) ** 2;
          if (d2 >= Rs2) continue;
          const tEnter = t - Math.sqrt(Rs2 - d2);
          if (tEnter < L - Math.max(it.rec.body.dispR * 4, L * 1e-6)) { it.vis = false; break; }
          continue;
        }
        if (o.dist > it.dist) continue;
        // ray camera→p vs sphere o
        const R = o.rec.body.dispR;
        if (t <= 0 || t >= L) continue;
        if (d2 < R * R * 0.98) { it.vis = false; break; }
      }
    }
    this.updateSky(camera, width, height, occ.filter((o) => o.vis));
    // declutter: higher priority & nearer to camera first
    const cand = items.filter((i) => i.vis);
    cand.sort((a, b) => (a.rec.body === focus ? -1 : b.rec.body === focus ? 1 : 0) || a.prio - b.prio || b.pixR - a.pixR);
    const placed = [];
    const cell = 64;
    const grid = new Map();
    const key = (gx, gy) => gx * 73856093 ^ gy * 19349663;
    for (const it of cand) {
      const x0 = it.x + 6, y0 = it.y - 8, x1 = x0 + it.w, y1 = y0 + 16;
      let ok = true;
      const gx0 = Math.floor(x0 / cell), gx1 = Math.floor(x1 / cell), gy0 = Math.floor(y0 / cell), gy1 = Math.floor(y1 / cell);
      for (let gx = gx0; gx <= gx1 && ok; gx++) for (let gy = gy0; gy <= gy1 && ok; gy++) {
        const list = grid.get(key(gx, gy));
        if (list) for (const r of list) if (!(x1 < r[0] || x0 > r[2] || y1 < r[1] || y0 > r[3])) { ok = false; break; }
      }
      // a dot-only marker if text collides, unless it's sitting right on top of a bigger label
      it.textOK = ok;
      if (ok) {
        const r = [x0, y0, x1, y1];
        placed.push(r);
        for (let gx = gx0; gx <= gx1; gx++) for (let gy = gy0; gy <= gy1; gy++) {
          const k = key(gx, gy);
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push(r);
        }
      }
    }
    for (const it of items) {
      const show = it.vis && (it.textOK || it.prio <= 4);
      if (show !== it.shown) {
        it.el.style.display = show ? 'flex' : 'none';
        it.shown = show;
      }
      if (!show) continue;
      it.el.style.transform = `translate(${it.x.toFixed(1)}px, ${it.y.toFixed(1)}px)`;
      const big = it.pixR > 4;
      it.el.classList.toggle('notext', !it.textOK);
      it.el.classList.toggle('big', big);
      it.el.classList.toggle('focus', it.rec.body === focus);
    }
  }

  pick(x, y) {
    let best = null, bd = 14;
    for (const it of this.items) {
      if (!it.shown) continue;
      const dx = x - it.x, dy = y - it.y;
      let d = Math.hypot(dx, dy);
      if (d > it.pixR + 14) {
        if (it.textOK && dx > 0 && dx < it.w + 8 && Math.abs(dy) < 9) d = 0;
        else continue;
      } else d = Math.max(0, d - it.pixR);
      if (d < bd || (d === bd && best && it.prio < best.prio)) { bd = d; best = it; }
    }
    return best && best.rec.body;
  }
}
