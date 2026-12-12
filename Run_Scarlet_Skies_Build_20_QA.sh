#!/bin/bash
# Build the installed Scarlet Skies project, then let Xcode run its native test suite.
set -eu
export SCARLET_QA_ROOT="$(cd -- "$(dirname -- "$0")" && pwd -P)"
exec python3 -I -u - "$@" <<'SCARLET_QA'
import argparse
import datetime
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile


APP = "JadeCrownScarletSkies"
INSTALL_NAME = "Jade_Crown_Scarlet_Skies_Build_20"
BOOT_ERROR = re.compile(
    r"data migration failed|failed to boot (?:the |an? )?(?:cloned )?(?:device|simulator)|"
    r"unable to boot (?:the |an? )?(?:cloned )?(?:device|simulator)|simulator device failed to boot|"
    r"unable to find a device matching the provided destination|"
    r"timed out waiting for (?:the )?(?:destination|simulator|device to boot)|"
    r"CoreSimulatorService connection became invalid|"
    r"(?:could not|failed to) (?:connect to|contact) (?:com\.apple\.)?CoreSimulatorService",
    re.I,
)
TEST_EVIDENCE = re.compile(
    r"Test Case ['“]|Test case ['“]|Test Suite .+ started at|"
    r"XCTAssert\w* failed|\bXCTFail\b|Failing tests:|"
    r"\bExecuted [1-9]\d* tests?\b|\.(?:swift|m|mm|c|h):\d+(?::\d+)?: error:",
    re.I,
)


def project_root(path):
    path = path.expanduser()
    if path.suffix == ".xcodeproj":
        path = path.parent
    if (path / "Project" / (APP + ".xcodeproj")).is_dir():
        path = path / "Project"
    pbx = path / (APP + ".xcodeproj") / "project.pbxproj"
    if pbx.is_file():
        builds = re.findall(r'"?CURRENT_PROJECT_VERSION"?\s*=\s*"?(\d+)"?\s*;', pbx.read_text())
        if builds and set(builds) == {"20"}:
            return path.resolve()
    return None


def locate(given):
    if given is not None:
        found = project_root(given)
        if found is None:
            raise ValueError("The specified folder does not contain Scarlet Skies build 20: " + str(given))
        return found
    beside_runner = project_root(Path(os.environ["SCARLET_QA_ROOT"]))
    if beside_runner is not None:
        return beside_runner
    desktop = Path.home() / "Desktop"
    candidates = [p for p in desktop.glob(INSTALL_NAME + "*")
                  if re.fullmatch(re.escape(INSTALL_NAME) + r"(?:-\d+)?", p.name) and p.is_dir()]
    candidates.sort(key=lambda p: p.stat().st_mtime, reverse=True)
    for candidate in candidates:
        found = project_root(candidate)
        if found is not None:
            return found
    raise ValueError("Build 20 was not found on Desktop. Pass --project '/path/to/Project'.")


def record(run, message):
    print(message, flush=True)
    with (run / "QA_STATUS.txt").open("a", encoding="utf-8") as out:
        print(message, file=out)


def command(args, log, timeout, errors=None):
    # Write directly to disk so large build logs stay available while Xcode is working.
    try:
        with log.open("w", encoding="utf-8") as out:
            if errors is None:
                return subprocess.run(args, stdout=out, stderr=subprocess.STDOUT, timeout=timeout).returncode
            with errors.open("w", encoding="utf-8") as err:
                return subprocess.run(args, stdout=out, stderr=err, timeout=timeout).returncode
    except subprocess.TimeoutExpired:
        with (errors or log).open("a", encoding="utf-8") as out:
            print("Runner wall-clock timeout after " + str(timeout) + " seconds.", file=out)
        return 124


def capture_supporting_logs(raw, folder):
    # XCTest's result bundle is authoritative. Keep decoder output separate from failed assertions.
    lines = raw.splitlines()
    media = [line for line in lines if "'WEBP'-_reader" in line]
    if media:
        (folder / "media-decoder.log").write_text("\n".join(media) + "\n")
    return len(media)


