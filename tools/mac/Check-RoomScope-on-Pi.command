#!/bin/bash
set -eu
target=${ROOMSCOPE_PI_TARGET:?Set ROOMSCOPE_PI_TARGET to user@Pi-management-address}
ssh -t -o ConnectTimeout=8 "$target" '
set -eu
export LC_ALL=C
model=$(tr -d "\000" </proc/device-tree/model)
case "$model" in *"Raspberry Pi 5"*) ;; *) echo "Unexpected host: $model"; exit 1;; esac
logs(){
  nmcli -f DEVICE,TYPE,STATE,CONNECTION device status
  ip -brief -4 address show wlan1 || true
  sudo journalctl -b -u NetworkManager -n 100 --no-pager | grep -E "wlan1|roomscope-sensors|dnsmasq|shared" | tail -15 || true
  sudo journalctl -b -u roomscope -u roomscope-monitor -n 28 --no-pager
}
peer=${SSH_CONNECTION%% *}
route=$(ip route get "$peer")
echo "SSH route: $route"
case " $route " in *" dev wlan0 "*) ;; *) echo "SSH route has changed. Showing diagnostics only."; logs; exit 1;; esac
profile=roomscope-sensors
dev=$(nmcli -g connection.interface-name connection show "$profile")
[ "$dev" = wlan1 ] || { echo "Unexpected hotspot interface: $dev"; logs; exit 1; }
if ! ip -4 -o address show dev wlan1 | grep -q " inet 10[.]42[.]0[.]1/24 "; then
  current=$(nmcli -g GENERAL.CONNECTION device show wlan1)
  case "$current" in ""|"--"|"$profile") ;; *) echo "wlan1 is in use by another network."; logs; exit 1;; esac
  echo "Activating the sensor hotspot on wlan1."
  sudo nmcli --wait 30 connection up "$profile" ifname wlan1 || { logs; exit 1; }
fi
health(){ python3 -c "from urllib.request import urlopen; urlopen(\"http://127.0.0.1:8781/api/frames\",timeout=2).close()" 2>/dev/null; }
if ! health; then
  echo "Restarting the local receiver now that the hotspot has an address."
  sudo systemctl restart roomscope || { logs; exit 1; }
  for i in 1 2 3 4 5; do health && break; sleep 1; done
  health || { echo "Receiver still unavailable."; logs; exit 1; }
fi
echo "Pi receiver responding."
if ! systemctl is-active --quiet roomscope-monitor; then sudo systemctl restart roomscope-monitor || { logs; exit 1; }; fi
status=""
for candidate in "$HOME"/RoomScope-install.*/RoomScope-Pi5-Kit/tools/pi-status.py; do
  [ -f "$candidate" ] || continue
  if [ -z "$status" ] || [ "$candidate" -nt "$status" ]; then status=$candidate; fi
done
[ -n "$status" ] || { echo "Station check missing from home directory."; exit 1; }
for i in 1 2 3 4 5 6; do
  if python3 "$status"; then echo "Three sensors and a full inference window verified."; exit 0; fi
  [ "$i" = 6 ] || sleep 5
done
echo "Wireless cutover still unverified."
logs
exit 1
'
