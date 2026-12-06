const assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs');
const root='../outputs/RoomScope-WiFi/', store=new Map(), controls={};
let now=0;
const context=vm.createContext({document:{hidden:false,createElement:()=>({querySelector:k=>controls[k]??={}})},
 performance:{now:()=>now},RoomPlan:{key:()=> 'room'},RoomSafety:require(root+'safety.js'),
 localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}});
vm.runInContext(fs.readFileSync(require.resolve(root+'tracking-check.js'),'utf8'),context);
const Panel=vm.runInContext('TrackingCheckPanel',context),panel=new Panel({page:'setup',querySelector:()=>({append(){}})});
const background=Array(64).fill(80);
function trial(label,y,radar=true,turn=0){
 panel.action.value='posture-'+label;panel.start.onclick();const begin=now;
 for(let i=0;i<=200;i++){
  now=begin+i*250;
  const q=background.slice();if(y!==null)for(let x=2;x<=4;x++)q[8*y+x]+=16;
  const a=radar?[2,0,110]:[0,0,0],b=[0,0,0];
  panel.tick({now,stations:[{t:now},{t:now}],background,plan:null,turn,paused:false},[{seq:i,boot:1},{seq:i,boot:2},null],{q,a,b});
 }
 assert.equal(panel.last.rows.length,81);return panel.last.result.signal;
}
assert.equal(trial('floor',null),'inconclusive');assert.equal(store.size,0);
assert.equal(trial('floor',6),'saved');assert.equal(trial('chair',3),'saved');
assert.equal(trial('check',6),'incomplete');assert.equal(trial('empty',3),'inconclusive');
assert.equal(trial('empty',null,false),'saved');
const frozen=[...store.values()][0];
assert.equal(trial('check',6),'floor-like');assert.equal(trial('check',3),'chair-like');
assert.equal(trial('check',0),'inconclusive');assert.equal(trial('check',null),'inconclusive');
assert.equal(trial('check',6,true,1),'incomplete');assert.equal([...store.values()][0],frozen);
console.log('PASS guided capture, reference persistence, independent checks, out-of-view, empty controls and layout isolation.');
