/* Native and browser flight presentation. The deterministic simulation lives in engine.js. */
(function (global) {
  'use strict';
  const W=390, H=720, TAU=Math.PI*2;
  const slots=['weapon','modifier','companion','relic'];
  const colors=['#eec68f','#88d5b6','#a7c9ed','#deb2c8'];
  const words={
    en:{series:'Jade Crown: Scarlet Skies',loading:'Preparing the flight',pause:'Flight paused',pauseAction:'Pause flight',resume:'Resume flight',leave:'Leave this sortie',quitQuestion:'Return to the route?',quitText:'This flight will restart at the beginning. Your gear and earlier clears are saved.',confirm:'Leave sortie',back:'Keep flying',hint:'Drag to steer. Lift and touch again to change your grip. Tap Pause to stop. With a keyboard, use arrows or WASD and press Space to pause.',reanchor:'Resume flight, then drag from a comfortable spot to steer.',lang:'繁體中文',sound:'Sound',terrain:'Scrolling scenery',motion:'Reduce effects motion',flash:'Reduced flash',on:'On',off:'Off',equipment:'Equipped',weapon:'Weapon',modifier:'Modifier',companion:'Charm',relic:'Relic',objective:'Flight objective',run:'Sortie',time:'Flight time',hp:'Lives',rank:'Power rank',charge:'Phoenix charge',formation:'Formation cleared',armed:'Phoenix Release ready',release:'Phoenix Release',seal:'Seal broken',power:'Power Seal',hit:'Rider hit',approach:'Boss approaching',clear:'Sortie clear',failed:'Flight ended',phase:'Opening',mooring:'Mooring post',source:'Source',caught:'Fare recovered',unavailable:'The flight could not start.',exit:'Return to the route'},
    'zh-Hant':{series:'火鳳：突破天際',loading:'正在準備御劍',pause:'御劍暫停',pauseAction:'暫停御劍',resume:'繼續御劍',leave:'離開本關',quitQuestion:'返回航線？',quitText:'下次將從本關起點出發。裝具與通關紀錄皆已保存。',confirm:'離開關卡',back:'繼續御劍',hint:'拖曳御劍，鬆手後可換個位置繼續操控。輕點暫停鍵即可暫停。使用鍵盤時，以方向鍵或 WASD 移動，按空白鍵暫停。',reanchor:'輕點「繼續御劍」，再從順手的位置拖曳。',lang:'English',sound:'音效',terrain:'場景捲動',motion:'減少特效動態',flash:'減少閃光',on:'開',off:'關',equipment:'已裝備',weapon:'主武',modifier:'改件',companion:'伴靈',relic:'遺物',objective:'航路目標',run:'航次',time:'飛行時間',hp:'命力',rank:'劍芒階數',charge:'鳳鳴蓄力',formation:'敵陣已破',armed:'鳳鳴破已蓄滿',release:'鳳鳴破',seal:'陣印已破',power:'劍芒印',hit:'受擊',approach:'首領接近',clear:'航路已通',failed:'御劍中斷',phase:'破綻',mooring:'繫纜樁',source:'陣印',caught:'渡籤已收好',unavailable:'無法啟動本次飛行。',exit:'返回航線'}
  };
  const localeOf=value=>String(value||'en').toLowerCase().startsWith('zh')?'zh-Hant':'en';
  const tr=(locale,key)=>words[locale][key]||key;
  const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
  const pad=(n,size=2)=>String(n).padStart(size,'0');
  const clock=t=>pad(Math.floor(Math.max(0,t)/60))+':'+pad(Math.floor(Math.max(0,t))%60);
  const local=(v,lang)=>{
    if(!v)return '';
    if(typeof v==='string')return v;
    return lang==='zh-Hant'?(v.zhHant||v.zh_hant||v['zh-Hant']||v.zh||v.en||''):(v.en||v.titleEN||'');
  };
  const crestURL=verb=>'assets/route17/'+verb+'.png';
  const routeObjects={
    fare:'assets/quest10/S01.png',rope:'assets/quest10/S09.png',bell:'assets/quest10/S44.png',
    shuttle:'assets/quest10/S19.png',seal:'assets/quest10/S23.png',timber:'assets/quest10/S32.png',
    gauge:'assets/quest10/S37.png'
  };
  // The numbered quest paintings depict actual props such as Mio's buoy,
  // a particular stretcher cuff, or the ink collector's folded register.
  const approachPaintings={
    S01:[1,11],S02:[2,0],S03:[8,3],S04:[44,9],S05:[9,5],S06:[32,20],
    S07:[7,1],S08:[9,8],S09:[9,29],S10:[10,10],S11:[11,11],S12:[0,12],
    S13:[0,13],S14:[14,29],S15:[15,15],S16:[16,16],S17:[17,0],S18:[38,18],
    S19:[19,19],S20:[20,20],S21:[21,20],S22:[0,22],S23:[23,28],S24:[24,11],
    S25:[25,27],S26:[26,27],S27:[27,0],S28:[28,0],S29:[29,11],S30:[28,30],
    S31:[11,32],S32:[32,32],S33:[33,32],S34:[34,11],S35:[35,36],S36:[36,8],
    S37:[37,37],S38:[38,38],S39:[39,37],S40:[40,18],S41:[41,0],S42:[42,42],
    S43:[43,0],S44:[44,44],S45:[45,32],S46:[43,46],S47:[47,20],S48:[0,1]
  };
  function approachArt(stageId,route){
    const n=approachPaintings[stageId]?.[route.index-1];
    return n?'assets/quest10/S'+String(n).padStart(2,'0')+'.png':routeObjects[route.art];
  }
  function inkPath(c,color,width){
    c.strokeStyle='#102532';c.lineWidth=width+2.3;c.stroke();
    c.strokeStyle=color;c.lineWidth=width;c.stroke();
  }
  const list=v=>Array.isArray(v)?v:Object.values(v||{});
  const assets=()=>global.SKIES_ASSETS||{};
  const data=()=>global.SKIES_DATA||{};
  function make(tag,cls,parent,text){
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text!==undefined)el.textContent=text;
    if(parent)parent.append(el);
    return el;
  }
  function button(parent,action,cls,handler){
    const el=make('button',cls,parent);
    el.type='button';el.dataset.action='flight-'+action;el.addEventListener('click',handler);
    return el;
  }
  function set(el,value){
    const next=String(value??'');
    if(el.textContent!==next)el.textContent=next;
  }
  const imageCache=new Map();
  function bitmap(url){
    if(!url)return null;
    if(imageCache.has(url))return imageCache.get(url);
    const im=new Image();
    const rec={im,ready:false,failed:false};
    rec.loaded=new Promise(resolve=>{
      im.onload=()=>{rec.ready=true;resolve(rec);};
      im.onerror=()=>{rec.failed=true;resolve(rec);};
    });
    imageCache.set(url,rec);im.src=url;
    return rec;
  }
  function imageOf(url){const rec=bitmap(url);return rec?.ready?rec.im:null;}
  function sprite(ctx,url,x,y,width,height=null,angle=0,alpha=1,anchorX=.5,anchorY=.5){
    const image=imageOf(url);
    if(!image)return false;
    const h=height??width*image.naturalHeight/image.naturalWidth;
    if(!Number.isFinite(x+y+width+h+angle)||width<=0||h<=0)return false;
    if(!angle&&alpha===1){ctx.drawImage(image,x-width*anchorX,y-h*anchorY,width,h);return true;}
    ctx.save();ctx.globalAlpha=alpha;ctx.translate(x,y);if(angle)ctx.rotate(angle);
    ctx.drawImage(image,-width*anchorX,-h*anchorY,width,h);ctx.restore();
    return true;
  }
  const riderFrames=new WeakMap();
  const silkCycle=[[-.74,-.14],[-.31,.71],[.52,1],[1,.27],[.48,-.72],[-.40,-1]];
  const riderCostume={
    left:{clasp:[104,128],comb:[98,76],tail:1},
    neutral:{clasp:[97,141],comb:[104,87],tail:-1},
    right:{clasp:[94,130],comb:[111,78],tail:-1}
  };
  function riderFrame(image,side,frame){
    let frames=riderFrames.get(image);
    if(!frames){frames=[];riderFrames.set(image,frames);}
    if(frames[frame])return frames[frame];
    const out=document.createElement('canvas');out.width=144;out.height=243;
    const c=out.getContext('2d'),[wave,following]=silkCycle[frame];
    const sw=image.naturalWidth,sh=image.naturalHeight,w=out.width,h=out.height;
    // Stretch only hair and bow rows, with the heaviest motion in their loose
    // ends. Both outer edges, the torso, sword, and sash registration stay fixed.
    const top=55,bottom=105;
    c.drawImage(image,0,0,sw,top*sh/h,0,0,w,top);
    for(let y=top;y<bottom;y+=2){
      const v=(y-top)/(bottom-top),gain=Math.sin(v*Math.PI);
      const curl=wave*gain*3.3+following*Math.sin(v*2*Math.PI)*1.4;
      const pivot=76,tip=122;
      const knots=[0,pivot,tip,w],moved=[0,pivot+curl*.31,tip+curl,w];
      for(let i=0;i<3;i++){
        c.drawImage(image,knots[i]*sw/w,y*sh/h,(knots[i+1]-knots[i])*sw/w,2*sh/h,
          moved[i],y,moved[i+1]-moved[i],2);
      }
    }
    c.drawImage(image,0,bottom*sh/h,sw,(h-bottom)*sh/h,0,bottom,w,h-bottom);
    c.scale(w/192,h/324);
    const costume=riderCostume[side],[cx,cy]=costume.clasp,dir=costume.tail;
    c.save();c.translate(cx,cy);c.scale(dir,1);
    c.strokeStyle='#305656';c.lineWidth=2;c.lineJoin='round';
    c.beginPath();c.moveTo(-2,-1);
    c.bezierCurveTo(8,7,15,11+following*4,24+wave*3,11+following*4);
    c.quadraticCurveTo(36+wave*3,12+following*3,46+wave*7,22+following*8);
    c.quadraticCurveTo(33+wave*4,18+following*4,24+wave*3,18+following*4);
    c.quadraticCurveTo(12,18+following*3,-2,3);c.closePath();
    c.fillStyle='#a2d0b9';c.fill();c.stroke();
    c.beginPath();c.moveTo(2,4);c.quadraticCurveTo(14,14+following*3,25+wave*3,14+following*4);
    c.strokeStyle='#eff1cf';c.lineWidth=1.7;c.stroke();c.restore();
    const [gx,gy]=costume.comb;
    c.beginPath();c.moveTo(gx-7,gy);c.lineTo(gx-8,gy-7);c.lineTo(gx-3,gy-3);
    c.lineTo(gx,gy-10);c.lineTo(gx+2,gy-3);c.lineTo(gx+8,gy-6);c.lineTo(gx+5,gy+1);c.closePath();
    c.fillStyle='#ebc179';c.fill();c.strokeStyle='#764622';c.lineWidth=1.3;c.stroke();
    frames[frame]=out;return out;
  }
  function imgCell(parent,url,alt=''){
    if(!url)return null;
    const im=make('img','',parent);im.src=url;im.alt=alt;im.draggable=false;return im;
  }
  function paintLabel(c,x,y,value,size,color,max=350){
    if(!value)return;
    c.save();c.textAlign='center';c.textBaseline='middle';c.font='650 '+size+'px system-ui, "PingFang TC", sans-serif';
    const textWidth=Math.min(max,c.measureText(value).width);
    const half=textWidth/2+5,height=size+4;
    x=clamp(x,half+2,W-half-2);
    // A clipped paper label keeps names readable over open water and snow.
    c.translate(x,y);c.fillStyle='#f9e7bf';c.strokeStyle='#745344';c.lineWidth=.85;
    c.beginPath();c.moveTo(-half,-height/2);c.lineTo(half-3,-height/2);
    c.lineTo(half,-height/2+3);c.lineTo(half,height/2);c.lineTo(-half+2,height/2);
    c.lineTo(-half,height/2-2);c.closePath();c.fill();c.stroke();
    c.fillStyle='#493139';c.fillText(value,0,.4,max);c.restore();
  }
  // The two tied pennants mark the edges of a place the rider can enter.
  function mooring(c,x,y,r,color){
    c.save();c.translate(x,y);
    for(const side of [-1,1]){
      const px=side*r;
      c.beginPath();c.moveTo(px,2);c.lineTo(px,-8);inkPath(c,'#e4cb9e',1.25);
      polygon(c,[[px,-8],[px+side*5,-7],[px+side*3,-3],[px,-4]],color,'#29323a');
    }
    c.restore();
  }
  function progressCord(c,x,y,r,p){
    if(p<=0)return;
    const w=Math.min(r*1.35,42),v=clamp(p,0,1);
    c.save();c.translate(x,y);c.fillStyle='#172631';c.fillRect(-w/2-1,-1,w+2,4);
    c.fillStyle='#967c53';c.fillRect(-w/2,0,w,2);c.fillStyle='#ffe7a5';c.fillRect(-w/2,0,w*v,2);c.restore();
  }
  // Immutable battlefield paint. Each shot is a single small atlas draw; only
  // its center and heading come from the combat simulation.
  const stamps = new Map();
  function stamp(key, width, height, draw) {
    if (stamps.has(key)) return stamps.get(key);
    const canvas = document.createElement('canvas'), scale = 3;
    canvas.width = width * scale; canvas.height = height * scale;
    const g = canvas.getContext('2d');
    g.scale(scale, scale); g.translate(width / 2, height / 2);
    draw(g);
    const art = {canvas, width, height};
    stamps.set(key, art);
    return art;
  }
  function drawStamp(c, art, x, y, angle=0, scale=1) {
    const w=art.width*scale,h=art.height*scale;
    if(!angle){c.drawImage(art.canvas,x-w/2,y-h/2,w,h);return;}
    c.save(); c.translate(x,y); c.rotate(angle);
    c.drawImage(art.canvas,-w/2,-h/2,w,h); c.restore();
  }
  function polygon(c, vertices, fill, outline) {
    c.beginPath(); c.moveTo(vertices[0][0],vertices[0][1]);
    for(let i=1;i<vertices.length;i++)c.lineTo(vertices[i][0],vertices[i][1]);
    c.closePath(); c.fillStyle=fill; c.fill();
    if(outline){c.strokeStyle=outline;c.lineWidth=1.05;c.lineJoin='round';c.stroke();}
  }
  function flightShadow() {
    return stamp('altitude-shadow',90,36,g=>{
      g.scale(2.5,1);
      const gradient=g.createRadialGradient(0,0,1,0,0,17);
      gradient.addColorStop(0,'rgba(17,27,42,.47)');
      gradient.addColorStop(.55,'rgba(17,27,42,.24)');
      gradient.addColorStop(1,'rgba(17,27,42,0)');
      g.fillStyle=gradient;g.fillRect(-18,-18,36,36);
    });
  }
  function sealArt(open) {
    return stamp(open?'torn-talisman':'paper-talisman',38,36,g=>{
      if(open){
        polygon(g,[[-8,-8],[-4,-9],[-1,-4],[-5,0]],'#eee0bb','#5a3e38');
        polygon(g,[[2,-1],[6,0],[4,7],[0,9]],'#d37452','#5a3e38');return;
      }
      g.rotate(-.2);
      polygon(g,[[-5,-11],[6,-10],[5,8],[1,10],[-5,8]],'#f6cb81','#432b31');
      polygon(g,[[-5,-11],[6,-10],[5,-6],[-5,-7]],'#a74236','#603934');
      g.strokeStyle='#9e352f';g.lineWidth=1.6;g.lineJoin='round';g.beginPath();
      g.moveTo(-2,-4);g.lineTo(2,-4);g.lineTo(1,0);g.lineTo(-2,1);g.moveTo(0,-5);g.lineTo(0,4);g.lineTo(3,5);g.stroke();
    });
  }
  function gearSetting(i) {
    return stamp('gear-setting-'+i,46,52,g=>{
      // The two tassels and the brass bail move with the collectible itself.
      polygon(g,[[-6,12],[-1,13],[-5,24],[-7,21],[-10,23]],'#ba6656','#794746');
      polygon(g,[[1,13],[6,12],[9,22],[6,20],[4,24]],'#f2cf87','#795546');
      g.lineWidth=1.7;g.strokeStyle='#fbe0ad';g.beginPath();g.arc(0,-17.4,3.2,0,TAU);g.stroke();
      const facets=[[-10,-13],[10,-13],[16,-6],[16,7],[9,14],[-9,14],[-16,7],[-16,-6]];
      const enamel=g.createLinearGradient(-13,-13,14,16);
      enamel.addColorStop(0,'#6b4a44');enamel.addColorStop(.42,'#362b35');enamel.addColorStop(1,'#503b3c');
      polygon(g,facets,enamel,'#f4d5a0');
      g.beginPath();
      facets.forEach(([x,y],j)=>j?g.lineTo(x*.87,y*.87):g.moveTo(x*.87,y*.87));
      g.closePath();g.lineWidth=.65;g.strokeStyle=colors[i];g.stroke();
    });
  }
  function taskToken(verb) {
    return stamp('task-'+verb,44,44,g=>{
      const cut=verb==='breakSource',gold='#ffe1a2',jade='#c6ffe4';
      const edge=cut?gold:jade;
      const enamel=g.createLinearGradient(-10,-14,8,15);
      enamel.addColorStop(0,cut?'#75452d':'#296563');
      enamel.addColorStop(1,cut?'#311f2c':'#0c303b');
      const cutShape=[[-10,-14],[10,-14],[16,-7],[16,7],[9,14],[-10,14],[-16,7],[-16,-7]];
      polygon(g,cutShape,enamel,'#14212c');
      g.save();g.scale(.90,.90);polygon(g,cutShape,enamel,edge);g.restore();
      g.strokeStyle=edge;g.fillStyle=edge;g.lineWidth=2;g.lineJoin='round';g.lineCap='round';
      g.beginPath();
      if(verb==='escort'){
        g.moveTo(-10,1);g.lineTo(-5,7);g.lineTo(5,7);g.lineTo(10,1);g.lineTo(-10,1);
        g.moveTo(-7,-1);g.lineTo(-7,-5);g.lineTo(0,-9);g.lineTo(7,-5);g.lineTo(7,-1);
      }else if(cut){
        g.moveTo(-8,5);g.lineTo(-2,-1);g.moveTo(2,-5);g.lineTo(6,-9);
        g.moveTo(-4,-7);g.lineTo(-9,-2);g.moveTo(8,1);g.lineTo(3,6);
        g.moveTo(-6,-8);g.lineTo(6,6);
      }else if(verb==='holdRoute'){
        g.moveTo(-7,-4);g.lineTo(-9,-4);g.lineTo(-9,5);g.lineTo(-5,5);
        g.moveTo(7,-4);g.lineTo(9,-4);g.lineTo(9,5);g.lineTo(5,5);
        g.moveTo(0,-5);g.lineTo(3,0);g.lineTo(0,5);g.lineTo(-3,0);g.closePath();
      }else{
        g.moveTo(-8,6);g.lineTo(0,-1);g.lineTo(8,6);
        g.moveTo(-8,-1);g.lineTo(0,-8);g.lineTo(8,-1);
      }
      g.stroke();
    });
  }
  function passengerFerry() {
    return stamp('passenger-ferry',76,46,g=>{
      // The bow and stern extend beyond A-Ling when she flies along the keel.
      // The painted target is smaller than the actual escort circle.
      const gold='#ecc585',ink='#30282b';
      const timber=g.createLinearGradient(0,-13,0,14);
      timber.addColorStop(0,'#b6804e');timber.addColorStop(.34,'#875537');
      timber.addColorStop(.68,'#74432f');timber.addColorStop(1,'#35272a');
      g.fillStyle='#103b3e99';g.beginPath();g.ellipse(0,8,28,7,0,0,TAU);g.fill();
      polygon(g,[[-35,-4],[-29,-7],[-21,-1],[21,-1],[29,-8],[35,-9],[31,1],[21,10],[7,13],[-17,11],[-29,5]],timber,ink);
      g.strokeStyle=gold;g.lineWidth=1.35;g.beginPath();g.moveTo(-33,-4);
      g.quadraticCurveTo(-23,8,0,7);g.quadraticCurveTo(24,7,33,-8);g.stroke();
      polygon(g,[[-17,-1],[-16,-12],[-7,-17],[14,-16],[20,-9],[19,1]],'#624037',ink);
      const canopy=g.createLinearGradient(0,-17,0,-3);
      canopy.addColorStop(0,'#f4d397');canopy.addColorStop(.46,'#cb9c65');canopy.addColorStop(1,'#997049');
      polygon(g,[[-22,-8],[-17,-16],[-11,-19],[12,-18],[18,-14],[23,-7],[18,-5],[-19,-5]],canopy,ink);
      g.strokeStyle='#806048';g.lineWidth=1;
      for(const x of [-13,-4,5,14]){g.beginPath();g.moveTo(x,-17);g.quadraticCurveTo(x+2,-13,x+4,-7);g.stroke();}
      g.fillStyle='#312e30';g.fillRect(-12,-4,7,5);g.fillRect(1,-4,7,5);
      g.fillStyle=gold;g.fillRect(-16,-6,1.6,9);g.fillRect(12,-6,1.6,9);
      g.strokeStyle='#4b3330';g.lineWidth=2.6;g.beginPath();g.moveTo(-26,0);g.lineTo(-32,11);g.stroke();
      g.strokeStyle='#e4bf81';g.lineWidth=1;g.stroke();
    });
  }
  function carrierArt() {
    return stamp('carrier-pennant',38,34,g=>{
      g.lineCap='round';g.lineJoin='round';g.lineWidth=1.4;g.strokeStyle='#ffd9a6';
      g.beginPath();g.moveTo(-10,-7);g.quadraticCurveTo(-16,-3,-2,0);
      g.quadraticCurveTo(6,-10,8,-7);g.quadraticCurveTo(13,-1,-2,0);g.stroke();
      polygon(g,[[-2,-1],[2,0],[1,8],[-3,14],[-2,8]],'#df7962','#62464b');
      polygon(g,[[1,-1],[4,-2],[7,6],[7,11],[3,6]],'#ffe2a9','#62464b');
    });
  }
  // Short cues share the music/foley context so iOS honors both mixer controls.
  const audio={
    voices:[],last:new Map(),bridge:null,shortBuffers:new Map(),
    unlock(){
      global.SkiesFlightSound.unlock();global.SkiesBattleScore.play();
    },
    setLevels(music,effects){
      global.SkiesFlightSound.setLevels(music,effects);global.SkiesBattleScore.levelsChanged();
      for(const v of [...this.voices,this.bridge])if(v?.el)v.el.volume=v.level*global.SkiesFlightSound.levels[v.channel];
    },
    oneShot(url,level,channel){
      const v={level,channel,done:false,el:null,node:null,gain:null,stop(){
        this.done=true;if(this.el)this.el.pause();
        if(this.node){try{this.node.stop();}catch{}}
      }};
      const fallback=()=>{
        if(v.done||document.hidden)return;
        const el=new Audio(url);v.el=el;el.loop=false;
        el.volume=level*global.SkiesFlightSound.levels[channel];
        el.onended=el.onerror=()=>{v.done=true;};
        try{el.play()?.catch(()=>{v.done=true;});}catch{v.done=true;}
      };
      const graph=global.SkiesFlightSound.graph();
      if(!graph){fallback();return v;}
      let request=this.shortBuffers.get(url);
      if(!request){
        request=global.SkiesFlightSound.readBuffer(url,graph.context);
        this.shortBuffers.set(url,request);
        request.catch(()=>{if(this.shortBuffers.get(url)===request)this.shortBuffers.delete(url);});
      }
      request.then(buffer=>{
        if(v.done||document.hidden){v.done=true;return;}
        const node=graph.context.createBufferSource(),gain=graph.context.createGain();
        v.node=node;v.gain=gain;node.buffer=buffer;gain.gain.value=level;
        node.connect(gain);gain.connect(graph[channel]);
        node.onended=()=>{v.done=true;node.disconnect();gain.disconnect();};
        node.start();
      }).catch(fallback);
      return v;
    },
    score(allowed){global.SkiesBattleScore.enable(allowed);},
    stopScore(keepVoices=false){global.SkiesBattleScore.end();if(!keepVoices)this.hush();},
    hush(owner){
      this.voices=this.voices.filter(v=>{
        if(owner&&v.owner!==owner)return !v.done;
        v.stop();return false;
      });
      if(!owner)this.last.clear();
    },
    cue(url,key,options={}){
      if(!url||options.allowed===false)return;
      const now=performance.now(),gap=options.gap??85;
      if(now-(this.last.get(key)??-1e9)<gap)return;
      this.last.set(key,now);this.voices=this.voices.filter(v=>!v.done);
      if(this.voices.length>=8){
        const expendable=this.voices.findIndex(v=>!v.protected);
        if(expendable<0&&!options.protected)return;
        this.voices.splice(Math.max(0,expendable),1)[0].stop();
      }
      if(options.protected)global.SkiesFlightSound.clearForCue();
      const voice=this.oneShot(url,options.volume??.66,'effects');
      voice.owner=options.owner;voice.protected=!!options.protected;this.voices.push(voice);
    },
    external(id,enabled=true){
      this.stopBridge();if(!enabled)return;
      const a=assets(),chapter=a.bridges?.[id];
      const url=chapter||(id==='knocks'||id==='K01'?a.audio?.knocks:a.audio?.[id]);
      // Keep the three loudest regional resolutions within the battle mix. Preserve the quiet pens at Gate Seven.
      const trim=chapter?({R03:.65,R06:.70,R08:.82}[id]??1):1;
      if(url)this.bridge=this.oneShot(url,.70*trim,chapter?'music':'effects');
    },
    stopBridge(){this.bridge?.stop();this.bridge=null;}
  };
  const cueNames={ward:'cue_fare_tokens',routeCharge:'cue_petal_release',wardBreak:'cue_seal_break',gear:'cue_power_seal',power:'cue_power_seal',carrier:'cue_carrier',ready:'cue_release_ready',release:'cue_phoenix_release',hit:'cue_rider_hit',clear:'cue_chapter_clear',fail:'cue_falling_seal',seal:'cue_seal_break',boss:'cue_hostile_tell',warning:'cue_hostile_tell',bellows:'cue_bellows_exhale',stamp:'cue_stamp_lock',resume:'cue_resume',launch:'cue_sword_launch',objective:'cue_fare_tokens'};
  function makeHUD(root,opts,dispatch){
    const doc={};
    doc.wash=make('div','sf-wash',root);
    doc.sky=make('canvas','sf-overscan',doc.wash);doc.sky.setAttribute('aria-hidden','true');
    const layout=make('div','sf-layout',root),aside=make('aside','sf-aside',layout);
    doc.edition=make('div','sf-edition',aside);doc.title=make('h2','',aside);doc.sector=make('div','sf-sector',aside);
    const dl=make('dl','',aside);doc.objectiveLabel=make('dt','',dl);doc.objective=make('dd','',dl);doc.controls=make('p','sf-rail-controls',aside);
    doc.field=make('div','sf-frame',layout);doc.field.tabIndex=0;doc.field.setAttribute('role','region');
    doc.canvas=make('canvas','',doc.field);doc.canvas.dataset.testid='flight-field';doc.canvas.setAttribute('aria-hidden','true');
    doc.hud=make('div','sf-hud',root);
    const hud=doc.hud,bar=make('div','sf-topbar',hud);
    doc.bar=bar;
    const cameo=make('div','sf-pilot',bar);
    imgCell(cameo,assets().cockpit?.pilot);
    doc.desk=make('aside','sf-instruments',root);
    doc.route=make('div','sf-route-id',bar);doc.routeNo=make('span','',doc.route);
    doc.routeTitle=make('strong','',doc.route);
    const meters=make('div','sf-meters',bar);
    doc.hp=make('div','sf-life',meters);doc.hp.setAttribute('role','img');doc.rank=make('div','sf-rank',meters);doc.charge=make('div','sf-charge',meters);
    doc.rank.setAttribute('role','img');doc.charge.setAttribute('role','img');
    doc.time=make('div','sf-time',meters);doc.pause=button(bar,'pause','sf-pause',()=>dispatch('pause'));
    doc.pause.id='flight-pause';
    doc.pause.disabled=true;
    doc.pause.innerHTML='<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8 5v14m8-14v14" stroke-width="3" stroke-linecap="round"/></svg>';
    doc.boss=make('div','sf-bosshead',hud);doc.boss.hidden=true;const bl=make('div','sf-bossline',doc.boss);
    doc.bossName=make('div','sf-bossname',bl);doc.bossPct=make('div','sf-bosspct',bl);doc.bossFill=make('div','sf-bossfill',make('div','sf-bosstrack',doc.boss));
    doc.equipment=make('div','sf-loadout',hud);
    doc.eq=slots.map((slot,i)=>{
      const el=button(doc.equipment,'inspect-'+slot,'sf-equipment',()=>dispatch('inspect-'+slot));
      el.style.setProperty('--slot-color',colors[i]);el.setAttribute('aria-haspopup','dialog');return el;
    });
    doc.goal=make('div','sf-objective',hud);doc.goal.setAttribute('aria-live','polite');doc.goal.setAttribute('aria-atomic','true');doc.questIcon=make('img','sf-quest-icon',doc.goal);doc.questIcon.alt='';doc.questIcon.draggable=false;doc.routeIcon=make('img','sf-route-icon',doc.goal);doc.routeIcon.alt='';doc.routeIcon.draggable=false;doc.routeIcon.hidden=true;doc.goalCopy=make('span','sf-goal-copy',doc.goal);doc.routeName=make('strong','sf-route-name',doc.goalCopy);doc.routeName.hidden=true;doc.goalTitle=make('span','sf-goaltext',doc.goalCopy);doc.goalCount=make('span','sf-goalcount',doc.goal);
    doc.notice=make('div','sf-notice',hud);doc.notice.hidden=true;doc.notice.setAttribute('role','status');doc.notice.setAttribute('aria-live','polite');
    doc.call=make('div','sf-story-call',hud);doc.call.hidden=true;doc.call.setAttribute('role','status');doc.call.setAttribute('aria-atomic','true');
    doc.callImage=make('img','',doc.call);doc.callImage.alt='';doc.callImage.draggable=false;
    const speech=make('div','',doc.call);doc.callName=make('strong','',speech);doc.callText=make('span','',speech);
    doc.encounter=make('div','sf-encounter',doc.route);doc.route.insertBefore(doc.encounter,doc.routeTitle);
    doc.encounter.hidden=true;doc.encounter.setAttribute('role','note');
    doc.sheet=make('div','sf-overlay',root);doc.sheet.hidden=true;doc.card=make('section','sf-pausecard',doc.sheet);doc.card.setAttribute('role','dialog');doc.card.setAttribute('aria-modal','true');doc.card.setAttribute('aria-labelledby','sf-pause-heading');
    doc.card.id='flight-pause-dialog';
    doc.pause.setAttribute('aria-controls',doc.card.id);
    const art=make('header','sf-pause-art',doc.card);
    doc.pauseArt=imgCell(art,global.SkiesRouteAtlas?.[opts.stageId||'S01']?.art||assets().cockpit?.veranda);
    const plaque=make('div','sf-pause-title',art);
    doc.kicker=make('div','sf-kicker',plaque);doc.heading=make('h3','',plaque);doc.heading.id='sf-pause-heading';
    doc.itemPortrait=make('div','sf-item-portrait',doc.card);doc.itemPortrait.hidden=true;
    doc.explain=make('p','',doc.card);doc.cont=button(doc.card,'resume','sf-continue',()=>dispatch('resume'));
    doc.cont.id='flight-resume';
    doc.settings=make('div','sf-settings',doc.card);
    doc.terrain=button(doc.settings,'terrain','sf-terrain-toggle',()=>dispatch('terrain'));doc.lang=button(doc.settings,'language','',()=>dispatch('language'));doc.sound=button(doc.settings,'sound','',()=>dispatch('sound'));
    doc.terrain.id='flight-terrain';
    doc.motion=button(doc.settings,'motion','',()=>dispatch('motion'));doc.flash=button(doc.settings,'flash','',()=>dispatch('flash'));doc.exit=button(doc.card,'exit','sf-leave',()=>dispatch('exit'));
    doc.busy=make('div','sf-busy',root);doc.busy.setAttribute('role','status');
    return doc;
  }
  class Flight {
    constructor(host,opts){
      this.host=host;this.opts=opts;this.stageId=opts.stageId||'S01';
      this.number=Number(this.stageId.slice(1))||1;
      this.quest=global.SkiesQuest10?.[this.stageId];
      this.stageCast=global.SkiesEncounterCast.scene(this.stageId);this.crewRead=0;
      const d=data(),campaign=d.campaign||{};
      this.stage=list(campaign.stages||d.stages).find(s=>s.id===this.stageId)||{};
      this.region=this.stage.regionId||Math.ceil(this.number/6);
      this.regionId='R'+pad(this.region);
      this.coolHostiles=[1,2,8].includes(Number(this.region));
      this.regionMeta=list(campaign.regions).find(s=>Number(s.id)===this.region)||{};
      this.items=new Map(list(d.gear?.items||d.gear).map(i=>[i.id,i]));
      this.locale=localeOf(opts.locale||opts.language);this.prefs={sound:opts.sound!==false,haptics:opts.haptics!==false,scrollTerrain:opts.scrollTerrain!==false,reducedMotion:opts.reducedMotion??matchMedia('(prefers-reduced-motion:reduce)').matches,reducedFlash:!!opts.reducedFlash};
      this.riderBeat=null;this.pointer=null;this.inputSerial=0;this.keys=new Set();this.fx=[];this.warnings=new Map();this.targetText=null;this.lastNear=-5;this.lastHint=-5;this.lastTime=0;
      this.display={};this.seenActors=new Set();this.ownerMarks=new Map();this.finished=false;this.confirmExit=false;this.dead=false;this.visibleAt=0;this.raf=0;this.sounds=[];this.debug={frames:0,cues:{},assetsFailed:[]};
      this.calls=[];this.heard=new Set();this.activeCall=null;
      this.impact=new global.SkiesCombatPaint(imageOf);
      this.abort=new AbortController();
      this.host.classList.add('sf-host');this.root=make('div','sf-view');this.root.dataset.testid='flight';host.replaceChildren(this.root);
      this.ui=makeHUD(this.root,opts,key=>this.action(key));this.c=this.ui.canvas.getContext('2d',{alpha:false});
      this.mix=new global.SkiesFlightSound.FlightMix();
      this.wakePath=[];
      this.preloadData();
      this.bind();
      this.syncLocale();
      this.resize();
      this.ready=this.start();
    }
    preloadData(){
      const a=assets(),images=new Set();
      const include=u=>{if(typeof u==='string'&&u)images.add(u);};
      if(this.quest){include(this.quest.art);this.ui.questIcon.src=this.quest.art;}
      for(const route of global.SkiesRouteActions?.plan(this.stageId)?.beats||[]){
        include(crestURL(route.verb));
        if(route.verb==='fork'){
          include(crestURL('ward'));include(crestURL('charge'));
        }else include(approachArt(this.stageId,route));
      }
      Object.values(a.combatArt||{}).forEach(include);
      Object.values(global.SkiesFlyover.sources(this.regionId,this.stageId)).forEach(include);
      Object.values(a.hero||{}).forEach(include);Object.values(a.sprites||{}).forEach(include);
      const includeSpirit=id=>{
        const costume=this.stageCast.appearance(id);
        include(a.enemies?.[costume]);include(global.SkiesSpiritMotion.source(costume));
      };
      for(const ev of this.stage.events||[]){
        includeSpirit(ev.actor);include(a.bosses?.[ev.actor]);includeSpirit(ev.independentSupport);
        (ev.supportActors||[]).forEach(includeSpirit);
      }
      include(this.stageCast.art);
      if(this.stage.bossId){include(global.SkiesGuardianAtlases?.[this.stage.bossId]?.url);include(a.bosses?.[this.stage.bossId]);Object.values(a.bossParts?.[this.stage.bossId]||{}).forEach(include);}
      if(this.stageId==='S01')include(a.modelRenders?.bitten_bamboo_fare);
      for(const id of ['service_bell','seven_sluice','court_crown','tide_drum'])include(a.modelRenders?.[id]);
      for(const id of ['G01',...Object.values(this.opts.loadout?.slots||{}),...(this.stage.equipmentDrops||[]).map(o=>o.gearId)])include(a.gear?.[id]);
      for(const url of imageCache.keys()){if(!images.has(url)&&/\/(terrain|regions|overflight|campaign10|overhead11|spirit-motion|story10|quest10|cast10|boss-parts|guardian-motion|bosses)\//.test(url))imageCache.delete(url);}
      this.urls=[...images];
    }
    async start(){
      // A new launch can retry a read that failed during an earlier visit.
      for(const url of this.urls)if(imageCache.get(url)?.failed)imageCache.delete(url);
      const pending=this.urls.map(u=>bitmap(u).loaded);
      if(!global.SkiesEngine?.create){this.showError();return this;}
      try{
        this.game=global.SkiesEngine.create({stageId:this.stageId,assist:!!this.opts.assist,seed:this.opts.seed,dailySortie:this.opts.dailySortie,guardianOnly:this.opts.guardianOnly,immortal:this.opts.immortal,startHull:this.opts.startHull,loadout:this.opts.loadout,onEvent:e=>this.event(e)});
        this.snap=this.game.snapshot();this.lastHero={x:this.snap.hero.x,y:this.snap.hero.y};
        audio.stopBridge();audio.hush();global.SkiesBattleScore.begin(this.number,this.prefs.sound&&this.snap.mode==='playing');
        this.paint(this.snap);this.hud(this.snap);
        await Promise.all(pending);
        if(this.dead)return this;
        this.debug.assetsFailed=this.urls.filter(u=>bitmap(u).failed);
        const maps=global.SkiesFlyover.sources(this.regionId,this.stageId);
        if((!imageOf(maps.course)&&!imageOf(maps.ground))||!imageOf(assets().hero.neutral)){
          throw new Error('The flight map or rider could not be loaded.');
        }
        // The UI may uncover the canvas immediately, even if a system pause
        // prevents the next animation frame from running.
        this.snap=this.game.snapshot();
        this.paint(this.snap);this.hud(this.snap);
        this.ui.busy.hidden=true;
        this.ui.pause.disabled=false;
        this.root.dataset.ready='true';
        if(this.snap.mode==='playing')this.sound('launch',{gap:350,volume:.56});
        if(this.game.snapshot().mode==='playing'){
          this.ui.field.focus({preventScroll:true});
          this.scheduleFrame();
        }
      }catch(error){this.error=error;this.showError();}
      return this;
    }
    showError(){
      set(this.ui.busy,tr(this.locale,'unavailable'));
      const exit=button(this.ui.busy,'exit','sf-leave',()=>this.opts.onExit?.());
      set(exit,tr(this.locale,'exit'));
    }
    bind(){
      const u=this.ui,add=(target,type,fn,opts={})=>target.addEventListener(type,fn,{...opts,signal:this.abort.signal});
      // An interrupted steer can end over the pause sheet. A native HTML drag would steal the next tap.
      add(this.root,'dragstart',event=>event.preventDefault(),{capture:true});
      add(this.root,'pointerdown',()=>{this.inputSerial++;},{capture:true});
      add(u.field,'pointerdown',e=>this.pointerDown(e));add(u.field,'pointermove',e=>this.pointerMove(e));
      for(const type of ['pointerup','pointercancel','lostpointercapture'])add(u.field,type,e=>{
        if(this.pointer?.id===e.pointerId)this.releaseSteering();
      });
      for(const control of [u.pause,...u.eq])this.bindInstrument(control,add);
      add(window,'keydown',e=>this.keyDown(e));add(window,'keyup',e=>{this.keys.delete(e.key.toLowerCase());});
      add(window,'blur',()=>this.pause());add(document,'visibilitychange',()=>{if(document.hidden)this.pause();});
      add(window,'pagehide',()=>this.pause());add(window,'resize',()=>this.resize());
      if(window.ResizeObserver){this.ro=new ResizeObserver(()=>this.resize());this.ro.observe(this.host);}
      add(u.card,'keydown',e=>{
        if(e.key!=='Tab')return;
        const buttons=[...u.card.querySelectorAll('button')].filter(node=>!node.hidden&&node.offsetParent);
        if(!buttons.length)return;
        if(e.shiftKey&&document.activeElement===buttons[0]){e.preventDefault();buttons.at(-1).focus();}
        else if(!e.shiftKey&&document.activeElement===buttons.at(-1)){e.preventDefault();buttons[0].focus();}
      });
    }
    bindInstrument(control,add){
      // A deliberate tap activates the HUD. A swipe that starts on it can still steer.
      let start=null,accepted=false;
      add(control,'pointerdown',e=>{
        accepted=false;start=null;
        if(e.button!==0||e.isPrimary===false||this.pointer||this.game?.snapshot().mode!=='playing')return;
        start={id:e.pointerId,x:e.clientX,y:e.clientY,serial:this.inputSerial};
        try{control.setPointerCapture(e.pointerId);}catch{}
      });
      add(control,'pointermove',e=>{
        if(!start||start.id!==e.pointerId||start.serial!==this.inputSerial||Math.hypot(e.clientX-start.x,e.clientY-start.y)<=9)return;
        const origin=start;start=null;
        this.pointerDown(e,origin);
        this.pointerMove(e);
      });
      add(control,'pointerup',e=>{
        if(!start||start.id!==e.pointerId)return;
        const r=control.getBoundingClientRect();
        accepted=!this.pointer&&start.serial===this.inputSerial&&Math.hypot(e.clientX-start.x,e.clientY-start.y)<=9&&
          e.clientX>=r.left&&e.clientX<r.right&&e.clientY>=r.top&&e.clientY<r.bottom;
        start=null;
      });
      for(const type of ['pointercancel','lostpointercapture'])add(control,type,e=>{
        if(start?.id===e.pointerId){start=null;accepted=false;}
      });
      add(control,'click',e=>{
        // Keyboard, Switch Control and screen-reader activation can emit click without a pointer.
        if(e.detail>0&&!accepted){e.preventDefault();e.stopImmediatePropagation();}
        accepted=false;
      },{capture:true});
    }
    releaseSteering(){
      const active=this.pointer;
      if(!active)return;
      this.pointer=null;
      const snapshot=this.game?.snapshot();
      if(snapshot?.mode==='playing')this.game.moveTo(snapshot.hero.x,snapshot.hero.y);
      try{
        if(this.ui.field.hasPointerCapture(active.id))this.ui.field.releasePointerCapture(active.id);
      }catch{}
    }
    resize(){
      if(this.dead)return;
      const w=this.root.clientWidth,h=this.root.clientHeight;
      if(w<30||h<30)return;
      // Keep the combat transform isotropic on every display. Extra sky around the
      // fixed simulation belongs to the camera, leaving touch and shot paths intact.
      const fieldWidth=Math.min(w,h*W/H),fieldHeight=fieldWidth*H/W;
      const paddingX=(w-fieldWidth)/2,paddingY=(h-fieldHeight)/2;
      const scale=fieldWidth/W;
      const wide=w>=650&&w/h>1.15&&paddingX>=115;
      this.root.classList.toggle('sf-wide',wide);
      const callParent=wide?this.ui.hud:this.ui.boss;
      if(this.ui.call.parentNode!==callParent)callParent.append(this.ui.call);
      const instruments=wide?this.ui.desk:this.ui.hud;
      if(this.ui.bar.parentElement!==instruments)instruments.append(this.ui.bar,this.ui.equipment);
      this.ui.desk.hidden=!wide;
      this.root.style.setProperty('--sf-field-width',fieldWidth+'px');
      this.root.style.setProperty('--sf-field-height',fieldHeight+'px');
      this.root.style.setProperty('--sf-side-room',paddingX+'px');
      this.root.style.setProperty('--sf-head-room',paddingY+'px');
      const px=Math.min(2,Math.max(1,window.devicePixelRatio||1)),cw=Math.round(fieldWidth*px),ch=Math.round(fieldHeight*px);
      if(this.ui.canvas.width!==cw||this.ui.canvas.height!==ch){this.ui.canvas.width=cw;this.ui.canvas.height=ch;}
      this.skyBounds={left:-paddingX/scale,top:-paddingY/scale,width:w/scale,height:h/scale};
      const skyRatio=Math.min(px,1.25,Math.sqrt(780000/(w*h)));
      const sw=Math.max(1,Math.round(w*skyRatio)),sh=Math.max(1,Math.round(h*skyRatio));
      if(this.ui.sky.width!==sw||this.ui.sky.height!==sh){this.ui.sky.width=sw;this.ui.sky.height=sh;}
      if(this.pointer){
        // Rebase a held finger after a rotation or host resize without changing flight mode.
        const p=this.pointer,h=this.game.snapshot().hero,rect=this.ui.canvas.getBoundingClientRect();
        p.cx=p.lastX;p.cy=p.lastY;p.hx=h.x;p.hy=h.y;p.sx=W/rect.width;p.sy=H/rect.height;
        this.game.moveTo(h.x,h.y);
      }
      if(this.snap)this.paint(this.snap);
    }
    scenicBackdrop(s){
      const b=this.skyBounds;
      if(!b||!this.paintWorld)return false;
      // Draw both visible surfaces from the same world coordinates. The field
      // never depends on a readback or copy of the decorative margins.
      if(b.left<-.01||b.top<-.01){
        const sky=this.ui.sky;
        const context=this.skyContext||(this.skyContext=sky.getContext('2d',{alpha:false}));
        if(context){
          const sx=sky.width/b.width,sy=sky.height/b.height;
          context.setTransform(sx,0,0,sy,-b.left*sx,-b.top*sy);
          // Keep two device pixels of overlap with the opaque combat canvas. Integer clip edges
          // avoid antialiasing a one-pixel seam after rotating or resizing a fractional field.
          context.save();context.setTransform(1,0,0,1,0,0);context.beginPath();
          if(b.top<-.01){
            const top=Math.ceil(-b.top*sy)+2,bottom=Math.floor((H-b.top)*sy)-2;
            context.rect(0,0,sky.width,top);context.rect(0,bottom,sky.width,sky.height-bottom);
          }
          if(b.left<-.01){
            const left=Math.ceil(-b.left*sx)+2,right=Math.floor((W-b.left)*sx)-2;
            context.rect(0,0,left,sky.height);context.rect(right,0,sky.width-right,sky.height);
          }
          context.clip();context.setTransform(sx,0,0,sy,-b.left*sx,-b.top*sy);
          this.paintWorld(context,s,b,b);context.restore();
        }
      }
      this.paintWorld(this.c,s,undefined,b);
      return true;
    }
    syncLocale(){
      const u=this.ui,l=this.locale;
      this.root.lang=l;this.root.dataset.reduced=String(this.prefs.reducedMotion);this.root.dataset.reducedFlash=String(this.prefs.reducedFlash);
      if(this.stageCast){
        const name=local(this.stageCast.name,l),reason=local(this.stageCast.reason,l);
        set(u.encounter,name);u.encounter.setAttribute('aria-label',name+' · '+reason);
      }
      set(u.edition,tr(l,'series'));set(u.title,local(this.stage.title,l)||this.stageId);
      set(u.routeNo,pad(this.number)+'  /  '+(local(this.regionMeta,l)||this.regionId));set(u.routeTitle,local(this.stage.title,l)||this.stageId);
      set(u.sector,local(this.regionMeta,l));set(u.objectiveLabel,tr(l,'objective'));
      set(u.objective,global.SkiesLocales?.orders?.[this.number-1]?.[l==='en'?0:1]||local(this.stage.flightObjective,l)||local(this.stage.routeAnchor,l));
      set(u.controls,tr(l,'hint'));set(u.busy,tr(l,'loading'));
      u.field.setAttribute('aria-label',(local(this.stage.title,l)||this.stageId)+' · '+tr(l,'hint'));
      u.pause.setAttribute('aria-label',tr(l,'pauseAction'));
      set(u.kicker,this.stageId+'  /  '+local(this.stage.title,l));set(u.heading,tr(l,this.confirmExit?'quitQuestion':'pause'));
      set(u.explain,tr(l,this.confirmExit?'quitText':'reanchor'));
      set(u.cont,tr(l,this.confirmExit?'back':'resume'));
      set(u.exit,tr(l,this.confirmExit?'confirm':'leave'));set(u.lang,tr(l,'lang'));u.settings.hidden=this.confirmExit;
      for(const [el,key,on] of [[u.terrain,'terrain',this.prefs.scrollTerrain],[u.sound,'sound',this.prefs.sound],[u.motion,'motion',this.prefs.reducedMotion],[u.flash,'flash',this.prefs.reducedFlash]]){
        set(el,tr(l,key)+' · '+tr(l,on?'on':'off'));el.setAttribute('aria-pressed',String(on));
      }
      u.desk.setAttribute('aria-label',tr(l,'equipment'));
      u.equipment.setAttribute('role','group');u.equipment.setAttribute('aria-label',tr(l,'equipment'));
      u.itemPortrait.hidden=!this.selectedSlot;
      u.card.classList.toggle('sf-inspecting',!!this.selectedSlot);
      if(this.selectedSlot){
        const slot=this.selectedSlot,id=this.snap?.slots?.[slot],item=this.items.get(id);
        set(u.kicker,tr(l,slot));set(u.heading,item?local(item,l):tr(l,slot));
        set(u.explain,item?(l==='en'?item.benefit:item.benefit_hant):
          (l==='en'?'Fly through a matching pickup to equip it immediately.':'飛過對應的裝備，即可立刻裝上。'));
        u.itemPortrait.replaceChildren();imgCell(u.itemPortrait,(id&&assets().gear?.[id])||assets().cockpit?.[slot]);
        u.settings.hidden=true;
      }
      u.exit.hidden=!!this.selectedSlot;
      this.display={};if(this.snap)this.hud(this.snap);
      if(this.snap?.mode==='paused'&&!this.selectedSlot&&!this.confirmExit){
        // A returning pilot can see both the current place and the unfinished task.
        const objective=u.goal.hidden?u.objective.textContent:[u.routeName.hidden?'':u.routeName.textContent,u.goalTitle.textContent].filter(Boolean).join(' · ');
        const practice=global.ScarletGear.practices[this.snap.practice];
        const details=practice?(l==='en'?'Practice · ':'心法・')+local(practice,l):'';
        const crew=this.stageCast&&!this.snap.boss?local(this.stageCast.name,l)+' · '+local(this.stageCast.reason,l):'';
        if(objective||details||crew)set(u.explain,[objective,details,crew].filter(Boolean).join(' · '));
      }
    }
    setLocale(value){this.locale=localeOf(value);this.syncLocale();return this;}
    setSettings(values={}){
      if(values.locale||values.language)this.locale=localeOf(values.locale||values.language);
      for(const key of ['sound','scrollTerrain','reducedMotion','reducedFlash','haptics'])if(typeof values[key]==='boolean')this.prefs[key]=values[key];
      this.syncLocale();
      if(this.snap){audio.score(this.prefs.sound&&this.snap.mode==='playing');if(!this.prefs.sound){audio.hush();this.mix.stop();}this.paint(this.snap);}
      return this;
    }
    action(which){
      if(this.dead)return;
      audio.unlock();
      if(which.startsWith('inspect-')){
        const slot=which.slice(8);
        if(!slots.includes(slot)||this.game?.snapshot().mode!=='playing')return;
        this.pause();this.selectedSlot=slot;this.syncLocale();return;
      }
      if(which==='pause'){this.pause();return;}
      if(which==='resume'){this.confirmExit=false;this.resume();return;}
      if(which==='exit'){if(this.confirmExit){this.opts.onExit?.();}else{this.confirmExit=true;this.syncLocale();this.ui.cont.focus({preventScroll:true});}return;}
      if(which==='language'){this.setLocale(this.locale==='en'?'zh-Hant':'en');this.opts.onLanguageChange?.(this.locale);return;}
      const key=({sound:'sound',terrain:'scrollTerrain',motion:'reducedMotion',flash:'reducedFlash'})[which];
      if(key){this.setSettings({[key]:!this.prefs[key]});this.opts.onSettingsChange?.({...this.prefs});}
    }
    pause(){
      if(this.finale){this.finale.finish();return;}
      if(this.dead||!this.game||this.finished||this.game.snapshot().mode!=='playing')return;
      cancelAnimationFrame(this.raf);this.raf=0;this.inputSerial++;this.keys.clear();this.releaseSteering();this.lastTime=0;this.game.pause();this.snap=this.game.snapshot();this.confirmExit=false;
      this.selectedSlot=null;this.mix.stop();audio.score(false);audio.hush();this.ui.sheet.hidden=false;this.syncLocale();this.ui.cont.focus({preventScroll:true});this.opts.onPauseChange?.(true);
    }
    resume(){
      if(this.dead||!this.game||this.finished||this.game.snapshot().mode!=='paused')return;
      this.selectedSlot=null;this.confirmExit=false;this.keys.clear();this.releaseSteering();this.game.resume();
      this.snap=this.game.snapshot();this.lastTime=0;this.ui.sheet.hidden=true;
      audio.unlock();audio.score(this.prefs.sound);this.sound('resume',{gap:220,volume:.38});
      this.ui.field.focus({preventScroll:true});this.scheduleFrame();this.opts.onPauseChange?.(false);
    }
    pointerDown(e,origin=null){
      if(this.dead||!this.game||this.finished||this.pointer||e.isPrimary===false)return;
      if(!origin&&(e.button!==0||e.target.closest('button,.sf-pausecard')))return;
      if(this.game.snapshot().mode!=='playing')return;
      e.preventDefault();audio.unlock();
      this.ui.field.focus({preventScroll:true});const h=this.game.snapshot().hero,rect=this.ui.canvas.getBoundingClientRect();
      this.pointer={id:e.pointerId,cx:origin?.x??e.clientX,cy:origin?.y??e.clientY,lastX:e.clientX,lastY:e.clientY,hx:h.x,hy:h.y,gain:this.touchGain(),sx:W/rect.width,sy:H/rect.height};
      this.aim={x:h.x,y:h.y};
      try{this.ui.field.setPointerCapture(e.pointerId);}catch{}
    }
    touchGain(){return this.game?.snapshot()?.slots?.relic==='G27'?1.14:1;}
    pointerMove(e){
      const p=this.pointer;if(!p||p.id!==e.pointerId||this.finished)return;
      e.preventDefault();p.lastX=e.clientX;p.lastY=e.clientY;
      if(!this.hasSteered&&Math.hypot(e.clientX-p.cx,e.clientY-p.cy)>=3)this.hasSteered=true;
      this.aim={x:clamp(p.hx+(e.clientX-p.cx)*p.sx*p.gain,8,W-8),y:clamp(p.hy+(e.clientY-p.cy)*p.sy*p.gain,45,H-14)};
      this.game.moveTo(this.aim.x,this.aim.y);
    }
    keyDown(e){
      if(this.dead||!this.game||this.finished||e.metaKey||e.ctrlKey||e.altKey)return;
      const k=e.key.toLowerCase(),mode=this.game.snapshot().mode;
      if(k==='escape'||(k===' '&&!e.target.closest?.('button'))){
        e.preventDefault();if(!e.repeat){if(mode==='paused')this.resume();else this.pause();}return;
      }
      if(mode!=='playing')return;
      if(['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d'].includes(k)){e.preventDefault();this.hasSteered=true;this.keys.add(k);audio.unlock();}
    }
    keyboard(dt,s){
      if(!this.keys.size||this.pointer)return;
      const has=(a,b)=>this.keys.has(a)||this.keys.has(b),dx=Number(has('arrowright','d'))-Number(has('arrowleft','a')),dy=Number(has('arrowdown','s'))-Number(has('arrowup','w'));
      if(!dx&&!dy)return;
      const n=240*dt/Math.hypot(dx,dy);this.game.moveTo(clamp(s.hero.x+n*dx,8,W-8),clamp(s.hero.y+n*dy,45,H-14));
    }
    scheduleFrame(){
      if(this.raf||this.dead||this.finished||this.root.dataset.ready!=='true'||this.snap?.mode!=='playing')return;
      const ticket=requestAnimationFrame(ts=>{if(this.raf===ticket)this.frame(ts);});
      this.raf=ticket;
    }
    frame(ts){
      if(this.dead)return;this.raf=0;
      let s=this.game.snapshot();
      if(s.mode==='paused'){this.snap=s;this.lastTime=0;return;}
      if(s.mode==='playing'){
        const dt=this.lastTime?Math.max(0,Math.min(.075,(ts-this.lastTime)/1000)):0;
        this.lastTime=ts;this.keyboard(dt,s);
        if(dt)this.game.step(dt);
        s=this.game.snapshot();
        if(this.pointer){const gain=this.touchGain();if(gain!==this.pointer.gain){
          this.pointer.hx=s.hero.x;this.pointer.hy=s.hero.y;this.pointer.cx=this.pointer.lastX;this.pointer.cy=this.pointer.lastY;this.pointer.gain=gain;this.game.moveTo(s.hero.x,s.hero.y);
        }}
        this.updateVisuals(s);
      }else this.lastTime=0;
      this.snap=s;this.paint(s);this.hud(s);this.debug.frames++;
      if(s.mode==='clear'||s.mode==='failed'){this.result(s);return;}
      this.scheduleFrame();
    }
    result(s){
      if(this.finished)return;
      this.finished=true;this.pointer=null;this.keys.clear();this.mix.stop();audio.score(false);this.ui.sheet.hidden=true;
      const result={...s,stageId:this.stageId,stageNumber:this.number,result:s.mode,cleared:s.mode==='clear',marks:{...s.marks},score:s.score,hp:s.hp};
      this.finale=global.SkiesStaging.finale(this.root,s,this.locale,this.prefs.reducedMotion,
        frame=>this.paint(frame),()=>{
          this.finale=null;
          if(!this.dead)this.opts.onResult?.(result);
        });
    }
    getSnapshot(){return this.game?.snapshot()||null;}
    destroy(){
      if(this.dead)return;this.dead=true;this.mix.stop();cancelAnimationFrame(this.raf);this.finale?.cancel();this.abort.abort();this.ro?.disconnect();
      this.keys.clear();this.pointer=null;if(this.game?.snapshot()?.mode==='playing')this.game.pause();audio.stopScore(this.finished);this.root.remove();this.host.classList.remove('sf-host');
      if(api.active===this)api.active=null;
    }
    unmount(){this.destroy();}
    haptic(kind){if(!this.prefs.haptics)return;try{global.SkiesNative?.feedback?.(kind);}catch{}}
    sound(id,settings={}){
      if(!this.prefs.sound||this.dead)return;
      const signature={gear:'gearClasp',ward:'wardLift',routeCharge:'featherLift',wardBreak:'wardBreak'}[id];
      if(signature&&this.mix.feedback(signature,this.game?.hero?.x??195,this.game?.t||0)){
        this.debug.cues[id]=(this.debug.cues[id]||0)+1;return;
      }
      const map=assets().audio||{},key=cueNames[id]||id,url=map[key]||map[id];
      if(!url)return;
      if(settings.protected||id==='release'||id==='ready')this.mix.protect(this.game?.t||0,id==='release' ? .65 : .34);
      this.debug.cues[id]=(this.debug.cues[id]||0)+1;
      audio.cue(url,settings.key||id,{allowed:this.prefs.sound,...settings});
    }
    notify(term,t=0,tone='',sub='',secs=1.7){
      this.targetText={term,tone,sub,until:t+secs};this.display.notice='';
    }
    queueCall(beat){
      if(this.heard.has(beat))return;
      const line=global.SkiesFlightStory.line(this.stageId,beat);
      if(line){this.heard.add(beat);this.calls.push({beat,line});}
    }
    renderCall(t){
      if(this.activeCall&&t>=this.activeCall.until)this.activeCall=null;
      if(!this.activeCall&&this.calls.length)this.activeCall={...this.calls.shift(),until:t+3.4};
      const call=this.activeCall,u=this.ui;
      u.call.hidden=!call;
      if(!call||this.display.call===call.beat)return;
      const {speaker}=call.line;
      u.callImage.src=assets().cast[global.SkiesFlightStory.portraits[speaker]];
      set(u.callName,global.SkiesLocales.cast[speaker][this.locale==='en'?0:1]);
      set(u.callText,local(call.line,this.locale));
      this.display.call=call.beat;
    }
    event(e){
      if(!e||this.dead)return;
      const t=e.t??0;
      this.impact.phaseChange(e);
      switch(e.type){
        case 'start':this.heard.clear();this.calls.length=0;this.activeCall=null;this.display.call=null;break;
        case 'pickup':{
          const gear=e.kind==='gear',meta=this.items.get(e.gearId);
          const banked=gear&&this.opts.onGearPickup?.(e.gearId);if(gear)this.haptic('equip');
          this.riderBeat={t,kind:'catch'};
          this.sound(gear?'gear':'power',{gap:120});
          const firstNock=gear&&this.stageId==='S01'&&e.gearId==='G07'&&this.snap?.slots?.weapon==='G01';
          if(firstNock){
            const en=local(meta,'en'),zh=local(meta,'zh-Hant');
            this.notify(null,t,'gear',{translation:{en:en+' · Pierces 3 enemies',zhHant:zh+'・可貫穿三名敵人'}},2.4);
          }else if(banked&&meta){
            this.notify(null,t,'gear',{translation:{en:'Kept · '+local(meta,'en'),zhHant:'已入庫・'+local(meta,'zh-Hant')}},1.9);
          }else this.notify(gear?'equipment':'power',t,'gear',gear?{translation:meta}:String(e.rank||''),1.7);
          if(gear&&this.ui){const i=slots.indexOf(e.slot),el=this.ui.eq[i];if(el&&!this.prefs.reducedMotion){el.classList.remove('pulse');void el.offsetWidth;el.classList.add('pulse');}}
          break;
        }
        case 'seal':{
          if(e.bossId)this.queueCall('seal');
          this.haptic('seal');if(e.owner)audio.hush(e.owner);
          this.sound('seal',{gap:55,volume:.74});
          const source=(this.snap?.actors||[]).find(a=>a.id===e.actorId)?.slots?.find(s=>s.id===e.slotId);
          if(source)this.fx.push({type:'seal',x:source.x,y:source.y,t,d:.48});
          this.notify('seal',t,'',e.removed>0?'×'+e.removed:'',1.15);break;
        }
        case 'pointBlank':
          this.fx.push({type:'pointBlank',x:e.x,y:e.y,bonus:e.bonus,t,d:.65});
          break;
        case 'graze':
          if(t-this.lastNear>.14){
            this.lastNear=t;this.fx.push({type:'near',x:e.x,y:e.y,angle:e.angle,t,d:.24});
          }
          if(e.charged){
            const armed=e.charge===3;
            this.sound(armed?'ready':'routeCharge',{gap:280,volume:.46});
            this.notify(null,t,'gear',{translation:armed?
              {en:'Graze · Phoenix ready',zhHant:'擦彈・鳳鳴就緒'}:
              {en:'Graze · Phoenix +1',zhHant:'擦彈・鳳鳴 +1'}},1.2);
            this.lastCharge=e.charge;
          }
          break;
        case 'bellCharge':
        case 'formation':{
          if(e.charge===3&&this.lastCharge!==3){this.sound('ready',{gap:250});this.notify('armed',t,'gear','',1.75);}
          else if(e.type==='bellCharge')this.notify('charge',t,'gear',e.charge+' / 3',1.2);
          else this.notify('formation',t,'',e.multiplier>1?'×'+e.multiplier:String(e.formations||''),1.1);
          this.lastCharge=e.charge;break;
        }
        case 'release':this.riderBeat={t,kind:'release'};this.lastCharge=0;this.sound('release',{volume:.73});this.notify('release',t,'gear','',1.25);break;
        case 'hit':this.riderBeat={t,kind:'hit'};this.haptic('hit');this.sound('hit',{protected:true,volume:.82,gap:200});this.notify('hit',t,'hit','',.9);break;
        case 'boss':this.queueCall('arrival');global.SkiesBattleScore.guardian();this.sound('boss',{protected:true,volume:.7});this.notify('approach',t,'boss',{translation:e},2.4);break;
        case 'setPieceClear':this.notify(null,t,'gear',{translation:{en:'Formation broken · Faster approach',zhHant:'陣勢已破・加速前行'}},1.8);break;
        case 'routeShortcut':this.notify(null,t,'gear',{translation:{en:'Route secured · Guardian ahead',zhHant:'航道已清・守關者將至'}},2.1);break;
        case 'objectiveOpen':if(e.verb&&this.stageId!=='S01'){const cue=this.stage.objectiveSpec?.cue;this.notify(null,t,'',cue?{translation:cue}:'',1.8);}break;
        case 'routeActionEnd':{
          if(!e.success)break;
          const ward=e.reward==='ward';
          const translation=e.overflow?{en:'Full charge · +90 bonus',zhHant:'鳳鳴已滿・加分 90'}:
            ward?{en:'Ward · Guards against one hit',zhHant:'護符・可抵擋一次攻擊'}:
            {en:'Phoenix charge +1',zhHant:'鳳鳴蓄力 +1'};
          this.sound(ward?'ward':'routeCharge',{gap:300,volume:.43});
          this.notify(null,t,ward?'route-ward':'route-charge',{translation},1.8);
          break;
        }
        case 'routeWardBreak':
          this.sound('wardBreak',{gap:200,volume:.4});
          this.notify(null,t,'route-ward',{translation:{en:'The ward took the hit',zhHant:'護符擋下了一擊'}},1.15);
          break;
        case 'guardianTask':this.sound('objective',{volume:.44,gap:350});break;
        case 'guardianTaskComplete':
          if(e.passengers===7)this.notify(null,t,'gear',{translation:{en:'All seven passengers are ashore',zhHant:'七位乘客已全數上岸'}},2.4);
          break;
        case 'objective':this.sound('objective',{volume:.42,gap:350});this.goalConfirmedUntil=t+1.6;break;
        case 'phase':
          if(e.phase==='liberated')this.oniReleased=t;
          if(['resolved','yielded','relinquished','spared'].includes(e.phase) && this.game.boss){
            const a=this.game.boss,art=this.guardianPlate(a,t,a.kind==='B02');
            this.guardianDefeat={art,plate:art.cloneNode(false),x:a.x,y:a.y,t,frame:-1};
          }
          break;
        case 'clear':this.sound('clear',{protected:true,volume:.74,gap:800});this.notify('clear',t,'gear','',3);break;
        case 'fail':this.sound('fail',{protected:true,volume:.74,gap:800});this.notify('failed',t,'hit','',3);break;
      }
    }
    updateVisuals(s){
      this.mix.tick(s,this.game.volley,this.prefs.sound);
      if(!this.prefs.reducedMotion){
        const last=this.wakePath[this.wakePath.length-1];
        if(!last||s.t-last.t>=1/30-1e-6){
          this.wakePath.push({x:s.hero.x,y:s.hero.y,t:s.t});
          if(this.wakePath.length>11)this.wakePath.shift();
        }
      }else if(this.wakePath.length)this.wakePath.length=0;
      this.impact.advance(s);
      const t=s.t;
      this.fx=this.fx.filter(v=>t-v.t<v.d);
      for(const a of s.actors||[]){
        if(a.visible===false)continue;
        if(a.carrier&&!this.seenActors.has(a.id)){this.seenActors.add(a.id);this.sound('carrier',{volume:.38,gap:900});}
        for(const sl of a.slots||[]){
          if(!sl.active||!sl.warning)continue;
          const tellId=sl.tellId??sl.count;if(this.warnings.get(sl.owner)?.tellId===tellId)continue;
          const rec={tellId,rays:this.warningRays(a,sl),t};
          this.warnings.set(sl.owner,rec);
          if(global.SkiesFlightSound.isRhythmSlot(sl))continue; // Three skin strikes and the fourth rest are voiced by the live beat count.
          const cue=sl.pattern==='bellows'||sl.pattern==='links'?'bellows':sl.pattern==='stamp'||sl.pattern==='hook'?'stamp':'warning';
          this.sound(cue,{owner:sl.owner,key:a.boss?sl.owner:'minor-tell',protected:!!a.boss,gap:a.boss?280:880,volume:a.boss?.62:.25});
        }
      }

    }
    warningRays(actor,slot){
      const rays=[];
      if(actor.boss&&global.SkiesBosses?.volley){
        global.SkiesBosses.volley(slot.pattern==='knot'?'paw':slot.pattern,slot.count||0,slot.angle||0,(a,speed,delay,dx=0,dy=0,kind)=>{
          if(!rays.some(p=>Math.abs(p.a-a)<.024&&Math.abs(p.dx-dx)<6))rays.push({a,dx,dy,kind,delay});
        },slot.volleyRegion);
      }else rays.push(...global.SkiesSpiritPatterns.warningRays(actor,slot));
      return rays.length<=9?rays:rays.filter((_,i)=>i===0||i===rays.length-1||i%Math.ceil(rays.length/7)===0);
    }
    paint(s){
      if(!s?.hero||!this.ui.canvas.width||!this.c)return;
      const c=this.c,canvas=this.ui.canvas;
      c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
      this.background(s);
      // Keep the illustrated margins intact and take 18% of the brightness out
      // of the playable terrain before drawing any markers, actors or projectiles.
      c.fillStyle='rgba(0,0,0,.18)';c.fillRect(0,0,W,H);
      if(s.gateRails?.length){
        c.save();c.lineCap='round';c.beginPath();
        for(const bar of s.gateRails){c.moveTo(bar.x1,bar.y1);c.lineTo(bar.x2,bar.y2);}
        c.strokeStyle='#8b3029';c.lineWidth=6;c.stroke();c.strokeStyle='#ffc686';c.lineWidth=2;c.stroke();c.restore();
      }
      if(s.setPieceCue?.type==="ambush"){
        c.save();c.lineJoin='round';c.beginPath();
        for(const x of [24,W-24])for(const y of [628,639]){
          c.moveTo(x-7,y+4);c.lineTo(x,y-3);c.lineTo(x+7,y+4);
        }
        c.strokeStyle='#57262a';c.lineWidth=5;c.stroke();c.strokeStyle='#ffd298';c.lineWidth=2;c.stroke();c.restore();
      }
      this.routeMarkers(s.routeAction);
      this.markers(s);
      for(const a of s.actors||[])if(a.visible!==false&&!a.dead)this.actor(a,s);
      if(this.guardianDefeat){
        const e=this.guardianDefeat,age=Math.max(s.t-e.t,s.finaleElapsed||0);
        if(age<.64)global.SkiesGuardianMotion.dissolve(c,e,this.prefs.reducedMotion?0:age);
        else this.guardianDefeat=null;
      }
      this.impact.actorLevel(c,s,this.prefs);
      this.telegraphs(s);
      global.SkiesSpiritPatterns.draw(c,s,this.locale,paintLabel);
      for(const marker of s.markers||[])if(marker.active&&marker.kind==='guardianTask')this.guardianMarker(marker);
      this.drops(s);
      for(const petal of s.petals||[]){const f=clamp(petal.life/(petal.maxLife||.5),0,1);
        sprite(c,assets().sprites?.[petal.id?.length%2?'fx_petal_long':'fx_petal_round'],petal.x,petal.y,7+3*f,null,this.prefs.reducedMotion?0:s.t*2,.2+.8*f);}
      for(const q of s.friendly||[])if(!q.dead)this.friendly(q,s);
      this.bursts(s);
      this.impact.telecast(c,s,this.prefs);
      this.rider(s);
      this.foregroundFX(s);
      if(s.boss?.guidance)this.guidanceMarker(s.boss.guidance);
      // Dangerous shot cores stay visible even through a Phoenix release or a seal break.
      for(const q of s.shots||[])if(!q.dead)this.hostile(q);
    }
    paintWorld(ctx,s,viewport,camera){
      if(!this.flyover)this.flyover=global.SkiesFlyover.create(this.region,this.stage,imageOf);
      this.flyover.paint(ctx,s,this.prefs,viewport,camera);
    }
    background(s){
      if(this.scenicBackdrop?.(s))return;
      this.paintWorld(this.c,s);
    }
    actor(a,s){
      const c=this.c,as=assets(),isBoss=!!a.boss||String(a.kind).startsWith('B'),costume=isBoss?a.kind:this.stageCast.appearance(a.kind),url=(isBoss?as.bosses:as.enemies)?.[costume],width=a.width||(isBoss?248:46);
      const liberated=a.kind==='B02'&&a.phase==='liberated';
      this.impact.approach(c,a,s.t,this.prefs);
      if(!liberated)drawStamp(c,flightShadow(),a.x+width*.08,a.y+width*(isBoss?.25:.32),0,width/94);
      if(liberated){
        const phaseArt=as.bossParts?.B02||{};
        const since=clamp(s.t-(a.freedAt??this.oniReleased??s.t-2),0,2.1),fade=1-since/2.1;
        const travel=this.prefs.reducedMotion?0:1-fade;
        if(fade>0)sprite(c,phaseArt.liberated,a.x-travel*154,a.y-travel*45,width*.77,null,0,fade);
        const target=a.core||a;
        const knotArt=imageOf(phaseArt.grudgeKnot);
        if(knotArt)global.SkiesGuardianMotion.knot(c,knotArt,target.x,target.y,s.t,a.slots.find(sl=>sl.id==='grudgeKnot'),this.prefs.reducedMotion);

      }else{
        if(isBoss){
          if(!this.registeredBoss(a,s) && !global.SkiesGuardianMotion.body(c,a,s.t,this.prefs.reducedMotion,imageOf)){
            this.paintChapterGuardian(url,a.x,a.y,width,a.height,0);
          }
        }else{
          const atlas=imageOf(global.SkiesSpiritMotion.source(costume));
          const recoil=this.impact.recoil(a,s.t,this.prefs);
          if(!global.SkiesSpiritMotion.draw(c,atlas,a,s.t,this.prefs.reducedMotion,recoil,costume,Number(this.region)>=7)){
            sprite(c,url,a.x,a.y,width);
          }
        }
      }
      if(isBoss&&!this.prefs.reducedFlash){
        const hit=this.impact.previous.get(a.id)?.whiteAt,age=s.t-hit;
        if(age>=0&&age<.085){
          if(this.guardianWhite?.hit!==hit){
            const art=this.guardianPlate(a,s.t,liberated),brush=art.getContext('2d');
            brush.globalCompositeOperation='source-in';brush.fillStyle='#fff';brush.fillRect(0,0,art.width,art.height);
            this.guardianWhite={hit,art};
          }
          const plate=this.guardianWhite.art;
          c.save();c.globalAlpha=.85*(1-age/.085);c.drawImage(plate,a.x-plate.width/2,a.y-plate.height/2);c.restore();
        }
      }
      if(a.standard){
        const y=a.y-a.height*.56;
        c.save();c.fillStyle='#352326';c.fillRect(a.x-22,y,44,5);
        c.fillStyle='#ffd27c';c.fillRect(a.x-21,y+1,42*clamp(a.hp/a.maxHp,0,1),3);
        c.beginPath();c.moveTo(a.x-25,y+6);c.lineTo(a.x-25,y-7);c.lineTo(a.x-15,y-4);c.lineTo(a.x-25,y);c.fill();c.restore();
      }
      if(a.carrier)drawStamp(c,carrierArt(),a.x+1,a.y+width*.3,0,.77);
      const unbinding=a.phase==='unbinding';
      if(isBoss&&a.core&&(unbinding||a.phase==='openSeam'||a.phase==='exposed'||liberated)){
        // The open edge is a tear in the binding, anchored on the exposed body.
        const x=a.core.x,y=a.core.y,sz=Math.max(9,Math.min(18,a.core.r||14));
        c.save();c.translate(x,y);c.lineCap='round';c.beginPath();
        c.moveTo(-sz*.76,sz*.46);c.quadraticCurveTo(-sz*.25,sz*.31,-.5,.8);
        c.moveTo(2,-1);c.quadraticCurveTo(sz*.45,-sz*.08,sz*.76,-sz*.48);
        inkPath(c,unbinding?'#edba79':'#e8f6d5',2.1);c.restore();
      }
      if(a.desperation&&a.core){
        const r=17;
        c.save();c.translate(a.core.x,a.core.y);c.beginPath();
        for(let i=0;i<4;i++){const t=i*Math.PI/2;c.moveTo(r*Math.cos(t+.22),r*Math.sin(t+.22));c.arc(0,0,r,t+.22,t+1.22);}
        inkPath(c,'#ff996d',2);c.restore();
      }
      for(const sl of a.slots||[]){
        if(!sl.breakable||liberated)continue;
        const shielded=sl.active&&(sl.wardLocked||sl.listening&&!sl.beatOpen);
        const primary=isBoss&&sl.active&&!shielded&&sl.id===a.meta?.tool;
        const radius=primary?15:isBoss?12:8;
        // The primary ward is broader and is tied to the painted tool itself.
        if(shielded){
          // The active tool can still attack. A physical shutter replaces the target crosshair.
          c.save();c.translate(sl.x,sl.y);c.fillStyle='#1b3742df';c.fillRect(-8,-1,16,11);
          c.beginPath();c.moveTo(-6,0);c.lineTo(-6,-4);c.arc(0,-4,6,Math.PI,0);
          c.lineTo(6,1);inkPath(c,'#d0dace',1.6);
          c.beginPath();c.moveTo(-8,0);c.lineTo(8,0);c.lineTo(8,9);c.lineTo(-8,9);c.closePath();inkPath(c,'#d0dace',1.55);
          c.restore();
        }else drawStamp(c,sealArt(!sl.active),sl.x,sl.y,0,primary?1.43:radius/14);
        if(!sl.active)continue;
        if(sl.armored&&!shielded){
          // The open gold chevrons point to the side from which the seal takes flank damage.
          c.save();c.translate(sl.x,sl.y);c.scale(sl.flank,1);
          c.beginPath();c.arc(0,0,radius+3,Math.PI*.39,Math.PI*1.61);inkPath(c,'#94b9d0',3.1);
          c.beginPath();c.moveTo(radius+9,-5);c.lineTo(radius+4,0);c.lineTo(radius+9,5);
          inkPath(c,'#ffe395',2);c.restore();
        }
        if(isBoss){c.fillStyle='#172d2de6';c.fillRect(sl.x-13,sl.y+radius+1,26,2.6);c.fillStyle='#f0c483';c.fillRect(sl.x-13,sl.y+radius+1,26*clamp(sl.hp/sl.maxHp,0,1),2.6);}
      }
    }
    paintChapterGuardian(url,x,y,width,height,angle){
      const source=imageOf(url);if(!source)return;
      if(this.chapterGuardianArt?.url!==url){
        const pad=16,sw=source.naturalWidth,sh=source.naturalHeight;
        const plate=document.createElement('canvas');plate.width=sw+pad*2;plate.height=sh+pad*2;
        const layer=plate.getContext('2d');
        // Cache a short colored rim and a cool silhouette shadow once. Both follow the
        // actual alpha, keeping reeds, ropes and flags outside the character untouched.
        layer.shadowColor='rgba(12,29,37,.92)';layer.shadowBlur=11;layer.shadowOffsetY=3;
        layer.drawImage(source,pad,pad);
        layer.shadowColor='rgba(255,227,168,.84)';layer.shadowBlur=4;layer.shadowOffsetY=0;
        layer.drawImage(source,pad,pad);
        this.chapterGuardianArt={url,plate,pad,sw,sh};
      }
      const {plate,pad,sw,sh}=this.chapterGuardianArt,dx=width*pad/sw,dy=height*pad/sh,c=this.c;
      c.save();c.translate(x,y);if(angle)c.rotate(angle);
      c.drawImage(plate,-width/2-dx,-height/2-dy,width+dx*2,height+dy*2);c.restore();
    }
    guardianPlate(actor,t,knotOnly){
      const art=document.createElement('canvas');
      art.width=art.height=Math.ceil(Math.max(actor.width,actor.height)*1.38);
      const c=art.getContext('2d');c.translate(art.width/2-actor.x,art.height/2-actor.y);
      if(knotOnly){
        const knot=imageOf(assets().bossParts?.B02?.grudgeKnot),target=actor.core||actor;
        if(knot)global.SkiesGuardianMotion.knot(c,knot,target.x,target.y,t,actor.slots.find(v=>v.id==='grudgeKnot'),this.prefs.reducedMotion);
      }else if(!this.registeredBoss(actor,{t},c) && !global.SkiesGuardianMotion.body(c,actor,t,this.prefs.reducedMotion,imageOf)){
        sprite(c,assets().bosses?.[actor.kind],actor.x,actor.y,actor.width,actor.height);
      }
      c.setTransform(1,0,0,1,0,0);return art;
    }
    registeredBoss(actor,s,c=this.c){
      const rig=data().rigs?.[actor.kind],files=assets().bossParts?.[actor.kind];
      if(!rig?.parts||!files)return false;
      const names=rig.drawOrder||['breakable_paint','other_source_paint','body'];
      if(!names.every(name=>rig.parts[name]&&imageOf(files[name])))return false;
      const scale=actor.width/rig.sourceSizePx[0],x0=actor.x-actor.width/2,y0=actor.y-scale*rig.sourceSizePx[1]/2;
      for(const name of names){
        const p=rig.parts[name],x=x0+p.topLeftPx[0]*scale,y=y0+p.topLeftPx[1]*scale;
        const w=p.sizePx[0]*scale,h=p.sizePx[1]*scale;
        if(name==='body'){
          if(!global.SkiesGuardianMotion.body(c,actor,s.t,this.prefs.reducedMotion,imageOf))sprite(c,files[name],x,y,w,h,0,1,0,0);
          continue;
        }
        const primary=name==='breakable_paint',slot=actor.slots[primary?0:1];
        if(!slot?.active)continue;
        // The painted source, crosshair and projectile origin share this pivot.
        const angle=global.SkiesGuardianMotion.toolAngle(actor,primary?0:1,s.t,this.prefs.reducedMotion);
        sprite(c,files[name],slot.x,slot.y,w,h,angle,1,(slot.x-x)/w,(slot.y-y)/h);
      }
      return true;
    }
    telegraphs(s){
      const c=this.c;
      for(const a of s.actors||[]){if(a.visible===false||a.dead)continue;
        for(const sl of a.slots||[]){
          if(!sl.active||sl.warning<=0)continue;
          const progress=clamp(sl.warning,0,1),saved=this.warnings.get(sl.owner);
          const rays=saved?.tellId===(sl.tellId??sl.count)?saved.rays:this.warningRays(a,sl);
          if(sl.pattern==='restBeat'&&sl.count%4===3){
            // The hand lowers on the missing fourth beat. Its slack ties replace a firing tell.
            c.save();c.translate(sl.x,sl.y);c.beginPath();
            c.moveTo(-7,-3);c.quadraticCurveTo(0,8,7,-3);inkPath(c,'#a7e2c3',2.3);
            c.beginPath();c.moveTo(-2,2);c.lineTo(-3,7);c.moveTo(2,2);c.lineTo(4,6);inkPath(c,'#ead6a4',1.2);
            c.restore();continue;
          }
          if(sl.pattern==='bellRing'){
            // Show the missing wedge in the same heading as the actual ring.
            const gap=(sl.count%2?23:-23)*Math.PI/180,edge=Math.PI*4/(sl.volleyRegion<4?12:20);
            c.save();c.translate(sl.x,sl.y);c.rotate(-gap);
            c.beginPath();c.arc(0,0,18,Math.PI/2+edge,Math.PI*2.5-edge);
            inkPath(c,'#ffdb9c',1.7);
            c.beginPath();c.moveTo(-Math.sin(edge)*17,Math.cos(edge)*17);c.lineTo(-Math.sin(edge)*27,Math.cos(edge)*27);
            c.moveTo(Math.sin(edge)*17,Math.cos(edge)*17);c.lineTo(Math.sin(edge)*27,Math.cos(edge)*27);
            inkPath(c,'#a5f1d1',1.6);c.restore();
          }
          if(sl.pattern==='swordQi'&&Number.isFinite(sl.beamX)){
            // The same frozen world-space origin and angle drive the live blade.
            c.save();c.translate(sl.beamX,sl.beamY);c.rotate(-sl.angle);
            c.setLineDash([9,5]);c.beginPath();c.moveTo(0,0);c.lineTo(0,860);
            c.strokeStyle='#431e35';c.lineWidth=3.3;c.stroke();
            c.strokeStyle='#ffdf9a';c.lineWidth=1.45;c.stroke();c.restore();
          }
          if(!rays.length)continue;
          const cinder=sl.pattern==='stamp'||sl.pattern==='hook'?'#ffb396':'#ffe09d';
          const still=this.prefs.reducedMotion,charge=still?.85:.52+.48*progress;
          c.save();c.lineJoin='round';c.lineCap='round';
          for(const ray of rays){
            const x=sl.x+ray.dx,y=sl.y+ray.dy;
            c.save();c.translate(x,y);c.rotate(-ray.a);
            const length=(a.boss?26:18)*charge;
            c.beginPath();c.moveTo(-2,-2);c.quadraticCurveTo(-4,3,-2.6,8);
            c.quadraticCurveTo(.3,12,0,length);c.quadraticCurveTo(5.4,7,2,-1);c.closePath();
            c.fillStyle='#602f36';c.strokeStyle='#312731';c.lineWidth=1.7;c.stroke();c.fill();
            c.beginPath();c.moveTo(-.7,0);c.quadraticCurveTo(-1.8,5,.4,length-2);
            c.quadraticCurveTo(2.9,5,1.2,.5);c.closePath();c.fillStyle=cinder;c.fill();
            c.restore();
          }
          c.restore();
        }
      }
    }
    routeMarkers(route){
      if(!route?.points?.length)return;
      const c=this.c,points=route.points;
      const tell=route.phase==='tell',cut=route.verb==='cut';
      const hue=cut?'#ffe5a4':'#aef0d4';
      c.save();c.lineJoin='round';c.lineCap='round';
      for(const p of points){
        const {x,y,role}=p,r=p.r||22,isFork=role==='ward'||role==='charge';
        const following=role==='next'||role==='finish';
        const color=role==='charge'?'#ffe1a3':hue;
        const closed=route.verb==='cross'&&!route.open&&!tell;
        c.save();c.translate(x,y);
        if(following){
          // The next mooring and the active catch point have different silhouettes.
          c.beginPath();c.moveTo(0,-9);c.lineTo(8,0);c.lineTo(0,9);c.lineTo(-8,0);c.closePath();
          inkPath(c,'#c0d7cf',1.5);c.restore();continue;
        }
        // A translucent backing belongs to the little object, never to the whole lane.
        if(!isFork){
          const plateY=cut?0:-r*.72,plate=Math.min(17,r*.58);
          c.beginPath();c.ellipse(0,plateY+4,plate+4,plate*.62,0,0,TAU);
          c.fillStyle='#102c3699';c.fill();
        }
        if(cut){
          const alignment=clamp(route.aimProgress||0,0,1);
          if(!tell){
            // A narrow opening below the seal gives its required line of fire a direction.
            c.beginPath();c.moveTo(-8,r+13);c.lineTo(-3,r+7);c.moveTo(8,r+13);c.lineTo(3,r+7);
            inkPath(c,route.open?'#ffecb0':'#d9c6a5',1.8);
            if(alignment>0)progressCord(c,0,r+3,r,alignment);
          }
          drawStamp(c,sealArt(false),r*.62,-r*.53,0,.67);
        }else if(route.verb==='cross'||route.verb==='relay'){
          // Bottom and top stay open, as they do in the actual passage.
          for(const side of [-1,1]){
            c.beginPath();c.moveTo(side*(r-4),-r*.55);c.lineTo(side*r,-r*.55);c.lineTo(side*r,r*.57);
            c.lineTo(side*(r-4),r*.57);inkPath(c,color,2.3);
            c.beginPath();c.moveTo(side*(r+1),-1);c.lineTo(side*(r-4),-4);c.lineTo(side*(r-4),2);
            c.closePath();c.fillStyle='#f5deb1';c.fill();
          }
          if(closed){
            c.beginPath();c.moveTo(-r+2,4);c.lineTo(r-2,-4);c.moveTo(-r+2,-4);c.lineTo(r-2,4);
            inkPath(c,'#efc084',2.1);
          }
        }else{
          mooring(c,0,2,r,color);
          if(route.verb==='shelter'){
            c.beginPath();c.moveTo(-r*.81,-r*.50);c.quadraticCurveTo(-r*.24,-r*.83,0,-r*1.09);
            c.quadraticCurveTo(r*.29,-r*.82,r*.81,-r*.50);inkPath(c,'#f5d9a0',1.9);
          }
        }
        if(!tell&&route.progress>0&&!isFork){
          progressCord(c,0,r+2,r,route.progress);
        }
        if(isFork){
          sprite(c,crestURL(role),0,0,Math.min(39,r*1.35));
        }else{
          const size=Math.min(39,r*1.23),yArt=cut?0:-r*.72;
          const art=approachArt(this.stageId,route);
          if(!art&&route.art==='ferry')drawStamp(c,passengerFerry(),0,yArt,0,Math.min(.63,r/52));
          else sprite(c,art||this.quest?.art,0,yArt,size);
          if(tell||this.opts.assist)sprite(c,crestURL(route.verb),-r*.78,-r*.72,19);
        }
        c.restore();
        if(isFork)paintLabel(c,x,y+r+9,role==='ward'?(this.locale==='en'?'Ward':'護符'):(this.locale==='en'?'Charge':'蓄力'),10,color,80);
        else if(route.verb==='cross') {
          const text=tell?(this.locale==='en'?'Ready':'預備'):closed?(this.locale==='en'?'Wait':'稍候'):(this.locale==='en'?'Cross':'穿過');
          paintLabel(c,x,y+r+8,text,10,color,65);
        }else if(route.verb==='relay'||cut&&route.count>1){
          const total=route.count||1,step=Math.min(total,1+(route.step||0));
          paintLabel(c,x,y+r+8,step+' / '+total,10,color,68);
        }
      }
      c.restore();
    }
    markers(s){
      const c=this.c,a=assets(),fx=a.sprites||{};
      const verbs={
        guidedCatch:['Catch','接住'],breakSource:['Break the seal','擊破陣印'],escort:['Escort','護送'],holdRoute:['Hold','守住'],
        trackSource:['Follow','跟隨'],crossGap:['Cross the gap','穿過缺口'],crossWake:['Cross the wake','穿過尾流'],crossSequence:['In order','依序通過']
      };
      for(const m of s.markers||[]){if(!m.active||m.kind==='guardianTask')continue;
        const x=m.x,y=m.y,r=m.r||19,hostile=m.destructible,col=hostile?'#edbe7d':'#a8ddc1';
        if(m.kind==='post'||m.kind==='seam'){
          if(m.kind==='post'&&s.boss){
            const boss=(s.actors||[]).find(z=>z.boss);if(boss){c.save();c.lineWidth=1.8;c.strokeStyle='#e8c27c';c.beginPath();c.moveTo(boss.core.x,boss.core.y);c.quadraticCurveTo(x-12,(y+boss.core.y)/2+15,x,y);c.stroke();c.restore();}
          }
          c.save();c.fillStyle='#1b3b3577';c.beginPath();c.ellipse(x,y+5,r*.73,r*.24,-.18,0,TAU);c.fill();c.restore();
          if(m.kind==='post'){c.save();c.fillStyle='#d0ad72';c.fillRect(x-4,y-11,8,22);c.strokeStyle='#e6ce8d';c.lineWidth=1.8;c.beginPath();c.moveTo(x-5,y-7);c.lineTo(x+5,y-5);c.moveTo(x-5,y-4);c.lineTo(x+5,y-2);c.stroke();c.restore();}
          else sprite(c,fx.seal_open,x,y,32);
        }else{
          const object=this.quest?.art;
          if(!sprite(c,object,x,y,Math.min(43,2*r+2))){
            sprite(c,hostile?fx.seal_source:fx.pickup_fare,x,y,29);
          }
        }
        mooring(c,x,y+1,r,col);
        if(m.held>0)progressCord(c,x,y+r+3,r,m.held/.42);
        const short=m.kind==='post'?tr(this.locale,'mooring'):m.kind==='seam'?local(m.label,this.locale):this.objectiveAction(m.verb)||verbs[m.verb]?.[this.locale==='en'?0:1]||'';
        const suffix=s.objective?.need>1&&m.index!=null?' '+(m.index+1)+'/'+s.objective.need:'';
        paintLabel(c,x,y+r+13,short+suffix,10,col,137);
      }
    }
    guardianMarker(m){
      const c=this.c,r=m.r||22,x=m.x,y=m.y,progress=clamp(m.progress||0,0,1);
      const cut=m.destructible,edge=cut?'#ffe0a1':'#b6ffe1';
      c.save();c.lineCap='round';
      if(m.destination&&Number.isFinite(m.destination.x+m.destination.y)){
        const dx=m.destination.x-x,dy=m.destination.y-y,length=Math.hypot(dx,dy);
        if(length>r+18){
          const tx=m.destination.x,ty=m.destination.y;
          mooring(c,tx,ty,9,'#f7e3ba');
        }
      }
      mooring(c,x,y,r,edge);
      if(progress>0)progressCord(c,x,y+r+1,r,progress);
      const ferry=m.finale&&m.verb==='escort';
      if(ferry){
        drawStamp(c,passengerFerry(),x,y-8);
        const aboard=m.passengers||0,lampsY=y+r-8;
        c.fillStyle='#162d38';c.fillRect(x-18,lampsY,36,7);
        for(let i=0;i<7;i++){
          c.fillStyle=i<aboard?'#ffe2a2':'#73888c';c.fillRect(x-16+i*4.7,lampsY+2,3,3);
        }
      }else drawStamp(c,taskToken(m.verb),x,y,0,Math.min(.9,r/23));
      c.restore();
      const name=local(m.label,this.locale);
      if(m.pairIndex!=null){
        paintLabel(c,x,y-r-7,String(m.pairIndex+1),10,edge,16);
      }
      if(m.listening){
        const action=m.beatOpen?(this.locale==='en'?'Hold':'守住'):(this.locale==='en'?'Wait':'稍候');
        paintLabel(c,x,y+r+13,action,11,edge,87);
      }else if(name)paintLabel(c,x,y+r+13,name,10,edge,125);
    }
    objectiveAction(verb){
      if(verb && this.quest && verb===this.stage.objectiveSpec?.verb)return local(this.quest.action,this.locale);
      const en=this.locale==='en';
      if(verb==='breakSource')return en?'Fire from below':'從下方瞄準';
      if(['escort','trackSource','holdRoute'].includes(verb))return en?'Stay between the pennants':'留在兩面小旗之間';
      if(verb==='guidedCatch')return this.stageId==='S01'?(en?'Catch the ferry ticket':'接住渡船的竹籤'):(en?'Catch the signed sheet':'截住落款文書');
      if(['crossGap','crossWake','crossSequence'].includes(verb))return en?'Fly through':'飛入標記';
      return '';
    }
    drops(s){
      const c=this.c,a=assets();
      let choices;
      for(const d of s.drops||[]){if(d.dead)continue;
        if(d.kind==='power'){
          const bob=this.prefs.reducedMotion?0:Math.sin(s.t*2.4)*.06;
          sprite(c,a.sprites?.power_seal,d.x,d.y,24,null,bob);
          continue;
        }
        const item=this.items.get(d.gearId),i=Math.max(0,slots.indexOf(item?.slot)),color=colors[i];
        const sway=this.prefs.reducedMotion?0:Math.sin(s.t*2.8+d.x*.024)*.065;
        drawStamp(c,gearSetting(i),d.x,d.y,sway);
        sprite(c,a.gear?.[d.gearId],d.x,d.y,28);
        paintLabel(c,d.x,d.y+28,local(item,this.locale)||d.gearId,10,color,105);
        if(d.choiceGroup){
          choices??=new Map();
          const firstChoice=choices.get(d.choiceGroup);
          if(firstChoice){
            const mid=(firstChoice.x+d.x)/2,top=Math.min(firstChoice.y,d.y)-23;
            paintLabel(c,mid,top,this.locale==='en'?'Choose one':'擇一裝備',10,'#f9e5bd',76);
          }else choices.set(d.choiceGroup,d);
        }
      }
    }
    friendly(q,s){this.impact.shot(this.c,q,s,this.prefs);}
    hostile(q){
      const c=this.c;
      if(q.kind==='swordQi'){
        c.save();c.translate(q.x,q.y);c.rotate(q.rotation);
        c.beginPath();c.moveTo(0,0);c.lineTo(0,860);
        c.strokeStyle=this.coolHostiles?'#183445':'#612740';c.lineWidth=10;c.stroke();
        c.strokeStyle=this.coolHostiles?'#50dfef':'#ff9a77';c.lineWidth=7;c.stroke();
        c.strokeStyle=this.coolHostiles?'#f3ffff':'#fff2cc';c.lineWidth=2.4;c.stroke();c.restore();
      }else if(q.kind==='ghostWisp'){
        c.save();c.translate(q.x,q.y);c.rotate(q.rotation);
        c.beginPath();c.moveTo(0,-12);c.quadraticCurveTo(9,0,3,4);
        c.quadraticCurveTo(-7,7,-4,-3);c.quadraticCurveTo(0,-3,0,-12);
        c.fillStyle=this.coolHostiles?'#31c7e0':'#77517d';c.strokeStyle='#211c38';c.lineWidth=2;c.stroke();c.fill();
        c.beginPath();c.arc(0,0,3.3,0,Math.PI*2);c.fillStyle=this.coolHostiles?'#f1ffff':'#ffe1d5';c.fill();c.restore();
      }else this.impact.hostile(c,q,this.prefs,this.coolHostiles);
    }
    bursts(s){
      for(const burst of s.bursts||[])this.impact.burst(this.c,burst,this.prefs);
    }
    rider(s){
      const c=this.c,a=assets(),h=s.hero,isStill=this.prefs.reducedMotion,side=h.lean<-.23?'left':h.lean>.23?'right':'neutral';
      const anchor=a.heroAnchors[side];
      const width=66,lean=h.lean||0;
      const art=a.hero?.[side],image=imageOf(art);
      const poseHeight=image?width*image.naturalHeight/image.naturalWidth:width;
      const bank=isStill?0:clamp(lean,-1,1)*.082;
      drawStamp(c,flightShadow(),h.x+5,h.y+27,0,.7);
      if(!isStill){
        // The wake leaves the trailing sword, behind the painted rider.
        const tip=a.heroWakeAnchors[side];
        const dx=(tip[0]-anchor[0])*width,dy=(tip[1]-anchor[1])*poseHeight;
        const tailX=h.x+dx*Math.cos(bank)-dy*Math.sin(bank),tailY=h.y+dy*Math.cos(bank)+dx*Math.sin(bank);
        c.save();c.translate(tailX,tailY);
        // Retain the recent turn in the departing ribbon, below the painted tassel.
        const path=this.wakePath,older=path[0]||h,mid=path[Math.floor(path.length/2)]||h;
        const turn=clamp((older.x-h.x)*.42,-30,30);
        const height=65+clamp((older.y-h.y)*.20,-11,14);
        const hip=clamp((mid.x-h.x)*.34,-18,18);
        const silk=Math.sin(s.t*5.5)*2.1;
        c.fillStyle='rgba(50,191,171,.25)';c.beginPath();c.moveTo(-3,0);
        c.bezierCurveTo(-8,height*.27,turn-11+silk,height*.66,turn-3,height);
        c.bezierCurveTo(turn+8+silk,height*.61,hip+10,height*.24,3,0);c.closePath();c.fill();
        c.fillStyle='rgba(173,255,219,.71)';c.beginPath();c.moveTo(-1.8,0);
        c.quadraticCurveTo(hip+4,height*.36,turn+silk,height*.79);
        c.quadraticCurveTo(hip-2,height*.42,1.7,0);c.closePath();c.fill();
        c.strokeStyle='rgba(255,220,157,.75)';c.lineWidth=.92;c.beginPath();
        c.moveTo(-4,3);c.bezierCurveTo(-9+hip*.25,17,turn-8,34,turn-5+silk,44);c.stroke();c.restore();
      }
      if(s.slots?.companion){const id=s.slots.companion,theta=isStill?0:s.t*2.4,x=h.x+Math.cos(theta)*24,y=h.y-5+Math.sin(theta)*11;
        sprite(c,id==='G17'?a.sprites?.swallow_charm:a.gear?.[id],x,y,22,null,isStill?0:Math.sin(theta)*.12);}
      // Scale about the painted sash. The collision point and sword steering stay in world coordinates.
      let stretch=0;
      const beat=this.riderBeat;
      if(!isStill&&beat){
        const phase=(s.t-beat.t)/.34;
        if(phase>=0&&phase<1){
          const amplitude=beat.kind==='release'?.085:beat.kind==='hit'?-.07:.055;
          stretch=amplitude*Math.sin(phase*2*Math.PI)*Math.pow(1-phase,1.25);
        }
      }
      if(image){
        const frame=isStill?0:Math.floor(s.t*11)%6;
        const drawing=riderFrame(image,side,frame),w=width*(1-stretch),height=poseHeight*(1+stretch);
        c.save();c.translate(h.x,h.y);if(bank)c.rotate(bank);
        c.globalAlpha=h.inv>0?.78:1;
        c.drawImage(drawing,-anchor[0]*w,-anchor[1]*height,w,height);c.restore();
      }
    }
    foregroundFX(s){
      const c=this.c;
      for(const f of this.fx){
        const age=s.t-f.t,p=clamp(age/f.d,0,1);
        if(f.type==='seal'){c.save();c.globalAlpha=(1-p)*.94;drawStamp(c,sealArt(true),f.x,f.y+p*6,this.prefs.reducedMotion?0:p*.48,1.15+p*.38);c.restore();}
        else if(f.type==='pointBlank'){
          const label=(this.locale==='en'?'Point-blank +':'貼身 +')+f.bonus;
          c.save();c.globalAlpha=Math.min(1,(1-p)*3);
          paintLabel(c,f.x,f.y-17-(this.prefs.reducedMotion?0:8*p),label,10,'#ffedbb',116);c.restore();
        }
        else if(f.type==='near'){c.save();c.translate(f.x,f.y);c.rotate(f.angle);c.globalAlpha=(1-p)*.86;c.strokeStyle='#c0f2d0';c.lineWidth=1.2;c.lineCap='round';c.beginPath();c.moveTo(-5,0);c.quadraticCurveTo(0,-1,4,0);c.stroke();c.restore();}
      }
    }
    guidanceMarker(target){
      if(!Number.isFinite(target.x)||!Number.isFinite(target.y))return;
      const c=this.c;
      const r=clamp(target.r||16,13,32)+4;
      c.save();c.translate(target.x,target.y);
      c.lineJoin='round';c.lineCap='round';
      c.beginPath();
      for(let i=0;i<4;i++){
        c.moveTo(-5,-r-5);c.lineTo(0,-r);c.lineTo(5,-r-5);
        c.rotate(Math.PI/2);
      }
      c.strokeStyle='#432916';c.lineWidth=4.5;c.stroke();
      c.strokeStyle='#ffdf87';c.lineWidth=2;c.stroke();c.restore();
    }
    hud(s){
      if(!s||!this.ui)return;const a=assets(),u=this.ui,l=this.locale,disp=this.display;
      this.renderCall(s.t);
      const firstLesson=this.stageId==='S01'&&s.t<12&&!s.boss;
      const protectedNow=s.hero.inv>0||s.routeWard>0;
      u.bar.classList.toggle('sf-route-ward',s.routeWard>0);
      if(disp.hp!==s.hp||disp.protectedNow!==protectedNow){
        disp.hp=s.hp;disp.protectedNow=protectedNow;u.hp.replaceChildren();
        make('b','sf-life-label',u.hp,l==='en'?'HP':'命');
        for(let i=0;i<(s.immortal?1:3);i++)make('i',i<s.hp?'full':'spent',u.hp);
        u.hp.classList.toggle('protected',protectedNow);u.bar.classList.toggle('sf-guarded',protectedNow);
        u.hp.setAttribute('aria-label',tr(l,'hp')+' '+s.hp+(protectedNow?(l==='en'?' · Protected':' · 護身中'):''));
      }
      if(disp.rank!==s.rank){disp.rank=s.rank;u.rank.replaceChildren();make('i','sf-sword-icon',u.rank);make('strong','',u.rank,String(s.rank));u.rank.setAttribute('aria-label',tr(l,'rank')+' '+s.rank);}
      const risk=s.risk,step=risk.grazeStep,chain=Math.min(4,risk.chain);
      if(disp.charge!==s.charge||disp.grazeStep!==step||disp.chain!==chain){
        disp.charge=s.charge;disp.grazeStep=step;disp.chain=chain;
        u.charge.classList.toggle('ready',s.charge===3);u.charge.replaceChildren();
        const feather=make('span','sf-feather',u.charge);imgCell(feather,a.sprites?.phoenix_plume);
        const segments=make('span','sf-charge-segments',u.charge);
        for(let i=0;i<3;i++){
          const bar=make('i',i<s.charge?'full':'spent',segments);
          if(i===s.charge&&step)bar.style.setProperty('--graze',step/risk.grazeGoal*100+'%');
        }
        const label=make('span','sf-charge-label',u.charge);set(label,l==='en'?'Phoenix':'鳳鳴');
        if(chain>1)make('b','sf-chain-read',u.charge,(l==='en'?'Chain ×':'連陣 ×')+chain);
        const graze=(l==='en'?'Graze ':'擦彈 ')+step+' / '+risk.grazeGoal;
        u.charge.setAttribute('aria-label',tr(l,'charge')+' '+s.charge+' / 3 · '+graze+(chain>1?' · ×'+chain:''));
      }
      const time=Math.floor(s.t);if(disp.time!==time){disp.time=time;set(u.time,clock(time));u.time.setAttribute('aria-label',tr(l,'time')+' '+clock(time));}
      slots.forEach((slot,i)=>{const id=s.slots?.[slot]||'';if(disp[slot]===id)return;disp[slot]=id;const el=u.eq[i];el.replaceChildren();el.classList.toggle('empty',!id);el.dataset.slot=slot;
        const kind=tr(l,slot),name=local(this.items.get(id),l)||kind;
        imgCell(el,id?a.gear?.[id]:a.cockpit?.[slot]);
        const roleName=slot==='modifier'&&l==='en'?'Mod':kind;
        make('span','sf-slot-names',el,roleName);
        const accessibleName=(l==='en'?'Inspect ':'查看')+kind+(id?' · '+name:(l==='en'?' · Empty':'・空格'));
        el.setAttribute('aria-label',accessibleName);el.title=accessibleName;});
      if(s.boss&&u.goal.parentNode!==u.boss)u.boss.append(u.goal);
      else if(!s.boss&&u.goal.parentNode!==u.hud)u.hud.append(u.goal);
      u.boss.hidden=!s.boss;
      if(s.boss){
        const b=s.boss;
        set(u.bossName,b.id==='B02'&&b.phase==='liberated'?(l==='en'?'Detached grudge knot':'離手怨結'):local(b,l));
        const delivery=(b.phase==='handoff'||b.phase==='relay')&&b.flowProgress;
        let fraction=b.hp/Math.max(1,b.maxHp);
        u.boss.classList.toggle('sf-handoff',!!delivery);
        if(delivery){
          // These guardians are resolved by completing work. Show what actually ends the encounter.
          let done=delivery.done;
          for(const m of s.markers||[]){
            if(!m.active||m.kind!=='guardianTask')continue;
            done+=b.phase==='relay'?((m.finalLeg?1:0)+(m.progress||0))*.5:(m.progress||0);
          }
          fraction=done/Math.max(1,delivery.need);
          set(u.bossPct,(l==='en'?'Handoff':'交接')+' '+Math.floor(clamp(fraction,0,1)*100)+'%');
        }else set(u.bossPct,Math.ceil(clamp(fraction,0,1)*100)+'%');
        u.bossFill.style.transform='scaleX('+clamp(fraction,0,1).toFixed(4)+')';
      }
      const objective=s.objective,marker=(s.markers||[]).find(m=>m.active);
      const route=s.routeAction;
      // Rescue and recovery markers take priority over an optional approach challenge.
      const showRoute=!!(!firstLesson&&route&&!s.boss&&!marker&&!(objective?.exitReady&&objective.done<objective.need));
      if(objective&&!showRoute){
        const recovery=objective.exitReady&&objective.done<objective.need;
        const tip=marker?.kind==='post'?tr(l,'mooring'):marker?.kind==='seam'?local(marker.label,l):marker?this.objectiveAction(marker.verb):'';
        const hint=this.stageId==='S01'?(l==='en'?'Catch the ferry ticket':'接住渡船的竹籤'):local(objective.cue,l)||local(this.stage.objectiveSpec?.cue,l);
        const rec=l==='en'?'Route clear · Finish the marked objective':'航路已清 · 完成標記目標';
        // Some guardians open a second actionable marker after the displayed
        // count fills (the S06 mooring post). Keep that live instruction.
        const resolved=objective.done>=objective.need&&!marker&&!s.boss;
        const first=this.stageId==='S01',confirmed=s.t<(this.goalConfirmedUntil||0);
        u.goal.hidden=resolved&&!confirmed&&!first;u.goalCount.hidden=resolved;
        u.goal.classList.toggle('at-boss',!!s.boss);u.goal.classList.toggle('recovery',!!recovery);
        u.goal.classList.toggle('confirmed',confirmed);u.goal.classList.toggle('complete',resolved&&!first);
        let message=recovery?(tip?rec+' · '+tip:rec):tip||hint||tr(l,'objective');
        if(s.boss?.id==='B02'){
          if(s.boss.phase==='clamped')message=l==='en'?'Break both chain seals':'擊破兩道鎖印';
          if(s.boss.phase==='mooring')message=l==='en'?'Fly to the mooring post':'飛向繫纜樁';
          if(s.boss.phase==='liberated')message=l==='en'?'Break the grudge knot':'斬斷怨結';
          if(s.boss.phase!=='clamped')u.goalCount.hidden=true;
        }
        if(s.boss&&s.boss.id!=='B02'){
          const guardian=this.game.boss;
          if(guardian?.phase==='unbinding'&&!marker){
            message=l==='en'?'The binding is opening':'封印正在鬆開';
          }else if(guardian?.slots?.[0]?.active&&guardian.phase!=='exposed'&&!marker){
            message=guardian.meta.bindingName
              ? (l==='en'?'Break the '+local(guardian.meta.bindingName,l):'擊破'+local(guardian.meta.bindingName,l))
              : local(this.stage.guardianCounter,l);
          }else if(!marker){
            message=l==='en'?'Aim at the exposed guardian':'瞄準露出的核心';
          }
          u.goalCount.hidden=true;
        }
        if(resolved){
          if(first)message=confirmed?(l==='en'?'Ticket caught':'已接住渡籤'):(l==='en'?'Follow the burning dispatch':'追上冒煙的公文');
          else message=l==='en'?'Objective complete':'已完成目標';
        }
        const flowCue=local(s.boss?.flowCue,l);
        const meter=s.boss?.flowProgress;
        if(flowCue){
          message=flowCue;u.goal.hidden=false;u.goalCount.hidden=!meter;
        }
        const ferry=s.markers?.find(m=>m.active&&m.finale&&m.verb==='escort');
        const count=ferry?{done:ferry.passengers,need:7}:meter&&flowCue?meter:objective;
        if(firstLesson){
          message=!this.hasSteered?(l==='en'?'Drag to steer your sword':'拖曳操控飛劍'):
            resolved?(l==='en'?'Ticket caught':'已接住渡籤'):(l==='en'?'Fly over the falling ferry ticket':'飛向掉落的渡籤');
          u.goal.hidden=false;u.goalCount.hidden=true;
        }
        if(s.boss?.guidance){
          message=local(s.boss.flowCue,l)||local(s.boss.guidance,l);
          u.goal.hidden=false;u.goalCount.hidden=true;
        }
        u.goal.classList.toggle('sf-guidance-active',!!s.boss?.guidance);
        set(u.goalTitle,message);set(u.goalCount,Math.min(count.done||0,count.need||1)+'/'+(count.need||1));
      }else if(!showRoute)u.goal.hidden=true;
      u.routeIcon.hidden=!showRoute;u.routeName.hidden=!showRoute;u.questIcon.hidden=!!showRoute;
      if(showRoute){
        if(u.goal.dataset.routeAction!==route.verb){
          u.goal.dataset.routeAction=route.verb;u.routeIcon.src=crestURL(route.verb);
        }
        if(u.goal.dataset.routePhase!==route.phase)u.goal.dataset.routePhase=route.phase;
        u.goal.hidden=false;u.goal.classList.remove('complete','confirmed','recovery');
        set(u.routeName,local(route.label,l));
        const stageCue=local(route.cue,l)||local(route.label,l);
        set(u.goalTitle,stageCue);
        const numbered=route.count>1&&(route.verb==='cut'||route.verb==='relay');
        u.goalCount.hidden=!numbered;
        if(numbered)set(u.goalCount,Math.min(route.count,route.step+1)+'/'+route.count);
      }else if(u.goal.dataset.routeAction){
        delete u.goal.dataset.routeAction;delete u.goal.dataset.routePhase;
      }
      const n=s.setPieceCue?{until:s.t,sub:{translation:s.setPieceCue.cue},tone:'boss'}:this.targetText;
      if(!firstLesson&&n&&s.t<=n.until){const part=n.sub?.translation?local(n.sub.translation,l):(typeof n.sub==='string'?n.sub:'');const msg=[n.term?tr(l,n.term):'',part].filter(Boolean).join(' · ');
        if(msg&&disp.notice!==msg){disp.notice=msg;set(u.notice,msg);u.notice.dataset.tone=n.tone||'';}u.notice.hidden=!msg;
      }else{u.notice.hidden=true;disp.notice='';}
      // Reuse the route header for the patrol name. Its full description is in the pause sheet.
      if(this.lastCrewHUD!==undefined && !u.encounter.hidden){
        this.crewRead+=clamp(s.t-this.lastCrewHUD,0,.075);
      }
      this.lastCrewHUD=s.t;
      u.encounter.hidden=!(this.stageCast && this.crewRead<5.25 && !firstLesson && !s.boss && u.notice.hidden);
      u.routeNo.hidden=!u.encounter.hidden;
    }
  }
  const api={
    active:null,
    mount(host,options={}){if(!(host instanceof Element))throw new TypeError('Flight requires a DOM container');if(this.active)this.active.destroy();const f=new Flight(host,options);this.active=f;return f;},
    playCue(id,sound=true){audio.unlock();return audio.external(id,sound);},
    stopCue(){audio.stopBridge();audio.hush();},
    unlockAudio(){audio.unlock();},
    setAudioLevels(music,effects){audio.setLevels(music,effects);}
  };
  global.SkiesFlight=api;
})(window);
