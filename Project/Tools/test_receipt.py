#!/usr/bin/env python3
"""Summarize the actual XCTest executions recorded by Xcode's xcresulttool (Xcode 16+)."""

import json
from pathlib import Path
import re
import sys


def test_cases(nodes):
    for node in nodes:
        if node.get("nodeType") == "Test Case":
            yield node
        yield from test_cases(node.get("children", []))


def summarize(project, report):
    expected = set()
    for directory in ("Tests", "UITests"):
        for source in (project / directory).glob("*.swift"):
            expected.update(re.findall(r"^\s*func\s+(test\w+)\s*\(", source.read_text(), re.M))
    if not expected:
        raise ValueError("The project contains no native test methods.")
    seen = set()
    failures = []
    for case in test_cases(report.get("testNodes", [])):
        identifier = case.get("nodeIdentifier") or case.get("name") or "(unknown)"
        # Swift XCTest reports ClassName/testMethod(); each retry is retained.
        for label in (identifier, case.get("name") or ""):
            method = re.search(r"\b(test\w+)(?:\(\)|\])?\s*$", label)
            if method:
                seen.add(method.group(1))
                break
        if case.get("result") != "Passed":
            failures.append(f"{identifier}: {case.get('result', 'missing result')}")
    for name in sorted(expected - seen):
        failures.append(name + ": execution missing")
    if failures:
        raise ValueError("\n".join(failures))
    return len(expected)


if __name__ == "__main__":
    try:
        count = summarize(Path(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text()))
    except (IndexError, KeyError, OSError, ValueError) as err:
        sys.exit("Native test receipt incomplete or failed:\n" + str(err))
    print(f"Confirmed {count} expected XCTest and UI test methods passed in the result bundle.")
