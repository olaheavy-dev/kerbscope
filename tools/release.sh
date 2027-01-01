#!/usr/bin/env bash
# Puts one release online (docs/architecture/PRODUCTION.md). Run it beside compose.production.yaml, both from the
# commit of the images, and only one at a time: two at the same moment can clash.
#
#   release.sh            change the tables, and only if that works, replace the servers. Then bring our passages for
#                         the search up to date
#   release.sh tables     only change the tables: for a first release, and for one with a new table
#
# `docker compose up` alone has the wrong order: it takes the old servers away before the database step runs. So
# when that step fails, the site would stop. Here the old servers answer until the tables are ready.
set -euo pipefail
cd "$(dirname "$0")/.."
export COMPOSE_FILE="${COMPOSE_FILE:-compose.production.yaml}"

case "${1:-}" in
  "" | tables) ;;
  *) echo "Use: release.sh [tables]" >&2; exit 2 ;;
esac

# Everything is downloaded first, so a missing image changes nothing.
images="$(docker compose config --images | sort -u)"
for image in $images; do
  if ! docker image inspect "$image" >/dev/null 2>&1 && ! docker pull --quiet "$image"; then
    echo "Could not get $image. Choose a commit with both images in the Containers summary. Check registry access too. Nothing changed on the site." >&2
    exit 1
  fi
done
if ! docker compose run --rm kerbscope-migrate; then
  echo "The database step failed, so nothing was replaced. The release that was running still runs." >&2
  exit 1
fi
[ "${1:-}" != tables ] || exit 0

# The step has just run, so --no-deps leaves it out here. A second run could fail after the old servers are gone.
docker compose up --detach --wait --no-deps kerbscope-api
docker compose up --detach --wait --no-deps kerbscope-web

# Our own passages for the new search (#670), last: a slow or silent OpenAI must not keep the new site waiting. What
# people find stays as it was when this fails, so the release is good all the same.
if ! docker compose run --rm kerbscope-ingest --only passages; then
  echo "The release is online, but the passages of the search were not all brought up to date. Search goes on with the ones from before." >&2
fi
