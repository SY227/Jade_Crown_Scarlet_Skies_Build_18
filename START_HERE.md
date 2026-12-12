# Jade Crown: Scarlet Skies · Build 22

## Play on your Mac

Extract the entire ZIP, open Terminal in the extracted folder and run the launcher. It opens Build 22 in an iPhone simulator. Use a Mac with full Xcode and an installed iOS 17 or later iPhone simulator runtime.

```bash
bash ./Run_Scarlet_Skies.sh
```

The simulator download includes the compiled app. The source download compiles the app the first time you run it. If you already play Scarlet Skies on a simulator, boot that simulator first to use its existing save, or pass its UDID with `--simulator`.

## Source project and device builds

The source ZIP can build a Release copy for your paired, unlocked iPhone running iOS 17 or later. Select the signing team in Xcode, enable Developer Mode on the phone, and use the device identifier shown in Xcode’s Devices and Simulators window. The command uses your installed development signing profile.

```bash
bash ./Run_Scarlet_Skies.sh --device YOUR_IPHONE_UDID
```

Open `Project/JadeCrownScarletSkies.xcodeproj` for the full Xcode project. For a full simulator test run use this command from the extracted source folder.

```bash
bash ./Run_Scarlet_Skies_Build_22_QA.sh
```

Add `--archive` on a Mac configured with the app’s signing team to create and verify a signed device archive. Use Xcode 26 or newer with an iOS 26 or newer SDK for submission. See `App_Store/Submission.md` for the physical iPhone and App Store checks.
