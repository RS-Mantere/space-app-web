// Orbit and trajectory lines. Vertices are stored in true units relative to the parent
// (AU for heliocentric paths, km for satellite orbits) and mapped to display scale on the GPU,
// so the same line works at every scale blend.
import * as THREE from 'three';
import { GLSL_SCALE } from '../sim/scale.js';

const vertexShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
${GLSL_SCALE}
uniform vec3 uParentPos; uniform float uParentRkm; uniform float uParentRdisp; uniform float uHelio;
attribute float aT;
varying float vT;
void main() {
  vec3 p = uHelio > 0.5 ? mapHelio(position) : mapLocal(position, uParentRkm, uParentRdisp);
  vT = aT;
  gl_Position = projectionMatrix * viewMatrix * vec4(uParentPos + p, 1.0);
  #include <logdepthbuf_vertex>
}`;
const fragmentShader = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uColor; uniform float uOpacity; uniform float uCursor; uniform float uTrail;
varying float vT;
void main() {
  #include <logdepthbuf_fragment>
  float a = uOpacity;
  if (uTrail > 0.5) a *= vT <= uCursor ? 1.0 : 0.35;
  gl_FragColor = vec4(uColor, a);
  gl_FragColor.rgb = pow(clamp(gl_FragColor.rgb, 0.0, 64.0), vec3(2.2)); // display → linear (HDR pipeline)
}`;

export class OrbitLine {
  constructor(color, opacity = 0.5) {
    this.geo = new THREE.BufferGeometry();
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: {
        uS: { value: 1 }, uParentPos: { value: new THREE.Vector3() }, uParentRkm: { value: 1 }, uParentRdisp: { value: 1 },
        uHelio: { value: 1 }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uCursor: { value: 1 }, uTrail: { value: 0 },
      },
      vertexShader, fragmentShader,
    });
    this.baseOpacity = opacity;
    this.line = new THREE.Line(this.geo, this.mat);
    this.line.frustumCulled = false;
    this.line.renderOrder = 1;
    this.lastJD = null;
    this.parent = null;
    this.extent = 1; // true-size radius of the path, km
  }

  setPath(path) {
    const pts = path.pts;
    const pos = new Float32Array(pts.length * 3);
    const t = new Float32Array(pts.length);
    let ext = 0;
    for (let k = 0; k < pts.length; k++) {
      const p = pts[k];
      pos[k * 3] = p[0]; pos[k * 3 + 1] = p[2]; pos[k * 3 + 2] = -p[1];
      t[k] = path.ts ? path.ts[k] : k / (pts.length - 1);
      ext = Math.max(ext, Math.hypot(p[0], p[1], p[2]));
    }
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.geo.setAttribute('aT', new THREE.BufferAttribute(t, 1));
    this.geo.computeBoundingSphere();
    this.parent = path.parent;
    this.helio = path.helio;
    this.extent = path.helio ? ext * 149597870.7 : ext;
    this.mat.uniforms.uHelio.value = path.helio ? 1 : 0;
    this.mat.uniforms.uTrail.value = path.trajectory ? 1 : 0;
    this.static = !!path.static;
    this.dynamicDays = path.dynamicDays || 3650;
  }
}
