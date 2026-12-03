// Planetary rings. Geometry is in planet radii; the mesh is scaled with the planet's display radius.
import * as THREE from 'three';

const KINDS = { saturn: 0, narrow: 1, faint: 2, neptune: 3 };

export function createRings(def, planetId) {
  const inner = def.inner * 0.98;
  const outer = def.kind === 'saturn' ? 2.36 : def.outer * 1.02;
  const geo = new THREE.RingGeometry(inner, outer, 256, 8);
  geo.rotateX(-Math.PI / 2); // lie in XZ plane (equator), pole = +Y
  const kind = planetId === 'neptune' ? 3 : KINDS[def.kind] ?? 2;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uSunPos: { value: new THREE.Vector3() },
      uColor: { value: new THREE.Color(def.color) },
      uOpacity: { value: def.opacity },
      uKind: { value: kind },
    },
    vertexShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vLocal; varying vec3 vWorld; varying vec3 vCenter; varying vec3 vN; varying float vR;
void main() {
  vLocal = position;
  vCenter = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vR = length(modelMatrix[0].xyz);
  vN = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uSunPos; uniform vec3 uColor; uniform float uOpacity; uniform int uKind;
varying vec3 vLocal; varying vec3 vWorld; varying vec3 vCenter; varying vec3 vN; varying float vR;
float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
float n1(float x) { float i = floor(x); float f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
float ringLine(float r, float c, float w, float fw) {
  float d = abs(r - c);
  return (1.0 - smoothstep(w, w + fw, d)) * clamp(w * 2.0 / fw + 0.25, 0.0, 1.0);
}
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vLocal.xz);
  float fw = max(fwidth(r), 1e-6);
  float dens = 0.0;
  vec3 col = uColor;
  if (uKind == 0) {
    float fine = 0.7 + 0.3 * n1(r * 300.0) * n1(r * 61.0 + 3.0);
    if (r < 1.236) dens = 0.03;                                   // D ring
    else if (r < 1.527) { dens = 0.18 + 0.1 * n1(r * 90.0); col *= 0.7; } // C ring
    else if (r < 1.951) { dens = 0.85 + 0.15 * n1(r * 120.0); col *= 1.05; } // B ring
    else if (r < 2.026) { dens = 0.06; }                          // Cassini division
    else if (r < 2.269) { dens = 0.55 + 0.15 * n1(r * 150.0); col *= 0.95; } // A ring
    dens *= fine;
    if (abs(r - 2.214) < 0.003) dens *= 0.1;                      // Encke gap
    dens = max(dens, ringLine(r, 2.326, 0.0012, fw) * 0.6);         // F ring
  } else if (uKind == 1) {
    float radii[9] = float[9](1.637, 1.652, 1.666, 1.75, 1.786, 1.834, 1.863, 1.9, 2.0);
    for (int k = 0; k < 9; k++) dens = max(dens, ringLine(r, radii[k], k == 8 ? 0.006 : 0.0015, fw));
  } else if (uKind == 3) {
    dens = max(ringLine(r, 1.69, 0.008, fw) * 0.4, ringLine(r, 2.148, 0.002, fw));
    dens = max(dens, smoothstep(2.15, 2.2, r) * smoothstep(2.31, 2.25, r) * 0.15);
    float ang = atan(vLocal.z, vLocal.x);
    dens = max(dens, ringLine(r, 2.54, 0.0025, fw) * (0.5 + 0.5 * smoothstep(0.7, 0.95, sin(ang * 3.0))));
  } else {
    dens = smoothstep(1.70, 1.73, r) * smoothstep(1.82, 1.79, r) * 0.8 + smoothstep(1.3, 1.6, r) * smoothstep(1.75, 1.7, r) * 0.2;
  }
  // planet shadow on rings
  vec3 center = vCenter;
  float R = vR;
  vec3 L = normalize(uSunPos - vWorld);
  vec3 oc = center - vWorld;
  float t = dot(oc, L);
  float d = length(oc - L * t);
  float shadow = (t > 0.0) ? smoothstep(R * 0.98, R * 1.02, d) : 1.0;
  vec3 N = normalize(vN);
  float lit = 0.35 + 0.65 * abs(dot(N, L));
  float a = clamp(dens * uOpacity, 0.0, 1.0);
  if (a < 0.003) discard;
  gl_FragColor = vec4(col * lit * mix(0.06, 1.0, shadow), a);
  #include <colorspace_fragment>
}`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 2;
  return mesh;
}
