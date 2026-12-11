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
global.SkiesRouteActions={plan:id=>plans.get(id),begin,tick,advanceStep};
})(typeof globalThis!=="undefined"?globalThis:this);
