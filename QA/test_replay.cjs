'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'../Project/Web');
global.window = global;
for(const mod of ['data/content','gear','bosses','data/route-actions17','engine','dispatch']) require(path.join(root,mod+'.js'));
SkiesEngine.configure(SKIES_DATA);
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
const w=d.finish(null,run,{cleared:true,score:500,marks:{formations:true}});
const w2=d.finish(null,run,{cleared:true,score:700,marks:{noHit:true}});
assert.deepEqual(d.merge(w,w2),d.merge(w2,w));
assert.deepEqual(d.merge(w,w2).days[day].S01,{score:700,clear:true,formations:true,noHit:true});
const w3=d.finish(w2,run,{cleared:false,score:300,marks:{formations:true}});
assert.equal(w3.days[day].S01.formations,false);
const r=d.finish(w,d.circuitLeg(2,500),{cleared:true,score:320});
assert.deepEqual(r.circuit,{cleared:3,score:820});
assert.deepEqual(d.finish(r,d.circuitLeg(0,0),{cleared:false,score:1000}).circuit,r.circuit);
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
