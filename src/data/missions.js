// Historic mission replays. Each mission has a trajectory builder (src/sim/missions.js) with its
// parameters, the craft it adds, and a script of events. Event times are UTC ISO strings or
// '@key' references to times the builder solves for (e.g. '@tli'), plus `dt` seconds.
// rate: simulated seconds per real second from that event on. cam: { target, dist (in target
// radii) or km, phi (rad from the local vertical / ecliptic north), theta }.
// Times and figures from the NASA mission reports and SpaceX press kits; trajectories are
// reconstructions that pass through the historical events, not flown ephemerides.

import { CHAIN_MISSIONS } from './missions2.js';

const S = 1 / 86400, M = 60 * S, H = 3600 * S;
const KSC_39A = { lat: 28.6083, lon: -80.6041 };
const KSC_39B = { lat: 28.6272, lon: -80.6208 };

const apolloStages = (s1, s2, transposition = 1.4 * H) => (t) => [
  [t('launch', s1 * S), 'saturnv', 0.1106],
  [t('launch', s2 * S), 'saturn2', 0.063],
  [t('tli', transposition), 's4b', 0.040],
];
const apolloBurns = (ascent) => (t) => [
  [t('launch', -8 * S), t('launch', ascent * S), 0],
  [t('tli', -3 * M), t('tli', 3 * M), 1],
];

