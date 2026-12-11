#!/usr/bin/env python3
"""Choose a usable iPhone from xcrun simctl list devices available -j."""
import json
import re
import sys
requested=sys.argv[1] if len(sys.argv)>1 else ''
devices=[]
for runtime,rows in json.load(sys.stdin)['devices'].items():
    match=re.search(r'\.iOS-(\d+)(?:-(\d+))?(?:-(\d+))?$',runtime)
    if not match:continue
    version=tuple(int(n or 0) for n in match.groups())
    if version<(17,0,0):continue
    for device in rows:
        if not device.get('isAvailable',True) or 'iPhone' not in (device.get('deviceTypeIdentifier','')+device.get('name','')):continue
        if not requested and device['name'].startswith('ScarletSkies-QA-'):continue
        if requested and device['udid'].lower()!=requested.lower():continue
        devices.append((device.get('state')=='Booted',version,device['name'],device['udid']))
if not devices:
    sys.exit('Install an iOS 17+ iPhone Simulator runtime for XCTest in Xcode, or select an available iPhone with --simulator UDID.')
print(max(devices)[3])
