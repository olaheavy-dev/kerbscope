# The journeys refuse an old API build (#490)

**Cause.** `frontend/playwright.journeys.config.ts` starts the built `Kerbscope.Api.dll` and does not build it, so a
direct `playwright test` after a C# change tested the old API.

**Change.** As for the pages (#431), contents count and not file times, because a build does not rewrite every file
when one changes. A target in `Kerbscope.Api.csproj` writes the fingerprint of each C#, project, settings and data file
beside the built API. `frontend/scripts/check-api.mts` compares them before the journeys start the API, and stops with
one line. No workflow changes: GitHub builds the solution first, as before.

**Tests.** `frontend/api-build.test.ts`: no stamp, a changed, new and removed file, files that do not count, and that
the journeys run the check. By hand: a fresh build passes, and a change to a C# file is refused.

**Not covered.** A build of the API with `--no-dependencies` writes the stamp without building the other projects.
