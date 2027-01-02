#!/usr/bin/env bash
# Measures the memory of the API and the web server inside the limits of compose.production.yaml (#274).
# docs/architecture/PRODUCTION.md has the figures and says what they do not cover.
#
# It builds both images, starts the production Compose file with a database, and stand-ins for DVLA, DVSA, Langfuse, Neon and
# the recall file (tools/measure-memory/), which the ingestion job loads, and then, while made-up records of AI calls go to a stand-in for Langfuse: keeps as many cars as the API keeps, counts 50,000 visitors, and sends new
# visitors as fast as the servers answer while the API reads the recall file again. Nothing reaches the internet
# while it measures, and it opens no port. It takes a few minutes, and removes the containers, networks and images
# that it made, also after a failure. The build cache and the base images stay.
#
# It fails if a server was stopped for its memory, or if anything was not as full as it should be.
#
# Settings: MEASURE_CPUS (2) processors for each server, MEASURE_TESTS (15) MOT tests for each car,
# MEASURE_FAULTS (6) faults in each test, MEASURE_CROWD (40) seconds of new visitors, MEASURE_SIGN_IN (off) or on, to
# check the sign-in tokens (#568) that one in five of the new visitors sends either way.
set -euo pipefail
cd "$(dirname "$0")/.."

cars=4096      # DefaultMaxEntriesPerStore in VehicleResponseCache.cs
visitors=50000 # MostVisitors in VisitorLimits.cs
crowd="${MEASURE_CROWD:-40}"
export MEASURE_CPUS="${MEASURE_CPUS:-2}" MEASURE_TESTS="${MEASURE_TESTS:-15}" MEASURE_FAULTS="${MEASURE_FAULTS:-6}"

sign_in="${MEASURE_SIGN_IN:-off}"
case "$sign_in" in
  on) export MEASURE_AUTH_ADDRESS=https://auth.example.com/neondb/auth ;;
  off) export MEASURE_AUTH_ADDRESS= ;;
  *) echo "MEASURE_SIGN_IN must be on or off." >&2; exit 2 ;;
esac

project="kerbscope-measure-$$"
export KERBSCOPE_API_IMAGE="$project-api" KERBSCOPE_WEB_IMAGE="$project-web"
work="$(mktemp -d "${TMPDIR:-/tmp}/kerbscope-measure.XXXXXX")"
chmod 755 "$work"
export KERBSCOPE_SECRETS="$work/keys" MEASURE_FILES="$work/files"
stats=
finished=0

compose() {
  # An empty settings file, so Compose never reads this computer's own.
  docker compose --progress quiet --env-file /dev/null --project-name "$project" --file compose.production.yaml \
    --file tools/measure-memory/compose.yaml --profile load "$@"
}

clean_up() {
  status=$?
  trap - EXIT
  set +e
  [ -z "$stats" ] || kill "$stats" 2>/dev/null
  if [ "$finished" = 0 ]; then
    compose ps --all >&2
    compose logs --no-log-prefix --tail 20 kerbscope-api kerbscope-web >&2
    tail -4 "$work/stats" >&2
  fi
  compose down --volumes --remove-orphans --timeout 5 >/dev/null 2>&1
  docker image rm --force "$KERBSCOPE_API_IMAGE" "$KERBSCOPE_WEB_IMAGE" >/dev/null 2>&1
  rm -rf "$work"
  exit "$status"
}
trap clean_up EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

echo "Building the images..."
docker build --quiet --tag "$KERBSCOPE_API_IMAGE" backend >/dev/null
docker build --quiet --tag "$KERBSCOPE_WEB_IMAGE" frontend >/dev/null
sdk="$(sed -n 's/^FROM \(.*\) AS build$/\1/p' backend/Dockerfile)"
docker build --quiet --build-arg "SDK_IMAGE=$sdk" --build-arg "API_IMAGE=$KERBSCOPE_API_IMAGE" \
  --output "type=local,dest=$MEASURE_FILES" tools/measure-memory >/dev/null
chmod 755 "$MEASURE_FILES"

mkdir "$KERBSCOPE_SECRETS"
for key in ConnectionStrings__kerbscope ConnectionStrings__kerbscope_owner; do
  printf 'Host=db;Database=postgres;Username=postgres;Password=made-up' >"$KERBSCOPE_SECRETS/$key"
done
export KERBSCOPE_INGEST_LOGIN_FILE="$KERBSCOPE_SECRETS/ConnectionStrings__kerbscope"
: >"$KERBSCOPE_SECRETS/Llm__ApiKey"
for key in DvlaVes__ProductionApiKey DvsaMot__ApiKey DvsaMot__ClientId DvsaMot__ClientSecret; do
  printf 'made-up' >"$KERBSCOPE_SECRETS/$key"
done
printf 'http://standin:8080/token' >"$KERBSCOPE_SECRETS/DvsaMot__TokenUrl"
# Sending to Langfuse is on, to the stand-in, with made-up records from the hook: the most that it can hold (#267).
export KERBSCOPE_LANGFUSE_KEY_FILE="$work/langfuse-key" KERBSCOPE_LANGFUSE_PROJECT_ID=made-up
printf 'made-up' >"$KERBSCOPE_LANGFUSE_KEY_FILE"
chmod 644 "$KERBSCOPE_LANGFUSE_KEY_FILE"

