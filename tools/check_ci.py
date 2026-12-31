#!/usr/bin/env python3
"""Fail on four mistakes in the workflows that nothing else would show.

- ci.yml leaves out a part of a browser suite: its tests are lost while `make check` stays green.
- A required check that sums up other jobs leaves one out, or does not run when one fails (#638).
- A workflow in the merge queue uses actions/checkout without Git's limit for a stuck download (#345):
  one stuck `git fetch` then takes a pull request out of the queue.
- A job in these files can publish an image, other than the one that the owner allowed, on `main` only (#274).
  A person who can push could still change a workflow on a branch of their own. This check cannot stop that.
"""

import json
import os
import re
import subprocess
import sys
import textwrap
from collections import defaultdict
from pathlib import Path

ROW = re.compile(r"^\s*- \{ suite: (\w+), part: (\d+)/(\d+) \}\s*$", re.MULTILINE)


ON_MAIN = "github.event_name == 'push' && github.ref == 'refs/heads/main'"
# The job in each workflow whose name is a required check on `main`.
SUMS_UP = {"ci.yml": "check", "backend-dotnet.yml": "dotnet"}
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


def read_workflows(texts: list[str]) -> list[dict]:
    """The files as data. Docker Compose reads YAML and keeps any part whose name starts with "x-" as it is, so
    no package is needed. A file that it cannot read stops this check."""
    # Compose takes these two words as its own and drops the value beside them, so a right could hide there.
    if any(word in text for text in texts for word in ("!reset", "!override")):
        sys.exit("A workflow may not contain !reset or !override")
    parts = "".join(f"x-{at}:\n{textwrap.indent(text, '  ')}\n" for at, text in enumerate(texts))
    read = subprocess.run(
        ["docker", "compose", "--env-file", os.devnull, "--project-name", "workflows", "--file", "-",
         "config", "--no-interpolate", "--format", "json"],
        input="services: {}\n" + parts, capture_output=True, text=True,
    )
    if read.returncode:
        sys.exit(f"Could not read the workflows:\n{read.stderr}")
    data = json.loads(read.stdout)
    return [data[f"x-{at}"] for at in range(len(texts))]


def can_write_packages(permissions: str | dict | None) -> bool:
    """With no permissions the repository's own setting decides, and that can be write. Words that we do not know count too."""
    if isinstance(permissions, dict):
        return permissions.get("packages", "none") not in ("none", "read")
    return permissions != "read-all"


def publishing_problems(name: str, workflow: dict) -> list[str]:
    found = []
    for job_name, job in workflow["jobs"].items():
        permissions = job.get("permissions", workflow.get("permissions"))
        if not can_write_packages(permissions):
            continue
        if (name, job_name) != ("containers.yml", "publish"):
            found.append(f"{name}: the job {job_name} can publish an image. Only publish in containers.yml may")
        elif permissions == "write-all" or job.get("if") != ON_MAIN or job.get("needs") != "containers":
            found.append(f"{name}: {job_name} must run on main only, after the containers test, with no right that it does not name")
    return found


def summing_up_problems(name: str, workflow: dict) -> list[str]:
    """GitHub waits only for the required check, so a job that it does not look at can fail and still merge."""
    if name not in SUMS_UP:
        return []
    at = SUMS_UP[name]
    job = workflow["jobs"].get(at, {})
    others = sorted(set(workflow["jobs"]) - {at})
    needs = job.get("needs", [])
    found = []
    if sorted([needs] if isinstance(needs, str) else needs) != others:
        found.append(f"{name}: {at} must need every other job: {', '.join(others)}")
    if job.get("if") != "always()":
        found.append(f"{name}: {at} must have `if: always()`, because GitHub counts a skipped check as passed")
    step = (job.get("steps") or [{}])[0]
    looks_at = {value: key for key, value in (step.get("env") or {}).items()}
    for other in others:
        word = looks_at.get(f"${{{{ needs.{other}.result }}}}")
        if not word or f'[ "${word}" = success ]' not in step.get("run", ""):
            found.append(f"{name}: {at} must fail when {other} did not succeed")
    return found


def has_compose() -> bool:
    try:
        return subprocess.run(["docker", "compose", "version"], capture_output=True).returncode == 0
    except FileNotFoundError:
        return False


if __name__ == "__main__":
    # GitHub reads both endings.
    files = sorted(path for path in Path(".github/workflows").iterdir() if path.suffix in (".yml", ".yaml"))
    workflows = {path.name: path.read_text() for path in files}
    errors = missing_parts(workflows["ci.yml"])
    for name, text in workflows.items():
        errors += missing_limits(name, text)
    if os.environ.get("CI") or has_compose():
        for name, data in zip(workflows, read_workflows(list(workflows.values())), strict=True):
            errors += publishing_problems(name, data) + summing_up_problems(name, data)
    else:
        print("Which jobs can publish, and what the required checks look at: not checked, because Docker Compose was not found")
    print("\n".join(errors) or "CI workflows: every browser part, every limit for a stuck download, every job behind a required check, and one job that publishes")
    sys.exit(bool(errors))