def excerpt(path):
    text = path.read_text(errors="replace")
    # Keep assertion text visible even when WebKit logs many process-teardown messages.
    lines = [line for line in text.splitlines() if line.strip() and
             not ("ProcessAssertion::acquireSync" in line and ("XPCConnectionTerminationWatchdog" in line or "WebKit Media Playback" in line)) and
             "WebProcess::markAllLayersVolatile" not in line and "'WEBP'-_reader" not in line]
    important = [line for line in lines if re.search(r"UI checkpoint|Journey (?:checkpoint|presentation)|Terrain (?:checkpoint|motion)|Visible (?:terrain|ground)|Timed out waiting for title-to-flight", line, re.I)]
    relevant = [line for line in lines if re.search(
        r"error:|XCTAssert.*failed|XCTFail|failed to boot|migration failed|"
        r"Timed out|exceeded execution time allowance|unable to find a device|fatal error|Native test receipt incomplete|execution missing|: Failed",
        line, re.I)]
    return "\n".join(list(dict.fromkeys(important + relevant or lines[-6:]))[:12])[:6500]


def bundle_failures(bundle, folder):
    output = folder / "test-summary.json"
    exported = command(["xcrun", "xcresulttool", "get", "test-results", "summary", "--path", str(bundle)],
                       output, 60, errors=folder / "test-summary-stderr.txt")
    if exported:
        return ""
    try:
        summary = json.loads(output.read_text())
        problems = []
        for failure in summary.get("testFailures", []):
            name = failure.get("testIdentifierString") or failure.get("testName") or "XCTest"
            detail = str(failure.get("failureText") or "").strip()
            if detail:
                problems.append(str(name) + "\n" + detail)
        return "\n".join(problems)[:10000]
    except (ValueError, TypeError, AttributeError):
        return ""


def phase(run, label, args, logfile, timeout):
    record(run, "START  " + label + "  (" + str(logfile) + ")")
    code = command(args, logfile, timeout)
    record(run, ("PASS   " if code == 0 else "FAIL   ") + label + (" (exit %d)" % code if code else ""))
    if code:
        print(excerpt(logfile), flush=True)
    return code


def devices(path, requested):
    groups = json.loads(path.read_text())["devices"]
    rows = []
    for runtime, group in groups.items():
        match = re.search(r"\.iOS-(\d+)(?:-(\d+))?(?:-(\d+))?$", runtime)
        if not match:
            continue
        version = tuple(int(v or 0) for v in match.groups())
        if version < (17, 0, 0):
            continue
        for row in group:
            name, udid = row.get("name", ""), row.get("udid", "")
            if not udid or not row.get("isAvailable", True) or "iPhone" not in (name + row.get("deviceTypeIdentifier", "")):
                continue
            if requested and udid.lower() != requested.lower():
                continue
            if not requested and name.startswith("ScarletSkies-QA-"):
                continue
            priority = (row.get("state") == "Booted", version, name, udid)
            rows.append((priority, {"name": name, "udid": udid, "runtime": runtime, "version": version}))
    rows.sort(key=lambda row: row[0], reverse=True)
    choices = [row[1] for row in rows]
    if not choices:
        detail = " with UDID " + requested if requested else ""
        raise ValueError("No available iPhone simulator running iOS 17 or newer" + detail + ". See " + str(path))
    first = choices[0]
    if requested or len(choices) == 1:
        return [first]
    other = next((d for d in choices[1:] if d["runtime"] != first["runtime"]), choices[1])
    return [first, other]


def has_cases(nodes):
    return any(n.get("nodeType") == "Test Case" or has_cases(n.get("children", [])) for n in nodes)


