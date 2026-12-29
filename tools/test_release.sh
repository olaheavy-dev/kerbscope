#!/usr/bin/env bash
# Run the real release script with a stand-in for Docker. Never contact a registry or a server.
set -euo pipefail
cd "$(dirname "$0")/.."
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
export PATH="$work:$PATH" CALLS="$work/calls"
cat > "$work/docker" <<'DOCKER'
#!/usr/bin/env bash
set -eu
case "$*" in
  "compose config --images") printf '%s\n' api:test web:test ;;
  "image inspect "*) exit 1 ;;
  "pull --quiet "*) [ "$3" != "$MISSING" ] ;;
  *) echo "$*" >> "$CALLS" ;;
esac
DOCKER
chmod +x "$work/docker"

for missing in api:test web:test; do
  for mode in "" tables; do
    if MISSING="$missing" tools/release.sh "$mode" >"$work/output" 2>&1; then
      echo "A missing image did not stop the release" >&2
      exit 1
    fi
    test ! -s "$CALLS"
    grep -Fq "$missing" "$work/output"
    grep -Fq "a commit with both images" "$work/output"
  done
done

MISSING="" tools/release.sh tables
test "$(cat "$CALLS")" = "compose run --rm kerbscope-migrate"
: > "$CALLS"
MISSING="" tools/release.sh
diff -u - "$CALLS" <<'EXPECTED'
compose run --rm kerbscope-migrate
compose up --detach --wait --no-deps kerbscope-api
compose up --detach --wait --no-deps kerbscope-web
EXPECTED
