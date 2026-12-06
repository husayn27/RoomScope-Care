// Rows are unique paired radar/thermal observations, with time in milliseconds.
const DescentWatch = (() => {
  const usable=r=>r.ok&&!r.changed&&!r.multiple&&!r.paused;
  const visible=r=>Number.isFinite(r.x)&&Number.isFinite(r.y);
  const moving=r=>[r.a,r.b].some(a=>a&&(a[0]&1));
  const near=(a,b)=>{
    const diffs=(a||[]).flatMap((v,i)=>Number.isFinite(v)&&Number.isFinite(b?.[i])?[Math.abs(v-b[i])]:[]);
    return diffs.length>0&&Math.max(...diffs)<=.55;
  };
  const median=a=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length/2)];
  function fit(rows){
    // An ordinary bend with a measured return teaches scale, never a positive fall label.
    const phase=(a,b)=>rows.filter(r=>r.t>=a&&r.t<=b);
    if(rows.length<16||rows.some((r,i)=>!usable(r)||(i&&(r.t<=rows[i-1].t||r.t-rows[i-1].t>700))))return null;
    const base=phase(1800,4800), end=phase(16000,19500);
    const stable=part=>part.length>=6&&part.at(-1).t-part[0].t>=2200&&part.every(r=>visible(r)&&r.ranges?.some(Number.isFinite))&&Math.max(...part.map(r=>r.y))-Math.min(...part.map(r=>r.y))<=1;
    if(!stable(base)||!stable(end))return null;
    const anchor=base.at(-1),y=median(base.map(r=>r.y));
    if(end.some(r=>Math.abs(r.y-y)>.7||Math.abs(r.x-anchor.x)>1||!near(anchor.ranges,r.ranges)))return null;
    const motion=phase(5000,12000);
    const drops=[];
    for(let i=1;i<motion.length;i++){
      const a=motion[i-1],b=motion[i];
      if([a,b].every(r=>visible(r)&&Math.abs(r.x-anchor.x)<=1.5&&near(r.ranges,anchor.ranges))&&
        motion.some(r=>Math.abs(r.t-b.t)<=500&&moving(r)))
        drops.push(Math.min(a.y,b.y)-y);
    }
    const drop=Math.max(0,...drops);
    return drop>=1?{dropRows:drop,threshold:Math.max(1,Math.min(1.75,.75*drop))}:null;
  }
  const pair=r=>Array.isArray(r)&&r.length===2&&r.every(n=>Number.isFinite(n)&&n>0);
  const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
  function fitDoor(rows){
    const tail=rows.filter(r=>r.t>=16000&&r.t<=20000);
    if(tail.length<8||tail[0].t>16500||tail.at(-1).t<19500||
      tail.some((r,i)=>!usable(r)||(i&&(r.t<=tail[i-1].t||r.t-tail[i-1].t>700))))return null;
    const pairs=tail.filter(r=>pair(r.ranges));
    if(pairs.length<8)return null;
    const center=[0,1].map(i=>median(pairs.map(r=>r.ranges[i])));
    const held=pairs.filter(r=>distance(r.ranges,center)<=.35);
    if(held.length<.75*tail.length||held.at(-1).t-held[0].t<3000||
      held.at(-1).t<19500||distance(pairs.at(-1).ranges,center)>.35)return null;
    return [0,1].map(i=>median(held.map(r=>r.ranges[i])));
  }
  function towardDoor(path,door){
    if(!pair(door))return false;
    const samples=path.filter(p=>pair(p.ranges));
    const last=samples.at(-1);
    if(!last||distance(last.ranges,door)>.45)return false;
    return samples.some(p=>last.t-p.t>=350&&last.t-p.t<=3000&&
      distance(p.ranges,door)-distance(last.ranges,door)>=.4)&&samples.some(moving);
  }
  class Watch {
    constructor(threshold=1.5,door=null){
      this.door=pair(door)?door:null;
      this.threshold=Number.isFinite(threshold)?Math.max(1,Math.min(1.75,threshold)):1.5;
      this.recent=[];this.event=null;this.last=null;this.events=[];
    }
    record(kind,t){this.events.push({kind,t});this.state=kind}
    finish(kind,t){
      this.record(kind,t);this.event=null;this.recent=[];this.back=null;this.low=null;this.contact=null;
      return this.state;
    }
    review(t){
      if(this.event)this.finish('reviewed',t);
    }
    update(r){
      if(this.last!==null&&r.t<=this.last)return this.state;
      const gap=this.last!==null&&r.t-this.last>700;
      this.last=r.t;
      if(gap||!usable(r)){
        this.recent=[];this.low=null;this.back=null;
        // Keep the short descent window strict. Reacquisition can also use
        // individually fresh, paired frames at the slower live display cadence.
        if((!usable(r)&&!r.waiting)||!this.contact||r.t-this.contact.row.t>1300)this.contact=null;
        if(this.event){
          this.event.interrupted=true;
          const e=this.event;
          if(r.paused||r.multiple||r.changed)e.ambiguous=true;
          if(r.layoutChanged||(r.changed&&r.layoutChanged===undefined))e.layoutChanged=true;
          if(r.paused)e.visitor=true;
          e.path=[];e.clearSince=null;e.approached=false;e.approachAt=-Infinity;e.atDoorAt=-Infinity;
          e.missingSince=null;e.checkIssued=false;
          this.state=e.flagged?'possible-fall':'unresolved';
        }
        else this.state='insufficient';
        if(!usable(r))return this.state;
      }
      // A confirmed vacancy ends routine tracking. An observed descent or a
      // raised fall stays open when a person could be below sensor coverage.
      const clearNow=!visible(r)&&r.a?.[0]===0&&r.b?.[0]===0&&r.bedside===0;
      if(r.empty===true&&clearNow&&(!this.event||(this.event.loss&&!this.event.flagged))){
        if(!this.vacant){this.vacant=true;this.finish('vacant',r.t)}
        return this.state='vacant';
      }
      if(this.vacant){
        const radar=[r.a,r.b].some((p,i)=>p?.[0]>0&&Number.isFinite(r.ranges?.[i]));
        if(!radar||(!visible(r)&&r.bedside!==1))return this.state=!visible(r)&&r.a?.[0]===0&&r.b?.[0]===0&&r.bedside!==1?(this.state==='exit'?'exit':'vacant'):'awaiting-return';
        this.vacant=false;this.finish('resumed',r.t);
      }
      this.recent=this.recent.filter(p=>r.t-p.t<=3000);
      if(!this.event){
        const prev=this.recent.at(-1);
        const anchor=visible(r)&&prev&&visible(prev)&&this.recent.find(p=>
          visible(p)&&prev.t>p.t&&r.t-p.t<=1250&&r.t-prev.t>=80&&
          Math.min(prev.y,r.y)-p.y>=this.threshold&&Math.max(Math.abs(prev.x-p.x),Math.abs(r.x-p.x))<=1.5&&
          near(p.ranges,r.ranges)&&(moving(r)||this.recent.some(h=>h.t>=p.t&&moving(h))));
        if(anchor){
          this.event={t:r.t,y:anchor.y,x:anchor.x,height:anchor.height,path:this.recent.slice(),ranges:[...r.ranges],anchorRanges:[...anchor.ranges]};
          this.low=null;this.back=null;this.record('descent',r.t);
        }else if(!visible(r)&&prev&&visible(prev)){
          // Require an established, uninterrupted thermal contact immediately before loss.
          const track=[];
          for(let i=this.recent.length-1;i>=0;i--){
            const p=this.recent[i];
            if(!visible(p))break;
            track.unshift(p);
          }
          const tracked=track.filter(p=>p.ranges?.some(Number.isFinite));
          const anchor=tracked.at(-1);
          if(tracked.length>=3&&anchor.t-tracked[0].t>=450&&prev.t-anchor.t<=500){
            this.event={t:r.t,y:prev.y,x:prev.x,ranges:[...anchor.ranges],anchorRanges:[...anchor.ranges],
              loss:true,path:track.slice(),moving:track.some(p=>prev.t-p.t<=1200&&moving(p))};
            this.low=null;this.back=null;this.record('lost-view',r.t);
          }
        }else if(!this.state||this.state==='insufficient')this.state='watching';
      }
      this.recent.push(r);
      if(!this.event)return this.state;
      const e=this.event;
      // A plain loss of contact can end elsewhere in the room. Require a
      // continuous single thermal track at its former level (or higher)
      // with a corresponding, consistent radar return on every frame.
      const reviewRequired=e.layoutChanged||(e.visitor&&!e.loss)||(e.flagged&&e.ambiguous);
      if(reviewRequired)return this.state;
      if((e.loss||e.interrupted||e.checkIssued)&&!e.flagged){
        const upperShape=e.loss&&r.height>=4&&r.y<=5&&pair(r.ranges);
        const supported=visible(r)&&(r.y<=e.y+.65||upperShape)&&[r.a,r.b].some((p,i)=>
          p?.[0]>0&&Number.isFinite(r.ranges?.[i])&&r.ranges[i]>0);
        const prior=this.contact;
        if(supported&&(!e.ambiguous||pair(r.ranges))){
          const continuous=prior&&r.t-prior.row.t<=1300&&Math.abs(r.x-prior.row.x)<=1&&Math.abs(r.y-prior.row.y)<=1&&near(r.ranges,prior.row.ranges);
          this.contact={since:continuous?prior.since:r.t,count:continuous?prior.count+1:1,row:r};
          if(this.contact.count>=3&&r.t-this.contact.since>=(e.ambiguous?4000:2000)){
            return this.finish('reacquired',r.t);
          }
        }else this.contact=null;
      }else this.contact=null;
      const back=!e.ambiguous&&visible(r)&&Math.abs(r.y-e.y)<=.65&&Math.abs(r.x-e.x)<=1&&near(r.ranges,e.anchorRanges);
      this.back=back?(this.back??r.t):null;
      if(this.back!==null&&r.t-this.back>=2000){
        return this.finish('returned',r.t);
      }
      if(!e.loss){
        e.missingSince=visible(r)?null:(e.missingSince??r.t);
        if(!e.flagged&&!e.checkIssued&&e.missingSince!=null&&r.t-e.missingSince>=5000){
          e.checkIssued=true;this.record('check-room',r.t);
        }
      }
      if(e.loss||this.door){
        if(pair(r.ranges)){
          e.path.push(r);e.path=e.path.filter(p=>r.t-p.t<=3000);
          if(towardDoor(e.path,this.door))e.doorApproach=true;
          if(!visible(r)&&!e.flagged&&!e.ambiguous&&this.door&&distance(r.ranges,this.door)<=.45){
            if(towardDoor(e.path,this.door))e.approachAt=r.t;
            const recent=e.path.filter(p=>r.t-p.t<=1500&&pair(p.ranges));
            const atMark=recent.filter(p=>distance(p.ranges,this.door)<=.45);
            if(atMark.length>=4&&r.t-atMark[0].t>=650&&atMark.length>=.75*recent.length&&
              (r.t-e.approachAt<=3000||r.t-e.atDoorAt<=700)){
              e.atDoorAt=r.t;
              if(this.state!=='at-door')this.record('at-door',r.t);
            }
          }
        }
        const clear=!visible(r)&&r.a?.[0]===0&&r.b?.[0]===0&&r.bedside!==1;
        if(clear&&e.clearSince==null){
          const last=e.path.at(-1);
          e.approached=!!last&&r.t-last.t<=700&&(towardDoor(e.path,this.door)||
            (this.door&&pair(last.ranges)&&distance(last.ranges,this.door)<=.45&&r.t-e.atDoorAt<=700));
        }
        e.clearSince=clear?(e.clearSince??r.t):null;
        if(!e.flagged&&!e.ambiguous&&e.approached&&e.clearSince!=null&&r.t-e.clearSince>=2000){
          this.vacant=true;return this.finish('exit',r.t);
        }
        if(!e.flagged&&this.state==='at-door'&&r.t-e.atDoorAt>1000&&(!clear||!e.approached)){
          e.checkIssued=false;this.record('lost-view',r.t);
        }
        if(e.loss)e.missingSince=visible(r)?null:(e.missingSince??r.t);
        if(e.loss&&!e.flagged&&!e.interrupted&&this.state!=='at-door'&&!e.checkIssued&&
          e.missingSince!=null&&r.t-e.missingSince>=5000){
          e.checkIssued=true;this.record('check-room',r.t);
        }
      }
      // Near the lower edge, the camera can retain a small part of the body
      // while the stationary radar ranges jump to unrelated reflectors.
      if(!e.loss&&!e.flagged&&!e.interrupted&&r.t-e.t<=4000&&e.height>=4){
        const bottom=visible(r)&&r.zone!=='bed'&&r.y>=5.5&&r.y-e.y>=1.75&&
          Math.abs(r.x-e.x)<=1.5&&r.height>0&&r.height<=Math.min(3,e.height/2);
        if(!bottom){e.edgeSince=null;e.edgeSupport=[]}
        else{
          e.edgeSince??=r.t;
          e.edgeSupport??=[];
          const supported=r.ranges.some((v,i)=>Number.isFinite(v)&&Number.isFinite(e.ranges[i])&&
            Math.abs(v-e.ranges[i])<=.55&&[r.a,r.b][i]?.[0]>0);
          if(supported)e.edgeSupport.push(r.t);
          const hits=e.edgeSupport;
          if(r.t-e.edgeSince>=1500&&hits.length>=3&&hits.at(-1)-hits[0]>=450&&
            r.t-hits.at(-1)<=900&&r.a?.[0]>0&&r.b?.[0]>0){
            e.flagged=true;e.thermal='sustained low shape';this.record('possible-fall',r.t);
          }
        }
      }
      const stayed=near(e.ranges,r.ranges)&&!moving(r)&&[r.a,r.b].some(a=>a?.[0]===2);
      // An echo after someone leaves camera coverage supplies range, not posture.
      // A blind interval can support an already observed descent away from the door.
      const atDoor=this.door&&[e.ranges,r.ranges].some(p=>pair(p)&&distance(p,this.door)<=.5);
      const blindDescent=!visible(r)&&!atDoor&&!e.doorApproach;
      const low=visible(r)?r.y>=e.y+this.threshold*.8:blindDescent;
      this.low=!e.loss&&low&&stayed?(this.low??r.t):null;
      if(!e.flagged&&this.low!==null&&r.t-this.low>=1500){
        e.flagged=true;e.thermal=visible(r)?'lower':'out of view';this.record('possible-fall',r.t);
      }
      return this.state;
    }
  }
  const message={
    'lost-view':'Lost thermal contact. Checking radar presence and the doorway.',
    'check-room':'Check room · thermal contact lost; the sensors could not establish an exit or recovery.',
    'at-door':'Radar returns match the doorway. Waiting to see whether the room clears.',
    vacant:'Room empty. Monitoring will resume automatically on return.',
    'awaiting-return':'Waiting for radar and thermal or bedside presence to confirm a return.',
    resumed:'Presence detected. Monitoring resumed automatically.',
    exit:'Likely exit · both radar ranges approached the marked doorway, then the thermal view and both radars cleared.',
    watching:'Watching for downward motion with radar movement.',
    insufficient:'Waiting for usable paired thermal and radar samples.',
    descent:'Downward motion with radar movement. Checking what follows.',
    'possible-fall':'Possible fall pattern · stationary radar presence near the last thermal location. Awaiting evidence of recovery.',
    unresolved:'Tracking was interrupted. Checking fresh thermal and radar readings.',
    reviewed:'Room check recorded. Watching for new events.',
    reacquired:'Tracking resumed with consistent thermal and radar contact.',
    returned:'Warm shape and radar range returned to the pre-descent position for two seconds.'
  };
  return {Watch,fit,fitDoor,message};
})();
if(typeof module!=='undefined')module.exports=DescentWatch;
