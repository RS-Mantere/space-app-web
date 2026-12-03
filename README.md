<<<<<<< HEAD
# Solar System Simulator

A 3D, real-date simulation of the Solar System that runs in the browser (Three.js + Vite).

```
npm install
npm run dev        # http://localhost:5173
npm run build      # static build in dist/ (npm run preview to serve it)
```

## What's simulated

| Layer | Source / model |
|---|---|
| Sun, 8 planets, Pluto | JPL Keplerian elements with secular rates (accurate 1800–2050); IAU rotation models |
| ~120 moons | Mean orbital elements; Moon from a truncated Meeus lunar theory; Galilean moons phased from Meeus |
| Dwarf planets, asteroids, comets, interstellar objects | Heliocentric elements (approximate phases, calibrated to known oppositions/encounters) |
| Asteroid belt, Hildas, Trojans, NEAs, Kuiper belt, scattered disk | ~70,000 particles with real Keplerian elements, propagated on the GPU |
| Oort cloud | Static particle shell (toggle) |
| Earth satellites | Every active satellite + major debris clouds from CelesTrak, propagated on the GPU (Kepler + J2). Synthetic fallback when offline |
| Deep-space probes | **Real NASA/JPL Horizons trajectories** for Cassini, Juno, Galileo, Voyager 1/2, Pioneer 10/11, New Horizons, Rosetta, OSIRIS-REx/APEX, DART, Dawn, MESSENGER, Parker, Lucy, JUICE and Europa Clipper (planet- and comet-centred around flybys and orbital tours) |
| ~55 other spacecraft | Reconstructed trajectories through the real flyby dates, orbits around their targets, Lagrange-point halo orbits |
| Sky | 5,044 stars to magnitude 6 (Yale Bright Star Catalogue) with true colours, IAU constellation figures and names, a galactic Milky Way |
| ~45 rovers & landers | Placed at real landing coordinates on rotating bodies (Mars, Moon, Venus, Titan, comet 67P, Eros) |

Scale slider blends between **true scale** (real sizes and distances) and a **readable** compressed scale.
A floating origin keeps double precision, so you can zoom from 170 AU (Voyager 1) down to a rover's wheels.

Rendering cost scales with what is on screen: spheres pick a level of detail from their pixel size,
sub-pixel models are skipped, models are merged into one draw call per material, resolution adapts
to frame time, and frames are skipped while paused and idle. Close to a surface, a geometrically
spaced ground patch (millimetre-fine under the camera or the focused rover) replaces the coarse
sphere, so landers stand exactly on the ground and cast sun-projected shadows.

Controls: drag to orbit, scroll to zoom, click a label to fly there, `Space` pause, `+`/`-` speed,
`N` now, `S` scale, `L` labels, `O` orbits, `M` missions, `B` orbit lab, `K` sky tonight, `T` tours,
`G` eye-level view from a rover, `R` record video, `Esc` back out, `H` help. Deep links: `/#perseverance`;
**Share** copies a link with the full view state (time, target, camera, scale, layers, replay).

## Learning tools

- **Orbit lab** (`B`): your own spacecraft around Earth on an exact two-body Kepler orbit. Drag the orange burn
  marker along the orbit, dial in prograde / normal / radial Δv and compare the orbit before and after; presets
  for circularising, Hohmann transfer to GEO, raising apoapsis to the Moon, deorbiting, plane changes and escape.
- **What's up tonight** (`K`): planets and the Moon above your horizon during the coming night (altitude,
  direction, brightness, Moon phase) and visible ISS passes over the next three days from the live TLE.
  Your location (if you allow it) stays in the browser.
