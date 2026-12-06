// One installer, two independent passes. Keep reference fitting separate from checking.
const StaffCalibration=(()=>{
  const inNode=typeof module!=='undefined';
  const partial=inNode?require('./partial.js'):PartialFusion;
  const occupancy=inNode?require('./occupancy.js'):RoomOccupancy;
  const order=[0,1,2,3,4,2,4,1,3,0],size=24,prep=20;
  const prompts=[
    ['Leave the room','Take everyone outside and leave the door as it normally is. Return at the next cue.'],
    ['Walk across the room','Walk at a normal pace between the doorway and the chair. Keep walking until the next cue.'],
    ['Stand near the bed','Stand comfortably beside the bed and stay in that spot.'],
    ['Sit in the usual chair','Sit upright in the chair and rest your hands.'],
    ['Lie on the bed','Use the usual resting position. Only the staff member performing setup should be in the room.']
  ];
  function fingerprint(model){
    let h=2166136261;for(const ch of JSON.stringify(model))h=Math.imul(h^ch.charCodeAt(0),16777619);
    return (h>>>0).toString(16);
  }
  function adapt(base,rows,examples){
    const m=partial.predict(examples,rows,['a','b','q']);
    if(!m||m.confidence<.56)return base;
    const rank=base.indexOf(Math.max(...base));
    // Never use a staff example to promote an occupied scene to empty or an unseen posture to lying on bed.
    if(m.label===0||m.label===4||rank===0||base[m.label]<.12)return base;
    return base.map((p,i)=>.72*p+.28*m.probabilities[i]);
  }
  function validate(fit,check,engine,base,prior,previousBackground){
    for(const pass of [fit,check]){
      if(pass.length!==5||new Set(pass.map(c=>c.label)).size!==5||pass.some(c=>!Number.isInteger(c.label)||c.label<0||c.label>4||c.rows.length!==size))
        throw Error('Both passes need a complete recording of every activity.');
      if(pass.some(c=>partial.windows(c).length!==size/8 || c.rows.some(r=>!engine.valid(r)||(base.wifi&&r.w===null))))
        throw Error('A recording has missing or interrupted readings. Repeat the guide with the stations online.');
    }
    const examples=partial.train(fit),background=occupancy.fit(fit).background;
    const scores=()=>Array(5).fill(0),before=scores(),after=scores(),oldHeat=scores(),newHeat=scores();
    for(const clip of check){
      const k=clip.label;
      const windows=partial.windows(clip);
      for(const rows of windows){
        const p=engine.predict(base,rows);
        const previous=prior?.examples?.length?adapt(p,rows,prior.examples):p;
        before[k]+=Number(engine.decision(previous)===k);
        after[k]+=Number(engine.decision(adapt(p,rows,examples))===k);
      }
      for(const r of clip.rows){
        const hit=bg=>(occupancy.regions(r.q,bg,7).length>0)===(k!==0);
        oldHeat[k]+=Number(hit(previousBackground));newHeat[k]+=Number(hit(background));
      }
    }
    const sum=v=>v.reduce((a,b)=>a+b,0);
    const better=(v,old)=>v.every((n,i)=>n>=old[i])&&sum(v)>sum(old);
    const useModel=better(after,before)&&after.every(n=>n>=2);
    const useBackground=newHeat.every((n,i)=>n>=size*.75&&n>=oldHeat[i]);
    return {examples:useModel?examples:prior?.examples||[],background:useBackground?background:prior?.background||null,
      useModel,useBackground,before,after,usable:(useModel?after:before).every(n=>n>=2)&&sum(useModel?after:before)>=12};
  }
  class Run{
    constructor(now){this.step=0;this.clips=[];this.prepare(now)}
    prepare(now){this.phase='prepare';this.until=now+prep*1000;this.rows=[];this.seen=null;this.error=''}
    retry(now){this.prepare(now)}
    interrupt(reason){this.phase='retry';this.rows=[];this.error=reason}
    update(now,sample,reason){
      if(!['prepare','capture'].includes(this.phase))return;
      if(this.phase==='prepare'){
        if(now<this.until)return;
        this.phase='capture';this.start=now;this.seen=sample?.t;return;
      }
      if(reason){this.interrupt(reason);return}
      if(sample&&(this.seen==null||sample.t>this.seen)&&sample.t>=this.start){
        if(this.seen!=null&&sample.t-this.seen>900)this.rows.length-=this.rows.length%8;
        this.seen=sample.t;this.rows.push({...sample.row,t:sample.t});
      }
      if(this.rows.length===size){
        this.clips.push({label:order[this.step],rows:this.rows});
        if(++this.step===order.length)this.phase='complete';else this.prepare(now);
      }else if(now-this.start>33000)this.interrupt('The stations did not deliver enough synchronized readings. Check their connections and retry this step.');
    }
  }
  return {Run,order,prompts,size,prep,validate,adapt,fingerprint};
})();
if(typeof module!=='undefined')module.exports=StaffCalibration;
