const assert=require('node:assert/strict');

const path=require('node:path').resolve(__dirname,'../outputs/RoomScope-WiFi'),engine=require(path+'/fusion-model.js')();
const rows=(round,label)=>Array.from({length:24},(_,t)=>{
 const q=Array.from({length:64},(_,i)=>88+((i+round+t)%3)+((Math.abs(i%8-(label===1?t%7:label+1))<2 && Math.floor(i/8)>=label && label!==0)?17:0));
 const ar=label===0?[0,0,0]:label===1?[1,100+t%7*22,0]:[2,0,110+label*15+round];
 return {q,a:ar,b:[ar[0],ar[1],ar[2]+(ar[0]?20:0)],c:label===0?[0,0,-1,-1]:[1,label===1?2:1,-1,-1],w:null};
});
const trials=[];for(let round=1;round<=3;round++)for(let label=0;label<5;label++)trials.push({round,label,rows:rows(round,label)});
assert.throws(()=>engine.train(trials.slice(1)),/three complete/);
assert.throws(()=>engine.train(trials.concat(trials[0])),/Duplicate/);
assert.equal(engine.valid({...trials[0].rows[0],q:[]}),false);
const result=engine.train(trials);assert.equal(result.n,15);assert.equal(result.results.length,12);
assert.equal(result.model.base.gates.length,2);
for(const report of result.results){assert.equal(report.confusion.flat().reduce((a,b)=>a+b),45);assert.ok(report.accuracy<=report.coverage)}
const prediction=engine.predict(result.model,rows(4,1).slice(0,8));assert.ok(Math.abs(1-prediction.reduce((a,b)=>a+b))<1e-6);
assert.equal(engine.decision([.22,.20,.22,.18,.18]),-1);
console.log('PASS grouped training, ablations, held-out denominators, ambiguous rejection and inference; synthetic data only.');
// Exercise the same recorder that runs in the dashboard with timed station frames.
const vm=require('node:vm'),fs=require('node:fs');
let Lab;
vm.runInNewContext(fs.readFileSync(path+'/fusion-panel.js','utf8'),{
  HTMLElement:class {},customElements:{define:(key,ctor)=>{Lab=ctor}},document:{},console
});
function recorder() {
  const lab=new Lab();
  const fields=['a','b','c','wifi','thermal','state','evidence','status','bar','prediction','why'];
  lab.ui=Object.fromEntries(fields.map(key=>[key,{dataset:{}}]));
  Object.assign(lab,{engine,layout:'room',buffer:[],lastTime:-Infinity,refresh(){}});
  lab.write=async()=>{};
  return lab;
}
const sample=rows(1,1)[0];
function tick(lab,now,options={}) {
  const board=(sensorFrame)=>({port:{},sensorFrame,t:now});
  const A=board({radar:sample.a}),B=board({radar:sample.b,thermal:{qC:sample.q}});
  const C=board({vitals:{online:true,mode:2,presence:1,motion:2,heart:-1,breath:-1}});
  if(options.stale)C.t-=1700;
  lab.update(now,A,B,C,null,'room',!!options.simulation);
}
const live=recorder();live.capture={label:1,round:1,start:5000,rows:[]};
for(let now=5000;now<17000;now+=500)tick(live,now);
assert.equal(live.draft.rows.length,24);
assert.equal(live.draft.label,1);
assert.equal(live.draft.rows[23].t,11500);
const interrupted=recorder();interrupted.capture={label:1,round:1,start:5000,rows:[]};
tick(interrupted,5000);tick(interrupted,5500,{stale:true});tick(interrupted,6000,{stale:true});tick(interrupted,6500,{stale:true});
assert.equal(interrupted.capture,null);assert.match(interrupted.message,/interrupted/);
const demo=recorder();tick(demo,5000,{simulation:true});assert.equal(demo.quality,false);
console.log('PASS real-time recorder, timing, stale feed rejection and simulation exclusion.');
const future=recorder(),prior={...result,layout:'room'};
const newTrial={prior,round:4,layout:'room',rows:rows(4,1)};
const frozen=future.scoreNewRecording(newTrial);
assert.equal(frozen.trainedThrough,3);
assert.equal(frozen.predictions.length,3);
assert.equal(frozen.thermal.length,3);
assert.equal(future.scoreNewRecording({...newTrial,round:3}),null);
assert.equal(future.scoreNewRecording({...newTrial,layout:'other room'}),null);
for(const r of result.results){
  assert.equal(Object.keys(r.byRound).length,3);
  assert.equal(Object.values(r.byRound).reduce((a,b)=>a+b,0),Math.round(r.accuracy*45));
}
console.log('PASS prospective scoring, layout isolation and per-round totals.');
for(const r of result.results){
  const matrix=Array.from({length:5},()=>Array(6).fill(0));
  for(const trial of trials){
    const predictions=r.heldPredictions[trial.round+'/'+trial.label];
    assert.equal(predictions.length,3);
    for(const pred of predictions)matrix[trial.label][pred<0?5:pred]++;
  }
  assert.deepEqual(matrix,r.confusion);
}
for(const name of ['Thermal','Radar A','Radar B','Bedside'])assert.equal(frozen.controls[name].length,3);
const locked=recorder();locked.activeRound=6;locked.frozen=true;
locked.train=()=>assert.fail('Frozen profile triggered retraining');
locked.trainIfDue();
console.log('PASS exact replay predictions match every confusion-matrix entry; frozen mode and prospective individual controls.');

