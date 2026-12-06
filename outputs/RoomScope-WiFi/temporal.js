// Causal inference only. A sequence belongs to one uninterrupted recording.
const TemporalModel=(()=>{
  const K=7,limit=48,lags=[0,1,4,12,24,47];
  const argmax=a=>a.indexOf(Math.max(...a));
  function hmm(seq){
    let last=Array(K).fill(1/K);
    for(const p of seq.slice(-limit)){
      const next=p.map((v,k)=>Math.max(1e-12,v)*(.92*last[k]+.08*(1-last[k])/(K-1)));
      const s=next.reduce((a,b)=>a+b);last=next.map(v=>v/s);
    }
    return last;
  }
  // A dilated causal 1-D convolution with a seven-channel softmax head.
  function input(seq){return lags.flatMap(l=>seq[Math.max(0,seq.length-1-l)])}
  function cnn(weights,seq){
    const x=input(seq),z=weights.map(row=>row.reduce((s,w,j)=>s+w*(x[j]??1),0)),peak=Math.max(...z);
    const exp=z.map(v=>Math.exp(v-peak)),sum=exp.reduce((a,b)=>a+b);return exp.map(v=>v/sum);
  }
  function fit(sequences){
    const weights=Array.from({length:K},()=>Array(K*lags.length+1).fill(0));
    if(!sequences.length)return null;
    for(let epoch=0;epoch<18;epoch++)for(const clip of sequences){
      const history=[];
      for(const p of clip.probabilities){
        history.push(p);const x=[...input(history),1],out=cnn(weights,history);
        for(let k=0;k<K;k++)for(let j=0;j<x.length;j++)
          weights[k][j]-=.015*((out[k]-Number(k===clip.label))*x[j]+.001*weights[k][j]);
      }
    }
    return weights;
  }
  class Sequence{
    update(time,p,method,weights){
      if(!this.rows||time-this.at>1000||time<=this.at){this.rows=[];this.label=null}
      this.at=time;this.rows.push(p);if(this.rows.length>limit)this.rows.shift();
      const probabilities=method==='cnn'&&weights?cnn(weights,this.rows):hmm(this.rows);
      const label=argmax(probabilities),prior=this.label;this.label=label;
      const events=[];
      if(prior!==null&&prior!==label){
        if(prior===4)events.push('Out of bed');
        if(label===4)events.push('Into bed');
        if([4,5].includes(prior)&&label===3)events.push('Lying to sitting');
        if(prior===3&&label===2)events.push('Sitting to standing');
      }
      return {label,probabilities,events};
    }
  }
  return {fit,cnn,hmm,Sequence,argmax};
})();
if(typeof module!=='undefined')module.exports=TemporalModel;
