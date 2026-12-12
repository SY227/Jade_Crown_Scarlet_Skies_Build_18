(function () {
  'use strict';

  const PROGRESS_KEY = 'skies.progress.v1';
  const SETTINGS_KEY = 'skies.settings.v1';
  const app = document.getElementById('app');
  const announcer = document.getElementById('announcer');
  const dict = window.SkiesLocales;
  const data = window.SKIES_DATA || {};
  const assets = window.SKIES_ASSETS || {};
  const stages = Array.isArray(data.stages) ? data.stages : [];
  const campaign = data.campaign || {};
  const gear = window.ScarletGear;
  const records = window.SkiesJourneyRecord;
  const dispatch = window.ScarletDispatch;
  const gearByID = new Map((data.gear?.items||[]).map(it=>[it.id,it]));
  if(gearByID.size) gear.configure(data.gear);
  const regionData = Array.isArray(campaign.regions) ? campaign.regions : [];
  const regionCount = regionData.length || 8;
  const validStage = (v) => Number.isInteger(v) && v >= 1 && v <= stages.length;
  const keyFor = (n) => 'S' + String(n).padStart(2, '0');
  const rkey = (n) => 'R' + String(n).padStart(2, '0');
  const native = window.SkiesNative && window.SkiesNative.isNative === true ? window.SkiesNative : null;
  const insideNative = !!native;
  const motionDefault = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  let storageWarning = false;
  let flight = null;
  let generation = 0;
  let engineReady = false;
  const state = {
    screen:'boot', stage:1, region:1, journalRegion:1, storyMode:'play', storyPage:0, endPage:0,
    introPage:0, firstOpening:false, replayOrigin:'journal', endingOrigin:'home', endingChoice:null, galleryPlate:null, modal:null, modalTrigger:null, note:'',
    collection:'folks', gearFilter:'all', detail:null, result:null, collectionOrigin:'gallery',
    armoryOrigin:'home',lastHome:'home', flightError:false
  };

  function mirrorsToNative(key) {
    return !!native && (key===PROGRESS_KEY || key===SETTINGS_KEY || key===dispatch.key);
  }
  function saveNative(key, serialized, localSaved) {
    if (!mirrorsToNative(key) || typeof native.save!=='function') {
      if (!localSaved) storageWarning=true;
      return;
    }
    try {
      Promise.resolve(native.save(key, serialized)).then(ok=>{
        if (ok===false && !localSaved) storageWarning=true;
      },()=>{if(!localSaved) storageWarning=true;});
    } catch (_) {if(!localSaved) storageWarning=true;}
  }
  function read(key) {
    if (mirrorsToNative(key)) {
      try {
        const serialized=typeof native.load==='function' ? native.load(key) : native.saved && native.saved[key];
        if (typeof serialized==='string') return JSON.parse(serialized);
      } catch (_) {}
    }
    try {
      const serialized=localStorage.getItem(key);
      if (!serialized) return null;
      const result=JSON.parse(serialized);
      if (mirrorsToNative(key)) saveNative(key,serialized,true);
      return result;
    } catch (_) {return null;}
  }
  function write(key, value) {
    const serialized=JSON.stringify(value);
    let localSaved=false;
    try {localStorage.setItem(key,serialized);localSaved=true;} catch (_) {}
    saveNative(key,serialized,localSaved);
  }
  function safeInt(v) { return Number.isFinite(v) && v >= 0 && Number.isSafeInteger(Math.floor(v)) ? Math.floor(v) : 0; }
  function defaultProgress() {
    return {version:1, introSeen:false, openingPage:null, openingDiscovered:false, lastStage:1, touched:0, wins:{}, runEpoch:0, runClears:[], r6Defeats:0, journey:records.merge(), armory:gear.cleanArmory(null)};
  }
  function cleanProgress(raw) {
    const out=defaultProgress();
    if (!raw || raw.version!==1 || typeof raw!=='object') return out;
    out.introSeen=raw.introSeen===true;
    if(!out.introSeen && Number.isInteger(raw.openingPage) && raw.openingPage>=0 && raw.openingPage<=2)
      out.openingPage=raw.openingPage;
    out.lastStage=validStage(raw.lastStage) ? raw.lastStage : 1;
    out.touched=records.timestamp(raw.touched);
    if (raw.wins && typeof raw.wins==='object') {
      for (const [key,v] of Object.entries(raw.wins)) {
        const n=Number(String(key).replace(/^S/,''));
        if (!validStage(n) || !v || v.clear!==true) continue;
        out.wins[keyFor(n)]={clear:true, formations:v.formations===true, noHit:v.noHit===true, score:safeInt(v.score)};
      }
    }
    // Build 13 keeps one lifetime record. Its existing wins form the first journey.
    out.runEpoch=records.timestamp(raw.runEpoch);
    if(raw.r6Defeats===1||raw.r6Defeats===2)out.r6Defeats=raw.r6Defeats;
    const cleared=out.runEpoch===0&&!Array.isArray(raw.runClears)?Object.keys(out.wins):raw.runClears;
    out.runClears=Array.isArray(cleared)?[...new Set(cleared.filter(k=>typeof k==='string'&&Object.hasOwn(out.wins,k)))].sort():[];
    out.journey=records.merge(raw.journey);
    out.armory=gear.cleanArmory(raw.armory,out.wins);
    out.openingDiscovered=raw.openingDiscovered===true||out.introSeen||Object.keys(out.wins).length>0;
    return out;
  }
  function mergeProgress(a,b) {
    const sameRun=a.runEpoch===b.runEpoch;
    const newest=sameRun?(b.touched>=a.touched?b:a):(b.runEpoch>a.runEpoch?b:a);
    const merged={...newest,
      journey:records.merge(a.journey,b.journey),
      armory:gear.mergeArmory(a.armory,b.armory),
      openingDiscovered:a.openingDiscovered||b.openingDiscovered, wins:{},
      introSeen:sameRun?(a.introSeen||b.introSeen):newest.introSeen,
      runClears:sameRun?[...new Set([...a.runClears,...b.runClears])].sort():[...newest.runClears]
    };
    if(merged.introSeen)merged.openingPage=null;
    for (const k of new Set([...Object.keys(a.wins),...Object.keys(b.wins)])) {
      const x=a.wins[k]||{}, y=b.wins[k]||{};
      merged.wins[k]={clear:true, formations:!!(x.formations||y.formations), noHit:!!(x.noHit||y.noHit), score:Math.max(safeInt(x.score),safeInt(y.score))};
    }
    return merged;
  }
  let progress=cleanProgress(read(PROGRESS_KEY));
  let dispatchLog=dispatch.merge(null,read(dispatch.key));
  function saveProgress(change) {
    const current=mergeProgress(progress,cleanProgress(read(PROGRESS_KEY)));
    change(current);current.touched=Math.max(Date.now(),current.touched+1);
    progress=current;write(PROGRESS_KEY,current);
  }
  function defaultLocale() {
    const l=String(navigator.language||'en');
    return /zh-(Hant|TW|HK|MO)/i.test(l) || /^zh$/i.test(l) ? 'zh-Hant' : 'en';
  }
  // Older saves contain an effects preference but no independent terrain choice.
  const defaults={version:1,locale:defaultLocale(),sound:true,musicVolume:100,effectsVolume:100,haptics:true,scrollTerrain:true,reducedMotion:motionDefault,reducedFlash:motionDefault,assist:false,immortal:false};
  const settingFlags=['sound','haptics','scrollTerrain','reducedMotion','reducedFlash','assist','immortal'];
  const volumeKeys=['musicVolume','effectsVolume'];
  function readSettings() {
    const raw=read(SETTINGS_KEY)||{};
    const value={...defaults};
    if (raw.version===1) {
      if (raw.locale==='en'||raw.locale==='zh-Hant') value.locale=raw.locale;
      for (const k of settingFlags) if (typeof raw[k]==='boolean') value[k]=raw[k];
      for (const k of volumeKeys) {
        if (Number.isFinite(raw[k])) value[k]=Math.max(0,Math.min(100,Math.round(raw[k])));
      }
    }
    if(value.immortal)value.assist=false;
    return value;
  }
  let settings=readSettings();
  function isZh() {return settings.locale==='zh-Hant';}
  function word(k) {const x=dict && dict.words[k];return x?x[isZh()?1:0]:'';}
  function bil(v) {if(!v)return '';return isZh() ? (v.zh_hant||v.zhHant||'') : (v.en||'');}
  function nameOf(s) {const x=dict.cast[s];return x ? x[isZh()?1:0] : '';}
  function h(v) {return String(v==null?'':v).replace(/[&<>"']/g,(c)=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  function imageUrl(group,id) {return assets[group] && typeof assets[group][id]==='string' ? assets[group][id] : '';}
  function pic(url,klass,alt) {return url?'<img '+(klass==='art catalog-image'?'loading="lazy" decoding="async" ':'')+'class="'+h(klass||'art')+'" src="'+h(url)+'" alt="'+h(alt||'')+'" draggable="false">':'';}
  function localMetadata(obj,k) {
    if (!obj) return '';
    if (!isZh()) return typeof obj[k]==='string' ? obj[k] : bil(obj[k]);
    const v=obj[k+'_hant']||obj[k+'_zh_hant']||obj[k+'ZhHant']||obj[k+'_zh']||obj[k+'Hant'];
    return typeof v==='string' ? v : bil(obj[k]);
  }
  function stage(n) {return stages[n-1];}
  function region(n) {return regionData.find(x=>x.id===n)||{};}
  function stageArt(s) {return chapterImage(s.id);}
  const storyAsset=(name)=>'assets/story10/'+name+'.jpg';
  const chapterImage=n=>'assets/campaign10/stage-'+String(n).padStart(2,'0')+'.webp';
  const bridgeImage=n=>storyAsset('bridge-'+String(n).padStart(2,'0'));
  function guardianBeat(s,arrival){
    const route=campaign.stages?.[s.id-1],boss=data.roster?.bosses?.find(b=>b.id===route?.bossId);
    if(!route||!boss)return '';
    const text=bil(arrival?route.guardianTell:route.guardianRelease);
    if(!text)return '';
    const identity=pic(imageUrl('bosses',boss.id),'guardian-mini')+'<b>'+h(bil(boss))+'</b>';
    if(arrival)return '<details class="guardian-beat"><summary>'+identity+'<i>'+h(tw('Read the tell','查看起手式'))+'</i></summary><p>'+h(text)+'</p><p>'+h(bil(window.SkiesBosses?.brief?.(route.id)||route.guardianCounter))+'</p></details>';
    return '<div class="guardian-aftermath">'+pic(imageUrl('bosses',boss.id),'guardian-mini')+'<div><b>'+h(bil(boss))+'</b><p>'+h(text)+'</p></div></div>';
  }
  function stageScene(s) {return chapterImage(s.id);}
  function tw(en,zh){return isZh()?zh:en;}
  function shot(url,alt,caption=''){
    return '<figure class="story-shot">'+pic(url,'scene-image',alt)+(caption?'<figcaption>'+h(caption)+'</figcaption>':'')+'</figure>';
  }
  function primary(action,label,klass=''){
    return '<button type="button" data-action="'+h(action)+'" class="way-forward '+h(klass)+'"><span>'+h(label)+'</span><i aria-hidden="true"></i></button>';
  }
  function textButton(action,label){
    return chapterButton(action,label,'way-text');
  }
  function storyLine(speaker,line){
    if(!line)return '';
    const names={a_ling:'aling',xiaoman:'xiaoman',wen_du:'wendu',ji_heng:'jiheng',mio:'mio',ren:'ren',fuyu:'fuyu'};
    const portrait=names[speaker]?imageUrl('cast',names[speaker]):'';
    return '<div class="spoken-line">'+pic(portrait,'speaker-portrait')+'<div><b>'+h(nameOf(speaker))+'</b><p>'+h(line)+'</p></div></div>';
  }
  function crossing(n) {return dict.crossings[n-1][isZh()?1:0];}
  function win(n) {return progress.wins[keyFor(n)];}
  function runWin(n) {return progress.runClears.includes(keyFor(n));}
  function winCount() {return progress.runClears.length;}
  function journeyComplete(){return winCount()===stages.length;}
  function serialLocked(n) {return n>1&&!runWin(n-1)&&!runWin(n);}
  function firstPlayableUncleared() {for(let i=1;i<=stages.length;i++)if(!runWin(i))return i;return stages.length;}
  function nextContinue() {
    const n=validStage(progress.lastStage) ? progress.lastStage : 1;
    if (!runWin(n) && !serialLocked(n)) return n;
    return firstPlayableUncleared();
  }
  function announce(msg) {
    if (announcer) {announcer.textContent='';requestAnimationFrame(()=>{announcer.textContent=msg;});}
  }

  const scoredMenus = new Set(['ending','home','archive','routes','journal','gallery','armory','help','collection','privacy','settings','challenges','challengeResult']);
  let menuActivated = false, nativeActive = true;
  function syncMenuMusic() {
    const audible = menuActivated && nativeActive && !document.hidden && settings.sound && settings.musicVolume > 0;
    window.SkiesMenuScore?.set(scoredMenus.has(state.screen), audible);
  }
  function activateMenuMusic(event) {
    if (!event.isTrusted || !nativeActive || document.hidden) return;
    menuActivated = true;
    if (!settings.sound) return;
    if (scoredMenus.has(state.screen)) {
      window.SkiesFlightSound?.unlock();
      syncMenuMusic();
    }
  }
  document.addEventListener('pointerdown', activateMenuMusic, true);
  document.addEventListener('click', activateMenuMusic, true);
  document.addEventListener('keydown', activateMenuMusic, true);

  function applySettings() {
    syncMenuMusic();
    window.SkiesFlight?.setAudioLevels?.(settings.musicVolume/100,settings.effectsVolume/100);
    document.documentElement.lang=settings.locale;
    document.documentElement.classList.toggle('reduce-motion',settings.reducedMotion);
    document.documentElement.classList.toggle('reduce-flash',settings.reducedFlash);
    document.title=word('title');
    app.setAttribute('aria-label',word('title'));
  }
  function changeSettings(update,rerender) {
    if(update.immortal===true)update={...update,assist:false};
    else if(update.assist===true)update={...update,immortal:false};
    if (update.sound === true && menuActivated) window.SkiesFlightSound?.unlock();
    settings={...readSettings(),...settings,...update,version:1};
    write(SETTINGS_KEY,settings);applySettings();
    if (flight) {
      if (typeof flight.setLocale==='function') flight.setLocale(settings.locale);
      if (typeof flight.setSettings==='function') flight.setSettings(settings);
    }
    if (!settings.sound && window.SkiesFlight && SkiesFlight.stopCue) SkiesFlight.stopCue();
    if (rerender!==false && state.screen!=='flight') paint(true);
  }
  function switchLang(value) {changeSettings({locale:value||(!isZh()?'zh-Hant':'en')});}
  function playCue(key) {
    if (settings.sound && window.SkiesFlight && typeof SkiesFlight.playCue==='function') {
      try {const result=SkiesFlight.playCue(key,true);if(result && result.catch)result.catch(()=>{});return result;} catch(_){}
    }
  }
  function destroyFlight() {
    generation++;
    const old=flight;flight=null;
    if(old){try{if(typeof old.destroy==='function')old.destroy();else if(typeof old.unmount==='function')old.unmount();}catch(_){}}
  }
  function move(screen,changes={}) {
    if(state.screen==='flight' && screen!=='flight')destroyFlight();
    if(state.screen==='intro' && screen!=='intro' && window.SkiesFlight && SkiesFlight.stopCue)SkiesFlight.stopCue();
    Object.assign(state,{screen,note:'',modal:null},changes);
    syncMenuMusic();
    if(screen!=='flight'){
      paint();
      const title=app.querySelector('h1[tabindex]');
      if(title)title.focus({preventScroll:true});
    }
  }
  function chapterButton(action,text,cls='secondary',attrs='') {return '<button type="button" class="btn '+h(cls)+'" data-action="'+h(action)+'" '+attrs+'>'+h(text)+'</button>';}
  function button(action,k,cls,attrs) {return chapterButton(action,word(k),cls,attrs);}
  function chrome() {
    const home=state.screen==='home';
    const returnToFlight=state.screen==='armory'&&state.armoryOrigin==='result'&&!!state.result;
    const backLabel=returnToFlight?tw('Flight results','航程結算'):word('home');
    const brand=home?
      '':
      '<button class="brand" data-action="'+(returnToFlight?'return-result':'home')+'" aria-label="'+h(backLabel)+'"><i class="home-return" aria-hidden="true"></i><span>'+h(backLabel)+'</span></button>';
    return '<header class="chrome court-header'+(home?' title-chrome':'')+'">'+brand+'<nav class="right" aria-label="'+h(word('nav'))+'"><button class="tool" data-action="language" aria-label="'+h(word('languageButton'))+'">'+h(word('langTarget'))+'</button><button class="tool" data-action="settings" aria-label="'+h(word('settings'))+'"><span class="sym" aria-hidden="true"></span>'+(home?'<span class="harbor-settings-label">'+h(word('settings'))+'</span>':'')+'</button></nav></header>';
  }
  function pageBlock(inside,klass='') {return '<section class="page '+klass+'">'+inside+'</section>';}
  function heading(k,desc,sub) {return '<div class="heading">'+(sub?'<span class="eyebrow">'+h(sub)+'</span>':'')+'<h1 tabindex="-1">'+h(k)+'</h1>'+(desc?'<p class="copy">'+h(desc)+'</p>':'')+'</div>';}
  function statusNote() {return state.note?'<p class="status" role="status">'+h(state.note)+'</p>':'';}
  function titlePainting(current) {
    const dawn=journeyComplete(), eastern=current.region===1&&!dawn;
    const alt=dawn?tw('The first ferry crosses the water in the morning light.','晨光裡，頭班渡船駛過水面。'):
      eastern?tw('A-Ling rides her jade sword above the eastern ferry landing.','阿翎御劍掠過東渡碼頭。'):bil(current.region_title);
    const file=dawn?storyAsset('epilogue'):eastern?'assets/brand/title-portrait.jpg':imageUrl('regions',rkey(current.region));
    const source=eastern?'<source media="(min-aspect-ratio: 11/10)" srcset="assets/brand/title-landscape.jpg">':'';
    const air='<div class="title-air" aria-hidden="true"><i class="title-mist"></i><i class="title-petal"></i><i class="title-petal"></i><i class="title-petal"></i></div>';
    // Keep the painted lantern and sword aligned with the responsive cover crop.
    const light=(kind,box,x,y,rx,ry,gx,gy)=>{
      const id='lantern-'+kind;
      return '<svg aria-hidden="true" class="title-light '+kind+'" viewBox="0 0 '+box+'" preserveAspectRatio="xMidYMid slice">'+
        '<defs><radialGradient id="'+id+'-fade"><stop offset=".7" stop-color="white"/><stop offset="1" stop-color="black"/></radialGradient>'+
        '<mask id="'+id+'"><ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="url(#'+id+'-fade)"/></mask></defs>'+
        '<g mask="url(#'+id+')"><image class="lantern-sway" style="transform-origin:'+x+'px '+(y-ry*.7)+'px" href="assets/brand/title-'+kind+'.jpg" width="'+box.split(' ')[0]+'" height="'+box.split(' ')[1]+'"/></g>'+
        '<g transform="translate('+gx+' '+gy+')"><path class="sword-glint" fill="#fff5c2" d="M0 -7 L1.3 -1.2 7 0 1.3 1.2 0 7 -1.3 1.2 -7 0 -1.3 -1.2Z"/></g></svg>';
    };
    return '<picture class="tide-painting">'+source+pic(file,'tide-hero',alt)+'</picture>'+air+
      (eastern?light('portrait','286 620',24,166,27,78,245,255)+light('landscape','680 383',38,113,36,77,609,216):'');
  }
  function archiveView(){
    const entry=(action,label,img)=>'<button type="button" class="archive-entry" data-action="'+action+'">'+
      pic(img,'archive-plate')+'<span>'+h(label)+'</span></button>';
    return pageBlock(heading(word('archive'))+'<div class="archive-shelf">'+
      entry('gallery',word('gallery'),storyAsset('prologue-1'))+
      entry('spirit-guide',tw('Spirit Guide','精怪圖鑑'),imageUrl('bosses','B01'))+
      '</div>'+textButton('watch-opening',word('prologue')),'archive-page');
  }
  function homeView() {
    const current=stage(nextContinue()), returning=hasCheckpoint();
    const dawn=journeyComplete(), inOpening=!progress.introSeen&&progress.openingPage!==null;
    const checkpoint=dawn?tw('Epilogue · East Crossing','終章 · 東渡'):inOpening?
      word('prologue')+' · '+(progress.openingPage+1)+' / 3':current.stage_id+' · '+bil(current.title);
    const shelf=[['routes','atlas'],['armory','armory'],['how-to','howTo'],['journal','chronicle'],['archive','archive']];
    const compactLabels={routes:tw('Map','行程圖'),journal:tw('Journal','行旅錄')};
    const links=shelf.map(([action,label])=>{
      const name=word(label), compact=compactLabels[action];
      const print=compact?'<span class="tab-full">'+h(name)+'</span><span class="tab-compact" aria-hidden="true">'+h(compact)+'</span>':h(name);
      return '<button type="button" class="harbor-tab" data-action="'+action+'" aria-label="'+h(name)+'"'+
        (action==='routes'?' id="title-campaign-map"':'')+'>'+print+'</button>';
    }).join('');
    const primaryId=returning?'title-continue':'title-beginning';
    const secondary=returning
      ?'<button type="button" class="harbor-start" id="title-beginning" data-action="new-run">'+h(word('newRun'))+'<i aria-hidden="true">↺</i></button>':'';
    const logline=dawn?tw('Nine aboard the first ferry. Xiaoman holds the ledger open.','頭班渡船，船上九人。小滿把渡簿攤開。'):
      returning?tw('Seven knocks from an empty ferry. The seal on the order is yours.','一艘「空船」傳來七下叩響。判定船上無人的，卻是妳的印。'):
      tw('Seven knocks from an empty ferry. Catch the child’s falling ferry ticket.','「空船」上傳來七下叩響。快接住孩子掉落的渡籤。');
    return '<section class="tide-title harbor-title" data-title-region="'+(dawn?'dawn':rkey(current.region))+'"'+(returning?' data-returning="true"':'')+'>'+titlePainting(current)+
      '<div class="tide-night"></div><div class="tide-cover harbor-cover"><h1 tabindex="-1" aria-label="'+h(word('title'))+
      '"><span class="tide-series">'+h(word('series'))+'</span><span class="tide-name">'+h(word('gameName'))+'</span></h1>'+
      '<p class="tide-logline">'+h(logline)+'</p>'+
      '<div class="harbor-actions"><button type="button" class="way-forward harbor-continue" id="'+primaryId+'" data-action="continue"><span><strong>'+h(word(returning?'continue':'newRun'))+
      '</strong><small>'+h(returning?checkpoint:word('openingStage'))+'</small></span><i aria-hidden="true"></i></button>'+
      secondary+(win(48)?.clear?chapterButton('count-again',tw('Count again · Guardian circuit','再數一回 · 八境連戰'),'secondary'):'')+'</div></div>'+
      '<nav class="harbor-tabs" aria-label="'+h(word('nav'))+'">'+links+'</nav></section>';
  }
  function introBody(){
    const n=state.introPage+1;
    const replayReturn=state.replayOrigin==='archive'?word('backArchive'):state.replayOrigin==='result'?tw('Back to flight results','返回航程結算'):state.replayOrigin==='home'?word('backMenu'):state.replayOrigin==='gallery'?word('backGallery'):word('returnJournal');
    const lead=[tw('Seven knocks travel up the speaking tube. The water in the courtroom bowl trembles. A-Ling knows that call. Last time, she flew on.','七聲叩舷沿著聲筒傳來，公堂水盂漾起漣漪。阿翎聽得出那是求救聲。上回，她沒有回頭。'),
      tw('Xiaoman sets down six smooth fares. The seventh bears the teeth marks Xiaoshi made at eight. Beside the word “empty” on the old order sits A-Ling’s seal.','小滿放下六枚平滑的渡籤。第七枚上，是小石八歲那年留下的牙印。舊令寫著「無人」，旁邊蓋的卻是阿翎的驛印。'),
      tw('The bitten ticket falls. A-Ling jumps. Her jade sword catches her boots.','那枚帶牙印的渡籤掉了。阿翎躍出船欄，玉劍穩穩接住她的雙腳。')];
    return '<section class="folio-layout prologue10" data-beat="'+n+'">'+shot(storyAsset('prologue-'+n),word('beatArt'+n))+
      '<div class="folio-leaf"><p class="section-kicker">'+h(word('prologue'))+'<span></span>'+h(word('opening'))+'</p><h1 tabindex="-1">'+h(word('beat'+n))+'</h1><p class="folio-voice">'+h(lead[n-1])+'</p>'+
      '<div class="folio-actions"><div class="folio-running"><span aria-label="'+h(n+' / 3')+'">'+[1,2,3].map(i=>'<i class="'+(n===i?'here':'')+'"></i>').join('')+'</span><b>'+n+' / 3</b></div>'+
      primary('advance',n===3?(state.firstOpening?word('flight'):replayReturn):n===1?word('followSound'):word('readSeal'))+
      '<div class="folio-small">'+(n>1?textButton('previous',word('previous')):'')+(n<3?textButton('skip-opening',state.firstOpening?word('skip'):replayReturn):'')+'</div></div></div></section>';
  }
  function warmOpening(frame){
    if(frame>=1&&frame<=3){const img=new Image();img.src=storyAsset('prologue-'+frame);}
  }
  function openIntro(firstOpening=false){
    const page=firstOpening?(progress.openingPage??0):0;
    if(firstOpening && progress.openingPage===null)saveProgress(p=>{p.openingPage=0;});
    move('intro',{introPage:page,firstOpening,replayOrigin:firstOpening?'home':state.screen});
    if(page===0)playCue('knocks');
    warmOpening(page+2);
  }
  function leaveOpening(){
    if(state.firstOpening){
      window.SkiesFlight?.stopCue?.();
      startFlight(1);
    }else move(state.replayOrigin);
  }
  function setOpeningPage(page){
    state.introPage=page;
    if(state.firstOpening)saveProgress(p=>{if(!p.introSeen)p.openingPage=page;});
    playCue('storyLeaf');paint();app.querySelector('.folio-leaf h1')?.focus({preventScroll:true});
    warmOpening(page+2);
  }
  function advanceOpening(){
    if(state.introPage===2){leaveOpening();return;}
    setOpeningPage(state.introPage+1);
  }
  function regionPicker(n,action='region') {
    return '<div class="regions-nav" role="group" aria-label="'+h(word('regionChoose'))+'">'+regionData.map(r=>'<button type="button" data-action="'+action+'" data-region="'+r.id+'" aria-label="'+h(word('region')+' '+r.id+' · '+bil(r))+'" aria-current="'+String(r.id===n)+'">'+String(r.id).padStart(2,'0')+'</button>').join('')+'</div>';
  }
  function approachMark(id) {
    const mask=progress.journey.routes[id]||0;
    return mask?' · '+tw('Flight signs','航標')+' '+((mask&1)+(mask>>1))+'/2':'';
  }
  function firstSign(id) {return window.SkiesRouteActions?.plan(id)?.beats?.[0];}
  function regionBanner(n) {
    const r=region(n);return '<div class="route-head">'+pic(imageUrl('regions',rkey(n)),'art')+'<div class="route-head-text"><span class="eyebrow">'+h(word('region'))+' '+String(n).padStart(2,'0')+'</span><h2>'+h(bil(r))+'</h2></div></div>';
  }
  function marksText(w) {return w ? '◆ '+(w.formations?'◆':'◇')+' '+(w.noHit?'◆':'◇') : '';}
  function challengeMedals(record) {
    if(!record)return '';
    const labels=[];
    if(record.noHit)labels.push(tw('No hit','無傷通關'));
    if(record.formations)labels.push(tw('Formation breaker','破陣達人'));
    return labels.map(label=>'<span class="ribbon">'+h(label)+'</span>').join('');
  }
  function completedCircuit(run, result) {
    return run?.kind==='circuit' && run.region===0 && run.leg===7 && result?.cleared===true;
  }
  async function openLeaderboard(button, share) {
    const run=state.challengeRun, receipt=state.challengeScore;
    if(!native?.leaderboard || (share && !completedCircuit(run,receipt)))return;
    button.disabled=true;
    const screen=state.screen;
    let status;
    try {
      status=await native.leaderboard(share?run.immortal:settings.immortal,share?run.score+receipt.score:null);
    } catch (_) {status='unavailable';}
    if(state.screen!==screen || (share && state.challengeScore!==receipt))return;
    button.disabled=false;
    if(status==='shown')return;
    state.note=status==='posted'?tw('Circuit score shared on Game Center.','八境連戰成績已發佈至 Game Center。'):
      tw('Game Center is unavailable. Your score is saved on this device.','暫時無法使用 Game Center。成績已儲存於此裝置。');
    paint(true);
    announce(state.note);
  }
  function dispatchView() {
    const day=dispatch.localDate(), routes=dispatch.dailyRoutes(progress.wins,day);
    if(state.dispatchDay!==day || !routes.includes(state.dispatchStage))state.dispatchStage=routes[routes.length-1];
    state.dispatchDay=day;
    const stageId=keyFor(state.dispatchStage);
    const score=dispatchLog.days[day]?.[stageId];
    const options=routes.map(n=>'<option value="'+n+'"'+(n===state.dispatchStage?' selected':'')+'>'+h(keyFor(n)+' · '+bil(stage(n).title))+'</option>').join('');
    const routeChoice=routes.length===1?'<p><b>'+h(stageId+' · '+bil(stage(state.dispatchStage).title))+'</b></p>':
      '<label for="dispatch-route">'+h(tw('Available routes','可挑戰的航線'))+'</label><select id="dispatch-route">'+options+'</select>';
    const daily='<section class="dispatch-panel"><h2>'+h(tw('Daily sortie','每日試飛'))+'</h2><p>'+h(day)+' · '+h(tw('One route per region rotates daily. Cleared routes and S01 are open. Each date and route share the same pattern, starter sword and Normal difficulty.','每區每天輪替一條航線，可挑戰已通關的航線及 S01。同日同航線採固定陣勢、初始佩劍與普通難度。'))+'</p>'+
      routeChoice+(score?'<p>'+h(tw('Best today','今日最高分'))+' <b>'+h(score.score.toLocaleString(settings.locale))+'</b></p>'+challengeMedals(score):'')+
      '<div class="buttonbar">'+chapterButton('dispatch-launch',tw('Fly daily sortie','開始每日試飛'),'primary')+'</div></section>';
    const unlocked=progress.wins.S48?.clear===true;
    const clearedRegions=dispatch.circuit.map((n,i)=>win(n)?.clear?i+1:null).filter(Boolean);
    if(!clearedRegions.includes(state.rushRegion))state.rushRegion=clearedRegions[clearedRegions.length-1];
    const recordLine=run=>{
      const best=dispatch.circuitBest(dispatchLog,run);
      return '<p>'+h(tw('Personal best','最佳紀錄'))+' · '+best.cleared+'/'+run.length+' · '+h(best.score.toLocaleString(settings.locale))+'</p>';
    };
    const regionSelect=clearedRegions.map(r=>'<option value="'+r+'"'+(r===state.rushRegion?' selected':'')+'>'+h(bil(region(r)))+'</option>').join('');
    const rush='<section class="dispatch-panel"><h2>'+h(tw('Guardian circuit','八境守關試煉'))+'</h2>'+
      immortalSetting()+'<h3>'+h(tw('Regional boss rush','地區連戰'))+'</h3>'+
      (state.rushRegion?'<label for="rush-region">'+h(tw('Region','地區'))+'</label><select id="rush-region">'+regionSelect+'</select>'+
        '<p>'+h(tw('Defeat the chapter guardian and the finale back to back. Carry your remaining hull into the second duel.','接連挑戰章中與章末守關者，首戰剩餘的體力會帶入第二戰。'))+'</p>'+
        recordLine(dispatch.circuitLeg(0,0,state.rushRegion,settings.immortal))+chapterButton('rush-launch',tw('Start regional rush','開始地區連戰'),'primary'):
        '<p>'+h(tw('Clear a regional finale to unlock its two-guardian rush.','通過一區的最終關卡後，即可解鎖該區雙守關者連戰。'))+'</p>')+
      '<h3>'+h(tw('Eight-guardian circuit','八境連戰'))+'</h3><p>'+h(unlocked?
        tw('Face all eight finales in order. Hull resets between duels. One defeat ends the run.','依序挑戰八境最後的守關者。每戰恢復體力，一旦落敗便結束此次試煉。'):
        tw('Clear S48 to face all eight regional guardians in order.','通關 S48 後，即可依序挑戰八境守關者。'))+'</p>'+
      (unlocked?recordLine(dispatch.circuitLeg(0,0,0,settings.immortal))+chapterButton('circuit-launch',tw('Start guardian circuit','開始八境試煉'),'primary'):'')+'</section>';
    const boards=native?.leaderboard?chapterButton('view-board',tw('View Game Center leaderboard','查看 Game Center 排行榜'),'secondary'):'';
    return pageBlock(heading(tw('Flight challenges','飛行挑戰'),tw('Scores are saved on this device. Your campaign checkpoint and inventory stay separate.','成績儲存於此裝置，與主線存檔及裝備分開記錄。'))+statusNote()+daily+rush+boards,'dispatch-page');
  }
  function flightRiskReceipt(risk){
    if(!risk)return '';
    return '<p class="risk-receipt">'+[
      tw('Grazes','擦彈')+' '+safeInt(risk.grazes)+' ('+tw('Phoenix','鳳鳴')+' +'+safeInt(risk.grazeCharge)+')',
      tw('Point-blank kills','貼身擊破')+' '+safeInt(risk.pointBlankKills)+' (+'+safeInt(risk.pointBlankScore)+')',
      tw('Longest formation chain','最長連陣')+' '+safeInt(risk.bestChain)+' (+'+safeInt(risk.chainScore)+')'
    ].map(h).join(' · ')+'</p>';
  }
  function challengeResultView() {
    const run=state.challengeRun, result=state.challengeScore;
    if(!run||!result)return dispatchView();
    const daily=run.kind==='daily', best=daily?dispatchLog.days[run.day]?.[keyFor(run.stage)]:dispatch.circuitBest(dispatchLog,run);
    const cleared=result.cleared===true;
    const total=(run.score||0)+safeInt(result.score);
    const headline=daily?tw('Daily sortie','每日試飛'):run.region?tw('Regional boss rush','地區連戰'):tw('Guardian circuit','八境守關試煉');
    const label=daily?run.day:[run.immortal?tw('Immortal Cultivator','登仙境'):tw('Normal','普通'),tw('Duel','對決')+' '+(run.leg+1)+' / '+run.length].join(' · ');
    const retry=chapterButton(daily?'dispatch-retry':'circuit-retry',daily?word('retry'):tw('Restart challenge','重新挑戰'),'secondary');
    const next=!daily&&cleared&&run.leg+1<run.length?chapterButton('circuit-next',tw('Face next guardian','迎戰下一名守關者'),'primary'):'';
    const share=native?.leaderboard&&completedCircuit(run,result)?
      chapterButton('share-circuit',tw('Share circuit score on Game Center','將連戰成績發佈至 Game Center'),'secondary'):'';
    const outcome=cleared?(daily?word('stageClear'):run.leg+1===run.length?(run.region?tw('Regional rush cleared','地區連戰通過'):tw('Eight guardians cleared','八境試煉通過')):tw('Guardian cleared','守關試煉通過')):
      result.failureReason==='guardianEscaped'?tw('The guardian withdrew','守關者已撤離'):word('stageFailed');
    const response=cleared?null:window.SkiesFlightStory.line(keyFor(run.stage),'defeat');
    const reminder=response?'<p>'+h(dict.orders[run.stage-1][isZh()?1:0])+'</p>'+storyLine(response.speaker,bil(response)):'';
    return pageBlock(heading(headline,label+' · '+keyFor(run.stage)+' · '+bil(stage(run.stage).title))+
      '<section class="dispatch-panel"><h2>'+h(outcome)+'</h2>'+reminder+'<p class="run-summary">'+h(word('score'))+' <strong>'+h(total.toLocaleString(settings.locale))+'</strong></p>'+
      '<p>'+h(daily?tw('Best today','今日最高分'):tw('Personal best','最佳紀錄'))+' · '+(daily?'':best.cleared+'/'+run.length+' · ')+h((best?.score||0).toLocaleString(settings.locale))+'</p>'+
      flightRiskReceipt(result.risk)+(daily?challengeMedals({noHit:cleared&&result.marks?.noHit,formations:cleared&&result.marks?.formations}):'')+
      statusNote()+'<div class="buttonbar">'+next+share+retry+chapterButton('challenges',tw('Flight challenges','飛行挑戰'),'pale')+'</div></section>','dispatch-page');
  }
  function finishChallenge(run,result) {
    const combined=dispatch.merge(dispatchLog,read(dispatch.key));
    dispatchLog=dispatch.finish(combined,run,result);
    write(dispatch.key,dispatchLog);
    // Keep only the run receipt. Renderer snapshots also contain sprites and shots.
    const receipt={risk:result.risk,cleared:result.cleared===true,hp:result.hp,score:safeInt(result.score),marks:result.marks,failureReason:result.failureReason};
    move('challengeResult',{challengeRun:run,challengeScore:receipt});
  }
  function routeView() {
    const n=state.region;
    return pageBlock(heading(word('route'),'',winCount()+' / '+stages.length+' '+word('clearedCount'))+'<div class="replay-entry">'+chapterButton('challenges',tw('Daily sortie & flight challenges','每日試飛與飛行挑戰'),'secondary')+'</div>'+regionPicker(n)+regionBanner(n)+statusNote()+'<div class="missions">'+stages.filter(s=>s.region===n).map(s=>{
      const w=runWin(s.id)?win(s.id):null,locked=serialLocked(s.id);
      const condition=w?word('cleared'):serialLocked(s.id)?word('clearFirst')+' '+keyFor(s.id-1):word('ready');
      return '<button type="button" class="mission '+(locked?'locked':'')+'" data-action="select-stage" data-stage="'+s.id+'" aria-label="'+h(s.stage_id+' '+bil(s.title)+' · '+condition+approachMark(s.stage_id))+'">'+pic(stageArt(s),'thumb')+'<span class="stage-info"><span class="sno">'+s.stage_id+'</span><strong>'+h(bil(s.title))+'</strong><span class="condition">'+h(condition+approachMark(s.stage_id))+(w?' <span class="markstr" aria-hidden="true">'+marksText(w)+'</span>':'')+'</span></span></button>';
    }).join('')+'</div>');
  }
  function dialogueHTML(lines) {return (lines||[]).map(l=>'<blockquote><b>'+h(nameOf(l.speaker))+'</b>'+h(bil(l))+'</blockquote>').join('');}
  function hasOpeningCards(n){return n%6===1||n%3===0;}
  function storyView(){
    const s=stage(state.stage),replay=state.storyMode==='replay',p=state.storyPage;
    const openingCard=!replay&&hasOpeningCards(s.id)&&p===0;
    const brief=replay?p===1:!openingCard;
    const art=replay&&p===2?bridgeImage(s.id):stageScene(s);
    const label=replay?word(p===0?'brief':p===1?'objective':'after'):openingCard?tw('Story so far','前情'):tw('Arrival','抵達');
    const cue=s.id>1?stage(s.id-1).bridge.first_frame:s.opening_shot;
    const body=brief?bil(cue):p===0?bil(s.opening):bil(s.consequence);
    const incident=!replay&&hasOpeningCards(s.id)&&p===1?s.dialogue?.[1]:s.line||s.dialogue?.[0];
    const talk=incident&&(brief||p===0)?storyLine(incident.speaker,bil(incident)):'';
    const sign=firstSign(s.stage_id);
    const objective=brief?'<div class="mission-objective"><b>'+h(word('objective'))+'</b><p>'+h(dict.orders[s.id-1][isZh()?1:0])+'</p>'+
      (sign?'<p class="first-sign">'+h(tw('First flight sign','起飛後第一個航標')+' · '+bil(sign.cue))+'</p>':'')+'</div>':'';
    const routeArtwork=window.SkiesRouteAtlas?.[s.stage_id];
    const crew=window.SkiesEncounterCast?.scene(s.stage_id);
    const crewNote=brief&&crew?'<div class="guardian-aftermath route-crew">'+pic(crew.art,'guardian-mini')+'<div><b>'+h(bil(crew.name))+'</b><p>'+h(bil(crew.reason))+'</p></div></div>':'';
    const where=bil(routeArtwork?.location)||bil(s.region_title);
    const visual=routeArtwork?where+' · '+bil(routeArtwork.landmark):where;
    const main=replay?primary(p===2?'journal':'advance',word(p===2?'done':'next')):
      openingCard?primary('advance',tw('Read the flight order','讀取飛行指令')):primary('start-stage',word('flight'));
    const pager=replay?'<div class="folio-small">'+(p>0?textButton('previous',word('previous')):'')+'<span class="page-count">'+(p+1)+' / 3</span></div>':
      hasOpeningCards(s.id)?'<div class="folio-small">'+(openingCard?textButton('start-stage',tw('Skip to flight','略過並起飛')):textButton('previous',word('previous')))+'<span class="page-count">'+(p+1)+' / 2</span></div>':'';
    return '<section class="folio-layout route-arrival">'+shot(art,replay&&p===2?bil(s.bridge.last_frame):visual,where)+
      '<div class="folio-leaf story-paper-new"><p class="section-kicker">'+h(s.stage_id)+'<span></span>'+h(label)+'</p><h1 tabindex="-1">'+h(bil(s.title))+
      '</h1><p class="folio-voice">'+h(body)+'</p>'+talk+objective+statusNote()+'<div class="folio-actions">'+main+pager+'</div>'+crewNote+(brief?guardianBeat(s,true):'')+'</div></section>';
  }
  function selectStage(n) {
    if (!validStage(n))return;
    if(serialLocked(n)){state.note=word('clearFirst')+' '+keyFor(n-1)+' · '+bil(stage(n-1).title);paint(true);announce(state.note);return;}
    if(window.SkiesFlight&&SkiesFlight.stopCue)SkiesFlight.stopCue();
    move('brief',{stage:n,region:stage(n).region,storyPage:0,storyMode:'play'});
  }
  function prepareEngine() {
    if(engineReady)return true;
    if(!window.SkiesEngine||typeof SkiesEngine.configure!=='function'||!data.campaign||!data.gear||!data.paths)return false;
    SkiesEngine.configure({campaign:data.campaign,gear:data.gear,paths:data.paths});
    engineReady=true;return true;
  }
  function startFlight(n,challenge=null) {
    if(!validStage(n))return;
    if(!challenge&&serialLocked(n)){selectStage(n);return;}
    SkiesStaging.discardPage();
    destroyFlight();const token=++generation,runEpoch=progress.runEpoch;
    const recovered=new Set();
    state.stage=n;state.region=stage(n).region;state.screen='flight';state.result=null;state.note='';state.modal=null;
    syncMenuMusic();
    app.dataset.screen='flight';
    app.innerHTML='<section class="flight-view"><div class="flight-host" id="flight-host"></div></section>';
    const host=document.getElementById('flight-host');
    const handoff=document.createElement('div'),mission=stage(n);
    handoff.className='launch-handoff';handoff.setAttribute('aria-hidden','true');
    handoff.innerHTML=pic(stageScene(mission),'art')+
      '<div class="launch-location"><span>'+h(mission.stage_id+' · '+bil(mission.region_title))+'</span><strong>'+
      h(bil(mission.title))+'</strong></div>';
    host.after(handoff);
    function mountFailed() {
      if(token!==generation||state.screen!=='flight')return;
      if(challenge)move('challenges',{note:word('flightError')});
      else move('brief',{stage:n,storyPage:1,storyMode:'play',note:word('flightError')});
      announce(word('flightError'));
    }
    try{
      if(!prepareEngine()||!window.SkiesFlight||typeof SkiesFlight.mount!=='function') {mountFailed();return;}
      if(settings.sound)SkiesFlight.unlockAudio?.();
      const handle=SkiesFlight.mount(host,{
        stageId:keyFor(n),stageNumber:n,locale:settings.locale,language:settings.locale,sound:settings.sound,haptics:settings.haptics,
        scrollTerrain:settings.scrollTerrain,reducedMotion:settings.reducedMotion,reducedFlash:settings.reducedFlash,assist:challenge?false:settings.assist,
        seed:challenge?.seed,dailySortie:challenge?.kind==='daily',guardianOnly:challenge?.kind==='circuit',
        immortal:challenge?challenge.immortal===true:settings.immortal,startHull:challenge?.hull,
        loadout:challenge?null:{slots:{...progress.armory.slots},practice:progress.armory.practice},
        onGearPickup:id=>{
          if(challenge)return false;
          const item=gearByID.get(id);
          if(!item || token!==generation || state.screen!=='flight' || progress.runEpoch!==runEpoch)return false;
          if(progress.armory.owned.includes(id) && progress.armory.slots[item.slot]===id)return false;
          let first=false;
          saveProgress(p=>{
            if(p.runEpoch===runEpoch)first=gear.bank(p.armory,id);
          });
          if(first)recovered.add(id);
          return first;
        },
        onLanguageChange:(locale)=>{if(token===generation&&(locale==='en'||locale==='zh-Hant'))switchLang(locale);},
        onSettingsChange:(v)=>{if(token!==generation||!v)return;const patch={};for(const k of settingFlags)if(typeof v[k]==='boolean')patch[k]=v[k];if(Object.keys(patch).length)changeSettings(patch,false);},
        onResult:(res)=>{
          if(token!==generation||state.screen!=='flight')return;
          if(challenge)finishChallenge(challenge,res||{});
          else finishRun(n,res||{},runEpoch,recovered);
        },
        onExit:()=>{if(token===generation&&state.screen==='flight')move(challenge?'challenges':'routes',{region:stage(n).region});}
      });
      if(token===generation&&state.screen==='flight') {
        flight=handle||null;
        const mounted=Promise.resolve(handle&&handle.ready);
        mounted.then(()=>{
          if(token!==generation||state.screen!=='flight')return;
          if(!handle||handle.error||!handle.getSnapshot()?.hero){mountFailed();return;}
          if(challenge)return;
          saveProgress(p=>{if(p.runEpoch!==runEpoch)return;p.lastStage=n;if(n===1){p.introSeen=true;p.openingPage=null;p.openingDiscovered=true;}});
        },mountFailed);
        // The controls and simulation are available as soon as decoding completes.
        // A long load may show the destination; a warm retry has no minimum wait.
        mounted.then(()=>{
          if(!handoff.isConnected)return;
          if(settings.reducedMotion||document.hidden){handoff.remove();return;}
          handoff.classList.add('flight-revealed');
          handoff.addEventListener('transitionend',()=>handoff.remove(),{once:true});
          setTimeout(()=>handoff.remove(),200);
        },()=>handoff.remove());
        if(document.hidden&&flight&&flight.pause)flight.pause();
      } else if(handle && handle.destroy)handle.destroy();
    }catch(error){console.error('Flight start failed',error);mountFailed();}
  }
  function finishRun(n,res,runEpoch,recovered) {
    const cleared=res.cleared===true||res.result==='clear'||res.mode==='clear';
    const m=res.marks||{};
    const summary={risk:res.risk,stage:n,clear:cleared,score:safeInt(res.score),reachedGuardian:!!res.boss,earned:[...recovered],learned:null,
      formations:cleared&&m.formations===true,noHit:cleared&&m.noHit===true};
    const routeResults=Array.isArray(res.routeResults)?res.routeResults:[];
    summary.routeResults=routeResults;
    summary.counter=res.boss?.flowCue;
    summary.guardianEscaped=res.failureReason==='guardianEscaped';
    summary.ending=cleared && n===48 && records.validEnding(res.objective?.resolution)?res.objective.resolution:null;
    saveProgress(p=>{
      if(p.runEpoch!==runEpoch)return;
      records.record(p.journey,keyFor(n),routeResults,summary.ending,Math.max(p.touched+1,Date.now()));
      // Challenge results take a separate path. Show this offer once per losing streak.
      const normalR6Defeat=!cleared && stage(n).region===6 && !res.assist && !res.immortal;
      summary.offerAssist=normalR6Defeat && p.r6Defeats===1;
      p.r6Defeats=normalR6Defeat?Math.min(2,p.r6Defeats+1):0;
      if(!cleared){p.lastStage=n;return;}
      const k=keyFor(n),prev=p.wins[k]||{};
      p.wins[k]={clear:true,formations:!!(prev.formations||summary.formations),noHit:!!(prev.noHit||summary.noHit),score:Math.max(safeInt(prev.score),summary.score)};
      p.openingDiscovered=true;
      if(n===1 && !p.armory.owned.includes('G07')){
        gear.bank(p.armory,'G07',p.armory.slots.modifier===null);
        summary.earned.push('G07');
      }
      if(!prev.clear && gear.practices[k]){
        summary.learned=k;
        if(!p.armory.practice && !p.armory.updated.practice)gear.fitPractice(p.armory,k,p.wins);
      }
      p.introSeen=true;
      const seen=p.runClears.includes(k);
      if(!seen)p.runClears.push(k);
      p.lastStage=seen?(stages.find(s=>!p.runClears.includes(s.stage_id))||stages[stages.length-1]).id:Math.min(n+1,stages.length);
    });
    move('result',{stage:n,result:summary,region:stage(n).region});
    const painting=app.querySelector('.crossed10');
    if(!settings.reducedMotion)painting?.classList.add('result-arrival');
    const origin=stage(n).region, destination=stage(n+1)?.region;
    if(cleared && destination && destination!==origin){
      const landmark=id=>({name:bil(region(id)),art:imageUrl('regions',rkey(id))});
      if(!settings.reducedMotion)SkiesStaging.regionCrossing(painting?.querySelector('.story-shot'),landmark(origin),landmark(destination));
      playCue(rkey(destination));
    } else if(cleared)playCue(n===48?rkey(origin):'storyBamboo');
  }
  function resultView(){
    const s=stage(state.stage),r=state.result||{clear:false,score:0},w=win(s.id)||{},next=stage(s.bridge.to_stage);
    const label=next?tw('Fly','御劍前往')+' · '+next.stage_id:word('shore');
    const fields=[['clear','markClear'],['formations','markForm'],['noHit','markNoHit']];
    const assistLabel=tw('Retry with Assist','開啟輔助並重試');
    const assistHint=tw('Fewer incoming shots. You can turn Assist off in Settings.','敵方彈幕較少，可隨時至設定關閉輔助。');
    const offer=r.offerAssist && !settings.assist && !settings.immortal;
    const mainAction=offer
      ? '<div class="assist-offer" role="group" aria-labelledby="assist-offer-title"><h2 id="assist-offer-title">'+
        h(tw('Try flight assist?','要試試飛行輔助嗎？'))+'</h2><p>'+h(assistHint)+'</p><div class="buttonbar">'+
        primary('retry',tw('Retry on Normal','以普通難度重試'))+textButton('retry-assist',assistLabel)+'</div></div>'
      : r.clear?primary('next-stage',label):primary('retry',word('retry'));
    const assistRetry=!r.clear && !settings.assist && !offer?'<div class="assist-retry">'+textButton('retry-assist',assistLabel)+
      '<small>'+h(assistHint)+'</small></div>':'';
    const totals='<details class="sortie-receipt"><summary>'+h(word('score'))+' <strong>'+h(r.score.toLocaleString(settings.locale))+'</strong><span>'+h(word('marks'))+'</span></summary><div><p>'+h(word('best'))+' '+h(safeInt(w.score).toLocaleString(settings.locale))+'</p>'+
      flightRiskReceipt(r.risk)+fields.map(([k,l])=>'<span>'+String(r[k]?'◆':'◇')+' '+h(word(l))+'</span>').join('')+'</div></details>';
    const output=r.clear?crossing(s.id):dict.orders[s.id-1][isZh()?1:0];
    const response=r.clear?null:window.SkiesFlightStory.line(s.stage_id,'defeat');
    const counter=r.guardianEscaped?tw('The guardian withdrew. On your next flight, follow the gold marker when its defense holds.','守關者已撤離。下次遇到久攻不下的局面，請跟著金色標記行動。'):
      !r.clear&&r.reachedGuardian?bil(r.counter||window.SkiesBosses?.brief?.(s.stage_id)):'';
    const advice=r.guardianEscaped?'<p class="guardian-withdrawal">'+h(counter)+'</p>':counter?'<details class="guardian-beat"><summary>'+h(tw('Guardian hint','守關提示'))+'</summary><p>'+h(counter)+'</p></details>':'';
    const learned=r.learned?gear.practices[r.learned]:null;
    const rewardItems=(r.earned||[]).map(id=>bil(gearByID.get(id))).filter(Boolean);
    const kept=(rewardItems.length?'<p class="discipline-line" data-result-gear><b>'+h(word('addedArmory'))+'</b> · '+h(rewardItems.join(isZh()?'、':', '))+'</p>':'')+
      (learned?'<p class="discipline-line" data-result-practice><b>'+h(word('learned'))+'</b> · '+h(bil(learned))+'<br>'+h(bil(learned.effect))+'</p>':'');
    const onward=r.clear&&next?'<div class="forthcoming"><img class="ahead-art" src="'+h(chapterImage(next.id))+'" alt=""><div><b>'+
      h(next.stage_id+' · '+bil(next.region_title))+'</b><p>'+h(bil(next.title))+'</p><small>'+
      h(bil(firstSign(next.stage_id)?.cue)||bil(window.SkiesQuest10?.[next.stage_id]?.action))+'</small></div></div>':'';
    const signs=(r.routeResults||[]).map(sign=>{
      const reward=sign.reward==='charge'?tw('Phoenix charge','鳳鳴蓄力'):tw('Ward','護身');
      const outcome=sign.overflow?tw('Full charge · 90 bonus points','蓄力已滿 · 額外得 90 分'):sign.success?reward:tw('Passed by','已錯過');
      return '<li><span>'+h(bil(sign.label))+'</span><b>'+h(outcome)+'</b></li>';
    }).join('');
    const log=signs?'<details class="sign-log"><summary>'+h(tw('Flight signs','沿途航標'))+' · '+r.routeResults.filter(v=>v.success).length+'/'+r.routeResults.length+'</summary><ul>'+signs+'</ul></details>':'';
    return '<section class="folio-layout crossed10">'+shot(r.clear?bridgeImage(s.id):stageScene(s),r.clear?bil(s.bridge.last_frame):bil(s.title),r.clear?bil(s.bridge.last_frame):bil(s.region_title))+
      '<div class="folio-leaf"><p class="section-kicker">'+h(s.stage_id)+'<span></span>'+h(word(r.clear?'stageClear':'stageFailed'))+'</p><h1 tabindex="-1">'+h(bil(s.title))+
      '</h1><p class="folio-voice">'+h(output)+'</p>'+(response?storyLine(response.speaker,bil(response)):'')+kept+onward+'<div class="folio-actions">'+
      mainAction+'<div class="folio-small">'+(s.id===1?textButton('watch-opening',word('prologue')):'')+textButton('armory',word('armory'))+textButton('routes',word('exitFlight'))+
      (r.clear?textButton('retry',word('flyAgain')):'')+'</div>'+assistRetry+'</div>'+(r.clear?guardianBeat(s,false):advice)+log+totals+'</div></section>';
  }
  function creditsView(){
    const replay=['gallery','journal'].includes(state.endingOrigin);
    const closeLabel=replay?word(state.endingOrigin==='gallery'?'backGallery':'returnJournal'):word('finish');
    const choice=state.endingChoice;
    const hint=choice&&Object.keys(progress.journey.endingsAt).length===1?records.alternateHint[choice]:null;
    const cast=Object.values(dict.cast).map(([en,zh])=>'<li><span lang="en">'+h(en)+'</span> <span lang="zh-Hant">'+h(zh)+'</span></li>').join('');
    const cue=window.SCARLET_BATTLE_SCORE.menu;
    return '<section class="ferry-credits">'+pic('assets/scenes/dawn_ferry.webp','credits-dawn',tw('The first ferry at dawn','晨光裡的頭班渡船'))+
      '<div class="credits-leaf"><h1 tabindex="-1">'+h(tw('Credits','製作名錄'))+'</h1>'+
      '<div class="credits-roll" tabindex="0" role="region" aria-label="'+h(tw('Scroll credits','捲動製作名錄'))+'"><div class="credits-ink">'+
      '<h2><span lang="en">Jade Crown</span><span lang="zh-Hant">火鳳</span></h2><p><span lang="en">Scarlet Skies</span> · <span lang="zh-Hant">突破天際</span></p>'+
      '<h3><span lang="en">A game by</span> · <span lang="zh-Hant">遊戲製作</span></h3><p>FoxForge Studio</p>'+
      '<h3><span lang="en">The crew</span> · <span lang="zh-Hant">同行諸人</span></h3><ul>'+cast+'</ul>'+
      '<h3><span lang="en">Ferry theme</span> · <span lang="zh-Hant">渡口主題曲</span></h3><p><span lang="en">'+h(cue.title)+'</span><br><span lang="zh-Hant">'+h(cue.zhHant)+'</span></p>'+
      '<p class="credits-farewell"><span lang="en">Thank you for making the crossing.</span><br><span lang="zh-Hant">多謝你渡過這一程。</span></p></div></div>'+
      chapterButton('credits-motion',tw('Pause credits','暫停捲動'),'way-text credits-motion')+
      (hint?'<p class="ending-rumor">'+h(bil(hint))+'</p>':'')+'<div class="folio-actions">'+primary(replay?'return-ending':'home',closeLabel)+
      '<div class="folio-small">'+(win(48)?.clear?textButton('count-again',tw('Count again · Guardian circuit','再數一回 · 八境連戰')):'')+
      textButton('previous',word('previous'))+'</div></div></div></section>';
  }
  function startCreditRoll(){
    const roll=app.querySelector('.credits-roll'), toggle=app.querySelector('[data-action="credits-motion"]');
    if(!roll||!toggle)return;
    let paused=true, frame=0, position=0, last=0;
    function updatePause(stop){
      paused=stop;
      toggle.textContent=paused?tw('Roll credits','繼續捲動'):tw('Pause credits','暫停捲動');
      cancelAnimationFrame(frame);
      if(!paused){
        if(roll.scrollTop+roll.clientHeight>=roll.scrollHeight-1)roll.scrollTop=0;
        position=roll.scrollTop;
        last=performance.now()+1000;
        frame=requestAnimationFrame(tick);
      }
    }
    function tick(now){
      if(!roll.isConnected||paused)return;
      if(now>last){
        position+=Math.min(now-last,100)*0.024;
        roll.scrollTop=position;last=now;
        if(roll.scrollTop+roll.clientHeight>=roll.scrollHeight-1){updatePause(true);return;}
      }
      frame=requestAnimationFrame(tick);
    }
    toggle.addEventListener('click',()=>updatePause(!paused));
    for(const event of ['pointerdown','wheel','keydown','focus'])roll.addEventListener(event,()=>updatePause(true),{passive:true});
    updatePause(settings.reducedMotion||window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function endingPage(page){
    if(state.screen!=='ending')return;
    move('ending',{endPage:Math.max(0,Math.min(page,records.epilogue.length))});
  }
  function endingView(){
    const i=state.endPage, cards=records.epilogue;
    if(i===cards.length)return creditsView();
    const card=cards[i], ending=records.endings[state.endingChoice], first=i===0, last=i===cards.length-1;
    const title=card.title?bil(card.title):word('ending');
    const voice=first?(ending?bil(ending.witness):word('end1')):last?word('end2'):bil(card.voice);
    const art=first&&ending?ending.plate:card.plate==='dawn'?'assets/scenes/dawn_ferry.webp':storyAsset(card.plate);
    const names=card.passengers?'<ul class="passenger-roll">'+card.passengers.map(([name,gesture])=>
      '<li><b>'+h(bil(name))+'</b>'+h((isZh()?'':' ')+bil(gesture))+'</li>').join('')+'</ul>':'';
    return '<section class="folio-layout epilogue21">'+shot(art,title)+
      '<div class="folio-leaf"><p class="section-kicker">'+h(word('wrap'))+'<span></span>'+(i+1)+' / '+cards.length+'</p><h1 tabindex="-1">'+h(title)+'</h1><p class="folio-voice">'+h(voice)+'</p>'+names+
      (first&&ending?'<div class="ending-keepsake">'+pic(ending.art,'keepsake-art')+'<b>'+h(bil(ending.title))+'</b></div>':'')+
      (last?storyLine('xiaoman',word('endQuote')):'')+'<div class="folio-actions">'+primary('advance',last?tw('Credits','製作名錄'):word('next'))+
      '<div class="folio-small">'+(i?textButton('previous',word('previous')):'')+(!last?textButton('skip-epilogue',tw('Skip to credits','跳至製作名錄')):'')+'</div></div></div></section>';
  }
  function openEnding(choice,origin){
    const earned=progress.journey.endingsAt;
    move('ending',{endPage:0,endingOrigin:origin,endingChoice:(choice&&earned[choice])?choice:records.latest(progress.journey)});
  }
  function journalView() {
    const n=state.journalRegion, done=stages.filter(s=>s.region===n&&win(s.id));
    const replay='<article class="journal-cover">'+pic(storyAsset('prologue-2'),'journal-cover-art')+
      '<div class="journal-invitation"><span class="eyebrow">'+h(word('prologue'))+'</span><h2>'+h(word('beat1'))+'</h2>'+
      button('watch-opening','replayOpening','secondary')+'</div></article>';
    const entries=done.map(s=>'<button class="list-entry" data-action="replay-stage" data-stage="'+s.id+'"><span><small>'+s.stage_id+'</small><strong>'+h(bil(s.title))+'</strong></span><span aria-hidden="true">›</span></button>').join('');
    const earned=Object.keys(progress.journey.endingsAt);
    const finale=earned.length>1?'<div class="buttonbar">'+earned.map(key=>
      chapterButton('watch-ending',bil(records.endings[key].title),'secondary','data-key="'+h(key)+'"')).join('')+'</div>':
      win(stages.length)?button('watch-ending','replayEnding','secondary'):'';
    return pageBlock(heading(word('journal'),word('archiveHint'))+replay+finale+
      regionPicker(n,'journal-region')+regionBanner(n)+(entries?'<div class="list-panel">'+entries+'</div>':'<p class="empty">'+h(word('noEntries'))+'</p>'),'journal-page');

  }
  const casts={C01:'aling',C02:'xiaoman',C03:'wendu',C04:'jiheng',C05:'mio',C06:'ren',C07:'fuyu'};
  function catalogEntries() {
    const roster=data.roster||{};
    if(state.collection==='props')return dict.props;
    if(state.collection==='gear')return (data.gear.items||[]).filter(it=>state.gearFilter==='all'||it.slot===state.gearFilter);
    const availableStage=id=>{
      const n=Number(String(id).slice(1));
      return validStage(n)&&(n===1||!!win(n)||!!win(n-1));
    };
    if(state.collection==='bosses')return (roster.bosses||[]).filter(it=>availableStage(it.stage));
    if(state.collection==='enemies'){
      const route=campaign.stages[nextContinue()-1],scene=window.SkiesEncounterCast?.scene(route.id);
      const local=new Set([scene?.lead]);
      for(const beat of route.events){
        if(beat.kind!=='formation')continue;
        for(const id of [beat.actor,...(beat.supportActors||[]),beat.independentSupport]){
          if(id)local.add(scene?.appearance(id));
        }
      }
      const crew=(roster.regularEnemies||[]).filter(it=>local.has(it.id)||
        (it.stage?availableStage(it.stage):(it.scheduledStages||[]).some(availableStage)));
      return [...crew.filter(it=>it.id===scene?.lead),...crew.filter(it=>it.id!==scene?.lead&&local.has(it.id)),
        ...crew.filter(it=>it.stage&&!local.has(it.id)),...crew.filter(it=>!it.stage&&!local.has(it.id))];
    }
    return roster.cast||[];
  }
  function catalogArt(it,detail) {
    if(state.collection==='props'){
      const still=imageUrl('modelRenders',it.id)||'assets/blender/'+it.id+'.png';
      return detail && !settings.reducedMotion ? still.replace(/\.png$/,'_turntable.png') : still;
    }
    return state.collection==='folks'?imageUrl('cast',casts[it.id]):imageUrl(state.collection,it.id);
  }
  function categoryChips(values,active,action) {
    return '<div class="shelf">'+values.map(v=>'<button class="chip" data-action="'+action+'" data-key="'+h(v)+'" aria-pressed="'+String(v===active)+'">'+h(word(v))+'</button>').join('')+'</div>';
  }
  function catalogDetail(item,armoryControls='') {
    const attrs=[];
    if(state.collection==='props'){
      attrs.push([word('appears'),item.firstStage],['',bil(item.description)]);
    }else if(state.collection==='gear'){
      attrs.push([word('appears'),item.firstStage],[word('benefit'),localMetadata(item,'benefit')],[word('tradeoff'),localMetadata(item,'tradeoff')],[word('pairing'),localMetadata(item,'synergy')]);
    }else if(state.collection==='folks'){
      const role=localMetadata(item,'role')||(dict.roles[item.id]||[])[isZh()?1:0]||'';attrs.push(['',role]);
    }else{
      if(state.collection==='enemies'){
        const scene=item.stage&&window.SkiesEncounterCast?.scene(item.stage);
        if(scene)attrs.push([tw('On this route','在這條航線上'),bil(scene.reason)]);
        attrs.push([word('folklore'),localMetadata(item,'folklore')]);
      }
      const passage=window.SkiesEncounterCast?.passage(item.base||item.id);
      if(passage)attrs.push([tw('Harbour register','港口簿記'),tw(...passage)]);
      const first=item.stage||((item.scheduledStages||[])[0]);
      if(first&&state.collection==='enemies'){
        if(item.stage)attrs.push([tw('Lead patrol','當關巡隊'),item.stage]);
        else attrs.push([tw('Field guide','圖鑑'),tw('Folklore species','精怪原型')]);
      }else if(first)attrs.push([word('appears'),first]);
      attrs.push([word('tell'),localMetadata(item,'tell')],[word('counter'),localMetadata(item,'counter')]);
    }
    return '<div class="paper catalog-detail">'+pic(catalogArt(item,true),'art')+'<div><span class="eyebrow">'+h(state.collection==='props'?word('props'):item.id)+'</span><h2>'+h(bil(item))+'</h2>'+attrs.filter(a=>a[1]).map(([k,v])=>'<p class="small">'+(k?'<b>'+h(k)+'</b> · ':'')+h(v)+'</p>').join('')+'<div class="buttonbar">'+armoryControls+button('close-item','goBack','pale')+'</div></div></div>';
  }
  function collectionView() {
    const entries=catalogEntries(),active=entries.find(x=>x.id===state.detail);
    const categories=['folks','enemies','bosses','gear','props'],slots=['all','weapon','modifier','companion','relic'];
    const guide=state.collectionOrigin==='archive';
    const note=['enemies','bosses'].includes(state.collection)?tw('Clear routes to discover more spirits and read their tells.','沿航線通關，即可查閱更多精怪與牠們的出招動作。'):word('collectionHint');
    return pageBlock((guide?textButton('archive',word('backArchive')):'')+heading(guide?tw('Spirit Guide','精怪圖鑑'):word('collection'),note)+categoryChips(categories,state.collection,'category')+
      (state.collection==='gear'?categoryChips(slots,state.gearFilter,'slot'):'')+
      (active?catalogDetail(active):'')+'<div class="catalog">'+entries.map(it=>'<button data-action="item" data-key="'+h(it.id)+'" aria-label="'+h(bil(it))+'">'+pic(catalogArt(it,false),'art catalog-image')+'<b>'+h(bil(it))+'</b></button>').join('')+'</div>');
  }
  function armoryView() {
    const slots=['all','weapon','modifier','companion','relic','practices'],a=progress.armory;
    const entries=catalogEntries(),active=entries.find(x=>x.id===state.detail);
    const status=it=>a.slots[it.slot]===it.id?word('fitted'):a.owned.includes(it.id)?word('inArmory'):word('findIn')+' '+it.firstStage;
    const prepared=Object.values(a.slots).filter(Boolean).map(id=>{
      const it=gearByID.get(id);
      return '<button data-action="inspect-fitted" data-key="'+h(id)+'">'+pic(catalogArt(it,false),'art')+'<span>'+h(bil(it))+'</span></button>';
    }).join('');
    const practiceLabel=a.practice?bil(gear.practices[a.practice]):word('noPractice');
    const learned=Object.keys(gear.practices).filter(id=>progress.wins[id]?.clear).length;
    const prep='<section class="armory-kit"><div><h2>'+h(word('nextLoadout'))+'</h2><span>'+a.owned.length+' / '+gearByID.size+'</span></div><div class="armory-fitted">'+prepared+'</div>'+
      (learned?'<button class="kit-practice" data-action="slot" data-key="practices">'+h(word('discipline'))+' · '+h(practiceLabel)+'</button>':'')+'</section>';
    let shelf='';
    if(state.gearFilter==='practices'){
      shelf='<div class="practice-list">'+Object.entries(gear.practices).map(([id,detail])=>{
        const known=!!progress.wins[id]?.clear,selected=a.practice===id;
        const control=known?chapterButton('fit-practice',word(selected?'restPractice':'preparePractice'),selected?'pale':'secondary','data-key="'+(selected?'none':id)+'"'):'';
        return '<article class="practice-row"><div><small>'+h(known?word(selected?'fitted':'learned'):word('clearToLearn')+' '+id)+'</small><h2>'+h(bil(detail))+'</h2><p>'+h(bil(detail.effect))+'</p></div>'+control+'</article>';
      }).join('')+'</div>';
    }else if(active){
      const selected=a.slots[active.slot]===active.id,owned=a.owned.includes(active.id);
      let control='';
      if(owned&&!selected)control=chapterButton('fit-gear',word('prepareGear'),'secondary','data-key="'+active.id+'"');
      else if(selected && active.id!=='G01')control=chapterButton('unfit-gear',word('removeGear'),'secondary','data-key="'+active.id+'"');
      shelf=catalogDetail(active,control);
      if(active.slot==='weapon'){
        const label=tw('Firing pattern','射擊軌跡');
        shelf+='<figure class="armory-range"><figcaption>'+h(label)+'</figcaption><canvas width="300" height="146" data-weapon="'+h(active.id)+'" role="img" aria-label="'+h(label+' · '+bil(active))+'"></canvas></figure>';
      }
    }else{
      // Put what the player can use first; retain the original catalogue order inside each group.
      const order=it=>a.slots[it.slot]===it.id?0:a.owned.includes(it.id)?1:2;
      shelf='<div class="catalog">'+[...entries].sort((x,y)=>order(x)-order(y)).map(it=>{
        const quick=a.owned.includes(it.id)&&a.slots[it.slot]!==it.id;
        return '<div class="armory-entry"><button data-action="item" data-key="'+h(it.id)+'" class="armory-item">'+
          pic(catalogArt(it,false),'art catalog-image')+'<b>'+h(bil(it))+'</b><small>'+h(status(it))+'</small></button>'+
          (quick?'<button class="armory-quick-fit" data-action="quick-fit" data-key="'+h(it.id)+'" aria-label="'+h(word('prepareGear')+' · '+bil(it))+'">'+h(word('prepareGear'))+'</button>':'')+'</div>';
      }).join('')+'</div>';
    }
    return pageBlock(heading(word('armory'),word('armoryHint'))+prep+categoryChips(slots,state.gearFilter,'slot')+shelf,'armory-page');
  }
  function galleryView(){
    const finished=stages.filter(s=>win(s.id));
    const opening={key:'landing',title:word('landingArt'),url:'assets/brand/title-portrait.jpg'};
    const paintings=[opening];
    if(progress.openingDiscovered){
      for(let i=1;i<=3;i++)paintings.push({key:'opening-'+i,title:word('beat'+i),url:storyAsset('prologue-'+i)});
    }
    for(const s of finished){
      paintings.push({key:s.stage_id,title:s.stage_id+' · '+bil(s.title),url:chapterImage(s.id),
        after:bridgeImage(s.id),aftermath:bil(s.bridge.last_frame)});
    }
    if(win(stages.length))paintings.push({key:'ending',title:word('ending'),url:storyAsset('epilogue')});
    for(const key of Object.keys(progress.journey.endingsAt)){
      const memory=records.endings[key];
      paintings.push({key,title:bil(memory.title),url:memory.plate,ending:key});
    }
    const selected=paintings.find(p=>p.key===state.galleryPlate);
    if(selected){
      const end=selected.ending?button('watch-ending','replayEnding','secondary','data-key="'+selected.ending+'"'):
        selected.key==='ending'?button('watch-ending','replayEnding','secondary'):'';
      return pageBlock('<button type="button" class="gallery-back" data-action="close-art">'+h(word('backGallery'))+'</button>'+
        heading(selected.title)+'<figure class="gallery-plate">'+pic(selected.url,'gallery-original',selected.title)+'</figure>'+
        (selected.after?'<figure class="gallery-plate">'+pic(selected.after,'gallery-original',selected.aftermath)+
          '<figcaption>'+h(selected.aftermath)+'</figcaption></figure>':'')+end,'gallery-page');
    }
    return pageBlock(textButton('archive',word('backArchive'))+heading(word('gallery'),word('galleryHint'))+
      '<div class="gallery-tools">'+button('collection','collection','secondary')+
      (win(stages.length)?button('watch-ending','replayEnding','secondary'):'')+'</div>'+
      '<div class="gallery-grid">'+paintings.map(art=>'<button type="button" class="gallery-print" data-action="open-art" data-key="'+
        h(art.key)+'"><img loading="lazy" decoding="async" src="'+h(art.url)+'" alt=""><span>'+h(art.title)+'</span></button>').join('')+'</div>','gallery-page');
  }
  function howToView(){
    const cue=(img,title,body)=>'<li>'+pic(img,'flight-tip-art')+'<div><h2>'+h(word(title))+'</h2><p>'+h(word(body))+'</p></div></li>';
    const signs=[
      ['escort',tw('Fly alongside','並肩護送'),tw('Stay close as the marked object moves.','跟著標記移動，別離得太遠。')],
      ['relay',tw('Trace the signs','依序穿行'),tw('Cross the lit signs in order.','依序穿過亮起的航標。')],
      ['cut',tw('Cut the source','瞄準信物'),tw('Line up below the marked source and let your sword fire.','飛到標記下方，用劍芒擊中目標。')],
      ['cross',tw('Time the crossing','伺機穿關'),tw('Wait for the gate to open, then fly through.','等關口打開，再御劍穿過。')],
      ['shelter',tw('Stay under cover','隨蔭而行'),tw('Follow the moving shelter until the sign fills.','留在移動的遮蔽處，直到航標蓄滿。')],
      ['fork',tw('Choose a reward','選一份補給'),tw('Take the shield for a ward or the feather for Phoenix charge.','取護符可護身，取鳳羽可為鳳鳴蓄力。')]
    ];
    const signals='<details class="signs-guide"><summary>'+h(tw('Flight signs','沿途航標'))+'</summary><ul>'+
      signs.map(([key,title,body])=>'<li>'+pic('assets/route17/'+key+'.png','sign-emblem')+'<div><b>'+h(title)+'</b><p>'+h(body)+'</p></div></li>').join('')+'</ul></details>';
    return pageBlock(heading(word('howTo'))+'<ul class="flight-tips">'+
      cue(imageUrl('cast','aling'),'steerTitle','steerTip')+
      cue('assets/quest10/S01.png','goalTitle','goalTip')+
      cue(imageUrl('gear','G01'),'equipTitle','equipTip')+
      cue(imageUrl('bosses','B17'),'readTitle','readTip')+
      '</ul>'+signals+'<div class="buttonbar">'+button('armory','armory','secondary')+button('settings','settings','secondary')+'</div>','tips-page');
  }
  function optionLine(label,desc,action,val,pressed) {
    return '<div class="info-row"><div><b>'+h(label)+'</b>'+(desc?'<p>'+h(desc)+'</p>':'')+'</div><button class="onoff" data-action="'+h(action)+'" '+(typeof pressed==='boolean'?'aria-pressed="'+pressed+'"':'')+' aria-label="'+h(label+' · '+val)+'">'+h(val)+'</button></div>';
  }
  function immortalSetting() {
    return optionLine(tw('Immortal Cultivator','登仙境'),tw('Hard mode for campaign and guardian challenges. One hull point and shorter gaps between volleys.','主線與守關試煉的困難模式。體力只有一點，敵方彈幕間隔更短。'),'setting-immortal',word(settings.immortal?'on':'off'),settings.immortal);
  }
  function volumeLine(key,label) {
    const id='mix-'+key, value=settings[key];
    return '<div class="info-row volume-row"><label for="'+id+'">'+h(label)+'</label>'+
      '<div><input type="range" id="'+id+'" data-mix="'+key+'" min="0" max="100" step="1" value="'+value+'" aria-valuetext="'+value+'%">'+
      '<span aria-hidden="true" class="volume-value">'+value+'%</span></div></div>';
  }
  function privacyView() {
    const label=tw('Privacy policy','隱私權政策');
    return pageBlock('<iframe class="privacy-document" src="privacy.html#'+settings.locale+'" title="'+h(label)+'"></iframe>'+
      textButton('privacy-back',word('goBack')),'policy-page');
  }
  function settingsView() {
    const toggle=(k,label,desc)=>optionLine(word(label),word(desc),'setting-'+k,word(settings[k]?'on':'off'),settings[k]);
    return pageBlock(heading(word('settings'))+'<div class="settings-body"><section class="group"><h2>'+h(word('options'))+'</h2>'+
      optionLine(word('language'),'', 'language',isZh()?'繁體中文':'English')+toggle('sound','sound','music')+
      volumeLine('musicVolume',tw('Music volume','配樂音量'))+volumeLine('effectsVolume',tw('Effects volume','音效音量'))+
      (insideNative?toggle('haptics','haptics','hapticsHint'):'')+toggle('scrollTerrain','terrain','terrainHint')+toggle('reducedMotion','motion','motionHint')+toggle('reducedFlash','flash','flashHint')+toggle('assist','assist','assistHint')+immortalSetting()+
      '</section><section class="group"><h2>'+h(word('record'))+'</h2><p class="faint small">'+h(word(storageWarning?'sessionOnly':'saved'))+'</p><div class="buttonbar">'+button('new-run','newRun','secondary')+'</div><p class="small faint">'+h(word('newRunHint'))+'</p></section>'+
      '<div class="buttonbar"><a class="btn secondary" data-policy href="privacy.html#'+settings.locale+'">'+h(tw('Privacy policy','隱私權政策'))+'</a>'+button('back-settings','goBack','secondary')+'</div></div>');
  }
  function hasCheckpoint(){return progress.openingPage!==null||progress.introSeen||winCount()>0||progress.runEpoch>0;}
  function startFromBeginning(){
    if(!hasCheckpoint()){openIntro(true);return;}
    state.modal='restart';state.modalTrigger='new-run';paint(true);
  }
  function confirmRestart(){
    saveProgress(p=>{
      p.runEpoch=Math.max(Date.now(),p.touched+1,p.runEpoch+1);
      p.lastStage=1;p.introSeen=false;p.openingPage=null;p.runClears=[];p.r6Defeats=0;
    });
    state.result=null;state.stage=1;state.region=1;
    openIntro(true);
  }
  function closeModal(){
    const trigger=state.modalTrigger;
    state.modal=null;state.modalTrigger=null;paint(true);
    if(trigger)app.querySelector('[data-action="'+trigger+'"]')?.focus({preventScroll:true});
  }
  function modalView() {
    if(state.modal==='restart')return '<div class="dialog-back"><section class="dialog-box restart-dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title" aria-describedby="restart-explain"><h2 id="dialog-title">'+h(word('restartTitle'))+'</h2><p id="restart-explain">'+h(word('restartExplain'))+'</p><div class="btnrow">'+button('cancel-modal','cancel','pale')+button('confirm-restart','newRun','primary')+'</div></section></div>';
    return '';
  }
  const screens={home:homeView,archive:archiveView,challenges:dispatchView,challengeResult:challengeResultView,intro:introBody,routes:routeView,brief:storyView,result:resultView,ending:endingView,journal:journalView,collection:collectionView,gallery:galleryView,armory:armoryView,help:howToView,privacy:privacyView,settings:settingsView};
  function paint(retainScroll=false) {
    if(state.screen==='flight')return;
    const savedY=retainScroll ? (window.scrollY||0) : 0;
    const current=document.activeElement;
    const focusKeys=retainScroll && current && current.matches('button[data-action]')?
      ['action','stage','region','key'].map(key=>[key,current.dataset[key]]).filter(([,value])=>value!==undefined):null;
    const pagePart=state.screen==='intro'?state.introPage:state.screen==='ending'?state.endPage:
      state.screen==='brief'?[state.stage,state.storyMode,state.storyPage].join('-'):'';
    const folioPage=state.screen+'/'+pagePart;
    if(!retainScroll && app.dataset.screen!=='flight' && app.dataset.screen!=='boot' && app.dataset.folioPage!==folioPage){
      SkiesStaging.turnPage(app,settings.reducedMotion);
    } else if(!retainScroll)SkiesStaging.discardPage();
    app.dataset.folioPage=folioPage;
    app.dataset.screen=state.screen;app.innerHTML=chrome()+(screens[state.screen]?screens[state.screen]():'')+modalView();
    if(state.screen==='ending'&&state.endPage===records.epilogue.length)startCreditRoll();
    const rangeCanvas=state.screen==='armory'&&app.querySelector('.armory-range canvas');
    if(rangeCanvas&&prepareEngine())SkiesArmoryRange.mount(rangeCanvas,settings.reducedMotion||matchMedia('(prefers-reduced-motion: reduce)').matches);
    if(state.note&&state.screen==='brief'){const paper=app.querySelector('.story-paper-new');if(paper){const e=document.createElement('p');e.className='status warning';e.textContent=state.note;paper.prepend(e);}}
    window.scrollTo(0,savedY);
    if(state.modal){
      const dialog=app.querySelector('.dialog-box');const first=dialog&&dialog.querySelector('button');if(first)first.focus({preventScroll:true});
    }else if(focusKeys){
      const matched=[...app.querySelectorAll('button[data-action]')].find(el=>focusKeys.every(([k,v])=>el.dataset[k]===v));
      if(matched)matched.focus({preventScroll:true});
    }
  }
  function advance() {
    if(state.screen==='intro'){advanceOpening();return;}
    if(state.screen==='brief'){
      if(state.storyMode==='play'){
        if(hasOpeningCards(state.stage)&&state.storyPage===0){state.storyPage=1;paint();app.querySelector('h1')?.focus({preventScroll:true});}
        else startFlight(state.stage);
        return;
      }
      const end=2;
      if(state.storyPage<end){state.storyPage++;paint();}
      else move('journal');
    } else if(state.screen==='ending'){endingPage(state.endPage+1);}
  }
  function back() {
    if(state.modal){closeModal();return;}
    switch(state.screen){
      case 'challengeResult':move('challenges');break;
      case 'challenges':move('routes');break;
      case 'flight':if(flight&&flight.pause)flight.pause();break;
      case 'privacy':move('settings');break;
      case 'settings':move(state.lastHome&&screens[state.lastHome]?state.lastHome:'home');break;
      case 'brief':if(state.storyPage>0){state.storyPage--;paint();}else move(state.storyMode==='replay'?'journal':'routes',{region:stage(state.stage).region});break;
      case 'ending':if(state.endPage)endingPage(state.endPage-1);else move(state.endingOrigin);break;
      case 'gallery':if(state.galleryPlate){state.galleryPlate=null;paint();}else move('archive');break;
      case 'collection':if(state.detail){state.detail=null;paint();}else move(state.collectionOrigin);break;
      case 'armory':if(state.detail){state.detail=null;paint();}else move(state.armoryOrigin==='result'&&state.result?'result':'home');break;
      case 'intro':
        if(state.introPage>0)setOpeningPage(state.introPage-1);
        else move(state.replayOrigin);
        break;
      default:move('home');
    }
  }
  function openSettings() {
    if(state.screen==='settings')return;
    state.lastHome=state.screen;move('settings');
  }
  function setMixerVolume(event) {
    const slider=event.target, key=slider.dataset?.mix;
    if (!volumeKeys.includes(key) || !Number.isFinite(slider.valueAsNumber)) return;
    const value=slider.valueAsNumber;
    settings[key]=value;
    slider.setAttribute('aria-valuetext',value+'%');
    slider.parentElement.querySelector('.volume-value').textContent=value+'%';
    window.SkiesFlight?.setAudioLevels?.(settings.musicVolume/100,settings.effectsVolume/100);
    if (key === 'musicVolume') syncMenuMusic();
    if (event.type==='change') write(SETTINGS_KEY,settings);
  }
  app.addEventListener('input',setMixerVolume);
  app.addEventListener('change',setMixerVolume);
  app.addEventListener('click',(event)=>{
    if(event.target.closest?.('a[data-policy]')){event.preventDefault();move('privacy');return;}
    const element=event.target.closest && event.target.closest('button[data-action]');
    if(!element||element.disabled||!app.contains(element))return;
    if(state.modal&&!element.closest('.dialog-box'))return;
    const action=element.dataset.action,n=Number(element.dataset.stage),r=Number(element.dataset.region),k=element.dataset.key;
    switch(action){
      case 'home':move('home');break;
      case 'return-ending':if(state.screen==='ending'&&['gallery','journal'].includes(state.endingOrigin))move(state.endingOrigin);break;
      case 'return-result':if(state.screen==='armory'&&state.armoryOrigin==='result'&&state.result)move('result');break;
      case 'language':switchLang();break;
      case 'settings':openSettings();break;
      case 'back-settings':back();break;
      case 'privacy-back':move('settings');break;
      case 'continue':
        if(journeyComplete())openEnding(null,'home');
        else if(!progress.introSeen&&winCount()===0)openIntro(true);
        else selectStage(nextContinue());
        break;
      case 'new-run':startFromBeginning();break;
      case 'confirm-restart':if(state.modal==='restart')confirmRestart();break;
      case 'routes':move('routes',{region:state.screen==='result'?stage(state.stage).region:stage(nextContinue()).region});break;
      case 'view-board':if(state.screen==='challenges')void openLeaderboard(element,false);break;
      case 'share-circuit':if(state.screen==='challengeResult')void openLeaderboard(element,true);break;
      case 'challenges':move('challenges');break;
      case 'dispatch-launch':
      case 'dispatch-retry':{
        const retry=action==='dispatch-retry';
        if(retry?state.screen!=='challengeResult'||state.challengeRun?.kind!=='daily':state.screen!=='challenges')break;
        const today=dispatch.localDate(), day=retry?state.challengeRun.day:state.dispatchDay;
        const stageNumber=retry?state.challengeRun.stage:state.dispatchStage;
        if(day!==today||!dispatch.dailyRoutes(progress.wins,today).includes(stageNumber)){move('challenges');break;}
        startFlight(stageNumber,dispatch.daily(today,stageNumber));break;
      }
      case 'count-again':case 'circuit-launch':case 'rush-launch':case 'circuit-retry':{
        const retry=action==='circuit-retry';
        if(action==='count-again'){
          if(!['ending','home'].includes(state.screen))break;
        }else if(retry?(state.screen!=='challengeResult'||state.challengeRun?.kind!=='circuit'):state.screen!=='challenges')break;
        const region=retry?state.challengeRun.region:action==='rush-launch'?state.rushRegion:0;
        if(!Number.isInteger(region)||!win(region?region*6:48)?.clear)break;
        const immortal=retry?state.challengeRun.immortal:settings.immortal;
        const run=dispatch.circuitLeg(0,0,region,immortal);
        if(run)startFlight(run.stage,run);
        break;
      }
      case 'circuit-next':{
        const previous=state.challengeRun, receipt=state.challengeScore;
        if(state.screen!=='challengeResult'||previous?.kind!=='circuit'||!receipt?.cleared)break;
        const hull=previous.region?receipt.hp:3;
        const run=dispatch.circuitLeg(previous.leg+1,previous.score+receipt.score,previous.region,previous.immortal,hull);
        if(run)startFlight(run.stage,run);
        break;
      }
      case 'region':if(r>=1&&r<=regionCount)move('routes',{region:r});break;
      case 'select-stage':selectStage(n);break;
      case 'retry-assist':
        if(state.screen==='result'&&state.result&&!state.result.clear&&!settings.assist){
          changeSettings({assist:true},false);startFlight(state.stage);
        }
        break;
      case 'start-stage':case 'retry':startFlight(state.stage);break;
      case 'skip-epilogue':endingPage(records.epilogue.length);break;
      case 'skip-opening':leaveOpening();break;
      case 'watch-opening':openIntro();break;
      case 'advance':advance();break;
      case 'previous':back();break;
      case 'next-stage':case 'next-briefing':{
        if(state.screen!=='result'||!state.result?.clear)break;
        const target=stage(state.stage).bridge.to_stage;
        if(!validStage(target)){openEnding(state.result.ending,'result');break;}
        selectStage(target);break;
      }
      case 'journal':move('journal',{journalRegion:Math.min(regionCount,stage(nextContinue()).region)});break;
      case 'journal-region':if(r>=1&&r<=regionCount)move('journal',{journalRegion:r});break;
      case 'replay-stage':if(validStage(n)&&win(n))move('brief',{stage:n,storyMode:'replay',storyPage:0});break;
      case 'watch-ending':if(win(stages.length))openEnding(k,state.screen);break;
      case 'archive':move('archive');break;
      case 'gallery':move('gallery',{galleryPlate:null});break;
      case 'open-art':if(state.screen==='gallery'){state.galleryPlate=k;paint();app.querySelector('h1')?.focus({preventScroll:true});}break;
      case 'close-art':{const key=state.galleryPlate;state.galleryPlate=null;paint();app.querySelector('[data-action="open-art"][data-key="'+key+'"]')?.focus();break;}
      case 'how-to':move('help');break;
      case 'armory':move('armory',{armoryOrigin:state.screen,collection:'gear',gearFilter:'all',detail:null});break;
      case 'inspect-fitted':if(state.screen==='armory'&&progress.armory.owned.includes(k))move('armory',{gearFilter:'all',detail:k});break;
      case 'quick-fit':case 'fit-gear':case 'unfit-gear':{
        if(state.screen!=='armory'||(action!=='quick-fit'&&state.detail!==k)||!progress.armory.owned.includes(k)||!gearByID.has(k))break;
        const slot=gearByID.get(k).slot,remove=action==='unfit-gear';
        saveProgress(p=>{
          if(!remove || p.armory.slots[slot]===k)gear.fit(p.armory,slot,remove?(slot==='weapon'?'G01':null):k);
        });
        paint(true);
        if(action==='quick-fit')app.querySelector('[data-action="item"][data-key="'+k+'"]')?.focus({preventScroll:true});
        announce(word('loadoutSaved'));break;
      }
      case 'fit-practice':
        if(state.screen==='armory'&&state.gearFilter==='practices'){
          saveProgress(p=>gear.fitPractice(p.armory,k==='none'?null:k,p.wins));paint(true);announce(word('loadoutSaved'));
        }
        break;
      case 'collection':case 'spirit-guide':move('collection',{collection:action==='spirit-guide'?'enemies':'folks',collectionOrigin:state.screen,detail:null});break;
      case 'category':if(['gear','folks','bosses','enemies','props'].includes(k))move('collection',{collection:k,detail:null});break;
      case 'slot':if(['all','weapon','modifier','companion','relic'].includes(k)||(k==='practices'&&state.screen==='armory'))move(state.screen==='armory'?'armory':'collection',{gearFilter:k,detail:null});break;
      case 'item':if(catalogEntries().some(i=>i.id===k)){state.detail=k;paint();}break;
      case 'close-item':state.detail=null;paint();break;
      case 'cancel-modal':closeModal();break;
      default:if(action.startsWith('setting-')){const key=action.slice(8);if(settingFlags.includes(key))changeSettings({[key]:!settings[key]});}
    }
  });
  window.addEventListener('keydown',e=>{
    if(state.screen==='flight')return;
    if(e.key==='Escape'){e.preventDefault();back();}
    if(state.modal&&e.key==='Tab'){
      const choices=[...app.querySelectorAll('.dialog-box button')],i=choices.indexOf(document.activeElement);
      if(choices.length&&((e.shiftKey&&i<=0)||(!e.shiftKey&&i===choices.length-1))){e.preventDefault();choices[e.shiftKey?choices.length-1:0].focus();}
    }
  });
  app.addEventListener('change',event=>{
    if(state.screen!=='challenges')return;
    if(event.target.id==='dispatch-route')state.dispatchStage=Number(event.target.value);
    else if(event.target.id==='rush-region')state.rushRegion=Number(event.target.value);
    else return;
    const id=event.target.id;
    paint(true);document.getElementById(id)?.focus({preventScroll:true});
  });
  window.addEventListener('storage',e=>{
    if(e.key===dispatch.key){
      const fromDisk=dispatch.merge(null,read(dispatch.key));
      dispatchLog=dispatch.merge(dispatchLog,fromDisk);
      if(JSON.stringify(dispatchLog)!==JSON.stringify(fromDisk))write(dispatch.key,dispatchLog);
      if(state.screen==='challenges'||state.screen==='challengeResult')paint(true);
    }
    if(e.key===PROGRESS_KEY){
      const stored=cleanProgress(read(PROGRESS_KEY));
      const merged=mergeProgress(progress,stored);
      const missing=Object.entries(merged.wins).some(([k,w])=>{
        const v=stored.wins[k];
        return !v || (w.formations&&!v.formations) || (w.noHit&&!v.noHit) || w.score>v.score;
      });
      const newJourney=merged.runEpoch>progress.runEpoch;
      progress=merged;
      if(newJourney&&['flight','intro','result','brief'].includes(state.screen))move('home');
      const missingRun=merged.runEpoch>stored.runEpoch||merged.r6Defeats!==stored.r6Defeats||merged.runClears.some(k=>!stored.runClears.includes(k));
      const missingJourney=JSON.stringify(merged.journey)!==JSON.stringify(stored.journey);
      if(missing || missingRun || missingJourney || merged.openingPage!==stored.openingPage || JSON.stringify(merged.armory)!==JSON.stringify(stored.armory) || (merged.introSeen&&!stored.introSeen) || (merged.openingDiscovered&&!stored.openingDiscovered))write(PROGRESS_KEY,merged);
      if(state.screen!=='flight')paint(true);
    }
    if(e.key===SETTINGS_KEY){settings=readSettings();applySettings();if(flight&&flight.setLocale)flight.setLocale(settings.locale);if(flight&&flight.setSettings)flight.setSettings(settings);if(state.screen!=='flight')paint(true);}
  });
  function inactive(){if(flight&&typeof flight.pause==='function')flight.pause();if(window.SkiesFlight&&SkiesFlight.stopCue)SkiesFlight.stopCue();}
  window.addEventListener('skies:lifecycle',e=>{nativeActive=e.detail?.active!==false;if(!nativeActive)inactive();syncMenuMusic();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)inactive();syncMenuMusic();});
  window.addEventListener('pagehide',()=>{inactive();window.SkiesMenuScore?.set(false,false);});
  window.addEventListener('pageshow',syncMenuMusic);
  applySettings();
  if(!dict||!stages.length||!regionData.length){
    app.dataset.screen='error';app.innerHTML='<div class="boot-screen"><h1>Jade Crown</h1><p>'+h(word('failLoad')||'The local game data could not be loaded.')+'</p><button class="btn" id="reload-local">'+h(word('reload')||'Reload')+'</button></div>';
    document.getElementById('reload-local').onclick=()=>location.reload();
  }else{
    state.region=stage(nextContinue()).region;
    move('home');
  }
}());
