"""Exercise replay UI, score persistence, independent campaign progress and the guardian circuit in WebKit."""
import hashlib
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent / "support"))
from webkit_driver import Game

web=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2])
locale=sys.argv[3] if len(sys.argv)>3 else 'en'
game=Game(web,locale,True,True,initial={'version':1,'locale':locale,'sound':False,'assist':True,'reducedMotion':True})
# A desktop WebKit process may have an older web-storage mirror. Explicitly
# seed each scoped key so this trial begins with the same empty native replay log.
game.seed['skies.replay.v1']=json.dumps({'version':1,'days':{},'circuit':{'cleared':0,'score':0}})
game.load()
pilot=(Path(__file__).parent/'support/flight_policy.js').read_text()
errors=[]
def screen(name):
    game.wait("document.querySelector('#app')?.dataset.screen==="+json.dumps(name))
def control(action):
    # Scroll to nested controls before hit testing on a narrow phone viewport.
    game.js("(()=>{const b=document.querySelector('[data-action="+action+"]');b?.scrollIntoView({block:'center'});return !!b})()")
    game.click(action)
def menu():
    control('routes')
    control('challenges')
    screen('challenges')
def run(action):
    control(action)
    screen('flight')
    game.wait("SkiesFlight.active?.root?.dataset.ready==='true'",25)
    assert not game.state()['failedAssets']
    game.js("(()=>{"+pilot+";return true})()")
    # Begin the deterministic replay on tick zero. Asset decode and the actual
    # UI click can otherwise advance a variable number of unattended frames.
    e=game.js("""(()=>{const g=SkiesFlight.active.game;g.retry();let s=g.snapshot(),from=s.hero,to=s.hero;
    const start={stage:s.stageId,seed:s.seed,assist:s.assist,immortal:s.immortal,hull:s.hp,weapon:s.slots.weapon,
      dailySortie:g.opts.dailySortie===true,campaignTempo:!!g.campaignTempo};
    for(let i=0;i<25000&&s.mode==='playing';i++){
      if(i%6===0){from={...s.hero};to=SkiesReviewPilot.choose(s,'expert');}
      const a=(i%6+1)/6;s=g.step(1/60,{x:from.x+(to.x-from.x)*a,y:from.y+(to.y-from.y)*a});
    }
    return {...start,result:s.mode,remainingHull:s.hp,score:s.score,marks:s.marks};})()""")
    assert not e['assist'] and e['weapon']=='G01', e
    screen('challengeResult')
    return e
def reload():
    errors.extend(game.js('window.__jsFaults'))
    game.seed=game.js('window.__hostSaves')
    game.load()
def snapshot():
    return game.js("window.__hostSaves['skies.progress.v1']")
before=snapshot()
replay_before=game.js("SkiesNative.load('skies.replay.v1')")
menu()
assert game.js('window.__boardRequests.length')==0
control('view-board')
assert game.js('window.__boardRequests')==[{'immortal':False,'score':None}]
assert not game.js("!!document.querySelector('[data-action=circuit-launch]')")
control('dispatch-launch')
game.wait("SkiesFlight.active?.root?.dataset.ready==='true'",25)
control('flight-pause')
control('flight-exit')
control('flight-exit')
screen('challenges')
assert before==snapshot()
assert replay_before==game.js("SkiesNative.load('skies.replay.v1')")
daily=run('dispatch-launch')
assert daily['result']=='clear',daily
assert before==snapshot()
log=game.js("JSON.parse(SkiesNative.load('skies.replay.v1'))")
assert max(row['score'] for group in log['days'].values() for row in group.values())==daily['score']
retry=run('dispatch-retry')
assert retry['seed']==daily['seed'] and retry['stage']==daily['stage']
assert before==snapshot()
retained=game.js("JSON.parse(SkiesNative.load('skies.replay.v1')).days")
reload()
menu()
assert game.js("JSON.parse(SkiesNative.load('skies.replay.v1')).days")==retained
wins={f'S{i:02}':{'clear':True,'score':i} for i in range(1,49)}
embedded={'version':1,'wins':wins,'lastStage':48,'introSeen':True,'armory':{'owned':['G01','G07'],'slots':{'weapon':'G01','modifier':'G07'}}}
game.seed['skies.progress.v1']=json.dumps(embedded,sort_keys=True)
game.load()
menu()
before=snapshot()
# Full progress offers one route in every region each day. Launch the actual
# R6 daily from its menu to cover the renderer-to-engine handoff and retry.
selected=game.js("""(()=>{const field=document.getElementById('dispatch-route');
    const option=[...field.options].find(o=>+o.value>=31 && +o.value<=36);
    field.value=option.value;field.dispatchEvent(new Event('change',{bubbles:true}));return +option.value;})()""")
