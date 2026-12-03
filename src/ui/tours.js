// Guided tours: a sequence of narrated camera stops (target, date, zoom, viewing direction).
import { jdFromISO } from '../astro/core.js';
import { SPEEDS } from './panels.js';

const $ = (id) => document.getElementById(id);
const v3sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (a) => { const n = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };

// look: 'sun' puts the camera on the sunlit side, 'side' at a three-quarter phase; zoom × the default view
export const TOURS = [
  {
    id: 'planets', name: 'Grand tour of the planets', blurb: 'From the Sun to Pluto, one world at a time.',
    steps: [
      { target: 'sun', title: 'The Sun', text: 'A middle-aged G-type star holding 99.86% of the Solar System\'s mass. Everything else here is leftover material from its birth 4.6 billion years ago.', zoom: 1.4, scale: 1 },
      { target: 'mercury', title: 'Mercury', text: 'The smallest planet and the closest to the Sun. Its day (sunrise to sunrise) lasts two of its years.', look: 'side' },
      { target: 'venus', title: 'Venus', text: 'Almost Earth\'s twin in size, but its thick CO₂ atmosphere traps heat: 465 °C at the surface, hot enough to melt lead.', look: 'side' },
      { target: 'earth', title: 'Earth', text: 'The only world known to harbour life. Watch the night side: city lights trace coastlines and rivers.', look: 'side', speed: 600 },
      { target: 'moon', title: 'The Moon', text: 'Tidally locked: it always shows us the same face. Twelve people walked here between 1969 and 1972.', look: 'side' },
      { target: 'mars', title: 'Mars', text: 'A cold desert with the tallest volcano (Olympus Mons) and the longest canyon (Valles Marineris) in the Solar System. Six active robots work here.', look: 'side' },
      { target: 'jupiter', title: 'Jupiter', text: 'More than twice as massive as all the other planets combined. The Great Red Spot is a storm wider than Earth.', look: 'side', speed: 3600 },
      { target: 'io', title: 'Io', text: 'Squeezed by Jupiter\'s tides, Io is the most volcanic body known: over 400 active volcanoes.', look: 'sun' },
      { target: 'saturn', title: 'Saturn', text: 'Its rings are 280,000 km wide but mostly only ~10 metres thick, made of countless chunks of water ice.', look: 'side', zoom: 1.2 },
      { target: 'titan', title: 'Titan', text: 'Larger than Mercury, with a thick nitrogen atmosphere and lakes of liquid methane. Huygens landed here in 2005.', look: 'sun' },
      { target: 'uranus', title: 'Uranus', text: 'Knocked on its side: its axis is tilted 98°, so each pole gets 42 years of sunlight, then 42 years of night.', look: 'side' },
      { target: 'neptune', title: 'Neptune', text: 'The windiest planet, with supersonic storms. It was found by mathematics before anyone saw it (1846).', look: 'side' },
      { target: 'pluto', title: 'Pluto', text: 'A dwarf planet in the Kuiper belt. New Horizons revealed a heart-shaped nitrogen-ice glacier in 2015.', look: 'sun' },
    ],
  },
  {
    id: 'scale', name: 'How big is space?', blurb: 'Switch to true scale and feel the emptiness.',
    steps: [
      { target: 'earth', title: 'Readable scale', text: 'So far the view has been shrinking distances and enlarging small bodies so everything fits on screen. Let\'s turn that off.', scale: 1, zoom: 4, look: 'side' },
      { target: 'earth', title: 'True scale: Earth and Moon', text: 'At true scale the Moon is 30 Earth-diameters away. All the other planets would fit in the gap between them.', scale: 0, zoom: 90, look: 'side' },
      { target: 'sun', title: 'True scale: the inner Solar System', text: 'Earth is now a sub-pixel speck. Sunlight takes 8 minutes 20 seconds to cross this gap.', scale: 0, zoom: 260 },
      { target: 'voyager1', title: 'Voyager 1', text: 'The most distant human-made object, over 25 billion km away. Its radio signals take nearly a day to reach us.', scale: 0, zoom: 1 },
      { target: 'sun', title: 'Back to readable', text: 'True scale is honest but mostly empty. The readable scale keeps the order and the motions right while letting you see things.', scale: 1, zoom: 1 },
    ],
  },
  {
    id: 'robots', name: 'Robots on other worlds', blurb: 'Stand next to rovers and landers across the Solar System.',
    steps: [
      { target: 'perseverance', title: 'Perseverance, Mars', text: 'In Jezero crater, an ancient lake bed. It seals rock cores in tubes for a future return to Earth. Press G to stand at its mast.', fp: true, day: true },
      { target: 'curiosity', title: 'Curiosity, Mars', text: 'Climbing Mount Sharp since 2012, reading billions of years of Martian climate history in its layers.', day: true },
      { target: 'yutu2', title: 'Yutu-2, the Moon\'s far side', text: 'The first rover on the far side (2019). It talks to Earth through the Queqiao relay satellite beyond the Moon.', day: true },
      { target: 'huygens', title: 'Huygens, Titan', text: 'The most distant landing ever (2005): a plain of water-ice pebbles under an orange haze, 1.2 billion km from the Sun.' },
      { target: 'philae', title: 'Philae, comet 67P', text: 'The first landing on a comet (2014). It bounced twice and came to rest in a shadowed crevice.' },
    ],
  },
  {
    id: 'deepspace', name: 'Real trajectories in deep space', blurb: 'Famous probes flown on NASA/JPL Horizons data.',
    steps: [
      { target: 'voyager2', title: 'Voyager 2 at Neptune', text: '25 August 1989: the only spacecraft ever to visit Neptune passed 4,950 km above its north pole.', t: '1989-08-25T03:56:00Z', speed: 600, zoom: 1 },
      { target: 'cassini', title: 'Cassini\'s Grand Finale', text: 'Cassini dove 22 times between Saturn and its rings, then plunged into the planet on 15 September 2017.', t: '2017-09-10T00:00:00Z', speed: 3600 },
      { target: 'newhorizons', title: 'New Horizons at Pluto', text: '14 July 2015, 11:49 UTC: closest approach, 12,500 km from Pluto at 14 km/s.', t: '2015-07-14T11:30:00Z', speed: 60 },
      { target: 'juno', title: 'Juno at Jupiter', text: 'A polar orbit that skims 4,000 km above the cloud tops every few weeks, avoiding the worst of the radiation belts.', t: '2019-06-01T00:00:00Z', speed: 21600 },
      { target: 'rosetta', title: 'Rosetta at comet 67P', text: 'Rosetta flew alongside 67P for two years as it passed the Sun and woke up, jets of gas and dust streaming off.', t: '2015-08-13T00:00:00Z', speed: 3600 },
      { target: 'dart', title: 'DART hits Dimorphos', text: '26 September 2022, 23:14 UTC: a 570 kg spacecraft struck the 160 m moonlet at 6.1 km/s and changed its orbit.', t: '2022-09-26T22:50:00Z', speed: 60 },
    ],
  },
  {
    id: 'eclipses', name: 'Eclipses', blurb: 'Shadows of the Moon and the Earth.',
    steps: [
      { target: 'earth', title: 'Total solar eclipse, 12 Aug 2026', text: 'The Moon\'s shadow sweeps from Greenland across Iceland to Spain. The view is centred where the shadow touches down: a soft penumbra around the small, dark umbra.', t: '2026-08-12T17:46:00Z', look: 'shadow:moon', zoom: 1.6, speed: 60, scale: 0 },
      { target: 'moon', title: 'Total lunar eclipse, 7 Sep 2025', text: 'The full Moon slides through Earth\'s shadow. Seen from the Sun\'s direction, the near side goes dark.', t: '2025-09-07T18:11:00Z', look: 'sun', zoom: 2, speed: 60, scale: 0 },
      { target: 'jupiter', title: 'Shadow transits on Jupiter', text: 'Jupiter\'s big moons cast their shadows onto the cloud tops several times each week.', look: 'sun', speed: 3600, scale: 1 },
    ],
  },
];

