// Earth-orbit catalogue: every tracked active satellite (and major debris clouds) from
// CelesTrak general-perturbation elements, propagated on the GPU with Kepler + J2 drift.
// Falls back to a synthetic population if the catalogue cannot be downloaded.
import * as THREE from 'three';
import { KEPLER } from './glsl.js';
import { GLSL_SCALE } from '../sim/scale.js';
import { DEG, jdFromISO, mulberry32, OBLIQUITY } from '../astro/core.js';
import { makeEarthSatEl } from '../sim/system.js';

export const SAT_TYPES = [
  { key: 'station', label: 'Space stations', color: '#ff5d5d' },
  { key: 'starlink', label: 'Starlink', color: '#7fb8ff' },
  { key: 'oneweb', label: 'OneWeb / Kuiper', color: '#b48cff' },
  { key: 'nav', label: 'Navigation (GPS, Galileo, GLONASS, BeiDou)', color: '#7dff9a' },
  { key: 'geo', label: 'Geostationary', color: '#ffd36b' },
  { key: 'leo', label: 'Other LEO', color: '#e6e6e6' },
  { key: 'meo', label: 'Other MEO / HEO', color: '#ff9de2' },
  { key: 'debris', label: 'Debris', color: '#ff8a3d' },
];
const TYPE_INDEX = Object.fromEntries(SAT_TYPES.map((t, i) => [t.key, i]));

const GROUPS = [
  ['active', false],
  ['cosmos-1408-debris', true],
  ['fengyun-1c-debris', true],
  ['iridium-33-debris', true],
  ['cosmos-2251-debris', true],
];
const CACHE = 'space-sim-celestrak-v1';
const MAX_AGE_MS = 8 * 3600 * 1000;

async function fetchGroup(group) {
  const path = `/NORAD/elements/gp.php?GROUP=${group}&FORMAT=json`;
  const urls = [`/celestrak${path}`, `https://celestrak.org${path}`];
  let cache = null;
  try { cache = await caches.open(CACHE); } catch { /* no Cache API */ }
  const key = `https://cache.local${path}`;
  let stale = null;
  if (cache) {
    const hit = await cache.match(key);
    if (hit) {
      const age = Date.now() - Number(hit.headers.get('x-fetched') || 0);
      const data = await hit.clone().json().catch(() => null);
      if (data && age < MAX_AGE_MS) return data;
      stale = data;
    }
  }
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const text = await res.text();
      const data = JSON.parse(text);
      if (!Array.isArray(data) || !data.length) continue;
      if (cache) await cache.put(key, new Response(text, { headers: { 'x-fetched': String(Date.now()), 'content-type': 'application/json' } }));
      return data;
    } catch { /* try next */ }
  }
  return stale;
}

function classify(name, nRevDay, debris) {
  if (debris || /\bDEB\b|R\/B|DEBRIS/.test(name)) return 'debris';
  if (/^ISS|ZARYA|TIANHE|CSS|TIANGONG|WENTIAN|MENGTIAN/.test(name)) return 'station';
  if (/STARLINK/.test(name)) return 'starlink';
  if (/ONEWEB|KUIPER/.test(name)) return 'oneweb';
  if (/NAVSTAR|GPS|GLONASS|COSMOS 2[45]\d\d|GALILEO|BEIDOU|IRNSS|QZS|NAVIC/.test(name)) return 'nav';
  if (nRevDay > 0.9 && nRevDay < 1.1) return 'geo';
  if (nRevDay > 11) return 'leo';
  return 'meo';
}

export class SatelliteLayer {
  constructor() {
    this.points = null;
    this.byNorad = new Map();
    this.counts = {};
    this.total = 0;
    this.source = 'loading';
    this.refJD = jdFromISO(new Date().toISOString());
    this.group = new THREE.Group();
  }

  async load(onDone) {
    const records = [];
    try {
      const results = await Promise.all(GROUPS.map(([g, deb]) => fetchGroup(g).then((d) => ({ d, deb }))));
      for (const { d, deb } of results) if (d) for (const r of d) records.push([r, deb]);
    } catch { /* ignore */ }
    let sats;
    if (records.length > 100) {
      this.source = 'CelesTrak (live elements)';
      const seen = new Set();
      sats = [];
      for (const [r, deb] of records) {
        if (seen.has(r.NORAD_CAT_ID)) continue;
        seen.add(r.NORAD_CAT_ID);
        const n = r.MEAN_MOTION * 2 * Math.PI;
        if (!(n > 0) || r.ECCENTRICITY >= 1) continue;
        const el = makeEarthSatEl({
          n, e: r.ECCENTRICITY, i: r.INCLINATION * DEG, raan: r.RA_OF_ASC_NODE * DEG, argp: r.ARG_OF_PERICENTER * DEG,
          M0: r.MEAN_ANOMALY * DEG, epochJD: jdFromISO(r.EPOCH),
        });
        el.name = r.OBJECT_NAME;
        el.type = classify(r.OBJECT_NAME || '', r.MEAN_MOTION, deb);
        if (el.a < 6400) continue;
        sats.push(el);
        this.byNorad.set(Number(r.NORAD_CAT_ID), el);
      }
    } else {
      this.source = 'synthetic (CelesTrak unreachable)';
      sats = this.synthetic();
    }
    this.build(sats);
    onDone?.(this);
  }

