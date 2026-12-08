"""Build a secret-bearing Pi installation kit locally from a clean Git checkout."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
PI = Path('outputs/RoomScope-Pi/pi')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--profile', type=Path, required=True)
    parser.add_argument('--key-file', type=Path, required=True)
    parser.add_argument('--include-firmware', action='store_true',
                        help='Include locally built A/B/C/C26 images from build/')
    parser.add_argument('--output', type=Path, default=ROOT/'private/RoomScope-Pi5-Current.zip')
    args = parser.parse_args()
    profile = args.profile.read_bytes()
    data = json.loads(profile)
    if (data.get('schema') != 'roomscope-profile-1' or not data.get('trials') or
        not any(m['key'] == data['layout'] and m['value'].get('model') for m in data['models'])):
        parser.error('Supply a room profile exported by tools/profile.html.')
    key = args.key_file.read_text().strip()
    if not re.fullmatch(r'[a-zA-Z0-9_-]{12,63}', key) or key == 'replace-with-your-own-passphrase':
        parser.error('Supply the private hotspot key used when building the boards.')
    listing = subprocess.check_output(['git','ls-files','-z'], cwd=ROOT).decode().split('\0')
    files = {name:(ROOT/name).read_bytes() for name in listing if name}
    files['private/room.json'] = profile
    files[str(PI/'hotspot.key')] = key.encode() + b'\n'
    if args.include_firmware:
        for role, sketch in [('A','Station'),('B','AutoStation'),('C','HeartStation'),('C26','HeartStation')]:
            image = (ROOT/'build'/role/(sketch+'.ino.bin')).read_bytes()
            files[f'firmware/{role}.bin'] = image
            files[f'firmware/{role}.sha256'] = hashlib.sha256(image).hexdigest().encode()+b'\n'
    files['SHA256SUMS'] = ''.join(f'{hashlib.sha256(files[n]).hexdigest()}  {n}\n' for n in sorted(files)).encode()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=args.output.parent, delete=False) as tmp:
        path = Path(tmp.name)
    try:
        with zipfile.ZipFile(path,'w',zipfile.ZIP_DEFLATED) as archive:
            for name, content in sorted(files.items()):
                archive.writestr('RoomScope-Pi5-Kit/'+name,content)
        path.replace(args.output)
    finally:
        path.unlink(missing_ok=True)
    print(f'Private kit written to {args.output}. It contains room data and the network key.')


if __name__ == '__main__':
    main()
