// Comet coma and tails, shaped after what comets actually look like:
//  - coma: a diffuse head whose brightness falls off as 1/ρ (steady radial outflow), a yellowish
//    dust core inside a larger greenish gas halo (C₂/CN emission), brighter and jetted sunward;
//  - ion (plasma) tail: narrow, straight, blue (CO⁺), almost exactly anti-sunward, with streamers
//    that flow outward;
//  - dust tail: broad, curved, yellow-white fan lying in the orbit plane and lagging behind the
//    orbital motion, with faint striae.
// Geometry is built once; every frame the scene sets the tail axes and lengths (display units).
import * as THREE from 'three';
import { NOISE } from './glsl.js';

const LOGV = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>`;
const LOGF = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>`;

// strip along the tail: attribute t = (x along 0..1, side −1..1)
function stripGeometry(n) {
  const t = new Float32Array((n + 1) * 2 * 2);
  const idx = [];
  for (let i = 0; i <= n; i++) {
    const x = Math.pow(i / n, 1.6); // denser near the head
    t.set([x, -1, x, 1], i * 4);
    if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 1) * 2 * 3), 3));
  g.setAttribute('tp', new THREE.BufferAttribute(t, 2));
  g.setIndex(idx);
  return g;
}

function tailMaterial(kind) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: {
      uAxis: { value: new THREE.Vector3(1, 0, 0) }, // anti-sunward (display)
      uLag: { value: new THREE.Vector3(0, 1, 0) },  // in orbit plane, opposite to the motion
      uLen: { value: 1 }, uCurv: { value: 0.2 }, uWidth: { value: 0.05 },
      uBright: { value: 0 }, uTime: { value: 0 }, uSeed: { value: 0 }, uHead: { value: 0.001 },
    },
    vertexShader: LOGV + /* glsl */ `
attribute vec2 tp;
uniform vec3 uAxis, uLag; uniform float uLen, uCurv, uWidth, uHead;
varying vec2 vT; varying float vFacing; varying float vWidthPix;
void main() {
  float x = tp.x;
  // centre line C(x) and tangent; the dust tail bends toward the lag side ∝ x²
  vec3 C = (uAxis * x + uLag * uCurv * x * x) * uLen;
  vec3 T = normalize(uAxis + uLag * 2.0 * uCurv * x);
  vec3 wc = (modelMatrix * vec4(C, 1.0)).xyz;
  vec3 V = normalize(cameraPosition - wc);
${kind === 'dust'
    // fan lies in the orbit plane; keep a little billboard so it never vanishes edge-on
    ? `  vec3 nPlane = normalize(cross(uAxis, uLag));
  vec3 inPlane = normalize(cross(nPlane, T));
  vec3 bb = normalize(cross(T, V));
  vec3 S = normalize(mix(inPlane, bb * sign(dot(bb, inPlane) + 1e-6), 0.25));
  vFacing = clamp(1.0 / max(abs(dot(nPlane, V)), 0.25), 1.0, 4.0);`
    : `  vec3 S = normalize(cross(T, V));
  vFacing = 1.0;`}
  float w = uHead + uWidth * uLen * pow(x, ${kind === 'dust' ? '0.75' : '0.6'});
  // at least ~2 px wide; narrower tails are widened and dimmed so their light is conserved
  float dC = max(-(modelViewMatrix * vec4(C, 1.0)).z, 1e-30);
  float wMin = 0.003 * dC;
  vWidthPix = w / max(w, wMin);
  w = max(w, wMin);
  vec3 P = C + S * tp.y * w;
  vT = tp;
  vec4 mv = modelViewMatrix * vec4(P, 1.0);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: LOGF + NOISE + /* glsl */ `
