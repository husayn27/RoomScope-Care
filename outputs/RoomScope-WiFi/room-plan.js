// Floor coordinates in metres left and down from the top-right corner.
const RoomPlan=(()=>{
  const ids=['A','B','C'],walls=['top','right','bottom','left'];
  const kits={
    A:{name:'Thermal camera and room radar',parts:'ESP32 with the square AMG8833 thermal camera and a second LD2410C radar',aim:'Face both sensors into the room. Give the camera a clear view of the chair and the side of the bed.'},
    B:{name:'Room radar',parts:'ESP32 with one LD2410C radar',aim:'Point the radar into the room across the usual walking path.'},
    C:{name:'Bedside breathing and heart sensor',parts:'ESP32 with one C1001 radar',aim:'Aim the radar at the chest in the usual resting position on the bed. Check the chair separately if it also needs bedside coverage.'}
  };
  function mountMeasurement(wall){
    if(wall==='top'||wall==='bottom')return {corner:wall+'-right',direction:'left',axis:'width'};
    return {corner:'top-'+wall,direction:'down',axis:'depth'};
  }
  function legacy([width,depth,right,top],swapped=true){
    return {width,depth,A:{wall:swapped?'top':'right',offset:swapped?top:right},
      B:{wall:swapped?'right':'top',offset:swapped?right:top},C:{wall:'left',offset:right}};
  }
  function point(p,id){
    const {wall,offset}=p[id];
    if(wall==='top'||wall==='bottom')return [offset,wall==='top'?0:p.depth];
    return [wall==='left'?p.width:0,offset];
  }
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  function error(p){
    if(!p||![p.width,p.depth].every(v=>Number.isFinite(v)&&v>0&&v<=100))return 'Enter a room width and depth between 0 and 100 metres.';
    for(const id of ids){
      const s=p[id];
      if(!s||!walls.includes(s.wall)||!Number.isFinite(s.offset)||s.offset<0||s.offset>(['top','bottom'].includes(s.wall)?p.width:p.depth))return 'Station '+id+' needs an offset on its selected wall.';
    }
    if(distance(point(p,'A'),point(p,'B'))<0.01)return 'The two ranging stations must have different positions.';
    return '';
  }
  function key(p,swapped=true){
    const first=p[swapped?'B':'A'],second=p[swapped?'A':'B'];
    if(first.wall==='right'&&second.wall==='top'&&p.C.wall==='left'&&p.C.offset===first.offset)
      return JSON.stringify([swapped,p.width,p.depth,first.offset,second.offset]);
    return JSON.stringify(['room-v2',p.width,p.depth,...ids.flatMap(id=>[p[id].wall,p[id].offset])]);
  }
  // Classify all plausible floor cells, including range uncertainty and ambiguous intersections.
  function bedZone(plan,bed,ranges){
    if(error(plan)||!bed||!['x','y','width','depth'].every(k=>Number.isFinite(bed[k]))||
       bed.x<0||bed.y<0||bed.width<=0||bed.depth<=0||bed.x+bed.width>plan.width||bed.y+bed.depth>plan.depth||
       !ranges.every(d=>Number.isFinite(d)&&d>0))return 'unknown';
    const step=Math.max(.1,plan.width/60,plan.depth/60),anchors=ids.slice(0,2).map(id=>point(plan,id));
    let inside=false,outside=false;
    for(let x=0;x<=plan.width;x+=step)for(let y=0;y<=plan.depth;y+=step){
      if(anchors.some((a,i)=>Math.abs(distance(a,[x,y])-ranges[i])>.25+step/2))continue;
      if(x>=bed.x&&x<=bed.x+bed.width&&y>=bed.y&&y<=bed.y+bed.depth)inside=true;
      else outside=true;
      if(inside&&outside)return 'unknown';
    }
    return inside?'bed':outside?'outside':'unknown';
  }
  function drift(reference,p){
    if(error(reference)||error(p))return Infinity;
    if(ids.some(id=>reference[id].wall!==p[id].wall))return Infinity;
    return Math.max(Math.abs(reference.width-p.width),Math.abs(reference.depth-p.depth),
      ...ids.map(id=>distance(point(reference,id),point(p,id))));
  }
  return {drift,ids,walls,kits,mountMeasurement,legacy,point,distance,error,key,bedZone};
})();
if(typeof module!=='undefined')module.exports=RoomPlan;
