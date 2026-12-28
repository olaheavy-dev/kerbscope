"""Tests for check_agent_rules.py. Run by `make check-agent-rules`."""

import unittest

from check_agent_rules import MOST_BYTES, problems

RULE = ".claude/rules/one.md"
NAMED = f"Read `{RULE}` first.\n"


class Problems(unittest.TestCase):
    def test_a_named_file_with_roles_only_is_fine(self):
        self.assertEqual(problems(NAMED, {RULE: "A strong agent reviews. Codex, Claude Code and Gemini may build."}), [])

    def test_a_file_that_is_not_named_is_found(self):
        self.assertEqual(problems("Nothing here.", {RULE: "Text"}), [f"AGENTS.md must name {RULE}"])

    def test_a_model_is_found_with_its_line(self):
        for name in ["Opus", "sonnet", "GPT 5", "gpt-5.5", "gpt-codex", "o3", "Gemini Pro", "gemini-3", "Claude 4.5"]:
            with self.subTest(name):
                found = problems(NAMED, {RULE: f"First line\nUse {name} here."})
                self.assertEqual(len(found), 1)
                self.assertIn(f"{RULE}:2", found[0])

    def test_a_marked_line_may_name_the_product_model(self):
        self.assertEqual(problems(NAMED, {RULE: "Haiku picks the facts. <!-- product model -->"}), [])

    def test_a_rulebook_that_is_too_long_is_found(self):
        self.assertEqual(len(problems(NAMED + "a" * MOST_BYTES, {RULE: "Text"})), 1)


if __name__ == "__main__":
    unittest.main()
