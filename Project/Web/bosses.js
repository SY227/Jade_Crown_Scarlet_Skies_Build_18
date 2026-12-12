/* Neutral art registration in source pixels, measured from the top left. */
(function(global){
"use strict";
const rigs = new Map([
  ["B01",[751,472,{"leftBellows":[129,256],"rightStamp":[665,357],"core":[386,227]}]],
  ["B02",[630,532,{"wristChain":[125,263],"anchorGrip":[506,261],"core":[335,261]}]],
  ["B03",[784,529,{"bowWire":[278,236],"farWing":[519,227],"core":[396,219]}]],
  ["B04",[707,468,{"tollYoke":[353,146],"wake":[445,346],"core":[357,217]}]],
  ["B05",[749,531,{"drumRim":[387,188],"staticPaw":[106,316],"core":[248,250]}]],
  ["B06",[757,539,{"wardDoor":[244,268],"tideWake":[546,398],"core":[443,254]}]],
  ["B07",[687,532,{"loadSpool":[120,260],"bridgeLeg":[578,293],"core":[353,326]}]],
  ["B08",[670,532,{"emberSleeve":[446,334],"snowPrint":[234,444],"core":[339,279]}]],
  ["B09",[660,519,{"copySeal":[315,181],"mealRoll":[294,382],"core":[239,301]}]],
  ["B10",[706,587,{"brassSpool":[398,244],"blindMask":[573,259],"core":[367,329]}]],
  ["B11",[757,525,{"registryBrace":[228,195],"rafter":[600,179],"core":[386,333]}]],
  ["B12",[756,523,{"ridgeFan":[223,241],"lowerGust":[611,271],"core":[412,283]}]],
  ["B13",[678,516,{"trueGauge":[134,206],"mirrorWake":[536,214],"core":[331,139]}]],
  ["B14",[703,525,{"sharedThroat":[366,289],"mouthWake":[636,187],"core":[359,382],"mouth1":[59,283],"mouth2":[60,181],"mouth3":[139,102],"mouth4":[379,83],"mouth5":[576,100],"mouth6":[646,190],"mouth7":[642,286]}]],
  ["B15",[617,533,{"watchBlade":[216,466],"shelterWard":[289,244],"core":[286,205]}]],
  ["B16",[747,581,{"successorSleeve":[564,342],"predecessorSleeve":[176,339],"core":[369,311]}]]
]);
// Each pair has its own origin, tell, repeat clock, and projectile owner.
const choreography = {
  B01:["bellows","stamp","heavy",2.8,2.15,30,24],
  B02:["links","hook","anchored",3.05,2.55,28,26],
  B03:["wire","echoWing","swoop",2.8,3.3,29,24],
  B04:["tollGate","wakeRow","barge",3.25,2.5,34,26],
  B05:["restBeat","paw","leap",1.18,2.8,28,25],
  B06:["wardDoor","tidalWash","tide",3.65,2.9,36,28],
  B07:["spoolWeb","legNeedle","weave",3.3,2.1,32,26],
  B08:["emberSheet","footprint","glide",3.2,3.5,30,30],
  B09:["offsetCopies","mealRoll","copy",3.15,2.5,34,26],
  B10:["spool","blindCross","loom",2.65,3.2,35,28],
  B11:["roofTiles","rafter","heavy",3.5,2.85,36,30],
  B12:["windSeam","lowGust","swoop",3.05,3.1,31,29],
  B13:["trueWake","mirrorWake","tide",2.8,3.4,34,27],
  B14:["sevenMouths","mouthWake","weave",3.3,2.85,36,30],
  B15:["practiceCut","shelter","duel",2.25,3.65,31,28],
  B16:["successor","predecessor","crown",2.75,3.15,34,29]
};
const rad=d=>d*Math.PI/180;
function registration(id,width,stageGeometry) {
  const [sw,sh,ports]=stageGeometry?[...stageGeometry.size,stageGeometry.ports]:rigs.get(id);
  const converted={};
  for(const [name,v] of Object.entries(ports)) converted[name]={dx:(v[0]-sw/2)*width/sw,dy:(v[1]-sh/2)*width/sw};
  return {height:width*sh/sw,ports:converted};
}
function position(motion,t) {
  const sin=Math.sin, cos=Math.cos;
  switch(motion){
    case "anchored":return [195+9*sin(t*.29),165+3*sin(t*.48)];
    case "swoop":return [195+59*sin(t*.39),142+39*(1-cos(t*.78))*.5];
    case "barge":return [195+40*sin(t*.24),158+8*cos(t*.56)];
    case "leap":return [195+43*sin(t*.66),151-26*Math.max(0,sin(t*1.4))];
    case "tide":return [195+48*sin(t*.33),146+19*sin(t*.5)];
    case "weave":return [195+46*sin(t*.46),149+18*sin(t*.92)];
    case "glide":return [195+52*sin(t*.25),136+13*cos(t*.36)];
    case "copy":return [195+34*Math.tanh(3*sin(t*.45)),150+8*cos(t*.91)];
    case "loom":return [195+40*sin(t*.34),143+12*sin(t*.68)];
    case "duel":return [195+50*Math.tanh(2*sin(t*.43)),155+15*Math.max(0,sin(1.15*t))];
    case "crown":return [195+21*sin(t*.33),145+9*cos(t*.54)];
    default:return [195+20*sin(t*.29),155+5*sin(t*.57)];
  }
}
// Angles are clockwise from +y. The aim is captured on tell, including delayed rows.
function volley(pattern,n,aim,shoot,region=1) {
  const aimed=aim*180/Math.PI, side=n%2?1:-1;
  const dart=(angle,speed=145,delay=0,dx=0,dy=0,kind="shot_needle")=>shoot(rad(angle),speed,delay,dx,dy,kind);
  const seed=(angle,speed,delay=0,dx=0,dy=0)=>dart(angle,speed,delay,dx,dy,"shot_seed");
  const tile=(angle,speed,delay=0,dx=0,dy=0)=>dart(angle,speed,delay,dx,dy,"shot_lozenge");
  const fan=(count,lo,hi,fn)=>{for(let i=0;i<count;i++)fn(lo+(hi-lo)*i/(count-1),i);};
  switch(pattern){
    case "bellows":fan(7,-48,48,a=>seed(a,124));break;
    case "stamp":for(let i=0;i<3;i++)dart(aimed,172,.13*i);break;
    case "links":fan(5,-24,24,(a,i)=>tile(aimed+a,132,i*.09));break;
    case "hook":dart(aimed,169);dart(aimed-16*side,153,.18);dart(aimed-30*side,138,.35);break;
    case "wire":fan(7,-46,46,(a,i)=>dart(a*side,142,i*.085));break;
    case "echoWing":for(const delay of [0,.62])for(const a of [-14,0,14])tile(aimed+a,137,delay);break;
    case "tollGate":for(let i=-3;i<=3;i++)if(i!==side)tile(i*5,135,0,i*14);break;
    case "wakeRow":for(let i=-2;i<=2;i++)seed(9*side,117,Math.abs(i)*.1,i*24);break;
    case "restBeat":if(n%4!==3)fan(3,-19,19,a=>tile(aimed+a,160));break;
    case "paw":for(const a of [-22,22])dart(a+aimed,180);dart(aimed,151,.36);break;
    case "wardDoor":for(let i=-4;i<=4;i++)if(Math.abs(i-side)>1)tile(i*5,142,.06*Math.abs(i),i*13);break;
    case "tidalWash":fan(6,-44,36,(a,i)=>seed(a*side,112+8*i,i*.14));break;
    case "spoolWeb":for(let i=0;i<4;i++)for(const a of [-1,1])tile(a*(8+i*6),126,i*.12,-a*24);break;
    case "legNeedle":for(let i=0;i<4;i++)dart(aimed+i*4*side,183,.14*i);break;
    case "emberSheet":for(let i=-3;i<=3;i++)if(i!==side)seed(i*8,118,Math.abs(i)*.12,i*8);break;
    case "footprint":for(let i=0;i<4;i++)tile(aimed,152,.21*i,(i-1.5)*20*side);break;
    case "offsetCopies":for(const i of [-1,0,1]){tile(aimed+i*17,142,.18*(i+1),i*20);tile(aimed+i*17+8,129,.18*(i+1),i*20);}break;
    case "mealRoll":for(let i=-2;i<=2;i++)tile(-i*6,140,.06*(i+2),i*20);break;
    case "spool":for(let i=0;i<5;i++)dart(aimed+(i-2)*7*side,148,.14*i);break;
    case "blindCross":for(let i=0;i<4;i++)for(const a of [-1,1])seed(a*24,133,i*.16,-a*(25+i*7));break;
    case "roofTiles":for(let i=-3;i<=3;i++)if(i!==side)tile(i*3,172,(3-Math.abs(i))*.12,i*18);break;
    case "rafter":for(const a of [-28,28])for(let i=0;i<3;i++)dart(a,154,.13*i);break;
    case "windSeam":for(const a of [-1,1])for(let i=0;i<3;i++)dart(a*(14+i*11),151,i*.075);break;
    case "lowGust":for(let i=0;i<5;i++)seed((i*12-24)*side,149+i*3,.15*i,0,15);break;
    case "trueWake":for(let i=0;i<5;i++)tile(aimed+side*(i-2)*9,153,i*.105);break;
    case "mirrorWake":for(let i=0;i<4;i++){seed(26,139,.12*i,-26);seed(-26,139,.60+.12*i,26);}break;
    case "sevenMouths":for(let i=0;i<7;i++)tile((i-3)*9*side,150,.095*i,(i-3)*9*side);break;
    case "mouthWake":fan(5,-32,32,(a,i)=>seed(a,139+.5*Math.abs(a),i%2*.24));break;
    case "sixPendants":for(let i=0;i<3;i++)for(const wing of [-1,1])tile(wing*(23+10*i),126+i*4,i*.26,wing*(12+i*4));break;
    case "practicePair":dart(aimed+side*12,168);dart(aimed+side*26,162,.25);break;
    case "practiceCut":for(let i=0;i<4;i++)dart(aimed+side*(i-1.5)*6,192,i*.07);break;
    case "shelter":for(let i=-3;i<=3;i++)if(Math.abs(i)>1)tile(i*7,129,0,i*12);break;
    case "successor":for(let i=0;i<7;i++)if(i!==n%7)tile((i-3)*12,141,i*.065);break;
    case "newMandate":for(let i=-3;i<=3;i++)if(i!==side)tile(i*8,146,.10*Math.abs(i),i*6);dart(aimed,158,.65);break;
    case "predecessor":for(let i=0;i<4;i++)for(const a of [-1,1])dart(a*(13+i*5),151,.15*i,-a*18);break;
    case "talismanSpiral":{
      // Two arms wind across the arena; the angle advances between pulses.
      const steps=region<4?4:7;
      for(let i=0;i<steps;i++)for(const offset of [0,180]){
        tile(aimed+side*(n*17+i*18-42)+offset,126,.11*i);
      }
      break;
    }
    case "bellRing":{
      // The three missing notes leave a wedge in the downward half of the ring.
      const count=region<4?12:20, gap=side*23;
      for(let i=0;i<count;i++){
        const angle=360*i/count-180+gap;
        if(Math.abs(angle-gap)>360/count+1)seed(angle,124);
      }
      break;
    }
    case "swordQi":
      dart(aimed,0,0,0,0,"swordQi");
      for(const wing of [-1,1])for(let i=0;i<3;i++)tile(aimed+wing*(27+15*i),123,.12*i);
      break;
    case "ghostWisps":
      for(const wing of [-1,1])for(let i=0;i<(region<4?2:3);i++){
        dart(aimed+wing*(29+i*14),99+i*5,.20*i,wing*8,0,"ghostWisp");
      }
      break;
    case "twinTide":
      for(const wing of [-1,1])for(let i=0;i<(region<4?3:5);i++){
        seed(wing*(13+9*i),103,.08*i);
        dart(wing*(18+9*i),172,.36+.08*i);
      }
      break;
    default:dart(aimed,128);
  }
}
// Gap walls carry a deliberate opening in world space. Repeat their occupied
// rails from the original muzzles; an offset fan can cut across the empty rail.
const gapWalls=new Set(["tollGate","wardDoor","emberSheet","roofTiles","shelter","successor","newMandate"]);
function veteranVolley(pattern,n,aim,shoot,region=1){
  let count=0;
  const rails=region>=6&&gapWalls.has(pattern)?[]:null;
  volley(pattern,n,aim,(...shot)=>{
    count++;shoot(...shot);
    // The late aimed needle in New Mandate is separate from its wall.
    if(rails&&shot[5]!=="shot_needle")rails.push(shot);
  },region);
  if(region<6||pattern==="bellRing"||(pattern==="restBeat"&&n%4===3))return;
  const budget=region===8?20:18, extra=Math.max(0,budget-count);
  if(rails?.length){
    for(let i=0;i<extra;i++){
      const [angle,speed,delay,x,y,kind]=rails[i%rails.length];
      const row=1+Math.floor(i/rails.length);
      shoot(angle,speed,delay+.19*row,x,y,kind);
    }
    return;
  }
  for(let i=0;i<extra;i++){
    const wing=i%2?-1:1, band=Math.floor(i/2);
    const angle=wing*(20+band*9)+(n%2?4:-4);
    shoot(rad(angle),108+5*(band%3),.28+.08*band,wing*9,0,"shot_seed");
  }
}
const openingScores={
  S12:["tollGate","bellRing"], S17:["bellRing","tollGate"],
  S21:["spoolWeb","talismanSpiral"], S24:["emberSheet","ghostWisps"],
  S27:["offsetCopies","twinTide"], S30:["spool","swordQi"],
  S32:["bellRing","roofTiles"], S34:["wire","swordQi"], S35:["talismanSpiral","lowGust"],
  S37:["ghostWisps","trueWake"], S40:["sevenMouths","twinTide"], S43:["talismanSpiral","stamp"],
  S45:["practiceCut","swordQi"], S46:["successor","ghostWisps"], S48:["successor","twinTide"]
};
function score(stage,meta){
  const spec=meta.script||choreography[meta.id],opening=openingScores[stage.id];
  return opening?[...opening,...spec.slice(2)]:spec;
}
function coreScore(stage,opening,desperation){
  const menu=stage.regionId<3?["bellRing","hook","bellows","wire"]:["talismanSpiral","bellRing","twinTide","ghostWisps","swordQi"];
  const available=menu.filter(pattern=>!opening.slice(0,2).includes(pattern));
  return available[(stage.ordinal+(desperation?1:0))%available.length];
}
// A sword ray occupies the announced line for a short time. Hero travel is
// tested continuously so crossing the whole narrow ray in one tick still counts.
function specialShot(q,game,dt){
  if(q.kind==="ghostWisp"){
    if(q.life>5.9){
      const desired=Math.atan2(game.hero.x-q.x,game.hero.y-q.y),current=Math.atan2(q.vx,q.vy);
      const diff=Math.atan2(Math.sin(desired-current),Math.cos(desired-current));
      const angle=current+Math.max(-.56*dt,Math.min(.56*dt,diff)),speed=Math.hypot(q.vx,q.vy);
      q.vx=Math.sin(angle)*speed;q.vy=Math.cos(angle)*speed;q.rotation=-angle;
    }
    return false;
  }
  if(q.kind!=="swordQi")return false;
  const dx=Math.sin(-q.rotation),dy=Math.cos(-q.rotation),h=game.hero,old=game.lastHero;
  const side=(p)=>(p.x-q.x)*dy-(p.y-q.y)*dx;
  const a=side(old),b=side(h),u=a===b?1:Math.max(0,Math.min(1,a/(a-b)));
  const x=old.x+(h.x-old.x)*u-q.x,y=old.y+(h.y-old.y)*u-q.y;
  if(Math.abs(x*dy-y*dx)<=q.r+4&&x*dx+y*dy>=0)game.hurt();
  q.life-=dt;if(q.life<=0)q.dead=true;
  return true;
}
function armorFactor(slot,shot){
  if(!slot.armored||!shot)return 1;
  if(shot.origin==="returning")return 2.2;
  if(shot.kind==="bow"&&shot.pierce>=2)return 1.55;
  if((shot.startX-slot.x)*slot.flank>30)return 1.45;
  return .84;
}
// A broken tool releases a piece of the story into the flight path. Each row
// describes what is physically in danger and the action that brings it home.
const task = (verb, name, zh, instruction, translation) => ({
  verb, label:{en:name, zhHant:zh}, cue:{en:instruction, zhHant:translation}
});
const guide=(...words)=>task("escort",...words);
const cross=(...words)=>task("crossGap",...words);
const hold=(...words)=>task("holdRoute",...words);
const cut=(...words)=>task("breakSource",...words);
const rescues = {
  S01:[guide("Burning dispatch","冒煙的公文","Fly beside the dispatch to catch its trail","沿著公文的煙跡伴飛")],
  S02:[cut("Ash seal","灰印","Aim at the seal on the loose slips","瞄準散落文書上的灰印"),hold("Seven wet slips","七張濕名帖","Shelter the seven slips from the kiln wind","伴守七張濕名帖，替它們擋住窯風")],
  S03:[cross("Kiln mouth","窯口","Cross the kiln draft with the seven names","帶著七人的姓名穿過窯風"),hold("Cooling shelf","晾坯架","Hold by the shelf while the names cool","守住晾坯架，等名牌冷卻")],
  S04:[guide("Signed slip","落款文書","Fly beside Mio’s slip to the bell rail","護送澪的文書回到鐘欄")],
  S05:[hold("Shelter rope","棚繩","Hold the rope while the roof takes the load","守住棚繩，讓屋頂穩住")],
  S07:[cross("Hull notch","船舷刻痕","Cross the marked notch in the rolling hull","穿過傾側船舷上的刻痕"),guide("Mooring silk","繫船絲帶","Follow the blue silk upstream","沿著藍絲帶逆流伴飛")],
  S08:[guide("Blue knot","青繩結","Guide the freed blue knot upriver","護送鬆開的青繩結逆流而上")],
  S09:[cut("Alarm wire","警線","Cut the ringing wire above the haul line","斬斷拖索上方作響的警線"),cross("Haul line","拖索缺口","Fly through the slack hauling line","穿過鬆開的拖索")],
  S10:[hold("Toll pan","秤盤","Hold at the pan while the crossing balances","守住秤盤，讓渡資回平")],
  S11:[cross("First receipt","頭張渡據","Cross the first receipt to trace its copy","穿過第一張渡據追查副本"),cut("Copy roller","副本捲軸","Cut the roller holding the duplicate","斬斷扣住副本的捲軸")],
  S12:[cut("Toll weight","渡資秤砣","Cut the counterweight off the turtle","斬落壓在龜背的秤砣"),guide("Homeward wake","歸航尾流","Fly beside the wake to turn the ferry home","沿著尾流伴飛，引渡船回家")],
  S13:[guide("Outer buoy","外海浮標","Guide the sounding buoy to the signal line","護送發鳴的浮標回到信號線")],
  S14:[hold("Silent beater","靜鼓槌","Hold the silent beater on the empty beat","守在靜鼓槌旁，守住空拍")],
  S15:[cross("Drum gap","鼓陣缺口","Cross the space between the drumbeats","從兩道鼓聲之間穿過"),cut("Rim knot","鼓緣繩結","Cut the knot in the split drum rim","斬斷裂開鼓緣上的繩結")],
  S16:[cross("Reef opening","礁間缺口","Bank through the reef opening","轉向穿過礁間缺口"),cut("Second hem","第二道帆縫","Cut the second hem beneath the sail","斬開帆底第二道縫線")],
  S17:[guide("Last breath","最後一息","Carry the breath alongside the east bell","伴護最後一息，飛向東鐘")],
  S18:[cross("Tide door","潮門","Cross the open door in the tide","穿過潮水中敞開的門"),guide("Tide ward","鎮潮符","Escort the tide ward to the outer shore","護送鎮潮符回到外岸")],
  S19:[guide("Warm shuttle","暖梭","Guide the shuttle into the updraft","護送暖梭進入上升氣流")],
  S20:[cut("Sling peg","吊繩木銷","Cut the sling peg above the white thread","斬斷白線上方的吊繩木銷")],
  S21:[cut("Red spool","赤線軸","Cut the load from the red thread","斬開赤線上的負重"),hold("Bridge strand","橋底支線","Hold the support thread as the bridge settles","守住支線，讓橋身落穩")],
  S22:[hold("Warm flue","暖煙道","Hold the open flue in the cold wind","在寒風中守住敞開的煙道")],
  S23:[guide("Warm footprint","帶暖意的足印","Fly with the footprint through falling ash","伴護足印穿過落灰"),cross("Archive shutter","檔閣窗縫","Carry its trace through the open shutter","帶著足印穿過檔閣窗縫")],
  S24:[cut("Sleeve seam","袖縫","Cut the white seam under the ember","斬開餘燼下方的白袖縫"),guide("Last ember","最後餘燼","Guide the ember back to the frozen print","護送餘燼回到冰封足印")],
  S25:[cross("True heel","真正的鞋印","Cross the genuine heel mark","穿過真正的鞋跟印"),hold("Home step","家門石階","Hold the step as the reflection fades","守住家門石階，等倒影散去")],
  S26:[guide("Fourth receipt","第四日存根","Escort the dated counterfoil away from the press","護送第四日存根飛離印床")],
  S27:[cut("Copying die","抄錄印模","Cut the copying die off the food ledger","斬開糧冊上的抄錄印模"),cross("Blank field","空白證欄","Fly through the blank witness field","飛過空白的證人欄")],
  S28:[cross("Indigo screen","靛色簾縫","Cross the gap between the blue screens","穿過靛簾間的缺口"),guide("Meal bowl","飯碗","Carry the bowl beyond the last screen","伴護飯碗飛出最後一道靛簾")],
  S29:[hold("Speaking tube","傳聲筒","Hold by the tube as the hall listens","守住傳聲筒，讓堂裡的人聽清")],
  S30:[cut("Blind mask","遮名面具","Cut the mask away from the public record","斬開遮住證詞的面具"),guide("Witness slip","證人名帖","Fly beside the witness slip to the speaking tube","護送證人名帖回到傳聲筒")],
  S31:[cross("Broken stair","斷階","Fly between the broken stone steps","從斷裂的石階之間穿過"),hold("Low step","低階","Hold the lowest step above the flood","守住洪水上方的低階")],
  S32:[hold("Third bracket","第三支架","Hold the third bracket while the beam settles","守住第三支架，讓橫樑落穩")],
  S33:[cut("Address nail","門牌釘","Cut the bad address nail from the brace","斬落支架上釘錯的門牌釘"),guide("Ridge tile","屋脊瓦","Guide the ridge tile back to its house","護送屋脊瓦回到原來的屋舍")],
  S34:[guide("Reserve name","候補姓名","Escort the folded name out of the register","護送折頁中的名字飛出名簿")],
  S35:[cross("Ridge gap","嶺下缺口","Pass beneath the edge-on kite","從側立的風箏下方穿過"),cut("Cross spar","橫骨","Cut the spar above the low road","斬開低道上方的箏骨")],
  S36:[cross("Ridge opening","屋脊風口","Cross the opening under the ridge","穿過屋脊下方的風口"),guide("Low-road pennant","低道旗","Guide the pennant through the lower gust","護送低道旗穿過下層陣風")],
  S37:[guide("Blue cable","藍纜","Follow the paying cable to the low gauge","沿著放出的藍纜飛向低水尺")],
  S38:[hold("True waterline","真水線","Hold beside the waterline as the mirror passes","守住真水線，讓倒影掠過")],
  S39:[cut("Mirror seal","鏡面印","Cut the reflected seal off the gauge","斬斷黏在水尺上的鏡面印"),cross("Clear bank","明岸","Cross to the bank with the steady waterline","飛向水線平穩的一岸")],
  S40:[cross("First handle","首根閘柄","Cross to the keeper’s first handle","飛到守閘人手中的第一根閘柄"),guide("Keeper relay","守閘信物","Escort the handoff along the riverbank","護送守閘信物沿著河岸前行")],
  S41:[hold("Second stair","第二階","Hold the blanket above the second stair","守住第二階上方的毛毯")],
  S42:[cross("Mouth gap","蛇首缺口","Thread the gap between the answering mouths","穿過先後應聲的蛇首間隙"),guide("Sluice handle","水閘柄","Return the handle along the seven sluices","伴護閘柄沿七座水閘歸還")],
  S43:[guide("Duty sheet","輪值單","Escort the signed rota beyond the wheel","護送簽好的輪值單飛出轉輪")],
  S44:[cross("Watch baton","交更棒","Fly through the first keeper’s watch mark","穿過第一位守更人的標記"),hold("Bell stand","更鐘架","Hold the bell stand for the next keeper","守住鐘架交接給下一位守更人")],
  S45:[cut("Practice ribbon","演武劍綾","Cut the practice ribbon from the captain’s guard","斬落隊長護手上的演武劍綾"),cross("Open guard","收劍缺口","Pass through his lowered guard to accept his yield","穿過放低的劍勢，接受他的退讓")],
  S46:[cut("Writing cuff","書令袖口","Cut the writing cuff free of its command","斬斷書令袖口的束令"),guide("Final signature","最後落款","Escort the signature to the landing","護送最後的落款回到渡口")],
  S47:[cross("Bronze hinge","青銅鉸鏈","Cross beneath the lifted bronze plate","從抬起的青銅底板下方穿過"),hold("Pendant chain","玉墜鏈","Steady the chain so Wen Du can free the pendants","守住玉墜鏈，讓溫渡取下玉墜")],
  S48:[cut("Mandate seal","天令印","Cut the mandate seal to release the ferry","斬開天令印，放出渡船"),guide("Seven passengers","七位乘客","Fly beside the ferry to bring all seven to shore","伴護渡船靠岸，送七人歸來")]
};

// Some guardians are standing in for a missing crew. On these crossings,
// taking over two duties lets the guardian retire its two firing sources.
const pairs={
  S07:[cross("Hull notch","船舷刻痕","Cross the notch to quiet the prow","穿過刻痕，讓船首平靜下來"),hold("Silk tether","青絲繫纜","Steady the blue tether to quiet the stern","守住青絲繫纜，讓船尾穩住")],
  S10:[hold("Ferry pan","渡船秤盤","Hold the ferry pan level","守住渡船秤盤，讓它回平"),cut("Debt cord","欠資細繩","Cut the cord printing the second debt","斬斷重複記債的細繩")],
  S20:[cut("Sling peg","吊索木銷","Cut the abandoned sling free","斬斷無人使用的吊索"),hold("White thread","白色支線","Keep the white thread under tension","守住白線，撐穩橋面")],
  S25:[cross("True heel","真鞋跟印","Fly through the genuine heel mark","穿過真正的鞋跟印"),cut("Mirror stitch","鏡影縫線","Cut the stitch holding the false print","斬開縫住假鞋印的線")],
  S28:[hold("Meal bowl","青瓷飯碗","Shelter the bowl behind the screen","守住靛簾後的飯碗"),cross("Dated screen","記日靛簾","Pass the dye-house date through the gap","帶著染坊的日期穿過簾縫")],
  S31:[cross("Broken stair","斷裂石階","Cross the break in the stair","穿過石階的斷口"),hold("Low step","低階","Shelter the lowest step from the flood","守住最低一階，擋開洪水")],
  S38:[hold("True waterline","真水線","Stay beside the true waterline","守在真水線旁"),cut("Mirror vane","鏡影葉片","Cut the vane casting the second line","斬開映出第二道水線的葉片")],
  S40:[hold("Upstream handle","上游閘柄","Steady the upstream handle","扶穩上游閘柄"),cross("Lower gauge","下游水尺","Carry the correction across the lower gauge","帶著校正刻度穿過下游水尺")],
  S44:[cross("Keeper’s mark","守更人記號","Answer the first keeper’s mark","穿過記號，回應首位守更人"),hold("Bell stand","更鐘架","Hold the bell steady for the next keeper","扶穩更鐘，交給下一位守更人")],
  S47:[hold("Backing plate","青銅底板","Hold the backing plate steady","穩住青銅底板"),cut("Pendant clasp","玉墜扣","Cut the clasp around the jade chain","斬開扣住玉墜鏈的銅扣")]
};
const shelters=new Set("S04 S05 S08 S12 S13 S14 S17 S18 S19 S22 S24 S26 S29 S32 S34 S36 S37 S41 S42 S43".split(" "));
const handoffs=new Set("S03 S09 S15 S21 S30 S33 S39 S45".split(" "));
// Cargo freed at each relay stays in the world until the rider sees it home.
const parcels={
  S07:[["Gunwale rubbing","船舷拓印"],["Mooring silk","繫船青絲"]],
  S10:[["Paid fare","已付渡資"],["Cancelled debt slip","劃銷債據"]],
  S20:[["Worker’s cuff","工匠袖口"],["Load-bearing thread","承重絲線"]],
  S25:[["Genuine heel print","真鞋跟拓印"],["Loose mirror stitch","鬆開的鏡線"]],
  S28:[["Seventh bowl","第七隻飯碗"],["Dye-house date","染坊日期"]],
  S31:[["Stair fragment","石階碎片"],["Dry bundle","乾燥包袱"]],
  S38:[["Gauge reading","水尺記錄"],["Mirror fragment","鏡片"]],
  S40:[["Upstream receipt","上游回執"],["Corrected gauge mark","校正水位記號"]],
  S44:[["First watch token","首更信物"],["Relief bell","交更鈴"]],
  S47:[["Casting rubbing","鑄紋拓片"],["Freed jade chain","鬆開的玉墜鏈"]]
};
function encounter(stage){
  if(pairs[stage])return "relay";
  if(shelters.has(stage))return "shelter";
  if(handoffs.has(stage))return "handoff";
  return "breach";
}
const words=(en,zhHant)=>({en,zhHant});
const relayCue=words("Choose either duty. Escort its cargo to quiet that side.","兩邊都能先救。伴送信物到位，該側便會停火。");
function parcel(stage,index){
  const [en,zh]=parcels[stage][index];
  return guide(en,zh,"Fly beside the "+en.toLowerCase()+" to its landing","護送"+zh+"前往接應處");
}
function encounterBrief(stage){
  if(pairs[stage]){
    const [left,right]=pairs[stage];
    return words("Choose which to reach first, the "+left.label.en.toLowerCase()+" or the "+right.label.en.toLowerCase()+". Fly with each freed object to its landing to quiet that side, then disperse the seal at the center.",
      "可先處理「"+left.label.zhHant+"」或「"+right.label.zhHant+"」。將兩邊的信物分別伴送到位，各自的火力便會止息，再擊散中央印記。");
  }
  if(stage==="S14")return words("Stay beside the beater on the quiet beat. Break its pin once the ward opens.","在空拍時守住鼓槌。封印鬆開後擊破槌銷。");
  if(stage==="S15")return words("The drum rim opens on the silent fourth beat. Cut it, cross the gap, and sever the rim knot to let the beast rest.","鼓緣會在第四拍的空拍時敞開。斬開鼓緣，穿過缺口，再斬斷繩結，讓鼓獸歇息。");
  if(shelters.has(stage)){
    const first=rescues[stage][0];
    return words(first.cue.en+". When it is safe, sever the marked binding.",first.cue.zhHant+"。安頓好後，再斬開標記的束縛。");
  }
  if(handoffs.has(stage)){
    const last=rescues[stage].at(-1);
    return words("Break the binding, then "+last.cue.en[0].toLowerCase()+last.cue.en.slice(1)+". Disperse the loose center seal to finish.",
      "斬開束縛後，"+last.cue.zhHant+"。最後擊散中央鬆開的印記。");
  }
  return null;
}
function brief(stage){
  const cue=encounterBrief(stage),n=Number(stage.slice(1));
  if(n<15||n%3!==0)return cue;
  const en="The gold notch marks a weak flank. Shoot from that side, pierce the plate, or catch it on a chakram’s return.";
  const zh="金色缺口就是弱側。從該側射擊、以穿透箭破甲，或用迴旋輪回程擊中。";
  if(!cue&&stage==="S48")return words("Cut the writing sleeve, escort seven passengers, then cross the seam or break the crown. "+en,"斬開書令袖，護送七位乘客，再穿過退榫或擊破玉冠。"+zh);
  if(!cue&&stage==="S27")return words("Cut the copying die, then cross the blank field to open the center seal. "+en,"斬開抄錄印模，穿過空白證欄，便可解開中央印記。"+zh);
  return words(cue?cue.en+" "+en:en,cue?cue.zhHant+zh:zh);
}
global.SkiesBosses={choreography,registration,position,volley:veteranVolley,score,coreScore,specialShot,armorFactor,rescues,pairs,encounter,brief,relayCue,parcel};
})(typeof globalThis!=="undefined"?globalThis:this);
