// Atmospheric-flight effects for replay craft: the re-entry plasma sheath and wake, and the
// transonic vapour collar ("Max Q cone") on ascending rockets. Both live in a unit frame whose +Y
// is the air-relative velocity; the scene scales them to the craft's display radius.
import * as THREE from 'three';

// exponential atmospheres: surface density (kg/m³), scale height (km), speed of sound (km/s)
export const AIR = {
  earth: { rho0: 1.225, H: 7.2, a: 0.30 },
  mars: { rho0: 0.020, H: 11.1, a: 0.24 },
  venus: { rho0: 65, H: 15.9, a: 0.41 },
  titan: { rho0: 5.4, H: 21, a: 0.19 },
};
export const airDensity = (body, altKm) => { const A = AIR[body]; return A ? A.rho0 * Math.exp(-Math.max(0, altKm) / A.H) : 0; };

const VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uTail;
varying vec3 vN; varying vec3 vV; varying float vAlong;
void main() {
  vec3 p = position;
  vAlong = p.y;
  // bow shock hugging the front, a long wake streaming behind
  if (p.y > 0.0) p.y *= 0.55; else { p.y *= uTail; p.xz *= 1.0 + 0.35 * min(-position.y * uTail * 0.15, 2.0); }
  p.y += 0.35;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`;

export function createPlasma() {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uI: { value: 0 }, uTail: { value: 6 }, uTime: { value: 0 }, uHot: { value: new THREE.Color(1.0, 0.42, 0.22) }, uCool: { value: new THREE.Color(1.0, 0.62, 0.85) } },
    vertexShader: VERT,
    fragmentShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uI, uTime; uniform vec3 uHot, uCool;
varying vec3 vN; varying vec3 vV; varying float vAlong;
float h(float x) { return fract(sin(x * 91.7) * 43758.5); }
void main() {
  #include <logdepthbuf_fragment>
  float fres = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float front = smoothstep(-0.2, 0.9, vAlong);
  float tail = vAlong < 0.0 ? pow(1.0 + vAlong, 2.2) : 1.0;
  float flick = 0.85 + 0.15 * h(floor(uTime * 30.0) + vAlong * 7.0);
  float I = (pow(fres, 1.6) * 0.9 + front * 0.6) * tail * flick;
  vec3 col = mix(uCool, uHot, front);
  gl_FragColor = vec4(col * I * uI * 1.1, 1.0);
}`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), mat);
  m.frustumCulled = false;
  m.renderOrder = 5;
  m.visible = false;
  return m;
}

export function createVapor() {
  const geo = new THREE.CylinderGeometry(0.35, 1.25, 0.9, 48, 4, true);
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uI: { value: 0 }, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv; varying vec3 vN; varying vec3 vV;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uI, uTime; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
float h(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  #include <logdepthbuf_fragment>
  float fres = 1.0 - abs(dot(normalize(vN), normalize(vV)));
  float band = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.6, vUv.y);
  float wisp = 0.55 + 0.45 * n(vec2(vUv.x * 40.0, vUv.y * 6.0 - uTime * 3.0));
  float a = band * wisp * (0.25 + 0.75 * fres) * uI * 0.75;
  gl_FragColor = vec4(vec3(0.95, 0.97, 1.0), a);
}`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 5;
  m.visible = false;
  return m;
}

// heating proxy (Sutton–Graves ∝ √ρ v³), normalised so a lunar return peaks a bit above 1
export function plasmaIntensity(body, altKm, vKmS) {
  if (!AIR[body] || altKm > 130 || vKmS < 1.2) return 0;
  const rho = airDensity(body, altKm);
  return Math.min(1.4, (Math.sqrt(rho / 1.225) * vKmS ** 3) / 8) * Math.min(1, (vKmS - 1.2) / 1.0);
}

// transonic condensation collar on ascending vehicles (humid lower atmosphere, Mach ≈ 0.95–1.3)
export function vaporIntensity(body, altKm, vKmS, climbing) {
  const A = AIR[body];
  if (!A || !climbing || altKm > 16 || body !== 'earth') return 0;
  const M = vKmS / A.a;
  return Math.exp(-(((M - 1.08) / 0.12) ** 2)) * Math.min(1, (16 - altKm) / 4);
}