r6_daily=run('dispatch-launch')
assert r6_daily['stage']==f'S{selected:02}' and r6_daily['dailySortie'] and not r6_daily['campaignTempo']
assert run('dispatch-retry')==r6_daily and before==snapshot()
control('challenges')
legs=[]
for leg in range(8):
    outcome=run('circuit-launch' if leg==0 else 'circuit-next')
    assert outcome['stage']==f'S{6*(leg+1):02}' and outcome['result']=='clear', outcome
    assert game.js("!!document.querySelector('[data-action=share-circuit]')") == (leg==7)
    legs.append(outcome)
    assert before==snapshot()
assert not game.js("!!document.querySelector('[data-action=circuit-next]')")
record=game.js("JSON.parse(SkiesNative.load('skies.replay.v1')).circuit")
assert record=={'cleared':8,'score':sum(x['score'] for x in legs)},record
assert game.js('window.__boardRequests.length')==0
game.js("(window.__boardResponse='unavailable', true)")
control('share-circuit')
screen('challengeResult')
assert game.js('window.__boardRequests')==[{'immortal':False,'score':record['score']}]
assert game.js("!!document.querySelector('[role=status]')")
game.js("(window.__boardResponse='posted', true)")
control('share-circuit')
assert game.js('window.__boardRequests.length')==2
assert before==snapshot()
reload()
assert game.js("JSON.parse(SkiesNative.load('skies.replay.v1')).circuit")==record
assert before==snapshot()
menu()
control('setting-immortal')
reload()
menu()
assert game.js("document.querySelector('[data-action=setting-immortal]').getAttribute('aria-pressed')")== 'true'
game.js("""(()=>{const select=document.getElementById('rush-region');select.value='1';
    select.dispatchEvent(new Event('change',{bubbles:true}));return true})()""")
rush=[run('rush-launch'),run('circuit-next')]
assert [(r['stage'],r['hull'],r['immortal'],r['result']) for r in rush]==[
    ('S03',1,True,'clear'),('S06',1,True,'clear')],rush
assert game.js("JSON.parse(SkiesNative.load('skies.replay.v1')).rushes['1/immortal'].cleared===2")
assert not game.js("!!document.querySelector('[data-action=share-circuit]')")
assert not game.js("!!document.querySelector('[data-action=circuit-next]')")
control('challenges')
fixed=run('dispatch-launch')
assert (fixed['hull'],fixed['immortal'])==(3,False),fixed
assert before==snapshot()
errors.extend(game.js('window.__jsFaults'))
assert not errors and not game.missing,(errors,game.missing)
out.write_text(json.dumps({'passed':True,'locale':locale,'host':'WebKitGTK; shipping JS bootstrap with a substituted Swift message receiver; fixed-tick automated steering.','daily':daily,'region6Daily':r6_daily,'sameSeedOnRetry':True,'abandonReturnsToChallengesWithoutAward':True,'campaignSaveByteIdentical':True,'circuitLegs':legs,'immortalRegionalRush':rush,'bestSurvivedRelaunch':record,'missingAssets':game.missing,'jsErrors':errors,'sourceSHA256':{name:hashlib.sha256((web/name).read_bytes()).hexdigest() for name in ('dispatch.js','ui.js','engine.js','flight.js','guardian-motion.js','spirit-motion.js')}},indent=2)+'\n')
print('Daily and all eight guardian duels passed in',locale)
