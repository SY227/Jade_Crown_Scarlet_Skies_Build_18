# Jade Crown: Scarlet Skies · 火鳳：突破天際

Version 1.0, Build 22. This is an offline, bilingual iOS sword-flight shooter. A-Ling hears seven knocks from a ferry her own seal declared empty. Across eight regions and 48 stages, she recovers the evidence, confronts the guardians who enforce the order, and helps the passengers get home.

## Open the project

Extract the Build 22 source ZIP and open `Project/JadeCrownScarletSkies.xcodeproj` in Xcode. Select the JadeCrownScarletSkies scheme and an iPhone simulator or your connected iPhone. The game loads its resources from the included Web directory.

From the extracted folder, this command runs the project checks, builds Debug and Release, runs XCTest and the UI tests, and creates a signed iPhone archive using the account configured in Xcode.

```bash
bash ./Run_Scarlet_Skies_Build_22_QA.sh --archive
```

The runner prints the location of its logs, result bundle and archive. Apple upload and review submission are separate steps in Xcode and App Store Connect.

## Build 22 release polish

Normal campaign flights introduce staggered fire through Regions 4 and 5 and give the player more time to read the first volleys in Region 6. After two consecutive Region 6 defeats, the result screen offers a Normal retry or Flight Assist. The Armory preview continues animating when a player switches weapons during a display refresh. Every flight objective now uses the same localised order in its HUD and fallback data.

## Build 21 story and presentation

A first flight opens with A-Ling and the ferry in three illustrated cards. The title painting follows your route. Open Archive to revisit the prologue, gallery and Spirit Guide. At sea, crew portraits bring you messages as a guardian arrives and as the fight ends. The last crossing leads into the passengers’ homecoming and the Guardian Circuit.

## Build 20 combat

Each route features a packed swarm, a captain, an ambush from below or a moving gate. A quick formation clear advances the next encounter. When all mission signals have appeared, a strong run can bypass the rear guard and reach the guardian early.

Watch the regional spirits before committing to a lane. Cut a ferry tether at the knot, move through the missing coins in a drum ring, and leave the Crane Weaver's silk before it hardens. In later regions, flank mirrors, slip through falling tiles, steer against sluice currents, and move off the brushstroke before the ink sets.

Graze five enemy shots to gain one Phoenix charge. Close-range kills add points, and clearing consecutive formations before they escape increases the formation bonus up to fourfold. The gold notch marks an armored guardian tool's weaker side. A piercing bow and a returning chakram can also get through its plate.

Choose Immortal Cultivator in Settings for a one-hull flight with faster follow-up volleys. Each cleared regional finale unlocks a two-guardian rush with hull carried into the second duel. Clearing S48 opens the full eight-guardian circuit. On iPhone, the final results screen lets you share a completed circuit score to the corresponding Game Center leaderboard.

## Flying the new routes

Each stage offers two additional opportunities before the guardian. In Seven Knocks, collect the falling fare tags and escort the kiln dispatch. Later routes ask you to shelter near a moving object, cross a gap, cut a cord with forward fire or choose between supplies. The flight signs show the action and its progress. Completing a duty can give you a temporary ward or Phoenix charge. If you miss one, the stage continues and the main objective is still available.

The guardian's instructions change with the encounter. For example, at the harbor you can spare the oni by releasing its clamps and transferring the load to the mooring post. In the final crossing your actions determine which ending illustration enters the Gallery. You can replay each ending you have discovered in either language.

## Music and the Armory

Eight regions each have a flight theme, a guardian theme and a separate regional finale. The regional finale arrives with the guardian in the sixth stage of its region. Later visits can enter a different phrase of the same recording.

Fly into an equipment token to equip it and add it to your Armory. Earned equipment and the selected loadout carry into later stages and survive reopening the game. Open Armory from the title or a stage result to fit a sword, modifier, companion or relic. Inspect any weapon to see its firing pattern, or equip collected gear directly from the shelf. Four cultivation practices unlock from the first clears of S12, S24, S36 and S48. You can practice one at a time. Stage supplies, damage and weapon charge reset for the next sortie.

## Replay from the Campaign Map

Daily Sortie uses the same seed for the chosen date and route and supplies a standard sword. S01 is always available. More choices come from stages already cleared. Earn no-hit and formation badges and try to improve your local score. Clearing S48 opens the eight-guardian circuit. Replay attempts leave your campaign progress and loadout intact.

## Opening artwork and enemy animation

The launch screen and portrait menu use the same tall painting. A separate composition serves wide screens. During combat each stage loads its spirit and guardian pose sheets. The ordinary enemies have sixteen poses each, and every guardian has forty-two. Wind-up and release poses read the same attack clock that fires the projectile. Pause holds the character and terrain clocks together.

## Flight patrols

When the airspace clears, scouting parties of two to four spirits arrive from the less crowded side. In Assist they maneuver without firing. A hit briefly holds reinforcements. Equipment pickups, route tasks and guardian entrances each retain their own space. Watch the approach and bank before choosing a dodge. Returning to a stage can bring a different set of maneuvers.

## The journey

Continue from the checkpoint shown on the title. Start from Beginning opens the illustrated prologue, then Take flight launches S01. On a returning save, restarting asks for confirmation and keeps your discoveries and settings. Later arrivals establish what the previous flight changed. The briefing describes the objective and offers a guardian tell. After a clear, the illustrated result previews the next destination. Fly on to hear the next route’s dialogue or open the full briefing.

Drag to steer. Lift your finger to change grip while the flight continues. The Pause button, Space key or a system interruption pauses the action. Use Resume to continue. The terrain moves by default, including with the simulator’s Reduce Motion setting. “Reduce effects motion” controls secondary animation. Choose “Scrolling scenery” in Settings or Pause to turn ground travel on or off. This choice is saved. In Traditional Chinese these controls are 「減少特效動態」 and 「場景捲動」. Equipment tokens apply on contact. The objective emblem identifies the story object in play. Complete the marked task and resolve the guardian to open the next route. Each of the 48 stages has a principal spirit and a guardian. Another 24 supporting spirits and 40 pieces of equipment recur across the journey.

## Campaign access and saves

All 48 stages in eight regions are free and work offline. Complete each stage to open the next. Existing players keep their progress, gear, and practices. Open Archive → Spirit Guide on the title screen to inspect the spirits and guardians of the journey. Switch between English and Traditional Chinese at any time from the menus.

The iOS bundle uses `SY0227.Jade-Crown--Scarlet-Skies`. Campaign and settings retain their existing save keys. Daily sorties and the eight-guardian circuit keep a separate local score record.

To run the browser preview from this Project folder, run `python3 -m http.server 8000 --bind 127.0.0.1 --directory Web` and open `http://127.0.0.1:8000/`. The native app loads its bundled files at `scarlet://localhost`.

The package includes the Xcode project, runtime assets and native QA runner. The QA folder includes the Build 20 combat checks and historical Build 19 comparisons.
