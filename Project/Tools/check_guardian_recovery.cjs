/* Deterministic regressions for the 14 reported guardian stalls and the protected first flight. */
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const web = path.resolve(__dirname, '../Web');
global.window = global;
for (const file of ['data/content.js', 'gear.js', 'bosses.js', 'data/route-actions17.js', 'engine.js']) {
  require(path.join(web, file));
}
SkiesEngine.configure(SKIES_DATA);
const stalledStages = [8, 18, 19, 21, 23, 28, 32, 33, 35, 39, 41, 45, 46, 48];
const seeds = [11, 22, 33];
const seconds = 1 / 60;
function frame(game, point) { return game.step(seconds, point); }
function guardianFixture(n, seed) {
  // Isolate the real guardian choreography after its route. Prevent an unrelated
  // hull loss and withhold auto-fire to reproduce the exact zero-progress condition.
  const stageId = 'S' + String(n).padStart(2, '0');
  const game = SkiesEngine.create({stageId,seed});
  game.schedule = () => {};
  game.objDone = game.stage.objectiveSpec.activeSec.length;
  game.objective.done = game.objDone;
  game.makeBoss(game.stage.events.find(event => event.kind === 'boss'));
  game.hero.inv = 500;
  game.nextFire = Infinity;
  game.nextWing = Infinity;
  return game;
}
function waitForHelp(game) {
  let s = game.snapshot();
  const away = {x: 14, y: 665};
  while (!s.boss?.guidance && s.mode === 'playing' && s.t < 46) s = frame(game, away);
  const target = s.boss?.guidance;
  assert.ok(target, game.stage.id + ' should present recovery after 45 seconds');
  assert.ok(target.r > 0 && target.en && target.zhHant && Number.isFinite(target.x) && Number.isFinite(target.y));
  assert.ok(s.t >= 45 && s.t < 45.5);
  return s;
}
for (const seed of seeds) {
  const first = SkiesEngine.create({stageId:'S01',seed});
  for (let i = 0; i < 12 * 60; i++) {
    const s = frame(first, {x: 15 + i % 360, y: 160});
    assert.equal(s.hp, 3);
    assert.equal(s.shots.length, 0);
    assert.equal(first.pending.length, 0);
    assert.equal(s.routeAction, null);
  }
  let actionStart = null;
  while (first.t < 18 && actionStart === null) {
    const s = frame(first, {x: 195, y: 580});
    if (s.routeAction) actionStart = s.t;
  }
  assert.ok(actionStart >= 16 && actionStart < 16.05);
}
// Intermittent chip damage used to prolong a fight forever. It resets the idle
// timer, but the overall encounter still warns before a final retreat.
const chip = guardianFixture(18, 11);
let firstHint, nextChip=25;
while (chip.mode==='playing' && chip.t<167) {
  if(chip.t>=nextChip){chip.deal({a:chip.boss},4);nextChip+=25;}
  const s=frame(chip,{x:14,y:665});
  if(s.boss?.guidance&&firstHint===undefined)firstHint=s.t;
}
assert.ok(firstHint>=105 && firstHint<106);
assert.equal(chip.failureReason,'guardianEscaped');
assert.ok(chip.t>=165 && chip.t<166);
let withdrawals = 0, guidedClears = 0;
for (const n of stalledStages) for (const seed of seeds) {
  const fixture = guardianFixture(n, seed);
  let s = waitForHelp(fixture);
  fixture.pause();
  const stoppedAt = s.t;
  for (let frameIndex = 0; frameIndex < 64; frameIndex++) fixture.step(.25);
  assert.equal(fixture.t, stoppedAt);
  fixture.resume();
  while (s.mode === 'playing' && fixture.t < 92) s = frame(fixture, {x: 14, y: 665});
  assert.equal(s.failureReason, 'guardianEscaped', 'withdrawal in ' + fixture.stage.id);
  assert.equal(s.mode, 'failed');
  assert.equal(s.guardianResolved, false);
  assert.equal(s.marks.clear, false);
  withdrawals++;

  const rescued = guardianFixture(n, seed);
  s = waitForHelp(rescued);
  // Restore auto-fire and follow the player's displayed ring using normal controls.
  rescued.nextFire = rescued.t;
  while (s.mode === 'playing' && s.t < 270) {
    const target = s.boss?.guidance;
    if (!target) break;
    s = frame(rescued, {x: target.x, y: target.kind === 'aim' ? target.y + 105 : target.y});
  }
  assert.equal(s.mode, 'clear', 'player-directed recovery in ' + rescued.stage.id + ' / ' + seed + ' (' + s.boss?.phase + ')');
  guidedClears++;
}
console.log('Passed S01 12-second protected steering and first optional duty at 16 seconds on three seeds.');
console.log('Passed '+withdrawals+' no-progress withdrawals and '+guidedClears+' recoveries using the displayed target.');
