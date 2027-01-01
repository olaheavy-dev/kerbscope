#!/usr/bin/env python3
"""Fail when the backend has no fresh Release build (#646).

`tools/inspect-backend.sh` reads the Release build and does not make one. With no build, or an old one,
ReSharper finds "0 warnings" and proves nothing. So every project of the solution must have a Release
build that is newer than its own C# files and its project file.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

BUILD = "Run this first: dotnet build backend/Kerbscope.slnx --configuration Release"
MADE_BY_A_BUILD = {"bin", "obj"}


def projects(solution: Path) -> list[Path]:
    """The project files that the solution names."""
    return [solution.parent / path for path in re.findall(r'<Project Path="([^"]+)"', solution.read_text())]


def problems(solution: Path) -> list[str]:
    found = []
    for project in projects(solution):
        name, folder = project.stem, project.parent
        builds = list(folder.glob(f"bin/Release/*/{name}.dll"))
        if not builds:
            found.append(f"{name} has no Release build.")
            continue
        built = max(build.stat().st_mtime for build in builds)
        sources = [project] + [
            file
            for file in folder.rglob("*.cs")
            if not MADE_BY_A_BUILD.intersection(file.relative_to(folder).parts)
        ]
        newest = max(sources, key=lambda file: file.stat().st_mtime)
        if newest.stat().st_mtime > built:
            found.append(f"{name} was built before {newest.relative_to(solution.parent)} changed.")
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
