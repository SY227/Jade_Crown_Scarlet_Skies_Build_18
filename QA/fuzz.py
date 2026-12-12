"""Seeded release fuzzing against the installed shipping WebKit page's real DOM, canvas and native bootstrap."""
import argparse
import collections
import ctypes
import hashlib
import json
import math
import random
import time
from pathlib import Path

import sys
sys.path.insert(0, str(Path(__file__).parent / "support"))
from webkit_driver import Game, button_x, move_x, sync_x, pump, x11, xt, method, P, I, U
from PIL import Image

KEY='skies.progress.v1'
SETTINGS='skies.settings.v1'
key_x=method(xt,'XTestFakeKeyEvent',I,P,U,I,ctypes.c_ulong)
keycode=method(x11,'XKeysymToKeycode',U,P,ctypes.c_ulong)
def j(v):return json.dumps(v,ensure_ascii=False)
def active(g):return g.js("document.querySelector('#app')?.dataset.screen")
def tap(g,x,y,n=1):
    ox,oy=g.window.get_window().get_origin()[1:]
    move_x(g.x,0,round(ox+x),round(oy+y),0)
    for _ in range(n):
        button_x(g.x,1,1,0);button_x(g.x,1,0,1)
    sync_x(g.x,0)
def escape(g,n=1):
    c=keycode(g.x,0xff1b)
    for _ in range(n):key_x(g.x,c,True,0);key_x(g.x,c,False,1)
    sync_x(g.x,0)
def coords(g,selector):
    return g.js("""(()=>{const e=document.querySelector("""+j(selector)+""");if(!e)return null;e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});const r=e.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()""")
def act(g,key):
    sel='[data-action="'+key+'"]';p=coords(g,sel)
    if not p:raise RuntimeError('Missing '+key+' on '+str(active(g)))
    tap(g,*p);pump(.08)
def snapshot(g):
    return g.js("""(()=>{const f=window.SkiesFlight?.active,s=f?.getSnapshot(), app=document.querySelector('#app');return {screen:app?.dataset.screen||'',mode:s?.mode??null,stage:s?.stageId??null,hero:s?.hero&&[s.hero.x,s.hero.y],time:s?.t??null,canvas:app?.querySelectorAll('.sf-view').length,lang:document.documentElement.lang,modal:!!document.querySelector('.dialog-box'),width:innerWidth,height:innerHeight,scroll:document.documentElement.scrollWidth}})()""")
observer="""(()=>{const z=window.__fuzz18={counts:{},actions:{},screens:{},last:[],crashes:[],frame:[],audioSuspends:0}; 
for(const k of ['pointerdown','pointerup','pointercancel','pointermove','keydown','input','click','wheel','dragstart','dragend','lostpointercapture']) document.addEventListener(k,e=>{if(k!=='pointermove'&&e.isTrusted){z.last.push([k,e.target.closest?.('[data-action]')?.dataset.action||String(e.target.className?.baseVal??e.target.className??e.target.tagName).slice(0,60),e.clientX,e.clientY,e.buttons]);if(z.last.length>20)z.last.shift()}const kind=k+':'+(e.isTrusted?'trusted':'synthetic');z.counts[kind]=(z.counts[kind]||0)+1;if(k==='click'){const id=e.target.closest('[data-action]')?.dataset.action;if(id)z.actions[id]=(z.actions[id]||0)+1;}},true);
window.addEventListener('unhandledrejection',e=>z.crashes.push(String(e.reason)));
const a=document.querySelector('#app');new MutationObserver(()=>{const s=a.dataset.screen;z.screens[s]=(z.screens[s]||0)+1;}).observe(a,{attributes:true,attributeFilter:['data-screen']});
return true})()"""
def receipt(g):
    return g.js("(()=>{const {counts,actions,screens,crashes}=window.__fuzz18;return {counts,actions,screens,crashes,errors:window.__jsFaults}})()")
def dump(path,report):
    path.parent.mkdir(parents=True,exist_ok=True);path.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
def cut(g,size):
    g.window.resize(*size);pump(.11)
