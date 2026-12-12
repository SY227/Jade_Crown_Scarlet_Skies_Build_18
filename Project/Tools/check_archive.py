#!/usr/bin/env python3
"""Verify the archived device app's signature, identity and offline game before handoff."""
import argparse
import hashlib
import os
from pathlib import Path
import plistlib
import re
import subprocess
import sys


def digest(file):
    hasher = hashlib.sha256()
    with file.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            hasher.update(block)
    return hasher.hexdigest()


def verify_device_app(project, app):
    info = plistlib.loads((app / "Info.plist").read_bytes())
    required = {"CFBundleIdentifier": "SY0227.Jade-Crown--Scarlet-Skies",
                "CFBundleShortVersionString": "1.0", "CFBundleVersion": "22",
                "CFBundlePackageType": "APPL", "DTPlatformName": "iphoneos"}
    for key, expected in required.items():
        if str(info.get(key)) != expected:
            raise ValueError(f"Archived {key} is {info.get(key)!r}, expected {expected!r}.")
    if info.get("UIDeviceFamily") != [1] or info.get("CFBundleSupportedPlatforms") != ["iPhoneOS"]:
        raise ValueError("Archive does not target the supported iPhone device family and platform.")
    sdk = re.fullmatch(r"iphoneos(\d+)(?:\.\d+)*", str(info.get("DTSDKName", "")))
    if not sdk or int(sdk[1]) < 26 or int(info.get("DTXcode", 0)) < 2600:
        raise ValueError("Use Xcode 26 or newer with an iOS 26 or newer SDK for the submission build.")
    for forbidden in ("*.storekit", "*.xctest"):
        if next(app.rglob(forbidden), None):
            raise ValueError("Test-only storefront or test code shipped in the archive.")
    name = info.get("CFBundleExecutable", "")
    if not name or Path(name).name != name or not os.access(app / name, os.X_OK):
        raise ValueError("Archived application executable is missing.")
    privacy = plistlib.loads((app / "PrivacyInfo.xcprivacy").read_bytes())
    source_privacy = plistlib.loads((project / "App/PrivacyInfo.xcprivacy").read_bytes())
    if privacy != source_privacy:
        raise ValueError("Archived privacy manifest differs from the project.")
    def game_files(root):
        return {p.relative_to(root): p for p in root.rglob("*") if p.is_file()
                and p.name != ".DS_Store" and not p.name.startswith("._")}
    expected = game_files(project / "Web")
    bundled = game_files(app / "Web")
    if not expected or expected.keys() != bundled.keys():
        delta = sorted(str(p) for p in set(expected) ^ set(bundled))
        raise ValueError("Offline game resource inventory differs at " + ", ".join(delta[:8]))
    for path in sorted(expected):
        if digest(expected[path]) != digest(bundled[path]):
            raise ValueError(f"Archived offline game content differs at {path}.")
    subprocess.run(["/usr/bin/lipo", str(app / name), "-verify_arch", "arm64"], check=True)
    print(f"Verified iPhoneOS build {info['CFBundleVersion']}, {info['DTSDKName']}, "
          f"{len(expected)} bundled game files and the privacy manifest.")


def verify(project, archive):
    properties = plistlib.loads((archive / "Info.plist").read_bytes())["ApplicationProperties"]
    app = archive / "Products/Applications/JadeCrownScarletSkies.app"
    if properties.get("ApplicationPath") != "Applications/" + app.name:
        raise ValueError("Archive application product path differs from the selected scheme.")
    if not properties.get("Team") or not properties.get("SigningIdentity"):
        raise ValueError("Xcode did not record a signing team and identity.")
    verify_device_app(project, app)
    subprocess.run(["/usr/bin/codesign", "--verify", "--deep", "--strict", str(app)], check=True)
    signed_entitlements = subprocess.check_output(["/usr/bin/codesign", "-d", "--entitlements", ":-", str(app)])
    if plistlib.loads(signed_entitlements).get("com.apple.developer.game-center") is not True:
        raise ValueError("Signed iPhone archive lacks the Game Center entitlement.")
    print(f"Verified signature, signing team and Game Center entitlement for {archive}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", type=Path, help="signed .xcarchive or the .app with --unsigned-app")
    parser.add_argument("--unsigned-app", action="store_true", help="check the compiled device bundle without signing")
    args = parser.parse_args()
    try:
        project = Path(__file__).resolve().parents[1]
        if args.unsigned_app:
            verify_device_app(project, args.path)
        else:
            verify(project, args.path)
    except (OSError, ValueError, KeyError, plistlib.InvalidFileException, subprocess.CalledProcessError) as error:
        sys.exit("Archive check failed: " + str(error))
