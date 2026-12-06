"""Read-only check of real bedside acquisitions and the caregiver display."""
from collections import Counter
import json
from time import monotonic, sleep
from urllib.error import URLError
from urllib.request import urlopen


def get(url):
    try:
        with urlopen(url, timeout=1) as reply:
            return json.load(reply)
    except (URLError, TimeoutError, ValueError):
        return {}


def check():
    frames_url = 'http://127.0.0.1:8781/api/frames'
    overview_url = 'http://10.42.0.1:8780/api/overview'
    counts, reasons, seen = Counter(), Counter(), set()
    end = monotonic() + 30
    while monotonic() < end:
        c = (get(frames_url).get('C') or {}).get('frame', {})
        v = c.get('vitals', {})
        if v and (key := (c.get('boot'), v.get('sample'))) not in seen:
            seen.add(key)
            if v.get('online') and v.get('mode') == 2:
                counts['online'] += 1
                if v.get('presence') == 1:
                    counts['present'] += 1
                    if v.get('motion') == 1:
                        counts['still'] += 1
                        counts['heart'] += int(v.get('heart', -1) > 0 and 0 <= v.get('heartAgeMs', -1) <= 2000)
                        counts['raw'] += int(30 <= v.get('heartRaw', -1) <= 200 and 0 <= v.get('heartRawAge', -1) <= 2000)
        view = get(overview_url)
        if view:
            counts['views'] += 1
            if str(view.get('hr', '')).isdigit():
                counts['displayed'] += 1
            else:
                reasons[view.get('hrAge') or 'Blank during occupancy pause'] += 1
        sleep(.35)
    print(f"Distinct C polls: {len(seen)}. Online in sleep mode: {counts['online']}. "
          f"Person detected: {counts['present']}. Still target: {counts['still']}.")
    print(f"Still polls with a qualified heart rate: {counts['heart']}. "
          f"Dashboard checks showing a number (includes labeled last readings): {counts['displayed']}/{counts['views']}.")
    if not seen:
        print('The Pi received no fresh station C reports during this check.')
    elif not counts['online']:
        print('C reported, but the bedside sensor did not report online in sleep mode.')
    elif not counts['present']:
        print('C reported no person throughout. Check its line of sight and chest distance.')
    elif not counts['still']:
        print('C detected presence but never reported a still target.')
    elif not counts['heart'] and not counts['raw']:
        print('The still-target reports contained no usable heart-rate estimate visible to this Pi.')
    elif not counts['displayed']:
        print('C transmitted a rate. Check the dashboard status below for the display gate.')
    if reasons:
        print('Most common blank-display reason:', reasons.most_common(1)[0][0])


if __name__ == '__main__':
    check()
