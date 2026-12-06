const assert = require('node:assert/strict');
const dir = '../outputs/RoomScope-WiFi/';
const loss = require(dir + 'thermal-loss.js');
const safety = require(dir + 'safety.js');
const {Engine} = require(dir + 'alerts.js');
const door = [2.8, 1.2];
const anchor = [1.65, 2.25];
const bg = Array(64).fill(90);

function observation(y, ranges, moving, extra={}) {
  const pixels = bg.slice();
  if(y!==null) for(let x=2;x<=4;x++) pixels[y*8+x]+=12;
  const radar = r=>r===null?[0,0,0]:moving?[1,Math.round(r*100),0]:[2,0,Math.round(r*100)];
  const row = {q:pixels,a:radar(ranges[0]),b:radar(ranges[1])};
  return {...safety.observe(row,null,null,bg,0),clear:row.a[0]===0&&row.b[0]===0,bedside:false,...extra};
}

function run({drop=false,approach=false,clear=false,bed=false,bedside=false,interruption=false,reverse=false}={}) {
  const watch = new loss.Watch();
  const results=[];
  let t=0;
  for(let i=0;i<8;i++,t+=250){
    const step=reverse?7-i:i;
    const ranges=approach?anchor.map((r,k)=>r+(door[k]-r)*step/7):anchor;
    watch.update(t,observation(drop&&i>=5?5:2,ranges,true,{zone:bed?'bed':'outside'}),door);
  }
  if(interruption)watch.update(t-10,null,door);
  for(let i=0;i<28;i++,t+=250){
    const ranges=clear?[null,null]:approach?door:anchor;
    results.push(watch.update(t,observation(null,ranges,false,{bedside}),door)?.kind);
  }
  return {watch,results,t};
}
const calibrations=Array.from({length:12},(_,i)=>({t:i*250,r:door}));
assert.deepEqual(loss.doorway(calibrations),door);
assert.equal(loss.doorway(calibrations.slice(0,6)),null);
assert.equal(loss.doorway([...calibrations,{t:5000,r:door}]),null);
assert.equal(loss.doorway([...calibrations,{t:3000,r:anchor}]),null);
const fall=run({drop:true});
assert.equal(fall.results.at(-1),'fall');
assert.equal(fall.results[0],'pending');
assert.equal(run({approach:true,clear:true}).results.at(-1),'exit');
assert.equal(run({approach:true,reverse:true,clear:true}).results.at(-1),'unknown');
assert.equal(run({drop:true,approach:true}).results.at(-1),'fall');
assert.equal(run({clear:true}).results.at(-1),'unknown');
assert.equal(run({drop:true,bed:true}).results.at(-1),'unknown');
assert.equal(run({approach:true,clear:true,bedside:true}).results.at(-1),'unknown');
assert(run({drop:true,interruption:true}).results.every(x=>x===undefined));
const held=run();
assert.equal(held.results.at(-1),'unknown');
assert.equal(held.watch.update(held.t,observation(2,anchor,false),door),null);
const duplicate=new loss.Watch();
for(let i=0;i<20;i++)duplicate.update(0,observation(5,anchor,true),door);
assert.equal(duplicate.update(100,observation(null,anchor,false),door),null);
for(const extra of [{visitor:true},{heat:null},{shapes:[{},{}]}]){
  assert.equal(fall.watch.update(++fall.t,observation(null,anchor,false,extra),door),null);
}
const engine=new Engine(),settings={repeatSeconds:60,offlineSeconds:0};
const flags={fall:true,lossFall:true,online:{B:false},detail:['synthetic'],floor:true};
assert.deepEqual(engine.update(1000,flags,settings,true).map(e=>e.key),['Possible fall']);
assert.equal(engine.update(1250,flags,settings,true).length,0);
engine.update(1500,{online:{}},settings,true);
assert(engine.open['Possible fall']);
assert(engine.respond('Possible fall','acknowledged','Test',1600));
console.log('PASS doorway calibration, descent vs exit, bed, conflicting presence, reacquisition, interruption and latched alert checks');

