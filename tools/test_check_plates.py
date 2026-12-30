"""Tests for check_plates.py. Run by `make check-plates`.

The refused examples are joined from parts, so that this file passes the check. DVLA never gave out the
number 01 in this format, so they belong to no car.
"""

import contextlib
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from itertools import product
from pathlib import Path
from unittest import mock

import check_plates
from check_plates import EXAMPLES, lines_with_plates, main, mask

START, END = "XY01", "WVU"
JOINED = START + END
SPACED = f"{START} {END}"


def run(*args: str) -> tuple[int, str]:
    output = io.StringIO()
    with contextlib.redirect_stdout(output):
        status = main(list(args))
    return status, output.getvalue()


# What can stand between the parts of a plate, and still leave it readable.
GAPS = [
    *("", " ", "   ", "\t", "-", "_", "+", "*", "** ", " **", "`", "~", " - "),
    *("\u00a0", "\u2009", "\u202f", "\u3000", "\u200b", "\u2060", "\ufeff", "\u00ad", "\u2010", "\u2011", "\u2013", "\u2212"),
    *("%20", "%C2%A0", "&nbsp;", "&#160;", "</b> ", '{" "}', "\\n"),
    *("\n", "\r\n", " \n    ", "\n> ", "\n>> ", "\n- ", "\n* ", "\n# ", "\n// ", "\n * "),
]
CASES = [(START, END), (START.lower(), END.lower()), (START.capitalize(), END.lower()), (START, END.lower()), (START.lower(), END)]
# Text beside a plate. A letter in capitals or a number there makes it part of a longer code.
BESIDE = [("", ""), ("a ", " b"), ("(", ")"), ('"', '".'), ("**", "**"), ("_", "_"), ("/", "/"), ("\\n", "\\n"), ("%20", "%20"), ("\n", "\n")]


class EveryForm(unittest.TestCase):
    """Generated cases: gap, case and neighbour (#548 review)."""

    def assert_all_refused(self, texts: list[str]) -> None:
        missed = [ascii(text) for text in texts if not lines_with_plates(text)]
        self.assertEqual(missed, [], f"{len(missed)} of {len(texts)} pass")

    def test_each_gap_in_each_case_beside_each_neighbour(self):
        self.assert_all_refused(
            [f"{before}{start}{gap}{end}{after}" for gap, (start, end), (before, after) in product(GAPS, CASES, BESIDE)]
        )

    def test_the_digits_stand_apart_in_capitals(self):
        self.assert_all_refused(
            [f"{before}{START[:2]}{first}{START[2:]}{second}{END}{after}"
             for first, second, (before, after) in product(GAPS[1:], GAPS, BESIDE)]
        )

    def test_small_letters_joined_to_capitals(self):
        self.assert_all_refused(
            [f"{before}{START}{gap}{END}{after}" for gap, before, after in product(GAPS, ("", "car"), ("", "s"))]
        )

    def test_a_sample_passes_in_every_form(self):
        texts = [f"{before}{start}{gap}{end}{after}" for gap, (start, end), (before, after)
                 in product(GAPS, [("YP17", "KRI"), ("yp17", "kri"), ("AB12", "CDE")], BESIDE)]
        self.assertEqual([ascii(text) for text in texts if lines_with_plates(text)], [])


