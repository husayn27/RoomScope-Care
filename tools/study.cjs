const fs=require('node:fs'),model=require('../outputs/RoomScope-WiFi/partial.js');
function load(files){
  const unique=new Set(),trials=[];
  for(const file of files){
    const input=JSON.parse(fs.readFileSync(file));
    const active=input.models?.find(m=>m.key===input.layout)?.value;
    for(const original of (input.trials||[input])){
      const t={...original},id=t.id||JSON.stringify([t.layout,t.round,t.startedAt,t.label]);
      if(unique.has(id))throw Error('Duplicate recording '+id);
      unique.add(id);
      t.id=id;t.split??=active?.rounds.includes(t.round)?'development':active?'prospective':null;
      if(!['development','prospective'].includes(t.split))throw Error('Declare development or prospective for '+id);
      if(!Array.isArray(t.rows)||!Number.isInteger(t.label)||t.label<0||t.label>=7)continue;
      trials.push(t);
    }
  }
  return trials;
}
function score(train,test){
  if(!train.length||!test.length)return null;
  const ids=new Set(train.map(t=>t.id));
  if(test.some(t=>ids.has(t.id))||train.some(t=>t.split==='prospective'))throw Error('Recording split overlap');
  const m=model.train(train),matrix=Array.from({length:7},()=>Array(8).fill(0));
  let correct=0,total=0;
  for(const t of test)for(const rows of model.windows(t)){
    const p=model.predict(m,rows),pred=p&&p.confidence>=.52?p.label:7;
    matrix[t.label][pred]++;correct+=Number(pred===t.label);total++;
  }
  return {correct,total,matrix};
}
function grouped(trials,key){
  const dev=trials.filter(t=>t.split==='development'&&t[key]!=null&&t[key]!=='');
  const groups=[...new Set(dev.map(t=>t[key]))];
  if(groups.length<2)return null;
  return groups.map(group=>({group,...score(dev.filter(t=>t[key]!==group),dev.filter(t=>t[key]===group))}));
}
function curve(trials){
  const results=[];
  for(const room of new Set(trials.filter(t=>t.room).map(t=>t.room))){
    const base=trials.filter(t=>t.room&&t.room!==room&&t.split==='development');
    const target=trials.filter(t=>t.room===room&&t.split==='development');
    const test=trials.filter(t=>t.room===room&&t.split==='prospective');
    const classes=[...new Set(test.map(t=>t.label))];
    for(const n of [0,1,2,5,10]){
      const add=classes.flatMap(k=>target.filter(t=>t.label===k).slice(0,n));
      const usable=base.length&&test.length&&add.length===n*classes.length;
      results.push({room,n,result:usable?score([...base,...add],test):null});
    }
  }
  return results;
}
if(require.main===module){
  const t=load(process.argv.slice(2));
  console.log(JSON.stringify({development:Object.fromEntries(['round','room','participant'].map(k=>[k,grouped(t,k)])),
    prospective:score(t.filter(x=>x.split==='development'),t.filter(x=>x.split==='prospective')),calibration:curve(t)},null,2));
}
module.exports={load,score,grouped,curve};
