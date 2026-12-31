# Defensive review and launch handover (#423, #428)

**31 December 2026. Public launch remains blocked by [#603](https://github.com/olaheavy-dev/kerbscope/issues/603).** The owner separated the independent assessment from the completed defensive work. It remains part of [#599](https://github.com/olaheavy-dev/kerbscope/issues/599).

## Evidence

These results belong to the builds in the [first report](https://github.com/olaheavy-dev/kerbscope/issues/423#issuecomment-8186231814), [local verification](https://github.com/olaheavy-dev/kerbscope/issues/423#issuecomment-8220518714) and [defensive review](https://github.com/olaheavy-dev/kerbscope/issues/423#issuecomment-8221613462). They do not clear later releases.

| Area | What the checks established on those builds |
| --- | --- |
| Chat | Existing tests passed with stand-in answers. No paid evaluations ran. |
| Limits | Visitor and request size checks passed. The production checker needed the correction below. |
| Privacy | The sample conversations stayed separate in two browser sessions. The storage and log checks in the reports passed. |
| Web server | The local route, method, policy and redirect checks passed. |
| Containers and workflows | Generated key markers stayed out of the tested images. The database, production and workflow checks passed. |

The confirmed finding was a P2 gap in the check of the database step's memory limit. The production setting already matched the guide. The [regression test and fix](https://github.com/olaheavy-dev/kerbscope/pull/512) closed [#511](https://github.com/olaheavy-dev/kerbscope/issues/511).

## What remains

The [driver report](https://github.com/olaheavy-dev/kerbscope/issues/424#issuecomment-8186522146), [coverage report](../superpowers/plans/2026-12-29-coverage.md) and [last repair](https://github.com/olaheavy-dev/kerbscope/pull/518) complete the other work in #428. Before launch the owner must review the independent assessment under #603, including changes since the reports, and confirm that no serious finding remains. Keep sensitive evidence private.
