// Shared by the live classifier, background training worker, and offline checks.
function roomFusionModel() {
  const labels=['Empty room','Walking','Standing still','Sitting upright','Lying on bed'];
  const windowSize=8, trialSize=24;
  const modalities=['Fusion','Thermal','Radar A','Radar B','Both radars','Bedside','Wi-Fi','Without thermal','Without both radars','Without bedside','Without Wi-Fi'];
  const mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:0;
  const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
  function summary(a) {
    if(!a.length)return [0,0,0];
    const m=mean(a);
    return [m,Math.sqrt(mean(a.map(x=>(x-m)**2))),a.length/windowSize];
  }
  function valid(s) {
    const list=(a,n)=>Array.isArray(a)&&a.length===n&&a.every(Number.isFinite);
    const radar=r=>list(r,3)&&r.every(Number.isInteger)&&r[0]>=0&&r[0]<=3&&r.slice(1).every(n=>n>=0&&n<=65535);
    return s && list(s.q,64)&&s.q.every(n=>Number.isInteger(n)&&n>=-2048&&n<=2047)&&
      radar(s.a)&&radar(s.b)&&list(s.c,4)&&s.c.slice(0,2).every(Number.isInteger)&&
      (s.w===null||Number.isFinite(s.w));
  }
  function radarFeatures(rows,key){
    const r=rows.map(x=>x[key]);
    const out=[mean(r.map(x=>Number(x[0]===0)))];
    for(const [bit,index] of [[1,1],[2,2]]){
      const distances=r.map(x=>(x[0]&bit)&&x[index]>0&&x[index]<=600?x[index]/100:null);
      const changes=[];
      for(let i=1;i<distances.length;i++)if(distances[i]!==null&&distances[i-1]!==null) changes.push(Math.abs(distances[i]-distances[i-1]));
      out.push(...summary(distances.filter(d=>d!==null)),mean(changes));
    }
    return out;
  }
  function encode(rows){
    if(rows.length!==windowSize||!rows.every(valid))throw Error('Incomplete sensor window');
    const ambient=rows.map(s=>s.q.slice().sort((a,b)=>a-b)[15]);
    const planes=new Float32Array(3*64);
    for(let p=0;p<64;p++){
      const trace=rows.map((s,i)=>s.q[p]-ambient[i]);
      planes[p]=clamp(mean(trace)/24,-2,3);
      planes[64+p]=clamp(mean(trace.slice(1).map((x,i)=>Math.abs(x-trace[i])))/12,0,3);
      planes[128+p]=clamp((mean(trace.slice(-3))-mean(trace.slice(0,3)))/24,-3,3);
    }
    const patches=new Float32Array(36*27);
    let k=0;
    for(let y=0;y<6;y++)for(let x=0;x<6;x++)for(let c=0;c<3;c++)
      for(let dy=0;dy<3;dy++)for(let dx=0;dx<3;dx++)patches[k++]=planes[64*c+8*(y+dy)+x+dx];
    const thermal=[mean(ambient)/4,Math.max(...planes.subarray(0,64)),mean(planes.subarray(64,128))];
    const c=rows.map(r=>r.c),bside=[mean(c.map(v=>Number(v[0]===1))),mean(c.map(v=>Number(v[1]===1))),mean(c.map(v=>Number(v[1]===2)))];
    bside.push(...summary(c.filter(v=>v[2]>=60&&v[2]<=100).map(v=>v[2]/100)),
      ...summary(c.filter(v=>v[3]>=10&&v[3]<=25).map(v=>v[3]/25)));
    return {surface:Array.from({length:64},(_,i)=>mean(rows.map(r=>r.q[i]/4))),spatial:descriptors(rows,planes,ambient),patches,thermal,a:radarFeatures(rows,'a'),b:radarFeatures(rows,'b'),c:bside,w:summary(rows.filter(r=>r.w!==null).map(r=>r.w))};
  }
  const groups=[['thermal','a','b','c','w'],['thermal'],['a'],['b'],['a','b'],['c'],['w'],['a','b','c','w'],['thermal','c','w'],['thermal','a','b','w'],['thermal','a','b','c']];
  function features(e,kind,wifi=true){return groups[kind].filter(k=>k!=='w'||wifi).flatMap(k=>e[k])}
  function seeded(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed+.5)/4294967296}}
  const filters=4, hidden=14, classes=labels.length;
  const cell=Array.from({length:36},(_,p)=>Math.floor(p/18)*2+(p%6>=3?1:0));
  function init(train,kind,wifi){
    const random=seeded(8295), thermal=groups[kind].includes('thermal');
    const rows=train.map(s=>features(s.e,kind,wifi));
    const center=rows[0].map((_,i)=>mean(rows.map(r=>r[i])));
    const scale=center.map((m,i)=>Math.max(.06,Math.sqrt(mean(rows.map(r=>(r[i]-m)**2)))));
    const dim=center.length+(thermal?filters*4:0);
    const weights=(n,fan)=>Array.from({length:n},()=> (random()*2-1)*Math.sqrt(6/fan));
    return {kind,wifi,thermal,center,scale,dim,k:thermal?weights(filters*27,27):[],kb:Array(thermal?filters:0).fill(.06),
      h:weights(hidden*dim,dim+hidden),hb:Array(hidden).fill(.03),o:weights(classes*hidden,hidden+classes),ob:Array(classes).fill(0)};
  }
  function pass(m,e){
    const x=features(e,m.kind,m.wifi).map((n,i)=>clamp((n-m.center[i])/m.scale[i],-4,4));
    const positive=new Uint8Array(m.thermal?36*filters:0);
    if(m.thermal){
      const pooled=new Float64Array(filters*4);
      for(let f=0;f<filters;f++)for(let p=0;p<36;p++){
        let z=m.kb[f];
        for(let t=0;t<27;t++)z+=m.k[f*27+t]*e.patches[p*27+t];
        if(z>0){positive[f*36+p]=1;pooled[f*4+cell[p]]+=z/9}
      }
      x.push(...pooled);
    }
    const h=m.hb.map((b,j)=>{let z=b;for(let d=0;d<x.length;d++)z+=m.h[j*m.dim+d]*x[d];return Math.max(0,z)});
    const logits=m.ob.map((b,c)=>b+m.o.slice(c*hidden,(c+1)*hidden).reduce((sum,w,j)=>sum+w*h[j],0));
    const peak=Math.max(...logits),exp=logits.map(z=>Math.exp(z-peak)),sum=exp.reduce((a,b)=>a+b);
    return {x,h,positive,prob:exp.map(v=>v/sum)};
  }
  function fit(train,kind,transfer){
    const m=init(train,kind,train.every(s=>s.e.w[2]===1)), random=seeded(371),order=train.slice();
    if(transfer){
      if(kind!==1||transfer.kind!==1||transfer.k?.length!==m.k.length||transfer.kb?.length!==m.kb.length)throw Error('Incompatible thermal filters');
      m.k=transfer.k.slice();m.kb=transfer.kb.slice();
    }
    const keys=['o','ob','h','hb','k','kb'];
    const grad={},first={},second={};
    for(const key of keys){grad[key]=new Float64Array(m[key].length);first[key]=grad[key].slice();second[key]=grad[key].slice()}
    let step=0;
    for(let epoch=0;epoch<36;epoch++){
      for(let i=order.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[order[i],order[j]]=[order[j],order[i]]}
      for(let start=0;start<order.length;start+=8){
        const batch=order.slice(start,start+8);
        for(const key of keys)grad[key].fill(0);
        for(const {e,label} of batch){
          const {x,h,positive,prob}=pass(m,e);prob[label]-=1;
          const dh=new Float64Array(hidden),dp=new Float64Array(filters*4);
          for(let c=0;c<classes;c++){
            grad.ob[c]+=prob[c];
            for(let j=0;j<hidden;j++){grad.o[c*hidden+j]+=prob[c]*h[j];dh[j]+=prob[c]*m.o[c*hidden+j]}
          }
          for(let j=0;j<hidden;j++)if(h[j]>0){
            grad.hb[j]+=dh[j];
            for(let d=0;d<m.dim;d++){
              grad.h[j*m.dim+d]+=dh[j]*x[d];
              if(d>=m.center.length)dp[d-m.center.length]+=dh[j]*m.h[j*m.dim+d];
            }
          }
          if(m.thermal)for(let f=0;f<filters;f++)for(let p=0;p<36;p++)if(positive[f*36+p]){
            const g=dp[f*4+cell[p]]/9;grad.kb[f]+=g;
            for(let t=0;t<27;t++)grad.k[f*27+t]+=g*e.patches[p*27+t];
          }
        }
        step++;
        const lr=.005*Math.sqrt(1-.999**step)/(1-.9**step);
        for(const key of keys)for(let i=0;i<m[key].length;i++){
          const g=grad[key][i]/batch.length+(key.length===1?.0005*m[key][i]:0);
          first[key][i]=.9*first[key][i]+.1*g;second[key][i]=.999*second[key][i]+.001*g*g;
          m[key][i]-=lr*first[key][i]/(Math.sqrt(second[key][i])+1e-8);
        }
      }
    }
    return m;
  }
  function decision(prob){
    const rank=prob.map((p,i)=>[p,i]).sort((a,b)=>b[0]-a[0]);
    return rank[0][0]>=.50&&rank[0][0]-rank[1][0]>=.15?rank[0][1]:-1;
  }
  function mix(weights,probabilities){
    const votes=Array(classes).fill(0);
    let total=0;
    probabilities.forEach((p,i)=>{
      if(!p||!weights[i])return;
      total+=weights[i];
      for(let c=0;c<classes;c++)votes[c]+=weights[i]*p[c];
    });
    return total?votes.map(v=>v/total):votes;
  }
  // A fixed spatial descriptor keeps a warm region's position on the 8x8 array.
  // Distances and kernel bandwidths are fitted on training rounds only.
  function descriptors(rows,planes,ambient) {
    const shape=[],motion=[];
    for(let y=0;y<8;y+=2)for(let x=0;x<8;x+=2){
      const block=[8*y+x,8*y+x+1,8*y+x+8,8*y+x+9];
      shape.push(mean(block.map(k=>planes[k])));
      motion.push(mean(block.map(k=>planes[64+k])));
    }
    const centers=rows.map((r,i)=>{
      const heat=r.q.map(v=>Math.max(0,v-ambient[i]-4));
      const sum=heat.reduce((a,b)=>a+b,0)||1;
      return [mean(heat),heat.reduce((a,b,j)=>a+b*(j%8),0)/sum,heat.reduce((a,b,j)=>a+b*Math.floor(j/8),0)/sum];
    });
    const steps=centers.slice(1).map((v,i)=>Math.hypot(v[1]-centers[i][1],v[2]-centers[i][2]));
    const changes=rows.slice(1).map((r,i)=>mean(r.q.map((n,j)=>Math.abs(n-rows[i].q[j]))));
    const dynamics=[mean(steps),Math.max(...steps),mean(changes),Math.max(...changes)];
    return [shape,motion,dynamics];
  }
  function signature(e,radio) {return radio?[...e.spatial,e.a,e.b,e.c]:e.spatial;}
  function squared(a,b){let sum=0;for(let i=0;i<a.length;i++)sum+=(a[i]-b[i])**2;return sum/a.length;}
  function midpoint(a){const v=a.slice().sort((x,y)=>x-y),i=v.length>>1;return v.length%2?v[i]:(v[i-1]+v[i])/2;}
  function normalize(blocks,scale){return blocks.map((group,k)=>group.map((v,j)=>v/scale[k][j]));}
  function similarity(m,a,b){
    const t=(2*Math.exp(-squared(a[0],b[0])/m.band[0])+Math.exp(-squared(a[1],b[1])/m.band[1])+Math.exp(-squared(a[2],b[2])/m.band[2]))/4;
    if(!m.radio)return t;
    const r=(Math.exp(-squared(a[3],b[3])/m.band[3])+Math.exp(-squared(a[4],b[4])/m.band[4])+Math.exp(-squared(a[5],b[5])/m.band[5]))/3;
    return (1-m.radio)*t+m.radio*(r+t*r)/2;
  }
  function fitSpatial(examples,radio){
    const raw=examples.map(x=>signature(x.e,radio));
    const scale=raw[0].map((block,k)=>block.map((_,j)=>{
      const values=raw.map(s=>s[k][j]),avg=mean(values);
      return Math.max(.05,Math.sqrt(mean(values.map(v=>(v-avg)**2))));
    }));
    const points=raw.map(x=>normalize(x,scale));
    const band=scale.map((_,k)=>{
      const d=[];for(let i=0;i<points.length;i++)for(let j=0;j<i;j++)d.push(squared(points[i][k],points[j][k]));
      return Math.max(.1,midpoint(d));
    });
    const m={kernel:true,radio,scale,points,band},n=points.length;
    // Solve (K + lambda I) A = Y using one Cholesky factor for all classes.
    const L=Array.from({length:n},()=>new Float64Array(n));
    for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
      let value=similarity(m,points[i],points[j])+(i===j?.12:0);
      for(let k=0;k<j;k++)value-=L[i][k]*L[j][k];
      L[i][j]=i===j?Math.sqrt(value):value/L[j][j];
    }
    const coef=examples.map(x=>labels.map((_,c)=>Number(c===x.label)));
    for(let i=0;i<n;i++)for(let c=0;c<classes;c++){
      for(let j=0;j<i;j++)coef[i][c]-=L[i][j]*coef[j][c];coef[i][c]/=L[i][i];
    }
    for(let i=n-1;i>=0;i--)for(let c=0;c<classes;c++){
      for(let j=i+1;j<n;j++)coef[i][c]-=L[j][i]*coef[j][c];coef[i][c]/=L[i][i];
    }
    m.coef=coef;return m;
  }
  function spatialVote(m,e){
    const x=normalize(signature(e,m.radio),m.scale),logits=labels.map(()=>0);
    for(let i=0;i<m.points.length;i++){const w=similarity(m,m.points[i],x);for(let c=0;c<classes;c++)logits[c]+=w*m.coef[i][c]}
    const peak=Math.max(...logits),exp=logits.map(z=>Math.exp(5*(z-peak))),sum=exp.reduce((a,b)=>a+b,0);
    return exp.map(v=>v/sum);
  }

  function descriptorVector(e,radio){
    const blocks=radio?[...e.spatial,e.a,e.b,e.c]:e.spatial;
    return blocks.flat();
  }
  function fitForest(samples,radio,binary=false){
    const random=seeded(1793),xs=samples.map(s=>descriptorVector(s.e,radio)),ys=samples.map(s=>binary?Number(s.label===1):s.label);
    const dim=xs[0].length,columns=Math.ceil(Math.sqrt(dim));
    function grow(indices,depth){
      const counts=Array(binary?2:classes).fill(0);
      for(const i of indices)counts[ys[i]]++;
      if(depth===6||indices.length<5||counts.includes(indices.length))
        return {votes:counts.map(n=>(n+.15)/(indices.length+.15*counts.length))};
      let best=null;
      const order=Array.from({length:dim},(_,i)=>i);
      for(let j=0;j<columns;j++){
        const k=j+Math.floor(random()*(dim-j));[order[j],order[k]]=[order[k],order[j]];
        const feature=order[j],sorted=indices.slice().sort((a,b)=>xs[a][feature]-xs[b][feature]);
        const left=counts.map(()=>0);
        for(let split=1;split<sorted.length;split++){
          left[ys[sorted[split-1]]]++;
          const low=xs[sorted[split-1]][feature],high=xs[sorted[split]][feature];
          if(low===high||split<2||sorted.length-split<2)continue;
          const gain=left.reduce((n,v,c)=>n+v*v/split+(counts[c]-v)**2/(indices.length-split),0);
          if(!best||gain>best.gain)best={feature,threshold:(low+high)/2,gain};
        }
      }
      if(!best)return {votes:counts.map(n=>(n+.15)/(indices.length+.15*counts.length))};
      const lower=[],upper=[];for(const i of indices)(xs[i][best.feature]<=best.threshold?lower:upper).push(i);
      return {feature:best.feature,threshold:best.threshold,lower:grow(lower,depth+1),upper:grow(upper,depth+1)};
    }
    const clipsByClass=labels.map((_,label)=>samples.flatMap((s,i)=>s.label===label&&i%3===0?[i]:[]));
    const trees=[];for(let tree=0;tree<96;tree++){
      const rows=[];for(let label=0;label<classes;label++){
        const clips=clipsByClass[label];
        for(let j=0;j<clips.length;j++){const start=clips[Math.floor(random()*clips.length)];rows.push(start,start+1,start+2)}
      }
      trees.push(grow(rows,0));
    }
    return {forest:true,radio,trees};
  }
  function forestVote(m,e){
    const x=descriptorVector(e,m.radio),sums=labels.map(()=>0);
    for(let node of m.trees){
      while(!node.votes)node=x[node.feature]<=node.threshold?node.lower:node.upper;
      node.votes.forEach((p,i)=>sums[i]+=p);
    }
    return sums.map(v=>v/m.trees.length);
  }
  // Reference each thermal cell to its empty-room level, removing a common
  // temperature shift before measuring the warm region's center and spread.
  function bedShape(e, background){
    const delta=e.surface.map((v,i)=>v-background[i]);
    const floor=midpoint(delta);
    const weight=delta.map(v=>Math.max(0,v-floor-0.75));
    const mass=weight.reduce((a,b)=>a+b,0);
    if(mass<.01)return [0,0,0,0,0,0,0];
    const average=fn=>weight.reduce((a,v,i)=>a+v*fn(i),0)/mass;
    const x=average(i=>i%8),y=average(i=>Math.floor(i/8));
    return [x,y,average(i=>(i%8-x)**2),average(i=>(Math.floor(i/8)-y)**2),
      average(i=>(i%8-x)*(Math.floor(i/8)-y)),mass/64,Math.max(...weight)];
  }
  function fitBedExpert(clips,radio){
    const empty=clips.filter(t=>t.label===0).flatMap(t=>t.windows);
    const background=Array.from({length:64},(_,i)=>midpoint(empty.map(e=>e.surface[i])));
    // Estimate variability across independent clips. Three adjacent windows
    // from the same trial count as one example when fitting each distribution.
    const prototypes=clips.filter(t=>t.label===3||t.label===4).map(t=>{
      const features=t.windows.map(e=>bedFeatures(e,background,radio));
      return {label:t.label,values:features[0].map((_,i)=>mean(features.map(f=>f[i])))};
    });
    const centers=[3,4].map(c=>prototypes[0].values.map((_,i)=>mean(prototypes.filter(t=>t.label===c).map(t=>t.values[i]))));
    const classes=[3,4].map((c,j)=>{
      const rows=prototypes.filter(t=>t.label===c);
      return centers[j].map((v,i)=>mean(rows.map(t=>(t.values[i]-v)**2)));
    });
    const variance=classes.map(s=>s.map((v,i)=>.65*v+.35*(classes[0][i]+classes[1][i])/2+.10**2));
    return {background,centers,variance,radio};
  }
  function bedFeatures(e,background,radio){
    const shape=bedShape(e,background);
    if(!radio)return shape;
    // Mean range and fraction of usable moving/still returns from each anchor.
    return [...shape,...[e.a,e.b].flatMap(r=>[r[1],r[3],r[5],r[7]])];
  }
  function refineBed(m,e,p){
    const current=decision(p);
    if(current!==3 && current!==4)return p;
    const x=bedFeatures(e,m.background,m.radio);
    const score=m.centers.map((center,c)=>x.map((v,i)=>{
      const variance=m.variance[c][i];
      return -.5*(Math.log(variance)+Math.min(16,(v-center[i])**2/variance));
    }));
    const evidence=score[0].map((v,i)=>v-score[1][i]);
    const odds=mean(evidence.slice(0,7))+(m.radio?mean(evidence.slice(7)):0);
    const total=p[3]+p[4],prior=Math.log(Math.max(.001,p[3])/Math.max(.001,p[4]));
    const sitting=1/(1+Math.exp(-(prior+odds)));
    const out=p.slice();out[3]=total*sitting;out[4]=total*(1-sitting);return out;
  }

  function predictEncoded(model,e){
    if(model.bedExpert)return refineBed(model.bedExpert,e,predictEncoded(model.base,e));
    if(model.posture){
      const move=mean(model.gates.map(g=>forestVote(g,e)[1])),q=predictEncoded(model.posture,e),other=1-q[1];
      return q.map((p,c)=>c===1?move:(1-move)*(other>1e-8?p/other:1/(classes-1)));
    }
    if(model.blend)return mix(model.parts.map(p=>p.weight),model.parts.map(p=>predictEncoded(p.model,e)));
    if(model.kernel)return spatialVote(model,e);
    if(!model.members)return pass(model,e).prob;
    return mix(model.members.map(m=>m.weight),model.members.map(({model:m})=>
      m.wifi && groups[m.kind].includes('w') && e.w[2]!==1?null:pass(m,e).prob));
  }
  function train(trials,progress=()=>{}){
    const map=new Map();
    for(const t of trials){
      if(!Number.isInteger(t.round)||t.round<1||!Number.isInteger(t.label)||!labels[t.label]||t.rows.length!==trialSize)throw Error('Invalid trial');
      if(!map.has(t.round))map.set(t.round,new Set());
      if(map.get(t.round).has(t.label))throw Error('Duplicate task in round');
      map.get(t.round).add(t.label);
    }
    const rounds=Array.from(map.keys()).filter(r=>map.get(r).size===classes).sort((a,b)=>a-b);
    if(rounds.length<3)throw Error('Finish three complete rounds to compare models.');
    const data=trials.filter(t=>rounds.includes(t.round)).map(t=>({...t,windows:[0,8,16].map(i=>encode(t.rows.slice(i,i+windowSize)))}));
    const examples=clips=>clips.flatMap(t=>t.windows.map(e=>({e,label:t.label})));
    const results=[];
    const folds=Math.min(5,rounds.length);
    const rows=data.flatMap(t=>t.rows);
    const audit={samples:rows.length,wifi:rows.filter(r=>r.w!==null).length,
      heart:rows.filter(r=>r.c[2]>=60&&r.c[2]<=100).length,breath:rows.filter(r=>r.c[3]>=10&&r.c[3]<=25).length};
    const useWifi=rows.every(r=>r.w!==null);
    // Keep a whole round together in both layers of validation. The outer test
    // labels never decide how much influence to give a sensor.
    const experts=[1,4,5,0]; // thermal, both radar ranges, bedside, joint CNN
    const cache=new Map();
    function trained(ids,kind){
      const key=ids.join(',')+'/'+kind;
      if(!cache.has(key))cache.set(key,fit(examples(data.filter(t=>ids.includes(t.round))),kind));
      return cache.get(key);
    }
    function probabilities(model,e){
      if(model.wifi && groups[model.kind].includes('w') && e.w[2]!==1)return null;
      return pass(model,e).prob;
    }
    function learnWeights(ids){
      const inner=[];
      for(let fold=0;fold<Math.min(5,ids.length);fold++){
        const test=ids.filter((_,i)=>i%Math.min(5,ids.length)===fold);
        const training=ids.filter(r=>!test.includes(r));
        const models=experts.map(k=>trained(training,k));
        for(const clip of data.filter(t=>test.includes(t.round))){
          for(const e of clip.windows)inner.push({label:clip.label,p:models.map(m=>probabilities(m,e))});
        }
      }
      let best=null;
      // A coarse grid keeps 25 short clips from determining overly precise weights.
      for(let a=0;a<=4;a++)for(let b=0;b<=4-a;b++)for(let c=0;c<=4-a-b;c++){
        const weights=[a,b,c,4-a-b-c].map(v=>v/4);
        let correct=0,loss=0;
        for(const row of inner){
          const p=mix(weights,row.p);
          correct+=Number(decision(p)===row.label);
          loss-=Math.log(Math.max(1e-8,p[row.label]));
        }
        if(!best||correct>best.correct||(correct===best.correct&&loss<best.loss))best={correct,loss,weights};
      }
      return best.weights;
    }
    function fittedMix(ids){
      const weights=learnWeights(ids);
      const members=experts.flatMap((kind,i)=>weights[i]?[{model:trained(ids,kind),weight:weights[i]}]:[]);
      return {members,weights,wifi:false};
    }
    function score(name,comparison,getModel){
      const confusion=labels.map(()=>Array(classes+1).fill(0)),byRound={};
      const heldPredictions={};
      let covered=0,right=0;
      for(let fold=0;fold<folds;fold++){
        progress(name+' · fold '+(fold+1)+'/'+folds);
        const held=rounds.filter((_,i)=>i%folds===fold);
        const model=getModel(rounds.filter(r=>!held.includes(r)));
        for(const t of data.filter(t=>held.includes(t.round))){
          for(const e of t.windows){
            const p=model.bedExpert||model.posture||model.members?predictEncoded(model,e):probabilities(model,e);
            const pred=p?decision(p):-1;
            (heldPredictions[t.round+'/'+t.label]??=[]).push(pred);
            byRound[t.round]=(byRound[t.round]||0)+Number(pred===t.label);
            confusion[t.label][pred<0?classes:pred]++;
            covered+=Number(pred>=0);right+=Number(pred===t.label);
          }
        }
      }
      results.push({name,comparison,byRound,confusion,heldPredictions,accuracy:right/(data.length*3),coverage:covered/(data.length*3)});
    }
    // Separate evidence of walking from the harder stationary-posture decision.
    // Both trees resample whole clips. One distinguishes five activities, the
    // other explicitly distinguishes walking from the four remaining labels.
    function staged(ids,radio){
      const clips=examples(data.filter(t=>ids.includes(t.round)));
      return {gates:[fitForest(clips,radio),fitForest(clips,radio,true)],posture:{blend:true,parts:[
        {weight:1,model:radio?fittedMix(ids):trained(ids,1)},
        {weight:1,model:fitSpatial(clips,radio?.35:0)}
      ]}};
    }
    function bedModel(ids,radio){return {base:staged(ids,radio),bedExpert:fitBedExpert(data.filter(t=>ids.includes(t.round)),radio)};}
    score('Bed posture fusion','combined',ids=>bedModel(ids,true));
    score('Matched thermal','baseline',ids=>bedModel(ids,false));
    score('Previous fusion','previous',ids=>staged(ids,true));
    for(const [kind,name] of modalities.entries()){
      if((kind===6||kind===10) && !useWifi)continue;
      score(kind===0?'Original joint CNN':name,kind===0?'joint':kind<7?'baseline':'omitted',ids=>trained(ids,kind));
    }
    progress('Fitting the live model on all complete rounds');
    const controls=Object.fromEntries([1,2,3,5,...(useWifi?[6]:[])].map(k=>[modalities[k],trained(rounds,k)]));
    controls['Matched thermal']=bedModel(rounds,false);
    return {version:7,controls,folds,audit,model:bedModel(rounds,true),thermalControl:trained(rounds,1),results,n:data.length,rounds};
  }
  return {fitThermal:(examples,transfer)=>fit(examples,1,transfer),labels,trialSize,windowSize,valid,encode,train,decision,predict:(m,rows)=>predictEncoded(m,encode(rows))};
}
if(typeof module!=='undefined')module.exports=roomFusionModel;
