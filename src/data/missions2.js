// Mission replays built from the generic building blocks (src/sim/blocks.js, type 'chain').
// Legs describe what was flown and when; coasting between them is two-body orbital motion.
// Times and figures from NASA, Roscosmos, ISRO, CNSA and SpaceX mission reports and press kits.

const S = 1 / 86400, M = 60 * S, H = 3600 * S;

export const CHAIN_MISSIONS = [
  // ---------------------------------------------------------------- Gemini 4
  {
    id: 'gemini4', name: 'Gemini 4', agency: 'NASA', date: '3–7 Jun 1965', type: 'chain',
    blurb: 'Ed White makes the first American spacewalk, 23 minutes outside with a hand-held gas gun, while Jim McDivitt flies the capsule.',
    craft: [{ id: 'g4-gemini', name: 'Gemini 4', kind: 'titan2', sizeKm: 0.0375, window: ['1965-06-03T15:00:00Z', '1965-06-07T17:30:00Z'] }],
    params: {
      craft: {
        'g4-gemini': {
          legs: [
            { launch: { t: '1965-06-03T15:15:59Z', lat: 28.5063, lon: -80.5543, az: 72, T: 336, h1: 162, apo: 282, stand: 0.0188 } },
            { mark: { t: '1965-06-03T19:45:00Z', key: 'eva' } },
            { deorbit: { t: '1965-06-07T16:44:00Z', dur: 22, fpa: -1.6, splash: { t: '1965-06-07T17:12:11Z', lat: 27.73, lon: -74.18, az: 80, x0: 1500, eiMin: 13 } } },
          ],
          stages: (t) => [[t('launch', 156 * S), 'titan2', 0.0375], [t('launch', 336 * S), 'titan2s2', 0.017], [t('deorbit', 2 * M), 'gemini', 0.0058], [t('splash', -5.5 * M), 'geminicap', 0.0037], [null, 'geminichute', 0.042]],
          burns: (t) => [[t('launch', -3 * S), t('launch', 156 * S), 0], [t('launch', 158 * S), t('launch', 336 * S), 1]],
          attitude: (t) => [[t('ei', -1 * M), 'prograde'], [t('splash', -6 * M), 'retro'], [null, 'radial']],
        },
      },
    },
    events: [
      { t: '1965-06-03T15:15:00Z', title: 'Gemini 4', text: 'Launch Complex 19. A Titan II — a converted intercontinental missile — carries the second crewed Gemini.', rate: 4, cam: { target: 'g4-gemini', dist: 4.5, phi: 1.42, theta: 0.8 } },
      { t: '1965-06-03T15:15:59Z', title: 'Liftoff', text: '15:15 UTC. Mission Control in Houston runs a flight for the first time.', rate: 6 },
      { t: '1965-06-03T15:18:35Z', title: 'Staging', text: 'The second stage ignites while still attached — "fire in the hole" staging.', rate: 6, cam: { target: 'g4-gemini', dist: 7, phi: 1.2 } },
      { t: '1965-06-03T15:22:00Z', title: 'Orbit', text: '162 × 282 km. An attempt to fly formation with the spent second stage uses too much fuel and is abandoned.', rate: 200, cam: { target: 'g4-gemini', km: 0.2, phi: 1.1 } },
      { t: '@eva', title: 'First American spacewalk', text: 'Over Hawaii Ed White opens the hatch and pushes off with an oxygen-jet gun. "I\'m coming back in… and it\'s the saddest moment of my life."', rate: 30, cam: { target: 'g4-gemini', dist: 6, phi: 1.2 } },
      { t: '1965-06-03T20:30:00Z', title: 'Four days in orbit', text: '62 orbits — then a US record — testing whether people can live and work in weightlessness long enough for a Moon flight.', rate: 20000, cam: { target: 'earth', dist: 3.2, phi: 0.9 } },
      { t: '1965-06-07T16:40:00Z', title: 'Retrofire', text: 'A computer fault forces a manual, rolling re-entry like the Mercury flights.', rate: 30, cam: { target: 'g4-gemini', dist: 8, phi: 1.2 } },
      { t: '@ei', dt: -60, title: 'Entry', text: 'The capsule enters at 7.6 km/s, heat shield first.', rate: 15 },
      { t: '@splash', dt: -330, title: 'Splashdown', text: '17:12 UTC, 7 June 1965, in the Atlantic, 80 km from the planned point. Recovered by USS Wasp.', rate: 10 },
    ],
    end: '@splash',
  },

  // ---------------------------------------------------------------- Apollo–Soyuz
  {
    id: 'astp', name: 'Apollo–Soyuz', agency: 'NASA / Soviet Union', date: '15–24 Jul 1975', type: 'chain',
    blurb: 'Cold War rivals shake hands in orbit: an Apollo and a Soyuz dock for two days — the first international space mission.',
    craft: [
      { id: 'astp-soyuz', name: 'Soyuz 19', kind: 'soyuzrocket', sizeKm: 0.049, window: ['1975-07-15T12:00:00Z', '1975-07-21T11:00:00Z'] },
      { id: 'astp-apollo', name: 'Apollo (ASTP)', kind: 'saturn1b', sizeKm: 0.068, window: ['1975-07-15T19:30:00Z', '1975-07-24T21:30:00Z'] },
    ],
    params: {
      order: ['astp-soyuz', 'astp-apollo'],
      craft: {
        'astp-soyuz': {
          legs: [
            { launch: { t: '1975-07-15T12:20:00Z', lat: 45.92, lon: 63.342, az: 62.5, T: 530, h1: 190, apo: 222, stand: 0.0245, key: 'soyuz.launch', orbitKey: 'soyuz.orbit' } },
            { burn: { t: '1975-07-16T03:00:00Z', at: 'apo', circ: true, dur: 30, key: 'soyuz.circ' } },
            { deorbit: { t: '1975-07-21T10:05:00Z', dur: 190, fpa: -1.4, key: 'soyuz.deorbit', splash: { t: '1975-07-21T10:50:51Z', lat: 50.6, lon: 67.4, az: 60, x0: 1500, eiMin: 15, key: 'soyuz.land' } } },
          ],
          stages: (t) => [[t('soyuz.launch', 118 * S), 'soyuzrocket', 0.049], [t('soyuz.launch', 530 * S), 'soyuzblocki', 0.0215], [t('soyuz.deorbit', 20 * M), 'soyuz', 0.0072], [t('soyuz.land', -5 * M), 'soyuzdesc', 0.0024], [null, 'soyuzchute', 0.05]],
          burns: (t) => [[t('soyuz.launch', -5 * S), t('soyuz.launch', 286 * S), 0], [t('soyuz.launch', 286 * S), t('soyuz.launch', 530 * S), 1]],
        },
        'astp-apollo': {
          legs: [
            { launch: { t: '1975-07-15T19:50:00Z', lat: 28.6272, lon: -80.6208, plane: 'astp-soyuz', azMin: 25, azMax: 70, T: 600, h1: 150, apo: 167, stand: 0.034, key: 'apollo.launch', orbitKey: 'apollo.orbit' } },
            { rendezvous: { t: '1975-07-17T16:09:00Z', target: 'astp-soyuz', offset: 0.014, key: 'apollo.dock' } },
            { undock: { t: '1975-07-19T15:26:00Z', key: 'apollo.undock' } },
            { deorbit: { t: '1975-07-24T20:38:00Z', dur: 8, fpa: -1.5, blend: 8, key: 'apollo.deorbit', splash: { t: '1975-07-24T21:18:24Z', lat: 21.6, lon: -163.1, az: 75, x0: 2000, eiMin: 14, key: 'apollo.splash' } } },
          ],
          stages: (t) => [[t('apollo.launch', 145 * S), 'saturn1b', 0.068], [t('apollo.launch', 1.6 * H), 's4bastp', 0.040], [t('apollo.deorbit', 10 * M), 'csmdm', 0.017], [t('apollo.splash', -5 * M), 'cm', 0.0039], [null, 'cmchute', 0.06]],
          burns: (t) => [[t('apollo.launch', -3 * S), t('apollo.launch', 145 * S), 0], [t('apollo.launch', 147 * S), t('apollo.launch', 600 * S), 1]],
          attitude: (t) => [[t('ei', -1 * M), 'prograde'], [t('apollo.splash', -6 * M), 'retro'], [null, 'radial']],
        },
      },
    },
    events: [
      { t: '1975-07-15T12:19:00Z', title: 'Soyuz 19', text: 'Baikonur. Alexei Leonov — the first person to walk in space — and Valeri Kubasov launch first.', rate: 5, cam: { target: 'astp-soyuz', dist: 4.5, phi: 1.42, theta: 0.8 } },
      { t: '1975-07-15T12:20:00Z', title: 'Liftoff', text: 'The first Soviet launch shown live on television.', rate: 6 },
      { t: '1975-07-15T12:22:00Z', title: 'The "Korolev cross"', text: 'Four strap-on boosters fall away in a cross pattern.', rate: 6, cam: { target: 'astp-soyuz', dist: 7, phi: 1.2 } },
      { t: '1975-07-15T19:49:00Z', title: 'Apollo', text: 'Seven and a half hours later: the last Saturn rocket and the last Apollo, with Stafford, Brand and Slayton — who waited 16 years for his first flight.', rate: 5, cam: { target: 'astp-apollo', dist: 4.5, phi: 1.42, theta: 0.8 } },
      { t: '1975-07-15T19:50:00Z', title: 'Liftoff', text: '19:50 UTC from pad 39B. The Saturn IB launches into Soyuz\'s orbital plane, 51.8° to the equator.', rate: 6 },
      { t: '1975-07-15T21:00:00Z', title: 'The chase', text: 'Apollo pulls the docking module out of the S-IVB and spends two days catching up with Soyuz.', rate: 2500, cam: { target: 'astp-apollo', km: 0.3, phi: 1.1 } },
      { t: '1975-07-17T15:50:00Z', title: 'Approach', text: 'Apollo, the active craft, closes in over the Atlantic.', rate: 30, cam: { target: 'astp-soyuz', dist: 5, phi: 1.2 } },
      { t: '1975-07-17T16:09:00Z', title: 'Docking', text: '16:09 UTC. Three hours later Stafford and Leonov shake hands through the hatch, live on television around the world.', rate: 60 },
      { t: '1975-07-17T19:00:00Z', title: 'Two days together', text: 'Shared meals, joint experiments and gifts — and an artificial solar eclipse, Apollo blocking the Sun for Soyuz\'s cameras.', rate: 30000, cam: { target: 'astp-soyuz', dist: 6, phi: 1.2 } },
      { t: '1975-07-19T15:26:00Z', title: 'Farewell', text: 'Final undocking. Soyuz returns two days later; Apollo stays in orbit three more days.', rate: 60, cam: { target: 'astp-apollo', dist: 8, phi: 1.2 } },
      { t: '1975-07-21T10:00:00Z', title: 'Soyuz lands', text: '10:50 UTC near Arkalyk, Kazakhstan, under a single parachute and a last-second braking rocket.', rate: 30, cam: { target: 'astp-soyuz', dist: 8, phi: 1.3 } },
      { t: '1975-07-21T11:00:00Z', title: 'Apollo alone', text: 'Experiments and Earth photography for three more days.', rate: 40000, cam: { target: 'astp-apollo', km: 0.3, phi: 1.1 } },
      { t: '@apollo.deorbit', dt: -120, title: 'Deorbit', text: 'The service module is jettisoned. During descent toxic propellant fumes leak into the cabin — the crew is treated in hospital.', rate: 30, cam: { target: 'astp-apollo', dist: 8, phi: 1.2 } },
      { t: '@apollo.splash', dt: -300, title: 'Splashdown', text: '21:18 UTC, 24 July 1975, near Hawaii. The last Apollo flight; Americans would not fly again until the Shuttle in 1981.', rate: 10 },
    ],
    end: '@apollo.splash',
  },

  // ---------------------------------------------------------------- STS-125 Hubble servicing
  {
    id: 'sts125', name: 'STS-125 Hubble servicing', agency: 'NASA', date: '11–24 May 2009', type: 'chain',
    blurb: 'Space Shuttle Atlantis catches the Hubble Space Telescope for the last servicing mission: five spacewalks, two new instruments.',
    craft: [{ id: 'sts125-atlantis', name: 'Space Shuttle Atlantis', kind: 'shuttle', sizeKm: 0.056, window: ['2009-05-11T17:40:00Z', '2009-05-24T16:00:00Z'] }],
    params: {
      order: ['sts125-hst', 'sts125-atlantis'],
      patchWindows: { hubble: ['2009-05-09T00:00:00Z', '2009-05-26T00:00:00Z'] },
      patch: { hubble: 'sts125-hst' },
      craft: {
        'sts125-hst': { legs: [{ ring: { plane: 'sts125-atlantis', alt: 563, dock: '2009-05-13T17:14:00Z', from: '2009-05-08T00:00:00Z' } }], tail: 20, kind: 'hubble', size: 0.0132 },
        'sts125-atlantis': {
          legs: [
            { launch: { t: '2009-05-11T18:01:56Z', lat: 28.6083, lon: -80.6041, az: 64, T: 510, h1: 115, apo: 230, stand: 0.028 } },
            { burn: { t: '2009-05-11T18:40:00Z', at: 'apo', circ: true, dur: 120, key: 'oms2' } },
            { rendezvous: { t: '2009-05-13T17:14:00Z', target: 'sts125-hst', offset: 0.02, key: 'grapple' } },
            { undock: { t: '2009-05-19T12:57:00Z', key: 'release' } },
            { deorbit: { t: '2009-05-24T14:24:00Z', dur: 180, fpa: -1.2, blend: 8, profile: 'glider', landing: { t: '2009-05-24T15:39:05Z', lat: 34.9054, lon: -117.8836, az: 220, x0: 7500, eiMin: 31, stand: 0.009, key: 'landing' } } },
          ],
          stages: (t) => [[t('launch', 124 * S), 'shuttle', 0.056], [t('launch', 510 * S), 'shuttlenosrb', 0.047], [t('landing', -3 * M), 'orbiter', 0.037], [null, 'orbiterland', 0.037]],
          burns: (t) => [[t('launch', -6 * S), t('launch', 510 * S), 0]],
          attitude: (t) => [[t('ei', -2 * M), 'prograde'], [null, 'glide']],
        },
      },
    },
    events: [
      { t: '2009-05-11T18:01:00Z', title: 'STS-125', text: 'Pad 39A. Atlantis and seven astronauts — with Endeavour standing by on pad 39B as a rescue ship, since Hubble\'s orbit cannot reach the ISS.', rate: 5, cam: { target: 'sts125-atlantis', dist: 4, phi: 1.42, theta: 0.8 } },
      { t: '2009-05-11T18:01:56Z', title: 'Liftoff', text: '18:01 UTC. Two solid boosters and three main engines: 3,000 tonnes of thrust.', rate: 6 },
      { t: '2009-05-11T18:04:00Z', title: 'Booster separation', text: 'The solid rocket boosters parachute into the Atlantic to be recovered and reused.', rate: 8, cam: { target: 'sts125-atlantis', dist: 6, phi: 1.2 } },
      { t: '2009-05-11T18:10:30Z', title: 'Main engine cutoff', text: 'The external tank is dropped and burns up over the Indian Ocean.', rate: 20 },
      { t: '2009-05-11T19:00:00Z', title: 'Chasing Hubble', text: 'Two days of phasing burns raise Atlantis to 563 km — the highest a shuttle had flown in years.', rate: 3000, cam: { target: 'sts125-atlantis', km: 0.25, phi: 1.1 } },
      { t: '2009-05-13T16:40:00Z', title: 'Rendezvous', text: 'Atlantis closes in on the 11-tonne telescope.', rate: 30, cam: { target: 'hubble', dist: 5, phi: 1.2 } },
      { t: '2009-05-13T17:14:00Z', title: 'Grapple', text: 'Megan McArthur catches Hubble with the robotic arm and berths it in the payload bay.', rate: 60 },
      { t: '2009-05-14T12:00:00Z', title: 'Five spacewalks', text: 'A new camera (WFC3), a new spectrograph, repairs to two broken instruments, new gyros and batteries. One stuck bolt takes brute force.', rate: 40000, cam: { target: 'sts125-atlantis', dist: 6, phi: 1.2 } },
      { t: '2009-05-19T12:50:00Z', title: 'Release', text: '12:57 UTC. Hubble is set free — and kept observing for more than 15 more years.', rate: 60, cam: { target: 'hubble', dist: 6, phi: 1.2 } },
      { t: '2009-05-19T14:00:00Z', title: 'Homeward', text: 'Bad weather in Florida waves off landing for two days.', rate: 40000, cam: { target: 'sts125-atlantis', km: 0.25, phi: 1.1 } },
      { t: '@deorbit', dt: -180, title: 'Deorbit', text: 'Over the Indian Ocean the orbital manoeuvring engines fire for three minutes, retrograde.', rate: 30, cam: { target: 'sts125-atlantis', dist: 6, phi: 1.2 } },
      { t: '@ei', dt: -60, title: 'Entry', text: 'Atlantis enters belly first at 40° angle of attack, banking in S-turns to bleed energy.', rate: 40 },
      { t: '@landing', dt: -360, title: 'Approach', text: 'A glider at the end: a 20° glideslope, seven times steeper than an airliner\'s.', rate: 6, cam: { target: 'sts125-atlantis', dist: 5, phi: 1.35 } },
      { t: '@landing', title: 'Wheels stop', text: '15:39 UTC, 24 May 2009, on runway 22 at Edwards Air Force Base, California.', rate: 5 },
    ],
    end: '@landing',
  },

  // ---------------------------------------------------------------- Falcon 9 first landing
  {
    id: 'og2', name: 'Falcon 9 first landing', agency: 'SpaceX', date: '22 Dec 2015', type: 'chain',
    blurb: 'Flight 20, ORBCOMM-2: a first stage flies back to Cape Canaveral and lands upright for the first time.',
    craft: [
      { id: 'og2-f9', name: 'Falcon 9 (ORBCOMM OG2)', kind: 'f9fairing', sizeKm: 0.0702, window: ['2015-12-22T01:10:00Z', '2015-12-22T02:30:00Z'] },
      { id: 'og2-b1019', name: 'Falcon 9 booster B1019', kind: 'booster', sizeKm: 0.047, window: ['2015-12-22T01:10:00Z', '2015-12-22T02:30:00Z'] },
    ],
    params: {
      order: ['og2-f9', 'og2-b1019'],
      craft: {
        'og2-f9': {
          legs: [{ launch: { t: '2015-12-22T01:29:00Z', lat: 28.5618, lon: -80.577, az: 41, T: 600, h1: 200, apo: 620, stand: 0.035 } }],
          stages: (t) => [[t('launch', 144 * S), 'f9fairing', 0.0702], [null, 'f9upper', 0.026]],
          burns: (t) => [[t('launch', -3 * S), t('launch', 140 * S), 0], [t('launch', 152 * S), t('launch', 600 * S), 1]],
          tail: 0.05,
        },
        'og2-b1019': {
          legs: [{ booster: { of: 'og2-f9', sep: 144, land: 590, apogee: 200, to: { lat: 28.4858, lon: -80.5444 }, boostback: 60, entryBurn: 180, landingBurn: 32 } }],
          stages: () => [[null, 'booster', 0.047]],
          attitude: () => [[null, 'retro']],
          tail: 0.05,
        },
      },
    },
    events: [
      { t: '2015-12-22T01:28:30Z', title: 'ORBCOMM-2', text: 'Space Launch Complex 40, six months after a Falcon 9 failure. The first flight of the upgraded "Full Thrust" version.', rate: 4, cam: { target: 'og2-f9', dist: 4.5, phi: 1.42, theta: 0.8 } },
      { t: '2015-12-22T01:29:00Z', title: 'Liftoff', text: '01:29 UTC, at night. Eleven ORBCOMM satellites on board.', rate: 6 },
      { t: '2015-12-22T01:31:24Z', title: 'Stage separation', text: 'The first stage flips around and relights three engines to fly back toward the coast — the boostback burn.', rate: 5, cam: { target: 'og2-b1019', dist: 8, phi: 1.2 } },
      { t: '2015-12-22T01:35:00Z', title: 'Entry burn', text: 'Grid fins steer; a second burn slows the stage through the thickening atmosphere.', rate: 4 },
      { t: '2015-12-22T01:38:15Z', title: 'Landing burn', text: 'One engine, legs out, at Landing Zone 1 — the old Launch Complex 13.', rate: 1.5, cam: { target: 'og2-b1019', dist: 6, phi: 1.4 } },
      { t: '2015-12-22T01:38:50Z', title: 'The Falcon has landed', text: 'The first orbital-class booster ever to land. This one never flew again: it is on display at SpaceX in Hawthorne.', rate: 3 },
      { t: '2015-12-22T01:40:00Z', title: 'Payload deploy', text: 'Meanwhile the second stage has delivered all eleven satellites.', rate: 30, cam: { target: 'og2-f9', dist: 6, phi: 1.2 } },
    ],
    end: '2015-12-22T01:45:00Z',
  },

  // ---------------------------------------------------------------- Starship Flight 5
  {
    id: 'starship5', name: 'Starship Flight 5', agency: 'SpaceX', date: '13 Oct 2024', type: 'chain',
    blurb: 'The largest rocket ever flown. The Super Heavy booster returns to its launch tower and is caught by the "chopsticks".',
    craft: [
      { id: 'ift5-ship', name: 'Starship S30', kind: 'starship', sizeKm: 0.121, window: ['2024-10-13T12:05:00Z', '2024-10-13T13:45:00Z'] },
      { id: 'ift5-booster', name: 'Super Heavy B12', kind: 'superheavy', sizeKm: 0.072, window: ['2024-10-13T12:05:00Z', '2024-10-13T13:00:00Z'] },
    ],
    params: {
      order: ['ift5-ship', 'ift5-booster'],
      craft: {
        'ift5-ship': {
          legs: [
            { launch: { t: '2024-10-13T12:25:00Z', lat: 25.9969, lon: -97.1549, az: 97, T: 520, h1: 150, speed: 7.35, fpa: 0.4, stand: 0.061 } },
            { entry: { t: '2024-10-13T13:29:30Z', x0: 3000, h0: 120 } },
          ],
          stages: (t) => [[t('launch', 162 * S), 'starship', 0.121], [null, 'ship', 0.05]],
          burns: (t) => [[t('launch', -5 * S), t('launch', 160 * S), 0], [t('launch', 162 * S), t('launch', 520 * S), 1], [t('splash', -20 * S), t('splash', 0), 0]],
          attitude: (t) => [[t('ei', -1 * M), 'prograde'], [t('splash', -25 * S), 'belly'], [null, 'radial']],
        },
        'ift5-booster': {
          legs: [{ booster: { of: 'ift5-ship', sep: 162, land: 424, apogee: 96, to: 'pad', stand: 0.066, boostback: 50, entryBurn: 0, landingBurn: 30 } }],
          stages: () => [[null, 'superheavy', 0.072]],
          attitude: () => [[null, 'retro']],
        },
      },
    },
    events: [
      { t: '2024-10-13T12:24:30Z', title: 'Starship Flight 5', text: 'Starbase, Texas. 121 metres and 5,000 tonnes: 33 Raptor engines on the booster, 6 on the ship.', rate: 4, cam: { target: 'ift5-ship', dist: 4, phi: 1.42, theta: 0.8 } },
      { t: '2024-10-13T12:25:00Z', title: 'Liftoff', text: '12:25 UTC. About 7,500 tonnes of thrust — twice a Saturn V.', rate: 6 },
      { t: '2024-10-13T12:27:42Z', title: 'Hot staging', text: 'The ship lights its engines while still attached, pushing off the booster.', rate: 5, cam: { target: 'ift5-booster', dist: 6, phi: 1.2 } },
      { t: '2024-10-13T12:28:30Z', title: 'Boostback', text: 'Super Heavy flips and fires back toward the coast. The flight director gives the "go" for a catch attempt.', rate: 5 },
      { t: '2024-10-13T12:31:30Z', title: 'Catch', text: 'Thirteen engines, then three, slow the booster beside the tower. The arms close around it: caught, at the first attempt.', rate: 1.5, cam: { target: 'ift5-booster', dist: 4, phi: 1.45 } },
      { t: '2024-10-13T12:34:00Z', title: 'Coast', text: 'Starship coasts halfway around the world on a suborbital path.', rate: 60, cam: { target: 'ift5-ship', km: 0.4, phi: 1.1 } },
      { t: '@ei', dt: -60, title: 'Entry', text: 'Over the Indian Ocean, belly first behind 18,000 hexagonal heat-shield tiles, flaps steering.', rate: 20, cam: { target: 'ift5-ship', dist: 6, phi: 1.3 } },
      { t: '@splash', dt: -40, title: 'Flip and landing burn', text: 'The ship flips upright and fires three engines to a soft splashdown at the target point.', rate: 2 },
    ],
    end: '@splash',
  },

  // ---------------------------------------------------------------- Chandrayaan-3
  {
    id: 'chandrayaan3', name: 'Chandrayaan-3', agency: 'ISRO', date: '14 Jul – 23 Aug 2023', type: 'chain',
    blurb: 'India becomes the fourth nation to land on the Moon, and the first near its south pole, after a frugal six-week climb out of Earth orbit.',
    craft: [
      { id: 'ch3-craft', name: 'Chandrayaan-3', kind: 'lvm3', sizeKm: 0.0435, window: ['2023-07-14T08:40:00Z', '2023-08-24T00:00:00Z'] },
      { id: 'ch3-vikram', name: 'Vikram lander', kind: 'vikram', sizeKm: 0.002, window: ['2023-07-14T08:40:00Z', '2023-08-23T12:40:00Z'] },
    ],
    params: {
      order: ['ch3-craft', 'ch3-vikram'],
      craft: {
        'ch3-craft': {
          legs: [
            { launch: { t: '2023-07-14T09:05:17Z', lat: 13.72, lon: 80.23, az: 106.5, T: 974, h1: 175, apo: 36500, stand: 0.022 } },
            { burn: { t: '2023-07-15T06:00:00Z', at: 'peri', apo: 41762, dur: 300 } },
            { burn: { t: '2023-07-18T09:00:00Z', at: 'peri', apo: 51400, dur: 300 } },
            { burn: { t: '2023-07-20T09:00:00Z', at: 'peri', apo: 71351, dur: 300 } },
            { burn: { t: '2023-07-25T09:00:00Z', at: 'peri', apo: 127609, dur: 300 } },
            { tli: { t: '2023-07-31T18:30:00Z', arrive: '2023-08-05T13:45:00Z', alt: 164, apo: 18074, orbit: 'polar', dur: 1200, loiDur: 1800 } },
            { burn: { t: '2023-08-06T18:00:00Z', at: 'peri', apo: 4313, dur: 600 } },
            { burn: { t: '2023-08-09T08:00:00Z', at: 'peri', apo: 1437, dur: 400 } },
            { burn: { t: '2023-08-14T06:00:00Z', at: 'peri', apo: 179, dur: 300 } },
            { burn: { t: '2023-08-16T03:00:00Z', at: 'peri', apo: 163, dur: 60 } },
            { mark: { t: '2023-08-17T07:15:00Z', key: 'sep' } },
          ],
          stages: (t) => [[t('launch', 127 * S), 'lvm3', 0.0435], [t('launch', 974 * S), 'lvm3c', 0.016], [t('sep'), 'ch3', 0.006], [null, 'ch3pm', 0.004]],
          burns: (t) => [[t('launch', -2 * S), t('launch', 974 * S), 0]],
          frames: [{ id: 'moon', near: 30000, far: 60000 }],
        },
        'ch3-vikram': {
          legs: [
            { follow: { target: 'ch3-craft', t: '2023-07-14T08:40:00Z' } },
            { undock: { t: '@sep', dv: [-0.002, 0, 0.001], centre: 'moon' } },
            { burn: { t: '2023-08-18T10:45:00Z', at: 'apo', peri: 113, dur: 60, key: 'deboost1' } },
            { burn: { t: '2023-08-20T00:50:00Z', at: 'apo', peri: 25, dur: 60, key: 'deboost2' } },
            { landMoon: { pdi: '2023-08-23T12:14:00Z', land: '2023-08-23T12:33:00Z', lat: -69.373, lon: 32.319, stand: 0.0012 } },
          ],
          stages: () => [[null, 'vikram', 0.0025]],
          hidden: (t) => [[-Infinity, t('sep')], [t('land', 60 * S), Infinity]],
          attitude: () => [[null, 'radial']],
          frames: [{ id: 'moon', near: 30000, far: 60000 }],
        },
      },
    },
    events: [
      { t: '2023-07-14T09:04:30Z', title: 'Chandrayaan-3', text: 'Satish Dhawan Space Centre, Sriharikota. Four years after Chandrayaan-2\'s lander crashed, a sturdier Vikram tries again — for about US$75 million.', rate: 5, cam: { target: 'ch3-craft', dist: 4.5, phi: 1.42, theta: 0.8 } },
      { t: '2023-07-14T09:05:17Z', title: 'Liftoff', text: 'LVM3, India\'s heaviest rocket, on its fourth flight.', rate: 8 },
      { t: '2023-07-14T09:22:00Z', title: 'Elliptical Earth orbit', text: '170 × 36,500 km. Rather than one big burn, the spacecraft climbs to the Moon in steps.', rate: 4000, cam: { target: 'earth', dist: 18, phi: 0.5 } },
      { t: '2023-07-15T05:00:00Z', title: 'Orbit raising', text: 'Five burns at perigee, each stretching the apogee further: 41,762 … 127,609 km.', rate: 60000, cam: { target: 'earth', dist: 60, phi: 0.45 } },
      { t: '2023-07-31T18:00:00Z', title: 'Trans-lunar injection', text: 'A final perigee burn sends Chandrayaan-3 on its way to the Moon.', rate: 20000, cam: { target: 'earth', dist: 70, phi: 0.4 } },
      { t: '2023-08-05T12:00:00Z', title: 'Lunar orbit insertion', text: 'Captured into a 164 × 18,074 km polar orbit.', rate: 600, cam: { target: 'moon', dist: 14, phi: 1.0 } },
      { t: '2023-08-06T12:00:00Z', title: 'Circularisation', text: 'Four more burns bring the orbit down to about 150 km.', rate: 40000, cam: { target: 'moon', dist: 5, phi: 0.9 } },
      { t: '2023-08-17T07:15:00Z', title: 'Separation', text: 'Vikram, carrying the Pragyan rover, leaves the propulsion module.', rate: 60, cam: { target: 'ch3-vikram', dist: 8, phi: 1.2 } },
      { t: '2023-08-18T10:00:00Z', title: 'Deboosting', text: 'Two burns lower Vikram\'s orbit to 25 × 134 km.', rate: 20000, cam: { target: 'ch3-vikram', km: 0.15, phi: 1.1 } },
      { t: '2023-08-23T12:10:00Z', title: 'Powered descent', text: 'Twenty minutes of terror, flown autonomously by the lander\'s computers. Hovering at 150 m to choose a safe spot.', rate: 10, cam: { target: 'ch3-vikram', dist: 8, phi: 1.3 } },
      { t: '2023-08-23T12:33:00Z', title: 'Landed', text: '18:03 IST: "India is on the Moon." Pragyan rolls out and confirms sulphur in the south-polar soil.', rate: 5, cam: { target: 'vikram', dist: 10, phi: 1.2 } },
    ],
    end: '2023-08-23T12:38:00Z',
  },

  // ---------------------------------------------------------------- Chang'e 5
  {
    id: 'change5', name: 'Chang\'e 5', agency: 'CNSA', date: '23 Nov – 16 Dec 2020', type: 'chain',
    blurb: 'China\'s robotic sample return: landing, drilling, a launch from the Moon, a robotic docking in lunar orbit and 1.7 kg of lunar soil brought home.',
    craft: [
      { id: 'ce5-orbiter', name: 'Chang\'e 5 orbiter', kind: 'lm5', sizeKm: 0.057, window: ['2020-11-23T20:00:00Z', '2020-12-16T18:10:00Z'] },
      { id: 'ce5-lander', name: 'Chang\'e 5 lander', kind: 'ce5lander', sizeKm: 0.0055, window: ['2020-11-23T20:00:00Z', '2020-12-01T15:20:00Z'] },
      { id: 'ce5-ascender', name: 'Chang\'e 5 ascender', kind: 'ce5ascender', sizeKm: 0.002, window: ['2020-11-23T20:00:00Z', '2020-12-06T05:00:00Z'] },
    ],
    params: {
      order: ['ce5-orbiter', 'ce5-lander', 'ce5-ascender'],
      craft: {
        'ce5-orbiter': {
          legs: [
            { launch: { t: '2020-11-23T20:30:12Z', lat: 19.6145, lon: 110.951, az: 100, T: 600, h1: 200, stand: 0.029 } },
            { tli: { t: '2020-11-23T21:06:00Z', atPerigee: false, arrive: '2020-11-28T12:58:00Z', alt: 400, apo: 7000, orbit: 'equatorial', dur: 600, loiDur: 1020 } },
            { burn: { t: '2020-11-29T12:23:00Z', at: 'apo', peri: 200, dur: 300 } },
            { burn: { t: '2020-11-29T15:00:00Z', at: 'peri', circ: true, dur: 120 } },
            { mark: { t: '2020-11-29T20:40:00Z', key: 'sep' } },
            { returnEarth: { t: '2020-12-12T01:54:00Z', coast: 0.3, fade: 4, dur: 1200, splash: { t: '2020-12-16T17:59:00Z', lat: 41.8, lon: 111.4, az: 25, eiMin: 26, fpa: -6.3, profile: 'capsule', stand: 0.0009 } } },
          ],
          stages: (t) => [[t('launch', 600 * S), 'lm5', 0.057], [t('sep'), 'ce5stack', 0.008], [t('ei', -30 * M), 'ce5orbiter', 0.005], [t('splash', -5 * M), 'ce5returner', 0.0025], [null, 'ce5chute', 0.04]],
          burns: (t) => [[t('launch', -3 * S), t('launch', 600 * S), 0]],
          attitude: (t) => [[t('ei', -1 * M), 'prograde'], [t('splash', -6 * M), 'retro'], [null, 'radial']],
          frames: [{ id: 'moon', near: 30000, far: 60000 }],
        },
        'ce5-lander': {
          legs: [
            { follow: { target: 'ce5-orbiter', t: '2020-11-23T20:00:00Z' } },
            { undock: { t: '@sep', dv: [-0.002, 0, 0.001], centre: 'moon' } },
            { burn: { t: '2020-12-01T13:30:00Z', at: 'apo', peri: 15, dur: 60 } },
            { landMoon: { pdi: '2020-12-01T14:57:00Z', land: '2020-12-01T15:11:00Z', lat: 43.06, lon: -51.92, stand: 0.0024 } },
          ],
          stages: () => [[null, 'ce5lander', 0.0055]],
          hidden: (t) => [[-Infinity, t('sep')], [t('land', 60 * S), Infinity]],
          attitude: () => [[null, 'radial']],
          frames: [{ id: 'moon', near: 30000, far: 60000 }],
        },
        'ce5-ascender': {
          legs: [
            { follow: { target: 'ce5-lander', t: '2020-11-23T20:00:00Z' } },
            { liftMoon: { t: '2020-12-03T15:10:00Z', target: 'ce5-orbiter', dock: '2020-12-05T21:42:00Z', stand: 0.004 } },
            { hide: { t: '2020-12-06T04:40:00Z' } },
          ],
          stages: () => [[null, 'ce5ascender', 0.002]],
          hidden: (t) => [[-Infinity, t('lift', -60 * S)]],
          attitude: () => [[null, 'radial']],
          frames: [{ id: 'moon', near: 30000, far: 60000 }],
        },
      },
    },
    events: [
      { t: '2020-11-23T20:29:30Z', title: 'Chang\'e 5', text: 'Wenchang, Hainan. The first lunar sample return since Luna 24 in 1976.', rate: 5, cam: { target: 'ce5-orbiter', dist: 4.5, phi: 1.42, theta: 0.8 } },
      { t: '2020-11-23T20:30:12Z', title: 'Liftoff', text: 'A Long March 5, China\'s heaviest rocket, sends the 8.2-tonne, four-part spacecraft toward the Moon.', rate: 8 },
      { t: '2020-11-23T21:20:00Z', title: 'To the Moon', text: 'A 112-hour coast with two course corrections.', rate: 20000, cam: { target: 'earth', dist: 70, phi: 0.4 } },
      { t: '2020-11-28T12:30:00Z', title: 'Lunar orbit insertion', text: 'A 17-minute braking burn, then a second to a 200 km circular orbit.', rate: 300, cam: { target: 'moon', dist: 6, phi: 1.0 } },
      { t: '2020-11-29T20:40:00Z', title: 'Separation', text: 'The lander and ascender leave the orbiter and returner.', rate: 60, cam: { target: 'ce5-lander', dist: 8, phi: 1.2 } },
      { t: '2020-12-01T14:55:00Z', title: 'Powered descent', text: 'Landing in Oceanus Procellarum near Mons Rümker, on some of the youngest lava plains on the Moon.', rate: 8, cam: { target: 'ce5-lander', dist: 8, phi: 1.3 } },
      { t: '2020-12-01T15:11:00Z', title: 'Landed', text: 'A drill and a scoop collect 1,731 g in 19 hours. A Chinese flag is unfurled — the first fabric flag on the Moon since Apollo.', rate: 30000, cam: { target: 'change5', dist: 10, phi: 1.2 } },
      { t: '2020-12-03T15:09:00Z', title: 'Liftoff from the Moon', text: 'The ascender launches from the lander\'s back: China\'s first launch from another world.', rate: 8, cam: { target: 'ce5-ascender', dist: 8, phi: 1.3 } },
      { t: '2020-12-03T15:20:00Z', title: 'Rendezvous', text: 'Two days of automatic phasing.', rate: 8000, cam: { target: 'ce5-ascender', km: 0.08, phi: 1.1 } },
      { t: '2020-12-05T21:30:00Z', title: 'Robotic docking', text: '21:42 UTC: the first robotic rendezvous and docking in lunar orbit. The sample canister is transferred into the returner.', rate: 30, cam: { target: 'ce5-orbiter', dist: 6, phi: 1.2 } },
      { t: '2020-12-12T01:30:00Z', title: 'Trans-Earth injection', text: 'Two burns on 12 and 13 December head home.', rate: 20000, cam: { target: 'earth', dist: 70, phi: 0.4 } },
      { t: '@ei', dt: -120, title: 'Skip entry', text: 'At 11 km/s the returner dips into the atmosphere, skips out like a stone on water, and re-enters.', rate: 30, cam: { target: 'ce5-orbiter', dist: 8, phi: 1.3 } },
      { t: '@splash', dt: -300, title: 'Touchdown', text: '17:59 UTC, 16 December 2020, on snow-covered grassland in Siziwang Banner, Inner Mongolia.', rate: 10 },
    ],
    end: '@splash',
  },
];
