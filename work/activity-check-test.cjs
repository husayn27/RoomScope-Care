const assert=require('node:assert/strict');
const fs=require('node:fs');
const {fit,examples,signature}=require('../outputs/RoomScope-WiFi/activity-check.js');
const engine=require('../outputs/RoomScope-WiFi/fusion-model.js')();
const trials=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).trials;
const complete=[...new Set(trials.map(t=>t.round))].filter(r=>new Set(trials.filter(t=>t.round===r).map(t=>t.label)).size===5);
const rows=examples(trials.filter(t=>complete.includes(t.round)),engine);
assert.ok(complete.length>=4);
assert.equal(fit([]),null);
assert.equal(fit(rows.filter(r=>r.round===complete[0])),null);
let supported=0,unknown=0,total=0;
const byLabel=Array.from({length:5},()=>[0,0]);
for(const round of complete){
  const train=rows.filter(r=>r.round!==round),test=rows.filter(r=>r.round===round),match=fit(train);
  const withheld=engine.labels.map((_,i)=>fit(train.filter(r=>r.label!==i)));
  for(const r of test){
    if(match(r.blocks).length)supported++;
    if(!withheld[r.label](r.blocks).length){unknown++;byLabel[r.label][0]++}
    byLabel[r.label][1]++;total++;
  }
}
console.log({supported,unknown,total,byLabel});
const row=trials[0].rows[0];
assert.equal(signature(engine.encode(Array(8).fill(row))).length,6);
const still=Array.from({length:8},()=>({...row,q:Array(64).fill(84)}));
const api=require('../outputs/RoomScope-WiFi/activity-check.js');
assert.equal(api.returningHeat(still),0);
assert.equal(api.returningHeat(still.map((r,i)=>({...r,q:r.q.map(v=>v+(i%2)*12)}))),0);
const pulse=still.map((r,i)=>({...r,q:r.q.map((v,j)=>v+(i===3&&j<16&&j%8<4?12:0))}));
assert.equal(api.returningHeat(pulse),3);
assert.equal(api.returningHeat(still.map((r,i)=>({...r,q:r.q.map((v,j)=>v+(j<16&&j%8<4?i*2:0))}))),0);
const vm=require('node:vm');
let Care;vm.runInNewContext(fs.readFileSync(__dirname+'/../outputs/RoomScope-WiFi/care.js','utf8'),{
  HTMLElement:class{},customElements:{define:(_,c)=>Care=c},ActivityCheck:api
});
const c=new Care();
c.ui={probe:{},cancelProbe:{},probeStatus:{},protocol:{value:'arms'}};
c.protocols={arms:['Seated arm movement','Raise both arms']};
const reference=fit(rows);
const lab={layout:'test',result:{model:{}},activityCheck:{},reference,quality:true,
  engine:{labels:engine.labels,encode:engine.encode,predict:()=>[],decision:()=>0}};
let logged;c.logCheck=data=>{logged=data};c.latest={demo:false,now:0,lab};
c.startProbe();
for(let i=0;i<24;i++){
  lab.lastTime=5050+i*500;lab.quality=i!==13;lab.buffer=[trials[0].rows[i]];
  c.tickProbe({lab,now:lab.lastTime,demo:false});
}
c.tickProbe({lab,now:17050,demo:false});
assert.equal(logged.kind,'Seated arm movement');assert.equal(logged.result.split(' / ')[1],'No aligned data');
assert.equal(logged.result.split(' / ').filter(k=>k!=='No aligned data').length,2);
c.startProbe();lab.layout='other';c.tickProbe({lab,now:5001,demo:false});assert.equal(c.probe,null);
console.log('PASS common temperature drift, monotonic changes, temporal excursion, trial timing, missing sample and layout change.');

// Withdraw walking from the room profile and supply no walking classifier output.
const unseen=new Map();
for(const round of complete){
  const match=fit(rows.filter(r=>r.round!==round&&r.label!==1));
  for(const t of trials.filter(t=>t.round===round&&t.label===1)){
    for(const i of [0,8,16]){
      const window=t.rows.slice(i,i+8),description=api.assess(match,engine.encode(window),-1,window);
      unseen.set(description.title,1+(unseen.get(description.title)||0));
    }
  }
}
console.log('Real walking windows; no walking examples or classifier votes:',Object.fromEntries(unseen));

