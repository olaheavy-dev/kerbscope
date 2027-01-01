#!/usr/bin/env python3
"""Fail when the backend has no fresh Release build (#646).

`tools/inspect-backend.sh` reads the Release build and does not make one. With no build, or an old one,
ReSharper finds "0 warnings" and proves nothing. So every project of the solution must have a Release
build that is newer than its own C# and feature files, its project file and the settings that all projects share.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

BUILD = "Run this first: dotnet build backend/Kerbscope.slnx --configuration Release"
MADE_BY_A_BUILD = {"bin", "obj"}
# What a person writes in a project. Reqnroll makes a `.feature.cs` from each `.feature`, beside it and again for each
# configuration, so a Debug build would make a good Release build look old.
SOURCES = ("*.cs", "*.feature")
MADE_FROM_A_FEATURE = ".feature.cs"
# For every project. `global.json` is not here: a change to it makes no new build, so the check could never pass again.
SHARED = ("Directory.Build.props", "Directory.Packages.props")


def projects(solution: Path) -> list[Path]:
    """The project files that the solution names."""
    return [solution.parent / path for path in re.findall(r'<Project Path="([^"]+)"', solution.read_text())]


def sources(project: Path) -> list[Path]:
    folder = project.parent
    written = [
        file
        for pattern in SOURCES
        for file in folder.rglob(pattern)
        if not file.name.endswith(MADE_FROM_A_FEATURE)
        and not MADE_BY_A_BUILD.intersection(file.relative_to(folder).parts)
    ]
    return [project, *written]


def problems(solution: Path) -> list[str]:
    """A file that was deleted after the build leaves no time to read, so that is not found."""
    backend = solution.parent
    shared = [backend / name for name in SHARED if (backend / name).exists()]
    found = []
    for project in projects(solution):
        name = project.stem
        builds = list(project.parent.glob(f"bin/Release/*/{name}.dll"))
        if not builds:
            found.append(f"{name} has no Release build.")
            continue
        built = max(build.stat().st_mtime for build in builds)
        newest = max(sources(project) + shared, key=lambda file: file.stat().st_mtime)
        if newest.stat().st_mtime > built:
            found.append(f"{name} was built before {newest.relative_to(backend)} changed.")
    return found


def main() -> int:
    found = problems(Path(__file__).resolve().parent.parent / "backend" / "Kerbscope.slnx")
    for problem in found:
        print(f"check_release_build: {problem}", file=sys.stderr)
    if found:
        print(f"check_release_build: the C# check needs a fresh Release build. {BUILD}", file=sys.stderr)
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
