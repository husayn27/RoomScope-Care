// Independent observations. Thermal height is an image extent, not a measured body height.
const RoomSafety=(()=>{
  const geometry=typeof module==='undefined'?RoomPlan:require('./room-plan.js');
  const occupancy=typeof module==='undefined'?RoomOccupancy:require('./occupancy.js');
  const labels=['Empty room','Walking','Standing still','Sitting upright','Lying on bed','Lying on floor','Fall event'];
  const protocols={'Standing still':2,'Walking':1,'Sitting upright':3,'Lying on bed':4,'Empty room':0,
    'Lying on floor':5,'Intentional lie-down':5,'Mat simulation · forward':6,'Mat simulation · backward':6,
    'Mat simulation · sideways':6,'Controlled chair slump':6,'Empty · warm bedding':0,'Empty · vacated chair':0,'Empty · airflow':0,'Empty · sunlight':0,'Empty · pet only':0,'Sitting on floor':3,'Bending down':null};
  function range(r){
    if(!Array.isArray(r))return null;
    const d=r.slice(1).filter((n,i)=>(r[0]&(1<<i))&&n>0&&n<=600);
    return d.length&&Math.max(...d)-Math.min(...d)<=65?d.reduce((a,b)=>a+b,0)/d.length/100:null;
  }
  function observe(row,plan,bed,background,turn){
    const ranges=[range(row.a),range(row.b)];
    const blobs=background&&occupancy.regions(row.q,background,7);
    const shapes=blobs?.map(blob=>{
      const points=blob.cells.map(index=>{
        let x=index%8,y=index>>3;
        for(let k=0;k<turn;k++)[x,y]=[7-y,x];
        return [x,y];
      });
      const ys=points.map(p=>p[1]);
      return {x:points.reduce((n,p)=>n+p[0],0)/points.length,y:ys.reduce((a,b)=>a+b,0)/ys.length,height:Math.max(...ys)-Math.min(...ys)+1};
    })??[];
    return {zone:geometry.bedZone(plan,bed,ranges),ranges,shapes,heat:blobs?shapes.length>0:null,
      moving:[row.a,row.b].some(r=>r&&(r[0]&1)!==0),radar:[row.a,row.b].some(r=>range(r)!==null)};
  }
  class FloorGuard{
    update(t,obs,s,context){
      if(this.last==null||t-this.last>900||t<=this.last){this.frames=[];this.lowSince=null;this.drop=null;this.unknownSince=null;}
      this.last=t;
      const shape=obs.shapes.reduce((low,b)=>!low||b.y>low.y?b:low,null);
      const low=shape&&shape.y>=s.floorRow&&shape.height<=3&&obs.radar;
      this.frames=this.frames.filter(f=>t-f.t<=1800);
      if(low && this.frames.some(f=>f.shape&&shape.y-f.shape.y>=1.5&&f.shape.height-shape.height>=1&&
          (f.moving||obs.moving||obs.ranges.some((r,i)=>r&&f.ranges[i]&&Math.abs(r-f.ranges[i])>=.25))))this.drop=t;
      this.frames.push({t,shape,moving:obs.moving,ranges:obs.ranges});
      if(!low||obs.moving)this.lowSince=null;
      else this.lowSince??=t;
      const floor=!!low&&obs.zone==='outside';
      const fall=!!low&&obs.zone!=='bed'&&this.drop!=null&&t-this.drop<=6000&&this.lowSince!=null&&t-this.lowSince>=800;
      const unknown=!context.empty&&(context.uncertain||(!!low&&obs.zone==='unknown'));
      this.unknownSince=unknown?(this.unknownSince??t):null;
      return {floor,fall,unknown,prolonged:this.unknownSince!=null&&t-this.unknownSince>=s.uncertainSeconds*1000,
        title:fall?'Possible fall':floor?'Possible person on floor':unknown?'Uncertain':null};
    }
  }
  function corroborate(single,empty,heat,a,b){
    if(empty===true&&heat===false&&a?.[0]===0&&b?.[0]===0)return 'empty';
    if(!empty&&single===true&&heat===true&&range(a)!==null&&range(b)!==null)return 'occupied';
    return 'uncertain';
  }
  return {corroborate,labels,protocols,range,observe,FloorGuard};
})();
if(typeof module!=='undefined')module.exports=RoomSafety;
