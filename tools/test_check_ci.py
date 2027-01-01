"""Every way of writing a permission that can publish is found, wherever it stands (check_ci.py, #274)."""

import copy
import itertools
import re
import subprocess
import unittest
from pathlib import Path

from check_ci import ON_MAIN, SUMS_UP, missing_parts, publishing_problems, read_workflows, summing_up_problems, weight_problems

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


class SummingUp(unittest.TestCase):
    """The required checks look at every other job of their workflow, one change at a time (#638)."""

    def setUp(self):
        root = Path(__file__).resolve().parents[1] / ".github/workflows"
        self.workflows = dict(zip(SUMS_UP, read_workflows([(root / name).read_text() for name in SUMS_UP]), strict=True))

    def test_the_name_is_the_required_check_and_nothing_is_left_out(self):
        for name, title in {"ci.yml": "make check", "backend-dotnet.yml": "dotnet build and test"}.items():
            self.assertEqual(self.workflows[name]["jobs"][SUMS_UP[name]]["name"], title)
            self.assertEqual(summing_up_problems(name, self.workflows[name]), [])

    def test_each_way_to_miss_a_job_is_found(self):
        for name, at in SUMS_UP.items():
            jobs = self.workflows[name]["jobs"]
            changes = {
                "a new job": lambda all_jobs: all_jobs.update(extra={"steps": []}),
                "no if": lambda all_jobs: all_jobs[at].pop("if"),
                "another if": lambda all_jobs: all_jobs[at].update({"if": "success()"}),
                "no needs": lambda all_jobs: all_jobs[at].pop("needs"),
                "no such job": lambda all_jobs: all_jobs.pop(at),
            }
            for other in set(jobs) - {at}:
                changes[f"{other} not needed"] = lambda all_jobs, other=other: all_jobs[at]["needs"].remove(other)
            for word in jobs[at]["steps"][0]["env"]:
                changes[f"{word} not read"] = lambda all_jobs, word=word: all_jobs[at]["steps"][0]["env"].pop(word)
                changes[f"{word} not checked"] = lambda all_jobs, word=word: all_jobs[at]["steps"][0].update(
                    run=all_jobs[at]["steps"][0]["run"].replace(f'[ "${word}" = success ]', "true")
                )
                changes[f"{word} may fail"] = lambda all_jobs, word=word: all_jobs[at]["steps"][0].update(
                    run=all_jobs[at]["steps"][0]["run"].replace(f'"${word}" = success', f'"${word}" != success')
                )
            for what, edit in {
                "or": lambda run: run.replace(" && ", " || "),
                "or true": lambda run: run.rstrip() + " || true\n",
                "a line after it": lambda run: run.rstrip() + "\necho done\n",
                "a comment": lambda run: run.replace("\n[ ", "\n# [ "),
                "an early end": lambda run: "exit 0\n" + run,
                "a trap": lambda run: "trap 'exit 0' EXIT\n" + run,
                "a command in an echo": lambda run: 'echo "$(kill $$)"\n' + run,
                "nothing": lambda run: "",
            }.items():
                changes[what] = lambda all_jobs, edit=edit: all_jobs[at]["steps"][0].update(
                    run=edit(all_jobs[at]["steps"][0]["run"])
                )
            for each in jobs:
                changes[f"{each} may go wrong"] = lambda all_jobs, each=each: all_jobs[each].update(
                    {"continue-on-error": True}
                )
                changes[f"a step of {each} may go wrong"] = lambda all_jobs, each=each: all_jobs[each]["steps"][-1].update(
                    {"continue-on-error": True}
                )
            for more in ({"continue-on-error": True}, {"if": "success()"}):
                changes[f"the step has {more}"] = lambda all_jobs, more=more: all_jobs[at]["steps"][0].update(more)
            changes["a second step"] = lambda all_jobs: all_jobs[at]["steps"].insert(0, {"run": "true"})
            for what, change in changes.items():
                changed = copy.deepcopy(jobs)
                change(changed)
                with self.subTest(f"{name}: {what}"):
                    self.assertTrue(summing_up_problems(name, {"jobs": changed}))


