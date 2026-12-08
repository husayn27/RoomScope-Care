#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
case "${1:-}" in
  B) sketch=AutoStation; flags= ;;
  A) sketch=Station; flags=-DROOMSCOPE_THERMAL_RX=1 ;;
  C) sketch=HeartStation; flags=-DROOMSCOPE_WIFI_C=1 ;;
  C26) sketch=HeartStation; flags="-DROOMSCOPE_WIFI_C=1 -DROOMSCOPE_HEART_RX=26 -DROOMSCOPE_HEART_TX=27" ;;
  *) echo 'Usage: tools/build-firmware.sh A|B|C|C26' >&2; exit 2 ;;
esac
if [[ ${ROOMSCOPE_RAW_VITALS:-0} == 1 ]]; then flags="$flags -DROOMSCOPE_RAW_VITALS=1"; fi
dir=outputs/RoomScope-Pi/$sketch
[[ -f "$dir/RoomScopeCredentials.h" ]] || { echo "Copy $dir/RoomScopeCredentials.example.h to RoomScopeCredentials.h in that directory and set your hotspot passphrase." >&2; exit 1; }
args=(--fqbn esp32:esp32:esp32)
if [[ -n "$flags" ]]; then args+=(--build-property "compiler.cpp.extra_flags=$flags"); fi
"${ARDUINO_CLI:-arduino-cli}" compile "${args[@]}" --output-dir "build/$1" "$dir"