const clean=rows(4,1).slice(0,8);
const changedNonThermal=clean.map(r=>({...r,a:[0,0,0],b:[2,0,400],c:[0,0,-1,-1],w:10}));
assert.deepEqual(engine.predict(result.controls['Matched thermal'],clean),engine.predict(result.controls['Matched thermal'],changedNonThermal));
assert.equal(frozen.controls['Matched thermal'].length,3);
const saved=JSON.parse(JSON.stringify(result.model));
assert.deepEqual(engine.predict(result.model,clean),engine.predict(saved,clean));
console.log('PASS matched thermal control ignores non-thermal data and the serialized live model reproduces its predictions.');

assert.equal(result.model.bedExpert.background.length,64);
const spatial=engine.encode(clean).surface;
assert.equal(spatial.length,64);
assert.equal(spatial[14],clean.reduce((sum,r)=>sum+r.q[14]/4,0)/clean.length);
assert.deepEqual(engine.predict(result.model.base,clean),engine.predict(JSON.parse(JSON.stringify(result.model.base)),clean));
const comparison={...prior,version:6,model:result.model.base};
const paired=future.scoreNewRecording({...newTrial,comparison});
assert.equal(paired.previous.version,6);
assert.equal(paired.previous.predictions.length,3);
assert.equal(future.scoreNewRecording({...newTrial,comparison:{...comparison,rounds:[1,2]}}).previous,null);
console.log('PASS bed reference, model rollback compatibility and paired prospective scoring.');
const trainingEmpty=trials.filter(t=>t.label===0).flatMap(t=>[0,8,16].map(i=>engine.encode(t.rows.slice(i,i+8)).surface[14])).sort((a,b)=>a-b);
assert.equal(result.model.bedExpert.background[14],trainingEmpty[Math.floor(trainingEmpty.length/2)]);
for(let label=0;label<5;label++){
  const frame=rows(4,label).slice(0,8),before=engine.predict(result.model.base,frame),after=engine.predict(result.model,frame);
  if([3,4].includes(engine.decision(before))){
    assert.deepEqual(after.slice(0,3),before.slice(0,3));
    assert.ok(Math.abs(after[3]+after[4]-before[3]-before[4])<1e-7);
  }else assert.deepEqual(after,before);
}
console.log('PASS empty-room reference and sitting/lying refinement preserve unrelated activity probabilities.');