  synthetic() {
    const r = mulberry32(99);
    const out = [];
    const add = (alt, e, iDeg, raan, M, type) =>
      out.push(Object.assign(makeEarthSatEl({ a: 6378 + alt, e, i: iDeg * DEG, raan, argp: r() * 6.28, M0: M, epochJD: this.refJD }), { type }));
    for (let p = 0; p < 72; p++) for (let s = 0; s < 22; s++) add(550, 0.0001, 53, (p / 72) * 6.283, (s / 22) * 6.283 + p * 0.1, 'starlink');
    for (let p = 0; p < 36; p++) for (let s = 0; s < 20; s++) add(540, 0.0001, 43, (p / 36) * 6.283, (s / 20) * 6.283, 'starlink');
    for (let p = 0; p < 18; p++) for (let s = 0; s < 36; s++) add(1200, 0.0002, 87.9, (p / 18) * 3.14, (s / 36) * 6.283, 'oneweb');
    for (let p = 0; p < 6; p++) for (let s = 0; s < 5; s++) add(20180, 0.005, 55, (p / 6) * 6.283, (s / 5) * 6.283, 'nav');
    for (let k = 0; k < 550; k++) add(35786, 0.0003, r() * 2, r() * 6.283, r() * 6.283, 'geo');
    for (let k = 0; k < 2500; k++) add(400 + r() * 1200, r() * 0.02, [97.5, 51.6, 65, 82, 28.5][k % 5] + r(), r() * 6.283, r() * 6.283, 'leo');
    for (let k = 0; k < 2500; k++) add(700 + r() * 600, r() * 0.03, 70 + r() * 30, r() * 6.283, r() * 6.283, 'debris');
    return out;
  }

  build(sats) {
    const N = sats.length;
    const A = new Float32Array(N * 4), B = new Float32Array(N * 4), C = new Float32Array(N * 4), col = new Float32Array(N * 3);
    const colors = SAT_TYPES.map((t) => new THREE.Color(t.color));
    this.counts = {};
    sats.forEach((s, k) => {
      A.set([s.a, s.e, s.i, s.raan], k * 4);
      B.set([s.argp, s.M0, s.n, s.epochJD - this.refJD], k * 4);
      const ti = TYPE_INDEX[s.type] ?? 5;
      C.set([s.raanDot, s.argpDot, ti, 0], k * 4);
      const c = colors[ti];
      col.set([c.r, c.g, c.b], k * 3);
      this.counts[s.type] = (this.counts[s.type] || 0) + 1;
    });
    this.total = N;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('elA', new THREE.BufferAttribute(A, 4));
    geo.setAttribute('elB', new THREE.BufferAttribute(B, 4));
    geo.setAttribute('elC', new THREE.BufferAttribute(C, 4));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const co = Math.cos(OBLIQUITY), so = Math.sin(OBLIQUITY);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: {
        uS: { value: 1 }, uT: { value: 0 }, uEarthPos: { value: new THREE.Vector3() }, uRkm: { value: 6378.137 }, uRdisp: { value: 1 },
        uPR: { value: 1 }, uAlpha: { value: 1 }, uMask: { value: new Float32Array(8).fill(1) }, uSize: { value: 2.2 },
      },
      vertexShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
${GLSL_SCALE}
${KEPLER}
attribute vec4 elA; attribute vec4 elB; attribute vec4 elC; attribute vec3 color;
uniform float uT; uniform vec3 uEarthPos; uniform float uRkm; uniform float uRdisp; uniform float uPR; uniform float uAlpha;
uniform float uMask[8]; uniform float uSize;
varying vec3 vColor; varying float vAlpha;
void main() {
  float dt = uT - elB.w;
  float M = mod(elB.y + elB.z * dt, 6.2831853);
  vec3 q = keplerPos(elA.x, elA.y, elA.z, elA.w + elC.x * dt, elB.x + elC.y * dt, M);
  vec3 ecl = vec3(q.x, q.y * ${co.toFixed(8)} + q.z * ${so.toFixed(8)}, -q.y * ${so.toFixed(8)} + q.z * ${co.toFixed(8)});
  vec3 world = uEarthPos + mapLocal(eclToThree(ecl), uRkm, uRdisp);
  vec4 mv = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mv;
  int ti = int(elC.z + 0.5);
  float m = 1.0;
  for (int k = 0; k < 8; k++) if (k == ti) m = uMask[k];
  gl_PointSize = uSize * uPR * m;
  vColor = color; vAlpha = uAlpha * m;
  #include <logdepthbuf_vertex>
}`,
      fragmentShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vColor; varying float vAlpha;
void main() {
  #include <logdepthbuf_fragment>
  if (vAlpha < 0.01) discard;
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  gl_FragColor = vec4(vColor, vAlpha * smoothstep(0.5, 0.2, d));
  gl_FragColor.rgb = pow(clamp(gl_FragColor.rgb, 0.0, 64.0), vec3(2.2)); // display → linear (HDR pipeline)
}`,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    this.group.add(this.points);
  }

  update(jd, earth, earthRender, s, pr, enabledMask) {
    if (!this.points) return;
    const u = this.points.material.uniforms;
    u.uT.value = jd - this.refJD;
    u.uEarthPos.value.copy(earthRender);
    u.uRdisp.value = earth.dispR;
    u.uS.value = s;
    u.uPR.value = pr;
    // the catalogue describes the present day; fade it out far from the element epochs
    const yrs = Math.abs(jd - this.refJD) / 365.25;
    u.uAlpha.value = Math.max(0, Math.min(1, 1.5 - yrs));
    SAT_TYPES.forEach((t, i) => (u.uMask.value[i] = enabledMask[t.key] === false ? 0 : 1));
  }
}
