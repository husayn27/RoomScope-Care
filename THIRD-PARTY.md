# Third-party code

The DFRobot HumanDetection UART driver is included under its MIT license. The local copies in `outputs/RoomScope-Pi/AutoStation` and `HeartStation` include project-specific acquisition and timeout changes. Each directory includes the original license. Upstream: https://github.com/DFRobot/DFRobot_HumanDetection

Arduino-ESP32 and its toolchain are installed separately. No project-wide open-source license has been selected for the RoomScope team's code.

## References used during development

- The [DFRobot C1001 guide](https://wiki.dfrobot.com/sen0623/docs/21502) informed UART verification, sleep and fall mode selection, mounting and interpretation of the module's own vital estimates.
- The [Adafruit AMG8833 guide](https://learn.adafruit.com/adafruit-amg8833-8x8-thermal-camera-sensor) informed I²C setup and interpretation of the 64 temperature readings. RoomScope implements its own thermal display, orientation, background subtraction and fusion.
- Espressif's Arduino-ESP32 core and esptool provide the ESP32 networking, build and flashing toolchain. Raspberry Pi OS supplies Chromium, NetworkManager and systemd for local inference, hotspot setup and service supervision.
- The optional Coventry-2018 loader takes a locally obtained dataset (DOI [10.21227/baja-1j59](https://doi.org/10.21227/baja-1j59)). The dataset is not redistributed here. The RoomScope development results in the README come from the room trials described there.

The room geometry, activity fusion, occupancy and descent logic, calibration workflow, caregiver interfaces and evaluation scripts are RoomScope project code.
