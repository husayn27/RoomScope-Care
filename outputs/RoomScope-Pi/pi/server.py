"""RoomScope wireless station receiver and headless positioning service."""
import argparse
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import math
from pathlib import Path
import socketserver
from statistics import median
from threading import Lock, Thread
from time import monotonic
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
ROOM_FILE = Path("room-settings.json")
DEFAULT_ROOM = [3.04, 2.438, 1.219, 1.8]
lock = Lock()


def valid_room(values):
    if not isinstance(values, list) or len(values) != 4:
        return False
    if not all(type(v) in (int, float) and math.isfinite(v) for v in values):
        return False
    w, h, a, b = values
    return 0 < w <= 30 and 0 < h <= 30 and 0 <= a <= h and 0 <= b <= w and a + b > 0


def crossings(room, ranges):
    w, h, a, b = room
    r, s = ranges
    length = math.hypot(a, b)
    if length > r + s or length < abs(r - s):
        return []
    along = (r*r - s*s + length*length) / (2*length)
    perp = math.sqrt(max(0, r*r - along*along))
    points = []
    for k in ([0] if perp < 1e-7 else [perp, -perp]):
        x, y = (along*b + k*a)/length, a + (-along*a + k*b)/length
        if 0 <= x <= w and 0 <= y <= h:
            points.append([x, y])
    return points


class Station:
    def __init__(self):
        self.boot = self.seq = None
        self.t = -math.inf
        self.samples = deque(maxlen=3)
        self.errors = deque(maxlen=60)
        self.motion = deque(maxlen=3)
        self.distance = None
        self.status = "Waiting for station"

    @property
    def band(self):
        return min(.40, .12 + 2*median(self.errors)) if len(self.errors) >= 12 else .20

    def update(self, frame, now):
        boot, seq = frame["boot"], frame["seq"]
        if boot == self.boot and self.seq is not None:
            delta = (seq - self.seq) & 0xffffffff
            if delta == 0 or delta >= 2**31:
                return False
        if self.boot != boot or now-self.t > 1.2 or self.distance is None:
            self.samples.clear()
            self.motion.clear()
        if self.boot != boot:
            self.errors.clear()
        self.boot, self.seq, self.t = boot, seq, now
        self.distance = None
        r = frame["radar"]
        if r is None:
            self.status = "Online · radar UART silent"
            return True
        distances = [v for i, v in enumerate(r[1:]) if r[0] & (1 << i) and 0 < v <= 600]
        if not distances:
            self.status = "Clear" if r[0] == 0 else "Range unavailable"
        elif max(distances) - min(distances) > 65:
            self.status = "Ambiguous returns"
        else:
            d = sum(distances)/len(distances)/100
            self.motion.append((now, d))
            if len(self.motion) == 3:
                (t0, d0), (t1, d1), (t2, d2) = self.motion
                if .15 <= t2-t0 <= 1 and t0 < t1 < t2:
                    self.errors.append(abs(d1 - d0 - (d2-d0)*(t1-t0)/(t2-t0)))
            self.samples.append(d)
            self.distance = median(self.samples) if len(self.samples)==3 else d
            self.status = f"{d:.2f} m"
        return True


