"""Walk the two localized campaigns in the shipping WebKit view. Accelerate only simulation time."""
from pathlib import Path
import argparse
import hashlib
import json
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent/"support"))
from webkit_driver import Game

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('web', type=Path)
parser.add_argument('locale', choices=['en', 'zh-Hant'])
parser.add_argument('out', type=Path)
parser.add_argument('--assist', action='store_true', help='Play with the standard flight assist setting enabled.')
args = parser.parse_args()
web, locale, out = args.web.resolve(), args.locale, args.out
game = Game(web,locale,False,True,{'version':1,'locale':locale,'sound':False,'assist':args.assist,'reducedMotion':True},store_owned=False)
pilot = (Path(__file__).resolve().parent/'support/flight_policy.js').read_text()
def click(action):
    if not game.js("(()=>{const e=document.querySelector('[data-action="+action+"]');if(!e||e.disabled)return false;e.click();return true})()"):
        raise AssertionError(action+' unavailable on '+str(game.state()))
def screen(name):
    game.wait('document.querySelector("#app").dataset.screen==='+json.dumps(name),10)
def inject_pilot():
    game.js('(()=>{'+pilot+';return true})()')
def save():
    return game.js("JSON.parse(SkiesNative.load('skies.progress.v1'))")
def hashes():
    files=sorted(f for f in web.rglob("*") if f.is_file() and f.suffix.lower() in (".js",".css",".html"))
    return {f.relative_to(web).as_posix():hashlib.sha256(f.read_bytes()).hexdigest() for f in files}
def web_digest():
    digest=hashlib.sha256()
    count=0
    for f in sorted(web.rglob("*")):
        if not f.is_file():continue
        digest.update(f.relative_to(web).as_posix().encode("utf-8")+b"\0")
        digest.update(hashlib.sha256(f.read_bytes()).digest())
        count+=1
    return {"files":count,"digest":digest.hexdigest()}
report={'locale':locale,'assist':args.assist,'initialSHA256':hashes(),'initialWeb':web_digest(),'stageReports':[], 'scope':'Shipping gameplay in WebKitGTK. Menus and saves use the shipping Swift JS bootstrap with an offline host. No paid entitlement. Normal-speed touches are checked in separate receipts. Accelerated steering at the public fixed simulation ticks, no forced wins. Real device timings require iOS.'}
transport=[]
errors=[]
def snapshotMessages():
    transport.extend(game.js('window.__storeRequests'))
    errors.extend(game.js('window.__jsFaults'))
def persist():
    out.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
screen('home')
inject_pilot()
click('continue')
screen('intro')
click('skip-opening')
screen('flight')
for n in range(1,49):
    attempts=[]
    for policy in ['expert','stock','collector','expert','stock','expert']:
        if attempts:click('retry')
        screen('flight')
        game.wait('document.querySelector(".sf-view")?.dataset.ready==="true" && !!SkiesFlight.active?.game',16)
        result=game.js('''(()=>{
          const f=SkiesFlight.active, engine=f.game;
          let s=engine.snapshot(), from=s.hero, to=s.hero;
          const period=6, name=POLICY, opening={...s.slots};
          for(let frame=0;frame<18000&&s.mode==='playing';frame++){
            if(frame%period===0){
              from={...s.hero};
              let markers=s.markers;
              const a=s.routeAction;
              if(a && !s.boss){
                const pt=a.points.find(p=>!['finish','next','charge'].includes(p.role));
                if(pt){const m={...pt,active:true,destructible:pt.role==='seal'};
                  if(a.verb==='cross'&&!a.open)m.x+=(m.x<195?1:-1)*(pt.r+38);
                  markers=[m];}
              }
              to=SkiesReviewPilot.choose({...s,markers},name);
              if(BREAKCORE && s.boss?.phase==='openSeam'){
                const b=s.actors.find(v=>v.boss);
                to={x:b.core.x,y:560};
              }
            }
            const k=(frame%period+1)/period;
            s=engine.step(1/60,{x:from.x+(to.x-from.x)*k,y:from.y+(to.y-from.y)*k});
          }
          return {outcome:s.mode,stage:s.stageId,seconds:+s.t.toFixed(2),opening,closing:{...s.slots},seed:s.seed,
            assist:engine.assist,immortal:engine.immortal,
            route:s.routeResults.map(r=>({id:r.id,success:r.success,reward:r.reward})),ending:s.objective?.resolution||null};
        })()'''.replace('POLICY',json.dumps(policy)).replace('BREAKCORE','true' if locale=='zh-Hant' else 'false'))
        assert result['assist'] is args.assist and not result['immortal'], (n,result)
        attempts.append(result)
        screen('result')
        if result['outcome']=='clear':break
    report['stageReports'].append(attempts);persist()
    assert result['outcome']=='clear', (n,attempts)
    st=save()
    for idx,cue in enumerate(result['route'],1):
        if cue['success']:assert st['journey']['routes'][result['stage']] & (1<<(idx-1)),(n,cue,st)
    if n==1:
        click('armory');screen('armory');click('return-result');screen('result')
    if n==7:
        assert st['lastStage']==8
        keep=st['journey']
        snapshotMessages();game.seed=game.js('window.__hostSaves');game.load();inject_pilot()
        assert save()['journey']==keep
        click('continue');screen('brief');click('start-stage')
    else:
        click('next-stage')
        if n<48:
            screen('brief')
            assert game.js('!!document.querySelector(".spoken-line p")'), n
            if (n+1)%6==1 or (n+1)%3==0:
                assert game.js('document.querySelector(".folio-voice").textContent')==game.js(
                    'SKIES_DATA.stages['+str(n)+'].opening['+json.dumps('en' if locale=='en' else 'zh_hant')+']')
                click('advance')
            click('start-stage')
            if n==6:
                screen('flight')
                game.wait("SkiesFlight.active?.stageId==='S07'")
                report['stage6To7StoryThenFlight']=True
    if n%6==0:print(locale,n,'cleared',flush=True)
