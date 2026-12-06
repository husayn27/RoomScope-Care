const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const stored = new Map();
let Widget;
vm.runInNewContext(fs.readFileSync(__dirname + '/../outputs/RoomScope-Pi/pi/sensors.js', 'utf8'), {
  HTMLElement: class {},
  customElements: { define: (_, cls) => Widget = cls },
  localStorage: { getItem: key => stored.get(key), setItem: (key, value) => stored.set(key, value) }
});
function display(room, defaultMirror) {
  const view = new Widget();
  view.draw = () => {};
  view.defaultMirror = defaultMirror;
  view.useRoomOrientation(room);
  return view;
}
stored.set('roomscope.thermal.turn.v1:local', '1');
const view = display('local', true);
assert.equal(view.turn, 1);
for (let turn = 0; turn < 4; turn++, view.rotate(1)) {
  const reflected = Array.from({length: 64}, (_, i) => view.at(i));
  view.toggleMirror();
  for (let i = 0; i < 64; i++) {
    const [x, y] = view.at(i);
    assert.deepEqual(Array.from(reflected[i]), [7 - x, y]);
  }
  assert.equal(display('local', true).mirrorView, false);
  view.toggleMirror();
}
assert.equal(display('local', true).turn, 1);
assert.equal(display('other', false).mirrorView, false);
console.log('Horizontal mirror preserves row for all 64 cells at all four rotations and saves independently of room rotation.');
