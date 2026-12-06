// Compare each four-second observation with independent recordings from this room.
const ActivityCheck=(()=>{
  const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
  const quantile=(xs,p)=>xs.slice().sort((a,b)=>a-b)[Math.ceil(p*(xs.length-1))];
  function signature(encoded){
    return [...encoded.spatial,encoded.a,encoded.b,encoded.c.slice(0,3)];
  }
  // Measure a warm region changing and returning over a four-second window.
  // Common changes across the image are removed before comparing neighboring patches.
  function returningHeat(rows){
    const traces=Array.from({length:16},()=>[]);
    for(const row of rows){
      const ambient=quantile(row.q,.25);
      traces.forEach((trace,k)=>{
        const i=16*Math.floor(k/4)+2*(k%4);
        trace.push((row.q[i]+row.q[i+1]+row.q[i+8]+row.q[i+9]-4*ambient)/16);
      });
    }
    const excursions=traces.map(t=>{
      let peak=0;
      for(let j=1;j<t.length-1;j++){
        const left=t.slice(0,j),right=t.slice(j+1);
        const rise=Math.min(t[j]-Math.min(...left),t[j]-Math.min(...right));
        const dip=Math.min(Math.max(...left)-t[j],Math.max(...right)-t[j]);
        peak=Math.max(peak,rise,dip);
      }
      return peak;
    });
    let paired=0;
    excursions.forEach((v,i)=>{
      if(i%4<3)paired=Math.max(paired,Math.min(v,excursions[i+1]));
      if(i<12)paired=Math.max(paired,Math.min(v,excursions[i+4]));
    });
    return paired;
  }
  function jointMotion(rows){
    return mean(rows.map(r=>Number(Boolean((r.a[0]&1)&&(r.b[0]&1)))));
  }
  function pixelSwings(rows){
    const offsets=rows.map(r=>quantile(r.q,.40));
    return rows[0].q.map((_,i)=>{
      const trace=rows.map((r,t)=>(r.q[i]-offsets[t])/4);
      const sorted=trace.sort((a,b)=>a-b);
      return sorted[6]-sorted[1];
    });
  }
  function examples(trials,engine){
    return trials.flatMap(t=>{
      if(t.rows.length!==24||!t.rows.every(engine.valid))return [];
      return [0,8,16].map(i=>{
        const window=t.rows.slice(i,i+8),e=engine.encode(window);
        return {round:t.round,label:t.label,surface:e.surface,joint:jointMotion(window),swings:pixelSwings(window),excursion:returningHeat(window),blocks:signature(e)};
      });
    });
  }
  function fit(rows){
    const classes=[...new Set(rows.map(r=>r.label))];
    if(!classes.length||classes.some(k=>new Set(rows.filter(r=>r.label===k).map(r=>r.round)).size<3))return null;
    const floors=[.08,.06,.12,.15,.15,.2];
    const scales=rows[0].blocks.map((block,b)=>block.map((_,j)=>{
      const x=rows.map(r=>r.blocks[b][j]);return Math.max(floors[b],quantile(x,.75)-quantile(x,.25));
    }));
    function distance(a,b){
      const d=a.map((v,k)=>mean(v.map((x,j)=>Math.min(36,((x-b[k][j])/scales[k][j])**2))));
      return Math.sqrt((2*d[0]+d[1]+d[2]+d[3]+d[4]+d[5])/7);
    }
    function nearest(blocks,refs){
      // Each round contributes at most one neighbor, even when its three windows are alike.
      const perRound=new Map();
      for(const r of refs)perRound.set(r.round,Math.min(perRound.get(r.round)??Infinity,distance(blocks,r.blocks)));
      return mean([...perRound.values()].sort((a,b)=>a-b).slice(0,2));
    }
    const groups=classes.map(label=>{
      const refs=rows.filter(r=>r.label===label);
      const distances=refs.map(r=>nearest(r.blocks,refs.filter(x=>x.round!==r.round)));
      return {label,refs,limit:Math.max(.12,quantile(distances,.95))};
    });
    const match=blocks=>groups.filter(g=>nearest(blocks,g.refs)<=g.limit).map(g=>g.label);
    const steady=rows.filter(r=>r.label!==1).map(r=>r.excursion);
    match.heatLimit=steady.length?Math.max(1,quantile(steady,.95)):Infinity;
    const empty=rows.filter(r=>r.label===0);
    match.background=empty.length?Array.from({length:64},(_,i)=>quantile(empty.map(r=>r.surface[i]),.5)):null;
    // Posture references use only spatial heat. An arm gesture can change radar motion
    // considerably while the underlying seated thermal pattern is still recognizable.
    match.rest=new Map();
    for(const label of [2,3,4]){
      const rest=rows.filter(r=>r.label===label);
      if(!rest.length)continue;
      match.rest.set(label,{
        joint:Math.max(.375,quantile(rest.map(r=>r.joint),.95)),
        pixels:Array.from({length:64},(_,i)=>Math.max(.5,quantile(rest.map(r=>r.swings[i]),.95))+.25)
      });
    }
    match.pose=shape=>{
      const candidates=groups.filter(g=>g.label>=2).map(g=>{
        const scores=g.refs.map(r=>mean(shape.map((v,i)=>Math.min(16,((v-r.blocks[0][i])/scales[0][i])**2))));
        const perRound=new Map();
        g.refs.forEach((r,i)=>perRound.set(r.round,Math.min(perRound.get(r.round)??Infinity,scores[i])));
        return {label:g.label,d:mean([...perRound.values()].sort((a,b)=>a-b).slice(0,2))};
      }).sort((a,b)=>a.d-b.d);
      const [first,second]=candidates;
      return first&&second&&first.d<1.4&&first.d+.05<second.d*.80?first.label:null;
    };
    const seatCache=new Map();
    match.seats=turn=>{
      if(!seatCache.has(turn)){
        const templates=[];
        for(const row of rows.filter(r=>r.label===3&&match.background)){
          const p=warmRegion(row.surface,match.background,turn)?.p;
          const ranges=row.blocks.slice(3,5).map(r=>r[7]>=.75?r[5]:r[3]>=.75?r[1]:null);
          if(p&&ranges.every(r=>r!==null))templates.push({p,ranges,round:row.round});
        }
        seatCache.set(turn,templates);
      }
      return seatCache.get(turn);
    };
    return match;
  }
  function describe(rows){
    const moving=key=>rows.filter(r=>(r[key][0]&1)!==0).length>=4;
    if(moving('a')&&moving('b'))return 'Both room radars picked up movement.';
    if(moving('a')||moving('b'))return 'One room radar picked up movement.';
    if(rows.filter(r=>r.c[0]===1||r.a[0]||r.b[0]).length>=4)return 'Presence detected with little radar movement.';
    return 'Little radar movement in this interval.';
  }
  // The thermal trajectory is measured in the displayed camera orientation.
  // Use a connected warm region and reject tracks that jump between heat sources.
  function warmRegion(surface,background,turn){
    const residual=surface.map((v,i)=>v-background[i]);
    const drift=quantile(residual,.40),weights=residual.map(v=>Math.max(0,v-drift-.9));
    const seen=new Set(),blobs=[];
    for(let i=0;i<64;i++){
      if(!weights[i]||seen.has(i))continue;
      const cells=[i];seen.add(i);
      for(let k=0;k<cells.length;k++){
        const j=cells[k],x=j%8;
        for(const n of [x>0?j-1:-1,x<7?j+1:-1,j-8,j+8]){
          if(n>=0&&n<64&&weights[n]&&!seen.has(n)){seen.add(n);cells.push(n)}
        }
      }
      if(cells.length<3)continue;
      const mass=cells.reduce((v,i)=>v+weights[i],0);
      if(mass<4)continue;
      let x=0,y=0;
      for(const i of cells){x+=(i%8)*weights[i]/mass;y+=Math.floor(i/8)*weights[i]/mass}
      for(let k=0;k<turn;k++)[x,y]=[7-y,x];
      const cols=cells.map(i=>[i%8,7-(i>>3),7-i%8,i>>3][turn]);
      const heights=cells.map(i=>[i>>3,i%8,7-(i>>3),7-i%8][turn]);
      blobs.push({x,y,mass,left:Math.min(...cols),right:Math.max(...cols),top:Math.min(...heights),bottom:Math.max(...heights)});
    }
    blobs.sort((a,b)=>b.mass-a.mass);
    const [p,next]=blobs;
    if(!p||(next&&next.mass>.75*p.mass))return null;
    return {p,weights};
  }
  function trajectory(rows,background,turn){
    if(!background)return null;
    const points=[],planes=[];
    for(const row of rows){
      const blob=warmRegion(row.q.map(v=>v/4),background,turn);
      if(!blob)return null;
      const {p,weights}=blob,last=points.at(-1);
      if(last&&Math.hypot(p.x-last.x,p.y-last.y)>3.2)return null;
      points.push(p);
      planes.push(weights);
    }
    function axis(key){
      const v=points.map(p=>p[key]),span=Math.max(...v)-Math.min(...v);
      const net=mean(v.slice(-2))-mean(v.slice(0,2));
      // Hysteresis counts only turns that complete a substantial excursion.
      const pivot=v[0];let extreme=v[0],direction=0,turns=0;
      for(const n of v){
        if(!direction){if(Math.abs(n-pivot)>=.8){direction=Math.sign(n-pivot);extreme=n}}
        else if((n-extreme)*direction>=0)extreme=n;
        else if(Math.abs(n-extreme)>=.8){direction=-direction;extreme=n;turns++}
      }
      return {span,net,turns};
    }
    const yCenter=quantile(points.map(p=>p.y),.5);
    let steadyCore=0,changingUpper=0,changingLower=0;
    for(let i=0;i<64;i++){
      const trace=planes.map(frame=>frame[i]);
      const swing=quantile(trace,.85)-quantile(trace,.15);
      if(quantile(trace,.25)>1.0&&swing<1.25)steadyCore++;
      if(swing<1.5)continue;
      const rawX=i%8,rawY=Math.floor(i/8),y=[rawY,rawX,7-rawY,7-rawX][turn];
      if(y<=yCenter+.25)changingUpper++;else changingLower++;
    }
    return {points,x:axis('x'),y:axis('y'),yCenter,steadyCore,upperGesture:steadyCore>=3&&changingUpper>=2&&changingUpper>=2*changingLower};
  }
  function radialTrack(rows,key){
    // Keep each channel continuous. Switching between moving and still distances can fake travel.
    for(const [bit,idx] of [[1,1],[2,2]]){
      const values=rows.map(r=>r[key][0]&bit?r[key][idx]:0);
      if(values.some(v=>v<=0||v>600))continue;
      const steps=values.slice(1).map((v,i)=>v-values[i]);
      if(steps.some(n=>Math.abs(n)>90))continue;
      const distance=mean(values.slice(-2))-mean(values.slice(0,2));
      const path=steps.reduce((n,s)=>n+Math.abs(s),0);
      return {meters:quantile(values,.5)/100,travel:Math.abs(distance)>=42&&Math.abs(distance)>=.55*path,
        stable:Math.max(...values)-Math.min(...values)<=35};
    }
    return null;
  }
  function belowSeatedReference(track,ranges,seats){
    if(!track||!ranges.every(r=>r?.stable)||track.x.span>.75||track.y.span>.75)return false;
    const current=track.points;
    const similar=seats.filter(({p,ranges:ref})=>
      ref.every((m,i)=>Math.abs(m-ranges[i].meters)<=.45)&&current.every(q=>
        Math.abs(q.x-p.x)<=1.25&&Math.abs((q.right-q.left)-(p.right-p.left))<=1&&
        Math.abs((q.bottom-q.top)-(p.bottom-p.top))<=1));
    if(new Set(similar.map(r=>r.round)).size<2)return false;
    // Both the top and center must sit below the range-matched chair examples.
    // A clipped blob cannot reliably describe posture.
    return current.every(q=>q.bottom<7&&q.left>0&&q.right<7&&
      similar.every(({p})=>q.y>=p.y+1.15&&q.top>=p.top+1));
  }
  function jumpLike(rows,background,turn){
    if(!background||!rows||rows.length<6)return false;
    const points=[];
    for(let i=0;i<rows.length;i++){
      const r=rows[i],dt=i?r.t-rows[i-1].t:200;
      if(dt<90||dt>350){points.length=0}
      const p=warmRegion(r.q.map(v=>v/4),background,turn)?.p;
      if(!p||p.top===0||p.bottom===7){points.length=0;continue}
      points.push({p,r});
    }
    // Two baseline frames, at least two raised frames, and two return frames.
    // Require a whole-region rise; an arm lifting above a stationary torso is insufficient.
    for(let end=points.length-1;end>=5;end--){
      if(rows.at(-1).t-points[end].r.t>650)break;
      for(let n=6;n<=9&&n<=end+1;n++){
        const seq=points.slice(end+1-n,end+1),frames=seq.map(v=>v.r);
        if(frames.at(-1).t-frames[0].t>1800)continue;
        if(!['a','b'].every(k=>radialTrack(frames,k)?.stable))continue;
        if(frames.filter(f=>(f.a[0]|f.b[0])&1).length<2)continue;
        const anchors=[...seq.slice(0,2),...seq.slice(-2)].map(v=>v.p);
        if(Math.max(...anchors.map(p=>p.y))-Math.min(...anchors.map(p=>p.y))>.6)continue;
        const first=anchors[0];
        if(seq.some(({p})=>Math.abs(p.x-first.x)>.8||Math.abs((p.right-p.left)-(first.right-first.left))>1))continue;
        const lifted=seq.slice(2,-2).map(({p})=>anchors.every(b=>
          b.y-p.y>=1.0&&b.top-p.top>=1&&b.bottom-p.bottom>=1));
        if(lifted.some((v,i)=>v&&lifted[i+1]))return true;
      }
    }
    return false;
  }
  // Compose activities from a room-specific posture estimate and observed motion.
  // These descriptions are hypotheses; no action label is used to score a live window.
  function assess(match,encoded,prediction,rows,options={}){
    const supported=match(signature(encoded));
    const state=!supported.length?'unfamiliar':supported.includes(prediction)?'familiar':'uncertain';
    const changingHeat=returningHeat(rows)>match.heatLimit;
    const movement=rows.filter(r=>(r.a[0]&1)||(r.b[0]&1)||r.c[1]===2).length>=4;
    const present=rows.filter(r=>r.a[0]||r.b[0]||r.c[0]===1).length>=4;
    const track=trajectory(rows,match.background,options.turn??3);
    const ranges=['a','b'].map(k=>radialTrack(rows,k));
    const stays=ranges.every(t=>t?.stable),travels=ranges.some(t=>t?.travel);
    const spatialPose=match.pose(encoded.spatial[0]);
    const ranked=(options.probabilities||[]).map((p,i)=>({p,i})).sort((a,b)=>b.p-a.p);
    const top=ranked[0], plausible=top&&top.p>=.34&&top.p-(ranked[1]?.p??0)>=.06;
    const familiar=state==='familiar';
    const pose=familiar&&prediction>=2?prediction:spatialPose??(plausible&&supported.includes(top.i)&&top.i>=2?top.i:null);
    const activeHeat=changingHeat||!!(track&&Math.max(track.x.span,track.y.span)>.85);
    const rest=match.rest?.get(pose),joint=jointMotion(rows);
    const extraRadarMotion=rest&&joint>rest.joint;
    let upperChange=false;
    if(rest&&track&&track.steadyCore>=3){
      const swings=pixelSwings(rows),turn=options.turn??3;
      const changing=swings.map((s,i)=>s>rest.pixels[i]);
      let upper=0,total=0,neighbors=false;
      const upperPixel=i=>[i>>3,i%8,7-(i>>3),7-i%8][turn]<=track.yCenter+.25;
      changing.forEach((v,i)=>{
        if(!v)return;
        total++;
        if(!upperPixel(i))return;
        upper++;
        if(i%8<7&&changing[i+1]&&upperPixel(i+1)||i<56&&changing[i+8]&&upperPixel(i+8))neighbors=true;
      });
      upperChange=neighbors&&upper>=2&&upper>=.65*total;
    }
    const walking=familiar&&prediction===1;
    const inPlaceEvidence=stays||(!travels&&!walking);
    const names=['Empty room','Walking','Standing still','Sitting upright','Lying posture estimate'];
    let title,evidence=describe(rows),guess=true,jump=false;
    if(familiar&&prediction===0&&!activeHeat){
      title='Empty room';guess=present;
      evidence=present?'The readings match the empty-room recordings despite a radar presence return.':'No sustained room activity.';
    }else if(prediction===0&&present){
      title='Possible occupancy';evidence='The activity model suggests an empty room, but other readings conflict. A person’s activity cannot be resolved in this window.';
    }else if(!present){
      title=familiar&&prediction===0&&!activeHeat?'Empty room':activeHeat?'Movement in the thermal view':'No sustained presence detected';
      guess=false;
    }else if(jumpLike(options.burst,match.background,options.turn??3)){
      jump=true;title='Possible jump or hop';evidence='The warm region rose and returned quickly at steady radar ranges. Foot contact was not measured.';
    }else if(!walking&&pose!==4&&match.seats&&belowSeatedReference(track,ranges,match.seats(options.turn??3))){
      title='Seated low, possibly on the floor';evidence='The heat pattern resembles seated recordings at similar distances, but appears lower. The support surface is unknown.';
    }else if(track&&stays&&movement&&track.y.span>=1.1&&track.y.span>1.35*track.x.span&&track.y.turns>=2){
      title='Bouncing or repeated knee bends';evidence='The heat pattern moved up and down repeatedly at steady radar ranges. Foot contact is unresolved.';
    }else if(track&&stays&&movement&&track.y.net>=1.15&&track.y.span>1.4*track.x.span&&track.y.turns===0){
      title='Bending or crouching down';evidence='The warm region moved lower in the view while both ranges stayed steady.';
    }else if(track&&stays&&movement&&track.y.net<=-1.15&&track.y.span>1.4*track.x.span&&track.y.turns===0){
      title='Straightening or reaching up';evidence='The warm region moved upward while both ranges stayed steady.';
    }else if(movement&&travels&&activeHeat){
      title='Walking across the room';evidence='A radar range changed steadily as the thermal pattern moved.';
    }else if(movement&&(track?.upperGesture||upperChange)&&Math.max(track.x.span,track.y.span)<1.1&&inPlaceEvidence&&[2,3].includes(pose)){
      title=pose===3?'Reaching or gesturing while seated':'Reaching or gesturing while standing';
      evidence='The upper part of the heat pattern changed while its central region stayed in place.';
    }else if(extraRadarMotion&&inPlaceEvidence&&pose===3){
      title='Moving while seated';
      evidence='Both radars detected movement together more often than in this room’s seated reference recordings.';
    }else if(familiar&&prediction===1){
      title='Walking';guess=false;
    }else if(movement&&activeHeat&&pose>=2&&!travels){
      title=pose===3?'Moving while seated':pose===4?'Shifting while lying down':'Moving while standing';
      evidence='The heat pattern resembles a '+({2:'standing',3:'seated',4:'lying'})[pose]+' posture, with movement in the same interval.';
    }else if(familiar&&prediction>0){
      title=names[prediction];guess=false;
    }else if(pose>=2){
      title=names[pose];evidence='The heat pattern most closely resembles a '+({2:'standing',3:'seated',4:'lying'})[pose]+' posture.';
    }else if(travels&&movement){
      title='Moving across the room';
    }else if(movement&&stays){
      title='Moving in place';
    }else if(movement&&activeHeat){
      title='Moving around';
    }else if(movement){
      title='Moving';
    }else{
      title='Remaining still';
    }
    return {state,prediction,evidence,changingHeat,title,guess,pose,joint,upperChange,jump};
  }
  return {examples,fit,assess,signature,returningHeat};
})();
if(typeof module!=='undefined')module.exports=ActivityCheck;
