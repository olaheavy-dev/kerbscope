#!/usr/bin/env python3
"""Fail on two mistakes in the workflows that nothing else would show.

- ci.yml leaves out a part of a browser suite: its tests are lost while `make check` stays green.
- A workflow in the merge queue uses actions/checkout without Git's limit for a stuck download (#345):
  one stuck `git fetch` then takes a pull request out of the queue.
"""

import re
import sys
from collections import defaultdict
from pathlib import Path

ROW = re.compile(r"^\s*- \{ suite: (\w+), part: (\d+)/(\d+) \}\s*$", re.MULTILINE)


LIMITS = ("GIT_HTTP_LOW_SPEED_LIMIT", "GIT_HTTP_LOW_SPEED_TIME")


def missing_parts(workflow: str) -> list[str]:
    suites: dict[str, list[tuple[int, int]]] = defaultdict(list)
    for suite, part, total in ROW.findall(workflow):
        suites[suite].append((int(part), int(total)))
    found = [f"no parts for {name}" for name in ("chrome", "safari") if name not in suites]
    for suite, parts in suites.items():
        total = parts[0][1]
        if sorted(parts) != [(n, total) for n in range(1, total + 1)]:
            found.append(f"{suite} must list each part once, from 1/{total} to {total}/{total}")
    return found


def missing_limits(name: str, workflow: str) -> list[str]:
    if "  merge_group:" not in workflow or "uses: actions/checkout@" not in workflow:
        return []
    return [f"{name} must set {limit}" for limit in LIMITS if f"\n  {limit}: " not in workflow]


if __name__ == "__main__":
    workflows = {path.name: path.read_text() for path in sorted(Path(".github/workflows").glob("*.yml"))}
    errors = missing_parts(workflows["ci.yml"])
    for name, text in workflows.items():
        errors += missing_limits(name, text)
    print("\n".join(errors) or "CI workflows: every browser part, and every limit for a stuck download")
    sys.exit(bool(errors))
