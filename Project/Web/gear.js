(function (global) {
  "use strict";
  let catalogue = new Map();
  const emptySlots = () => ({weapon:"G01", modifier:null, companion:null, relic:null});
  const slots = Object.keys(emptySlots());
  const practices = Object.freeze({
    S12: {en:"Hear the current",zhHant:"聽息",effect:{en:"Pick up supplies from a little farther away.",zhHant:"擴大飛行補給的拾取範圍。"}},
    S24: {en:"Follow the flow",zhHant:"行氣",effect:{en:"Floating supplies linger for one extra second.",zhHant:"飛行補給可多停留一秒。"}},
    S36: {en:"Discern intent",zhHant:"辨意",effect:{en:"Direct hits deal 8% more damage to seals.",zhHant:"直擊封印的傷害提高 8%。"}},
    S48: {en:"Return the breath",zhHant:"歸元",effect:{en:"Phoenix Release clears a wider path.",zhHant:"鳳凰解放能掃開更寬的通道。"}}
  });
  function configure(json) {
    const list = Array.isArray(json) ? json : json.items;
    if (!Array.isArray(list) || !list.some(item=>item.id==="G01"&&item.slot==="weapon") ||
        new Set(list.map(item=>item.id)).size!==list.length || list.some(item=>!slots.includes(item.slot))) {
      throw Error("Invalid equipment catalogue");
    }
    catalogue = new Map(list.map(entry => [entry.id, entry]));
    return api;
  }
  function cleanArmory(raw, wins={}) {
    const owned=new Set(["G01"]);
    if(Array.isArray(raw?.owned)) for(const id of raw.owned) if(catalogue.has(id)) owned.add(id);
    if(wins.S01?.clear) owned.add("G07");
    const fitted=emptySlots(), updated={};
    for(const slot of slots) {
      const id=raw?.slots?.[slot];
      if(owned.has(id) && catalogue.get(id)?.slot===slot) fitted[slot]=id;
      else if(slot==="modifier" && wins.S01?.clear && !Object.hasOwn(raw?.slots||{},slot)) fitted[slot]="G07";
    }
    for(const key of [...slots,"practice"]) {
      const stamp=raw?.updated?.[key];
      updated[key]=Number.isSafeInteger(stamp)&&stamp>0?stamp:0;
    }
    const learned=Object.keys(practices).filter(key=>wins[key]?.clear);
    const practice=learned.includes(raw?.practice)?raw.practice:
      raw?.practice===null||!learned.length?null:learned[0];
    return {owned:[...owned].sort(),slots:fitted,practice,updated};
  }
  // Each equipment position is a separate choice. Two open windows can prepare
  // different positions without one overwriting the other or losing an unlock.
  function mergeArmory(a,b) {
    const merged={owned:[...new Set([...a.owned,...b.owned])].sort(),slots:emptySlots(),practice:null,updated:{}};
    for(const key of [...slots,"practice"]) {
      const av=key==="practice"?a.practice:a.slots[key];
      const bv=key==="practice"?b.practice:b.slots[key];
      const useB=b.updated[key]>a.updated[key] || (b.updated[key]===a.updated[key] && String(bv||"")>String(av||""));
      const value=useB?bv:av;
      if(key==="practice") merged.practice=value; else merged.slots[key]=value;
      merged.updated[key]=Math.max(a.updated[key],b.updated[key]);
    }
    return merged;
  }
  function fit(armory,slot,id) {
    if(!slots.includes(slot) || (id===null && slot==="weapon")) return false;
    if(id!==null && (!armory.owned.includes(id) || catalogue.get(id)?.slot!==slot)) return false;
    if(armory.slots[slot]===id) return false;
    armory.slots[slot]=id;
    armory.updated[slot]=Math.max(Date.now(),armory.updated[slot]+1);
    return true;
  }
  function fitPractice(armory,id,wins) {
    if(id!==null && (!Object.hasOwn(practices,id) || !wins[id]?.clear)) return false;
    if(id===armory.practice) return false;
    armory.practice=id;
    armory.updated.practice=Math.max(Date.now(),armory.updated.practice+1);
    return true;
  }
  function bank(armory,id,autoFit=true) {
    const item=catalogue.get(id);
    if(!item) return false;
    const first=!armory.owned.includes(id);
    if(first) {armory.owned.push(id);armory.owned.sort();}
    if(autoFit) fit(armory,item.slot,id);
    return first;
  }
  function fresh(loadout) {
    const fitted=emptySlots();
    for(const slot of slots){
      const id=loadout?.slots?.[slot];
      if(catalogue.get(id)?.slot===slot) fitted[slot]=id;
    }
    const practice=Object.hasOwn(practices,loadout?.practice)?loadout.practice:null;
    return {slots:fitted, practice, rank:1, charge:0, hp:3, score:0, consumed:new Set()};
  }
  function equip(state,id,dropId) {
    const item=catalogue.get(id);
    if(!item || typeof dropId!=="string" || !dropId) return {ok:false,reason:"unknown"};
    if(state.consumed.has(dropId)) return {ok:false,reason:"consumed"};
    const slot=item.slot, previous=state.slots[slot]; state.consumed.add(dropId);state.slots[slot]=id;
    return {ok:true,slot,previous,id,reason:previous===id?"renewed":"equipped"};
  }
  // contacts are collected from a single simulation tick. An ignored overlap stays in the world.
  function equipContacts(state,contacts) {
    const taken=new Set(), choices=new Set(), results=[];
    const sorted=[...contacts].sort((a,b)=>a.toi-b.toi || (a.dropId<b.dropId?-1:a.dropId>b.dropId?1:0));
    for(const c of sorted){const item=catalogue.get(c.id); if(!item || taken.has(item.slot) || (c.choiceGroup&&choices.has(c.choiceGroup))) continue;
      const result=equip(state,c.id,c.dropId); if(result.ok){taken.add(result.slot);if(c.choiceGroup)choices.add(c.choiceGroup);results.push({...result,dropId:c.dropId,choiceGroup:c.choiceGroup});}}
    return results;
  }
  function power(state,dropId) {
    if(dropId){if(state.consumed.has(dropId))return {ok:false,reason:"consumed"};state.consumed.add(dropId);}
    if(state.rank<3){state.rank++;return {ok:true,rank:state.rank,score:0};}
    const score=resolve(state).overcapScore; state.score=(state.score||0)+score;return {ok:true,rank:3,score};
  }
  function canBreak(state,origin){return ["primary","outbound","beam","tip"].includes(origin);}
  function resolve(state) {
    const w=catalogue.get(state.slots.weapon), m=catalogue.get(state.slots.modifier), c=catalogue.get(state.slots.companion), r=catalogue.get(state.slots.relic);
    if(!w)throw Error("Call ScarletGear.configure(catalogue) before resolve");
    const rank=state.rank, raw=w.stats, v={weapon:w.effectId,weaponId:w.id,rank, cadence:raw.cadence,damage:raw.damage,
      pellets:raw.pellets,spread:raw.spread,pierce:raw.pierce,speed:raw.speed,bodyMul:1,sealMul:1,edgeCopies:0,sway:0,
      echoEvery:0,echoDamage:0,stillThreshold:0,stillDamage:1,movingDamage:1,bodySplashRadius:0,returnAfter:0,
      returnDamage:0,tailLife:0,tailDamage:0,companion:c?{id:c.id,effect:c.effectId,...c.stats}:null,
      pickupRadius:14,dropFall:36,dropLife:6,dragGain:1,immunitySec:1,overcapScore:100,formationScore:200,
      releaseWidth:44,releaseDamage:12,releaseSec:.36};
    if(w.effectId==="bow")v.bowFletch=rank-1;
    if(w.effectId==="fan"){v.pellets=2*rank+1;v.spread=[22,34,46][rank-1];v.maxHitsPerVolley=2;}
    if(w.effectId==="thread")v.damage=[1,1.2,1.4][rank-1];
    if(w.effectId==="drum"){v.damage=raw.damage+(rank-1)*1.2;v.bodySplashRadius=raw.bodySplashRadius+(rank-1)*5;}
    if(w.effectId==="chakram"){v.returnAfter=raw.returnAfter;v.returnDamage=[1.4,2.1,2.8][rank-1];}
    if(w.effectId==="brush"){v.tailLife=[.32,.45,.60][rank-1];v.tailDamage=.65;}
    if(w.effectId==="shears"){v.muzzleOffset=raw.muzzleOffset;v.damage+=.42*(rank-1);}
    if(w.effectId==="clapper"){v.quickIntervalRatio=raw.quickInterval/raw.cadence;v.damage+=.54*(rank-1);}
    if(m){const s=m.stats;
      if(s.damageMul)v.damage*=s.damageMul;if(s.cadenceMul)v.cadence*=s.cadenceMul;
      if(s.spreadMul)v.spread*=s.spreadMul;if(s.spreadAdd)v.spread+=s.spreadAdd;
      if(s.pierceAdd){if(w.effectId==="thread")v.damage*=1.08;else v.pierce+=s.pierceAdd;}
      if(s.speedMul){if(w.effectId==="thread")v.cadence*=.88;else v.speed*=s.speedMul;}
      if(s.edgeCopies)v.edgeCopies=s.edgeCopies;if(s.sway)v.sway=s.sway;
      if(s.bodyMul)v.bodyMul=s.bodyMul;if(s.sealMul)v.sealMul=s.sealMul;
      if(s.every){v.echoEvery=s.every;v.echoDamage=s.echoDamage;}
      if(s.stillThreshold){v.stillThreshold=s.stillThreshold;v.stillDamage=s.stillDamage;v.movingDamage=s.movingDamage;}
      if(s.verdictEvery){v.verdictEvery=s.verdictEvery;v.verdictSeal=w.effectId==="shears"?s.shearVerdict:s.verdictSeal;}
      if(s.flareEvery){v.flareEvery=w.effectId==="clapper"?3:s.flareEvery;v.flareRadius=w.effectId==="clapper"?s.clapperRadius:s.flareRadius;v.flareDamage=s.flareDamage;}
    }
    if(r){const s=r.stats;if(s.pickupRadiusMul)v.pickupRadius*=s.pickupRadiusMul;if(s.dropFallMul)v.dropFall*=s.dropFallMul;
      if(s.dropLifeAdd)v.dropLife+=s.dropLifeAdd;if(s.dragGainMul)v.dragGain*=s.dragGainMul;
      for(const k of ["immunitySec","overcapScore","formationScore","releaseDamage","releaseWidth","chargeTempo","bellBullets"])if(s[k]!==undefined)v[k]=s[k];}
    switch(state.practice) {
      case "S12": v.pickupRadius+=5;break;
      case "S24": v.dropLife+=1;break;
      case "S36": v.sealMul*=1.08;break;
      case "S48": v.releaseWidth+=8;break;
    }
    return v;
  }
  const api={configure,fresh,equip,equipContacts,power,resolve,canBreak,practices,cleanArmory,mergeArmory,fit,fitPractice,bank};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  global.ScarletGear=api;
})(typeof globalThis!=="undefined"?globalThis:this);
