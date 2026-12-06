// Replay a frozen model. No simulation output is ever persisted into a room profile.
const fs=require('node:fs');
const folder='../outputs/RoomScope-WiFi/';
const engine=require(folder+'fusion-model.js')(),coverage=require(folder+'coverage.js'),geometry=require(folder+'room-plan.js');
function fromKey(key){
  const k=JSON.parse(key);
  const plan=k[0]==='room-v2'?{width:k[1],depth:k[2],...Object.fromEntries(['A','B','C'].map((id,i)=>[id,{wall:k[3+i*2],offset:k[4+i*2]}]))}:geometry.legacy(k.slice(1),k[0]);
  if(geometry.error(plan))throw Error('Invalid profile layout');
  return plan;
}
function resize(plan,width,depth){
  const scaled={width,depth};
  for(const id of geometry.ids){
    const s=plan[id],horizontal=['top','bottom'].includes(s.wall);
    scaled[id]={wall:s.wall,offset:s.offset*(horizontal?width/plan.width:depth/plan.depth)};
  }
  return scaled;
}
function thermal(q,shift,contrast){
  const ambient=q.slice().sort((a,b)=>a-b)[31];
  return q.map((_,i)=>{
    const x=i%8-shift;
    return x<0||x>7?ambient:Math.round(ambient+(q[(i>>3)*8+x]-ambient)*contrast);
  });
}
function transform(rows,{scale=1,shift=0,contrast=1,limit}){
  let beyond=false;
  const altered=rows.map(r=>{
    const next={...r,q:thermal(r.q,shift,contrast)};
    for(const k of ['a','b']){
      const radar=r[k].slice();
      for(const bit of [1,2])if((radar[0]&bit)&&radar[bit]>0){
        const cm=Math.round(radar[bit]*scale);
        if(limit!=null&&radar[bit]*scale>limit*100)beyond=true;
        radar[bit]=cm;
      }
      next[k]=radar;
    }
    return next;
  });
  return beyond?null:altered;
}
function run(profile){
  const active=profile.models.find(m=>m.key===profile.layout)?.value;
  if(active?.version!==7)throw Error('Expected a frozen v7 room profile');
  const plan=fromKey(profile.layout);
  const scenarios={original:{},sameRoom5m:{limit:5},larger25:{scale:1.25,limit:5},larger50:{scale:1.5,limit:5},
    shiftedThermal:{shift:1,contrast:.75,limit:5},larger25AndShift:{scale:1.25,shift:1,contrast:.75,limit:5}};
  const results={};
  for(const [name,scenario] of Object.entries(scenarios)){
    const groups={};
    for(const trial of profile.trials.filter(t=>t.layout===profile.layout)){
      const split=active.rounds.includes(trial.round)?'development':'later';
      const counts=groups[split]??={clips:0,total:0,correct:0,wrong:0,abstain:0,outside:0};
      counts.clips++;
      for(let i=0;i+8<=trial.rows.length;i+=8){
        counts.total++;
        const rows=transform(trial.rows.slice(i,i+8),scenario);
        if(!rows){counts.outside++;continue}
        const id=engine.decision(engine.predict(active.model,rows));
        if(id<0)counts.abstain++;else if(id===trial.label)counts.correct++;else counts.wrong++;
      }
    }
    results[name]=groups;
  }
  const layouts=[[plan.width,plan.depth],[4,3],[5,4],[6,4]].map(([w,h])=>{
    const {farthest,rangeFits,dual,joint}=coverage.room(resize(plan,w,h));return {w,h,farthest,rangeFits,dual,joint};
  });
  return {original:{width:plan.width,depth:plan.depth},scenarios,results,layouts};
}
if(require.main===module)console.log(JSON.stringify(run(JSON.parse(fs.readFileSync(process.argv[2]))),null,2));
module.exports={run,transform,resize,fromKey};
