/* Flight combat art. All centers, directions, damage and shot timings belong to the simulation. */
(() => {
  'use strict';
  const TAU = Math.PI * 2;
  const clip = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
  const speeds = {bow:44, fan:26, brush:31, drum:28, chakram:31, shears:35, clapper:31, companion:24, echo:24};
  const footprints = {
    bow: [14, 31], fan: [19, 14], brush: [12, 25], drum: [21, 24],
    chakram: [22, 22], shears: [16, 24], clapper: [12, 25], companion: [17, 18], echo: [12, 17]
  };
  const hostileStamps = new Map();
  const trailStamps = new Map();
  function canvasStamp(w,h,paint) {
    const tex = document.createElement('canvas');
    tex.width=w*3;tex.height=h*3;
    const c=tex.getContext('2d');c.scale(3,3);
    paint(c);
    return tex;
  }
  function path(c, points, fill) {
    c.beginPath();c.moveTo(points[0],points[1]);
    for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    c.closePath();c.fillStyle=fill;c.fill();
  }
  function brush(c, fromX, fromY, bendX, bendY, x, y, width, color) {
    const dx=x-fromX,dy=y-fromY,d=Math.hypot(dx,dy)||1,nx=-dy/d*width,ny=dx/d*width;
    c.beginPath();c.moveTo(fromX,fromY);c.quadraticCurveTo(bendX+nx,bendY+ny,x,y);
    c.quadraticCurveTo(bendX-nx*.48,bendY-ny*.48,fromX,fromY);c.fillStyle=color;c.fill();
  }
  function wakeStamp(kind) {
    if(trailStamps.has(kind))return trailStamps.get(kind);
    const tex=canvasStamp(32,72,c=>{
      c.translate(16,4);
      const wide=kind==='fan'||kind==='drum',w=wide?8:4.3;
      const g=c.createLinearGradient(0,0,0,68);
      g.addColorStop(0,'rgba(216,255,227,.90)');g.addColorStop(.16,'rgba(89,242,225,.84)');
      g.addColorStop(.48,'rgba(16,174,167,.6)');g.addColorStop(1,'rgba(14,115,133,0)');
      c.fillStyle=g;c.beginPath();c.moveTo(-w,0);c.quadraticCurveTo(-w*.8,19,1.1,67);
      c.quadraticCurveTo(w*.8,23,w,0);c.fill();
      brush(c,-w*.45,2,-1,9,.2,36,1.25,'#d5ffdc');
      if(kind==='brush'||kind==='shears'||kind==='bow'){
        brush(c,-w,2,-w*1.47,15,-w*.75,42,1.55,'#6eddd4');
        brush(c,w,4,w*1.15,20,w*.9,31,.85,'#abdfc3');
      }
    });
    trailStamps.set(kind,tex);return tex;
  }
  function projectileStamp(kind,still,cool) {
    const key=kind+(still?'quiet':'normal')+(cool?'cyan':'ruby');
    if(hostileStamps.has(key))return hostileStamps.get(key);
    const tex=canvasStamp(28,52,c=>{
      c.translate(14,36);
      const shape=kind==='shot_needle'?'needle':kind==='shot_lozenge'?'gem':'seed';
      // The colored body is registered on the collision center. Its two narrow
      // outlines separate it from both bright snow and dark blossoms at phone size.
      const radius=shape==='gem'?4.4:shape==='needle'?3.4:4;
      if(!still){
        const tail=c.createLinearGradient(0,-24,0,-2);
        tail.addColorStop(0,cool?'rgba(31,165,205,0)':'rgba(174,35,67,0)');
        tail.addColorStop(.55,cool?'rgba(19,173,215,.52)':'rgba(179,46,72,.42)');
        tail.addColorStop(1,cool?'rgba(99,242,255,.9)':'rgba(255,122,85,.82)');
        brush(c,0,-24,-1,-8,0,-2,radius*.83,tail);
      }
      c.lineJoin='round';
      c.beginPath();
      if(shape==='needle'){
        c.moveTo(0,-5.5);c.lineTo(radius,0);c.lineTo(0,5.5);c.lineTo(-radius,0);
      }else if(shape==='gem'){
        c.moveTo(0,-5);c.lineTo(4.5,-2);c.lineTo(4,2.9);c.lineTo(0,5);c.lineTo(-4.5,2);c.lineTo(-4,-2.9);
      }else {
        // A small thrown lacquer slip bends at its tail. The broad red seal is centered on contact.
        c.moveTo(-2.2,-5.4);c.quadraticCurveTo(-.2,-3.8,2.4,-3.6);
        c.quadraticCurveTo(5.15,-.3,3.1,2.6);c.lineTo(-.6,4.65);
        c.quadraticCurveTo(-4.8,2.0,-3.8,-1.5);c.closePath();
      }
      c.closePath();
      c.strokeStyle='#121724';c.lineWidth=4.5;c.stroke();
      c.strokeStyle=cool?'#f1ffff':'#fff9cf';c.lineWidth=2.15;c.stroke();
      c.fillStyle=cool?'#009bbd':shape==='gem'?'#bd3827':'#c42c50';c.fill();
      if(shape==='seed'){
        path(c,[-1.6,-1.8,1.1,-1.1,1.6,.1,-.4,2.4,-.2,.3],cool?'#fff':'#fff3bb');
      }else path(c,[0,-3.4,1.2,0,0,2.8,-1.2,0],cool?'#fff':'#fff1b6');
    });
    hostileStamps.set(key,tex);return tex;
  }
  function quarter(c,x,y,r,a0,a1,color,width) {
    c.beginPath();c.strokeStyle=color;c.lineWidth=width;
    c.arc(x,y,r,a0,a1);c.stroke();
  }
  function ribbon(c,x,y,length,width,side,color) {
    c.save();c.translate(x,y);c.scale(side,1);
    c.beginPath();c.moveTo(0,0);c.bezierCurveTo(width*.32,-length*.04,width*1.03,-length*.50,width,-length);
    c.bezierCurveTo(width*.79,-length*.49,width*.4,-length*.35,0,0);
    c.fillStyle=color;c.fill();c.restore();
  }
  function flecks(c,x,y,p,angle,reach,count,alpha) {
    for(let i=0;i<count;i++){
      const a=angle+i*2.41+.19*(i%3);
      const d=(6+i%3*2)+(1-(1-p)*(1-p))*reach*(.53+.47*(i%4)/3);
      const dx=Math.cos(a),dy=Math.sin(a),sx=x+dx*d,sy=y+dy*d;
      const len=(2.5+i%3*1.75)*(1-p*.6);
      c.globalAlpha=alpha*(1-p)*(.73+i%2*.23);
      path(c,[sx-dx*len,sy-dy*len,sx-dy*1.3,sy+dx*1.3,sx+dx*len*.56,sy+dy*len*.56,sx+dy*.65,sy-dx*.65],i%3===0?'#81f1de':i%3===1?'#ffd2a0':'#ffdf9e');
    }
  }
  class CombatPaint {
    constructor(image) {
      this.image=image;
      this.previous=new Map();
      this.contacts=[];this.cast=null;this.lastVolley=null;this.lastThread=null;this.phase=null;
    }
    get frameArt(){return window.SKIES_ASSETS.combatArt;}
    advance(s) {
      const t=s.t;
      this.contacts=this.contacts.filter(e=>t-e.t<.22);
      for(const actor of s.actors){
        if(!actor.visible||actor.dead)continue;
        let rec=this.previous.get(actor.id);
        if(!rec){
          rec={hp:actor.hp,toolHp:[],lastHit:-1,seen:t,entry:t,x:actor.x,y:actor.y,vx:0,vy:0};
          this.previous.set(actor.id,rec);
        }
        const dt=t-rec.seen;
        if(dt>0&&dt<.12){
          rec.vx=(actor.x-rec.x)/dt;rec.vy=(actor.y-rec.y)/dt;
        }
        rec.x=actor.x;rec.y=actor.y;
        let target=null;
        if(rec.hp>actor.hp+.00001)target=actor.core;
        for(let i=0;i<actor.slots.length;i++){
          const slot=actor.slots[i];
          if(slot.active&&rec.toolHp[i]>slot.hp+.00001)target=slot;
          rec.toolHp[i]=slot.hp;
        }
        if(target&&actor.boss&&t-(rec.whiteAt??-1)>=.36)rec.whiteAt=t;
        if(target&&this.contacts.length<12&&t-rec.lastHit>=.075){
          const dx=target.x-s.hero.x,dy=target.y-s.hero.y,len=Math.hypot(dx,dy)||1;
          this.contacts.push({x:target.x-dx/len*Math.min(target.r||4,13),y:target.y-dy/len*Math.min(target.r||4,13),a:Math.atan2(dy,dx),t,heavy:!!actor.boss});
          rec.lastHit=t;
        }
        rec.hp=actor.hp;rec.seen=t;
      }
      for(const [key,state] of this.previous)if(t-state.seen>.2)this.previous.delete(key);
      for(let i=s.friendly.length-1;i>=0;i--){
        const q=s.friendly[i];
        if(q.age>.11||!['primary','tip','outbound'].includes(q.origin))continue;
        if(q.owner!==this.lastVolley){this.lastVolley=q.owner;this.cast={t:t-q.age,x:q.startX,y:q.startY,kind:q.kind};}
        break;
      }
      for(const b of s.bursts)if(b.kind==='thread'&&this.lastThread!==b.id){
        this.lastThread=b.id;this.cast={t:t-b.maxLife+b.life,x:b.x,y:b.y,kind:'thread'};
      }
    }
    phaseChange(e) {
      if(e.type==='boss'||e.type==='phase')this.phase={t:e.t,id:e.id,first:e.type==='boss'};
    }
    recoil(actor,t,prefs){
      if(prefs.reducedMotion||actor.boss)return 0;
      const since=t-(this.previous.get(actor.id)?.lastHit??-1);
      return since>=0&&since<.15?2.4*Math.sin(Math.PI*since/.15)*(1-since/.15):0;
    }
    approach(ctx,actor,t,prefs){
      if(prefs.reducedMotion||actor.boss)return;
      const rec=this.previous.get(actor.id);if(!rec)return;
      const age=t-rec.entry,speed=Math.hypot(rec.vx,rec.vy);
      if(age<.025||age>.95||speed<51||actor.y<-8||actor.y>500)return;
      const dx=rec.vx/speed,dy=rec.vy/speed,px=-dy,py=dx;
      const length=clip(speed*.18,7,30);
      ctx.save();ctx.globalAlpha=.53*(1-age/.95);
      for(const side of [-1,1]){
        const x=actor.x-dx*8+side*px*11,y=actor.y-dy*8+side*py*11;
        brush(ctx,x,y,x-dx*length*.3+px*side*2,y-dy*length*.3+py*side*2,x-dx*length,y-dy*length,1.65,'#b1dbcf');
      }
      ctx.restore();
    }
    shot(ctx,q,s,prefs){
      const kind=q.kind,still=prefs.reducedMotion;
      ctx.save();ctx.translate(q.x,q.y);ctx.rotate(q.rotation||0);
      if(q.origin==='trail'){
        ctx.globalAlpha=.45*clip(q.life/(q.tailLife||.46),.12,1);
        brush(ctx,-1,-7,3,-2,0,8,2.8,'#8aeacf');
        ctx.restore();return;
      }
      const type=(kind==='companion'||kind==='echo')?'swallow':kind;
      const dims=footprints[kind],paint=this.image(this.frameArt?.[type]);
      if(!dims||!paint){ctx.restore();return;}
      const companion=kind==='companion',echo=kind==='echo';
      const scale=companion&&q.r>8?1.35:1;
      ctx.globalAlpha=echo?.55:1;
      if(!still){
        const speedScale=clip((q.speed||450)/510,.65,1.25);
        const length=(speeds[kind]||28)*speedScale*Math.min(1,.35+q.age/.09);
        ctx.drawImage(wakeStamp(kind),-11,0,22,length);
      }
      if(kind==='chakram'&&!still)ctx.rotate(s.t*10*(q.turn||1));
      const [w,h]=dims;ctx.drawImage(paint,-w*scale/2,-h*scale/2,w*scale,h*scale);
      if(q.verdict){
        quarter(ctx,0,0,w*.63,.16,.92,'#ffe5a6',1.15);
        quarter(ctx,0,0,w*.63,Math.PI+.16,Math.PI+.92,'#ffe5a6',1.15);
      }
      if(companion&&(q.weapon==='G37'||q.weapon==='G38')){
        const aura=q.weapon==='G37'?'#f3dc86':'#84ecbb';
        quarter(ctx,0,1,8,0,Math.PI*.81,aura,1.3);
      }
      ctx.restore();
    }
    hostile(ctx,q,prefs,cool=false){
      const still=prefs.reducedMotion;
      ctx.save();ctx.translate(q.x,q.y);ctx.rotate(q.rotation||0);
      ctx.drawImage(projectileStamp(q.kind,still,cool),-14,-36,28,52);ctx.restore();
    }
    telecast(ctx,s,prefs) {
      const e=this.cast;if(!e)return;
      const p=clip((s.t-e.t)/.14);if(p>=1)return;
      // Cast strokes appear ahead of the rider on the sword's line of travel.
      ctx.save();ctx.globalAlpha=(1-p)*(prefs.reducedFlash?.48:.82);
      for(const side of [-1,1]){
        const open=prefs.reducedMotion?1:1+p*.58, wide=e.kind==='fan'||e.kind==='drum'?14:8;
        brush(ctx,e.x+side*4,e.y-20,e.x+side*wide*open,e.y-24,e.x+side*(wide+2)*open,e.y-35,1.65,'#adffe3');
      }
      ctx.restore();
    }
    impact(ctx,x,y,p,angle,size,prefs,death) {
      const strength=prefs.reducedFlash?.52:.92;
      ctx.save();ctx.translate(x,y);ctx.rotate(angle+Math.PI*.23);
      const spread=prefs.reducedMotion?.76:.56+.65*Math.sin(p*Math.PI*.63);
      const length=size*spread;
      ctx.globalAlpha=(1-p)*(1-p*.24)*strength;
      brush(ctx,-length*.76,2,0,-1,length,-2,3.1,death?'#ffe4a3':'#c4ffee');
      brush(ctx,1,-length*.41,0,0,-2,length*.43,1.8,'#fff1c6');
      if(!prefs.reducedMotion)flecks(ctx,0,0,p,angle,size*(death?1.4:.86),death?7:3,strength);
      ctx.restore();
    }
    burst(ctx,b,prefs) {
      const p=1-clip(b.life/(b.maxLife||1));
      ctx.save();
      if(b.kind==='release'){
        const width=b.width||44,length=Math.max(0,b.y-5);
        const opacity=(prefs.reducedFlash?.54:.95)*(1-Math.pow(p,2.5));
        ctx.save();ctx.translate(b.x,b.y);
        const extent=prefs.reducedMotion?length:length*Math.min(1,.36+p*4);
        // The cone first separates into two silk wings, then leaves a translucent jade afterimage.
        const mantle=ctx.createLinearGradient(0,0,0,-extent);
        mantle.addColorStop(0,'rgba(248,224,167,0)');mantle.addColorStop(.20,'rgba(243,198,119,.44)');
        mantle.addColorStop(.65,'rgba(249,179,102,.32)');mantle.addColorStop(1,'rgba(116,220,206,0)');
        ctx.globalAlpha=opacity;
        ctx.fillStyle=mantle;ctx.beginPath();ctx.moveTo(-2,0);
        ctx.bezierCurveTo(-width*.08,-extent*.27,-width*.56,-extent*.62,-width*.26,-extent);
        ctx.lineTo(width*.26,-extent);ctx.bezierCurveTo(width*.56,-extent*.62,width*.08,-extent*.27,2,0);ctx.fill();
        for(const side of [-1,1]){
          ctx.globalAlpha=opacity*.79;
          ribbon(ctx,0,0,extent,width*.49,side,'#e6a269');
          ribbon(ctx,0,-extent*.15,extent*.82,width*.26,side,'#ffedaf');
          for(let i=0;i<4;i++){
            const lead=(i*.18+(prefs.reducedMotion?.06:p*.2))%1;
            const py=-extent*lead;
            ctx.globalAlpha=opacity*(.38+.12*(i%2));
            ribbon(ctx,side*width*.07,py,extent*.22,width*.26,side,'#fff0b7');
          }
        }
        const tex=this.image(this.frameArt?.phoenix);
        if(tex){
          const headY=prefs.reducedMotion?-length*.56:-length*(.10+.78*Math.pow(p,.78));
          const span=prefs.reducedMotion?1:.85+.18*Math.sin(Math.min(1,p*2.5)*Math.PI);
          const w=Math.min(width*2.25,115)*span,h=w*tex.naturalHeight/tex.naturalWidth;
          ctx.globalAlpha=opacity;
          ctx.drawImage(tex,-w/2,Math.max(-length+2,headY-h*.38),w,h);
        }
        ctx.restore();
      }else if(b.kind==='thread'){
        const top=b.top??0,span=b.y-top;
        ctx.globalAlpha=(prefs.reducedFlash?.56:.84)*(1-p*.5);
        brush(ctx,b.x-1,b.y,b.x-1.5,top+span*.55,b.x,top,2.7,b.verdict?'#edbd77':'#84f7cd');
        brush(ctx,b.x+1,b.y,b.x+.4,top+span*.4,b.x,top,1.5,'#fff0b7');
      }else if(b.kind==='ember'){
        const r=b.width*(prefs.reducedMotion?.82:.45+.55*p);
        ctx.globalAlpha=(1-p)*(prefs.reducedFlash?.5:.84);
        for(let i=0;i<3;i++){
          const a=i*TAU/3-.8;
          quarter(ctx,b.x,b.y,r,a,a+.94,'#f9bf80',1.7);
        }
      }else if(b.kind==='hit'){
        // The rider remains completely clear inside this pair of broken shoulder plates.
        const travel=prefs.reducedMotion?0:11*(1-(1-p)*(1-p));
        ctx.globalAlpha=(1-p)*(prefs.reducedFlash?.4:.78);
        for(const side of [-1,1]){
          const x=b.x+side*(25+travel);
          brush(ctx,x,b.y-11,x+side*7,b.y-6,x+side*11,b.y+3,3,'#f29a83');
          brush(ctx,x+side*3,b.y+16,x+side*8,b.y+10,x+side*10,b.y+6,2.4,'#ffe3ae');
        }
      }else if(b.kind==='spark'){
        this.impact(ctx,b.x,b.y,p,Math.sin(b.x*.12)*.52,27,prefs,true);
      }
      ctx.restore();
    }
    actorLevel(ctx,s,prefs) {
      for(const e of this.contacts){
        const p=clip((s.t-e.t)/.22);this.impact(ctx,e.x,e.y,p,e.a,e.heavy?21:16,prefs,false);
      }
      if(!this.phase)return;
      const p=clip((s.t-this.phase.t)/.72);if(p>=1)return;
      const actor=s.actors.find(a=>a.boss&&!a.dead&&a.kind===this.phase.id);
      if(!actor||actor.y<8)return;
      ctx.save();ctx.globalAlpha=(1-p)*(prefs.reducedFlash?.36:.74);
      const extent=Math.min(98,actor.width*.45),offset=prefs.reducedMotion?4:18*(1-p);
      for(const side of [-1,1]){
        const x=actor.x+side*(extent+offset);
        brush(ctx,x,actor.y+21,x+side*9,actor.y+6,x+side*12,actor.y-17,3.3,'#f5cf9a');
        brush(ctx,x+side*7,actor.y+19,x+side*14,actor.y+13,x+side*17,actor.y+2,1.4,'#f5e1b5');
      }
      ctx.restore();
    }
  }
  window.SkiesCombatPaint=CombatPaint;
})();
