// The LD2410C reports moving/stationary returns; those are not person IDs.
// Keep occupancy outside the single-person activity classifier.
const RoomOccupancy = (() => {
  function quantile(values, fraction) {
    if (!values.length) return 0;
    const sorted = [...values].sort((a,b) => a-b);
    return sorted[Math.floor((sorted.length-1)*fraction)];
  }
  function split(r) {
    if (r?.[0] !== 3 || !r.slice(1).every(v => Number.isInteger(v) && v>0 && v<=600)) return 0;
    return Math.abs(r[1]-r[2]);
  }
  function fit(trials) {
    const empty = trials.filter(t=>t.label===0).flatMap(t=>t.rows).filter(r=>r.q?.length===64);
    const single = trials.filter(t=>t.label>0).flatMap(t=>t.rows);
    const background=empty.length>=8 ? Array.from({length:64},(_,i)=>quantile(empty.map(r=>r.q[i]),.5)) : null;
    // A room-specific threshold for normal single-person thermal fragmentation.
    // Fit each possible horizontal image axis. Camera rotation chooses one at run time.
    const strengths=[[],[]],widths=[[],[]];
    for(const [index,r] of [...empty,...single].entries()){
      const layers=regionLayers(r.q,background);
      for(let axis=0;axis<2;axis++){
        strengths[axis].push(thermalPair(layers,axis)?.strength??0);
        if(index>=empty.length && layers[0]?.length===1)widths[axis].push(layers[0][0].span[axis]);
      }
    }
    return {
      background, splitStrength:strengths.map(values=>Math.max(3,quantile(values,.98)+.5)),
      singleWidth:widths.map(values=>values.length>=8?Math.min(7,Math.max(3,quantile(values,.98)+1)):5),
      ranges:['a','b'].map(k=>Math.max(90,quantile(single.map(r=>split(r[k])),.95)+25))
    };
  }
  // Use connected warm cells, compensating for room-wide temperature drift.
  // A diagonal contact is one region. Nearby fragments are also treated as one.
  function regions(q,background,threshold) {
    if (!Array.isArray(q)||q.length!==64||!q.every(Number.isFinite)) return null;
    const excess=q.map((v,i)=>v-(background?.[i]??0));
    const ambient=quantile(excess,.35);
    const warm=excess.map(v=>v-ambient >= threshold);
    const groups=[];
    for(let idx=0;idx<64;idx++) {
      if(!warm[idx])continue;
      const stack=[idx],cells=[];warm[idx]=false;
      while(stack.length) {
        const k=stack.pop(),x=k%8,y=k>>3;cells.push(k);
        for(let j=Math.max(y-1,0);j<=Math.min(y+1,7);j++)
          for(let i=Math.max(x-1,0);i<=Math.min(x+1,7);i++) {
            const n=j*8+i;if(warm[n]){warm[n]=false;stack.push(n)}
          }
      }
      if(cells.length>=3)groups.push(cells);
    }
    return groups.map(cells=>{
      const axes=[cells.map(k=>k%8),cells.map(k=>k>>3)];
      return {cells,center:axes.map(coords=>coords.reduce((s,v)=>s+v,0)/coords.length),
        span:axes.map(coords=>Math.max(...coords)-Math.min(...coords)+1)};
    });
  }
  function regionLayers(q,background){
    // Follow two lobes across a second temperature contour. Bodies that touch
    // at the colder outline can still separate at the warmer contour.
    const base=background?7:10;
    return [base,base+3,base+6].map(cut=>regions(q,background,cut));
  }
  function thermalPair(layers,axis){
    const pairs=[];
    for(const [level,regions] of layers.entries()){
      if(!regions)continue;
      const sorted=regions.map(r=>r.center).sort((a,b)=>a[axis]-b[axis]);
      for(let i=0;i<sorted.length;i++)for(let j=i+1;j<sorted.length;j++){
        const left=sorted[i],right=sorted[j],span=right[axis]-left[axis];
        if(span>=2.5)pairs.push({level,left,right,span});
      }
    }
    let best=null;
    for(const pair of pairs){
      const persistent=pairs.some(other=>other.level!==pair.level && nearPair(pair,other));
      // One threshold alone needs a wider separation to pass the learned limit.
      const strength=pair.span-(persistent?0:1);
      if(!best||strength>best.strength)best={...pair,strength};
    }
    return best;
  }
  function nearPair(a,b){
    return Math.hypot(a.left[0]-b.left[0],a.left[1]-b.left[1])<=1.65 &&
      Math.hypot(a.right[0]-b.right[0],a.right[1]-b.right[1])<=1.65;
  }
  function evidence(row,ref,turn=0){
    const layers=regionLayers(row.q,ref.background),centers=layers[0];
    const axis=(turn%2+2)%2;
    const dual=!!centers?.some((a,i)=>centers.slice(i+1).some(b=>Math.abs(a.center[axis]-b.center[axis])>=3));
    const pair=thermalPair(layers,axis);
    const [a,b]=[row.a,row.b];
    const radarOK=r=>Array.isArray(r)&&r.length===3&&Number.isInteger(r[0])&&r[0]>=0&&r[0]<=3;
    const both=radarOK(a)&&radarOK(b);
    const c=row.c;
    const bedsideStill=c?.presence===1&&c.motion===1;
    const splitA=split(a)>=ref.ranges[0], splitB=split(b)>=ref.ranges[1];
    const moving=both&&!!((a[0]|b[0])&1);
    // If the moving return is close enough to a wall radar, the triangle
    // inequality places it outside C's 1.5 m vital-sign range. Allow 45 cm
    // for range and mounting error, and require independent motion evidence.
    const farMotion=both && [a,b].some((r,i)=>(r[0]&1) && r[1]>0 && r[1]<=600 &&
      (row.distanceToC?.[i]??0)-r[1]/100>1.95);
    const separateBedside=bedsideStill && c.hasRate===true && farMotion && (a[0]&1) && (b[0]&1) &&
      (dual||row.wifiMotion);
    // A still bedside return and motion elsewhere can coexist during a visit.
    // Require a rate-qualified bedside lock, two spatially separated heat
    // regions and presence on both room radars before using this route.
    const mixedActivity=dual && bedsideStill && c.hasRate===true && moving &&
      a[0]>0 && b[0]>0;
    const corroborated=both && (mixedActivity || separateBedside || (dual && (splitA||splitB || (moving&&bedsideStill&&row.wifiMotion))) ||
      (splitA && splitB && bedsideStill && row.wifiMotion));
    const hasReturn=r=>radarOK(r) && [1,2].some((bit,i)=>(r[0]&bit)&&r[i+1]>0&&r[i+1]<=600);
    const spatialPair=pair && pair.strength>=ref.splitStrength[axis] && hasReturn(a)&&hasReturn(b)?pair:null;
    const entryMotion=moving && (!!(a[0]&1) && !!(b[0]&1) || c?.presence===1 || row.wifiMotion===true);
    // A missing second return alone cannot end a visit. Require a positive
    // thermal observation and in-range returns at both wall stations.
    const singleView=centers?.length===1 && centers[0].span[axis]<=ref.singleWidth[axis] && !pair;
    const haveCoverage=centers!=null && both && a.slice(1).every(Number.isFinite) && b.slice(1).every(Number.isFinite);
    const conflicts=!!(pair || corroborated || (splitA && splitB) ||
      (bedsideStill && c.hasRate===true && farMotion));
    const single=singleView && hasReturn(a) && hasReturn(b) && !splitA && !splitB && !conflicts;
    const empty=both && a[0]===0 && b[0]===0 && c?.presence===0 && centers?.length===0;
    // Use physical ranges only for the return types the station actually saw.
    const ranges=[a,b].map(r=>[1,2].map((bit,i)=>radarOK(r)&&(r[0]&bit)&&r[i+1]>0&&r[i+1]<=600?r[i+1]:null));
    return {pixels:centers?row.q:null,bedsideLock:bedsideStill && c.hasRate===true,footprint:centers?.length===1?centers[0].cells:null, separateBedside:!!separateBedside, centroids:centers?.map(region=>region.center)??[],ranges,single,haveCoverage,conflicts,corroborated:!!corroborated,spatialPair,entryMotion:!!entryMotion,bedsidePresence:c?.presence===1,empty,farMotion,dual,splitA,splitB,bedsideStill,wifiMotion:row.wifiMotion===true};
  }
  const pixelDistance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  function residentReference(samples){
    if(samples.length<4 || samples.at(-1).t-samples[0].t<1600)return null;
    const center=[0,1].map(i=>quantile(samples.map(s=>s.center[i]),.5));
    if(quantile(samples.map(s=>pixelDistance(s.center,center)),.8)>1)return null;
    const ranges=[0,1].map(i=>{
      const values=samples.map(s=>s.ranges[i][1]??s.ranges[i][0]).filter(Number.isFinite);
      if(values.length<4)return null;
      const distance=quantile(values,.5);
      const deviation=quantile(values.map(v=>Math.abs(v-distance)),.75);
      return deviation<=35?{distance,tolerance:Math.max(55,3*deviation+20)}:null;
    });
    // Keep cells repeatedly occupied by the resident and the upper end of
    // their recent footprint size. Both follow the room and camera orientation.
    const counts=new Uint16Array(64),sizes=[];
    for(const s of samples){
      if(!s.cells)continue;
      sizes.push(s.cells.length);
      for(const i of s.cells)counts[i]++;
    }
    const core=[],upper=quantile(sizes,.9);
    for(let i=0;i<64;i++)if(counts[i]>0 && counts[i]>=sizes.length*.65)core.push(i);
    if(!ranges.some(Boolean))return null;
    const frames=samples.map(s=>s.pixels).filter(Boolean);
    let image=null,noise=null;
    if(frames.length>=4){
      image=Array.from({length:64},(_,i)=>quantile(frames.map(q=>q[i]),.5));
      noise=image.map((v,i)=>quantile(frames.map(q=>Math.abs(q[i]-v)),.85));
    }
    return {center,ranges,core,upper,image,noise};
  }
  function compareResident(ref,ev){
    const cells=ev.footprint;
    const retained=ref?.core?.length>=3 && cells &&
      ref.core.filter(i=>cells.includes(i)).length>=ref.core.length*.7;
    const expanded=!!retained && cells.length>=Math.max(ref.upper+4,ref.upper*1.5);
    const visible=retained || (ref && ev.centroids?.some(p=>pixelDistance(p,ref.center)<=1.5));
    if(!visible || !ev.haveCoverage)return {visible:false,extra:false,displaced:0,restored:0};
    let displaced=0,restored=0,stationaryMatch=false;
    for(let i=0;i<2;i++){
      const prior=ref.ranges[i];if(!prior)continue;
      const [moving,still]=ev.ranges[i];
      if(moving!==null && Math.abs(moving-prior.distance)>prior.tolerance)displaced|=1<<i;
      if(still!==null && Math.abs(still-prior.distance)<=prior.tolerance)stationaryMatch=true;
      if([moving,still].some(v=>v!==null && Math.abs(v-prior.distance)<=prior.tolerance))restored|=1<<i;
    }
    // A second warm region can appear above or diagonally from the first in
    // a wall view. Require the original location and an independently changed range.
    const extra=ev.centroids.some(p=>pixelDistance(p,ref.center)>=3);
    return {visible:true,extra,expanded,displaced,restored,stationaryMatch};
  }
  // Compare against the observed resident, so a stationary visitor still
  // contributes heat. Remove whole-frame drift and downweight unstable cells.
  function sceneChange(ref,pixels){
    if(!ref?.image || !pixels)return null;
    const delta=pixels.map((v,i)=>v-ref.image[i]);
    const drift=quantile(delta,.5);
    const excess=delta.map((v,i)=>v-drift-2*ref.noise[i]);
    const patches=regions(excess,null,5);
    const maxCells=Math.max(0,...patches.map(p=>p.cells.length));
    const coreHeld=ref.core.length>=3 && ref.core.filter(i=>delta[i]-drift>=-4-2*ref.noise[i]).length>=.75*ref.core.length;
    return {changed:maxCells>=3,strong:maxCells>=5,coreHeld};
  }
  class Guard {
    constructor(paused=false){this.paused=paused;this.resetHistory()}
    resetHistory(){this.window=[];this.singleWindow=[];this.clearSince=null;this.last=-Infinity;this.residentSamples=[];this.resident=null;this.visitRef=null;this.visitRadars=0;this.mergedVisit=false;this.anchorVotes=[];this.seeds=[];this.entryOffsets=null;this.restoreSince=null}
    emptyAt(now){
      return !this.paused && this.clearSince!=null && this.last-this.clearSince>=2000 && now>=this.last && now-this.last<=750;
    }
    setPaused(value){this.paused=value;this.resetHistory()}
    clearContinuity(){
      const ref=this.visitRef,radars=this.visitRadars,merged=this.mergedVisit,offsets=this.entryOffsets;
      this.resetHistory();
      if(this.paused){this.visitRef=ref;this.visitRadars=radars;this.mergedVisit=merged;this.entryOffsets=offsets}
    }
    observe(t,ev){
      if(t<=this.last)return this.paused;
      if(t-this.last>900)this.clearContinuity();
      this.last=t;
      if(!ev){this.clearContinuity();this.last=t;return this.paused}
      if(ev.empty){this.clearSince??=t}else this.clearSince=null;
      if(this.paused){
        const seen=compareResident(this.visitRef,ev);
        const visitorRange=seen.visible && (seen.displaced & this.visitRadars)!==0 &&
          (!this.entryOffsets || this.entryOffsets.some((offset,i)=>{
            const moving=ev.ranges[i][0],prior=this.visitRef.ranges[i];
            if(!offset || moving===null || !(seen.displaced & (1<<i)))return false;
            // A return moving to the opposite side of the solo range, or most
            // of the way back, is not evidence of the original displacement.
            return (moving-prior.distance)/offset>=.5;
          }));
        // A still visitor may lose their moving return while the outline remains enlarged.
        if(seen.expanded && visitorRange)this.mergedVisit=true;
        const change=this.entryOffsets?sceneChange(this.visitRef,ev.pixels):null;
        const sceneOccupied=!!(change?.changed && change.coreHeld);
        const overlap=(seen.expanded && this.mergedVisit) || sceneOccupied;
        const restored=this.visitRadars!==0 && (seen.restored & this.visitRadars)===this.visitRadars;
        const sceneRestored=this.entryOffsets && change && !change.changed && change.coreHeld;
        if(ev.single && !overlap && !visitorRange && (sceneRestored || restored))this.restoreSince??=t;
        else this.restoreSince=null;
        if(!ev.haveCoverage || ev.conflicts || ev.empty || visitorRange || overlap){
          this.singleWindow=[];
        }else{
          this.singleWindow.push({t,single:ev.single===true});
          // Keep the sample at or immediately before the six-second boundary.
          while(this.singleWindow.length>1 && this.singleWindow[1].t<=t-6000)this.singleWindow.shift();
        }
        if(this.clearSince!=null && t-this.clearSince>=8000){
          const since=this.clearSince;
          this.setPaused(false);
          this.clearSince=since;this.last=t;
        }else if(this.restoreSince!=null && t-this.restoreSince>=(sceneRestored?1600:3500))this.setPaused(false);
        else if(ev.single && this.singleWindow.length && t-this.singleWindow[0].t>=6000){
          // Time-weight the endpoint votes so serial bursts cannot dominate.
          // Missing coverage or contradictory evidence already cleared this window.
          let supported=0;
          for(let i=1;i<this.singleWindow.length;i++){
            const a=this.singleWindow[i-1],b=this.singleWindow[i];
            const duration=b.t-Math.max(t-6000,a.t);
            supported+=duration*(Number(a.single)+Number(b.single))/2;
          }
          if(supported>=4500)this.setPaused(false);
        }
        return this.paused;
      }
      this.residentSamples=this.residentSamples.filter(s=>t-s.t<=4200);
      if(this.resident && t-this.resident.t>7000)this.resident=null;
      const seen=compareResident(this.resident,ev);
      const bothReturn=ev.ranges?.every(r=>r.some(Number.isFinite));
      // Expansion alone is common when a single person changes posture. Require
      // corroboration beyond the wall radar that saw the range change.
      const independentMotion=(seen.stationaryMatch && (seen.displaced===3 || (ev.splitA && ev.splitB))) ||
        ev.separateBedside || (ev.bedsideStill && ev.wifiMotion && (ev.splitA || ev.splitB));
      const change=sceneChange(this.resident,ev.pixels);
      // Remember a brief, separated second region OR a bedside lock with a
      // geometrically distinct moving return. Require independently changed
      // range at the same station again while the new heat patch persists.
      this.seeds=this.seeds.filter(s=>t-s.t<=1400);
      if(bothReturn && seen.displaced && ((seen.extra && ev.spatialPair) ||
          (ev.bedsideLock && ev.farMotion && ev.entryMotion && change?.strong))){
        this.seeds.push({t,mask:seen.displaced});
      }
      let sceneMask=0;
      if(bothReturn && change?.strong && change.coreHeld && ev.entryMotion){
        for(const bit of [1,2]){
          const seeds=this.seeds.filter(s=>s.mask & bit);
          if((seen.displaced & bit) && seeds.length>=2 && t-seeds[0].t>=400)sceneMask|=bit;
        }
      }
      const mergedArrival=seen.expanded && independentMotion;
      const extraReturn=bothReturn && (seen.extra || mergedArrival) && seen.displaced;
      this.anchorVotes=this.anchorVotes.filter(s=>t-s.t<=2400);
      if(extraReturn)this.anchorVotes.push({t,mask:seen.displaced});
      if(ev.single && bothReturn && !(seen.visible && (seen.displaced || seen.expanded))){
        this.residentSamples.push({t,center:ev.centroids[0],ranges:ev.ranges,cells:ev.footprint,pixels:ev.pixels});
        const ref=residentReference(this.residentSamples);
        if(ref)this.resident={...ref,t};
      }
      let arrivalMask=0;
      if(extraReturn){
        // A succession of unrelated A and B spikes must not count as repeat
        // observations from one radar. Score each contributing station separately.
        for(const bit of [1,2]){
          if(!(seen.displaced & bit))continue;
          const votes=this.anchorVotes.filter(s=>s.mask & bit);
          const span=votes.length?t-votes[0].t:0;
          if(votes.length>=4 && span>=1100 && span<=(votes.length-1)*600)arrivalMask|=bit;
        }
      }
      const arrival=arrivalMask!==0;
      this.window.push([t,ev.corroborated,ev.spatialPair,ev.entryMotion,ev.bedsidePresence]);
      this.window=this.window.filter(([at])=>t-at<=3500);
      const yes=this.window.filter(([,v])=>v);
      const traditional=ev.corroborated && yes.length>=4 && yes.at(-1)[0]-yes[0][0]>=1800 &&
          yes.length>=.75*this.window.length;
      // Count only visits with repeat observations at similar image positions.
      // A short dropout between good thermal frames can occur during an entry.
      const matching=ev.spatialPair?this.window.filter(r=>r[2]&&nearPair(ev.spatialPair,r[2])):[];
      const first=matching[0]?.[0]??t;
      const support=this.window.filter(r=>r[0]>=first);
      const enough=matching.length>=4 && matching.length>=support.length*.65;
      const mobile=enough && t-first>=1200 && matching.filter(r=>r[3]).length>=3;
      const quiet=enough && t-first>=2800 && matching.filter(r=>r[4]).length>=matching.length*.8;
      if(traditional||mobile||quiet||arrival||sceneMask){
        const ref=(arrival||sceneMask)?this.resident:null,changed=arrivalMask|sceneMask;
        this.setPaused(true);
        if(sceneMask)this.entryOffsets=ev.ranges.map(([moving],i)=>
          (sceneMask & (1<<i))?moving-ref.ranges[i].distance:null);
        this.last=t;this.visitRef=ref;this.visitRadars=changed;this.mergedVisit=!!(arrival && mergedArrival);
      }
      return this.paused;
    }
  }
  return {fit,evidence,Guard,regions};
})();
if(typeof module!=='undefined')module.exports=RoomOccupancy;
