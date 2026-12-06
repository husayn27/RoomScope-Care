// Each modality has its own feature space. An absent sensor contributes no distance.
const PartialFusion=(()=>{
  const keys=['a','b','q','c'],mean=a=>a.reduce((n,x)=>n+x,0)/a.length;
  function features(rows,key){
    const data=rows.map(r=>r[key]),size={q:64,a:3,b:3,c:4}[key];
    if(rows.length!==8||data.some(v=>!Array.isArray(v)||v.length!==size||!v.every(Number.isFinite)))return null;
    if(key==='q'){
      const relative=data.map(v=>{const ambient=v.slice().sort((a,b)=>a-b)[15];return v.map(x=>(x-ambient)/16)});
      return relative[0].map((_,i)=>mean(relative.map(v=>v[i])));
    }
    if(key==='c')return [0,1,2].map(n=>mean(data.map(v=>Number(v[1]===n)))).concat(mean(data.map(v=>Number(v[0]===1))));
    return [1,2].flatMap(bit=>[mean(data.map(r=>Number(!!(r[0]&bit)))),
      mean(data.map(r=>r[0]&bit?Math.min(r[bit],600)/300:0)),
      mean(data.slice(1).map((r,i)=>r[0]&data[i][0]&bit?Math.min(150,Math.abs(r[bit]-data[i][bit]))/75:0))]);
  }
  function windows(trial){
    const out=[];
    for(let i=0;i+8<=trial.rows.length;i+=8){
      const r=trial.rows.slice(i,i+8);
      if(r.some((v,j)=>j&&Number.isFinite(v.t)&&Number.isFinite(r[j-1].t)&&(v.t<=r[j-1].t||v.t-r[j-1].t>900)))continue;
      out.push(r);
    }
    return out;
  }
  function train(trials){
    return trials.filter(t=>t.split!=='prospective'&&Number.isInteger(t.label)&&t.label>=0&&t.label<7).flatMap(t=>
      windows(t).map(rows=>({label:t.label,features:Object.fromEntries(keys.map(k=>[k,features(rows,k)]))})));
  }
  function predict(model,rows,requested=keys){
    const inputs=Object.fromEntries(requested.map(k=>[k,features(rows,k)]));
    const mask=requested.filter(k=>inputs[k]);
    if(!mask.length)return null;
    const costs=Array.from({length:7},()=>[]);
    for(const ex of model){
      if(mask.some(k=>!ex.features[k]))continue;
      const d=mean(mask.map(k=>mean(inputs[k].map((x,i)=>(x-ex.features[k][i])**2))));
      costs[ex.label].push(d);
    }
    if(costs.filter(c=>c.length).length<2)return null;
    const dist=costs.map(c=>c.length?mean(c.sort((a,b)=>a-b).slice(0,3)):Infinity);
    const best=Math.min(...dist),weights=dist.map(d=>Math.exp(-3*(d-best)/Math.max(.0001,best))),sum=weights.reduce((a,b)=>a+b);
    const probabilities=weights.map(w=>w/sum),label=dist.indexOf(best);
    return {label,mask,probabilities,confidence:probabilities[label]*(.55+.45*mask.length/4)};
  }
  class Stream{
    update(t,row,times,layout){
      if(this.layout!==layout||!this.rows||t-this.at>900||t<=this.at){this.rows=[];this.times={}}
      this.layout=layout;this.at=t;
      const active=keys.filter(k=>row[k]&&Number.isFinite(times[k])&&t-times[k]<=750&&this.times[k]!==times[k]);
      const latest=Math.max(...active.map(k=>times[k]));
      const next={};
      for(const k of active)if(latest-times[k]<=500){next[k]=row[k];this.times[k]=times[k]}
      this.rows.push(next);if(this.rows.length>8)this.rows.shift();
      return this.rows;
    }
  }
  return {keys,features,train,predict,windows,Stream};
})();
if(typeof module!=='undefined')module.exports=PartialFusion;