uniform float uBright, uTime, uSeed, uLen;
varying vec2 vT; varying float vFacing; varying float vWidthPix;
void main() {
  #include <logdepthbuf_fragment>
  float x = vT.x, y = vT.y;
${kind === 'dust'
    ? `  // asymmetric fan: sharper leading edge, diffuse trailing side, faint striae (synchrones)
  float prof = exp(-pow(abs(y - 0.15 * x), 2.0) * mix(10.0, 3.0, x)) * smoothstep(1.0, 0.75, abs(y));
  float striae = 0.93 + 0.07 * sin((y * 1.2 - x * 3.0) * 9.0 + uSeed);
  float along = pow(1.0 - x, 1.6) * smoothstep(0.0, 0.03, x + 0.01);
  vec3 col = mix(vec3(1.0, 0.93, 0.78), vec3(1.0, 0.85, 0.65), x);
  float I = prof * along * striae * vFacing;`
    : `  // streamers: thin rays drifting outward, occasional kinks
  float flow = x * 6.0 - uTime * 0.15;
  float n1 = snoise(vec3(y * 4.0, flow, uSeed));
  float n2 = snoise(vec3(y * 11.0 + n1 * 0.6, flow * 2.3, uSeed + 7.0));
  float rays = 0.55 + 0.45 * smoothstep(-0.2, 0.8, n2);
  float prof = exp(-y * y * 6.0) * smoothstep(1.0, 0.7, abs(y));
  float along = pow(1.0 - x, 1.1) * (0.8 + 0.2 * n1) * smoothstep(0.0, 0.02, x + 0.005);
  vec3 col = vec3(0.42, 0.62, 1.0);
  float I = prof * along * rays;`}
  I *= vWidthPix; // dimming of widened (sub-pixel) tails
  gl_FragColor = vec4(col * I * uBright, 1.0);
  gl_FragColor.rgb = pow(clamp(gl_FragColor.rgb, 0.0, 64.0), vec3(2.2));
}`,
  });
}

function comaMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: {
      uRad: { value: 1 }, uBright: { value: 0 }, uSun: { value: new THREE.Vector3(1, 0, 0) },
      uMinPix: { value: 0.006 }, uSeed: { value: 0 }, uTime: { value: 0 }, uNucleus: { value: 0 },
    },
    vertexShader: LOGV + /* glsl */ `
uniform float uRad, uMinPix;
varying vec2 vUv; varying float vBoost; varying vec3 vView;
void main() {
  vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float d = max(-c.z, 1e-30);
  // never smaller than a few pixels; dim in proportion so the total light is preserved
  float r = max(uRad, uMinPix * d);
  vBoost = (uRad / r) * (uRad / r);
  vUv = position.xy;
  c.xy += position.xy * r;
  vView = (inverse(viewMatrix) * vec4(position.xy, 0.0, 0.0)).xyz; // world direction of the quad axes
  gl_Position = projectionMatrix * c;
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: LOGF + NOISE + /* glsl */ `
uniform float uBright, uSeed, uTime, uNucleus; uniform vec3 uSun;
varying vec2 vUv; varying float vBoost; varying vec3 vView;
void main() {
  #include <logdepthbuf_fragment>
  float rho = length(vUv);
  if (rho > 1.0) discard;
  // column density of a steady outflow ∝ 1/ρ, with a soft cut-off at the coma edge
  float rr = max(rho, 0.004);
  float gas = (0.02 / rr) * exp(-rho * 3.2);
  float dust = (0.01 / rr) * exp(-rho * 9.0);
  // sunward brightening and jets (fixed rays from the active, sunlit side)
  vec3 dir = normalize(vView + 1e-9);
  float sunward = 0.5 + 0.5 * dot(dir, uSun);
  float ang = atan(vUv.y, vUv.x);
  float jets = 0.75 + 0.6 * pow(max(snoise(vec3(cos(ang) * 3.0, sin(ang) * 3.0, uSeed)), 0.0), 2.0) * sunward;
  vec3 col = vec3(0.55, 1.0, 0.65) * gas * (0.7 + 0.6 * sunward) + vec3(1.0, 0.95, 0.85) * dust * jets * (0.6 + 0.8 * sunward);
  col *= smoothstep(1.0, 0.7, rho) * uBright * vBoost;
  // the nucleus itself is drawn as a mesh: fade the core when it is resolved
  col *= mix(1.0, smoothstep(0.0, 0.08, rho), uNucleus);
  gl_FragColor = vec4(pow(clamp(col, 0.0, 64.0), vec3(2.2)), 1.0);
}`,
  });
}

export function createComet(seed) {
  const g = new THREE.Group();
  const dust = new THREE.Mesh(stripGeometry(96), tailMaterial('dust'));
  const ion = new THREE.Mesh(stripGeometry(64), tailMaterial('ion'));
  const coma = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), comaMaterial());
  for (const m of [dust, ion, coma]) { m.frustumCulled = false; g.add(m); }
  dust.renderOrder = 3; ion.renderOrder = 3; coma.renderOrder = 4;
  dust.material.uniforms.uSeed.value = (seed % 1000) * 0.37;
  ion.material.uniforms.uSeed.value = (seed % 977) * 0.41;
  coma.material.uniforms.uSeed.value = (seed % 911) * 0.29;
  g.userData = { dust, ion, coma };
  return g;
}
