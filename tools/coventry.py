"""Import local Coventry thermal CSVs using an explicit per-recording manifest."""
import argparse
import csv
import json
import math
from pathlib import Path


def load(directory, manifest):
    output = []
    seen = set()
    for entry in manifest:
        file = (directory / entry['file']).resolve()
        if not file.is_relative_to(directory.resolve()) or file in seen:
            raise ValueError('Each recording must be a distinct file inside the dataset')
        seen.add(file)
        label = entry['label']
        if type(label) is not int or not 0 <= label <= 4:
            raise ValueError('Map only compatible source activities to legacy labels 0–4')
        columns = entry['columns']
        if len(columns) != 64 or len(set(columns)) != 64:
            raise ValueError('Specify exactly 64 distinct pixel columns from one sensor')
        rows, pending = [], []
        with file.open(encoding='utf-8-sig', newline='') as f:
            reader = csv.reader(f, delimiter=entry.get('delimiter', ','))
            if entry.get('header', True):
                header = next(reader)
                indexes = [header.index(c) if isinstance(c, str) else c for c in columns]
            else:
                indexes = columns
            for frame in reader:
                vals = [float(frame[i]) for i in indexes]
                if not all(math.isfinite(v) for v in vals):
                    raise ValueError(f'Invalid temperature in {file.name} at row {reader.line_num}')
                pending.append(vals)
                if len(pending) == 5:
                    rows.append(dict(q=[round(sum(v)*4/5) for v in zip(*pending)], t=500*len(rows)))
                    pending.clear()
        if len(rows) < 8:
            raise ValueError('Recording shorter than four seconds: '+file.name)
        output.append(dict(id=entry['file'], label=label, participant=entry['participant'],
                           session=entry['session'], source='10.21227/baja-1j59',rows=rows))
    return output


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('directory','manifest','output'):
        parser.add_argument(name,type=Path)
    args = parser.parse_args()
    args.output.write_text(json.dumps(load(args.directory,json.loads(args.manifest.read_text())),allow_nan=False))
