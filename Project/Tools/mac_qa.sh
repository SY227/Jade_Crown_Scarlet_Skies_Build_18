#!/bin/bash
# Default run builds both configurations and tests the actual installed offline game.
set -euo pipefail
project_dir=$(cd "$(dirname "$0")/.." && pwd -P)
scheme=JadeCrownScarletSkies
xcode_project="$project_dir/$scheme.xcodeproj"
sim=''
boot_mode=recover
fresh=0
log_root="${HOME}/Library/Logs/ScarletSkiesQA"
only_validate=0
archive=0
usage() { cat <<'TXT'
bash Tools/mac_qa.sh [--simulator UDID] [--results DIR] [--fresh-simulator] [--validate-only] [--archive]
Default: validate resources, build Debug and Release for an available iOS 17+ iPhone simulator,
then run both XCTest and XCUITest against the free offline campaign. --archive additionally creates a signed iOS archive
using the selected team/account. An archive does not upload to App Store Connect.
Use --fresh-simulator for a temporary simulator of the selected model and runtime.
Temporary simulators are removed after the run. Other simulators and their data are preserved.
TXT
}
while [ "$#" -gt 0 ]; do
  case "$1" in
    --simulator) [ "$#" -ge 2 ] || { usage >&2; exit 2; }; sim=$2; boot_mode=selected; shift 2 ;;
    --results) [ "$#" -ge 2 ] || { usage >&2; exit 2; }; log_root=$2; shift 2 ;;
    --fresh-simulator) fresh=1; shift ;;
    --validate-only) only_validate=1; shift ;;
    --archive) archive=1; shift ;;
    --help|-h) usage; exit 0 ;;
    *) usage >&2; exit 2 ;;
  esac
done
command -v python3 >/dev/null || { echo "Install Xcode command-line tools (python3 is used only for standard-library checks)." >&2; exit 1; }
launcher="$project_dir/../Run_Scarlet_Skies_Build_20_QA.sh"
if [ "$only_validate" -eq 0 ] && [ "$fresh" -eq 0 ] && [ -f "$launcher" ]; then
  args=(--project "$project_dir" --results "$log_root")
  if [ -n "$sim" ]; then args+=(--simulator "$sim"); fi
  if [ "$archive" -eq 1 ]; then args+=(--archive); fi
  exec bash "$launcher" "${args[@]}"
fi
python3 "$project_dir/Tools/check_project.py"
if [ "$only_validate" -eq 1 ]; then exit 0; fi
[ "$(uname -s)" = Darwin ] || { echo "Xcode builds and the iPhone simulator require macOS." >&2; exit 1; }
command -v xcrun >/dev/null && xcrun --find xcodebuild >/dev/null || { echo "Select the full Xcode developer directory with xcode-select." >&2; exit 1; }
if [ "$fresh" -eq 1 ]; then boot_mode=fresh; fi
sim=$(xcrun simctl list devices available -j | python3 "$project_dir/Tools/select_simulator.py" "$sim")
mkdir -p "$log_root"
run=$(mktemp -d "$log_root/QA-$(date +%Y%m%d-%H%M%S).XXXXXX")
echo "QA artifacts: $run"
record() { printf '%s\n' "$*" | tee -a "$run/QA_STATUS.txt"; }
phase() {
  local label=$1 log=$2 code
  shift 2
  record "START  $label"
  if "$@" 2>&1 | tee "$run/$log"; then
    record "PASS   $label"
  else
    code=$?
    record "FAIL   $label (exit $code). Open $run/$log"
    # Retain all stderr in the phase log. Repeat only the actionable lines at the prompt.
    awk '/(swift|m|mm|c|h|cc|cpp):[0-9]+(:[0-9]+)?: error:|XCTAssert.*failed|TEST FAILED|BUILD FAILED/ {if (++n <= 8) print}' "$run/$log" >&2
    return "$code"
  fi
}
cleanup_owned_simulator() {
  local owned
  [ -s "$run/temporary-simulator.udid" ] || return 0
  IFS= read -r owned < "$run/temporary-simulator.udid"
  if [ "$owned" = "$source_sim" ] || ! [[ "$owned" =~ ^[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$ ]]; then
    record "Refusing to remove an unverified temporary simulator."
    return 0
  fi
  xcrun simctl shutdown "$owned" > "$run/simulator-cleanup.log" 2>&1 || true
  if ! xcrun simctl delete "$owned" >> "$run/simulator-cleanup.log" 2>&1; then
    record "Temporary simulator $owned could not be removed. See simulator-cleanup.log."
  fi
}
source_sim=$sim
trap cleanup_owned_simulator EXIT
trap 'record "INTERRUPTED. Results: $run"; exit 130' INT TERM
record "QA results: $run"
phase "Xcode version" xcode.txt xcodebuild -version
phase "Simulator boot" boot.log python3 "$project_dir/Tools/prepare_simulator.py" "$source_sim" "$run" "$boot_mode"
IFS= read -r sim < "$run/simulator.udid"
common=(-project "$xcode_project" -destination "platform=iOS Simulator,id=$sim" -derivedDataPath "$run/DerivedData")
phase "Debug build" debug.log xcodebuild "${common[@]}" -scheme "$scheme" -configuration Debug CODE_SIGNING_ALLOWED=NO build
phase "Release build" release.log xcodebuild "${common[@]}" -scheme "$scheme" -configuration Release CODE_SIGNING_ALLOWED=NO build
bundle="$run/SimulatorTests.xcresult"
test_status=0
phase "Free campaign and native tests" test.log xcodebuild "${common[@]}" -scheme "$scheme" -configuration Debug -parallel-testing-enabled NO -test-timeouts-enabled YES -default-test-execution-time-allowance 120 -maximum-test-execution-time-allowance 180 -resultBundlePath "$bundle" test || test_status=$?
if [ -d "$bundle" ]; then
  record "Xcode result bundle: $bundle"
  if xcrun xcresulttool get test-results tests --path "$bundle" > "$run/test-cases.json" 2> "$run/xcresulttool.log"; then
    # Verify that the intended native and UI methods actually ran. Skips or missing tests fail QA.
    review_status=0
    phase "Recorded test methods" test-receipt.log python3 "$project_dir/Tools/test_receipt.py" "$project_dir" "$run/test-cases.json" || review_status=$?
    if [ "$test_status" -eq 0 ]; then test_status=$review_status; fi
  else
    record "FAIL   Xcode could not read the test result bundle. Open $run/xcresulttool.log"
    if [ "$test_status" -eq 0 ]; then test_status=1; fi
  fi
else
  record "FAIL   No completed test bundle at $bundle"
  if [ "$test_status" -eq 0 ]; then test_status=1; fi
fi
if [ "$test_status" -ne 0 ]; then exit "$test_status"; fi
if [ "$archive" -eq 1 ]; then
  phase "Signed iOS archive" archive.log xcodebuild -project "$xcode_project" -scheme "$scheme" -destination 'generic/platform=iOS' -configuration Release -archivePath "$run/ScarletSkies.xcarchive" archive
  phase "Verify signed archive" archive-verification.log python3 -I "$project_dir/Tools/check_archive.py" "$run/ScarletSkies.xcarchive"
fi
record "Completed requested checks. Results: $run"