class Tracker:
    def __init__(self):
        self.room = DEFAULT_ROOM[:]
        try:
            saved = json.loads(ROOM_FILE.read_text())
            if valid_room(saved):
                self.room = saved
        except (OSError, ValueError):
            pass
        self.vitals = self.thermal = None
        self.frames = {}
        self.boards = {name: Station() for name in "AB"}
        self.link = None
        self.quiet = None
        self.baseline = []
        self.start = None
        self.note = "Hold still and learn a quiet reference to enable Wi-Fi assistance."
        self.point = None
        self.point_time = -math.inf

    def ingest(self, frame, now):
        if not isinstance(frame, dict) or frame.get("station") != "roomscope1":
            return
        key, radar, link = frame.get("id"), frame.get("radar"), frame.get("link")
        if key == "C":
            v = frame.get("vitals")
            if not isinstance(v, dict) or type(v.get("online")) is not bool:
                return
            if any(type(v.get(k)) is not int for k in ("sample","mode","presence","motion","heart","breath","heartAgeMs","breathAgeMs")):
                return
            if type(frame.get("boot")) is not int or not 0 <= frame["boot"] <= 0xffffffff or not 0 <= v["sample"] <= 0xffffffff:
                return
            old = self.frames.get("C")
            if old and old[1]["boot"] == frame["boot"]:
                last = old[1]["vitals"]
                if ((v["sample"] - last["sample"]) & 0xffffffff) >= 2**31:
                    return
                # One sensor acquisition can appear in several 5 Hz reports.
                # Drop older duplicates without extending the apparent rate freshness.
                if v["sample"] == last["sample"] and any(
                    last[k] >= 0 and 0 <= v[k] < last[k] for k in ("heartAgeMs","breathAgeMs")
                ):
                    return
            self.frames["C"] = now, frame
            return
        if key not in ("A", "B") or not isinstance(link, dict):
            return
        version = frame.get("rolesVersion", 1)
        if version not in (1, 2):
            return
        # Normalize older ESP32 packets once, before indexing frames or radar history.
        if version == 1:
            key = "B" if key == "A" else "A"
            frame = dict(frame, id=key, rolesVersion=2)
        if link.get("role") != ("rx" if key == "A" else "tx"):
            return
        if any(type(frame.get(k)) is not int or not 0 <= frame[k] <= 0xffffffff for k in ("seq","boot")):
            return
        if "radar" not in frame or (radar is not None and
            (not isinstance(radar,list) or len(radar)!=3 or any(type(n) is not int for n in radar)
             or not 0<=radar[0]<=3 or any(not 0<=n<=65535 for n in radar[1:]))):
            return
        if not self.boards[key].update(frame, now):
            return
        self.frames[key] = now, frame
        if key=="B":
            v=frame.get("vitals")
            self.vitals=v if isinstance(v,dict) and type(v.get("online")) is bool and all(
                type(v.get(k)) is int for k in ("mode","presence","motion","heart","breath","frames")) else None
        if key=="A":
            t=frame.get("thermal")
            self.thermal=None
            if isinstance(t,dict) and type(t.get("address")) is int and t["address"] in (0,104,105):
                pixels=t.get("qC")
                valid=isinstance(pixels,list) and len(pixels)==64 and all(type(v) is int and -2048<=v<=2047 for v in pixels)
                self.thermal={"address":t["address"], "qC":pixels if valid else None}
            change, pairs = link.get("change"), link.get("pairs")
            good = (link.get("error")==0 and type(pairs) is int and pairs>=3
                    and type(change) in (int,float) and math.isfinite(change) and change>=0)
            self.link = (now,change,pairs) if good else None
            if good and self.start is not None and now-self.start <= 15:
                self.baseline.append(change)
        self.tick(now)

    def raw_frames(self, now):
        result = {}
        for key in "ABC":
            saved = self.frames.get(key)
            if saved and now-saved[0] <= 1.2:
                result[key] = {"ageMs": round(1000*(now-saved[0])), "frame": saved[1]}
            else:
                result[key] = None
        return result

    def tick(self, now):
        if self.start is not None and now-self.start>=6:
            if len(self.baseline)>=18:
                floor=median(self.baseline)
                self.quiet=floor+max(.12,4*median(abs(v-floor) for v in self.baseline))
                self.note=f"Quiet reference ready · {len(self.baseline)} reports."
                self.start=None
            elif now-self.start>=15:
                self.note=f"Only {len(self.baseline)} usable reports. Check the receiver and retry."
                self.start=None
        link_state="Unavailable"
        if self.link and now-self.link[0]<=.7:
            link_state="Needs quiet reference" if self.quiet is None else ("Motion" if self.link[1]>self.quiet else "Quiet")
        stations=[self.boards["B"], self.boards["A"]]  # right wall, then top wall
        ranges=[s.distance if now-s.t<=1.2 else None for s in stations]
        w,h,a,b=self.room
        limits=[math.hypot(w,max(a,h-a)), math.hypot(h,max(b,w-b))]
        statuses=[s.status if now-s.t<=1.2 else "Waiting for station" for s in stations]
        for i,d in enumerate(ranges):
            if d is not None and d>limits[i]+.4:
                ranges[i]=None
                statuses[i]+=" · beyond room"
        points=[]
        paired=all(r is not None for r in ranges) and abs(stations[0].t-stations[1].t)<.35
        if paired:
            points=crossings(self.room,ranges)
        if len(points)==1:
            p=points[0]
            t=max(s.t for s in stations)
            dt=t-self.point_time
            if t!=self.point_time:
                if self.point and link_state=="Quiet" and 0<dt<=.7 and math.dist(p,self.point)<=.65:
                    alpha=1-math.exp(-dt/.42)
                    candidate=[old+alpha*(v-old) for old,v in zip(self.point,p)]
                    if all(abs(math.dist(candidate,anchor)-d)<=s.band for anchor,d,s in
                           zip(([0,a],[b,0]),ranges,stations)):
                        p=candidate
                self.point,self.point_time=p,t
        else:
            self.point,self.point_time=None,-math.inf
        corner=now-self.boards["A"].t<=1.2
        return dict(stationCOnline=self.raw_frames(now)["C"] is not None,
                    thermal=self.thermal if corner else None, corner=corner,
                    boot=self.boards["A"].boot,seq=self.boards["A"].seq,
                    heartBoot=self.boards["B"].boot,heartReport=self.boards["B"].seq,
                    vitals=self.vitals if now-self.boards["B"].t<=1.2 else None,room=self.room, ranges=ranges, bands=[s.band for s in stations], paired=paired,
                    candidates=points, point=self.point, statuses=statuses, wifi=link_state,
                    pairs=self.link[2] if link_state!="Unavailable" else 0,
                    note=self.note if self.start is None else f"Learning quiet reference · {len(self.baseline)} usable reports",
                    learning=self.start is not None)


