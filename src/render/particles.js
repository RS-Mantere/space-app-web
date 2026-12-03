// GPU-propagated small-body populations (asteroid belt, Trojans, Hildas, NEAs, Kuiper belt,
// scattered disk), the static Oort cloud, and the background star field / Milky Way.
// Each particle carries real Keplerian elements and is moved on the GPU every frame.
import * as THREE from 'three';
import { NOISE, KEPLER } from './glsl.js';
import { GLSL_SCALE } from '../sim/scale.js';
import { DEG, mulberry32, radecToVec, eqToEcl, v3 } from '../astro/core.js';
// star catalogue + constellation figures (≈130 kB): fetched as its own chunk after start-up
let SKY = { stars: [], names: [], lines: {}, cons: [] };
export const skyReady = import('../data/sky.json').then((m) => { SKY = m.default; return SKY; });
export const getSky = () => SKY;
// unit direction (three.js axes) of an equatorial J2000 position
export function skyDir(raDeg, decDeg) { const v = eqToEcl(radecToVec(raDeg, decDeg)); return [v[0], v[2], -v[1]]; }
// B−V colour index -> linear-ish RGB (Ballesteros temperature, then a black-body fit)
function bvColor(bv) {
  bv = Math.max(-0.4, Math.min(2.0, bv));
  const T = 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
  const t = T / 100;
  let r, g, b;
  if (t <= 66) { r = 1; g = Math.min(1, Math.max(0, (99.47 * Math.log(t) - 161.12) / 255)); } else { r = Math.min(1, 329.7 * Math.pow(t - 60, -0.1332) / 255); g = Math.min(1, 288.1 * Math.pow(t - 60, -0.0755) / 255); }
  if (t >= 66) b = 1; else if (t <= 19) b = 0; else b = Math.min(1, Math.max(0, (138.5 * Math.log(t - 10) - 305.04) / 255));
  // soften saturation: stars look mostly white to the eye
  const m = 0.55;
  return [m + (1 - m) * r, m + (1 - m) * g, m + (1 - m) * b];
}

// IAU constellation stick figures as line segments on the sky sphere
export function createConstellations() {
  const pos = [];
  for (const polylines of Object.values(SKY.lines)) for (const pl of polylines) {
    for (let k = 0; k + 3 < pl.length; k += 2) pos.push(...skyDir(pl[k], pl[k + 1]), ...skyDir(pl[k + 2], pl[k + 3]));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const mat = new THREE.ShaderMaterial({
    // opaque pass + additive, drawn right after the stars so planets cover it
    transparent: false, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { uOpacity: { value: 0.35 } },
    vertexShader: /* glsl */ `void main() { vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: /* glsl */ `uniform float uOpacity; void main() { gl_FragColor = vec4(vec3(0.12, 0.25, 0.6) * uOpacity, 1.0); }`,
  });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.renderOrder = -999;
  return lines;
}

const N_RATE = 0.01720209895; // rad/day at 1 AU (Gaussian constant)
const JUP_L0 = 34.39644051 * DEG, JUP_N = (3034.74612775 / 36525) * DEG;

const pointFrag = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vColor; varying float vAlpha;
void main() {
  #include <logdepthbuf_fragment>
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  if (d > 0.5) discard;
  gl_FragColor = vec4(vColor, vAlpha * smoothstep(0.5, 0.15, d));
  gl_FragColor.rgb = pow(clamp(gl_FragColor.rgb, 0.0, 64.0), vec3(2.2)); // display → linear (HDR pipeline)
}`;

function makeKeplerPoints(elA, elB, colors, opts = {}) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('elA', new THREE.Float32BufferAttribute(elA, 4));
  geo.setAttribute('elB', new THREE.Float32BufferAttribute(elB, 4));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(elA.length / 4 * 3), 3));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e12);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uS: { value: 1 }, uDays: { value: 0 }, uSunPos: { value: new THREE.Vector3() },
      uSize: { value: opts.size || 1.6 }, uOpacity: { value: opts.opacity || 0.7 }, uPR: { value: 1 },
    },
    vertexShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
