// Summarize one supervised trial. Rows carry receiver time in ms and one new thermal frame each.
const TrackingCheck = (() => {
  const median = values => {
    const v = values.slice().sort((a,b)=>a-b), i = Math.floor(v.length/2);
    return v.length%2 ? v[i] : (v[i-1]+v[i])/2;
  };
  function continuous(rows,start,end) {
    const part=rows.filter(r=>r.t>=start&&r.t<=end);
    if(part.length<4||part[0].t-start>700||end-part.at(-1).t>700||
      part.some((r,i)=>!r.ok||(i>0&&r.t-part[i-1].t>700)))return null;
    return part;
  }
  function summarize(rows,end=20000) {
    const insufficient=reason=>({signal:'inconclusive',detail:reason});
    const base=continuous(rows,1500,5000), tail=continuous(rows,end-3500,end);
    if(!base||!tail)return insufficient('Fresh thermal and paired radar samples are needed at the start and end.');
    const seen=base.filter(r=>Number.isFinite(r.y)&&r.radar.some(Boolean));
    if(seen.length<.75*base.length)return insufficient('A single warm region and radar presence were not consistently visible at the start.');
    if(rows.some(r=>r.multiple||r.paused||r.changed))return insufficient('Multiple targets, a visitor pause or a station or layout change interrupted the trial.');
    const share=fn=>tail.filter(fn).length/tail.length;
    // Two distinct lower observations limit one-frame jumps. A gap restarts the comparison.
    let recent=[],descent=false;
    for(const r of rows.filter(r=>r.t>=4500)){
      if(!r.ok||!Number.isFinite(r.y)||!Number.isFinite(r.x)||!r.radar.some(Boolean)||
        (recent.length&&r.t-recent.at(-1).t>700))recent=[];
      if(!r.ok||!Number.isFinite(r.y)||!Number.isFinite(r.x)||!r.radar.some(Boolean))continue;
      recent=recent.filter(h=>r.t-h.t<=1250);
      const previous=recent.at(-1);
      if(previous&&recent.some(h=>previous.t>h.t&&r.t-previous.t>=100&&
        Math.min(previous.y,r.y)-h.y>=1.5&&Math.max(Math.abs(previous.x-h.x),Math.abs(r.x-h.x))<=1.5))descent=true;
      recent.push(r);
    }
    const report=(signal,detail)=>({signal,descent,detail:descent?'Downward movement observed. '+detail:detail});
    if(share(r=>r.y===null&&r.radar.every(v=>v===false))>=.85){
      if(tail.some(r=>r.bedside===1))return insufficient('The room radars and thermal view cleared while the bedside sensor still reported presence.');
      return report('cleared','The thermal view and both room radars cleared.');
    }
    if(share(r=>r.y===null&&r.radar.some(Boolean))>=.8)
      return report('radar-only','The warm region disappeared while at least one room radar continued detecting presence.');
    const visible=tail.filter(r=>Number.isFinite(r.y)&&r.radar.some(Boolean));
    if(visible.length>=.8*tail.length){
      const delta=median(visible.map(r=>r.y))-median(seen.map(r=>r.y));
      return delta>=1 ? report('lower','The warm region settled lower in the image with radar presence.') :
        report('visible','A warm region and radar presence remained visible.');
    }
    return insufficient('The thermal and radar readings did not settle into a consistent pattern.');
  }
  // Trial-only rule. Image rows are relative to the initial seated reference.
  function assessTransfer(rows){
    const inconclusive=detail=>({signal:'inconclusive',detail});
    if(rows.length<2||rows.some((r,i)=>!Number.isFinite(r.t)||!r.ok||r.multiple||r.changed||r.paused||
      (i&&(r.t<=rows[i-1].t||r.t-rows[i-1].t>700))))
      return inconclusive('Interrupted or ambiguous sensor coverage.');
    const base=continuous(rows,1250,4750),end=rows.at(-1).t;
    const tail=continuous(rows,end-3000,end);
    if(!base||!tail||end<19000)return inconclusive('A full seated reference and final three seconds are needed.');
    const visible=r=>Number.isFinite(r.x)&&Number.isFinite(r.y)&&r.radar?.some(Boolean);
    const baseSeen=base.filter(visible);
    if(baseSeen.length<.85*base.length)return inconclusive('The initial seated reference was unclear.');
    const seat=median(baseSeen.map(r=>r.y)),x=median(baseSeen.map(r=>r.x));
    if(baseSeen.some(r=>Math.abs(r.y-seat)>1||Math.abs(r.x-x)>1.5))return inconclusive('The seated reference moved.');
    let upSince=null,stood=false,lastHigh=null,firstLow=null,drop=null;
    for(const r of rows.filter(r=>r.t>=5000)){
      if(!visible(r)||Math.abs(r.x-x)>1.5){lastHigh=null;upSince=null;firstLow=null;continue}
      if(r.y<=seat-1){
        upSince??=r.t;
        if(r.t-upSince>=650)stood=true;
        if(stood)lastHigh=r;
        firstLow=null;continue;
      }
      upSince=null;
      if(!lastHigh||r.y<seat+1||r.y-lastHigh.y<2){firstLow=null;continue}
      if(r.t-lastHigh.t>1250){lastHigh=null;firstLow=null;continue}
      firstLow??=r;
      if(!drop&&r.t-firstLow.t>=100){
        const moving=rows.some(f=>f.t>=lastHigh.t-350&&f.t<=r.t&&[f.a,f.b].some(v=>v&&(v[0]&1)));
        if(moving)drop={t:firstLow.t,from:lastHigh.y,to:r.y,ranges:r.ranges||[]};
      }
    }
    if(!stood)return inconclusive('A sustained rise above the seated reference was not observed.');
    const matches=(fn)=>tail.filter(fn).length>=.85*tail.length;
    if(matches(r=>visible(r)&&Math.abs(r.x-x)<=1.5&&Math.abs(r.y-seat)<=.75))
      return {signal:'chair-return',detail:'Standing and a return to the original seated level were observed.'};
    const stayedLow=drop&&rows.filter(r=>r.t>=drop.t).every(r=>visible(r)&&
      r.y>=seat+.75&&Math.abs(r.x-x)<=1.5&&r.zone!=='bed');
    if(stayedLow&&tail[0].t>=drop.t&&matches(r=>visible(r)&&r.y>=seat+1&&Math.abs(r.x-x)<=1.5&&r.zone!=='bed'&&
      [r.a,r.b].every(v=>!(v?.[0]&1))&&[r.a,r.b].some((v,i)=>v?.[0]===2&&
        Number.isFinite(drop.ranges[i])&&Number.isFinite(r.ranges?.[i])&&Math.abs(r.ranges[i]-drop.ranges[i])<=.55))){
      return {signal:'possible-fall',eventMs:drop.t,detail:'Possible fall pattern in this trial. A rapid descent ended below the seated reference with sustained stationary radar presence.'};
    }
    return inconclusive('The sensors could not establish how the descent ended. The floor may be outside the thermal view.');
  }
  // One prototype per labeled recording. Never fit on a check clip.
  function postureSample(rows) {
    const part=continuous(rows,0,19500);
    const fail=detail=>({signal:'inconclusive',detail});
    if(!part||part.some(r=>r.paused||r.changed||r.multiple))
      return fail('Capture interrupted or multiple targets visible. No posture learned.');
    const visible=part.filter(r=>Number.isFinite(r.y)&&Number.isFinite(r.height)&&r.ranges?.some(Number.isFinite));
    const share=visible.length/part.length;
    if(share<.8){
      if(part.filter(r=>r.y===null&&r.radar.every(v=>v===false)&&r.bedside!==1).length>=.9*part.length)
        return {signal:'clear',detail:'The sensors were clear during this recording.'};
      return fail('No consistent thermal shape with radar presence. Posture is unobservable at this spot.');
    }
    const ordered=visible.map(r=>r.y).sort((a,b)=>a-b);
    if(ordered[Math.floor(.9*ordered.length)]-ordered[Math.floor(.1*ordered.length)]>1.25)
      return fail('The thermal position varied too much for a still-posture reference.');
    return {signal:'visible',features:[median(ordered),median(visible.map(r=>r.height))],
      detail:'One steady thermal shape was visible with radar presence.'};
  }
  function comparePosture(sample,refs) {
    if(sample.signal!=='visible')return sample;
    if(!['floor','chair'].every(label=>refs.some(r=>r.label===label))||!refs.some(r=>r.label==='empty'))
      return {signal:'incomplete',detail:'Collect floor, seated-chair and empty-room references before a blind check.'};
    const score=label=>Math.min(...refs.filter(r=>r.label===label).map(r=>
      Math.hypot(sample.features[0]-r.features[0],.65*(sample.features[1]-r.features[1]))));
    const floor=score('floor'),chair=score('chair');
    if(Math.min(floor,chair)>1.4||Math.abs(floor-chair)<.8)
      return {signal:'inconclusive',detail:'This shape does not clearly distinguish floor from chair.'};
    return floor<chair?{signal:'floor-like',detail:'This posture resembles the floor reference at the calibrated spot.'}:
      {signal:'chair-like',detail:'This posture resembles the seated-chair reference.'};
  }
  function replayDescent(){
    const inputs=Array.from({length:81},(_,i)=>{
      const t=i*250, moving=t>=9750&&t<=10250;
      return {t,ok:true,x:3,y:t<5250?4:t<10000?2:6,radar:[true,false],ranges:[1.5,null],
        a:moving?[1,150,0]:[2,0,150],b:[0,0,0],zone:'outside'};
    });
    return assessTransfer(inputs);
  }
  return {summarize,assessTransfer,replayDescent,postureSample,comparePosture};
})();
if(typeof module!=='undefined')module.exports=TrackingCheck;