- **Guided tours** (`T`): narrated camera tours — the planets, the true scale of space, robots on other worlds,
  real deep-space trajectories (Voyager 2 at Neptune, Cassini's Grand Finale, New Horizons, DART) and eclipses.
- **Video export** (`R`): records the canvas to a WebM file.

Real trajectories are fetched once with `node --use-system-ca scripts/fetchEphem.mjs` (writes `public/ephem/`,
which the app lazy-loads); without them the reconstructed paths are used.

## Mission replays

Press **Missions** (or **M**) to watch a reconstructed historic flight: Apollo 8, 11, 13 and 17, the Falcon Heavy
test flight, Crew Dragon Demo-2, Artemis I, the Perseverance landing, Voyager 2's Grand Tour and New Horizons at Pluto.
The player drives the clock, the time rate and the camera through each mission's events with captions; use the
timeline or ⏮ / ⏭ to jump between events, and **Exit** (or **Esc**) to keep exploring from that moment.

Trajectories are patched-conic reconstructions built around the real event times (launch, TLI, lunar orbit insertion,
landing, docking, entry, splashdown): ascent and entry profiles flown over the rotating planet, Kepler-timed transfer
conics, Moon-centred hyperbolas and circular parking orbits. Vehicles change shape as stages are dropped and show
engine plumes during burns. Landings put the lander within metres of the real sites. They are illustrative, not
flight-dynamics data. Further replays are built from reusable legs (launch, burn, rendezvous, dock/undock,
deorbit, entry, booster landing, TLI, lunar landing/ascent, Earth return) in `src/sim/blocks.js`: Gemini 4,
Apollo–Soyuz, STS-125 (Hubble servicing), the Falcon 9 ORBCOMM-2 booster landing, Starship flight 5,
Chandrayaan-3 and Chang'e 5. Returns from the Moon use Lambert arcs and exact Kepler propagation, entries match
the arriving flight-path angle, and a dev check (`await checkReplays()` in the console) flags unpowered
accelerations, craft below ground and broken camera cues.

During atmospheric flight the info panel shows air speed, Mach number and dynamic pressure; rockets grow a
vapour collar through Mach 1 and entering capsules glow inside a plasma sheath scaled by Sutton–Graves heating.

## Graphics

- **Photo maps** for the planets, the Moon, Europa, Callisto, Enceladus, Triton, Pluto, Ceres and Vesta,
  loaded at runtime (~6 MB; 8k Mars/Jupiter/Saturn maps are fetched only when you get close).
  Procedural detail takes over below the map resolution, down to metre scale.
- **Irregular small bodies**: shape models for Ryugu/Bennu/Didymos (spinning tops), 67P and Arrokoth
  (contact binaries), Eros, Ida, Phobos (with Stickney), Vesta (Rheasilvia) and seeded lumpy shapes for
  every other small body; boulder fields on rubble piles and comet nuclei.
- **Comets**: 1/ρ coma with a green gas halo and sunward jets, straight blue ion tail with streamers,
  curved dust fan in the orbit plane; sizes in km from per-comet activity and distance from the Sun.
- **Atmospheres**: ray-marched Rayleigh + Mie scattering shells (Earth, Mars, Venus, Titan, Pluto, Uranus,
  Neptune), including the sky seen from the surface (butterscotch Mars, orange Titan).
- **HDR**: half-float rendering, bloom, PBR Neutral tone mapping.
- **Spacecraft**: crinkled MLI foil, solar-cell textures, parabolic dishes, segmented wings.
- **Shadows**: moon and planet shadows (eclipses, shadow transits), Saturn's ring shadow on the globe and the
  globe's shadow on the rings; spacecraft and rovers go dark in a planet's shadow (orbital night, sunset).

Accessibility: everything is keyboard-operable (object list, panels, tours), focus is visible, the layout
adapts to phones (bottom sheets, touch-sized buttons) and "reduce motion" shortens camera flights.

Credits: planet maps © [Solar System Scope](https://www.solarsystemscope.com/textures/) (CC BY 4.0);
star catalogue and constellation lines from [d3-celestial](https://github.com/ofrohn/d3-celestial) (BSD-3);
spacecraft trajectories from [JPL Horizons](https://ssd.jpl.nasa.gov/horizons/);
moon and dwarf-planet mosaics NASA/JPL/USGS via Wikimedia Commons; Earth maps from the three.js examples.
=======
