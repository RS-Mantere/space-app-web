// Atmospheres: a shell around the body, ray-marched per pixel with single Rayleigh + Mie scattering
// (per-channel phase anisotropy), planet shadowing of the sunlight, and an ambient term standing in
// for multiple scattering in thick hazes. Everything is in units of the body radius, centred on the
// body, with the camera position sent from the CPU in double precision.
// Blending: out = inscatter + background · transmittance (src·1 + dst·srcAlpha).
import * as THREE from 'three';

// Sun irradiance is ~π (a white Lambertian surface facing the Sun renders as 1).
// Coefficients per body radius. BR: Rayleigh scattering, HR: its scale height, BM/BMe: Mie
// scattering/extinction, HM: its scale height, G: Mie anisotropy per channel, top: shell radius.
export const ATMOS = {
  earth: { top: 1.011, BR: [37, 86, 211], HR: 0.00126, BM: [120, 120, 120], BMe: [134, 134, 134], HM: 0.00019, G: [0.76, 0.76, 0.76], sun: 3.4, amb: [0, 0, 0] },
  // thin CO₂ plus suspended dust: butterscotch by day, blue around the Sun at sunset
  mars: { top: 1.026, BR: [0.75, 1.8, 4.3], HR: 0.0033, BM: [150, 118, 88], BMe: [160, 166, 178], HM: 0.0033, G: [0.62, 0.7, 0.84], sun: 3.4, amb: [0.09, 0.062, 0.04] },
  venus: { top: 1.016, BR: [4, 9, 20], HR: 0.0026, BM: [430, 360, 230], BMe: [440, 440, 470], HM: 0.0026, G: [0.7, 0.7, 0.7], sun: 3.0, amb: [0.3, 0.2, 0.08] },
  // orange tholin haze, with a bluish detached layer high up (larger scale height)
  titan: { top: 1.22, BR: [1.5, 3.5, 9], HR: 0.05, BM: [160, 90, 34], BMe: [200, 200, 215], HM: 0.022, G: [0.65, 0.65, 0.65], sun: 3.4, amb: [0.22, 0.11, 0.035] },
  pluto: { top: 1.16, BR: [0.3, 0.6, 1.4], HR: 0.04, BM: [0.5, 0.75, 1.3], BMe: [0.6, 0.8, 1.4], HM: 0.03, G: [0.75, 0.75, 0.75], sun: 3.4, amb: [0, 0, 0] },
  uranus: { top: 1.012, BR: [12, 26, 30], HR: 0.0018, BM: [6, 6, 6], BMe: [7, 7, 7], HM: 0.0012, G: [0.7, 0.7, 0.7], sun: 3.0, amb: [0, 0, 0] },
  neptune: { top: 1.012, BR: [8, 20, 46], HR: 0.0018, BM: [5, 5, 5], BMe: [6, 6, 6], HM: 0.0012, G: [0.7, 0.7, 0.7], sun: 3.0, amb: [0, 0, 0] },
};

const v3 = (a) => new THREE.Vector3(...a);

export function createAtmosphere(p) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: {
      uCam: { value: new THREE.Vector3() }, uCamH: { value: 1 }, uSunDir: { value: new THREE.Vector3(1, 0, 0) },
      uTop: { value: p.top }, uBR: { value: v3(p.BR) }, uHR: { value: p.HR },
      uBM: { value: v3(p.BM) }, uBMe: { value: v3(p.BMe) }, uHM: { value: p.HM }, uG: { value: v3(p.G) },
      uSun: { value: p.sun }, uAmb: { value: v3(p.amb) },
    },
    vertexShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uCam, uSunDir, uBR, uBM, uBMe, uG, uAmb;
uniform float uCamH, uTop, uHR, uHM, uSun;
varying vec3 vWorldPos;

vec2 sphere(vec3 o, vec3 d, float r) { // entry/exit distances, or (1,-1) when missed
  float b = dot(o, d), c = dot(o, o) - r * r, h = b * b - c;
  if (h < 0.0) return vec2(1.0, -1.0);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}
vec3 phaseMie(float mu, vec3 g) {
  vec3 g2 = g * g;
  return 3.0 / (8.0 * PI) * (1.0 - g2) * (1.0 + mu * mu) / ((2.0 + g2) * pow(1.0 + g2 - 2.0 * g * mu, vec3(1.5)));
}
void main() {
  #include <logdepthbuf_fragment>
  vec3 o = uCam;
  vec3 d = normalize(vWorldPos - cameraPosition);
  vec2 ta = sphere(o, d, uTop);
  if (ta.y <= 0.0 || ta.x > ta.y) discard;
  float t0 = max(ta.x, 0.0), t1 = ta.y;
  // ground hit; |o|² − 1 comes from the CPU altitude to stay precise right above the surface
  float b = dot(o, d), cP = uCamH * (2.0 + uCamH), hP = b * b - cP;
  bool ground = false;
  if (hP > 0.0) { float tg = -b - sqrt(hP); if (tg > 0.0 && tg < t1) { t1 = tg; ground = true; } }
  if (t1 <= t0) discard;

  const int N = 16;
  float dt = (t1 - t0) / float(N);
  vec3 sumR = vec3(0.0), sumM = vec3(0.0);
  float odR = 0.0, odM = 0.0;
  for (int i = 0; i < N; i++) {
    vec3 P = o + d * (t0 + (float(i) + 0.5) * dt);
    float h = max(length(P) - 1.0, 0.0);
    float rR = exp(-h / uHR) * dt, rM = exp(-h / uHM) * dt;
    odR += rR; odM += rM;
    // sunlight reaching P: blocked by the body, else attenuated along a short march to the top
    vec2 ts = sphere(P, uSunDir, 0.999);
    if (ts.x > 0.0 && ts.y > 0.0) continue;
    float tl = sphere(P, uSunDir, uTop).y;
    float lR = 0.0, lM = 0.0, dl = tl / 4.0;
    for (int j = 0; j < 4; j++) {
      float hl = max(length(P + uSunDir * (float(j) + 0.5) * dl) - 1.0, 0.0);
      lR += exp(-hl / uHR) * dl; lM += exp(-hl / uHM) * dl;
    }
    vec3 T = exp(-(uBR * (odR + lR) + uBMe * (odM + lM)));
    sumR += rR * T; sumM += rM * T;
  }
  float mu = dot(d, uSunDir);
  vec3 L = uSun * (sumR * uBR * (3.0 / (16.0 * PI)) * (1.0 + mu * mu) + sumM * uBM * phaseMie(mu, uG));
  vec3 Tv = exp(-(uBR * odR + uBMe * odM));
  // multiple scattering in thick hazes: a glow ∝ (1 − T) on the day side
  vec3 mid = normalize(o + d * (t0 + t1) * 0.5);
  L += uAmb * (1.0 - Tv) * smoothstep(-0.15, 0.35, dot(mid, uSunDir));
  gl_FragColor = vec4(clamp(L, 0.0, 64.0), dot(Tv, vec3(0.3333)));
}`,
  });
  const mesh = new THREE.Mesh(undefined, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}
