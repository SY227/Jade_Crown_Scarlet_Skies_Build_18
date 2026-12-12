// Isolate the real named spirit and emitter from each region. The same Flight methods
// drive contact, shooting, warnings and cancellation in the packaged game.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
require('../Project/Tools/load_flight_engine.cjs')(path.resolve(__dirname, '../Project/Web'));
const art = SkiesSpiritPatterns;
const cases = [
  [7,'E09','tether'],[13,'E04','coinRing'],[19,'E15','silkLane'],[25,'E05','mirror'],
  [31,'E20','tileWall'],[37,'E21','current'],[43,'E23','script']
];
function setup(stage,actor){
  const game=SkiesEngine.create({stageId:'S'+String(stage).padStart(2,'0'),seed:11});
  game.t=17;game.hero.x=183;game.hero.y=541;game.lastHero={x:183,y:541};
  const formation=game.stage.events.find(e=>e.kind==='formation');
  game.formation({...formation,id:'fixture',actor,members:2,gunnerStride:1});
  const [a,b]=game.actors;
  Object.assign(a,{x:90,y:155,visible:true});Object.assign(b,{x:183,y:160,visible:true});
  const s=a.slots[0];Object.assign(s,{x:a.x,y:a.y,angle:0,eligible:true,next:game.t+s.warnSec-.001});
  game.updateSlot(a,s);
  assert(s.locked);assert(!game.pending.length);assert(!game.spiritHazards.length);
  const tell=s.spiritTell;assert(tell);
  game.t=s.next;game.updateSlot(a,s);
  assert(!s.locked);assert(game.events.some(e=>e.type==='spiritPattern'&&e.pattern===tell.kind));
  return {game,a,b,s,tell,h:game.spiritHazards[0]};
}
for(const [stage,id,kind] of cases){
  const {game,a,s,tell,h}=setup(stage,id);
  assert.equal(tell.kind,kind);
  if(kind==='tether'){
    const knot=game.targets().find(target=>target.m?.spiritKnot);
    assert(knot);game.deal(knot,2);art.tick(game,1/60);
    assert(!game.spiritHazards.length);assert(game.events.some(e=>e.type==='tetherCut'));
    const second=setup(stage,id);
    second.b.dead=true;art.tick(second.game,1/60);assert(!second.game.spiritHazards.length);
  }else if(kind==='coinRing'){
    assert(Math.abs(game.t/.66-Math.round(game.t/.66))<1e-5);
    assert(game.pending.length>=10);
    assert(game.pending.every(q=>Math.cos(q.angle-tell.gap)<.87));
  }else if(kind==='tileWall'){
    assert(game.pending.length>=9);
    assert(game.pending.every(q=>q.angle===0&&Math.abs(q.x-tell.x)>46));
  }else if(kind==='mirror'){
    const target={a},shot={origin:'primary',vx:0,vy:-340};
    assert(!art.reflect(game,target,{...shot,vx:280}));
    assert(art.reflect(game,target,shot));assert(!art.reflect(game,target,shot));
    assert(!game.pending.length);art.tick(game,.7);assert(!game.pending.length);
    art.tick(game,.03);assert.equal(game.pending.length,1);assert.equal(game.pending[0].angle,0);
  }else if(kind==='current'){
    game.hero.x=h.x;game.hero.y=h.y;const before=game.hero.x;
    art.tick(game,1/60);assert((game.hero.x-before)*h.dir>0);
    game.hero.y=h.y+115;const outside=game.hero.x;art.tick(game,1/60);assert.equal(game.hero.x,outside);
  }else{
    const [x,y]=h.lines[0];
    Object.assign(game.hero,{x,y});game.lastHero={x,y};
    const hp=game.g.hp;art.tick(game,1/60);assert.equal(game.g.hp,hp-1);
    if(kind==='script')assert(!game.spiritHazards.length);
    if(kind==='silkLane'){game.breakSeal(a,s);assert(!game.spiritHazards.length);}
  }
}
console.log('Verified seven regional attacks, their tell and their counterplay.');
