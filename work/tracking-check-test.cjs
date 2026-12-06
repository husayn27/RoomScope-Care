const assert=require('node:assert/strict');
const fs=require('node:fs');
const ui='../outputs/RoomScope-WiFi/';
const {summarize}=require(ui+'tracking-check.js');
function run(tail,transition=()=>({})){
  return Array.from({length:81},(_,i)=>{
    const t=i*250;
    return {t,ok:true,x:3,y:2,radar:[true,true],...(t>=7500?tail:transition(t))};
  });
}
assert.equal(summarize(run({y:4})).signal,'lower');
assert.equal(summarize(run({y:null,radar:[false,true]})).signal,'radar-only');
assert.equal(summarize(run({y:null,radar:[false,false]})).signal,'cleared');
assert.equal(summarize(run({y:null,radar:[false,false],bedside:1})).signal,'inconclusive');
assert.equal(summarize(run({y:4,ok:false})).signal,'inconclusive');
assert.equal(summarize(run({y:4,paused:true})).signal,'inconclusive');
assert.equal(summarize(run({y:4,changed:true})).signal,'inconclusive');
assert.equal(summarize(run({y:4,multiple:true})).signal,'inconclusive');
assert.equal(summarize(run({y:null,radar:[true,false]},t=>t>=7000?{y:5}:{})).descent,true);
assert.equal(summarize(run({y:null,radar:[true,false]},t=>t===7250?{y:5}:{})).descent,false);
assert.equal(summarize(run({y:null,radar:[true,false]},t=>t>=7000?{y:5,x:6}:{})).descent,false);
const {Engine}=require(ui+'alerts.js');
const open=Object.fromEntries(['Possible fall','C offline'].map(key=>[key,{key}]));
const engine=new Engine({open,events:[]});
assert(engine.retireDashboardAlerts(1000));
assert(!engine.retireDashboardAlerts(1001));
assert.deepEqual(Object.keys(engine.open),['C offline']);
assert.equal(engine.events[0].type,'monitor-retired');
const page=fs.readFileSync(require.resolve(ui+'WiFiTrial.html'),'utf8');
assert(!/thermal-loss\.js|id="fallMode"|id="fallState"/.test(page));
assert(page.includes('src="tracking-check.js"'));
console.log('PASS tracking outcomes, disagreement, gaps, descent, archived alerts and dashboard entry point.');
// Exercise the same panel called by the real dashboard, including export and interruption.
{
  const vm=require('node:vm'), controls={}, downloads=[];
  let now=0;
  const view={page:'setup',querySelector:()=>({append(){}})};
  const el={querySelector:key=>(controls[key]??={})};
  const ctx=vm.createContext({document:{hidden:false,createElement:()=>el},performance:{now:()=>now},
    RoomPlan:{key:()=> 'room'},RoomSafety:require(ui+'safety.js'),savePilotFile:(key,data)=>downloads.push(data)});
  vm.runInContext(fs.readFileSync(require.resolve(ui+'tracking-check.js'),'utf8'),ctx);
  const Panel=vm.runInContext('TrackingCheckPanel',ctx),panel=new Panel(view);
  panel.example.onclick();assert.match(controls['[data-example-result]'].textContent,/Synthetic example.*Possible fall pattern/);
  panel.action.value='exit';panel.start.onclick();
  const background=Array(64).fill(80);
  for(let i=0;i<=80;i++){
    now=i*250;
    const q=background.slice(),r=i<32?[1,150,0]:[0,0,0];
    if(i<32)for(let k=0;k<4;k++)q[17+k]+=16;
    panel.tick({now,stations:[{t:now},{t:now}],background,plan:null,turn:0,paused:false},
      [{seq:i,boot:1},{seq:i,boot:2},null],{q,a:r,b:r});
  }
  assert.equal(panel.last.result.signal,'cleared');
  assert.equal(panel.last.rows.length,81);
  panel.save.onclick();
  assert.equal(downloads[0],panel.last);
  // Run actual 8x8 frames and radar packets through both the guided trial and video trace writer.
  function transfer(endY,change={}){
    view.page='setup';view.startTime=now;view.sensorClip={rows:[]};
    panel.action.value='transfer';panel.start.onclick();
    for(let i=0;i<=80;i++){
      const t=i*250;now=view.startTime+t;
      const q=background.slice(),y=t<5250?4:t<10000?2:endY;
      if(y!=null)for(let k=0;k<3;k++)q[8*y+2+k]+=16;
      let a=t>=9500&&t<=10250?[1,153,0]:[2,0,150], b=[0,0,0];
      const observation={q,a,b};
      if(change.gap&&i===40)observation.q=null;
      panel.tick({now,stations:[{t:now},{t:now}],background,plan:null,turn:0,paused:false},
        [{seq:i,boot:1},{seq:i,boot:2},null],observation);
    }
    assert.equal(view.sensorClip.rows.length,panel.last.rows.length);
    assert.equal(panel.last.result.signal,require(ui+'tracking-check.js').assessTransfer(view.sensorClip.rows).signal);
    return panel.last.result;
  }
  assert.equal(transfer(4).signal,'chair-return');
  assert.equal(transfer(null).signal,'inconclusive');
  assert.equal(transfer(6,{gap:true}).signal,'inconclusive');
  const synthetic=transfer(6);
  assert.equal(synthetic.signal,'possible-fall');
  assert.equal(synthetic.eventMs,10000);
  view.sensorClip=null;
  panel.start.onclick();view.page='overview';
  panel.tick({now,stations:[{},{}],turn:0},[],{});
  assert.equal(panel.last.result.signal,'interrupted');
  assert.equal(panel.start.disabled,false);
  console.log('PASS dashboard tracking check start, exit, completion, saved trace and interruption.');
}
if(process.argv[2]){
  const profile=require(require('node:path').resolve(process.argv[2]));
  const model=profile.models.find(m=>m.key===profile.layout).value;
  const ref=require(ui+'occupancy.js').fit(profile.trials.filter(t=>model.rounds.includes(t.round)));
  const safety=require(ui+'safety.js'),counts={};
  for(const trial of profile.trials){
    const rows=trial.rows.map(r=>{
      const o=safety.observe(r,null,null,ref.background,3);
      return {t:r.t-trial.rows[0].t,ok:o.heat!==null&&!!r.a&&!!r.b,x:o.shapes[0]?.x??null,y:o.shapes[0]?.y??null,
        multiple:o.shapes.length>1,radar:[r.a,r.b].map(s=>s?!!s[0]:null),bedside:r.c?.[0]};
    });
    const {signal}=summarize(rows,rows.at(-1).t);counts[signal]=(counts[signal]||0)+1;
  }
  console.log('Historical activity clips (shortened trials, no exit or descent ground truth):',counts);
}
