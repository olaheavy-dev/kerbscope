"""Every way of writing a permission that can publish is found, wherever it stands (check_ci.py, #274)."""

import itertools
import unittest

from check_ci import ON_MAIN, publishing_problems, read_workflows

# What stands after "permissions:", with > for one more level of space.
CAN_WRITE = [
    " write-all",
    ' "write-all"',
    " 'write-all'  # why",
    "\n>packages: write",
    "\n>packages:  write",
    "\n>packages : write",
    '\n>"packages": write',
    "\n>'packages': 'write'",
    '\n>packages: "write"',
    "\n>packages: write # why",
    "\n>contents: read\n>packages: write",
    "\n>packages:\n>>write",
    "\n>? packages\n>: write",
    '\n>"pack\\u0061ges": write',
    "\n>packages: &right write\n>actions: *right",
    " {packages: write}",
    ' {"packages":write}',
    " { contents: read,\n>>packages: write }",
    " &all\n>packages: write",
    None,  # no permissions at all: the repository's setting decides, and it can be write
]
CANNOT_WRITE = [
    " {}",
    " read-all",
    "\n>contents: read",
    "\n>packages: read",
    '\n>"packages": none',
    "\n>contents: write # not packages: write",
]
FILES = ["other.yml", "other.yaml", "containers.yml"]


def permissions(form: str | None, depth: int) -> str:
    if form is None:
        return ""
    return "  " * depth + "permissions:" + form.replace(">>", "  " * (depth + 2)).replace(">", "  " * (depth + 1)) + "\n"


def workflow(whole: str | None, job: str | None, name: str = "job", more: str = "") -> str:
    return (
        "on:\n  push:\n" + permissions(whole, 0) + f"jobs:\n  {name}:\n{more}    runs-on: ubuntu-24.04\n"
        + permissions(job, 2) + "    steps:\n      - run: |\n          echo ${{ github.sha }} $HOME\n"
    )


class Publishing(unittest.TestCase):
    def problems(self, texts: list[tuple[str, str]]) -> list[list[str]]:
        # Two files can have one name here, so each is asked about alone.
        read = read_workflows([text for _, text in texts])
        return [publishing_problems(name, data) for (name, _), data in zip(texts, read, strict=True)]

    def test_each_way_to_write_packages_is_found(self):
        cases = [(file, workflow(None, form)) for file, form in itertools.product(FILES, CAN_WRITE)]
        cases += [(file, workflow(form, None)) for file, form in itertools.product(FILES, CAN_WRITE)]
        cases += [(file, workflow(safe, form)) for file, safe, form in itertools.product(FILES, CANNOT_WRITE, CAN_WRITE) if form]
        for case, found in zip(cases, self.problems(cases), strict=True):
            self.assertTrue(found, case[1])

    def test_words_that_make_compose_drop_a_value_stop_the_check(self):
        for word in ("!reset", "!override"):
            with self.subTest(word), self.assertRaises(SystemExit):
                read_workflows([f"jobs:\n  a:\n    permissions: {word} {{packages: write}}\n"])

    def test_a_job_that_cannot_write_packages_passes(self):
        cases = [(file, workflow(None, form)) for file, form in itertools.product(FILES, CANNOT_WRITE)]
        cases += [(file, workflow(form, None)) for file, form in itertools.product(FILES, CANNOT_WRITE)]
        for case, found in zip(cases, self.problems(cases), strict=True):
            self.assertEqual(found, [], case[1])

    def test_only_the_one_job_on_main_after_the_test_may_publish(self):
        right = f"    needs: containers\n    if: {ON_MAIN}\n"
        cases = [
            ("containers.yml", workflow(" {}", " {packages: write}", "publish", right)),
            ("containers.yml", workflow(" {}", " {packages: write}", "publish", "    needs: containers\n")),
            ("containers.yml", workflow(" {}", " {packages: write}", "publish", f"    if: {ON_MAIN}\n")),
            ("containers.yml", workflow(" {}", " {packages: write}", "publish", right.replace("&&", "||"))),
            ("containers.yaml", workflow(" {}", " {packages: write}", "publish", right)),
            ("containers.yml", workflow(" {}", " write-all", "publish", right)),
        ]
        allowed, *refused = self.problems(cases)
        self.assertEqual(allowed, [])
        for case, found in zip(cases[1:], refused, strict=True):
            self.assertTrue(found, case[1])


if __name__ == "__main__":
    unittest.main()
