# Build 22 App Store screenshots

The `en-US` and `zh-Hant` folders each contain four portrait screenshots. The first two show what a player steers through. The final two introduce the missing passengers and the campaign.

| Order | Screen | Moment shown |
| --- | --- | --- |
| 01 | S01 · Seven Knocks | A-Ling banks across the river as the first enemies approach. |
| 02 | S43 · The Names on the Rota | The Rota-Wheel Xiezhi's projectiles spread between the guardian and the rider. |
| 03 | Prologue · The seventh ticket | On the second illustrated card, Xiaoman lays out the fares beside the old order. |
| 04 | Title | The fresh-save home screen shows Start from Beginning and the Archive. |

The running Build 22 game rendered each locale separately in WebKitGTK using the app's bundled resources and Swift bridge bootstrap with a local test host. A fresh save opens the title and prologue. The two flight scenes use normal campaign rules, Assist off, a fixed random seed per stage and automated steering. A local checkpoint unlocks S43. The first flight is shown at 23 seconds and the guardian at 57 seconds.

Each file is a full-window capture at 402 × 874 logical points and a 3× device pixel ratio, saved directly as a 1206 × 2622 sRGB JPEG. All eight decoded at the stated dimensions and were reviewed in both languages. Confirm the safe-area framing and touch-control clearance on the signed iPhone build before selecting these candidates for the store. [Apple screenshot sizes](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)
