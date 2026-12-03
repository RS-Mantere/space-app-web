// Fetches real spacecraft trajectories from JPL Horizons and writes compact, adaptively thinned
// state-vector tables to public/ephem/<id>.json (lazy-loaded by the app).
//
//   node --use-system-ca scripts/fetchEphem.mjs            (all craft)
//   node --use-system-ca scripts/fetchEphem.mjs cassini    (one craft)
//
// Each craft is split into segments with their own centre body: heliocentric cruise, plus
// planet-/comet-centred windows around flybys and orbital tours, so close passes stay exact even
// though the app's own planet ephemerides differ slightly from JPL's. Vectors are ecliptic J2000.
// Samples are thinned until cubic Hermite interpolation reproduces the dropped samples to within
// ~1e-5 of the distance from the centre body.
import { writeFileSync, mkdirSync } from 'node:fs';

const API = 'https://ssd.jpl.nasa.gov/api/horizons.api';
const CENTRE = {
  sun: '500@10', mercury: '500@199', venus: '500@299', earth: '500@399', mars: '500@499', jupiter: '500@599',
  saturn: '500@699', uranus: '500@799', neptune: '500@899', pluto: '500@999', moon: '500@301',
  vesta: '500@2000004', ceres: '500@2000001', bennu: '500@2101955', didymos: '500@20065803',
  '67p': '500@1000012', arrokoth: '500@2486958',
};

