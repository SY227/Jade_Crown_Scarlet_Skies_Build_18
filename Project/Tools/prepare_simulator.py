#!/usr/bin/env python3
"""Verify a CoreSimulator boot or make an isolated device of the same type and runtime."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import sys
import uuid


def simctl(*args, timeout=60):
    return subprocess.run(
        ['xcrun', 'simctl', *args], stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        text=True, timeout=timeout, check=False, errors='replace',
    )


def boot(udid):
    print('Waiting for iPhone simulator ' + udid, flush=True)
    try:
        status = simctl('bootstatus', udid, '-b', timeout=360)
        print(status.stdout, end='', flush=True)
        # An Xcode 27.2 bootstatus reported terminal migration failure with exit 0.
        failed = re.search(r'(?im)^\s*(?:Data Migration Failed|Boot Failed)\b|'
                           r'\bStatus\s*=\s*3\s*,\s*isTerminal\s*=\s*YES\b', status.stdout)
        if status.returncode or failed:
            return False
        # Verify that the booted device's installation service is answering.
        apps = simctl('listapps', udid, timeout=45)
        if apps.returncode:
            print(apps.stdout, end='', flush=True)
            return False
    except subprocess.TimeoutExpired as error:
        print('Timed out waiting for ' + ' '.join(error.cmd), flush=True)
        return False
    return True


def make_device(original, run):
    devices = simctl('list', 'devices', 'available', '-j')
    if devices.returncode:
        raise ValueError(devices.stdout.strip())
    for runtime, rows in json.loads(devices.stdout)['devices'].items():
        for device in rows:
            if device['udid'].lower() != original.lower():
                continue
            device_type = device.get('deviceTypeIdentifier')
            if not device_type:
                raise ValueError('The model identifier is missing for ' + original)
            name = 'ScarletSkies-QA-' + uuid.uuid4().hex[:12]
            print('Creating isolated ' + device_type + ' on ' + runtime, flush=True)
            created = simctl('create', name, device_type, runtime)
            if created.returncode:
                raise ValueError(created.stdout.strip())
            identifier = created.stdout.strip()
            if str(uuid.UUID(identifier)) != identifier.lower() or identifier.lower() == original.lower():
                raise ValueError('CoreSimulator did not return a new device UUID: ' + identifier)
            (run / 'temporary-simulator.udid').write_text(identifier + '\n')
            return identifier
    raise ValueError('The selected simulator is unavailable: ' + original)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source')
    parser.add_argument('run', type=Path)
    parser.add_argument('mode', choices=['selected', 'fresh', 'recover'])
    args = parser.parse_args()
    udid = args.source
    if args.mode == 'fresh':
        udid = make_device(udid, args.run)
    if not boot(udid):
        if args.mode != 'recover':
            raise ValueError('Simulator boot failed for ' + udid + '. See boot.log for the terminal status.')
        print('Automatic selection did not boot cleanly. Retrying on a new isolated iPhone.', flush=True)
        udid = make_device(udid, args.run)
        if not boot(udid):
            raise ValueError('The isolated simulator also failed to boot. See boot.log before running tests.')
    (args.run / 'simulator.udid').write_text(udid + '\n')
    print('Using verified simulator ' + udid, flush=True)


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, KeyError, subprocess.TimeoutExpired) as error:
        sys.exit('Simulator preparation failed: ' + str(error))
