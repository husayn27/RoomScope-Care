const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const html=fs.readFileSync(require.resolve('../outputs/RoomScope-Pi/pi/phone.html'),'utf8');
const script=html.split('<script>')[1].split('</script>')[0];
const storage=new Map();
let data={alert:'Station offline',online:'A B',watch:{id:'1-check',message:'Check the room'}},online=true;
function load(){
  const nodes={},context={document:{getElementById:id=>nodes[id]??={}},
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},AbortSignal,
    fetch:async()=>({ok:online,json:async()=>data}),setTimeout(){}};
  vm.createContext(context);
  return {nodes,start:()=>vm.runInContext(script,context),refresh:()=>vm.runInContext('refresh()',context)};
}
(async()=>{
  let page=load();await page.start();
  assert.equal(page.nodes.watch.hidden,false);
  page.nodes.dismiss.onclick();await page.refresh();
  assert.equal(page.nodes.watch.hidden,true);assert.equal(page.nodes.alert.hidden,false);
  page=load();await page.start();assert.equal(page.nodes.watch.hidden,true);
  data.watch.id='1-fall';await page.refresh();assert.equal(page.nodes.watch.hidden,false);
  online=false;await page.refresh();assert.match(page.nodes.watchText.textContent,/Last received/);
  page.nodes.dismiss.onclick();online=true;data.watch=null;await page.refresh();assert.equal(page.nodes.watch.hidden,true);
  data.watch={id:'2-fall',message:'New event'};await page.refresh();assert.equal(page.nodes.watchText.textContent,'New event');
  assert.equal(page.nodes.watch.hidden,false);assert.equal(page.nodes.alert.hidden,false);
  page.nodes.showWarnings.checked=false;page.nodes.showWarnings.onchange();
  assert.equal(page.nodes.watch.hidden,true);assert.equal(page.nodes.alert.hidden,false);
  page=load();await page.start();assert.equal(page.nodes.watch.hidden,true);
  page.nodes.showWarnings.checked=true;page.nodes.showWarnings.onchange();
  assert.equal(page.nodes.watch.hidden,false);
  console.log('PASS phone dismiss, reload, stale connection, new event, escalation and independent alarms.');
})().catch(err=>{console.error(err);process.exitCode=1;});
