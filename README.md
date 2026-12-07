# RoomScope Care

RoomScope Care is a single-room monitoring prototype for nursing homes. Three wall-powered ESP32 stations send measurements to a Raspberry Pi 5 over its private Wi-Fi hotspot. The Pi estimates where a person is, what they are doing, and when the readings can be attributed to one person. A caregiver can open the dashboard on a phone. Monitoring continues when the phone disconnects.

## Reproduce the software checks

With Git, Node 18+ and Python 3.9+ installed, run the following on a laptop. The checks use the published model and synthetic inputs and can run without sensors or a room profile.

```sh
git clone https://github.com/husayn27/RoomScope-Care.git
cd RoomScope-Care
bash tools/check.sh
```

The first check runs a four-second window through the frozen classifier and verifies that it returns five probabilities summing to one. Later checks exercise the station receiver, occupancy and bedside logic, and the Pi dashboard. A successful run exits with status zero. Repeating the recorded activity benchmark requires the original labeled trials.

## Reproduce the room installation

| Goal | Where to start |
| --- | --- |
| Classify a four-second sensor window | Run `node tools/predict-checkpoint.cjs window.json` with eight aligned rows in the [documented format](PI-HANDOFF.md#data-contract). The [checkpoint test](work/checkpoint-test.cjs) gives a runnable synthetic example. |
| Assemble and deploy the system | Follow the [wiring and firmware guide](PI-HANDOFF.md) and [Pi installation guide](PI-QUICKSTART.md). The complete caregiver runtime uses a locally collected room profile and hotspot credentials. |
| Set up a room | On the Pi hotspot, open `http://10.42.0.1:8780/setup`. Enter room dimensions and station positions, then follow the guided calibration. Two passes through five activities take about 5–10 minutes. The second pass checks the proposed adjustment. |
| Review the evaluation | See the [validation report](RoomScope-validation.md) for the trial design, per-round comparisons, physical tests and known failure cases. |

## Hardware and inference

| Station in the tested room | Measurement | Contribution |
| --- | --- | --- |
| A · top wall | LD2410C radar | Moving and stationary target ranges |
| B · right wall | LD2410C radar, AMG8833 thermal array and A–B Wi-Fi link | Second range, 8×8 surface temperatures and supplementary motion evidence |
| C · left wall, aimed at the bed or chair | C1001 bedside radar in sleep mode | Presence, motion and intermittent heart-rate and breathing estimates |

The map uses the measured station locations and both radar ranges. It shows an area of agreement when the ranges allow one and a single arc when only one range is available.

The Pi aligns eight observations at roughly half-second intervals. The activity model combines decision forests for walking, posture models including a thermal CNN, and a sitting-versus-lying comparison using the thermal background and radar ranges. Its five learned labels are **empty room, walking, standing still, sitting upright and lying on bed**. The occupancy logic pauses individual tracking when it detects a visitor and resumes when there is evidence of a single person again. Overlapping heat signatures can make that distinction difficult.

The bedside display checks for a still target and corroborating room evidence. It labels the age of a recent reading for up to ten seconds during continuous stillness. A separate fall watch looks for downward thermal movement with radar support, then checks for low posture, loss of contact, exit or recovery. A possible-fall warning asks a caregiver to check the room.

## Results

| Test | Observation | Scope |
| --- | --- | --- |
| Five activities | Fusion classified **74/75** windows correctly. | Five development rounds, one participant, one room. Each fold held out a complete round. These rounds informed the model design. |
| Subsequent seated trial | The frozen fusion model classified **3/3** windows as sitting upright. | One prospective recording at the edge of the bed. Performance across other rooms and people remains unmeasured. |
| Fall and exit | The standing-to-floor replay triggered at **8.9 s** from clip start. The doorway replay produced no fall alert. | Both were development clips. A synthetic descent onto the bed also triggered a warning. Field sensitivity and false alarms per hour remain unmeasured. |
| Bedside availability | C detected presence on **33/33** acquisitions. All **8** acquisitions marked still had a qualified heart-rate estimate. | One 30-second physical check. The dashboard showed a number on 8/85 refreshes. Pulse accuracy requires a synchronized reference device. |
| Wireless deployment | All three stations reported and the Pi completed a full inference window. | Observed on the Pi 5 with the phone dashboard. |

## Source guide

| Component | Entry points |
| --- | --- |
| ESP32 acquisition and wireless transport | [Firmware](outputs/RoomScope-Pi), [build script](tools/build-firmware.sh) |
| Pi receiver, inference host and phone dashboard | [Pi runtime](outputs/RoomScope-Pi/pi) |
| Activity classification and synchronization | [Fusion model](outputs/RoomScope-WiFi/fusion-model.js), [window assembly](outputs/RoomScope-WiFi/fusion-panel.js), [trained checkpoint](models/roomscope-v7.json) |
| Occupancy, bedside display and fall monitoring | [Occupancy](outputs/RoomScope-WiFi/occupancy.js), [caregiver logic](outputs/RoomScope-WiFi/care.js), [descent watch](outputs/RoomScope-WiFi/descent-watch.js) |
| Room calibration and data collection | [Guided calibration](outputs/RoomScope-WiFi/staff-calibration.js), [USB recording dashboard](outputs/RoomScope-WiFi/WiFiTrial.html), [room profile export](tools/profile.html) |
| Evaluation and dependencies | [Evaluation tools](tools), [regression tests](work), [third-party code and hardware references](THIRD-PARTY.md) |
