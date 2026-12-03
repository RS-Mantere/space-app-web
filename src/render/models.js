// Procedural low-poly models of spacecraft, rovers and landers.
// Every model is normalised so its largest dimension is 1; the scene scales it to the
// craft's real size (in display units). Convention: +Z = high-gain antenna / instrument
// boresight (pointed at Earth or the Sun), +Y = up; rovers stand on the XZ plane.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { missionBuilders } from './missionModels.js';

// ---------- procedural surface textures (canvas) ----------
function canvasTex(size, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 4;
  return t;
}
// height field → tangent-space normal map
function normalFromHeight(size, height, strength) {
  return canvasTex(size, (g, n) => {
    const img = g.createImageData(n, n);
    const H = (x, y) => height(((x % n) + n) % n, ((y % n) + n) % n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
      const l = Math.hypot(dx, dy, 1), k = (y * n + x) * 4;
      img.data[k] = (-dx / l * 0.5 + 0.5) * 255; img.data[k + 1] = (-dy / l * 0.5 + 0.5) * 255; img.data[k + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, false);
}
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// crinkled multi-layer insulation: random facets (Voronoi-ish creases)
const FOIL_N = (() => {
  const n = 256, r = rng(7), pts = [];
  for (let i = 0; i < 70; i++) pts.push([r() * n, r() * n, r()]);
  const h = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let d1 = 1e9, d2 = 1e9, v = 0;
    for (const [px, py, pv] of pts) {
      let dx = Math.abs(x - px), dy = Math.abs(y - py);
      dx = Math.min(dx, n - dx); dy = Math.min(dy, n - dy);
      const d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; v = pv; } else if (d < d2) d2 = d;
    }
    const edge = Math.sqrt(d2) - Math.sqrt(d1); // distance to the nearest crease
    h[y * n + x] = v * 0.6 - 0.3 * Math.max(0, 1 - edge / 6);
  }
  return normalFromHeight(n, (x, y) => h[y * n + x], 3.5);
})();
// quilted beta-cloth blankets: soft pillows between stitch lines
const QUILT_N = normalFromHeight(128, (x, y) => Math.sin((x / 128) * Math.PI * 4) ** 2 * 0.5 + Math.sin((y / 128) * Math.PI * 4) ** 2 * 0.5, 2.0);
// solar cells: dark blue cells, thin silver busbars, frame gaps
const CELLS = canvasTex(256, (g, n) => {
  g.fillStyle = '#c8ccd2'; g.fillRect(0, 0, n, n);
  const c = 8, w = n / c;
  for (let i = 0; i < c; i++) for (let j = 0; j < c; j++) {
    const shade = 18 + ((i * 7 + j * 13) % 5) * 2;
    g.fillStyle = `rgb(${shade}, ${shade + 22}, ${shade + 70})`;
    g.fillRect(i * w + 1.5, j * w + 1.5, w - 3, w - 3);
    g.fillStyle = 'rgba(190,200,215,0.35)';
    for (let k = 1; k < 4; k++) g.fillRect(i * w + 1.5, j * w + (k * w) / 4, w - 3, 0.7);
  }
});
const CELLS_ROUGH = canvasTex(256, (g, n) => {
  g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, n, n);
  const c = 8, w = n / c;
  g.fillStyle = '#333333';
  for (let i = 0; i < c; i++) for (let j = 0; j < c; j++) g.fillRect(i * w + 1.5, j * w + 1.5, w - 3, w - 3);
}, false);
// ISS-style amber arrays
const CELLS_AMBER = canvasTex(256, (g, n) => {
  g.fillStyle = '#6a5a3a'; g.fillRect(0, 0, n, n);
  const c = 16, w = n / c;
  for (let i = 0; i < c; i++) for (let j = 0; j < c; j++) {
    const v = 90 + ((i * 5 + j * 3) % 7) * 6;
    g.fillStyle = `rgb(${v + 60}, ${v + 25}, ${v - 40})`;
    g.fillRect(i * w + 1, j * w + 1, w - 2, w - 2);
  }
});

