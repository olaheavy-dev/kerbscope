#!/usr/bin/env python3
"""Fail when the rules only work for one maker's agent.

Claude Code loads .claude/rules/ by itself. Other agents read only AGENTS.md, so it must name each file there.
A rule describes a role, such as "a strong agent with a fresh context", not a model. It knows the common
model names, not every one. A line about the model that the product itself uses ends with
<!-- product model -->.
"""

import re
import sys
from pathlib import Path

# Codex reads 32 KiB of rules in all, and Antigravity 24,000 bytes of one file:
# https://learn.chatgpt.com/docs/agent-configuration/agents-md.md and https://antigravity.google/docs/rules.md
MOST_BYTES = 24_000
MODEL = re.compile(
    r"\b(opus|sonnet|haiku|fable|claude[ -]\d[\w.-]*|gpt[ -]?(?:\d[\w.-]*|codex)|o[1-9](?:-\w+)?"
    r"|gemini[ -](?:\d[\w.-]*|pro|flash|ultra))\b",
    re.IGNORECASE,
)
PRODUCT = "<!-- product model -->"


def problems(rulebook: str, rules: dict[str, str]) -> list[str]:
    """What is wrong with AGENTS.md and the files in .claude/rules/, by path."""
    found = [f"AGENTS.md must name {path}" for path in sorted(rules) if f"`{path}`" not in rulebook]
    size = len(rulebook.encode())
    if size > MOST_BYTES:
        found.append(f"AGENTS.md has {size} bytes. Some agents stop reading at {MOST_BYTES}")
    for path, text in {"AGENTS.md": rulebook, **rules}.items():
        for number, line in enumerate(text.splitlines(), start=1):
            if PRODUCT not in line and (model := MODEL.search(line)):
                found.append(f"{path}:{number} names the model {model[0]!r}. Describe the role instead")
    return found


def main() -> int:
    rules = {str(path): path.read_text() for path in Path(".claude/rules").rglob("*.md")}
    found = problems(Path("AGENTS.md").read_text(), rules)
    for problem in found:
        print(problem, file=sys.stderr)
    if not found:
        print("Agent rules: every file is named, and no rule asks for one maker's model")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
