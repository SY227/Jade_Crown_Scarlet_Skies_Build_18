"""Drive a normal S28 guardian encounter; verify the visible hint, withdrawal, save and Assist retry."""
from pathlib import Path
import json
import sys
sys.path.insert(0,str(Path(__file__).parent/"support"))
from webkit_driver import Game

web=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2])
locale=sys.argv[3]
progress={"version":1,"introSeen":True,"lastStage":28,"wins":{f"S{i:02}":{"clear":True,"score":100} for i in range(1,28)}}
game=Game(web,locale,False,True,{"version":1,"locale":locale,"sound":False,"assist":False},save=progress)
game.js('(()=>{'+(Path(__file__).parent/"support/flight_policy.js").read_text()+';return true})()')
game.js("""(()=>{Object.defineProperty(window.crypto,'getRandomValues',{configurable:true,value:arr=>{arr.fill(11);return arr}});return true})()""")
game.click('continue')
game.click('start-stage')
game.wait("SkiesFlight.active?.game && SkiesFlight.active.root?.dataset.ready==='true'",24)
assert game.js('SkiesFlight.active.game.snapshot().seed')==11
# Accelerate only fixed simulation ticks, preserving every normal combat and store event.
game.js("""(()=>{window.qaDriveUntil=threshold=>{
 const active=SkiesFlight.active.game;
 let s=active.snapshot(),from={...s.hero},to={...s.hero};
 let i=0;
 for(;i<60*240 && s.mode==='playing';i++){
   if(i%6===0){
     from={...s.hero};
     let aim=s;
     if(s.boss){
       const foe=s.actors.find(a=>a.boss),edge=(foe?.x??195)<195?363:27;
       aim={...s,boss:null,actors:[],markers:[{x:edge,y:641,r:15,active:true}],routeAction:null,drops:[]};
     }else if(s.routeAction?.points?.length){
       const a=s.routeAction;
       const point=a.points.find(p=>p.role==='ward')||a.points.find(p=>!['finish','next'].includes(p.role));
       if(point){
         const m={...point,id:a.id,active:true,destructible:point.role==='seal'};
         if(a.verb==='cross'&&!a.open)m.x+=(m.x<195?1:-1)*(point.r+38);
         aim={...s,markers:[m]};
       }
     }
     to=SkiesReviewPilot.choose(aim,'expert');
   }
   const k=(i%6+1)/6;
   s=active.step(1/60,{x:from.x+(to.x-from.x)*k,y:from.y+(to.y-from.y)*k});
   if(threshold && s.boss?.guidance?.secondsLeft<=threshold)break;
 }
 return {t:s.t,state:s.mode,remaining:s.boss?.guidance?.secondsLeft??null,reason:s.failureReason};
};return true})()""")
hint=game.js('qaDriveUntil(90)')
assert hint['remaining'] is not None,hint
game.wait("document.querySelector('.sf-objective.sf-guidance-active') && !!document.querySelector('.sf-goaltext')?.innerText.trim()")
initial=game.js("document.querySelector('.sf-goaltext').innerText")
warning=game.js('qaDriveUntil(14)')
assert warning['remaining'] is not None,warning
marker='Guardian leaves' if locale=='en' else '撤離'
game.wait("document.querySelector('.sf-goaltext')?.innerText.includes("+json.dumps(marker)+")")
countdown=game.js("document.querySelector('.sf-goaltext').innerText")
end=game.js('qaDriveUntil(0)')
assert end['reason']=='guardianEscaped',end
game.wait("document.querySelector('#app')?.dataset.screen==='result'")
message=game.js("document.querySelector('#app').innerText")
assert ('guardian withdrew' in message.lower() if locale=='en' else '守關者已撤離' in message),message
save=game.js("JSON.parse(SkiesNative.load('skies.progress.v1'))")
assert not save.get('wins',{}).get('S28',{}).get('clear'),save
game.click('retry-assist')
game.wait("SkiesFlight.active?.root?.dataset.ready==='true' && SkiesFlight.active.getSnapshot().stageId==='S28' && SkiesFlight.active.getSnapshot().assist",20)
assert not game.missing and not game.external and not game.js('window.__jsFaults')
out.write_text(json.dumps(dict(locale=locale,stage='S28',seed=11,scope='Player-facing WebKitGTK UI with accelerated normal simulation ticks and controlled seed. No health, outcome, gear or clock fields were set.',firstGuidance=initial,warning=countdown,expired=end,retryWithAssist=True,clearGranted=False,external=game.external,missing=game.missing,jsFaults=game.js('window.__jsFaults')),indent=2,ensure_ascii=False)+'\n')
print("Verified",locale,initial,countdown,end)
