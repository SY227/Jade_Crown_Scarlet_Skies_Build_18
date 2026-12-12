"""Exercise the Region 6 Assist offer with the bundled WebKit UI and native save bridge."""
import argparse
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).parent / 'support'))
from webkit_driver import Game

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('web', type=Path)
parser.add_argument('output', type=Path)
parser.add_argument('locale', choices=['en', 'zh-Hant'])
args = parser.parse_args()
progress_key = 'skies.progress.v1'
settings_key = 'skies.settings.v1'
prefs = dict(version=1, locale=args.locale, sound=False, reducedMotion=True)
faults = []


def checkpoint(n, streak=None):
    save = dict(version=1, introSeen=True, lastStage=n,
                wins={f'S{i:02}': {'clear': True} for i in range(1, n)})
    if streak is not None:
        save['r6Defeats'] = streak
    return save


game = Game(args.web, args.locale, True, True, initial=prefs, save=checkpoint(31))
js = game.js


def tap(action):
    selector = json.dumps(f'[data-action="{action}"]')
    assert js(f"(()=>{{const el=document.querySelector({selector});if(!el||el.disabled)return false;el.click();return true}})()"), action


def reload(save=None, **settings):
    faults.extend(js('window.__jsFaults'))
    game.seed = js('window.__hostSaves')
    if save is not None:
        game.seed[progress_key] = json.dumps(save)
        game.seed[settings_key] = json.dumps({**prefs, **settings})
    game.load()


def read(key):
    return js(f'JSON.parse(SkiesNative.load({json.dumps(key)}))')


def ready():
    game.wait("SkiesFlight.active?.root?.dataset.ready==='true'", 25)
    return js("(()=>{const s=SkiesFlight.active.getSnapshot();return [s.stageId,s.assist,s.immortal]})()")


def resume():
    tap('continue')
    tap('start-stage')
    return ready()


def finish(mode='failed', reason='hull', screen='result'):
    # End the live stage through its normal result, staging and save callbacks.
    js(f"(SkiesFlight.active.game.finish({json.dumps(mode)},{json.dumps(reason)}),true)")
    game.wait(f"document.querySelector('#app')?.dataset.screen==={json.dumps(screen)}")


def offer():
    return js("document.querySelector('.assist-offer h2')?.textContent||null")


title = 'Try flight assist?' if args.locale == 'en' else '要試試飛行輔助嗎？'
assert resume() == ['S31', False, False]
finish()
assert not offer() and read(progress_key)['r6Defeats'] == 1
reload()
assert resume() == ['S31', False, False]
finish()
assert offer() == title and read(progress_key)['r6Defeats'] == 2
assert not read(settings_key).get('assist', False)
game.click('retry')
assert ready() == ['S31', False, False]
finish()
assert not offer() and read(progress_key)['r6Defeats'] == 2

tap('retry')
ready()
finish('clear')
assert read(progress_key)['r6Defeats'] == 0
reload()
assert resume() == ['S32', False, False]
finish()
assert not offer()
tap('retry')
ready()
finish()
assert offer() == title
game.click('retry-assist')
assert ready() == ['S32', True, False]
finish()
assert not offer() and read(progress_key)['r6Defeats'] == 0
reload()
assert resume() == ['S32', True, False]

# An earlier/later campaign defeat, Immortal, or a malformed old field cannot trigger the offer.
for n, old_streak, immortal in [(30, 1, False), (37, 1, False), (31, 1, True), (31, '1', False)]:
    reload(checkpoint(n, old_streak), immortal=immortal)
    assert resume() == [f'S{n:02}', False, immortal]
    finish(reason='guardianEscaped')
    assert not offer() and read(progress_key)['r6Defeats'] == (1 if n == 31 and not immortal else 0)
    assert js("!!document.querySelector('[data-action=retry-assist]')")

# Replaying S33 in a Region 6 rush must not consume the pending second campaign defeat.
reload(checkpoint(37, 1))
before = read(progress_key)
tap('routes')
tap('challenges')
tap('rush-launch')
assert ready() == ['S33', False, False]
finish(screen='challengeResult')
assert not offer() and read(progress_key) == before

reload()
tap('new-run')
tap('confirm-restart')
assert read(progress_key)['r6Defeats'] == 0
faults.extend(js('window.__jsFaults'))
assert not faults and not game.missing and not game.external, (faults, game.missing, game.external)
receipt = dict(locale=args.locale, passed=True, legacySave=True, secondNormalDefeat=True,
               relaunch=True, keepNormal=True, repeatSuppressed=True, resetOnClear=True,
               assistOptIn=True, otherRegionsAndImmortalExcluded=True, escapeRetry=True,
               challengesIsolated=True, restartResets=True, missing=game.missing, jsFaults=faults,
               scope='WebKitGTK result and save integration; stage outcomes injected through the engine finish callback.')
args.output.write_text(json.dumps(receipt, indent=2, ensure_ascii=False)+'\n')
print(args.locale, 'Region 6 opt-in, save and difficulty checks passed.')
