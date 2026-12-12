# Jade Crown: Scarlet Skies · Build 21

## Play on your Mac

Extract the entire ZIP, open Terminal in the extracted folder and run the launcher. It opens Build 21 in an iPhone simulator. Use a Mac with full Xcode and an installed iOS 17 or later iPhone simulator runtime.

```bash
bash ./Run_Scarlet_Skies.sh
```

The simulator download includes the compiled app. The source download compiles the app the first time you run it. If you already play Scarlet Skies on a simulator, boot that simulator first to use its existing save, or pass its UDID with `--simulator`.

## Source project and device builds

Open `Project/JadeCrownScarletSkies.xcodeproj` to build for a connected iPhone. For a full simulator test run use the following command from the extracted source folder.

```bash
bash ./Run_Scarlet_Skies_Build_21_QA.sh
```

Add `--archive` on a Mac configured with the app's signing team to create and verify a signed device archive.