const std = (o) => { const m = new THREE.MeshStandardMaterial(o); m.envMapIntensity = o.env ?? 0.6; return m; };
const M = {
  gold: std({ color: 0xd8a640, metalness: 0.85, roughness: 0.32, normalMap: FOIL_N, normalScale: new THREE.Vector2(0.7, 0.7) }),
  silver: std({ color: 0xc9ced4, metalness: 0.85, roughness: 0.28, normalMap: FOIL_N, normalScale: new THREE.Vector2(0.5, 0.5) }),
  white: std({ color: 0xe6e4df, metalness: 0.0, roughness: 0.75, normalMap: QUILT_N, normalScale: new THREE.Vector2(0.35, 0.35), env: 0.3 }),
  paint: std({ color: 0xeeeeea, metalness: 0.05, roughness: 0.55, env: 0.3 }),
  dark: std({ color: 0x2c2e33, metalness: 0.5, roughness: 0.5 }),
  alu: std({ color: 0xa8acb2, metalness: 0.9, roughness: 0.35 }),
  panel: std({ color: 0xffffff, map: CELLS, roughnessMap: CELLS_ROUGH, metalness: 0.35, roughness: 1.0, env: 0.9 }),
  amber: std({ color: 0xffffff, map: CELLS_AMBER, metalness: 0.3, roughness: 0.4, env: 0.8 }),
  black: std({ color: 0x111111, metalness: 0.2, roughness: 0.8 }),
  red: std({ color: 0xc03028, metalness: 0.3, roughness: 0.4 }),
  mirror: std({ color: 0xf2c45a, metalness: 1.0, roughness: 0.12, emissive: 0x1a1000, env: 1.2 }),
  shield: std({ color: 0xd9b6e6, metalness: 0.6, roughness: 0.25, side: THREE.DoubleSide, env: 0.8 }),
  orange: std({ color: 0xc8641e, metalness: 0.2, roughness: 0.6 }),
  rubber: std({ color: 0x3a3a3c, metalness: 0.6, roughness: 0.45 }),
};

const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); return o; };
const cyl = (r, h, m, x = 0, y = 0, z = 0, axis = 'y', seg = 16, r2) => {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r2 ?? r, r, h, seg), m);
  o.position.set(x, y, z);
  if (axis === 'x') o.rotation.z = Math.PI / 2;
  if (axis === 'z') o.rotation.x = Math.PI / 2;
  return o;
};
const dsCache = new Map();
function doubleSided(m) {
  if (!dsCache.has(m)) { const c = m.clone(); c.side = THREE.DoubleSide; dsCache.set(m, c); }
  return dsCache.get(m);
}
// parabolic reflector, aperture radius r, depth (f/D-ish) d, opening toward +Z, vertex at z
const dish = (r, depth, m, z = 0) => {
  const pts = [];
  const dd = Math.max(depth, r * 0.25);
  for (let i = 0; i <= 12; i++) { const x = (i / 12) * r; pts.push(new THREE.Vector2(x, dd * (x / r) ** 2)); }
  const o = new THREE.Mesh(new THREE.LatheGeometry(pts, 32), doubleSided(m));
  o.rotation.x = Math.PI / 2; // lathe axis Y → Z
  o.position.z = z - dd;
  const grp = new THREE.Group();
  grp.add(o);
  // feed horn on a tripod
  const f = (r * r) / (4 * dd);
  grp.add(cyl(r * 0.07, r * 0.18, M.dark, 0, 0, z - dd + f, 'z'));
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    grp.add(strut([Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, z - dd + dd * 0.8], [0, 0, z - dd + f], r * 0.012, M.dark));
  }
  return grp;
};
// thin rod between two points
function strut(a, b, r, m) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), m);
  o.position.copy(A).add(B).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return o;
}
const boom = (len, x, y, z, rot) => { const o = cyl(0.012, len, M.alu, x, y, z, 'y', 6); if (rot) o.rotation.set(...rot); return o; };
// segmented solar wing along ±X from the bus: yoke, n panels with gaps and a thin frame
function solarWing(side, len, width, n = 3, m = M.panel, x0 = 0.2, y = 0, z = 0) {
  const g = new THREE.Group();
  const yoke = len * 0.15, seg = (len - yoke) / n;
  g.add(strut([side * x0, y, z], [side * (x0 + yoke), y, z], 0.01, M.alu));
  for (let i = 0; i < n; i++) {
    const cx = side * (x0 + yoke + seg * (i + 0.5));
    g.add(box(seg * 0.96, 0.012, width, m, cx, y, z));
    g.add(box(seg * 0.96, 0.016, 0.01, M.alu, cx, y, z + width / 2));
    g.add(box(seg * 0.96, 0.016, 0.01, M.alu, cx, y, z - width / 2));
  }
  return g;
}
const wing = (w, h, x, y = 0, z = 0) => solarWing(Math.sign(x) || 1, w, h, 2, M.panel, Math.abs(x) - w / 2, y, z);
// thruster nozzle pointing −Z
const nozzle = (r, x, y, z) => { const o = cyl(r * 0.4, r * 1.6, M.dark, x, y, z, 'z', 12, r); return o; };