// enc: [centre, from, to, step] windows; everything else is heliocentric at `helio` step
const CRAFT = {
  cassini: { cmd: '-82', span: ['1997-10-15T12:00', '2017-09-15T10:30'], helio: '1d', enc: [
    ['venus', '1998-04-24', '1998-04-28', '10m'], ['venus', '1999-06-22', '1999-06-26', '10m'], ['earth', '1999-08-16', '1999-08-20', '5m'],
    ['jupiter', '2000-12-10', '2001-01-20', '2h'], ['saturn', '2004-05-01', '2017-09-15T10:30', '1h']] },
  juno: { cmd: '-61', span: ['2011-08-05T18:00', '2030-01-01'], helio: '1d', enc: [
    ['earth', '2013-10-07', '2013-10-11', '5m'], ['jupiter', '2016-05-25', '2030-01-01', '1h']] },
  rosetta: { cmd: '-226', span: ['2004-03-02T08:00', '2016-09-30T10:00'], helio: '1d', enc: [
    ['earth', '2005-03-02', '2005-03-06', '5m'], ['mars', '2007-02-23', '2007-02-27', '5m'], ['earth', '2007-11-11', '2007-11-15', '5m'],
    ['earth', '2009-11-11', '2009-11-15', '5m'], ['67p', '2014-07-01', '2016-09-30T10:00', '1h']] },
  osirisapex: { cmd: '-64', span: ['2016-09-09', '2029-06-01'], helio: '1d', enc: [
    ['earth', '2017-09-20', '2017-09-24', '5m'], ['bennu', '2018-11-20', '2021-05-12', '1h'], ['earth', '2023-09-22', '2023-09-26', '5m'],
    ['earth', '2025-09-21', '2025-09-25', '5m']] },
  dart: { cmd: '-135', span: ['2021-11-24T07:00', '2022-09-26T23:20'], helio: '1d', enc: [
    ['didymos', '2022-09-24', '2022-09-26T23:20', '1m']] },
  voyager1: { cmd: '-31', span: ['1977-09-05T13:00', '2040-01-01'], helio: '2d', enc: [
    ['jupiter', '1979-02-25', '1979-03-15', '20m'], ['saturn', '1980-11-05', '1980-11-20', '20m']] },
  voyager2: { cmd: '-32', span: ['1977-08-20T15:00', '2040-01-01'], helio: '2d', enc: [
    ['jupiter', '1979-06-30', '1979-07-20', '20m'], ['saturn', '1981-08-18', '1981-09-02', '20m'],
    ['uranus', '1986-01-20', '1986-01-29', '10m'], ['neptune', '1989-08-20', '1989-08-30', '10m']] },
  newhorizons: { cmd: '-98', span: ['2006-01-19T20:00', '2040-01-01'], helio: '2d', enc: [
    ['jupiter', '2007-02-20', '2007-03-08', '20m'], ['pluto', '2015-07-10', '2015-07-18', '5m'], ['arrokoth', '2018-12-30', '2019-01-03', '2m']] },
  galileo: { cmd: '-77', span: ['1989-10-19', '2003-09-21T18:50'], helio: '1d', enc: [
    ['venus', '1990-02-08', '1990-02-12', '10m'], ['earth', '1990-12-06', '1990-12-10', '5m'], ['earth', '1992-12-06', '1992-12-10', '5m'],
    ['jupiter', '1995-11-15', '2003-09-21T18:50', '1h']] },
  parker: { cmd: '-96', span: ['2018-08-12T08:00', '2030-01-01'], helio: '6h', enc: [] },
  messenger: { cmd: '-236', span: ['2004-08-03T07:00', '2015-04-30T19:00'], helio: '1d', enc: [
    ['earth', '2005-07-31', '2005-08-04', '5m'], ['venus', '2006-10-22', '2006-10-26', '10m'], ['venus', '2007-06-03', '2007-06-07', '10m'],
    ['mercury', '2008-01-12', '2008-01-16', '5m'], ['mercury', '2008-10-04', '2008-10-08', '5m'], ['mercury', '2009-09-27', '2009-10-01', '5m'],
    ['mercury', '2011-03-10', '2015-04-30T19:00', '1h']] },
  dawn: { cmd: '-203', span: ['2007-09-27T12:00', '2018-10-31'], helio: '1d', enc: [
    ['mars', '2009-02-15', '2009-02-19', '10m'], ['vesta', '2011-07-10', '2012-09-10', '1h'], ['ceres', '2015-03-01', '2018-10-31', '1h']] },
  lucy: { cmd: '-49', span: ['2021-10-16T10:00', '2033-12-31'], helio: '1d', enc: [
    ['earth', '2022-10-14', '2022-10-18', '5m'], ['earth', '2024-12-11', '2024-12-15', '5m']] },
  juice: { cmd: '-28', span: ['2023-04-14T13:00', '2035-01-01'], helio: '1d', enc: [
    ['moon', '2024-08-18', '2024-08-21', '5m'], ['earth', '2024-08-19', '2024-08-22', '5m'], ['venus', '2025-08-29', '2025-09-02', '10m'],
    ['earth', '2026-09-27', '2026-10-01', '5m'], ['earth', '2029-01-16', '2029-01-20', '5m'], ['jupiter', '2031-06-01', '2035-01-01', '1h']] },
  europaclipper: { cmd: '-159', span: ['2024-10-14T17:00', '2034-12-31'], helio: '1d', enc: [
    ['mars', '2025-02-28', '2025-03-03', '10m'], ['earth', '2026-12-01', '2026-12-05', '5m'], ['jupiter', '2030-03-01', '2034-12-31', '1h']] },
  pioneer10: { cmd: '-23', span: ['1972-03-03T03:00', '2040-01-01'], helio: '2d', enc: [['jupiter', '1973-11-25', '1973-12-12', '20m']] },
  pioneer11: { cmd: '-24', span: ['1973-04-06T03:00', '2040-01-01'], helio: '2d', enc: [
    ['jupiter', '1974-11-26', '1974-12-10', '20m'], ['saturn', '1979-08-25', '1979-09-08', '20m']] },
};

