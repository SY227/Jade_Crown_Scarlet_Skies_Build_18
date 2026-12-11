/* Exercise the packaged game at its own fixed tick using public snapshots and steering only. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const path = require('node:path');
const pilot = require('./flight_policy.js');

const [webDir, reportFile, mode = 'engage', seedText = '1,17,73', stageText = 'all'] = process.argv.slice(2);
if (!webDir || !reportFile || !['engage', 'incidental', 'learner', 'weave', 'still', 'carry', 'assist', 'recover', 'evade'].includes(mode)) {
  throw Error('Usage: node compare_flights.cjs Project/Web out.json [engage|incidental|learner|weave|still|carry|assist|recover] [1,17,73] [all|1,6,48]');
}
const web = path.resolve(webDir);
global.window = global;
const html = fs.readFileSync(path.join(web, 'index.html'), 'utf8');
const scriptOrder = [...html.matchAll(/<script\s+[^>]*?src=["']([^"']+)/g)].map(m => m[1]);
const scripts = scriptOrder.filter(name => name.startsWith('data/') || ['gear.js','bosses.js','engine.js','route-actions.js'].includes(name) || /(?:encounter|pacing|guardian-ritual|counterplay)/.test(name));
const checksums = {};
for (const name of scripts) {
  const file = path.join(web, name);
  checksums[name] = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  require(file);
}
SkiesEngine.configure(SKIES_DATA);
const seeds = seedText.split(',').map(Number);
const stages = stageText === 'all' ? Array.from({length: 48}, (_, n) => n + 1) : stageText.split(',').map(Number);
assert(seeds.every(n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff));
assert(stages.every(n => Number.isInteger(n) && n >= 1 && n <= 48));
const round = n => n == null ? null : +n.toFixed(3);
const median = list => quantile(list, .5);
function quantile(list, position) {
  list = list.filter(Number.isFinite).sort((a, b) => a - b);
  if (!list.length) return null;
  const n = (list.length - 1) * position;
  return round(list[Math.floor(n)] + (n % 1) * (list[Math.ceil(n)] - list[Math.floor(n)]));
}
function reachable(s, point, limit) {
  const dx = point.x - s.hero.x, dy = point.y - s.hero.y;
  const scale = Math.min(1, limit / Math.max(.0001, Math.hypot(dx, dy)));
  return {x: s.hero.x + dx * scale, y: s.hero.y + dy * scale};
}
function selectInput(s, profile, approach, preference) {
  const spec = pilot.policies[profile] || {period: 6};
  if (profile === 'still') return reachable(s, {x:195, y:582}, 340 * spec.period / 60);
  if (profile === 'weave') return reachable(s, {x:195 + 127 * Math.sin(s.t * .61), y:574 + 19 * Math.sin(s.t * .44)}, 340 * spec.period / 60);
  const action = s.routeAction;
  if (approach && !s.boss && action?.points?.length) {
    // A visible objective icon becomes the desired steering target. Collision avoidance, turning
    // and speed are still handled by the same pilot as the reference build. No future waves read.
    const point = action.points.find(p => p.role === preference) || action.points.find(p => !['finish','next'].includes(p.role));
    if (point) {
      const follow = { ...point, id:action.id, active:true, destructible:point.role === 'seal' };
      // An arched gate must be entered on the open beat. Waiting inside a closed gate never counts.
      if (action.verb === 'cross' && !action.open) {
        follow.x += (point.x < 195 ? 1 : -1) * (point.r + 38);
      }
      return pilot.choose({...s, markers:[follow]}, profile);
    }
  }
  return pilot.choose(s, profile);
}
function simulate(n, seed, profile, approach, armory, assist) {
  const id = 'S' + String(n).padStart(2,'0');
  const route = [], phases = [], tasks = [], drops = [], taken = [], objectiveEvents = [];
  const startSlots = armory ? structuredClone(armory.slots) : null;
  let bossAt = null, passedTargets = 0, peakShots = 0, hits = 0, firstHit = null, maxInputSpeed = 0, longestQuiet = 0, quiet = 0;
  let bossId = null, lastTel = null, lastLive = null, firstLive = null, seenLive = new Set();
  let wardBreaks = 0;
  let firstEnemyShot = null, lastBossHP = null, lastDamage = null, longestFlatHP = 0;
  let hint = null, hintCount = 0, previousGuidance = false;
  const game = SkiesEngine.create({stageId:id, seed, assist, loadout:armory,
    onEvent:e => {
      if (e.type === 'routeActionStart') route.push({id:e.id, verb:e.verb, start:round(e.t)});
      if (e.type === 'routeActionEnd') {
        const event = route.find(r => r.id === e.id && r.end == null);
        assert(event, id + ' ends an unannounced route action ' + e.id);
        Object.assign(event, {end:round(e.t), success:!!e.success, reward:e.reward || null, score:e.score, overflow:e.overflow});
        // A pre-positioned rider can complete a one-step duty on the very first live tick.
        if(e.success && !seenLive.has(e.id)) {
          seenLive.add(e.id); event.firstLive=round(e.t);event.telegraphed=lastTel===e.id;
          firstLive??=e.t;lastLive=e.t;
        }
      }
      if (e.type === 'boss') {bossAt = e.t; bossId = e.id;}
      if (e.type === 'guardianTaskComplete') tasks.push({verb:e.verb,t:round(e.t)});
      if (e.type === 'drop' && e.kind === 'gear') drops.push(e.gearId);
      if (e.type === 'pickup' && e.kind === 'gear') {
        taken.push(e.gearId);
        if (armory) ScarletGear.bank(armory,e.gearId);
      }
      if (e.type === 'objective') objectiveEvents.push([e.objectId,round(e.t)]);
      if (e.type === 'hit') {hits++; firstHit ??= e.t;}
      if (e.type === 'routeWardBreak') wardBreaks++;
      if (e.type === 'phase' && e.fate) passedTargets++;
    }
  });
  let s = game.snapshot(), from = {...s.hero}, to = {...s.hero};
  const openingPractice = s.practice;
  if (armory) {
    assert.deepEqual(s.slots,startSlots);
    assert.equal(s.practice,armory.practice);
    assert.equal(s.hp,3); assert.equal(s.rank,1);
  }
  const period = pilot.policies[profile]?.period || 6;
  let lastInput = {x:s.hero.x,y:s.hero.y};
  const preference = (n + seed) % 2 === 0 ? 'charge' : 'ward';
  for (let frame = 0; frame < 60 * 440 && s.mode === 'playing'; frame++) {
    if (frame % period === 0) {
      from = {...s.hero};
      const steering = mode==='recover' && frame < 60*300 ? 'weave' : profile;
      to = selectInput(s,steering,approach,preference);
      if(mode==='evade' && s.boss) {
        const foe=s.actors.find(a=>a.boss);
        // Dodge visible threats while refusing to engage the guardian or touch its objective.
        const edge=(foe?.x??195)<195?363:27;
        const surrogate={...s,boss:null,actors:[],markers:[{x:edge,y:641,r:15,active:true}],routeAction:null,drops:[]};
        to=pilot.choose(surrogate,'expert');
      }
      assert(Number.isFinite(to.x) && Number.isFinite(to.y),id + ' invalid input');
    }
    const k = (frame % period + 1) / period;
    const input = {x:from.x + (to.x - from.x)*k, y:from.y + (to.y - from.y)*k};
    maxInputSpeed = Math.max(maxInputSpeed,60*Math.hypot(input.x-lastInput.x,input.y-lastInput.y));
    lastInput=input;
    s = game.step(1/60,input);
    if (s.routeAction) {
      const a = s.routeAction;
      for (const p of a.points) assert([p.x,p.y,p.r].every(Number.isFinite),id+' non-finite route point');
      if(a.phase==='tell')lastTel=a.id;
      if(a.phase==='live'){
        if(!seenLive.has(a.id)){
          seenLive.add(a.id);
          firstLive??=s.t; lastLive=s.t;
          const entry=route.find(r=>r.id===a.id);if(entry){entry.firstLive=round(s.t);entry.telegraphed=lastTel===a.id;}
        }
      }
    }
    if(s.shots.length && firstEnemyShot===null) firstEnemyShot=s.t;
    if(s.boss) {
      if(phases.at(-1)!==s.boss.phase) phases.push(s.boss.phase);
      if(lastBossHP===null || s.boss.hp<lastBossHP) lastDamage=s.t;
      longestFlatHP=Math.max(longestFlatHP,s.t-lastDamage);
      lastBossHP=s.boss.hp;
      const guidance=s.boss.guidance;
      if(guidance && !previousGuidance){
        hintCount++;
        if(!hint) hint={at:round(s.t),relativeToBoss:round(s.t-bossAt),kind:guidance.kind,en:guidance.en,zhHant:guidance.zhHant};
      }
      previousGuidance=!!guidance;
    }
    const shots=s.shots.filter(a=>a.x>=0&&a.x<=390&&a.y>=0&&a.y<=720).length;
    peakShots=Math.max(peakShots,shots);
    if(!s.boss && bossAt===null){
      const bodies=s.actors.some(a=>a.visible!==false&&!a.dead&&a.y>=0&&a.y<=720);
      quiet=shots||bodies?0:quiet+1/60;longestQuiet=Math.max(longestQuiet,quiet);
    }
  }
  return {stage:id, seed, pilot:profile, assist, preference, outcome:s.mode, at:round(s.t), hpLeft:s.hp,
    hits, firstHit:round(firstHit), firstEnemyShot:round(firstEnemyShot), longestFlatHP:round(longestFlatHP), hintCount, hint, failureReason:s.failureReason||null, objective:[s.objective.done,s.objective.need], objectiveEvents,
    boss:bossId, guardianAt:round(bossAt), guardianDuration:bossAt===null||s.mode!=='clear'?null:round(s.t-bossAt),
    phases, tasks, guardianResolved:s.guardianResolved, terminalGuardianEvents:passedTargets,
    firstLive:round(firstLive), lastLive:round(lastLive), route,
    wardBreaks, peakShots, longestQuiet:round(longestQuiet), maxInputSpeed:round(maxInputSpeed), drops, taken,
    ...(mode==='recover'?{switchToGuardianObjectivesAt:300}:{}),
    ...(armory ? {openingSlots:startSlots,openingPractice,closingSlots:{...s.slots}} : {})
  };
}
function compare() {
  const rows=[];
  for(const seed of seeds)for(const n of stages){
    const passive=mode==='incidental'||mode==='weave'||mode==='still'||mode==='recover';
    const primary= ['learner','weave','still'].includes(mode)?mode:mode==='assist'?'learner':'expert';
    const policies=[primary];
    if(['engage','incidental'].includes(mode))policies.push('stock','collector');
    const attempts=[];
    for(const p of policies) {
      const r=simulate(n,seed,p,!passive,null,mode==='assist');
      attempts.push(r);
      if(r.outcome==='clear')break;
    }
    rows.push({stage:n, seed, attempts});
  }
  return rows;
}
function campaign(){
  const rows=[];
  for(const seed of seeds){
    let bank=ScarletGear.cleanArmory(), completed={};
    for(const n of stages){
      const id='S'+String(n).padStart(2,'0'),attempts=[];
      for(let attempt=0;attempt<5;attempt++){
        if(attempt>=2)ScarletGear.fit(bank,'weapon','G01');
        const p=['expert','expert','stock','collector','stock'][attempt];
        const combatSeed=(Math.imul(2654435761,n)+Math.imul(seed,777)+attempt)>>>0;
        const r=simulate(n,combatSeed,p,true,bank,false);
        attempts.push(r);
        if(r.outcome==='clear'){
          completed[id]={clear:true};
          if(n===1&&!bank.owned.includes('G07'))ScarletGear.bank(bank,'G07',!bank.slots.modifier);
          if(ScarletGear.practices[id])ScarletGear.fitPractice(bank,id,completed);
          break;
        }
      }
      const prev=JSON.parse(JSON.stringify(bank));
      bank=ScarletGear.cleanArmory(prev,completed);
      assert.deepEqual(bank.slots,prev.slots);assert.deepEqual(bank.owned,prev.owned);
      rows.push({stage:n,seed,attempts,collected:bank.owned.length});
      if(!completed[id])break;
    }
  }
  return rows;
}
const rows=mode==='carry'?campaign():compare();
const final=rows.map(r=>r.attempts.at(-1)), cleared=final.filter(x=>x.outcome==='clear');
const allRoutes=final.flatMap(r=>r.route), present=allRoutes.filter(r=>r.end!==undefined);
const sum={stages:final.length,clears:cleared.length,firstAttemptClears:rows.filter(r=>r.attempts[0].outcome==='clear').length,
  medianGuardianAt:median(cleared.map(r=>r.guardianAt)),medianGuardianDuration:median(cleared.map(r=>r.guardianDuration)),
  guardianEntryP10:quantile(cleared.map(r=>r.guardianAt),.1), guardianEntryP90:quantile(cleared.map(r=>r.guardianAt),.9),
  medianFirstRouteLive:median(final.map(r=>r.firstLive)),longestWaitFirstRoute:round(Math.max(0,...final.map(r=>r.firstLive||0))),
  guardianPhasePaths:{},routeEvents:allRoutes.length,resolvedRouteEvents:present.length,successfulRouteEvents:present.filter(r=>r.success).length,
  routesByVerb:{},itemsCaught:[...new Set(final.flatMap(r=>r.taken))].length,unresolved:final.filter(r=>r.outcome!=='clear').map(r=>[r.stage,r.seed,r.outcome,r.at]),
  missedMandatory:cleared.filter(r=>r.objective[0]<r.objective[1]||!r.guardianResolved).map(r=>r.stage)};
for(const row of cleared){const k=row.phases.join('>');sum.guardianPhasePaths[k]=(sum.guardianPhasePaths[k]||0)+1;}
for(const r of allRoutes){const s=sum.routesByVerb[r.verb]??={opened:0,won:0};s.opened++;s.won+=r.success?1:0;}
const receipt={scope:'60 Hz shipping fixed-step simulation. No setter for health, gear, enemy state or time. Decision updates at 10 Hz for expert/stock, 15 Hz for collector and 4 Hz for learner with bounded steering. The pilot reads exact current actor and projectile geometry and uses auto-fire. Incidental pilots continue to engage combat, pick up gear and solve mandatory objectives while ignoring new route prompts. Separate per-stage runs begin with starter gear unless mode is carry. Times are simulation seconds. Results are not human difficulty, touch, frame-time or enjoyment measures.',mode,seeds,stages,scripts:checksums,pilotSHA256:crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'flight_policy.js'))).digest('hex'),sum,rows};
fs.writeFileSync(reportFile,JSON.stringify(receipt)+'\n');
console.log(JSON.stringify(sum));
if(['engage','incidental','carry'].includes(mode) && (cleared.length!==seeds.length*stages.length || sum.missedMandatory.length))process.exitCode=1;
