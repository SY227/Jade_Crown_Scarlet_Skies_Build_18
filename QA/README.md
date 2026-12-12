# Build 20 combat verification

From the repository root, run the following with Node.js 18 or newer.

```bash
for check in QA/test_*.cjs Project/Tools/check_guardian_{scores,recovery}.cjs; do
  node "$check" || exit 1
done
node QA/seasoned_flights.cjs Project/Web /tmp/Scarlet-Skies-stock.json 11 stock
node QA/seasoned_flights.cjs Project/Web /tmp/Scarlet-Skies-veteran.json 11 veteran
```

The test catalogue covers the regional mechanics, armor and phase changes, safe openings, graze and chain rules, chakram returns, every stage's set piece, difficulty selection, and rush progression. The flight comparison counts distinct hostile projectiles over elapsed simulation time. The projectile count excludes persistent area hazards.

Use `python3 Project/Tools/check_project.py` to verify the Xcode project and bundled resources. The root Build 20 runner also builds both iPhone simulator configurations and runs XCTest on macOS. A distribution archive uses `--archive` on a Mac configured for the signing team and Game Center.

## Historical Build 19 desktop acceptance checks

The tests here exercise the shipped game and its actual assets. The browser is WebKitGTK on Linux, using the JS bootstrap extracted from the Swift host and a local adapter for native messages. The simulator, signing, real-device performance, device audio and Apple upload checks use the separate Xcode runner at the root of the project.

Run the engine comparison with Node.js 18+ and Python 3.

```bash
python3 QA/matrix.py Project/Web QA/results/Build19_combat.json
```

The learner pilot uses the same bounded steering, starter gear and three seeds on both builds. The carry pilot keeps earned gear across each 48-stage run and may retry. The evade pilot first reaches each of the 14 reported guardians using normal steering, then deliberately avoids its target to test the warning and escape. Compare the two included receipts for changes to those policies. The input report's original dodge-AI implementation was unavailable, so its figures come from a different experiment.

Run the following from the project root on a Linux desktop with WebKitGTK 4.1, GTK 3, X11/XTest, PyGObject, NumPy and Pillow. Use a dedicated display with the test window visible. Avoid running both languages concurrently on the same display, because the driver uses genuine pointer events. No game network service or developer credentials are required.

```bash
for locale in en zh-Hant; do
  /usr/bin/python3 -B QA/guardian_recovery.py Project/Web "QA/results/Guardian_${locale}.json" "$locale"
  /usr/bin/python3 -B QA/player_flow.py Project/Web "QA/results/Player_${locale}.json" "$locale"
  /usr/bin/python3 -B QA/walk_campaign.py Project/Web "$locale" "QA/results/Campaign_${locale}.json"
done
/usr/bin/python3 -B QA/decode_art.py Project QA/results/Artwork.json
/usr/bin/python3 -B QA/fuzz.py Project/Web QA/results/Input_and_saves.json
```

The player checks time a physical tap from a loaded title, steer the rider with a physical drag, pause, resume, read the optional prologue, navigate menus and launch older checkpoints. The two full campaigns use the production renderer, menus, saves and combat rules with accelerated engine ticks. Each campaign retains earned results across reloads and replays its discovered ending. The artwork check executes the JavaScript from the current native artwork tests in desktop WebKit. The input and save suite additionally tests damaged progress, concurrent writes, rapid controls, resizes and lifecycle events.

The results in this directory are build acceptance evidence. Stage clear rates are automated input behavior. Renderer timings depend on the test machine.
