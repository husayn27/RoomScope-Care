#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export LC_ALL=C
model=$(tr -d '\0' </proc/device-tree/model)
[[ "$model" == *"Raspberry Pi 5"* ]] || { echo "Expected Raspberry Pi 5, found $model"; exit 1; }
sha256sum --quiet -c SHA256SUMS
if [[ -n ${SSH_CONNECTION:-} ]]; then
  peer=${SSH_CONNECTION%% *}
  admin=$(ip route get "$peer" | awk '{for(i=1;i<NF;i++) if($i=="dev"){print $(i+1);exit}}')
  [[ -n "$admin" ]] || { echo 'Could not identify the SSH interface.'; exit 1; }
  echo "Keeping $admin connected to this SSH session."
else
  admin=''
fi
nmcli device status
radios=()
while IFS=: read -r dev type; do
  [[ "$type" == wifi && "$dev" != "$admin" ]] || continue
  if [[ "$(nmcli -g WIFI-PROPERTIES.AP device show "$dev")" == yes ]]; then
    radios+=("$dev")
  fi
done < <(nmcli -t -f DEVICE,TYPE device)
case ${#radios[@]} in
0) echo 'No separate hotspot-capable radio available. Connect SSH over Ethernet or enable a second Wi-Fi interface, then retry.'; exit 1;;
1) radio=${radios[0]};;
*) echo 'Select the Wi-Fi interface for the sensor hotspot:'; select radio in "${radios[@]}"; do [[ -n "$radio" ]] && break; done;;
esac
echo "Installing on $model with sensor hotspot on $radio."
sudo bash outputs/RoomScope-Pi/pi/install.sh "$radio" care
