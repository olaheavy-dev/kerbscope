"""Tests for check_plates.py. Run by `make check-plates`.

The refused examples are joined from parts, so that this file passes the check. DVLA never gave out the
number 01 in this format, so they belong to no car.
"""

import contextlib
import io
import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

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

    def test_other_gaps(self):
        self.refused(*(START + gap + END for gap in ("  ", "-", "\u00a0", "%20", "&nbsp;", "\t")))

    def test_at_the_start_in_the_middle_and_at_the_end(self):
        self.refused(f"{SPACED} failed", f"The car {SPACED} failed", f"The car is {SPACED}", f"({JOINED}).", f'"{JOINED}"')

    def test_beside_an_underscore_and_after_an_escape(self):
        self.refused(f"case_{JOINED}_old", f'"first\\n{JOINED}"')

    def test_every_line_is_named(self):
        self.assertEqual(lines_with_plates(f"{JOINED}\nfine\r\n{SPACED}\r\n"), [1, 3])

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

    def test_a_short_commit_name_is_not_a_plate(self):
        self.allowed("ab" + "12" + "dfe")
        self.refused("AB" + "01" + "DFE")

    def test_mask(self):
        self.assertEqual(mask(f"cases/{JOINED}/{SPACED.lower()}.json"), "cases/[plate]/[plate].json")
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

    def test_a_deleted_file_is_passed_over(self):
        self.add("gone.md", b"Text")
        (self.folder / "gone.md").unlink()
        self.assertEqual(run()[0], 0)


class CommitMessage(InAFolder):
    def check(self, text: str) -> tuple[int, str]:
        Path("MESSAGE").write_text(text, encoding="utf-8")
        return run("--commit-message", "MESSAGE")

    def test_a_plate_is_refused_with_its_line(self):
        self.assert_refused(self.check(f"fix: a fault\n\nSeen on {SPACED}\n"), "commit message, line 3")

    def test_a_sample_passes(self):
        self.assertEqual(self.check("fix: a fault on YP17 KRI\n")[0], 0)

    def test_the_diff_that_git_shows_in_the_editor_is_not_part_of_the_message(self):
        self.assertEqual(self.check(f"fix: remove it\n{check_plates.SCISSORS}\n-{JOINED}\n")[0], 0)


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
