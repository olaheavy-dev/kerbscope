# Check the release images (#405)

Both GitHub package tag lists matched the 12 first-parent commits from
`a9bf315` through `27955f4` on 29 December 2026. To repeat the check, compare
`git log --first-parent --format=%H a9bf315^..origin/main` with the tags in
the GitHub package versions for `kerbscope-api` and `kerbscope-web`.

The history of `main` was replaced on 30 December 2026 (#555), so these numbers
open no commit on `main` now. They stay here because the images of that day carry
them as their names. To repeat the check now, use
`git log --first-parent --format=%H 15926a74^..origin/main`.

1. Use a local stand-in for Docker to make each image unavailable in turn. Check that the script explains which commit to choose before any database or server change.
2. Explain the same rule in the release guide. Keep the existing publishing workflow.
3. Check a normal release and a tables-only run with the stand-in. Run the test in `make check`.
