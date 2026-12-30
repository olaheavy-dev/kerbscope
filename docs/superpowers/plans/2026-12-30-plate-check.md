# Plan: Refuse a real-looking number plate (#548)

- `tools/check_plates.py` finds plates in today's format, in capitals and small letters, also with a space, one line break, a hyphen or Markdown between the halves. It names the file and line, and never the plate, because logs are public.
- Allowed: a plate with an I among its last three letters (#137), and one short list of clearly made-up examples in the script. Other samples in the tests change to a plate with an I.
- `make check` and `make check-fast` run it on the text files in git, on what is staged where that differs, and on the files' names.
- A `pre-commit` hook runs it on the files, and a `commit-msg` hook on each commit message, without the changed files that Git lists in the editor and what is below its scissors line. It checks every other line, also one with a `#`, because `git commit --cleanup` can keep those. `make install` installs both.
- `.github/workflows/plate-check.yml` runs it on a pull request's title and text, also after an edit, and on the messages of its commits. It is a required check in `.github/rulesets/main.json`, which the owner applies with `make repo-settings` after the merge. It reads the title and text from GitHub's event file. A step's `env:` would show the text in the public log.
- Not covered, because they hit normal text or code: older formats, such as A123 BCD; digits that stand apart from the first letters, unless all is in capitals ("to 13 Mar"); a plate inside a longer code, or in small letters with a letter joined to it; small letters that end in a common word ("sw19 for") or could be a short commit name.
- Not covered, because no check reads them: issues, comments and branch names.
- Test: `tools/test_check_plates.py`. It makes each combination of gap, case and neighbour.
