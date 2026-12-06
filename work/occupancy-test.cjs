const assert=require('node:assert/strict'), fs=require('node:fs');
const O=require('../outputs/RoomScope-WiFi/occupancy.js');
const ref=O.fit([]);
function thermal(two){
  const q=Array(64).fill(80);
  for(const x of two?[1,2,5,6]:[1,2])for(const y of [2,3,4])q[y*8+x]=95;
  return q;
}
const one={q:thermal(false),a:[3,180,166],b:[1,230,0],c:{presence:1,motion:1},wifiMotion:true};
const two={...one,q:thermal(true),a:[3,300,90]};
const e=row=>O.evidence(row,ref);
assert.equal(e(two).corroborated,true);
assert.equal(e(one).corroborated,false);
const visit={...one,q:thermal(true),a:[2,200,200],b:[3,120,125],c:{presence:1,motion:1,hasRate:true},wifiMotion:false};
assert.equal(e(visit).corroborated,true);
assert.equal(e({...visit,c:{presence:1,motion:1,hasRate:false}}).corroborated,false);
assert.equal(e({...visit,q:thermal(false)}).corroborated,false);
assert.equal(e({...one,wifiMotion:true,q:null}).corroborated,false);
assert.equal(e({...one,q:thermal(true),c:null,wifiMotion:false}).corroborated,false);
assert.equal(e({...two,q:null,b:[3,335,90]}).corroborated,true);
assert.equal(e({...one,a:[1,80,0],c:{presence:1,motion:1,hasRate:true},distanceToC:[3,2]}).corroborated,true);
assert.equal(e({...two,b:null}).corroborated,false);
assert.equal(O.evidence(two,ref,1).dual,false);
const g=new O.Guard();
for(let t=0;t<1500;t+=500)assert.equal(g.observe(t,e(two)),false);
assert.equal(g.observe(1500,e(two)),true);
function run(rows,dt=200) {
 const guard=new O.Guard();rows.forEach((row,i)=>guard.observe(i*dt,e(row)));return guard.paused;
}
const movingVisit={...visit,a:[1,200,0],b:[1,110,0],c:{presence:1,motion:2,hasRate:false}};
assert.ok(run(Array(10).fill(movingVisit)));
assert.ok(run(Array(10).fill({...movingVisit,c:null})));
assert.equal(run(Array(10).fill({...movingVisit,b:[0,0,0]})),false);
assert.equal(run(Array(20).fill({...movingVisit,q:thermal(false)})),false);
assert.equal(run([movingVisit,movingVisit,...Array(10).fill(one)]),false);
const seatedVisit={...movingVisit,a:[2,0,200],b:[2,0,110],c:{presence:1,motion:1,hasRate:false}};
assert.equal(run(Array(10).fill(seatedVisit)),false);assert.ok(run(Array(17).fill(seatedVisit)));

