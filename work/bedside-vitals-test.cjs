const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
let now = 0, Widget;
const source = fs.readFileSync(__dirname + '/../outputs/RoomScope-Pi/pi/sensors.js', 'utf8');
vm.runInNewContext(source, {HTMLElement: class {}, customElements: {define: (_, cls) => Widget = cls}, performance: {now: () => now}});
const widget = Object.create(Widget.prototype);
widget.ui = Object.fromEntries(['hr','br','heartAge','breathAge','vs'].map(k => [k, {}]));
widget.draw = () => {};
const ui = widget.ui;
const baseline = {online: true, mode: 2, presence: 1, motion: 1, heart: 76, breath: 17};
function sample(time, patch = {}, boot = 1) {
  now = time;
  widget.show({vitals: {...baseline, sample: time, ...patch}, heartSource: 'C', heartBoot: boot, heartReceivedAt: time});
}
sample(0);
assert.equal(ui.hr.textContent, 76);
assert.equal(ui.br.textContent, 17);
sample(200, {heart: -1});
assert.equal(ui.hr.textContent, '—');
assert.match(ui.heartAge.textContent, /last 76 bpm/);
assert.equal(ui.br.textContent, 17);
sample(1400, {motion: 2});
assert.match(ui.heartAge.textContent, /Movement detected · last 76 bpm \(1 s ago\)/);
assert.equal(ui.br.textContent, '—');
sample(2000, {heartAgeMs: 2300, breathAgeMs: 900});
assert.equal(ui.hr.textContent, '—');
assert.equal(ui.br.textContent, 17);
sample(3000, {sample: 1, heart: 82});
sample(5200, {sample: 1, heart: 82});
assert.equal(ui.hr.textContent, '—');
sample(6000, {presence: 0});
assert.equal(ui.heartAge.textContent, 'No bedside presence');
sample(6100, {motion: 2});
assert.doesNotMatch(ui.heartAge.textContent, /last/);
sample(7000);
sample(7200, {heart: -1}, 2);
assert.doesNotMatch(ui.heartAge.textContent, /last/);
sample(8000);
sample(39000, {motion: 2});
assert.doesNotMatch(ui.heartAge.textContent, /last/);
sample(40000, {mode: 1});
assert.match(ui.heartAge.textContent, /Bedside mode inactive/);
for (let i = 0; i < 61; i++) {
  sample(41000 + 1000*i, {motion: i%2 ? 2 : 1});
}
assert.equal(widget.coverageSummary, 'Last 60 observed seconds · station online 60 · still target 30 · heart 30 · breathing 30');
console.log('PASS bedside availability, separate channels, timeouts, duplicate samples, motion, presence, reboot, expiry and coverage.');

const orientationStore=new Map();
const storage={getItem:k=>orientationStore.get(k)??null,setItem:(k,v)=>orientationStore.set(k,v)};
let Sensor;
vm.runInNewContext(source,{HTMLElement:class{},customElements:{define:(_,c)=>Sensor=c},localStorage:storage});
const display=()=>{const s=new Sensor();s.draw=()=>{};return s};
const first=display();first.useRoomOrientation('test-room');
assert.equal(first.turn,3);first.rotate(2);assert.equal(first.turn,1);
const reload=display();reload.useRoomOrientation('test-room');assert.equal(reload.turn,1);
reload.useRoomOrientation('other-room');assert.equal(reload.turn,3);
reload.useRoomOrientation('test-room');assert.equal(reload.turn,1);
const Safety=require('../outputs/RoomScope-WiFi/safety.js');
const q=Array(64).fill(0);[10,11,18,19].forEach(i=>q[i]=20);
for(let n=0;n<4;n++){
  reload.rotate(1);
  const points=[10,11,18,19].map(i=>reload.at(i));
  const shape=Safety.observe({q,a:[0],b:[0]},null,null,Array(64).fill(0),reload.turn).shapes[0];
  assert.equal(shape.x,points.reduce((a,p)=>a+p[0],0)/4);
  assert.equal(shape.y,points.reduce((a,p)=>a+p[1],0)/4);
}
console.log('PASS thermal orientation persists per layout; preview coordinates match detector across all four rotations.');