const STEP_DAYS = (s) => { const n = parseFloat(s), u = s.replace(/[\d.]/g, ''); return n * ({ m: 1 / 1440, h: 1 / 24, d: 1 }[u]); };
const jdOf = (iso) => Date.parse(iso.length <= 10 ? iso + 'T00:00Z' : iso + (iso.endsWith('Z') ? '' : 'Z')) / 864e5 + 2440587.5;
const isoOf = (jd) => new Date((jd - 2440587.5) * 864e5).toISOString().slice(0, 16).replace('T', ' ');
const MON = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };
const parseHzDate = (s) => { // 1997-OCT-15 09:26:08.3900
  const m = s.match(/(\d{4})-([A-Z]{3})-(\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?/);
  return Date.UTC(+m[1], MON[m[2]], +m[3], +m[4], +m[5], Math.floor(+(m[6] || 0))) / 864e5 + 2440587.5;
};

async function query(cmd, centre, jd0, jd1, step) {
  const q = new URLSearchParams({
    format: 'json', COMMAND: `'${cmd}'`, EPHEM_TYPE: 'VECTORS', CENTER: `'${CENTRE[centre]}'`, START_TIME: `'${isoOf(jd0)}'`,
    STOP_TIME: `'${isoOf(jd1)}'`, STEP_SIZE: `'${step}'`, VEC_TABLE: '2', REF_PLANE: 'ECLIPTIC', REF_SYSTEM: 'J2000',
    OUT_UNITS: 'KM-S', CSV_FORMAT: 'YES', TIME_TYPE: 'UT', OBJ_DATA: 'NO',
  });
  for (let attempt = 0; ; attempt++) {
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 120000);
      const j = await Promise.race([
        fetch(`${API}?${q}`, { signal: ctl.signal }).then((r) => r.json()),
        new Promise((_, no) => setTimeout(() => no(new Error('hard timeout')), 130000)),
      ]).finally(() => clearTimeout(timer));
      return j.result || j.error || '';
    } catch (e) {
      console.log(`    retry ${attempt + 1}: ${e.message}`);
      if (attempt > 3) throw e;
      await new Promise((ok) => setTimeout(ok, 2000 * (attempt + 1)));
    }
  }
}

// craft coverage: shrink [jd0, jd1] to what Horizons has
async function coverage(c) {
  let [a, b] = c.span.map(jdOf);
  for (let k = 0; k < 6; k++) {
    const res = await query(c.cmd, 'sun', a, b, '30d');
    const pre = res.match(/prior to A\.D\. ([^\n]*?)(?:\s+(?:UT|TDB|CT))?\s*\n/i), post = res.match(/after A\.D\. ([^\n]*?)(?:\s+(?:UT|TDB|CT))?\s*\n/i);
    if (pre) { a = parseHzDate(pre[1]) + 2 / 1440; continue; }
    if (post) { b = parseHzDate(post[1]) - 2 / 1440; continue; }
    if (!res.includes('$$SOE')) throw new Error(`${c.cmd}: ${res.slice(0, 600)}`);
    return [a, b];
  }
  throw new Error(`${c.cmd}: coverage not found`);
}

async function samples(cmd, centre, jd0, jd1, step) {
  const sd = STEP_DAYS(step), MAX = 5000, out = [];
  for (let a = jd0; a < jd1 - 1e-9; a += MAX * sd) {
    const b = Math.min(jd1, a + MAX * sd);
    if (jd1 - jd0 > 2 * MAX * sd) process.stdout.write(`    ${centre} ${isoOf(a)}…
`);
    const res = await query(cmd, centre, a, b, step);
    const body = res.split('$$SOE')[1];
    if (!body) throw new Error(`${cmd} @${centre} ${isoOf(a)}: ${res.slice(0, 400)}`);
    for (const line of body.split('$$EOE')[0].trim().split('\n')) {
      const f = line.split(',').map((x) => x.trim());
      const row = [+f[0], +f[2], +f[3], +f[4], +f[5], +f[6], +f[7]];
      if (out.length && row[0] <= out[out.length - 1][0]) continue;
      out.push(row);
    }
  }
  if (out.length && out[out.length - 1][0] < jd1 - 1e-6) { // include the exact end
    const res = await query(cmd, centre, jd1 - sd, jd1, step);
    const body = res.split('$$SOE')[1];
    if (body) for (const line of body.split('$$EOE')[0].trim().split('\n')) {
      const f = line.split(',').map((x) => x.trim());
      if (+f[0] > out[out.length - 1][0]) out.push([+f[0], +f[2], +f[3], +f[4], +f[5], +f[6], +f[7]]);
    }
  }
  return out;
}

// cubic Hermite between samples a and b (velocities km/s -> km/day)
function hermite(a, b, t) {
  const h = b[0] - a[0], s = (t - a[0]) / h, s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
  const r = [];
  for (let k = 0; k < 3; k++) r.push(h00 * a[1 + k] + h10 * h * a[4 + k] * 86400 + h01 * b[1 + k] + h11 * h * b[4 + k] * 86400);
  return r;
}

