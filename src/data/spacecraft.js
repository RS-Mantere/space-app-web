// Spacecraft. Each mission is a sequence of phases, selected by date:
//   cruise:   heliocentric waypoints [date, ref, opts]. ref = body id (its position on that date)
//             or {r, lon, lat} (AU, ecliptic). Between waypoints the path is interpolated in
//             polar coordinates (an approximation of the real transfer arc). opts: {turns, bulge}.
//             tail: {speed AU/yr} keeps flying radially outward after the last waypoint.
//   orbit:    Keplerian orbit about a parent. aKm or periKm/apoKm (altitudes), e, i, plane.
//   tle:      Earth orbit from live CelesTrak elements (NORAD id), with fallback elements.
//   lagrange: halo orbit around Sun–Earth L1/L2 or Earth–Moon L2.
//   helio:    heliocentric Keplerian elements (with calib like small bodies).
// Real trajectories need full ephemerides (JPL SPICE); these reconstructions are approximate
// but pass through the actual flyby bodies on the actual dates.

export const SPACECRAFT = [
  // ================= Interstellar / outer Solar System =================
  { id: 'voyager1', name: 'Voyager 1', agency: 'NASA', kind: 'voyager', sizeKm: 0.0037, launch: '1977-09-05', status: 'Active — interstellar space',
    desc: 'Most distant human-made object. Crossed the heliopause into interstellar space in August 2012. Flew past Jupiter (1979) and Saturn/Titan (1980).',
    phases: [{ cruise: [['1977-09-05', 'earth'], ['1979-03-05', 'jupiter'], ['1980-11-12', 'saturn'], ['2025-01-01', { r: 165.2, lon: 256.0, lat: 34.9 }]], tail: { speed: 3.57 } }] },
  { id: 'voyager2', name: 'Voyager 2', agency: 'NASA', kind: 'voyager', sizeKm: 0.0037, launch: '1977-08-20', status: 'Active — interstellar space',
    desc: 'The only spacecraft to visit Uranus (1986) and Neptune (1989). Entered interstellar space in November 2018.',
    phases: [{ cruise: [['1977-08-20', 'earth'], ['1979-07-09', 'jupiter'], ['1981-08-25', 'saturn'], ['1986-01-24', 'uranus'], ['1989-08-25', 'neptune'], ['2025-01-01', { r: 138.4, lon: 290.1, lat: -36.6 }]], tail: { speed: 3.23 } }] },
  { id: 'pioneer10', name: 'Pioneer 10', agency: 'NASA', kind: 'pioneer', sizeKm: 0.0029, launch: '1972-03-03', status: 'Silent since 2003 — coasting',
    desc: 'First spacecraft to cross the asteroid belt and fly past Jupiter (1973). Heading toward Aldebaran.',
    phases: [{ cruise: [['1972-03-03', 'earth'], ['1973-12-04', 'jupiter'], ['2025-01-01', { r: 136.0, lon: 78.0, lat: 3.0 }]], tail: { speed: 2.54 } }] },
  { id: 'pioneer11', name: 'Pioneer 11', agency: 'NASA', kind: 'pioneer', sizeKm: 0.0029, launch: '1973-04-06', status: 'Silent since 1995 — coasting',
    desc: 'First spacecraft to fly past Saturn (1979). Heading toward the constellation Aquila.',
    phases: [{ cruise: [['1973-04-06', 'earth'], ['1974-12-03', 'jupiter'], ['1979-09-01', 'saturn'], ['2025-01-01', { r: 114.5, lon: 285.0, lat: 13.5 }]], tail: { speed: 2.37 } }] },
  { id: 'newhorizons', name: 'New Horizons', agency: 'NASA', kind: 'newhorizons', sizeKm: 0.0027, launch: '2006-01-19', status: 'Active — Kuiper belt',
    desc: 'Fastest launch ever. Flew past Pluto (2015) and Arrokoth (2019), the most distant world explored.',
    phases: [{ cruise: [['2006-01-19', 'earth'], ['2007-02-28', 'jupiter'], ['2015-07-14', 'pluto'], ['2019-01-01', 'arrokoth'], ['2025-01-01', { r: 60.9, lon: 290.0, lat: 2.2 }]], tail: { speed: 2.88 } }] },

  // ================= Inner heliosphere =================
  { id: 'parker', name: 'Parker Solar Probe', agency: 'NASA', kind: 'parker', sizeKm: 0.003, launch: '2018-08-12', status: 'Active — closest-ever solar passes',
    desc: 'Fastest object ever built (≈192 km/s at perihelion). Since Dec 2024 it dives to 6.1 million km from the Sun’s surface every 88 days.',
    phases: [{ helio: { q: 0.04598, e: 0.8813, i: 3.4, node: 76.7, peri: 175.0, T: '2024-12-24' } }] },
  { id: 'solarorbiter', name: 'Solar Orbiter', agency: 'ESA/NASA', kind: 'orbiter', sizeKm: 0.0025, launch: '2020-02-10', status: 'Active',
    desc: 'Images the Sun from inside Mercury’s orbit; Venus flybys are tilting its orbit to view the solar poles.',
    phases: [{ helio: { q: 0.293, e: 0.517, i: 17.0, node: 60.0, peri: 40.0, T: '2025-03-31' } }] },
  { id: 'stereoa', name: 'STEREO-A', agency: 'NASA', kind: 'orbiter', sizeKm: 0.002, launch: '2006-10-26', status: 'Active',
    desc: 'Solar observatory drifting ahead of Earth; it lapped Earth in August 2023.',
    phases: [{ helio: { a: 0.9595, e: 0.0047, i: 0.13, node: 0, peri: 0, calib: { date: '2023-08-12', to: 'earth' } } }] },
  { id: 'roadster', name: 'Tesla Roadster (Starman)', agency: 'SpaceX', kind: 'roadster', sizeKm: 0.004, launch: '2018-02-09T23:00:00Z', status: 'Derelict — heliocentric orbit',
    desc: 'Launched on the first Falcon Heavy as a test payload; now orbits between Earth and Mars.',
    phases: [{ helio: { a: 1.325, e: 0.2557, i: 1.077, node: 316.9, peri: 177.8, calib: { date: '2018-02-08', to: 'earth' } } }] },
  { id: 'kepler', name: 'Kepler', agency: 'NASA', kind: 'telescope', sizeKm: 0.0047, launch: '2009-03-07', status: 'Retired 2018 — Earth-trailing orbit',
    desc: 'Planet-hunting telescope that discovered over 2,600 exoplanets.',
    phases: [{ helio: { a: 1.0132, e: 0.036, i: 0.45, node: 0, peri: 0, calib: { date: '2009-03-20', to: 'earth' } } }] },
  { id: 'spitzer', name: 'Spitzer', agency: 'NASA', kind: 'telescope', sizeKm: 0.004, launch: '2003-08-25', status: 'Retired 2020 — Earth-trailing orbit',
    desc: 'Infrared space telescope; part of NASA’s Great Observatories.',
    phases: [{ helio: { a: 1.0075, e: 0.012, i: 1.1, node: 0, peri: 0, calib: { date: '2003-09-05', to: 'earth' } } }] },
  { id: 'ulysses', name: 'Ulysses', agency: 'ESA/NASA', kind: 'probe', sizeKm: 0.0032, launch: '1990-10-06', status: 'Retired 2009 — solar polar orbit',
    desc: 'Used a Jupiter flyby to leave the ecliptic and fly over the Sun’s poles.',
    phases: [
      { until: '1992-02-08', cruise: [['1990-10-06', 'earth'], ['1992-02-08', 'jupiter']] },
      { helio: { a: 3.37, e: 0.603, i: 79.1, node: 337.2, peri: 22.8, T: '2008-01-14' } }] },

  // ================= Mercury / Venus =================
  { id: 'bepicolombo', name: 'BepiColombo', agency: 'ESA/JAXA', kind: 'orbiter', sizeKm: 0.006, launch: '2018-10-20', status: 'Mercury orbit insertion (late 2026)',
    desc: 'Two orbiters (MPO and Mio) travelling together; six Mercury flybys before orbit insertion.',
    phases: [
      { until: '2026-11-21', cruise: [['2018-10-20', 'earth'], ['2020-04-10', 'earth', { turns: 1 }], ['2020-10-15', 'venus'], ['2021-08-10', 'venus'], ['2021-10-01', 'mercury'], ['2022-06-23', 'mercury', { turns: 2 }], ['2023-06-19', 'mercury', { turns: 3 }], ['2024-09-04', 'mercury', { turns: 4 }], ['2025-01-08', 'mercury', { turns: 1 }], ['2026-11-21', 'mercury', { turns: 6 }]] },
      { orbit: { parent: 'mercury', periKm: 480, apoKm: 1500, i: 90, plane: 'eq' } }] },
  { id: 'messenger', name: 'MESSENGER', agency: 'NASA', kind: 'orbiter', sizeKm: 0.0028, launch: '2004-08-03', end: '2015-04-30', status: 'Impacted Mercury 2015',
    desc: 'First spacecraft to orbit Mercury (2011–2015).',
    phases: [
      { until: '2011-03-18', cruise: [['2004-08-03', 'earth'], ['2005-08-02', 'earth', { turns: 1 }], ['2006-10-24', 'venus'], ['2007-06-05', 'venus'], ['2008-01-14', 'mercury'], ['2009-09-29', 'mercury', { turns: 3 }], ['2011-03-18', 'mercury', { turns: 3 }]] },
      { orbit: { parent: 'mercury', periKm: 200, apoKm: 15200, i: 82.5, plane: 'eq' } }] },

  // ================= Jupiter system =================
  { id: 'juno', name: 'Juno', agency: 'NASA', kind: 'juno', sizeKm: 0.02, launch: '2011-08-05', status: 'Jupiter orbit (extended mission)',
    desc: 'Solar-powered polar orbiter studying Jupiter’s interior and auroras since 2016; also flew past Ganymede, Europa and Io.',
    phases: [
      { until: '2016-07-04', cruise: [['2011-08-05', 'earth'], ['2013-10-09', 'earth', { turns: 1, bulge: 1.2 }], ['2016-07-04', 'jupiter']] },
      { orbit: { parent: 'jupiter', periKm: 4200, apoKm: 2.5e6, i: 90, plane: 'eq' } }] },
  { id: 'juice', name: 'JUICE', agency: 'ESA', kind: 'juice', sizeKm: 0.027, launch: '2023-04-14', status: 'Cruise to Jupiter (arrives 2031)',
    desc: 'JUpiter ICy moons Explorer. Will become the first spacecraft to orbit a moon other than our own (Ganymede, 2034).',
    phases: [
      { until: '2031-07-20', cruise: [['2023-04-14', 'earth'], ['2024-08-20', 'earth', { turns: 1, bulge: 0.15 }], ['2025-08-31', 'venus'], ['2026-09-29', 'earth', { turns: 1 }], ['2029-01-18', 'earth', { turns: 1, bulge: 0.8 }], ['2031-07-20', 'jupiter']] },
      { orbit: { parent: 'jupiter', periKm: 10e5, apoKm: 6e6, i: 5, plane: 'eq' } }] },
  { id: 'europaclipper', name: 'Europa Clipper', agency: 'NASA', kind: 'clipper', sizeKm: 0.03, launch: '2024-10-14', status: 'Cruise to Jupiter (arrives 2030)',
    desc: 'Largest planetary spacecraft NASA has built; will make ~50 close flybys of Europa.',
    phases: [
      { until: '2030-04-11', cruise: [['2024-10-14', 'earth'], ['2025-03-01', 'mars'], ['2026-12-03', 'earth', { turns: 1, bulge: 0.4 }], ['2030-04-11', 'jupiter']] },
      { orbit: { parent: 'jupiter', periKm: 5e5, apoKm: 1.2e7, i: 3, plane: 'eq' } }] },
  { id: 'galileo', name: 'Galileo', agency: 'NASA', kind: 'orbiter', sizeKm: 0.009, launch: '1989-10-18', end: '2003-09-21', status: 'Deorbited into Jupiter 2003',
    desc: 'First Jupiter orbiter (1995–2003); discovered evidence of Europa’s ocean.',
    phases: [
      { until: '1995-12-07', cruise: [['1989-10-18', 'earth'], ['1990-02-10', 'venus'], ['1990-12-08', 'earth'], ['1992-12-08', 'earth', { turns: 1, bulge: 1.0 }], ['1995-12-07', 'jupiter']] },
      { orbit: { parent: 'jupiter', periKm: 5.5e5, apoKm: 1.1e7, i: 2, plane: 'eq' } }] },
  { id: 'lucy', name: 'Lucy', agency: 'NASA', kind: 'lucy', sizeKm: 0.014, launch: '2021-10-16', status: 'Cruise to Jupiter Trojans',
    desc: 'First mission to the Jupiter Trojan asteroids — “fossils of planet formation”. Next: Eurybates in Aug 2027.',
    phases: [{ cruise: [['2021-10-16', 'earth'], ['2022-10-16', 'earth', { turns: 1, bulge: 0.1 }], ['2023-11-01', { r: 2.2, lon: 25, lat: 0 }], ['2024-12-12', 'earth', { bulge: 0.4 }], ['2025-04-20', { r: 2.5, lon: 210, lat: 1 }], ['2027-08-12', 'L4:jupiter'], ['2028-11-11', 'L4:jupiter'], ['2030-12-26', 'earth'], ['2033-03-02', 'L5:jupiter']] }] },
  { id: 'psyche_sc', name: 'Psyche', agency: 'NASA', kind: 'orbiter', sizeKm: 0.025, launch: '2023-10-13', status: 'Cruise (Mars flyby 2026, arrival 2029)',
    desc: 'Uses solar-electric Hall thrusters to reach the metal-rich asteroid 16 Psyche.',
    phases: [
      { until: '2029-08-01', cruise: [['2023-10-13', 'earth'], ['2026-05-23', 'mars', { turns: 1 }], ['2029-08-01', 'psyche']] },
      { orbit: { parent: 'psyche', aKm: 700, e: 0.0, i: 90, plane: 'ecl' } }] },

  // ================= Saturn =================
  { id: 'cassini', name: 'Cassini', agency: 'NASA/ESA/ASI', kind: 'cassini', sizeKm: 0.0068, launch: '1997-10-15', end: '2017-09-15', status: 'Grand Finale — plunged into Saturn 2017',
    desc: 'Orbited Saturn for 13 years, delivering the Huygens probe to Titan.',
    phases: [
      { until: '2004-07-01', cruise: [['1997-10-15', 'earth'], ['1998-04-26', 'venus'], ['1999-06-24', 'venus', { turns: 1 }], ['1999-08-18', 'earth'], ['2000-12-30', 'jupiter'], ['2004-07-01', 'saturn']] },
      { orbit: { parent: 'saturn', periKm: 60000, apoKm: 1.2e6, i: 30, plane: 'eq' } }] },

  // ================= Small bodies =================
  { id: 'hera', name: 'Hera', agency: 'ESA', kind: 'orbiter', sizeKm: 0.011, launch: '2024-10-07', status: 'Arriving at Didymos (late 2026)',
    desc: 'Planetary-defence follow-up to DART: surveys the crater DART left on Dimorphos.',
    phases: [
      { until: '2026-12-15', cruise: [['2024-10-07', 'earth'], ['2025-03-12', 'mars'], ['2026-12-15', 'didymos', { turns: 1 }]] },
      { orbit: { parent: 'didymos', aKm: 20, e: 0.0, i: 80, plane: 'ecl' } }] },
  { id: 'dart', name: 'DART', agency: 'NASA', kind: 'orbiter', sizeKm: 0.019, launch: '2021-11-24', end: '2022-09-26T23:14:24Z', status: 'Impacted Dimorphos, 26 Sep 2022',
    desc: 'Double Asteroid Redirection Test: rammed the moonlet Dimorphos at 6.1 km/s, shortening its 11 h 55 min orbit around Didymos by 33 minutes.',
    phases: [{ cruise: [['2021-11-24', 'earth'], ['2022-09-26T23:14:24Z', 'didymos', { turns: 0 }]] }] },
  { id: 'osirisapex', name: 'OSIRIS-APEX', agency: 'NASA', kind: 'orbiter', sizeKm: 0.006, launch: '2016-09-08', status: 'Cruise to Apophis (2029)',
    desc: 'Formerly OSIRIS-REx, which returned samples of Bennu in 2023. Now headed to meet Apophis after its 2029 Earth flyby.',
    phases: [
      { until: '2018-12-03', cruise: [['2016-09-08', 'earth'], ['2017-09-22', 'earth', { turns: 1, bulge: 0.2 }], ['2018-12-03', 'bennu']] },
      { until: '2021-05-10', orbit: { parent: 'bennu', aKm: 1.2, e: 0, i: 90, plane: 'ecl' } },
      { cruise: [['2021-05-10', 'bennu'], ['2023-09-24', 'earth', { turns: 2 }], ['2025-09-23', 'earth', { turns: 2, bulge: -0.2 }], ['2029-04-20', 'apophis', { turns: 3 }]] }] },
  { id: 'hayabusa2', name: 'Hayabusa2', agency: 'JAXA', kind: 'orbiter', sizeKm: 0.006, launch: '2014-12-03', status: 'Extended mission to 1998 KY26 (2031)',
    desc: 'Returned samples from Ryugu in 2020, now on an extended mission to a tiny fast-spinning asteroid.',
    phases: [
      { until: '2018-06-27', cruise: [['2014-12-03', 'earth'], ['2015-12-03', 'earth', { turns: 1 }], ['2018-06-27', 'ryugu', { turns: 2 }]] },
      { until: '2019-11-13', orbit: { parent: 'ryugu', aKm: 20, e: 0, i: 0, plane: 'ecl' } },
      { cruise: [['2019-11-13', 'ryugu'], ['2020-12-05', 'earth', { turns: 1 }], ['2027-12-01', 'earth', { turns: 6, bulge: 0.15 }], ['2031-07-01', { r: 1.2, lon: 120, lat: 1 }, { turns: 2 }]] }] },
  { id: 'tianwen2', name: 'Tianwen-2', agency: 'CNSA', kind: 'orbiter', sizeKm: 0.006, launch: '2025-05-28', status: 'At asteroid Kamoʻoalewa',
    desc: 'China’s first asteroid sample-return mission; will continue to comet 311P/PANSTARRS.',
    phases: [
      { until: '2026-07-10', cruise: [['2025-05-28', 'earth'], ['2026-07-10', 'kamooalewa']] },
      { orbit: { parent: 'kamooalewa', aKm: 2, e: 0, i: 60, plane: 'ecl' } }] },
  { id: 'dawn', name: 'Dawn', agency: 'NASA', kind: 'orbiter', sizeKm: 0.0197, launch: '2007-09-27', status: 'Derelict in Ceres orbit since 2018',
    desc: 'Only spacecraft to orbit two extraterrestrial bodies: Vesta (2011–12) and Ceres (2015–18).',
    phases: [
      { until: '2011-07-16', cruise: [['2007-09-27', 'earth'], ['2009-02-17', 'mars'], ['2011-07-16', 'vesta', { turns: 1 }]] },
      { until: '2012-09-05', orbit: { parent: 'vesta', aKm: 950, e: 0, i: 90, plane: 'ecl' } },
      { until: '2015-03-06', cruise: [['2012-09-05', 'vesta'], ['2015-03-06', 'ceres']] },
      { orbit: { parent: 'ceres', periKm: 35, apoKm: 4000, i: 90, plane: 'eq' } }] },
  { id: 'rosetta', name: 'Rosetta', agency: 'ESA', kind: 'rosetta', sizeKm: 0.032, launch: '2004-03-02', status: 'Landed on 67P (2016)',
    desc: 'First spacecraft to orbit a comet and to deploy a lander (Philae). Ended its mission by touching down on 67P.',
    phases: [
      { until: '2014-08-06', cruise: [['2004-03-02', 'earth'], ['2005-03-04', 'earth', { turns: 1 }], ['2007-02-25', 'mars'], ['2007-11-13', 'earth'], ['2009-11-13', 'earth', { turns: 1, bulge: 0.6 }], ['2014-08-06', '67p', { turns: 1 }]] },
      { until: '2016-09-30', orbit: { parent: '67p', aKm: 30, e: 0, i: 80, plane: 'ecl' } },
      { surface: { parent: '67p', lat: 6, lon: 30 } }] },
  { id: 'nearshoemaker', name: 'NEAR Shoemaker', agency: 'NASA', kind: 'orbiter', sizeKm: 0.003, launch: '1996-02-17', status: 'Landed on Eros (2001)',
    desc: 'First spacecraft to orbit and land on an asteroid.',
    phases: [
      { until: '2000-02-14', cruise: [['1996-02-17', 'earth'], ['1998-01-23', 'earth', { turns: 1, bulge: 0.8 }], ['2000-02-14', 'eros', { turns: 1 }]] },
      { until: '2001-02-12', orbit: { parent: 'eros', aKm: 50, e: 0, i: 90, plane: 'ecl' } },
      { surface: { parent: 'eros', lat: -35, lon: 280 } }] },

  // ================= Mars =================
  { id: 'odyssey', name: '2001 Mars Odyssey', agency: 'NASA', kind: 'orbiter', sizeKm: 0.0057, launch: '2001-04-07', status: 'Active — longest-serving Mars spacecraft',
    phases: [{ until: '2001-10-24', cruise: [['2001-04-07', 'earth'], ['2001-10-24', 'mars']] }, { orbit: { parent: 'mars', periKm: 390, apoKm: 450, i: 93.2, plane: 'eq' } }] },
  { id: 'marsexpress', name: 'Mars Express', agency: 'ESA', kind: 'orbiter', sizeKm: 0.012, launch: '2003-06-02', status: 'Active',
    phases: [{ until: '2003-12-25', cruise: [['2003-06-02', 'earth'], ['2003-12-25', 'mars']] }, { orbit: { parent: 'mars', periKm: 330, apoKm: 10530, i: 86.9, plane: 'eq' } }] },
  { id: 'mro', name: 'Mars Reconnaissance Orbiter', agency: 'NASA', kind: 'orbiter', sizeKm: 0.0137, launch: '2005-08-12', status: 'Active',
    desc: 'Carries HiRISE, the most powerful camera ever sent to another planet; main relay for the rovers.',
    phases: [{ until: '2006-03-10', cruise: [['2005-08-12', 'earth'], ['2006-03-10', 'mars']] }, { orbit: { parent: 'mars', periKm: 255, apoKm: 320, i: 92.6, plane: 'eq' } }] },
  { id: 'maven', name: 'MAVEN', agency: 'NASA', kind: 'orbiter', sizeKm: 0.0114, launch: '2013-11-18', status: 'Active',
    desc: 'Studies how Mars lost its atmosphere to space.',
    phases: [{ until: '2014-09-22', cruise: [['2013-11-18', 'earth'], ['2014-09-22', 'mars']] }, { orbit: { parent: 'mars', periKm: 150, apoKm: 6200, i: 75, plane: 'eq' } }] },
  { id: 'tgo', name: 'ExoMars Trace Gas Orbiter', agency: 'ESA/Roscosmos', kind: 'orbiter', sizeKm: 0.0175, launch: '2016-03-14', status: 'Active',
    phases: [{ until: '2016-10-19', cruise: [['2016-03-14', 'earth'], ['2016-10-19', 'mars']] }, { orbit: { parent: 'mars', periKm: 400, apoKm: 400, i: 74, plane: 'eq' } }] },
  { id: 'hope', name: 'Hope (Emirates Mars Mission)', agency: 'UAESA', kind: 'orbiter', sizeKm: 0.008, launch: '2020-07-19', status: 'Active',
    phases: [{ until: '2021-02-09', cruise: [['2020-07-19', 'earth'], ['2021-02-09', 'mars']] }, { orbit: { parent: 'mars', periKm: 20000, apoKm: 43000, i: 25, plane: 'eq' } }] },
  { id: 'tianwen1', name: 'Tianwen-1 orbiter', agency: 'CNSA', kind: 'orbiter', sizeKm: 0.008, launch: '2020-07-23', status: 'Active',
    phases: [{ until: '2021-02-10', cruise: [['2020-07-23', 'earth'], ['2021-02-10', 'mars']] }, { orbit: { parent: 'mars', periKm: 265, apoKm: 10700, i: 87, plane: 'eq' } }] },
  { id: 'escapade', name: 'ESCAPADE (Blue & Gold)', agency: 'NASA', kind: 'orbiter', sizeKm: 0.003, launch: '2025-11-13', status: 'Cruise to Mars (arrival 2027)',
    desc: 'Twin small-sat mission studying Mars’ magnetosphere; launched on the first New Glenn mission to Mars.',
    phases: [{ until: '2027-09-01', cruise: [['2025-11-13', 'earth'], ['2026-11-07', 'earth', { turns: 1, bulge: 0.02 }], ['2027-09-01', 'mars']] },
      { orbit: { parent: 'mars', periKm: 200, apoKm: 7000, i: 70, plane: 'eq' } }] },

  // ================= Moon =================
  { id: 'lro', name: 'Lunar Reconnaissance Orbiter', agency: 'NASA', kind: 'orbiter', sizeKm: 0.005, launch: '2009-06-18', status: 'Active',
    desc: 'Has mapped the entire Moon at high resolution, and photographed the Apollo landing sites.',
    phases: [{ orbit: { parent: 'moon', periKm: 30, apoKm: 180, i: 90, plane: 'eq' } }] },
  { id: 'chandrayaan2', name: 'Chandrayaan-2 orbiter', agency: 'ISRO', kind: 'orbiter', sizeKm: 0.004, launch: '2019-07-22', status: 'Active',
    phases: [{ orbit: { parent: 'moon', periKm: 100, apoKm: 100, i: 90, plane: 'eq' } }] },
  { id: 'danuri', name: 'Danuri (KPLO)', agency: 'KARI', kind: 'orbiter', sizeKm: 0.003, launch: '2022-08-04', status: 'Active',
    phases: [{ orbit: { parent: 'moon', periKm: 100, apoKm: 100, i: 90, plane: 'eq' } }] },
  { id: 'capstone', name: 'CAPSTONE', agency: 'NASA', kind: 'cubesat', sizeKm: 0.001, launch: '2022-06-28', status: 'Near-rectilinear halo orbit',
    desc: 'Pathfinder for the NRHO orbit planned for the Gateway station.',
    phases: [{ orbit: { parent: 'moon', periKm: 3200, apoKm: 70000, i: 90, plane: 'ecl' } }] },
  { id: 'queqiao2', name: 'Queqiao-2', agency: 'CNSA', kind: 'relay', sizeKm: 0.004, launch: '2024-03-20', status: 'Active — far-side relay',
    phases: [{ orbit: { parent: 'moon', periKm: 200, apoKm: 16000, i: 62, plane: 'eq' } }] },
  { id: 'queqiao', name: 'Queqiao', agency: 'CNSA', kind: 'relay', sizeKm: 0.004, launch: '2018-05-21', status: 'Earth–Moon L2 halo orbit',
    desc: 'Relay satellite for Chang’e 4 on the lunar far side.',
    phases: [{ lagrange: 'EML2', ampKm: [13000, 13000], periodDays: 14 }] },

  // ================= Sun–Earth Lagrange points =================
  { id: 'jwst', name: 'James Webb Space Telescope', agency: 'NASA/ESA/CSA', kind: 'jwst', sizeKm: 0.021, launch: '2021-12-25', status: 'Active — Sun–Earth L2',
    desc: 'Largest space telescope ever launched: a 6.5 m gold-coated mirror behind a tennis-court-sized sunshield.',
    phases: [{ lagrange: 'L2', ampKm: [800000, 250000], periodDays: 180, phase: 0.2 }] },
  { id: 'euclid', name: 'Euclid', agency: 'ESA', kind: 'telescope', sizeKm: 0.005, launch: '2023-07-01', status: 'Active — Sun–Earth L2',
    phases: [{ lagrange: 'L2', ampKm: [600000, 400000], periodDays: 180, phase: 0.55 }] },
  { id: 'gaia', name: 'Gaia', agency: 'ESA', kind: 'gaia', sizeKm: 0.01, launch: '2013-12-19', status: 'Retired March 2025',
    desc: 'Mapped positions and motions of ~2 billion stars. Moved to a heliocentric graveyard orbit when retired.',
    phases: [{ until: '2025-03-27', lagrange: 'L2', ampKm: [340000, 90000], periodDays: 180, phase: 0.8 },
      { helio: { a: 1.012, e: 0.02, i: 0.5, node: 0, peri: 0, calib: { date: '2025-04-15', to: 'earth', offset: -1 } } }] },
  { id: 'srg', name: 'Spektr-RG', agency: 'Roscosmos/DLR', kind: 'telescope', sizeKm: 0.006, launch: '2019-07-13', status: 'Sun–Earth L2',
    phases: [{ lagrange: 'L2', ampKm: [750000, 400000], periodDays: 180, phase: 0.35 }] },
  { id: 'soho', name: 'SOHO', agency: 'ESA/NASA', kind: 'orbiter', sizeKm: 0.0095, launch: '1995-12-02', status: 'Active — Sun–Earth L1',
    desc: 'Watching the Sun for 30 years; also the greatest comet discoverer in history (5,000+).',
    phases: [{ lagrange: 'L1', ampKm: [650000, 200000], periodDays: 178, phase: 0.1 }] },
  { id: 'ace', name: 'ACE', agency: 'NASA', kind: 'orbiter', sizeKm: 0.002, launch: '1997-08-25', status: 'Active — Sun–Earth L1',
    phases: [{ lagrange: 'L1', ampKm: [300000, 160000], periodDays: 178, phase: 0.45 }] },
  { id: 'wind', name: 'Wind', agency: 'NASA', kind: 'orbiter', sizeKm: 0.0024, launch: '1994-11-01', status: 'Active — Sun–Earth L1',
    phases: [{ lagrange: 'L1', ampKm: [500000, 100000], periodDays: 178, phase: 0.7 }] },
  { id: 'dscovr', name: 'DSCOVR', agency: 'NOAA/NASA', kind: 'orbiter', sizeKm: 0.002, launch: '2015-02-11', status: 'Sun–Earth L1',
    desc: 'Its EPIC camera photographs the full sunlit Earth from 1.5 million km.',
    phases: [{ lagrange: 'L1', ampKm: [600000, 300000], periodDays: 178, phase: 0.9 }] },
  { id: 'adityal1', name: 'Aditya-L1', agency: 'ISRO', kind: 'orbiter', sizeKm: 0.003, launch: '2023-09-02', status: 'Active — Sun–Earth L1',
    phases: [{ lagrange: 'L1', ampKm: [210000, 100000], periodDays: 178, phase: 0.3 }] },

  // ================= Earth orbit (named; the full catalogue is drawn as a point cloud) =================
  { id: 'iss', name: 'International Space Station', agency: 'NASA/Roscosmos/ESA/JAXA/CSA', kind: 'iss', sizeKm: 0.109, launch: '1998-11-20', status: 'Crewed',
    desc: 'Continuously crewed since November 2000. Orbits Earth every ~92 minutes at ~420 km altitude.',
    phases: [{ tle: 25544, fallback: { aKm: 6797, e: 0.0004, i: 51.64 } }] },
  { id: 'tiangong', name: 'Tiangong Space Station', agency: 'CMSA', kind: 'tiangong', sizeKm: 0.055, launch: '2021-04-29', status: 'Crewed',
    phases: [{ tle: 48274, fallback: { aKm: 6765, e: 0.0005, i: 41.47 } }] },
  { id: 'hubble', name: 'Hubble Space Telescope', agency: 'NASA/ESA', kind: 'hubble', sizeKm: 0.0132, launch: '1990-04-24', status: 'Active',
    phases: [{ tle: 20580, fallback: { aKm: 6895, e: 0.0002, i: 28.47 } }] },
  { id: 'chandra', name: 'Chandra X-ray Observatory', agency: 'NASA', kind: 'telescope', sizeKm: 0.0136, launch: '1999-07-23', status: 'Active',
    phases: [{ tle: 25867, fallback: { aKm: 80795, e: 0.74, i: 28.5 } }] },
  { id: 'xmm', name: 'XMM-Newton', agency: 'ESA', kind: 'telescope', sizeKm: 0.01, launch: '1999-12-10', status: 'Active',
    phases: [{ tle: 25989, fallback: { aKm: 66878, e: 0.8, i: 70 } }] },
  { id: 'tess', name: 'TESS', agency: 'NASA', kind: 'orbiter', sizeKm: 0.004, launch: '2018-04-18', status: 'Active — lunar-resonant orbit',
    phases: [{ tle: 43435, fallback: { aKm: 240500, e: 0.55, i: 37 } }] },
  { id: 'vanguard1', name: 'Vanguard 1', agency: 'US Navy', kind: 'cubesat', sizeKm: 0.00016, launch: '1958-03-17', status: 'Oldest human object still in orbit',
    phases: [{ tle: 5, fallback: { aKm: 8620, e: 0.185, i: 34.25 } }] },
];