def random_menu(g,rng,steps):
    trace=[];pairs=set()
    for i in range(steps):
        options=g.js("""(()=>{const s=document.querySelector('#app').dataset.screen;const domain=document.querySelector('.dialog-box')??document.querySelector('#app');const list=[...domain.querySelectorAll('button:not(:disabled), a[data-policy], input[type=range]')].filter(e=>{let r=e.getBoundingClientRect();return e.getClientRects().length&&r.width>=4&&r.height>=4});return {s,list:list.map((e,i)=>({i,id:e.dataset.action||e.dataset.mix||'privacy-link',label:e.getAttribute('aria-label')||''}))}})()""")
        screen=options['s'];r=rng.random();width,height=g.window.get_size()
        if screen=='flight' and g.js("SkiesFlight.active?.getSnapshot()?.mode==='playing'") and r<.7:
            escape(g); action='keyboard-pause'
        elif r<.18:
            n=rng.choice([1,2,6]);escape(g,n);action='escape×'+str(n)
        elif r<.39:
            count=rng.choice([1,2,3,9]);x=rng.randrange(width);y=rng.randrange(height);tap(g,x,y,count);action='blind-tap×'+str(count)
        elif r<.47:
            x=rng.randrange(width);y=rng.randrange(height);delta=rng.choice([4,5]);move_x(g.x,0,x,y,0);button_x(g.x,delta,True,0);button_x(g.x,delta,False,1);sync_x(g.x,0);action='scroll'
        else:
            opts=options['list']
            if not opts:continue
            novel=[v for v in opts if (screen,v['id']) not in pairs]
            chosen=rng.choice(novel if novel and rng.random()<.8 else opts)
            i_dom,id_=chosen['i'],chosen['id']
            p=g.js("""(()=>{const d=document.querySelector('.dialog-box')??document.querySelector('#app');const b=[...d.querySelectorAll('button:not(:disabled), a[data-policy], input[type=range]')].filter(e=>{let r=e.getBoundingClientRect();return e.getClientRects().length&&r.width>=4&&r.height>=4})["""+str(i_dom)+"""];if(!b)return null;b.scrollIntoView({block:'center',behavior:'instant'});let r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()""")
            if not p:continue
            count=rng.choice([1,1,1,2,5]);tap(g,*p,count)
            action=id_+'×'+str(count);pairs.add((screen,id_))
        pump(.015)
        s=snapshot(g); trace.append([i,screen,action,s['screen']])
        if not s['screen'] or s['canvas']>1:raise AssertionError(s)
    return {'iterations':steps,'trace':trace,'receipts':receipt(g),'final':snapshot(g)}
def armory_switches(g):
    weapons=g.js("SKIES_DATA.gear.items.filter(item=>item.slot==='weapon').map(item=>item.id)")
    g.seed={KEY:j({'version':1,'introSeen':True,'armory':{'owned':weapons}}),
            SETTINGS:j({'version':1,'locale':'en','sound':False,'reducedMotion':False})}
    g.load()
    g.js(observer)
    g.click('armory')
    # Equip each weapon at a display refresh, forcing successive previews to
    # mount and detach while older animation callbacks are still queued.
    sequence=(weapons[1:]+weapons[:1])*3
    g.js("""(()=>{
      const sequence="""+j(sequence)+""";
      const state=window.__armoryStress={equipped:[],done:false,error:null};
      const button=(action,id)=>document.querySelector('[data-action="'+action+'"]'+(id?'[data-key="'+id+'"]':''));
      function next(){
        try {
          if (state.equipped.length) button('close-item').click();
          const id=sequence[state.equipped.length];
          button('item',id).click();
          button('fit-gear',id).click();
          const canvas=document.querySelector('.armory-range canvas');
          if (canvas.dataset.weapon!==id || !button('inspect-fitted',id)) throw Error('Wrong equipped preview: '+id);
          state.equipped.push(id);
          if (state.equipped.length<sequence.length) requestAnimationFrame(next);
          else {state.firstImage=canvas.toDataURL();state.done=true;}
        } catch(error){state.error=String(error);state.done=true;}
      }
      requestAnimationFrame(next);
      return true;
    })()""")
    g.wait('window.__armoryStress.done',20)
    assert g.js('window.__armoryStress.error') is None, g.js('window.__armoryStress.error')
    assert g.js('window.__armoryStress.equipped')==sequence
    g.wait("document.querySelector('.armory-range canvas').toDataURL()!==window.__armoryStress.firstImage",4)
    g.wait("JSON.parse(window.__hostSaves['skies.progress.v1']).armory.slots.weapon==="+j(sequence[-1]))
    g.click('home')
    g.wait("document.querySelector('#app').dataset.screen==='home'")
    return {'switches':len(sequence),'weapons':weapons,'lastWeapon':sequence[-1],
            'lastPreviewAdvanced':True,'events':receipt(g)}

