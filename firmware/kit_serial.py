"""Install one sensor-detecting image on the three RoomScope ESP32s."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import fcntl
import glob
import hashlib
import json
import os
from pathlib import Path
import re
import select
import subprocess
import tempfile
import termios
import time
import tty

ROOT = Path(__file__).resolve().parent
SIZE = 4 * 1024 * 1024
CHUNK = 512 * 1024
BACKUP_BAUDS = (230400, 115200, 57600)
ROLE_NAMES = {"B": "LD2410C radar", "A": "AMG8833 thermal station", "C": "C1001 bedside station"}


def flash(tool, port, *args, capture=False, baud=115200):
    return subprocess.run([tool, "--chip", "esp32", "--port", port, "--baud", str(baud), *args],
                          check=True, text=True, stdout=subprocess.PIPE if capture else None)


def identity(tool, port):
    output = flash(tool, port, "read-mac", capture=True).stdout
    addresses = set(re.findall(r"(?im)^\s*MAC:\s*([0-9a-f]{2}(?::[0-9a-f]{2}){5})\b", output))
    if len(addresses) != 1:
        raise ValueError(f"Could not identify {port}.")
    return addresses.pop().lower().replace(":", "")


def report(port, *, discover=False, receiver_test=False, activity_test=False):
    deadline = time.monotonic() + 50
    last = "No station telemetry"
    seen = set()
    candidates = []
    receiver_diag = ""
    fd = os.open(port, os.O_RDWR | os.O_NOCTTY | os.O_NONBLOCK)
    try:
        tty.setraw(fd)
        cfg = termios.tcgetattr(fd)
        cfg[4] = cfg[5] = termios.B115200
        cfg[2] |= termios.CLOCAL | termios.CREAD
        termios.tcsetattr(fd, termios.TCSANOW, cfg)
        buf = b""
        while time.monotonic() < deadline:
            if not select.select([fd], [], [], 0.5)[0]:
                continue
            chunk = os.read(fd, 4096)
            if not chunk:
                break
            lines = (buf + chunk).split(b"\n")
            buf = lines.pop()[-4096:]
            for line in lines:
                try:
                    f = json.loads(line)
                except (ValueError, UnicodeError):
                    continue
                if not isinstance(f, dict) or f.get("station") != "roomscope1":
                    continue
                role = f.get("id")
                # Original radio firmware used the opposite letters.
                if "rolesVersion" not in f and role in ("A", "B"):
                    role = {"tx": "B", "rx": "A"}.get((f.get("link") or {}).get("role"), role)
                if discover:
                    if role in ROLE_NAMES:
                        return role, "Station identified"
                    if role == "?" and f.get("stage") == "Checking radar, thermal and C1001":
                        candidates.append(time.monotonic())
                        if candidates[-1] - candidates[0] >= 12:
                            return role, "Sensor discovery stalled"
                    continue
                if activity_test:
                    v = f.get("vitals") or {}
                    last = str(v.get("stage", "waiting for station C"))
                    if role=="C" and v.get("activityVersion")==1 and v.get("online") and v.get("mode")==2:
                        return role, "Verified C1001 sleep-mode activity firmware on station C."
                    continue
                if receiver_test and role != "A":
                    last = f"Expected receiver A, last station ID was {role}."
                    continue
                if activity_test:
                    v = f.get("vitals") or {}
                    last = str(v.get("stage", "waiting for station C"))
                    if role=="C" and v.get("activityVersion")==1 and v.get("online") and v.get("mode")==2:
                        return role, "Verified C1001 sleep-mode activity firmware on station C."
                    continue
                if receiver_test and role == "A":
                    seen.add("USB telemetry")
                    if isinstance(f.get("radar"), list):
                        seen.add("radar frames")
                    if len((f.get("thermal") or {}).get("qC") or []) == 64:
                        seen.add("64 thermal pixels")
                    link = f.get("link") or {}
                    if "rxBytes" in f:
                        receiver_diag = f"Radar bytes received: {f['rxBytes']}. Last UART setting: GPIO{f.get('rxPin')} at {f.get('baud')} baud. Last I2C setting: SDA {f.get('sda')}, SCL {f.get('scl')}."
                    if link.get("role") == "rx" and link.get("error") == 0 and (link.get("peer") is True or (link.get("pairs") or 0) > 0):
                        seen.add("Wi-Fi packets from B")
                    last = "Verified: " + ", ".join(sorted(seen))
                    if len(seen) == 4:
                        return "A", last
                    continue
                if role == "?" or role not in ROLE_NAMES:
                    last = "No recognized sensor reply on the configured pins"
                    continue
                if role == "C":
                    v = f.get("vitals", {})
                    last = "C · " + str(v.get("stage", "Initializing C1001"))
                    if v.get("online"):
                        return role, "C1001 responding"
                elif role == "B" and isinstance(f.get("radar"), list):
                    return role, "LD2410C frames received"
                elif role == "A":
                    q = (f.get("thermal") or {}).get("qC") or []
                    last = f"A · {len(q)} thermal pixels, radar {'online' if f.get('radar') is not None else 'waiting'}"
                    if len(q) == 64 and isinstance(f.get("radar"), list):
                        return role, "64 thermal pixels and LD2410C frames received"
        if receiver_test and seen:
            missing = {"USB telemetry", "radar frames", "64 thermal pixels", "Wi-Fi packets from B"} - seen
            last += ". Still waiting for: " + ", ".join(sorted(missing))
        return None, (last + " " + receiver_diag).strip()
    finally:
        os.close(fd)


def snapshot(tool, port, mac):
    folder = ROOT / "Backups"
    folder.mkdir(exist_ok=True)
    image = folder / (mac + "-before-auto.bin")
    digest = image.with_suffix(".sha256")
    if image.exists():
        if image.stat().st_size != SIZE or not digest.exists() or hashlib.sha256(image.read_bytes()).hexdigest() != digest.read_text().strip():
            raise ValueError(f"Cannot verify the saved backup for {mac}.")
        print(f"{port} · reusing verified 4 MiB backup for {mac}", flush=True)
        return image
    # A failed transfer costs at most one block. Keep completed blocks tied to
    # this chip across restarts until its full backup is committed.
    pieces = folder / (mac + "-backup-parts")
    pieces.mkdir(exist_ok=True)
    baud_index = 0
    with tempfile.NamedTemporaryFile(dir=folder, delete=False) as tmp:
        assembled = Path(tmp.name)
    try:
        with assembled.open("wb") as out:
            for offset in range(0, SIZE, CHUNK):
                length = min(CHUNK, SIZE - offset)
                piece = pieces / f"{offset:06x}.bin"
                checksum = piece.with_suffix(".sha256")
                data = piece.read_bytes() if piece.exists() else b""
                if len(data) != length or not checksum.exists() or hashlib.sha256(data).hexdigest() != checksum.read_text().strip():
                    partial = piece.with_suffix(".partial")
                    for attempt in range(3):
                        baud = BACKUP_BAUDS[baud_index]
                        print(f"{port} · backing up block {offset // CHUNK + 1}/{(SIZE + CHUNK - 1) // CHUNK} at {baud} baud", flush=True)
                        try:
                            if identity(tool, port) != mac:
                                raise ValueError(f"The ESP32 on {port} changed. Reconnect the original kit and rerun.")
                            flash(tool, port, "read-flash", hex(offset), hex(length), str(partial), baud=baud)
                            data = partial.read_bytes()
                            if len(data) != length:
                                raise EOFError("Short backup read.")
                            partial.replace(piece)
                            checksum.write_text(hashlib.sha256(data).hexdigest() + "\n")
                            break
                        except (subprocess.CalledProcessError, EOFError) as err:
                            if attempt == 2:
                                raise ValueError(f"USB backup stopped on {port}. Completed blocks were saved. Reseat its USB cable and rerun Sort.command.") from err
                            baud_index = min(baud_index + 1, len(BACKUP_BAUDS) - 1)
                        finally:
                            partial.unlink(missing_ok=True)
                out.write(data)
        if assembled.stat().st_size != SIZE:
            raise ValueError(f"Incomplete backup for {mac}.")
        digest.write_text(hashlib.sha256(assembled.read_bytes()).hexdigest() + "\n")
        assembled.replace(image)
        for offset in range(0, SIZE, CHUNK):
            piece = pieces / f"{offset:06x}.bin"
            piece.unlink(missing_ok=True)
            piece.with_suffix(".sha256").unlink(missing_ok=True)
        pieces.rmdir()
        return image
    finally:
        assembled.unlink(missing_ok=True)


def usb_ports():
    return sorted(set(glob.glob("/dev/cu.usbserial*") + glob.glob("/dev/cu.SLAB_USBtoUART*")))
