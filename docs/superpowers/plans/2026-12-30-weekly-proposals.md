# Weekly proposals that can merge (#460)

1. The [failed build](https://github.com/olaheavy-dev/kerbscope/actions/runs/52563360741/job/162636122478) saw EF Core 11.0.1 in Infrastructure and 11.0.0 in its callers. #475 added the direct relational reference. Give it and the private design tools one version. Check the restored package lists, the full build and the container journey.
2. Test a lowercase subject, Dependabot's “Bump a package”, an unrelated capital and a final full stop. The original title check refused the bot's subject. Match the pull request author, so a new push or a title edit by someone else does not change the rule. Keep the existing types and permissions.
3. Check the [npm groups](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference#groups--) exclude only the held tracing package. Both groups originally lacked the exclusion. It can still get its own proposal. Revisit this with #186.
4. Keep the owner merge and the template candidate label. The major update reviews are linked from [#460](https://github.com/olaheavy-dev/kerbscope/issues/460). No package version changes here.

The tests in `WeeklyUpdates` failed before the change and passed afterwards. After restore on 30 December 2026, all seven projects with EF Core in `project.assets.json` resolved Core and Relational to 11.0.1. Only Infrastructure included Design.
