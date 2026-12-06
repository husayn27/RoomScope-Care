const fs=require('node:fs'),model=require('../outputs/RoomScope-WiFi/partial.js');
function evaluate(trials){
  const output={};
  for(let bits=1;bits<16;bits++){
    const mask=model.keys.filter((_,i)=>bits&(1<<i));let total=0,correct=0,accepted=0;
    for(const round of new Set(trials.map(t=>t.round))){
      const trained=model.train(trials.filter(t=>t.round!==round));
      for(const t of trials.filter(t=>t.round===round))for(const rows of model.windows(t)){
        const r=model.predict(trained,rows,mask);total++;
        if(r&&r.confidence>=.52){accepted++;correct+=Number(t.label===r.label)}
      }
    }
    output[mask.join('+')]={correct,total,accepted};
  }
  return output;
}
if(require.main===module){
  const p=JSON.parse(fs.readFileSync(process.argv[2])),rounds=p.models.find(m=>m.key===p.layout).value.rounds;
  console.log(JSON.stringify(evaluate(p.trials.filter(t=>t.layout===p.layout&&rounds.includes(t.round)&&t.split!=='prospective')),null,2));
}
module.exports=evaluate;
