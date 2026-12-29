"""Combine the two Coverlet LCOV files from a single run."""

import sys
from collections import defaultdict
from pathlib import Path


def missed(root: Path) -> dict[str, list[int]]:
    lines = defaultdict(set)
    covered = defaultdict(set)
    for suite in ("UnitTests", "AcceptanceTests"):
        found = False
        for report in (root / suite).rglob("*.info"):
            source = None
            for row in report.read_text().splitlines():
                if row.startswith("SF:"):
                    path = Path(row[3:]).resolve()
                    source = path.relative_to(Path.cwd()).as_posix() if path.is_relative_to(Path.cwd() / "backend/src") else None
                elif source and row.startswith("DA:"):
                    number, count, *_ = row[3:].split(",")
                    found = True
                    lines[source].add(int(number))
                    if int(count) > 0:
                        covered[source].add(int(number))
        if not found:
            raise ValueError(f"No backend source lines in {suite} coverage")
    return {file: sorted(numbers - covered[file]) for file, numbers in lines.items() if numbers - covered[file]}


if __name__ == "__main__":
    gaps = missed(Path(sys.argv[1]))
    print("Lines not run by either suite:")
    for name, missing in sorted(gaps.items()):
        print(f"{name}: {', '.join(map(str, missing))}")
