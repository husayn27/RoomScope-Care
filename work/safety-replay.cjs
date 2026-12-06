// Replay measured thermal/range samples without assigning unobserved falls as truth.
const assert=require('node:assert/strict'),profile=require(require('node:path').resolve(process.argv[2]));
const dir='../outputs/RoomScope-WiFi/',s=require(dir+'safety.js'),o=require(dir+'occupancy.js'),g=require(dir+'room-plan.js');
const dev=profile.trials.filter(t=>profile.models.find(m=>m.key===profile.layout).value.rounds.includes(t.round));
const ref=o.fit(dev),[swap,...dims]=JSON.parse(profile.layout),plan=g.legacy(dims,swap);
let n=0;
for(const clip of profile.trials){
  const guard=new s.FloorGuard();
  for(const row of clip.rows){
    const obs=s.observe(row,plan,{x:0,y:0,width:0,depth:0},ref.background,3);
    const risk=guard.update(row.t,obs,{floorRow:5,uncertainSeconds:20},{empty:false,uncertain:false});
    assert(!risk.floor,'Missing bed geometry assigned an outside-bed position');
    const drop=s.observe({...row,q:null},plan,null,ref.background,3);
    assert.equal(drop.heat,null);
    assert.equal(s.corroborate(true,false,null,row.a,row.b),'uncertain');n++;
  }
}
console.log('PASS',n,'recorded sensor samples with absent bed geometry and thermal dropout');