def diagnostics(folder, udid=None):
    free = shutil.disk_usage(folder).free / (1024 ** 3)
    (folder / "free-space.txt").write_text("Free space on QA volume: %.2f GiB\n" % free)
    command(["xcrun", "simctl", "list", "runtimes", "-j"], folder / "runtimes.json", 15,
            errors=folder / "runtimes-stderr.txt")
    if udid:
        predicate = '(process == "SpringBoard" OR process == "mobile_installation_proxy" OR process == "datamigrator" OR process == "installd") AND (messageType == error OR messageType == fault)'
        command(["xcrun", "simctl", "spawn", udid, "log", "show", "--style", "compact", "--last", "5m", "--predicate", predicate],
                folder / "simulator-services.log", 15)


def attempt(run, number, device, base, root):
    folder = run / ("attempt-" + str(number))
    folder.mkdir()
    udid = device["udid"]
    tag = device["name"] + " / " + device["runtime"] + " / " + udid
    record(run, "NATIVE DESTINATION  " + tag)
    bundle = folder / "SimulatorTests.xcresult"
    log = folder / "test.log"
    args = base + ["-scheme", APP, "-configuration", "Debug",
                   "-destination", "platform=iOS Simulator,id=" + udid, "-destination-timeout", "100",
                   "-parallel-testing-enabled", "NO", "-test-timeouts-enabled", "YES",
                   "-default-test-execution-time-allowance", "120", "-maximum-test-execution-time-allowance", "180",
                   "-resultBundlePath", str(bundle), "test"]
    record(run, "START  Free campaign and native tests  (" + str(log) + ")")
    code = command(args, log, 1200)
    raw = log.read_text(errors="replace")
    warnings = capture_supporting_logs(raw, folder)
    if warnings:
        record(run, f"WebKit reported {warnings} WebP decoder messages. See {folder / 'media-decoder.log'}")
    receipt = folder / "test-cases.json"
    evidence = TEST_EVIDENCE.search(raw) is not None
    receipt_code = 1
    if bundle.is_dir():
        record(run, "Xcode result bundle: " + str(bundle))
        exported = command(["xcrun", "xcresulttool", "get", "test-results", "tests", "--path", str(bundle)],
                           receipt, 120, errors=folder / "xcresulttool.log")
        if exported == 0:
            try:
                nodes = json.loads(receipt.read_text())["testNodes"]
                evidence = has_cases(nodes) or evidence
                receipt_code = command([sys.executable, "-I", str(root / "Tools/test_receipt.py"), str(root), str(receipt)],
                                       folder / "test-receipt.log", 60)
            except (ValueError, KeyError, TypeError, AttributeError):
                record(run, "Could not read the native test case list in " + str(receipt))
    if code == 0 and receipt_code == 0:
        record(run, "PASS   Free campaign and native tests")
        record(run, "PASS   Recorded test methods")
        print((folder / "test-receipt.log").read_text().strip())
        return 0, False
    failure = code or receipt_code or 1
    record(run, "FAIL   Native acceptance on " + tag + " (Xcode exit %d, receipt exit %d)" % (code, receipt_code))
    messages = [bundle_failures(bundle, folder)] if bundle.is_dir() else []
    if (folder / "test-receipt.log").is_file():
        messages.append(excerpt(folder / "test-receipt.log"))
    elif (folder / "xcresulttool.log").is_file():
        messages.append(excerpt(folder / "xcresulttool.log"))
    else:
        messages.append("Xcode did not produce a readable test case receipt.")
    messages.append(excerpt(log))
    details = "\n".join(msg for msg in messages if msg)
    (folder / "failure-summary.txt").write_text(details + "\n")
    record(run, "Failure details: " + str(folder / "failure-summary.txt"))
    print(details, flush=True)
    infrastructure = bool(code and BOOT_ERROR.search(raw) and not evidence)
    diagnostics(folder, None if evidence else udid)
    return failure, infrastructure


