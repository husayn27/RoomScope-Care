// Floor coordinates in metres left and down from the top-right corner.
const RoomPlan=(()=>{
  const ids=['A','B','C'],walls=['top','right','bottom','left'];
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
  return {ids,walls,legacy,point,distance,error,key};
})();
if(typeof module!=='undefined')module.exports=RoomPlan;
