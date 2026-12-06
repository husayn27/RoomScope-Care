#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
echo 'Use the ESP32 pin labels where the bedside C1001 data wires are connected.'
echo '1 = RX2/TX2 (GPIO16/17).  2 = D26/D27 (GPIO26/27).'
read -r -p 'Pin pair [1 or 2, Ctrl-C to stop]: ' pair
case "$pair" in
1) image=C ;;
2) image=C26 ;;
*) echo 'No image selected.'; exit 1 ;;
esac
bash ../../firmware/Install-C.command "$image"
exec bash Check-RoomScope-on-Pi.command
