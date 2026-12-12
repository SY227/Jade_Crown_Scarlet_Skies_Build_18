# App Store handoff · 1.0 (22)

## App Review notes

Jade Crown: Scarlet Skies is a portrait iPhone sword-flight shooter with 48 stages. Select Start from Beginning to read the three-card prologue and Take flight to enter S01. The Archive lets you replay the opening. Campaign Map opens available stage briefings. Drag to steer. Your character fires automatically. Pause is in the upper corner. Players can switch between English and Traditional Chinese in the game.

On Campaign Map, Daily Sortie offers a seeded challenge using standard equipment. After clearing S48, the player can also enter the eight-guardian circuit. Replay scores and badges are stored on the device. On iPhone, players can choose to share a completed eight-guardian circuit score through Game Center. Each regional finale also unlocks a local two-guardian rush.

All 48 stages, the full story and every earned item are included for free. Clear each route to open the next. After completing S06, tap Fly to read the Reed Ferry arrival and continue to S07. The complete campaign works offline. Progress and settings stay on the device.

Bundle ID: `SY0227.Jade-Crown--Scarlet-Skies`  
Marketing version: `1.0` · Build: `22`

## Suggested store copy

| Field | English (US) | Traditional Chinese |
| --- | --- | --- |
| Name | Jade Crown: Scarlet Skies | 火鳳：突破天際 |
| Subtitle | A sword-flight rescue | 御劍飛行，尋回七名渡客 |

### English description

Drag to steer. Your sword fires automatically.

Seven knocks ring from a ferry A-Ling's own seal declared empty. She leaps after a falling passenger ticket. Her sword catches her feet.

Fly over river courts, cold mountain roads, and rooflines carrying the evidence of a missing crossing. Drag to steer, slip through spirits' attacks, and use the objects in each flight to change what happens to its guardian. Bring the weapons, companions, and relics you earn into the next stage.

Replay an earned route in the Daily Sortie and save your best score. Clear the campaign to take on all eight regional guardians in succession.

The journey spans 48 stages in eight regions. The entire story is free to play offline. Finish each route to open the next. English and Traditional Chinese are available in the game.

### 繁體中文簡介

拖曳移動，飛劍會自動射擊。

渡船上傳來七聲叩舷。阿翎認出舊令上自己的驛印，印旁卻寫著「無人」。一枚渡籤從欄間滑落。她縱身躍出，玉劍接住了她。

御劍掠過水岸、雪道與屋脊，追查失落的渡船記錄。拖曳即可轉向，閃開精怪的攻勢，與沿途物件互動，改變守關者的命運。收下的裝備、夥伴與法器，都能帶往下一關。

在每日挑戰重飛已解鎖的航線，留下自己的最高分。通關後可接連挑戰八位地域守關者。

八個地域，共四十八關。完整旅程皆可免費離線遊玩，每次通關後即可前往下一關。遊戲內可隨時切換英文與繁體中文。

## Game Center setup

Enable Game Center for the app ID and include these two classic leaderboards in the submitted version. Both use the best integer score, with higher scores first. The iPhone game prompts for Game Center only when a player opens a board or shares a completed eight-duel run.

| Leaderboard ID | English | 繁體中文 |
| --- | --- | --- |
| `scarlet.circuit.normal` | Guardian Circuit | 八境連戰 |
| `scarlet.circuit.immortal` | Immortal Cultivator Circuit | 登仙境八境連戰 |

