# App Store handoff · 1.0 (21)

## App Review notes

Jade Crown: Scarlet Skies is a portrait iPhone sword-flight shooter with 48 stages. Select Start from Beginning to read the three-card prologue and Take flight to enter S01. The Archive lets you replay the opening. Campaign Map opens available stage briefings. Drag to steer. Your character fires automatically. Pause is in the upper corner. Players can switch between English and Traditional Chinese in the game.

On Campaign Map, Daily Sortie offers a seeded challenge using standard equipment. After clearing S48, the player can also enter the eight-guardian circuit. Replay scores and badges are stored on the device. On iPhone, players can choose to share a completed eight-guardian circuit score through Game Center. Each regional finale also unlocks a local two-guardian rush.

All 48 stages, the full story and every earned item are included for free. Clear each route to open the next. After completing S06, tap Fly to proceed directly to S07. The complete campaign works offline. Progress and settings stay on the device.

Bundle ID: `SY0227.Jade-Crown--Scarlet-Skies`  
Marketing version: `1.0` · Build: `21`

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

## Native release evidence

On a signing Mac, open the installed Project folder and run:

```bash
bash Tools/mac_qa.sh --archive
```

Inspect the native test results and signed device archive in Xcode. On a physical iPhone, check portrait safe areas, the first-run sword flight, steering near the screen edges, a hit during a dense wave, pause and resume, speaker/headphone mix, and the saved loadout after relaunch. With network access disabled, play through the end of S06 and launch S07 from its results. Verify a previously earned late-stage checkpoint can continue without a sign-in.

In App Store Connect, select the existing app record and confirm marketing version 1.0 and build 21. Complete the questionnaire and privacy fields, supply the public support and privacy-policy URLs, and use screenshots from this build. Verify the public privacy URL is reachable and matches the bundled page.

### App Store account configuration

In App Store Connect, set the app's price to **Free** for all intended storefronts and verify the effective price at launch. This build includes the entire campaign using normal stage progression. If an earlier nonconsumable campaign unlock was ever offered, remove it from sale and omit it from the new submission. Earlier purchasers have access to all campaign content on the same terms as every player. Account pricing, territories, and existing product availability must be verified in the developer account before review.

[Apple's app pricing guide](https://developer.apple.com/help/app-store-connect/manage-app-pricing/set-a-price) · [Manage existing in-app purchase availability](https://developer.apple.com/help/app-store-connect/manage-in-app-purchases/set-availability-for-in-app-purchases/)

Apple publishes the accepted screenshot sizes in its [screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications).

[Submitting apps and games](https://developer.apple.com/app-store/submitting/) · [App completeness](https://developer.apple.com/app-store/review/guidelines/#app-completeness) · [Submitting an app for review](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app/).

## Privacy and support page

Settings opens the offline privacy policy in the selected language. `Scarlet_Skies_Privacy.html` is the same self-contained bilingual page for the studio's public website and includes its support email. Before submission, publish this file at a stable public HTTPS URL, enter the verified URL in App Store Connect, and confirm the privacy answers for the distribution build. The published Phoenix Rising policy is specific to that game. [Apple’s review guidelines](https://developer.apple.com/app-store/review/guidelines/#privacy)
