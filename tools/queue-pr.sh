#!/usr/bin/env bash
# Add a pull request to GitHub's merge queue, wait, and say whether it merged. Run it only when every
# point in AGENTS.md, "When merging", holds. Usage: tools/queue-pr.sh <number> <reviewed commit>
#
# Not `gh pr merge`: with a queue it needs the repository's auto-merge setting, which would let GitHub
# merge a pull request before Codex has reviewed it. This call adds it now or fails, and only if its
# newest commit is still the reviewed one.
set -euo pipefail

number="${1:-}" commit="${2:-}"
[[ "$number" =~ ^[0-9]+$ && "$commit" =~ ^[0-9a-f]{40}$ ]] ||
  { echo "Usage: tools/queue-pr.sh <number> <reviewed commit, all 40 characters>" >&2; exit 1; }

id=$(gh pr view "$number" --json id --jq .id)
# shellcheck disable=SC2016 # $id and $commit are GraphQL variables
gh api graphql -f id="$id" -f commit="$commit" --silent -f query='
  mutation($id: ID!, $commit: GitObjectID!) {
    enqueuePullRequest(input: {pullRequestId: $id, expectedHeadOid: $commit}) { clientMutationId }
  }'
echo "#${number} is in the merge queue."

# The queue gives its checks 45 minutes (.github/rulesets/main.json), and another may be ahead.
out=0
for _ in $(seq 200); do
  sleep 30
  # A failed read is tried again: it says nothing about the queue.
  # shellcheck disable=SC2016 # $id is a GraphQL variable
  state=$(gh api graphql -f id="$id" -f query='
    query($id: ID!) { node(id: $id) { ... on PullRequest { state isInMergeQueue } } }' \
    --jq '.data.node | "\(.state) \(.isInMergeQueue)"') || continue
  case "$state" in
    MERGED*) echo "#${number} merged."; exit 0 ;;
    "OPEN true") out=0 ;;
    # Seen once, it may be the moment between leaving the queue and merging.
    "OPEN false") out=$((out + 1)); [ "$out" -lt 2 ] || { echo "#${number} left the queue without merging. The reason is on the pull request." >&2; exit 1; } ;;
    *) echo "#${number} did not merge. Its state is: ${state}" >&2; exit 1 ;;
  esac
done
echo "#${number} is still in the queue after 100 minutes." >&2
exit 1
