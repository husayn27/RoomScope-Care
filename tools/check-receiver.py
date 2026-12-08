"""Exercise the real UDP listener and HTTP handler with synthetic station frames."""
from pathlib import Path
import importlib.util
import json
import socket
import socketserver
import threading
import time
from http.server import ThreadingHTTPServer
from urllib.request import urlopen

root = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("roomscope",root / "outputs/RoomScope-Pi/pi/server.py")
svc = importlib.util.module_from_spec(spec)
spec.loader.exec_module(svc)
def frame(role, **payload):
    return dict(station="roomscope1", id=role, boot=1, **payload)
a = frame("A", rolesVersion=2, seq=1, radar=[2,0,120], link={"role":"rx"}, thermal={"address":105,"qC":[84]*64})
b = frame("B", rolesVersion=2, seq=1, radar=[2,0,180], link={"role":"tx"})
c = frame("C", vitals=dict(online=True, sample=400, mode=2, presence=1, motion=1,
                            heart=80, breath=16, heartAgeMs=10, breathAgeMs=5))
with socketserver.UDPServer(("127.0.0.1",0),svc.Receiver) as udp, ThreadingHTTPServer(("127.0.0.1",0),svc.Dashboard) as http:
    for server in (udp,http):
        threading.Thread(target=server.serve_forever,daemon=True).start()
    url = "http://127.0.0.1:%d" % http.server_port
    def get(path):
        with urlopen(url+path,timeout=2) as response:
            return response.read()
    assert b"Pi diagnostics" in get("/")
    assert all(v is None for v in json.loads(get("/api/frames")).values())
    with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as client:
        for packet in (b"bad",json.dumps(a).encode(),json.dumps(b).encode(),json.dumps(c).encode()):
            client.sendto(packet,udp.server_address)
        deadline=time.monotonic()+2
        while True:
            s=json.loads(get("/api/frames"))
            if all(s.values()):break
            assert time.monotonic()<deadline
            time.sleep(.02)
        assert [s[k]["frame"] for k in "ABC"]==[a,b,c]
        assert json.loads(get("/api/state"))["ranges"]==[1.8,1.2]
        assert json.loads(get("/api/state"))["thermal"] == a["thermal"]
        # Older firmware labels the same camera RX as B and radar TX as A.
        for current, old_id in [(a,"B"), (b,"A")]:
            old_frame = dict(current, id=old_id, seq=2)
            del old_frame["rolesVersion"]
            client.sendto(json.dumps(old_frame).encode(),udp.server_address)
        deadline = time.monotonic()+1
        while True:
            latest = json.loads(get("/api/frames"))
            if all(latest[k]["frame"]["seq"] == 2 for k in "AB"): break
            assert time.monotonic() < deadline
            time.sleep(.01)
        assert latest["A"]["frame"] == dict(a, seq=2)
        assert latest["B"]["frame"] == dict(b, seq=2)
        older = dict(c,vitals=dict(c["vitals"],sample=200))
        client.sendto(json.dumps(older).encode(),udp.server_address)
        client.sendto(b'{"station":"roomscope1","id":"C","extra":1e500}',udp.server_address)
        time.sleep(.05)
        assert json.loads(get("/api/frames"))["C"]["frame"]==c
    time.sleep(1.25)
    assert all(v is None for v in json.loads(get("/api/frames")).values())
    udp.shutdown()
    http.shutdown()
print("PASS UDP to HTTP for A/B/C, room geometry ordering, malformed and out-of-order packets, stale timeout.")