${GLSL_SCALE}
${KEPLER}
attribute vec4 elA; attribute vec4 elB; attribute vec3 color;
uniform float uDays; uniform vec3 uSunPos; uniform float uSize; uniform float uOpacity; uniform float uPR;
varying vec3 vColor; varying float vAlpha;
void main() {
  float M = mod(elB.y + elB.z * uDays, 6.2831853);
  vec3 p = eclToThree(keplerPos(elA.x, elA.y, elA.z, elA.w, elB.x, M));
  vec3 world = uSunPos + mapHelio(p);
  vec4 mv = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uSize * elB.w * uPR;
  vColor = color; vAlpha = uOpacity;
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: pointFrag,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

class Builder {
  constructor(seed) { this.r = mulberry32(seed); this.A = []; this.B = []; this.C = []; }
  push(a, e, i, node, peri, M0, n, size, col) {
    this.A.push(a, e, i, node);
    this.B.push(peri, M0, n, size);
    this.C.push(col[0], col[1], col[2]);
  }
  gauss() { const u = this.r() || 1e-9, v = this.r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  points(opts) { return makeKeplerPoints(this.A, this.B, this.C, opts); }
}

const tint = (hex, r, k = 0.25) => {
  const c = new THREE.Color(hex);
  const f = 1 - k / 2 + r() * k;
  return [c.r * f, c.g * f, c.b * f];
};

export function createAsteroidBelt() {
  const b = new Builder(1234);
  const r = b.r;
  const gaps = [[2.502, 0.035], [2.825, 0.025], [2.958, 0.018], [3.279, 0.05], [2.065, 0.03]];
  let count = 0;
  while (count < 36000) {
    const a = 2.1 + r() * 1.25;
    if (gaps.some(([g, w]) => Math.abs(a - g) < w * (0.5 + r()))) continue;
    // density peaks around 2.6–3.0 AU
    if (r() > Math.exp(-Math.pow((a - 2.75) / 0.45, 2)) + 0.15) continue;
    const e = Math.min(0.35, Math.abs(b.gauss() * 0.08) + 0.02);
    const i = Math.abs(b.gauss() * 7) * DEG;
    b.push(a, e, i, r() * 6.283, r() * 6.283, r() * 6.283, N_RATE / Math.pow(a, 1.5), 0.6 + r() * 0.9, tint('#b9a990', r));
    count++;
  }
  // Hungarias
  for (let k = 0; k < 700; k++) {
    const a = 1.78 + r() * 0.22;
    b.push(a, 0.02 + r() * 0.16, (16 + r() * 18) * DEG, r() * 6.283, r() * 6.283, r() * 6.283, N_RATE / Math.pow(a, 1.5), 0.7, tint('#c8b8a0', r));
  }
  // Hildas, 3:2 resonance with Jupiter: σ = 3λJ − 2λ − ϖ ≈ 0  → triangular pattern
  for (let k = 0; k < 1800; k++) {
    const a = 3.97 + b.gauss() * 0.03;
    const e = 0.08 + r() * 0.22;
    const node = r() * 6.283, varpi = r() * 6.283;
    const sigma = b.gauss() * 0.45;
    const lam = (3 * JUP_L0 - varpi - sigma) / 2 + (r() < 0.5 ? Math.PI : 0);
    b.push(a, e, Math.abs(b.gauss() * 6) * DEG, node, varpi - node, lam - varpi, JUP_N * 1.5, 0.8, tint('#d0b088', r));
  }
  // Jupiter Trojans at L4 / L5
  for (let k = 0; k < 6000; k++) {
    const L4 = k % 5 < 3; // L4 swarm is more populous
    const a = 5.2026 + b.gauss() * 0.04;
    const e = Math.abs(b.gauss() * 0.06);
    const node = r() * 6.283, varpi = r() * 6.283;
    const lam = JUP_L0 + (L4 ? 60 : -60) * DEG + b.gauss() * 0.28;
    b.push(a, e, Math.abs(b.gauss() * 11) * DEG, node, varpi - node, lam - varpi, JUP_N, 0.8, tint(L4 ? '#c9a46e' : '#b89a72', r));
  }
  // Near-Earth asteroids
  for (let k = 0; k < 2000; k++) {
    const a = 0.8 + r() * 1.6;
    const e = 0.1 + r() * 0.6;
    if (a * (1 - e) > 1.3) { k--; continue; }
    b.push(a, e, Math.abs(b.gauss() * 10) * DEG, r() * 6.283, r() * 6.283, r() * 6.283, N_RATE / Math.pow(a, 1.5), 0.9, tint('#ff9d70', r, 0.3));
  }
  return b.points({ size: 1.6, opacity: 0.55 });
}

export function createKuiperBelt() {
  const b = new Builder(987);
  const r = b.r;
  // cold classical
  for (let k = 0; k < 9000; k++) {
    const a = 42 + r() * 5;
    b.push(a, Math.abs(b.gauss() * 0.04), Math.abs(b.gauss() * 2.5) * DEG, r() * 6.283, r() * 6.283, r() * 6.283, N_RATE / Math.pow(a, 1.5), 0.8 + r() * 0.6, tint('#c49a80', r));
  }
  // hot classical
  for (let k = 0; k < 5000; k++) {
    const a = 39.5 + r() * 8.5;
    b.push(a, Math.abs(b.gauss() * 0.08), Math.abs(b.gauss() * 13) * DEG, r() * 6.283, r() * 6.283, r() * 6.283, N_RATE / Math.pow(a, 1.5), 0.8 + r() * 0.6, tint('#a0b0d0', r));
  }
  // plutinos (2:3 with Neptune)
  for (let k = 0; k < 3000; k++) {
    const a = 39.4 + b.gauss() * 0.2;
    b.push(a, 0.1 + r() * 0.2, Math.abs(b.gauss() * 10) * DEG, r() * 6.283, r() * 6.283, r() * 6.283, N_RATE / Math.pow(a, 1.5), 0.9, tint('#b8c0d8', r));
  }
  // scattered disk
  for (let k = 0; k < 4000; k++) {
    const a = 50 + Math.pow(r(), 2) * 200;
    const q = 30 + r() * 10;
    const e = Math.min(0.95, 1 - q / a);
    b.push(a, e, Math.abs(b.gauss() * 18) * DEG, r() * 6.283, r() * 6.283, r() * 6.283, N_RATE / Math.pow(a, 1.5), 0.8, tint('#8a98c8', r));
  }
  return b.points({ size: 1.5, opacity: 0.5 });
}

export function createOortCloud() {
  const r = mulberry32(42);
  const N = 25000;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  for (let k = 0; k < N; k++) {
    const inner = k < N * 0.3;
    const rad = inner ? 2000 * Math.pow(10, r() * 1.0) : 20000 * Math.pow(5, r());
    // inner (Hills) cloud is flattened toward the ecliptic, outer cloud is spherical
    let z = 2 * r() - 1;
    if (inner) z *= 0.5;
    const ph = r() * Math.PI * 2, s = Math.sqrt(1 - z * z);
    pos.set([rad * s * Math.cos(ph), rad * z, -rad * s * Math.sin(ph)], k * 3);
    const c = tint('#8ea8d8', r, 0.4);
    col.set(c, k * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uS: { value: 1 }, uSunPos: { value: new THREE.Vector3() }, uOpacity: { value: 0.5 }, uPR: { value: 1 } },
    vertexShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
${GLSL_SCALE}
attribute vec3 color; uniform vec3 uSunPos; uniform float uOpacity; uniform float uPR;
varying vec3 vColor; varying float vAlpha;
void main() {
  vec4 mv = viewMatrix * vec4(uSunPos + mapHelio(position), 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = 1.5 * uPR;
  vColor = color; vAlpha = uOpacity;
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: pointFrag,
  });
  const p = new THREE.Points(geo, mat);
  p.frustumCulled = false;
  return p;
}

// Star field: drawn at infinity (rotation only), denser along the galactic plane.
export function createStarfield() {
  const r = mulberry32(7);
  const gnp = eqToEcl(radecToVec(192.85948, 27.12825));
  const gc = eqToEcl(radecToVec(266.405, -28.936));
  const gy = v3.cross(gnp, gc);
  const toThree = (v) => [v[0], v[2], -v[1]];
  const galactic = (l, b) => {
    const cb = Math.cos(b);
    return toThree(v3.add(v3.add(v3.scale(gc, cb * Math.cos(l)), v3.scale(gy, cb * Math.sin(l))), v3.scale(gnp, Math.sin(b))));
  };
  const pos = [], col = [], size = [];
  // real stars to magnitude 6 (Yale Bright Star Catalogue via d3-celestial), coloured by B−V
  const st = SKY.stars;
  for (let k = 0; k < st.length; k += 4) {
    pos.push(...skyDir(st[k], st[k + 1]));
    const mag = st[k + 2];
    const c = bvColor(st[k + 3]);
    const flux = Math.pow(10, -0.4 * (mag - 1.0));
    const br = Math.min(2.4, 0.22 + 1.1 * Math.sqrt(flux));
    col.push(c[0] * br, c[1] * br, c[2] * br);
    size.push(1.1 + Math.min(4.5, 2.2 * Math.sqrt(flux)));
  }
  // a dusting of fainter background stars below the catalogue limit
  const temps = ['#aabfff', '#cad7ff', '#f8f7ff', '#fff4ea', '#ffd2a1'];
  for (let k = 0; k < 7000; k++) {
    const z = 2 * r() - 1, ph = r() * Math.PI * 2, s = Math.sqrt(1 - z * z);
    pos.push(s * Math.cos(ph), z, s * Math.sin(ph));
    const c = new THREE.Color(temps[Math.floor(r() * temps.length)]);
    const br = 0.1 + 0.12 * r();
    col.push(c.r * br, c.g * br, c.b * br);
    size.push(0.9 + r() * 0.5);
  }
  // Milky Way: many faint stars concentrated toward the plane and the galactic centre
  for (let k = 0; k < 70000; k++) {
    const l = r() * Math.PI * 2;
    const bulge = Math.exp(-Math.pow(Math.atan2(Math.sin(l), Math.cos(l)) / 0.7, 2));
    const width = 0.06 + 0.12 * bulge;
    const u = r() || 1e-9, v = r();
    const b = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) * width;
    if (r() > 0.35 + 0.65 * bulge && r() < 0.5) continue;
    pos.push(...galactic(l, b));
    const warm = 0.5 + 0.5 * bulge;
    const br = 0.12 + r() * 0.18;
    col.push(br * (0.8 + 0.3 * warm), br * (0.8 + 0.12 * warm), br * (1.0 - 0.15 * warm));
    size.push(0.8 + r() * 0.8);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('size', new THREE.Float32BufferAttribute(size, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: false, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { uPR: { value: 1 }, uBright: { value: 1 } },
    vertexShader: /* glsl */ `
attribute vec3 color; attribute float size; uniform float uPR; uniform float uBright;
varying vec3 vColor;
void main() {
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
  gl_Position = p.xyww;
  gl_PointSize = size * uPR;
  vColor = color * uBright;
}`,
    fragmentShader: /* glsl */ `
varying vec3 vColor;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  gl_FragColor = vec4(vColor * smoothstep(0.5, 0.0, d) * 1.4, 1.0);
  gl_FragColor.rgb = pow(clamp(gl_FragColor.rgb, 0.0, 64.0), vec3(2.2)); // display → linear (HDR pipeline)
}`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = -1000;
  return pts;
}

void NOISE;