screen('ending')
report['finale']=game.js('document.querySelector(".ending-keepsake b")?.textContent')
assert report['finale']==('A place left empty' if locale=='en' else '最後一道令'), report['finale']
passengers=[]
for card in range(2,7):
    click('advance');screen('ending')
    passengers.extend(game.js('[...document.querySelectorAll(".passenger-roll b")].map(n=>n.textContent)'))
assert passengers==(['Gao Chun','He Suyun','Qiu Shun','Lin Que','Shen Guan','Lu Yin','Tao Xiaoshi'] if locale=='en' else ['高春','何素雲','邱順','林雀','沈觀','陸茵','陶小石']), passengers
assert game.js('document.querySelector(".spoken-line p").textContent')==('Count us too.' if locale=='en' else '也算上我們。')
click('advance')
assert game.js('!!document.querySelector(".ending-rumor") && document.querySelector(".credits-roll").textContent.includes("FoxForge Studio")')
report['epiloguePassengers']=passengers
click('home');screen('home')
snapshotMessages();game.seed=game.js('window.__hostSaves');game.load()
st=save()
click('archive');click('gallery');screen('gallery')
endingKeys=list(st['journey']['endingsAt'])
assert len(endingKeys)==1, endingKeys
key=endingKeys[0]
assert game.js('(()=>{const b=[...document.querySelectorAll("[data-action=open-art]")].find(x=>x.dataset.key==='+json.dumps(key)+');if(!b)return false;b.click();return true})()')
report['earnedGalleryArt']=game.js('document.querySelector(".gallery-original").getAttribute("src")')
click('watch-ending');screen('ending');assert game.js('document.querySelector(".ending-keepsake b").textContent')==report['finale']
click('skip-epilogue');click('return-ending');screen('gallery');click('home');click('continue');screen('ending')
snapshotMessages()
assert game.js('document.querySelector(".ending-keepsake b")?.textContent')==report['finale']
report.update({'cleared':len(st['runClears']),'gearOwned':len(st['armory']['owned']),'endingKeptAfterRelaunch':True,
    'signsRemembered':sum(int(v).bit_count() for v in st['journey']['routes'].values()),'faults':errors,'missing':game.missing,'finalSHA256':hashes(),'finalWeb':web_digest()})
report['externalRequests']=game.external
assert not game.external
report['purchaseMessages']=transport;assert report['cleared']==48 and not report['purchaseMessages'] and not game.missing and not report['faults']
assert report['initialSHA256']==report['finalSHA256'] and report['initialWeb']==report['finalWeb'], 'The tested game changed during this run.'
report['passed']=True;persist()