def malformed(g):
    initial=g.seed.copy();cases=[
       ('bad-json','{','{}'),('wrong-root','null','[]'),
       ('legacy-partial',j({'version':1,'wins':{'S01':{'clear':True}}}),j({'version':1,'locale':'xx'})),
       ('typed-junk',j({'version':1,'wins':{'S00':{},'S48':None,'bad':[],'S49':{'clear':True}},'armory':{'owned':[[],{},'G99'],'slots':'bad'},'journey':{'routes':[]},'runClears':{'1':2},'lastStage':-99}),j({'version':1,'effectsVolume':-10000,'musicVolume':10000,'assist':'yes'})),
       ('oversized-epoch',j({'version':1,'lastStage':2,'touched':1e308,'runEpoch':1e308,'runClears':['S01'],'wins':{'S01':{'clear':True,'score':1e308}},'introSeen':True}),j({'version':1,'locale':'en'})),
       ('safe-integer-edge',j({'version':1,'lastStage':2,'touched':9007199254740991,'runEpoch':9007199254740991,'runClears':['S01'],'wins':{'S01':{'clear':True,'score':19}},'introSeen':True}),j({'version':1,'locale':'zh-Hant'})),
       ('sparse-future',j({'version':1,'introSeen':True,'wins':{'S48':{'clear':True,'score':8}},'lastStage':999,'runClears':['S48','S48',None]}),j({'version':1,'locale':'en'}))]
    out=[]
    for name,raw,pref in cases:
        g.seed={KEY:raw,SETTINGS:pref};g.load();pre=snapshot(g);g.js(observer)
        row={'case':name,'open':pre['screen'],'locale':pre['lang']}
        if 'epoch' in name or name=='safe-integer-edge':
            g.click('new-run');g.click('confirm-restart');g.click('skip-opening')
            g.wait("document.querySelector('#app').dataset.screen==='flight'&&JSON.parse(window.__hostSaves['skies.progress.v1']).runClears?.length===0")
            current=g.js("JSON.parse(window.__hostSaves['skies.progress.v1'])")
            row.update(restartScreen=active(g),storedEpoch=current.get('runEpoch'),storedClears=current.get('runClears'),retainedWins=list(current.get('wins',{})),epochUsable=isinstance(current.get('runEpoch'),(float,int)) and 0<current['runEpoch']<2**53-1)
        if name=='typed-junk':
            act(g,'settings');row['volumeBounds']=g.js("[...document.querySelectorAll('input[type=range]')].map(x=>x.valueAsNumber)")
        if name=='oversized-epoch':
            # A previously opened window now broadcasts its pre-restart copy of the same save.
            g.js("(()=>{SkiesNative.save("+j(KEY)+","+j(raw)+");window.dispatchEvent(new StorageEvent('storage',{key:"+j(KEY)+"}));return true})()")
            row['afterOldCopy']=g.js("JSON.parse(window.__hostSaves['skies.progress.v1']).runClears")
            row['oldCopyResurrectedStage1']='S01' in (row['afterOldCopy'] or [])
        row['events']=receipt(g);out.append(row)
    # Exercise a second window writing a different route mark on an otherwise identical checkpoint.
    base={'version':1,'lastStage':2,'introSeen':True,'openingDiscovered':True,'wins':{'S01':{'clear':True,'score':1}},'runClears':['S01'],'runEpoch':0,'touched':10}
    g.seed={KEY:j({**base,'journey':{'routes':{'S01':1},'endingsAt':{}}}),SETTINGS:j({'version':1,'locale':'en'})};g.load();g.js(observer)
    alternate=j({**base,'journey':{'routes':{'S01':2},'endingsAt':{}}})
    g.js("(()=>{SkiesNative.save("+j(KEY)+","+j(alternate)+");window.dispatchEvent(new StorageEvent('storage',{key:"+j(KEY)+"}));return true})()")
    saved=g.js("JSON.parse(window.__hostSaves['skies.progress.v1'])");g.seed[KEY]=j(saved);g.load()
    out.append({'case':'two-window-route-merge','persistedRouteMask':saved['journey']['routes']['S01'],'expected':3,'afterRelaunch':active(g)})
    g.seed=initial;g.load();return out
