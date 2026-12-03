import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SolarSystem } from './sim/system.js';
import { SceneManager } from './render/scene.js';
import { CameraController } from './camera.js';
import { LabelLayer } from './ui/labels.js';
import { Panels, SPEEDS } from './ui/panels.js';
import { Replay } from './ui/replay.js';
import { OrbitLab } from './ui/sandbox.js';
import { loadEphemerides } from './sim/ephem.js';
import { SkyTonight } from './ui/sky.js';
import { Tours } from './ui/tours.js';
import { Recorder, bindShare, applyHash } from './ui/share.js';
import { jdFromDate, jdFromISO } from './astro/core.js';
import { dispRadius } from './sim/scale.js';
import { shapeAxes } from './sim/system.js';

// Logarithmic depth that works at any scale. three.js uses log2(1 + w), which collapses to 0 in
// float32 once the camera is closer than ~1e-7 scene units (true-scale close-ups of rovers).
// Use log2(1 + w/near) / log2(1 + far/near) instead; near is recovered from the projection matrix
// and the camera keeps far/near fixed at LOG_DEPTH_RATIO.
export const LOG_DEPTH_RATIO = 1e12;
THREE.ShaderChunk.logdepthbuf_pars_vertex = /* glsl */ `
#ifdef USE_LOGDEPTHBUF
  varying float vFragDepth;
  varying float vIsPerspective;
#endif`;
THREE.ShaderChunk.logdepthbuf_vertex = /* glsl */ `
#ifdef USE_LOGDEPTHBUF
  float lgNear = projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.0);
  vFragDepth = 1.0 + gl_Position.w / lgNear;
  vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`;
THREE.ShaderChunk.logdepthbuf_fragment = /* glsl */ `
#if defined( USE_LOGDEPTHBUF )
  gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * ${(1 / Math.log2(1 + LOG_DEPTH_RATIO)).toFixed(10)};
#endif`;

const v3len = (v) => (v ? Math.hypot(v[0], v[1], v[2]) : Infinity);
const JD_MIN = jdFromISO('1900-01-01'), JD_MAX = jdFromISO('2150-01-01');

class App {
  constructor() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    // adaptive resolution: drops below the device ratio when frames run long, recovers when fast
    this.maxPR = Math.min(window.devicePixelRatio, 2);
    this.pr = this.maxPR;
    this.frameEMA = 1 / 60;
    this.prCooldown = 0;
    this.renderer.setPixelRatio(this.pr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    document.getElementById('app').appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 1e-6, 1e9);
    this.system = new SolarSystem();
    // real JPL Horizons trajectories for the big deep-space missions, loaded in the background
    loadEphemerides(this.system, () => { this.wake = 30; });
    this.sceneMgr = new SceneManager(this.renderer, this.system);
    this.system.tleLookup = (id) => this.sceneMgr.sats.byNorad.get(id) || null;
    this.cam = new CameraController(this.camera, this.renderer.domElement);

