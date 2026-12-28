# 0007. Keep number plates out of page addresses

Date: 2026-12-28
Status: Accepted

## Context

The car page was at `/cases/<number plate>` and the report card page at `/cases/<number plate>/card`. So the plate was in the browser's history, in the logs of anything between the person and the server, and in any shared link. The project rule says that a plate is never in a Kerbscope URL ([rule 4](../../.claude/rules/kerbscope.md)). Issue [#61](https://github.com/olaheavy-dev/kerbscope/issues/61) asked the owner to settle the two.

On 26 December 2026 the owner chose "Remove tool pages in steps", and accepted that nobody can link to one car until there is sign-in ([#258](https://github.com/olaheavy-dev/kerbscope/issues/258)).

## Decision

1. No page address holds a number plate. The car page and the report card page are gone. The chat and its large windows do what they did.
2. Old addresses under `/cases/` go to the home page with a [temporary redirect](https://nextjs.org/docs/app/api-reference/config/next-config-js/redirects) that drops the path, and so the plate.
3. The API takes a plate in the body of a request, never in its address.

## Consequences

- Nobody can link to one car, or keep a bookmark of it, until there is sign-in and saved cars ([#160](https://github.com/olaheavy-dev/kerbscope/issues/160)).
- A reload of the home page forgets the car that was checked.
- An old link still sends its plate to the server once, before the redirect. The host must keep such addresses out of its access log, and traces must not hold them ([#268](https://github.com/olaheavy-dev/kerbscope/issues/268)).
- A query on an old address comes along unchanged, because Next.js passes it on. Our own pages never put a plate there.

## Alternatives considered

- **A random id for each car in the address:** keeps links, but needs saved cars and sign-in first.
- **Change the rule to allow plates in addresses:** no code change, but plates reach history, logs and shared links.

## Sources

- Issue #61: https://github.com/olaheavy-dev/kerbscope/issues/61
- The owner's choice, issue #258: https://github.com/olaheavy-dev/kerbscope/issues/258
- Next.js redirects: https://nextjs.org/docs/app/api-reference/config/next-config-js/redirects
