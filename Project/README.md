# Jade Crown: Scarlet Skies · 火鳳：突破天際

Version 1.0, Build 18. This is an offline, bilingual iOS sword-flight shooter. A-Ling hears seven knocks from a ferry her own seal declared empty. Across eight regions and 48 stages, she recovers the evidence, confronts the guardians who enforce the order, and helps the passengers get home.

## Install and run

Unzip the full release, open its folder in Terminal and run:

```bash
bash ./Install_Scarlet_Skies.sh
```

To upgrade an installed Build 17, download `Upgrade_Scarlet_Skies_Build_18.sh` and run:

```bash
bash "$HOME/Downloads/Upgrade_Scarlet_Skies_Build_18.sh"
```

The default location is `~/Desktop/Jade_Crown_Scarlet_Skies_Build_18/Project`. Open `JadeCrownScarletSkies.xcodeproj`, select the JadeCrownScarletSkies scheme and press ⌘R. From this Project folder, `bash Tools/mac_qa.sh --archive` runs native acceptance and requests the signed iPhone archive. The App_Store folder contains the bilingual listing, privacy policy and release checks.

## Flying the new routes

Each stage offers two additional opportunities before the guardian. In Seven Knocks, collect the falling fare tags and escort the kiln dispatch. Later routes ask you to shelter near a moving object, cross a gap, cut a cord with forward fire or choose between supplies. The flight signs show the action and its progress. Completing a duty can give you a temporary ward or Phoenix charge. If you miss one, the stage continues and the main objective is still available.

The guardian's instructions change with the encounter. For example, at the harbor you can spare the oni by releasing its clamps and transferring the load to the mooring post. In the final crossing your actions determine which ending illustration enters the Gallery. You can replay each ending you have discovered in either language.

## Music and the Armory

Eight regions each have a flight theme, a guardian theme and a separate regional finale. The regional finale arrives with the guardian in the sixth stage of its region. Later visits can enter a different phrase of the same recording. The printed guide is in Audio_Direction in the full download. The supplied recording for cue 13, The Shoe in the Record, was identified by its audio content despite its missing filename extension. The soundtrack archive did not include cue 23, The Order Wants a Rider (空冠候人). The Crown's existing guardian cue accompanies S43–S47. Cue 24 accompanies the final guardian, followed by the existing first-ferry ending music.

Fly into an equipment token to equip it and add it to your Armory. Earned equipment and the selected loadout carry into later stages and survive reopening the game. Open Armory from the title or a stage result to fit a sword, modifier, companion or relic. Four cultivation practices unlock from the first clears of S12, S24, S36 and S48. You can practice one at a time. Stage supplies, damage and weapon charge reset for the next sortie.

## Opening artwork and enemy animation

The launch screen and portrait menu use the same tall painting. A separate composition serves wide screens. During combat each stage loads its spirit and guardian pose sheets. The ordinary enemies have sixteen poses each, and every guardian has forty-two. Wind-up and release poses read the same attack clock that fires the projectile. Pause holds the character and terrain clocks together.

## Flight patrols

When the airspace clears, scouting parties of two to four spirits arrive from the less crowded side. In Assist they maneuver without firing. A hit briefly holds reinforcements. Equipment pickups, route tasks and guardian entrances each retain their own space. Watch the approach and bank before choosing a dodge. Returning to a stage can bring a different set of maneuvers.

## The journey

Continue from the checkpoint shown on the title. Start from Beginning opens the three illustrated opening pages. On a returning save it asks for confirmation and keeps your discoveries and settings. Prologue replays the opening separately. Later arrivals establish what the previous flight changed. The briefing describes the objective and offers a guardian tell. After a clear, the illustrated result previews the next destination. You can choose to fly on or read its full briefing.

Drag to steer. Lift your finger to change grip while the flight continues. The Pause button, Space key or a system interruption pauses the action. Use Resume to continue. The terrain moves by default, including with the simulator’s Reduce Motion setting. “Reduce effects motion” controls secondary animation. Choose “Scrolling scenery” in Settings or Pause to turn ground travel on or off. This choice is saved. In Traditional Chinese these controls are 「減少特效動態」 and 「場景捲動」. Equipment tokens apply on contact. The objective emblem identifies the story object in play. Complete the marked task and resolve the guardian to open the next route. Each of the 48 stages has a principal spirit and a guardian. Another 24 supporting spirits and 40 pieces of equipment recur across the journey.

## Campaign access and saves

All 48 stages in eight regions are free and work offline. Complete each stage to open the next. Existing players keep their progress, gear, and practices. Open Spirit Guide on the title screen to inspect the spirits and guardians of the journey. Switch between English and Traditional Chinese at any time from the menus.

The iOS bundle uses `SY0227.Jade-Crown--Scarlet-Skies`. The same version 1 progress and settings keys retain previous saves.

To run the browser preview from this Project folder, run `python3 -m http.server 8000 --bind 127.0.0.1 --directory Web` and open `http://127.0.0.1:8000/`. The native app loads its bundled files at `scarlet://localhost`.

The standalone updater and full installer produce the same Xcode project, runtime assets and native QA runner. The full package includes the QA evidence. Native results for your installation appear in the timestamped folder printed on completion.