def main():
    parser = argparse.ArgumentParser(prog="Run_Scarlet_Skies_Build_20_QA.sh", description="Run both build configurations and all native build 20 tests on the installed Mac project.")
    parser.add_argument("--project", type=Path, help="Project folder, installation folder, or Xcode project")
    parser.add_argument("--archive", action="store_true", help="also build and verify a signed Release archive for iPhone")
    parser.add_argument("--simulator", help="use this available iPhone UDID only")
    parser.add_argument("--results", type=Path, default=Path.home() / "Library/Logs/ScarletSkiesQA",
                        help="parent folder for a new timestamped run")
    opt = parser.parse_args()
    logs = opt.results.expanduser().resolve()
    logs.mkdir(parents=True, exist_ok=True)
    run = Path(tempfile.mkdtemp(prefix="Native-" + datetime.datetime.now().strftime("%Y%m%d-%H%M%S") + "-", dir=str(logs)))
    record(run, "QA results: " + str(run))
    try:
        root = locate(opt.project)
        record(run, "Project: " + str(root))
        project = str(root / (APP + ".xcodeproj"))
        code = phase(run, "Build 20 project integrity", [sys.executable, "-I", str(root / "Tools/check_project.py")],
                     run / "project.log", 120)
        if code:
            return code
        node = shutil.which("node")
        if node and (root.parent / "QA").is_dir():
            combat_checks = [
                root / "Tools/check_guardian_scores.cjs", root / "Tools/check_guardian_recovery.cjs",
                *(root.parent / "QA" / name for name in
                  ["test_spirit_patterns.cjs", "test_route_setpieces.cjs", "test_risk.cjs", "test_replay.cjs",
                   "test_native_save.cjs"]),
            ]
            for check in combat_checks:
                code = phase(run, check.stem, [node, str(check)], run / (check.stem + ".log"), 180)
                if code:
                    return code
        else:
            record(run, "Standalone combat simulations require Node.js and the extracted QA directory.")
        code = phase(run, "Xcode version", ["xcodebuild", "-version"], run / "xcode-version.txt", 30)
        if code:
            return code
        base = ["xcodebuild", "-project", project, "-derivedDataPath", str(run / "DerivedData")]
        for configuration in ("Debug", "Release"):
            code = phase(run, configuration + " simulator build", base + ["-scheme", APP, "-configuration", configuration,
                         "-destination", "generic/platform=iOS Simulator", "CODE_SIGNING_ALLOWED=NO", "build"],
                         run / (configuration.lower() + ".log"), 900)
            if code:
                diagnostics(run)
                return code
        inventory = run / "available-devices.json"
        code = command(["xcrun", "simctl", "list", "devices", "available", "-j"], inventory, 60,
                       errors=run / "available-devices-stderr.txt")
        if code:
            record(run, "FAIL   Could not list available simulators. See " + str(run / "available-devices-stderr.txt"))
            diagnostics(run)
            return code
        for number, device in enumerate(devices(inventory, opt.simulator), 1):
            if number == 2:
                record(run, "Retrying on one alternative simulator after a destination failure before any test ran.")
            code, retry = attempt(run, number, device, base, root)
            if not retry:
                break
        if code == 0 and opt.archive:
            archive = run / "JadeCrownScarletSkies.xcarchive"
            code = phase(run, "Signed iPhone Release archive", base + ["-scheme", APP, "-configuration", "Release",
                         "-destination", "generic/platform=iOS", "-archivePath", str(archive), "archive"],
                         run / "archive.log", 1200)
            if code == 0:
                code = phase(run, "Verify signed archive", [sys.executable, "-I", str(root / "Tools/check_archive.py"), str(archive)],
                             run / "archive-verification.log", 180)
            if code == 0:
                record(run, "Signed device archive: " + str(archive))
        if code == 0:
            record(run, "Completed native QA. Results: " + str(run))
        else:
            record(run, "Native QA did not pass. Results: " + str(run))
        return code
    except (ValueError, OSError, KeyError) as error:
        record(run, "FAIL   " + str(error))
        return 1
    except KeyboardInterrupt:
        record(run, "INTERRUPTED. Results: " + str(run))
        return 130


if __name__ == "__main__":
    sys.exit(main())
SCARLET_QA
