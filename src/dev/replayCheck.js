// Dev-only regression check for the mission replays: samples every craft's reconstructed track and
// reports accelerations that are not explained by an engine burn (velocity kinks at segment joins),
// craft below the ground, and camera cues that point at missing or invisible craft.
// Run in the browser console: await checkReplays()  (or checkReplays('apollo11'))
import { v3 } from '../astro/core.js';
import { MISSIONS } from '../data/missions.js';

const SEC = 1 / 86400;

export async function checkReplays(app, only = null, { maxG = 6 } = {}) {
  const sys = app.system;
  const report = [];
  for (const m of MISSIONS) {
    if (only && m.id !== only) continue;
    const r = { id: m.id, issues: [], stats: {} };
    report.push(r);
    let built;
    try { built = m.craft ? sys.missionBuild(m) : null; } catch (e) { r.issues.push(`build failed: ${e.message}`); continue; }
    // camera cues and event times
    app.replay.resolve(m);
    for (const e of m._events) {
      if (!isFinite(e.jd)) r.issues.push(`event "${e.title}" has no valid time`);
      if (!e.cam) continue;
      const b = sys.get(e.cam.target);
      if (!b) { r.issues.push(`event "${e.title}": camera target ${e.cam.target} missing`); continue; }
      if (b.visibleAt && !b.visibleAt(e.jd)) r.issues.push(`event "${e.title}": ${e.cam.target} not visible then`);
    }
    if (!built) continue;
    for (const [id, c] of Object.entries(built.craft)) {
      const tr = c.craft.track, base = sys.get(tr.base);
      const burning = (t) => c.burns.some(([a, b]) => t >= a - 5 * SEC && t <= b + 5 * SEC);
      const hidden = (t) => (c.hidden || []).some(([a, b]) => t >= a && t <= b);
      // samples: the track's own sample times plus 2 s steps around every segment join
      const ts = new Set(tr.sampleTimes());
      for (const s of tr.segs) for (const j of [s.t0, s.t1]) for (let k = -120; k <= 120; k++) ts.add(j + k * 2 * SEC);
      const times = [...ts].filter((t) => t >= tr.t0 && t <= tr.t1).sort((a, b) => a - b);
      const vel = (t) => v3.scale(v3.sub(tr.pos(t + SEC), tr.pos(t - SEC)), 0.5);
      let worst = { a: 0 }, minAlt = { h: Infinity }, maxV = 0;
      const moon = sys.get('moon');
      for (const t of times) {
        if (hidden(t)) continue;
        const v = vel(t);
        const a = (v3.len(v3.sub(vel(t + 2 * SEC), vel(t - 2 * SEC))) / 4) * 1000; // m/s²
        maxV = Math.max(maxV, v3.len(v));
        const g = tr.pos(t);
        let h = v3.len(g) - base.radiusKm;
        const lim = (h < 130 && base.atmosphere !== false ? 10 : maxG) * 9.81; // aerobraking in the atmosphere
        if (!burning(t) && a > lim && a > worst.a) worst = { a, t };
        if (base.id === 'earth') h = Math.min(h, v3.len(v3.sub(g, moon.state(t).local)) - moon.radiusKm);
        if (h < minAlt.h) minAlt = { h, t };
      }
      r.stats[id] = { maxV: +maxV.toFixed(2), minAltKm: +minAlt.h.toFixed(3), worstUnpoweredG: +(worst.a / 9.81).toFixed(1) };
      if (worst.a) r.issues.push(`${id}: ${(worst.a / 9.81).toFixed(1)} g with engines off at ${iso(worst.t)}`);
      if (minAlt.h < -0.05) r.issues.push(`${id}: ${(-minAlt.h).toFixed(2)} km below ground at ${iso(minAlt.t)}`);
    }
  }
  return report;
}

function iso(jd) { return new Date((jd - 2440587.5) * 86400000).toISOString().slice(0, 19) + 'Z'; }