load_recalls() { compose run --rm -T kerbscope-ingest --only recall-card; }

compose up --detach --wait db standin
compose run --rm -T kerbscope-migrate >/dev/null
load_recalls
compose up --detach --wait kerbscope-web
api="$(compose ps --quiet kerbscope-api)"
web="$(compose ps --quiet kerbscope-web)"

# Waits until the API's log has these words, or fails after 60 seconds.
wait_for() {
  for _ in $(seq 60); do
    if docker logs "$api" 2>&1 | grep -E "$1" | tail -1 | tee "$work/found" | grep -q .; then
      cat "$work/found"
      return
    fi
    sleep 1
  done
  echo "The API did not write: $1" >&2
  return 1
}

# What a server cannot give back: `docker stats` leaves out the file cache that Linux can drop at any time.
phase=start
echo "$phase" >"$work/phase"
docker stats --format '{{.ID}} {{.MemUsage}}' "$api" "$web" 2>/dev/null |
  while read -r line; do echo "$(cat "$work/phase") $line"; done >"$work/stats" &
stats=$!
phase() { echo "$1" >"$work/phase"; }

wait_for "Read the recall file"
sleep 5
failed=0
phase cars
compose run --rm --no-deps load fill "$cars" || failed=1
phase visitors
compose run --rm --no-deps load count "$cars" "$visitors" "$cars" || failed=1
docker kill --signal USR1 "$api" >/dev/null
full="$(wait_for '^MEASURE cars')" || true
echo "$full"
phase crowd
compose run --rm --no-deps load crowd "$crowd" "$cars" "$sign_in" &
load=$!
sleep $((crowd / 4))
load_recalls || failed=1
docker kill --signal USR2 "$api" >/dev/null
# Looked for at once: the log is small, and the crowd soon pushes these lines out. The stand-in's second file has a line more.
wait_for "Read the recall file: 15002 lines" || { docker logs "$api" 2>&1 | grep -i "recall file" | tail -5 >&2 || true; failed=1; }
wait "$load" || failed=1
phase after
sleep 15

echo
echo "Most memory used in each phase, in MiB, with $MEASURE_CPUS processors for each server, $((MEASURE_TESTS * MEASURE_FAULTS)) faults for each car, and sign-in $sign_in:"
python3 -I - "$work/stats" "$api" "$web" <<'PY'
import re, sys

unit = {"B": 1 / 2**20, "KiB": 1 / 2**10, "MiB": 1, "GiB": 2**10}
most = {}
for line in open(sys.argv[1]):
    found = re.match(r"(\w+) (\w+) ([\d.]+)([KMG]?i?B) / ", re.sub(r"\x1b\[[0-9;]*[A-Za-z]", "", line))
    if found:
        phase, container, size, kind = found.groups()
        key = phase, container
        most[key] = max(most.get(key, 0), float(size) * unit[kind])
print(f"  {'phase':<10}{'API':>6}{'web':>6}")
for phase in dict.fromkeys(phase for phase, _ in most):
    print(f"  {phase:<10}" + "".join(f"{most.get((phase, id[:12]), 0):>6.0f}" for id in sys.argv[2:]))
PY

echo
for server in "$api:API" "$web:web"; do
  id="${server%%:*}"
  # The peak is Linux's own, and it includes files that Linux may drop.
  docker exec "$id" bash -c '
    mib() { echo $(($1 / 1048576)); }
    while read -r name value; do case "$name" in anon) anon=$value ;; file) file=$value ;; kernel) kernel=$value ;; esac; done </sys/fs/cgroup/memory.stat
    while read -r name value; do case "$name" in max) max=$value ;; oom_kill) killed=$value ;; esac; done </sys/fs/cgroup/memory.events
    echo "peak with file cache $(mib "$(</sys/fs/cgroup/memory.peak)") of $(mib "$(</sys/fs/cgroup/memory.max)") MiB; now $(mib "$anon") the program, $(mib "$file") files, $(mib "$kernel") Linux; reached the limit $max times; stopped for memory $killed times"' 2>/dev/null |
    sed "s/^/${server##*:}: /" | tee "$work/end" || true
  grep -q "stopped for memory 0 times" "$work/end" || failed=1
  [ "$(docker inspect --format '{{.RestartCount}}' "$id")" = 0 ] || { echo "${server##*:}: it stopped and started again" >&2; failed=1; }
done
compose logs --no-log-prefix standin | grep -q "records of AI calls received" ||
  { echo "No record of an AI call reached the stand-in." >&2; failed=1; }
[ "$full" = "MEASURE cars=$cars histories=$cars visitors=$visitors" ] || { echo "The memory was not as full as it should be." >&2; failed=1; }
finished=1
[ "$failed" = 0 ] || echo "FAILED: a server stopped, gave a wrong answer, or was not full." >&2
exit "$failed"
