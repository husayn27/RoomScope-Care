"""Compare acquisition times in a pilot export with a clock-aligned reference CSV."""
import argparse
import csv
import json
import statistics
from collections import defaultdict


def compare(clip, reference, offset=0, tolerance=500):
    result = defaultdict(list)
    for channel in ('heart', 'breath'):
        used, samples = set(), set()
        for row in clip['rows']:
            v = row.get('vitals') or {}
            age = v.get(channel+'RawAge', v.get(channel+'AgeMs', -1))
            value = v.get(channel+'Raw', v.get(channel, -1))
            received = row['stationTimes'][2]
            sample = (v.get('sample'), value)
            if received is None or age < 0 or value in (-1, 0, 255) or sample in samples:
                continue
            samples.add(sample)
            observed = received-age+offset
            pairs = [(abs(float(r['utc_ms'])-observed), i) for i, r in enumerate(reference)
                     if i not in used and r.get(channel)]
            if not pairs:
                continue
            distance, i = min(pairs)
            if distance > tolerance:
                continue
            used.add(i)
            state = (row.get('gating') or {}).get(channel, {}).get('state', 'unknown')
            result[(channel, clip['protocol'], state)].append(value-float(reference[i][channel]))
    output = []
    for (channel, posture, state), errors in result.items():
        bias = statistics.mean(errors)
        width = 1.96*statistics.stdev(errors) if len(errors)>1 else None
        output.append(dict(channel=channel, posture=posture, gating=state, n=len(errors),
                           mae=statistics.mean(map(abs, errors)), bias=bias,
                           limits=[bias-width,bias+width] if width is not None else None))
    return output


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('clip'); p.add_argument('csv')
    p.add_argument('--offset-ms', type=float, default=0, help='Reference clock minus station-aligned host clock')
    p.add_argument('--tolerance-ms', type=float, default=500)
    args = p.parse_args()
    with open(args.clip) as c, open(args.csv, newline='') as f:
        print(json.dumps(compare(json.load(c), list(csv.DictReader(f)), args.offset_ms, args.tolerance_ms), indent=2))
