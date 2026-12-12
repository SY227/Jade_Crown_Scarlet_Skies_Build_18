"""Verify two story cards, portrait calls, the defeat reply and the following flight in WebKit."""
import json
from pathlib import Path
import sys

qa = Path(__file__).resolve().parent
sys.path.insert(0, str(qa / "support"))
from webkit_driver import Game

locale = sys.argv[1]
assert locale in ("en", "zh-Hant")
chinese = locale == "zh-Hant"
story_key = "zh_hant" if chinese else "en"
call_key = "zhHant" if chinese else "en"
wins = {f"S{i:02}": {"clear": True, "score": 1} for i in range(1, 12)}
game = Game(
    qa.parent / "Project/Web", locale, True, True,
    initial={"version": 1, "locale": locale, "sound": False, "reducedMotion": True},
    save={"version": 1, "wins": wins, "runClears": list(wins), "lastStage": 12, "introSeen": True},
    size=(844, 390) if chinese else (390, 844),
)
js = game.js


def screen(name):
    game.wait(f"document.querySelector('#app').dataset.screen==='{name}'", 10)


def click(name):
    assert js(f"""(()=>{{
        const button=document.querySelector('[data-action={name}]');
        if(!button||button.disabled)return false;
        button.click();return true;
    }})()"""), name


def text(selector):
    return js('document.querySelector(' + json.dumps(selector) + ').textContent')


def ready():
    game.wait("SkiesFlight.active?.root?.dataset.ready==='true'", 25)


def stage_copy(stage_index, field):
    return js(f"SKIES_DATA.stages[{stage_index}].{field}.{story_key}")


def call_copy(beat, key=call_key):
    return js(f'SkiesFlightStory.line("S12","{beat}").{key}')


screen("home")
click("continue")
screen("brief")
assert text(".folio-voice") == stage_copy(11, "opening")
assert text(".spoken-line p") == stage_copy(11, "line")
click("advance")
assert text(".mission-objective p") == stage_copy(11, "flight_objective")
click("previous")
click("advance")
click("start-stage")
screen("flight")
ready()

# Invoke the same guardian arrival and seal-break operations as the route and hit handlers.
js("""(()=>{
    const flight=SkiesFlight.active, engine=flight.game;
    engine.makeBoss(engine.route.events.find(e=>e.kind==='boss'));
    flight.hud(engine.snapshot());return true;
})()""")
assert text(".sf-story-call span") == call_copy("arrival")
game.wait("document.querySelector('.sf-story-call img').naturalWidth>0")
js("""(()=>{
    const flight=SkiesFlight.active, engine=flight.game;
    engine.breakSeal(engine.boss,engine.boss.slots[0]);flight.hud(engine.snapshot());
    flight.renderCall(engine.t+3.5);return true;
})()""")
assert text(".sf-story-call span") == call_copy("seal")
if chinese:
    assert js("document.querySelector('.sf-story-call').getBoundingClientRect().right<document.querySelector('.sf-frame').getBoundingClientRect().left")
else:
    assert js("document.querySelector('.sf-story-call').getBoundingClientRect().top>=document.querySelector('.sf-bosshead').getBoundingClientRect().bottom")

other_locale = "en" if chinese else "zh-Hant"
js(f"(SkiesFlight.active.setLocale('{other_locale}'),true)")
assert text(".sf-story-call span") == call_copy("seal", "en" if chinese else "zhHant")
js(f"(SkiesFlight.active.setLocale('{locale}'),true)")

js("(SkiesFlight.active.game.finish('failed'),true)")
screen("result")
assert text(".folio-voice") == stage_copy(11, "flight_objective")
assert text(".spoken-line p") == call_copy("defeat")
click("retry")
ready()
js("(SkiesFlight.active.game.finish('clear'),true)")
screen("result")
click("next-stage")
screen("brief")
assert text(".spoken-line p") == stage_copy(12, "line")
click("advance")
click("start-stage")
ready()
assert js("SkiesFlight.active.stageId") == "S13"
assert not game.missing and not js("window.__jsFaults"), (game.missing, js("window.__jsFaults"))
print(locale, "S12 story, objective, guardian calls, live locale, defeat, retry and S13 arrival passed.")
