from pathlib import Path
import sys
import json
import threading
from http.server import ThreadingHTTPServer
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from time import monotonic, sleep

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"outputs/RoomScope-Pi/pi"))
import care_runtime as runtime

with ThreadingHTTPServer(("127.0.0.1",0), runtime.Viewer) as public, ThreadingHTTPServer(("127.0.0.1",0), runtime.Operator) as local:
    for server in (local,public):
        threading.Thread(target=server.serve_forever,daemon=True).start()
    phone=f"http://127.0.0.1:{public.server_port}"
    op=f"http://127.0.0.1:{local.server_port}"
    def code(req):
        try:
            with urlopen(req) as resp: return resp.status
        except HTTPError as exc: return exc.code
    assert code(phone+"/")==200
    assert code(phone+"/api/overview")==503
    assert code(phone+"/seed")==404 and code(phone+"/api/frames")==404
    local.seed=Path(__file__)
    for path in ["/station","/start","/wireless.js","/staff-guide.js","/tracking-check.js","/local-doorway.js","/descent-watch.js","/care.css","/RoomScope-Pi/pi/sensors.js","/outputs/RoomScope-WiFi/room-plan.js"]:
        assert code(op+path)==200,path
    assert code(Request(op+"/seed",headers={"Host":"other.test"}))==403
    view=dict.fromkeys("live activity activityNote fix detail hr hrAge br brAge thermal alert online".split(),"")
    view.update(paused=False,map="data:image/png;base64,AA==",heat=None)
    body=json.dumps(view).encode()
    assert code(Request(op+"/snapshot",data=body))==403
    assert code(Request(op+"/snapshot",data=body,headers={"Content-Type":"application/json","Origin":op}))==200
    assert json.load(urlopen(phone+"/api/overview"))==view
    assert b'href="/setup"' in urlopen(phone+"/").read()
    assert b'Guided calibration' in urlopen(phone+"/setup").read()
    assert code(phone+"/room-plan.js")==200
    def post(url,origin,data):
        return Request(url,data=json.dumps(data).encode(),headers={"Origin":origin,"Content-Type":"application/json"})
    setup_view={"version":"example","phase":"idle"}
    def publish(ack=None):
        return json.load(urlopen(post(op+"/snapshot",op,{**view,"setup":setup_view,"setupAck":ack})))
    publish()
    assert json.load(urlopen(phone+"/api/setup"))==setup_view
    cmd={"version":"example","action":"start"}
    assert code(post(phone+"/api/setup","http://other.test",cmd))==403
    assert code(post(phone+"/api/setup",phone,{**cmd,"version":"old"}))==409
    assert code(post(phone+"/api/setup",phone,{**cmd,"action":"arbitrary"}))==400
    done=[]
    worker=threading.Thread(target=lambda:done.append(code(post(phone+"/api/setup",phone,cmd))))
    worker.start()
    for _ in range(50):
        command=publish()["command"]
        if command:break
        sleep(.02)
    assert command and command["action"]=="start"
    assert code(post(phone+"/api/setup",phone,cmd))==409
    setup_view["version"]="updated"
    assert publish({"id":command["id"],"error":""})["command"] is None
    worker.join(2)
    assert done==[200] and json.load(urlopen(phone+"/api/setup"))["version"]=="updated"
    runtime.snapshot=(monotonic()-3,body)
    assert code(phone+"/api/setup")==503
    assert code(phone+"/api/overview")==503
    local.shutdown()
    public.shutdown()
print("PASS Pi operator assets, publisher isolation, phone overview, stale expiry and private routes")
