const assert=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm');
const base=__dirname+'/../outputs/RoomScope-WiFi/',P=require(base+'room-plan.js');
const legacy=P.legacy([3.04,2.438,1.219,1.8]);assert.equal(P.key(legacy),'[true,3.04,2.438,1.219,1.8]');
let plan={width:5,depth:4,A:{wall:'bottom',offset:.8},B:{wall:'left',offset:1.5},C:{wall:'top',offset:3}};
const script=fs.readFileSync(base+'WiFiTrial.html','utf8').split('<script>').pop().split('</script>')[0];
new vm.Script(script);
const solver=script.slice(script.indexOf('function intersections('),script.indexOf('// Each radar sends'));
const range=script.slice(script.indexOf('function farthestRange('),script.indexOf('let linkSample='));
const ctx={Math,pairPoints:()=>[P.point(plan,'B'),P.point(plan,'A')]};
vm.runInNewContext(solver+range,ctx);
for(const wallA of P.walls)for(const wallB of P.walls){
  plan.A.wall=wallA;plan.B.wall=wallB;assert.equal(P.error(plan),'');
  const pos=[1.8,2.4], anchors=ctx.pairPoints(), d=anchors.map(p=>P.distance(p,pos));
  const pt=ctx.intersections(5,4,0,0,...d);assert.ok(pt.some(q=>P.distance(q,pos)<1e-7));
  assert.ok(ctx.rangeOverlap(5,4,0,0,d,()=>{})>0);
  for(const [i,a] of anchors.entries())assert.ok(ctx.farthestRange(5,4,0,0,i)>=P.distance(a,pos));
}
assert.match(P.error({...plan,B:plan.A}),/different positions/);assert.match(P.error({...plan,C:{wall:'left',offset:4.1}}),/Station C/);
let Care;vm.runInNewContext(fs.readFileSync(base+'care.js','utf8'),{HTMLElement:class{},customElements:{define:(_,c)=>Care=c}});
const care=new Care(),sample=(label,week=6)=>({label,round:week,pretraining:{trainedThrough:5,version:4,predictions:[label,label,-1],controls:{Bedside:[label,-1,-1]},thermal:[label,label,label]}});
const data=[sample(0),sample(1),sample(1,7),sample(0,5)];const rows=care.forwardRows({trials:data});
assert.equal(rows.length,2);assert.equal(rows[0].count,2);assert.equal(rows[0].fusion,4);assert.equal(rows[0].controls.Thermal,6);assert.equal(rows[0].controls.Bedside,2);
console.log('PASS all 16 wall combinations, range bounds, localization, legacy room identity, invalid mounts and prospective scores.');
const marked=(states,marks,scenario='overlap')=>care.scoreCrossings({
  rows:states.map((paused,i)=>({t:i*500,paused})),durationMs:states.length*500,marks,scenario,pausedAtStart:false
});
const marks=[{t:500,count:2},{t:2000,count:1}];
assert.match(marked([false,false,true,true,true,false,false],marks),/Entry 0.5 s · Exit 0.5 s/);
assert.match(marked([false,false,false,false,false,false],marks),/Entry missed.*No pause in effect at exit/);
assert.match(marked([false,true,false,true,true,false,false],marks),/2 unmatched tracking changes/);
assert.match(marked([false,false,false],[],'outside'),/without a false pause/);
assert.match(marked([false,true,false],[],'solo'),/False tracking pause/);
assert.match(marked([false,false,false],[]),/No doorway crossings marked/);
assert.match(care.scoreCrossings({rows:[{t:0,paused:false},{t:5000,paused:true}],durationMs:5500,marks}),/Incomplete sensor coverage/);
console.log('PASS observed doorway timing, missed and extra events, single-person controls and telemetry gaps.');

const bedsideStates=[false,true,true,false,true,true,false,false];
const bedsideRun={rows:bedsideStates.map((paused,i)=>({t:i*500,paused})),durationMs:4000,
  marks:[{t:500,count:2},{t:3000,count:1}],chairMarks:[{t:1000,seated:true},{t:2000,seated:false}],
  pausedAtStart:false,scenario:'bedChair'};
