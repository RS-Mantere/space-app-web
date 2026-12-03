// Launch vehicles and crew vehicles for the mission replays. Built in metres with +Y forward
// (the nose); engines at the bottom. `plumes` lists engine exits [x, y, z, exit radius, plume
// length] in the same metres, for the exhaust drawn while a burn is active.
import * as THREE from 'three';

export function missionBuilders({ M, box, cyl, dish, strut, solarWing }) {
  const bell = (rExit, h, x, yTop, z, m = M.dark) => cyl(rExit, h, m, x, yTop - h / 2, z, 'y', 18, rExit * 0.38);
  const cone = (rBot, rTop, h, m, y0, x = 0, z = 0, seg = 32) => cyl(rBot, h, m, x, y0 + h / 2, z, 'y', seg, rTop);
  const tube = (r, y0, y1, m, x = 0, z = 0, seg = 32) => cyl(r, y1 - y0, m, x, (y0 + y1) / 2, z, 'y', seg);
  // partial cylinder band (roll-pattern paint, solar cells on a trunk)
  const band = (r, y0, y1, m, t0, tl, x = 0, z = 0) => {
    const o = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.004, r * 1.004, y1 - y0, 24, 1, true, t0, tl), m);
    o.position.set(x, (y0 + y1) / 2, z);
    return o;
  };
  const W = M.paint, K = M.black;

  // ---------------------------------------------------------------- Apollo
  function csm(g, y0, { lesTower = false, cover = false } = {}) {
    // Service Module (polished aluminium, radiators), SPS bell, Command Module cone
    g.add(bell(1.25, 2.9, 0, y0 + 2.9, 0, M.alu));
    g.add(tube(1.96, y0 + 2.6, y0 + 10.0, M.alu));
    for (const t of [0.3, 3.4]) g.add(band(1.96, y0 + 3.5, y0 + 9.0, M.white, t, 1.2));
    for (let k = 0; k < 4; k++) { // RCS quads
      const a = (k / 4) * Math.PI * 2 + 0.4;
      g.add(box(0.5, 0.9, 0.5, M.silver, Math.cos(a) * 2.05, y0 + 8.2, Math.sin(a) * 2.05));
    }
    { const d = dish(0.55, 0.2, M.white, 0); d.position.set(2.9, y0 + 3.2, 0); d.rotation.y = Math.PI / 2; g.add(d); g.add(strut([1.96, y0 + 3.5, 0], [2.8, y0 + 3.2, 0], 0.06, M.alu)); }
    g.add(cone(1.96, 0.42, 3.25, cover ? W : M.mirror, y0 + 10.0));
    g.add(tube(0.42, y0 + 13.2, y0 + 13.6, M.alu, 0, 0, 16));
    if (lesTower) {
      const t0 = y0 + 13.4;
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        g.add(strut([Math.cos(a) * 0.9, t0, Math.sin(a) * 0.9], [Math.cos(a) * 0.35, t0 + 3.0, Math.sin(a) * 0.35], 0.06, M.red));
      }
      g.add(tube(0.33, t0 + 3.0, t0 + 7.4, W, 0, 0, 16));
      g.add(cone(0.33, 0.05, 1.8, W, t0 + 7.4, 0, 0, 16));
    }
  }
  function lmStages(g, y0, { descent = true, flip = false } = {}) {
    // built upright from y0; flip = docked upside down on top of the CSM
    const L = new THREE.Group();
    if (descent) {
      L.add(cyl(2.15, 1.65, M.gold, 0, 2.35, 0, 'y', 8));
      L.add(bell(0.75, 1.1, 0, 1.6, 0, M.dark));
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        const top = [Math.cos(a) * 1.9, 2.9, Math.sin(a) * 1.9], foot = [Math.cos(a) * 4.3, 0.25, Math.sin(a) * 4.3];
        L.add(strut(top, foot, 0.08, M.gold));
        L.add(strut([Math.cos(a) * 2.1, 1.7, Math.sin(a) * 2.1], [Math.cos(a) * 3.6, 0.8, Math.sin(a) * 3.6], 0.05, M.alu));
        L.add(cyl(0.47, 0.18, M.alu, foot[0], 0.12, foot[2], 'y', 14, 0.3));
      }
    }
    const a0 = descent ? 3.15 : 0.6;
    if (!descent) L.add(bell(0.45, 0.7, 0, a0 + 0.1, 0, M.dark));
    // ascent stage: faceted crew cabin, black RCS panels, docking tunnel, antennas
    L.add(box(3.1, 2.3, 2.7, M.alu, 0, a0 + 1.4, 0.15));
    L.add(box(2.4, 1.6, 0.9, M.silver, 0, a0 + 1.6, 1.8));
    L.add(box(3.15, 0.35, 1.2, K, 0, a0 + 0.4, -1.0));
    L.add(box(1.4, 1.6, 1.3, M.gold, 0, a0 + 1.0, -1.7));
    for (const sx of [1, -1]) L.add(box(0.5, 0.5, 0.5, M.dark, sx * 1.8, a0 + 2.2, 1.2));
    L.add(tube(0.5, a0 + 2.5, a0 + 3.1, M.alu, 0, 0.15, 16));
    { const d = dish(0.5, 0.15, M.white, 0); d.position.set(-1.5, a0 + 3.1, -0.9); d.rotation.x = -Math.PI / 2; L.add(d); L.add(strut([-1.2, a0 + 2.5, -0.8], [-1.5, a0 + 3.0, -0.9], 0.04, M.alu)); }
    { const d = dish(0.38, 0.12, M.dark, 0); d.position.set(0.9, a0 + 2.9, 1.3); d.rotation.x = -0.6; L.add(d); }
    if (flip) { L.rotation.z = Math.PI; L.position.y = y0 + (descent ? 6.7 : 3.7); } else L.position.y = y0;
    g.add(L);
  }
  const b = {};
  b.saturnv = () => {
    const g = new THREE.Group();
    // S-IC: five F-1 engines, fins and engine fairings, black roll pattern
    for (const [x, z] of [[0, 0], [2.6, 2.6], [-2.6, 2.6], [2.6, -2.6], [-2.6, -2.6]]) g.add(bell(1.85, 5.8, x, 6.2, z));
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      g.add(cone(1.2, 1.4, 5.5, W, 3.8, Math.cos(a) * 4.6, Math.sin(a) * 4.6, 12));
      const f = box(0.35, 4.6, 3.4, W, Math.cos(a) * 6.3, 5.0, Math.sin(a) * 6.3);
      f.rotation.y = -a;
      g.add(f);
    }
    g.add(tube(5.05, 6.0, 48, W));
    g.add(band(5.05, 6.0, 20, K, 0, Math.PI / 2)); g.add(band(5.05, 6.0, 20, K, Math.PI, Math.PI / 2));
    g.add(band(5.05, 40, 48, K, Math.PI / 2, Math.PI / 2)); g.add(band(5.05, 40, 48, K, Math.PI * 1.5, Math.PI / 2));
    g.add(band(5.05, 25, 27, K, 0, Math.PI * 2));
    // S-II with its interstage, S-IVB, instrument unit, spacecraft adapter, CSM and escape tower
    g.add(tube(5.05, 48, 54, W)); g.add(band(5.05, 52.5, 54, K, 0, Math.PI * 2));
    g.add(tube(5.05, 54, 78.5, W));
    g.add(cone(5.05, 3.3, 3.8, W, 78.5));
    g.add(tube(3.3, 82.3, 99.5, W));
    g.add(band(3.3, 82.3, 85.5, K, 0, Math.PI)); g.add(band(3.3, 95, 99.5, K, Math.PI * 0.25, Math.PI * 0.5));
    g.add(tube(3.3, 99.5, 100.4, M.dark));
    g.add(cone(3.3, 1.96, 8.5, M.silver, 100.4));
    const top = new THREE.Group();
    csm(top, 106.3, { lesTower: true, cover: true });
    top.children.splice(0, 1); // SPS bell is inside the adapter
    g.add(top);
    return g;
  };
  b.saturnv.plumes = [[0, 0.4, 0, 1.85, 120], [2.6, 0.4, 2.6, 1.85, 120], [-2.6, 0.4, 2.6, 1.85, 120], [2.6, 0.4, -2.6, 1.85, 120], [-2.6, 0.4, -2.6, 1.85, 120]];
  b.saturn2 = () => { // S-II + S-IVB + CSM after first-stage separation and tower jettison
    const g = new THREE.Group();
    for (const [x, z] of [[0, 0], [1.9, 1.9], [-1.9, 1.9], [1.9, -1.9], [-1.9, -1.9]]) g.add(bell(1.0, 3.4, x, 3.4, z));
    g.add(tube(5.05, 3.0, 27.5, W));
    g.add(cone(5.05, 3.3, 3.8, W, 27.5));
    g.add(tube(3.3, 31.3, 48.5, W)); g.add(band(3.3, 31.3, 34.5, K, 0, Math.PI));
    g.add(tube(3.3, 48.5, 49.4, M.dark));
    g.add(cone(3.3, 1.96, 8.5, M.silver, 49.4));
    const top = new THREE.Group(); csm(top, 55.3); top.children.splice(0, 1); g.add(top);
    return g;
  };
  b.saturn2.plumes = [[0, 0, 0, 1.0, 40], [1.9, 0, 1.9, 1.0, 40], [-1.9, 0, 1.9, 1.0, 40], [1.9, 0, -1.9, 1.0, 40], [-1.9, 0, -1.9, 1.0, 40]];
  b.s4b = () => { // S-IVB with the CSM on top (Earth parking orbit, trans-lunar injection)
    const g = new THREE.Group();
    g.add(bell(1.0, 3.0, 0, 3.0, 0));
    g.add(tube(3.3, 2.6, 20.5, W)); g.add(band(3.3, 2.6, 6, K, 0, Math.PI));
    g.add(tube(3.3, 20.5, 21.4, M.dark));
    g.add(cone(3.3, 1.96, 8.5, M.silver, 21.4));
    const top = new THREE.Group(); csm(top, 27.3); top.children.splice(0, 1); g.add(top);
    return g;
  };
  b.s4b.plumes = [[0, 0, 0, 1.0, 30]];
  b.csm = () => { const g = new THREE.Group(); csm(g, 0); return g; };
  b.csm.plumes = [[0, 0.1, 0, 1.25, 9]];
  b.csmlm = () => { const g = new THREE.Group(); csm(g, 0); lmStages(g, 13.6, { flip: true }); return g; };
  b.csmlm.plumes = [[0, 0.1, 0, 1.25, 9]];
  b.cm = () => {
    const g = new THREE.Group();
    g.add(cyl(1.96, 0.45, M.dark, 0, 0.22, 0, 'y', 32, 1.9));
    g.add(cone(1.96, 0.42, 3.0, M.mirror, 0.45));
    g.add(tube(0.42, 3.45, 3.8, M.alu, 0, 0, 16));
    return g;
  };
  b.cmlm = () => {
    const g = b.cm();
    lmStages(g, 3.8, { flip: true });
    return g;
  };
  b.lmfull = () => { const g = new THREE.Group(); lmStages(g, 0); return g; };
  b.lmfull.plumes = [[0, 0.5, 0, 0.75, 8]];
  b.lmascent = () => { const g = new THREE.Group(); lmStages(g, 0, { descent: false }); return g; };
  b.lmascent.plumes = [[0, 0, 0, 0.45, 5]];

  // ---------------------------------------------------------------- SpaceX
  const merlins = (g, y = 1.3, r = 0.42) => {
    g.add(bell(r, y, 0, y, 0));
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.add(bell(r, y, Math.cos(a) * 1.25, y, Math.sin(a) * 1.25)); }
  };
  function f9core(g, x = 0, { legsOut = false, finsOut = false, side = false } = {}) {
    const sub = new THREE.Group();
    merlins(sub);
    sub.add(tube(1.83, 1.2, 42.6, W));
    sub.add(tube(1.86, 1.2, 3.2, M.dark));
    sub.add(band(1.83, 24, 27, M.dark, 0, Math.PI * 2)); // soot band
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
      if (legsOut) sub.add(strut([c * 1.9, 9.5, s * 1.9], [c * 5.0, 0.0, s * 5.0], 0.22, M.dark));
      else sub.add(box(0.35, 9.5, 0.7, M.dark, c * 1.92, 6.0, s * 1.92));
      if (!side) {
        const f = box(finsOut ? 1.6 : 0.25, 1.2, 1.1, M.dark, c * (finsOut ? 2.5 : 1.95), 45.5, s * (finsOut ? 2.5 : 1.95));
        f.rotation.y = -a; sub.add(f);
      }
    }
    if (side) { sub.add(cone(1.83, 0.3, 5.5, W, 42.6, 0, 0, 24)); }
    else sub.add(tube(1.85, 42.6, 47.6, K)); // interstage
    sub.position.x = x;
    g.add(sub);
  }
  function f9second(g, y0, payload) {
    g.add(bell(1.25, 3.2, 0, y0 + 3.2, 0, M.dark));
    g.add(tube(1.83, y0 + 2.8, y0 + 13.6, W));
    const y1 = y0 + 13.6;
    if (payload === 'dragon') {
      g.add(tube(1.85, y1, y1 + 2.9, W)); g.add(band(1.85, y1 + 0.2, y1 + 2.7, M.panel, 0, Math.PI));
      g.add(cone(2.0, 1.05, 3.4, W, y1 + 2.9)); g.add(band(2.0, y1 + 2.9, y1 + 3.3, K, 0, Math.PI * 2));
      g.add(cone(1.05, 0.25, 1.2, W, y1 + 6.3, 0, 0, 24));
      // launch escape is the SuperDraco engines in the capsule: nothing on top
    } else if (payload === 'fairing') {
      g.add(tube(2.6, y1, y1 + 6.7, W));
      const pts = [];
      for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(2.6 * Math.cos(t * Math.PI / 2) ** 0.8 + 0.001, y1 + 6.7 + 6.4 * Math.sin(t * Math.PI / 2))); }
      g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 32), W));
    }
  }
  b.f9dragon = () => { const g = new THREE.Group(); f9core(g); f9second(g, 47.6, 'dragon'); return g; };
  b.f9dragon.plumes = [[0, 0, 0, 2.0, 70]];
  b.falconheavy = () => { const g = new THREE.Group(); f9core(g); f9core(g, 3.9, { side: true }); f9core(g, -3.9, { side: true }); f9second(g, 47.6, 'fairing'); return g; };
  b.falconheavy.plumes = [[0, 0, 0, 2.0, 70], [3.9, 0, 0, 2.0, 70], [-3.9, 0, 0, 2.0, 70]];
  b.f9fairing = () => { const g = new THREE.Group(); f9core(g); f9second(g, 47.6, 'fairing'); return g; };
  b.f9fairing.plumes = [[0, 0, 0, 2.0, 60]];
  b.f9upper = () => { const g = new THREE.Group(); f9second(g, 0, 'fairing'); return g; };
  b.f9upper.plumes = [[0, 0, 0, 1.25, 25]];
  b.f9upperd = () => { const g = new THREE.Group(); f9second(g, 0, 'dragon'); return g; };
  b.f9upperd.plumes = [[0, 0, 0, 1.25, 25]];
  b.f9roadster = () => {
    const g = new THREE.Group(); f9second(g, 0, 'none');
    g.add(box(1.9, 0.5, 4.0, M.red, 0, 14.0, 0)); g.add(box(1.5, 0.45, 1.4, K, 0, 14.4, -0.3));
    g.add(box(0.4, 0.9, 0.35, M.white, 0.3, 14.8, -0.3));
    return g;
  };
  b.f9roadster.plumes = [[0, 0, 0, 1.25, 25]];
  b.booster = () => { const g = new THREE.Group(); f9core(g, 0, { legsOut: true, finsOut: true }); return g; };
  b.booster.plumes = [[0, 0, 0, 0.8, 18]];
  b.sidebooster = () => { const g = new THREE.Group(); f9core(g, 0, { legsOut: true, side: true }); return g; };
  b.sidebooster.plumes = [[0, 0, 0, 0.8, 18]];
  function dragonCapsule(g, y0, trunk) {
    if (trunk) { g.add(tube(1.85, y0, y0 + 2.9, W)); g.add(band(1.85, y0 + 0.2, y0 + 2.7, M.panel, 0, Math.PI)); for (const sx of [1, -1]) g.add(box(0.1, 2.4, 1.0, W, sx * 1.9, y0 + 1.5, 0)); }
    const c0 = y0 + (trunk ? 2.9 : 0);
    g.add(cyl(2.0, 0.3, M.dark, 0, c0 + 0.15, 0, 'y', 32, 2.0));
    g.add(cone(2.0, 1.05, 3.1, W, c0 + 0.3));
    g.add(band(2.0, c0 + 0.3, c0 + 0.7, K, 0, Math.PI * 2));
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2; g.add(box(0.5, 0.6, 0.5, K, Math.cos(a) * 1.65, c0 + 1.6, Math.sin(a) * 1.65)); } // SuperDraco pods
    g.add(cone(1.05, 0.35, 1.0, W, c0 + 3.4, 0, 0, 24));
  }
  b.dragon = () => { const g = new THREE.Group(); dragonCapsule(g, 0, true); return g; };
  b.dragon.plumes = [];
  b.dragoncap = () => { const g = new THREE.Group(); dragonCapsule(g, 0, false); return g; };

  // ---------------------------------------------------------------- Artemis
  function orion(g, y0, { arrays = true, stack = false } = {}) {
    g.add(bell(0.5, 1.0, 0, y0 + 1.0, 0));
    g.add(tube(2.05, y0 + 0.8, y0 + 4.8, M.white));
    g.add(band(2.05, y0 + 1.2, y0 + 4.4, M.silver, 0.5, 1.0));
    if (arrays) for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const w = solarWing(1, 7.0, 2.0, 3, M.panel, 2.1, 0, 0);
      w.position.y = y0 + 2.4;
      w.rotation.y = -a;
      w.rotation.x = 0.0;
      g.add(w);
    }
    g.add(tube(2.5, y0 + 4.8, y0 + 5.3, M.alu));
    g.add(cone(2.5, 1.0, 3.0, stack ? W : M.silver, y0 + 5.3));
    g.add(tube(1.0, y0 + 8.3, y0 + 8.7, M.alu, 0, 0, 16));
    if (stack) { g.add(cone(2.6, 0.5, 4.0, W, y0 + 5.2)); g.add(tube(0.4, y0 + 9.2, y0 + 15, W, 0, 0, 16)); g.add(cone(0.4, 0.05, 1.5, W, y0 + 15, 0, 0, 16)); }
  }
  b.sls = () => {
    const g = new THREE.Group();
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; g.add(bell(1.2, 3.2, Math.cos(a) * 1.9, 3.4, Math.sin(a) * 1.9)); }
    g.add(tube(4.2, 3.2, 68, M.orange));
    g.add(tube(4.25, 3.2, 6, W));
    for (const sx of [1, -1]) {
      const x = sx * 6.45;
      g.add(bell(1.9, 3.5, x, 3.5, 0, M.dark));
      g.add(tube(1.85, 3.0, 54, W, x, 0, 24));
      for (const y of [12, 22, 32, 42]) g.add(band(1.85, y, y + 0.6, M.dark, 0, Math.PI * 2, x, 0));
      g.add(cone(1.85, 0.4, 5.0, W, 54, x, 0, 24));
    }
    g.add(cone(4.2, 2.6, 4.5, M.silver, 68));
    g.add(tube(2.6, 72.5, 80, W));
    orion(g, 80, { arrays: false, stack: true });
    return g;
  };
  b.sls.plumes = [[6.45, 0, 0, 1.9, 110], [-6.45, 0, 0, 1.9, 110], [0, 0.2, 0, 2.5, 70]];
  b.slscore = () => {
    const g = new THREE.Group();
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; g.add(bell(1.2, 3.2, Math.cos(a) * 1.9, 3.4, Math.sin(a) * 1.9)); }
    g.add(tube(4.2, 3.2, 68, M.orange));
    g.add(cone(4.2, 2.6, 4.5, M.silver, 68));
    g.add(tube(2.6, 72.5, 80, W));
    orion(g, 80, { arrays: false });
    return g;
  };
  b.slscore.plumes = [[0, 0.2, 0, 2.5, 70]];
  b.icps = () => { const g = new THREE.Group(); g.add(bell(1.1, 2.4, 0, 2.4, 0)); g.add(tube(2.55, 2.2, 13.5, W)); g.add(band(2.55, 2.2, 6.5, M.gold, 0, Math.PI * 2)); orion(g, 13.5); return g; };
  b.icps.plumes = [[0, 0, 0, 1.1, 22]];
  b.orion = () => { const g = new THREE.Group(); orion(g, 0); return g; };
  b.orion.plumes = [[0, 0, 0, 0.5, 6]];
  b.orioncm = () => {
    const g = new THREE.Group();
    g.add(cyl(2.5, 0.45, M.dark, 0, 0.22, 0, 'y', 32, 2.45));
    g.add(cone(2.5, 1.0, 3.0, M.silver, 0.45));
    g.add(tube(1.0, 3.45, 3.85, M.alu, 0, 0, 16));
    return g;
  };

  // ---------------------------------------------------------------- main parachutes for splashdown
  // n canopies of diameter d (m) clustered on risers above a capsule (built by base(), top at yTop)
  const dbl = new Map();
  const twoSided = (m) => { if (!dbl.has(m)) { const c = m.clone(); c.side = THREE.DoubleSide; dbl.set(m, c); } return dbl.get(m); };
  function mains(base, yTop, n, d, colors) {
    const g = base();
    const r = d / 2, H = yTop + d * 1.25;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, tilt = n > 1 ? 0.3 : 0;
      const c = new THREE.Group();
      const pts = [];
      for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push(new THREE.Vector2(r * Math.sin(t * Math.PI / 2) + 0.001, r * 0.45 * Math.cos(t * Math.PI / 2))); }
      const geo = new THREE.LatheGeometry(pts, 24);
      c.add(new THREE.Mesh(geo, twoSided(colors[i % colors.length])));
      c.position.set(Math.sin(tilt) * Math.cos(a) * H * 0.55, H, Math.sin(tilt) * Math.sin(a) * H * 0.55);
      c.rotation.set(Math.sin(a) * tilt, 0, -Math.cos(a) * tilt);
      g.add(c);
      for (let k = 0; k < 6; k++) {
        const b2 = (k / 6) * Math.PI * 2, p = new THREE.Vector3(Math.cos(b2) * r * 0.98, 0, Math.sin(b2) * r * 0.98).applyEuler(c.rotation).add(c.position);
        g.add(strut([p.x, p.y, p.z], [0, yTop, 0], 0.025, M.white));
      }
    }
    return g;
  }
  b.cmchute = () => mains(b.cm, 3.8, 3, 25.4, [M.orange, M.white, M.orange]);
  b.dragonchute = () => mains(b.dragoncap, 4.4, 4, 35, [M.white, M.orange]);
  b.orionchute = () => mains(b.orioncm, 3.85, 3, 35, [M.orange, M.white, M.orange]);


  // ---------------------------------------------------------------- Gemini / Titan II
  function gemini(g, y0, adapter = true) {
    if (adapter) { g.add(cone(1.52, 1.13, 2.3, M.white, y0)); g.add(band(1.52, y0, y0 + 0.4, K, 0, Math.PI * 2)); }
    const c0 = y0 + (adapter ? 2.3 : 0);
    g.add(cyl(1.13, 0.2, M.dark, 0, c0 + 0.1, 0, 'y', 28, 1.1));
    g.add(cone(1.1, 0.5, 2.1, K, c0 + 0.2, 0, 0, 28));
    g.add(tube(0.5, c0 + 2.3, c0 + 3.4, K, 0, 0, 20));
    g.add(cone(0.5, 0.35, 0.3, K, c0 + 3.4, 0, 0, 20));
  }
  b.titan2 = () => {
    const g = new THREE.Group();
    for (const x of [0.7, -0.7]) g.add(bell(0.55, 1.8, x, 1.8, 0));
    g.add(tube(1.52, 1.5, 22.5, W)); g.add(band(1.52, 1.5, 3, K, 0, Math.PI * 2));
    g.add(tube(1.52, 22.5, 31.5, W)); g.add(band(1.52, 22.5, 23.2, K, 0, Math.PI * 2));
    gemini(g, 31.5);
    return g;
  };
  b.titan2.plumes = [[0.7, 0, 0, 0.55, 30], [-0.7, 0, 0, 0.55, 30]];
  b.titan2s2 = () => { const g = new THREE.Group(); g.add(bell(0.7, 2.2, 0, 2.2, 0)); g.add(tube(1.52, 2, 11, W)); gemini(g, 11); return g; };
  b.titan2s2.plumes = [[0, 0, 0, 0.7, 20]];
  b.gemini = () => { const g = new THREE.Group(); gemini(g, 0); g.add(bell(0.25, 0.4, 0, 0.3, 0)); return g; };
  b.gemini.plumes = [[0, -0.1, 0, 0.2, 3]];
  b.geminicap = () => { const g = new THREE.Group(); gemini(g, 0, false); return g; };
  b.geminichute = () => mains(b.geminicap, 3.7, 1, 25.6, [M.orange]);

  // ---------------------------------------------------------------- Soyuz rocket and spacecraft
  function soyuzCraft(g, y0, { arrays = true, shroud = false } = {}) {
    if (shroud) {
      g.add(tube(1.5, y0, y0 + 7.5, W)); g.add(cone(1.5, 0.6, 2.2, W, y0 + 7.5)); g.add(tube(0.25, y0 + 9.7, y0 + 13.5, W, 0, 0, 12));
      return;
    }
    g.add(bell(0.35, 0.5, 0, y0 + 0.5, 0));
    g.add(cone(1.36, 1.1, 2.3, M.panel, y0 + 0.3)); // service module
    g.add(band(1.36, y0 + 0.5, y0 + 2.4, M.paint, 0, 0.5));
    if (arrays) for (const sx of [1, -1]) { const w = solarWing(sx, 4.2, 1.1, 4, M.panel, 1.3, 0, 0); w.position.y = y0 + 1.6; g.add(w); }
    g.add(cyl(1.08, 0.25, M.dark, 0, y0 + 2.75, 0, 'y', 28, 1.08));
    g.add(cone(1.08, 0.75, 1.9, M.panel, y0 + 2.85, 0, 0, 28)); // descent module
    const og = new THREE.Mesh(new THREE.SphereGeometry(1.1, 24, 16), M.panel); og.position.y = y0 + 5.6; g.add(og); // orbital module
    g.add(tube(0.4, y0 + 6.6, y0 + 7.0, M.alu, 0, 0, 16));
  }
  function r7(g, top = 'shroud') {
    // core (block A) with four strap-on boosters (blocks B–E), each with four RD-107 chambers
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4, x = Math.cos(a) * 2.3, z = Math.sin(a) * 2.3;
      g.add(cone(1.4, 0.35, 19.6, W, 1.3, x, z, 20));
      g.add(cone(0.35, 0.05, 2.0, W, 20.9, x * 0.75, z * 0.75, 12));
      g.add(bell(0.45, 1.4, x, 1.4, z));
      const f = box(0.08, 1.4, 1.0, W, Math.cos(a) * 3.6, 1.6, Math.sin(a) * 3.6); f.rotation.y = -a; g.add(f);
    }
    g.add(bell(0.5, 1.6, 0, 1.6, 0));
    g.add(cone(1.45, 1.475, 26, W, 1.3));
    g.add(cone(1.475, 1.3, 1.6, W, 27.3));
    g.add(tube(1.33, 28.9, 35.6, W)); // block I
    if (top) soyuzCraft(g, 35.6, { shroud: true });
  }
  b.soyuzrocket = () => { const g = new THREE.Group(); r7(g); return g; };
  b.soyuzrocket.plumes = [[0, 0, 0, 0.5, 50], ...[0, 1, 2, 3].map((k) => { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; return [Math.cos(a) * 2.3, 0, Math.sin(a) * 2.3, 0.45, 45]; })];
  b.soyuzblocki = () => { const g = new THREE.Group(); g.add(bell(0.6, 1.4, 0, 1.4, 0)); g.add(tube(1.33, 1.2, 8, W)); soyuzCraft(g, 8, { shroud: true }); return g; };
  b.soyuzblocki.plumes = [[0, 0, 0, 0.6, 18]];
  b.soyuz = () => { const g = new THREE.Group(); soyuzCraft(g, 0); return g; };
  b.soyuz.plumes = [[0, 0, 0, 0.35, 4]];
  b.soyuzdesc = () => { const g = new THREE.Group(); g.add(cyl(1.08, 0.25, M.dark, 0, 0.12, 0, 'y', 28, 1.08)); g.add(cone(1.08, 0.75, 1.9, M.panel, 0.25, 0, 0, 28)); g.add(cyl(0.75, 0.15, M.alu, 0, 2.2, 0, 'y', 20, 0.6)); return g; };
  b.soyuzchute = () => mains(b.soyuzdesc, 2.3, 1, 36, [M.orange]);

  // ---------------------------------------------------------------- Saturn IB and Apollo for Apollo–Soyuz
  b.saturn1b = () => {
    const g = new THREE.Group();
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; g.add(bell(0.7, 2.0, Math.cos(a) * 1.9, 2.0, Math.sin(a) * 1.9)); }
    g.add(tube(3.3, 1.7, 7, W)); // thrust structure
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + Math.PI / 8; g.add(tube(0.9, 2.2, 24.4, k % 2 ? K : W, Math.cos(a) * 2.6, Math.sin(a) * 2.6, 16)); }
    g.add(tube(2.67, 2.2, 24.4, W));
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; const f = box(0.3, 2.6, 2.2, W, Math.cos(a) * 4.3, 2.4, Math.sin(a) * 4.3); f.rotation.y = -a; g.add(f); }
    g.add(cone(3.3, 3.3, 1.2, W, 24.4)); g.add(tube(3.3, 25.6, 43.5, W)); g.add(band(3.3, 25.6, 29, K, 0, Math.PI));
    g.add(tube(3.3, 43.5, 44.4, M.dark)); g.add(cone(3.3, 1.96, 8.5, M.silver, 44.4));
    const top = new THREE.Group(); csm(top, 50.3, { lesTower: true, cover: true }); top.children.splice(0, 1); g.add(top);
    return g;
  };
  b.saturn1b.plumes = [...Array(8)].map((_, k) => { const a = (k / 8) * Math.PI * 2; return [Math.cos(a) * 1.9, 0, Math.sin(a) * 1.9, 0.7, 35]; });
  b.s4bastp = () => { const g = new THREE.Group(); g.add(bell(1.0, 3.0, 0, 3.0, 0)); g.add(tube(3.3, 2.6, 20.5, W)); g.add(band(3.3, 2.6, 6, K, 0, Math.PI)); g.add(tube(3.3, 20.5, 21.4, M.dark)); g.add(cone(3.3, 1.96, 8.5, M.silver, 21.4)); const top = new THREE.Group(); csm(top, 27.3); top.children.splice(0, 1); g.add(top); return g; };
  b.s4bastp.plumes = [[0, 0, 0, 1.0, 30]];
  b.csmdm = () => { const g = new THREE.Group(); csm(g, 0); g.add(tube(0.7, 13.6, 16.8, M.alu, 0, 0, 20)); g.add(cyl(0.75, 0.3, M.white, 0, 16.9, 0, 'y', 20, 0.6)); return g; };
  b.csmdm.plumes = [[0, 0.1, 0, 1.25, 9]];

  // ---------------------------------------------------------------- Space Shuttle
  function orbiter(g, x0, y0, { gear = false } = {}) {
    // orbiter belly toward -x (attached to the external tank), nose up (+y)
    const o = new THREE.Group();
    o.add(tube(2.6, 0, 26, M.white, 0, 0, 24));
    o.add(cone(2.6, 0.6, 6.5, M.white, 26, 0, 0, 24));
    { const nose = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 10), K); nose.position.y = 32.5; o.add(nose); }
    o.add(box(0.3, 25, 5.0, K, -2.55, 13.5, 0)); // black belly tiles
    const wing = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(11.9, 0), new THREE.Vector2(11.9, 4), new THREE.Vector2(2.8, 19), new THREE.Vector2(0, 21)]);
    for (const sz of [1, -1]) {
      const w = new THREE.Mesh(new THREE.ExtrudeGeometry(wing, { depth: 0.6, bevelEnabled: false }), M.white);
      w.rotation.y = sz > 0 ? -Math.PI / 2 : Math.PI / 2; w.position.set(-1.8 + (sz > 0 ? 0.6 : -0.6) * 0, 0, sz * 2.0);
      w.scale.set(1, 1, 1); w.rotation.x = 0; w.position.x = -1.8;
      w.rotation.set(0, sz > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
      o.add(w);
    }
    o.add(box(0.4, 8, 6.5, M.white, 1.5, 3.5, 0)); // vertical tail (pointing away from the tank)
    o.children[o.children.length - 1].position.set(4.6, 3.5, 0);
    for (const [y, z] of [[0, 1.4], [0, -1.4], [0, 0]]) o.add(bell(1.15, 3.0, 1.0, y + 0.4, z, M.dark));
    if (gear) for (const z of [2.6, -2.6]) o.add(box(0.6, 0.6, 0.6, K, -3.2, 6, z));
    o.position.set(x0, y0, 0);
    g.add(o);
  }
  b.shuttle = () => {
    const g = new THREE.Group();
    g.add(tube(4.2, 0, 41, M.orange)); g.add(cone(4.2, 0.4, 6, M.orange, 41)); // external tank
    for (const z of [5.8, -5.8]) { g.add(tube(1.85, 1.5, 41, W, 0, z, 24)); g.add(cone(1.85, 0.3, 4.5, W, 41, 0, z, 24)); g.add(bell(1.9, 3.0, 0, 3.0, z, M.dark)); }
    orbiter(g, 7.2, 2);
    return g;
  };
  b.shuttle.plumes = [[0, 0, 5.8, 1.9, 120], [0, 0, -5.8, 1.9, 120], [8.2, 1.4, 1.4, 1.15, 40], [8.2, 1.4, -1.4, 1.15, 40], [8.2, 1.4, 0, 1.15, 40]];
  b.shuttlenosrb = () => { const g = new THREE.Group(); g.add(tube(4.2, 0, 41, M.orange)); g.add(cone(4.2, 0.4, 6, M.orange, 41)); orbiter(g, 7.2, 2); return g; };
  b.shuttlenosrb.plumes = [[8.2, 1.4, 1.4, 1.15, 40], [8.2, 1.4, -1.4, 1.15, 40], [8.2, 1.4, 0, 1.15, 40]];
  b.orbiter = () => { const g = new THREE.Group(); orbiter(g, 0, 0); return g; };
  b.orbiter.plumes = [[1.0, -0.6, 1.4, 0.5, 4], [1.0, -0.6, -1.4, 0.5, 4]];
  b.orbiterland = () => { const g = new THREE.Group(); orbiter(g, 0, 0, { gear: true }); return g; };

  // ---------------------------------------------------------------- Super Heavy / Starship
  function shipBody(g, y0, { flaps = true } = {}) {
    g.add(tube(4.5, y0, y0 + 40, M.mirror));
    const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(4.5 * Math.cos(t * Math.PI / 2) ** 0.7 + 0.001, y0 + 40 + 10 * Math.sin(t * Math.PI / 2))); }
    g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 32), M.mirror));
    g.add(band(4.5, y0, y0 + 46, K, Math.PI * 0.75, Math.PI * 0.5)); // heat shield side
    if (flaps) for (const [y, w, h] of [[y0 + 2, 4.5, 9], [y0 + 41, 2.6, 5]]) for (const sz of [1, -1]) g.add(box(w, h, 0.25, M.mirror, 0, y + h / 2, sz * (4.5 + w / 2 - 0.2)).rotateY(0)), g.children[g.children.length - 1].position.set(sz * (4.5 + w / 2 - 0.3), y + h / 2, 0);
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; g.add(bell(0.65, 1.6, Math.cos(a) * 1.1, y0 + 1.6, Math.sin(a) * 1.1)); }
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + Math.PI / 3; g.add(bell(1.15, 2.4, Math.cos(a) * 2.9, y0 + 2.2, Math.sin(a) * 2.9)); }
  }
  function superHeavy(g) {
    for (let k = 0; k < 20; k++) { const a = (k / 20) * Math.PI * 2; g.add(bell(0.65, 1.6, Math.cos(a) * 3.8, 1.6, Math.sin(a) * 3.8)); }
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; g.add(bell(0.65, 1.6, Math.cos(a) * 2.0, 1.6, Math.sin(a) * 2.0)); }
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2; g.add(bell(0.65, 1.6, Math.cos(a) * 0.7, 1.6, Math.sin(a) * 0.7)); }
    g.add(tube(4.5, 1.4, 71, M.mirror));
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; const f = box(0.3, 3.2, 2.6, M.dark, Math.cos(a) * 4.9, 67, Math.sin(a) * 4.9); f.rotation.y = -a; g.add(f); } // grid fins
    g.add(tube(4.5, 71, 72.5, M.dark)); // hot-staging ring
  }
  b.starship = () => { const g = new THREE.Group(); superHeavy(g); shipBody(g, 72.5); return g; };
  b.starship.plumes = [[0, 0, 0, 4.4, 140]];
  b.superheavy = () => { const g = new THREE.Group(); superHeavy(g); return g; };
  b.superheavy.plumes = [[0, 0, 0, 2.2, 40]];
  b.ship = () => { const g = new THREE.Group(); shipBody(g, 0); return g; };
  b.ship.plumes = [[0, 0, 0, 3.2, 50]];

  // ---------------------------------------------------------------- LVM3 / Chandrayaan-3
  b.lvm3 = () => {
    const g = new THREE.Group();
    for (const z of [3.6, -3.6]) { g.add(tube(1.6, 1.0, 26, W, 0, z, 24)); g.add(cone(1.6, 0.25, 3.5, W, 26, 0, z, 20)); g.add(bell(1.7, 2.6, 0, 2.6, z)); }
    for (const x of [0.9, -0.9]) g.add(bell(0.75, 1.8, x, 3.0, 0));
    g.add(tube(2.0, 2.6, 23, M.white)); g.add(tube(2.0, 23, 36, W)); g.add(band(2.0, 23, 24, K, 0, Math.PI * 2));
    g.add(tube(2.5, 36, 41.5, W)); g.add(cone(2.5, 0.5, 2.5, W, 41.5));
    return g;
  };
  b.lvm3.plumes = [[0, 0, 3.6, 1.7, 60], [0, 0, -3.6, 1.7, 60]];
  b.lvm3c = () => { const g = new THREE.Group(); g.add(bell(0.6, 1.5, 0, 1.5, 0)); g.add(tube(2.0, 1.3, 8, W)); g.add(tube(2.5, 8, 13.5, W)); g.add(cone(2.5, 0.5, 2.5, W, 13.5)); return g; };
  b.lvm3c.plumes = [[0, 0, 0, 0.6, 15]];
  function vikram(g, y0) {
    g.add(box(2.0, 1.2, 2.0, M.gold, 0, y0 + 1.3, 0));
    g.add(box(2.1, 0.1, 2.1, M.panel, 0, y0 + 1.95, 0));
    for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { g.add(strut([x * 0.9, y0 + 0.9, z * 0.9], [x * 1.4, y0 + 0.05, z * 1.4], 0.05, M.alu)); g.add(cyl(0.2, 0.06, M.alu, x * 1.4, y0 + 0.03, z * 1.4, 'y', 12)); }
    g.add(box(1.8, 0.1, 1.2, M.panel, 1.5, y0 + 1.3, 0).rotateZ(Math.PI / 2));
    g.add(bell(0.15, 0.3, 0, y0 + 0.75, 0));
  }
  b.ch3 = () => { const g = new THREE.Group(); g.add(box(1.8, 2.0, 1.8, M.gold, 0, 1.0, 0)); g.add(bell(0.3, 0.5, 0, 0.1, 0)); const w = solarWing(1, 4, 1.5, 2, M.panel, 0.9, 0, 0); w.position.y = 1.0; g.add(w); vikram(g, 2.0); return g; };
  b.ch3.plumes = [[0, -0.4, 0, 0.3, 4]];
  b.vikram = () => { const g = new THREE.Group(); vikram(g, 0); return g; };
  b.vikram.plumes = [[0, 0.45, 0, 0.15, 3]];
  b.ch3pm = () => { const g = new THREE.Group(); g.add(box(1.8, 2.0, 1.8, M.gold, 0, 1.0, 0)); const w = solarWing(1, 4, 1.5, 2, M.panel, 0.9, 0, 0); w.position.y = 1.0; g.add(w); g.add(bell(0.3, 0.5, 0, 0.1, 0)); return g; };

  // ---------------------------------------------------------------- Long March 5 / Chang'e 5
  function ce5(g, y0, parts) {
    let y = y0;
    if (parts.includes('orbiter')) { g.add(tube(1.7, y, y + 2.2, M.gold)); g.add(bell(0.4, 0.6, 0, y + 0.4, 0)); for (const sx of [1, -1]) { const w = solarWing(sx, 5, 1.6, 3, M.panel, 1.7, 0, 0); w.position.y = y + 1.1; g.add(w); } y += 2.2; }
    if (parts.includes('returner')) { g.add(cyl(1.25, 0.25, M.dark, 0, y + 0.12, 0, 'y', 24, 1.2)); g.add(cone(1.2, 0.5, 1.4, M.silver, y + 0.25, 0, 0, 24)); y += 1.65; }
    if (parts.includes('lander')) { g.add(box(2.8, 1.1, 2.8, M.gold, 0, y0 - 1.1, 0)); for (const [x, z] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) g.add(strut([x * 1.3, y0 - 1.4, z * 1.3], [x * 2.1, y0 - 2.6, z * 2.1], 0.06, M.alu)); g.add(bell(0.35, 0.6, 0, y0 - 1.6, 0)); }
    if (parts.includes('ascender')) { g.add(box(1.3, 1.0, 1.3, M.gold, 0, y0 + 0.5, 0)); g.add(cyl(0.6, 0.6, M.alu, 0, y0 + 1.3, 0, 'y', 16)); }
  }
  b.lm5 = () => {
    const g = new THREE.Group();
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + Math.PI / 4, x = Math.cos(a) * 4.6, z = Math.sin(a) * 4.6; g.add(tube(1.68, 1.4, 25, W, x, z, 20)); g.add(cone(1.68, 0.3, 3.5, W, 25, x, z, 16)); g.add(bell(0.6, 1.4, x, 1.4, z)); }
    for (const x of [0.9, -0.9]) g.add(bell(0.9, 2.0, x, 2.0, 0));
    g.add(tube(2.5, 1.8, 33.2, W)); g.add(band(2.5, 30, 33.2, M.orange, 0, Math.PI * 2));
    g.add(tube(2.5, 33.2, 44, W)); g.add(tube(2.6, 44, 52, W)); g.add(cone(2.6, 0.5, 4, W, 52));
    return g;
  };
  b.lm5.plumes = [[0, 0, 0, 1.2, 60], ...[0, 1, 2, 3].map((k) => { const a = (k / 4) * Math.PI * 2 + Math.PI / 4; return [Math.cos(a) * 4.6, 0, Math.sin(a) * 4.6, 0.6, 40]; })];
  b.ce5stack = () => { const g = new THREE.Group(); ce5(g, 2.6, ['orbiter', 'returner', 'lander', 'ascender'].filter((x) => x !== 'ascender')); ce5(g, -0.3, ['ascender']); g.position.y = 0; return g; };
  b.ce5stack.plumes = [[0, 2.6, 0, 0.4, 5]];
  b.ce5orbiter = () => { const g = new THREE.Group(); ce5(g, 0, ['orbiter', 'returner']); return g; };
  b.ce5orbiter.plumes = [[0, -0.2, 0, 0.4, 5]];
  b.ce5lander = () => { const g = new THREE.Group(); ce5(g, 2.6, ['lander', 'ascender']); return g; };
  b.ce5lander.plumes = [[0, 0.4, 0, 0.35, 5]];
  b.ce5ascender = () => { const g = new THREE.Group(); ce5(g, 0, ['ascender']); g.add(bell(0.2, 0.3, 0, 0.0, 0)); return g; };
  b.ce5ascender.plumes = [[0, -0.15, 0, 0.2, 3]];
  b.ce5returner = () => { const g = new THREE.Group(); ce5(g, 0, ['returner']); return g; };
  b.ce5chute = () => mains(b.ce5returner, 1.7, 1, 30, [M.orange]);

  // ---------------------------------------------------------------- Mars entry, descent and landing
  b.aeroshell = () => {
    const g = new THREE.Group();
    g.add(cyl(2.25, 0.7, M.dark, 0, 0.35, 0, 'y', 40, 0.4)); // 70° sphere-cone heat shield (nose down)
    g.add(cone(2.25, 1.3, 2.0, M.white, 0.7, 0, 0, 40));
    g.add(cone(1.3, 0.6, 0.9, M.white, 2.7, 0, 0, 24));
    return g;
  };
  b.chute = () => {
    const g = new THREE.Group();
    g.add(cone(2.25, 1.3, 2.0, M.white, 0.0, 0, 0, 40));
    g.add(cone(1.3, 0.6, 0.9, M.white, 2.0, 0, 0, 24));
    g.add(box(1.6, 0.6, 1.6, M.alu, 0, -0.3, 0));
    // 21.5 m disk-gap-band parachute ~ 40 m above
    const pts = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(10.75 * Math.sin(t * Math.PI / 2) + 0.001, 40 + 6 * Math.cos(t * Math.PI / 2))); }
    g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 32), M.orange));
    for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2; g.add(strut([Math.cos(a) * 10.6, 40, Math.sin(a) * 10.6], [0, 3.0, 0], 0.03, M.white)); }
    return g;
  };
  b.skycrane = () => {
    const g = new THREE.Group();
    // rover on its bridles under the descent stage
    g.add(box(1.4, 0.7, 2.6, M.paint, 0, 0.9, 0));
    for (const sx of [1, -1]) for (const z of [1.0, 0, -1.0]) g.add(cyl(0.26, 0.4, M.alu, sx * 1.2, 0.3, z, 'x', 16));
    for (const [x, z] of [[0.6, 0.8], [-0.6, 0.8], [0, -0.9]]) g.add(strut([x, 1.25, z], [x * 0.6, 8.0, z * 0.6], 0.02, M.white));
    g.add(box(3.0, 1.1, 3.0, M.alu, 0, 8.4, 0));
    g.add(box(2.0, 0.6, 2.0, M.gold, 0, 9.2, 0));
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      g.add(box(0.5, 0.5, 0.5, M.dark, Math.cos(a) * 1.9, 8.0, Math.sin(a) * 1.9));
      g.add(bell(0.18, 0.5, Math.cos(a) * 2.05, 7.75, Math.sin(a) * 2.05));
    }
    return g;
  };
  b.skycrane.plumes = [[1.45, 7.25, 1.45, 0.18, 4], [-1.45, 7.25, 1.45, 0.18, 4], [1.45, 7.25, -1.45, 0.18, 4], [-1.45, 7.25, -1.45, 0.18, 4]];
  return b;
}
