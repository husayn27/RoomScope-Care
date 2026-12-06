// Sample each second of elapsed time once. A stalled stream counts as lost coverage.
function coverageSlot(v, fresh) {
  const online=Boolean(fresh && v?.online && v.mode===2);
  const still=online && v.presence===1 && v.motion===1;
  const inRange=(value,low,high)=>Number.isInteger(value) && value>=low && value<=high;
  return {online,still,heart:still && inRange(v.heart,60,100),breath:still && inRange(v.breath,10,25)};
}
function mountReport(slots){
  const count=key=>slots.filter(s=>s?.[key]).length;
  return 'Heart '+count('heart')+'/30 s · breathing '+count('breath')+'/30 s · still '+count('still')+'/30 s · C online '+count('online')+'/30 s';
}
// Interpolate between reported ranges at one common host time. Never extrapolate.
function alignedRanges(stations,now){
  const traces=stations.map(s=>s.trace);
  if(stations.some(s=>!s.port||s.d===null)||traces.some(q=>!q?.length))return null;
  const last=traces.map(q=>q[q.length-1].t),t=Math.min(...last);
  if(now-t>800 || Math.max(...last)-t>350)return null;
  const ranges=[];
  for(const q of traces){
    const j=q.findIndex(v=>v.t>=t);
    if(j<0)return null;
    if(q[j].t===t){ranges.push(q[j].r);continue}
    if(!j || q[j].t-q[j-1].t>450)return null;
    const lo=q[j-1],hi=q[j];
    ranges.push(lo.r+(hi.r-lo.r)*(t-lo.t)/(hi.t-lo.t));
  }
  return {ranges,t};
}
function crossingAngle([x,y],a,b) {
  const dx=x-b,dy=y-a;
  const denom=Math.hypot(x,dy)*Math.hypot(dx,y);
  return denom?Math.asin(Math.min(1,Math.abs(x*y-dy*dx)/denom))*180/Math.PI:0;
}
if(typeof module!=='undefined')module.exports={coverageSlot,mountReport,alignedRanges,crossingAngle};

function markStatistics(slots){
  const errors=slots.filter(Number.isFinite).sort((a,b)=>a-b);
  if(!errors.length)return '0/'+slots.length+' seconds with one usable fix';
  const middle=Math.floor(errors.length/2);
  const median=errors.length%2?errors[middle]:(errors[middle-1]+errors[middle])/2;
  const rmse=Math.sqrt(errors.reduce((sum,e)=>sum+e*e,0)/errors.length);
  return errors.length+'/'+slots.length+' seconds with one usable fix · median '+Math.round(100*median)+' cm · RMS '+Math.round(100*rmse)+' cm';
}
if(typeof module!=='undefined')module.exports.markStatistics=markStatistics;

// The horizontal separation between C and each anchor is known even without a
// unique map intersection. The horizontal target range is at most its slant range.
function minimumDistanceToC([w,,a,b],ranges,bands){
  const separations=[w,Math.hypot(w-b,a)];
  const bounds=ranges.map((r,i)=>Number.isFinite(r)&&r>0?separations[i]-r-bands[i]:null).filter(Number.isFinite);
  return bounds.length?Math.max(0,...bounds):null;
}
if(typeof module!=='undefined')module.exports.minimumDistanceToC=minimumDistanceToC;

function anchorAngle(p,first,second){
  const ax=p[0]-first[0],ay=p[1]-first[1],bx=p[0]-second[0],by=p[1]-second[1];
  const length=Math.hypot(ax,ay)*Math.hypot(bx,by);
  return length?Math.asin(Math.min(1,Math.abs(ax*by-ay*bx)/length))*180/Math.PI:0;
}
