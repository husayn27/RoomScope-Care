# RoomScope Care

RoomScope Care is a single-room nursing-home monitoring prototype. Three wall-powered ESP32 stations send sensor measurements over a private Wi-Fi hotspot to a Raspberry Pi 5. The Pi estimates activity and room occupancy, combines the two room radar ranges into a position estimate, and serves a caregiver dashboard to a phone. The phone can close its browser while inference continues on the Pi.

## Start here

| Goal | Starting point |
| --- | --- |
| Install the system on a Pi 5 and open the phone dashboard | [Pi quick start](PI-QUICKSTART.md) |
| Wire the boards, select firmware and understand the sensor packets | [Hardware and transport handoff](PI-HANDOFF.md) |
| Run or inspect the trained five-class model | [Frozen checkpoint](models/roomscope-v7.json) and [standalone classifier](tools/predict-checkpoint.cjs) |
| Calibrate a room | Open **Room setup** on the phone for placement, dimensions and guided calibration |
| Train, record labeled trials, replay clips or inspect the engineering view | Open [the USB dashboard](outputs/RoomScope-WiFi/WiFiTrial.html) locally in desktop Chrome |
| Review measured results, pilot settings, test conditions and open questions | [Validation log](RoomScope-validation.md) |
| Trace the earlier single-corner, dual-radar, Wi-Fi and bedside builds | [Prototype archive](prototypes/README.md) |
| Identify third-party components | [Attribution and hardware references](THIRD-PARTY.md) |

## From the room to the phone

| Station | Measurements | Use in the system |
| --- | --- | --- |
| A on the top wall | LD2410C moving and stationary radar ranges | First distance constraint on the map and motion evidence |
| B on the right wall | Second LD2410C, AMG8833 thermal array, A–B Wi-Fi link measurements | Second distance constraint, 64 surface temperatures and supplementary motion evidence |
| C on the left wall, directed at the bed or chair | C1001 target presence, motion, heart-rate and breathing estimates in sleep mode | Bedside corroboration and intermittent vital estimates for a still person |

The wall assignments describe the tested room. Staff enter dimensions, station walls and offsets. The map intersects range constraints and can show an area of agreement or a single range arc when a point would be misleading. Thermal colors interpolate the underlying 8×8 measurements. Wi-Fi link changes contribute evidence about movement along the link. The room coordinates come from the measured installation geometry.

The Pi receiver timestamps wireless reports and identifies each station and boot. One headless Chromium process runs the same JavaScript inference path as the USB dashboard. A phone on the hotspot opens **http://10.42.0.1:8780** for the overview or **/setup** to configure the room. Whoever can join the hotspot can use these pages, including setup. In the care runtime the raw frame API is bound to loopback for the on-Pi operator.

## How a prediction becomes a caregiver update

1. **Align the inputs.** The full model uses eight aligned sensor rows at roughly 500 ms spacing. Each four-second window contains thermal, radar and bedside features, with Wi-Fi features where available. Duplicate polls, stale frames and out-of-sequence data have separate checks.
2. **Estimate activity.** The frozen v7 classifier uses decision forests to estimate walking, a blend of posture models including a thermal CNN and spatial similarity, and a bed-posture comparison using the room background and radar ranges. Its five learned labels are empty room, walking, standing still, sitting upright and lying on bed. An additional activity check compares patterns against room examples to offer qualified descriptions such as reaching. A model score is specific to that window.
3. **Decide whether a result can be attributed to one person.** The occupancy logic combines thermal regions, both radars, bedside evidence and changes over time. During a likely visit it pauses individual tracking. It can resume after evidence of a single person returns. The dashboard has a separate corroborated empty-room state. People overlapping in the thermal view remain difficult to distinguish.
4. **Display bedside readings.** Station C must see a still target. The ordinary display also checks independent room evidence and acquisition time. A retained reading is labeled with its age for up to ten seconds while corroboration continues. Movement, lost attribution, or a visitor clears it. The experimental raw-vitals path adds plausibility, configurable resident ranges and quality states. The sensor can have gaps even while the ESP32 is online.
5. **Watch for a possible fall.** A separate sequence detector looks for a downward thermal change, radar support and subsequent loss of contact or a sustained low shape. It checks the bed, a calibrated doorway approach, exits and recovery when evidence is available. The phone can dismiss the current warning or hide fall-watch messages locally. The warning is a request to check the room. Field sensitivity and false alarms per occupied hour remain unmeasured.

