"""Verify the shipping player controls, optional prologue and checkpoint bridge using real WebKit."""
import json
from pathlib import Path
import sys
import time
import hashlib
sys.path.insert(0, str(Path(__file__).parent / "support"))
from webkit_driver import Game, button_x, move_x, sync_x, pump

web=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2])
locale=sys.argv[3]
size=(390,844) if locale=="en" else (320,568)
prefs={"version":1,"locale":locale,"sound":False,"assist":False,"reducedMotion":True}
game=Game(web,locale,False,True,prefs,size=size)
faults=[]
checks={}
boot_time=time.monotonic()

def screen(name):
    game.wait("document.querySelector('#app')?.dataset.screen==="+json.dumps(name))

def reload(seed=None):
    faults.extend(game.js("window.__jsFaults"))
    game.seed=seed if seed is not None else game.js("window.__hostSaves")
    game.load()

def verify_flight(n):
    screen("flight")
    game.wait("SkiesFlight.active?.root?.dataset.ready==='true'&&SkiesFlight.active?.getSnapshot()?.stageId==="+json.dumps(f"S{n:02}"),24)
    game.wait("SkiesFlight.active.getSnapshot().t>0.25",10)
    assert not game.state()["failedAssets"], game.state()

def hand():
    game.wait("!document.querySelector('.launch-handoff')")
    x=round(size[0]*0.4);y=round(size[1]*0.65)
    origin=game.window.get_window().get_origin()
    before=game.js("SkiesFlight.active.getSnapshot().hero.x")
    move_x(game.x,0,origin[1]+x,origin[2]+y,0)
    sync_x(game.x,0)
    pump(.08)
    button_x(game.x,1,1,0)
    sync_x(game.x,0)
    pump(.12)
    for step in range(1,9):
        move_x(game.x,0,origin[1]+x+step*5,origin[2]+y,0)
        sync_x(game.x,0)
        pump(.035)
    game.wait(f"SkiesFlight.active.getSnapshot().hero.x>{before+4}",4)
    after=game.js("SkiesFlight.active.getSnapshot().hero.x")
    button_x(game.x,1,0,0)
    sync_x(game.x,0)
    return round(after-before,1)

screen("home")
assert game.js("document.documentElement.lang")==locale
game.click("continue")
verify_flight(1)
checks["primaryDirectToS01"]=True
checks["flightReadyFromTitleTapSeconds"]=round(time.monotonic()-boot_time,2)
goal="document.querySelector('.sf-goaltext').textContent"
checks["initialGoal"]=game.js(goal)
assert checks["initialGoal"] == ("Drag to steer your sword" if locale=="en" else "拖曳操控飛劍"), checks
assert game.js("!!document.querySelector('.sf-life-label') && !!document.querySelector('.sf-route-id .sf-encounter')")
checks["steeringMovement"]=hand()
checks["steerFromTitleTapSeconds"]=round(time.monotonic()-boot_time,2)
game.wait(goal+"!=="+json.dumps(checks["initialGoal"]),3)
checks["nextGoal"]=game.js(goal)
assert ("ticket" in checks["nextGoal"].lower() if locale=="en" else "籤" in checks["nextGoal"]),checks
game.click("flight-pause")
game.wait("SkiesFlight.active.getSnapshot().mode==='paused'")
t=game.js("SkiesFlight.active.getSnapshot().t")
pump(.25)
assert game.js("SkiesFlight.active.getSnapshot().t")==t
game.click("flight-resume")
game.wait(f"SkiesFlight.active.getSnapshot().t>{t}")
checks["pauseResume"]=True
reload()
screen("home")
game.click("watch-opening")
pages=[]
for i in (1,2,3):
    screen("intro")
    game.wait("document.querySelector('.prologue10')?.dataset.beat==="+json.dumps(str(i)))
    pages.append(game.js("document.querySelector('.prologue10 h1,.prologue10 h2')?.textContent||document.querySelector('.prologue10').innerText.split('\\n')[0]"))
    game.click("advance")
screen("home")
checks["optionalPrologue"]=pages
for action,target in [("settings","settings"),("routes","routes"),("armory","armory"),("gallery","gallery")]:
    game.click(action)
    screen(target)
    game.click("home")
    screen("home")
checks["homeNavigation"]=["settings","routes","armory","gallery"]
for n in (7,48):
    progress={"version":1,"introSeen":True,"lastStage":n,"wins":{f"S{k:02}":{"clear":True,"score":k*100} for k in range(1,n)}}
    seed={"skies.progress.v1":json.dumps(progress),"skies.settings.v1":json.dumps(prefs)}
    reload(seed)
    game.click("continue")
    screen("brief")
    game.click("start-stage")
    verify_flight(n)
    assert not game.js("window.__storeRequests")
checks["legacySaveLaunchStages"]=[7,48]
faults.extend(game.js("window.__jsFaults"))
assert not faults and not game.external and not game.missing,(faults,game.external,game.missing)
report={"locale":locale,"viewport":size,"desktopHost":"WebKitGTK 4.1 with production JS bridge and test storage transport","checks":checks,"bundledRequests":game.requests,"externalRequests":game.external,"missing":game.missing,"jsFaults":faults,"sha256":{name:hashlib.sha256((web/name).read_bytes()).hexdigest() for name in ["ui.js","engine.js","flight.js","index.html"]}}
out.write_text(json.dumps(report,indent=2,ensure_ascii=False)+"\n")
print(json.dumps(checks,ensure_ascii=False))
