const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const ui='../outputs/RoomScope-WiFi/',pi='../outputs/RoomScope-Pi/pi/';
const RoomPlan=require(ui+'room-plan.js'),StaffCalibration=require(ui+'staff-calibration.js');
let room=RoomPlan.legacy([3.04,2.438,1.219,1.8]),page='overview',now=1000;
const cells={},node=k=>cells[k]??={textContent:'',hidden:true};
const guide={
  get:node,render(){node('[data-title]').textContent=this.run?'Leave the room':'Teach RoomScope this room'},
  refreshKey(){}, async action(){if(!this.run)this.run=new StaffCalibration.Run(now);else this.run.retry(now)}
};
node('[data-pause]').click=()=>guide.run.interrupt('Paused');
node('[data-cancel]').click=()=>{guide.run=null};
const fields=Object.fromEntries(['width','depth',...RoomPlan.ids.flatMap(id=>[id+'wall',id+'offset'])].map(k=>[k,{}]));
const careUi=new Proxy({form:{elements:fields,oninput(){}}},{get:(obj,k)=>obj[k]||node(k)});
const elems={care:{ui:careUi,navigate:p=>{page=p},latest:{sensors:{frame:null}}},lab:{buffer:[],ui:{why:node('why')}},map:{toDataURL:()=>''}};
let cmd=null,view,phoneOpen=true;
const timers={},context={staffGuide:guide,plan:()=>room,profileKey:()=>RoomPlan.key(room),RoomPlan,pilot:{},
 installPlan:p=>{room=p;return ''},el:k=>elems[k],stations:[],demo:false,performance:{now:()=>now},
 AbortSignal,setTimeout:(fn,ms)=>{timers[ms]=fn},fetch:async(url,opt)=>{
  if(url==='/api/frames')return {ok:true,json:async()=>({})};
  view=JSON.parse(opt.body);
  return {ok:true,json:async()=>({command:cmd,setupOpen:phoneOpen})};
 }};
const wireless=fs.readFileSync(require.resolve(pi+'wireless.js'),'utf8');
const html=fs.readFileSync(require.resolve(pi+'setup.html'),'utf8');
new vm.Script(html.split('<script>').at(-1).split('</script>')[0]);
async function send(action,extra={}){
 cmd={action,id:String(++now),version:view.setup.version,...extra};
 await timers[850]();cmd=null;await timers[850]();return view.setupAck.error;
}
(async()=>{
 await vm.runInNewContext(wireless,context);await new Promise(r=>setImmediate(r));
 assert.equal(view.setup.plan.width,3.04);
 const changed={...room,width:3.22};
 assert.equal(await send('save',{plan:changed}),'');assert.equal(view.setup.plan.width,3.22);assert.equal(fields.width.value,3.22);
 assert.match(await send('save',{plan:{...room,width:-1}}),/width/);assert.equal(room.width,3.22);
 assert.equal(await send('start'),'');assert.equal(page,'setup');assert.equal(view.setup.phase,'prepare');
 assert.equal(await send('pause'),'');assert.equal(view.setup.phase,'retry');
 assert.equal(await send('retry'),'');assert.equal(view.setup.phase,'prepare');
 phoneOpen=false;now+=11000;await timers[850]();assert.equal(view.setup.phase,'retry');
 assert.match(await send('start'),/unavailable/);
 assert.equal(await send('cancel'),'');assert.equal(view.setup.phase,'idle');assert.equal(page,'overview');
 assert.match(await send('start',{version:'outdated'}),/changed/);
 console.log('PASS Pi publisher setup snapshot, layout validation, start, pause, retry, disconnected phone, cancel and stale commands.');
})().catch(e=>{console.error(e);process.exitCode=1});
