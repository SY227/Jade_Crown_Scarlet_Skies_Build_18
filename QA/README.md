# Build 22 release checks

Run `bash ./Run_Scarlet_Skies_Build_22_QA.sh` from the source package on a Mac with Xcode and an iPhone simulator. To play the release from the source or prebuilt package, run `bash ./Run_Scarlet_Skies.sh`. The GitHub simulator workflow launches the copy it extracts from the finished download.

The workflow also compiles the Release app for arm64 iPhoneOS. It checks the device family, SDK, bundle identifier, version, executable architecture, privacy manifest and every offline game resource. Distribution signing, physical iPhone play and App Store Connect checks are listed in [the submission handoff](../App_Store/Submission.md).

For the reported Armory error, `node QA/test_armory_range.cjs` checks a display callback timestamp that predates mounting, later redraws, and removal of the preview. `QA/fuzz.py` exercises rapid changes in the live Armory. The matched-pilot [difficulty measurements](results/Build22_difficulty_ramp.json) cover the Region 5–6 transition, and the [art measurements](results/Build22_atlas_size.json) document the lossless sheet repack.

## Campaign, story and rendering

The bilingual story checks validate every stage's order, arrival line, seal-break line and defeat response. The desktop WebKit checks below cover a resumed first flight, story between stages, region transitions, both S48 endings, older saves and the credits-to-circuit handoff.

```bash
node QA/test_story.cjs
/usr/bin/python3 -B QA/check_combat_art_webkit.py Project/Web /tmp/CombatArt.json
for locale in en zh-Hant; do
  /usr/bin/python3 -B QA/player_flow.py Project/Web "/tmp/Player_${locale}.json" "$locale"
  /usr/bin/python3 -B QA/check_story_webkit.py "$locale"
  /usr/bin/python3 -B QA/check_region_assist_webkit.py Project/Web "/tmp/R6Assist_${locale}.json" "$locale"
  /usr/bin/python3 -B QA/check_staging_webkit.py Project/Web "/tmp/Staging_${locale}.json" "$locale"
  /usr/bin/python3 -B QA/check_epilogue_webkit.py Project/Web "/tmp/Ending_${locale}.json" "$locale"
  /usr/bin/python3 -B QA/walk_campaign.py Project/Web "$locale" "/tmp/AssistedCampaign_${locale}.json" --assist
done
```

For an end-to-end playthrough on Assisted difficulty, use `QA/walk_campaign.py Project/Web en /tmp/Campaign.json --assist` with the same Python and display setup. The default playthrough uses normal difficulty. Both modes steer the production engine and record each attempt.

## Build 20 combat verification


The seed-11 stock pilot produced the following rates. Each value counts hostile shots per second over the entire route or guardian phase, including rest and warning windows.

| Region | Build 19 route | Build 20 route | Build 19 guardian | Build 20 guardian |
| --- | ---: | ---: | ---: | ---: |
| R6 | 0.85 | 4.60 | 0.94 | 10.70 |
| R7 | 1.29 | 5.03 | 2.10 | 12.55 |
| R8 | 1.24 | 6.62 | 1.11 | 14.45 |

The stock pilot cleared 39 of 48 stages on its first attempt, compared with 47 in Build 19. Using the same mid-range approach in both builds, the veteran pilot cleared all four benchmark guardian duels with the Chakram in Build 20. The full measurements, method and test limitations are in [the Build 20 QA results](results/Build20_seasoned_QA.json).

From the repository root, run the following with Node.js 18 or newer.

```bash
for check in QA/test_*.cjs Project/Tools/check_guardian_{scores,recovery}.cjs; do
  node "$check" || exit 1
done
node QA/seasoned_flights.cjs Project/Web /tmp/Scarlet-Skies-stock.json 11 stock
node QA/seasoned_flights.cjs Project/Web /tmp/Scarlet-Skies-veteran.json 11 veteran
```

The test catalogue covers the regional mechanics, armor and phase changes, safe openings, graze and chain rules, chakram returns, every stage's set piece, difficulty selection, and rush progression. The flight comparison counts distinct hostile projectiles over elapsed simulation time. The projectile count excludes persistent area hazards.

Use `python3 Project/Tools/check_project.py` to verify the Xcode project and bundled resources. The root Build 22 runner also builds both iPhone simulator configurations and runs XCTest on macOS. A distribution archive uses `--archive` on a Mac configured for the signing team and Game Center.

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

The player checks time a physical tap from a loaded title, steer the rider with a physical drag, pause, resume, resume the first-run prologue and replay it from the Archive, navigate menus and launch older checkpoints. The two full campaigns use the production renderer, menus, saves and combat rules with accelerated engine ticks. Each campaign retains earned results across reloads and replays its discovered ending. The artwork check executes the JavaScript from the current native artwork tests in desktop WebKit. The input and save suite additionally tests damaged progress, concurrent writes, rapid controls, resizes and lifecycle events.

The results in this directory are build acceptance evidence. Stage clear rates are automated input behavior. Renderer timings depend on the test machine.
