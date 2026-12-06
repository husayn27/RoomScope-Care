# RoomScope Care

RoomScope is a three-ESP32 room monitoring prototype. The working caregiver dashboard combines two radar ranges, an 8×8 thermal image, Wi-Fi link activity and a bedside radar. It estimates location and activity, pauses individual tracking during a detected visit, and withholds vital estimates when the room sensors cannot corroborate a still person.

## Start here

| What you want to run | Entry point |
| --- | --- |
| The working caregiver dashboard with USB boards | Open `outputs/RoomScope-WiFi/WiFiTrial.html` in desktop Chrome. Use **Room setup** to connect the stations. |
| Restore the saved model on a new computer | Open `tools/profile.html` in Chrome from the same origin as the dashboard. Import `RoomScope-private-profile.json` from the companion archive into a fresh room profile, then open or reload the dashboard. |
| Run the exact trained model without a browser | Use the Node command below with the private profile. |
| Build the Pi application | Follow [PI-HANDOFF.md](PI-HANDOFF.md) for firmware builds, wireless bring-up, frame contracts and the remaining integration work. |
| Review the experiments and limits | Read [RoomScope-validation.md](RoomScope-validation.md). These results come from one room. |

Download **RoomScope-Private-Handoff.zip** from the [Raspberry Pi handoff release](https://github.com/husayn27/RoomScope-Care/releases/tag/pi-handoff-v1). The companion archive extracts into `private/`. Place it at the root of this checkout for the commands below. It contains the original room’s active model, previous model versions, training and visitor recordings, and demo clips. The file is shared separately because it contains room and physiological sensor data. A different room needs its own calibration and validation. Without the private profile, the USB dashboard can still connect and record a new training set.

## Verify the checkout

Use Python 3.9+ and Node.js 18+; the checks use the standard libraries. Run from the repository root.

```sh
bash tools/check.sh
node tools/infer-window.cjs private/RoomScope-private-profile.json
```

The default replay uses the saved bed-edge sitting trial, recorded after training. The frozen model returns **Sitting upright** for all three four-second windows. To run additional real-data checks:

```sh
bash tools/check.sh private/RoomScope-private-profile.json
node work/replay-visits.cjs private/RoomScope-private-profile.json private/visits/*.json
```

## Source layout

| Path | Responsibility |
| --- | --- |
| `outputs/RoomScope-WiFi/WiFiTrial.html` | USB intake, station matching, clock alignment, map, calibration and orchestration |
| `outputs/RoomScope-WiFi/fusion-model.js`, `fusion-panel.js` | Model definition, training, prediction, timed recorder and browser persistence |
| `outputs/RoomScope-WiFi/activity-check.js` | Activity descriptions and checks against recorded room examples |
| `outputs/RoomScope-WiFi/occupancy.js` | Visitor pause/resume and corroborated empty-room state |
| `outputs/RoomScope-WiFi/care.js`, `care.css` | Caregiver interface, vital-sign display rules and video recording |
| `outputs/RoomScope-WiFi/room-plan.js`, `measurement.js` | Coordinates, station placement, radar pairing and floor checks |
| `outputs/RoomScope-Pi/pi/sensors.js` | Thermal decoding, thermal view and station C estimate freshness |
| `outputs/RoomScope-Pi/{AutoStation,Station,HeartStation}/` | ESP32 sources, sensor drivers and wireless transport |
| `outputs/RoomScope-Pi/pi/` | Raspberry Pi UDP receiver, HTTP API, diagnostics and optional hotspot service |
| `tools/`, `work/` | Build helpers, model transfer and regression/replay checks |

The repository contains the firmware source and example network configuration. Supply local credentials at build time. The DFRobot driver retains its bundled MIT license; see [THIRD-PARTY.md](THIRD-PARTY.md).
