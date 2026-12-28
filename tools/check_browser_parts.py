#!/usr/bin/env python3
"""Fail when .github/workflows/ci.yml does not run every part of a browser suite.

A missing part would lose its tests while `make check` stays green.
"""

import re
import sys
from collections import defaultdict
from pathlib import Path

ROW = re.compile(r"^\s*- \{ suite: (\w+), part: (\d+)/(\d+) \}\s*$", re.MULTILINE)


def problems(workflow: str) -> list[str]:
    suites: dict[str, list[tuple[int, int]]] = defaultdict(list)
    for suite, part, total in ROW.findall(workflow):
        suites[suite].append((int(part), int(total)))
    found = [f"no parts for {name}" for name in ("chrome", "safari") if name not in suites]
    for suite, parts in suites.items():
        total = parts[0][1]
        if sorted(parts) != [(n, total) for n in range(1, total + 1)]:
            found.append(f"{suite} must list each part once, from 1/{total} to {total}/{total}")
    return found


if __name__ == "__main__":
    errors = problems(Path(".github/workflows/ci.yml").read_text())
    print("\n".join(errors) or "Browser parts: complete")
    sys.exit(bool(errors))
