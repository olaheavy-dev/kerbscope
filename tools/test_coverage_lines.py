"""The API report must credit both suites, without using old runs."""

import tempfile
import unittest
from pathlib import Path

from coverage_lines import missed


class CoverageLines(unittest.TestCase):
    def test_union_of_hits_and_gaps(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            for suite, data in (
                ("UnitTests", "DA:1,1\nDA:2,0\nDA:3,0"),
                ("AcceptanceTests", "DA:1,0\nDA:2,1\nDA:3,0\nDA:4,0"),
            ):
                (root / suite).mkdir()
                (root / suite / "coverage.info").write_text(
                    f"SF:{Path.cwd()}/backend/src/Example.cs\n{data}\nend_of_record\n"
                )
            self.assertEqual(missed(root), {"backend/src/Example.cs": [3, 4]})

    def test_missing_suite_does_not_claim_success(self):
        with tempfile.TemporaryDirectory() as folder, self.assertRaises(ValueError):
            missed(Path(folder))
