---
paths:
  - ".github/**"
---

# GitHub workflows and repository settings

Owned by house-template-base. Sources: GitHub's secure-use reference (https://docs.github.com/en/actions/reference/security/secure-use) and zizmor's audits (https://docs.zizmor.sh/audits/).

- Pin every action to a full commit SHA with the release in a comment (`uses: actions/checkout@<sha> # v7.0.1`). Get the SHA from GitHub (`gh api repos/<owner>/<repo>/commits/<tag> --jq .sha`), never from memory. Dependabot keeps the pins current.
- Top-level `permissions: {}`; grant each job only what it needs, and say why in a comment when it needs write access.
- `actions/checkout` always sets `persist-credentials: false`. A workflow that runs on `merge_group` and uses it also sets `GIT_HTTP_LOW_SPEED_LIMIT` and `GIT_HTTP_LOW_SPEED_TIME`, so a stuck `git fetch` fails and is tried again (`tools/check_ci.py` checks this).
- Every job has `timeout-minutes`. Pull-request workflows use `concurrency` with `cancel-in-progress` for pull requests only; never cancel a release or deploy halfway.
- No `pull_request_target` or `workflow_run` on untrusted code. Pass untrusted values (`github.event.*` titles, bodies, branch names) through `env:`, never inline `${{ }}` in `run:`.
- Docker images in workflows are pinned by digest.
- `make check` runs actionlint and zizmor (pedantic) on every workflow; fix findings rather than silencing them, and explain any `# zizmor: ignore[...]` in the same comment.
- Rulesets live in `.github/rulesets/` and are applied with `make repo-settings`; changing them is owner-only (AGENTS.md, "When merging"). A required check must run on every pull request (no `paths:` filter), or merges wait for it forever. It must also run on `merge_group`, or the merge queue waits for it and then drops the pull request. GitHub counts a skipped required job as passed, so a job that sums up others needs `if: always()` and must check each result. The code scanning rule does not apply inside the queue ([GitHub](https://docs.github.com/en/code-security/concepts/code-scanning/merge-protection)): it blocks on the pull request before that.
