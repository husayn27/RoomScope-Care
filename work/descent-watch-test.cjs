const assert=require('node:assert/strict'),{Watch,fit}=require('../outputs/RoomScope-WiFi/descent-watch.js');
function row(t,y,motion=false){
 return {t,y,x:y===null?null:3,ok:true,ranges:[1.5,2],a:motion?[1,150,0]:[2,0,150],b:[2,0,200]};
}
function series(fn){return Array.from({length:81},(_,i)=>fn(i*250))}
function replay(rows){const w=new Watch();rows.forEach(r=>w.update(r));return w}
const bend=series(t=>row(t,t<6000||t>=12000?2:4,t>=5750&&t<=11500));
assert(fit(bend)); assert.equal(replay(bend).state,'returned');assert(!fit(bend.map(r=>({...r,ok:false}))));
function drop(t){return row(t,t<6000?2:t<7000?4:null,t>=5750&&t<=6750)}
const lost=series(drop);assert.equal(replay(lost).state,'possible-fall');
assert.equal(replay(lost.map(r=>r.t>16000?{...r,ok:false}:r)).state,'possible-fall');
assert.equal(replay(lost.map(r=>r.t===15000?{...r,multiple:true}:r.t>15000?row(r.t,2):r)).state,'possible-fall');
assert.equal(replay(lost.map(r=>r.t>16000?row(r.t,2):r)).state,'returned');
assert.equal(replay(lost.map(r=>r.t>16000?{...row(r.t,2),ranges:[3.5,4]}:r)).state,'possible-fall');
assert.equal(replay(lost.map(r=>({...r,a:[2,0,150]}))).state,'check-room');
const plainLoss=replay(lost.map(r=>({...r,y:r.t<6000?2:null})));
assert.equal(plainLoss.state,'check-room');
assert(!plainLoss.events.some(e=>e.kind==='possible-fall'));
assert(!replay(lost.map(r=>r.t>=7000?{...r,ranges:[null,null],a:[0,0,0],b:[0,0,0]}:r)).events.some(e=>e.kind==='possible-fall'));
console.log('PASS bend calibration, supported descent, out-of-view, recovery, alternate range, visitor, dropout and exit.');
const fs=require('node:fs'),vm=require('node:vm'),ui='../outputs/RoomScope-WiFi/';
let now=0;const controls={},stored=new Map(),background=Array(64).fill(80);
const context=vm.createContext({document:{hidden:false,createElement:()=>({querySelector:k=>controls[k]??={}})},
 performance:{now:()=>now},RoomSafety:require(ui+'safety.js'),RoomPlan:{key:()=>'room'},DescentWatch:require(ui+'descent-watch.js'),
 localStorage:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)}});
