const assert=require('node:assert/strict'),sim=require('../tools/room-transfer.cjs');
const geometry=require('../outputs/RoomScope-WiFi/room-plan.js'),coverage=require('../outputs/RoomScope-WiFi/coverage.js');
const p=geometry.legacy([4,3,1.5,2]),q=Array.from({length:64},(_,i)=>i+80);
const row={q,a:[1,400,0],b:[2,550,300],c:[0,0,-1,-1],w:null};
assert.deepEqual(sim.transform([row],{}),[row]);
assert(sim.transform([row],{scale:1.25,limit:5}));
assert.equal(sim.transform([row],{scale:1.251,limit:5}),null);
assert.equal(row.a[1],400);
assert.equal(sim.transform([row],{shift:1})[0].q[8],111);
assert.deepEqual(sim.fromKey(geometry.key(p)),p);
assert(coverage.room(p).rangeFits);
assert(!coverage.room(sim.resize(p,6,4)).rangeFits);
const outside=coverage.point(p,[.01,.05]);
assert(!outside.thermal);
for(const [v,expect] of [[.399,false],[.4,true],[1.5,true],[1.501,false]])
  assert.equal(coverage.vitalRange(v).startsWith('Inside'),expect);
console.log('PASS room resizing, unchanged replay, range cutoffs, inactive gates, thermal shift and chest distances');
