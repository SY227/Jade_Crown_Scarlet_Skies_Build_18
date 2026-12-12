// Compare the packaged route and guardian combat on standard difficulty, with no health or time overrides.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const pilot = require('./support/flight_policy.js');
const web = path.resolve(process.argv[2] || path.join(__dirname, '../Project/Web'));
const seed = Number(process.argv[4] || 11);
const policy = process.argv[5] || 'stock';
assert.ok(['stock','veteran'].includes(policy));
require('../Project/Tools/load_flight_engine.cjs')(web);
const weapons = SKIES_DATA.gear.items.filter(item => item.slot === 'weapon');
const round = value => Math.round(value * 100) / 100;
const regionOf = ordinal => Math.ceil(ordinal / 6);
const stageKey = ordinal => 'S' + String(ordinal).padStart(2, '0');

function counters() { return {seconds:0, shots:0, peak:0}; }
function run(ordinal, weapon, guardianOnly) {
  const stageId = stageKey(ordinal);
  const route = counters(), guardian = counters();
  let bossAt = null, hits = 0;
  const events = {}, patterns = {};
  const game = SkiesEngine.create({
    stageId, seed, guardianOnly, loadout:{slots:{weapon}},
    onEvent(event) {
      if (event.type === 'boss') bossAt = event.t;
      if (event.type === 'hit') hits++;
      if (event.type === 'spiritPattern') patterns[event.pattern] = (patterns[event.pattern] || 0) + 1;
      events[event.type] = (events[event.type] || 0) + 1;
    }
  });
  let snap = game.snapshot(), start = {...snap.hero}, target = start;
  const seen = new Set(), period = pilot.policies[policy].period, dt = 1/60;
  for (let frame = 0; snap.mode === 'playing' && frame < 440*60; frame++) {
    if (frame % period === 0) {
      start = {...snap.hero};
      target = pilot.choose(snap, policy);
    }
    const t = (1 + frame % period) / period;
    snap = game.step(dt, {x:start.x+(target.x-start.x)*t, y:start.y+(target.y-start.y)*t});
    const counter = bossAt === null ? route : guardian;
    counter.seconds += dt;
    let onScreen = 0;
    for (const shot of snap.shots) {
      if (!seen.has(shot.id)) { seen.add(shot.id); counter.shots++; }
      assert.ok(Number.isFinite(shot.x) && Number.isFinite(shot.y), stageId+' projectile coordinates');
      if (shot.x >= 0 && shot.x <= 390 && shot.y >= 0 && shot.y <= 720) onScreen++;
    }
    counter.peak = Math.max(counter.peak, onScreen);
  }
  for (const phase of [route, guardian]) phase.seconds = round(phase.seconds);
  assert.ok(['clear','failed','playing'].includes(snap.mode));
  if (snap.mode === 'clear') assert.ok(snap.guardianResolved && snap.objective.done >= snap.objective.need, stageId+' premature clear');
  return {stage:ordinal, weapon, endedWith:snap.slots.weapon, outcome:snap.mode === 'playing' ? 'timeLimit' : snap.mode,
    seconds:round(snap.t), hp:snap.hp, hits, bossAt:bossAt === null ? null : round(bossAt),
    failure:snap.failureReason, score:snap.score, route, guardian, events, patterns};
}
function summarize(rows, field) {
  const phases = rows.map(row => row[field]);
  const seconds = phases.reduce((total, p) => total+p.seconds, 0);
  const shots = phases.reduce((total, p) => total+p.shots, 0);
  return {seconds:round(seconds), shots, shotsPerSecond:seconds ? round(shots/seconds) : null,
    peak:Math.max(...phases.map(p => p.peak))};
}
const routes = Array.from({length:48}, (_, i) => run(i+1, 'G01', false));
const duels = [12,24,36,48].flatMap(stage => weapons.map(item => run(stage, item.id, true)));
// Production guardian-only mode supports both chapter guardians in Build 20.
const lateDuels = [33,36,39,42,45,48].map(stage => {
  const existing = duels.find(r => r.stage === stage && r.weapon === 'G01');
  return existing || run(stage, 'G01', true);
}).filter(r => r.bossAt !== null && r.bossAt < 3);
const regions = Array.from({length:8}, (_,i) => {
  const rows = routes.filter(r => regionOf(r.stage) === i+1);
  return {region:i+1, clears:rows.filter(r => r.outcome === 'clear').length, guardiansReached:rows.filter(r => r.bossAt !== null).length,
    route:summarize(rows, 'route'), guardian:summarize(rows, 'guardian')};
});
const weaponSummary = [12,24,36,48].map(stage => {
  const rows = duels.filter(r => r.stage === stage);
  return {stage, results:Object.fromEntries(rows.map(r => [r.weapon, {result:r.outcome, duration:r.guardian.seconds, hp:r.hp}]))};
});
const report = {seed, policy, scope:'Standard difficulty. One independent run per stage. The pilot steers from current visible actors, markers and projectile geometry at 10 Hz and the engine steps at 60 Hz. Health, enemies and time use ordinary play rules; a run still playing at 440 seconds is reported as timeLimit. Projectile counts are distinct hostile shots observed at a frame boundary, including those outside the screen. Per-region rates are weighted by elapsed simulated seconds, including warning and rest windows. Nonprojectile hazards are excluded. Guardian phase begins at the boss event. The weapon comparisons launch actual isolated regional finales; the approach is excluded and no gear is forced after launch. These measurements describe this pilot rather than physical-device performance or human difficulty.', regions, weaponSummary, routes, duels, lateDuels};
if (process.argv.includes('--verify')) {
  const [r4,r5,r6,r7,r8] = regions.slice(3);
  assert.ok(r4.guardian.shotsPerSecond < r5.guardian.shotsPerSecond &&
    r5.guardian.shotsPerSecond < r6.guardian.shotsPerSecond &&
    r6.guardian.shotsPerSecond <= 2.2*r5.guardian.shotsPerSecond, 'R4–R6 guardian pressure should rise gradually');
  for (const r of [r6,r7,r8]) {
    const routeMin = r===r6 ? 3 : 4;
    const guardianMin = r===r6 ? 8 : 10;
    assert.ok(r.route.shotsPerSecond >= routeMin && r.route.shotsPerSecond <= 8,
      'R'+r.region+' route target: '+r.route.shotsPerSecond);
    assert.ok(r.guardian.shotsPerSecond >= guardianMin && r.guardian.shotsPerSecond <= 15,
      'R'+r.region+' guardian target: '+r.guardian.shotsPerSecond);
  }
  assert.ok(r8.route.shotsPerSecond > r7.route.shotsPerSecond);
  assert.ok(routes.every(r => r.outcome !== 'timeLimit'));
  assert.ok(lateDuels.length === 6 && lateDuels.every(r => r.outcome === 'clear'));
  assert.ok(routes.some(r => r.events.routeShortcut) && routes.some(r => r.events.graze));
  for (const pattern of ['tether','coinRing','silkLane','mirror','tileWall','current','script'])
    assert.ok(routes.some(r => r.patterns[pattern]), 'Unobserved regional signature: '+pattern);
}
if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(report,null,2)+'\n');
console.table(regions.map(r => ({region:r.region, clears:r.clears, guardians:r.guardiansReached, route:r.route.shotsPerSecond, guardian:r.guardian.shotsPerSecond, routePeak:r.route.peak, guardianPeak:r.guardian.peak})));
console.table(weaponSummary.map(s => ({stage:s.stage,...Object.fromEntries(Object.entries(s.results).map(([w,r]) => [w, r.result+' '+r.duration]))})));
