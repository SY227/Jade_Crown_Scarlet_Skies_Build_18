#!/bin/bash
# Launch from either the source distribution or the prebuilt simulator package.
set -euo pipefail

usage() {
  echo 'Usage: bash Run_Scarlet_Skies.sh [--simulator UDID]'
  echo 'Builds if necessary, installs Build 21 and launches it in an available iPhone simulator.'
}

requested=''
case "${1:-}" in
  -h|--help) usage; exit 0 ;;
  --simulator) [[ $# -eq 2 && -n "$2" ]] || { usage >&2; exit 2; }; requested="$2" ;;
  '') [[ $# -eq 0 ]] || { usage >&2; exit 2; } ;;
  *) usage >&2; exit 2 ;;
esac

root=$(cd -- "$(dirname -- "$0")" && pwd -P)
if [[ $(uname -s) != Darwin ]] || ! xcrun --find simctl >/dev/null 2>&1; then
  echo 'Open this package on a Mac with Xcode and an iPhone simulator runtime installed.' >&2
  exit 1
fi
udid=$(xcrun simctl list devices available -j | python3 "$root/Project/Tools/select_simulator.py" "$requested")
name=JadeCrownScarletSkies
app="$root/$name.app"
if [[ ! -d "$app" ]]; then
  project="$root/Project/$name.xcodeproj"
  [[ -d "$project" ]] || { echo 'Extract the entire ZIP before running the launcher.' >&2; exit 1; }
  derived="$HOME/Library/Caches/FoxForge/ScarletSkies/Build21"
  echo 'Building Scarlet Skies 1.0 (21) for the selected iPhone simulator...'
  xcodebuild -project "$project" -scheme "$name" -configuration Release \
    -destination "platform=iOS Simulator,id=$udid" -derivedDataPath "$derived" CODE_SIGNING_ALLOWED=NO build
  app="$derived/Build/Products/Release-iphonesimulator/$name.app"
fi
build=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$app/Info.plist")
platform=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleSupportedPlatforms:0' "$app/Info.plist")
[[ "$build" == 21 && "$platform" == iPhoneSimulator ]] || { echo 'Expected the Build 21 iPhone simulator app in this package.' >&2; exit 1; }
bundle=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist")
developer_dir=${DEVELOPER_DIR:-$(xcode-select -p)}
echo 'Starting iPhone Simulator...'
xcrun simctl bootstatus "$udid" -b
open -a "$developer_dir/Applications/Simulator.app" --args -CurrentDeviceUDID "$udid"
xcrun simctl install "$udid" "$app"
xcrun simctl launch --terminate-running-process "$udid" "$bundle"
echo 'Scarlet Skies 1.0 (21) is running.'