const clear=e({q:Array(64).fill(80),a:[0,0,0],b:[0,0,0],c:{presence:0}});
assert.ok(clear.empty);
const vacant=new O.Guard();
for(let t=0;t<=2000;t+=200)vacant.observe(t,clear);
assert.equal(vacant.emptyAt(2000),true);
assert.equal(vacant.emptyAt(2900),false);
vacant.observe(2200,e(one));assert.equal(vacant.emptyAt(2200),false);
for(let t=2400;t<=4400;t+=200)vacant.observe(t,clear);
vacant.observe(4600,null);assert.equal(vacant.emptyAt(4600),false);
for(let t=2500;t<6500;t+=500)assert.equal(g.observe(t,clear),true);
g.observe(10000,null);
for(let t=10500;t<18500;t+=500)assert.equal(g.observe(t,clear),true);
assert.equal(g.observe(18500,clear),false);assert.equal(g.emptyAt(18500),true);
g.setPaused(true);g.observe(20000,e(one));assert.equal(g.paused,true);
g.setPaused(false);assert.equal(g.paused,false);
// End-to-end gate: two people then one; no empty frame and no manual release.
const cycle=new O.Guard();
for(let t=0;t<=2000;t+=200)cycle.observe(t,e(movingVisit));
assert.equal(cycle.paused,true);
const remaining=e({...one,c:null,wifiMotion:false});
for(let t=2200;t<8200;t+=200)assert.equal(cycle.observe(t,remaining),true);
assert.equal(cycle.observe(8200,remaining),false);
for(let t=8400;t<=10400;t+=200)cycle.observe(t,e(movingVisit));
assert.equal(cycle.paused,true);
// Re-loading a paused visit, short occlusion, gaps and conflicting pairs.
for (const interrupt of [null,e({...one,q:null}),e({...one,b:null}),e(two)]) {
 const guard=new O.Guard(true);
 for(let t=0;t<=4000;t+=200)assert.equal(guard.observe(t,remaining),true);
 assert.equal(guard.observe(4200,interrupt),true);
 for(let t=4400;t<10400;t+=200)assert.equal(guard.observe(t,remaining),true);
 assert.equal(guard.observe(10400,remaining),false);
}
const outage=new O.Guard(true);
outage.observe(0,remaining);outage.observe(29999,remaining);
assert.equal(outage.observe(30000,remaining),true);
const emptyOnly=new O.Guard(true);
for(let t=0;t<=12000;t+=200)assert.equal(emptyOnly.observe(t,e({...one,q:Array(64).fill(80)})),true);
const wide=Array(64).fill(80);
for(let y=2;y<=4;y++)for(let x=0;x<8;x++)wide[y*8+x]=98;
assert.equal(e({...one,q:wide}).single,false);
// A visitor above the resident in the image, followed by thermal occlusion.
const resident={q:thermal(false),a:[2,0,180],b:[2,0,230],c:null,wifiMotion:false};
const extra=resident.q.slice();
for(const x of [1,2])for(const y of [6,7])extra[y*8+x]=95;
const arriving={...resident,q:extra,b:[1,85,0]};
const merged={...arriving,q:resident.q};
const anchored=new O.Guard();
for(let t=0;t<=4000;t+=200)assert.equal(anchored.observe(t,e(resident)),false);
for(let t=4200;t<=6000;t+=200)anchored.observe(t,e(arriving));
assert.equal(anchored.paused,true);
for(let t=6200;t<=16200;t+=200)assert.equal(anchored.observe(t,t===7800?null:e(merged)),true);
for(let t=16400;t<=20400;t+=200)anchored.observe(t,e(resident));
assert.equal(anchored.paused,false);
assert.equal(run([...Array(25).fill(resident),...Array(35).fill(merged)]),false);
// From the first visitor frame the silhouettes touch. Translate, rotate and
// vary the range baseline so this cannot depend on the doorway trial location.
for(const [x0,y0,step,ra,rb] of [[1,2,1,180,220],[6,2,-1,325,270],[2,3,1,150,300]]){
  const q=Array(64).fill(80);
  for(let y=y0;y<y0+3;y++)for(let x=0;x<2;x++)q[y*8+x0+step*x]=98;
  const merged=q.slice();
  for(let y=y0;y<y0+3;y++)for(let x=2;x<4;x++)merged[y*8+x0+step*x]=98;
  if(step<0){
    for(const frame of [q,merged]){
      const raw=frame.slice();
      for(let y=0;y<8;y++)for(let x=0;x<8;x++)frame[y*8+x]=raw[(7-x)*8+y];
    }
  }
  const solo={...resident,q,a:[2,0,ra],b:[2,0,rb]};
  const overlapping={...solo,q:merged,a:[3,ra-105,ra],b:[3,rb-100,rb]};
  const guard=new O.Guard();
  for(let t=0;t<4000;t+=200)guard.observe(t,e(solo));
  assert.equal(e(overlapping).centroids.length,1);
  for(let t=4000;t<6000;t+=200)guard.observe(t,e(overlapping));
  assert.equal(guard.paused,true);
  for(let t=6000;t<15000;t+=200)assert.equal(guard.observe(t,e({...solo,q:merged})),true);
  for(let t=15000;t<20000;t+=200)guard.observe(t,e(solo));
  assert.equal(guard.paused,false);
  for(const variation of [
    {...solo,q:merged,wifiMotion:true},
    {...solo,q:merged,a:overlapping.a},
    {...solo,q:merged,a:[1,ra-105,0],b:[1,rb-100,0]}
  ])assert.equal(run([...Array(20).fill(solo),...Array(40).fill(variation)]),false);
}
// Two separated reports followed by one connected region with moving range.
const splitScene={...resident,q:thermal(true),a:[3,180,182],b:[3,75,230]};
const bridge=thermal(true);
for(const x of [3,4])for(const y of [2,3,4])bridge[y*8+x]=95;
const joinedScene={...splitScene,q:bridge};
const differential=new O.Guard();
for(let t=0;t<4000;t+=200)differential.observe(t,e(resident));
for(let t=4000;t<4400;t+=200)assert.equal(differential.observe(t,e(splitScene)),false);
assert.equal(differential.observe(4400,e(joinedScene)),true);
for(let t=4600;t<=13000;t+=200)
  assert.equal(differential.observe(t,t===8200?null:e({...resident,q:bridge})),true);
