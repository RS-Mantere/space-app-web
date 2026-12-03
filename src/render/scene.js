// Builds and updates every visible object. All positions are rendered relative to a
// floating origin (the camera focus) computed in double precision, so a rover on Mars and
// Voyager 1 at 170 AU can both be viewed up close without float jitter.
import * as THREE from 'three';
import { createPlanetMaterial, createSunMaterial } from './planetMaterial.js';
import { createRings } from './rings.js';
import { createAsteroidBelt, createKuiperBelt, createOortCloud, createStarfield, createConstellations, skyReady } from './particles.js';
import { SatelliteLayer } from './satellites.js';
import { buildModel, buildShadow } from './models.js';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { OrbitLine } from './orbits.js';
import { createComet } from './comets.js';
import { createPlasma, createVapor, plasmaIntensity, vaporIntensity } from './effects.js';
import { ATMOS, createAtmosphere } from './atmosphere.js';
import { shapeAxes } from '../sim/system.js';
import { localFactor } from '../sim/scale.js';
import { AU_KM, v3, hashRand } from '../astro/core.js';

const TEX = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/textures/planets/';
const WM = 'https://upload.wikimedia.org/wikipedia/commons/';
const MAPS = {
  mercury: WM + '9/92/Solarsystemscope_texture_2k_mercury.jpg',
  venus: WM + '6/63/Solarsystemscope_texture_2k_venus_atmosphere.jpg',
  moon: WM + '2/26/Solarsystemscope_texture_2k_moon.jpg',
  mars: WM + '4/46/Solarsystemscope_texture_2k_mars.jpg',
  jupiter: WM + 'b/be/Solarsystemscope_texture_2k_jupiter.jpg',
  saturn: WM + 'e/ea/Solarsystemscope_texture_2k_saturn.jpg',
  uranus: WM + '9/95/Solarsystemscope_texture_2k_uranus.jpg',
  neptune: WM + '1/1e/Solarsystemscope_texture_2k_neptune.jpg',
  europa: WM + '2/26/Europa_Voyager_GalileoSSI_global_mosaic.jpg',
  callisto: WM + '9/96/Callisto_USGS_global_small.jpg',
  enceladus: WM + 'thumb/a/aa/Enceladus_Color_Map.jpg/1920px-Enceladus_Color_Map.jpg',
  triton: WM + 'thumb/6/6a/Triton_Map.jpg/1920px-Triton_Map.jpg',
  pluto: WM + 'thumb/a/ad/Pluto_color_mapmosaic.jpg/1920px-Pluto_color_mapmosaic.jpg',
  ceres: WM + '6/67/PIA19606-Ceres-Dawn-GlobalMap-Unannotated-20150728.jpg',
  vesta: WM + '6/6c/Vesta_map_for_GeoHack.png',
};
const HI_MAPS = {
  mars: WM + '7/70/Solarsystemscope_texture_8k_mars.jpg',
  jupiter: WM + '5/5e/Solarsystemscope_texture_8k_jupiter.jpg',
  saturn: WM + '1/1e/Solarsystemscope_texture_8k_saturn.jpg',
};

const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _m3 = new THREE.Matrix4();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _d = new THREE.Vector3(), _e = new THREE.Vector3();
const Y_AXIS = new THREE.Vector3(0, 1, 0);

// Sphere levels of detail, shared by every body. The level is chosen from the on-screen radius
// so the silhouette error stays below about a quarter pixel.
const SPHERE_SEGS = [8, 16, 32, 64, 128, 256];
const SPHERES = SPHERE_SEGS.map((n) => new THREE.SphereGeometry(1, n, Math.max(4, n / 2)));
function sphereLevel(pixR) {
  const need = Math.PI * Math.sqrt(Math.max(pixR, 0) * 8);
  for (let i = 0; i < SPHERE_SEGS.length; i++) if (SPHERE_SEGS[i] >= need) return i;
  return SPHERE_SEGS.length - 1;
}

// Mesh of an irregular shape model (unit = mean radius), two levels of detail.
function shapeGeometry(model, detail) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const l = Math.hypot(x, y, z), r = model.r(x / l, y / l, z / l);
    p.setXYZ(i, (x / l) * r, (y / l) * r, (z / l) * r);
  }
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