const builders = {
  voyager() {
    // 3.7 m high-gain dish over a decagonal bus; RTG boom, science boom and the 13 m magnetometer
    const g = new THREE.Group();
    g.add(dish(0.37, 0.12, M.paint, 0.25));
    g.add(cyl(0.17, 0.1, M.gold, 0, 0, 0.0, 'z', 10));
    g.add(strut([0.1, 0, 0], [0.75, 0, -0.05], 0.012, M.alu));
    for (let k = 0; k < 3; k++) g.add(cyl(0.045, 0.1, M.dark, 0.5 + k * 0.11, 0, -0.04, 'x', 10)); // RTGs
    g.add(strut([-0.1, 0, 0], [-0.7, 0.05, -0.05], 0.012, M.alu));
    g.add(box(0.12, 0.12, 0.14, M.silver, -0.75, 0.05, -0.05)); // scan platform
    g.add(cyl(0.03, 0.12, M.black, -0.75, 0.05, 0.07, 'z'));
    g.add(strut([0, 0.05, 0], [0.2, 1.3, -0.3], 0.006, M.alu)); // magnetometer boom
    g.add(strut([0, -0.05, 0], [-0.3, -0.9, 0.2], 0.004, M.alu)); // plasma-wave antennas
    g.add(strut([0, -0.05, 0], [0.3, -0.9, 0.2], 0.004, M.alu));
    return g;
  },
  pioneer() {
    const g = new THREE.Group();
    g.add(dish(0.45, 0.1, M.white, 0.2));
    g.add(box(0.35, 0.2, 0.25, M.gold, 0, 0, -0.05));
    g.add(boom(0.9, 0.45, 0, 0, [0, 0, Math.PI / 2]));
    g.add(cyl(0.05, 0.3, M.dark, 0.9, 0, 0, 'x'));
    g.add(boom(0.9, -0.45, 0, 0, [0, 0, Math.PI / 2]));
    g.add(cyl(0.05, 0.3, M.dark, -0.9, 0, 0, 'x'));
    return g;
  },
  newhorizons() {
    const g = new THREE.Group();
    g.add(box(0.7, 0.25, 0.5, M.gold));
    g.add(dish(0.3, 0.08, M.white, 0.45));
    g.add(cyl(0.08, 0.5, M.dark, -0.55, 0, -0.1, 'x'));
    return g;
  },
  parker() {
    const g = new THREE.Group();
    g.add(cyl(0.5, 0.06, M.white, 0, 0, 0.45, 'z', 32));
    g.add(box(0.35, 0.35, 0.6, M.gold, 0, 0, 0));
    g.add(wing(0.4, 0.15, 0.4, 0, -0.1));
    g.add(wing(0.4, 0.15, -0.4, 0, -0.1));
    return g;
  },
  orbiter() {
    // generic planetary orbiter: foil-wrapped bus, dish on a short mast, two segmented wings,
    // main engine, thruster clusters and a magnetometer boom
    const g = new THREE.Group();
    g.add(box(0.36, 0.34, 0.4, M.gold));
    g.add(box(0.37, 0.05, 0.41, M.alu, 0, 0.17, 0));
    g.add(dish(0.2, 0.06, M.paint, 0.38));
    g.add(cyl(0.02, 0.12, M.alu, 0, 0, 0.24, 'z'));
    g.add(nozzle(0.05, 0, 0, -0.26));
    for (const [x, y] of [[0.18, 0.17], [-0.18, 0.17], [0.18, -0.17], [-0.18, -0.17]]) g.add(nozzle(0.012, x, y, -0.21));
    for (const sd of [1, -1]) g.add(solarWing(sd, 0.85, 0.34, 3, M.panel, 0.18));
    g.add(box(0.08, 0.08, 0.1, M.silver, 0.1, -0.21, 0.12)); // instrument deck
    g.add(cyl(0.03, 0.08, M.black, 0.1, -0.21, 0.2, 'z'));
    g.add(strut([-0.1, 0.17, -0.1], [-0.35, 0.75, -0.3], 0.005, M.alu));
    return g;
  },
  juno() {
    const g = new THREE.Group();
    g.add(cyl(0.2, 0.25, M.silver, 0, 0, 0, 'z', 6));
    g.add(dish(0.16, 0.05, M.white, 0.2));
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const w = box(0.95, 0.02, 0.22, M.panel, Math.cos(a) * 0.65, Math.sin(a) * 0.65, 0);
      w.rotation.z = a;
      g.add(w);
    }
    return g;
  },
  juice() {
    const g = new THREE.Group();
    g.add(box(0.2, 0.2, 0.25, M.gold));
    g.add(dish(0.12, 0.04, M.white, 0.2));
    for (const s of [1, -1]) for (let k = 0; k < 5; k++) {
      const w = box(0.08, 0.01, 0.18, M.panel, s * (0.17 + k * 0.08), 0, 0);
      w.rotation.y = k % 2 ? 0.05 : -0.05;
      g.add(w);
    }
    g.add(boom(0.5, 0, 0.3, -0.1));
    return g;
  },
  clipper() {
    const g = new THREE.Group();
    g.add(cyl(0.07, 0.25, M.silver, 0, 0, 0, 'z'));
    g.add(dish(0.1, 0.04, M.white, 0.15));
    for (const s of [1, -1]) g.add(wing(0.42, 0.12, s * 0.28));
    return g;
  },
  lucy() {
    const g = new THREE.Group();
    g.add(box(0.15, 0.15, 0.15, M.gold));
    g.add(dish(0.1, 0.03, M.white, 0.12));
    for (const s of [1, -1]) {
      const d = new THREE.Mesh(new THREE.CircleGeometry(0.33, 20), M.panel);
      d.position.set(s * 0.48, 0, 0);
      d.rotation.y = Math.PI / 2;
      d.rotation.x = Math.PI / 2;
      g.add(d);
    }
    return g;
  },
  cassini() {
    const g = new THREE.Group();
    g.add(dish(0.28, 0.08, M.white, 0.45));
    g.add(cyl(0.16, 0.7, M.gold, 0, 0, 0, 'z'));
    g.add(cyl(0.1, 0.22, M.dark, 0, 0, -0.45, 'z'));
    g.add(boom(1.0, 0.3, 0, 0, [0, 0, Math.PI / 2]));
    g.add(cyl(0.06, 0.15, M.orange, 0.17, 0, 0.1, 'x'));
    return g;
  },
  rosetta() {
    const g = new THREE.Group();
    g.add(box(0.12, 0.12, 0.12, M.gold));
    g.add(dish(0.08, 0.03, M.white, 0.1));
    for (const s of [1, -1]) g.add(wing(0.45, 0.08, s * 0.29));
    return g;
  },
  gaia() {
    const g = new THREE.Group();
    g.add(cyl(0.5, 0.03, M.panel, 0, 0, -0.2, 'z', 12));
    g.add(cyl(0.18, 0.35, M.gold, 0, 0, 0, 'z', 12));
    return g;
  },
  jwst() {
    // five-layer kite sunshield (+Z toward the Sun), 18 gold hexagonal segments, secondary
    // mirror on a tripod, bus with solar panel and HGA below the shield
    const g = new THREE.Group();
    for (let k = 0; k < 5; k++) {
      const sh = new THREE.Shape();
      const sc = 1 - k * 0.025;
      sh.moveTo(-0.5 * sc, 0); sh.lineTo(-0.22 * sc, 0.3 * sc); sh.lineTo(0.22 * sc, 0.3 * sc); sh.lineTo(0.5 * sc, 0); sh.lineTo(0.22 * sc, -0.3 * sc); sh.lineTo(-0.22 * sc, -0.3 * sc); sh.closePath();
      const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), M.shield);
      m.rotation.x = -Math.PI / 2;
      m.position.y = -0.08 + k * 0.014;
      g.add(m);
    }
    const hex = new THREE.CylinderGeometry(0.046, 0.046, 0.012, 6);
    const rows = [[1, 0], [-1, 0], [0.5, 0.866], [-0.5, 0.866], [0.5, -0.866], [-0.5, -0.866], [2, 0], [-2, 0], [1.5, 0.866], [-1.5, 0.866], [1.5, -0.866], [-1.5, -0.866], [1, 1.732], [-1, 1.732], [0, 1.732], [1, -1.732], [-1, -1.732], [0, -1.732]];
    const mirror = new THREE.Group();
    for (const [x, y] of rows) {
      const h = new THREE.Mesh(hex, M.mirror);
      h.rotation.x = Math.PI / 2; h.rotation.y = Math.PI / 6;
      h.position.set(x * 0.08, y * 0.08, -(Math.hypot(x, y) ** 2) * 0.002);
      mirror.add(h);
    }
    mirror.add(box(0.5, 0.42, 0.02, M.black, 0, 0, 0.02)); // backplane
    mirror.position.set(0, 0.17, -0.1);
    mirror.rotation.x = -0.05;
    g.add(mirror);
    for (const [x, y] of [[0.17, 0.32], [-0.17, 0.32], [0, 0.0]]) g.add(strut([x, y, -0.1], [0, 0.17, -0.42], 0.004, M.alu));
    g.add(cyl(0.04, 0.012, M.mirror, 0, 0.17, -0.42, 'z', 6));
    g.add(box(0.12, 0.08, 0.12, M.gold, 0, -0.14, 0.05)); // bus
    g.add(box(0.2, 0.006, 0.1, M.panel, 0, -0.18, 0.2));
    { const d = dish(0.04, 0.01, M.paint, 0); d.position.set(0.05, -0.2, 0.05); d.rotation.x = Math.PI / 2; g.add(d); }
    return g;
  },
  telescope() {
    const g = new THREE.Group();
    g.add(cyl(0.15, 0.7, M.silver, 0, 0, 0, 'z'));
    g.add(cyl(0.15, 0.02, M.black, 0, 0, 0.36, 'z'));
    for (const s of [1, -1]) g.add(wing(0.4, 0.2, s * 0.36));
    return g;
  },
  hubble() {
    // 13 m silver-foil tube, aperture door, aft equipment section, two flat arrays, two HGAs
    const g = new THREE.Group();
    g.add(cyl(0.1, 0.5, M.silver, 0, 0, 0.08, 'z', 24));
    g.add(cyl(0.115, 0.22, M.silver, 0, 0, -0.27, 'z', 12));
    g.add(cyl(0.101, 0.01, M.black, 0, 0, 0.33, 'z', 24));
    { const d = box(0.2, 0.2, 0.01, M.silver, 0, 0.08, 0.38); d.rotation.x = -0.9; g.add(d); } // aperture door
    for (const sd of [1, -1]) {
      g.add(strut([sd * 0.1, 0, -0.1], [sd * 0.16, 0, -0.1], 0.01, M.alu));
      g.add(box(0.12, 0.006, 0.46, M.panel, sd * 0.22, 0, -0.1));
      g.add(strut([0, sd * 0.1, -0.05], [0, sd * 0.25, -0.05], 0.006, M.alu));
      const d = dish(0.05, 0.015, M.paint, 0); d.position.set(0, sd * 0.25, -0.05); g.add(d);
    }
    return g;
  },
  iss() {
    // 109 m integrated truss, eight amber solar-array wings with blanket boxes, radiators,
    // and the pressurised module stack (Zvezda–Zarya–Unity–Destiny–Harmony) with Kibo and Columbus
    const g = new THREE.Group();
    g.add(box(1.0, 0.03, 0.035, M.alu));
    for (let i = -10; i <= 10; i++) g.add(box(0.004, 0.034, 0.039, M.dark, i * 0.045, 0, 0));
    for (const x of [-0.46, -0.37, 0.37, 0.46]) for (const sd of [1, -1]) {
      g.add(box(0.075, 0.003, 0.33, M.amber, x, 0, sd * 0.19));
      g.add(box(0.012, 0.006, 0.33, M.alu, x, 0, sd * 0.19)); // mast
      g.add(box(0.08, 0.012, 0.02, M.paint, x, 0, sd * 0.36)); // blanket box
    }
    for (const x of [-0.2, -0.13, 0.13, 0.2]) g.add(box(0.05, 0.004, 0.14, M.paint, x, 0.015, -0.1)); // radiators
    const mod = (len, r, x, y, z, axis) => g.add(cyl(r, len, M.white, x, y, z, axis, 16));
    mod(0.13, 0.022, 0, -0.05, 0.02, 'z'); // Destiny/Unity
    mod(0.07, 0.022, 0, -0.05, 0.12, 'z'); // Harmony
    mod(0.12, 0.02, 0, -0.05, -0.12, 'z'); // Zarya
    mod(0.12, 0.022, 0, -0.05, -0.24, 'z'); // Zvezda
    mod(0.1, 0.022, 0.07, -0.05, 0.12, 'x'); // Kibo
    mod(0.07, 0.022, -0.06, -0.05, 0.12, 'x'); // Columbus
    for (const sd of [1, -1]) g.add(box(0.12, 0.003, 0.035, M.panel, sd * 0.08, -0.05, -0.24)); // Zvezda arrays
    return g;
  },
  tiangong() {
    const g = new THREE.Group();
    g.add(cyl(0.07, 0.45, M.white, 0, 0, 0, 'z'));
    g.add(cyl(0.065, 0.4, M.white, 0.25, 0, 0.2, 'x'));
    g.add(cyl(0.065, 0.4, M.white, -0.25, 0, 0.2, 'x'));
    for (const s of [1, -1]) g.add(box(0.5, 0.005, 0.12, M.panel, s * 0.55, 0, 0.2));
    for (const s of [1, -1]) g.add(box(0.03, 0.005, 0.5, M.panel, s * 0.1, 0, -0.1));
    return g;
  },
  relay() {
    const g = new THREE.Group();
    g.add(box(0.3, 0.3, 0.3, M.gold));
    g.add(dish(0.45, 0.1, M.silver, 0.25));
    for (const s of [1, -1]) g.add(wing(0.4, 0.2, s * 0.4));
    return g;
  },
  cubesat() {
    const g = new THREE.Group();
    g.add(box(0.3, 0.3, 0.6, M.silver));
    for (const s of [1, -1]) g.add(wing(0.4, 0.5, s * 0.35));
    return g;
  },
  probe() { return builders.orbiter(); },
  roadster() {
    const g = new THREE.Group();
    g.add(box(0.42, 0.1, 1.0, M.red, 0, 0.08, 0));
    g.add(box(0.36, 0.08, 0.35, M.black, 0, 0.17, -0.05));
    for (const [x, z] of [[0.21, 0.32], [-0.21, 0.32], [0.21, -0.32], [-0.21, -0.32]]) g.add(cyl(0.08, 0.06, M.black, x, 0.04, z, 'x'));
    g.add(box(0.1, 0.2, 0.08, M.white, 0.07, 0.25, -0.05)); // Starman
    return g;
  },

  // ---------- surface ----------
  rover() {
    // Curiosity / Perseverance class: rocker-bogie on six aluminium wheels, white chassis,
    // RTG with fins at the back, remote-sensing mast, five-joint arm, hexagonal HGA
    const g = new THREE.Group();
    const wheel = (x, z) => {
      g.add(cyl(0.1, 0.09, M.alu, x, 0.1, z, 'x', 20));
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const t = box(0.092, 0.012, 0.02, M.dark, x, 0.1 + Math.sin(a) * 0.1, z + Math.cos(a) * 0.1);
        t.rotation.x = -a;
        g.add(t);
      }
      g.add(cyl(0.035, 0.1, M.dark, x, 0.1, z, 'x', 10));
    };
    for (const sx of [1, -1]) {
      for (const z of [0.33, 0, -0.33]) wheel(sx * 0.34, z);
      // rocker (front wheel ↔ pivot) and bogie (middle ↔ rear)
      g.add(strut([sx * 0.31, 0.12, 0.33], [sx * 0.31, 0.3, 0.05], 0.014, M.alu));
      g.add(strut([sx * 0.31, 0.3, 0.05], [sx * 0.31, 0.22, -0.17], 0.014, M.alu));
      g.add(strut([sx * 0.31, 0.22, -0.17], [sx * 0.31, 0.12, 0], 0.012, M.alu));
      g.add(strut([sx * 0.31, 0.22, -0.17], [sx * 0.31, 0.12, -0.33], 0.012, M.alu));
      g.add(strut([sx * 0.31, 0.3, 0.05], [sx * 0.2, 0.33, 0.05], 0.012, M.alu));
    }
    g.add(box(0.42, 0.16, 0.7, M.paint, 0, 0.38, 0));
    g.add(box(0.44, 0.02, 0.72, M.alu, 0, 0.465, 0)); // deck
    // RTG and its fins, angled at the back
    { const r = cyl(0.07, 0.26, M.dark, 0, 0.47, -0.43, 'y', 16); r.rotation.x = -0.9; g.add(r);
      for (let k = 0; k < 8; k++) { const f = box(0.012, 0.24, 0.16, M.dark, 0, 0.47, -0.43); f.rotation.set(-0.9, (k / 8) * Math.PI, 0); g.add(f); } }
    // mast with camera head
    g.add(cyl(0.022, 0.42, M.paint, 0.14, 0.68, 0.28, 'y', 10));
    g.add(box(0.16, 0.08, 0.09, M.paint, 0.14, 0.92, 0.29));
    for (const sx of [0.05, -0.05]) g.add(cyl(0.018, 0.02, M.black, 0.14 + sx, 0.92, 0.34, 'z', 10));
    g.add(cyl(0.03, 0.03, M.black, 0.14, 0.94, 0.34, 'z', 12)); // SuperCam / ChemCam
    // HGA (hexagonal flat panel) and UHF
    { const h = cyl(0.07, 0.015, M.dark, -0.14, 0.55, -0.15, 'y', 6); h.rotation.z = 0.5; g.add(h); }
    g.add(cyl(0.02, 0.08, M.paint, -0.16, 0.5, 0.15, 'y', 8));
    // arm folded at the front with the turret
    g.add(strut([0.12, 0.38, 0.36], [0.0, 0.42, 0.52], 0.018, M.paint));
    g.add(strut([0.0, 0.42, 0.52], [-0.16, 0.36, 0.48], 0.016, M.paint));
    g.add(box(0.1, 0.1, 0.08, M.alu, -0.18, 0.32, 0.48));
    return g;
  },
  'rover-small'() {
    const g = new THREE.Group();
    g.add(box(0.5, 0.15, 0.6, M.gold, 0, 0.3, 0));
    g.add(box(0.95, 0.02, 0.75, M.panel, 0, 0.4, 0));
    g.add(cyl(0.02, 0.35, M.silver, 0, 0.6, 0.25));
    g.add(box(0.1, 0.06, 0.06, M.dark, 0, 0.78, 0.25));
    for (const z of [-0.25, 0, 0.25]) for (const s of [1, -1]) g.add(cyl(0.08, 0.06, M.dark, s * 0.3, 0.08, z, 'x'));
    return g;
  },
  'rover-tiny'() {
    const g = new THREE.Group();
    g.add(box(0.55, 0.2, 0.75, M.silver, 0, 0.25, 0));
    g.add(box(0.55, 0.02, 0.75, M.panel, 0, 0.36, 0));
    for (const z of [-0.28, 0, 0.28]) for (const s of [1, -1]) g.add(cyl(0.1, 0.08, M.dark, s * 0.32, 0.1, z, 'x'));
    return g;
  },
  heli() {
    const g = new THREE.Group();
    g.add(box(0.2, 0.15, 0.2, M.silver, 0, 0.25, 0));
    g.add(cyl(0.01, 0.35, M.dark, 0, 0.5, 0));
    for (const y of [0.45, 0.55]) { const b = box(1.0, 0.01, 0.06, M.dark, 0, y, 0); b.rotation.y = y * 3; g.add(b); }
    g.add(box(0.2, 0.01, 0.2, M.panel, 0, 0.68, 0));
    for (let k = 0; k < 4; k++) { const l = boom(0.3, Math.cos(k * 1.57) * 0.15, 0.1, Math.sin(k * 1.57) * 0.15); l.rotation.set(Math.sin(k * 1.57) * 0.6, 0, -Math.cos(k * 1.57) * 0.6); g.add(l); }
    return g;
  },
  lander() {
    // octagonal descent stage on four legs with footpads, deck instruments, fan solar panels
    const g = new THREE.Group();
    g.add(cyl(0.28, 0.16, M.gold, 0, 0.36, 0, 'y', 8));
    g.add(cyl(0.29, 0.02, M.alu, 0, 0.45, 0, 'y', 8));
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const top = [Math.cos(a) * 0.24, 0.34, Math.sin(a) * 0.24], foot = [Math.cos(a) * 0.48, 0.025, Math.sin(a) * 0.48];
      g.add(strut(top, foot, 0.018, M.alu));
      g.add(strut([Math.cos(a) * 0.2, 0.3, Math.sin(a) * 0.2], [Math.cos(a) * 0.4, 0.12, Math.sin(a) * 0.4], 0.01, M.alu));
      g.add(cyl(0.065, 0.025, M.alu, foot[0], 0.0125, foot[2], 'y', 12, 0.04));
    }
    for (const sd of [1, -1]) {
      const p = new THREE.Mesh(new THREE.CircleGeometry(0.26, 9, 0, Math.PI), M.panel);
      p.rotation.x = -Math.PI / 2; p.rotation.z = sd > 0 ? 0 : Math.PI;
      p.position.set(sd * 0.3, 0.47, 0);
      g.add(p);
    }
    g.add(cyl(0.012, 0.25, M.alu, 0.05, 0.58, 0.1));
    { const d = dish(0.09, 0.03, M.paint, 0); d.position.set(0.05, 0.72, 0.1); d.rotation.x = -0.7; g.add(d); }
    g.add(box(0.07, 0.07, 0.07, M.dark, -0.08, 0.5, -0.08));
    g.add(cyl(0.02, 0.18, M.alu, -0.12, 0.56, 0.1));
    g.add(box(0.06, 0.04, 0.04, M.dark, -0.12, 0.66, 0.1)); // camera head
    return g;
  },
  lm() {
    const g = new THREE.Group();
    g.add(cyl(0.35, 0.3, M.gold, 0, 0.35, 0, 'y', 8)); // descent stage
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const l = boom(0.55, Math.cos(a) * 0.42, 0.22, Math.sin(a) * 0.42);
      l.rotation.set(Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55);
      g.add(l);
      g.add(cyl(0.07, 0.02, M.silver, Math.cos(a) * 0.58, 0.01, Math.sin(a) * 0.58));
    }
    g.add(box(0.03, 0.25, 0.01, M.white, 0.5, 0.55, 0)); // flag pole
    g.add(box(0.15, 0.09, 0.005, M.red, 0.57, 0.63, 0));
    return g;
  },
  lrv() {
    const g = new THREE.Group();
    g.add(box(0.55, 0.05, 1.0, M.silver, 0, 0.22, 0));
    for (const [x, z] of [[0.3, 0.38], [-0.3, 0.38], [0.3, -0.38], [-0.3, -0.38]]) g.add(cyl(0.13, 0.08, M.dark, x, 0.13, z, 'x'));
    for (const x of [0.12, -0.12]) g.add(box(0.18, 0.15, 0.03, M.dark, x, 0.32, 0.05));
    { const d = dish(0.12, 0.02, M.white, 0); d.position.set(0, 0.6, 0.4); g.add(d); }
    g.add(cyl(0.01, 0.3, M.dark, 0, 0.42, 0.4));
    return g;
  },
  lunokhod() {
    const g = new THREE.Group();
    g.add(cyl(0.32, 0.25, M.silver, 0, 0.35, 0, 'y', 20));
    const lid = new THREE.Mesh(new THREE.CircleGeometry(0.34, 20), M.panel);
    lid.position.set(0, 0.55, -0.3); lid.rotation.x = -0.4;
    g.add(lid);
    for (const z of [-0.3, -0.1, 0.1, 0.3]) for (const s of [1, -1]) g.add(cyl(0.1, 0.06, M.dark, s * 0.38, 0.1, z, 'x'));
    return g;
  },
};

