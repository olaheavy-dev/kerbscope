# Keep the Git download limits for hooks (#346)

The Makefile pins pre-commit 4.7.0. Its [download code](https://github.com/pre-commit/pre-commit/blob/v4.7.0/pre_commit/store.py) calls [no_git_env](https://github.com/pre-commit/pre-commit/blob/v4.7.0/pre_commit/git.py). Running that function locally removed both workflow speed settings but kept Git's numbered configuration entries.

1. Check that the step running the hooks passes both limits through [Git configuration](https://git-scm.com/docs/git-config#ENVIRONMENT). See the test fail first.
2. Use the existing workflow values for that step only. Keep checkout, permissions and local Git settings unchanged.
3. Verify both values with Git after the pinned filter and run `make check`.
