const assert = require('node:assert/strict');
const fs = require('node:fs');
const dir = '../outputs/RoomScope-WiFi/';
const calibration = require(dir + 'staff-calibration.js');
const fusion = require(dir + 'fusion-model.js')();
const partial = require(dir + 'partial.js');

const plan = require(dir + 'room-plan.js');
assert.match(plan.kits.A.parts,/AMG8833.*LD2410C/);
assert.match(plan.kits.B.parts,/one LD2410C/);
assert.doesNotMatch(plan.kits.B.parts,/AMG8833/);
assert.match(plan.kits.C.parts,/C1001/);
for (const [wall,corner,dir,axis] of [
  ['top','top-right','left','width'],['right','top-right','down','depth'],
  ['bottom','bottom-right','left','width'],['left','top-left','down','depth']
]) {
  assert.deepEqual(plan.mountMeasurement(wall),{corner,direction:dir,axis});
}
function sample(label) {
  const q = Array(64).fill(88);
  if (label) q.fill(108, label * 8, label * 8 + 5);
  const radar = label ? [2, 0, 60 * label] : [0, 0, 0];
  return {q, a:radar, b:radar, c:[Number(label > 0), 0, -1, -1], w:null};
}
const run = new calibration.Run(0);
let now = 0;
for (const label of calibration.order) {
  assert.equal(run.phase, 'prepare');
  now += calibration.prep * 1000;
  run.update(now, null, '');
  for (let i = 0; i < calibration.size; i++) {
    now += 500;
    const row = {row:sample(label), t:now};
    run.update(now, row, '');
    if (i < calibration.size - 1) run.update(now+30, row, '');
  }
}
assert.equal(run.phase, 'complete');
assert.equal(now, 320000);
const train = run.clips.slice(0,5), check = run.clips.slice(5);
const weak = {valid:fusion.valid, decision:fusion.decision, predict:(_,rows) => {
  const k = rows[0].a[2]/60;
  return k === 2 ? [0,.53,.47,0,0] : Array.from({length:5},(_,i)=>Number(i===k));
}};
const result = calibration.validate(train,check,weak,{},null,null);
assert(result.usable && result.useModel && result.useBackground);
assert.deepEqual(result.before,[3,3,0,3,3]);
assert.deepEqual(result.after,[3,3,3,3,3]);
const rerun = calibration.validate(train,check,weak,{},result,result.background);
assert(!rerun.useModel);
assert.deepEqual(rerun.examples, result.examples);
assert(!calibration.validate(train,check,{...weak,predict:()=>[1,0,0,0,0]}, {}, null,null).usable);
const prior = [.1,.1,.1,.2,.5];
assert.equal(calibration.adapt(prior,train[4].rows.slice(0,8),result.examples),prior);
const broken = structuredClone(train);
broken[0].rows[2].t += 1500;
assert.throws(()=>calibration.validate(broken,check,weak,{},null,null), /interrupt/);
const wait = new calibration.Run(0);
wait.update(20000, null, '');
wait.update(20500,{row:sample(1),t:20500},'');
wait.update(22000,{row:sample(1),t:22000},'');
assert.equal(wait.rows.length,1);
wait.update(22200,null,'Visitor present');
assert.equal(wait.phase,'retry');
assert.equal(wait.rows.length,0);
wait.retry(23000);
assert.equal(wait.step,0);
wait.update(43000,null,'');
wait.update(77000,null,'');
assert.equal(wait.phase,'retry');
console.log('PASS timed guide, distinct live samples, gaps, visitor interruption, retry, fitting, held-check veto and thermal reference');

if (process.argv[2]) {
  const profile = JSON.parse(fs.readFileSync(process.argv[2]));
  const active = profile.models.find(m=>m.key===profile.layout).value;
  const rounds = active.rounds.map(round=>profile.trials.filter(t=>t.round===round && t.layout===profile.layout && t.split!=='prospective'));
  // Freeze the model. Pair complete development rounds only, without fixing or filling gaps.
  let pairs=0, skipped=0, promoted=0, usable=0, baseline=0, applied=0;
  for(let a=0;a<rounds.length;a++)for(let b=a+1;b<rounds.length;b++){
    const fit=rounds[a], test=rounds[b];
    if([...fit,...test].some(clip=>partial.windows(clip).length!==3)){skipped++;continue}
    const r=calibration.validate(fit,test,fusion,active.model,null,null);
    const sum=x=>x.reduce((s,n)=>s+n,0);
    baseline+=sum(r.before);applied+=sum(r.usable&&r.useModel?r.after:r.before);
    pairs++;usable+=Number(r.usable);promoted+=Number(r.usable&&r.useModel);
  }
  assert(pairs>0 && applied>=baseline);
  console.log({developmentRoundPairs:pairs,incompletePairs:skipped,passing:pairs?usable:0,activityAdjustments:promoted,baseline,applied,windowEvaluations:pairs*15});
}