// Surface objects: rovers, landers and impact sites.
export const SURFACE = [
  // ---------- Mars ----------
  { id: 'perseverance', name: 'Perseverance', parent: 'mars', lat: 18.48, lon: 77.37, kind: 'rover', sizeKm: 0.003, landed: '2021-02-18T20:43:40Z', agency: 'NASA', status: 'Active — Jezero crater rim',
    desc: 'Car-sized rover caching rock cores for future return to Earth. Arrived with the Ingenuity helicopter.' },
  { id: 'ingenuity', name: 'Ingenuity', parent: 'mars', lat: 18.452, lon: 77.40, kind: 'heli', sizeKm: 0.0012, landed: '2021-04-03', agency: 'NASA', status: 'Retired Jan 2024 after 72 flights',
    desc: 'First powered, controlled flight on another planet (19 April 2021).' },
  { id: 'curiosity', name: 'Curiosity', parent: 'mars', lat: -4.72, lon: 137.39, kind: 'rover', sizeKm: 0.003, landed: '2012-08-06', agency: 'NASA', status: 'Active — climbing Mount Sharp',
    desc: 'Nuclear-powered rover exploring Gale crater; found evidence of an ancient habitable lake.' },
  { id: 'zhurong', name: 'Zhurong', parent: 'mars', lat: 25.07, lon: 109.93, kind: 'rover', sizeKm: 0.0026, landed: '2021-05-14', agency: 'CNSA', status: 'Dormant since 2022',
    desc: 'China’s first Mars rover, in Utopia Planitia.' },
  { id: 'opportunity', name: 'Opportunity', parent: 'mars', lat: -2.0, lon: 354.47, kind: 'rover-small', sizeKm: 0.0016, landed: '2004-01-25', agency: 'NASA', status: 'Mission ended 2018 (dust storm)',
    desc: 'Planned for 90 days, drove 45 km over 14 years.' },
  { id: 'spirit', name: 'Spirit', parent: 'mars', lat: -14.57, lon: 175.47, kind: 'rover-small', sizeKm: 0.0016, landed: '2004-01-04', agency: 'NASA', status: 'Stuck in sand, ended 2010' },
  { id: 'sojourner', name: 'Sojourner', parent: 'mars', lat: 19.13, lon: 326.78, kind: 'rover-tiny', sizeKm: 0.0006, landed: '1997-07-04', agency: 'NASA', status: 'Ended 1997',
    desc: 'First rover on another planet, delivered by Mars Pathfinder.' },
  { id: 'insight', name: 'InSight', parent: 'mars', lat: 4.50, lon: 135.62, kind: 'lander', sizeKm: 0.006, landed: '2018-11-26', agency: 'NASA', status: 'Ended 2022',
    desc: 'Seismometer lander that recorded over 1,300 marsquakes.' },
  { id: 'phoenix', name: 'Phoenix', parent: 'mars', lat: 68.22, lon: 234.25, kind: 'lander', sizeKm: 0.005, landed: '2008-05-25', agency: 'NASA', status: 'Ended 2008', desc: 'Confirmed water ice just below the surface.' },
  { id: 'viking1', name: 'Viking 1 lander', parent: 'mars', lat: 22.27, lon: 312.05, kind: 'lander', sizeKm: 0.003, landed: '1976-07-20', agency: 'NASA', status: 'Ended 1982' },
  { id: 'viking2', name: 'Viking 2 lander', parent: 'mars', lat: 47.64, lon: 134.29, kind: 'lander', sizeKm: 0.003, landed: '1976-09-03', agency: 'NASA', status: 'Ended 1980' },
  { id: 'tianwen1lander', name: 'Tianwen-1 lander', parent: 'mars', lat: 25.066, lon: 109.926, kind: 'lander', sizeKm: 0.004, landed: '2021-05-14', agency: 'CNSA', status: 'Inactive' },
  { id: 'beagle2', name: 'Beagle 2', parent: 'mars', lat: 11.53, lon: 90.43, kind: 'lander', sizeKm: 0.002, landed: '2003-12-25', agency: 'ESA/UK', status: 'Failed to deploy fully' },
  { id: 'mars3', name: 'Mars 3', parent: 'mars', lat: -45, lon: 202, kind: 'lander', sizeKm: 0.003, landed: '1971-12-02', agency: 'USSR', status: 'First soft landing on Mars; failed after 20 s' },

  // ---------- Moon ----------
  { id: 'yutu2', name: 'Yutu-2 (Chang’e 4)', parent: 'moon', lat: -45.44, lon: 177.6, kind: 'rover-small', sizeKm: 0.0015, landed: '2019-01-03', agency: 'CNSA', status: 'Far side — von Kármán crater',
    desc: 'First rover on the far side of the Moon.' },
  { id: 'change4', name: 'Chang’e 4 lander', parent: 'moon', lat: -45.457, lon: 177.588, kind: 'lander', sizeKm: 0.004, landed: '2019-01-03', agency: 'CNSA', status: 'Far side' },
  { id: 'change6', name: 'Chang’e 6 lander', parent: 'moon', lat: -41.64, lon: 206.02, kind: 'lander', sizeKm: 0.004, landed: '2024-06-01', agency: 'CNSA', status: 'First far-side sample return (2024)' },
  { id: 'change5', name: 'Chang’e 5 lander', parent: 'moon', lat: 43.06, lon: 308.08, kind: 'lander', sizeKm: 0.004, landed: '2020-12-01', agency: 'CNSA', status: 'Sample return 2020' },
  { id: 'yutu', name: 'Yutu (Chang’e 3)', parent: 'moon', lat: 44.12, lon: 340.49, kind: 'rover-small', sizeKm: 0.0015, landed: '2013-12-14', agency: 'CNSA', status: 'Ended 2016' },
  { id: 'pragyan', name: 'Pragyan (Chandrayaan-3)', parent: 'moon', lat: -69.37, lon: 32.32, kind: 'rover-tiny', sizeKm: 0.0009, landed: '2023-08-23', agency: 'ISRO', status: 'Dormant',
    desc: 'First landing near the lunar south pole.' },
  { id: 'vikram', name: 'Vikram lander', parent: 'moon', lat: -69.373, lon: 32.319, kind: 'lander', sizeKm: 0.002, landed: '2023-08-23', agency: 'ISRO', status: 'Dormant' },
  { id: 'slim', name: 'SLIM', parent: 'moon', lat: -13.32, lon: 25.25, kind: 'lander', sizeKm: 0.0027, landed: '2024-01-19', agency: 'JAXA', status: 'Landed upside-down, precise to 10 m' },
  { id: 'odysseus', name: 'IM-1 Odysseus', parent: 'moon', lat: -80.13, lon: 1.44, kind: 'lander', sizeKm: 0.004, landed: '2024-02-22', agency: 'Intuitive Machines', status: 'First commercial lunar landing' },
  { id: 'blueghost', name: 'Blue Ghost Mission 1', parent: 'moon', lat: 18.56, lon: 61.81, kind: 'lander', sizeKm: 0.003, landed: '2025-03-02', agency: 'Firefly', status: 'First fully successful commercial landing' },
  { id: 'athena', name: 'IM-2 Athena', parent: 'moon', lat: -84.8, lon: 29.2, kind: 'lander', sizeKm: 0.004, landed: '2025-03-06', agency: 'Intuitive Machines', status: 'Tipped over near Mons Mouton' },
  { id: 'lunokhod1', name: 'Lunokhod 1', parent: 'moon', lat: 38.32, lon: 324.99, kind: 'lunokhod', sizeKm: 0.0023, landed: '1970-11-17', agency: 'USSR', status: 'First robotic rover on another world' },
  { id: 'lunokhod2', name: 'Lunokhod 2', parent: 'moon', lat: 25.83, lon: 30.92, kind: 'lunokhod', sizeKm: 0.0023, landed: '1973-01-15', agency: 'USSR', status: 'Drove 39 km' },
  { id: 'apollo11', name: 'Apollo 11 (Tranquility Base)', parent: 'moon', lat: 0.674, lon: 23.473, kind: 'lm', sizeKm: 0.009, landed: '1969-07-20T20:17:40Z', agency: 'NASA', status: 'First crewed landing',
    desc: '“That’s one small step…” — Armstrong and Aldrin, 20 July 1969. The descent stage remains.' },
  { id: 'apollo12', name: 'Apollo 12', parent: 'moon', lat: -3.012, lon: 336.58, kind: 'lm', sizeKm: 0.009, landed: '1969-11-19', agency: 'NASA', status: 'Landed beside Surveyor 3' },
  { id: 'apollo14', name: 'Apollo 14', parent: 'moon', lat: -3.645, lon: 342.53, kind: 'lm', sizeKm: 0.009, landed: '1971-02-05', agency: 'NASA', status: 'Fra Mauro' },
  { id: 'lrv15', name: 'Apollo 15 Lunar Roving Vehicle', parent: 'moon', lat: 26.13, lon: 3.63, kind: 'lrv', sizeKm: 0.0031, landed: '1971-07-30', agency: 'NASA', status: 'Parked at Hadley–Apennine', desc: 'First crewed car on the Moon.' },
  { id: 'lrv16', name: 'Apollo 16 Lunar Roving Vehicle', parent: 'moon', lat: -8.97, lon: 15.50, kind: 'lrv', sizeKm: 0.0031, landed: '1972-04-21', agency: 'NASA', status: 'Parked at Descartes Highlands' },
  { id: 'lrv17', name: 'Apollo 17 Lunar Roving Vehicle', parent: 'moon', lat: 20.19, lon: 30.77, kind: 'lrv', sizeKm: 0.0031, landed: '1972-12-12T00:30:00Z', agency: 'NASA', status: 'Parked at Taurus–Littrow', desc: 'The last crewed lunar mission (so far).' },
  { id: 'apollo17', name: 'Apollo 17 (Challenger descent stage)', parent: 'moon', lat: 20.1911, lon: 30.7723, kind: 'lm', sizeKm: 0.009, landed: '1972-12-11T19:54:57Z', agency: 'NASA', status: 'Last crewed landing, Taurus–Littrow' },
  { id: 'surveyor1', name: 'Surveyor 1', parent: 'moon', lat: -2.47, lon: 316.66, kind: 'lander', sizeKm: 0.003, landed: '1966-06-02', agency: 'NASA', status: 'First US soft landing' },
  { id: 'luna9', name: 'Luna 9', parent: 'moon', lat: 7.08, lon: 295.63, kind: 'lander', sizeKm: 0.0016, landed: '1966-02-03', agency: 'USSR', status: 'First soft landing on any world' },

  // ---------- Venus ----------
  { id: 'venera13', name: 'Venera 13', parent: 'venus', lat: -7.55, lon: 303.69, kind: 'lander', sizeKm: 0.003, landed: '1982-03-01', agency: 'USSR', status: 'Survived 127 minutes',
    desc: 'Returned the first colour images from the surface of Venus.' },
  { id: 'venera14', name: 'Venera 14', parent: 'venus', lat: -13.25, lon: 310.19, kind: 'lander', sizeKm: 0.003, landed: '1982-03-05', agency: 'USSR', status: 'Survived 57 minutes' },
  { id: 'venera9', name: 'Venera 9', parent: 'venus', lat: 31.01, lon: 291.64, kind: 'lander', sizeKm: 0.003, landed: '1975-10-22', agency: 'USSR', status: 'First image from another planet’s surface' },

  // ---------- Titan ----------
  { id: 'huygens', name: 'Huygens', parent: 'titan', lat: -10.25, lon: 167.68, kind: 'lander', sizeKm: 0.0027, landed: '2005-01-14', agency: 'ESA', status: 'Most distant landing ever',
    desc: 'Parachuted through Titan’s haze and landed on a plain of icy pebbles.' },

  // ---------- Comet / asteroids ----------
  { id: 'philae', name: 'Philae', parent: '67p', lat: -8, lon: 210, kind: 'lander', sizeKm: 0.001, landed: '2014-11-12', agency: 'ESA/DLR', status: 'First landing on a comet (bounced into a crevice)' },
];
