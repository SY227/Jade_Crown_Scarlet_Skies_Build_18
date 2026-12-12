'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
require('../Project/Tools/load_flight_engine.cjs')(path.resolve(__dirname,'../Project/Web'));

function flight(weapon='G01'){
  return SkiesEngine.create({stageId:'S24',seed:11,loadout:{slots:{weapon}}});
}

// Swept contact first, then one graze per projectile as it leaves the near-miss radius.
const g=flight();
g.t=g.safeUntil+1;
function pass(offset, immunity=0){
  const q={id:g.id('h'),kind:'seed',x:g.hero.x+offset,y:g.hero.y-28,vx:0,vy:240,r:4,life:2};
  g.shots=[q];g.hero.inv=immunity;
  for(let i=0;i<18;i++)g.advanceHostiles();
  return q;
}
for(let i=0;i<5;i++)pass(14);
assert.equal(g.risk.grazes,5);assert.equal(g.g.charge,1);assert.equal(g.risk.grazeStep,0);
const same=pass(14);
same.y=g.hero.y-28;
for(let i=0;i<18;i++)g.advanceHostiles();
assert.equal(g.risk.grazes,6);
pass(26);pass(14,1);pass(0);
assert.equal(g.risk.grazes,6);assert.equal(g.hits,1);
g.g.charge=3;
pass(14);
assert.equal(g.g.charge,3);assert.equal(g.risk.grazeStep,1);
g.retry();assert.equal(g.risk.grazes,0);assert.equal(g.g.charge,0);

function wing(g,id,count=1,creditable=true){
  const event={...g.stage.events.find(e=>e.kind==='formation'),id,members:count,assistMembers:count,
    creditable,killScore:60,marks:[],supportActors:[],independentSupport:null};
  g.formation(event);
  return g.actors.filter(a=>a.group===id);
}
const pilotShot={origin:'primary',startX:g.hero.x,startY:g.hero.y-14};
for(let i=0;i<5;i++){
  const [a]=wing(g,'wing'+i);
  a.x=g.hero.x;a.y=g.hero.y-60;
  g.deal({a},100,pilotShot);g.creditFormations();g.creditFormations();
}
assert.equal(g.risk.pointBlankKills,5);assert.equal(g.risk.pointBlankScore,150);
assert.equal(g.risk.bestChain,5);assert.equal(g.risk.chainScore,(0+1+2+3+3)*g.stats.formationScore);
assert.equal(g.g.score,450+(1+2+3+4+4)*g.stats.formationScore);
const [scout]=wing(g,'uncounted',1,false);g.escapeSpirit(scout);assert.equal(g.risk.chain,5);
const [escaped,straggler]=wing(g,'missed',2);g.escapeSpirit(escaped);assert.equal(g.risk.chain,0);
const [far]=wing(g,'far');far.x=g.hero.x;far.y=g.hero.y-180;g.deal({a:far},100,pilotShot);
const [collateral]=wing(g,'blast');collateral.x=g.hero.x;collateral.y=g.hero.y-50;g.deal({a:collateral},100);
g.creditFormations();assert.equal(g.risk.pointBlankKills,5);assert.equal(g.risk.bestChain,5);
assert.equal(g.risk.chain,2);g.escapeSpirit(straggler);assert.equal(g.risk.chain,0);

// A stationary pilot can cut a distant route seal on the outward throw.
// The return reaches the moving rider and can cut a guardian tool again.
const c=flight('G05');
const seal={id:'route-test',active:true,destructible:true,hp:50,x:c.hero.x,y:c.hero.y-420,r:12};
const tool={id:'tool',active:true,breakable:true,hp:50,maxHp:50,x:c.hero.x,y:c.hero.y-350,r:12};
c.markers.push(seal);
c.actors.push({id:'guardian-test',kind:'B01',boss:true,visible:true,slots:[tool],core:{x:350,y:150,r:20}});
c.t=1;c.shootWeapons();
const disc=c.friendly[0];
let returning=false, comebackDamage=0;
for(let i=0;i<165&&c.friendly.length;i++){
  const prior=tool.hp;c.advanceFriendly();
  if(disc.origin==='returning'){
    returning=true;comebackDamage+=prior-tool.hp;
    if(disc.y>tool.y+25)c.hero.x=240;
  }
}
assert.ok(returning);assert.ok(comebackDamage>0);
assert.equal(seal.hp,50-c.stats.damage);
assert.equal(c.friendly.length,0);assert.ok(Math.hypot(disc.x-c.hero.x,disc.y-(c.hero.y-14))<15);
console.log('Graze, Phoenix charge, point-blank, no-escape chains and Chakram regression checks passed.');