export class Tours {
  constructor(app) {
    this.app = app;
    this.tour = null;
    $('tour-btn').onclick = () => this.toggleList();
    $('tours-close').onclick = () => this.toggleList(false);
    $('tc-next').onclick = () => this.go(this.i + 1);
    $('tc-prev').onclick = () => this.go(this.i - 1);
    $('tc-exit').onclick = () => this.stop();
    $('tour-list').innerHTML = TOURS.map((t) => `<div class="mission" data-id="${t.id}" role="button" tabindex="0">
      <div class="m-head"><b>${t.name}</b><span class="meta">${t.steps.length} stops</span></div><div class="m-blurb">${t.blurb}</div></div>`).join('');
    $('tour-list').querySelectorAll('.mission').forEach((el) => {
      const go = () => this.start(TOURS.find((t) => t.id === el.dataset.id));
      el.onclick = go;
      el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    });
  }

  toggleList(on = $('tours').classList.contains('hidden')) { $('tours').classList.toggle('hidden', !on); }

  start(t) {
    if (this.app.replay.active) this.app.replay.stop();
    this.tour = t;
    this.toggleList(false);
    $('tour-card').classList.remove('hidden');
    this.go(0);
  }

  stop() {
    this.tour = null;
    $('tour-card').classList.add('hidden');
    this.app.cam.setFirstPerson(false);
  }

