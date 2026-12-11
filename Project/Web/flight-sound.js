/* Short acoustic weapon attacks and a bank-sensitive air layer. All samples are bundled. */
(function(global) {
  'use strict';
  const instruments={G01:'bow',G02:'fan',G03:'thread',G04:'drum',G05:'chakram',G06:'brush',G33:'shears',G34:'clapper'};
  const strength={bow:.21,fan:.30,thread:.15,drum:.40,chakram:.32,brush:.30,shears:.28,clapper:.26};
  const tuning=[1,.977,1.034,.991,1.017,1.009,.968];
  // The hit follows the stage spirit's painted tool or garment.
  const bronzeBodies=new Set(['E04','E05','E11','E13','E18','E19']);
  const silkBodies=new Set(['E03','E07','E12','E15','E16','E17','E23','E24']);
  function material(kind){
    if(bronzeBodies.has(kind))return 'bronze';
    return silkBodies.has(kind)?'silk':'lacquer';
  }
  function isRhythmSlot(slot){return slot.listening===true||slot.pattern==='restBeat';}
  const feedbackLevel={gearClasp:.60,wardLift:.53,wardBreak:.63,featherLift:.53};
  let context, channels;
  const levels={music:1,effects:1};
  function setLevels(music,effects){
    for(const [name,value] of Object.entries({music,effects})){
      if(!Number.isFinite(value))continue;
      levels[name]=Math.max(0,Math.min(1,value));
      if(channels)channels[name].gain.setTargetAtTime(levels[name],context.currentTime,.012);
    }
  }
  // Briefly clear space for an important audible combat cue, independently of the user's music fader.
  function clearForCue(){
    if(!channels||!levels.effects)return;
    const gain=channels.battle.gain,now=context.currentTime;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(.72,now,.018);
    gain.setTargetAtTime(1,now+.19,.095);
  }
  function readBuffer(url,ctx,signal){
    return new Promise((resolve,reject)=>{
      if(signal?.aborted){reject(new Error('Flight has ended'));return;}
      const request=new XMLHttpRequest();
      const cancel=()=>request.abort();
      const cleanup=()=>signal?.removeEventListener('abort',cancel);
      request.open('GET',url,true);request.responseType='arraybuffer';request.timeout=15000;
      request.onload=()=>{
        cleanup();
        if(request.response?.byteLength&&(request.status===0||(request.status>=200&&request.status<300)))resolve(request.response);
        else reject(new Error('Unavailable local audio '+url));
      };
      request.onerror=request.ontimeout=request.onabort=()=>{cleanup();reject(new Error('Cannot read local audio '+url));};
      signal?.addEventListener('abort',cancel,{once:true});
      request.send();
    }).then(bytes=>ctx.decodeAudioData(bytes));
  }
  const buffers=new Map();
  function unlock() {
    const Context=global.AudioContext||global.webkitAudioContext;
    if(!Context) return;
    try {
      context ||= new Context();
      if(!channels){
        const music=context.createGain(),effects=context.createGain(),battle=context.createGain();
        music.gain.value=levels.music;effects.gain.value=levels.effects;
        // The score and warnings meet only at the output. Keep short, coincident
        // seal/rider/volley transients inside digital headroom on phone speakers.
        const master=context.createGain();master.gain.value=.87;
        master.connect(context.destination);
        const limiter=context.createDynamicsCompressor?.();
        if(limiter){
          limiter.threshold.value=-4.5;limiter.knee.value=3;limiter.ratio.value=12;
          limiter.attack.value=.002;limiter.release.value=.070;limiter.connect(master);
        }
        music.connect(limiter||master);effects.connect(limiter||master);
        battle.connect(music);channels={context,music,effects,battle,master};
      }
      if(context.state==='suspended'||context.state==='interrupted') context.resume().catch(()=>{});
    } catch {}
  }
  function buffer(id) {
    if(buffers.has(id)) return buffers.get(id);
    const bank=global.SkiesFoleyBank;
    if(!context||!bank?.pcm[id]) return null;
    const bytes=atob(bank.pcm[id]), audio=context.createBuffer(1,bytes.length/2,bank.rate), channel=audio.getChannelData(0);
    for(let n=0;n<channel.length;n++){
      const sample=bytes.charCodeAt(n*2)|(bytes.charCodeAt(n*2+1)<<8);
      channel[n]=(sample>=32768?sample-65536:sample)/32768;
    }
    buffers.set(id,audio);return audio;
  }
  class FlightMix {
    constructor(){
      this.voices=new Set();this.volley=0;this.lastShot=-1;this.lastContact=-1;this.lastKill=-1;
      this.criticalUntil=-1;this.health=new Map();this.impacts=new Set();this.lastWindUpdate=-1;
      this.variation=new Map();this.lastFeedback=new Map();
    }
    open(){
      if(!context||context.state!=='running')return false;
      if(!this.bus){
        this.bus=context.createGain();this.bus.gain.value=.76;this.bus.connect(channels.effects);
      }
      return true;
    }
    play(id,level,pitch,x,t,priority=0){
      if(!this.open()||!levels.effects)return false;
      const sample=buffer(id);if(!sample)return false;
      if(this.voices.size>=5){
        // Never let a sustained volley steal the guardian's downbeat or a reward.
        const earlier=[...this.voices].find(node=>node.skiesPriority<priority);
        if(!earlier)return false;
        const now=context.currentTime;
        earlier.skiesGain.gain.setTargetAtTime(0,now,.003);
        try{earlier.stop(now+.014);}catch{}
        this.voices.delete(earlier);
      }
      const node=context.createBufferSource(), gain=context.createGain();
      node.buffer=sample;node.playbackRate.value=pitch;gain.gain.value=level;
      let pan;
      node.connect(gain);
      if(context.createStereoPanner){
        pan=context.createStereoPanner();pan.pan.value=Math.max(-.57,Math.min(.57,(x-195)/340));gain.connect(pan);pan.connect(this.bus);
      }else gain.connect(this.bus);
      node.skiesPriority=priority;node.skiesGain=gain;this.voices.add(node);
      node.onended=()=>{this.voices.delete(node);node.disconnect();gain.disconnect();pan?.disconnect();};
      node.start();return true;
    }
    feedback(id,x,t){
      if(!feedbackLevel[id]||!this.open())return false;
      if(t-(this.lastFeedback.get(id)??-1)>.12){
        this.lastFeedback.set(id,t);this.play(id,feedbackLevel[id],1,x,t,3);
      }
      return true;
    }
    bodySound(surface,finished,x,t,quiet){
      const type=surface+(finished?'Fall':'Tap'),n=this.variation.get(type)||0;
      this.variation.set(type,n+1);
      const id=type+(n%3+1);
      const level=(finished?.61:.52)*(quiet?.34:1);
      return this.play(id,level,tuning[Math.floor(n/3)%tuning.length],x,t,finished?2:1);
    }
    windLevel(s){
      const intensity=Math.min(1,Math.abs(s.hero.lean||0)), shelter=s.boss ? .85 : 1;
      return {level:(.051+.037*intensity)*shelter,cutoff:650+620*intensity,rate:.89+.12*intensity};
    }
    air(s){
      if(s.t-this.lastWindUpdate<.10||!this.open())return;
      this.lastWindUpdate=s.t;const shape=this.windLevel(s),now=context.currentTime;
      if(!this.wind){
        const sample=buffer('wind');if(!sample)return;
        const node=context.createBufferSource(), filter=context.createBiquadFilter(), gain=context.createGain();
        node.buffer=sample;node.loop=true;filter.type='lowpass';filter.frequency.value=shape.cutoff;filter.Q.value=.30;gain.gain.value=0;
        node.connect(filter);filter.connect(gain);gain.connect(this.bus);node.start(0,s.t%sample.duration);
        this.wind={node,filter,gain};
      }
      const {node,gain,filter}=this.wind;
      gain.gain.setTargetAtTime(shape.level*(s.t<this.criticalUntil ? .52 : 1),now,.14);
      filter.frequency.setTargetAtTime(shape.cutoff,now,.19);node.playbackRate.setTargetAtTime(shape.rate,now,.22);
    }
    protect(t,seconds){this.criticalUntil=Math.max(this.criticalUntil,t+seconds);}
    tick(s,volley,allowed){
      if(!allowed||s.mode!=='playing'){
        this.volley=volley;return;
      }
      this.air(s);
      const quiet=s.t<this.criticalUntil;
      if(this.volley!==volley){
        this.volley=volley;const id=instruments[s.slots.weapon]||'bow';
        const interval=id==='thread' ? .165 : (s.actors.length ? .115 : .23);
        if(s.t-this.lastShot>=interval){
          this.lastShot=s.t;this.play(id,strength[id]*(quiet ? .31 : 1),tuning[volley%tuning.length],s.hero.x,s.t);
        }
      }
      let strike=null;
      for(const a of s.actors){
        if(!a.visible||a.dead)continue;
        let state=this.health.get(a.id);
        if(!state){state={hp:a.maxHp,slots:[],drums:[]};this.health.set(a.id,state);}
        if(a.hp<state.hp)strike={x:a.x,surface:material(a.sourceKind||a.kind)};
        state.hp=a.hp;
        for(let i=0;i<a.slots.length;i++){
          const slot=a.slots[i];
          const previous=state.slots[i]??slot.maxHp;
          // A broken seal already has its own shattering sample.
          if(slot.active&&slot.hp>0&&slot.hp<previous)strike={x:slot.x,surface:'bronze'};
          state.slots[i]=slot.hp;
          if(!slot.active||!isRhythmSlot(slot))continue;
          if(slot.count>(state.drums[i]??0)){
            state.drums[i]=slot.count;
            // The fourth pulse opens the mechanic. Its absence is the tell.
            if(slot.count%4)this.play('skinBeat',.84,[1,.95,1.06][slot.count%4-1],slot.x,s.t,4);
          }
        }
      }
      if(this.health.size>64){const live=new Set(s.actors.map(a=>a.id));for(const id of this.health.keys())if(!live.has(id))this.health.delete(id);}
      let shatter=null;
      for(const b of s.bursts){
        if(b.kind!=='spark'||this.impacts.has(b.id))continue;
        this.impacts.add(b.id);shatter=b;
      }
      if(this.impacts.size>48){const live=new Set(s.bursts.map(b=>b.id));for(const id of this.impacts)if(!live.has(id))this.impacts.delete(id);}
      if(shatter&&s.t-this.lastKill>.13){
        this.lastKill=s.t;this.bodySound(material(shatter.sourceKind),true,shatter.x,s.t,quiet);
      }else if(strike&&s.t-this.lastContact>.115&&s.t-this.lastKill>.085){
        this.lastContact=s.t;this.bodySound(strike.surface,false,strike.x,s.t,quiet);
      }
    }
    stop(){
      for(const node of this.voices)try{node.stop();}catch{}
      this.voices.clear();
      if(this.wind){
        const {node,filter,gain}=this.wind;node.stop();node.disconnect();filter.disconnect();gain.disconnect();this.wind=null;
      }
      this.lastWindUpdate=-1;
      if(this.bus){this.bus.disconnect();this.bus=null;}
    }
  }
  global.SkiesFlightSound={unlock,FlightMix,isRhythmSlot,graph:()=>channels,readBuffer,setLevels,levels,clearForCue};
})(window);
