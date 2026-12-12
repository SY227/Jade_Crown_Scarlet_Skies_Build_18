/* Jade Crown offline flight simulation. Coordinates are 390 × 720 logical points,
   top-left origin. Rendering, gesture gain, audio, storage and menus live outside it. */
(function(global){
"use strict";
const W=390,H=720,FIXED=1/60,DEG=Math.PI/180;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const keyNum=id=>Number(id.slice(1));
let data,runSerial=0;
function configure({campaign,gear,paths}){
  if(!campaign?.stages?.length||!paths?.paths||!gear)throw Error("Missing campaign, gear or motion fixtures");
  global.ScarletGear.configure(gear);
  data={stages:new Map(campaign.stages.map(s=>[s.id,s])),bosses:new Map(campaign.bosses.map(b=>[b.id,b])),patterns:campaign.patterns,paths:paths.paths};
  return api;
}
function nearSegment(ax,ay,bx,by,cx,cy,r) {
  const dx=bx-ax,dy=by-ay,ll=dx*dx+dy*dy;
  const fx=ax-cx,fy=ay-cy,c=fx*fx+fy*fy-r*r;
  if(c<=0)return 0;
  if(ll===0)return Infinity;
  const b=fx*dx+fy*dy,disc=b*b-ll*c;
  if(disc<0)return Infinity;
  const t=(-b-Math.sqrt(disc))/ll;
  return t>=0&&t<=1?t:Infinity;
}
function sample(path,t){
  let start=path.start,u=clamp(t,0,1);
  for(const part of path.segments){
    if(u<=part.fraction+1e-8){
      const a=clamp(u/part.fraction,0,1),b=1-a;
      return [0,1].map(j=>b*b*b*start[j]+3*b*b*a*part.c1[j]+3*b*a*a*part.c2[j]+a*a*a*part.end[j]);
    }
    u-=part.fraction;start=part.end;
  }
  return start;
}
// Four flight paths put the patrol on screen while keeping the rider's side of the field open.
// All paths use the same logical flight space and move continuously through the entry and exit turns.
function patrolPosition(patrol,index,members,u){
  // Opening flights start inside the frame, including side entries.
  if(patrol.opening && patrol.move!=="screen")u=.19+.81*u;
  const extra=global.SkiesRouteActions?.extraPatrol(patrol.move,index,members,u);
  if(extra)return [patrol.mirror?W-extra[0]:extra[0],extra[1]];
  const arc=Math.sin(Math.PI*u);
  const row=Math.floor(index/2),wing=index%2===0?-1:1;
  let x,y;
  if(patrol.move==="screen"){
    const open=patrol.opening;
    const spread=48+row*42;
    x=W/2+wing*(spread+16*arc+87*u*u);
    y=(open?105:-35)+167*arc+72*u-row*23-260*u**5;
  }else if(patrol.move==="cross"){
    x=-40+(W+125)*u+18*Math.sin(u*2*Math.PI)-row*13;
    y=90+index*32+115*arc+24*u;
  }else if(patrol.move==="bank"){
    x=-48+(178+row*17)*arc+index*4;
    y=67+index*31+180*u+25*arc;
  }else{
    x=58+index*(242/Math.max(1,members-1))+36*arc-105*u*u;
    y=-32+575*u+26*row;
    const turn=clamp((u-.68)/.32,0,1);
    x+=((index<members/2?-50:W+50)-x)*turn*turn*(3-2*turn);
  }
  return [patrol.mirror?W-x:x,y];
}
function rng(seed){let n=seed>>>0;return ()=>{n=(Math.imul(n,1664525)+1013904223)>>>0;return n/4294967296;};}
function freshSeed(){
  if(global.crypto?.getRandomValues)return global.crypto.getRandomValues(new Uint32Array(1))[0];
  return ((Date.now()>>>0)^Math.floor(Math.random()*4294967296))>>>0;
}
const spiritTactics=new Map();
for(const [role,ids] of Object.entries({
  spring:"E01 E02 E08 E10 E13 E21 L01 L02 L05 L09 L15 L18 L27 L29 L37 L39 L40 L43 L46",
  screen:"E03 E04 E06 E09 E11 E15 E20 E22 L03 L06 L07 L08 L10 L11 L12 L14 L17 L21 L25 L31 L33 L34 L44 L45 L48",
  sweep:"E05 E14 E16 E17 E18 E24 L19 L20 L22 L23 L24 L28 L35 L38 L41 L42 L47",
  slip:"E07 E12 E19 E23 L04 L13 L16 L26 L30 L32 L36"
})){
  for(const id of ids.split(" "))spiritTactics.set(id,role);
}
const smoothStep=t=>t*t*(3-2*t);
// Every new sortie opens with a quiet approach. Region openings give the player
// a little longer after a chapter guardian. S01 reserves its opening for steering.
function quietApproach(stage){
  if(stage.ordinal===1)return 12;
  if(stage.ordinal===3)return 8;
  return stage.ordinal%6===1?6:3;
}
function volleySpacing(stage){
  if(stage.ordinal===3)return 1.24;
  if(stage.ordinal===5||stage.ordinal===6)return 1.22;
  if(stage.regionId===4)return 1.27;
  if(stage.regionId===6)return 1.23;
  return 1;
}
// On normal routes, introduce follow-up beats through Regions 4–5 before the
// tile walls. Guardian entrance, mounting, wake and core intervals use seconds.
const normalRouteTempo = {
  4: {spiritBeats:[1,2], wakeWithMount:3.9, wakeAlone:2.4, core:2.2},
  5: {spiritBeats:[2,2], entrance:2.05, mountInterval:2.4, wakeWithMount:2.6, wakeAlone:1.8, core:1.75},
  6: {spiritBeats:[2,3], entrance:1.85, mountInterval:2.8, wakeWithMount:2.45, wakeAlone:1.45, core:1.5}
};
const GRAZES_PER_CHARGE=5, POINT_BLANK_RANGE=96, MAX_CHAIN_MULTIPLIER=4;
const GUARDIAN_HINT_SEC=45,GUARDIAN_ESCAPE_SEC=90;
const GUARDIAN_LATE_HINT_SEC=105,GUARDIAN_LIMIT_SEC=165;
// Flight physics and combat always use elapsed seconds. Only the director's score
// of authored entrances, equipment and story signals uses the shorter route clock.
function arrangeRoute(stage,seed){
  const plan=global.SkiesRouteActions?.plan(stage.id);
  const opening=12,last=stage.events[stage.events.length-1].atSec;
  const pace=plan?(plan.targetSec-opening)/(last-opening):(stage.ordinal%6===0?.78:.82);
  const time=t=>Math.min(t,opening)+Math.max(0,t-opening)*pace;
  const planned=stage.events;
  const featured=new Set();
  let lastSupport=-Infinity;
  const events=planned.filter((beat,index)=>{
    // A background patrol sometimes doubles a named formation at the same entrance.
    // Keep each first spirit appearance, marked carriers and every credited group.
    const introduced=featured.has(beat.actor);
    featured.add(beat.actor);
    if(plan&&introduced&&beat.kind==="formation"&&beat.creditable===false&&beat.atSec>=opening&&!beat.marks?.length){
      // The short routes keep every credited wing, carrier and first appearance.
      // Space supplemental wings in real time so tighter editing doesn't stack bodies over a tell.
      const at=time(beat.atSec);
      if(at-lastSupport<(pace<.54?6.5:4.6) || planned.some(primary=>
        primary.kind==="formation"&&primary.creditable!==false&&Math.abs(time(primary.atSec)-at)<2.4))return false;
      lastSupport=at;
    }
    if(!introduced||!beat.patrol||beat.atSec<opening||beat.creditable!==false||beat.marks?.length)return true;
    return ![planned[index-1],planned[index+1]].some(other=>
      other?.kind==="formation"&&!other.patrol&&Math.abs(other.atSec-beat.atSec)<2.3);
  }).map(e=>({...e,atSec:time(e.atSec)}));
  const rest=stage.encounterPacing?.restWindowSec?.map(time);
  const combat=global.SkiesRouteActions?.arrangeCombat(stage,events,rng(seed^Math.imul(stage.ordinal,0x510e527f)),rest);
  return {...(combat||{events}),plan,dropTimes:stage.equipmentDrops.map(d=>time(d.atSec)),
    objectiveTimes:stage.objectiveSpec.activeSec.map((at,index)=>stage.id==="S01"&&index===0?1.5:time(at)),rest};
}
class Flight{
  constructor(opts){this.opts=opts;this.stage=data.stages.get(opts.stageId);if(!this.stage)throw Error('Unknown stage '+opts.stageId);this.reset();}
  reset(){
    this.run=this.stage.id+'#'+(++runSerial);this.uid=0;
    this.seed=this.opts.seed==null?freshSeed():this.opts.seed>>>0;
    this.random=rng(this.seed);this.timingRandom=rng(this.seed^0x9e3779b9);
    this.tacticsRandom=rng((this.seed^0x736b7963)>>>0);
    this.immortal=this.opts.immortal===true;this.assist=!this.immortal&&!!this.opts.assist;
    this.campaignTempo=this.assist||this.immortal||this.opts.guardianOnly||this.opts.dailySortie ? null : normalRouteTempo[this.stage.regionId];
    this.mode="playing";this.failureReason=null;
    this.safeUntil=quietApproach(this.stage);this.volleySpacing=volleySpacing(this.stage);this.t=0;this.bank=0;this.g=global.ScarletGear.fresh(this.opts.loadout);this.refresh();
    if(this.immortal)this.g.hp=1;
    else if(this.opts.guardianOnly&&Number.isInteger(this.opts.startHull))this.g.hp=clamp(this.opts.startHull,1,3);
    this.hero={x:195,y:582,lean:0,inv:0,hp:this.g.hp};this.tx=195;this.ty=582;this.lastHero={x:195,y:582};
    global.SkiesSpiritPatterns.initialize(this);
    this.actors=[];this.shots=[];this.friendly=[];this.drops=[];this.petals=[];this.bursts=[];this.markers=[];this.beams=[];
    this.warned=new Set();this.groups=new Map();this.pending=[];this.events=[];this.boss=null;this.guardianResolved=false;this.formations=0;this.hits=0;
    this.risk={grazes:0,grazeStep:0,grazeGoal:GRAZES_PER_CHARGE,grazeCharge:0,
      pointBlankKills:0,pointBlankScore:0,chain:0,bestChain:0,chainScore:0};
    this.nextFire=.45;this.nextWing=1;this.volley=0;this.weaponBeat=0;this.modifierBeat=0;this.still=0;this.releaseArmed=false;this.releaseUsed=false;
    this.eventIndex=0;this.dropIndex=0;this.objIndex=0;this.objDone=0;this.objNeed=this.stage.objectiveSpec.count;
    this.route=arrangeRoute(this.stage,this.seed);this.routeTime=0;this.emptySince=null;
    this.gateRails=[];this.featureWarnedAt=null;this.paceCredit=0;this.paceSaved=0;this.shortcut=false;
    this.routeAction=null;this.routeTarget=null;this.routeResults=[];this.routeWard=0;this.routeActionIndex=0;
    // Separate decisions from weapon randomness so density tuning never changes drop or shot rolls.
    this.scouts={at:this.stage.ordinal===1?8:4,serial:0,recoverUntil:0,palette:[],
      random:rng(this.seed^Math.imul(this.stage.ordinal,0x85ebca6b))};
    if(this.opts.guardianOnly && this.stage.ordinal%3===0){
      // The chapter and finale duels use boss-driven objectives. Keep their authored
      // counters, source slots and rescue steps; only the approach is skipped.
      const guardian=this.route.events.find(e=>e.kind==="boss");
      this.safeUntil=2;
      this.route={events:[{...guardian,atSec:2}],plan:null,dropTimes:[],objectiveTimes:[],rest:null};
    }
    this.finalSceneAt=this.route.events[this.route.events.length-1].atSec;
    this.completedObjectives=new Set();this.exitAt=null;this.totalFormations=this.stage.events.filter(e=>e.kind==="formation"&&e.creditable!==false).length;
    this.objective={...this.stage.objectiveSpec,done:0,need:this.objNeed,exitReady:false};
    this.emit("start",{assist:this.assist,seed:this.seed});return this;
  }
  retry(){return this.reset();}
  refresh(){this.stats=global.ScarletGear.resolve(this.g);}
  id(prefix){return prefix+':'+(++this.uid);}
  emit(type,extra={}){const e={type,stageId:this.stage.id,t:this.t,...extra};this.events.push(e);if(this.events.length>20)this.events.shift();if(typeof this.opts.onEvent==="function")this.opts.onEvent(e);}
  pause(){if(this.mode==="playing"){this.mode="paused";this.bank=0;this.emit("pause");}return this.snapshot();}
  resume(){if(this.mode==="paused"){this.mode="playing";this.bank=0;this.tx=this.hero.x;this.ty=this.hero.y;this.emit("resume");}return this.snapshot();}
  moveTo(x,y){if(this.mode==="playing"&&Number.isFinite(x)&&Number.isFinite(y)){this.tx=clamp(x,10,W-10);this.ty=clamp(y,55,H-17);}}
  step(dt,input){
    if(input)this.moveTo(input.x,input.y);
    if(this.mode==="playing"&&Number.isFinite(dt)&&dt>0){
      this.bank+=Math.min(.25,dt);
      while(this.bank+1e-9>=FIXED&&this.mode==="playing"){this.bank-=FIXED;this.tick();}
    }
    return this.snapshot();
  }
  marks(){return {clear:this.mode==="clear",formations:this.mode==="clear"&&this.formations>=this.stage.formationMinimum,noHit:this.mode==="clear"&&this.hits===0};}
  snapshot(){
    return {stageId:this.stage.id,seed:this.seed,mode:this.mode,failureReason:this.failureReason,t:this.t,hero:this.hero,hp:this.g.hp,rank:this.g.rank,charge:this.g.charge,
      score:this.g.score,risk:this.risk,formations:this.formations,formationMinimum:this.stage.formationMinimum,totalFormations:this.totalFormations,marks:this.marks(),
      practice:this.g.practice,slots:this.g.slots,actors:this.actors,shots:this.shots,friendly:this.friendly,drops:this.drops,petals:this.petals,bursts:this.bursts,
      spiritHazards:this.spiritHazards,markers:this.markers.filter(m=>!m.locked),beams:this.beams,guardianResolved:this.guardianResolved,boss:this.boss&&!this.boss.dead?{id:this.boss.kind,en:this.boss.meta.en,zhHant:this.boss.meta.zhHant,hp:this.boss.hp,maxHp:this.boss.maxHp,phase:this.boss.phase,guidance:this.boss.guidance||null,flowCue:this.boss.guidance||this.boss.flowCue||null,flowProgress:this.boss.flowProgress||null}:null,
      objective:this.objective,events:this.events,hits:this.hits,assist:this.assist,immortal:this.immortal,
      gateRails:this.gateRails,setPieceCue:this.featureWarnedAt!==null&&this.t-this.featureWarnedAt<2.7?
        this.route.feature.encounter:null,
      routeAction:this.routeAction,routeResults:this.routeResults,routeWard:this.routeWard};
  }
  finish(mode,reason="hull"){if(this.mode!=="playing")return;this.mode=mode;
    if(mode==="clear")this.g.score+=500+100*this.g.hp;
    else this.failureReason=reason;
    this.emit(mode==="clear"?"clear":"fail",{score:this.g.score,marks:this.marks(),reason:mode==="clear"?(this.boss?.fate||"route"):this.failureReason,bossId:this.boss?.kind||null});}
  tick(){
    const d=FIXED;this.t+=d;this.releaseArmed=this.g.charge===3;this.releaseUsed=false;
    const h=this.hero,dx=this.tx-h.x,dy=this.ty-h.y,len=Math.hypot(dx,dy),f=len?Math.min(1,960*d/len):0;
    this.lastHero={x:h.x,y:h.y};h.x+=dx*f;h.y+=dy*f;h.lean+=(clamp(dx*f/10,-1,1)-h.lean)*.24;h.inv=Math.max(0,h.inv-d);
    this.still=len<1?this.still+d:0;
    this.routeWard=Math.max(0,this.routeWard-d);
    this.schedule();this.updateRouteAction();this.advanceActors();this.updateMarkers();this.spawnDueShots();this.shootWeapons();this.advanceFriendly();this.resolveBeams();
    if(this.mode==="playing")global.SkiesSpiritPatterns.tick(this,FIXED);
    if(this.mode==="playing"){this.advanceHostiles();this.bodyContacts();this.updateDrops();this.creditFormations();}
    if(this.mode==="playing"&&this.boss&&!this.boss.dead)this.updateGuardianGuidance(this.boss);
    this.actors=this.actors.filter(a=>!a.dead);this.petals=this.petals.filter(e=>{e.life-=d;e.x+=e.vx*d;e.y+=e.vy*d;return e.life>0;});
    this.bursts=this.bursts.filter(e=>(e.life-=d)>0);
    if(this.mode==="playing"&&this.exitAt!==null&&this.t>=this.exitAt){
      if(this.guardianResolved&&this.objDone>=this.objNeed){this.finish("clear");}
      else if(!this.objective.exitReady){
        this.objective.exitReady=true;
        this.emit("objectiveWaiting",{objectId:this.objective.objectId,done:this.objDone,need:this.objNeed});
      }
    }
  }
  updateRouteAction(){
    if(this.boss){
      if(this.routeAction)this.finishRouteAction(false);
      return;
    }
    let action=this.routeAction;
    if(!action){
      const beat=this.route.plan?.beats[this.routeActionIndex];
      if(!beat||this.t<beat.atSec)return;
      this.routeActionIndex++;
      action=global.SkiesRouteActions.begin(beat,this.seed,this.assist);
      this.routeAction=action;
      this.emit("routeActionStart",{id:action.id,index:action.index,verb:action.verb,label:action.label,cue:action.cue});
    }
    const l=this.lastHero,h=this.hero;
    const hit=p=>nearSegment(l.x,l.y,h.x,h.y,p.x,p.y,p.r+(this.assist?7:3))!==Infinity;
    const settled=global.SkiesRouteActions.tick(action,FIXED,h,hit);
    if(settled!==undefined){this.finishRouteAction(settled);return;}
    if(action.verb==="cut"&&action.phase==="live"){
      if(!this.routeTarget){
        const p=action.points[0],hp=this.assist?2:3;
        this.routeTarget={...p,id:action.id+"/seal/"+action.step,isRouteSeal:true,active:false,hp,maxHp:hp};
      }
      this.routeTarget.active=action.open;
    }
  }
  finishRouteAction(success){
    const a=this.routeAction;
    const reward=success?a.reward:null;
    const overflow=reward==="charge"&&this.g.charge===3;
    if(reward==="ward")this.routeWard=14;
    if(reward==="charge")this.g.charge=Math.min(3,this.g.charge+1);
    const score=success?(a.index===1?120:180)+(overflow?90:0):0;
    this.g.score+=score;
    const result={id:a.id,index:a.index,verb:a.verb,art:a.art,label:a.label,success,reward,overflow,score};
    if(this.routeTarget)this.routeTarget.active=false;
    this.routeTarget=null;this.routeAction=null;
    this.routeResults=[...this.routeResults,result];
    this.emit("routeActionEnd",result);
  }
  tryShortcut(){
    if(this.shortcut||!this.route.feature||this.boss||this.routeAction)return;
    const {events,feature,plan,dropTimes,objectiveTimes}=this.route;
    if(this.dropIndex<dropTimes.length||this.objIndex<objectiveTimes.length||
       this.routeActionIndex<(plan?.beats.length||0))return;
    const featureGroup=this.groups.get(feature.id);
    if(!featureGroup||featureGroup.kills+featureGroup.escaped<featureGroup.total)return;
    const earned=this.formations>=this.stage.formationMinimum;
    if(!earned&&!featureGroup.paceEarned)return;
    const bossIndex=events.length-1,guardian=events[bossIndex];
    if(guardian.kind!=="boss"||this.routeTime>=guardian.atSec-guardian.warningSec-1)return;
    for(let i=this.eventIndex;i<bossIndex;i++){
      const e=events[i];
      if(e.kind!=="formation"||e.marks?.length||(!earned&&e.creditable!==false))return;
    }
    if(this.actors.some(a=>!a.dead&&(a.carrier||a.event?.creditable!==false)))return;
    // The optional rear guard peels away. The guardian still gets a full approach warning.
    this.shortcut=true;this.eventIndex=bossIndex;
    this.routeTime=guardian.atSec-guardian.warningSec;
    for(const a of this.actors)if(!a.dead)a.retreat=true;
    this.emit("routeShortcut");
  }
  schedule(){
    this.routeTime+=FIXED;
    this.tryShortcut();
    const route=this.route,upcoming=route.events[this.eventIndex];
    // Fast kills buy time between signals. Never shorten an entrance tell, quiet
    // window or an approaching set piece, and keep weapons/tasks on real time.
    if(this.paceCredit>0 && upcoming && this.t>12 && !this.routeAction && !this.boss){
      const rest=route.rest,untilRest=rest&&this.routeTime<rest[1]?rest[0]-this.routeTime:Infinity;
      const gap=Math.min(upcoming.atSec-upcoming.warningSec-this.routeTime,
        (route.objectiveTimes[this.objIndex]??Infinity)-this.routeTime,
        (route.dropTimes[this.dropIndex]??Infinity)-this.routeTime,untilRest);
      const step=Math.max(0,Math.min(gap,this.paceCredit,FIXED*.95));
      this.routeTime+=step;this.paceCredit-=step;this.paceSaved+=step;
    }
    if(upcoming&&this.t>12){
      // Reinforcement wings fill gaps in the encounter. They must not pad the route clock
      // by preventing a fast pilot from reaching the next authored beat.
      const clear=!this.actors.some(a=>!a.dead && a.event?.role!=="scoutFlight") &&
        !this.shots.length&&!this.pending.length&&!this.beams.length;
      if(!clear)this.emptySince=null;
      else if(this.emptySince===null)this.emptySince=this.t;
      else if(this.t-this.emptySince>=1.20){
        // Keep a real breath and the entire next tell. A pickup/mission object
        // scheduled inside the empty stretch is the next beat in its own right.
        let nextSignal=Math.min(upcoming.atSec-upcoming.warningSec,
          route.dropTimes[this.dropIndex]??Infinity,route.objectiveTimes[this.objIndex]??Infinity);
        if(this.actors.length){
          // Keep the authored quiet window clear even if the score clock advances.
          const restStart=route.rest?.[0]??Infinity;
          const quietAt=this.routeTime<restStart?Math.min(restStart,this.finalSceneAt):this.finalSceneAt;
          const remaining=Math.max(0,...this.actors.filter(a=>!a.dead).map(a=>a.born+a.event.durationSec-this.t));
          nextSignal=Math.min(nextSignal,quietAt-remaining-.4);
        }
        if(nextSignal>this.routeTime)this.routeTime=nextSignal;
      }
    }
    if(route.feature && this.featureWarnedAt===null && this.routeTime>=route.feature.atSec-2.2){
      this.featureWarnedAt=this.t;this.emit("setPieceIncoming",{cue:route.feature.encounter.cue});
    }
    while(this.eventIndex<route.events.length&&this.routeTime+1e-6>=route.events[this.eventIndex].atSec){
      const e=route.events[this.eventIndex];
      // A late survivor still owns the field; the guardian enters on a clean beat.
      if(e.encounter&&this.t-this.featureWarnedAt<1.65)break;
      if(e.kind==="boss"&&(this.actors.some(a=>!a.dead)||this.routeAction||
        this.routeActionIndex<(route.plan?.beats.length||0)))break;
      this.eventIndex++;if(e.kind==="formation")this.formation(e);
      else if(e.kind==="boss")this.makeBoss(e);else{this.exitAt=this.t+e.durationSec;this.emit("approach",{exitAt:this.exitAt});}
    }
    while(this.dropIndex<route.dropTimes.length&&this.routeTime+1e-6>=route.dropTimes[this.dropIndex]){
      const drop=this.stage.equipmentDrops[this.dropIndex++];this.addDrop(drop.id,"gear",drop.gearId,drop.xPt,425,drop.choiceGroup);
      this.emptySince=null;
    }
    while(this.objIndex<route.objectiveTimes.length&&this.routeTime+1e-6>=route.objectiveTimes[this.objIndex]){
      this.addObjective(this.objIndex++);this.emptySince=null;
    }
    const next=route.events[this.eventIndex];if(next&&!this.warned.has(next.id)&&this.routeTime+1e-6>=next.atSec-next.warningSec){
      this.warned.add(next.id);this.emit("incoming",{actor:next.actor,pattern:next.pattern,kind:next.kind,lane:next.centerLane});}
    this.scheduleScoutFlight(next);
  }
  scheduleScoutFlight(next) {
    const scouts=this.scouts;
    if(!next || this.t<scouts.at || this.boss || this.mode!=="playing")return;
    scouts.at=this.t+.36;
    // Preserve the authored lull, the first look at a pickup or route task, and the guardian's entrance.
    const {rest,dropTimes,objectiveTimes}=this.route;
    if(this.shortcut || (this.route.feature && Math.abs(this.routeTime-this.route.feature.atSec)<5) ||
       this.routeAction?.phase==="tell" || this.t<scouts.recoverUntil || this.routeTime>=this.finalSceneAt-10 ||
       (rest && this.routeTime>=rest[0]-9 && this.routeTime<rest[1]+.7))return;
    const signalNear=(times,index,before,after)=>
      (times[index]??Infinity)-this.routeTime<before || this.routeTime-(times[index-1]??-Infinity)<after;
    if(signalNear(dropTimes,this.dropIndex,1.2,1.25) ||
       signalNear(objectiveTimes,this.objIndex,1.6,1.8) ||
       next.atSec-this.routeTime<.9)return;
    const chapter=Math.floor((this.stage.ordinal-1)/12), assisted=this.assist;
    const lowHull=this.g.hp===1&&!this.immortal;
    const target=assisted||lowHull?3:5+Math.floor(chapter/2);
    const bodyBudget=assisted||lowHull?7:10+chapter;
    const visible=this.actors.filter(a=>!a.dead && a.visible).length;
    const committed=this.actors.filter(a=>!a.dead).length;
    if(visible>=target || committed>=bodyBudget-1 ||
       this.shots.length+this.pending.length>=(assisted||lowHull?7:12+chapter*2))return;
    // Reuse spirits already introduced on this route. Approach through the quieter edge
    // and draw a single readable stroke in the upper field with at most one emitter.
    if(!scouts.palette.length)return;
    const template=scouts.palette[Math.floor(scouts.random()*scouts.palette.length)];
    const left=this.actors.filter(a=>!a.dead && a.visible && a.x<W/2).length;
    const right=visible-left;
    const mirror=left===right?scouts.random()<.5:left>right;
    const crossing=!assisted && !lowHull && visible<=2 && scouts.lastMove!=="cross";
    const move=crossing && scouts.random()<.52?"cross":"bank";
    scouts.lastMove=move;
    const members=Math.min(assisted||lowHull?2:chapter>=2?4:3,bodyBudget-committed);
    const flight={id:this.stage.id+".scout."+(++scouts.serial),kind:"formation",role:"scoutFlight",
      actor:template.actor,pattern:template.pattern,centerLane:mirror?3:1,
      members,assistMembers:members,creditable:false,killScore:8,marks:[],
      patrol:{move,mirror,opening:false,assistShooter:false},
      warningSec:assisted?1.35:1.12,pulseEverySec:5.3,threatScale:Math.min(1.08,template.threatScale),
      entrySpacingSec:.25+scouts.random()*.16,durationSec:6.0+scouts.random()*1.5,
      bodyHP:assisted||chapter===0?1:2,gunnerStride:members};
    this.formation(flight);
    scouts.at=this.t+(assisted||lowHull?5.8:3.15)+scouts.random()*1.3;
  }
  formation(e){
    if(e.role!=="scoutFlight" && !this.scouts.palette.some(formation=>formation.actor===e.actor)){
      this.scouts.palette.push(e);
    }
    const members=this.assist?(e.assistMembers??e.members):e.members;
    const group={id:e.id,total:members,kills:0,escaped:0,credited:false,creditable:e.creditable!==false};this.groups.set(e.id,group);
    for(let i=0;i<members;i++)this.spawnMember(e,i,e.actor,false);
    const support=e.supportActors||[e.independentSupport].filter(Boolean);
    for(let j=0;j<support.length;j++)this.spawnMember(e,members+j,support[j],true);
    this.emit("wave",{id:e.id,actor:e.actor,pattern:e.pattern,members});
  }
  spawnMember(e,i,kind,support){
    const sourceKind=kind===this.stage.leadEnemyId?this.stage.leadSourceId:kind;
    const path=data.paths[e.pattern],n=keyNum(sourceKind),carrier=!support&&(e.originalActor||kind)==="E01"&&e.marks?.includes("powerCarrier")&&i===Math.floor(e.members/2);
    const baseHP=support?8:e.bodyHP??(2+Math.floor((n-1)/8));
    const hp=(e.patrol&&this.assist?Math.min(2,baseHP):baseHP)+(carrier?1:0);
    const entrySpacing=e.patrol?.opening?0:e.entrySpacingSec??path.entrySpacingSec;
    const a={id:this.id(kind),kind,sourceKind,group:e.id,creditable:!support,carrier:!!carrier,support,
      x:195,y:-85,rotation:0,width:support?55:kind===this.stage.leadEnemyId?51:kind==="E01"?42:47,height:support?46:39,hp,maxHp:hp,r:support?15:12,
      core:{x:195,y:-85,r:support?15:12},born:this.t+i*entrySpacing,path,event:e,i,slots:[],visible:false};
    // Independent rolls keep weapon timing, loot and authored choreography reproducible.
    if(e.encounter?.type==="captain"&&!i){
      a.standard=true;a.hp=a.maxHp=this.assist?8:8+this.stage.regionId*2;
      a.width=78;a.height=61;a.r=a.core.r=19;
    }
    global.SkiesSpiritPatterns.configureActor(a,this.stage);
    a.role=e.encounter?null:spiritTactics.get(kind);
    a.personality=this.tacticsRandom();
    a.rhythm=this.tacticsRandom()*2*Math.PI;
    a.decideAt=a.born+.7+this.tacticsRandom()*1.7+(e.patrol?.opening?1.2:0);
    const id="emitter",breakable=support||sourceKind==="E06"||sourceKind==="E15"||sourceKind==="E23";
    const stride=e.patrol&&this.assist?e.members:e.gunnerStride??1;
    const armed=!e.patrol||!this.assist||e.patrol.assistShooter;
    if(armed&&(support||i%stride===0)){
      const first=e.patrol?.opening
        ? (this.stage.id==="S01"?5.6:3.1)+i*.41
        : 1.25+(i%4)*.61+(this.timingRandom()-.5)*.28;
      a.slots=[this.slot(a,id,breakable?4:0,"regular",e.pulseEverySec+(i%3)*.29,e.warningSec,i*entrySpacing+first)];
    }
    this.actors.push(a);
  }
  slot(a,id,hp,pattern,interval,warn,first){
    return {id,owner:this.run+'/'+a.id+'/'+id+'/1',generation:1,hp,maxHp:hp,active:true,breakable:hp>0,pattern,
      interval:interval*this.volleySpacing*(this.assist?1.20:1),warnSec:warn+(this.volleySpacing-1),next:this.t+first,warning:0,locked:false,eligible:false,tellId:0,angle:0,count:0,x:a.x,y:a.y,r:hp?12:0};
  }
  makeBoss(e){
    const meta=data.bosses.get(e.actor),spec=global.SkiesBosses.score(this.stage,meta);
    const width=meta.kind==="routeGuardian"?144:(e.actor==="B01"?276:e.actor==="B02"?266:248);
    const reg=global.SkiesBosses.registration(e.actor,width,meta.registration),a={id:this.id(e.actor),kind:e.actor,meta,spec,reg,width,height:reg.height,
      x:195,y:150,rotation:0,core:{x:195,y:150,r:29},r:29,hp:e.bodyHP,maxHp:e.bodyHP,born:this.t,visible:true,carrier:false,
      boss:true,watch:{nextCheck:this.t,lastProgress:this.t,signature:""},guidance:null,phase:e.actor==="B02"?"clamped":"guarded",slots:[],stagger:0,handed:false,fate:meta.fate};
    if(meta.kind==="routeGuardian"){
      const first=this.stage.ordinal===1;
      a.slots=[
        this.slot(a,meta.tool,spec[5],spec[0],spec[3],first?1.35:1.05,first?2.15:1.85),
        this.slot(a,meta.independent,spec[6],spec[1],spec[4],1.1,first?5.5:3.65)
      ];
    }else if(this.assist&&e.actor==="B15"){
      // Ji Heng demonstrates the cut to one side before the ward can answer it.
      a.slots=[
        this.slot(a,meta.tool,spec[5],"practicePair",spec[3]*2,1.4,3.5),
        this.slot(a,meta.independent,spec[6],spec[1],spec[4]*1.35,1.2,7.4)
      ];
    }else{
      a.slots=[this.slot(a,meta.tool,spec[5],spec[0],spec[3],.9,2.5),this.slot(a,meta.independent,spec[6],spec[1],spec[4],.86,3.55)];
    }
    const design=global.SkiesBosses;
    const region=this.stage.regionId;
    if(!this.assist&&(this.campaignTempo?.mountInterval||region>=6)){
      // Independent sources trade off on a steady beat. Breaking one still
      // removes its fire and buys the player room to finish a rescue.
      const beat=this.campaignTempo?.mountInterval??[2.48,2.45,2.36][region-6];
      const entrance=this.campaignTempo?.entrance??1.25;
      for(const slot of a.slots){
        slot.interval*=beat/(slot===a.slots[0]?spec[3]:spec[4]);
        slot.warnSec=Math.max(1.02,slot.warnSec);
        slot.next=this.t+entrance+(slot===a.slots[0]?0:.60);
      }
    }
    if(region>=3&&this.stage.ordinal%3===0){
      const tool=a.slots[0];
      tool.armored=true;tool.flank=a.reg.ports[tool.id].dx<0?-1:1;
    }
    const structure=design.encounter(this.stage.id);
    const rescue=design.pairs[this.stage.id]||design.rescues[this.stage.id];
    if(rescue){
      a.rescue={steps:rescue,index:0,structure,started:false,finished:false};
      a.flowCue=this.stage.guardianFirstAction;
      if(structure==="shelter"||structure==="relay"){
        a.phase=structure;
        a.rescue.started=true;
        a.slots[0].wardLocked=true;
        if(structure==="relay")a.slots[1].wardLocked=true;
      }
      if(this.stage.id==="S14"||this.stage.id==="S15"){
        a.slots[0].listening=true;a.slots[0].beatOpen=false;
        if(this.stage.id==="S14")a.slots[0].interval=this.assist?1.55:1.32;
        else a.flowCue={en:"Three drum strikes. Aim at the rim on the silent fourth beat.",zhHant:"鼓響三拍；第四拍無聲時，瞄準鼓緣。"};
      }
    }
    a.slots.forEach(s=>s.r=meta.kind==="routeGuardian"&&s.id===meta.tool?20:16);this.boss=a;this.actors.push(a);this.emit("boss",{id:a.kind,en:meta.en,zhHant:meta.zhHant,phase:a.phase});
    if(structure==="relay"){
      this.addGuardianTask(a,0);
      this.addGuardianTask(a,1);
      a.flowCue=design.relayCue;
    }else if(structure==="shelter")this.nextGuardianTask(a);
  }
  chooseManeuver(a,x,y){
    if(!a.role||a.carrier||x<22||x>W-22||y<42||y>383||this.hero.y-y<125)return;
    const limit=this.assist||this.stage.ordinal<=6?1:2;
    let active=0,left=0,right=0,partner=null,nearest=148;
    for(const other of this.actors){
      if(other===a||other.dead||!other.visible||other.boss)continue;
      const distance=Math.hypot(other.x-x,other.y-y);
      if(other.maneuver&&this.t<other.maneuver.arrive){
        if(++active>=limit||distance<86)return;
      }
      if(distance<110){if(other.x<x)left++;else right++;}
      if(distance<nearest&&other.group===a.group){partner=other;nearest=distance;}
    }
    const preference=a.personality<.5?-1:1;
    const openSide=left===right?preference:left<right?-1:1;
    const distance=(this.assist?.78:1)*(.89+.22*a.personality);
    let dx,dy;
    switch(a.role){
      case "spring":
        // Hop toward the lane the rider occupied when the spirit crouched.
        dx=clamp(this.hero.x-x+preference*12,-76,76);dy=53;
        break;
      case "screen":{
        // Cover a formation mate's exposed shoulder, keeping a body width between them.
        const anchor=partner?.x??x,side=partner?(x>=anchor?1:-1):openSide;
        dx=clamp(anchor+side*49-x,-54,54);dy=partner?clamp(partner.y+18-y,-26,32):17;
        if(Math.abs(dx)<16)dx=openSide*24;
        break;
      }
      case "sweep":{
        // Bank to a firing position outside the rider's lane and toward free air.
        const shoulder=this.hero.x+openSide*114;
        dx=clamp(shoulder-x,-87,87);dy=-24;
        if(Math.abs(dx)<30)dx=openSide*43;
        break;
      }
      case "slip":{
        // Read only projectiles already on screen. A late shot still catches the dodge.
        let earliest=.9,away=openSide;
        for(const shot of this.friendly){
          if(shot.dead||shot.vy>=-1)continue;
          const ahead=(shot.y-y)/-shot.vy;
          if(ahead<=0||ahead>=earliest)continue;
          const delta=x-(shot.x+shot.vx*ahead);
          if(Math.abs(delta)<29){earliest=ahead;away=Math.abs(delta)<3?openSide:Math.sign(delta);}
        }
        dx=away*(earliest<.9?76:49);dy=13;
        break;
      }
    }
    const pivotX=clamp(x+clamp(x-a.lastX,-2,2)*4,19,W-19);
    const pivotY=clamp(y+clamp(y-a.lastY,-2,2)*4,31,402);
    const targetX=clamp(pivotX+dx*distance,20,W-20);
    const targetY=clamp(pivotY+dy*distance,30,Math.min(432,this.hero.y-80));
    if(Math.hypot(targetX-pivotX,targetY-pivotY)<21)return;
    const tell=(this.assist?.96:.66)+.16*a.personality;
    const travel=(a.role==="screen"?1.06:a.role==="spring"?.74:.84)+.10*a.personality;
    a.maneuver={began:this.t,commit:this.t+tell,arrive:this.t+tell+travel,
      rejoined:this.t+tell+travel+1.25,x,y,pivotX,pivotY,targetX,targetY};
  }
  maneuverPosition(a,age,u,resting){
    // A small deviation on the authored track separates the members of a formation.
    // It tapers to zero at both ends, including the guardian's arrival.
    const envelope=clamp(age/.68,0,1)*clamp((1-u)*a.event.durationSec/.8,0,1);
    const sway=Math.sin(age*(1.24+.36*a.personality)+a.rhythm)*envelope;
    const baseX=a.x+sway*(a.support?4:7),baseY=a.y+sway*(a.role==="spring"?3:2);
    if(!a.maneuver&&!a.decided&&this.t>=a.decideAt){
      a.decideAt=this.t+.28;
      if(!resting&&u<.77&&a.event.durationSec-age>3.6&&
          !a.slots.some(slot=>slot.active&&slot.locked)){
        this.chooseManeuver(a,baseX,baseY);
        if(a.maneuver)a.decided=true;
      }
    }
    const m=a.maneuver;
    if(!m){
      a.x=baseX;a.y=baseY;return;
    }
    if(this.t<m.commit){
      // Feather the old velocity into the pivot during the first quarter of the tell.
      const t=1-(1-clamp((this.t-m.began)/.22,0,1))**2;
      a.x=m.x+(m.pivotX-m.x)*t;a.y=m.y+(m.pivotY-m.y)*t;
    }else if(this.t<m.arrive){
      const part=(this.t-m.commit)/(m.arrive-m.commit),t=smoothStep(part);
      a.x=m.pivotX+(m.targetX-m.pivotX)*t;
      const lift=a.role==="spring"?12:a.role==="sweep"?9:0;
      a.y=m.pivotY+(m.targetY-m.pivotY)*t-lift*Math.sin(Math.PI*part)**2;
    }else{
      // A fast crossing formation can be a full lane away at the end of a dodge.
      // Blend back at flight speed; the painted body and its collider travel together.
      const phase=clamp((this.t-m.arrive)/(m.rejoined-m.arrive),0,1);
      const t=smoothStep(phase);
      const dx=m.targetX+(baseX-m.targetX)*t-a.lastX;
      const dy=m.targetY+(baseY-m.targetY)*t-a.lastY;
      const distance=Math.hypot(dx,dy),step=distance?Math.min(1,164*FIXED/distance):1;
      a.x=a.lastX+dx*step;a.y=a.lastY+dy*step;
      if(phase===1&&step===1)a.maneuver=null;
    }
  }
  advanceActors(){
    const rest=this.route.rest;
    // Give the last normal bolt (including delayed pairs) time to leave the field.
    const resting=this.routeTime>=this.finalSceneAt-7.5||(rest&&this.routeTime>=rest[0]-7.5&&this.routeTime<rest[1]);
    for(const a of this.actors){
      if(a.dead)continue;
      if(a.boss){
        const pos=global.SkiesBosses.position(a.spec[2],this.t-a.born);
        a.x=pos[0];a.y=pos[1];a.core.x=a.x+a.reg.ports.core.dx;a.core.y=a.y+a.reg.ports.core.dy;
        if(a.kind==="B02"&&a.phase==="liberated"){
          const age=this.t-a.freedAt,f=clamp(age/.9,0,1);
          a.core.x+=(195+34*Math.sin(age*.68)-a.core.x)*f;a.core.y-=f*26;
        }
        for(const s of a.slots){const p=a.reg.ports[s.id]||a.reg.ports.core;s.x=s.coreSource||s.id==="grudgeKnot"?a.core.x:a.x+p.dx;s.y=s.coreSource||s.id==="grudgeKnot"?a.core.y:a.y+p.dy;}
      }else{
        if(a.retreat){
          if(!a.visible||a.y<-32){this.escapeSpirit(a);continue;}
          a.y-=360*FIXED;a.x+=(a.x<W/2?-60:60)*FIXED;a.core.x=a.x;a.core.y=a.y;
          for(const s of a.slots){s.x=a.x;s.y=a.y;s.eligible=false;s.locked=false;s.warning=0;}
          continue;
        }
        const age=this.t-a.born;if(age<0)continue;
        const u=age/a.event.durationSec;
        if(u>=1){this.escapeSpirit(a);continue;}
        const i=a.i,old=a.x,oldY=a.y;
        if(a.event.encounter){
          const count=this.assist?a.event.assistMembers:a.event.members;
          [a.x,a.y]=global.SkiesRouteActions.encounterPosition(a.event,i,count,u);
        }else if(a.event.patrol){
          const count=this.assist?a.event.assistMembers:a.event.members;
          [a.x,a.y]=patrolPosition(a.event.patrol,i,count,u);
        }else if(a.event.flank){
          // A side flight banks back out over its own edge, leaving the far side open.
          // Individual depth offsets keep the silhouettes distinct in the turn.
          const {side,reach,depth}=a.event.flank,arc=Math.sin(Math.PI*u);
          const inset=-26+(reach-9*(i%3))*arc;
          a.x=side==="left"?inset:W-inset;
          a.y=56+depth*u+32*arc+(i%3)*23;
        }else{
          const p=sample(a.path,u),base=58+68*a.event.centerLane;
          const layout=data.patterns[a.event.pattern].laneOffsets;
          let offset=(layout[i%layout.length]||0)*23;
          if(a.event.pattern==="S")offset=(i%2===0?-1:1)*(22+Math.floor(i/2)*12);
          if(a.event.pattern==="V")offset=(i%2===0?1:-1)*Math.ceil(i/2)*19;
          a.x=clamp(base+offset+(i%2?-1:1)*p[0]*W,11,379);
          a.y=(1-p[1])*H+(a.event.pattern==="V"?Math.ceil(i/2)*9:0);
        }
        a.lastX=old;a.lastY=oldY;
        this.maneuverPosition(a,age,u,resting);
        a.rotation=clamp((a.x-old)*.22,-.36,.36);
        a.visible=a.y>0&&a.y<705&&a.x>=0&&a.x<=W;
        a.core.x=a.x;a.core.y=a.y;for(const s of a.slots){s.x=a.x+(s.breakable?12:0);s.y=a.y+(s.breakable?10:4);}
      }
      const moving=a.maneuver&&this.t<a.maneuver.arrive;
      const eligible=this.t>=this.safeUntil&&a.visible&&(a.boss||(!resting&&!moving&&a.y<=this.hero.y-38&&a.y>=28))&&!(this.t<a.stagger);
      for(const s of a.slots){
        if(!s.active)continue;
        if(!eligible){s.eligible=false;s.locked=false;s.warning=0;continue;}
        if(!s.eligible){
          // Offscreen travel or an interrupted tell must never consume the visible warning.
          s.eligible=true;s.next=Math.max(s.next,this.t+s.warnSec);
        }
        this.updateSlot(a,s);
        if(this.immortal&&s.firedAt===this.t){
          // Compress recovery alone. Every follow-up keeps its full visible tell.
          s.next=this.t+s.warnSec+Math.max(.12,(s.next-this.t-s.warnSec)*.56);
        }
        if(s.listening)s.beatOpen=!!a.guidance||(s.count>0&&s.count%4===0);
      }
    }
  }
  updateSlot(a,s){
    if(this.t<s.next-s.warnSec){s.warning=0;return;}
    if(!s.locked){
      s.angle=Math.atan2(this.hero.x-s.x,this.hero.y-s.y);s.locked=true;s.tellId++;
      if(!a.boss)global.SkiesSpiritPatterns.preview(this,a,s);
    }
    if(a.boss)s.volleyRegion=this.assist?Math.min(this.stage.regionId,4):this.stage.regionId;
    if(a.boss&&s.pattern==="swordQi"&&s.beamTell!==s.tellId){s.beamTell=s.tellId;s.beamX=s.x;s.beamY=s.y;}
    s.warning=clamp(1-(s.next-this.t)/s.warnSec,.01,1);
    if(this.t+1e-6<s.next)return;
    // Ordinary crossfire gives assisted steering a little more time to react.
    const speedScale=(this.assist?(a.boss ? .80 : .78):1)*(a.guidance ? .78 : 1)/Math.sqrt(this.volleySpacing);
    const send=(ang,speed,delay,ox,oy,kind)=>{this.pending.push({at:this.t+delay,owner:s.owner,x:(kind==="swordQi"?s.beamX:s.x)+ox,y:(kind==="swordQi"?s.beamY:s.y)+oy,angle:ang,speed:speed*speedScale,kind});};
    if(a.boss){if(s.pattern==="knot")global.SkiesBosses.volley("paw",s.count,s.angle,send);
      else global.SkiesBosses.volley(s.pattern,s.count,s.angle,send,s.volleyRegion);}
    else global.SkiesSpiritPatterns.fire(this,a,s,send);
    if(s.nextPattern){s.pattern=s.nextPattern;s.nextPattern=null;s.count=-1;}
    s.firedAt=this.t;
    s.count++;s.warning=0;s.locked=false;
    const recovery=s.interval*(a.guidance?1.5:(a.boss&&a.phase==="exposed")?.86:1);
    s.next=this.t+(a.boss?Math.max(s.warnSec+.06,recovery):recovery);
  }
  spawnDueShots(){
    const later=[];for(const p of this.pending){
      if(p.at>this.t){later.push(p);continue;}if(this.shots.length>=300)continue;
      this.shots.push({id:this.id("h"),owner:p.owner,kind:p.kind,x:p.x,y:p.y,vx:Math.sin(p.angle)*p.speed,vy:Math.cos(p.angle)*p.speed,
        rotation:-p.angle,r:p.kind==="shot_lozenge"?4.4:p.kind==="shot_needle"?3.4:4.0,life:p.kind==="swordQi"?.36:7,dead:false});
    }this.pending=later;
  }
  targets(eligible=true){
    const out=[];
    for(const a of this.actors){if(a.dead||!a.visible)continue;
      if(eligible)for(const slot of a.slots)if(slot.active&&slot.breakable)out.push({a,slot,x:slot.x,y:slot.y,r:slot.r,key:a.id+'/'+slot.id});
      out.push({a,x:a.core.x,y:a.core.y,r:a.core.r,key:a.id});
    }
    if(eligible)for(const m of this.markers)if(m.active&&m.destructible)out.push({m,x:m.x,y:m.y,r:m.r,key:m.id});
    if(eligible)for(const m of this.spiritHazards)if(m.active&&m.spiritKnot)out.push({m,x:m.x,y:m.y,r:m.r,key:m.id});
    if(eligible&&this.routeTarget?.active){
      const m=this.routeTarget;out.push({m,x:m.x,y:m.y,r:m.r,key:m.id});
    }
    return out;
  }
  projectile(x,y,angle,cfg){
    if(this.friendly.length>=280)return;
    const a=angle*DEG,speed=cfg.speed||450;
    this.friendly.push({id:this.id("f"),x,y,startX:x,startY:y,angle,rotation:a,vx:Math.sin(a)*speed,vy:-Math.cos(a)*speed,
      speed,age:0,life:2.3,r:2,pierce:1,hit:new Set(),bodyMul:1,sealMul:1,...cfg});
  }
  shootWeapons(){
    const h=this.hero,v=this.stats;
    if(this.t+1e-8>=this.nextFire){
      const sequence=++this.volley,weaponBeat=++this.weaponBeat,modifierBeat=++this.modifierBeat;
      let interval=v.cadence;
      if(v.weapon==="clapper"&&weaponBeat%3!==0)interval*=v.quickIntervalRatio;
      this.nextFire=this.t+interval*(1-(v.chargeTempo||0)*this.g.charge);
      const stationary=v.stillThreshold?(this.still>=v.stillThreshold?v.stillDamage:v.movingDamage):1;
      const verdict=v.verdictEvery&&modifierBeat%v.verdictEvery===0;
      const flareBeat=v.weapon==="clapper"?weaponBeat:modifierBeat;
      const flare=v.flareEvery&&flareBeat%v.flareEvery===0?{radius:v.flareRadius,damage:v.flareDamage,spent:false}:null;
      const cfg={owner:this.run+'/pilot/'+sequence,kind:v.weapon,weapon:v.weaponId,origin:"primary",damage:v.damage*stationary*(this.assist?1.28:1),
        speed:v.speed,pierce:v.pierce,bodyMul:v.bodyMul,sealMul:v.sealMul*(verdict?v.verdictSeal:1),verdict:!!verdict,flare,sway:v.sway,bodySplashRadius:v.bodySplashRadius,
        returnAfter:v.returnAfter,returnDamage:v.returnDamage,tailLife:v.tailLife,tailDamage:v.tailDamage};
      const emit=(x,angle,props={})=>this.projectile(h.x+x,h.y-14,angle,{...cfg,...props});
      if(v.weapon==="thread"){
        const hits=this.targets().filter(o=>o.y<h.y&&Math.abs(o.x-h.x)<=o.r+1.5).sort((a,b)=>b.y-a.y||Number(!!b.slot)-Number(!!a.slot));
        let p=hits[0];if(p?.a&&!p.slot)p=hits.find(q=>q.a===p.a&&q.slot)||p;
        if(p){this.deal(p,cfg.damage*(p.slot||p.m?cfg.sealMul:cfg.bodyMul),{...cfg,origin:"beam",vx:0,vy:-1,startX:h.x,startY:h.y-14});this.emberFlare(flare,p);}
        this.bursts.push({id:this.id("thread"),kind:"thread",origin:"beam",verdict:!!verdict,x:h.x,y:h.y-14,top:p?p.y:0,width:3,life:.08,maxLife:.08});
      }else if(v.weapon==="fan"){
        const hits=new Map();
        for(let i=0;i<v.pellets;i++)emit(0,-v.spread/2+v.spread*i/(v.pellets-1),{volleyHits:hits});
      }else if(v.weapon==="brush"){
        const lean=sequence%2?-3:3;emit(-6,-v.spread/2+lean,{origin:"tip"});emit(6,v.spread/2+lean,{origin:"tip"});
      }else if(v.weapon==="chakram"){
        emit(0,0,{origin:"outbound",turn:sequence%2?-1:1,life:3.4});
      }else if(v.weapon==="shears"){
        emit(-v.muzzleOffset,v.spread/2);emit(v.muzzleOffset,-v.spread/2);
      }else{
        emit(0,0);for(let i=0;i<(v.bowFletch||0);i++)emit(i?-8:8,0,{damage:cfg.damage*.35,pierce:1});
      }
      if(v.edgeCopies){const a=Math.max(10,v.spread/2);emit(-6,-a);emit(6,a);}
      if(v.echoEvery&&sequence%v.echoEvery===0)emit(0,0,{kind:"echo",origin:"echo",damage:cfg.damage*v.echoDamage,speed:v.speed*.66,flare:null});
    }
    const c=v.companion;if(!c||this.t<this.nextWing)return;this.nextWing=this.t+c.cadence;
    const ahead=this.actors.filter(a=>a.visible&&!a.dead&&a.core.y<h.y).sort((a,b)=>Math.hypot(a.core.x-h.x,a.core.y-h.y)-Math.hypot(b.core.x-h.x,b.core.y-h.y));
    const pattern=c.pattern;
    let victim=null,angles=[];
    if(pattern==="nearestAhead")victim=ahead.find(a=>Math.abs(a.core.x-h.x)<(h.y-a.core.y)*Math.tan(22.5*DEG));
    if(pattern==="seekCarrier")victim=ahead.find(a=>a.carrier)||ahead[0];
    if(pattern==="farAhead")victim=ahead[ahead.length-1];
    if(pattern==="woundedAhead"){
      for(const a of ahead)if(a.hp<a.maxHp&&(!victim||a.hp/a.maxHp<victim.hp/victim.maxHp))victim=a;
    }
    if(pattern==="rearGuard"){
      let nearest=Infinity;
      for(const a of this.actors){if(!a.visible||a.dead||a.core.y<h.y)continue;
        const distance=Math.hypot(a.core.x-h.x,a.core.y-h.y);
        if(distance<nearest){nearest=distance;victim=a;}}
    }
    const ox=h.x+24*Math.cos(this.t*2.4),oy=h.y-5+11*Math.sin(this.t*2.4);
    if(victim)angles=[Math.atan2(victim.core.x-ox,oy-victim.core.y)/DEG];
    else if(pattern==="pairedDiagonal"||pattern==="rearGuard")angles=[-c.angle,c.angle];
    else if(pattern==="straight"||pattern==="widePulse")angles=[0];
    else if(pattern==="alternateFlank")angles=[(Math.floor(this.t/c.cadence)%2?1:-1)*c.angle];
    else if(pattern==="triple")angles=[-c.angle,0,c.angle];
    for(const a of angles)this.projectile(ox,oy,a,{kind:"companion",origin:"companion",owner:this.run+'/wing/'+c.id,weapon:c.id,damage:c.damage,speed:450,r:c.halfWidth||2.5});
  }
  advanceFriendly(){
    const targets=this.targets(),newTrails=[];
    for(const q of this.friendly){
      if(this.mode!=="playing")break;if(q.dead)continue;const ox=q.x,oy=q.y;q.age+=FIXED;q.life-=FIXED;
      if(q.returnAfter&&q.origin==="outbound"&&(q.age>=q.returnAfter||q.reverse||q.y<12)){
        q.origin="returning";q.damage=q.returnDamage;q.pierce=3;q.hit.clear();q.bodySplashRadius=0;q.flare=null;
      }
      if(q.origin==="returning"){
        const dx=this.hero.x-q.x,dy=this.hero.y-14-q.y,d=Math.hypot(dx,dy);
        const speed=q.speed*1.35;
        if(d<=speed*FIXED+2){q.dead=true;continue;}
        q.vx=speed*dx/d;q.vy=speed*dy/d;q.rotation=Math.atan2(q.vx,-q.vy);
      }
      q.x+=q.vx*FIXED;q.y+=q.vy*FIXED;
      if(q.sway)q.x+=q.sway*4*Math.cos(q.age*4)*FIXED;
      // A shallow arc keeps a disc fired in line with a distant seal within its silhouette.
      if(q.origin==="outbound")q.x+=q.turn*17*Math.cos(q.age*4.5)*FIXED;
      if(q.tailLife&&(!q.nextTrail||q.age>=q.nextTrail)){
        q.nextTrail=q.age+.08;newTrails.push({id:this.id("ink"),owner:q.owner,kind:"brush",origin:"trail",x:q.x,y:q.y,vx:0,vy:0,
          r:5,rotation:q.rotation,speed:0,pierce:5,age:0,life:q.tailLife,hit:new Set(),damage:q.tailDamage,bodyMul:q.bodyMul,sealMul:0});
      }
      const eligible=global.ScarletGear.canBreak(this.g,q.origin),contacts=[];
      for(const p of targets){
        const returnOnGuardian=q.origin==="returning"&&p.a?.boss&&p.slot;
        if(q.hit.has(p.key)||p.a?.dead||p.m&&!p.m.active||p.slot&&!p.slot.active||((p.slot||p.m)&&!eligible&&!returnOnGuardian))continue;
        if(q.volleyHits&&(q.volleyHits.get(p.key)||0)>=2)continue;
        // A painted body and a mounted tool can overlap in the flight direction.
        // Transparent body aim corridors let accurate primary fire reach the visible tool.
        if(eligible&&p.a?.boss&&!p.slot&&q.vy<0&&p.a.slots.some(slot=>{
          if(!slot.active||!slot.breakable||q.hit.has(p.a.id+"/"+slot.id)||slot.y>=oy)return false;
          const atToolX=ox+(slot.y-oy)*q.vx/q.vy;
          return Math.abs(atToolX-slot.x)<=slot.r+q.r;
        }))continue;
        const t=nearSegment(ox,oy,q.x,q.y,p.x,p.y,p.r+q.r);
        if(t!==Infinity)contacts.push({p,t});
      }
      contacts.sort((a,b)=>a.t-b.t||Number(!!b.p.slot)-Number(!!a.p.slot));
      for(const {p} of contacts){
        if(this.mode!=="playing"||q.dead||p.a?.dead||p.slot&&!p.slot.active||p.m&&!p.m.active)continue;
        q.hit.add(p.key);if(q.volleyHits)q.volleyHits.set(p.key,(q.volleyHits.get(p.key)||0)+1);
        this.deal(p,q.damage*(p.slot||p.m?q.sealMul:q.bodyMul),q);
        if(q.flare)this.emberFlare(q.flare,p);
        if(q.bodySplashRadius&&!p.m){for(const z of targets)if(z.a&&!z.slot&&z.a!==p.a&&!z.a.dead&&Math.hypot(z.x-p.x,z.y-p.y)<=q.bodySplashRadius+z.r)this.deal(z,q.damage*.5*q.bodyMul);}
        if(--q.pierce<=0){if(q.origin==="outbound"){q.reverse=true;break;}q.dead=true;}
      }
      if(q.life<=0||q.y<-36||q.y>H+35||q.x<-36||q.x>W+36)q.dead=true;
    }
    this.friendly=this.friendly.filter(q=>!q.dead);this.friendly.push(...newTrails.slice(0,Math.max(0,280-this.friendly.length)));
  }
  emberFlare(flare,impact){
    if(!flare||flare.spent)return;
    flare.spent=true;
    this.bursts.push({id:this.id("ember"),kind:"ember",x:impact.x,y:impact.y,width:flare.radius,life:.23,maxLife:.23});
    for(const a of this.actors)if(a!==impact.a&&a.visible&&!a.dead&&Math.hypot(a.core.x-impact.x,a.core.y-impact.y)<=flare.radius+a.core.r)this.deal({a},flare.damage);
  }
  deal(p,damage,shot){
    if(p.m){
      if(!p.m.active)return;
      p.m.hp=Math.max(0,p.m.hp-damage);
      if(p.m.spiritKnot){
        if(p.m.hp===0)global.SkiesSpiritPatterns.cut(this,p.m);
        return;
      }
      if(p.m.isRouteSeal){
        const action=this.routeAction;
        if(!action||!p.m.active)return;
        action.progress=(action.step+1-p.m.hp/p.m.maxHp)/action.count;
        if(p.m.hp===0){
          p.m.active=false;this.routeTarget=null;
          if(global.SkiesRouteActions.advanceStep(action))this.finishRouteAction(true);
        }
        return;
      }
      if(p.m.hp===0){
        if(p.m.kind==="guardianTask")this.finishGuardianTask(p.m);
        else this.completeMarker(p.m);
      }
      return;
    }
    const a=p.a;if(a.dead)return;
    if(global.SkiesSpiritPatterns.reflect(this,p,shot))return;
    if(p.slot){
      const s=p.slot;
      if(!s.active||s.wardLocked||(a.kind==="B05"&&s.listening&&!s.beatOpen))return;
      const multiplier=a.boss?global.SkiesBosses.armorFactor(s,shot):1;
      s.hp=clamp(s.hp-damage*multiplier,0,s.maxHp);if(s.hp===0)this.breakSeal(a,s);return;
    }
    let amount=damage;
    const bound=a.kind==="B02"&&a.phase!=="liberated";
    if(bound||(a.boss&&a.slots.slice(0,2).every(s=>s.active)))amount*=a.meta.chipMultiplier;
    // A body hit alone cannot erase a route obligation or release an anchored guardian.
    const missingSource=a.boss&&a.kind!=="B16"&&(
      a.meta.kind==="routeGuardian"?a.phase!=="exposed":this.objDone<this.objNeed
    );
    const rescued=a.rescue&&!a.rescue.finished;
    const floor=rescued?Math.ceil(a.maxHp*(a.kind==="B16"?.42:.32)):bound||missingSource?1:0;
    if(a.coreSource)amount*=2.25;
    a.hp=Math.max(floor,a.hp-amount);
    if(a.coreSource&&!a.desperation&&a.hp>0&&a.hp<a.maxHp*.30){
      a.desperation=true;
      const core=a.coreSource;
      const pattern=global.SkiesBosses.coreScore(this.stage,a.spec,true);
      if(core.locked||core.count===0){core.nextPattern=pattern;}
      else{core.pattern=pattern;core.count=0;}
      if(a.phase==="exposed")a.flowCue={en:"Last seal · aim at the burning center",zhHant:"最後一道印記・瞄準發亮的核心"};
      this.emit("guardianDesperation",{id:a.kind,pattern});
    }
    if(a.hp<=0)this.destroy(a,shot);
  }
  // Sample simulation time, so backgrounding or pausing costs no rescue time.
  // Health and rescue milestones are monotonic inside a phase. Ordinary movement,
  // shots hitting an invulnerable core and a drum's repeating beat are not progress.
  updateGuardianGuidance(a){
    const watch=a.watch;
    if(this.t<watch.nextCheck)return;
    watch.nextCheck=this.t+.2;
    const markers=this.markers.filter(m=>m.active&&!m.locked);
    const progress=[a.phase,Math.ceil(a.hp),this.objDone,a.rescue?.index,
      ...a.slots.map(slot=>Math.ceil(slot.hp)),
      ...markers.map(m=>m.id+":"+Math.floor((m.progress||0)*10)+":"+Math.ceil(m.hp||0))].join("|");
    if(progress!==watch.signature){watch.signature=progress;watch.lastProgress=this.t;}
    const idle=this.t-watch.lastProgress,age=this.t-a.born;
    // Small incidental hits from a rider circling the edge must not reset the whole encounter forever.
    const remaining=Math.min(GUARDIAN_ESCAPE_SEC-idle,GUARDIAN_LIMIT_SEC-age);
    if(remaining<=0){
      this.finish("failed","guardianEscaped");
      return;
    }
    if(!a.guidance&&idle<GUARDIAN_HINT_SEC&&age<GUARDIAN_LATE_HINT_SEC)return;
    if(!a.guidance){
      for(const slot of a.slots){
        if(slot.breakable)slot.r+=6;
        // Restore a complete visible warning before the slower guided volleys begin.
        slot.locked=false;slot.warning=0;slot.next=Math.max(slot.next,this.t+slot.warnSec+1);
      }
      this.emit("guardianGuidance",{id:a.kind});
    }
    const mark=markers.find(m=>m.kind==="guardianTask"||m.kind==="post"||m.kind==="seam") ||
      (this.objDone<this.objNeed&&markers.find(m=>m.kind==="objective"||m.kind==="fare"));
    const tool=a.slots.find(slot=>slot.active&&slot.breakable&&!slot.wardLocked&&
      (slot.id===a.meta.tool||a.kind==="B02"||a.kind==="B01"));
    const aim=mark?!!mark.destructible:true;
    const point=mark||tool||a.core;
    let en=aim?"Line up below the ring and keep firing":"Fly into the ring";
    let zhHant=aim?"飛到光圈下方，持續射擊":"飛進光圈";
    if(mark?.verb==="escort"||mark?.verb==="holdRoute"||mark?.verb==="trackSource"){
      en="Stay beside the ring as it moves";zhHant="跟著光圈移動，留在圈內";
    }
    const secondsLeft=Math.ceil(remaining);
    if(secondsLeft<=15){en+=" · Guardian leaves in "+secondsLeft+"s";zhHant+="・守關者將於 "+secondsLeft+" 秒後撤離";}
    a.guidance={x:point.x,y:point.y,r:point.r,kind:aim?"aim":"move",en,zhHant,secondsLeft};
  }
  rescueWake(a){
    const region=this.stage.regionId;
    if((region<6&&!this.campaignTempo)||this.assist||a.coreSource||a.dead)return;
    // Once a mounting breaks, the loose ward casts a slower echo from the
    // center. The retired side and its projectiles stay clear.
    const oneMount=a.slots.slice(0,2).some(slot=>slot.active);
    // A relay leaves one original mounting on duty while the player reaches
    // its remaining marker. Give that task a readable single-source window.
    if(this.campaignTempo && oneMount && a.rescue?.structure==="relay")return;
    const interval=oneMount ? (this.campaignTempo?.wakeWithMount??2.22)
                            : (this.campaignTempo?.wakeAlone??1.25);
    if(a.rescueWake){
      const wake=a.rescueWake;
      const nextInterval=interval*wake.cadenceScale;
      if(!wake.locked)wake.next=Math.min(wake.next,this.t+Math.max(wake.warnSec,nextInterval));
      wake.interval=nextInterval;
      return;
    }
    const pattern=["bellRing","talismanSpiral","twinTide"][(this.stage.ordinal+1)%3];
    const wake=this.slot(a,"wardEcho",0,pattern,interval,1,1.10);
    wake.coreSource=true;wake.cadenceScale=wake.interval/interval;
    wake.x=a.core.x;wake.y=a.core.y;a.rescueWake=wake;a.slots.push(wake);
  }
  openGuardianCore(a){
    if(a.coreSource)return;
    const owners=new Set(a.slots.map(slot=>slot.owner));
    for(const slot of a.slots){slot.active=false;slot.locked=false;slot.warning=0;}
    this.pending=this.pending.filter(q=>!owners.has(q.owner));
    this.shots=this.shots.filter(q=>!owners.has(q.owner));
    const region=this.stage.regionId,late=region>=6;
    const pattern=global.SkiesBosses.coreScore(this.stage,a.spec,false);
    const interval=this.campaignTempo?.core??(late&&!this.assist?[1.28,1.32,1.26][region-6]:2.4);
    const core=this.slot(a,a.kind==="B02"?"grudgeKnot":"heartSeal",0,pattern,interval,1.02,1.08);
    core.coreSource=true;core.x=a.core.x;core.y=a.core.y;
    a.slots.push(core);a.coreSource=core;
    a.hp=Math.min(a.hp,Math.ceil(a.maxHp*.46));
    this.emit("guardianCore",{id:a.kind,pattern});
  }
  nextGuardianTask(a){
    const flow=a.rescue;
    if(flow.index<flow.steps.length){this.addGuardianTask(a,flow.index);return;}
    flow.finished=true;a.flowProgress=null;
    if(flow.structure==="shelter"){
      a.phase="disarm";
      a.slots[0].wardLocked=false;
      a.flowCue=this.stage.guardianFirstAction;
    }else if(a.kind==="B16"){
        this.openGuardianCore(a);
        a.phase="openSeam";
        const x=clamp(a.x+a.reg.ports[a.meta.tool].dx,62,328);
        this.markers.push({id:this.id("seam"),kind:"seam",active:true,x,y:392,r:28,rotation:0,label:{en:"Release seam",zhHant:"退榫"}});
        a.flowCue={en:"Fly through the seam or break the crown",zhHant:"穿過退榫，或擊破玉冠"};
    }else{
        this.openGuardianCore(a);
        a.phase="exposed";a.flowCue={en:"Disperse the seal at the center",zhHant:"擊散中央鬆開的印記"};
    }
    this.emit("phase",{id:a.kind,phase:a.phase});
  }
  addGuardianTask(a,index){
    const flow=a.rescue,step=flow.steps[index],paired=flow.structure==="relay";
    const ordinal=this.stage.ordinal,finale=a.kind==="B16";
    let side=(ordinal+index)%2?-1:1;
    if(paired){
      const primaryIsLeft=a.reg.ports[a.meta.tool].dx<=a.reg.ports[a.meta.independent].dx;
      side=(index===0)===primaryIsLeft?-1:1;
    }
    if(flow.lastMark&&Math.abs(195+side*102-flow.lastMark.x)<136)side=-side;
    const guide=step.verb==="escort",cut=step.verb==="breakSource";
    const startX=guide?195+side*(finale?124:88):195+side*(cut?76:112);
    const y=guide?(finale?336:352):cut?264:440;
    const radius=cut?22:guide?39:32;
    const marker={...step,id:this.id("ward"),kind:"guardianTask",active:true,finale,bossId:a.id,
      x:startX,y,r:radius+(this.assist?5:0),startX,startY:y,side,age:0,rotation:0,progress:0,
      destructible:cut,hp:cut?(finale?14:9):0,held:0,ageNear:0,passengers:0};
    marker.maxHp=marker.hp;
    if(paired)marker.pairIndex=index;
    if(this.stage.id==="S14"){marker.listening=true;marker.beatOpen=false;}
    if(flow.structure==="shelter"&&step.verb==="holdRoute"&&!marker.listening){
      marker.movingLoad=true;
      marker.destination={x:195-side*66,y:y+78};
      marker.cue={en:step.cue.en+" — follow it into place",zhHant:step.cue.zhHant+"，隨它移動到位"};
    }
    if(flow.structure==="handoff"&&step.verb==="crossGap"){
      marker.gateStep=0;
      marker.destination={x:195-side*69,y:y-82};
    }
    if(guide)marker.destination={x:195-side*(finale?124:94),y:finale?479:463};
    a.phase=flow.structure==="breach"?"rescue":flow.structure;
    a.flowCue=marker.cue;a.flowProgress={done:flow.index,need:flow.steps.length};
    this.markers.push(marker);
    this.emit("guardianTask",{id:a.kind,verb:step.verb,label:step.label,index:index+1,total:flow.steps.length});
  }
  advanceGuardianTask(m){
    const hero=this.hero;
    m.age+=FIXED;
    if(m.destructible){
      m.x=m.startX+Math.sin(m.age*.54)*37;
      m.y=m.startY+Math.sin(m.age*.83)*14;
      m.progress=1-m.hp/m.maxHp;
      return;
    }
    if(m.verb==="escort"){
      // The ferry advances while the rider screens it. It moors if the rider
      // breaks away to dodge. Every gained yard and boarded passenger is kept.
      const near=Math.hypot(hero.x-m.x,hero.y-m.y)<=m.r;
      if(near){
        const duration=m.finalLeg?6.5+(this.stage.ordinal%3)*.75:m.finale?18:this.stage.ordinal===1?10:8.5+(this.stage.ordinal%4);
        m.progress=clamp(m.progress+FIXED*(this.assist?1.18:1)/duration,0,1);
        const u=m.progress;
        m.x=m.startX+(m.destination.x-m.startX)*u;
        m.y=m.startY+(m.destination.y-m.startY)*u+Math.sin(2*Math.PI*u)*38;
        if(m.finale)m.passengers=Math.min(7,Math.floor(7*u+1e-7));
      }
    }else if(m.verb==="holdRoute"){
      const wetSlips=this.stage.ordinal===2;
      if(m.movingLoad){
        const u=m.progress;
        m.x=m.startX+(m.destination.x-m.startX)*u;
        m.y=m.startY+(m.destination.y-m.startY)*u-26*Math.sin(Math.PI*2*u);
      }else m.x=m.startX+Math.sin(m.age*(wetSlips?.64:.42))*(wetSlips?41:18);
      const near=Math.hypot(hero.x-m.x,hero.y-m.y)<=m.r;
      if(m.listening)m.beatOpen=!!this.boss?.slots[0].beatOpen;
      const duration=m.listening?1:m.movingLoad?7.5:wetSlips?7.2:3.2;
      if(near&&(!m.listening||m.beatOpen))m.progress=clamp(m.progress+FIXED*(this.assist?1.25:1)/duration,0,1);
    }else{
      m.x=m.startX+Math.sin(m.age*.7)*27;
      m.y=m.startY+Math.sin(m.age*.49)*19;
      if(nearSegment(this.lastHero.x,this.lastHero.y,hero.x,hero.y,m.x,m.y,m.r)!==Infinity){
        if(m.gateStep===0){
          m.gateStep=1;m.progress=.5;
          m.startX=m.destination.x;m.startY=m.destination.y;m.x=m.startX;m.y=m.startY;m.destination=null;m.age=0;
          this.boss.flowCue={en:"Fly through the far side of the opening",zhHant:"穿過缺口另一端"};
        }else m.progress=1;
      }
    }
    if(m.progress>=1)this.finishGuardianTask(m);
  }
  finishGuardianTask(m){
    const a=this.boss;
    if(!m.active||!a||a.dead||m.bossId!==a.id)return;
    m.active=false;m.progress=1;
    if(m.pairIndex!==undefined&&!m.finalLeg){
      const handover=global.SkiesBosses.parcel(this.stage.id,m.pairIndex);
      // Leave the original marker retired. A second hit on the freed object
      // in the same collision pass must never count as a completed delivery.
      const parcel={...handover,id:this.id("parcel"),kind:"guardianTask",bossId:a.id,
        pairIndex:m.pairIndex,finalLeg:true,side:m.side,active:true,destructible:false,
        x:m.x,y:m.y,startX:m.x,startY:m.y,r:this.assist?45:40,
        age:0,rotation:0,progress:0,passengers:0,
        destination:{x:195+m.side*53,y:m.pairIndex===0?526:468}};
      this.markers.push(parcel);
      a.flowCue=parcel.cue;
      // A brief opening pays for freeing the cargo; losing contact leaves it
      // moored with its progress intact while the firing source stays live.
      const source=a.slots[m.pairIndex];
      source.locked=false;source.warning=0;source.next=Math.max(source.next,this.t+source.warnSec+1);
      this.emit("guardianParcel",{id:a.kind,label:parcel.label,index:m.pairIndex+1});
      return;
    }
    this.g.score+=45;
    for(let i=0;i<6;i++)this.petal(m.x,m.y);
    this.emit("guardianTaskComplete",{id:a.kind,verb:m.verb,label:m.label,passengers:m.passengers,index:(m.pairIndex??a.rescue.index)+1});
    a.rescue.lastMark={x:m.x,y:m.y};
    a.rescue.index++;
    if(m.pairIndex!==undefined){
      const source=a.slots[m.pairIndex];
      if(source.active)this.breakSeal(a,source);
      if(a.rescue.index<a.rescue.steps.length){
        const other=this.markers.find(marker=>marker.active&&marker.bossId===a.id);
        a.flowCue=other.cue;a.flowProgress={done:1,need:2};
        return;
      }
    }
    this.nextGuardianTask(a);
  }
  breakSeal(a,s){
    s.active=false;s.warning=0;const owner=s.owner;
    this.spiritHazards=this.spiritHazards.filter(h=>h.owner!==owner);
    const removed=this.shots.filter(q=>q.owner===owner);
    for(const q of removed)this.petal(q.x,q.y);
    this.shots=this.shots.filter(q=>q.owner!==owner);this.pending=this.pending.filter(q=>q.owner!==owner);
    for(let n=0;n<7;n++)this.petal(s.x,s.y);
    this.g.score+=75;this.emit("seal",{actorId:a.id,bossId:a.boss?a.kind:null,slotId:s.id,owner,removed:removed.length});
    if(a.boss){
      a.stagger=this.t+(this.stage.regionId>=6?.20:.60);
      this.rescueWake(a);
      if(a.kind==="B02"){
        this.objDone=a.slots.slice(0,2).filter(slot=>!slot.active).length;this.objective.done=this.objDone;
        this.emit("objective",{objectId:"bothClamps",done:this.objDone});
        if(a.slots.every(z=>!z.active)){
          a.phase="mooring";this.markers.push({id:this.id("post"),kind:"post",active:true,x:330,y:425,r:30,rotation:0,label:{en:"Mooring post",zh_hant:"繫柱"}});
          this.emit("phase",{id:a.kind,phase:a.phase});}
      }else if(a.rescue&&!a.rescue.started&&(s.id===a.meta.tool||a.kind==="B01")){
        a.rescue.started=true;
        if(a.kind==="B16"){
          // The predecessor answers for the torn sleeve until its own seal is cut.
          const witness=a.slots[1];
          if(witness.active){
            witness.pattern="newMandate";witness.locked=false;witness.warning=0;witness.next=this.t+1.8;
          }
        }
        this.nextGuardianTask(a);
      }
      const primaryOrFurnace=s.id===a.meta.tool||a.kind==="B01";
      if(a.meta.kind!=="routeGuardian"&&a.kind!=="B02"&&a.kind!=="B16"&&primaryOrFurnace&&this.objDone===0){
        this.objDone=1;this.objective.done=1;
        this.emit("objective",{objectId:this.objective.objectId,done:1});
      }
      if(a.phase==="disarm"&&s.id===a.meta.tool){
        a.phase="exposed";a.flowCue={en:"Disperse the seal at the center",zhHant:"擊散中央鬆開的印記"};
        this.openGuardianCore(a);this.emit("phase",{id:a.kind,phase:a.phase});
      }
    }
    this.tryRelease(s.id);
    if(this.stats.bellBullets&&removed.length>=this.stats.bellBullets&&this.g.charge<3){
      this.g.charge++;this.emit("bellCharge",{slotId:s.id,charge:this.g.charge,removed:removed.length});
    }
  }
  tryRelease(slotId){
    if(this.releaseArmed&&!this.releaseUsed&&this.g.charge===3){
      this.releaseUsed=true;this.g.charge=0;
      const v=this.stats,b={id:this.id("release"),kind:"release",x:this.hero.x,y:this.hero.y,width:v.releaseWidth,damage:v.releaseDamage,maxLife:v.releaseSec,life:v.releaseSec,hit:new Set()};
      this.beams.push(b);this.bursts.push({...b});this.emit("release",{width:b.width,damage:b.damage,slotId});}
  }
  resolveBeams(){
    for(const b of this.beams){for(const a of this.actors)if(!a.dead&&a.visible&&!b.hit.has(a.id)&&a.core.y<b.y&&Math.abs(a.core.x-b.x)<=b.width/2+a.core.r){
      b.hit.add(a.id);this.deal({a},b.damage);}
      b.life-=FIXED;}
    this.beams=this.beams.filter(b=>b.life>0);
  }
  escapeSpirit(a){
    a.dead=true;
    if(!a.creditable)return;
    const group=this.groups.get(a.group);
    if(group.creditable&&this.risk.chain){
      this.risk.chain=0;this.emit("chainBreak");
    }
    group.escaped++;
  }
  destroy(a,shot){
    if(a.dead)return;a.dead=true;
    if(a.boss){this.phaseClear(a);return;}
    const bounty=a.carrier?110:(a.event.killScore??60);
    this.g.score+=bounty;
    if(shot&&["primary","outbound","returning","beam","tip"].includes(shot.origin)&&
        Math.hypot(this.hero.x-a.x,this.hero.y-a.y)<=POINT_BLANK_RANGE&&
        Math.hypot(shot.startX-a.x,shot.startY-a.y)<=POINT_BLANK_RANGE){
      const bonus=Math.ceil(bounty/2);
      this.g.score+=bonus;this.risk.pointBlankScore+=bonus;this.risk.pointBlankKills++;
      this.emit("pointBlank",{x:a.x,y:a.y,bonus});
    }
    if(a.creditable)this.groups.get(a.group).kills++;
    // Clearing most of a formation while it is still attacking advances the
    // approach clock. Spread weapons can earn the same bonus by sweeping a swarm.
    if(a.creditable && (a.event.encounter||a.event.creditable!==false)){
      const group=this.groups.get(a.group);
      const fast=this.t-a.born<a.event.durationSec*.78;
      const enough=a.standard||group.kills>=Math.ceil(group.total*.65);
      if(fast && enough && !group.paceEarned){
        group.paceEarned=true;
        const credit=a.event.encounter?7:3.5;
        this.paceCredit+=Math.max(0,Math.min(credit,this.finalSceneAt*.2-this.paceCredit-this.paceSaved));
        if(a.event.encounter)this.emit("setPieceClear");
      }
    }
    for(const s of a.slots)this.pending=this.pending.filter(q=>q.owner!==s.owner);
    if(a.carrier)this.addDrop(a.id+"/power","power",null,a.x,Math.max(92,a.y));
    this.bursts.push({id:this.id("spark"),kind:"spark",sourceKind:a.sourceKind||a.kind,x:a.x,y:a.y,width:25,life:.22,maxLife:.22});
  }
  phaseClear(a){
    this.guardianResolved=true;
    if(a.kind==="B16"&&this.objDone<this.objNeed){
      // The alternate canon route breaks the working crown after the writing sleeve hands over.
      this.objDone=this.objNeed;this.objective.done=this.objNeed;
      this.objective.resolution="brokenCore";
      this.emit("objective",{objectId:this.objective.objectId,done:this.objDone,method:"brokenCore"});
    }
    a.phase=a.kind==="B15"?"yielded":a.kind==="B16"?"relinquished":a.kind==="B02"?"spared":"resolved";
    const owners=new Set(a.slots.map(slot=>slot.owner));
    for(const q of this.shots)if(owners.has(q.owner))this.petal(q.x,q.y);
    this.shots=this.shots.filter(q=>!owners.has(q.owner));
    this.pending=this.pending.filter(q=>!owners.has(q.owner));
    this.emit("phase",{id:a.kind,phase:a.phase,fate:a.fate});
    if(this.objDone>=this.objNeed)this.finish("clear");
    else this.exitAt=this.t;
  }
  petal(x,y){if(this.petals.length>=100)this.petals.shift();const life=.34+this.random()*.25;this.petals.push({id:this.id("p"),kind:"petal",x,y,
    vx:(this.random()-.5)*54,vy:13+this.random()*26,rotation:this.random()*6.28,life,maxLife:life});}
  creditFormations(){
    for(const f of this.groups.values())if(f.creditable&&!f.credited&&!f.escaped&&f.kills===f.total){
      f.credited=true;this.formations++;this.g.charge=Math.min(3,this.g.charge+1);
      this.risk.chain++;this.risk.bestChain=Math.max(this.risk.bestChain,this.risk.chain);
      const multiplier=Math.min(MAX_CHAIN_MULTIPLIER,this.risk.chain),base=this.stats.formationScore;
      this.risk.chainScore+=(multiplier-1)*base;this.g.score+=multiplier*base;
      this.emit("formation",{id:f.id,charge:this.g.charge,formations:this.formations,multiplier});}
  }
  hurt(){
    if(this.mode!=="playing"||this.t<this.safeUntil||this.hero.inv>0)return;
    if(this.routeWard>0){
      this.routeWard=0;this.hero.inv=.85;this.emit("routeWardBreak");return;
    }
    this.hits++;this.scouts.recoverUntil=this.t+5;this.g.hp--;this.hero.hp=this.g.hp;this.hero.inv=this.stats.immunitySec*(this.assist?2:1);
    this.bursts.push({id:this.id("hit"),kind:"hit",x:this.hero.x,y:this.hero.y,width:35,life:.4,maxLife:.4});
    this.emit("hit",{hp:this.g.hp});if(this.g.hp<=0)this.finish("failed");
  }
  graze(q,ox,oy){
    if(q.grazed||this.hero.inv>0||this.t<this.safeUntil||this.mode!=="playing")return;
    const ax=ox-this.lastHero.x,ay=oy-this.lastHero.y,bx=q.x-this.hero.x,by=q.y-this.hero.y;
    const rim=q.r+4+11;
    // Score a completed pass, only when the projectile leaves the outer rim.
    if(bx*bx+by*by<=rim*rim||nearSegment(ax,ay,bx,by,0,0,rim)===Infinity)return;
    q.grazed=true;this.risk.grazes++;
    let charged=false;
    if(this.g.charge<3&&++this.risk.grazeStep===GRAZES_PER_CHARGE){
      this.risk.grazeStep=0;this.risk.grazeCharge++;this.g.charge++;charged=true;
    }
    this.emit("graze",{x:q.x,y:q.y,angle:Math.atan2(q.vy,q.vx),charge:this.g.charge,charged});
  }
  advanceHostiles(){
    const h=this.hero,l=this.lastHero;for(const q of this.shots){
      if((q.kind==="swordQi"||q.kind==="ghostWisp")&&global.SkiesBosses.specialShot(q,this,FIXED))continue;
      const ox=q.x,oy=q.y;q.x+=q.vx*FIXED;q.y+=q.vy*FIXED;q.life-=FIXED;
      if(q.life<=0||q.x<-22||q.x>412||q.y<-30||q.y>745){q.dead=true;continue;}
      const a=this.routeAction;
      if(a?.verb==="shelter"&&a.phase==="live"){
        const p=a.points[0];
        if(nearSegment(ox,oy,q.x,q.y,p.x,p.y,p.r+q.r)!==Infinity){q.dead=true;this.petal(q.x,q.y);continue;}
      }
      if(nearSegment(ox-l.x,oy-l.y,q.x-h.x,q.y-h.y,0,0,q.r+4)!==Infinity){q.dead=true;this.hurt();}
      else this.graze(q,ox,oy);
    }this.shots=this.shots.filter(q=>!q.dead);
  }
  bodyContacts(){
    this.gateRails.length=0;
    const feature=this.route.feature;
    if(feature?.encounter.type==="gauntlet" && this.groups.has(feature.id) && !this.boss){
      // Adjacent gate carriers hold a luminous bar between them. A missing carrier
      // opens both of its links. The authored gap moves by one lane each rank.
      const lanes=feature.encounter.lanes,gap=feature.encounter.gap;
      let previous=null;
      for(const a of this.actors){
        if(a.group!==feature.id||a.dead||!a.visible)continue;
        const row=Math.floor(a.i/(lanes-1)),index=a.i%(lanes-1);
        if(previous&&index!==0&&a.i===previous.i+1&&index!==(gap+row)%lanes){
          const bar={x1:previous.x,y1:previous.y,x2:a.x,y2:a.y};
          this.gateRails.push(bar);
          if(!this.hero.inv && this.mode==="playing"){
            const midX=(this.hero.x+this.lastHero.x)/2,midY=(this.hero.y+this.lastHero.y)/2;
            if(nearSegment(bar.x1,bar.y1,bar.x2,bar.y2,this.hero.x,this.hero.y,7)!==Infinity||
               nearSegment(bar.x1,bar.y1,bar.x2,bar.y2,midX,midY,7)!==Infinity)this.hurt();
          }
        }
        previous=a;
      }
    }
    if(this.hero.inv||this.mode!=="playing")return;
    for(const a of this.actors)if(a.visible&&!a.dead&&nearSegment(this.lastHero.x,this.lastHero.y,this.hero.x,this.hero.y,a.core.x,a.core.y,a.core.r+4)!==Infinity){this.hurt();break;}
  }
  addDrop(id,kind,gearId,x,y,choiceGroup){
    const v=this.stats;this.drops.push({id,kind,gearId,choiceGroup,x,y,r:10,vx:0,vy:v.dropFall,rotation:0,life:v.dropLife,maxLife:v.dropLife});
    this.emit("drop",{id,kind,gearId,x,y,choiceGroup});
  }
  updateDrops(){
    const h=this.hero,l=this.lastHero,contacts=[];
    for(const p of this.drops){const oy=p.y;p.y+=p.vy*FIXED;p.life-=FIXED;
      if(p.life<=0||p.y>H+16){p.dead=true;continue;}
      const toi=nearSegment(l.x-p.x,l.y-oy,h.x-p.x,h.y-p.y,0,0,this.stats.pickupRadius+p.r);
      if(toi===Infinity)continue;
      if(p.kind==="power"){const out=global.ScarletGear.power(this.g,p.id);if(out.ok){p.dead=true;this.refresh();this.emit("pickup",{id:p.id,kind:"power",rank:this.g.rank,score:out.score});}}
      else contacts.push({id:p.gearId,dropId:p.id,toi,choiceGroup:p.choiceGroup});
    }
    if(contacts.length){
      for(const out of global.ScarletGear.equipContacts(this.g,contacts)){
        for(const drop of this.drops)if(drop.id===out.dropId||(out.choiceGroup&&drop.choiceGroup===out.choiceGroup))drop.dead=true;
        if(out.id!==out.previous){
          if(out.slot==="weapon")this.weaponBeat=0;
          if(out.slot==="modifier")this.modifierBeat=0;
        }
        this.emit("pickup",{id:out.dropId,kind:"gear",gearId:out.id,slot:out.slot,previous:out.previous,choiceGroup:out.choiceGroup});
      }this.refresh();}
    this.drops=this.drops.filter(p=>!p.dead);
  }
  addObjective(index){
    const s=this.stage.objectiveSpec,verb=s.verb;
    const x=64+((this.stage.ordinal*41+index*83)%260),destructible=verb==="breakSource";
    const kind=verb==="guidedCatch"?"fare":"objective";
    this.markers.push({id:this.stage.id+"/obj/"+index,index,kind,verb,active:true,destructible,hp:5,x,y:destructible?207:405,
      bx:x,r:destructible?17:22,rotation:0,age:0,held:0,label:s.cue,owner:this.run+"/objective/"+index,nextShot:this.t+2.5});
    this.emit("objectiveOpen",{objectId:s.objectId,index,verb});
  }
  updateMarkers(){
    for(const m of this.markers){
      if(!m.active)continue;
      if(m.kind==="guardianTask"){this.advanceGuardianTask(m);continue;}
      if(m.kind==="post"||m.kind==="seam"){
        if(nearSegment(this.lastHero.x,this.lastHero.y,this.hero.x,this.hero.y,m.x,m.y,m.r)===Infinity)continue;
        m.active=false;const a=this.boss;if(m.kind==="post"&&a?.phase==="mooring"){
          a.phase="liberated";a.freedAt=this.t;this.openGuardianCore(a);
          this.emit("objective",{objectId:"mooringPost",done:this.objDone});this.emit("phase",{id:a.kind,phase:a.phase});
        }else if(m.kind==="seam"&&a?.kind==="B16"&&a.rescue?.finished){
          this.objDone=this.objNeed;this.objective.done=this.objDone;
          this.objective.resolution="crossedSeam";
          this.emit("objective",{objectId:"releaseSeam",done:this.objDone,method:"crossedSeam"});a.hp=0;this.destroy(a);
        }continue;
      }
      m.locked=m.verb==="crossSequence"&&m.index!==this.objDone;if(m.locked)continue;
      m.age+=FIXED;
      if(m.verb==="guidedCatch"){if(this.stage.id==="S01"){m.x+=(this.hero.x-m.x)*.058;m.y+=(this.hero.y-m.y)*.038;}
        else m.y=405+85*Math.sin(m.age*.42);}
      else if(m.verb==="escort"){m.x=m.bx+40*Math.sin(m.age*.5);m.y=418+40*Math.cos(m.age*.4);}
      else if(m.verb==="trackSource"){m.x=m.bx+49*Math.sin(m.age*.48);m.y=376+18*Math.cos(m.age*.57);}
      else if(m.verb==="crossWake")m.x=m.bx+35*Math.sin(m.age*.56);
      else if(m.verb==="crossGap")m.x=m.bx+24*Math.sin(m.age*.72);
      if(m.destructible){
        if(this.t>=this.safeUntil&&!this.objective.exitReady&&this.t>=m.nextShot){m.nextShot=this.t+3.7;const angle=Math.atan2(this.hero.x-m.x,this.hero.y-m.y);
          this.pending.push({at:this.t+.5,owner:m.owner,x:m.x,y:m.y,angle,speed:101,kind:"shot_seed"});}
      }else if(nearSegment(this.lastHero.x,this.lastHero.y,this.hero.x,this.hero.y,m.x,m.y,m.r+3)!==Infinity){
        m.held+=FIXED;if(m.verb!=="holdRoute"&&m.verb!=="escort"&&m.verb!=="trackSource"||m.held>=.42)this.completeMarker(m);
      }else m.held=Math.max(0,m.held-.4*FIXED);
    }
    this.markers=this.markers.filter(m=>m.active);
  }
  completeMarker(m){if(!m.active)return;m.active=false;this.objDone++;this.objective.done=this.objDone;this.g.score+=65;
    if(m.destructible){
      const removed=this.shots.filter(q=>q.owner===m.owner);
      for(const q of removed)this.petal(q.x,q.y);
      this.shots=this.shots.filter(q=>q.owner!==m.owner);this.pending=this.pending.filter(q=>q.owner!==m.owner);
      this.emit("seal",{actorId:m.id,bossId:null,slotId:this.objective.objectId,owner:m.owner,removed:removed.length});this.tryRelease(this.objective.objectId);
    }
    this.emit("objective",{objectId:this.stage.objectiveSpec.objectId,index:m.index,done:this.objDone});}
}
const api={configure,create(opts={}){if(!data)throw Error("Configure campaign before flight");return new Flight(opts);},width:W,height:H,version:"1.0.0"};
global.SkiesEngine=api;if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof globalThis!=="undefined"?globalThis:this);
