// Sun and planets.
// Orbits: JPL "Approximate Positions of the Planets" (Standish), table valid 1800–2050:
//   [a(AU), e, I(deg), L(deg), long.peri(deg), long.node(deg)] and rates per Julian century.
// Orientation: IAU WGCCRE pole RA/Dec (deg) and prime meridian W = W0 + Wd * days.
// style: parameters for the procedural surface shader (see render/planetMaterial.js).

export const SUN = {
  id: 'sun',
  name: 'Sun',
  type: 'star',
  radiusKm: 695700,
  gm: 1.32712440018e11,
  massKg: 1.989e30,
  orient: { ra: 286.13, dec: 63.87, W0: 84.176, Wd: 14.1844 },
  desc: 'G2V main-sequence star containing 99.86% of the Solar System’s mass. Surface temperature ≈5,772 K.',
};

export const PLANETS = [
  {
    id: 'mercury', name: 'Mercury', type: 'planet', radiusKm: 2440.5, gm: 22031.8, massKg: 3.301e23,
    el: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593],
    rate: [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
    orient: { ra: 281.0103, dec: 61.4155, W0: 329.5988, Wd: 6.1385108 },
    style: { kind: 'rocky', c1: '#8c8680', c2: '#5d5853', c3: '#a39d94', scale: 2.2, craters: 1.0, maria: 0.25 },
    orbitColor: '#9a8f86',
    desc: 'Smallest planet and closest to the Sun. A 3:2 spin–orbit resonance gives it a solar day of 176 Earth days.',
  },
  {
    id: 'venus', name: 'Venus', type: 'planet', radiusKm: 6051.8, gm: 324858.6, massKg: 4.867e24,
    el: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
    rate: [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
    orient: { ra: 272.76, dec: 67.16, W0: 160.2, Wd: -1.4813688 },
    style: { kind: 'clouds', c1: '#e8d3a2', c2: '#c9a86a', c3: '#f3e6c4', scale: 1.4, turb: 0.9, atmo: '#f4dca0', atmoStrength: 0.9 },
    orbitColor: '#d8b878',
    desc: 'Shrouded in sulphuric-acid clouds over a 92-bar CO₂ atmosphere; the hottest planetary surface (~465 °C). Rotates retrograde.',
  },
  {
    id: 'earth', name: 'Earth', type: 'planet', radiusKm: 6378.137, gm: 398600.4418, massKg: 5.972e24,
    // elements describe the Earth–Moon barycenter; Earth is offset from it using the Moon's position
    el: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0],
    rate: [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0],
    emb: true,
    orient: { ra: 0, dec: 90, W0: 190.147, Wd: 360.9856235 },
    style: { kind: 'earth', c1: '#1d4f8f', c2: '#3f7d3a', c3: '#c9b27a', scale: 1.6, atmo: '#6fb4ff', atmoStrength: 1.0, caps: 1 },
    textures: true,
    orbitColor: '#5aa0ff',
    desc: 'The only world known to harbour life. 71% of the surface is ocean. Home of every object in this simulation’s spacecraft list.',
  },
  {
    id: 'mars', name: 'Mars', type: 'planet', radiusKm: 3396.2, gm: 42828.37, massKg: 6.417e23,
    el: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
    rate: [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
    orient: { ra: 317.68143, dec: 52.8865, W0: 176.63, Wd: 350.89198226 },
    style: { kind: 'rocky', c1: '#c1673a', c2: '#7d3a1e', c3: '#e0a070', scale: 1.8, craters: 0.35, maria: 0.55, caps: 1, atmo: '#e7a37a', atmoStrength: 0.35 },
    orbitColor: '#e0704a',
    desc: 'Cold desert world with the largest volcano (Olympus Mons) and canyon (Valles Marineris) in the Solar System. Hosts active rovers.',
  },
  {
    id: 'jupiter', name: 'Jupiter', type: 'planet', radiusKm: 71492, flattening: 0.06487, gm: 126686534, massKg: 1.898e27,
    el: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
    rate: [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
    orient: { ra: 268.056595, dec: 64.495303, W0: 284.95, Wd: 870.536 },
    style: { kind: 'gas', c1: '#d9c1a0', c2: '#a0704a', c3: '#f2eadc', bandFreq: 16, turb: 0.55, feature: 1, atmo: '#e8d0b0', atmoStrength: 0.4 },
    rings: { inner: 1.72, outer: 1.81, color: '#8a7a68', opacity: 0.12, kind: 'faint' },
    orbitColor: '#d8a878',
    desc: 'Largest planet: 318 Earth masses of hydrogen and helium. The Great Red Spot is a storm larger than Earth.',
  },
  {
    id: 'saturn', name: 'Saturn', type: 'planet', radiusKm: 60268, flattening: 0.09796, gm: 37931187, massKg: 5.683e26,
    el: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
    rate: [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
    orient: { ra: 40.589, dec: 83.537, W0: 38.9, Wd: 810.7939024 },
    style: { kind: 'gas', c1: '#e3cf9e', c2: '#b8975e', c3: '#f1e4c0', bandFreq: 22, turb: 0.25, atmo: '#efdcae', atmoStrength: 0.35 },
    rings: { inner: 1.11, outer: 2.27, color: '#d8c49a', opacity: 0.95, kind: 'saturn' },
    orbitColor: '#e6cf8f',
    desc: 'Gas giant famous for its bright ring system of water ice, spanning 280,000 km but typically only ~10 m thick.',
  },
  {
    id: 'uranus', name: 'Uranus', type: 'planet', radiusKm: 25559, flattening: 0.02293, gm: 5793939, massKg: 8.681e25,
    el: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503],
    rate: [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
    orient: { ra: 257.311, dec: -15.175, W0: 203.81, Wd: -501.1600928 },
    style: { kind: 'gas', c1: '#a6dde4', c2: '#86c4d0', c3: '#c3eef0', bandFreq: 10, turb: 0.06, bandAmp: 0.25, atmo: '#bff4ff', atmoStrength: 0.6 },
    rings: { inner: 1.64, outer: 2.0, color: '#8a9aa0', opacity: 0.35, kind: 'narrow' },
    orbitColor: '#88d0dc',
    desc: 'Ice giant tipped 98° on its side, so its poles take turns facing the Sun during its 84-year orbit.',
  },
  {
    id: 'neptune', name: 'Neptune', type: 'planet', radiusKm: 24764, flattening: 0.01708, gm: 6836529, massKg: 1.024e26,
    el: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
    rate: [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664],
    orient: { ra: 299.36, dec: 43.46, W0: 249.978, Wd: 541.1397757 },
    style: { kind: 'gas', c1: '#3b63d9', c2: '#2a46a8', c3: '#7fa2ff', bandFreq: 12, turb: 0.25, bandAmp: 0.45, feature: 5, atmo: '#6f9cff', atmoStrength: 0.7 },
    rings: { inner: 2.12, outer: 2.56, color: '#6c7080', opacity: 0.15, kind: 'narrow' },
    orbitColor: '#5f86ff',
    desc: 'Outermost planet, with the fastest winds measured in the Solar System (up to 2,100 km/h). Discovered by mathematics in 1846.',
  },
];

// Pluto uses the same JPL table (it is a dwarf planet, listed with the dwarfs in the UI)
export const PLUTO = {
  id: 'pluto', name: 'Pluto', type: 'dwarf', radiusKm: 1188.3, gm: 869.6, massKg: 1.303e22,
  el: [39.48211675, 0.2488273, 17.14001206, 238.92903833, 224.06891629, 110.30393684],
  rate: [-0.00031596, 0.0000517, 0.00004818, 145.20780515, -0.04062942, -0.01183482],
  orient: { ra: 132.993, dec: -6.163, W0: 302.695, Wd: 56.3625225 },
  style: { kind: 'rocky', c1: '#c9a888', c2: '#7a5a44', c3: '#f2e6da', scale: 1.5, craters: 0.25, maria: 0.6, feature: 2 },
  orbitColor: '#b89878',
  desc: 'Largest known Kuiper-belt object, visited by New Horizons in 2015. Its bright nitrogen-ice “heart” is Sputnik Planitia.',
};