class TrackingCheckPanel {
  constructor(care){
    this.care=care;
    const section=document.createElement('details');
    section.className='c-card c-setup';
    section.innerHTML='<summary>Test room tracking</summary><p>Follow the countdown for your selected action. For the seated transfer, begin seated and return to the same chair.</p><label>Action <select><option value="bend">Calibrate downward motion · bend and straighten</option><option value="controlled-lower">Standing to lying on the bed · controlled movement</option><option value="chair">Sit normally in the chair</option><option value="door">Mark the doorway · stand in the opening</option><option value="exit">Test an ordinary walk out</option><option value="transfer">Seated → standing → seated</option><optgroup label="Learn floor posture"><option value="posture-floor">Learn · lying on the floor</option><option value="posture-chair">Learn · seated in the chair</option><option value="posture-empty">Learn · empty room</option><option value="posture-check">Check posture · no label</option></optgroup></select></label><button data-start>Start 20-second check</button> <button data-save hidden>Save sensor trace</button><p role="status"></p><button data-example>Replay simulated descent</button><p data-example-result role="status"></p><div><button type="button" data-watch>Start descent watch</button> <span data-watch-status role="status"></span></div>';
    care.querySelector('[data-view=setup]').append(section);
    this.action=section.querySelector('select');this.start=section.querySelector('[data-start]');
    this.save=section.querySelector('[data-save]');this.status=section.querySelector('[role=status]');
    this.example=section.querySelector('[data-example]');
    this.watchButton=section.querySelector('[data-watch]');
    this.watchStatus=section.querySelector('[data-watch-status]');
    if(care.ui?.watchReviewed)care.ui.watchReviewed.onclick=()=>{
      if(!this.monitor?.watch?.event)return;
      this.monitor.watch.review(performance.now());
      care.ui.watchBanner.hidden=true;
      this.watchStatus.textContent=DescentWatch.message.reviewed;
    };
    this.watchButton.onclick=()=>{
      if(this.monitor){
        this.watchStatus.textContent=this.monitor.watch?.event?'Watch ended manually with an unresolved descent.':'Watch ended.';
        if(this.care.ui?.watchBanner)this.care.ui.watchBanner.hidden=true;
        this.monitor=null;this.watchButton.textContent='Start descent watch';return;
      }
      this.monitor={rows:[],watch:null};this.watchButton.textContent='End this watch';
      this.watchStatus.textContent='Waiting for station frames.';
    };
    const exampleResult=section.querySelector('[data-example-result]');
    this.example.onclick=()=>{
      const result=TrackingCheck.replayDescent();
      exampleResult.textContent='Synthetic example · '+result.detail+(result.eventMs!=null?' Event time '+(result.eventMs/1000).toFixed(1)+' s.':'');
    };
    const cues={floor:'Lie comfortably on a mat in view of station B',chair:'Sit normally in the nearby chair',empty:'Leave the room',check:'Choose the floor or chair position yourself'};
    this.action.onchange=()=>{
      const cue=this.action.value.startsWith('posture-')&&cues[this.action.value.slice(8)];
      if(this.action.value==='controlled-lower'){this.status.textContent='Stand beside the bed. After the five-second standing cue, sit on the bed and lie down at your normal pace. No drop or impact.';return}
      if(this.action.value==='door'){this.status.textContent='Go to the doorway and stay there until the check ends. The last four seconds measure its radar ranges.';return}
      if(this.action.value==='bend'){this.status.textContent='Stand in view, bend comfortably when prompted, then straighten. Keep your feet planted.';return}
      this.status.textContent=cue?cue+'. You have 30 seconds to get in place, followed by a 20-second still recording.':'';
    };
    this.start.onclick=()=>{
      this.start.disabled=this.action.disabled=this.example.disabled=true;exampleResult.textContent='';this.save.hidden=true;this.last=null;
      this.trial={schema:'roomscope-tracking-check-v1',at:new Date().toISOString(),action:this.action.value,rows:[]};
      const label=this.action.value.replace('posture-','');
      if(this.action.value.startsWith('posture-'))this.trial.cue=cues[label];
      if(this.trial.action==='bend')this.trial.detector=new DescentWatch.Watch();
      this.begin=performance.now();
      this.status.textContent=this.trial.action==='door'?'Walk to the doorway and stand in the opening.':this.trial.action==='bend'?'Get into position · 10 seconds':this.trial.cue?this.trial.cue+' · 30 seconds to get ready':this.action.value==='transfer'?'Stay seated · 5 seconds':'Stand in view · 5 seconds';
    };
    this.save.onclick=()=>{if(this.last)savePilotFile('RoomScope-tracking-'+this.last.at.replace(/:/g,'-')+'.json',this.last)};
    if(globalThis.location?.pathname==='/station'&&!globalThis.location.hash)this.watchButton.onclick();
    if(globalThis.location?.hash==='#watch-doorway'){
      care.navigate('setup');section.open=true;this.watchButton.onclick();
      requestAnimationFrame(()=>section.scrollIntoView({block:'center'}));
    }
    if(['#floor-posture','#descent-check','#door-check','#controlled-lower'].includes(globalThis.location?.hash)){
      care.navigate('setup');section.open=true;this.action.value=location.hash==='#controlled-lower'?'controlled-lower':location.hash==='#door-check'?'door':location.hash==='#descent-check'?'bend':'posture-floor';this.action.onchange();
      if(location.hash==='#controlled-lower')this.watchButton.onclick();
      requestAnimationFrame(()=>section.scrollIntoView({block:'center'}));
    }
  }
  tick(ctx,frames,row){
    if(this.care.sensorClip)this.append(this.care.sensorClip,ctx,frames,row,Math.round(ctx.now-this.care.startTime));
    if(this.monitor)this.tickWatch(ctx,frames,row);
    const log=this.trial;
    if(!log)return;
    const t=Math.round(ctx.now-this.begin);
    if(ctx.demo||document.hidden||this.care.page!=='setup'){
      this.finish({signal:'interrupted',detail:'The check was interrupted. Keep Room setup visible for the full trial.'});return;
    }
    if(log.action==='bend'){
      if(t<10000){this.status.textContent='Get into position · '+Math.ceil((10000-t)/1000)+' s';return}
      const elapsed=t-10000;
      this.append(log,ctx,frames,row,elapsed);
      const current=log.rows.at(-1);
      if(current)log.detector.update(current);
      if(elapsed>=20000){
        const calibration=DescentWatch.fit(log.rows);
        log.events=log.detector.events;delete log.detector;
        if(!calibration){this.finish({signal:'inconclusive',detail:'Could not verify a visible bend with radar movement and a return to the starting position. Save the trace to review.'});return}
        log.calibration=calibration;
        try{localStorage.setItem('roomscope.bend.v1:'+log.layout,JSON.stringify(calibration))}
        catch{this.finish({signal:'storage-error',detail:'Bend measured. Save the trace; this browser could not store the calibration.'});return}
        this.finish({signal:'learned-bend',detail:'Saved ordinary bend · '+calibration.dropRows.toFixed(1)+' thermal rows. Start descent watch to test a separate movement.'});return;
      }
      const cue=elapsed<5000?'Stand still':elapsed<9000?'Bend comfortably, keeping your feet planted':elapsed<12000?'Hold this position if comfortable':'Straighten and stay in view';
      this.status.textContent=cue+' · '+Math.ceil(((elapsed<5000?5000:elapsed<9000?9000:elapsed<12000?12000:20000)-elapsed)/1000)+' s';return;
    }
    if(log.cue){
      if(t<30000){this.status.textContent=log.cue+' · '+Math.ceil((30000-t)/1000)+' s to get ready';return}
      this.append(log,ctx,frames,row,t-30000);
      this.status.textContent='Recording · keep the scene steady · '+Math.max(0,Math.ceil((50000-t)/1000))+' s';
      if(t>=50000)this.finish(this.finishPosture(log));
      return;
    }
    this.append(log,ctx,frames,row,t);
    if(log.action==='controlled-lower'){
      if(t<20000){
        const cue=t<5000?'Stand beside the bed':'Sit on the bed, lie down at your usual pace, then stay there';
        this.status.textContent=cue+' · '+Math.ceil(((t<5000?5000:20000)-t)/1000)+' s';
        return;
      }
      const watch=this.makeWatch(log.layout);
      for(const r of log.rows)watch.update(r);
      log.events=watch.events;log.threshold=watch.threshold;log.door=watch.door;
      const seen=watch.events.find(e=>e.kind==='possible-fall');
      const standing=log.rows.filter(r=>r.t<=5000&&r.ok&&!r.multiple&&!r.paused&&!r.changed&&Number.isFinite(r.y)&&r.ranges.some(Number.isFinite));
      const quality=log.rows.length>0&&log.rows[0].t<=700&&log.rows.every((r,i)=>r.ok&&!r.changed&&!r.paused&&!r.multiple&&(!i||r.t-log.rows[i-1].t<=700))&&standing.length>=3&&standing.at(-1).t-standing[0].t>=2000;
      const detail=(seen?'Possible-fall warning at '+(seen.t/1000).toFixed(1)+' s during an intentional movement.':'No possible-fall warning during this clip.')+
        (quality?'':' Sensor coverage was incomplete. Treat this trial as inconclusive.');
      this.finish({signal:quality?(seen?'alert-on-controlled-lowering':'no-alert-on-controlled-lowering'):'inconclusive',detail});
      this.save.onclick();
      return;
    }
    if(log.action==='door'){
      this.status.textContent='Stand in the doorway · '+Math.max(0,Math.ceil((20000-t)/1000))+' s';
      if(t>=20000){
        const door=DescentWatch.fitDoor(log.rows);
        if(!door){this.finish({signal:'inconclusive',detail:'The doorway needs stable ranges from both radars. The previous mark was kept.'});return}
        try{localStorage.setItem('roomscope.door-watch.v1:'+log.layout,JSON.stringify(door))}
        catch{this.finish({signal:'storage-error',detail:'Doorway could not be saved.'});return}
        if(this.monitor?.watch)this.monitor.watch.door=door;
        this.finish({signal:'door-saved',detail:'Doorway saved. Select Test an ordinary walk out to check it.'});
      }
      return;
    }
    if(t>=20000&&log.action==='exit'&&typeof DescentWatch!=='undefined'){
      const watch=this.makeWatch(log.layout);
      for(const r of log.rows)watch.update(r);
      log.events=watch.events;
      this.finish({signal:watch.state||'insufficient',detail:watch.state==='watching'?'No tracked disappearance during this exit trial.':DescentWatch.message[watch.state]||'Insufficient readings.'});return;
    }
    if(t>=20000){this.finish(log.action==='transfer'?TrackingCheck.assessTransfer(log.rows):TrackingCheck.summarize(log.rows));return}
    if(log.action==='transfer'){
      const prompt=t<5000?['Stay seated',5000]:t<10000?['Stand up normally and stay by the chair',10000]:['Sit back down normally and stay seated',20000];
      this.status.textContent=prompt[0]+' · '+Math.ceil((prompt[1]-t)/1000)+' s';
    }else this.status.textContent=t<5000?'Stand in view · '+Math.ceil((5000-t)/1000)+' s':
      (log.action==='exit'?'Walk out and stay outside':'Sit normally and stay seated')+' · '+Math.ceil((20000-t)/1000)+' s';
  }
  makeWatch(layout){
    let threshold,door;
    try{
      threshold=JSON.parse(localStorage.getItem('roomscope.bend.v1:'+layout))?.threshold;
      door=JSON.parse(localStorage.getItem('roomscope.door-watch.v1:'+layout));
    }catch{}
    const measured=globalThis.roomScopeDoorway;
    if(!door&&measured?.layout===layout)door=measured.door;
    const watch=new DescentWatch.Watch(threshold,door);
    watch.scale=Number.isFinite(threshold)?'Room calibration':'Default threshold';
    return watch;
  }
  tickWatch(ctx,frames,row){
    const m=this.monitor;
    this.append(m,ctx,frames,row,ctx.now);
    if(!m.watch)m.watch=this.makeWatch(m.layout);
    const current=m.rows.pop();
    if(current){
      m.watch.update(current);
      if(current.changed){
        const next=this.makeWatch(m.nextLayout);
        m.watch.threshold=next.threshold;m.watch.door=next.door;m.watch.scale=next.scale;
        m.layout=m.nextLayout;m.boots=frames.slice(0,2).map(f=>f?.boot);
      }
    }
    else if(m.watch.last!==null&&ctx.now-m.watch.last>700)m.watch.update({t:ctx.now,ok:false,waiting:true});
    const state=m.watch.state||'insufficient';
    const event=m.watch.event;
    const needsReview=event&&(event.layoutChanged||(event.visitor&&!event.loss)||(event.flagged&&event.ambiguous));
    const evidence=state==='possible-fall'&&event?.thermal==='sustained low shape'?'Possible fall · after a rapid descent, a small heat signature stayed low in view. Radar corroborated the descent.':m.watch.contact&&['check-room','unresolved','lost-view'].includes(state)?'Contact detected again. Verifying the thermal shape and radar readings.':DescentWatch.message[state];
    const text=needsReview? (event.flagged?'Possible fall. ':'')+'Check the room. The watch could not follow the same person through the interruption.':evidence;
    this.watchStatus.textContent=m.watch.scale+' · '+text+(m.watch.door?' · Doorway A '+m.watch.door[0].toFixed(2)+' m / B '+m.watch.door[1].toFixed(2)+' m':' · Doorway unmarked');
    const banner=this.care.ui?.watchBanner;
    if(banner){
      banner.hidden=!['possible-fall','check-room','unresolved'].includes(state);
      const message=this.care.ui.watchMessage||banner;
      if(!banner.hidden&&message.textContent!==text)message.textContent=text;
      if(this.care.ui.watchReviewed)this.care.ui.watchReviewed.hidden=!(event?.flagged||(needsReview&&!event.loss));
    }
  }
  finishPosture(log){
    const key='roomscope.floor-posture.v1:'+log.layout;
    const label=log.action.slice(8), sample=TrackingCheck.postureSample(log.rows);
    log.observation=sample;
    let refs;
    try{refs=JSON.parse(localStorage.getItem(key)||'[]');
      if(!Array.isArray(refs))throw Error();
      refs=refs.filter(r=>r&&(r.label==='empty'||(['floor','chair'].includes(r.label)&&r.features?.length===2&&r.features.every(Number.isFinite))));
    }catch{return {signal:'unavailable',detail:'Room references could not be read. Save the sensor trace.'}}
    if(label==='check')return TrackingCheck.comparePosture(sample,refs);
    if(label==='empty'?sample.signal!=='clear':sample.signal!=='visible')
      return {signal:'inconclusive',detail:sample.detail+' Reference not saved.'};
    const keep=refs.filter(r=>r.label===label).slice(-4);
    refs=refs.filter(r=>r.label!==label).concat(keep,{label,features:sample.features,at:log.at});
    try{localStorage.setItem(key,JSON.stringify(refs))}catch{return {signal:'unavailable',detail:'Reference could not be saved. Export the sensor trace.'}}
    const missing=['floor','chair','empty'].filter(k=>!refs.some(r=>r.label===k));
    return {signal:'saved',detail:'Saved '+label+' reference. '+(missing.length?'Still needed: '+missing.join(', ')+'.':'Ready for a separate unlabeled posture check.')};
  }
  append(log,ctx,frames,row,t){
    const [a,b,c]=frames, ta=ctx.stations[0].t,tb=ctx.stations[1].t;
    const layout=JSON.stringify([RoomPlan.key(ctx.plan),ctx.turn]);
    if(log.layout==null){log.layout=layout;log.boots=[a?.boot,b?.boot];log.background=ctx.background?.slice()??null}
    if(log===this.monitor)log.nextLayout=layout;
    const changed=layout!==log.layout||[a,b].some((f,i)=>f&&log.boots[i]!=null&&f.boot!==log.boots[i]);
    const token=(f,time)=>f?(f.boot??'')+'/'+(f.seq??time):null;
    const ids=[token(a,ta),token(b,tb)];
    const aligned=a&&b&&Math.abs(ta-tb)<=500;
    const validRadar=r=>Array.isArray(r)&&Number.isInteger(r[0])&&r[0]>=0&&r[0]<=3;
    const valid=aligned&&validRadar(row.a)&&validRadar(row.b)&&ctx.background?.length===64;
    if(!valid||ctx.paused||changed||!log.lastFrame||ids.every((id,i)=>id!==log.lastFrame[i])){
      if(valid)log.lastFrame=ids;
      const shapes=valid?RoomSafety.observe(row,ctx.plan,ctx.bed,ctx.background,ctx.turn):null;
      log.rows.push({t,ok:!!(shapes&&shapes.heat!==null),paused:ctx.paused,changed,layoutChanged:layout!==log.layout,empty:ctx.empty===true,
        height:shapes?.shapes[0]?.height??null,ranges:shapes?.ranges??[],zone:shapes?.zone??null,multiple:(shapes?.shapes.length??0)>1,x:shapes?.shapes[0]?.x??null,y:shapes?.shapes[0]?.y??null,
        radar:[row.a,row.b].map(r=>validRadar(r)?r[0]!==0:null),
        bedside:c?.vitals?.online?c.vitals.presence:null,q:row.q,a:row.a,b:row.b});
    }

  }
  finish(result){
    this.last=this.trial;this.last.result=result;this.trial=null;
    this.status.textContent=result.detail;this.start.disabled=this.action.disabled=this.example.disabled=false;this.save.hidden=false;
  }
}
