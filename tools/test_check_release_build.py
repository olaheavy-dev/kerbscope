"""A missing or old Release build is named, and a fresh one passes (check_release_build.py, #646)."""

import os
import tempfile
import unittest
from pathlib import Path

from check_release_build import BUILD, problems, projects

SOLUTION = """<Solution>
  <Folder Name="/src/">
    <Project Path="src/App/App.csproj" />
    <Project Path="src/Lib/Lib.csproj" />
  </Folder>
</Solution>
"""


class ReleaseBuild(unittest.TestCase):
    def setUp(self) -> None:
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.backend = Path(folder.name) / "backend"
        self.clock = 1_000_000
        self.write("Kerbscope.slnx", SOLUTION)
        for name in ("App", "Lib"):
            self.write(f"src/{name}/{name}.csproj", "<Project />")
            self.write(f"src/{name}/Code.cs", "class Code;")
            # A build also leaves C# files of its own. They are no source.
            self.write(f"src/{name}/obj/Release/net11.0/Made.cs", "class Made;")
        for name in ("App", "Lib"):
            self.write(f"src/{name}/bin/Release/net11.0/{name}.dll", "built")

    def write(self, path: str, text: str) -> None:
        """Each file is one second newer than the one before."""
        file = self.backend / path
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(text)
        self.clock += 1
        os.utime(file, (self.clock, self.clock))

    def found(self) -> list[str]:
        return problems(self.backend / "Kerbscope.slnx")

    def test_a_fresh_build_passes(self) -> None:
        self.assertEqual([], self.found())

    def test_a_project_with_no_release_build_is_named(self) -> None:
        (self.backend / "src/Lib/bin/Release/net11.0/Lib.dll").unlink()
        self.assertEqual(["Lib has no Release build."], self.found())

    def test_a_debug_build_does_not_count(self) -> None:
        (self.backend / "src/Lib/bin/Release/net11.0/Lib.dll").unlink()
        self.write("src/Lib/bin/Debug/net11.0/Lib.dll", "built")
        self.assertEqual(["Lib has no Release build."], self.found())

    def test_a_source_file_changed_after_the_build_is_named(self) -> None:
        self.write("src/App/Deep/More.cs", "class More;")
        self.assertEqual(["App was built before src/App/Deep/More.cs changed."], self.found())

    def test_a_project_file_changed_after_the_build_is_named(self) -> None:
        self.write("src/App/App.csproj", "<Project><!-- changed --></Project>")
        self.assertEqual(["App was built before src/App/App.csproj changed."], self.found())

    def test_a_feature_file_changed_after_the_build_is_named(self) -> None:
        self.write("src/App/Features/Audit.feature", "Feature: Audit")
        self.assertEqual(["App was built before src/App/Features/Audit.feature changed."], self.found())

    def test_the_code_that_a_debug_build_makes_from_a_feature_does_not_count(self) -> None:
        self.write("src/App/Features/Audit.feature.cs", "class MadeByAnyBuild;")
        self.assertEqual([], self.found())

    def test_settings_for_all_projects_changed_after_the_build_name_every_project(self) -> None:
        for name in ("Directory.Build.props", "Directory.Packages.props"):
            with self.subTest(name):
                self.write(name, "<Project />")
                self.assertEqual(
                    [f"App was built before {name} changed.", f"Lib was built before {name} changed."], self.found()
                )
                (self.backend / name).unlink()

    def test_a_new_build_clears_it(self) -> None:
        self.write("src/App/Code.cs", "class Changed;")
        self.write("src/App/bin/Release/net11.0/App.dll", "built again")
        self.assertEqual([], self.found())

    def test_every_project_of_the_real_solution_is_read(self) -> None:
        solution = Path(__file__).resolve().parent.parent / "backend" / "Kerbscope.slnx"
        found = projects(solution)
        self.assertEqual(len(list(solution.parent.glob("*/*/*.csproj"))), len(found))

    def test_the_message_says_what_to_run(self) -> None:
        self.assertIn("dotnet build backend/Kerbscope.slnx --configuration Release", BUILD)


if __name__ == "__main__":
    unittest.main()
