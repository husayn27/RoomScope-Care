const Confidence=(()=>{
  function scale(p,t){
    const exp=p.map(v=>v>0?Math.exp(Math.log(v)/t):0),sum=exp.reduce((a,b)=>a+b,0);
    return exp.map(v=>v/sum);
  }
  function stats(ex,t=1,cut=0){
    const bins=Array.from({length:10},()=>({n:0,hit:0,score:0}));let accepted=0,hits=0;
    for(const {p,label} of ex){
      const prob=scale(p,t),q=Math.max(...prob),hit=Number(prob.indexOf(q)===label);
      if(q<cut)continue;
      accepted++;hits+=hit;
      const bin=bins[Math.min(9,Math.floor(10*q))];bin.n++;bin.hit+=hit;bin.score+=q;
    }
    return {total:ex.length,accepted,hits,coverage:ex.length?accepted/ex.length:null,
      accuracy:accepted?hits/accepted:null,ece:accepted?bins.reduce((s,b)=>s+Math.abs(b.hit-b.score),0)/accepted:null};
  }
  function fit(ex,target){
    if(!ex.length||target<=0||target>1)return null;
    let temperature=1,best=Infinity;
    for(let i=-16;i<=24;i++){
      const t=Math.exp(i/8),loss=ex.reduce((s,x)=>s-Math.log(Math.max(1e-12,scale(x.p,t)[x.label])),0);
      if(loss<best){best=loss;temperature=t}
    }
    const curve=[...new Set([0,...ex.map(x=>Math.max(...scale(x.p,temperature)))])].sort((a,b)=>a-b)
      .map(threshold=>({threshold,...stats(ex,temperature,threshold)}));
    const eligible=curve.find(r=>r.accuracy>=target&&r.accepted>=5);
    return {temperature,threshold:eligible?.threshold??null,target,curve};
  }
  function signature(trials){
    let h=2166136261;
    const ordered=trials.slice().sort((a,b)=>String(a.id||a.startedAt).localeCompare(String(b.id||b.startedAt)));
    for(const t of ordered)for(const ch of JSON.stringify([t.id??null,t.startedAt??null,t.label,t.rows])){
      h=Math.imul(h^ch.charCodeAt(0),16777619);
    }
    return (h>>>0).toString(16);
  }
  return {scale,stats,fit,signature};
})();
if(typeof module!=='undefined')module.exports=Confidence;
