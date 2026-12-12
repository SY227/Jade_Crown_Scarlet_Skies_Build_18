'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'../Project/Web');
require('../Project/Tools/load_flight_engine.cjs')(root);
require(path.join(root,'dispatch.js'));
const pilot=require('./support/flight_policy.js');
const d=ScarletDispatch, day='2026-12-11';
assert.equal(d.localDate(new Date(2027,0,1,0,0,2)),'2027-01-01');
assert.deepEqual(d.dailyRoutes({},day),[1]);
const wins=Object.fromEntries(Array.from({length:48},(_,i)=>[d.stageKey(i+1),{clear:true}]));
const routes=d.dailyRoutes(wins,day);
assert(routes.length>=8&&routes.length<=9);
assert.deepEqual(routes,d.dailyRoutes(wins,day));
assert.notDeepEqual(routes,d.dailyRoutes(wins,'2026-12-12'));
assert(d.dailyRoutes({S48:{clear:true}},day).every(x=>x===1||x===48));
const run=d.daily(day,1);
assert.equal(run.seed,d.daily(day,1).seed);
assert.notEqual(run.seed,d.daily('2026-12-12',1).seed);
// Daily scores survive an update. Replay the first and last old R6 routes
// with the same day, aim, gear and player input that set the Build 21 scores.
for(const [stage,expected] of [[31,4714],[36,6518]]){
  const spec=d.daily(day,stage);
  const g=SkiesEngine.create({stageId:d.stageKey(stage),seed:spec.seed,dailySortie:true});
  let s=g.snapshot(),from=s.hero,to=s.hero;
  for(let frame=0;s.mode==='playing'&&frame<440*60;frame++){
    if(frame%6===0){from={...s.hero};to=pilot.choose(s,'expert');}
    const t=(frame%6+1)/6;
    s=g.step(1/60,{x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t});
  }
  assert.equal(s.mode,'clear');
  assert.equal(s.score,expected,'S'+stage+' daily record changed');
}
const w=d.finish(null,run,{cleared:true,score:500,marks:{formations:true}});
const w2=d.finish(null,run,{cleared:true,score:700,marks:{noHit:true}});
assert.deepEqual(d.merge(w,w2),d.merge(w2,w));
assert.deepEqual(d.merge(w,w2).days[day].S01,{score:700,clear:true,formations:true,noHit:true});
const w3=d.finish(w2,run,{cleared:false,score:300,marks:{formations:true}});
assert.equal(w3.days[day].S01.formations,false);
const r=d.finish(w,d.circuitLeg(2,500),{cleared:true,score:320});
assert.deepEqual(r.circuit,{cleared:3,score:820});
assert.deepEqual(d.finish(r,d.circuitLeg(0,0),{cleared:false,score:1000}).circuit,r.circuit);
// Build 19 saves have only the full normal circuit. Regional and Immortal
// records must survive repeated merges without changing that existing result.
const legacy={version:1,days:{},circuit:{cleared:8,score:820}};
const normalRush=d.circuitLeg(1,100,2,false,2), hardRush=d.circuitLeg(1,100,2,true,1);
assert.equal(normalRush.stage,12);
assert.equal(normalRush.hull,2);
assert.equal(d.circuitLeg(0,0,2).stage,9);
assert.equal(d.circuitLeg(2,100,2),null);
assert.equal(d.circuitLeg(0,0,9),null);
let mixed=d.finish(legacy,normalRush,{cleared:true,score:450});
mixed=d.finish(mixed,hardRush,{cleared:false,score:275});
mixed=d.finish(mixed,d.circuitLeg(0,0,0,true),{cleared:true,score:190});
assert.deepEqual(d.circuitBest(mixed,normalRush),{cleared:2,score:550});
assert.deepEqual(d.circuitBest(mixed,hardRush),{cleared:1,score:375});
assert.deepEqual(d.circuitBest(mixed,d.circuitLeg(0,0,0,true)),{cleared:1,score:190});
assert.deepEqual(mixed.circuit,legacy.circuit);
assert.deepEqual(d.merge(mixed,legacy),d.merge(legacy,mixed));
for(let region=1;region<=8;region++){
  const stage=d.stageKey(d.circuitLeg(0,0,region).stage);
  const g=SkiesEngine.create({stageId:stage,guardianOnly:true,startHull:2});
  assert.equal(g.snapshot().hp,2);
  for(let frame=0;frame<122;frame++)g.step(1/60);
  const direct=g.snapshot();
  assert(direct.boss&&direct.actors.every(actor=>actor.boss),stage+' direct chapter duel');
}
function firstRecovery(immortal) {
  const g=SkiesEngine.create({stageId:'S06',guardianOnly:true,immortal,seed:312});
  while(g.t<9){
    g.step(1/60);
    const slot=g.boss?.slots.find(s=>s.firedAt!=null);
    if(slot)return {gap:slot.next-slot.firedAt,warn:slot.warnSec};
  }
  throw Error('Expected a guardian volley');
}
const ordinary=firstRecovery(false), veteran=firstRecovery(true);
assert(veteran.gap<ordinary.gap && veteran.gap>=veteran.warn);
assert.equal(veteran.warn,ordinary.warn);
const one=SkiesEngine.create({stageId:'S09',guardianOnly:true,startHull:3,immortal:true,assist:true});
assert.equal(one.snapshot().hp,1);assert.equal(one.snapshot().assist,false);
one.t=one.safeUntil;one.hurt();
assert.equal(one.snapshot().mode,'failed');
one.retry();assert.equal(one.snapshot().hp,1);
let log=null;
for(let i=1;i<=60;i++)log=d.finish(log,d.daily(d.localDate(new Date(2026,0,i)),1),{score:i});
assert.equal(Object.keys(log.days).length,31);

const duels=[];
for(let leg=0;leg<8;leg++){
 const spec=d.circuitLeg(leg),id=d.stageKey(spec.stage);
 const g=SkiesEngine.create({stageId:id,seed:spec.seed,guardianOnly:true});
 let snap=g.snapshot(),from={...snap.hero},to={...snap.hero},firstBoss=null;
 for(let i=0;i<60*240&&snap.mode==='playing';i++){
  if(i%6===0){from={...snap.hero};to=pilot.choose(snap,'expert');}
  const a=(i%6+1)/6;snap=g.step(1/60,{x:from.x+(to.x-from.x)*a,y:from.y+(to.y-from.y)*a});
  if(snap.boss&&firstBoss===null)firstBoss=snap.t;
  assert(snap.actors.every(actor=>actor.boss),'Regular formation entered '+id);
 }
 assert(firstBoss>=1.95&&firstBoss<2.05,id+' guardian entrance');
 assert.notEqual(snap.mode,'playing',id+' still running');
 duels.push({stage:id,seed:spec.seed,firstBoss:+firstBoss.toFixed(2),result:snap.mode,time:+snap.t.toFixed(2)});
}
const out={passed:true,localCalendar:true,scoreAndMedalMerge:true,retainedDays:31,duels};
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify(out));