const BASE_MISSIONS = [
  // ---------------------------------------------------------------- Apollo 8
  {
    id: 'apollo8', name: 'Apollo 8', agency: 'NASA', date: '21–27 Dec 1968', type: 'lunar',
    blurb: 'Borman, Lovell and Anders become the first humans to leave Earth orbit, circle the Moon ten times and see Earthrise.',
    craft: [{ id: 'a8-csm', name: 'Apollo 8 CSM', kind: 'saturnv', sizeKm: 0.1106, window: ['1968-12-21T12:30:00Z', '1968-12-27T16:30:00Z'] }],
    params: {
      launch: { t: '1968-12-21T12:51:00Z', ...KSC_39A, T: 694, h1: 185, az: 72, stand: 0.055 },
      tli: '1968-12-21T15:44:20Z',
      site: { lat: 12, lon: 30 },
      arrive: { t: '1968-12-24T09:59:20Z', alt: 112 },
      orbit: { tei: '1968-12-25T06:10:16Z' },
      splash: { t: '1968-12-27T15:51:42Z', lat: 8.125, lon: -165.02, eiMin: 14.5, az: 60 },
      ids: { csm: 'a8-csm' },
      stages: (t) => [...apolloStages(153, 524, 0.5 * H)(t), [t('ei', -15 * M), 'csm', 0.0136], [t('splash', -5 * M), 'cm', 0.0039], [null, 'cmchute', 0.06]],
      burns: (t) => [...apolloBurns(694)(t), [t('arrive', -2 * M), t('arrive', 2 * M), 1], [t('tei', -80 * S), t('tei', 80 * S), 1]],
    },
    events: [
      { t: '1968-12-21T12:50:15Z', title: 'Apollo 8', text: 'Launch Complex 39A. Frank Borman, Jim Lovell and Bill Anders on the first crewed Saturn V — the first people to ride it, and the first to go to the Moon.', rate: 5, cam: { target: 'a8-csm', dist: 4.5, phi: 1.42, theta: 0.6 } },
      { t: '1968-12-21T12:51:00Z', title: 'Liftoff', text: '12:51 UTC. 3,400 tonnes of thrust from five F-1 engines.', rate: 8 },
      { t: '1968-12-21T12:53:33Z', title: 'Staging', text: 'The S-IC first stage drops away at 67 km altitude; the S-II\'s five J-2 engines take over.', rate: 15, cam: { target: 'a8-csm', dist: 7, phi: 1.2 } },
      { t: '1968-12-21T13:02:34Z', title: 'Earth orbit', text: 'In a 185 km parking orbit. Two and a half hours of checks before committing to the Moon.', rate: 360, cam: { target: 'a8-csm', km: 1.2, phi: 1.1 } },
      { t: '@tli', dt: -240, title: 'Trans-lunar injection', text: '"You are Go for TLI." The S-IVB fires for 5 minutes 18 seconds: the first humans to leave Earth orbit.', rate: 40, cam: { target: 'a8-csm', dist: 6, phi: 1.3 } },
      { t: '@tli', dt: 1800, title: 'Leaving Earth', text: 'Speed 10.8 km/s. The crew watches Earth shrink to a whole disc in the window — no one had seen that before.', rate: 600, cam: { target: 'earth', dist: 6, phi: 1.1 } },
      { t: '@tli', dt: 7200, title: 'Coast', text: 'Three days of coasting. Earth\'s gravity slows the spacecraft from 10.8 km/s to under 1 km/s before the Moon\'s pull takes over.', rate: 9000, cam: { target: 'earth', dist: 90, phi: 0.35 } },
      { t: '1968-12-24T08:30:00Z', title: 'Approaching the Moon', text: 'The Moon fills the windows; the spacecraft swings behind it, losing contact with Earth.', rate: 600, cam: { target: 'moon', dist: 6, phi: 1.0 } },
      { t: '1968-12-24T09:55:00Z', title: 'Lunar orbit insertion', text: 'Behind the Moon, out of radio contact, the service propulsion engine fires for 4 minutes 7 seconds. Mission control waits to hear if it worked.', rate: 30, cam: { target: 'a8-csm', dist: 8, phi: 1.2 } },
      { t: '1968-12-24T10:10:00Z', title: 'Ten orbits', text: 'Orbit 110 km above the Moon, once every two hours. The crew photographs landing sites for the missions to come.', rate: 1500, cam: { target: 'a8-csm', km: 1.5, phi: 1.0 } },
      { t: '1968-12-24T16:38:00Z', title: 'Earthrise', text: 'On the fourth orbit Earth rises over the lunar horizon. Anders grabs a colour film magazine: "Oh my God! Look at that picture over there!"', rate: 60, cam: { target: 'a8-csm', km: 0.4, phi: 1.5 } },
      { t: '1968-12-25T02:30:00Z', title: 'Christmas Eve broadcast', text: 'On the ninth orbit the crew reads from the Book of Genesis to the largest television audience in history.', rate: 1500 },
      { t: '1968-12-25T06:07:00Z', title: 'Trans-Earth injection', text: 'Behind the Moon again, the engine fires for 3 minutes 23 seconds. "Please be informed, there is a Santa Claus."', rate: 30, cam: { target: 'a8-csm', dist: 8, phi: 1.2 } },
      { t: '1968-12-25T07:00:00Z', title: 'Homeward', text: 'Two and a half days back to Earth.', rate: 9000, cam: { target: 'earth', dist: 90, phi: 0.35 } },
      { t: '@ei', dt: -1200, title: 'Entry', text: 'The command module separates from the service module and hits the atmosphere at 11 km/s, heat shield first.', rate: 20, cam: { target: 'a8-csm', dist: 8, phi: 1.3 } },
      { t: '@splash', dt: -300, title: 'Splashdown', text: '15:51 UTC, 27 December 1968, in the Pacific before dawn. Recovered by USS Yorktown.', rate: 15 },
    ],
    end: '@splash',
  },

  // ---------------------------------------------------------------- Apollo 11
  {
    id: 'apollo11', name: 'Apollo 11', agency: 'NASA', date: '16–24 Jul 1969', type: 'lunar',
    blurb: 'Armstrong and Aldrin land Eagle in the Sea of Tranquility while Collins orbits in Columbia — the first crewed Moon landing.',
    craft: [
      { id: 'a11-columbia', name: 'Apollo 11 Columbia (CSM)', kind: 'saturnv', sizeKm: 0.1106, window: ['1969-07-16T13:10:00Z', '1969-07-24T17:30:00Z'] },
      { id: 'a11-eagle', name: 'Apollo 11 Eagle (LM)', kind: 'lmfull', sizeKm: 0.0094, window: ['1969-07-20T17:00:00Z', '1969-07-22T02:00:00Z'] },
    ],
    params: {
      launch: { t: '1969-07-16T13:32:00Z', ...KSC_39A, T: 709, h1: 185, az: 72, stand: 0.055 },
      tli: '1969-07-16T16:19:00Z',
      site: { lat: 0.674, lon: 23.473 },
      arrive: { t: '1969-07-19T17:21:50Z', alt: 110 },
      orbit: { tei: '1969-07-22T04:55:42Z' },
      landing: {
        undock: '1969-07-20T17:44:00Z', doi: '1969-07-20T19:08:00Z', pdi: '1969-07-20T20:05:01Z', land: '1969-07-20T20:17:40Z',
        lift: '1969-07-21T17:54:00Z', dock: '1969-07-21T21:35:00Z', jettison: '1969-07-22T00:01:00Z', rangeKm: 480,
      },
      splash: { t: '1969-07-24T16:50:35Z', lat: 13.32, lon: -169.15, eiMin: 15.5, az: 60 },
      ids: { csm: 'a11-columbia', lm: 'a11-eagle' },
      stages: (t) => [...apolloStages(162, 552)(t), [t('undock'), 'csmlm', 0.0204], [t('ei', -15 * M), 'csm', 0.0136], [t('splash', -5 * M), 'cm', 0.0039], [null, 'cmchute', 0.06]],
      burns: (t) => [...apolloBurns(709)(t), [t('arrive', -3 * M), t('arrive', 3 * M), 1], [t('tei', -75 * S), t('tei', 75 * S), 1]],
    },
    events: [
      { t: '1969-07-16T13:31:15Z', title: 'Apollo 11', text: 'Launch Complex 39A, Kennedy Space Center. Neil Armstrong, Buzz Aldrin and Michael Collins sit 110 m up, on top of the Saturn V.', rate: 5, cam: { target: 'a11-columbia', dist: 4.5, phi: 1.42, theta: 0.6 } },
      { t: '1969-07-16T13:32:00Z', title: 'Liftoff', text: '13:32 UTC, 16 July 1969. The five F-1 engines burn 13 tonnes of propellant every second.', rate: 8 },
      { t: '1969-07-16T13:34:42Z', title: 'Staging', text: 'The S-IC separates at 67 km. The S-II\'s five J-2 engines take over and the launch escape tower is jettisoned.', rate: 15, cam: { target: 'a11-columbia', dist: 7, phi: 1.2 } },
      { t: '1969-07-16T13:43:49Z', title: 'Earth parking orbit', text: 'In orbit at 185 km, 11 minutes 49 seconds after launch. One and a half orbits of checks before heading for the Moon.', rate: 360, cam: { target: 'a11-columbia', km: 1.2, phi: 1.1 } },
      { t: '@tli', dt: -240, title: 'Trans-lunar injection', text: 'Over the Pacific, the S-IVB\'s J-2 engine relights for 5 minutes 47 seconds and raises the speed to 10.8 km/s.', rate: 40, cam: { target: 'a11-columbia', dist: 6, phi: 1.3 } },
      { t: '@tli', dt: 2400, title: 'Transposition and docking', text: 'Columbia separates, turns around, docks with Eagle and pulls it out of the S-IVB.', rate: 600, cam: { target: 'earth', dist: 6, phi: 1.1 } },
      { t: '@tli', dt: 7200, title: 'Coast to the Moon', text: 'Three days of coasting, slowly rolling in the "barbecue" mode that keeps the Sun\'s heat even.', rate: 9000, cam: { target: 'earth', dist: 90, phi: 0.35 } },
      { t: '1969-07-19T16:00:00Z', title: 'Approaching the Moon', text: 'The spacecraft passes into the Moon\'s shadow and swings behind it.', rate: 600, cam: { target: 'moon', dist: 6, phi: 1.0 } },
      { t: '1969-07-19T17:17:00Z', title: 'Lunar orbit insertion', text: 'Behind the Moon, out of contact, the service propulsion engine fires for 5 minutes 57 seconds to brake into lunar orbit.', rate: 30, cam: { target: 'a11-columbia', dist: 8, phi: 1.2 } },
      { t: '1969-07-19T17:35:00Z', title: 'Lunar orbit', text: 'Orbiting about 110 km up, once every two hours.', rate: 2000, cam: { target: 'a11-columbia', km: 1.5, phi: 1.0 } },
      { t: '1969-07-20T17:43:00Z', title: 'Undocking', text: '"The Eagle has wings." Armstrong and Aldrin separate the lunar module; Collins stays in Columbia.', rate: 30, cam: { target: 'a11-eagle', dist: 9, phi: 1.2 } },
      { t: '1969-07-20T18:00:00Z', title: 'Descent orbit', text: 'Eagle lowers its orbit to 15 km for the start of the powered descent.', rate: 600 },
      { t: '1969-07-20T20:04:00Z', title: 'Powered descent', text: 'The descent engine lights 480 km uprange of the landing site. Program alarms 1202 and 1201 go off on the way down.', rate: 10, cam: { target: 'a11-eagle', dist: 10, phi: 1.25 } },
      { t: '1969-07-20T20:15:00Z', title: 'Manual landing', text: 'The computer is heading for a boulder field. Armstrong takes over and flies on, looking for a clear spot.', rate: 4, cam: { target: 'a11-eagle', dist: 8, phi: 1.38 } },
      { t: '1969-07-20T20:17:40Z', title: 'The Eagle has landed', text: '20:17:40 UTC. Tranquility Base, 0.67°N 23.47°E, with about 25 seconds of fuel to spare before a mandatory abort.', rate: 60, cam: { target: 'apollo11', dist: 7, phi: 1.3 } },
      { t: '1969-07-21T02:56:15Z', title: 'One small step', text: '"That\'s one small step for [a] man, one giant leap for mankind." Aldrin follows 19 minutes later; they spend 2½ hours outside.', rate: 40, cam: { target: 'apollo11', dist: 5, phi: 1.4 } },
      { t: '1969-07-21T05:15:00Z', title: 'Rest', text: 'After the moonwalk, the crew rests in the cabin before liftoff.', rate: 3000 },
      { t: '1969-07-21T17:53:00Z', title: 'Liftoff from the Moon', text: 'The ascent stage fires, using the descent stage as its launch pad, and climbs to orbit in seven minutes.', rate: 10, cam: { target: 'a11-eagle', dist: 7, phi: 1.3 } },
      { t: '1969-07-21T18:03:00Z', title: 'Rendezvous', text: 'Eagle catches up with Columbia over the next three and a half hours.', rate: 400, cam: { target: 'a11-eagle', km: 0.6, phi: 1.1 } },
      { t: '1969-07-21T21:30:00Z', title: 'Docking', text: 'Columbia and Eagle dock at 21:35 UTC. The crew and 21.5 kg of lunar samples transfer to Columbia.', rate: 20, cam: { target: 'a11-columbia', dist: 9, phi: 1.2 } },
      { t: '1969-07-21T22:00:00Z', title: 'Last orbits', text: 'Eagle\'s ascent stage is cast off. Columbia makes a few more orbits.', rate: 2000 },
      { t: '1969-07-22T04:52:00Z', title: 'Trans-Earth injection', text: 'Behind the Moon, the service propulsion engine fires for 2½ minutes and heads Columbia home.', rate: 30, cam: { target: 'a11-columbia', dist: 8, phi: 1.2 } },
      { t: '1969-07-22T06:00:00Z', title: 'Homeward', text: 'Sixty hours of coasting back to Earth.', rate: 9000, cam: { target: 'earth', dist: 90, phi: 0.35 } },
      { t: '@ei', dt: -1200, title: 'Entry', text: 'The command module separates from the service module and enters the atmosphere at 11 km/s.', rate: 20, cam: { target: 'a11-columbia', dist: 8, phi: 1.3 } },
      { t: '@splash', dt: -300, title: 'Splashdown', text: '16:50 UTC, 24 July 1969, in the Pacific, 24 km from the recovery ship USS Hornet. Mission duration: 8 days, 3 hours, 18 minutes.', rate: 15 },
    ],
    end: '@splash',
  },

  // ---------------------------------------------------------------- Apollo 13
  {
    id: 'apollo13', name: 'Apollo 13', agency: 'NASA', date: '11–17 Apr 1970', type: 'lunar',
    blurb: 'An oxygen tank explodes on the way to the Moon. Lovell, Swigert and Haise loop around the Moon in a free return and use the LM as a lifeboat.',
    craft: [{ id: 'a13-odyssey', name: 'Apollo 13 Odyssey + Aquarius', kind: 'saturnv', sizeKm: 0.1106, window: ['1970-04-11T18:50:00Z', '1970-04-17T18:50:00Z'] }],
    params: {
      launch: { t: '1970-04-11T19:13:00Z', ...KSC_39A, T: 759, h1: 185, az: 72, stand: 0.055 },
      tli: '1970-04-11T21:51:30Z',
      site: { lat: 0, lon: 0 },
      arrive: { t: '1970-04-15T00:21:00Z', alt: 254, coast: 14 },
      flyby: true,
      depart: { coast: 14 },
      splash: { t: '1970-04-17T18:07:41Z', lat: -21.63, lon: -165.37, eiMin: 13.75, az: 60 },
      ids: { csm: 'a13-odyssey' },
      stages: (t) => [...apolloStages(164, 593)(t), ['1970-04-17T13:14:00Z', 'csmlm', 0.0204], ['1970-04-17T16:43:00Z', 'cmlm', 0.0105], [t('splash', -5 * M), 'cm', 0.0039], [null, 'cmchute', 0.06]],
      burns: (t) => apolloBurns(759)(t),
    },
    events: [
      { t: '1970-04-11T19:12:15Z', title: 'Apollo 13', text: 'Jim Lovell, Jack Swigert and Fred Haise, bound for the Fra Mauro highlands.', rate: 5, cam: { target: 'a13-odyssey', dist: 4.5, phi: 1.42, theta: 0.6 } },
      { t: '1970-04-11T19:13:00Z', title: 'Liftoff', text: '19:13 UTC. During the second stage burn the centre J-2 engine shuts down two minutes early from violent pogo oscillations; the others burn longer to compensate.', rate: 8 },
      { t: '1970-04-11T19:25:39Z', title: 'Earth orbit', text: 'In a 185 km parking orbit.', rate: 360, cam: { target: 'a13-odyssey', km: 1.2, phi: 1.1 } },
      { t: '@tli', dt: -240, title: 'Trans-lunar injection', text: 'The S-IVB sends the stack toward the Moon.', rate: 40, cam: { target: 'a13-odyssey', dist: 6, phi: 1.3 } },
      { t: '@tli', dt: 3600, title: 'Coast', text: 'Odyssey docks with the lunar module Aquarius. The mission is so routine that the networks drop the crew\'s TV broadcast.', rate: 9000, cam: { target: 'earth', dist: 90, phi: 0.35 } },
      { t: '1970-04-14T03:00:00Z', title: '"Houston, we\'ve had a problem"', text: '03:07:53 UTC, 14 April, 321,000 km from Earth. Oxygen tank 2 explodes when Swigert stirs it; tank 1 leaks too. The landing is off.', rate: 30, cam: { target: 'a13-odyssey', dist: 7, phi: 1.2 } },
      { t: '1970-04-14T03:40:00Z', title: 'Lifeboat', text: 'The crew powers down Odyssey and moves into Aquarius, built to support two people for two days, now three people for four.', rate: 6000, cam: { target: 'earth', dist: 90, phi: 0.35 } },
      { t: '1970-04-14T21:00:00Z', title: 'Free return', text: 'Instead of entering lunar orbit, they swing around the Moon and let its gravity send them back toward Earth.', rate: 900, cam: { target: 'moon', dist: 6, phi: 1.0 } },
      { t: '1970-04-15T00:10:00Z', title: 'Farthest from Earth', text: 'Pericynthion 254 km above the far side at 00:21 UTC. At 400,171 km from Earth, the farthest any humans have travelled.', rate: 40, cam: { target: 'a13-odyssey', km: 1.2, phi: 1.3 } },
      { t: '1970-04-15T02:40:00Z', title: 'PC+2 burn', text: 'Two hours after closest approach the LM descent engine fires for 4½ minutes, cutting the trip home by ten hours.', rate: 2000, cam: { target: 'a13-odyssey', dist: 8, phi: 1.2 } },
      { t: '1970-04-15T04:00:00Z', title: 'Cold and carbon dioxide', text: 'The cabin falls to about 3 °C. CO₂ builds up until the crew tapes command-module filters to the LM system with a "mailbox" made of cardboard, plastic bags and tape.', rate: 9000, cam: { target: 'earth', dist: 90, phi: 0.35 } },
      { t: '1970-04-17T13:05:00Z', title: 'Service module jettison', text: 'They see the damage for the first time: an entire panel of the service module blown off.', rate: 60, cam: { target: 'a13-odyssey', dist: 8, phi: 1.2 } },
      { t: '1970-04-17T16:38:00Z', title: 'Farewell, Aquarius', text: 'Odyssey is powered back up and the lifeboat is released an hour before entry.', rate: 60 },
      { t: '@ei', dt: -300, title: 'Entry', text: 'Six minutes of radio blackout, longer than any before.', rate: 15 },
      { t: '@splash', dt: -300, title: 'Splashdown', text: '18:07 UTC, 17 April 1970, South Pacific, 6 km from USS Iwo Jima. "A successful failure."', rate: 15 },
    ],
    end: '@splash',
  },

  // ---------------------------------------------------------------- Apollo 17
  {
    id: 'apollo17', name: 'Apollo 17', agency: 'NASA', date: '7–19 Dec 1972', type: 'lunar',
    blurb: 'The last crewed Moon landing: Cernan and Schmitt explore the Taurus–Littrow valley for three days with the lunar rover.',
    craft: [
      { id: 'a17-america', name: 'Apollo 17 America (CSM)', kind: 'saturnv', sizeKm: 0.1106, window: ['1972-12-07T05:10:00Z', '1972-12-19T20:00:00Z'] },
      { id: 'a17-challenger', name: 'Apollo 17 Challenger (LM)', kind: 'lmfull', sizeKm: 0.0094, window: ['1972-12-11T16:30:00Z', '1972-12-15T07:00:00Z'] },
    ],
    params: {
      launch: { t: '1972-12-07T05:33:00Z', ...KSC_39A, T: 712, h1: 170, az: 91.5, azMin: 70, azMax: 112, stand: 0.055 },
      tli: '1972-12-07T08:48:30Z',
      site: { lat: 20.1911, lon: 30.7723 },
      arrive: { t: '1972-12-10T19:47:23Z', alt: 110 },
      orbit: { tei: '1972-12-16T23:35:09Z' },
      landing: {
        undock: '1972-12-11T17:20:56Z', doi: '1972-12-11T18:55:00Z', pdi: '1972-12-11T19:44:00Z', land: '1972-12-11T19:54:57Z',
        lift: '1972-12-14T22:54:37Z', dock: '1972-12-15T01:10:15Z', jettison: '1972-12-15T04:51:31Z', rangeKm: 460,
      },
      splash: { t: '1972-12-19T19:24:59Z', lat: -17.88, lon: -166.11, eiMin: 14.5, az: 60 },
      ids: { csm: 'a17-america', lm: 'a17-challenger' },
      stages: (t) => [...apolloStages(161, 559)(t), [t('undock'), 'csmlm', 0.0204], [t('ei', -15 * M), 'csm', 0.0136], [t('splash', -5 * M), 'cm', 0.0039], [null, 'cmchute', 0.06]],
      burns: (t) => [...apolloBurns(712)(t), [t('arrive', -3 * M), t('arrive', 3 * M), 1], [t('tei', -70 * S), t('tei', 70 * S), 1]],
    },
    events: [
      { t: '1972-12-07T05:32:15Z', title: 'Apollo 17', text: 'The only night launch of a Saturn V, seen from 800 km away. Gene Cernan, Ron Evans and Harrison Schmitt, the first scientist on the Moon.', rate: 5, cam: { target: 'a17-america', dist: 4.5, phi: 1.42, theta: 0.6 } },
      { t: '1972-12-07T05:33:00Z', title: 'Liftoff', text: '05:33 UTC, after a 2 h 40 min hold.', rate: 8 },
      { t: '1972-12-07T05:44:52Z', title: 'Earth orbit', text: 'Parking orbit at 170 km.', rate: 360, cam: { target: 'a17-america', km: 1.2, phi: 1.1 } },
      { t: '@tli', dt: -240, title: 'Trans-lunar injection', text: 'The S-IVB\'s last burn sends America and Challenger toward the Moon.', rate: 40, cam: { target: 'a17-america', dist: 6, phi: 1.3 } },
      { t: '1972-12-07T10:39:00Z', title: 'The Blue Marble', text: 'About 29,000 km out, with the Sun behind them, the crew photographs a fully lit Earth: AS17-148-22727, one of the most reproduced images ever.', rate: 300, cam: { target: 'earth', dist: 5, phi: 1.3 } },
      { t: '1972-12-07T11:30:00Z', title: 'Coast', text: 'Three days to the Moon.', rate: 9000, cam: { target: 'earth', dist: 90, phi: 0.35 } },
      { t: '1972-12-10T19:43:00Z', title: 'Lunar orbit insertion', text: 'Behind the Moon, America brakes into lunar orbit.', rate: 30, cam: { target: 'a17-america', dist: 8, phi: 1.2 } },
      { t: '1972-12-10T20:00:00Z', title: 'Lunar orbit', text: 'Orbits over the Taurus–Littrow valley, a deep valley on the edge of Mare Serenitatis.', rate: 2500, cam: { target: 'a17-america', km: 1.5, phi: 1.0 } },
      { t: '1972-12-11T17:20:00Z', title: 'Undocking', text: 'Cernan and Schmitt separate Challenger; Ron Evans stays aboard America.', rate: 30, cam: { target: 'a17-challenger', dist: 9, phi: 1.2 } },
      { t: '1972-12-11T17:40:00Z', title: 'Descent orbit', text: 'Down to 15 km for powered descent.', rate: 600 },
      { t: '1972-12-11T19:43:00Z', title: 'Powered descent', text: 'Challenger drops between 2,000 m mountains into the valley.', rate: 10, cam: { target: 'a17-challenger', dist: 10, phi: 1.25 } },
      { t: '1972-12-11T19:54:57Z', title: 'Landing at Taurus–Littrow', text: '19:54:57 UTC, 20.19°N 30.77°E.', rate: 60, cam: { target: 'apollo17', dist: 7, phi: 1.3 } },
      { t: '1972-12-12T01:00:00Z', title: 'Three days on the Moon', text: 'Three moonwalks totalling 22 hours, 35 km driven in the rover, 110 kg of samples, including orange volcanic glass.', rate: 9000, cam: { target: 'lrv17', dist: 9, phi: 1.3 } },
      { t: '1972-12-14T05:30:00Z', title: 'Last words on the Moon', text: 'Cernan: "We leave as we came and, God willing, as we shall return, with peace and hope for all mankind."', rate: 60, cam: { target: 'apollo17', dist: 6, phi: 1.35 } },
      { t: '1972-12-14T22:54:00Z', title: 'Liftoff', text: 'The rover\'s camera, controlled from Houston, tilts up to follow the ascent stage.', rate: 10, cam: { target: 'a17-challenger', dist: 7, phi: 1.3 } },
      { t: '1972-12-14T23:03:00Z', title: 'Rendezvous', text: 'Challenger catches up with America.', rate: 400, cam: { target: 'a17-challenger', km: 0.6, phi: 1.1 } },
      { t: '1972-12-15T01:06:00Z', title: 'Docking', text: 'The crew is reunited.', rate: 20, cam: { target: 'a17-america', dist: 9, phi: 1.2 } },
      { t: '1972-12-15T01:30:00Z', title: 'Orbital science', text: 'Two more days in lunar orbit mapping the Moon with the service module\'s instruments.', rate: 6000 },
      { t: '1972-12-16T23:32:00Z', title: 'Trans-Earth injection', text: 'Behind the Moon, the last time humans leave it.', rate: 30, cam: { target: 'a17-america', dist: 8, phi: 1.2 } },
      { t: '1972-12-17T01:00:00Z', title: 'Homeward', text: 'Evans makes a deep-space spacewalk to retrieve film from the service module on the way home.', rate: 9000, cam: { target: 'earth', dist: 90, phi: 0.35 } },
      { t: '@ei', dt: -1200, title: 'Entry', text: 'Command module separation and entry.', rate: 20, cam: { target: 'a17-america', dist: 8, phi: 1.3 } },
      { t: '@splash', dt: -300, title: 'Splashdown', text: '19:24 UTC, 19 December 1972, near American Samoa. The end of the Apollo lunar programme.', rate: 15 },
    ],
    end: '@splash',
  },

  // ---------------------------------------------------------------- Falcon Heavy / Starman
  {
    id: 'falconheavy', name: 'Falcon Heavy test flight', agency: 'SpaceX', date: '6 Feb 2018', type: 'falconHeavy',
    blurb: 'The first Falcon Heavy flies from pad 39A. Both side boosters land side by side, and a Tesla Roadster with "Starman" heads past Mars\' orbit.',
    craft: [
      { id: 'fh-starman', name: 'Falcon Heavy / Starman', kind: 'falconheavy', sizeKm: 0.0702, window: ['2018-02-06T20:25:00Z', '2018-02-10T00:00:00Z'] },
      { id: 'fh-side1', name: 'Falcon Heavy side booster B1023', kind: 'sidebooster', sizeKm: 0.047, window: ['2018-02-06T20:25:00Z', '2018-02-06T22:00:00Z'] },
      { id: 'fh-side2', name: 'Falcon Heavy side booster B1025', kind: 'sidebooster', sizeKm: 0.047, window: ['2018-02-06T20:25:00Z', '2018-02-06T22:00:00Z'] },
    ],
    params: {
      launch: { t: '2018-02-06T20:45:00Z', ...KSC_39A, T: 510, h1: 180, az: 90, stand: 0.035 },
      escape: '2018-02-07T02:30:00Z', vinf: 3.4, end: '2018-02-10T00:00:00Z',
      boosters: { sep: 149, land: 478, apogee: 105, sites: [['fh-side1', { lat: 28.48583, lon: -80.54444 }], ['fh-side2', { lat: 28.48577, lon: -80.54278 }]] },
      ids: { stack: 'fh-starman' },
      stages: (t) => [[t('launch', 149 * S), 'falconheavy', 0.0702], [t('launch', 184 * S), 'f9fairing', 0.0702], [t('launch', 224 * S), 'f9upper', 0.026], [null, 'f9roadster', 0.0152]],
      burns: (t) => [[t('launch', -3 * S), t('launch', 184 * S), 0], [t('launch', 192 * S), t('launch', 510 * S), 1], [t('escape', -2.5 * M), t('escape', 2.5 * M), 1]],
    },
    events: [
      { t: '2018-02-06T20:44:15Z', title: 'Falcon Heavy', text: 'Launch Complex 39A, the pad Apollo 11 left from. Three Falcon 9 cores strapped together, 27 Merlin engines.', rate: 5, cam: { target: 'fh-starman', dist: 4.5, phi: 1.42, theta: 0.8 } },
      { t: '2018-02-06T20:45:00Z', title: 'Liftoff', text: '20:45 UTC. 2,300 tonnes of thrust — at the time the most powerful rocket flying.', rate: 6 },
      { t: '2018-02-06T20:47:29Z', title: 'Booster separation', text: 'The two side boosters separate and flip around for the boostback burn.', rate: 6, cam: { target: 'fh-side1', dist: 9, phi: 1.2 } },
      { t: '2018-02-06T20:52:00Z', title: 'Landing burn', text: 'Both boosters fall back toward Cape Canaveral.', rate: 4, cam: { target: 'fh-side1', dist: 8, phi: 1.42 } },
      { t: '2018-02-06T20:52:58Z', title: 'Double landing', text: 'B1023 and B1025 touch down on Landing Zones 1 and 2 within seconds of each other. The centre core misses its drone ship.', rate: 20, cam: { target: 'fh-side2', dist: 12, phi: 1.35 } },
      { t: '2018-02-06T20:53:30Z', title: 'Second stage', text: 'The upper stage carries Elon Musk\'s cherry-red Tesla Roadster, with a mannequin in a SpaceX suit at the wheel, playing "Space Oddity".', rate: 20, cam: { target: 'fh-starman', dist: 6, phi: 1.2 } },
      { t: '2018-02-06T20:53:40Z', title: 'Coast', text: 'A six-hour coast through the Van Allen belts to demonstrate a long coast for military payloads.', rate: 900, cam: { target: 'fh-starman', km: 0.5, phi: 1.1 } },
      { t: '@escape', dt: -300, title: 'Escape burn', text: 'The third burn of the upper stage sends the Roadster out of Earth orbit.', rate: 30, cam: { target: 'fh-starman', dist: 6, phi: 1.2 } },
      { t: '@escape', dt: 600, title: '"Don\'t panic!"', text: 'Starman leaves Earth at 3.4 km/s faster than escape velocity, onto a heliocentric orbit from 0.99 to 1.71 AU that crosses the orbit of Mars.', rate: 6000, cam: { target: 'earth', dist: 30, phi: 0.9 } },
      { t: '2018-02-08T12:00:00Z', title: 'Heliocentric orbit', text: 'After the replay, the Roadster continues on its orbit around the Sun in the main simulation.', rate: 20000, cam: { target: 'earth', dist: 150, phi: 0.6 } },
    ],
    end: '2018-02-09T23:00:00Z',
  },

  // ---------------------------------------------------------------- Crew Dragon Demo-2
  {
    id: 'demo2', name: 'Crew Dragon Demo-2', agency: 'SpaceX / NASA', date: '30 May – 2 Aug 2020', type: 'crewDragon',
    blurb: 'Bob Behnken and Doug Hurley fly Dragon Endeavour to the ISS: the first crewed orbital flight from the US since 2011, and SpaceX\'s first with a crew.',
    craft: [
      { id: 'demo2-endeavour', name: 'Crew Dragon Endeavour', kind: 'f9dragon', sizeKm: 0.0703, window: ['2020-05-30T19:00:00Z', '2020-08-02T19:30:00Z'] },
      { id: 'demo2-b1058', name: 'Falcon 9 booster B1058', kind: 'booster', sizeKm: 0.047, window: ['2020-05-30T19:00:00Z', '2020-05-30T20:30:00Z'] },
    ],
    params: {
      launch: { t: '2020-05-30T19:22:45Z', ...KSC_39A, T: 720, h1: 210, az: 44.6, stand: 0.035 },
      dock: '2020-05-31T14:16:00Z', undock: '2020-08-01T23:35:00Z', deorbit: '2020-08-02T17:51:47Z',
      splash: { t: '2020-08-02T18:48:06Z', lat: 29.6, lon: -87.3, az: 50, x0: 1800, eiMin: 12 },
      booster: { sep: 156, land: 562, apogee: 128, to: { downrange: 545 } },
      issWindow: ['2020-05-28T00:00:00Z', '2020-08-04T00:00:00Z'],
      ids: { dragon: 'demo2-endeavour', booster: 'demo2-b1058' },
      stages: (t) => [[t('launch', 156 * S), 'f9dragon', 0.0703], [t('launch', 720 * S), 'f9upperd', 0.0217], [t('deorbit', -10 * M), 'dragon', 0.0081], [t('splash', -4.5 * M), 'dragoncap', 0.0047], [null, 'dragonchute', 0.07]],
      burns: (t) => [[t('launch', -3 * S), t('launch', 154 * S), 0], [t('launch', 165 * S), t('launch', 528 * S), 1]],
    },
    events: [
      { t: '2020-05-30T19:22:00Z', title: 'Crew Dragon Demo-2', text: 'Pad 39A again. Bob Behnken and Doug Hurley — Hurley flew the last Space Shuttle mission nine years earlier.', rate: 5, cam: { target: 'demo2-endeavour', dist: 4.5, phi: 1.42, theta: 0.8 } },
      { t: '2020-05-30T19:22:45Z', title: 'Liftoff', text: '"Let\'s light this candle." 19:22 UTC, 30 May 2020.', rate: 6 },
      { t: '2020-05-30T19:25:21Z', title: 'Stage separation', text: 'The first stage separates 2 min 36 s after launch, 80 km up, and coasts toward the drone ship.', rate: 6, cam: { target: 'demo2-b1058', dist: 9, phi: 1.2 } },
      { t: '2020-05-30T19:31:30Z', title: 'Landing', text: 'B1058 lands on "Of Course I Still Love You", 540 km out in the Atlantic. It went on to fly 19 times.', rate: 4, cam: { target: 'demo2-b1058', dist: 8, phi: 1.4 } },
      { t: '2020-05-30T19:32:30Z', title: 'Orbit', text: 'Endeavour separates from the second stage 12 minutes after launch.', rate: 20, cam: { target: 'demo2-endeavour', dist: 6, phi: 1.2 } },
      { t: '2020-05-30T19:36:00Z', title: 'Chasing the station', text: 'A 19-hour chase: a series of burns raises the orbit from 210 to 420 km and closes the gap to the ISS.', rate: 1500, cam: { target: 'demo2-endeavour', km: 0.4, phi: 1.1 } },
      { t: '2020-05-31T13:40:00Z', title: 'Final approach', text: 'The crew tests manual flying, then hands back to the autopilot for the approach to the forward port of Harmony.', rate: 30, cam: { target: 'iss', dist: 4, phi: 1.2 } },
      { t: '2020-05-31T14:16:00Z', title: 'Docking', text: 'Soft capture at 14:16 UTC over northern China. The hatch opens three hours later.', rate: 60 },
      { t: '2020-05-31T15:00:00Z', title: 'Two months at the ISS', text: 'Behnken makes four spacewalks with Chris Cassidy to replace station batteries.', rate: 400000, cam: { target: 'iss', dist: 5, phi: 1.2 } },
      { t: '2020-08-01T23:20:00Z', title: 'Undocking', text: 'Endeavour undocks at 23:35 UTC and backs away.', rate: 60, cam: { target: 'demo2-endeavour', dist: 8, phi: 1.2 } },
      { t: '2020-08-02T00:30:00Z', title: 'Return', text: 'Phasing burns line up the descent with splashdown off Pensacola.', rate: 3000, cam: { target: 'demo2-endeavour', km: 0.4, phi: 1.1 } },
      { t: '2020-08-02T17:40:00Z', title: 'Deorbit', text: 'The trunk is jettisoned and the Draco thrusters fire for 11 minutes.', rate: 60, cam: { target: 'demo2-endeavour', dist: 8, phi: 1.2 } },
      { t: '@ei', dt: -60, title: 'Entry', text: 'Endeavour enters at 7.8 km/s; the heat shield reaches 1,900 °C.', rate: 15 },
      { t: '@splash', dt: -300, title: 'Splashdown', text: '18:48 UTC, 2 August 2020, Gulf of Mexico. The first crewed water landing since Apollo–Soyuz in 1975.', rate: 10 },
    ],
    end: '@splash',
  },

  // ---------------------------------------------------------------- Artemis I
  {
    id: 'artemis1', name: 'Artemis I', agency: 'NASA', date: '16 Nov – 11 Dec 2022', type: 'artemis',
    blurb: 'The first flight of the Space Launch System. Uncrewed Orion flies past the Moon into a distant retrograde orbit and returns with a skip entry.',
    craft: [{ id: 'artemis1-orion', name: 'Artemis I Orion', kind: 'sls', sizeKm: 0.098, window: ['2022-11-16T06:25:00Z', '2022-12-11T18:30:00Z'] }],
    params: {
      launch: { t: '2022-11-16T06:47:44Z', ...KSC_39B, T: 498, h1: 180, az: 80, azMin: 45, azMax: 120, stand: 0.049 },
      tli: '2022-11-16T08:23:00Z',
      flyby1: '2022-11-21T12:44:00Z', droIn: '2022-11-25T21:52:00Z', droOut: '2022-12-01T21:53:00Z', flyby2: '2022-12-05T16:43:00Z',
      dro: { ax: 62000, ay: 90000 },
      splash: { t: '2022-12-11T17:40:30Z', lat: 28.6, lon: -117.8, eiMin: 20, x0: 5000, az: 60 },
      ids: { orion: 'artemis1-orion' },
      stages: (t) => [[t('launch', 132 * S), 'sls', 0.098], [t('launch', 498 * S), 'slscore', 0.098], [t('tli', 0.4 * H), 'icps', 0.0225], [t('ei', -20 * M), 'orion', 0.019], [t('splash', -5 * M), 'orioncm', 0.005], [null, 'orionchute', 0.07]],
      burns: (t) => [[t('launch', -6 * S), t('launch', 498 * S), 0], [t('tli', -9 * M), t('tli', 9 * M), 1], ['2022-11-21T12:43:00Z', '2022-11-21T12:46:00Z', 1], ['2022-11-25T21:52:00Z', '2022-11-25T21:53:30Z', 1], ['2022-12-01T21:53:00Z', '2022-12-01T21:54:45Z', 1], ['2022-12-05T16:43:00Z', '2022-12-05T16:46:30Z', 1]],
    },
    events: [
      { t: '2022-11-16T06:47:00Z', title: 'Artemis I', text: 'Launch Complex 39B. The Space Launch System — 98 m tall, 4,000 tonnes of thrust — on its first flight, after scrubs and two hurricanes.', rate: 5, cam: { target: 'artemis1-orion', dist: 4.5, phi: 1.42, theta: 0.8 } },
      { t: '2022-11-16T06:47:44Z', title: 'Liftoff', text: '06:47 UTC. The most powerful rocket to reach orbit at the time.', rate: 6 },
      { t: '2022-11-16T06:49:56Z', title: 'Booster separation', text: 'The two five-segment solid rocket boosters separate after 2 minutes 12 seconds.', rate: 10, cam: { target: 'artemis1-orion', dist: 7, phi: 1.2 } },
      { t: '2022-11-16T06:56:00Z', title: 'Core stage cutoff', text: 'The core stage\'s four RS-25 engines — flown on Space Shuttles — shut down; the Interim Cryogenic Propulsion Stage takes over.', rate: 30 },
      { t: '@tli', dt: -600, title: 'Trans-lunar injection', text: 'The ICPS fires for 18 minutes and sends Orion toward the Moon.', rate: 60, cam: { target: 'artemis1-orion', dist: 6, phi: 1.3 } },
      { t: '@tli', dt: 2400, title: 'Outbound', text: 'Orion deploys its four solar wings. Five days to the Moon.', rate: 12000, cam: { target: 'earth', dist: 90, phi: 0.35 } },
      { t: '2022-11-21T11:30:00Z', title: 'Outbound powered flyby', text: 'Orion passes 130 km above the far side and fires its main engine — a refurbished Space Shuttle OMS engine — to head for a distant retrograde orbit.', rate: 300, cam: { target: 'artemis1-orion', km: 1.5, phi: 1.2 } },
      { t: '2022-11-21T14:00:00Z', title: 'To the distant retrograde orbit', text: 'A wide, stable orbit tens of thousands of kilometres beyond the Moon, travelling opposite to the Moon\'s motion around Earth.', rate: 12000, cam: { target: 'moon', dist: 90, phi: 0.3 } },
      { t: '2022-11-28T21:00:00Z', title: 'Farthest', text: '432,210 km from Earth — the farthest any spacecraft built to carry humans has been.', rate: 12000 },
      { t: '2022-12-01T21:50:00Z', title: 'Leaving the DRO', text: 'A 105-second burn starts the trip back toward the Moon.', rate: 12000 },
      { t: '2022-12-05T15:30:00Z', title: 'Return powered flyby', text: '127 km above the Moon, with a 3½-minute burn to aim for Earth.', rate: 300, cam: { target: 'artemis1-orion', km: 1.5, phi: 1.2 } },
      { t: '2022-12-05T18:00:00Z', title: 'Homeward', text: 'Six days back to Earth.', rate: 12000, cam: { target: 'earth', dist: 90, phi: 0.35 } },
      { t: '@ei', dt: -1500, title: 'Skip entry', text: 'The crew module separates and enters at 11 km/s, dips into the atmosphere, skips out and re-enters to spread the heating.', rate: 30, cam: { target: 'artemis1-orion', dist: 8, phi: 1.3 } },
      { t: '@splash', dt: -300, title: 'Splashdown', text: '17:40 UTC, 11 December 2022, in the Pacific off Baja California — 50 years to the day after Apollo 17 landed on the Moon.', rate: 15 },
    ],
    end: '@splash',
  },

  // ---------------------------------------------------------------- Perseverance landing
  {
    id: 'perseverance', name: 'Perseverance landing', agency: 'NASA / JPL', date: '18 Feb 2021', type: 'marsLanding',
    blurb: 'Seven minutes of terror: entry, parachute and sky crane put a one-tonne rover in Jezero crater.',
    craft: [{ id: 'm2020-edl', name: 'Mars 2020 entry vehicle', kind: 'aeroshell', sizeKm: 0.0045, window: ['2021-02-17T12:00:00Z', '2021-02-18T20:50:00Z'] }],
    params: {
      entry: '2021-02-18T20:36:40Z', land: '2021-02-18T20:43:40Z', lat: 18.4447, lon: 77.4508, az: 95, x0: 640, vinf: 2.65,
      // altitude profile, [seconds after entry interface, km]: peak heating, chute, heat-shield drop, powered descent, sky crane
      hKnots: [[0, 125], [80, 46], [170, 20], [240, 11], [262, 8], [350, 2.1], [400, 0.02], [420, 0]],
      ids: { edl: 'm2020-edl' },
      stages: (t) => [[t('entry', 240 * S), 'aeroshell', 0.0045], [t('entry', 350 * S), 'chute', 0.047], [null, 'skycrane', 0.0095]],
      burns: (t) => [[t('entry', 352 * S), t('land', 2 * S), 0]],
    },
    events: [
      { t: '2021-02-18T19:30:00Z', title: 'Arrival at Mars', text: 'After 203 days and 470 million km, Mars 2020 approaches at 2.65 km/s faster than escape. Times are at Mars; radio signals take 11 minutes 22 seconds to reach Earth.', rate: 120, cam: { target: 'm2020-edl', km: 0.3, phi: 1.2 } },
      { t: '2021-02-18T20:26:00Z', title: 'Cruise stage separation', text: 'The cruise stage is released; the aeroshell turns its heat shield forward.', rate: 30, cam: { target: 'm2020-edl', dist: 8, phi: 1.3 } },
      { t: '2021-02-18T20:36:40Z', title: 'Entry', text: '125 km up at 5.4 km/s. The heat shield reaches 1,300 °C; small weights are ejected so the capsule can steer with lift.', rate: 4, cam: { target: 'm2020-edl', dist: 9, phi: 1.3 } },
      { t: '2021-02-18T20:40:40Z', title: 'Parachute', text: 'At 11 km and 1,500 km/h a 21.5 m supersonic parachute opens. Terrain-relative navigation compares camera images with an onboard map.', rate: 3, cam: { target: 'm2020-edl', dist: 3, phi: 1.35 } },
      { t: '2021-02-18T20:42:30Z', title: 'Powered descent', text: 'At 2.1 km the descent stage drops free of the backshell and fires eight engines, diverting to the safe spot the navigation chose.', rate: 2, cam: { target: 'm2020-edl', dist: 8, phi: 1.4 } },
      { t: '2021-02-18T20:43:20Z', title: 'Sky crane', text: '20 m up, the rover is lowered on three 7.6 m nylon cords and its wheels unfold.', rate: 1, cam: { target: 'm2020-edl', dist: 6, phi: 1.45 } },
      { t: '2021-02-18T20:43:40Z', title: 'Touchdown confirmed', text: 'Perseverance is on the floor of Jezero crater, an ancient lake bed 45 km wide. The descent stage flies off to crash a safe distance away.', rate: 5, cam: { target: 'm2020-edl', dist: 7, phi: 1.3 } },
    ],
    end: '2021-02-18T20:45:00Z',
  },

  // ---------------------------------------------------------------- script-only replays of existing trajectories
  {
    id: 'voyager2', name: 'Voyager 2 Grand Tour', agency: 'NASA / JPL', date: '1977 – 1989', type: 'script',
    blurb: 'The only spacecraft to visit all four giant planets, using a planetary alignment that comes once every 175 years.',
    events: [
      { t: '1977-08-20T15:00:00Z', title: 'Launch', text: '20 August 1977, on a Titan IIIE-Centaur, two weeks before Voyager 1.', rate: 3e6, cam: { target: 'voyager2', km: 3e7, phi: 0.6 } },
      { t: '1979-06-25T00:00:00Z', title: 'Jupiter', text: 'Closest approach 9 July 1979 at 570,000 km. Voyager 2 sees Io\'s volcanoes still erupting and Jupiter\'s faint ring.', rate: 60000, cam: { target: 'jupiter', dist: 25, phi: 1.1 } },
      { t: '1979-07-25T00:00:00Z', title: 'On to Saturn', text: 'Jupiter\'s gravity bends the path toward Saturn.', rate: 3e6, cam: { target: 'voyager2', km: 3e8, phi: 0.5 } },
      { t: '1981-08-12T00:00:00Z', title: 'Saturn', text: 'Closest approach 26 August 1981 at 101,000 km above the cloud tops. Thousands of ringlets and spokes in the rings.', rate: 60000, cam: { target: 'saturn', dist: 25, phi: 1.2 } },
      { t: '1981-09-10T00:00:00Z', title: 'On to Uranus', text: 'A gravity assist that only works because Voyager 1 already covered Titan.', rate: 4e6, cam: { target: 'voyager2', km: 6e8, phi: 0.5 } },
      { t: '1986-01-14T00:00:00Z', title: 'Uranus', text: '24 January 1986: the only visit. Ten new moons, two new rings and a magnetic field tilted 59°.', rate: 30000, cam: { target: 'uranus', dist: 25, phi: 1.0 } },
      { t: '1986-02-05T00:00:00Z', title: 'On to Neptune', text: 'Three and a half more years.', rate: 4e6, cam: { target: 'voyager2', km: 6e8, phi: 0.5 } },
      { t: '1989-08-15T00:00:00Z', title: 'Neptune', text: '25 August 1989, 4,950 km above the north pole: the Great Dark Spot, 2,000 km/h winds, and nitrogen geysers on Triton.', rate: 30000, cam: { target: 'neptune', dist: 25, phi: 1.1 } },
      { t: '1989-09-10T00:00:00Z', title: 'Interstellar mission', text: 'Voyager 2 leaves the planets behind, heading south of the ecliptic.', rate: 2e7, cam: { target: 'sun', km: 6e9, phi: 0.9 } },
      { t: '2018-11-05T00:00:00Z', title: 'Interstellar space', text: 'On 5 November 2018, 119 AU from the Sun, Voyager 2 crosses the heliopause into interstellar space.', rate: 2e6, cam: { target: 'voyager2', km: 1e9, phi: 0.7 } },
    ],
    end: '2019-01-01T00:00:00Z',
  },
  {
    id: 'newhorizons', name: 'New Horizons at Pluto', agency: 'NASA / JHUAPL', date: '2006 – 2019', type: 'script',
    blurb: 'The fastest launch ever, a Jupiter gravity assist, then the first look at Pluto and a Kuiper belt object.',
    events: [
      { t: '2006-01-19T19:00:00Z', title: 'Launch', text: '19 January 2006 on an Atlas V. Leaving Earth at 16.3 km/s, it passes the Moon\'s orbit in nine hours.', rate: 2e6, cam: { target: 'newhorizons', km: 3e7, phi: 0.6 } },
      { t: '2007-02-18T00:00:00Z', title: 'Jupiter gravity assist', text: '28 February 2007, 2.3 million km from Jupiter: 4 km/s gained, three years cut off the trip.', rate: 60000, cam: { target: 'jupiter', dist: 40, phi: 1.1 } },
      { t: '2007-03-15T00:00:00Z', title: 'Hibernation', text: 'Eight years of cruise, mostly asleep.', rate: 1e7, cam: { target: 'sun', km: 5e9, phi: 0.8 } },
      { t: '2015-07-01T00:00:00Z', title: 'Pluto approach', text: 'Pluto grows from a dot into a world with a heart-shaped plain of nitrogen ice: Sputnik Planitia.', rate: 40000, cam: { target: 'pluto', dist: 20, phi: 1.1 } },
      { t: '2015-07-14T11:20:00Z', title: 'Pluto flyby', text: '14 July 2015, 11:49 UTC, 12,500 km from the surface at 14 km/s — too fast to stop. The data take 16 months to download.', rate: 600, cam: { target: 'pluto', dist: 8, phi: 1.2 } },
      { t: '2015-07-16T00:00:00Z', title: 'Into the Kuiper belt', text: 'A small course change aims the spacecraft at a Kuiper belt object found by Hubble.', rate: 1e7, cam: { target: 'newhorizons', km: 3e9, phi: 0.6 } },
      { t: '2018-12-25T00:00:00Z', title: 'Arrokoth', text: '1 January 2019, 05:33 UTC: a 36 km contact binary, the most distant object ever explored, 6.6 billion km from Earth.', rate: 30000, cam: { target: 'arrokoth', dist: 30, phi: 1.1 } },
    ],
    end: '2019-01-05T00:00:00Z',
  },
];

// all replays, in historical order
export const MISSIONS = [...BASE_MISSIONS, ...CHAIN_MISSIONS].sort((a, b) => (a.events[0].t < b.events[0].t ? -1 : 1));
