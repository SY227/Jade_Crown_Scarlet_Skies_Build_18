#!/bin/bash
# Launch from either the source distribution or the prebuilt simulator package.
set -euo pipefail

usage() {
  echo 'Usage: bash Run_Scarlet_Skies.sh [--simulator UDID | --device IPHONE_UDID]'
  echo 'The full Xcode project supports --device for a paired, unlocked iPhone with development signing set up.'
  echo 'Builds if necessary, installs Build 22 and launches it in an available iPhone simulator.'
}

requested=''
target=simulator
case "${1:-}" in
  -h|--help) usage; exit 0 ;;
  --simulator|--device) [[ $# -eq 2 && -n "$2" ]] || { usage >&2; exit 2; }; target=${1#--}; requested="$2" ;;
  '') [[ $# -eq 0 ]] || { usage >&2; exit 2; } ;;
  *) usage >&2; exit 2 ;;
esac

root=$(cd -- "$(dirname -- "$0")" && pwd -P)
if [[ $(uname -s) != Darwin ]] || ! xcrun --find xcodebuild >/dev/null 2>&1; then
  echo 'Open this package on a Mac with full Xcode installed.' >&2
  exit 1
fi
name=JadeCrownScarletSkies
project="$root/Project/$name.xcodeproj"
if [[ "$target" == device ]]; then
  [[ -d "$project" ]] || { echo 'Use the full Xcode project ZIP for a physical iPhone.' >&2; exit 1; }
  xcrun --find devicectl >/dev/null
  derived="$HOME/Library/Caches/FoxForge/ScarletSkies/Build22-Device"
  xcodebuild -project "$project" -scheme "$name" -configuration Release \
    -destination "platform=iOS,id=$requested" -derivedDataPath "$derived" build
  app="$derived/Build/Products/Release-iphoneos/$name.app"
  python3 "$root/Project/Tools/check_archive.py" --unsigned-app "$app"
  /usr/bin/codesign --verify --deep --strict "$app"
  bundle=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist")
  xcrun devicectl device install app --device "$requested" "$app"
  xcrun devicectl device process launch --device "$requested" --terminate-existing "$bundle"
  echo 'Scarlet Skies 1.0 (22) is running on your iPhone.'
  exit 0
fi
udid=$(xcrun simctl list devices available -j | python3 "$root/Project/Tools/select_simulator.py" "$requested")
app="$root/$name.app"
if [[ ! -d "$app" ]]; then
  [[ -d "$project" ]] || { echo 'Extract the entire ZIP before running the launcher.' >&2; exit 1; }
  derived="$HOME/Library/Caches/FoxForge/ScarletSkies/Build22"
  echo 'Building Scarlet Skies 1.0 (22) for the selected iPhone simulator...'
  xcodebuild -project "$project" -scheme "$name" -configuration Release \
    -destination "platform=iOS Simulator,id=$udid" -derivedDataPath "$derived" CODE_SIGNING_ALLOWED=NO build
  app="$derived/Build/Products/Release-iphonesimulator/$name.app"
fi
build=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleVersion' "$app/Info.plist")
platform=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleSupportedPlatforms:0' "$app/Info.plist")
[[ "$build" == 22 && "$platform" == iPhoneSimulator ]] || { echo 'Expected the Build 22 iPhone simulator app in this package.' >&2; exit 1; }
bundle=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist")
developer_dir=${DEVELOPER_DIR:-$(xcode-select -p)}
echo 'Starting iPhone Simulator...'
xcrun simctl bootstatus "$udid" -b
open -a "$developer_dir/Applications/Simulator.app" --args -CurrentDeviceUDID "$udid"
xcrun simctl install "$udid" "$app"
xcrun simctl launch --terminate-running-process "$udid" "$bundle"
echo 'Scarlet Skies 1.0 (22) is running.'