class BrowserGroups(unittest.TestCase):
    """Every group of each browser is in the list once, and the owner's number of groups stays (#646)."""

    def test_a_browser_group_that_is_missing_or_listed_twice_is_found_for_any_number_of_groups(self):
        def rows(suite, parts, total):
            return "".join(f"          - {{ suite: {suite}, part: {part}/{total} }}\n" for part in parts)

        for total in range(1, 10):
            every = list(range(1, total + 1))
            whole = rows("chrome", every, total) + rows("safari", every, total)
            self.assertEqual([], missing_parts(whole), total)
            self.assertEqual(["no parts for safari"], missing_parts(rows("chrome", every, total)), total)
            for part in every:
                with self.subTest(total=total, part=part):
                    rest = [each for each in every if each != part]
                    wrong = f"safari must list each part once, from 1/{total} to {total}/{total}"
                    if rest:
                        self.assertEqual([wrong], missing_parts(rows("chrome", every, total) + rows("safari", rest, total)))
                    self.assertEqual([wrong], missing_parts(whole + rows("safari", [part], total)))

    def test_group_sizes_of_the_wrong_length_or_none_are_found_for_any_number_of_groups(self):
        def rows(total):
            return "".join(f"          - {{ suite: {suite}, part: {part}/{total} }}\n" for suite in ("chrome", "safari") for part in range(1, total + 1))

        def lists(total, safari):
            return f"WEIGHTS_chrome_{total} := {':'.join(['7'] * total)}\nWEIGHTS_safari_{total} := {safari}\n"

        for total in range(1, 10):
            good = ":".join(str(number) for number in range(1, total + 1))
            self.assertEqual([], weight_problems(rows(total), lists(total, good)), total)
            wrong = [f"WEIGHTS_safari_{total} must be {total} whole numbers above 0 with a colon between them"]
            for bad in (good + ":5", good[:-2] if total > 1 else "", good.replace("1", "0", 1), good + ":", good.replace("1", "1.5", 1), "x" + good):
                with self.subTest(total=total, bad=bad):
                    self.assertEqual(wrong, weight_problems(rows(total), lists(total, bad)))
            none = [f"mk/ci.mk has no WEIGHTS_safari_{total} for the {total} parts of safari"]
            self.assertEqual(none, weight_problems(rows(total), f"WEIGHTS_chrome_{total} := {':'.join(['7'] * total)}\n"))
            self.assertEqual(none, weight_problems(rows(total), lists(total + 1, good + ":3").replace(f"chrome_{total + 1} := 7:", f"chrome_{total} := ")))

    def test_the_group_sizes_in_the_make_file_fit_the_workflow(self):
        root = Path(__file__).resolve().parent.parent
        workflow = (root / ".github" / "workflows" / "ci.yml").read_text()
        self.assertEqual([], weight_problems(workflow, (root / "mk" / "ci.mk").read_text()))

    def test_make_hands_each_group_its_sizes(self):
        root = Path(__file__).resolve().parent.parent
        lists = dict(re.findall(r"^WEIGHTS_(\w+?)_6 := (\S+)$", (root / "mk" / "ci.mk").read_text(), re.MULTILINE))
        self.assertEqual({"chrome", "safari"}, set(lists))
        for suite, numbers in lists.items():
            said = subprocess.run(
                ["make", "--no-print-directory", "-n", "e2e-part", f"SUITE={suite}", "PART=2/6"],
                cwd=root, capture_output=True, text=True, check=True,
            ).stdout
            run = [line for line in said.splitlines() if "e2e:docker" in line]
            self.assertEqual(1, len(run), said)
            self.assertTrue(run[0].startswith(f"PWTEST_SHARD_WEIGHTS={numbers} "), run[0])
            self.assertIn("--shard=2/6", run[0])

    def test_the_workflow_has_six_groups_for_each_browser(self):
        workflow = (Path(__file__).resolve().parent.parent / ".github" / "workflows" / "ci.yml").read_text()
        for suite in ("chrome", "safari"):
            self.assertEqual(6, workflow.count(f"{{ suite: {suite}, part: "), suite)
        self.assertEqual([], missing_parts(workflow))


class HookDownloads(unittest.TestCase):
    def test_git_keeps_the_workflow_limits_for_hook_downloads(self):
        text = (Path(__file__).resolve().parents[1] / ".github/workflows/ci.yml").read_text()
        workflow_data = read_workflows([text])[0]
        steps = workflow_data["jobs"]["checks"]["steps"]
        check, = (step for step in steps if step.get("run") == "make check-without-browsers")
        env = check.get("env", {})
        entries = {
            env[f"GIT_CONFIG_KEY_{i}"]: env[f"GIT_CONFIG_VALUE_{i}"]
            for i in range(int(env.get("GIT_CONFIG_COUNT", 0)))
        }
        self.assertEqual(entries.get("http.lowSpeedLimit"), "${{ env.GIT_HTTP_LOW_SPEED_LIMIT }}")
        self.assertEqual(entries.get("http.lowSpeedTime"), "${{ env.GIT_HTTP_LOW_SPEED_TIME }}")


class WeeklyUpdates(unittest.TestCase):
    def test_only_dependabot_can_start_the_subject_with_bump(self):
        root = Path(__file__).resolve().parents[1]
        workflow = read_workflows([(root / ".github/workflows/pr-title.yml").read_text()])[0]
        pattern = workflow["jobs"]["conventional-title"]["steps"][0]["with"]["subjectPattern"]
        prefix = "${{ github.event.pull_request.user.login == 'dependabot[bot]' && '"
        self.assertTrue(pattern.startswith(prefix) and pattern.endswith("' }}"))
        bot, human = pattern.removeprefix(prefix).removesuffix("' }}").split("' || '")
        for subject, allowed in [("bump a package", True), ("Bump a package", False),
                                 ("Bump a package.", False), ("Add a package", False)]:
            self.assertEqual(bool(re.fullmatch(human, subject)), allowed, subject)
            self.assertEqual(bool(re.fullmatch(bot, subject)), allowed or subject == "Bump a package", subject)

    def test_tracing_stays_out_of_the_npm_groups(self):
        root = Path(__file__).resolve().parents[1]
        settings = read_workflows([(root / ".github/dependabot.yml").read_text()])[0]
        npm, = (entry for entry in settings["updates"] if entry["package-ecosystem"] == "npm")
        for name in ("npm-minor-and-patch", "npm-major"):
            self.assertEqual(npm["groups"][name].get("exclude-patterns"), ["@opentelemetry/instrumentation"])
        self.assertNotIn("ignore", npm)


if __name__ == "__main__":
    unittest.main()
