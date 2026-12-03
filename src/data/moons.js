// Natural satellites. Columns:
// [name, parent, radiusKm, aKm, e, iDeg, periodDays, plane, style, extra]
// plane: 'eq'  -> inclination relative to the parent's equator (regular moons)
//        'ecl' -> inclination relative to the ecliptic (irregular moons)
// Node / argument of periapsis / phase are not known for most small moons at a given
// date; they are filled deterministically from the name unless given in `extra`.
// extra.L0 / extra.L0jd give a known mean longitude (deg) at an epoch.
// extra.coorbital: [hostName, offsetDeg] for Trojan moons (Telesto, Calypso, Helene, Polydeuces).

const GALILEAN_EPOCH = 2443000.5; // Meeus ch.44 epoch

export const MOON_STYLES = {
  moon: { kind: 'rocky', c1: '#9a9690', c2: '#6f6c68', c3: '#4a4845', scale: 1.6, craters: 1.0, maria: 0.65 },
  gray: { kind: 'rocky', c1: '#8a8580', c2: '#5e5a56', c3: '#a8a29c', scale: 2.4, craters: 0.9, maria: 0.2 },
  dark: { kind: 'rocky', c1: '#5a524a', c2: '#3a342e', c3: '#7a7066', scale: 2.4, craters: 0.9, maria: 0.3 },
  red: { kind: 'rocky', c1: '#8a6a52', c2: '#5c4434', c3: '#a88a70', scale: 2.2, craters: 0.8, maria: 0.3 },
  icy: { kind: 'rocky', c1: '#d8d6d2', c2: '#a8a6a2', c3: '#f2f2f0', scale: 2.0, craters: 0.8, maria: 0.25 },
  enceladus: { kind: 'rocky', c1: '#f4f6f8', c2: '#c8d4dc', c3: '#ffffff', scale: 2.0, craters: 0.4, maria: 0.2, feature: 4, lineColor: '#9ab8c8' },
  io: { kind: 'rocky', c1: '#e8d468', c2: '#c09a3a', c3: '#f4ecb0', scale: 2.0, craters: 0.0, maria: 0.5, feature: 3 },
  europa: { kind: 'rocky', c1: '#e6dccb', c2: '#c4a88a', c3: '#f4efe6', scale: 1.4, craters: 0.05, maria: 0.4, feature: 4, lineColor: '#9a6a4a' },
  ganymede: { kind: 'rocky', c1: '#a09486', c2: '#6c6054', c3: '#cfc6ba', scale: 1.6, craters: 0.7, maria: 0.6 },
  callisto: { kind: 'rocky', c1: '#5e5246', c2: '#3c332a', c3: '#b0a898', scale: 2.6, craters: 1.0, maria: 0.2 },
  titan: { kind: 'clouds', c1: '#d99a4a', c2: '#b8782e', c3: '#e8b86a', scale: 1.0, turb: 0.3, atmo: '#e8a858', atmoStrength: 1.0 },
  iapetus: { kind: 'rocky', c1: '#d8d0c4', c2: '#a89e90', c3: '#f0ebe4', scale: 2.0, craters: 0.9, maria: 0.2, feature: 7 },
  triton: { kind: 'rocky', c1: '#d8c4bc', c2: '#a8908a', c3: '#f0e2dc', scale: 1.8, craters: 0.2, maria: 0.5, caps: 1 },
  charon: { kind: 'rocky', c1: '#9a948e', c2: '#6c6660', c3: '#b8b2aa', scale: 1.8, craters: 0.7, maria: 0.3, feature: 8 },
  rhea: { kind: 'rocky', c1: '#c8c4be', c2: '#908c86', c3: '#e6e2dc', scale: 2.2, craters: 1.0, maria: 0.15 },
  miranda: { kind: 'rocky', c1: '#b8b4b0', c2: '#7a7672', c3: '#d6d2cc', scale: 1.4, craters: 0.5, maria: 0.7 },
  hyperion: { kind: 'rocky', c1: '#a89880', c2: '#6a5a48', c3: '#c8b8a0', scale: 3.0, craters: 1.0, maria: 0.2 },
};

const D = (s) => s; // marker for readability

