const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const wireless = fs.readFileSync(require.resolve('../outputs/RoomScope-Pi/pi/wireless.js'), 'utf8');
const fields = 'live activity activityNote fix detail hr hrAge br brAge thermal'.split(' ');
const ui = Object.fromEntries(fields.map(k => [k, {textContent: k}]));
ui.watchBanner = {hidden: false};
ui.watchMessage = {textContent: 'Possible fall'};
ui.pauseBanner = {hidden: true};
const elements = {
  care: {ui, latest: {sensors: {frame: null}}},
  lab: {buffer: [], ui: {why: {textContent: 'Waiting'}}},
  map: {toDataURL: () => 'data:image/png;base64,AA=='},
  A: {}, B: {}, C: {}
};
const reports = {A:{stamp:1, ageMs:100, frame:{id:'A'}}};
const seen = [], snapshots = [], timers = {};
const context = {
  stations: ['A','B','C'].map(id=>({id,t:-Infinity})), demo:false,
  el: id=>elements[id], performance: {now:()=>2000}, AbortSignal,
  pilot: {trackingCheck:{monitor:{watch:{event:{flagged:true}}}},alertEngine: {open:{offline:{severity:'warning',key:'B offline'}}}},
  setTimeout: (fn,ms)=>{timers[ms]=fn;},
  receive: (st,f,t)=>{st.t=t;seen.push([f.id,t]);},
  fetch: async (url,req)=>{
    if(url==='/api/frames')return {ok:true,json:async()=>reports};
    assert.equal(url,'/snapshot');
    snapshots.push(JSON.parse(req.body));return {ok:true};
  }
};
(async()=>{
  await vm.runInNewContext(wireless,context);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(seen,[['A',1900]]);
  assert.equal(snapshots[0].alert,'WARNING · B offline');
  const first=snapshots[0].watch;
  assert.equal(first.message,'Possible fall');
  await timers[850]();
  assert.equal(snapshots.at(-1).watch.id,first.id);
  context.pilot.trackingCheck.monitor.watch.event={flagged:false};
  await timers[850]();
  const second=snapshots.at(-1).watch.id;
  assert.notEqual(second,first.id);
  context.pilot.trackingCheck.monitor.watch.event.flagged=true;
  await timers[850]();
  assert.notEqual(snapshots.at(-1).watch.id,second);
  ui.watchBanner.hidden=true;
  await timers[850]();await timers[75]();
  assert.equal(snapshots.at(-1).alert,'WARNING · B offline');
  assert.equal(snapshots.at(-1).online,'A');
  assert.equal(seen.length,1);
  console.log('PASS wireless overview forwards and clears descent warning, retains independent alerts and preserves frame age.');
})().catch(e=>{console.error(e);process.exitCode=1;});
