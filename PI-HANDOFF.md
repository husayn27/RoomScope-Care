# Hardware, firmware and sensor packets

The Raspberry Pi 5 hosts the receiver, activity inference and phone dashboard. Follow the [Pi installation guide](PI-QUICKSTART.md) to build the deployment kit and commission a room. The wiring below matches the tested installation.

## Hardware and station identities

| Physical station | Sensors and data pins on classic ESP-WROOM-32 | Firmware build |
| --- | --- | --- |
| A, top wall | LD2410C TX → GPIO16; AMG8833 SDA → GPIO21, SCL → GPIO22. Sensor addresses 0x69 and 0x68 are probed. | A, dedicated receiver with thermal retry logic |
| B, right wall | LD2410C TX → GPIO16 (RX2); read at 256000 baud | B, auto-discovery with radar only |
| C, left wall | C1001 TX → GPIO16 and RX → GPIO17 at 115200 baud. If the installation uses GPIO26/27, select C26. | C or C26, dedicated wireless bedside station |

Station IDs match the physical labels. A receives the Wi-Fi sensing link and B transmits. The Pi and USB dashboard also accept earlier firmware packets with reversed A/B IDs, using the radio role to map them to the current station labels.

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

Use `build/B` with `AutoStation` for the radar-only board and `build/A` with `Station` for the radar and thermal board. For the GPIO26/27 bedside wiring use `build-firmware.sh C26` and upload from `build/C26`. USB-only C firmware on the existing kit requires the wireless upgrade for untethered use. A and B require matching hotspot credentials. Compiled binaries embed the Wi-Fi key; the repository ignores them.

## Data contract

`GET /api/frames` returns an object keyed by A, B and C. Each value is either null (missing or older than 1.2 seconds) or `{"ageMs": 40, "frame": {...}}`. The receiver uses its monotonic clock. All frames carry `station: "roomscope1"`, `id` and `boot`. A and B have a wrapping 32-bit `seq`; C identifies each sensor acquisition by `vitals.sample`, which repeats between sensor queries. `GET /api/state` is the older map diagnostics endpoint; its range array is in geometric order **B (right), A (top)**. Prefer named fields in the new app.

| Source | Contents |
| --- | --- |
| A/B radar | `radar: [state, movingCm, stillCm]`; state bits 1=moving, 2=still, 3=both. Null means no valid radar frame. |
| A thermal | `thermal.qC` contains 64 signed quarter-degree Celsius pixels in sensor order. One code step is 0.25 °C. Preserve that order for inference. |
| A/B Wi-Fi | `link.role` is tx/rx. A supplies CSI `change` and `pairs`; use a valid receiver window with error 0 and at least three packet pairs. |
| C bedside | `vitals` supplies online, mode, presence, motion, heart, breath, heartAgeMs, breathAgeMs and sample. A missing measurement uses −1. Sleep mode is 2. Presence 1 and motion 1 are the stationary target flags. |

### Classifier input

The standalone classifier accepts a JSON array of eight temporally aligned rows. Each row contains `q` (64 thermal readings in sensor order), `a` and `b` (the radar triples above), `c` (presence, motion, heart rate, breathing rate) and `w` (Wi-Fi change or null). Example input generation and inference are in [the checkpoint test](work/checkpoint-test.cjs).

The live Pi aligns incoming frames before classification and applies occupancy and bedside checks before publishing the caregiver view. A single saved window can reproduce the base classifier output. The caregiver view also depends on recent history, room calibration and which sources are fresh.
