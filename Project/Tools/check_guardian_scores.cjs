'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
require('./load_flight_engine.cjs')(path.resolve(__dirname,'../Web'));

const scores = new Map();
for (const stage of SKIES_DATA.campaign.stages) {
  const event = stage.events.find(beat => beat.kind === 'boss');
  const meta = SKIES_DATA.campaign.bosses.find(boss => boss.id === event.actor);
  const score = SkiesBosses.score(stage,meta);
  const normal = SkiesBosses.coreScore(stage,score,false);
  const last = SkiesBosses.coreScore(stage,score,true);
  assert.equal(new Set([...score.slice(0,2),normal,last]).size,4,stage.id);
  scores.set(stage.id,score.slice(0,2).sort().join(','));
}
assert.notEqual(scores.get('S32'),scores.get('S33'));
assert.notEqual(scores.get('S35'),scores.get('S36'));
for (let n=3;n<=45;n+=6) {
  const name = x => 'S'+String(x).padStart(2,'0');
  assert.notEqual(SkiesBosses.encounter(name(n)),SkiesBosses.encounter(name(n+3)));
}
function volley(name,region,count=0) {
  const shots=[];
  SkiesBosses.volley(name,count,0,(angle,speed,delay,x,y,kind)=>shots.push({angle,speed,delay,x,y,kind}),region);
  return shots;
}
for (const region of [2,4,6,8]) {
  for (const n of [0,1]) {
    const ring=volley('bellRing',region,n);
    const gap=(n?23:-23)*Math.PI/180;
    const empty=2*Math.PI/(region<4?12:20);
    assert.ok(ring.every(s=>Math.abs(s.angle-gap)>empty));
    assert.ok(ring.some(s=>Math.cos(s.angle)<0));
  }
  assert.ok(new Set(volley('talismanSpiral',region).map(s=>s.delay)).size>=4);
  assert.ok(new Set(volley('twinTide',region).map(s=>s.speed)).size>=2);
}

// All extra shots in a late gap wall must trace an occupied wall trajectory
// from the original muzzle. Checking angles alone misses offset crossings.
for(const name of ['tollGate','wardDoor','emberSheet','roofTiles','shelter','successor','newMandate']){
  for(let n=0;n<7;n++){
    const base=volley(name,4,n),wall=base.filter(shot=>shot.kind!=='shot_needle');
    for(const region of [6,7,8]){
      const score=volley(name,region,n),echo=score.slice(base.length);
      assert.ok(echo.length>0,name);
      for(const shot of echo)assert.ok(wall.some(rail=>
        rail.angle===shot.angle && rail.x===shot.x && rail.y===shot.y &&
        rail.speed===shot.speed && rail.kind===shot.kind && rail.delay<shot.delay
      ),name+' introduced a new collision lane');
      if(name==='successor'){
        const gap=(n-3)*12*Math.PI/180;
        for(const height of [170,300,500]){
          const gapX=Math.tan(gap)*height;
          assert.ok(score.every(s=>Math.abs(s.x+Math.tan(s.angle)*(height-s.y)-gapX)>8),
            'successor gap clipped at '+height+'px, missing spoke '+n);
        }
      }
    }
  }
}

const game=SkiesEngine.create({stageId:'S45',seed:11});
game.makeBoss(game.stage.events.find(beat=>beat.kind==='boss'));
const actor=game.boss;
const blade=actor.slots.find(slot=>slot.pattern==='swordQi');
const dt=1/60;
game.t=blade.next-blade.warnSec+.001;
blade.x=140;blade.y=160;game.hero.x=140;game.hero.y=500;
game.updateSlot(actor,blade);
assert.ok(blade.locked && blade.warning>0);
assert.equal(game.pending.length,0);
// Both fighter and guardian move after the tell. The damaging ray must stay put.
game.hero.x=250;blade.x=210;game.t=blade.next;game.updateSlot(actor,blade);game.spawnDueShots();
const ray=game.shots.find(shot=>shot.kind==='swordQi');
assert.ok(ray);
assert.equal(ray.x,140);assert.equal(ray.y,160);assert.ok(Math.abs(ray.rotation)<1e-7);
let hits=0;
const pilot={hero:{x:155,y:500},lastHero:{x:125,y:500},hurt(){hits++;}};
SkiesBosses.specialShot(ray,pilot,dt);assert.equal(hits,1);
pilot.lastHero.x=155;SkiesBosses.specialShot(ray,pilot,dt);assert.equal(hits,1);
pilot.lastHero.x=125;pilot.hero.y=pilot.lastHero.y=105;
SkiesBosses.specialShot(ray,pilot,dt);assert.equal(hits,1);

const wisp={kind:'ghostWisp',life:7,x:0,y:0,vx:0,vy:100};
SkiesBosses.specialShot(wisp,pilot,dt);
assert.ok(wisp.vx>0 && Math.atan2(wisp.vx,wisp.vy)<=.56*dt+.000001);
wisp.life=5;const vx=wisp.vx;SkiesBosses.specialShot(wisp,pilot,dt);assert.equal(wisp.vx,vx);

const slot=actor.slots[0];
assert.ok(slot.armored);
const factor=cfg=>SkiesBosses.armorFactor(slot,{kind:'drum',origin:'primary',startX:slot.x,...cfg});
assert.ok(factor({origin:'returning'})>factor({kind:'bow',pierce:2}));
assert.ok(factor({kind:'bow',pierce:2})>factor({}));
assert.ok(factor({startX:slot.x+slot.flank*36})>factor({}));

game.openGuardianCore(actor);
assert.equal(game.pending.length,0);
assert.equal(game.shots.length,0);
assert.equal(actor.slots.filter(s=>s.active).length,1);
actor.phase='exposed';actor.rescue.finished=true;game.objDone=game.objNeed;
game.deal({a:actor},actor.maxHp*.08);
assert.ok(actor.desperation);
const core=actor.coreSource,original=core.pattern;
assert.ok(core.nextPattern && core.nextPattern!==original);
game.t=core.next;game.updateSlot(actor,core);
assert.notEqual(core.pattern,original);
assert.ok(core.next-game.t>=core.warnSec);
console.log('Passed all 48 guardian scores, chapter objectives, gap-wall lanes, frozen beam collision, wisp steering, armor and escalation checks.');
