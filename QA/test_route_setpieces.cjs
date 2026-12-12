'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
require('../Project/Tools/load_flight_engine.cjs')(path.resolve(__dirname, '../Project/Web'));

const opening = new Set(), encounters = new Set();
for (const stage of SKIES_DATA.campaign.stages) {
  const game = SkiesEngine.create({stageId:stage.id, seed:11});
  const sequence = () => game.route.events.map(e => [e.id,e.patrol?.move,e.patrol?.mirror]);
  const first = sequence();
  const {feature,events} = game.route;
  encounters.add(feature.encounter.type);
  opening.add(events[0].patrol.move);
  assert.equal(events.filter(e => e.role === 'setPiece').length,1);
  assert.equal(feature.actor,stage.leadEnemyId);
  assert.ok(feature.atSec > 12 && feature.atSec < events.at(-1).atSec - 6);
  assert.equal(events.at(-1).kind,'boss');
  for (const event of stage.events.filter(e => e.creditable || e.marks?.length)) {
    assert.ok(events.some(e => e.id === event.id),'Lost marked formation '+event.id);
  }
  game.retry();
  assert.deepEqual(sequence(),first,'Retry changed the encounter on '+stage.id);
}
assert.equal(opening.size,8);
assert.deepEqual([...encounters].sort(),['ambush','captain','gauntlet','swarm']);

// A six-lane gate has five carriers and a deliberate opening. Killing a carrier
// immediately drops both attached rails, while a distant rail remains hazardous.
const game = SkiesEngine.create({stageId:'S04', seed:11});
const gate = game.route.feature;
assert.equal(gate.encounter.type,'gauntlet');
game.formation(gate);
game.t = Math.max(game.safeUntil+1,8);
const row = game.actors.slice(0,gate.encounter.lanes-1);
for (const a of row) {
  [a.x,a.y] = SkiesRouteActions.encounterPosition(gate,a.i,gate.members,.55);
  a.core.x=a.x;
  a.core.y=a.y;
  a.visible=true;
}
game.bodyContacts();
assert.equal(game.gateRails.length,row.length-2);
const openCol=gate.encounter.gap;
const gridX = col => {
  const x=22+346*col/(gate.encounter.lanes-1);
  return gate.encounter.mirror?390-x:x;
};
const flyTo = (x,y) => {
  game.hero.x=x;game.hero.y=y;game.lastHero={x,y};
};
const hp=game.g.hp;
flyTo(gridX(openCol),row[0].y);
game.bodyContacts();
assert.equal(game.g.hp,hp,'The marked gap must be safe');
const severed=game.gateRails[0];
const carrier=row.find(a => a.x===severed.x2);
game.destroy(carrier);
game.bodyContacts();
assert.ok(game.gateRails.length < row.length-2);
const active=game.gateRails[0];
flyTo((active.x1+active.x2)/2,(active.y1+active.y2)/2);
game.bodyContacts();
assert.equal(game.g.hp,hp-1,'The painted rail must hit between carriers');

// Even a medal-winning pilot must receive both route actions, scheduled gear,
// objectives and the stage's set piece before the guardian shortcut can open.
const fast=SkiesEngine.create({stageId:'S24',seed:11});
const boss=fast.route.events.at(-1);
fast.formations=fast.stage.formationMinimum;
fast.eventIndex=fast.route.events.length-1;
fast.groups.set(fast.route.feature.id,{total:1,kills:1,escaped:0,paceEarned:true});
fast.tryShortcut();
assert.equal(fast.shortcut,false);
fast.dropIndex=fast.route.dropTimes.length;fast.objIndex=fast.route.objectiveTimes.length;
fast.tryShortcut();
assert.equal(fast.shortcut,false);
fast.routeActionIndex=fast.route.plan.beats.length;
fast.tryShortcut();
assert.equal(fast.shortcut,true);
assert.equal(fast.routeTime,boss.atSec-boss.warningSec);
console.log('48 stage set pieces, 8 opening moves, destructible gate collisions and guarded shortcuts passed.');