function thin(rows) {
  const tol = (row) => 1e-5 * Math.hypot(row[1], row[2], row[3]) + 0.2;
  const ok = (i, j) => {
    for (let k = i + 1; k < j; k++) {
      const p = hermite(rows[i], rows[j], rows[k][0]);
      if (Math.hypot(p[0] - rows[k][1], p[1] - rows[k][2], p[2] - rows[k][3]) > tol(rows[k])) return false;
    }
    return true;
  };
  const keep = [0];
  let i = 0;
  while (i < rows.length - 1) {
    let lo = i + 1, step = 1;
    while (lo + step < rows.length && ok(i, lo + step)) { lo += step; step *= 2; }
    let hi = Math.min(rows.length - 1, lo + step);
    if (hi > lo && ok(i, hi)) lo = hi;
    else while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ok(i, m)) lo = m; else hi = m; }
    keep.push(lo);
    i = lo;
  }
  return keep.map((k) => rows[k]);
}

async function build(id) {
  const c = CRAFT[id];
  const [a, b] = await coverage(c);
  console.log(`${id}: ${isoOf(a)} .. ${isoOf(b)}`);
  // segment plan: encounter windows (clipped), heliocentric gaps between them (1 day overlap for blending)
  const enc = c.enc.map(([centre, f, t, step]) => ({ centre, a: Math.max(a, jdOf(f)), b: Math.min(b, jdOf(t)), step }))
    .filter((e) => e.b > e.a).sort((x, y) => x.a - y.a);
  // drop nested windows (e.g. Moon inside an Earth window keeps only the larger)
  const plan = [];
  let cur = a;
  for (const e of enc) {
    if (e.a < cur - 0.01) continue;
    if (e.a - cur > 0.5) plan.push({ centre: 'sun', a: cur, b: Math.min(e.a + 0.5, b), step: c.helio });
    plan.push(e);
    cur = e.b;
  }
  if (b - cur > 0.5) plan.push({ centre: 'sun', a: Math.max(a, cur - 0.5), b, step: c.helio });
  const segs = [];
  for (const s of plan) {
    const rows = await samples(c.cmd, s.centre, s.a, s.b, s.step);
    if (rows.length < 2) continue;
    const kept = thin(rows);
    const t0 = kept[0][0];
    const prec = s.centre === 'sun' ? 1 : 1000; // km decimals: 1 / 0.001
    segs.push({
      c: s.centre, t0,
      t: kept.map((r) => Math.round((r[0] - t0) * 1e6) / 1e6),
      d: kept.flatMap((r) => [...r.slice(1, 4).map((x) => Math.round(x * prec) / prec), ...r.slice(4, 7).map((x) => Math.round(x * 1e6) / 1e6)]),
    });
    console.log(`  ${s.centre.padEnd(9)} ${isoOf(s.a)} .. ${isoOf(s.b)} @${s.step}: ${rows.length} -> ${kept.length}`);
  }
  mkdirSync('public/ephem', { recursive: true });
  const json = JSON.stringify({ id, source: 'JPL Horizons', t0: a, t1: b, segs });
  writeFileSync(`public/ephem/${id}.json`, json);
  console.log(`  wrote public/ephem/${id}.json (${(json.length / 1024).toFixed(0)} kB)`);
}

import { existsSync, readdirSync } from 'node:fs';
const args = process.argv.slice(2), force = args.includes('--force');
const only = args.filter((a) => !a.startsWith('--'));
for (const id of only.length ? only : Object.keys(CRAFT)) {
  if (!force && !only.length && existsSync(`public/ephem/${id}.json`)) { console.log(`${id}: exists, skipped`); continue; }
  try { await build(id); } catch (e) { console.error(`${id}: FAILED ${e.message}`); }
}
// manifest the app reads to know which trajectories exist
if (existsSync('public/ephem')) {
  const ids = readdirSync('public/ephem').filter((f) => f.endsWith('.json') && f !== 'index.json').map((f) => f.replace('.json', ''));
  writeFileSync('public/ephem/index.json', JSON.stringify(ids));
  console.log('index:', ids.join(', '));
}