const MISSION = missionBuilders({ M, box, cyl, dish, strut, solarWing });
Object.assign(builders, MISSION);

// Exhaust plume: two crossed quads hanging below an engine exit (unit length along −Y), with an
// additive white-hot core that reddens and widens downstream. Intensity is set per craft.
const PLUME_GEO = (() => {
  const a = new THREE.PlaneGeometry(1, 1, 1, 8); a.translate(0, -0.5, 0);
  const b = a.clone(); b.rotateY(Math.PI / 2);
  return mergeGeometries([a, b]);
})();
function plumeMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uI: { value: 1 }, uTime: { value: 0 }, uVac: { value: 0 } },
    vertexShader: `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
#include <logdepthbuf_vertex>
}`,
    fragmentShader: `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uI, uTime, uVac; varying vec2 vUv;
void main() {
  #include <logdepthbuf_fragment>
  float along = 1.0 - vUv.y, across = abs(vUv.x - 0.5) * 2.0;
  // nozzle-exit width 1/3 of the quad; widens downstream (much more in vacuum)
  float w = mix(0.33, 1.0, pow(along, mix(0.8, 0.35, uVac)));
  float core = exp(-pow(across / w, 2.0) * 4.0);
  float I = core * pow(1.0 - along, mix(1.4, 2.4, uVac)) * smoothstep(0.0, 0.03, along);
  I *= 0.88 + 0.12 * sin(along * 46.0 - uTime * 40.0);
  vec3 col = mix(vec3(1.0, 0.93, 0.8), vec3(1.0, 0.5, 0.18), smoothstep(0.02, 0.5, along));
  col = mix(col, vec3(0.75, 0.8, 1.0), uVac * 0.5);
  gl_FragColor = vec4(col * I * uI * 3.0, 1.0);
}`,
  });
}

