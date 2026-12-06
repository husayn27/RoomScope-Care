"""Run one local inference dashboard and serve its current overview on the sensor LAN."""
import argparse
from http.server import ThreadingHTTPServer
import json
from pathlib import Path
import socketserver
from uuid import uuid4
from threading import Thread, Lock, Event
from time import monotonic
from urllib.parse import urlsplit

from server import Dashboard, Receiver, ROOT, lock, tracker

PROJECT = ROOT.parents[2]
UI = PROJECT / "outputs" / "RoomScope-WiFi"
snapshot_lock = Lock()
snapshot = (0, b"")
engine = {}
setup = {}
pending = None
last_setup_view = 0



class Viewer(Dashboard):
    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/":
            self.reply(200, (ROOT / "phone.html").read_bytes(), "text/html; charset=utf-8")
        elif path == "/setup":
            self.reply(200, (ROOT/"setup.html").read_bytes(), "text/html; charset=utf-8")
        elif path == "/room-plan.js":
            self.reply(200, (UI/"room-plan.js").read_bytes(), "text/javascript; charset=utf-8")
        elif path == "/api/setup":
            global last_setup_view
            with snapshot_lock:
                last_setup_view = monotonic()
                ready = bool(setup) and last_setup_view - snapshot[0] < 2.5
                data = json.dumps(setup).encode() if ready else b"{}"
            self.reply(200 if ready else 503, data)
        elif path == "/api/overview":
            with snapshot_lock:
                when, data = snapshot
            if data and monotonic() - when < 2.5:
                self.reply(200, data)
            else:
                self.reply(503, b"{}")
        else:
            self.send_error(404)

    def do_POST(self):
        global pending
        if self.path != "/api/setup":
            self.send_error(405)
            return
        host = self.headers.get("Host", "")
        local_ip, port = self.connection.getsockname()[:2]
        if host != f"{local_ip}:{port}" or self.headers.get("Origin") != "http://"+host:
            self.send_error(403)
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if self.headers.get("Content-Type") != "application/json" or not 0 < size <= 2048:
                raise ValueError
            action = json.loads(self.rfile.read(size))
            if not isinstance(action, dict) or action.get("action") not in ("save","start","pause","retry","cancel"):
                raise ValueError
            if not isinstance(action.get("version"), str):
                raise ValueError
        except (ValueError, UnicodeError, RecursionError):
            self.send_error(400)
            return
        with snapshot_lock:
            if not setup or monotonic()-snapshot[0] >= 2.5:
                self.reply(503, b'{"error":"Waiting for the Pi monitor."}')
                return
            if pending or action["version"] != setup.get("version"):
                self.reply(409, b'{"error":"Room setup changed. Review the current step and try again."}')
                return
            job = {"command":{**action,"id":uuid4().hex}, "done":Event(), "error":""}
            pending = job
        received = job["done"].wait(6)
        with snapshot_lock:
            if pending is job:
                pending = None
        if not received:
            self.reply(503, b'{"error":"Pi confirmation timed out. Check the current layout or guide before retrying."}')
        else:
            self.reply(409 if job["error"] else 200, json.dumps({"error":job["error"]}).encode())


class Operator(Dashboard):
    def local_host(self):
        return self.headers.get("Host") == "127.0.0.1:" + str(self.server.server_port)

    def do_GET(self):
        if not self.local_host():
            self.send_error(403)
            return
        path = urlsplit(self.path).path
        if path == "/api/engine":
            with snapshot_lock:
                data = dict(engine)
            self.reply(200, json.dumps(data).encode())
            return
        if path == "/api/frames":
            with lock:
                frames = tracker.raw_frames(monotonic())
                for role, frame in frames.items():
                    if frame:
                        frame["stamp"] = round(tracker.frames[role][0] * 1_000_000)
            self.reply(200, json.dumps(frames, allow_nan=False).encode())
            return
        routes = {"/start": PROJECT/"tools/profile.html", "/station": UI/"WiFiTrial.html",
                  "/seed": self.server.seed, "/wireless.js": ROOT/"wireless.js",
                  "/RoomScope-Pi/pi/sensors.js": ROOT/"sensors.js",
                  "/outputs/RoomScope-WiFi/room-plan.js": UI/"room-plan.js"}
        name = path.lstrip("/")
        file = routes.get(path)
        if not file and path == "/"+name and "/" not in name and Path(name).suffix in (".js",".css"):
            file = UI/name
        if not file or not file.is_file():
            self.send_error(404)
            return
        mime = {".js":"text/javascript", ".css":"text/css", ".html":"text/html"}
        self.reply(200, file.read_bytes(), mime.get(file.suffix,"application/json")+"; charset=utf-8")

    def do_POST(self):
        global snapshot, engine, setup, pending
        if not self.local_host() or self.path != "/snapshot" or self.headers.get("Origin") != "http://"+self.headers.get("Host",""):
            self.send_error(403)
            return
        try:
            size = int(self.headers.get("Content-Length","0"))
            if self.headers.get("Content-Type") != "application/json" or not 0 < size <= 512_000:
                raise ValueError
            raw = self.rfile.read(size)
            view = json.loads(raw)
            required = "live activity activityNote fix detail hr hrAge br brAge thermal alert online map".split()
            if not isinstance(view,dict) or not all(isinstance(view.get(k),str) for k in required):
                raise ValueError
            if type(view.get("paused")) is not bool or not view["map"].startswith("data:image/png;base64,"):
                raise ValueError
            if view.get("heat") is not None and not str(view["heat"]).startswith("data:image/png;base64,"):
                raise ValueError
        except (ValueError, UnicodeError, RecursionError):
            self.send_error(400)
            return
        with snapshot_lock:
            engine = view.pop("engine", {})
            setup = view.pop("setup", {})
            ack = view.pop("setupAck", None)
            if pending and ack and ack.get("id") == pending["command"]["id"]:
                pending["error"] = ack.get("error", "")
                pending["done"].set()
                pending = None
            answer = {"command":pending["command"] if pending else None,
                      "setupOpen":monotonic()-last_setup_view < 8}
            snapshot = monotonic(), json.dumps(view,allow_nan=False).encode()
        self.reply(200,json.dumps(answer).encode())


def main():
    p=argparse.ArgumentParser()
    p.add_argument("--bind",default="10.42.0.1")
    p.add_argument("--http",type=int,default=8780)
    p.add_argument("--local",type=int,default=8781)
    p.add_argument("--udp",type=int,default=42110)
    p.add_argument("--seed",type=Path,required=True)
    args=p.parse_args()
    if not args.seed.is_file():
        p.error("Missing private room profile")
    with socketserver.UDPServer((args.bind,args.udp),Receiver) as udp, ThreadingHTTPServer(
            ("127.0.0.1",args.local),Operator) as operator, ThreadingHTTPServer((args.bind,args.http),Viewer) as phone:
        operator.seed=args.seed
        for server in (udp,operator):
            Thread(target=server.serve_forever,daemon=True).start()
        phone.serve_forever()


if __name__ == "__main__":
    main()
