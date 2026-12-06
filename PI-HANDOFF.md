# Raspberry Pi 5 handoff

The private deployment kit now includes a Pi-hosted caregiver runtime and phone viewer. Start with [PI-QUICKSTART.md](PI-QUICKSTART.md). The sections below describe the earlier diagnostics starter and its data contract.

## Standard-room deployment

For the Pi application, keep the unit’s reference layout and frozen activity model separate from each room’s measured offsets, thermal background and coverage checks. The installer starts from the reference, confirms station walls and camera orientation, checks two radar marks and verifies the bed and chair. Reuse the model for a matching room after commissioning. The first replication trial should use a second room of the same type, keeping its check recordings out of training.

## Original diagnostics starter

The full caregiver UI and visitor state machine run in the USB Chrome dashboard. The Pi starter receives UDP packets from all three roles, provides a phone-accessible diagnostics page and exposes fresh raw frames for the new application. A Node process can load the same frozen model used by Chrome. The upgraded source and replay checks have been exercised on a development Mac. The deployed Pi 5 has since received all three wireless feeds and completed a full inference window. See the deployment observations in the validation log.

## Hardware and station identities

| Role in this room | Sensors and data pins on classic ESP-WROOM-32 | Firmware build |
| --- | --- | --- |
| A, top wall | LD2410C TX → GPIO16 (RX2); read at 256000 baud | A, auto-discovery with radar only |
| B, right wall | LD2410C TX → GPIO16; AMG8833 SDA → GPIO21, SCL → GPIO22. Sensor addresses 0x69 and 0x68 are probed. | B, dedicated receiver with thermal retry logic |
| C, left wall | C1001 TX → GPIO16 and RX → GPIO17 at 115200 baud. If the installation uses GPIO26/27, select C26. | C or C26, dedicated wireless bedside station |

Each sensor shares ground with its own ESP32. USB serial uses UART0 at 115200. The room origin is the top-right corner, x increasing leftward and y downward. The saved room is 3.04 × 2.438 m. A is 1.80 m left along the top, B and C are 1.219 m down their respective walls. Thermal display rotation defaults to three clockwise quarter-turns. Recheck orientation after remounting.

## Build the boards

Install Arduino CLI and Espressif’s Arduino-ESP32 core **3.3.2**. The target is `esp32:esp32:esp32` (classic ESP32, default 4 MB layout). The sensor drivers used here are in the tree. From the repository root:

```sh
for dir in outputs/RoomScope-Pi/{AutoStation,Station,HeartStation}; do
  cp -n "$dir/RoomScopeCredentials.example.h" "$dir/RoomScopeCredentials.h"
done
```

Run the snippet with Bash or Zsh. Set the same private `SENSING_KEY` in all three local headers. The supplied hotspot installer uses SSID `RoomScope-Pi`, 2.4 GHz channel 11, and a 12–63 character key consisting of letters, digits, hyphens or underscores. The firmware sends UDP to its gateway. Use the Pi-hosted hotspot for this configuration. On campus Wi-Fi the gateway would normally be the campus router.

```sh
bash tools/build-firmware.sh A
bash tools/build-firmware.sh B
ROOMSCOPE_RAW_VITALS=1 bash tools/build-firmware.sh C
arduino-cli board list
```

For a new installation, match each physical board to its port before uploading. Example for C, with `PORT` set to its actual USB serial device:

```sh
arduino-cli upload --fqbn esp32:esp32:esp32 --port "$PORT" --input-dir build/C outputs/RoomScope-Pi/HeartStation
```

Use `build/A` with `AutoStation` for A and `build/B` with `Station` for B. For the GPIO26/27 bedside wiring use `build-firmware.sh C26` and upload from `build/C26`. USB-only C firmware on the existing kit requires the wireless upgrade for untethered use. A and B require matching hotspot credentials. Compiled binaries embed the Wi-Fi key; the repository ignores them.

## Bring up the receiver and open it on a phone