    // HDR: half-float multisampled target → bloom → tone mapping (PBR Neutral keeps colours below
    // ~0.8 untouched and rolls off highlights) → sRGB
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, stencilBuffer: true });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.sceneMgr.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.5, 0.55, 1.05);
    // one NaN/Inf pixel would be smeared over the whole frame by the blur: sanitise its input
    const hp = this.bloom.materialHighPassFilter;
    hp.fragmentShader = hp.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );',
      'vec4 texel = texture2D( tDiffuse, vUv ); if (any(isnan(texel)) || any(isinf(texel))) texel = vec4(0.0); texel = clamp(texel, 0.0, 64.0);');
    hp.needsUpdate = true;
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.composer.setPixelRatio(this.pr);
    this.composer.setSize(window.innerWidth, window.innerHeight);
    this.labels = new LabelLayer(document.getElementById('labels'), this.sceneMgr);

    this.jd = jdFromDate(new Date());
    this.speedIndex = SPEEDS.indexOf(86400);
    this.speed = SPEEDS[this.speedIndex];
    this.playing = true;
    this.s = 1;
    this.targetS = 1;
    this.focus = this.system.get('sun');
    this.cam.focus = this.focus;
    this.cam.dist = this.cam.tDist = 75;
    this.cam.phi = this.cam.tPhi = 1.05;
    this.origin = [0, 0, 0];

    this.panels = new Panels(this);
    this.replay = new Replay(this);
    this.lab = new OrbitLab(this);
    this.sky = new SkyTonight(this);
    this.tours = new Tours(this);
    this.recorder = new Recorder(this);
    bindShare(this);
    this.cam.onClick = (x, y) => {
      const b = this.labels.pick(x, y);
      if (b) this.select(b);
    };
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('keydown', (e) => this.key(e));
    // any interaction forces a redraw (frames are skipped while nothing changes)
    this.wake = 30;
    for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'input', 'click', 'resize'])
      window.addEventListener(ev, () => { this.wake = 30; }, { passive: true, capture: true });
    this.lastDraw = 0;

    this.sceneMgr.sats.load((layer) => {
      this.wake = 30;
      this.panels.satsLoaded(layer);
      for (const rec of this.sceneMgr.records) if (rec.line && rec.body.category === 'spacecraft') rec.line.lastJD = null;
    });

    // allow deep links like #mars or #perseverance
    const hash = decodeURIComponent(location.hash.slice(1));
    this.system.update(this.jd, this.s);
    if (applyHash(this, hash)) { /* full shared view state */ }
    else if (hash === 'sandbox') this.lab.toggle(true);
    else if (hash && this.system.get(hash)) this.select(this.system.get(hash), true);
    this.panels.syncToggles();

    this.last = performance.now();
    this.t0 = this.last;
    this.renderer.setAnimationLoop(() => this.frame());
  }

  adaptResolution(dt) {
    if (document.hidden || dt <= 0) return;
    this.frameEMA += (dt - this.frameEMA) * 0.05;
    this.prCooldown -= dt;
    if (this.prCooldown > 0) return;
    let pr = this.pr;
    if (this.frameEMA > 1 / 40 && pr > 0.6) pr = Math.max(0.6, pr - 0.15);
    else if (this.frameEMA < 1 / 55 && pr < this.maxPR) pr = Math.min(this.maxPR, pr + 0.1);
    if (pr !== this.pr) {
      this.pr = pr;
      this.renderer.setPixelRatio(pr);
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.composer.setPixelRatio(pr);
      this.composer.setSize(window.innerWidth, window.innerHeight);
      this.prCooldown = 2;
      this.frameEMA = 1 / 50;
    }
  }

  resize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);
  }

  key(e) {
    if (e.target.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); this.togglePlay(); }
    else if (k === '+' || k === '=') this.changeSpeed(1);
    else if (k === '-' || k === '_') this.changeSpeed(-1);
    else if (k === 'n') this.goNow();
    else if (k === 's') this.setScale(this.targetS > 0.5 ? 0 : 1);
    else if (k === 'l') { this.labels.enabled = !this.labels.enabled; this.panels.syncToggles(); }
    else if (k === 'o') { this.sceneMgr.toggles.orbits = !this.sceneMgr.toggles.orbits; this.panels.syncToggles(); }
    else if (k === 'h' || k === '?') document.getElementById('help').classList.toggle('hidden');
    else if (k === 'm') document.getElementById('missions').classList.toggle('hidden');
    else if (k === 'g') this.toggleGroundView();
    else if (k === 'b') this.lab.toggle();
    else if (k === 'k') this.sky.toggle();
    else if (k === 't') this.tours.toggleList();
    else if (k === 'r') this.recorder.toggle();
    else if (k === 'arrowright' && this.tours.tour) this.tours.go(this.tours.i + 1);
    else if (k === 'arrowleft' && this.tours.tour) this.tours.go(this.tours.i - 1);
    else if (k === 'escape') {
      if (this.tours.tour) this.tours.stop();
      else if (this.cam.firstPerson) this.toggleGroundView();
      else if (this.replay.active) this.replay.stop();
      else this.overview();
    }
  }

  // eye-level view from a rover or lander's mast
  toggleGroundView() {
    if (!this.focus || this.focus.category !== 'surface') return;
    this.cam.setFirstPerson(!this.cam.firstPerson);
    this.panels.lastInfo = -1e9;
    this.panels.updateInfo(performance.now());
  }

  togglePlay() { this.playing = !this.playing; }
  changeSpeed(d) {
    this.speedIndex = Math.max(0, Math.min(SPEEDS.length - 1, this.speedIndex + d));
    this.speed = SPEEDS[this.speedIndex];
    this.playing = true;
  }
  goNow() {
    this.jd = jdFromDate(new Date());
    this.speedIndex = SPEEDS.indexOf(1);
    this.speed = 1;
    this.playing = true;
  }
  setJD(jd) { this.jd = Math.max(JD_MIN, Math.min(JD_MAX, jd)); }

  setScale(s, immediate = false) {
    this.targetS = s;
    if (immediate) this.s = s;
    this.panels.syncToggles();
  }

  // minimum camera distance and a pleasant default viewing distance for a body (display units)
  viewDistances(b, s = this.s) {
    const R = dispRadius(b.radiusKm, s, b.compR);
    const ext = b.model ? b.model.extent : b.shape ? Math.max(...shapeAxes(b.shape)) / b.radiusKm : 1;
    if (b.category === 'spacecraft') return { min: R * 1.2, view: R * 6 };
    if (b.category === 'surface') return { min: R * 1.1, view: R * 8 };
    if (b.category === 'star') return { min: R * 1.05, view: R * 5 };
    return { min: R * ext * 1.002, view: R * ext * (b.rings ? 6 : 3.2) };
  }

  select(b, instant = false, dist = null) {
    if (!b) return;
    if (b.visibleAt && !b.visibleAt(this.jd)) {
      // jump to a date when it exists
      const j = b.landedJD || b.launchJD + 30;
      if (isFinite(j)) this.setJD(j);
    }
    if (b !== this.focus) this.cam.setFirstPerson(false);
    const prev = this.origin.slice();
    this.focus = b;
    this.cam.focus = b;
    const view = dist || this.viewDistances(b).view;
    if (instant) { this.cam.dist = this.cam.tDist = view; }
    else this.cam.startTransition(prev, b, view);
    if (b.category === 'surface') this.cam.tPhi = Math.min(this.cam.tPhi, 1.2);
    this.panels.markSelected(b);
    history.replaceState(null, '', '#' + b.id);
    document.getElementById('app').setAttribute('aria-label', `3-D view focused on ${b.name}. Drag to orbit, scroll or pinch to zoom; the panel on the right describes it.`);
  }

  overview() {
    const sun = this.system.get('sun');
    const prev = this.origin.slice();
    this.focus = sun;
    this.cam.focus = sun;
    this.cam.startTransition(prev, sun, this.s > 0.5 ? 75 : 220);
    this.cam.tPhi = 1.05;
    this.panels.markSelected(sun);
  }

  frame() {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    this.adaptResolution(dt);
    if (this.playing) this.setJD(this.replay.advance(this.jd, (dt * this.speed) / 86400));

    // animate scale blend; keep close-up framing stable while it changes
    const oldS = this.s;
    if (Math.abs(this.targetS - this.s) > 1e-4) {
      this.s += (this.targetS - this.s) * Math.min(1, dt * 2.5);
      if (Math.abs(this.targetS - this.s) < 1e-3) this.s = this.targetS;
    }
    this.system.update(this.jd, this.s);
    this.replay.update(dt);
    const f = this.focus;
    if (this.s !== oldS && f.category !== 'star') {
      const r = dispRadius(f.radiusKm, this.s, f.compR) / dispRadius(f.radiusKm, oldS, f.compR);
      if (this.cam.dist < this.viewDistances(f).view * 40) { this.cam.dist *= r; this.cam.tDist *= r; }
    }

    // a replayed vehicle that drops a stage changes size: follow it part of the way
    if (f === this.lastFocus && f.radiusKm !== this.lastFocusR && this.lastFocusR) {
      const r = Math.sqrt(f.radiusKm / this.lastFocusR);
      this.cam.dist *= r; this.cam.tDist *= r;
    }
    this.lastFocus = f; this.lastFocusR = f.radiusKm;
    const vd = this.viewDistances(f);
    this.cam.minDist = vd.min;
    // surface objects: orbit frame aligned with local vertical
    const low = f.replay && f.curParent && f.curParent.category !== 'star' && v3len(f.local) < f.curParent.radiusKm * 3.5;
    this.cam.frameKey = (f.category === 'surface' || low) && f.curParent ? 'ground:' + f.curParent.id : 'inertial';
    if ((f.category === 'surface' || low) && f.curParent) {
      // ground-fixed frame: Y = local vertical, X = east, Z = south (from the parent's spin axis), so
      // the view turns with the ground instead of twisting as the body rotates
      const p = f.disp, q = f.curParent.disp;
      const up = new THREE.Vector3(p[0] - q[0], p[2] - q[2], -(p[1] - q[1])).normalize();
      const B = this.system.orientation(f.curParent, this.jd);
      const pole = B ? new THREE.Vector3(B.p[0], B.p[2], -B.p[1]) : new THREE.Vector3(0, 1, 0);
      const east = new THREE.Vector3().crossVectors(pole, up);
      if (east.lengthSq() > 1e-12) {
        east.normalize();
        const south = new THREE.Vector3().crossVectors(east, up);
        this.cam.tFrame.setFromRotationMatrix(new THREE.Matrix4().makeBasis(east, up, south));
      } else this.cam.tFrame.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    } else this.cam.tFrame.identity();

    this.origin = this.cam.update(dt, f.disp);
    this.sceneMgr.origin = this.origin;
    this.camera.updateMatrixWorld();
    this.sceneMgr.update({
      jd: this.jd, s: this.s, camera: this.camera, focus: f, pixelRatio: this.renderer.getPixelRatio(), time: (now - this.t0) / 1000,
    });
    this.lab.update();
    // skip identical frames: paused, camera settled and nobody touching anything
    const camSig = this.camera.matrixWorld.elements.reduce((a, v, i) => a + v * (i + 1), 0) + this.origin[0] + this.origin[1] * 3 + this.origin[2] * 7;
    const changed = this.playing || this.wake > 0 || this.recorder.active || camSig !== this.camSig || this.s !== oldS || now - this.lastDraw > 1000;
    this.camSig = camSig;
    if (this.wake > 0) this.wake--;
    if (!changed) return;
    this.lastDraw = now;
    this.composer.render(dt);
    this.labels.update(this.camera, window.innerWidth, window.innerHeight, f);
    this.panels.updateTime();
    this.panels.updateInfo(now);
  }
}

window.app = new App();
if (import.meta.env.DEV) window.checkReplays = async (only, opts) => (await import('./dev/replayCheck.js')).checkReplays(window.app, only, opts);