assert.match(care.scoreCrossings(bedsideRun),/While visitor seated: tracking paused on 1 of 2 reports/);
const shown={},write=(k,v)=>shown[k]=v;
const state={now:1000,bedsideConfirmed:true,sensors:{ui:{hr:{textContent:'81'},br:{textContent:'15'}},lastRates:{heart:{t:900},breath:{t:900}}}};
const tick=(activity='Sitting upright',live=3)=>care.showVitals(state,activity,live,write);
tick();assert.equal(shown.hr,'—');
state.now=1200;state.sensors.lastRates={heart:{t:1100},breath:{t:1100}};tick();
assert.equal(shown.hr,'81');assert.equal(shown.br,'15');
for(const [field,val,activity,live] of [['bedsideConfirmed',false],['paused',true],['empty',true],['demo',true],['bedsideConfirmed',true,'Walking'],['bedsideConfirmed',true,'Sitting upright',2]]){
  const prev=state[field];state[field]=val;tick(activity,live);assert.equal(shown.hr,'—');assert.equal(shown.br,'—');state[field]=prev;
}
state.now=1350;tick();assert.equal(shown.hr,'—');assert.doesNotMatch(shown.hrAge,/81/);
console.log('PASS caregiver vitals require a fresh estimate after independent presence confirmation.');
state.now=2000;tick();
state.now=2200;state.sensors.lastRates.heart={t:2150};tick();
state.sensors.ui.hr.textContent='—';
for(state.now=2400;state.now<12150;state.now+=250){
  tick();assert.equal(shown.hr,'81');assert.match(shown.hrAge,/Last reading/);
}
state.now+=1;tick();assert.equal(shown.hr,'—');
state.now+=100;state.sensors.ui.hr.textContent='76';state.sensors.lastRates.heart={t:state.now};tick();
state.now+=100;state.sensors.ui.hr.textContent='—';state.sensors.bedsideStable=false;
state.sensors.bedsideReason='Movement detected';tick();assert.equal(shown.hr,'—');assert.equal(shown.hrAge,'Movement detected');
state.now+=100;state.sensors.bedsideStable=true;tick();assert.equal(shown.hr,'—');
console.log('PASS historical bedside estimate expires at acquisition time and clears on movement.');
const rawContext=vm.createContext({PilotVitals:require(base+'pilot-vitals.js'),RoomPlan:P,localStorage:{getItem:()=>null}});
vm.runInContext(fs.readFileSync(base+'safety-panel.js','utf8'),rawContext);
const panel=Object.create(vm.runInContext('SafetyPanel.prototype',rawContext));
const ui=Object.fromEntries(['hr','br','hrAge','brAge','activity'].map(k=>[k,{style:{}}]));
Object.assign(panel,{tools:{},bedsideStatus:{},care:{ui},settings:{vitals:true,heartMin:60,heartMax:100,breathMin:10,breathMax:25},trackingCheck:{tick(){}}});
const v={online:true,mode:2,presence:1,motion:1,heartRaw:107,heartRawAge:0,breathRaw:14,breathRawAge:0};
function rawTick(t,bedside=true){
  panel.tick({now:t,bedside,plan:legacy,lab:{},stations:[{},{},{port:true,t,sensorFrame:{boot:1,vitals:v}}]});
}
rawTick(1000);assert.equal(ui.hr.textContent,'107');assert.equal(panel.vitalStates.heart.state,'abnormal');
v.heartRaw=-1;rawTick(1500);assert.equal(ui.hr.textContent,'107');assert.match(ui.hrAge.textContent,/Last reading/);
assert.equal(panel.vitalStates.heart.state,'missing');assert.equal(ui.br.textContent,'14');
v.heartRaw=225;rawTick(1700);assert.equal(ui.hr.textContent,'—');assert.equal(panel.vitalStates.heart.state,'implausible');
v.heartRaw=-1;rawTick(1800);assert.equal(ui.hr.textContent,'—');
v.heartRaw=90;rawTick(1900,false);rawTick(2000);v.heartRaw=-1;rawTick(2100,false);
assert.equal(ui.hr.textContent,'—');
console.log('PASS raw bedside readings, historical display, fresh abnormal evidence, implausible sample and loss of attribution.');
const timedCare=new Care();
const isolated={...state,now:5000,radarsStill:true,bedsideSince:4900,sensors:{bedsideStable:true,heartBoot:1,ui:{hr:{textContent:'77'},br:{textContent:'—'}},lastRates:{heart:{t:4940}}}};
const drawVitals=(activity='Uncertain')=>timedCare.showVitals(isolated,activity,3,write);
drawVitals();assert.equal(shown.hr,'77');assert.equal(shown.br,'—');
isolated.now=5150;isolated.sensors.ui.hr.textContent='—';drawVitals();assert.match(shown.hrAge,/Last reading/);
isolated.now=5240;isolated.bedsideSince=5200;drawVitals();assert.equal(shown.hr,'—');
isolated.sensors.lastRates.heart.t=5290;isolated.sensors.ui.hr.textContent='78';isolated.now=5300;
drawVitals('Walking');assert.equal(shown.hr,'—');
isolated.now=5400;drawVitals();assert.equal(shown.hr,'—');
isolated.now=5500;isolated.sensors.lastRates.heart.t=5450;drawVitals();assert.equal(shown.hr,'78');
isolated.radarsStill=false;drawVitals();assert.equal(shown.hr,'—');
isolated.sensors.bedsideStable=false;isolated.sensors.bedsideReason='No bedside presence';drawVitals('Sitting upright');
assert.equal(shown.hr,'—');assert.match(shown.hrAge,/Station C sees no person/);
console.log('PASS confirmed sample before repaint, uncertain posture with two still radars, contact loss between paints, movement and absent C target.');