def control_edges(g):
    checkpoint={'version':1,'introSeen':True,'lastStage':2,'runEpoch':2,'runClears':['S01'],'wins':{'S01':{'clear':True,'score':400}}}
    g.seed={KEY:j(checkpoint),SETTINGS:j({'version':1,'locale':'en','sound':False})};g.load();g.js(observer)
    g.click('new-run');g.wait("!!document.querySelector('.dialog-box')")
    tab=keycode(g.x,0xff09)
    for i in range(25):key_x(g.x,tab,True,0);key_x(g.x,tab,False,1)
    sync_x(g.x,0);pump(.15)
    trapped=g.js("!!document.activeElement.closest('.dialog-box')")
    modal=g.js("(()=>{const r=document.querySelector('.dialog-box').getBoundingClientRect();return {x:r.x,y:r.y}})()")
    tap(g,max(4,modal['x']-4),max(4,modal['y']-4),11);pump(.2)
    intact=bool(g.js("!!document.querySelector('.dialog-box')"))
    escape(g,12);g.wait("(window.__fuzz18.counts['keydown:trusted']||0)>=37");pump(.12)
    unchanged=g.js("JSON.parse(window.SkiesNative.load('skies.progress.v1')).runClears")
    g.click('settings');g.wait("document.querySelector('#app').dataset.screen==='settings'")
    limits=[]
    for key in ['musicVolume','effectsVolume']:
        sel='input[data-mix="'+key+'"]'
        for symbol,target in [(0xff50,0),(0xff57,100)]:
            xy=coords(g,sel);pump(.1);xy=coords(g,sel);tap(g,*xy);pump(.12);g.wait('document.activeElement===document.querySelector('+j(sel)+')')
            code=keycode(g.x,symbol);key_x(g.x,code,True,0);key_x(g.x,code,False,1);sync_x(g.x,0);pump(.12)
            val=g.js("document.querySelector("+j(sel)+").valueAsNumber");saved=g.js("JSON.parse(SkiesNative.load('skies.settings.v1'))["+j(key)+"]")
            limits.append({'control':key,'target':target,'visible':val,'persisted':saved})
    g.click('back-settings');g.click('routes')
    locked='button.mission.locked[data-action="select-stage"]'
    g.wait('!!document.querySelector('+j(locked)+')')
    xy=coords(g,locked);pump(.1);xy=coords(g,locked)
    disabled={'id':g.js('document.querySelector('+j(locked)+').dataset.stage'),'x':xy[0],'y':xy[1]}
    tap(g,*xy,12);pump(.25)
    return {'tabCycles':25,'outsideModalTaps':11,'tabStayedInDialog':trapped,'outsideTapKeptDialog':intact,'clearAfterCancelAndTwelveBacks':unchanged,'volumeEndpoints':limits,'disabledStage':disabled,'afterDisabledBurst':active(g),'events':receipt(g)}
