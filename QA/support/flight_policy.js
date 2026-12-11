/* Normally steered test pilots. Decisions read only the public, visible geometry. */
(function (root) {
  "use strict";
  const policies = {
    expert: {period: 6, speed: 355, lead: .62, caution: 1, seek: true},
    learner: {period: 15, speed: 170, lead: .19, caution: .62, seek: true},
    stock: {period: 6, speed: 350, lead: .60, caution: 1, seek: false},
    collector: {period: 4, speed: 425, lead: .65, caution: .85, seek: true}
  };
  const clamp = (x,lo,hi) => Math.max(lo, Math.min(hi,x));
  const dist = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
  const live = a => a && !a.dead && a.active!==false && a.alive!==false;
  const uid = o => o.id || o.uid || o.kind || "";
  function choose(s, name, requestedGear, ignoreMarkers=false) {
    const p=policies[name], h=s.hero, dt=p.period/60, reach=p.speed*dt;
    const actors=(s.actors||[]).filter(live), shots=(s.shots||s.hostile||[]).filter(live);
    const drops=(s.drops||[]).filter(live), mark=(ignoreMarkers?[]:s.markers||[]).filter(live).sort((a,b)=>dist(h,a)-dist(h,b))[0];
    const boss=actors.find(a=>a.isBoss||/^B\d\d$/.test(a.kind||a.actorId||a.type||"")||s.boss&&uid(s.boss)===uid(a)) || (s.boss&&s.boss.core?s.boss:null);
    const openTool=a=>(a?.slots||[]).filter(x=>live(x)&&x.maxHp>0&&x.hp>0);
    let goal={x:195,y:565}, goalBias=1, aimOnly=false;
    if (actors.length) {
      const sorted=[...actors].filter(a=>a.y>-40 && a.y<h.y-35).sort((a,b)=>(b.y-.48*Math.abs(h.x-b.x))-(a.y-.48*Math.abs(h.x-a.x)));
      const a=boss||sorted[0];
      if(a){
        const t=openTool(a).sort((u,v)=>u.hp-v.hp||Math.abs(h.x-u.x)-Math.abs(h.x-v.x))[0]||a.core||a;
        const chakram=s.slots?.weapon==='G05';
        const pacing=chakram?clamp(t.y+155,190,558):name==='stock'?593:clamp((a.y||t.y)+290,410,605);
        goal={x:t.x,y:pacing};aimOnly=true;
      }
    }
    const gear=drops.filter(a=>a.gearId&&(!requestedGear||a.gearId===requestedGear)).sort((a,b)=>dist(h,a)-dist(h,b))[0];
    const power=drops.filter(a=>!a.gearId).sort((a,b)=>dist(h,a)-dist(h,b))[0];
    const pickup=gear||power;
    if(!boss && p.seek && pickup && (name==='collector'||dist(h,pickup)<300)){
      goal={x:pickup.x,y:pickup.y+6};goalBias=name==='collector'?2.5:1.4;aimOnly=false;
    }
    if(mark){goal={x:mark.x,y:mark.destructible?clamp(mark.y+155,185,580):mark.y};goalBias=3;aimOnly=!!mark.destructible;}
    const vec=(x,y)=>{const d=Math.hypot(x,y); return d>0?{x:x/d,y:y/d}:{x:0,y:0};};
    const desired=vec(goal.x-h.x,(goal.y-h.y)*(aimOnly?.6:1));
    const angles=[desired,{x:0,y:0}];for(let j=0;j<16;j++)angles.push({x:Math.cos(j*Math.PI/8),y:Math.sin(j*Math.PI/8)});
    let best={x:h.x,y:h.y},scoreBest=-Infinity;
    for(const a of angles){
      const step=Math.min(reach,Math.max(4,dist(h,goal)));
      const cand={x:clamp(h.x+a.x*step,15,375),y:clamp(h.y+a.y*step,82,685)};
      const depth=s.slots?.weapon==='G05'?.95:name==='stock'?.5:.30;
      const before=aimOnly?Math.abs(h.x-goal.x)+depth*Math.abs(h.y-goal.y):dist(h,goal);
      const after=aimOnly?Math.abs(cand.x-goal.x)+depth*Math.abs(cand.y-goal.y):dist(cand,goal);
      let val=(before-after)*goalBias - (Math.abs(a.x)+Math.abs(a.y))*.26;
      if(aimOnly && Math.abs(cand.x-goal.x)<10)val+=4;
      for(const q of shots){
        if(!Number.isFinite(q.vx)||Math.hypot(q.x-h.x,q.y-h.y)>250)continue;
        const vx=q.vx,vy=q.vy,den=vx*vx+vy*vy;
        const dx=cand.x-q.x,dy=cand.y-q.y;
        const t=clamp(den?(dx*vx+dy*vy)/den:0,0,p.lead);
        const d=Math.hypot(dx-vx*t,dy-vy*t)-(q.r||4)-4;
        if(d<24)val-=p.caution*(24-d)*(t<dt?7:2.7)*(1.12-t/(p.lead*1.9));
      }
      for(const e of actors){const d=dist(cand,e)-(e.r||17);if(d<25)val-=(25-d)*4;}
      if(name==='stock')for(const d of drops){if(!d.gearId)continue;const dd=dist(cand,d);if(dd<45)val-=(45-dd)*9;}
      if(val>scoreBest){best=cand;scoreBest=val;}
    }
    return best;
  }
  const api={policies,choose};
  if(typeof module!=="undefined")module.exports=api;
  root.SkiesReviewPilot=api;
})(typeof globalThis!=="undefined"?globalThis:this);