// Each model kind is built once, normalised, and merged into one geometry per material
// (a handful of draw calls instead of dozens). A single merged geometry of the whole model
// is kept for the planar ground shadow of surface objects.
const cache = new Map();
const SURFACE_KIND = /rover|heli|lander|lm|lrv|lunokhod/;
function prepare(kind) {
  const f = builders[kind] || builders.orbiter;
  const proto = f();
  const bb = new THREE.Box3().setFromObject(proto);
  const size = bb.getSize(new THREE.Vector3());
  const s = 1 / Math.max(size.x, size.y, size.z);
  // surface objects stand on y = 0; others keep their own origin
  const norm = new THREE.Matrix4().makeScale(s, s, s);
  const centred = !!MISSION[kind];
  const c = bb.getCenter(new THREE.Vector3());
  if (centred) norm.multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
  else if (SURFACE_KIND.test(kind)) norm.premultiply(new THREE.Matrix4().makeTranslation(0, -bb.min.y * s, 0));
  const plumes = centred ? (f.plumes || []).map(([x, y, z, r, len]) => ({ x: (x - c.x) * s, y: (y - c.y) * s, z: (z - c.z) * s, r: r * s, len: len * s })) : [];
  proto.updateMatrixWorld(true);
  const byMat = new Map();
  const all = [];
  proto.traverse((o) => {
    if (!o.isMesh) return;
    let g = o.geometry.clone();
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(norm, o.matrixWorld));
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(g);
    all.push(g);
  });
  const parts = [...byMat].map(([m, gs]) => {
    const g = mergeGeometries(gs);
    g.computeBoundingSphere();
    return { g, m };
  });
  const shadow = mergeGeometries(all.map((g) => { const c = new THREE.BufferGeometry(); c.setAttribute('position', g.attributes.position); return c; }));
  shadow.computeBoundingSphere();
  return { parts, shadow, plumes };
}

