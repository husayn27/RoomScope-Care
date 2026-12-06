#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
[[ "$(uname -s)" == Linux && -d /run/systemd/system ]] || { echo 'Run on Raspberry Pi OS with systemd.'; exit 1; }
for program in python3 nmcli systemctl; do command -v "$program" >/dev/null || { echo "Missing $program on this Pi."; exit 1; }; done
radio=${1:-wlan0}
mode=${2:-diagnostics}
if [[ "$mode" == care ]]; then
  [[ $EUID == 0 && -n "${SUDO_USER:-}" && "$SUDO_USER" != root ]] || { echo 'Run using sudo from the ordinary Pi account.'; exit 1; }
  command -v chromium >/dev/null || { echo 'Install chromium on Raspberry Pi OS first.'; exit 1; }
  [[ -s ../../../private/room.json ]] || { echo 'The private kit must include private/room.json.'; exit 1; }
  python3 -c 'import json; p=json.load(open("../../../private/room.json")); assert p["schema"]=="roomscope-profile-1" and any(m["key"]==p["layout"] and m["value"]["model"] for m in p["models"])'
elif [[ "$mode" != diagnostics ]]; then
  echo 'Choose care or diagnostics.'; exit 1
fi
[[ "$radio" =~ ^[a-zA-Z0-9_-]+$ ]] && nmcli -t -f DEVICE,TYPE device | grep -Fxq "$radio:wifi" || { echo "No Wi-Fi interface $radio. See nmcli device."; exit 1; }
nmcli -g WIFI-PROPERTIES.AP device show "$radio" | grep -iq yes || { echo "$radio does not advertise hotspot support."; exit 1; }
[[ -r hotspot.key ]] || { echo "Create hotspot.key here with the same private passphrase as the boards." >&2; exit 1; }
key=$(cat hotspot.key)
[[ "$key" =~ ^[a-zA-Z0-9_-]{12,63}$ && "$key" != replace-with-your-own-passphrase ]] || { echo "Set a private 12–63 character hotspot key (letters, digits, underscore or hyphen)." >&2; exit 1; }
install -d /opt/roomscope
install -m 644 server.py index.html sensors.js /opt/roomscope/
profile=/etc/NetworkManager/system-connections/roomscope-sensors.nmconnection
umask 077
cat > "$profile.tmp" <<EOF
[connection]
id=roomscope-sensors
uuid=3778897a-3379-44ed-886d-aa0c00b2ff43
type=wifi
interface-name=$radio
autoconnect=true
autoconnect-priority=50
[wifi]
mode=ap
band=bg
channel=11
ssid=RoomScope-Pi
[wifi-security]
key-mgmt=wpa-psk
proto=rsn;
psk=$key
[ipv4]
method=shared
address1=10.42.0.1/24
[ipv6]
method=disabled
EOF
mv "$profile.tmp" "$profile"
nmcli connection load "$profile"
cat > /etc/systemd/system/roomscope.service <<'EOF'
[Unit]
Description=RoomScope dual radar receiver
After=NetworkManager.service
StartLimitIntervalSec=0
[Service]
DynamicUser=yes
StateDirectory=roomscope
WorkingDirectory=/var/lib/roomscope
ExecStart=/usr/bin/python3 /opt/roomscope/server.py --bind 10.42.0.1
Restart=always
RestartSec=5
NoNewPrivileges=yes
[Install]
WantedBy=multi-user.target
EOF
chmod 644 /etc/systemd/system/roomscope.service
if [[ "$mode" == care ]]; then
  kit=/opt/roomscope/care
  umask 022
  install -d -m 755 "$kit/outputs/RoomScope-WiFi" "$kit/outputs/RoomScope-Pi/pi" "$kit/tools"
  install -m 644 ../../RoomScope-WiFi/*.{js,css} ../../RoomScope-WiFi/WiFiTrial.html "$kit/outputs/RoomScope-WiFi/"
  install -m 644 server.py sensors.js care_runtime.py wireless.js phone.html setup.html "$kit/outputs/RoomScope-Pi/pi/"
  install -m 644 ../../../tools/profile.html "$kit/tools/"
  # The trained room profile can exceed systemd's per-service credential limit.
  groupadd --system --force roomscope-profile
  install -o root -g roomscope-profile -m 0640 ../../../private/room.json /opt/roomscope/room.json
  install -d -m 755 /etc/systemd/system/roomscope.service.d
  cat > /etc/systemd/system/roomscope.service.d/care.conf <<'UNIT'
[Service]
SupplementaryGroups=roomscope-profile
ExecStart=
ExecStart=/usr/bin/python3 /opt/roomscope/care/outputs/RoomScope-Pi/pi/care_runtime.py --seed /opt/roomscope/room.json
UNIT
  install -m 755 monitor.sh /opt/roomscope/monitor.sh
  cat > /etc/systemd/system/roomscope-monitor.service <<UNIT
[Unit]
Description=RoomScope local inference monitor
After=roomscope.service
Wants=roomscope.service
StartLimitIntervalSec=0
[Service]
User=$SUDO_USER
StateDirectory=roomscope-chromium
StateDirectoryMode=0700
ExecStart=/opt/roomscope/monitor.sh
Restart=always
RestartSec=5
[Install]
WantedBy=multi-user.target
UNIT
fi
systemctl daemon-reload
if [[ "$mode" == care ]]; then systemctl enable roomscope-monitor.service; fi
systemctl enable roomscope.service
systemctl restart --no-block roomscope.service
if [[ "$mode" == care ]]; then systemctl restart --no-block roomscope-monitor.service; fi
# Allow an SSH session using this radio to finish before changing its network.
if [[ "$(nmcli -g GENERAL.CONNECTION device show "$radio")" == roomscope-sensors ]] && ip -o -4 address show dev "$radio" | grep -q ' inet 10\.42\.0\.1/24 '; then
  echo "Sensor hotspot already active. Checking the restarted receiver."
else
  systemd-run --quiet --on-active=8s "$(command -v nmcli)" connection up roomscope-sensors
  echo "Hotspot activation scheduled. Join RoomScope-Pi and open http://10.42.0.1:8780"
fi
