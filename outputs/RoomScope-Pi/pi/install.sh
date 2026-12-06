#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
[[ "$(uname -s)" == Linux && -d /run/systemd/system ]] || { echo 'Run on Raspberry Pi OS with systemd.'; exit 1; }
for program in python3 nmcli systemctl; do command -v "$program" >/dev/null || { echo "Missing $program on this Pi."; exit 1; }; done
radio=${1:-wlan0}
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
systemctl daemon-reload
systemctl enable roomscope.service
systemctl restart --no-block roomscope.service
# Allow an SSH session using this radio to finish before changing its network.
systemd-run --quiet --on-active=8s "$(command -v nmcli)" connection up roomscope-sensors
echo "Hotspot activation scheduled. Join RoomScope-Pi and open http://10.42.0.1:8780"