Use a sandbox account to check both leaderboard views and a score submission before distribution. [Apple’s Game Center leaderboard guide](https://developer.apple.com/documentation/gamekit/gkleaderboard)

## Signed release and device checks

The app targets iPhone in portrait on iOS 16 or later. The automated test targets require an iOS 17 or later iPhone simulator. Build the submission archive on a signing Mac using Xcode 26 or later and the iOS 26 SDK or later. From the extracted source folder, run the following commands. [Apple SDK requirements](https://developer.apple.com/support/upcoming-requirements/requirement-20260428a/)

```bash
xcodebuild -version
xcrun --sdk iphoneos --show-sdk-version
bash ./Run_Scarlet_Skies_Build_22_QA.sh --archive
```

The runner records the test results and signed archive path. Its archive check verifies the iPhone platform, bundle identity, signature, Game Center entitlement, privacy manifest and offline game files. To record hardware results, install the processed TestFlight release on a test iPhone 12 or earlier and an iPhone 15 or newer, such as an iPhone 18 Pro. Keep an existing late-game tester save on one handset. Use a fresh installation on the other. Record the model, iOS version, build number, date and initials with each result.

| On the iPhone | What to record |
| --- | --- |
| Cold launch with sound enabled. Read the three prologue cards and steer in S01. On a fresh journey also try Skip to flight. | Time to interactive title (target under 2 s), first audible title theme after a tap, and time to first steering input (target under 30 s). |
| Fly S01–S03 and drag along both edges. Take a hit, open Control Center, and return. | HUD clearance around the Dynamic Island, notch and home indicator, touch response, haptics, audio mix, and whether you can resume in place. |
| Visit the Armory and open weapon previews rapidly at least 20 times. Equip an earned weapon, force quit, and relaunch. | Every preview keeps drawing. The equipped weapon and the campaign checkpoint survive relaunch. |
| Lose two consecutive normal Region 6 campaign flights on each test save. Choose Retry on Normal on one phone and Retry with Assist on the other. | The offer appears after the second defeat. On the normal retry, a third defeat in the same streak leaves the standard results screen. The Assist retry enables Assist. |
| With a late-game save, play S42 and S47 for 10 minutes, including dense guardian volleys. | Frame hitches, control lag, heat, and starting and ending battery percentage. Record a short screen recording or Instruments trace for any repeatable hitch. |
| Background midflight, lock and unlock, simulate a call interruption, and repeat offline and in Low Power Mode. | Pause/resume works after each interruption. S06 opens the S07 briefing offline. A relaunch retains the last earned checkpoint and loadout. |
| Use Reduce Motion, larger system text and VoiceOver. Switch to Traditional Chinese and inspect the title, results, and playthrough. | Focus order, spoken control labels, readable text and button reachability. Record clipped or untranslated controls and the screen where they appeared. |
| Resolve S48 by the seam and by the core. Pause and resume the credits. Select Count again to start the eight-guardian circuit and exercise Game Center with a sandbox account. | Six illustrated cards, seven named passengers, the alternate-ending hint when one ending is known, credits that pause, sign-in/cancel behaviour, and a score on the selected leaderboard. |

Hardware sign-off, distribution signing, processed App Store Connect size and live Game Center configuration each require their own evidence. The simulator ZIP is intended for playing on a Mac. Record the two handset results and the signed archive in the release record before choosing the build for review.

## App Store Connect handoff

Select version 1.0 and Build 22. In TestFlight → Build Metadata → App File Sizes, check the download estimate for each target iPhone against the project's 200 MB target. Apple's processing, encryption and app thinning affect the download. [View build sizes](https://developer.apple.com/help/app-store-connect/manage-builds/view-builds-and-metadata/)

Complete the age rating and privacy questionnaires. The bundled privacy manifest declares local UserDefaults access for its app-owned preferences and save, with tracking disabled and an empty developer-collected data list. Compare the final distribution build and public policy with those answers, including optional Game Center scores and support correspondence. Verify the public support and privacy-policy URLs from a signed-out browser. Attach both leaderboards if submitting them for the first time. [App privacy details](https://developer.apple.com/app-store/app-privacy-details/) · [Game Center submission](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-game-center-components/)

### App Store account configuration

In App Store Connect, set the app's price to **Free** for all intended storefronts and verify the effective price at launch. This build includes the entire campaign using normal stage progression. If an earlier nonconsumable campaign unlock was ever offered, remove it from sale and omit it from the new submission. Earlier purchasers have access to all campaign content on the same terms as every player. Account pricing, territories, and existing product availability must be verified in the developer account before review.

[Apple's app pricing guide](https://developer.apple.com/help/app-store-connect/manage-app-pricing/set-a-price) · [Manage existing in-app purchase availability](https://developer.apple.com/help/app-store-connect/manage-in-app-purchases/set-availability-for-in-app-purchases/)

The `Media` folder contains four 1206 × 2622 portrait screenshot candidates per language and records how they were captured. Confirm the final framing against the iPhone build before adding them to the version. [Apple screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)

[Submitting apps and games](https://developer.apple.com/app-store/submitting/) · [App completeness](https://developer.apple.com/app-store/review/guidelines/#app-completeness) · [Submitting an app for review](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app/).

## Privacy and support page

Settings opens the offline privacy policy in the selected language. `Scarlet_Skies_Privacy.html` is the same self-contained bilingual page for the studio's public website and includes its support email. Before submission, publish this file at a stable public HTTPS URL, enter the verified URL in App Store Connect, and confirm the privacy answers for the distribution build. The published Phoenix Rising policy is specific to that game. [Apple’s review guidelines](https://developer.apple.com/app-store/review/guidelines/#privacy)
