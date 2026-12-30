#!/usr/bin/env python3
"""Refuse a number plate that could belong to a real car (#548). This repository is public.

    tools/check_plates.py                          the text files in git, also as staged, and their names
    tools/check_plates.py --commit-message FILE    a commit message (the commit-msg hook)
    tools/check_plates.py --commits RANGE          the messages of the commits in a range
    tools/check_plates.py --pull-request FILE      a pull request's title and text, from GitHub's event file

It finds today's format: two letters, two digits, three letters, also with a space, a line break or Markdown
between them. The output never repeats a plate: logs are public. It does not find these, because they look
like too much normal text or code:
- older formats, such as A123 BCD
- digits that stand apart from the first letters, unless all is in capitals: "is 45 mpg", "to 13 Mar"
- a plate inside a longer code, or in small letters with a letter joined to it
- small letters at the end that are a common word ("sw19 for"), or that make a short commit name (a to f)
"""

import argparse
import json
import os
import re
import subprocess
import sys
from collections.abc import Iterator
from pathlib import Path

# Clearly made up. For a new sample, use a plate with an I among its last three letters, such as YP17 KRI:
# DVLA does not give those out (#137), so they need no line here.
EXAMPLES = ["AA11AAA", "AA19AAA", "AB12CDE", "BB22BBB", "CC33CCC", "ZZ99ZZZ"]

# Spaces, hyphens and marks of any kind, and how HTML, JSX and web addresses write a space or bold text.
FILLER = (
    r"(?:[^\S\r\n\v\f\x1c-\x1e\x85\u2028\u2029]|[-*_+`~\u00ad\u200b-\u200d\u2010-\u2015\u2060\u2212\ufeff]"
    r"|%20|%C2%A0|&nbsp;|&#160;|&#xa0;|\\[nrt]|</?[a-z]{1,10}>|\{\" \"\})"
)
# At most one line break, with the marks of a quote, a list or a comment on the next line.
GAP = rf"{FILLER}*(?:\r?\n(?:{FILLER}|[>#/|])*)?"
# Looks ahead only, so that a pair of letters that starts no plate cannot hide the next one.
PLATE = re.compile(rf"(?=([A-Za-z]{{2}})({GAP})([0-9]{{2}})({GAP})([A-Za-z]{{3}}))")
# Random letters: a package's hash in a lock file, and a picture or font inside a page.
RANDOM = re.compile(r"\bsha(?:1|256|384|512)-[A-Za-z0-9+/]+=*|;base64,[A-Za-z0-9+/=]+")
# "sw19 for" is a place and a word. Three capitals are still refused.
WORDS = set(
    "all and any are but can car did end for get got had has her his how its may mot new not now off old one our "
    "out per say see set she the too two use van was who why with yes yet you".split()
)
# Git puts this line above the changes that `git commit --verbose` shows, and removes all that follows.
SCISSORS = re.compile(r"\S+ -{24} >8 -{24}")
# How `git status` lists a file in the editor, after any comment character: "#<tab>deleted:    a.md".
LISTED_FILE = re.compile(
    r"[^\w\s]+\t(?P<label>(?:new file|modified|deleted|renamed|copied|typechange|unmerged"
    r"|both (?:added|modified|deleted)|(?:added|deleted) by (?:us|them)): +)?(?P<name>\S.*)"
)


def is_real_looking(match: re.Match[str]) -> bool:
    start, first_gap, digits, second_gap, end = match.groups()
    if "I" in end.upper() or (start + digits + end).upper() in EXAMPLES:
        return False
    # Each half is in capitals or in small letters. A phone writes "Ab12 cde".
    if not (start.isupper() or start[1].islower()) or not (end.isupper() or end.islower()):
        return False
    capitals = start.isupper() and end.isupper()
    # DVLA gives no I at the start: "IS 45 MPG".
    if first_gap and (not capitals or start[0] == "I"):
        return False

    before = match.string[max(0, match.start() - 3) : match.start()]
    if re.search(r"\\[nrt]$|%[0-9A-F]{2}$", before):
        before = ""
    joined = re.findall(r"[A-Za-z0-9]", before[-1:] + match.string[match.end(5) : match.end(5) + 1])
    if any(not (capitals and not first_gap and letter.islower()) for letter in joined):
        return False

    if end.isupper():
        return True
    # A short commit name, such as in the text of a Dependabot pull request, has only the letters a to f.
    return end not in WORDS if second_gap else not re.fullmatch(r"[a-f]+", start + end)


