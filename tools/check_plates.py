#!/usr/bin/env python3
"""Refuse a number plate that could belong to a real car (#548). This repository is public.

    tools/check_plates.py                          the text files in git, and their names
    tools/check_plates.py --commit-message FILE    a commit message (the commit-msg hook)
    tools/check_plates.py --pull-request FILE      a pull request's title and text, from GitHub's event file

It finds today's format: two letters, two digits, three letters. It does not find older formats, such as
A123 BCD, because they look like too much normal text. The output never repeats a plate: logs are public.
"""

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

# Clearly made up. For a new sample, use a plate with an I among its last three letters, such as YP17 KRI:
# DVLA does not give those out (#137), so they need no line here.
EXAMPLES = ["AA11AAA", "AA19AAA", "AB12CDE", "BB22BBB", "CC33CCC", "ZZ99ZZZ"]

# In capitals, in small letters, or as a phone writes it: "Ab12 cde". An escape such as \n may come before.
PLATE = re.compile(
    r"(?:(?<![A-Za-z0-9])|(?<=\\[nrt]))"
    r"(?:([A-Z]{2}[0-9]{2})(GAP)([A-Z]{3})|([A-Za-z][a-z][0-9]{2})(GAP)([a-z]{3}))"
    r"(?![A-Za-z0-9])".replace("GAP", r"(?:[ \t\u00a0]+|-|%20|&nbsp;)?")
)
# "sw19 for" is a place and a word. In capitals it is still refused.
WORDS = set(
    "all and any are but can car did for get got had has her his how its mot new not now off old one our out "
    "she the too two use van was who why with yes yet you".split()
)
# Git puts this line above the changes that `git commit --verbose` shows, and removes all that follows.
SCISSORS = "# ------------------------ >8 ------------------------"


def is_real_looking(match: re.Match[str]) -> bool:
    start, gap, end = (part or "" for part in (match.groups()[:3] if match[1] else match.groups()[3:]))
    if "I" in end.upper() or (start + end).upper() in EXAMPLES:
        return False
    if match[1]:
        return True
    # A short commit name, such as in the text of a Dependabot pull request, has only the letters a to f.
    return end not in WORDS if gap else not re.fullmatch(r"[a-f0-9]+", start + end)


def lines_with_plates(text: str) -> list[int]:
    return [
        number
        for number, line in enumerate(text.split("\n"), 1)
        if any(is_real_looking(match) for match in PLATE.finditer(line))
    ]


def mask(text: str) -> str:
    return PLATE.sub(lambda match: "[plate]" if is_real_looking(match) else match[0], text)


def in_tracked_files() -> list[str]:
    places = []
    names = subprocess.run(["git", "ls-files", "-z"], check=True, capture_output=True).stdout.decode()
    for name in filter(None, names.split("\0")):
        shown = mask(name)
        if shown != name:
            places.append(f"{shown}: in the file's name")
        path = Path(name)
        if not path.is_file():
            continue
        data = path.read_bytes()
        if b"\0" not in data:  # A picture or another file that is not text has one.
            places += [f"{shown}:{line}" for line in lines_with_plates(data.decode(errors="replace"))]
    return places


def in_commit_message(file: Path) -> list[str]:
    message = file.read_text(encoding="utf-8", errors="replace").split(SCISSORS)[0]
    return [f"commit message, line {line}" for line in lines_with_plates(message)]


def in_pull_request(file: Path) -> list[str]:
    pull_request = json.loads(file.read_text(encoding="utf-8"))["pull_request"]
    places = ["pull request title"] if lines_with_plates(pull_request["title"]) else []
    return places + [f"pull request text, line {line}" for line in lines_with_plates(pull_request["body"] or "")]


def main(args: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Refuse a number plate that could belong to a real car.")
    one = parser.add_mutually_exclusive_group()
    one.add_argument("--commit-message", type=Path, metavar="FILE")
    one.add_argument("--pull-request", type=Path, metavar="FILE")
    chosen = parser.parse_args(args)
    if chosen.commit_message:
        places = in_commit_message(chosen.commit_message)
    elif chosen.pull_request:
        places = in_pull_request(chosen.pull_request)
    else:
        places = in_tracked_files()
    if places:
        print("A number plate here could belong to a real car. Use one with an I among its last three letters, such as YP17 KRI:")
        print("\n".join(f"  {place}" for place in places))
        return 1
    print("Number plates: none that could belong to a real car")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
