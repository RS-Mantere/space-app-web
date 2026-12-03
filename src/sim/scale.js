// Display mapping. The simulation runs in true kilometres; what is drawn is a blend between
// true scale and a compressed "readable" scale, controlled by s ∈ [0, 1] (1 = compressed).
//   true scale:        1 AU = 10 units, radii real
//   compressed:        heliocentric distance r → 10·r^0.6 (AU), radii → 0.008·R_km^0.35,
//                      satellite distances measured in parent radii x → x (x ≤ 4) else 4 + (x−4)^0.4
// The same formulas exist in GLSL (GLSL_SCALE) for GPU-propagated particles and orbit lines.
import { AU_KM } from '../astro/core.js';

export const K_TRUE = 10 / AU_KM; // units per km at true scale
const HELIO_EXP = 0.4;

// Compressed radius. Bodies orbiting the Sun use 0.008·R^0.35; anything bound to a planet or moon
// is sized relative to that parent, (R/Rp)^0.6, so small moons do not dwarf their planet.
export function compRadius(rKm, parentRkm, parentComp) {
  if (!parentRkm) return 0.008 * Math.pow(rKm, 0.35);
  return parentComp * Math.pow(Math.min(rKm / parentRkm, 1), 0.6);
}

export function dispRadius(rKm, s, comp) {
  const t = rKm * K_TRUE;
  const c = comp !== undefined ? comp : 0.008 * Math.pow(rKm, 0.35);
  return Math.pow(t, 1 - s) * Math.pow(c, s);
}

export function helioDisp(v, s) {
  const r = Math.hypot(v[0], v[1], v[2]);
  if (r === 0) return [0, 0, 0];
  const rAU = r / AU_KM;
  const rd = 10 * Math.pow(rAU, 1 - HELIO_EXP * s);
  const k = rd / r;
  return [v[0] * k, v[1] * k, v[2] * k];
}

export function localFactor(x, s) {
  const f = x <= 4 ? x : 4 + Math.pow(x - 4, 0.4);
  return Math.pow(x, 1 - s) * Math.pow(f, s);
}

export function localDisp(v, parentRkm, parentRdisp, s) {
  const r = Math.hypot(v[0], v[1], v[2]);
  if (r === 0) return [0, 0, 0];
  const x = r / parentRkm;
  const k = (parentRdisp * localFactor(x, s)) / r;
  return [v[0] * k, v[1] * k, v[2] * k];
}

export const GLSL_SCALE = /* glsl */ `
uniform float uS;
vec3 mapHelio(vec3 vAU) {
  float r = length(vAU);
  if (r < 1e-12) return vec3(0.0);
  return vAU / r * 10.0 * pow(r, 1.0 - ${HELIO_EXP.toFixed(2)} * uS);
}
vec3 mapLocal(vec3 vKm, float parentRkm, float parentRdisp) {
  float r = length(vKm);
  if (r < 1e-12) return vec3(0.0);
  float x = r / parentRkm;
  float f = x <= 4.0 ? x : 4.0 + pow(x - 4.0, 0.4);
  float sc = pow(x, 1.0 - uS) * pow(f, uS);
  return vKm / r * parentRdisp * sc;
}
`;
