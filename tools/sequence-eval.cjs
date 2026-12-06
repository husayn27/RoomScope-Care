const fs=require('node:fs'),study=require('./study.cjs'),base=require('../outputs/RoomScope-WiFi/partial.js'),tm=require('../outputs/RoomScope-WiFi/temporal.js');
function emissions(train,test){
  const model=base.train(train);const result=[];
  for(const t of test){
    let sequence=null;
    for(let i=0;i+8<=t.rows.length;i++){
      const rows=t.rows.slice(i,i+8),valid=base.windows({rows}).length,fit=valid&&base.predict(model,rows);
      if(!fit){sequence=null;continue}
      if(!sequence){sequence={label:t.label,probabilities:[],times:[]};result.push(sequence)}
      sequence.probabilities.push(fit.probabilities);sequence.times.push(rows.at(-1).t??500*(i+7));
    }
  }
  return result;
}
function crossfit(train){
  return [...new Set(train.map(t=>t.round??t.session))].flatMap(group=>emissions(train.filter(t=>(t.round??t.session)!==group),train.filter(t=>(t.round??t.session)===group)));
}
function evaluate(train,test){
  const weights=tm.fit(crossfit(train)),held=emissions(train,test),metrics={};
  for(const name of ['raw','hmm','cnn']){
    let flips=0,elapsed=0,correct=0,total=0;
    for(const seq of held){const runner=new tm.Sequence();let last=null;
      seq.probabilities.forEach((p,i)=>{
        const label=name==='raw'?tm.argmax(p):runner.update(seq.times[i],p,name,weights).label;
        if(i){flips+=Number(label!==last);elapsed+=seq.times[i]-seq.times[i-1]}
        last=label;correct+=Number(label===seq.label);total++;
      });
    }
    metrics[name]={flips,observedSeconds:elapsed/1000,flipsPerMinute:elapsed?60000*flips/elapsed:null,correct,total};
  }
  return {metrics,weights};
}
if(require.main===module){
  const [output,...files]=process.argv.slice(2),t=study.load(files);
  const res=evaluate(t.filter(x=>x.split==='development'),t.filter(x=>x.split==='prospective'));
  if(res.weights)fs.writeFileSync(output,JSON.stringify({schema:'roomscope-sequence-1',weights:res.weights}));
  console.log(JSON.stringify(res.metrics));
}
module.exports={evaluate,crossfit,emissions};