// Construct observable signal patterns, independent of action labels or probabilities.
const ref=()=>[];
ref.background=Array(64).fill(21);ref.heatLimit=1;ref.pose=()=>null;
function movingWindow(heights,turn=0){
  return heights.map(h=>({...row,a:[1,130,0],b:[1,210,0],c:[1,2,-1,-1],q:Array.from({length:64},(_,i)=>{
    let x=i%8,y=i>>3;
    for(let n=0;n<turn;n++)[x,y]=[7-y,x];
    return x>=2&&x<=4&&y>=h&&y<h+2?104:84;
  })}));
}
function guess(window,turn,reference=ref){
  return api.assess(reference,engine.encode(window),-1,window,{turn}).title;
}
for(const turn of [0,1,2,3]){
 assert.equal(guess(movingWindow([1,1,2,2,3,3,4,4],turn),turn),'Bending or crouching down');
 assert.equal(guess(movingWindow([4,4,3,3,2,2,1,1],turn),turn),'Straightening or reaching up');
 assert.equal(guess(movingWindow([1,1,3,3,1,1,3,3],turn),turn),'Bouncing or repeated knee bends');
}
const flat=movingWindow(Array(8).fill(3));
assert.equal(guess(flat,0),'Moving in place');
const gesture=flat.map((r,t)=>({...r,q:r.q.map((v,i)=>(i===18||i===19)&&t>=2&&t<6?102:v)}));
const seated=()=>[];Object.assign(seated,{background:ref.background,heatLimit:1,pose:()=>3});
assert.equal(guess(gesture,0,seated),'Reaching or gesturing while seated');
const warmOnly=gesture.map(r=>({...r,a:[0,0,0],b:[0,0,0],c:[0,0,-1,-1]}));
assert.doesNotMatch(guess(warmOnly,0,seated),/seated|crouch|walking|fall/i);
console.log('PASS directional motion at four camera rotations, in-place oscillation, localized gesture, and a warm scene without radar presence.');

const movingSeated=()=>[3];Object.assign(movingSeated,{background:ref.background,heatLimit:1,pose:()=>3,
  rest:new Map([[3,{joint:.375,pixels:Array(64).fill(1)}]])});
assert.equal(api.assess(movingSeated,engine.encode(flat),3,flat,{turn:0}).title,'Moving while seated');
assert.equal(api.assess(movingSeated,engine.encode(flat),3,flat.map((r,i)=>({...r,b:i<3?r.b:[2,0,210]})),{turn:0}).title,'Sitting upright');
if(process.argv.includes('--full-replay')){
  const counts=engine.labels.map(()=>({}));
  for(const round of complete){
    const train=trials.filter(t=>complete.includes(t.round)&&t.round!==round);
    const model=engine.train(train).model,match=fit(examples(train,engine));
    for(const t of trials.filter(t=>t.round===round))for(const i of [0,8,16]){
      const w=t.rows.slice(i,i+8),probabilities=engine.predict(model,w);
      const {title}=api.assess(match,engine.encode(w),engine.decision(probabilities),w,{probabilities});
      counts[t.label][title]=(counts[t.label][title]||0)+1;
    }
  }
  console.log('Caregiver output by held-out activity',Object.fromEntries(engine.labels.map((s,i)=>[s,counts[i]])));
}

// No floor-sitting or hopping labels are used. Construct matched seat templates
// and vary one source of geometric evidence at a time.
for(const turn of [0,1,2,3]){
  const base=movingWindow(Array(8).fill(2),turn);
  const roster=[];
  for(const round of [1,2,3]){
    roster.push({round,label:3,rows:[...base,...base,...base]});
    roster.push({round,label:0,rows:Array(24).fill({...row,q:Array(64).fill(84),a:[0,0,0],b:[0,0,0]})});
  }
  const calibrated=api.fit(api.examples(roster,engine));
  const test=(rows,burst)=>api.assess(calibrated,engine.encode(rows),3,rows,{turn,burst});
  const low=movingWindow(Array(8).fill(4),turn);
  assert.match(test(low).title,/possibly on the floor/);
  assert.doesNotMatch(test(base).title,/floor/);
  assert.doesNotMatch(test(low.map(r=>({...r,b:[1,420,0]}))).title,/floor/);
  assert.doesNotMatch(test(movingWindow(Array(8).fill(6),turn)).title,/floor/);
  const burst=movingWindow([4,4,2,2,4,4],turn).map((r,i)=>({...r,t:200*i}));
  assert.equal(test(base,burst).jump,true);
  assert.equal(test(base,burst.map((r,i)=>({...r,t:i*500}))).jump,false);
  assert.equal(test(base,burst.map((r,i)=>({...r,t:r.t+(i>=3?650:0)}))).jump,false);
  assert.equal(test(base,burst.map(r=>({...r,a:[0,0,0]}))).jump,false);
  assert.equal(test(base,burst.map(r=>({...r,a:[2,0,130],b:[2,0,210]}))).jump,false);
  assert.equal(test(base,burst.slice(0,4)).jump,false);
  // A raised appendage changes the top, but the base stays at its original height.
  const extended=burst.map((r,i)=>({...r,q:r.q.map((v,j)=>Math.max(v,burst[0].q[j]))}));
  assert.equal(test(base,extended).jump,false);
}
console.log('PASS range-matched lower posture, image clipping, brief rise-and-return, sampling gaps, radar dropout and reaching controls across four rotations.');
