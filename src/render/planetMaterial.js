// Procedural planet/moon surface shader with level-of-detail noise, crater bump mapping,
// atmosphere rim, eclipse shadows and optional textures (Earth/Moon).
import * as THREE from 'three';
import { NOISE } from './glsl.js';

const KIND = { rocky: 0, gas: 1, clouds: 2, earth: 3 };

export const PLANET_VERTEX = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vObjN;
varying vec3 vWorldPos;
varying vec3 vWorldN;
#ifdef PATCH
// ground patch: template vertices are offsets from the anchor; keep them as a precise local offset
uniform mat3 uPatchRot;
uniform vec3 uAnchor;
varying vec3 vLocal;
#endif
void main() {
#ifdef PATCH
  vLocal = uPatchRot * position;
  vObjN = normalize(uAnchor + vLocal);
#else
  vObjN = normalize(position); // direction from the centre (irregular shapes keep their pattern)
#endif
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`;

const fragment = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${NOISE}
uniform vec3 uSunPos;
uniform float uSunAng;
uniform int uKind;
uniform int uFeature;
uniform vec3 uC1, uC2, uC3, uAtmo, uLine;
uniform float uBoulders, uRelief;
uniform float uScale, uCraters, uMaria, uCaps, uBandFreq, uTurb, uBandAmp, uAtmoStrength, uSeed, uRadius, uTime;
uniform sampler2D uMap, uNight, uSpec, uClouds;
uniform float uHasMap, uHasNight, uHasSpec, uHasClouds, uMapTexel;
uniform vec4 uOcc[4];
uniform int uOccN;
// ring shadow on the globe (Saturn): ring plane normal, centre, radii in display units
uniform int uRingKind;
uniform vec3 uRingN, uRingC;
uniform float uRingR, uRingIn, uRingOut, uRingOp;
varying vec3 vObjN;
varying vec3 vWorldPos;
varying vec3 vWorldN;

float gPix;
float uSeedS;
#ifdef PATCH
varying vec3 vLocal;
uniform vec3 uAnchorK[32]; // (anchor · uScale · 2.03^k) mod 867, computed in double precision
#endif

// Noise coordinate of octave k for p = n·uScale. On a ground patch the large anchor part comes
// pre-reduced from the CPU (simplex noise repeats every 867 units), so metre-scale octaves keep
// full precision; elsewhere it is simply p·f.
vec3 octCoord(vec3 p, float f, int k, bool split) {
#ifdef PATCH
  if (split && k < 32) return uAnchorK[k] + vLocal * (uScale * f);
#endif
  return p * f;
}

// p must be a direction scaled by frequency only (no large offsets) to keep float precision
// at metre scale; per-octave offsets are small.
// Equirectangular lookup without the mip seam at the date line: derivatives come from whichever
// of two u parameterisations is continuous at this pixel.
vec4 sampleMap(sampler2D tex, vec2 uv) {
  vec2 uv2 = vec2(fract(uv.x + 0.5), uv.y);
  vec2 dx = dFdx(uv), dy = dFdy(uv), dx2 = dFdx(uv2), dy2 = dFdy(uv2);
  if (dot(dx, dx) + dot(dy, dy) > dot(dx2, dx2) + dot(dy2, dy2)) { dx = dx2; dy = dy2; }
  return textureGrad(tex, uv, dx, dy);
}

float fbmX(vec3 p, int maxOct, bool split) {
  float a = 0.5, s = 0.0, f = 1.0;
  float base = length(p);
  for (int i = 0; i < 18; i++) {
    if (i >= maxOct) break;
    float fade = clamp(1.5 - f * base * gPix * 2.0, 0.0, 1.0);
    if (fade <= 0.0) break;
    s += a * snoise(octCoord(p, f, i, split) + vec3(float(i) * 1.31 + uSeedS, float(i) * 2.17, -float(i) * 0.73)) * fade;
    f *= 2.03; a *= 0.5;
  }
  return s;
}
float fbm(vec3 p, int maxOct) { return fbmX(p, maxOct, false); }

// p: position inside the octave's cell lattice relative to the integer offset I (exact integers),
// so cells keep their identity while p itself stays small and precise.
float craterCell(vec3 p, vec3 I) {
  vec3 c = floor(p);
  float h = 0.0;
  for (int x = -1; x <= 1; x++)
  for (int y = -1; y <= 1; y++)
  for (int z = -1; z <= 1; z++) {
    vec3 cell = c + vec3(float(x), float(y), float(z));
    vec3 r = hash33(cell + I + uSeedS * 7.0);
    if (r.z < 0.45) continue;
    vec3 fp = cell + r;
    float rad = 0.18 + 0.3 * r.x;
    float d = length(p - fp) / rad;
    if (d < 1.4) {
      float bowl = d < 1.0 ? (d * d - 1.0) : 0.0;
      float rim = exp(-pow((d - 1.0) * 5.0, 2.0));
      h += bowl * 0.7 + rim * 0.3;
    }
  }
  return h;
}

#ifdef PATCH
uniform vec3 uCratF[12], uCratI[12]; // anchor crater-lattice coordinate per octave: fraction, integer
#endif
float craters(vec3 p) {
  float h = 0.0, f = 3.0, a = 1.0;
  float base = length(p);
  for (int i = 0; i < 12; i++) {
    float fade = clamp(1.2 - f * base * gPix * 0.6, 0.0, 1.0);
    if (fade <= 0.0) break;
    // with a photo map only craters smaller than a few texels are added
    if (uHasMap > 0.5) fade *= smoothstep(0.1, 0.4, uMapTexel * f * base);
#ifdef PATCH
    h += craterCell(uCratF[i] + vLocal * (uScale * 1.3 * f), uCratI[i]) * a * fade;
#else
    h += craterCell(p * f, vec3(0.0)) * a * fade;
#endif
    f *= 2.3; a *= 0.42;
  }
  return h;
}

// Boulder fields (rubble-pile asteroids, comet nuclei): domes on a jittered lattice, a few octaves.
float boulders(vec3 p) {
  float h = 0.0, f = 5.0, a = 1.0;
  float base = length(p);
  for (int i = 0; i < 7; i++) {
    float fade = clamp(1.5 - f * base * gPix * 0.8, 0.0, 1.0);
    if (fade <= 0.0) break;
    vec3 q = p * f;
    vec3 c = floor(q);
    float best = 0.0;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      vec3 cell = c + vec3(float(x), float(y), float(z));
      vec3 r = hash33(cell + uSeedS * 3.0 + float(i) * 17.0);
      if (r.z < 0.35) continue;
      float rad = 0.15 + 0.3 * r.x;
      float d = length(q - (cell + r)) / rad;
      if (d < 1.0) best = max(best, sqrt(1.0 - d * d) * (0.6 + 0.4 * r.y));
    }
    h += best * a * fade;
    f *= 2.2; a *= 0.5;
  }
  return h;
}

// Octaves of fbm near the pixel scale, normalised so the result is O(1); aRef is the true
// amplitude of the first octave. Summing all octaves into one float loses the fine ones.
float fbmBand(vec3 p, out float aRef) {
  float base = length(p);
  float kpix = log2(1.0 / max(base * gPix * 2.0, 1e-30)) / log2(2.03);
  float k0 = clamp(floor(kpix) - 5.0, 0.0, 12.0);
  // slightly rougher than self-similar so metre-scale ground is not glassy smooth
  aRef = pow(0.5, k0 + 1.0) * pow(1.12, k0);
  float f = pow(2.03, k0), a = 1.0, s = 0.0;
  for (int i = 0; i < 7; i++) {
    float k = k0 + float(i);
    float fade = clamp(1.5 - f * base * gPix * 2.0, 0.0, 1.0);
    if (fade <= 0.0) break;
    s += a * snoise(octCoord(p, f, int(k), true) + vec3(k * 1.31 + uSeedS, k * 2.17, -k * 0.73)) * fade;
    f *= 2.03; a *= 0.5;
  }
  return s;
}

// Bump mapping from screen-space derivatives. Positions are in units of the body radius and the
// two height fields (O(1) each) are differentiated separately, then weighted, to stay precise.
vec3 bump(vec3 pos, vec3 N, float h1, float k1, float h2, float k2) {
  vec3 dpdx = dFdx(pos), dpdy = dFdy(pos);
  float sc = 1.0 / max(length(dpdx) + length(dpdy), 1e-30);
  dpdx *= sc; dpdy *= sc;
  float dhdx = (dFdx(h1) * k1 + dFdx(h2) * k2) * sc;
  float dhdy = (dFdy(h1) * k1 + dFdy(h2) * k2) * sc;
  vec3 r1 = cross(dpdy, N), r2 = cross(N, dpdx);
  float det = dot(dpdx, r1);
  if (abs(det) < 1e-12) return N;
  vec3 grad = sign(det) * (dhdx * r1 + dhdy * r2);
  vec3 nb = normalize(abs(det) * N - grad);
  // limit the tilt so extreme slopes do not black out the terrain
  vec3 t = nb - N * dot(nb, N);
  float tl = length(t);
  if (tl > 0.7) nb = normalize(N * sqrt(1.0 - 0.49) + t / tl * 0.7);
  return nb;
}

float occlusion(vec3 P, vec3 L) {
  float s = 1.0;
  for (int k = 0; k < 4; k++) {
    if (k >= uOccN) break;
    vec4 o = uOcc[k];
    vec3 oc = o.xyz - P;
    float t = dot(oc, L);
    if (t <= 0.0) continue;
    float d = length(oc - L * t);
    float pen = t * uSunAng + o.w * 0.02;
    s *= mix(0.03, 1.0, smoothstep(o.w - pen, o.w + pen, d));
  }
  return s;
}

float ringShadow(vec3 P, vec3 L) {
  if (uRingKind < 0) return 1.0;
  float dn = dot(L, uRingN);
  if (abs(dn) < 1e-4) return 1.0;
  float t = dot(uRingC - P, uRingN) / dn;
  if (t <= 0.0) return 1.0;
  float r = length(P + L * t - uRingC) / uRingR;
  if (r < uRingIn || r > uRingOut) return 1.0;
  float dens = 0.25;
  if (uRingKind == 0) {
    dens = r < 1.236 ? 0.03 : r < 1.527 ? 0.2 : r < 1.951 ? 0.9 : r < 2.026 ? 0.06 : r < 2.269 ? 0.6 : 0.0;
    dens *= smoothstep(uRingIn, uRingIn + 0.02, r);
  }
  return 1.0 - clamp(dens * uRingOp, 0.0, 0.92);
}

void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vObjN);
  // angular pixel footprint from world-space derivatives (normals are too coarse in float32)
  gPix = max(length(fwidth(vWorldPos)) / max(uRadius, 1e-30), 1e-12);
  float lat = asin(clamp(n.y, -1.0, 1.0));
  float lon = atan(-n.z, n.x);
  vec2 uv = vec2(lon / 6.2831853 + 0.5, lat / 3.1415927 + 0.5);
  uSeedS = fract(uSeed * 0.137) * 9.0;
  vec3 P = n * uScale;
  vec3 col;
  float h = 0.0, hB = 0.0, aRefB = 0.0;
  float spec = 0.0;
  vec3 emiss = vec3(0.0);

  if (uKind == 1) {
    // gas giant bands
    vec3 q = n + uTurb * 0.025 * vec3(snoise(n * 4.0 + uSeed), snoise(n * 4.0 + uSeed + 11.0), snoise(n * 4.0 + uSeed + 23.0));
    float la = asin(clamp(q.y, -1.0, 1.0));
    float w = fbm(vec3(q.x * 2.0, q.y * 10.0, q.z * 2.0), 6);
    float b1 = sin(la * uBandFreq + w * 0.7 * uTurb + 1.3);
    float b2 = sin(la * uBandFreq * 2.3 + w * 0.9);
    col = mix(uC1, uC2, (0.5 + 0.5 * b1) * uBandAmp);
    col = mix(col, uC3, smoothstep(0.3, 1.0, b2) * 0.35 * uBandAmp);
    col *= 0.92 + 0.12 * fbm(q * 18.0, 8);
    if (uFeature == 1) {
      // Great Red Spot near 22°S
      vec2 d = vec2((lon - 1.2) * cos(lat) / 0.16, (lat + 0.384) / 0.07);
      float r = length(d);
      float swirl = snoise(vec3(d * 1.5, uSeed)) * 0.15;
      col = mix(col, vec3(0.75, 0.38, 0.22) * (0.9 + swirl), smoothstep(1.1, 0.6, r));
    }
    if (uFeature == 5) {
      vec2 d = vec2((lon + 0.6) * cos(lat) / 0.12, (lat + 0.38) / 0.06);
      col = mix(col, uC2 * 0.45, smoothstep(1.0, 0.5, length(d)));
    }
    // polar darkening
    col *= mix(1.0, 0.75, smoothstep(0.9, 1.4, abs(lat)));
  } else if (uKind == 2) {
    float w = fbm(vec3(n.x * 1.5, n.y * 6.0, n.z * 1.5) * uScale, 7);
    float w2 = fbm(n * 5.0 * uScale + w, 7);
    col = mix(uC2, uC1, smoothstep(-0.6, 0.6, w));
    col = mix(col, uC3, smoothstep(0.2, 0.8, w2) * 0.4 * uTurb);
  } else if (uKind == 3 && uHasMap > 0.5) {
    col = sampleMap(uMap, uv).rgb;
    col = pow(col, vec3(1.15));
    float detail = fbm(P * 40.0, 18);
    col *= 0.94 + 0.12 * detail;
    if (uHasSpec > 0.5) spec = sampleMap(uSpec, uv).r;
  } else if (uKind == 3) {
    // procedural Earth fallback
    float c = fbmX(P, 20, true);
    float land = smoothstep(0.02, 0.06, c);
    vec3 landCol = mix(uC2, uC3, smoothstep(0.1, 0.5, fbm(P * 2.0, 10)));
    col = mix(uC1 * (0.8 + 0.3 * c), landCol, land);
    spec = 1.0 - land;
    float ice = smoothstep(1.15, 1.25, abs(lat) + 0.08 * fbm(P * 3.0, 6));
    col = mix(col, vec3(0.95), ice);
  } else {
    // rocky / icy
    float n1 = fbmX(P, 22, true);
    float n2 = fbm(P * 0.45, 6);
    col = mix(uC2, uC1, smoothstep(-0.55, 0.55, n1));
    col = mix(col, uC3, smoothstep(0.05, 0.35, n2) * uMaria);
    if (uCraters > 0.0) {
      h = craters(n * uScale * 1.3) * uCraters;
      col *= 1.0 + h * 0.08;
    }
    if (uBoulders > 0.0) {
      float bd = boulders(n * uScale * 1.3);
      h += bd * uBoulders * 0.8;
      col *= 1.0 + (bd - 0.3) * 0.25 * uBoulders;
    }
    hB = fbmBand(P, aRefB);
    col *= 1.0 + 0.07 * hB * smoothstep(0.0, 4.0, log2(max(1.0, 1.0 / (gPix * uScale * 40.0))));
    if (uFeature == 2) {
      // Pluto: bright Tombaugh Regio heart and dark Cthulhu belt
      vec3 c1 = normalize(vec3(cos(0.40) * cos(3.05), sin(0.40), -cos(0.40) * sin(3.05)));
      vec3 c2 = normalize(vec3(cos(0.25) * cos(2.55), sin(0.25), -cos(0.25) * sin(2.55)));
      float heart = max(smoothstep(0.86, 0.94, dot(n, c1)), smoothstep(0.88, 0.95, dot(n, c2)));
      col = mix(col, uC3, heart * 0.9);
      float belt = smoothstep(0.35, 0.05, abs(lat + 0.05)) * smoothstep(0.0, 0.5, sin(lon * 1.0 + 1.6)) * (1.0 - heart);
      col = mix(col, uC2 * 0.55, belt * 0.8);
    }
    if (uFeature == 3) {
      // Io volcanic spots
      vec3 r = hash33(floor(n * 9.0 + uSeed));
      float d = length(fract(n * 9.0 + uSeed) - r);
      col = mix(col, r.x > 0.5 ? vec3(0.15, 0.08, 0.05) : vec3(0.8, 0.3, 0.12), smoothstep(0.16, 0.05, d) * step(0.5, r.y));
      col = mix(col, vec3(0.95, 0.92, 0.75), smoothstep(0.3, 0.6, snoise(n * 3.0 + 2.0)) * 0.3);
    }
    if (uFeature == 4) {
      float l1 = 1.0 - abs(snoise(n * 4.0 * uScale + uSeed));
      float l2 = 1.0 - abs(snoise(n * 9.0 * uScale - uSeed));
      float lines = pow(l1, 18.0) + 0.6 * pow(l2, 24.0);
      col = mix(col, uLine, clamp(lines, 0.0, 1.0) * 0.8);
    }
    if (uFeature == 7) {
      // Iapetus: dark leading hemisphere (centred on lon 90°, i.e. -Z)
      float lead = dot(n, vec3(0.0, 0.0, -1.0));
      col = mix(col, vec3(0.13, 0.1, 0.07), smoothstep(0.0, 0.35, lead + 0.1 * n1));
    }
    if (uFeature == 8) col = mix(col, vec3(0.45, 0.27, 0.2), smoothstep(1.05, 1.3, lat));
    if (uFeature == 9) {
      vec3 occ = normalize(vec3(cos(0.35) * cos(4.19), sin(0.35), -cos(0.35) * sin(4.19)));
      col = mix(col, vec3(1.0), smoothstep(0.9993, 0.9998, dot(n, occ)));
    }
    if (uCaps > 0.0) {
      float cap = smoothstep(1.2, 1.3, abs(lat) + 0.08 * fbm(P * 2.0, 6));
      col = mix(col, vec3(0.94, 0.94, 0.96), cap);
    }
    if (uHasMap > 0.5) {
      // photo map; procedural variation only shows once the view is finer than the map's texels
      vec3 t = sampleMap(uMap, uv).rgb;
      float avg = max(dot(mix(uC2, uC1, 0.5), vec3(0.333)), 0.02);
      vec3 rel = clamp(col / avg, 0.3, 2.5);
      float fine = smoothstep(1.0, 0.15, gPix / uMapTexel);
      col = t * mix(vec3(1.0), mix(vec3(1.0), rel, 0.35), fine) * (1.0 + h * 0.05);
    }
  }
  // gas giants and cloud-covered worlds: the photo replaces the procedural bands
  if ((uKind == 1 || uKind == 2) && uHasMap > 0.5) {
    col = sampleMap(uMap, uv).rgb;
    col *= 0.97 + 0.06 * fbm(n * 60.0, 10);
  }

  vec3 Ng = normalize(vWorldN);
  vec3 N = Ng;
  if (uKind == 0) N = bump(vWorldPos / max(uRadius, 1e-30), Ng, h, 0.004 * uRelief, hB, aRefB * 0.5 * 0.006 * uRelief);
  vec3 L = normalize(uSunPos - vWorldPos);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float ndl = dot(N, L);
  float ngl = dot(Ng, L);
  float shadow = occlusion(vWorldPos, L) * ringShadow(vWorldPos, L);
  float diff = max(ndl, 0.0) * smoothstep(-0.05, 0.08, ngl);

  if (uKind == 3) {
    if (uHasClouds > 0.5) {
      float cl = sampleMap(uClouds, uv).a;
      col = mix(col, vec3(1.0), cl * 0.85);
      spec *= 1.0 - cl;
    }
    if (uHasNight > 0.5) {
      vec3 lights = sampleMap(uNight, uv).rgb;
      emiss += lights * vec3(1.0, 0.8, 0.55) * smoothstep(0.08, -0.15, ngl) * 1.3;
    }
  }

  vec3 lit = col * (diff * shadow * 1.05 + 0.018);
  if (spec > 0.0) {
    vec3 R = reflect(-L, N);
    lit += vec3(1.0, 0.95, 0.85) * pow(max(dot(R, V), 0.0), 40.0) * spec * 0.5 * diff * shadow;
  }
  if (uAtmoStrength > 0.0) {
    float fres = pow(1.0 - max(dot(Ng, V), 0.0), 3.0);
    lit += uAtmo * fres * smoothstep(-0.25, 0.4, ngl) * uAtmoStrength * shadow;
    lit = mix(lit, lit + uAtmo * 0.08 * max(ngl, 0.0), uAtmoStrength * 0.5);
  }
  lit += emiss;
  gl_FragColor = vec4(clamp(lit, 0.0, 64.0), 1.0);
  #include <colorspace_fragment>
}`;

export function createPlanetMaterial(style = {}, radiusKm = 1000, seed = 0) {
  const c = (h, d) => new THREE.Color(h || d);
  const u = {
    uSunPos: { value: new THREE.Vector3() },
    uSunAng: { value: 0.005 },
    uKind: { value: KIND[style.kind || 'rocky'] },
    uFeature: { value: style.feature || 0 },
    uC1: { value: c(style.c1, '#888888') },
    uC2: { value: c(style.c2, '#555555') },
    uC3: { value: c(style.c3, '#aaaaaa') },
    uAtmo: { value: c(style.atmo, '#000000') },
    uLine: { value: c(style.lineColor, '#885533') },
    uScale: { value: style.scale || 1.5 },
    uCraters: { value: style.craters || 0 },
    uBoulders: { value: style.boulders || 0 },
    uRelief: { value: style.relief || 1 },
    uMaria: { value: style.maria || 0 },
    uCaps: { value: style.caps || 0 },
    uBandFreq: { value: style.bandFreq || 12 },
    uTurb: { value: style.turb !== undefined ? style.turb : 0.4 },
    uBandAmp: { value: style.bandAmp !== undefined ? style.bandAmp : 1.0 },
    uAtmoStrength: { value: style.atmoStrength || 0 },
    uSeed: { value: seed },
    uRadius: { value: 1 },
    uTime: { value: 0 },
    uMap: { value: null }, uNight: { value: null }, uSpec: { value: null }, uClouds: { value: null },
    uHasMap: { value: 0 }, uHasNight: { value: 0 }, uHasSpec: { value: 0 }, uHasClouds: { value: 0 },
    uMapTexel: { value: 0.003 }, // angular size of one texel (rad)
    uOcc: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
    uOccN: { value: 0 },
    uRingKind: { value: -1 }, uRingN: { value: new THREE.Vector3(0, 1, 0) }, uRingC: { value: new THREE.Vector3() },
    uRingR: { value: 1 }, uRingIn: { value: 1 }, uRingOut: { value: 1 }, uRingOp: { value: 0 },
  };
  const m = new THREE.ShaderMaterial({ uniforms: u, vertexShader: PLANET_VERTEX, fragmentShader: fragment });
  void radiusKm;
  return m;
}

// ---------------- Sun ----------------
export function createSunMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: PLANET_VERTEX,
    fragmentShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
${NOISE}
uniform float uTime;
varying vec3 vObjN;
varying vec3 vWorldPos;
varying vec3 vWorldN;
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vObjN);
  float t = uTime * 0.02;
  float g = 0.0, a = 0.5, f = 6.0;
  for (int i = 0; i < 6; i++) { g += a * snoise(n * f + vec3(t, -t, t * 0.5)); f *= 2.1; a *= 0.5; }
  float spots = smoothstep(0.55, 0.7, snoise(n * 2.5 + vec3(0.0, t * 0.1, 0.0))) * smoothstep(0.7, 0.2, abs(n.y));
  vec3 V = normalize(cameraPosition - vWorldPos);
  float mu = max(dot(normalize(vWorldN), V), 0.0);
  float limb = pow(mu, 0.45);
  vec3 col = mix(vec3(1.0, 0.55, 0.15), vec3(1.0, 0.92, 0.7), 0.55 + 0.45 * g);
  col *= limb * (1.0 - spots * 0.6);
  col *= 4.5; // HDR: the photosphere is far brighter than anything else and drives the bloom
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`,
  });
}
