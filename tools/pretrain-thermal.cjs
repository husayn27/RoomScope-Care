// CLI opt-in; only the thermal branch consumes these examples.
const fs=require('node:fs'),engine=require('../outputs/RoomScope-WiFi/fusion-model.js')(),partial=require('../outputs/RoomScope-WiFi/partial.js'),study=require('./study.cjs');
function examples(trials){
  return trials.flatMap(t=>partial.windows(t).map(win=>({label:t.label,e:engine.encode(win.map(r=>({
    q:r.q,a:[0,0,0],b:[0,0,0],c:[-1,-1,-1,-1],w:null
  })))})));
}
function run(source,trials){
  const pretrained=engine.fitThermal(examples(source));
  const dev=trials.filter(t=>t.split==='development'&&t.label<5),held=examples(trials.filter(t=>t.split==='prospective'&&t.label<5));
  const score=m=>{if(!m||!held.length)return null;let correct=0;
    for(const t of trials.filter(t=>t.split==='prospective'&&t.label<5))for(const rows of partial.windows(t)){
      const p=engine.predict(m,rows.map(r=>({q:r.q,a:[0,0,0],b:[0,0,0],c:[-1,-1,-1,-1],w:null})));
      correct+=Number(engine.decision(p)===t.label);
    }
    return {correct,total:held.length};
  };
  return [0,1,2,5,10].map(n=>{
    const clips=Array.from({length:5},(_,k)=>dev.filter(t=>t.label===k).slice(0,n)).flat();
    if(clips.length!==5*n)return {n,available:false};
    const x=examples(clips);
    return {n,fromScratch:n?score(engine.fitThermal(x)):null,pretrained:score(n?engine.fitThermal(x,pretrained):pretrained)};
  });
}
if(require.main===module){
  const [source,...files]=process.argv.slice(2);console.log(JSON.stringify(run(JSON.parse(fs.readFileSync(source)),study.load(files)),null,2));
}
module.exports={examples,run};