// Ground patch template: a spherical cap around the pole (+Y) of the unit sphere with rings spaced
// geometrically from 1e-9 rad to 0.3 rad, so it is millimetre-fine under the anchor and coarse far
// away (a single mesh gives terrain LOD from orbit down to a rover's wheels). Vertices are stored
// relative to the pole so they keep float32 precision.
let PATCH_GEOM = null;
const PATCH_MAX = 0.3;
function patchGeometry() {
  if (PATCH_GEOM) return PATCH_GEOM;
  const NR = 300, NS = 160, t0 = 1e-9;
  const pos = new Float32Array((1 + NR * NS) * 3), nor = new Float32Array((1 + NR * NS) * 3);
  nor[1] = 1;
  let k = 3;
  for (let r = 0; r < NR; r++) {
    const th = t0 * Math.pow(PATCH_MAX / t0, r / (NR - 1));
    const st = Math.sin(th), ct = Math.cos(th), dy = -2 * Math.sin(th / 2) ** 2;
    for (let j = 0; j < NS; j++) {
      const ph = ((j + (r % 2) * 0.5) / NS) * Math.PI * 2;
      const x = st * Math.cos(ph), z = st * Math.sin(ph);
      pos[k] = x; pos[k + 1] = dy; pos[k + 2] = z;
      nor[k] = x; nor[k + 1] = ct; nor[k + 2] = z;
      k += 3;
    }
  }
  const idx = [];
  const v = (r, j) => 1 + r * NS + (j % NS);
  for (let j = 0; j < NS; j++) idx.push(0, v(0, j + 1), v(0, j));
  for (let r = 0; r < NR - 1; r++) for (let j = 0; j < NS; j++) {
    // odd rings are rotated half a step; pick the diagonal that follows the offset
    const a = v(r, j), b = v(r, j + 1), c = v(r + 1, j), d = v(r + 1, j + 1);
    if (r % 2 === 0) idx.push(a, b, d, a, d, c);
    else idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(idx);
  PATCH_GEOM = g;
  return g;
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const t3 = (v, out = new THREE.Vector3()) => out.set(v[0], v[2], -v[1]);

function basisQuat(B, q) {
  t3(B.m, _a); t3(B.p, _b); _c.crossVectors(_a, _b);
  _m.makeBasis(_a, _b, _c);
  return q.setFromRotationMatrix(_m);
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(255,250,235,1)');
  grd.addColorStop(0.08, 'rgba(255,235,190,0.9)');
  grd.addColorStop(0.2, 'rgba(255,190,110,0.35)');
  grd.addColorStop(0.5, 'rgba(255,140,60,0.08)');
  grd.addColorStop(1, 'rgba(255,120,40,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A dim studio-like sky: faint blue-grey "planet" glow below, a brighter warm patch, black above.
function spaceEnvironment(renderer) {
  const env = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vD; void main(){
      float y = vD.y;
      vec3 c = mix(vec3(0.10, 0.12, 0.16), vec3(0.015), smoothstep(-0.6, 0.4, y));
      c += vec3(1.0, 0.92, 0.8) * pow(max(dot(vD, normalize(vec3(0.6, 0.5, 0.6))), 0.0), 24.0) * 2.0;
      gl_FragColor = vec4(c, 1.0); }`,
  });
  env.add(new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat));
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(env, 0.02);
  pm.dispose();
  return rt.texture;
}

export class SceneManager {
  constructor(renderer, system) {
    this.renderer = renderer;
    this.system = system;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x000000);
    this.records = [];
    this.byId = new Map();
    this.origin = [0, 0, 0];
    this.sunRender = new THREE.Vector3();
    this.toggles = {
      orbits: true, moonOrbits: true, smallOrbits: false, trajectories: 'selected', asteroids: true, kuiper: true, oort: false, stars: true, constellations: false,
      satellites: true, spacecraft: true, surface: true, comets: true, satTypes: {},
    };

    this.stars = createStarfield();
    this.constellations = createConstellations();
    this.scene.add(this.stars, this.constellations);
    // real stars arrive with the catalogue chunk: rebuild the sky once it has loaded
    skyReady.then(() => {
      for (const o of [this.stars, this.constellations]) { this.scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
      this.stars = createStarfield();
      this.constellations = createConstellations();
      this.scene.add(this.stars, this.constellations);
      this.onSky && this.onSky();
    });
    this.belt = createAsteroidBelt();
    this.kuiper = createKuiperBelt();
    this.oort = createOortCloud();
    this.scene.add(this.belt, this.kuiper, this.oort);
    this.sats = new SatelliteLayer();
    this.scene.add(this.sats.group);

    // soft reflection environment for spacecraft metals and foil (otherwise they reflect black)
    this.scene.environment = spaceEnvironment(renderer);

    this.sunLight = new THREE.PointLight(0xffffff, 3.2, 0, 0);
    this.ambient = new THREE.AmbientLight(0xffffff, 0.35);
    this.scene.add(this.sunLight, this.ambient);

    for (const b of system.list) this.createRecord(b);
    this.setupOccluders();
    this.loadTextures();

    // detailed ground patch for surface close-ups
    this.patch = null;
    this.patchFor = null;
  }

  createRecord(b) {
    const rec = { body: b, obj: new THREE.Group(), mesh: null, line: null };
    this.scene.add(rec.obj);
    if (b.category === 'star') {
      rec.mat = createSunMaterial();
      rec.mesh = new THREE.Mesh(SPHERES[4], rec.mat);
      rec.obj.add(rec.mesh);
      rec.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      rec.glow.renderOrder = 5;
      rec.obj.add(rec.glow);
    } else if (b.category === 'spacecraft' || b.category === 'surface') {
      rec.mesh = buildModel(b.kind);
      rec.obj.add(rec.mesh);
      if (b.category === 'surface') {
        rec.shadow = buildShadow(b.kind);
        rec.obj.add(rec.shadow);
      }
    } else {
      rec.mat = createPlanetMaterial(b.style, b.radiusKm, hashRand(b.id) * 100);
      if (b.model) rec.shapeGeoms = [null, null]; // built on first use
      rec.mesh = new THREE.Mesh(SPHERES[2], rec.mat);
      rec.obj.add(rec.mesh);
      if (ATMOS[b.id]) {
        rec.atmo = createAtmosphere(ATMOS[b.id]);
        rec.atmoTop = ATMOS[b.id].top;
        rec.mat.uniforms.uAtmoStrength.value *= 0.15; // the shell does the limb now
        this.scene.add(rec.atmo);
      }
      if (b.rings) {
        rec.rings = createRings(b.rings, b.id);
        this.scene.add(rec.rings);
        const ru = rec.mat.uniforms, ri = b.rings;
        ru.uRingKind.value = ri.kind === 'saturn' ? 0 : 1;
        ru.uRingIn.value = ri.inner * 0.98; ru.uRingOut.value = ri.kind === 'saturn' ? 2.3 : ri.outer;
        ru.uRingOp.value = ri.kind === 'saturn' ? ri.opacity : ri.opacity * 0.3;
      }
      if (b.category === 'comet' || b.id === 'borisov' || b.id === 'atlas3i') {
        rec.tail = createComet(Math.floor(hashRand(b.id) * 1e6));
        this.scene.add(rec.tail);
      }
    }
    if (b.orbitPath) {
      const op = b.category === 'planet' ? 0.55 : b.category === 'moon' ? 0.4 : b.category === 'spacecraft' ? 0.8 : 0.35;
      rec.line = new OrbitLine(b.orbitColor || '#888888', op);
      this.scene.add(rec.line.line);
    }
    this.records.push(rec);
    this.byId.set(b.id, rec);
  }

  setupOccluders() {
    // each body receives eclipse shadows from its parent and its largest moons
    for (const rec of this.records) {
      if (!rec.mat || !rec.mat.uniforms.uOcc) continue;
      const b = rec.body;
      const occ = [];
      if (b.parentId && b.parentId !== 'sun') occ.push(this.system.get(b.parentId));
      const moons = b.children.filter((c) => c.category === 'moon').sort((x, y) => y.radiusKm - x.radiusKm);
      for (const m of moons) if (occ.length < 4 && m.radiusKm > b.radiusKm * 0.02) occ.push(m);
      if (b.parentId && b.parentId !== 'sun') {
        const sib = this.system.get(b.parentId).children.filter((c) => c !== b && c.category === 'moon' && c.radiusKm > 1000);
        for (const s of sib) if (occ.length < 4) occ.push(s);
      }
      rec.occ = occ;
    }
  }

  // Photo maps. Solar System Scope (CC BY 4.0) and NASA/USGS mosaics via Wikimedia Commons;
  // Earth from the three.js examples. `hi` maps are fetched only when the body is large on screen.
  loadTextures() {
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    this.texLoader = loader;
    this.maxTex = this.renderer.capabilities.maxTextureSize;
    const apply = (id, url, uni, flag, srgb = true, width = 2048) => {
      const rec = this.byId.get(id);
      if (!rec || !rec.mat) return;
      loader.load(url, (t) => {
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
        t.wrapS = THREE.RepeatWrapping;
        const u = rec.mat.uniforms;
        if (u[uni].value && u[uni].value !== t) u[uni].value.dispose();
        u[uni].value = t;
        u[flag].value = 1;
        if (uni === 'uMap') u.uMapTexel.value = (Math.PI * 2) / (t.image?.width || width);
        if (rec.atmoMat) rec.atmoMat.needsUpdate = true;
      }, undefined, () => { /* procedural fallback stays */ });
    };
    this.applyTexture = apply;
    apply('earth', TEX + 'earth_atmos_2048.jpg', 'uMap', 'uHasMap');
    apply('earth', TEX + 'earth_lights_2048.png', 'uNight', 'uHasNight');
    apply('earth', TEX + 'earth_specular_2048.jpg', 'uSpec', 'uHasSpec', false);
    apply('earth', TEX + 'earth_clouds_1024.png', 'uClouds', 'uHasClouds', false);
    for (const [id, url] of Object.entries(MAPS)) apply(id, url, 'uMap', 'uHasMap');
    this.hiPending = new Set(Object.keys(HI_MAPS).filter(() => this.maxTex >= 8192));
  }

  // swap in an 8k map the first time a body fills a good part of the screen
  upgradeTextures() {
    if (!this.hiPending || !this.hiPending.size) return;
    for (const id of this.hiPending) {
      const rec = this.byId.get(id);
      if (rec && rec.shown && rec.pixR > 700) {
        this.hiPending.delete(id);
        this.applyTexture(id, HI_MAPS[id], 'uMap', 'uHasMap', true, 8192);
      }
    }
  }

  // Replay craft: +Y along the velocity (prograde), against it (retro: capsules entering heat
  // shield first, boosters falling engines first) or away from the body below (radial); roll
  // keeps the local vertical up. Engine plumes show during burns.
  orientReplay(rec, b, st, jd, time) {
    const par = b.curParent;
    const up = _a.set(1, 0, 0);
    if (par) { const pr = this.byId.get(par.id); if (pr && pr.render) up.copy(rec.render).sub(pr.render); }
    if (up.lengthSq() < 1e-40) up.set(0, 1, 0);
    up.normalize();
    let y = _b.copy(up);
    if (st.att !== 'radial') {
      const v = this.system.replayVelocity(b, jd, st.craft);
      const sp = Math.hypot(v[0], v[1], v[2]);
      // on the pad / at rest: stand upright
      if (sp > 0.002) {
        y.set(v[0], v[2], -v[1]).normalize();
        if (st.att === 'retro') y.negate();
        if (sp < 0.05) y.lerp(up, 1 - sp / 0.05).normalize();
      }
    }
    if (st.att === 'glide' || st.att === 'belly') {
      // winged / belly-flop flight: glide = nose along the velocity, belly (−X) down; belly = body
      // horizontal along the ground track, heat shield (−Z) down
      if (st.att === 'belly') { y.addScaledVector(up, -y.dot(up)); if (y.lengthSq() < 1e-12) y.set(1, 0, 0); y.normalize(); }
      const w = _c.copy(up).addScaledVector(y, -up.dot(y));
      if (w.lengthSq() < 1e-12) w.set(0, 1, 0);
      w.normalize();
      if (st.att === 'glide') _m.makeBasis(w, y, _e.crossVectors(w, y));
      else _m.makeBasis(_e.crossVectors(y, w), y, w);
    } else {
      const x = _c.crossVectors(y, up);
      if (x.lengthSq() < 1e-10) x.crossVectors(y, Math.abs(y.y) < 0.9 ? Y_AXIS : _d.set(1, 0, 0));
      x.normalize();
      const z = _e.crossVectors(x, y);
      _m.makeBasis(x, y, z);
    }
    rec.mesh.quaternion.setFromRotationMatrix(_m);
    this.updateFlightFx(rec, b, st, jd, time, up);
    const plumes = rec.mesh.userData.plumes || [];
    const burn = st.burn;
    for (const pm of plumes) {
      pm.visible = !!burn;
      if (!burn) continue;
      const u = pm.material.uniforms;
      u.uTime.value = time;
      u.uVac.value = burn[2] ? 1 : 0;
      u.uI.value = Math.min(1, (jd - burn[0]) * 86400 / 1.5) * Math.min(1, (burn[1] - jd) * 86400 / 1.0);
      const base = pm.userData.base;
      pm.scale.set(base.r * (burn[2] ? 14 : 6), base.len * (burn[2] ? 0.7 : 1), base.r * (burn[2] ? 14 : 6));
    }
  }

  // re-entry plasma and transonic vapour, from the air-relative speed and altitude
  updateFlightFx(rec, b, st, jd, time, up) {
    const par = b.curParent;
    let I = 0, V = 0;
    const v = par && b.local ? this.system.replayVelocity(b, jd, st.craft) : null;
    const sp = v ? Math.hypot(v[0], v[1], v[2]) : 0;
    const alt = par && b.local ? Math.hypot(b.local[0], b.local[1], b.local[2]) - par.radiusKm : 1e9;
    if (v && alt < 140) {
      I = plasmaIntensity(par.id, alt, sp);
      const climbing = (v[0] * up.x + v[2] * up.y - v[1] * up.z) > 0 && !!st.burn;
      V = vaporIntensity(par.id, alt, sp, climbing);
    }
    b.flight_ = v && alt < 140 ? { alt, sp, par: par.id } : null;
    if (!I && !V) { if (rec.fx) rec.fx.plasma.visible = rec.fx.vapor.visible = false; return; }
    if (!rec.fx) {
      rec.fx = { plasma: createPlasma(), vapor: createVapor() };
      rec.obj.add(rec.fx.plasma, rec.fx.vapor);
    }
    const dir = _d.set(v[0], v[2], -v[1]).normalize();
    const q = _q.setFromUnitVectors(Y_AXIS, dir);
    const R = rec.mesh.scale.x / 2;
    const { plasma, vapor } = rec.fx;
    plasma.visible = I > 0.01;
    if (plasma.visible) {
      plasma.quaternion.copy(q);
      plasma.scale.setScalar(R * 1.25);
      const u = plasma.material.uniforms;
      u.uI.value = I; u.uTime.value = time; u.uTail.value = 3 + 9 * Math.min(1, I);
      // Mars' CO₂ plasma glows whiter-violet than Earth's N₂/O₂ orange-pink
      if (par.id === 'mars') { u.uHot.value.setRGB(1.0, 0.7, 0.55); u.uCool.value.setRGB(0.75, 0.6, 1.0); }
      else { u.uHot.value.setRGB(1.0, 0.42, 0.22); u.uCool.value.setRGB(1.0, 0.62, 0.85); }
    }
    vapor.visible = V > 0.02;
    if (vapor.visible) {
      vapor.quaternion.copy(q);
      // a collar a few body diameters wide around the upper stack (R is half the vehicle length)
      vapor.scale.set(R * 0.11, R * 0.22, R * 0.11);
      vapor.position.copy(dir).multiplyScalar(R * 0.3);
      vapor.material.uniforms.uI.value = V;
      vapor.material.uniforms.uTime.value = time;
    }
  }

  renderPos(b, out = new THREE.Vector3()) {
    return out.set(b.disp[0] - this.origin[0], b.disp[2] - this.origin[2], -(b.disp[1] - this.origin[1]));
  }

  // display-space extent of an orbit line (for fading)
  lineExtent(line, s) {
    if (line.helio) return 10 * Math.pow(line.extent / AU_KM, 1 - 0.4 * s);
    const p = line.parent;
    return p.dispR * localFactor(line.extent / p.radiusKm, s);
  }

  // fraction of the solar disc visible from body b (0 = umbra, 1 = full sun)
  sunlightAt(b, jd) {
    const sys = this.system, sun = sys.get('sun');
    const par = b.curParent;
    if (!par || par === sun) return 1;
    const P = sys.helioAt(b, jd);
    const occ = [par, ...par.children.filter((c) => c.category === 'moon' && c.radiusKm > 500)];
    const gp = par.curParent || (par.parentId && sys.get(par.parentId));
    if (gp && gp !== sun) occ.push(gp, ...gp.children.filter((c) => c !== par && c.category === 'moon' && c.radiusKm > 1000));
    const dS = v3.len(P), toS = v3.scale(P, -1 / dS), aS = sun.radiusKm / dS;
    let f = 1;
    for (const o of occ) {
      if (o === b) continue;
      const O = v3.sub(sys.helioAt(o, jd), P), dO = v3.len(O);
      const R = o.radiusKm * (b.category === 'surface' && o === par ? 0.999 : 1);
      if (dO < R * 0.98) continue;
      const aO = Math.asin(Math.min(1, R / dO));
      const th = Math.acos(Math.max(-1, Math.min(1, v3.dot(O, toS) / dO)));
      if (th >= aO + aS) continue;
      if (aO >= aS && th <= aO - aS) return 0;
      const x = (th - Math.abs(aO - aS)) / (2 * Math.min(aO, aS));
      f *= Math.max(aO < aS ? 1 - (aO * aO) / (aS * aS) : 0, Math.min(1, x * x * (3 - 2 * x)));
    }
    return f;
  }

  update(ctx) {
    const { jd, s, camera, focus, pixelRatio, time } = ctx;
    const sys = this.system;
    const sun = sys.get('sun');
    this.renderPos(sun, this.sunRender);
    this.sunLight.position.copy(this.sunRender);
    // craft models are lit by one point light without shadow maps: dim it when the followed craft
    // (or surface object) is in a planet's or moon's shadow — orbital night, eclipses, sunset
    const lightF = focus && (focus.category === 'spacecraft' || focus.category === 'surface') ? this.sunlightAt(focus, jd) : 1;
    this.sunLight.intensity = 3.2 * lightF;
    this.ambient.intensity = 0.1 + 0.25 * lightF;
    const camPos = camera.position;
    const tmp = new THREE.Vector3();
    const T = this.toggles;
    // pixels per display unit at distance 1
    const pixK = this.renderer.domElement.clientHeight / 2 / Math.tan((camera.fov * Math.PI) / 360);
    const shrinkFor = this.patchFor && this.patchFor.parent;
    this.skyDim = 1;

    for (const rec of this.records) {
      const b = rec.body;
      let show = b.visible;
      if (b.category === 'spacecraft' && !T.spacecraft) show = false;
      if (b.category === 'surface' && !T.surface) show = false;
      if ((b.category === 'comet' || b.category === 'interstellar') && !T.comets) show = false;
      rec.shown = show;
      rec.obj.visible = show;
      if (rec.rings) rec.rings.visible = show;
      if (rec.tail) rec.tail.visible = show;
      if (rec.atmo) rec.atmo.visible = show;
      if (!show) { if (rec.line) rec.line.line.visible = false; continue; }

      const p = this.renderPos(b, rec.obj.position);
      rec.render = p;
      const R = b.dispR;
      const dist = Math.max(p.distanceTo(camPos), 1e-30);
      const pixR = (R / dist) * pixK;
      rec.pixR = pixR;

      if (b.category === 'star') {
        rec.mesh.geometry = SPHERES[sphereLevel(pixR)];
        rec.mesh.scale.setScalar(R);
        rec.mat.uniforms.uTime.value = time;
        const d = p.distanceTo(camPos);
        const g = Math.max(R * 9, d * 0.045);
        rec.glow.scale.set(g, g, 1);
      } else if (b.category === 'spacecraft') {
        const st = b.replay ? b.status_ : null;
        if (st && st.kind !== rec.kind) {
          // next vehicle stage: swap the model
          rec.models = rec.models || { [b.kind]: rec.mesh };
          rec.obj.remove(rec.mesh);
          rec.mesh = rec.models[st.kind] || (rec.models[st.kind] = buildModel(st.kind));
          rec.obj.add(rec.mesh);
          rec.kind = st.kind;
        }
        // sub-pixel models draw nothing useful: skip them (the label dot marks them); a burning
        // engine stays visible a little longer
        rec.mesh.visible = pixR > (st && st.burn ? 0.05 : 0.25);
        if (!rec.mesh.visible) { if (rec.fx) rec.fx.plasma.visible = rec.fx.vapor.visible = false; continue; }
        rec.mesh.scale.setScalar(R * 2);
        const earthR = this.byId.get('earth').render;
        if (st) {
          this.orientReplay(rec, b, st, jd, time);
        } else if (b.kind === 'iss' || b.kind === 'tiangong' || b.kind === 'hubble') {
          // nadir-pointing: +Y away from Earth
          const up = _b.copy(p).sub(earthR).normalize();
          const x = _a.set(0, 1, 0).cross(up);
          if (x.lengthSq() < 1e-9) x.set(1, 0, 0);
          x.normalize();
          _c.crossVectors(x, up);
          _m.makeBasis(x, up, _c);
        } else {
          // +Z (antenna) at Earth; Sun-facing for JWST / Gaia / Parker heat shields
          const target = b.kind === 'jwst' || b.kind === 'gaia' || b.kind === 'parker' ? this.sunRender : earthR;
          tmp.copy(target);
          if (tmp.distanceToSquared(p) < 1e-30) tmp.copy(this.sunRender);
          _m.lookAt(tmp, p, _a.set(0, 1, 0));
        }
        if (!st) rec.mesh.quaternion.setFromRotationMatrix(_m);
      } else if (b.category === 'surface') {
        rec.mesh.visible = pixR > 0.25;
        rec.shadow.visible = false;
        if (!rec.mesh.visible) continue;
        rec.mesh.scale.setScalar(R * 2);
        const parent = b.curParent;
        const up = this.surfaceNormal(b, parent, _a);
        const east = _c.set(0, 1, 0).cross(up);
        if (east.lengthSq() < 1e-8) east.set(1, 0, 0);
        east.normalize();
        const south = new THREE.Vector3().crossVectors(east, up); // = −north, completes a right-handed basis
        _m.makeBasis(east, up, south);
        rec.mesh.quaternion.setFromRotationMatrix(_m);
        rec.mesh.rotateY(hashRand(b.id) * 6.28);
        if (pixR > 1.5) this.updateShadow(rec, p);
      } else {
        rec.mesh.visible = pixR > 0.15;
        if (b.model) {
          const lvl = pixR > 60 ? 1 : 0;
          if (!rec.shapeGeoms[lvl]) rec.shapeGeoms[lvl] = shapeGeometry(b.model, lvl ? 64 : 14);
          rec.mesh.geometry = rec.shapeGeoms[lvl];
          rec.mesh.scale.setScalar(R);
        } else rec.mesh.geometry = SPHERES[sphereLevel(pixR * (b.shape ? 1.5 : 1))];
        if (b.model) { /* scaled above */ } else if (b.shape) {
          const [ax, ay, az] = shapeAxes(b.shape);
          rec.mesh.scale.set((ax / b.radiusKm) * R, (ay / b.radiusKm) * R, (az / b.radiusKm) * R);
        } else {
          rec.mesh.scale.set(R, R * (1 - (b.flattening || 0)), R);
        }
        rec.baseScale = (rec.baseScale || new THREE.Vector3()).copy(rec.mesh.scale);
        // sink the coarse sphere just below the detailed ground patch while one is active
        if (shrinkFor === b) rec.mesh.scale.multiplyScalar(1 - 1e-4);
        if (b.basis) basisQuat(b.basis, rec.mesh.quaternion);
        const u = rec.mat.uniforms;
        u.uSunPos.value.copy(this.sunRender);
        u.uSunAng.value = sun.dispR / Math.max(p.distanceTo(this.sunRender), 1e-12);
        u.uRadius.value = R;
        u.uTime.value = time;
        let n = 0;
        if (rec.occ) for (const o of rec.occ) {
          const orc = this.byId.get(o.id);
          if (!o.visible || !orc.render) continue;
          u.uOcc.value[n++].set(orc.render.x, orc.render.y, orc.render.z, o.dispR);
        }
        u.uOccN.value = n;
        if (rec.rings) {
          rec.rings.visible = pixR * 2.5 > 0.5;
          rec.rings.position.copy(p);
          rec.rings.quaternion.copy(rec.mesh.quaternion);
          rec.rings.scale.setScalar(R);
          rec.rings.material.uniforms.uSunPos.value.copy(this.sunRender);
          u.uRingC.value.copy(p); u.uRingR.value = R;
          u.uRingN.value.set(0, 1, 0).applyQuaternion(rec.mesh.quaternion);
        }
        if (rec.tail) this.updateTail(rec, p, s, jd, time, pixR);
        if (rec.atmo) this.updateAtmo(rec, p, R, camPos, pixR);
      }
    }

    // orbit lines after all render positions are known
    for (const rec of this.records) {
      if (!rec.line || !rec.shown) continue;
      this.updateLine(rec, jd, s, camera, focus);
    }

    // particle layers
    const days = jd - 2451545.0;
    for (const layer of [this.belt, this.kuiper]) {
      const u = layer.material.uniforms;
      u.uS.value = s; u.uDays.value = days; u.uSunPos.value.copy(this.sunRender); u.uPR.value = pixelRatio;
    }
    this.belt.visible = T.asteroids;
    this.kuiper.visible = T.kuiper;
    this.oort.visible = T.oort;
    const ou = this.oort.material.uniforms;
    ou.uS.value = s; ou.uSunPos.value.copy(this.sunRender); ou.uPR.value = pixelRatio;
    this.stars.visible = T.stars;
    this.constellations.visible = T.stars && T.constellations;
    this.constellations.material.uniforms.uOpacity.value = 0.32 * this.skyDim;
    this.stars.material.uniforms.uPR.value = pixelRatio;
    this.stars.material.uniforms.uBright.value = this.skyDim;

    const earth = sys.get('earth');
    this.sats.group.visible = T.satellites;
    this.sats.update(jd, earth, this.byId.get('earth').render, s, pixelRatio, T.satTypes);

    this.updatePatch(focus, camera);
    this.upgradeTextures();
  }

  // Outward surface normal (world) at a surface object's site; parents are ellipsoids.
  surfaceNormal(b, parent, out) {
    const prec = this.byId.get(parent.id);
    const d2r = Math.PI / 180;
    const la = b.lat * d2r, lo = b.lon * d2r;
    const dx = Math.cos(la) * Math.cos(lo), dy = Math.sin(la), dz = -Math.cos(la) * Math.sin(lo);
    if (parent.model) {
      // numerical normal of the shape model: cross product of two tangent differences
      const P = (la2, lo2) => {
        const x = Math.cos(la2) * Math.cos(lo2), y = Math.sin(la2), z = -Math.cos(la2) * Math.sin(lo2);
        const r = parent.model.r(x, y, z);
        return [x * r, y * r, z * r];
      };
      const e = 2e-3, c = Math.max(Math.cos(la), 0.05);
      const a1 = P(la + e, lo), a2 = P(la - e, lo), b1 = P(la, lo + e / c), b2 = P(la, lo - e / c);
      const tN = [a1[0] - a2[0], a1[1] - a2[1], a1[2] - a2[2]], tE = [b1[0] - b2[0], b1[1] - b2[1], b1[2] - b2[2]];
      // north × east-ish (east increases with lon, which is −Z here) gives outward
      out.set(tE[1] * tN[2] - tE[2] * tN[1], tE[2] * tN[0] - tE[0] * tN[2], tE[0] * tN[1] - tE[1] * tN[0]);
      if (out.x * dx + out.y * dy + out.z * dz < 0) out.negate();
      out.normalize();
    } else {
      const [ax, ay, az] = this.axes(parent);
      // gradient of x²/a² + y²/b² + z²/c² at the point along d
      out.set(dx / (ax * ax), dy / (ay * ay), dz / (az * az)).normalize();
    }
    if (prec && prec.mesh) out.applyQuaternion(prec.mesh.quaternion);
    return out;
  }

  axes(b) {
    if (b.shape) return shapeAxes(b.shape);
    const f = b.flattening || 0;
    return [b.radiusKm, b.radiusKm * (1 - f), b.radiusKm];
  }

  // Planar shadow: the model squashed onto its ground plane along the sunlight direction.
  updateShadow(rec, p) {
    const L = _d.copy(this.sunRender).sub(p).normalize();
    _q.copy(rec.mesh.quaternion).invert();
    L.applyQuaternion(_q);
    if (L.y < 0.03) return; // sun below the horizon
    const ly = Math.max(L.y, 0.15);
    _m2.set(
      1, -L.x / ly, 0, 0,
      0, 0, 0, 0.004,
      0, -L.z / ly, 1, 0,
      0, 0, 0, 1,
    );
    rec.mesh.updateMatrix();
    rec.shadow.matrix.multiplyMatrices(rec.mesh.matrix, _m2);
    rec.shadow.visible = true;
  }

  updateAtmo(rec, p, R, camPos, pixR) {
    const a = rec.atmo;
    a.visible = a.visible && pixR > 0.5;
    if (!a.visible) return;
    const top = rec.atmoTop;
    a.position.copy(p);
    a.scale.setScalar(R * top);
    a.geometry = SPHERES[sphereLevel(pixR * top)];
    const u = a.material.uniforms;
    // camera relative to the body centre in radii (doubles until here)
    const dx = camPos.x - p.x, dy = camPos.y - p.y, dz = camPos.z - p.z;
    const dist = Math.hypot(dx, dy, dz);
    u.uCam.value.set(dx / R, dy / R, dz / R);
    u.uCamH.value = Math.max(dist / R - 1, 1e-9);
    u.uSunDir.value.copy(this.sunRender).sub(p).normalize();
    const inside = dist < R * top;
    a.material.side = inside ? THREE.BackSide : THREE.FrontSide;
    // under a daylit sky the stars fade out (eye/camera adaptation)
    if (inside) {
      const up = _d.set(dx, dy, dz).normalize();
      const sunAlt = up.dot(u.uSunDir.value);
      const tau = (rec.atmo.material.uniforms.uBR.value.z * rec.atmo.material.uniforms.uHR.value +
        rec.atmo.material.uniforms.uBMe.value.y * rec.atmo.material.uniforms.uHM.value);
      this.skyDim = Math.min(this.skyDim, 1 - Math.min(0.97, Math.min(1, tau * 3) * Math.max(0, Math.min(1, (sunAlt + 0.1) / 0.25))));
    }
  }

  // Coma and tails. Sizes are physical (km) and scale with a per-comet activity level and the
  // distance from the Sun, then are mapped into display units at the comet's location.
  updateTail(rec, p, s, jd, time, pixR) {
    const b = rec.body;
    const r = v3.len(b.true) / AU_KM;
    const A0 = b.activity ?? 0.3;
    const sm = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    // water ice switches on inside ~3–4 AU; very large comets (Hale–Bopp) are CO-driven much farther out
    const onset = A0 > 20 ? sm(14, 3, r) : sm(5, 1.8, r);
    const act = Math.sqrt(A0) * onset;
    rec.tail.visible = rec.tail.visible && act > 0.01;
    if (!rec.tail.visible) return;
    const { dust, ion, coma } = rec.tail.userData;
    rec.tail.position.copy(p);

    // anti-sunward axis and the lag direction (opposite to the motion, perpendicular to the axis)
    const anti = _a.copy(p).sub(this.sunRender).normalize();
    const ahead = this.system.helioAt(b, jd + 0.5);
    const vel = _b.set(ahead[0] - b.true[0], ahead[2] - b.true[2], -(ahead[1] - b.true[1]));
    const lag = _c.copy(vel).addScaledVector(anti, -vel.dot(anti)).negate();
    if (lag.lengthSq() < 1e-30) lag.set(0, 1, 0).cross(anti);
    lag.normalize();

    // km → display units: radial lengths via the heliocentric map, sideways via its local scale
    const radial = (km) => 10 * (Math.pow(r + km / AU_KM, 1 - 0.4 * s) - Math.pow(r, 1 - 0.4 * s));
    const side = 10 * Math.pow(r, -0.4 * s) / AU_KM;
    const ionKm = 1.5e7 * act / Math.max(r, 0.2);
    const dustKm = 0.6 * ionKm;
    const comaKm = 1.2e5 * act / Math.sqrt(Math.max(r, 0.2));
    const comaR = Math.max(comaKm * side, b.dispR * 6);
    const heat = 1 / Math.max(r, 0.25);

    const iu = ion.material.uniforms;
    iu.uAxis.value.copy(anti).addScaledVector(lag, 0.04).normalize(); // slight aberration
    iu.uLag.value.copy(lag);
    iu.uLen.value = radial(ionKm);
    iu.uCurv.value = 0.0;
    iu.uWidth.value = 0.018;
    iu.uHead.value = comaR * 0.25;
    iu.uBright.value = 0.55 * act * heat;
    iu.uTime.value = time;

    const du = dust.material.uniforms;
    du.uAxis.value.copy(anti);
    du.uLag.value.copy(lag);
    du.uLen.value = radial(dustKm);
    du.uCurv.value = 0.28;
    du.uWidth.value = 0.22;
    du.uHead.value = comaR * 0.4;
    du.uBright.value = 0.7 * act * heat;

    const cu = coma.material.uniforms;
    cu.uRad.value = comaR;
    cu.uBright.value = Math.min(6, 1.4 * act * heat);
    cu.uSun.value.copy(anti).negate();
    cu.uTime.value = time;
    cu.uNucleus.value = sm(1, 4, pixR);
  }

  updateLine(rec, jd, s, camera, focus) {
    const b = rec.body;
    const line = rec.line;
    const T = this.toggles;
    let want = T.orbits;
    if (b.category === 'moon') want = want && T.moonOrbits;
    if (b.category === 'spacecraft') want = T.trajectories === 'all' || (T.trajectories === 'selected' && focus === b);
    if (b.replay) want = focus === b || this.replayMission === b.replay;
    if (b.sandbox) want = !!this.system.sandbox.active;
    if (b.category === 'asteroid' || b.category === 'comet' || b.category === 'interstellar') want = want && (focus === b || T.smallOrbits);
    if (!want) { line.line.visible = false; return; }
    const needs = line.lastJD === null || (!line.static && Math.abs(jd - line.lastJD) > line.dynamicDays) ||
      (b.category === 'spacecraft' && line.phase !== this.system.phaseAt(b, jd)) || (b.replay && line.frame !== b.curParent);
    if (needs) {
      const path = b.orbitPath(jd);
      if (!path) { line.line.visible = false; return; }
      line.setPath(path);
      line.lastJD = jd;
      line.phase = b.category === 'spacecraft' ? this.system.phaseAt(b, jd) : null;
      line.frame = b.curParent;
      line.t0 = path.t0; line.t1 = path.t1;
    }
    const parent = line.parent;
    const prc = this.byId.get(parent.id);
    if (!prc.render) { line.line.visible = false; return; }
    const u = line.mat.uniforms;
    u.uS.value = s;
    u.uParentPos.value.copy(prc.render);
    u.uParentRkm.value = parent.radiusKm;
    u.uParentRdisp.value = parent.dispR;
    if (line.t0 !== undefined) u.uCursor.value = (jd - line.t0) / (line.t1 - line.t0);
    // fade lines that are tiny on screen (e.g. moon orbits when viewing the whole system)
    const ext = this.lineExtent(line, s);
    const d = Math.max(camera.position.distanceTo(prc.render), 1e-12);
    const ang = ext / d;
    let fade = Math.min(1, Math.max(0, (ang - 0.004) / 0.02));
    if (b.category === 'moon') {
      // moon orbits only near their planet; irregular moons only when that planet is the focus
      const near = focus === parent || focus === b || (focus && focus.curParent === parent);
      fade = Math.min(fade, Math.max(0, (ang - 0.03) / 0.1));
      if (b.plane === 'ecl' && b.aKm > parent.radiusKm * 80 && !near) fade = 0;
      if (near) fade = Math.max(fade, 0.5);
    }
    if (b === focus || b.category === 'spacecraft') fade = Math.max(fade, 0.6);
    // a body's own orbit line would slice through it in close-ups: fade it out nearby
    if (rec.render && b.category !== 'spacecraft') {
      const own = camera.position.distanceTo(rec.render) / (b.dispR * 25);
      fade *= Math.min(1, Math.max(0, (own - 1) / 3));
    }
    u.uOpacity.value = line.baseOpacity * fade;
    line.line.visible = fade > 0.01;
  }

  // Detailed ground under the camera. Anchored at the focused surface object, or at the point below
  // the camera when it is low over a planet or moon. Parent bodies are ellipsoids (the coarse
  // sphere mesh is scaled per axis); that map is linear, so the patch uses the same scale and
  // lines up with both the coarse mesh and the surface objects placed on the ellipsoid.
  updatePatch(focus, camera) {
    let parent = null, anchorRec = null;
    const a = _e;
    if (focus && focus.category === 'surface' && focus.visible && focus.curParent) {
      parent = focus.curParent;
      anchorRec = this.byId.get(focus.id);
      const d2r = Math.PI / 180;
      const la = focus.lat * d2r, lo = focus.lon * d2r;
      const [ax, ay, az] = this.axes(parent);
      const dx = Math.cos(la) * Math.cos(lo), dy = Math.sin(la), dz = -Math.cos(la) * Math.sin(lo);
      const r = 1 / Math.sqrt((dx / ax) ** 2 + (dy / ay) ** 2 + (dz / az) ** 2);
      // sphere parameter of the site on the ellipsoid
      a.set((r * dx) / ax, (r * dy) / ay, (r * dz) / az).normalize();
    } else if (focus && focus.category !== 'star' && focus.category !== 'surface') {
      // the ground under the camera: over the focused body, or under a spacecraft flying low
      const body = focus.category === 'spacecraft' ? focus.curParent : focus;
      const rec = body && this.byId.get(body.id);
      if (rec && rec.render && rec.baseScale && rec.mesh.visible) {
        _q.copy(rec.mesh.quaternion).invert();
        a.copy(camera.position).sub(rec.render).applyQuaternion(_q).divide(rec.baseScale);
        if (a.length() < 1.05) { parent = body; a.normalize(); }
      }
    }
    const prec = parent && this.byId.get(parent.id);
    // irregular bodies are meshed finely enough on their own
    if (!prec || !prec.mat || !prec.baseScale || parent.model) {
      if (this.patch) this.patch.visible = false;
      this.patchFor = null;
      return;
    }
    if (!this.patch) {
      this.patch = new THREE.Mesh(patchGeometry());
      this.patch.frustumCulled = false;
      this.patch.matrixAutoUpdate = false;
      this.scene.add(this.patch);
      this.patchMats = new Map();
    }
    if (!this.patchMats.has(parent.id)) {
      const m = prec.mat;
      this.patchMats.set(parent.id, new THREE.ShaderMaterial({
        uniforms: {
          ...m.uniforms, uPatchRot: { value: new THREE.Matrix3() }, uAnchor: { value: new THREE.Vector3() },
          uAnchorK: { value: Array.from({ length: 32 }, () => new THREE.Vector3()) },
          uCratF: { value: Array.from({ length: 12 }, () => new THREE.Vector3()) },
          uCratI: { value: Array.from({ length: 12 }, () => new THREE.Vector3()) },
        },
        defines: { ...(m.defines || {}), PATCH: '' },
        vertexShader: m.vertexShader, fragmentShader: m.fragmentShader,
      }));
    }
    const mat = this.patchMats.get(parent.id);
    this.patch.material = mat;
    this.patchFor = { parent };
    // template pole -> anchor (body frame), then body frame -> world
    _q2.setFromUnitVectors(Y_AXIS, a);
    mat.uniforms.uPatchRot.value.setFromMatrix4(_m.makeRotationFromQuaternion(_q2));
    mat.uniforms.uAnchor.value.copy(a);
    // per-octave anchor noise coordinates, reduced modulo the noise period in double precision
    const sc = mat.uniforms.uScale.value, K = mat.uniforms.uAnchorK.value;
    const md = (x) => x - Math.floor(x / 867) * 867;
    let f = 1;
    for (let k = 0; k < 32; k++, f *= 2.03) K[k].set(md(a.x * sc * f), md(a.y * sc * f), md(a.z * sc * f));
    const CF = mat.uniforms.uCratF.value, CI = mat.uniforms.uCratI.value;
    f = 3;
    for (let i = 0; i < 12; i++, f *= 2.3) {
      const q = [a.x * sc * 1.3 * f, a.y * sc * 1.3 * f, a.z * sc * 1.3 * f], fl = q.map(Math.floor);
      CI[i].set(fl[0], fl[1], fl[2]);
      CF[i].set(q[0] - fl[0], q[1] - fl[1], q[2] - fl[2]);
    }
    const S = prec.baseScale;
    let pos;
    if (anchorRec && anchorRec.render) pos = _d.copy(anchorRec.render);
    else pos = _d.copy(a).multiply(S).applyQuaternion(prec.mesh.quaternion).add(prec.render);
    _m.makeRotationFromQuaternion(_q2);
    _m2.makeScale(S.x, S.y, S.z).premultiply(_m3.makeRotationFromQuaternion(prec.mesh.quaternion));
    this.patch.matrix.multiplyMatrices(_m2, _m).setPosition(pos);
    this.patch.matrixWorld.copy(this.patch.matrix);
    this.patch.visible = prec.shown !== false;
  }
}
