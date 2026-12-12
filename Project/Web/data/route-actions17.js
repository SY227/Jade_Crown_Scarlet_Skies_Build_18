/* Route duties use the same drag and forward fire as the rest of the flight.
   Times below are director timings in seconds. All motion and contacts use the fixed-step clock. */
(function (global) {
"use strict";
const rows = [
  [72, "relay", "fare", "Falling ferry tickets", "墜落的渡籤", "escort", "seal", "Kiln dispatch", "窯場急遞"],
  [84, "cut", "seal", "Dispatch cord", "公文繫繩", "fork", "fare", "Courier's satchels", "驛使雙囊"],
  [57, "shelter", "timber", "Unfired tiles", "未燒的瓦", "cut", "seal", "Kiln bindings", "窯架束帶"],
  [92, "escort", "bell", "Mio's bell tongue", "澪的鐘舌", "cross", "rope", "Western tether", "西棚牽索"],
  [76, "cross", "rope", "Slack in the chain", "鎖鏈的空隙", "relay", "timber", "Shelter posts", "棚屋支柱"],
  [63, "shelter", "timber", "Roof under strain", "受力的屋樑", "escort", "rope", "Wen Du's spare line", "溫渡的備索"],

  [85, "escort", "ferry", "The ferry rail", "渡船的船舷", "relay", "fare", "Passengers' marks", "乘客刻痕"],
  [68, "relay", "rope", "Echo wires", "傳聲絲線", "cut", "seal", "Stone binding", "繫石的封結"],
  [61, "cross", "rope", "Wirewing's bow", "線翼低垂", "escort", "bell", "The third reply", "第三聲回音"],
  [96, "fork", "gauge", "Tollkeeper's scales", "津吏的秤盤", "cross", "gauge", "The returning pan", "回落的秤盤"],
  [77, "cut", "fare", "Double toll", "兩岸重收", "relay", "fare", "Paired receipts", "成對的收據"],
  [64, "shelter", "ferry", "Turtle's wake", "龜背後的水路", "cut", "rope", "Toll yoke", "渡稅的軛繩"],

  [79, "relay", "bell", "Salt-marked steps", "留鹽的石階", "escort", "bell", "Ren's sounding buoy", "蓮的鳴浮標"],
  [65, "cross", "bell", "Ren's silent beat", "蓮留下的空拍", "relay", "bell", "Tower echoes", "塔上回音"],
  [57, "cut", "bell", "Rattling drum ties", "震響的鼓繩", "cross", "bell", "The fourth beat", "第四拍"],
  [91, "escort", "shuttle", "Treaty sail", "載約的舊帆", "cut", "rope", "Reverse-side lashing", "帆背綁繩"],
  [74, "shelter", "bell", "Eastern bell socket", "東站鐘座", "fork", "bell", "The ward stations", "兩座護站"],
  [69, "relay", "bell", "Harbor lamps", "引航港燈", "cross", "gauge", "Water door", "水門"],

  [83, "shelter", "shuttle", "The warm shuttle", "暖梭", "escort", "shuttle", "Shelter delivery", "山棚急送"],
  [71, "escort", "shuttle", "Stretcher cuff", "擔架袖口", "relay", "rope", "Bridge stitches", "橋上的針腳"],
  [59, "cut", "rope", "Sling knots", "吊帶繩結", "shelter", "shuttle", "Stretcher cradle", "擔架托帶"],
  [89, "fork", "shuttle", "Fuyu's supplies", "冬的補給", "escort", "shuttle", "Reed-hoop sleeve", "套著葦圈的衣袖"],
  [73, "cross", "shuttle", "The ash curtain", "飄落的灰幕", "shelter", "shuttle", "Warm archive silk", "護卷的暖綢"],
  [64, "shelter", "shuttle", "The last ember", "最後的餘燼", "cut", "seal", "Frostbound writ", "霜封的證詞"],

  [78, "relay", "seal", "The courier's prints", "驛使的足印", "cross", "seal", "Thawing ink", "解凍的墨跡"],
  [93, "escort", "fare", "Fourth-day receipt", "第四日的收據", "cut", "seal", "Borrowed signature", "借來的署名"],
  [61, "cut", "seal", "Copying press", "謄錄印機", "fork", "fare", "Clerk's two trays", "書吏的雙盤"],
  [84, "relay", "shuttle", "Three indigo screens", "三道靛布屏", "shelter", "fare", "Rice for the roof", "送往屋頂的米"],
  [72, "cross", "bell", "Tube echo", "銅筒餘響", "escort", "fare", "Kiln testimony", "窯場證詞"],
  [66, "shelter", "shuttle", "The witness blind", "證人前的簾幕", "cut", "seal", "False mouth spool", "假口的絲軸"],

  [88, "escort", "seal", "Watermarked page", "水痕未乾的紙", "relay", "timber", "Western roof stair", "西棚屋階"],
  [75, "relay", "timber", "The chisel marks", "樑上的鑿痕", "shelter", "timber", "The marked beam", "刻著身高的樑"],
  [60, "cut", "timber", "Registry braces", "編籍的樑箍", "escort", "timber", "Household timber", "待歸還的屋料"],
  [90, "fork", "seal", "The reserve register", "候補名冊", "relay", "fare", "Folded names", "摺頁裡的名字"],
  [70, "escort", "rope", "Ren's sideways kite", "蓮的橫風箏", "cross", "rope", "The ridge opening", "山脊風隙"],
  [68, "cross", "rope", "The true wind seam", "真正的風縫", "shelter", "timber", "The repaired tiles", "修補過的瓦"],

  [86, "relay", "gauge", "The pilot's chalk", "舵手的粉筆線", "escort", "gauge", "Blue plumb line", "藍色鉛垂線"],
  [72, "shelter", "gauge", "The true waterline", "真正的水位線", "cross", "gauge", "Mirror wake", "鏡面的船痕"],
  [62, "escort", "seal", "Treaty rubbing", "盟約拓本", "cut", "gauge", "Glass gauge ties", "玻璃水尺的綁繩"],
  [100, "relay", "gauge", "First gate handles", "首站閘柄", "cross", "gauge", "Third sluice", "第三道水閘"],
  [75, "shelter", "shuttle", "Ji Heng's blanket", "季衡的乾毯", "fork", "gauge", "Gate crew stores", "守閘人的補給"],
  [68, "cross", "gauge", "Lower landing", "低岸渡口", "relay", "gauge", "Return outlets", "回流的出水口"],

  [84, "escort", "fare", "The watch rota", "守夜輪值表", "fork", "bell", "Night-watch stores", "夜班補給"],
  [75, "relay", "bell", "Passing the watch", "逐站交更", "escort", "bell", "Keeper's bell", "值更人的小鐘"],
  [59, "cross", "rope", "Ji Heng's sword lane", "季衡劍路的空隙", "shelter", "timber", "Outer terrace", "外臺的背風處"],
  [90, "cut", "seal", "Succession writ", "繼任文書", "escort", "shuttle", "The writing sleeve", "仍在落筆的衣袖"],
  [83, "relay", "seal", "Casting seam marks", "鑄縫標記", "cut", "rope", "Pendant threads", "銅墜繫線"],
  [76, "escort", "ferry", "The waiting ferry", "候航的渡船", "relay", "fare", "Passage fares", "歸航渡籤"]
];
const cues = {
  escort: ["Fly beside it to guide it", "伴飛，引它前行"],
  relay: ["Touch the lit marks in order", "依序穿過亮起的標記"],
  cut: ["Hold aim below the seal", "停在封印下方，對準射擊"],
  cross: ["Cross the gate when it opens", "等閘口亮起再飛過去"],
  shelter: ["Stay inside the moving shelter", "跟著掩護移動，留在兩旗之間"],
  fork: ["Choose a ward or Phoenix charge", "選擇護身符或鳳鳴蓄力"]
};
const firstTimes = {escort:3.5,relay:3.8,cut:3.3,cross:3.7,shelter:3.4,fork:3.6};
const plans = new Map();
rows.forEach(([targetSec, ...parts], n) => {
  const id = "S" + String(n+1).padStart(2,"0");
  const beats = [0,1].map(i => {
    const [verb,art,en,zhHant] = parts.slice(i*4,i*4+4);
    const [hint,zh] = cues[verb];
    const atSec = i ? Math.round(targetSec * (.42 + (n%3)*.045)) : n===0 ? 16 : firstTimes[verb];
    return {id:id+".route."+(i+1),index:i+1,verb,art,label:{en,zhHant},cue:{en:hint,zhHant:zh},
      atSec,variant:n+i+1,reward:["shelter","escort"].includes(verb)?"ward":"charge"};
  });
  plans.set(id,{targetSec,beats});
});
const clamp = (n,low,high) => Math.max(low,Math.min(high,n));
function point(x,y,r,role) {return {x,y,r,role};}
function locate(action) {
  const {verb,variant,index,side,step} = action;
  const lane = 195 + side*(68+(variant%3)*17);
  const other = 390-lane;
  let x=step%2?other:lane;
  const shift=action.elapsed;
  if(verb==="fork"){
    action.points=[point(lane,518,36,"ward"),point(other,378,36,"charge")];
  }else if(verb==="escort"){
    const t=action.progress;
    const drift=Math.sin(t*Math.PI);
    action.points=[point(lane+(other-lane)*t,515-112*t-29*drift,39,"escort"),point(other,403,22,"finish")];
  }else if(verb==="shelter"){
    const u=clamp(shift/(index===1?5.7:6.5),0,1);
    action.points=[point(lane+(other-lane)*(u*u*(3-2*u)),500-55*Math.sin(u*Math.PI*1.4+variant*.23),42,"shelter")];
  }else if(verb==="cut"){
    action.points=action.sequence.slice(step).map((p,i)=>point(p.x,p.y,i?15:21,i?"next":"seal"));
  }else if(verb==="relay"){
    action.points=action.sequence.slice(step).map((p,i)=>point(p.x,p.y,i?17:30,i?"next":"gate"));
  }else{
    x+=Math.sin(shift*.85)*14;
    action.points=[point(x,step%2?520:455,34,"gate")];
  }
}
function begin(beat,seed,assist=false) {
  const side=((seed>>>2)^beat.variant)&1?1:-1;
  const deep=beat.index===2;
  const count=beat.verb==="relay"?(deep?3:2):(beat.verb==="cut"||beat.verb==="cross")&&deep?2:1;
  const limit=deep?12:beat.id==="S01.route.1"?9.5:7.7;
  const action={...beat,side,assist,elapsed:0,phase:"tell",remaining:limit+1.15,limit,open:false,progress:0,step:0,count,inside:false,held:0,aimProgress:0,points:[],sequence:[]};
  for(let i=0;i<count;i++){
    const offset=beat.verb==="cut"?127+((beat.variant+i)%3)*8:69+((beat.variant+i)%3)*16;
    const x=195+side*(i%2?-1:1)*offset;
    const y=beat.verb==="cut"?286+(i%2)*48:495-(i%2)*97+(beat.variant%3)*12;
    action.sequence.push({x,y});
  }
  locate(action);
  return action;
}
function advanceStep(a) {
  a.step++;a.held=0;a.inside=false;a.aimProgress=0;
  a.progress=a.step/a.count;
  locate(a);
  return a.step>=a.count;
}
function tick(a,dt,hero,hit) {
  a.remaining-=dt;
  if(a.remaining<=0)return false;
  if(a.phase==="tell"){
    if(a.remaining>a.limit)return;
    a.phase="live";
  }
  a.elapsed+=dt;
  if(a.verb==="cross"){
    const cycle=(a.elapsed+(a.index===2?.31:0))%2.65;
    a.open=cycle>=.74&&cycle<=2.2;
  }else if(a.verb==="cut"){
    const p=a.points[0],aligned=hero.y>p.y+35&&Math.abs(hero.x-p.x)<(a.assist?40:29);
    const settleTime=a.assist?.24:.48;
    a.aimProgress=clamp(a.aimProgress+(aligned?dt:-dt*2.7)/settleTime,0,1);
    a.open=a.aimProgress>=.999;
  }else a.open=true;
  locate(a);
  const p=a.points[0],inside=hit(p);
  if(a.verb==="fork"){
    const pick=a.points.find(hit);
    if(pick){a.reward=pick.role;a.progress=1;return true;}
  }else if(a.verb==="relay"||a.verb==="cross"){
    if(inside && (a.verb!=="cross"||(a.open&&!a.inside))){
      if(advanceStep(a))return true;
      return;
    }
    a.inside=inside;
  }else if(a.verb==="escort"||a.verb==="shelter"){
    const flyingTogether=a.verb==="escort";
    const duration=flyingTogether?(a.index===1?2.15:3.25):(a.index===1?1.8:2.7);
    if(inside)a.held+=dt;
    else if(!flyingTogether)a.held=Math.max(0,a.held-dt*.32);
    a.progress=clamp(a.held/duration,0,1);
    if(a.progress>=1){a.step=1;return true;}
  }
}
// One mid-route encounter per stage. The ordering is authored by region so neighbouring
// guardians are reached through different movement problems, including on replays.
const encounterRows = [
  ["swarm", "captain", "ambush", "gauntlet", "captain", "swarm"],
  ["ambush", "captain", "swarm", "gauntlet", "ambush", "gauntlet"],
  ["gauntlet", "swarm", "ambush", "captain", "swarm", "gauntlet"],
  ["captain", "gauntlet", "ambush", "swarm", "captain", "gauntlet"],
  ["swarm", "gauntlet", "captain", "ambush", "swarm", "ambush"],
  ["ambush", "gauntlet", "swarm", "captain", "gauntlet", "ambush"],
  ["gauntlet", "captain", "ambush", "gauntlet", "swarm", "ambush"],
  ["captain", "swarm", "gauntlet", "ambush", "captain", "gauntlet"]
];
const encounterCues = {
  swarm:{en:"Lantern swarm · Sweep across the flock",zhHant:"飛燈蜂擁・橫掃燈陣"},
  ambush:{en:"Rear ambush · Wings rising from both corners",zhHant:"後方伏兵・兩翼將自下方升起"},
  gauntlet:{en:"Gate gauntlet · Fly through the open lane",zhHant:"連環關門・穿過留空的走道"},
  captain:{en:"Patrol captain · Break the gold standard",zhHant:"巡隊旗主・擊破金旗"}
};
const patrolMoves=["screen","cross","bank","dive","wheel","stairs","braid","pincer"];
function arrangeCombat(stage,events,random,rest){
  const n=stage.ordinal-1,region=stage.regionId;
  const deck=[];
  function nextMove(){
    if(!deck.length){
      deck.push(...patrolMoves);
      for(let i=deck.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[deck[i],deck[j]]=[deck[j],deck[i]];}
    }
    return deck.pop();
  }
  const formations=events.map((e,index)=>{
    if(!e.patrol && !(e.flank && index%2===0))return e;
    if(stage.ordinal===1 && e.atSec<12)return e;
    const patrol={...e.patrol,opening:e.atSec===0,mirror:random()<.5,
      move:e.atSec===0?patrolMoves[(n*3)%patrolMoves.length]:nextMove()};
    return {...e,patrol,flank:null};
  });
  const type=encounterRows[region-1][n%6];
  const end=events[events.length-1].atSec;
  let atSec=stage.ordinal===1?end*.71:end*(.29+(n%3)*.031);
  if(rest && atSec>rest[0]-8 && atSec<rest[1]+2)atSec=Math.max(14,rest[0]-9);
  const lanes=region===8?7:6;
  const rows=region===8?3:2;
  const members={swarm:region===8?14:region>=4?10:8,ambush:region===8?8:6,gauntlet:(lanes-1)*rows,captain:region>=6?5:3}[type];
  const formation=events.find(e=>e.kind==="formation" && e.creditable!==false);
  const encounter={type,mirror:random()<.5,gap:1+(n%3),lanes,rows,cue:encounterCues[type]};
  const feature={...formation,id:stage.id+".setpiece",role:"setPiece",actor:stage.leadEnemyId,
    originalActor:stage.leadSourceId,atSec,members,assistMembers:type==="gauntlet"?lanes-1:type==="captain"?3:Math.ceil(members*.65),
    bodyHP:type==="swarm"||type==="gauntlet"?1:2,pattern:"V",patrol:null,flank:null,
    independentSupport:null,supportActors:[],marks:[],creditable:false,killScore:20,
    entrySpacingSec:type==="ambush"?.37:type==="swarm"?.10:0,
    warningSec:1.45,pulseEverySec:region===8?2.3:3.3,gunnerStride:type==="gauntlet"?lanes-1:region===8?2:3,
    durationSec:type==="captain"?12:type==="gauntlet"?9.5:8.5,encounter};
  // Give the rider room to read the set piece. Keep every marked and credited formation.
  const beats=formations.filter(e=>e.kind!=="formation"||e.creditable!==false||
    e.marks?.length||Math.abs(e.atSec-atSec)>2.1);
  beats.push(feature);
  beats.sort((a,b)=>a.atSec-b.atSec);
  return {events:beats,feature};
}
function extraPatrol(move,i,count,u){
  const arc=Math.sin(Math.PI*u),wing=i%2?1:-1,row=Math.floor(i/2);
  switch(move){
    case "wheel":{
      const angle=u*5.5+(i/count)*Math.PI*2;
      return [195+Math.cos(angle)*(52+56*arc),4+157*arc+66*u+Math.sin(angle)*40];
    }
    case "stairs":return [45+i*(295/Math.max(1,count-1))+18*Math.sin(u*Math.PI*3),-46+290*u+row*34];
    case "braid":return [195+wing*(72+row*24)*Math.cos(u*Math.PI*2),-38+392*u-row*13];
    case "pincer":return [195+wing*(228-159*arc),50+row*26+175*u+38*arc];
    default:return null;
  }
}
function encounterPosition(e,i,count,u){
  const {type,mirror,gap,lanes}=e.encounter,arc=Math.sin(Math.PI*u);
  let x,y;
  if(type==="swarm"){
    const col=i%2?1:-1,rank=Math.floor(i/2),rings=Math.ceil(count/2);
    x=195+col*(24+rank*(115/rings))+32*Math.sin(u*2*Math.PI);
    y=-38+283*arc+125*u-rank*15;
  }else if(type==="ambush"){
    const wing=i%2?1:-1,rank=Math.floor(i/2);
    x=195+wing*(230-168*Math.sin(Math.PI*u)-22*u);
    y=640-475*u+rank*19;
  }else if(type==="gauntlet"){
    const row=Math.floor(i/(lanes-1)),hole=(gap+row)%lanes,index=i%(lanes-1);
    const col=index>=hole?index+1:index;
    x=22+(346/(lanes-1))*col; y=-42+1000*u-row*146;
  }else if(!i){
    x=195+75*Math.sin(u*2*Math.PI);y=-55+242*Math.min(1,u/.18)-260*Math.max(0,(u-.81)/.19);
  }else{
    const phase=(i-1)*Math.PI*2/(count-1)+u*6;
    x=195+75*Math.sin(u*2*Math.PI)+95*Math.cos(phase);
    y=-55+242*Math.min(1,u/.18)-260*Math.max(0,(u-.81)/.19)+48*Math.sin(phase);
  }
  return [mirror?390-x:x,y];
}
global.SkiesRouteActions={plan:id=>plans.get(id),begin,tick,advanceStep,arrangeCombat,extraPatrol,encounterPosition};
})(typeof globalThis!=="undefined"?globalThis:this);