def flight(g,rng):
    g.js(observer);g.start(); g.wait("SkiesFlight.active?.getSnapshot()?.t>.5")
    live= g.js("(()=>{const c=SkiesFlight.active.ui.canvas.getBoundingClientRect();return [c.x,c.y,c.width,c.height]})()")
    ox,oy=g.window.get_window().get_origin()[1:];w,h=g.window.get_size()
    for n in range(15):
        px=rng.randrange(8,w-8);py=rng.randrange(30,h-50)
        move_x(g.x,0,ox+px,oy+py,0);button_x(g.x,1,1,0)
        for _ in range(7):move_x(g.x,0,ox+rng.randrange(1,w+110),oy+rng.randrange(1,h+70),0)
        button_x(g.x,1,0,2);sync_x(g.x,0);pump(.035)
    pump(.1)
    # Simulate interruption and contact cancellation with simultaneous touch identifiers.
    synthetic=g.js("""(()=>{const f=SkiesFlight.active,field=f.ui.field;let emitted=0;
    for(let i=0;i<72;i++) {let id=10+i;for(const [kind,x,y] of [['pointerdown',80,210],['pointermove',i%2?-10000:10000,i%3?-6000:6000],['pointercancel',0,0],['pointerup',0,0]]){
    let e=new PointerEvent(kind,{bubbles:true,pointerId:id,buttons:kind==='pointerup'?0:1,clientX:x,clientY:y,isPrimary:i%3!==0,button:0,pointerType:'touch'});field.dispatchEvent(e);emitted++;}}
    return {emitted,hero:f.getSnapshot().hero,pointerReleased:f.pointer===null}})()""")
    pause_checks=[]
    for i in range(8):
        g.js("window.dispatchEvent(new CustomEvent('skies:lifecycle',{detail:{active:false}}))");
        g.wait("SkiesFlight.active?.getSnapshot().mode==='paused'")
        a=snapshot(g);pump(.08);b=snapshot(g)
        g.js("window.dispatchEvent(new CustomEvent('skies:lifecycle',{detail:{active:true}}))")
        g.click('flight-resume');g.wait("SkiesFlight.active?.getSnapshot().mode==='playing'")
        pause_checks.append({'frozen':a['time']==b['time'],'oneCanvas':a['canvas']==1,'resumed':True})
    for idx in range(8):
        p=coords(g,'[data-action="flight-pause"]')
        move_x(g.x,0,round(ox+p[0]),round(oy+p[1]),0);button_x(g.x,1,1,0);move_x(g.x,0,round(ox+p[0]-60),round(oy+p[1]+105),8);button_x(g.x,1,0,2);sync_x(g.x,0)
    pump(.12)
    mode=snapshot(g)['mode']
    if mode=='paused':act(g,'flight-resume')
    g.js("""(()=>{const out=window.__timing18={a:[],last:null,done:false}; const cb=n=>{if(out.last)out.a.push(n-out.last);out.last=n;if(out.a.length<120)requestAnimationFrame(cb);else out.done=true};requestAnimationFrame(cb);return true})()""")
    g.wait("window.__timing18.done",60)
    dt=sorted(g.js("window.__timing18.a"));p95=dt[int(.95*(len(dt)-1))]
    frame={'n':len(dt),'p50ms':round(dt[len(dt)//2],2),'p95ms':round(p95,2),'maxms':round(max(dt),2),'over50ms':len([x for x in dt if x>50.5]),'renderer':'software WebKitGTK and Xorg, real-time requestAnimationFrame; no game time acceleration'}
    sizes=[]
    for siz in [(320,568),(390,844),(844,390),(430,932),(320,568)]:
        cut(g,siz)
        row=g.js("""(()=>{const f=SkiesFlight.active,c=f?.ui.canvas.getBoundingClientRect(),p=f?.ui.pause.getBoundingClientRect();return {viewport:[innerWidth,innerHeight],surface:[c.x,c.y,c.width,c.height],pause:[p.x,p.y,p.width,p.height],inViewport:p.left>=0&&p.top>=0&&p.right<=innerWidth&&p.bottom<=innerHeight,pauseHittable:document.elementFromPoint(p.x+p.width/2,p.y+p.height/2)?.closest('[data-action]')?.dataset.action==='flight-pause',failedAssets:f.debug.assetsFailed||[],pauseTouchesObjective:(()=>{const b=document.querySelector('.sf-objective')?.getBoundingClientRect();return !!b&&b.width>0&&b.height>0&&Math.min(p.right,b.right)>Math.max(p.left,b.left)&&Math.min(p.bottom,b.bottom)>Math.max(p.top,b.top)})()}})()""");sizes.append(row)
    cut(g,(390,844))
    g.click('flight-pause');g.wait("SkiesFlight.active?.getSnapshot().mode==='paused'")
    g.click('flight-exit');g.wait('SkiesFlight.active?.confirmExit===true')
    confirm=g.js("[...document.querySelectorAll('.sf-pausecard button')].filter(b=>b.offsetWidth).map(b=>[b.dataset.action,b.textContent])")
    g.click('flight-resume');g.wait("SkiesFlight.active?.getSnapshot().mode==='playing'")
    g.click('flight-pause');g.click('flight-exit');g.wait('SkiesFlight.active?.confirmExit===true')
    g.click('flight-exit');g.wait("document.querySelector('#app').dataset.screen!=='flight'")
    result={'bounds':live,'syntheticTouches':synthetic,'pauseResume':pause_checks,'modeAfter8PauseOriginSwipes':mode,'frame':frame,'sizes':sizes,'exitChoices':confirm,'afterExit':snapshot(g),'events':receipt(g)}
    return result
def main():
    ap=argparse.ArgumentParser();ap.add_argument('web',type=Path);ap.add_argument('output',type=Path);ap.add_argument('--reference',action='store_true',help='collect legacy observations, including repaired failures');ap.add_argument('--only',choices=['all','saves','menus','flight','controls','armory'],default='all')
    ap.add_argument('--menu-steps',type=int,default=100,help='random navigation actions per seed in the menus suite')
    args=ap.parse_args()
    if args.menu_steps<1:ap.error('--menu-steps must be positive')
    web=args.web;out=args.output;report={'scope':'WebKitGTK display in Xorg with genuine XTest input and explicitly identified synthetic touch cancellation, save corruption and native lifecycle fixtures. Desktop timing only. OS keyboard Back uses Escape.','sourceSHA256':{str(f.relative_to(web)):hashlib.sha256(f.read_bytes()).hexdigest() for f in [web/'ui.js',web/'flight.js',web/'gear.js',web/'engine.js',web/'index.html',web.parent/'App/GameHost.swift'] if f.is_file() and f.is_relative_to(web)},'failures':[],'missingResources':[],'suites':{}}
    report['sourceSHA256'].update({str(f.relative_to(web)):hashlib.sha256(f.read_bytes()).hexdigest() for f in sorted(web.glob('*.js'))+sorted(web.glob('*.css'))+sorted((web/'data').glob('*.js'))})
    report['nativeHostSHA256']=hashlib.sha256((web.parent/'App/GameHost.swift').read_bytes()).hexdigest()
    g=Game(web,'en',False,True,initial={'version':1,'locale':'en','sound':False},store_owned=False)
    terminated=report['webProcessTerminations']=[]
    g.view.connect('web-process-terminated',lambda view,reason:terminated.append(getattr(reason,'value_nick',str(reason))))
    def perform(n,op):
        try: report['suites'][n]=op()
        except Exception as ex:
            failure={'suite':n,'error':str(ex)[:1300]}
            report['failures'].append(failure)
            if not terminated:
                try:
                    failure.update(state=snapshot(g),trace=g.js("window.__fuzz18?.last??[]"),trusted=g.js("window.__trustedActions.slice(-10)"))
                except RuntimeError as probe_error:
                    failure['inspectionError']=str(probe_error)
        report['externalRequests']=sorted(set(g.external));report['missingResources']=sorted(set(g.missing));report['schemeRequests']=g.requests;dump(out,report);print(n,report['failures'][-1:] if report['failures'] else 'OK',flush=True)
        if terminated: raise SystemExit('WebKit content process terminated: '+str(terminated))
    if args.only in ('all','armory'):perform('armorySwitches',lambda:armory_switches(g))
    if args.only in ('all','saves'):perform('saveRecovery',lambda:malformed(g))
    if args.only in ('all','controls'):perform('controlEdges',lambda:control_edges(g))
    if args.only in ('all','menus'):
        for i,(seed,sz) in enumerate([(4471,(390,844)),(30761,(320,568)),(54109,(844,390))]):
            g.seed={SETTINGS:j({'version':1,'locale':'en' if i==0 else 'zh-Hant','sound':False}), KEY:j({'version':1,'introSeen':False})};g.load();cut(g,sz);g.js(observer)
            perform('menu-'+str(seed),lambda:random_menu(g,random.Random(seed),args.menu_steps))
    if args.only in ('all','flight'):
        g.seed={KEY:j({'version':1,'introSeen':False}),SETTINGS:j({'version':1,'locale':'en','sound':False})};g.load();cut(g,(390,844))
        perform('realTimeFlight',lambda:flight(g,random.Random(12097)))
    # Functional failures should make this usable as a gate, including asynchronous page faults.
    failures=[]
    if report['missingResources'] or report['externalRequests']:failures.append('missing resources')
    for name,results in report['suites'].items():
        for row in results if isinstance(results,list) else [results]:
            events=row.get('events') or row.get('receipts') or {}
            if events.get('crashes') or events.get('errors'):failures.append(name+': JavaScript error')
            if name=='saveRecovery' and (row.get('epochUsable') is False or row.get('oldCopyResurrectedStage1') or ('persistedRouteMask' in row and row['persistedRouteMask']!=3)):failures.append(row['case'])
        if name=='controlEdges':
            if not all(results[k] for k in ('tabStayedInDialog','outsideTapKeptDialog','disabledStage')) or results['clearAfterCancelAndTwelveBacks']!=['S01'] or results['afterDisabledBurst']!='routes' or any(q['visible']!=q['target'] or q['persisted']!=q['target'] for q in results['volumeEndpoints']):failures.append(name)
        if name=='realTimeFlight':
            if any(not (q['frozen'] and q['resumed'] and q['oneCanvas']) for q in results['pauseResume']) or results['modeAfter8PauseOriginSwipes']!='playing' or results['afterExit']['screen']=='flight' or not results['syntheticTouches']['pointerReleased'] or any(not q['inViewport'] or not q['pauseHittable'] or q['pauseTouchesObjective'] or q['failedAssets'] for q in results['sizes']):failures.append(name)
    report['invariantFailures']=failures
    dump(out,report)
    if (report['failures'] or failures) and not args.reference: raise SystemExit(1)
if __name__=='__main__':
    main()
