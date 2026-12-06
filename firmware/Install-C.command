#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
case "${1:-}" in C|C26) ;; *) echo 'Usage: bash firmware/Install-C.command C|C26'; exit 2;; esac
python3 - "$1" <<'PY'
import hashlib, pathlib, subprocess, tempfile, os, sys
import kit_serial as kit

def install():
    ports = kit.usb_ports()
    port = os.environ.get("ROOMSCOPE_C_PORT")
    if port not in ports:
        if len(ports) != 1:
            raise ValueError("Bedside USB port not found. Attach only C and retry.")
        port = ports[0]
    if subprocess.run(["lsof",port],capture_output=True).returncode != 1:
        raise ValueError("The bedside port is busy. Disconnect C in the Mac dashboard and retry.")
    if kit.report(port,discover=True)[0] != "C":
        raise ValueError("Selected port did not identify as station C. Stopping before flash.")
    tool = str(sorted(pathlib.Path.home().glob("Library/Arduino15/packages/esp32/tools/esptool_py/*/esptool"))[-1])
    mac = kit.identity(tool,port)
    expected_mac = os.environ.get("ROOMSCOPE_C_MAC", "").lower().replace(":", "")
    if not expected_mac: raise ValueError("Set ROOMSCOPE_C_MAC to the known bedside board MAC before flashing.")
    if mac != expected_mac: raise ValueError("Chip address differs from the verified bedside station. Stopping before flash.")
    image = pathlib.Path(sys.argv[1]+".bin")
    expected = image.with_suffix(".sha256").read_text().strip()
    if hashlib.sha256(image.read_bytes()).hexdigest() != expected: raise ValueError("Pilot image checksum mismatch.")
    # Preserve precisely the app bytes this write can erase. The prior image may be longer.
    length = (image.stat().st_size + 4095)//4096*4096
    os.makedirs("Backups",exist_ok=True)
    with tempfile.NamedTemporaryFile(prefix=mac+"-before-wireless-",suffix=".bin",dir="Backups",delete=False) as old:
        backup = pathlib.Path(old.name)
    kit.flash(tool,port,"read-flash","0x10000",hex(length),str(backup),baud=115200)
    if backup.stat().st_size != length or backup.read_bytes()[0] != 0xe9: raise ValueError("App backup incomplete. Stopping.")
    backup.with_suffix(".sha256").write_text(hashlib.sha256(backup.read_bytes()).hexdigest()+"\n")
    if kit.identity(tool,port)!=mac: raise ValueError("Board identity changed.")
    print("Saved current app bytes to",backup,flush=True)
    kit.flash(tool,port,"write-flash","0x10000",str(image))
    kit.flash(tool,port,"verify-flash","0x10000",str(image))
    role, message = kit.report(port,activity_test=True)
    if role!="C": raise ValueError("Firmware verified, bedside UART check pending: "+message)
    print(message)
    print("Wireless C app verified. Check the C feed on the Pi after the hotspot starts.")
try: install()
except (ValueError, OSError, subprocess.CalledProcessError, IndexError) as e: sys.exit(str(e))
PY
