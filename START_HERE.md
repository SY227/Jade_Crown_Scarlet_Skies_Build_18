# Jade Crown: Scarlet Skies · Build 20

**Version 1.0 (20)** for iPhone · English and Traditional Chinese.

Extract this entire ZIP on your Mac. Open `Project/JadeCrownScarletSkies.xcodeproj` in Xcode, select **JadeCrownScarletSkies** and select an iPhone or simulator. All game art, music and stages are included.

### What to try

Fly S07 to cut the ferry tethers, S31 to dodge falling roof tiles, and S47 to weave between strokes of ink. Each cleared region unlocks a two-guardian rush in Campaign Map → Flight challenges. Immortal Cultivator starts the rider at one hull point.

### Build and archive

From this extracted folder, run the following in Terminal. Xcode needs a configured signing account and an installed iPhone simulator runtime.

```bash
bash ./Run_Scarlet_Skies_Build_20_QA.sh --archive
```

The runner checks the project, builds both configurations, runs the native tests, creates the signed archive and verifies its contents. The last lines give the results folder and archive path. Use Xcode Organizer to validate and upload the archive.

### Where to look

- **QA** contains Build 20 combat tests, measured difficulty results and the earlier Build 19 comparison.
- **App_Store** contains English and Traditional Chinese store copy, the privacy policy and the previous build’s gameplay screenshots.
- **Project/README.md** describes the game, the campaign saves and replay modes.

On an iPhone, try the first flight, a stuck guardian, pause and resume during a dense wave, headphones and phone speakers, and the offline S06-to-S07 transition followed by a relaunch. Check that scores from Daily Sortie leave your campaign checkpoint intact.
