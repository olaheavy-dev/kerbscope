#!/usr/bin/env python3
"""Fail on three mistakes in the workflows that nothing else would show.

- ci.yml leaves out a part of a browser suite: its tests are lost while `make check` stays green.
- A workflow in the merge queue uses actions/checkout without Git's limit for a stuck download (#345):
  one stuck `git fetch` then takes a pull request out of the queue.
- A job can publish an image, other than the one job that the owner allowed, on `main` only (#274).
"""

import re
import sys
from collections import defaultdict
from pathlib import Path

ROW = re.compile(r"^\s*- \{ suite: (\w+), part: (\d+)/(\d+) \}\s*$", re.MULTILINE)


ON_MAIN = "github.event_name == 'push' && github.ref == 'refs/heads/main'"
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


def publishing_problems(name: str, workflow: str) -> list[str]:
    jobs = re.split(r"^  (?=[\w-]+:$)", workflow.partition("\njobs:\n")[2], flags=re.MULTILINE)[1:]
    before_jobs = workflow.partition("\njobs:\n")[0]
    found = [f"{name} gives a right to write packages to every job"] if "packages: write" in before_jobs else []
    for job in jobs:
        if "packages: write" not in job:
            continue
        job_name = job.partition(":")[0]
        if (name, job_name) != ("containers.yml", "publish"):
            found.append(f"{name}: only the job publish in containers.yml may publish an image, not {job_name}")
        elif f"\n    if: {ON_MAIN}\n" not in job or "\n    needs: containers\n" not in job:
            found.append(f"{name}: {job_name} must run on main only, after the containers test")
    return found


if __name__ == "__main__":
    workflows = {path.name: path.read_text() for path in sorted(Path(".github/workflows").glob("*.yml"))}
    errors = missing_parts(workflows["ci.yml"])
    for name, text in workflows.items():
        errors += missing_limits(name, text) + publishing_problems(name, text)
    print("\n".join(errors) or "CI workflows: every browser part, every limit for a stuck download, and one job that publishes")
    sys.exit(bool(errors))
