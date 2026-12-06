#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
kit=${ROOMSCOPE_KIT:-../../private/RoomScope-Pi5-Current.zip}
target=${ROOMSCOPE_PI_TARGET:?Set ROOMSCOPE_PI_TARGET to user@Pi-management-address}
[[ -r "$kit" ]] || { echo "Keep this launcher in the same folder as $kit."; exit 1; }
scratch=$(mktemp -d /tmp/roomscope-ssh.XXXXXXXX)
socket="$scratch/session"
cleanup() {
  ssh -S "$socket" -O exit "$target" >/dev/null 2>&1 || true
  rmdir "$scratch" 2>/dev/null || true
}
trap cleanup EXIT
echo "Connecting to $target and checking the Pi model."
ssh -M -S "$socket" -o ControlPersist=90 -o ConnectTimeout=8 "$target" '
  set -eu
  model=$(tr -d "\000" </proc/device-tree/model)
  case "$model" in *"Raspberry Pi 5"*) echo "$model";; *) echo "Expected Raspberry Pi 5, found $model."; exit 1;; esac
  for tool in nmcli unzip python3; do command -v "$tool" >/dev/null || { echo "Missing $tool on the Pi."; exit 1; }; done
  nmcli device status
'
ssh -t -S "$socket" "$target" '
  set -eu
  export LC_ALL=C
  if ! command -v chromium >/dev/null; then
    . /etc/os-release
    echo "Checking the Chromium package for $PRETTY_NAME."
    command -v apt-get >/dev/null || { echo "This installer needs Raspberry Pi OS with Chromium."; exit 1; }
    sudo apt-get update
    if ! apt-cache policy chromium | grep -Eq "Candidate: [0-9]"; then
      echo "No Chromium package is available in the enabled repositories for $PRETTY_NAME. Stopping before hotspot setup."
      exit 1
    fi
    sudo apt-get install -y --no-install-recommends chromium
  fi
  chromium --version
'
dest=$(ssh -S "$socket" "$target" 'cd "$HOME" && mktemp -d RoomScope-install.XXXXXXXX')
[[ "$dest" =~ ^RoomScope-install\.[A-Za-z0-9]{8}$ ]] || { echo 'Unexpected staging directory.'; exit 1; }
echo "Copying the private kit to ~/$dest on the Pi."
scp -o "ControlPath=$socket" "$kit" "$target:$dest/kit.zip"
ssh -t -S "$socket" "$target" "cd \"\$HOME/$dest\" && unzip -q kit.zip && cd RoomScope-Pi5-Kit && bash tools/commission-pi.sh"
echo 'Waiting for the hotspot, inference service and sensor feeds.'
ssh -S "$socket" "$target" "cd \"\$HOME/$dest/RoomScope-Pi5-Kit\" && for n in {1..12}; do if python3 tools/pi-status.py > ../station-status.txt 2>&1; then cat ../station-status.txt; echo 'Three sensors and a full inference window verified.'; exit 0; fi; sleep 3; done; cat ../station-status.txt; echo 'Installation finished. Live cutover still needs verification.'; exit 1"