tracker=Tracker()


def reject_constant(value):
    raise ValueError("Non-finite JSON number")


class Receiver(socketserver.BaseRequestHandler):
    def handle(self):
        packet=self.request[0]
        if len(packet)>1024:
            return
        try:
            frame=json.loads(packet,parse_constant=reject_constant)
        except (ValueError, UnicodeError, RecursionError):
            return
        try:
            json.dumps(frame,allow_nan=False)
        except (ValueError, RecursionError):
            return
        with lock:
            tracker.ingest(frame,monotonic())


class Dashboard(BaseHTTPRequestHandler):
    def reply(self, status, data, content_type="application/json"):
        self.send_response(status)
        self.send_header("Content-Type",content_type)
        self.send_header("Cache-Control","no-store")
        self.send_header("Content-Length",str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path=="/":
            self.reply(200,(ROOT/"index.html").read_bytes(),"text/html; charset=utf-8")
        elif self.path=="/sensors.js":
            self.reply(200,(ROOT/"sensors.js").read_bytes(),"text/javascript; charset=utf-8")
        elif self.path=="/api/frames":
            with lock:
                data=tracker.raw_frames(monotonic())
            self.reply(200,json.dumps(data,allow_nan=False).encode())
        elif self.path=="/api/state":
            with lock:
                data=tracker.tick(monotonic())
            self.reply(200,json.dumps(data,allow_nan=False).encode())
        else:
            self.send_error(404)

    def do_POST(self):
        if self.headers.get("Content-Type")!="application/json" or urlsplit(self.headers.get("Origin","")).netloc!=self.headers.get("Host"):
            self.send_error(403)
            return
        try:
            size=int(self.headers.get("Content-Length",0))
            if not 0<size<=512:
                raise ValueError
            data=json.loads(self.rfile.read(size))
        except (ValueError,UnicodeError,RecursionError):
            self.send_error(400)
            return
        with lock:
            if self.path=="/api/room" and valid_room(data):
                tmp=ROOM_FILE.with_suffix(".tmp")
                tmp.write_text(json.dumps(data))
                tmp.replace(ROOM_FILE)
                tracker.room=data
                tracker.point,tracker.point_time=None,-math.inf
            elif self.path=="/api/quiet" and tracker.link and monotonic()-tracker.link[0]<=.7:
                tracker.start=monotonic()
                tracker.baseline=[]
            else:
                self.send_error(409)
                return
        self.reply(200,b"{}")

    def log_message(self,*args):
        pass


if __name__=="__main__":
    args=argparse.ArgumentParser()
    args.add_argument("--bind",default="127.0.0.1")
    args.add_argument("--http",type=int,default=8780)
    args.add_argument("--udp",type=int,default=42110)
    opts=args.parse_args()
    with socketserver.UDPServer((opts.bind,opts.udp),Receiver) as udp, ThreadingHTTPServer((opts.bind,opts.http),Dashboard) as http:
        Thread(target=udp.serve_forever,daemon=True).start()
        http.serve_forever()
