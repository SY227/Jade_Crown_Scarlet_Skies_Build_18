"""Render a representative combat run for each region in phone-sized WebKitGTK."""
import argparse
import json
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).parent / 'support'))
from webkit_driver import Game

PILOT = (Path(__file__).parent / 'support/flight_policy.js').read_text()
CHUNK = """(() => {
  const ui=SkiesFlight.active, q=window.__combatReview, game=ui.game;
  for (let i=0; i<600 && q.s.mode==='playing'; i++,q.frame++) {
    if (q.frame%6===0) {q.from={...q.s.hero}; q.to=SkiesReviewPilot.choose(q.s,'stock');}
    const k=(1+q.frame%6)/6;
    q.s=game.step(1/60,{x:q.from.x+k*(q.to.x-q.from.x),y:q.from.y+k*(q.to.y-q.from.y)});
    if (q.frame%12===0 && q.s.mode==='playing') {ui.paint(q.s);ui.hud(q.s);q.paint++;}
  }
  return {stage:q.s.stageId,seed:q.s.seed,mode:q.s.mode,framesPainted:q.paint,seconds:q.s.t,
          guardianResolved:q.s.guardianResolved,hits:q.s.hits};
})()"""

def check(game, stage, locale):
    settings={'version':1,'locale':locale,'sound':False,'assist':False}
    # The only fixture is the earlier unlock history. The game loads the save and launches normally.
    progress={'version':1,'introSeen':stage>1,'lastStage':stage,
              'wins':{f'S{i:02}':{'clear':True} for i in range(1, stage)}}
    game.seed={'skies.settings.v1':json.dumps(settings),'skies.progress.v1':json.dumps(progress)}
    game.load()
    assert game.state()['lang']==locale
    game.start()
    assert game.js('SkiesFlight.active.snap.stageId')==f'S{stage:02}'
    assert not game.state()['failedAssets']
    game.click('flight-pause')
    game.wait("SkiesFlight.active.game.mode==='paused'")
    game.click('flight-resume')
    game.wait("SkiesFlight.active.game.mode==='playing'")
    game.js("(()=>{"+PILOT+";const s=SkiesFlight.active.game.snapshot();"
            "window.__combatReview={s,from:{...s.hero},to:{...s.hero},frame:0,paint:0};return true})()")
    for _ in range(24):
        result=game.js(CHUNK)
        if result['mode']!='playing':
            break
    assert result['mode'] in ('clear','failed') and result['framesPainted']>25, result
    game.wait("document.querySelector('#app').dataset.screen==='result'",10)
    assert not game.js("window.__jsFaults"), game.js("window.__jsFaults")
    assert not game.missing and not game.external, (game.missing,game.external)
    return dict(result,locale=locale)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('web',type=Path)
    parser.add_argument('output',type=Path)
    parser.add_argument('--stages',default='1,10,16,24,28,34,40,47')
    args=parser.parse_args()
    game=Game(args.web,'en',False,True)
    stages=[int(n) for n in args.stages.split(',')]
    rows=[]
    for i,stage in enumerate(stages):
        result=check(game, stage,'en' if i%2==0 else 'zh-Hant')
        rows.append(result)
        print(result,flush=True)
    args.output.write_text(json.dumps({'host':'WebKitGTK dummy display 390x844. Actual game renderer and native bootstrap, simulated native storage, accelerated steering ticks, trusted clicks on menu/pause/resume.','rows':rows,'missingResources':game.missing,'externalRequests':game.external},indent=2)+'\n')
if __name__=='__main__':
    main()