## Room setup and research tools

The phone has two setup tasks. **Room layout** records dimensions and sensor placement. **Guided calibration** leads staff through two passes of five activities with prompts, countdowns and retries. The guide checks its room-specific adjustment on the second pass before applying it. Allow about five to ten minutes. Recheck calibration after moving a station.

The operator view adds thermal orientation, calibration marks, supervised movement and doorway checks, and video capture with a matching sensor trace. Engineering controls cover partial-sensor models, empty-room corroboration, alert acknowledgment and escalation, temporal smoothing, confidence calibration, and reference-vitals comparisons. The validation log distinguishes optional experiments, synthetic tests, recorded replays and observed device behavior.

## What has been demonstrated

| Check | Result | Scope |
| --- | --- | --- |
| Trained activities | Fusion 74/75 windows, matched thermal comparison 73/75 | Five development rounds from one person and one room. These rounds informed design. |
| Later seated trial | 3/3 windows classified as sitting upright | One prospective clip and one posture |
| Pi cutover | All three stations reported and the Pi completed a full inference window | Observed on the deployed Pi 5 with the phone dashboard |
| Bedside update | C saw presence in 33/33 acquisitions and reported stillness in 8/33. All eight still acquisitions had a qualified heart-rate estimate. The dashboard displayed a number on 8/85 refreshes. | One 30-second check. Refreshes include labeled last readings. There was no simultaneous reference pulse. |
| Descent watch | The saved standing-to-floor development clip flagged at 8.9 s. The saved doorway walk produced no fall alert. | Room-specific replays, with no independent fall test set |

## Run the checks

From the repository root, with Node 18+ and Python 3.9+:

```sh
bash tools/check.sh
node tools/predict-checkpoint.cjs path/to/eight-rows.json
```

The checkpoint command returns probabilities and a base activity decision for one window. Each row has 64 thermal readings in quarter degrees Celsius (`q`), two radar triples (`a`, `b`), four bedside fields (`c`), and a Wi-Fi change value or null (`w`). See the packet details in [PI-HANDOFF.md](PI-HANDOFF.md). The full caregiver runtime also needs trial-derived room references. Export or restore these with [the profile tool](tools/profile.html). For a private profile:

```sh
bash tools/check.sh private/room.json
node tools/infer-window.cjs private/room.json
```

## Code map

| Path | What to look for |
| --- | --- |
| `outputs/RoomScope-WiFi/fusion-model.js`, `fusion-panel.js`, `activity-check.js` | Window encoding, training, sensor alignment, activity probabilities and qualified descriptions |
| `outputs/RoomScope-WiFi/occupancy.js`, `care.js`, `descent-watch.js`, `tracking-check.js` | Visitor and empty states, vital gates, descent events, recording and recovery |
| `outputs/RoomScope-WiFi/room-plan.js`, `measurement.js`, `staff-guide.js`, `staff-calibration.js` | Geometry, radar ranges, guided captures and checking the proposed correction |
| `outputs/RoomScope-WiFi/partial.js`, `temporal.js`, `confidence.js`, `safety-panel.js`, `alerts.js` | Experimental monitoring settings, fallback models, temporal inference and alerts |
| `outputs/RoomScope-Pi/{AutoStation,Station,HeartStation}/` | Buildable ESP32 firmware for A, B and C, sensor drivers and Wi-Fi transport |
| `outputs/RoomScope-Pi/pi/` | Receiver, headless runtime, systemd installer, phone overview and setup UI |
| `tools/`, `tools/mac/`, `work/bedside-update/` | Firmware and private-kit builds, Mac installers, transfer, commissioning and bedside diagnostics |
| `tools/study.cjs`, `sequence-eval.cjs`, `calibrate.cjs`, `empty-exposure.cjs`, `reference-vitals.py`, `coventry.py` | Grouped evaluation, temporal and confidence checks, empty exposure, time-aligned vital comparisons, local dataset import |
| `work/` and `.github/workflows/check.yml` | Regression tests, replay tools and CI |

Keep network keys, original recordings, private room profiles and compiled Wi-Fi images on the installation team's machines. Build a private kit locally when transferring the complete room to an authorized Pi.