class Lines(unittest.TestCase):
    def refused(self, *texts: str) -> None:
        for text in texts:
            with self.subTest(text):
                self.assertEqual(lines_with_plates(text), [1])

    def allowed(self, *texts: str) -> None:
        for text in texts:
            with self.subTest(text):
                self.assertEqual(lines_with_plates(text), [])

    def test_upper_and_lower_case_with_and_without_the_space(self):
        self.refused(JOINED, SPACED, JOINED.lower(), SPACED.lower(), JOINED.capitalize(), SPACED.capitalize())

    def test_at_the_start_in_the_middle_and_at_the_end(self):
        self.refused(f"{SPACED} failed", f"The car {SPACED} failed", f"The car is {SPACED}", f"({JOINED}).", f'"{JOINED}"')

    def test_every_line_is_named(self):
        self.assertEqual(lines_with_plates(f"{JOINED}\nfine\r\n{SPACED}\r\n"), [1, 3])
        self.assertEqual(lines_with_plates(f"One\nTwo {START}\n> {END}"), [2])

    def test_an_empty_line_ends_a_plate(self):
        self.allowed(f"{START}\n\n{END}")

    def test_a_plate_beside_an_allowed_one(self):
        self.refused(f"YP17 KRI and {SPACED}", f"{EXAMPLES[0]},{JOINED}")

    def test_an_i_among_the_last_three_letters_is_allowed(self):
        self.allowed("YP17 KRI", "YP17KRI", "yp17 kri", "YP17 IRK", "YP17 KIR")

    def test_an_i_at_the_start_is_not_enough(self):
        self.refused("IX01" + END)

    def test_the_named_examples_are_allowed(self):
        self.allowed(*EXAMPLES, *(f"{plate[:4]} {plate[4:]}" for plate in EXAMPLES), EXAMPLES[0].lower())

    def test_a_longer_word_is_not_a_plate(self):
        self.allowed("A" + JOINED, JOINED + "A", JOINED + "2", "2" + JOINED)

    def test_a_place_and_a_word_are_not_a_plate(self):
        self.allowed("a garage in SW19 for brakes", "a garage in sw19 for brakes", "my bd18 van", "BD18 has rust")

    def test_amounts_and_dates_are_not_a_plate(self):
        self.allowed("is 45 mpg realistic", "IS 45 MPG REALISTIC", "to 30-day", "1 to 13 Mar", "on 29 and 30 May")

    def test_hashes_and_pictures_in_text_are_not_a_plate(self):
        self.allowed(f"integrity: sha512-{'x' * 60}/{JOINED}+{'y' * 20}==", f"url(data:font/woff2;base64,{'x' * 9}/{JOINED}/xx)")
        self.refused(f"sha512-{'x' * 60}== {JOINED}")

    def test_a_short_commit_name_is_not_a_plate(self):
        self.allowed("ab" + "12" + "dfe")
        self.refused("AB" + "01" + "DFE")

    def test_mask(self):
        self.assertEqual(mask(f"cases/{JOINED}/{SPACED.lower()}.json"), "cases/[plate]/[plate].json")
        self.assertEqual(mask("cases/%20" + JOINED), "cases/%20[plate]")
        self.assertEqual(mask("cases/YP17KRI.json"), "cases/YP17KRI.json")


