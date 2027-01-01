#!/usr/bin/env bash
# Runs ReSharper's free command-line checks on the C# code and fails on any warning.
# Build the solution first, in Release. NuGet downloads the tool the first time; nothing is added to the repository.
set -euo pipefail
cd "$(dirname "$0")/.."

# ReSharper reads the build and makes none. With no fresh build it finds nothing, which proves nothing (#646).
python3 -I tools/check_release_build.py

# This script is in no project, so nothing else would notice that it no longer compiles.
dotnet build tools/similar-cars.cs --verbosity quiet --nologo

out=.artifacts/resharper
mkdir -p "$out"
rm -f "$out/report.sarif"
dotnet tool execute JetBrains.ReSharper.GlobalTools@2026.3.2 --yes -- \
  inspectcode backend/Kerbscope.slnx --no-build --severity=WARNING \
  --properties:Configuration=Release \
  --caches-home="$out/cache" --output="$out/report.sarif" >"$out/log.txt" 2>&1 || {
  tail -20 "$out/log.txt"
  exit 1
}

python3 -I - "$out/report.sarif" <<'PY'
import json, os, sys

results = json.load(open(sys.argv[1]))["runs"][0]["results"]
for result in results:
    place = result["locations"][0]["physicalLocation"]
    # Paths in the report start from the folder of the solution.
    file, line = "backend/" + place["artifactLocation"]["uri"], place["region"]["startLine"]
    text = f"{result['ruleId']}: {result['message']['text']}"
    # On GitHub this puts the finding next to the line in the pull request.
    escaped = text.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")
    print(f"::error file={file},line={line}::{escaped}" if os.getenv("GITHUB_ACTIONS") else f"{file}:{line} {text}")
print(f"ReSharper: {len(results)} warnings")
sys.exit(1 if results else 0)
PY
