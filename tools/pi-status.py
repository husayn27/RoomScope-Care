"""Report Pi commissioning status without printing raw thermal or vital values."""
import json
from urllib.request import urlopen
from urllib.error import URLError
import sys

try:
    with urlopen("http://127.0.0.1:8781/api/frames",timeout=3) as response:
        frames=json.load(response)
    with urlopen("http://127.0.0.1:8781/api/engine",timeout=3) as response:
        engine=json.load(response)
except (URLError,TimeoutError) as e:
    sys.exit(f"Local receiver unavailable: {e}")
ready=True
for role,name in zip("ABC",("thermal and radar","room radar","bedside radar")):
    item=frames[role]
    f=item["frame"] if item else {}
    ok=isinstance(f.get("radar"),list) if role in "AB" else bool((f.get("vitals") or {}).get("online"))
    if role=="A":
        q=(f.get("thermal") or {}).get("qC")
        ok=ok and isinstance(q,list) and len(q)==64
    ready=ready and ok
    state="responding" if ok else "station online, sensor waiting" if item else "offline"
    print(role,name,state)
print("Inference:", engine.get("reason","waiting for inference monitor"))
sys.exit(0 if ready and engine.get("layoutMatched") and engine.get("quality") and engine.get("windows")==8 else 1)