vm.runInContext(fs.readFileSync(require.resolve(ui+'tracking-check.js'),'utf8'),context);
const panel=new (vm.runInContext('TrackingCheckPanel',context))({page:'setup',querySelector:()=>({append(){}})});
function tick(y,move){
 const q=background.slice();if(y!==null)for(let i=2;i<5;i++)q[8*y+i]+=20;
 panel.tick({now,stations:[{t:now},{t:now}],background,turn:0,plan:null},[{seq:now,boot:1},{seq:now,boot:2},null],
 {q,a:move?[1,150,0]:[2,0,150],b:[2,0,200]});
}
panel.action.value='bend';panel.start.onclick();
for(let i=0;i<=120;i++){now=i*250;tick(now<16000||now>=22000?2:4,now>=15750&&now<=21500)}
assert.equal(panel.last.result.signal,'learned-bend');assert.equal(stored.size,1);
panel.watchButton.onclick();for(const r of lost){now+=250;tick(r.y,!!(r.a[0]&1))}
assert.match(panel.watchStatus.textContent,/Room calibration.*Possible fall/);
for(let i=0;i<12;i++){now+=250;tick(2,false)}
assert.match(panel.watchStatus.textContent,/returned/);
console.log('PASS guided recording saves measured scale and a fresh watch uses it.');
const {fitDoor}=require(ui+'descent-watch.js');
const marker=[2.8,1.1];
function exitTrial(door=marker,options={}){
 const w=new Watch(1.5,door);
 series(t=>{
  const d=Math.max(0,Math.min(1,(t-4000)/2500));
  const r=row(t,t<6500?2:null,t>=4000&&t<=6500);
  r.ranges=[1.8+d,2.1-d];
  if(t>=6750){r.a=r.b=[0,0,0];r.ranges=[null,null]}
  return {...r,...options};
 }).forEach(r=>w.update(r));return w;
}
assert.equal(exitTrial().state,'exit');
assert.equal(exitTrial(null).state,'check-room');
assert.equal(exitTrial([1,3]).state,'check-room');
assert.equal(exitTrial(marker,{bedside:1}).state,'check-room');
const clearWithoutPath=series(t=>t<6000?row(t,2):{...row(t,null),ranges:[null,null],a:[0,0,0],b:[0,0,0]});
assert.equal(replay(clearWithoutPath).state,'check-room');
assert.equal(replay(clearWithoutPath.map(r=>({...r,ok:r.t<6000}))).state,'insufficient');
assert(!replay(series(t=>row(t,t===6000?null:2))).events.some(e=>e.kind==='possible-fall'||e.kind==='check-room'));
assert.deepEqual(fitDoor(series(t=>({...row(t,2),ranges:marker}))),marker);
assert.equal(fitDoor(series(t=>({...row(t,2),ranges:[1,null]}))),null);
console.log('PASS abrupt loss, ordinary exit, absent or mismatched mark, brief occlusion, hardware loss and contradictory bedside presence.');
panel.watchButton.onclick();
function panelRow(elapsed,qPresent,ranges,moving,bedside){
 const q=background.slice();if(qPresent)for(let x=2;x<=4;x++)q[16+x]+=16;
 const packets=ranges.map(d=>d===null?[0,0,0]:moving?[1,Math.round(d*100),0]:[2,0,Math.round(d*100)]);
 panel.tick({now,stations:[{t:now},{t:now}],background,turn:0,plan:null,paused:false},
   [{seq:now,boot:1},{seq:now,boot:2},{vitals:{online:true,presence:bedside}}],{q,a:packets[0],b:packets[1]});
}
panel.action.value='door';panel.start.onclick();
for(let i=0;i<=80;i++){now+=250;panelRow(i*250,true,marker,false,0)}
assert.equal(panel.last.result.signal,'door-saved');
panel.action.value='exit';panel.start.onclick();
for(let i=0;i<=80;i++){now+=250;const t=i*250,d=Math.max(0,Math.min(1,(t-4000)/2500));panelRow(t,t<6500,t>=6750?[null,null]:[1.8+d,2.1-d],t>=4000&&t<=6500,0)}
assert.equal(panel.last.result.signal,'exit');
console.log('PASS doorway setup saves the reference and exported walk-out check uses it.');
assert.equal(replay(lost.map(r=>r.t>=7000?{...r,ranges:[null,null],a:[0,0,0],b:[0,0,0]}:r)).state,'check-room');
const heldMark=series(t=>({...row(t,2),ranges:marker}));
assert.deepEqual(fitDoor(heldMark.map(r=>r.t===17250?{...r,ranges:[2.8,4.5]}:r)),marker);
assert.equal(fitDoor(heldMark.map(r=>r.t>=18000?{...r,ranges:[4,4]}:r)),null);
const pausedDoor=new Watch(1.5,marker);
for(let i=0;i<100;i++){
 const t=i*250, d=Math.max(0,Math.min(1,(t-4000)/2500));
 const r=row(t,t<6500?2:null,t>=4000&&t<=6500);r.ranges=[1.8+d,2.1-d];
 if(t===6250)r.ranges=[null,null];
 if(t>=20000){r.a=r.b=[0,0,0];r.ranges=[null,null]}
 pausedDoor.update(r);
 if(t===19000)assert.equal(pausedDoor.state,'at-door');
}
assert.equal(pausedDoor.state,'exit');
context.roomScopeDoorway={layout:'matching-room',door:marker};
assert.deepEqual(panel.makeWatch('matching-room').door,marker);
assert.equal(panel.makeWatch('another-room').door,null);
console.log('PASS isolated range outlier, split doorway readings, doorway hold before exit and local layout matching.');
// Actual panel banner, including the same live tick path as the dashboard.
panel.care.ui={watchBanner:{hidden:true}};
function liveFrame(y,range,options={}){
 const q=background.slice();
 if(y!==null)for(let x=1;x<=3;x++)q[8*y+x]+=20;
 now+=250;
 const bRange=options.single?0:200;
 const a=[1,Math.round(range*100),0],b=bRange?[2,0,bRange]:[0,0,0];
 panel.tick({now,stations:[{t:now},{t:now}],background,turn:0,plan:null,paused:false},
   [{seq:now,boot:1},{seq:now,boot:2},null],{q,a,b});
}
panel.watchButton.onclick();
for(let i=0;i<8;i++)liveFrame(2,1.5);
for(let i=0;i<24;i++)liveFrame(null,3);
assert.equal(panel.monitor.watch.state,'check-room');
assert.equal(panel.care.ui.watchBanner.hidden,false);
for(let i=0;i<12;i++)liveFrame(5,3,{single:true}); // still low
assert.equal(panel.care.ui.watchBanner.hidden,false);
for(let i=0;i<8;i++)liveFrame(2,3,{single:true}); // under two seconds
assert.equal(panel.care.ui.watchBanner.hidden,false);
liveFrame(2,3,{single:true});
assert.equal(panel.monitor.watch.state,'reacquired');
assert.equal(panel.care.ui.watchBanner.hidden,true);
const missing=clearWithoutPath.filter(r=>r.t<=12000);
function resumeFrom(extra){
 return replay([...missing,...extra,...Array.from({length:10},(_,i)=>({...row(14000+i*250,2),x:6,ranges:[3,4]}))]);
}
assert.equal(resumeFrom([{t:12500,ok:false}]).state,'reacquired');
assert.equal(resumeFrom([{...row(12500,2),multiple:true}]).state,'unresolved');
assert.equal(resumeFrom([{...row(12500,2),changed:true}]).state,'unresolved');
assert.equal(replay([...missing,...series(t=>({...row(12250+t,2),x:6,ranges:[null,null]}))]).state,'check-room');
console.log('PASS live banner clears on sustained reacquisition elsewhere, including one radar and brief dropout. Low targets, ambiguous identity and missing ranges cannot dismiss it.');
const descentBeforeGap=lost.filter(r=>r.t<=6500);
function continueWatch(start,interrupt,follow){
 const w=replay(start);
 w.update(interrupt);
 follow.forEach(r=>w.update(r));
 return w;
}
const settle=(t,y,x=3,count=22)=>Array.from({length:count},(_,i)=>({...row(t+250*i,y),x}));
const gapped=continueWatch(descentBeforeGap,{t:6750,ok:false},settle(7000,2,5));
assert.equal(gapped.state,'reacquired');
const split=continueWatch(descentBeforeGap,{...row(6750,4),multiple:true},settle(7000,2,5,16));
assert.equal(split.state,'unresolved');
split.update({...row(11000,2),x:5});
assert.equal(split.state,'reacquired');
assert.equal(continueWatch(descentBeforeGap,{t:6750,ok:false},settle(7000,5)).state,'possible-fall');
const review=continueWatch(lost,{...row(20250,2),paused:true},settle(20500,2));
assert.equal(review.state,'possible-fall');
review.review(27000);
assert.equal(review.state,'reviewed');
for(const r of lost)review.update({...r,t:r.t+27500});
assert.equal(review.state,'possible-fall');
console.log('PASS interrupted descent reacquires or escalates on new evidence, ambiguous fall survives until review, and subsequent falls remain detectable.');
const uiReview={watchBanner:{hidden:true},watchMessage:{},watchReviewed:{hidden:true}};
const live=new (vm.runInContext('TrackingCheckPanel',context))({ui:uiReview,page:'overview',querySelector:()=>({append(){}})});
live.watchButton.onclick();
function liveTick(y,boot=1,paused=false,motion=true){
 const q=background.slice();
 if(y!==null)for(let x=1;x<=3;x++)q[y*8+x]+=20;
 now+=250;
 live.tick({now,stations:[{t:now},{t:now}],background,turn:0,plan:null,paused},
 [{seq:now,boot},{seq:now,boot:2},null],{q,a:motion?[1,150,0]:[2,0,150],b:[2,0,200]});
}
for(let i=0;i<8;i++)liveTick(2);
liveTick(4);liveTick(4);
assert.equal(live.monitor.watch.state,'descent');
liveTick(2,3);
assert.equal(live.monitor.watch.state,'unresolved');
for(let i=0;i<19;i++)liveTick(2,3);
assert.equal(uiReview.watchBanner.hidden,true);
liveTick(4,3);liveTick(4,3);liveTick(2,3,true);
assert.equal(uiReview.watchReviewed.hidden,false);
uiReview.watchReviewed.onclick();
assert.equal(uiReview.watchBanner.hidden,true);
assert.equal(live.monitor.watch.state,'reviewed');
console.log('PASS station restart rebinds fresh frames and staff room check rearms the live panel.');
let exported;
live.care.page='setup';
context.savePilotFile=(name,trace)=>{exported=trace};
live.action.value='controlled-lower';live.start.onclick();
for(let i=0;i<=80;i++)liveTick(i<20?2:4,1,false,i>=19&&i<=30);
assert.equal(exported.action,'controlled-lower');
assert.equal(exported.result.signal,'alert-on-controlled-lowering');
assert(exported.events.some(e=>e.kind==='possible-fall'));
live.start.onclick();
for(let i=0;i<=80;i++)liveTick(null);
assert.equal(exported.result.signal,'inconclusive');
console.log('PASS controlled bed transfer saves the trace, alerts and insufficient coverage as labeled controls.');
const vacancyRow=t=>({...row(t,null),ranges:[null,null],a:[0,0,0],b:[0,0,0],empty:true,bedside:0});
const routine=replay(missing);
routine.update(vacancyRow(12250));
assert.equal(routine.state,'vacant');
assert.equal(routine.event,null);
routine.update({...vacancyRow(12500),ok:false});
assert.equal(routine.state,'insufficient');
routine.update({...row(12750,null),bedside:0});
assert.equal(routine.state,'awaiting-return');
routine.update({...row(13000,2),bedside:0});
assert.equal(routine.state,'resumed');
const alarm=replay(lost);alarm.update(vacancyRow(20250));
assert.equal(alarm.state,'possible-fall');
const doorwayReturn=exitTrial();doorwayReturn.update(row(20250,2));
assert.equal(doorwayReturn.state,'resumed');
console.log('PASS empty room and doorway exit pause and rearm automatically, signal loss stays distinct, existing fall stays open.');
const leftAfterBend=new Watch(1.5,marker);
for(let t=0;t<=10000;t+=250){
 const r=row(t,t<2500?2:t<6000?4:null,true);
 const d=Math.max(0,Math.min(1,(t-3500)/2500));
 r.ranges=[1.8+d,2.1-d];
 leftAfterBend.update(t>6000?{...vacancyRow(t),empty:false}:r);
}
assert(leftAfterBend.events.some(e=>e.kind==='descent'));
assert.equal(leftAfterBend.state,'exit');
// No room trace is required to exercise the low-shape branch in CI.
const lowShape=series(t=>({...row(t,t<4000?2:6,t>=3750&&t<=8500),height:t<4000?6:2}));
const lowWatch=replay(lowShape);
assert(lowWatch.events.some(e=>e.kind==='possible-fall'));
assert.equal(lowWatch.event.thermal,'sustained low shape');
assert.notEqual(replay(lowShape.map(r=>({...r,zone:'bed'}))).event?.thermal,'sustained low shape');
// A development replay. The final posture is participant-reported.
if(process.env.ROOMSCOPE_DESCENT_FIXTURE){
  const floorClip=JSON.parse(fs.readFileSync(process.env.ROOMSCOPE_DESCENT_FIXTURE,'utf8'));
  const floorRows=floorClip.rows.map(values=>({ok:true,...Object.fromEntries(floorClip.columns.map((k,i)=>[k,values[i]]))}));
  function floorReplay(rows){
   const w=new Watch(1.275,[2.47,.665]);for(const r of rows)w.update(r);return w;
  }
  const measured=floorReplay(floorRows);
  assert.equal(measured.state,'possible-fall');
  assert.equal(measured.event.thermal,'sustained low shape');
  assert(measured.events.some(e=>e.kind==='possible-fall'&&e.t<10000));
  for(const controls of [
   floorRows.map(r=>({...r,zone:'bed'})),
   floorRows.map(r=>({...r,height:6})),
   floorRows.map(r=>({...r,a:[0,0,0],b:[0,0,0],ranges:[null,null]})),
   floorRows.filter(r=>r.t>=16000)
  ])assert(!floorReplay(controls).events.some(e=>e.kind==='possible-fall'));
  console.log('PASS reported descent with shifting radar returns, low seated ending, bed, height and radar controls.');
}else console.log('Optional recorded floor replay skipped. Set ROOMSCOPE_DESCENT_FIXTURE for a private trace.');
// A full-height contact from a different position, received about once per
// second, used to reset the two-second recovery timer on every observation.
const slowLive=[[5,2.8,4.6,1.27,1.8],[1009,2.9,4.1,1.285,1.83],[2018,3.08,4.46,1.225,1.87]];
function slowReturn(interval,adjust={}){
 const w=replay(missing);
 for(const [t,x,y,ra,rb] of slowLive){
   const time=12500+t*interval;
   if(t)w.update({t:time-180,ok:false,waiting:true});
   w.update({...row(time,y),x,height:6,ranges:[ra,rb],...adjust});
 }
 return w;
}
assert.equal(slowReturn(1).state,'reacquired');
assert.notEqual(slowReturn(2).state,'reacquired');
assert.notEqual(slowReturn(1,{y:6.7,height:2}).state,'reacquired');
assert.notEqual(slowReturn(1,{ranges:[null,null]}).state,'reacquired');
console.log('PASS measured slow return cadence, prolonged gap, low thermal shape and absent radar.');
// A downward-looking thermal edge at the door followed by an unmoving background echo.
const doorEdge=new Watch(1.5,marker);
for(const r of lost)doorEdge.update({...r,ranges:marker});
assert(!doorEdge.events.some(e=>e.kind==='possible-fall'));
