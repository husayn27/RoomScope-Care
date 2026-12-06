# Earlier RoomScope builds

These are historical development entry points. Use the top-level Pi quick start for the deployed care system.

| Build | What it contributed | How to inspect it |
| --- | --- | --- |
| Single corner | Used a thermal warm region to estimate bearing and mmWave to measure range. | Open `single-corner/RoomScope.html`. Its matching Arduino sketch is in `single-corner/Station/`. |
| Dual radar | Added per-station USB streams, range arcs, a measured room layout, and checks on whether their ranges can intersect. | Open `dual-radar/DualRadar.html`. Each original radar used the sketch in `dual-radar/Station/`. |
| Wi-Fi link trial | Added ESP32 inter-station sensing alongside radar. | Inspect `wifi-link/Station/link.h` and `Station.ino`. The later integrated dashboard is in `outputs/RoomScope-WiFi/` at the repository root. |
| Bedside bring-up | Isolated the C1001 UART stream from the room map to check sensor mode, responses and readings. | Open `bedside/Bedside.html` with a matching USB bedside board. |

The historical sketches use different protocols. Running the current Pi system requires the A, B and C firmware specified in PI-HANDOFF.md. Flash backups and local binaries stay with their respective installations.
