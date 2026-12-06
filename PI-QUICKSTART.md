# Install this room on Raspberry Pi 5

Use a private RoomScope-Pi5-Current.zip for this installation. To create one from GitHub, follow the source-build instructions below. It contains the frozen room model, local trial data and the Wi-Fi passphrase for these boards. Keep the kit off public repositories. The current export has 26 trials and the saved 3.04 × 2.438 m layout. Staff calibration profiles transfer when present.

## On the Pi

Use 64-bit Raspberry Pi OS with NetworkManager, systemd, Python 3 and Chromium. Connect over Ethernet, a second network interface or a local console before using the installer. It turns the selected Wi-Fi interface into the sensor hotspot. Make sure you can still reach the Pi after the switch.

Copy the zip to your Pi user's home folder. From a terminal on the Pi:

```bash
cd "$HOME"
unzip RoomScope-Pi5-Current.zip
cd RoomScope-Pi5-Kit
bash tools/commission-pi.sh
```

The commissioning script verifies the kit and selects an access-point-capable radio distinct from the SSH connection. If the installer reports that Chromium is missing, install it with `sudo apt update && sudo apt install chromium`, then rerun the installer. The Pi starts the receiver and a single headless Chromium process for inference. Headless operation needs no connected screen. Give it time to initialize the model on first boot.

## Open the phone view

Join **RoomScope-Pi** on the phone using the key in the kit's `outputs/RoomScope-Pi/pi/hotspot.key`. Open **http://10.42.0.1:8780**. The LAN overview displays the Pi's location, activity, thermal and gated vital estimates. Anyone connected to the hotspot can view it. Keep the phone on this Wi-Fi even if it reports no internet. Closing the phone page leaves monitoring running.

## Connect the stations

Power A and B normally. Both firmware roles are built for the bundled hotspot. Check the named stations on the phone. The existing USB-only C firmware needs the matching wireless C image. Use C for sensor TX → ESP32 RX2/GPIO16 and sensor RX → TX2/GPIO17. Use C26 for sensor TX → GPIO26 and RX → GPIO27. The original private kit includes both images. A source-built kit includes them only with --include-firmware. The room-facing heart sensor operates in sleep mode. Changing C1001 hardware mode over Wi-Fi is outside this release.

On the Mac, to update C on this kit only, close its dashboard connection, leave only that board attached to USB and run from the extracted kit:

```bash
ROOMSCOPE_C_MAC="<known-bedside-board-MAC>" bash firmware/Install-C.command C
```

Use C26 as the argument for the alternate wiring. The script identifies the station, reads a rollback image of the affected app area, verifies the board identity again, writes the selected app and checks the flash. Keep its backup. Power C again if needed, then confirm it appears on the phone. A/B app images are included for recovery by an installer familiar with the kit. A disconnected or missing station is visible on the phone.

## Commission this room

On the Pi, check the services with `systemctl status roomscope roomscope-monitor`. Check for three actual feeds with `python3 tools/pi-status.py` from the extracted kit. For startup errors use `journalctl -u roomscope -u roomscope-monitor -b -n 80`.

To run the full staff setup, use a Pi desktop terminal as the ordinary account that ran sudo during installation. The following closes the background owner, opens the same Chromium profile and restarts background monitoring when the window closes:

```bash
sudo systemctl stop roomscope-monitor
/opt/roomscope/monitor.sh --desktop
sudo systemctl start roomscope-monitor
```

Use **Room setup**, check each station's wall and offset, then run guided calibration. On an SSH-only install the bundled reference profile works without completing this step. To verify cutover, check all three roles with the laptop disconnected, one seated trial, an empty interval and one complete visitor entry and exit. Briefly power down one board, confirm the loss indication, then restore it. Reboot the Pi and confirm the same phone link and saved layout. Until these checks pass, use the Mac setup as the working baseline. This is a prototype with same-room development evidence.

### Check the installed tracking coverage

Open **Room setup → Test room tracking** on the operator dashboard. Select a chair sit or an ordinary exit and start the 20-second check. Stand in thermal view for five seconds, do the action, then stay seated or outside until the trial ends. Return to read the result or save the local sensor trace. The analysis compares the initial and final sensor readings and checks for a visible downward movement. The guided test records only during the countdown. The headless monitor separately starts the experimental descent watch and forwards its current warning to the phone. Coverage depends on visibility and radar evidence. Detection performance in this room has not been independently validated.

For a seated-reference trial select **Seated → standing → seated**. Follow the countdown to spend five seconds seated, five standing and ten back in the same chair. **Replay simulated descent** runs the detector on example signals. **Save sensor trace** exports a completed trial. After recording a live overview video, its separate **Save sensor trace** button exports a matching JSON. Use `node tools/assess-transfer.cjs <trace.json>` to replay a trace that began with five seconds seated. No deliberate fall is needed.

**Room setup → Thermal orientation** shows the live station B image. Raise a hand within view. If the warm spot travels down, select **Flip 180°** and check again. Use the 90° control for sideways motion. Rotation is saved for this layout. Set it before recording or calibrating and export a fresh room profile to carry a confirmed rotation to another host.


### Room setup on a phone

Join the sensor hotspot and open **Room setup** from the overview, or open `http://10.42.0.1:8780/setup`. Enter the dimensions and A/B/C wall positions, then save the layout. The preview shows the positions you entered. The Pi stores the active layout in its RoomScope Chromium profile.

Open **Guided calibration** with a staff member present and keep the page visible. The Pi supplies the prompts and countdowns for two passes through five activities. A missing sensor or a disconnected setup screen can pause a step. Retry that step when ready. The Pi checks the second pass before saving a room-specific adjustment. Any device connected to the private sensor hotspot can operate these setup controls.

## Build a private kit from this repository

1. Use the wiring table in PI-HANDOFF.md and build the board firmware with your own credentials. For the deployed raw-vitals configuration set `ROOMSCOPE_RAW_VITALS=1` when building C or C26. The verified-C flash helper also accepts `ROOMSCOPE_C_PORT` for a Mac with multiple serial devices.
2. From the USB dashboard's browser origin, export the trained room profile with `tools/profile.html`. Keep that JSON in `private/room.json`. On a fresh system, record and train complete activity rounds in the USB engineering view first. The standalone model checkpoint can classify windows immediately. The full operator also needs room calibration and trial-derived references.
3. Create `private/hotspot.key` with the passphrase used in the firmware. From the root of a Git checkout run:

```sh
python3 tools/package-pi.py --profile private/room.json --key-file private/hotspot.key
```

The result is `private/RoomScope-Pi5-Current.zip`. Add `--include-firmware` after building all four variants to include their application images and checksums. Without that option the kit installs the server and uses already provisioned boards. Both variants carry private credentials.

4. Transfer the kit to the Pi and run the commissioning instructions above, or run this from the checkout on the Mac. Select an SSH address on a network interface distinct from the intended hotspot.

```sh
export ROOMSCOPE_PI_TARGET="your-user@your-pi-management-address"
bash tools/mac/Install-RoomScope-on-Pi.command
```

The Mac launcher installs Chromium if necessary and verifies the three feeds and an inference window. On an existing deployment the targeted bedside updater is `tools/mac/Update-Bedside-on-Pi.command`. It requires a previously verified SSH host key and checks the installed release before writing. The standalone, read-only diagnostic `python3 work/bedside-update/check.py` runs on the Pi. It samples C for 30 seconds and reports acquisition, still-target, qualified-rate and display counts. Keep that output with the trial conditions. A dashboard refresh can repeat an acquisition.
