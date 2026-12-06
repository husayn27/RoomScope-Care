"""Install only the three bedside UI files shipped with this fix."""
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

UI = Path('/opt/roomscope/care/outputs/RoomScope-WiFi')
SOURCE = Path(__file__).resolve().parent
BASE = {
    'care.js': '27fa99701657450b959452353dffb6e4b6fb8556b4bca491c4e21d96757d63c8',
    'WiFiTrial.html': '7c418999271587bee16a5900360a2440cc1af2c6025e83ab31e45cf743bd8fec',
    'safety-panel.js': '50f54e45e4c5478e99d378c637ec1477dd2b7422ec41a6f702a7c4a155bf72da',
}


def digest(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def install():
    change = []
    for name, old in BASE.items():
        installed = digest(UI / name)
        if installed == digest(SOURCE / name):
            continue
        if installed != old:
            raise SystemExit(f'{name} differs from the expected Pi release. Installation stopped before changes.')
        change.append(name)
    if not change:
        print('Bedside update already installed.')
        return
    service = 'roomscope-monitor.service'
    with tempfile.TemporaryDirectory(dir=UI) as temp:
        stage = Path(temp)
        for name in change:
            shutil.copy2(UI / name, stage / (name + '.previous'))
            shutil.copyfile(SOURCE / name, stage / name)
            (stage / name).chmod(0o644)
        subprocess.run(['systemctl', 'stop', service], check=True)
        try:
            for name in change:
                os.replace(stage / name, UI / name)
            subprocess.run(['systemctl', 'start', service], check=True)
        except BaseException:
            for name in change:
                os.replace(stage / (name + '.previous'), UI / name)
            subprocess.run(['systemctl', 'start', service], check=True)
            raise
    print('Bedside update installed. Pi inference restarted.')


if __name__ == '__main__':
    install()