class InAFolder(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.addCleanup(os.chdir, Path.cwd())
        os.chdir(self.folder)

    def assert_refused(self, result: tuple[int, str], *places: str) -> None:
        status, output = result
        self.assertEqual(status, 1)
        for place in places:
            self.assertIn(place, output)
        for part in (START, END):
            self.assertNotIn(part.lower(), output.lower())


class TrackedFiles(InAFolder):
    def add(self, name: str, content: bytes) -> None:
        path = self.folder / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(content)
        subprocess.run(["git", "add", name], check=True)

    def setUp(self):
        super().setUp()
        # A git hook sets GIT_DIR. With it, the commands below would change the project's own repository.
        for name in [name for name in os.environ if name.startswith("GIT_")]:
            self.addCleanup(os.environ.__setitem__, name, os.environ.pop(name))
        subprocess.run(["git", "init", "--quiet"], check=True)

    def test_the_file_and_line_are_named_and_the_plate_is_not(self):
        self.add("notes/a car.md", f"First\nIt is {SPACED}.\n".encode())
        self.assert_refused(run(), "notes/a car.md:2")

    def test_a_plate_in_a_file_name(self):
        self.add(f"cases/{JOINED}.json", b"{}")
        self.assert_refused(run(), "cases/[plate].json: in the file's name")

    def test_files_that_pass(self):
        self.add("sample.md", b"YP17 KRI\n")
        self.add("picture.png", b"\x89PNG\x00 " + JOINED.encode())
        (self.folder / "not-in-git.md").write_text(JOINED)
        self.assertEqual(run()[0], 0)

    def test_utf_16_text(self):
        for encoding in ("utf-16-le", "utf-16-be"):
            with self.subTest(encoding):
                self.add(f"{encoding}.txt", f"\ufeffFirst\n{SPACED}".encode(encoding))
                self.assert_refused(run(), f"{encoding}.txt:2")

    def test_what_is_staged_is_checked_when_the_file_has_changed_since(self):
        self.add("a.md", SPACED.encode())
        (self.folder / "a.md").write_text("Clean")
        self.assert_refused(run(), "a.md:1, as staged")

    def test_a_changed_file_that_is_not_staged_is_checked_too(self):
        self.add("a.md", b"Clean")
        (self.folder / "a.md").write_text(SPACED)
        self.assert_refused(run(), "a.md:1")

    def test_a_deleted_file_is_passed_over(self):
        self.add("gone.md", b"Text")
        (self.folder / "gone.md").unlink()
        self.assertEqual(run()[0], 0)

    def commit(self, message: str) -> None:
        subprocess.run(["git", "-c", "user.name=A", "-c", "user.email=a@example.com", "-c", "commit.gpgsign=false", "commit",
                        "--quiet", "--allow-empty", "--no-verify", "--cleanup=verbatim", "--message", message], check=True)

    def test_each_commit_message_in_a_range(self):
        self.commit(f"old: {SPACED}")
        self.commit("fix: one")
        self.assertEqual(run("--commits", "HEAD~1..HEAD")[0], 0)
        self.commit(f"fix: two\n\n# {SPACED}")
        name = subprocess.run(["git", "rev-parse", "--short=12", "HEAD"], check=True, capture_output=True, text=True).stdout.strip()
        self.assert_refused(run("--commits", "HEAD~2..HEAD"), f"message of commit {name}, line 3")

    def test_a_range_that_git_cannot_read_fails(self):
        script = [sys.executable, "-B", check_plates.__file__, "--commits", "no-such..HEAD"]
        self.assertNotEqual(subprocess.run(script, capture_output=True).returncode, 0)


class CommitMessage(InAFolder):
    def setUp(self):
        super().setUp()
        self.config("#")
        self.editor("vi")

    def config(self, mark: str) -> None:
        settings = {"GIT_CONFIG_COUNT": "1", "GIT_CONFIG_KEY_0": "core.commentChar", "GIT_CONFIG_VALUE_0": mark}
        change = mock.patch.dict(os.environ, settings)
        change.start()
        self.addCleanup(change.stop)

    def editor(self, command: str) -> None:
        """Git sets GIT_EDITOR to ":" for its hooks when it opened no editor."""
        change = mock.patch.dict(os.environ, {"GIT_EDITOR": command})
        change.start()
        self.addCleanup(change.stop)

    def check(self, text: str) -> tuple[int, str]:
        Path("MESSAGE").write_text(text, encoding="utf-8")
        return run("--commit-message", "MESSAGE")

    def test_a_plate_is_refused_with_its_line(self):
        self.assert_refused(self.check(f"fix: a fault\n\nSeen on {SPACED}\n"), "commit message, line 3")

    def test_a_sample_passes(self):
        self.assertEqual(self.check("fix: a fault on YP17 KRI\n")[0], 0)

    def test_the_lines_that_git_adds_in_the_editor_are_not_part_of_the_message(self):
        for config, mark in (("#", "#"), (";", ";"), ("auto", "%")):
            with self.subTest(config):
                self.config(config)
                status = f"\n{mark} Changes to be committed:\n{mark}\tdeleted:  {JOINED}.md\n{mark}\n"
                diff = f"{mark} ------------------------ >8 ------------------------\n{mark} Do not modify\n-{JOINED}\n"
                self.assertEqual(self.check("fix: remove it\n" + status)[0], 0)
                self.assertEqual(self.check("fix: remove it\n" + status + diff)[0], 0)
                self.assert_refused(self.check(f"fix: {SPACED}\n" + status + diff), "line 1")

    def test_a_marked_line_inside_the_message_is_checked(self):
        self.assert_refused(self.check(f"fix: a fault\n# {SPACED}\nMore\n# Git\n"), "line 2")

    def test_every_line_is_checked_when_git_opened_no_editor(self):
        self.editor(":")
        self.assert_refused(self.check(f"fix: a fault\n\n# {SPACED}\n"), "line 3")


class PullRequest(InAFolder):
    def check(self, title: str, body: str | None) -> tuple[int, str]:
        Path("event.json").write_text(json.dumps({"pull_request": {"title": title, "body": body}}))
        return run("--pull-request", "event.json")

    def test_a_plate_in_the_title(self):
        self.assert_refused(self.check(f"fix: {SPACED}", ""), "pull request title")

    def test_a_plate_in_the_text(self):
        self.assert_refused(self.check("fix: a fault", f"One\r\nTwo {JOINED}\r\n"), "pull request text, line 2")

    def test_a_clean_or_empty_text_passes(self):
        self.assertEqual(self.check("fix: a fault", "YP17 KRI")[0], 0)
        self.assertEqual(self.check("fix: a fault", None)[0], 0)


if __name__ == "__main__":
    unittest.main()
