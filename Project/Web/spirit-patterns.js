/* Regional spirit fire and the route hazards it leaves in the flight field.
   All geometry and decisions use the fixed simulation clock and signed game points. */
(function(global){
"use strict";
const DEG=Math.PI/180;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const species={
  E01:"dispatch", E02:"doubleTap", E03:"rain", E04:"coin", E05:"glass", E06:"edict",
  E07:"parasol", E08:"hop", E09:"rope", E10:"twintail", E11:"steam", E12:"lantern",
  E13:"sickle", E14:"feather", E15:"silk", E16:"foxfire", E17:"fold", E18:"chime",
  E19:"spokes", E20:"eaves", E21:"sandal", E22:"echo", E23:"brush", E24:"basket"
};
const patterns={
  dispatch:[0],doubleTap:[0,0],rain:[-14,0,14],coin:[-20,20],glass:[-17,0,17],edict:[-10,10],
  parasol:[-20,0,20],hop:[0,12],rope:[-13,13],twintail:[-18,18],steam:[-20,0,20],
  lantern:[-8,8],sickle:[0,12,24],feather:[-30,-15,0,15],silk:[-12,12],foxfire:[-18,0,18],
  fold:[-23,0,23],chime:[-17,17],spokes:[-48,-24,0,24,48],eaves:[-29,-10,10,29],
  sandal:[-21,0,21],echo:[-22,0,22],brush:[-27,-9,9,27],basket:[-32,-12,12,32]
};
const signatures=[
  null,null,{actor:"E09",kind:"tether"}, {actor:"E04",kind:"coinRing"}, {actor:"E15",kind:"silkLane"},
  {actor:"E05",kind:"mirror"}, {actor:"E20",kind:"tileWall"}, {actor:"E21",kind:"current"}, {actor:"E23",kind:"script"}
];
const cues={
  tether:["Cut the knot","射斷繩結"],coinRing:["Read the gap","穿過缺口"],silkLane:["Leave the silk","避開絲路"],
  mirror:["Flank the mirror","繞過鏡面"],tileWall:["Slip between tiles","穿過瓦隙"],current:["Fly against the current","逆流御劍"],
  script:["Leave the ink","避開墨痕"],reflection:["Reflected shot","反射彈"]
};
const glyphs=[
  [[-40,-21,-40,30],[-40,30,40,30],[40,-21,40,30],[0,-41,0,27]], // 山
  [[-32,-38,-34,12],[-34,12,-43,35],[0,-30,-2,25],[35,-39,35,37]], // 川
  [[-29,-7,29,-7],[0,-40,0,29],[-44,29,44,29]] // 土
];
function initialize(flight){
  flight.spiritHazards=[];flight.spiritReady=0;
}
function configureActor(a,stage){
  a.spiritStyle=species[a.sourceKind]||"dispatch";
  a.spiritRegion=stage.regionId;
  a.stageLead=a.kind===stage.leadEnemyId;
  const spec=signatures[stage.regionId];
  if(spec&&(a.sourceKind===spec.actor||a.stageLead))a.signature=spec.kind;
}
function volley(a,s,send){
  const region=a.spiritRegion,style=a.spiritStyle,light=!!s.practiceFire;
  const speed=(region<4?112:119)*a.event.threatScale;
  const kind=["coin","chime","glass","echo","spokes"].includes(style)?"shot_lozenge":
    ["sickle","feather","brush","silk","rope","fold"].includes(style)?"shot_needle":"shot_seed";
  const sign=(a.i+s.count)%2?1:-1;
  const fixed=["rain","steam","eaves","basket","feather","fold"].includes(style);
  const aim=fixed?0:s.angle;
  const angles=patterns[style];
  const beats=s.echoBeats??(region>=6&&!light?(region>=7?4:3):1);
  const tighter=region>=6?1.26:1;
  // Each spirit keeps its silhouette in a crowd: paired muzzle columns, fixed rain,
  // staggered cuts, wheel spokes or fanning echoes. Staggered beats share the lock.
  for(let beat=0;beat<beats;beat++){
    for(let i=0;i<angles.length;i++){
      // Late volleys echo along previously marked lanes; each gunner leaves alternate lanes open.
      if(beat===3&&(i+s.count)%2===1)continue;
      const mirrored=style==="sickle"||style==="hop"||style==="feather";
      let spread=angles[i]*(mirrored?sign:1)*tighter;
      if(a.stageLead&&s.count%2===1)spread+=sign*6;
      if(beat)spread+=(beat%2?1:-1)*sign*(style==="echo"?12:7);
      const offset=["edict","rope","twintail","silk","fold"].includes(style)?(i%2?8:-8):0;
      const stagger=style==="doubleTap"||style==="hop"||style==="sickle"?i*.16:0;
      send(aim+spread*DEG,speed*(1-.07*beat),beat*.28+stagger,offset,0,kind);
    }
  }
}
function pair(f,a){
  let best=null,max=22;
  for(const other of f.actors){
    if(other===a||other.dead||!other.visible||other.group!==a.group||other.kind!==a.kind)continue;
    const dist=Math.hypot(a.x-other.x,a.y-other.y);
    if(dist>max&&dist<290){best=other;max=dist;}
  }
  return best;
}
function setTether(h,a,b){
  const drop=9+Math.min(170,(h.age||0)*62);
  h.lines=[[a.x,a.y+drop,b.x,b.y+drop]];
  h.x=(a.x+b.x)/2;h.y=(a.y+b.y)/2+drop;
}
function preview(f,a,s){
  s.practiceFire=f.assist;
  if(f.campaignTempo)s.echoBeats=f.campaignTempo.spiritBeats[(a.i+s.count)%2];
  s.spiritTell=null;
  if(!a.signature||f.t<f.spiritReady||f.spiritHazards.some(h=>h.kind!=="reflection"&&h.active))return;
  const kind=a.signature;
  const dir=(a.x<195?1:-1),lane=clamp(f.hero.x,55,335),level=clamp(f.hero.y-63,225,582);
  const h={kind,id:f.id("spirit"),owner:s.owner,source:a.id,x:s.x,y:s.y,dir,width:4,lines:[],active:true,assist:f.assist};
  switch(kind){
    case "tether":{
      const buddy=pair(f,a);if(!buddy)return;
      h.partner=buddy.id;setTether(h,a,buddy);break;
    }
    case "coinRing":
      h.x=s.x;h.y=s.y;h.gap=s.angle;break;
    case "silkLane":{
      const endX=clamp(lane+dir*32,38,352),startX=clamp(endX-dir*63,25,365);
      h.lines=[[startX,clamp(s.y+36,90,290),endX,clamp(level+128,380,675)]];
      h.x=endX;h.y=clamp(level+128,380,675);break;
    }
    case "mirror":break;
    case "tileWall":
      h.x=clamp(lane+dir*37,78,312);h.y=clamp(s.y,64,235);break;
    case "current":
      h.x=clamp(lane+dir*7,66,324);h.y=clamp(level+21,270,610);h.width=56;break;
    case "script":
      // One character seals a flank; the next lands across the pilot's course.
      h.x=clamp(lane+dir*(s.count%2?26:67),62,328);h.y=clamp(level+14,290,610);
      h.lines=glyphs[(s.count+a.i+f.stage.ordinal)%glyphs.length].map(([x,y,ex,ey])=>[h.x+x,h.y+y,h.x+ex,h.y+ey]);break;
  }
  // Only one field puzzle may claim a tell window. A destroyed caster relinquishes
  // its warning naturally, without firing into an unmarked lane.
  s.spiritTell=h;f.spiritReady=f.t+s.warnSec+1.1;
  if(kind==="coinRing"){
    // The toad waits for the next half-beat after a complete warning.
    s.next=Math.ceil(s.next/.66)*.66;
  }
}
function tilePositions(h){
  return Array.from({length:15},(_,i)=>13+i*26).filter(x=>Math.abs(x-h.x)>46);
}
function offsets(h,emit,assist){
  if(h.kind==="tileWall"){
    tilePositions(h).forEach((x,i)=>emit(0,assist?96:122,i%2*.09,x,h.y,"shot_lozenge"));
  }else if(h.kind==="coinRing"){
    const count=assist?10:14;
    for(let i=2;i<count-1;i++)emit(h.gap+2*Math.PI*i/count,assist?86:110,0,h.x,h.y,"shot_lozenge");
  }
}
function fire(f,a,s,send){
  const h=s.spiritTell;
  s.spiritTell=null;
  if(!h){volley(a,s,send);return;}
  if(h.kind==="coinRing"||h.kind==="tileWall"){
    offsets(h,(angle,speed,delay,x,y,kind)=>send(angle,speed,delay,x-s.x,y-s.y,kind),f.assist);
  }else{
    h.age=0;h.life={tether:3.2,silkLane:3.0,mirror:2.1,current:3.6,script:3.7}[h.kind];
    if(h.kind==="tether"){
      const buddy=f.actors.find(b=>b.id===h.partner&&!b.dead&&b.visible);
      if(!buddy)return;
      setTether(h,a,buddy);h.hp=h.maxHp=2;h.r=13;h.spiritKnot=true;
    }
    f.spiritHazards.push(h);
    if(h.kind==="current"||h.kind==="script")volley(a,s,send);
  }
  f.spiritReady=f.t+(f.assist?4.3:3.3);
  f.emit("spiritPattern",{pattern:h.kind,owner:s.owner});
}
function cut(f,h){
  h.active=false;f.petal(h.x,h.y);f.emit("tetherCut",{owner:h.owner});
}
function reflect(f,p,shot){
  if(!shot||!p.a||p.a.boss||shot.vy>=0||Math.abs(shot.vx)>-shot.vy*.8)return false;
  const mirror=f.spiritHazards.find(h=>h.active&&h.kind==="mirror"&&h.source===p.a.id&&!h.spent);
  if(!mirror)return false;
  mirror.spent=true;
  const angle=Math.atan2(shot.vx,-shot.vy);
  f.spiritHazards.push({id:f.id("mirror"),kind:"reflection",active:true,source:p.a.id,owner:mirror.owner,
    x:p.a.x,y:p.a.y+14,angle,age:0,life:.72});
  f.emit("mirrorCatch",{actorId:p.a.id});return true;
}
function lineHit(line,pt,radius){
  const [x,y,ex,ey]=line,dx=ex-x,dy=ey-y;
  const t=clamp(((pt.x-x)*dx+(pt.y-y)*dy)/(dx*dx+dy*dy||1),0,1);
  return Math.hypot(pt.x-(x+t*dx),pt.y-(y+t*dy))<=radius;
}
function activeLines(h){
  return h.kind==="script"?h.lines.slice(0,Math.min(h.lines.length,1+Math.floor(h.age/.28))):h.lines;
}
function tick(f,dt){
  if(!f.spiritHazards.length)return;
  if(f.boss){f.spiritHazards=[];return;}
  for(const h of f.spiritHazards){
    if(!h.active)continue;
    h.age+=dt;
    const a=f.actors.find(a=>a.id===h.source);
    if(h.kind==="reflection"&&(!a||a.dead||a.retreat)){h.active=false;continue;}
    if(h.kind==="tether"||h.kind==="mirror"){
      if(!a||a.dead||!a.visible){h.active=false;continue;}
      if(h.kind==="tether"){
        const b=f.actors.find(a=>a.id===h.partner);
        if(!b||b.dead||!b.visible){h.active=false;continue;}
        setTether(h,a,b);
      }else{h.x=a.x;h.y=a.y;}
    }
    if(h.age>=h.life){
      if(h.kind==="reflection"){
        f.pending.push({owner:h.owner,x:h.x,y:h.y,at:f.t,angle:h.angle,speed:f.assist?105:142,kind:"shot_lozenge"});
      }
      h.active=false;continue;
    }
    const hero=f.hero;
    if(h.kind==="current"&&Math.abs(hero.x-h.x)<=h.width&&Math.abs(hero.y-h.y)<103){
      const drift=h.dir*(f.assist?33:55)*dt;
      hero.x=clamp(hero.x+drift,10,380);f.tx=clamp(f.tx+drift,10,380);
    }else if(h.lines?.length){
      // A rider advances at most 16 points per tick. Sample the midpoint to catch
      // a fast crossing of a narrow wire (the visible core is four points wide).
      const last=f.lastHero,mid={x:(hero.x+last.x)/2,y:(hero.y+last.y)/2};
      const touching=activeLines(h).some(line=>lineHit(line,hero,7)||lineHit(line,mid,7));
      if(touching&&!h.contact&&!hero.inv){
        f.hurt();
        if(h.kind==="script"){
          // The rider tears this seal on impact. Remaining strokes cannot drain
          // multiple hull points while collecting a nearby objective.
          h.active=false;f.petal(hero.x,hero.y);
        }
      }
      h.contact=touching;
    }
  }
  f.spiritHazards=f.spiritHazards.filter(h=>h.active);
}
function warningRays(a,s){
  if(s.spiritTell&&!["current","script"].includes(s.spiritTell.kind))return [];
  const rays=[];volley(a,s,(angle,speed,delay,dx,dy,kind)=>{
    if(!rays.some(p=>Math.abs(p.a-angle)<.024&&p.dx===dx))rays.push({a:angle,dx,dy,kind,delay});
  });return rays;
}
function draw(c,s,locale,label){
  const drawOne=(h,tell)=>{
    const light=tell?'#ffdf96':'#ffc3a7',dark=tell?'#35272a':'#762d40';
    c.save();c.lineCap='round';c.lineJoin='round';
    function stroke(path,width=2,ink=light){
      c.beginPath();path();c.setLineDash(tell?[5,5]:[]);c.lineWidth=width+2.6;c.strokeStyle=dark;c.stroke();
      c.lineWidth=width;c.strokeStyle=ink;c.stroke();c.setLineDash([]);
    }
    const dot=(x,y,r)=>{c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=dark;c.fill();c.lineWidth=1.8;c.strokeStyle=light;c.stroke();};
    const line=([x,y,ex,ey])=>{c.moveTo(x,y);c.lineTo(ex,ey);};
    if(h.kind==="mirror"){
      stroke(()=>{c.moveTo(h.x-21,h.y+8);c.quadraticCurveTo(h.x,h.y+31,h.x+21,h.y+8);},3,h.spent?'#a9b9b9':'#b6fbfb');
    }else if(h.kind==="current"){
      const {x,y,width,dir}=h;
      c.fillStyle=tell?'rgba(92,155,176,.09)':'rgba(65,168,177,.21)';c.fillRect(x-width,y-103,width*2,206);
      stroke(()=>{line([x-width,y-103,x-width,y+103]);line([x+width,y-103,x+width,y+103]);},1.6,'#a4f6ee');
      for(let i=-1;i<=1;i++)stroke(()=>{const yy=y+i*55;line([x-dir*17,yy,x+dir*13,yy]);c.lineTo(x+dir*6,yy-6);c.moveTo(x+dir*13,yy);c.lineTo(x+dir*6,yy+6);},2,'#c5fff4');
    }else if(h.kind==="tileWall"){
      for(const x of tilePositions(h))stroke(()=>line([x,h.y,x,h.y+28]),2);
    }else if(h.kind==="coinRing"){
      offsets(h,(a)=>stroke(()=>line([h.x+Math.sin(a)*15,h.y+Math.cos(a)*15,h.x+Math.sin(a)*28,h.y+Math.cos(a)*28])),h.assist);
    }else if(h.kind==="reflection"){
      stroke(()=>line([h.x,h.y,h.x+Math.sin(h.angle)*50,h.y+Math.cos(h.angle)*50]),2,'#c6ffff');
    }else{
      const lines=tell?h.lines:activeLines(h);
      if(h.kind==="script"&&!tell){
        c.save();c.globalAlpha=.35;stroke(()=>{for(const l of h.lines)line(l);},1);c.restore();
      }
      stroke(()=>{for(const l of lines)line(l);},tell?1.8:4.6,h.kind==="silkLane"?'#ffd0e5':light);
      if(h.kind==="tether"){dot(h.x,h.y,8);stroke(()=>line([h.x-4,h.y+4,h.x+4,h.y-4]),1.3);}
    }
    if(tell){const cue=cues[h.kind][locale==="en"?0:1];label(c,clamp(h.x,62,328),clamp(h.y-22,20,681),cue,11,light,130);}
    c.restore();
  };
  for(const a of s.actors)if(!a.boss&&a.visible&&!a.dead)for(const slot of a.slots)if(slot.active&&slot.locked&&slot.spiritTell){
    const h=slot.spiritTell;
    if(h.kind==="tether"){const b=s.actors.find(b=>b.id===h.partner&&b.visible&&!b.dead);if(!b)continue;
      const copy={...h};setTether(copy,a,b);drawOne(copy,true);
    }else drawOne(h.kind==="mirror"?{...h,x:a.x,y:a.y}:h,true);
  }
  for(const h of s.spiritHazards||[])if(h.active)drawOne(h,h.kind==="reflection");
}
global.SkiesSpiritPatterns={initialize,configureActor,preview,fire,warningRays,tick,cut,reflect,draw};
})(typeof globalThis!=="undefined"?globalThis:this);
