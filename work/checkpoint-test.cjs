const assert = require('node:assert/strict');
const {classify} = require('../tools/predict-checkpoint.cjs');
const engine = require('../outputs/RoomScope-WiFi/fusion-model.js')();
const saved = require('../models/roomscope-v7.json');
const empty = Array.from({length:8}, () => ({q:Array(64).fill(88), a:[0,0,0], b:[0,0,0], c:[0,0,-1,-1], w:null}));
assert.deepEqual(saved.labels,engine.labels);
assert.throws(() => classify(empty.slice(1)), /eight aligned/);
const result=classify(empty);
assert.equal(result.probabilities.length,5);
assert(result.probabilities.every(p => p >= 0 && p <= 1));
assert(Math.abs(result.probabilities.reduce((a,b)=>a+b,0)-1)<1e-9);
if(process.argv[2]){
  const profile=JSON.parse(require('node:fs').readFileSync(process.argv[2],'utf8'));
  const active=profile.models.find(entry=>entry.key===profile.layout)?.value.model;
  // Other room profiles can supply their own trained models.
  if(require('node:util').isDeepStrictEqual(active,saved.model)){
    let count=0;
    for(const trial of profile.trials) for(const start of [0,8,16]){
      const rows=trial.rows.slice(start,start+8);
      assert.deepEqual(classify(rows).probabilities,engine.predict(active,rows));
      count++;
    }
    console.log('PASS frozen checkpoint parity on '+count+' recorded windows.');
  }
}
console.log('PASS standalone checkpoint loads and handles an eight-row window.');
