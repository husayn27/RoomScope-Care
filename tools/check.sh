#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
"${NODE:-node}" work/checkpoint-test.cjs "$@"
for test in measurement bedside-vitals care occupancy activity-fusion; do
  "${NODE:-node}" "work/$test-test.cjs"
done
"${NODE:-node}" work/pilot-test.cjs
"${NODE:-node}" work/thermal-loss-test.cjs "$@"
"${NODE:-node}" work/tracking-check-test.cjs "$@"
"${NODE:-node}" work/room-transfer-test.cjs
"${NODE:-node}" work/staff-calibration-test.cjs "$@"
for test in descent-watch thermal-mirror floor-posture wireless-overview phone-alert phone-setup; do
  "${NODE:-node}" "work/$test-test.cjs"
done
python3 tools/check-receiver.py
python3 work/pi-runtime-test.py
if [[ $# -gt 0 ]]; then
  "${NODE:-node}" work/safety-replay.cjs "$1"
  "${NODE:-node}" work/activity-check-test.cjs "$1"
  "${NODE:-node}" tools/infer-window.cjs "$1"
fi
python3 work/coventry-test.py
python3 work/reference-vitals-test.py
