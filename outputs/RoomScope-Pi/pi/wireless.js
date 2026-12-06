// Only the Pi operator page runs inference. Preserve reception times from the receiver.
(async function wireless(){
  dedicatedHeart=true;
  const cursors=new Map();
  for(const st of stations){
    const button=el(st.id);
    button.onclick=null;button.disabled=true;
  }
  async function read(){
    const start=performance.now();
    try{
      const response=await fetch('/api/frames',{signal:AbortSignal.timeout(650)});
      if(!response.ok)throw Error('Frame feed unavailable');
      const frames=await response.json(),end=performance.now();
      if(end-start>300)return;
      const reports=Object.entries(frames).filter(([,r])=>r).sort((a,b)=>b[1].ageMs-a[1].ageMs);
      for(const [id,r] of reports){
        const st=stations.find(s=>s.id===id);
        if(!st||cursors.get(id)===r.stamp||r.ageMs>1200)continue;
        cursors.set(id,r.stamp);st.port=true;
        receive(st,r.frame,Math.min(end,(start+end)/2-r.ageMs));
      }
    }catch{}finally{
      for(const st of stations){
        if(performance.now()-st.t>1200){st.port=null;st.status='Waiting for wireless station';st.d=null}
        el(st.id).textContent=st.id+(st.port?' online':' offline');
      }
      setTimeout(read,75);
    }
  }
  read();
  const care=el('care'),u=care.ui;
  const fields=['live','activity','activityNote','fix','detail','hr','hrAge','br','brAge','thermal'];
  const session=Date.now().toString(36);
  let priorEvent=null, eventNumber=0;
  let generation=0, setupAck=null, remoteRun=false, lastViewer=-Infinity;
  function setupView(){
    const guide=globalThis.staffGuide;
    if(!guide)return null;
    guide.render();
    const run=guide.run,read=key=>guide.get('[data-'+key+']').textContent;
    return {plan:plan(),version:JSON.stringify([session,generation,profileKey(),run?.step,run?.phase]),
      phase:run?.phase||'idle',step:run?run.step+1:0,title:read('title'),hint:read('hint'),
      clock:read('clock'),status:read('status'),stepText:read('step'),main:read('main')};
  }
  async function applySetup(cmd){
    if(!cmd||cmd.id===setupAck?.id)return;
    const guide=globalThis.staffGuide;
    try{
      if(cmd.version!==setupView().version)throw Error('Setup changed. Check the current room and guide.');
      if(cmd.action==='save'){
        const p=cmd.plan,issue=RoomPlan.error(p);
        if(issue)throw Error(issue);
        const err=installPlan(p);
        if(err)throw Error(err);
        const fields=u.form.elements;
        for(const key of ['width','depth'])fields[key].value=p[key];
        for(const id of RoomPlan.ids){
          fields[id+'wall'].value=p[id].wall;
          fields[id+'offset'].value=p[id].offset;
        }
        u.form.oninput();
        guide.refreshKey();
      }else if(cmd.action==='start'&&!guide.run){
        care.navigate('setup');
        await guide.action();
        if(!guide.run){care.navigate('overview');throw Error(guide.message||'Calibration could not start.')}
        remoteRun=true;
      }else if(cmd.action==='retry'&&guide.run?.phase==='retry'){
        await guide.action();
      }else if(cmd.action==='pause'&&guide.run&&guide.run.phase!=='retry'){
        guide.get('[data-pause]').click();
      }else if(cmd.action==='cancel'&&guide.run){
        guide.get('[data-cancel]').click();
      }else throw Error('This control is unavailable at the current step.');
      generation++;
      setupAck={id:cmd.id,error:''};
    }catch(e){setupAck={id:cmd.id,error:e.message}}
  }
  async function publish(){
    try{
      if(demo||care.replay)return;
      const view=Object.fromEntries(fields.map(k=>[k,u[k].textContent]));
      const lab=el('lab');
      view.engine={model:lab.result?.version??null,windows:lab.buffer.length,inputs:lab.inputStatus,
        layoutMatched:lab.result?.layout===lab.layout,quality:lab.quality,reason:lab.ui.why.textContent};
      view.paused=!u.pauseBanner.hidden;
      const alerts=Object.values(pilot.alertEngine?.open||{}).map(e=>e.severity.toUpperCase()+' · '+e.key);
      const event=pilot.trackingCheck?.monitor?.watch?.event;
      if(event&&event!==priorEvent)eventNumber++;
      priorEvent=event;
      view.watch=!u.watchBanner.hidden&&event?{
        id:session+'-'+eventNumber+(event.flagged?'-fall':'-check'),message:u.watchMessage.textContent
      }:null;
      view.alert=alerts.filter(Boolean).join(' | ').slice(0,1200);
      view.online=stations.filter(s=>s.port&&performance.now()-s.t<=1200).map(s=>s.id).join(' ');
      view.map=el('map').toDataURL('image/png');
      view.heat=care.latest.sensors.frame?care.latest.sensors.canvas.toDataURL('image/png'):null;
      const guide=globalThis.staffGuide;
      if(remoteRun&&guide?.run&&guide.run.phase!=='retry'&&performance.now()-lastViewer>10000){
        guide.run.interrupt('Phone disconnected. Resume to repeat this step.');
      }
      if(remoteRun&&!guide?.run){remoteRun=false;care.navigate('overview')}
      // A setup form error should leave the live overview available.
      try{view.setup=setupView()}catch{view.setup=null}
      view.setupAck=setupAck;
      const response=await fetch('/snapshot',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(view),signal:AbortSignal.timeout(1500)});
      if(response.ok){
        const data=await response.json();
        if(data.setupOpen)lastViewer=performance.now();
        await applySetup(data.command);
      }
    }catch{}finally{setTimeout(publish,850)}
  }
  publish();
})();
