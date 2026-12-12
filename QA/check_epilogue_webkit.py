"""Exercise the saved S48 ending routes, credits, replays and circuit handoff in WebKit."""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent / "support"))
from webkit_driver import Game, pump

parser = argparse.ArgumentParser()
parser.add_argument("web", type=Path)
parser.add_argument("out", type=Path)
parser.add_argument("locale", choices=["en", "zh-Hant"], nargs="?", default="en")
args = parser.parse_args()
zh = args.locale == "zh-Hant"
names = (["高春", "何素雲", "邱順", "林雀", "沈觀", "陸茵", "陶小石"] if zh else
         ["Gao Chun", "He Suyun", "Qiu Shun", "Lin Que", "Shen Guan", "Lu Yin", "Tao Xiaoshi"])
titles = {"crossedSeam": "留下的空位" if zh else "A place left empty",
          "brokenCore": "最後一道令" if zh else "The last order"}
progress_key, settings_key = "skies.progress.v1", "skies.settings.v1"
game = Game(args.web, args.locale, False, True)
report = {"locale": args.locale, "paths": []}


def tap(action, key=None):
    selector = '[data-action="' + action + '"]' + ('[data-key="' + key + '"]' if key else "")
    assert game.js('(()=>{const b=document.querySelector(' + json.dumps(selector) +
                   ');if(!b || b.disabled)return false;b.click();return true})()'), (action, key, game.state())


def text_at(selector):
    return game.js("document.querySelector(" + json.dumps(selector) + ")?.textContent")


def seed(earned, reduced):
    game.seed = {
        progress_key: json.dumps({"version": 1, "introSeen": True, "wins": {"S48": {"clear": True}},
                                  "journey": {"endingsAt": earned}}),
        settings_key: json.dumps({"version": 1, "locale": args.locale, "sound": False, "reducedMotion": reduced})
    }
    game.load()
    game.wait("document.querySelector('#app')?.dataset.screen==='home'")


for choice in ["crossedSeam", "brokenCore", None]:
    reduced = choice != "crossedSeam"
    seed({choice: 1} if choice else {}, reduced)
    if choice:
        tap("archive")
        tap("gallery")
        tap("open-art", choice)
        tap("watch-ending", choice)
        assert text_at(".ending-keepsake b") == titles[choice]
    else:
        tap("journal")
        tap("watch-ending")
        assert text_at(".ending-keepsake") is None

    plates, passengers = [], []
    for page in range(1, 7):
        game.wait("document.querySelector('.epilogue21 .scene-image')?.naturalWidth>0")
        plates.append(game.js("document.querySelector('.scene-image').getAttribute('src')"))
        passengers.extend(game.js("[...document.querySelectorAll('.passenger-roll b')].map(n=>n.textContent)"))
        if page == 6:
            assert text_at(".spoken-line p") == ("也算上我們。" if zh else "Count us too.")
        tap("advance")
    assert len(set(plates)) == 6 and passengers == names, (plates, passengers)
    game.wait("document.querySelector('.credits-dawn')?.naturalWidth>0")
    credits = text_at(".credits-roll")
    assert all(label in credits for label in ["FoxForge Studio", "Lanterns at the Ferry", "渡口燈影"])
    assert bool(text_at(".ending-rumor")) == bool(choice)

    position = "document.querySelector('.credits-roll').scrollTop"
    if reduced:
        pump(1.4)
        assert game.js(position) == 0
    else:
        game.wait(position + ">0", 5)
        tap("credits-motion")
        paused = game.js(position)
        pump(.3)
        assert game.js(position) == paused
    tap("previous")
    assert text_at(".spoken-line p")
    tap("advance")
    tap("return-ending")
    assert game.state()["screen"] == ("gallery" if choice else "journal")
    if choice:
        tap("watch-ending", choice)
        tap("skip-epilogue")
        tap("count-again")
        game.wait("window.SkiesFlight?.active?.stageId==='S06'", 25)
    assert not game.js("window.__jsFaults")
    report["paths"].append({"choice": choice or "legacy", "plates": plates, "passengers": passengers})

# Both genuine witnesses remain individually selectable in the Chronicle.
seed({"crossedSeam": 1, "brokenCore": 2}, True)
tap("journal")
for choice, title in titles.items():
    tap("watch-ending", choice)
    assert text_at(".ending-keepsake b") == title
    tap("skip-epilogue")
    assert text_at(".ending-rumor") is None
    tap("return-ending")
assert not game.js("window.__jsFaults") and not game.missing and not game.external
report["passed"] = True
args.out.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n")
print("Verified both epilogues and legacy S48 replays in", args.locale)