for(let t=13200;t<=16000;t+=200)differential.observe(t,e(resident));
assert.equal(differential.paused,false);
const absentRange={...splitScene,b:[3,230,230]};
assert.equal(run([...Array(20).fill(resident),absentRange,absentRange,...Array(8).fill({...absentRange,q:bridge})]),false);
console.log('PASS multi-sensor agreement, individual confounds, wall geometry, camera rotation, outages, entry latch and exit.');
if(process.argv[2]){
 const d=JSON.parse(fs.readFileSync(process.argv[2])),turn=Number(process.argv[3]||0);
 let pauses=0,samples=0;
 for(const t of d.trials){
  const model=O.fit(d.trials.filter(u=>u.layout===t.layout&&u.round!==t.round));
  const guard=new O.Guard();let detected=false;
  for(const r of t.rows){
   const [presence,motion,hr,br]=r.c;
   const ev=O.evidence({...r,c:{presence,motion,hasRate:hr>=60&&hr<=100||br>=10&&br<=25},wifiMotion:false},model,turn);
   if(guard.observe(r.t,ev))detected=true;samples++;
  }
  if(detected)pauses++;
 }
 console.log(JSON.stringify({turn,clips:d.trials.length,samples,pauses}));
}

if(process.argv[4]){
 const solo=JSON.parse(fs.readFileSync(process.argv[2])).trials;
 const visit=JSON.parse(fs.readFileSync(process.argv[4]));
 const ref=O.fit(solo), guard=new O.Guard();
 let first=null,paused=0;
 for(const row of visit.rows){
   const ev=O.evidence(row,ref,visit.turn);
   if(guard.observe(row.t,ev)){first??=row.t;paused++}
 }
 console.log({firstPauseMs:first,paused,reports:visit.rows.length,entryCueMs:visit.cueMs??null});
}

// Join separate, labeled recordings to exercise recovery after a visit. This
// measures behavior on stitched streams; there is no recorded door-crossing.
if(process.argv[4]){
 const all=JSON.parse(fs.readFileSync(process.argv[2])).trials;
 const visit=JSON.parse(fs.readFileSync(process.argv[4]));
 if(visit.exitCueMs!=null){
   const guard=new O.Guard(visit.pausedAtStart), transitions=[], ORef=O.fit(all);
   for(const row of visit.rows){
     const before=guard.paused;
     if(guard.observe(row.t,O.evidence(row,ORef,visit.turn))!==before)
       transitions.push({t:row.t,paused:guard.paused});
   }
   assert.deepEqual(transitions.map(r=>r.paused),[true,false],'Expected one uninterrupted visit');
   assert.ok(transitions[0].t>=visit.cueMs && transitions[0].t<visit.exitCueMs);
   assert.ok(transitions[1].t>=visit.exitCueMs);
   console.log({entryDelayMs:transitions[0].t-visit.cueMs,exitDelayMs:transitions[1].t-visit.exitCueMs});
 }else{
 const times=[];
 for(const solo of all.filter(t=>t.label>0)){
   const ref=O.fit(all.filter(t=>t.layout===solo.layout && t.round!==solo.round));
   const guard=new O.Guard();let latched=false;
   for(const r of visit.rows){
     const paused=guard.observe(r.t,O.evidence(r,ref,visit.turn));
     if(latched)assert.ok(paused,'Released while two people were still present');
     latched ||= paused;
   }
   assert.ok(latched,'Visitor recording did not pause');
   const end=visit.rows.at(-1).t;
   for(const r of solo.rows){
     const [presence,motion,hr,br]=r.c;
     const ev=O.evidence({...r,c:{presence,motion,hasRate:hr>=60&&hr<=100||br>=10&&br<=25},wifiMotion:false},ref,visit.turn);
     const dt=200+r.t-solo.rows[0].t;
     if(!guard.observe(end+dt,ev)){times.push(dt);break}
   }
 }
 console.log({stitched:all.filter(t=>t.label>0).length,resumed:times.length,minMs:Math.min(...times),maxMs:Math.max(...times)});
}
}
