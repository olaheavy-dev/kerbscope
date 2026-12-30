# Weekly update proposals (#365 and #114)

The settings at fc2fab5 cover Actions, pre-commit and npm. A check using the project's YAML reader failed on the missing Docker entry.

1. Check both application Dockerfiles and every directory with Compose files. The database has a pinned image. Release images supplied through variables stay with the release process. The measurement Dockerfile uses variables and scratch.
2. Check NuGet at the root for `dotnet-tools.json` and in `backend` for the solution.
3. Read the settings again. Check the directories, weekly schedule, seven day wait for version updates and groups for minor and patch releases. Leave major releases separate in the new entries. Compare the existing entries with the original.
4. The owner merges this template candidate. After merge, use the GitHub update logs to check which files were read and whether any releases qualify. A clean run may have no proposals.

See [GitHub's Dependabot options](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference).