On any development computer, `python3 outputs/RoomScope-Pi/pi/server.py` starts local diagnostics at `http://127.0.0.1:8780`. The real three-station UDP-to-HTTP test is `python3 tools/check-receiver.py`.

On Raspberry Pi OS with NetworkManager and systemd, use an AP-capable interface. Keep SSH over Ethernet or a separate interface when changing Wi-Fi. The installer takes ownership of the chosen Wi-Fi interface and starts the hotspot.

```sh
cd outputs/RoomScope-Pi/pi
nmcli device status
# Create hotspot.key here with the same value used in the three private headers.
chmod 600 hotspot.key
sudo bash install.sh wlan0
systemctl status roomscope.service
```

Join **RoomScope-Pi** on the phone and open **http://10.42.0.1:8780**. Replace `wlan0` with the actual AP interface if needed. Keep this development service on the private sensor network; its HTTP and UDP interfaces have no per-user authentication.

## Data contract

`GET /api/frames` returns an object keyed by A, B and C. Each value is either null (missing or older than 1.2 seconds) or `{"ageMs": 40, "frame": {...}}`. The receiver uses its monotonic clock. All frames carry `station: "roomscope1"`, `id` and `boot`. A and B have a wrapping 32-bit `seq`; C identifies each sensor acquisition by `vitals.sample`, which repeats between sensor queries. `GET /api/state` is the older map diagnostics endpoint; its range array is in geometric order **B (right), A (top)**. Prefer named fields in the new app.

| Source | Contents |
| --- | --- |
| A/B radar | `radar: [state, movingCm, stillCm]`; state bits 1=moving, 2=still, 3=both. Null means no valid radar frame. |
| B thermal | `thermal.qC` contains 64 signed quarter-degree Celsius pixels in sensor order. One code step is 0.25 °C. Preserve that order for inference. |
| A/B Wi-Fi | `link.role` is tx/rx. B supplies CSI `change` and `pairs`; use a valid receiver window with error 0 and at least three packet pairs. |
| C bedside | `vitals` supplies online, mode, presence, motion, heart, breath, heartAgeMs, breathAgeMs and sample. A missing measurement uses −1. Sleep mode is 2. Presence 1 and motion 1 are the stationary target flags. |

## Original caregiver port requirements

1. Run inference once on the Pi. Import `loadClassifier(profile)` from `tools/infer-window.cjs`. It loads the active checkpoint and fits the same activity references from the original training rounds. Raw trial data stays on the Pi. The phone only needs the final display state.
2. Follow `fusion-panel.js:update` to build synchronized rows every 500 ms. A row is `{q, a, b, c:[presence,motion,heart,breath], w}`. Eight accepted rows make the four-second model window. Use the receiver timestamps to reject stale inputs and handle resets and gaps. Repeated HTTP fetches of a single observation must not generate extra samples. The dashboard also collects a higher-rate B burst for brief motion gestures.
3. Run `RoomOccupancy.evidence` and its stateful `Guard` on fresh paired reports at the station cadence. Port the ordering in `WiFiTrial.html:observeOccupancy` and `care.js:update`, including the visitor pause, clear-room handling and the final vital-sign gate. A C1001 heart-rate return alone can occur in an empty room. The Node replay helper returns an activity estimate, not a final caregiver state.
4. Keep one supervisor and room state per room on the Pi. Persist the chosen geometry, active model version, calibration and visitor latch. Publish a sanitized caregiver snapshot for phones. The existing diagnostics page and `/api/frames` are development views.
5. For the acceptance run, power all boards from the wall, unplug USB, and verify all three named roles. Check individual station loss/reconnect, a real empty-room interval, seated bedside readings, a visitor entering and leaving while the resident stays, and a phone refresh during a visit. Compare the new overview against the current USB dashboard or its recorded replays before switching the demonstration.

The saved model classified 74/75 windows in five development rounds from one room. The matched thermal-only control scored 73/75. Windows within each recording are related, and these rounds informed model development. The later seated replay is a separate trial. Visitor merging, false walking in an empty room, and intermittent vital availability remain observed limitations.
