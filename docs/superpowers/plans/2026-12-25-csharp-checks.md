# C# checks plan (issues #117 and #84)

**Goal:** likely bugs and vulnerable packages in the C# backend fail `make check` and CI, instead of scrolling past as warnings.

**Written late:** the change was built before this plan. It records what was checked.

## Behaviour and proof

| Case | What happens | Proof |
|---|---|---|
| CodeQL scans C# | On pull requests, on `main` and weekly | PR #119, `.github/workflows/codeql.yml` |
| A new .NET warning | The build fails | A planted date without a fixed culture gave `error CA1305` |
| A new ReSharper warning | `make inspect-backend` and CI fail, with the finding on its line | A planted unused `using` line gave exit code 1 |
| A high or critical package security warning | The build fails | A planted old package gave `error NU1903` and `error NU1904` |
| A low or moderate one, or a failed look-up | It shows, and the build passes | `WarningsNotAsErrors` in `backend/Directory.Build.props` |
| A computer set to another language | Letters, dates and amounts stay the same | `Answers_StayTheSame_WhateverTheComputersLanguage` |
| A clean-up drops a tool that other AI apps use | A test fails | `EveryAllowedTool_IsOfferedToOtherAiApps` |

## Decisions

- A rule that is off has its reason next to it, in `.editorconfig` or beside the code.
- NuGet downloads ReSharper's tool when the check runs. It is not in `dotnet-tools.json`, so `make evals` does not download it too.
- A new security warning in a package can fail a build that passed yesterday. That is the point: the fix is to update the package.

- The house template has the same CodeQL gap: olaheavy-dev/house-template-base#62.

## Checks

`make check`, a fresh review, then `@codex review`.