  go(i) {
    const t = this.tour, app = this.app;
    if (!t) return;
    if (i >= t.steps.length) { this.stop(); return; }
    this.i = Math.max(0, i);
    const s = t.steps[this.i];
    const b = app.system.get(s.target);
    $('tc-name').textContent = t.name;
    $('tc-step').textContent = `${this.i + 1} / ${t.steps.length}`;
    $('tc-title').textContent = s.title;
    $('tc-text').textContent = s.text;
    $('tc-prev').disabled = this.i === 0;
    $('tc-next').textContent = this.i === t.steps.length - 1 ? 'Finish ✓' : 'Next ▶';
    if (!b) return;
    if (s.scale !== undefined && s.scale !== app.targetS) { app.setScale(s.scale, true); app.cam.dist = app.cam.tDist = app.viewDistances(app.focus, s.scale).view * 3; }
    if (s.t) app.setJD(jdFromISO(s.t));
    if (s.day && b.category === 'surface') this.toDaylight(b);
    const v = s.speed ?? 60;
    app.speed = v;
    const k = SPEEDS.indexOf(v);
    if (k >= 0) app.speedIndex = k;
    app.playing = true;
    // the zoom is relative to the default view (a scale change above is applied at once)
    app.system.update(app.jd, app.s);
    app.select(b, false, app.viewDistances(b, app.s).view * (s.zoom || 1));
    if (s.look) this.look(b, s.look);
    if (s.fp) setTimeout(() => { if (this.tour === t && app.focus === b) app.cam.setFirstPerson(true); }, 2100);
  }

  // next local daytime for a surface site (Sun well above the horizon)
  toDaylight(b) {
    const app = this.app, sm = app.sceneMgr;
    let jd = app.jd;
    if (sm.sunlightAt(b, jd) > 0.99) return;
    for (let k = 0; k < 400 && sm.sunlightAt(b, jd) < 0.99; k++) jd += 0.02;
    app.setJD(jd + 0.1);
  }

  // camera direction from the target toward the Sun (or at a three-quarter phase)
  look(b, how) {
    const app = this.app, sys = app.system;
    let H = sys.helioAt(b, app.jd);
    // 'from:<id>': look at the target from the direction of another body (e.g. down the Moon's shadow)
    if (typeof how === 'string' && how.startsWith('from:')) { H = v3sub(H, sys.helioAt(sys.get(how.slice(5)), app.jd)); how = 'sun'; }
    // 'shadow:<id>': centre the view on the spot where that body's shadow axis meets the target
    if (typeof how === 'string' && how.startsWith('shadow:')) {
      const M = v3sub(sys.helioAt(sys.get(how.slice(7)), app.jd), H); // occluder relative to the target
      const sHat = norm(sys.helioAt(sys.get(how.slice(7)), app.jd)); // away from the Sun
      const R = b.radiusKm, mb = M[0] * sHat[0] + M[1] * sHat[1] + M[2] * sHat[2];
      const c = M[0] * M[0] + M[1] * M[1] + M[2] * M[2] - R * R, disc = mb * mb - c;
      const t = disc > 0 ? -mb - Math.sqrt(disc) : -mb; // first hit (or closest approach)
      const P = [M[0] + sHat[0] * t, M[1] + sHat[1] * t, M[2] + sHat[2] * t];
      H = [-P[0], -P[1], -P[2]];
      how = 'sun';
    }
    const n = Math.hypot(H[0], H[1], H[2]) || 1;
    let x = -H[0] / n, y = -H[2] / n, z = H[1] / n; // three.js axes, toward the Sun
    if (how === 'side') { const c = Math.cos(1.0), s = Math.sin(1.0); [x, z] = [x * c - z * s, x * s + z * c]; }
    if (Array.isArray(how)) { app.cam.tTheta = how[0]; app.cam.tPhi = how[1]; return; }
    app.cam.tTheta = Math.atan2(x, z);
    app.cam.tPhi = Math.min(Math.PI - 0.05, Math.max(0.05, Math.acos(Math.max(-1, Math.min(1, y))) + (how === 'side' ? 0.25 : 0)));
  }
}
