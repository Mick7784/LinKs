#!/usr/bin/env bash
# Run one shard of the CI test list (scripts/ci-tests.list).
# Usage: bash scripts/ci-tests.sh <shard-index> <shard-count>
# Every command is independent; all of them run, then the shard fails if any failed.
set -uo pipefail
shard="${1:?shard index}"
count="${2:?shard count}"
list="$(dirname "$0")/ci-tests.list"
failed=0
index=0
while IFS= read -r command || [ -n "$command" ]; do
  [ -z "$command" ] && continue
  if [ $((index % count)) -eq "$shard" ]; then
    echo "::group::$command"
    if ! eval "$command"; then
      failed=$((failed + 1))
      echo "::error::Test command failed: $command"
    fi
    echo "::endgroup::"
  fi
  index=$((index + 1))
done < "$list"
if [ "$failed" -ne 0 ]; then
  echo "$failed command(s) failed in shard $shard/$count" >&2
  exit 1
fi