export const MOONS = [
  // ---- Earth ----
  ['Moon', 'earth', 1737.4, 384400, 0.0549, 5.145, 27.321661, 'ecl', 'moon', { lunar: true,
    desc: 'Earth’s only natural satellite. Twelve astronauts walked on it between 1969 and 1972; rovers and landers are still on its surface.' }],

  // ---- Mars ----
  ['Phobos', 'mars', 11.27, 9376, 0.0151, 1.075, 0.31891023, 'eq', 'dark', { shape: [13.0, 11.4, 9.1], desc: 'Spirals inward ~1.8 m per century; will break up into a ring in ~50 Myr.' }],
  ['Deimos', 'mars', 6.2, 23463.2, 0.00033, 1.788, 1.263, 'eq', 'red', { shape: [7.8, 6.0, 5.1] }],

  // ---- Jupiter ----
  ['Metis', 'jupiter', 21.5, 128000, 0.0002, 0.06, 0.294779, 'eq', 'red'],
  ['Adrastea', 'jupiter', 8.2, 129000, 0.0015, 0.03, 0.29826, 'eq', 'red'],
  ['Amalthea', 'jupiter', 83.5, 181366, 0.0032, 0.374, 0.49817943, 'eq', 'red', { shape: [125, 73, 64] }],
  ['Thebe', 'jupiter', 49.3, 221889, 0.0175, 1.076, 0.6745, 'eq', 'red'],
  ['Io', 'jupiter', 1821.6, 421700, 0.0041, 0.05, 1.769137786, 'eq', 'io', { L0: 106.07719, L0jd: GALILEAN_EPOCH,
    desc: 'The most volcanically active body known, heated by tidal flexing from Jupiter.' }],
  ['Europa', 'jupiter', 1560.8, 671034, 0.009, 0.47, 3.551181, 'eq', 'europa', { L0: 175.73161, L0jd: GALILEAN_EPOCH,
    desc: 'An ice shell over a global salty ocean — a prime target in the search for life. Europa Clipper arrives in 2030.' }],
  ['Ganymede', 'jupiter', 2634.1, 1070412, 0.0013, 0.2, 7.15455296, 'eq', 'ganymede', { L0: 120.55883, L0jd: GALILEAN_EPOCH,
    desc: 'Largest moon in the Solar System — bigger than Mercury — and the only one with its own magnetic field. Target of ESA’s JUICE.' }],
  ['Callisto', 'jupiter', 2410.3, 1882709, 0.0074, 0.192, 16.6890184, 'eq', 'callisto', { L0: 84.44459, L0jd: GALILEAN_EPOCH,
    desc: 'The most heavily cratered surface in the Solar System, essentially unchanged for 4 billion years.' }],
  ['Themisto', 'jupiter', 4, 7507000, 0.242, 43.08, 130.02, 'ecl', 'gray'],
  ['Leda', 'jupiter', 10, 11165000, 0.164, 27.46, 240.82, 'ecl', 'gray'],
  ['Himalia', 'jupiter', 85, 11461000, 0.162, 27.5, 250.56, 'ecl', 'gray'],
  ['Lysithea', 'jupiter', 18, 11717000, 0.112, 28.3, 259.2, 'ecl', 'gray'],
  ['Elara', 'jupiter', 43, 11741000, 0.217, 26.6, 259.64, 'ecl', 'gray'],
  ['Dia', 'jupiter', 2, 12118000, 0.211, 28.2, 278.2, 'ecl', 'gray'],
  ['Carpo', 'jupiter', 1.5, 16989000, 0.43, 51.4, 456.1, 'ecl', 'gray'],
  ['Valetudo', 'jupiter', 0.5, 18980000, 0.222, 34.0, 532.0, 'ecl', 'gray'],
  ['Ananke', 'jupiter', 14, 21276000, 0.244, 148.9, 629.8, 'ecl', 'gray'],
  ['Carme', 'jupiter', 23, 23404000, 0.253, 164.9, 702.3, 'ecl', 'gray'],
  ['Pasiphae', 'jupiter', 30, 23624000, 0.409, 151.4, 743.6, 'ecl', 'gray'],
  ['Sinope', 'jupiter', 19, 23939000, 0.25, 158.1, 758.9, 'ecl', 'gray'],
  ['Callirrhoe', 'jupiter', 4.3, 24102000, 0.283, 147.1, 758.8, 'ecl', 'gray'],

  // ---- Saturn ----
  ['Pan', 'saturn', 14.1, 133584, 0.0, 0.0, 0.575, 'eq', 'icy'],
  ['Daphnis', 'saturn', 3.8, 136505, 0.0, 0.0, 0.594, 'eq', 'icy'],
  ['Atlas', 'saturn', 15.1, 137670, 0.0012, 0.003, 0.6019, 'eq', 'icy'],
  ['Prometheus', 'saturn', 43.1, 139380, 0.0022, 0.008, 0.613, 'eq', 'icy'],
  ['Pandora', 'saturn', 40.7, 141720, 0.0042, 0.05, 0.6285, 'eq', 'icy'],
  ['Epimetheus', 'saturn', 58.1, 151422, 0.0098, 0.335, 0.6942, 'eq', 'icy'],
  ['Janus', 'saturn', 89.5, 151472, 0.0068, 0.165, 0.6945, 'eq', 'icy'],
  ['Aegaeon', 'saturn', 0.33, 167500, 0.0002, 0.001, 0.808, 'eq', 'icy'],
  ['Mimas', 'saturn', 198.2, 185539, 0.0196, 1.574, 0.942422, 'eq', 'icy', { desc: 'Its giant Herschel crater makes it resemble the Death Star.' }],
  ['Methone', 'saturn', 1.6, 194440, 0.0001, 0.007, 1.0096, 'eq', 'icy'],
  ['Pallene', 'saturn', 2.2, 212280, 0.004, 0.181, 1.1537, 'eq', 'icy'],
  ['Enceladus', 'saturn', 252.1, 237948, 0.0047, 0.009, 1.370218, 'eq', 'enceladus', { desc: 'Geysers at its south pole vent a subsurface ocean into space, feeding Saturn’s E ring.' }],
  ['Tethys', 'saturn', 531.1, 294619, 0.0001, 1.12, 1.887802, 'eq', 'icy'],
  ['Telesto', 'saturn', 12.4, 294619, 0.0, 1.18, 1.887802, 'eq', 'icy', { coorbital: ['Tethys', 60] }],
  ['Calypso', 'saturn', 10.7, 294619, 0.0, 1.499, 1.887802, 'eq', 'icy', { coorbital: ['Tethys', -60] }],
  ['Dione', 'saturn', 561.4, 377396, 0.0022, 0.019, 2.736915, 'eq', 'icy'],
  ['Helene', 'saturn', 18, 377396, 0.0, 0.2, 2.736915, 'eq', 'icy', { coorbital: ['Dione', 60] }],
  ['Polydeuces', 'saturn', 1.3, 377396, 0.0, 0.2, 2.736915, 'eq', 'icy', { coorbital: ['Dione', -60] }],
  ['Rhea', 'saturn', 763.8, 527108, 0.0012583, 0.345, 4.518212, 'eq', 'rhea'],
  ['Titan', 'saturn', 2574.7, 1221870, 0.0288, 0.34854, 15.945, 'eq', 'titan', {
    desc: 'Only moon with a thick atmosphere (1.5 bar, nitrogen). Has lakes and seas of liquid methane. Huygens landed here in 2005.' }],
  ['Hyperion', 'saturn', 135, 1481010, 0.1230061, 0.615, 21.276, 'eq', 'hyperion', { shape: [180, 133, 103], tumble: true }],
  ['Iapetus', 'saturn', 734.5, 3560820, 0.0286, 15.47, 79.3215, 'eq', 'iapetus', { desc: 'Two-toned moon: one hemisphere is as dark as coal, the other as bright as snow.' }],
  ['Kiviuq', 'saturn', 8, 11294800, 0.3288, 49.1, 449.2, 'ecl', 'gray'],
  ['Ijiraq', 'saturn', 6, 11355316, 0.3161, 50.2, 451.8, 'ecl', 'gray'],
  ['Phoebe', 'saturn', 106.5, 12947780, 0.1562, 175.3, 550.31, 'ecl', 'dark', { desc: 'Retrograde captured moon, probably a Kuiper-belt object. Source of the enormous Phoebe ring.' }],
  ['Paaliaq', 'saturn', 11, 15103400, 0.3631, 47.2, 686.9, 'ecl', 'gray'],
  ['Skathi', 'saturn', 4, 15540000, 0.27, 152.6, 728.2, 'ecl', 'gray'],
  ['Albiorix', 'saturn', 16, 16182000, 0.477, 34.2, 783.5, 'ecl', 'gray'],
  ['Siarnaq', 'saturn', 20, 18182000, 0.28, 45.8, 895.5, 'ecl', 'gray'],
  ['Tarvos', 'saturn', 7.5, 18243800, 0.5305, 33.7, 926.4, 'ecl', 'gray'],
  ['Ymir', 'saturn', 9, 23128000, 0.3349, 173.1, 1315.0, 'ecl', 'gray'],

  // ---- Uranus ----
  ['Cordelia', 'uranus', 20, 49770, 0.00026, 0.085, 0.335034, 'eq', 'dark'],
  ['Ophelia', 'uranus', 21, 53790, 0.00992, 0.104, 0.3764, 'eq', 'dark'],
  ['Bianca', 'uranus', 26, 59170, 0.00092, 0.193, 0.434579, 'eq', 'dark'],
  ['Cressida', 'uranus', 40, 61780, 0.00036, 0.006, 0.46357, 'eq', 'dark'],
  ['Desdemona', 'uranus', 32, 62680, 0.00013, 0.113, 0.47365, 'eq', 'dark'],
  ['Juliet', 'uranus', 47, 64350, 0.00066, 0.065, 0.493065, 'eq', 'dark'],
  ['Portia', 'uranus', 68, 66090, 0.0, 0.059, 0.513196, 'eq', 'dark'],
  ['Rosalind', 'uranus', 36, 69940, 0.00011, 0.279, 0.55846, 'eq', 'dark'],
  ['Cupid', 'uranus', 9, 74800, 0.0013, 0.1, 0.618, 'eq', 'dark'],
  ['Belinda', 'uranus', 45, 75260, 0.00007, 0.031, 0.623527, 'eq', 'dark'],
  ['Perdita', 'uranus', 15, 76400, 0.0116, 0.0, 0.638, 'eq', 'dark'],
  ['Puck', 'uranus', 81, 86010, 0.00012, 0.319, 0.761833, 'eq', 'dark'],
  ['Mab', 'uranus', 12, 97700, 0.0025, 0.134, 0.923, 'eq', 'dark'],
  ['Miranda', 'uranus', 235.8, 129390, 0.0013, 4.232, 1.413479, 'eq', 'miranda', { desc: 'A patchwork world with Verona Rupes, the tallest known cliff (~20 km).' }],
  ['Ariel', 'uranus', 578.9, 191020, 0.0012, 0.26, 2.520379, 'eq', 'icy'],
  ['Umbriel', 'uranus', 584.7, 266000, 0.0039, 0.128, 4.144177, 'eq', 'dark'],
  ['Titania', 'uranus', 788.4, 435910, 0.0011, 0.34, 8.705872, 'eq', 'gray', { desc: 'Largest moon of Uranus.' }],
  ['Oberon', 'uranus', 761.4, 583520, 0.0014, 0.058, 13.463239, 'eq', 'red'],
  ['Francisco', 'uranus', 11, 4276000, 0.146, 147.5, 266.6, 'ecl', 'gray'],
  ['Caliban', 'uranus', 36, 7231000, 0.159, 140.9, 579.7, 'ecl', 'red'],
  ['Stephano', 'uranus', 16, 8004000, 0.229, 144.1, 677.4, 'ecl', 'gray'],
  ['Trinculo', 'uranus', 9, 8504000, 0.22, 167.1, 749.4, 'ecl', 'gray'],
  ['Sycorax', 'uranus', 82, 12179000, 0.522, 159.4, 1288.3, 'ecl', 'red'],
  ['Margaret', 'uranus', 10, 14345000, 0.661, 56.6, 1687.0, 'ecl', 'gray'],
  ['Prospero', 'uranus', 25, 16256000, 0.445, 152.0, 1977.3, 'ecl', 'gray'],
  ['Setebos', 'uranus', 24, 17418000, 0.591, 158.2, 2234.8, 'ecl', 'gray'],
  ['Ferdinand', 'uranus', 10, 20901000, 0.368, 169.8, 2823.4, 'ecl', 'gray'],

  // ---- Neptune ----
  ['Naiad', 'neptune', 33, 48227, 0.0003, 4.691, 0.294396, 'eq', 'dark'],
  ['Thalassa', 'neptune', 41, 50074, 0.0002, 0.135, 0.311485, 'eq', 'dark'],
  ['Despina', 'neptune', 75, 52526, 0.0002, 0.068, 0.334655, 'eq', 'dark'],
  ['Galatea', 'neptune', 88, 61953, 0.0001, 0.034, 0.428745, 'eq', 'dark'],
  ['Larissa', 'neptune', 97, 73548, 0.0014, 0.205, 0.554654, 'eq', 'dark'],
  ['Hippocamp', 'neptune', 17, 105283, 0.0, 0.0, 0.9504, 'eq', 'dark'],
  ['Proteus', 'neptune', 210, 117646, 0.0005, 0.075, 1.122315, 'eq', 'dark'],
  ['Triton', 'neptune', 1353.4, 354759, 0.000016, 156.885, 5.876854, 'eq', 'triton', {
    desc: 'Orbits retrograde — almost certainly a captured Kuiper-belt object. Voyager 2 saw nitrogen geysers in 1989.' }],
  ['Nereid', 'neptune', 170, 5513818, 0.7507, 7.09, 360.13, 'ecl', 'gray'],
  ['Halimede', 'neptune', 31, 16611000, 0.29, 134.1, 1879.7, 'ecl', 'gray'],
  ['Sao', 'neptune', 22, 22228000, 0.14, 48.5, 2914.0, 'ecl', 'gray'],
  ['Laomedeia', 'neptune', 21, 23567000, 0.42, 34.7, 3167.9, 'ecl', 'gray'],
  ['Psamathe', 'neptune', 20, 48096000, 0.45, 137.4, 9115.9, 'ecl', 'gray'],
  ['Neso', 'neptune', 30, 49285000, 0.57, 132.6, 9741.0, 'ecl', 'gray'],

  // ---- Pluto ----
  ['Charon', 'pluto', 606, 19591, 0.0002, 0.08, 6.3872, 'eq', 'charon', { desc: 'Half Pluto’s size; the pair are mutually tidally locked, always showing each other the same face.' }],
  ['Styx', 'pluto', 8, 42656, 0.0058, 0.8, 20.16155, 'eq', 'icy'],
  ['Nix', 'pluto', 25, 48694, 0.002, 0.133, 24.85463, 'eq', 'icy', { shape: [25, 17, 16] }],
  ['Kerberos', 'pluto', 10, 57783, 0.003, 0.389, 32.16756, 'eq', 'icy'],
  ['Hydra', 'pluto', 30, 64738, 0.0059, 0.242, 38.20177, 'eq', 'icy', { shape: [26, 18, 16] }],

  // ---- Dwarf planets / small bodies ----
  ['Dysnomia', 'eris', 350, 37273, 0.0062, 61.3, 15.786, 'ecl', 'dark'],
  ['Hiʻiaka', 'haumea', 160, 49880, 0.0513, 126.4, 49.12, 'ecl', 'icy'],
  ['Namaka', 'haumea', 85, 25657, 0.249, 113.0, 18.28, 'ecl', 'icy'],
  ['MK2', 'makemake', 87, 22250, 0.0, 63.0, 18.023, 'ecl', 'dark'],
  ['Vanth', 'orcus', 221, 8999.8, 0.0009, 90.1, 9.539, 'ecl', 'gray'],
  ['Weywot', 'quaoar', 100, 13289, 0.056, 15.0, 12.438, 'ecl', 'gray'],
  ['Xiangliu', 'gonggong', 50, 24021, 0.29, 83.0, 25.22, 'ecl', 'gray'],
  ['Dimorphos', 'didymos', 0.0755, 1.19, 0.03, 169.0, 0.4736, 'ecl', 'gray', { desc: 'Struck by NASA’s DART spacecraft in 2022, shortening its orbit by 33 minutes — humanity’s first planetary-defence test.' }],
  ['Dactyl', 'ida', 0.7, 108, 0.0, 8.0, 1.54, 'ecl', 'gray'],
];

void D;