def plates(text: str) -> Iterator[re.Match[str]]:
    without_random = RANDOM.sub(lambda match: " " * len(match[0]), text)
    return filter(is_real_looking, PLATE.finditer(without_random))


def lines_with_plates(text: str) -> list[int]:
    """The line on which each plate starts."""
    return sorted({text.count("\n", 0, match.start()) + 1 for match in plates(text)})


def mask(text: str) -> str:
    for match in reversed(list(plates(text))):
        text = f"{text[: match.start()]}[plate]{text[match.end(5) :]}"
    return text


def git(*args: str) -> bytes:
    return subprocess.run(["git", *args], check=True, stdout=subprocess.PIPE).stdout


def lines_in_file(data: bytes) -> list[int]:
    if data.startswith((b"\xff\xfe", b"\xfe\xff")):
        return lines_with_plates(data.decode("utf-16", errors="replace"))
    # A picture or another file that is not text has a zero byte.
    return [] if b"\0" in data else lines_with_plates(data.decode(errors="replace"))


def in_tracked_files() -> list[str]:
    places = []
    changed = set(git("diff", "--name-only", "-z").decode().split("\0"))
    names = set()
    for entry in filter(None, git("ls-files", "--stage", "-z").decode().split("\0")):
        details, name = entry.split("\t", 1)
        mode, staged, _ = details.split()
        shown = mask(name)
        path = Path(name)
        if name not in names:
            names.add(name)
            if shown != name:
                places.append(f"{shown}: in the file's name")
            if path.is_file():
                places += [f"{shown}:{line}" for line in lines_in_file(path.read_bytes())]
        # A commit takes the staged text, which can differ from the file. Mode 100 is a file, not a link.
        if name in changed and mode.startswith("100"):
            places += [f"{shown}:{line}, as staged" for line in lines_in_file(git("cat-file", "blob", staged))]
    return places


def without_git_lines(message: str) -> str:
    """Empty the lines that are surely Git's own, so that the others keep their numbers.

    A hook cannot see `git commit --cleanup`, which can keep each line with a "#". So those are checked too.
    """
    # Git sets this for its hooks when it opened no editor. Then it adds nothing.
    if os.environ.get("GIT_EDITOR") == ":":
        return message
    lines = message.split("\n")
    for number, line in enumerate(lines):
        if SCISSORS.fullmatch(line.rstrip("\r")):
            return "\n".join(lines[:number])
        listed = LISTED_FILE.fullmatch(line)
        # Git gives a file that it does not follow no label, so that file must be there.
        if listed and (listed["label"] or os.path.lexists(listed["name"])):
            lines[number] = ""
    return "\n".join(lines)


def in_commit_message(file: Path) -> list[str]:
    message = without_git_lines(file.read_text(encoding="utf-8", errors="replace"))
    return [f"commit message, line {line}" for line in lines_with_plates(message)]


def in_commits(commits: str) -> list[str]:
    places = []
    for commit in git("log", "-z", "--format=%H%n%B", "--end-of-options", commits).decode(errors="replace").split("\0"):
        name, _, message = commit.partition("\n")
        places += [f"message of commit {name[:12]}, line {line}" for line in lines_with_plates(message)]
    return places


def in_pull_request(file: Path) -> list[str]:
    pull_request = json.loads(file.read_text(encoding="utf-8"))["pull_request"]
    places = ["pull request title"] if lines_with_plates(pull_request["title"]) else []
    return places + [f"pull request text, line {line}" for line in lines_with_plates(pull_request["body"] or "")]


def main(args: list[str]) -> int:
    parser = argparse.ArgumentParser(description="Refuse a number plate that could belong to a real car.")
    one = parser.add_mutually_exclusive_group()
    one.add_argument("--commit-message", type=Path, metavar="FILE")
    one.add_argument("--commits", metavar="RANGE")
    one.add_argument("--pull-request", type=Path, metavar="FILE")
    chosen = parser.parse_args(args)
    if chosen.commit_message:
        places = in_commit_message(chosen.commit_message)
    elif chosen.commits:
        places = in_commits(chosen.commits)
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