if(process.argv[2]){
  const profile=require(require('node:path').resolve(process.argv[2]));
  const model=profile.models.find(m=>m.key===profile.layout).value;
  const occupancy=require(dir+'occupancy.js');
  const ref=occupancy.fit(profile.trials.filter(t=>model.rounds.includes(t.round)));
  const clips={},counts={};
  let frames=0;
  for(const trial of profile.trials){
    const watch=new loss.Watch(),seen=new Set();
    for(const row of trial.rows){
      const obs=safety.observe(row,null,null,ref.background,3);
      const out=watch.update(row.t,row.a&&row.b?{...obs,clear:row.a[0]===0&&row.b[0]===0,bedside:row.c?.[0]===1}:null,null);
      if(out)seen.add(out.kind);
      frames++;
    }
    for(const k of seen)counts[k]=(counts[k]||0)+1;
    clips[trial.label]=(clips[trial.label]||0)+1;
  }
  console.log('Thermal-loss archive replay (doorway unmarked)',JSON.stringify({frames,clips,clipsWithOutcome:counts}));
}

// Drive the same panel entry points as the 160 ms caregiver tick with distinct board packets.
{
  const fs=require('node:fs'),vm=require('node:vm');
  const fields={},store=new Map();
  const box={querySelector:key=>(fields[key]??={})};
  let now=0;
  const context=vm.createContext({
    document:{createElement:()=>box},performance:{now:()=>now},RoomSafety:safety,
    RoomPlan:{key:()=> 'test-layout'},
    localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}
  });
  vm.runInContext(fs.readFileSync(require.resolve(dir+'thermal-loss.js'),'utf8'),context);
  const Panel=vm.runInContext('ThermalLossPanel',context);
  const panel=new Panel({querySelector:()=>({append(){}})});
  const field=k=>fields['[data-'+k+']'];
  const stations=[{t:0},{t:0},{}];
  function tick(i,y,r,turn=0) {
    now=i*250;
    const q=bg.slice();
    if(y!=null)for(let x=2;x<5;x++)q[8*y+x]+=12;
    const a=r?[1,Math.round(r[0]*100),0]:[0,0,0],b=r?[1,Math.round(r[1]*100),0]:[0,0,0];
    stations[0].t=stations[1].t=now;
    return panel.update({now,turn,plan:null,bed:null,stations,background:bg},
      [{seq:i,boot:1,radar:a},{seq:i,boot:2,radar:b},null],{a,b,q});
  }
  tick(0,2,door);
  assert.equal(field('arm').disabled,true);
  field('learn').onclick();
  for(let i=1;i<=51;i++)tick(i,2,door);
  assert.equal(field('arm').disabled,false);
  assert.equal(panel.config.on,false);
  field('test').onclick();
  for(let i=52;i<=172;i++){
    const j=Math.min(1,Math.max(0,(i-74)/8));
    const r=anchor.map((v,k)=>v+j*(door[k]-v));
    assert.equal(tick(i,i<84?2:null,i<84?r:null),null);
  }
  assert.match(field('test-status').textContent,/Exit signature observed/);
  field('arm').checked=true;field('arm').onchange();tick(173,2,anchor);
  assert.equal(field('test').disabled,true);
  tick(174,2,anchor,1);
  assert.equal(field('arm').checked,false);
  const downloads=[];
  context.savePilotFile=(name,data)=>downloads.push({name,data});
  panel.ui('action').value='exit';
  field('record').onclick();
  for(let i=175;i<=254;i++)assert.equal(tick(i,i<200?2:null,i<200?anchor:null,1),null);
  assert.equal(panel.exported.rows.length,80);
  assert.equal(panel.exported.enabled,false);
  assert.equal(panel.exported.action,'exit');
  assert.equal(panel.exported.rows[0].q.length,64);
  assert(panel.exported.rows.some(r=>r.evidence?.outcome==='unknown'));
  assert.match(field('progress').textContent,/without a qualifying downward trace/);
  field('export').onclick();
  assert.equal(downloads[0].data,panel.exported);
  assert.match(downloads[0].name,/^RoomScope-sensor-check-/);
  console.log('PASS opt-in labeled trace export, raw sensors and shadow rule outcomes');
  console.log('PASS operator flow, saved doorway, non-alerting rehearsal and rotation-scoped opt-in');
}
