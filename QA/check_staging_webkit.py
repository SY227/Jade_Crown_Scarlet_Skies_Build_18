"""Exercise the flight outro, destination chart and menu turns in a real WebKit view.

Run through QA/support/on-display.sh. Accepts the web root, output JSON, locale
and an optional directory for portrait screenshots. Stage completion and defeat
are injected so the presentation clock can be sampled independently of combat.
"""
import json
import sys
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).parent / 'support'))
from webkit_driver import Game, pump

web, output = map(Path, sys.argv[1:3])
locale = sys.argv[3] if len(sys.argv) > 3 else 'en'
plates = Path(sys.argv[4]) if len(sys.argv) > 4 else None
clears = [f'S{i:02}' for i in range(1, 6)]
save = {'version': 1, 'introSeen': True, 'openingDiscovered': True, 'lastStage': 6,
        'wins': {key: {'clear': True} for key in clears}, 'runClears': clears}
settings = {'version': 1, 'locale': locale, 'sound': True, 'reducedMotion': False, 'reducedFlash': False}
game = Game(web, locale, False, True, initial=settings, save=save)
js = game.js

def grab(name):
    if plates:
        plates.mkdir(parents=True, exist_ok=True)
        Image.fromarray(game.grab()).save(plates / (name + '.png'))

def flight_ready():
    game.wait("SkiesFlight.active?.root.dataset.ready==='true'", 30)

js("document.querySelector('[data-action=routes]').click()")
js("""document.querySelector('[data-action=select-stage][data-stage="6"]').click()""")
game.click('start-stage')
flight_ready()
js("""(()=>{
  const f=SkiesFlight.active, paint=f.paint.bind(f), onResult=f.opts.onResult;
  window.samples=[];window.outcomes=[];window.cues=[];window.engine=f.game;
  const cue=SkiesFlight.playCue.bind(SkiesFlight);
  SkiesFlight.playCue=(id,sound)=>{cues.push(id);return cue(id,sound)};
  f.paint=state=>{if(state.finaleElapsed!==undefined)samples.push([state.finaleElapsed,state.t]);paint(state)};
  f.opts.onResult=result=>{outcomes.push(result.mode);onResult(result)};
  f.game.finish('clear');
  return true;
})()""")
game.wait("!!document.querySelector('.flight-finale')")
if plates:
    pump(.80)
    grab('route-cleared')
game.wait("!!document.querySelector('.region-crossing')")
values = js("({outcomes,cues,samples,settled:engine.snapshot().t})")
assert values['outcomes'] == ['clear'] and 'R02' in values['cues'], values
assert len(values['samples']) >= 2 and any(0 < age < .6 for age, _ in values['samples']), values
for age, game_time in values['samples']:
    projected = values['settled'] + min(age, .6) * .25 + max(0, age - .6)
    assert abs(projected - game_time) < 1e-6, (age, game_time, projected)
assert js("!!JSON.parse(SkiesNative.load('skies.progress.v1')).wins.S06.clear")
assert js("document.querySelector('[data-action=next-stage]').offsetWidth>0")
assert js("document.querySelector('.crossing-land:nth-child(2) img').src.endsWith('/region_02.webp')")
if plates:
    pump(1.55)
    grab('reed-ferry-chart')
game.wait("!document.querySelector('.region-crossing')")
game.click('next-stage')
if game.state()['screen'] == 'brief':
    game.click('start-stage')
flight_ready()
js("SkiesFlight.active.game.finish('failed')")
game.wait("!!document.querySelector('.route-fallen')")
if plates:
    pump(.42)
    grab('falling-seal')
js("window.dispatchEvent(new CustomEvent('skies:lifecycle',{detail:{active:false}}))")
game.wait("document.querySelector('#app').dataset.screen==='result'")
js("window.dispatchEvent(new CustomEvent('skies:lifecycle',{detail:{active:true}}))")
js("document.querySelector('[data-action=routes]').click()")
assert js("!!document.querySelector('.folio-turn') && document.querySelector('#app').dataset.screen==='routes'")
js("document.querySelector('[data-action=home]').click()")
assert js("document.querySelectorAll('.folio-turn').length===1")
game.wait("!document.querySelector('.folio-turn')")

# A reduced-motion outro completes without ticking or leaving a visible stamp.
js("""(()=>{
    window.staticFrames=0;window.staticFinishes=0;
    window.staticOutro=SkiesStaging.finale(document.body,{mode:'failed'},'zh-Hant',true,
        ()=>staticFrames++,()=>staticFinishes++);
    return true;
})()""")
game.wait('staticFinishes===1')
js('staticOutro.finish()')
assert js("staticFrames===0 && staticFinishes===1 && !document.querySelector('.flight-finale')")
assert not js('__jsFaults'), js('__jsFaults')
assert not game.missing, game.missing
output.parent.mkdir(parents=True, exist_ok=True)
output.write_text(json.dumps({'passed': True, 'locale': locale, 'flightSamples': len(values['samples']),
                              'settledTime': values['settled'], 'resultCallbacks': values['outcomes'],
                              'destinationCue': 'R02', 'lifecycleDefeat': True, 'reducedMotion': True,
                              'rapidMenuTurns': True, 'missingResources': game.missing}, indent=2) + '\n')
print('WebKit staging checks passed:', output)
