// Two-dimensional installation screening. Coordinates are metres from the top-right corner.
const RoomCoverage=(()=>{
  const geometry=typeof module==='undefined'?RoomPlan:require('./room-plan.js');
  const normal={top:[0,1],bottom:[0,-1],right:[1,0],left:[-1,0]};
  function radarLimit(m){return Number.isFinite(m)&&m>0&&m<=5?m:5}
  function withinBeam(plan,id,xy,radius,halfAngle){
    const origin=geometry.point(plan,id),n=normal[plan[id].wall];
    const dx=xy[0]-origin[0],dy=xy[1]-origin[1],r=Math.hypot(dx,dy);
    return r>0&&r<=radius&&(dx*n[0]+dy*n[1])/r>=Math.cos(halfAngle*Math.PI/180)-1e-10;
  }
  function point(plan,xy,limit=5){
    const radius=radarLimit(limit);
    return {dual:['A','B'].every(id=>withinBeam(plan,id,xy,radius,60)),thermal:withinBeam(plan,'B',xy,7,30)};
  }
  function room(plan,limit=5){
    const problem=geometry.error(plan);
    if(problem)throw Error(problem);
    const corners=[[0,0],[0,plan.depth],[plan.width,0],[plan.width,plan.depth]];
    const radius=radarLimit(limit);
    const farthest=['A','B'].map(id=>Math.max(...corners.map(c=>geometry.distance(c,geometry.point(plan,id)))));
    let dual=0,joint=0;const cells=[],n=50;
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const p=point(plan,[(x+.5)*plan.width/n,(y+.5)*plan.depth/n],radius);
      dual+=Number(p.dual);joint+=Number(p.dual&&p.thermal);
      cells.push(p.dual?(p.thermal?2:1):0);
    }
    return {n,cells,radius,farthest,rangeFits:farthest.every(v=>v<=radius),dual:dual/(n*n),joint:joint/(n*n)};
  }
  function vitalRange(distance){
    return !Number.isFinite(distance)||distance<=0?'Measure the straight-line distance from C to the chest.':
      distance>=.4&&distance<=1.5?'Inside specified vital-sign range. Verify while still.':'Outside specified vital-sign range.';
  }
  return {radarLimit,point,room,vitalRange};
})();
if(typeof module!=='undefined')module.exports=RoomCoverage;
