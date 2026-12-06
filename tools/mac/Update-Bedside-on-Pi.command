#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
target=${ROOMSCOPE_PI_TARGET:?Set ROOMSCOPE_PI_TARGET to user@Pi-address}
localdir=$(mktemp -d /tmp/roomscope-bedside.XXXXXXXX)
socket="$localdir/ssh"
remote=''
cleanup() {
  if [[ -n "$remote" ]]; then ssh -S "$socket" "$target" "rm -f '$remote/'{care.js,WiFiTrial.html,safety-panel.js,update.py,check.py}; rmdir '$remote'" </dev/null 2>/dev/null || true; fi
  ssh -S "$socket" -O exit "$target" >/dev/null 2>&1 || true
  rm -rf "$localdir"
}
trap cleanup EXIT
for file in care.js WiFiTrial.html safety-panel.js; do
  cp "../../outputs/RoomScope-WiFi/$file" "$localdir/"
done
cp ../../work/bedside-update/{update,check}.py "$localdir/"
echo "Connecting to $target. Enter the Pi login password when prompted."
ssh -M -S "$socket" -o StrictHostKeyChecking=yes -o ControlPersist=90 -o ConnectTimeout=5 "$target" 'grep -aq "Raspberry Pi 5" /proc/device-tree/model && test -f /opt/roomscope/care/outputs/RoomScope-WiFi/care.js'
dest=$(ssh -S "$socket" "$target" 'mktemp -d /tmp/roomscope-bedside.XXXXXXXX')
[[ "$dest" =~ ^/tmp/roomscope-bedside\.[a-zA-Z0-9]{8}$ ]] || exit 1
remote=$dest
scp -o "ControlPath=$socket" "$localdir/"{care.js,WiFiTrial.html,safety-panel.js,update.py,check.py} "$target:$remote/"
ssh -t -S "$socket" "$target" "sudo python3 -I '$remote/update.py'"
read -r -p 'Sit still facing station C. Press Return when ready for the 30-second live check. '
ssh -S "$socket" "$target" "python3 -I '$remote/check.py'"
