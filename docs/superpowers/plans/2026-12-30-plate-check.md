# Plan: Refuse a real-looking number plate (#548)

- `tools/check_plates.py` finds plates in today's format, in capitals and small letters, with or without a space. It names the file and line, and never the plate, because logs are public.
- Allowed: a plate with an I among its last three letters (#137), and one short list of clearly made-up examples in the script. Other samples in the tests change to a plate with an I.
- `make check` and `make check-fast` run it on the text files in git and on their names.
- A `commit-msg` hook runs it on each commit message. `make install` installs the hook.
- Not covered: older formats, such as A123 BCD, which hit too much normal text, and the text of issues and comments.
- Test: `tools/test_check_plates.py`.