export function buildModel(kind) {
  if (!cache.has(kind)) cache.set(kind, prepare(kind));
  const { parts, plumes } = cache.get(kind);
  const wrap = new THREE.Group();
  for (const { g, m } of parts) wrap.add(new THREE.Mesh(g, m));
  wrap.userData.plumes = plumes.map((p) => {
    const m = new THREE.Mesh(PLUME_GEO, plumeMaterial());
    m.position.set(p.x, p.y, p.z);
    m.scale.set(p.r * 6, p.len, p.r * 6);
    m.userData.base = p;
    m.visible = false;
    m.frustumCulled = false;
    m.renderOrder = 4;
    wrap.add(m);
    return m;
  });
  return wrap;
}

const SHADOW_MAT = new THREE.MeshBasicMaterial({
  color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false,
  // stencil keeps overlapping shadow triangles from darkening twice
  stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
});
// Flat, sun-projected shadow of a surface object; its matrix is set every frame by the scene.
export function buildShadow(kind) {
  if (!cache.has(kind)) cache.set(kind, prepare(kind));
  const m = new THREE.Mesh(cache.get(kind).shadow, SHADOW_MAT);
  m.matrixAutoUpdate = false;
  m.frustumCulled = false;
  m.renderOrder = 2;
  return m;
}
