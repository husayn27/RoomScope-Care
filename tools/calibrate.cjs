const fs=require('node:fs'),study=require('./study.cjs'),base=require('../outputs/RoomScope-WiFi/partial.js'),c=require('../outputs/RoomScope-WiFi/confidence.js');
function calibrate(trials,target){
  const dev=trials.filter(t=>t.split==='development'),prospective=trials.filter(t=>t.split==='prospective');
  const groups=[...new Set(dev.map(t=>t.round??t.session))];
  if(groups.some(g=>g==null)||groups.length<2)throw Error('At least two independent development rounds or sessions required');
  if(new Set(dev.map(t=>t.layout)).size!==1)throw Error('Fit calibration for one layout at a time');
  const byMask={},report={};
  for(let bits=1;bits<16;bits++){
    const mask=base.keys.filter((k,i)=>bits&(1<<i)),key=mask.join('+');
    function replay(train,test){
      const model=base.train(train),observed=[];
      for(const t of test)for(const row of base.windows(t)){
        const r=base.predict(model,row,mask);if(r?.mask.length===mask.length)observed.push({p:r.probabilities,label:t.label});
      }
      return observed;
    }
    const folds=groups.flatMap(g=>replay(dev.filter(t=>(t.round??t.session)!==g),dev.filter(t=>(t.round??t.session)===g)));
    const fit=c.fit(folds,target);
    if(!fit)continue;
    byMask[key]={temperature:fit.temperature,threshold:fit.threshold};
    const test=replay(dev,prospective);
    report[key]={developmentBefore:c.stats(folds),developmentCurve:fit.curve,
      prospectiveBefore:c.stats(test),prospectiveAfter:c.stats(test,fit.temperature,fit.threshold??Infinity)};
  }
  // Legacy rows have no explicit id; study.load synthesizes one for split checks.
  const raw=dev.map(t=>t.schema==='roomscope-pilot-1'?t:{...t,id:undefined});
  return {schema:'roomscope-temperature-1',layout:dev[0].layout,signature:c.signature(raw),target,byMask,report};
}
if(require.main===module){
  const [out,target,...files]=process.argv.slice(2);if(!(Number(target)>0&&Number(target)<=1))throw Error('Accuracy target must be in (0,1]');
  const result=calibrate(study.load(files),Number(target));fs.writeFileSync(out,JSON.stringify(result));console.log(JSON.stringify(result.report['a+b+q+c'].prospectiveAfter));
}
module.exports=calibrate;
