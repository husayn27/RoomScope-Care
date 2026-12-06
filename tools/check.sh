#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
for test in measurement bedside-vitals care occupancy activity-fusion; do
  "${NODE:-node}" "work/$test-test.cjs"
done
python3 tools/check-receiver.py
if [[ $# -gt 0 ]]; then
  "${NODE:-node}" work/activity-check-test.cjs "$1"
  "${NODE:-node}" tools/infer-window.cjs "$1"
fi
