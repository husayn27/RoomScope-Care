// Opt-in prototype controls live in Room setup, outside the frozen demo's model store.
const pilotFields={
  safety:['Monitor uncertain activity',false],
  uncertainSeconds:['Escalate uncertainty after seconds',20,1,3600],
  bedX:['Bed x from right wall (m)',0,0,100],bedY:['Bed y from top wall (m)',0,0,100],
  bedWidth:['Bed width (m)',0,0,100],bedDepth:['Bed depth (m)',0,0,100],
  alerts:['Enable alert monitoring',false], audio:['Sound alarm',false], notifications:['Browser notifications',false],
  webhook:['Optional HTTPS alert webhook',''], repeatSeconds:['Repeat unacknowledged alert (s)',60,2,86400],
  offlineSeconds:['Offline delay (s)',10,1,3600],stillSeconds:['Occupied inactivity (s)',900,1,86400],
  nightStart:['Night starts (hour)',22,0,23],nightEnd:['Night ends (hour)',6,0,23],
  returnSeconds:['Return to bed timeout (s)',600,1,86400],
  vitals:['Show unvalidated raw vital estimates',false], heartMin:['Resident heart minimum (bpm)',60,30,200],heartMax:['Resident heart maximum (bpm)',100,30,200],
  breathMin:['Resident breathing minimum (/min)',10,4,60],breathMax:['Resident breathing maximum (/min)',25,4,60],abnormalSeconds:['Sustained abnormal duration (s)',15,1,3600],
  corroboration:['Require agreement before showing activity',false],
  requireRadarRange:['Require all room corners inside dual radar range when saving',false], radarCap:['Configured radar range cap (m)',5,.1,5],
  layoutTolerance:['Allow small station moves',false], toleranceM:['Maximum station drift (m)',.10,0,.50],
  layoutLock:['Lock layout for demonstration',false],
  calibrated:['Require calibrated confidence for activity',false],
  temporal:['Smooth window probabilities over 24 seconds',false],temporalCNN:['Use imported temporal CNN',false],
  degraded:['Use available sensor models',false],
  study:['Attach study metadata',false],participant:['Participant code',''],room:['Room code',''],session:['Session code',''],
  prospective:['Reserve new recordings for frozen prospective testing',false],
  recording:['Enable research recorder',false]
};
function savePilotFile(name,data){
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
class SafetyPanel{
  constructor(care){
    this.care=care;this.trackingCheck=new TrackingCheckPanel(care);this.settings={};
    let saved={};try{saved=JSON.parse(localStorage.getItem('roomscope.pilot.v1'))||{}}catch{}
    this.box=document.createElement('details');this.box.className='c-card c-setup';this.box.hidden=!care.research;
    this.box.innerHTML='<summary>Experimental monitoring settings</summary><div class="c-fields"></div><p data-note role="status"></p>';
    care.querySelector('[data-view=setup]').append(this.box);
    for(const [key,[title,value,min,max]] of Object.entries(pilotFields)){
      const label=document.createElement('label'),input=document.createElement('input');
      label.append(title,input);this.box.querySelector('.c-fields').append(label);
      input.type=typeof value==='boolean'?'checkbox':typeof value==='number'?'number':'text';
      if(min!=null){input.min=min;input.max=max;input.step='any'}
      this.settings[key]=typeof saved[key]===typeof value?saved[key]:value;
      if(input.type==='checkbox')input.checked=this.settings[key];else input.value=this.settings[key];
      input.onchange=()=>{
        if(!input.checkValidity()||input.type==='number'&&!Number.isFinite(input.valueAsNumber)){input.reportValidity();return}
        this.settings[key]=input.type==='checkbox'?input.checked:input.type==='number'?input.valueAsNumber:input.value.trim();
        localStorage.setItem('roomscope.pilot.v1',JSON.stringify(this.settings));
        if(key==='layoutTolerance'&&input.checked&&this.plan){
          localStorage.setItem('roomscope.pilot.anchor',JSON.stringify({plan:this.plan,key:this.layout,turn:this.turn}));
        }
        if(key==='radarCap')this.care.querySelector('[data-chest]')?.closest('details')?.dispatchEvent(new Event('room-coverage-change'));
        this.unknownSince=null;
        if(key==='notifications'&&input.checked&&'Notification' in window)Notification.requestPermission();
        if(key==='audio'&&input.checked&&window.AudioContext){this.sound??=new AudioContext();this.sound.resume()}
      };
    }
    this.alertBox=document.createElement('section');this.alertBox.className='c-card';this.alertBox.hidden=true;
    this.alertBox.setAttribute('aria-live','assertive');care.querySelector('[data-view=overview] .c-grid').before(this.alertBox);
    this.alertBox.innerHTML='<h2>Room alerts</h2><div data-alerts></div><label>Responder <input maxlength="80"></label> <button>Export alert log</button><p role="status"></p>';
    this.alertBox.querySelector('button').onclick=()=>savePilotFile('RoomScope-alert-log.json',this.alertEngine.serialize());
    const guide=document.createElement('button');guide.textContent='Recalibrate radar using two floor marks';this.box.append(guide);
    this.calibration=document.createElement('p');this.box.append(this.calibration);
    guide.onclick=()=>{const control=document.getElementById('capture');
      if(control&&!control.disabled){control.click();this.calibrating=true}
      else this.calibration.textContent='Connect both radars to start.';};
    this.bedsideStatus=document.createElement('p');this.box.append(this.bedsideStatus);
    this.tools=document.createElement('section');this.box.append(this.tools);
    this.tools.innerHTML='<label>Recording protocol <select></select></label> <button>Start recording</button> <button disabled>Finish and export</button>';
    const upload=document.createElement('input');upload.type='file';upload.multiple=true;upload.accept='.json';
    const exportConflicts=document.createElement('button');exportConflicts.textContent='Export occupancy decisions';
    exportConflicts.onclick=()=>savePilotFile('RoomScope-occupancy-decisions.json',this.gateLog||[]);this.box.append(exportConflicts);
    this.tools.append(' Import labeled development clips ',upload);
    this.extra=[];
    try{this.extra=JSON.parse(localStorage.getItem('roomscope.pilot.clips'))||[]}catch{}
    upload.onchange=async()=>{
      try{
        const incoming=await Promise.all(Array.from(upload.files,f=>f.text().then(JSON.parse)));
        if(incoming.some(t=>t.schema!=='roomscope-pilot-1'||!t.id||!Array.isArray(t.rows)||t.split==='prospective'))throw Error('Choose development recorder exports.');
        const unique=new Map([...this.extra,...incoming].map(t=>[t.id,t]));
        const clips=[...unique.values()];localStorage.setItem('roomscope.pilot.clips',JSON.stringify(clips));this.extra=clips;
        this.box.querySelector('[data-note]').textContent='Imported '+incoming.length+' development clips';
      }catch(e){this.box.querySelector('[data-note]').textContent=e.message}
    };
    const network=document.createElement('input');network.type='file';network.accept='.json';this.box.append(' Import temporal CNN ',network);
    try{this.weights=JSON.parse(localStorage.getItem('roomscope.temporal.weights'))}catch{}
    network.onchange=async()=>{try{const m=JSON.parse(await network.files[0].text());
      if(m.schema!=='roomscope-sequence-1'||m.weights?.length!==7||!m.weights.every(r=>r.length===43&&r.every(Number.isFinite)))throw Error('Invalid temporal CNN');
      localStorage.setItem('roomscope.temporal.weights',JSON.stringify(m.weights));this.weights=m.weights;
    }catch(e){this.box.querySelector('[data-note]').textContent=e.message}};
    const calibrationFile=document.createElement('input');calibrationFile.type='file';calibrationFile.accept='.json';this.box.append(' Import confidence calibration ',calibrationFile);
    try{this.calibrator=JSON.parse(localStorage.getItem('roomscope.confidence'))}catch{}
    calibrationFile.onchange=async()=>{try{
      const data=JSON.parse(await calibrationFile.files[0].text());
      if(data.schema!=='roomscope-temperature-1'||!data.byMask||!Object.values(data.byMask).every(x=>Number.isFinite(x.temperature)&&x.temperature>0&&(x.threshold===null||x.threshold>=0&&x.threshold<=1)))throw Error('Invalid confidence calibration');
      delete data.report;localStorage.setItem('roomscope.confidence',JSON.stringify(data));this.calibrator=data;
    }catch(e){this.box.querySelector('[data-note]').textContent=e.message}};
    this.protocol=this.tools.querySelector('select');
    for(const name of Object.keys(RoomSafety.protocols).filter(name=>!(RoomSafety.protocols[name]>=5)))this.protocol.add(new Option(name,name));
    const [start,finish]=this.tools.querySelectorAll('button');
    start.onclick=()=>{if(!this.settings.recording)return;
      if(!this.metadataReady())return;
      this.clip={...this.metadata(),schema:'roomscope-pilot-1',id:crypto.randomUUID(),protocol:this.protocol.value,label:RoomSafety.protocols[this.protocol.value],
        startedAt:Date.now(),rows:[],plan:this.plan,layout:this.layout,turn:this.turn};start.disabled=true;finish.disabled=false};
    finish.onclick=()=>{if(this.clip?.rows.length)savePilotFile('RoomScope-trial-'+this.clip.id+'.json',this.clip);
      this.clip=null;start.disabled=false;finish.disabled=true};
  }
  metadataReady(){
    const s=this.settings;
    if(!s.study||[s.participant,s.room,s.session].every(Boolean))return true;
    this.box.querySelector('[data-note]').textContent='Enter participant, room and session codes first.';return false;
  }
  metadata(){
    const s=this.settings;
    return {split:s.prospective?'prospective':'development',...(s.study?{participant:s.participant,room:s.room,session:s.session}:{})};
  }
  resolveLayout(plan,key,turn){
    if(!this.settings.layoutTolerance)return key;
    let ref;try{ref=JSON.parse(localStorage.getItem('roomscope.pilot.anchor'))}catch{}
    const allowed=ref?.turn===turn&&RoomPlan.drift(ref.plan,plan)<=this.settings.toleranceM;
    this.layoutWarning=allowed&&ref.key!==key?'Layout changed · revalidate at the two marked points':'';
    return allowed?ref.key:key;
  }
  tick(ctx){
    const s=this.settings,u=this.care.ui;
    if(this.calibrating)this.calibration.textContent=document.getElementById('calmsg').textContent;
    this.tools.hidden=!s.recording;
    if(s.layoutTolerance)this.box.querySelector('[data-note]').textContent=this.layoutWarning||'Use the two-mark check after moving a station.';
    if(s.layoutTolerance&&this.layoutWarning)u.activityNote.textContent+=' · '+this.layoutWarning;
    if(ctx.demo){if(this.trackingCheck.trial)this.trackingCheck.finish({signal:'interrupted',detail:'Live sensor check stopped during replay.'});return}
    const frames=ctx.stations.map(st=>st.port&&ctx.now-st.t<=750?st.sensorFrame:null);
    const [a,b,c]=frames,v=c?.vitals;
    this.bedsideStatus.hidden=!s.vitals;
    if(s.vitals)this.bedsideStatus.textContent=!c?'Station C · waiting for USB frames':
      (Number.isInteger(v?.heartRaw)?'Station C · raw firmware confirmed':'Station C · legacy telemetry')+
      (v?.online?' · C1001 responding':' · waiting for C1001');
    const row={q:b?.thermal?.qC??null,a:a?.radar??null,b:b?.radar??null,c:v?.online?[v.presence,v.motion,v.heart,v.breath]:null,
      w:b?.link?.error===0&&b.link.pairs>=3?b.link.change:null};
    this.plan=ctx.plan;this.layout=ctx.lab.layout;this.turn=ctx.turn;
    this.vitalStates={};
    const bedsideEligible=s.vitals && !ctx.paused && !ctx.empty && ctx.bedside && v?.online && v.mode===2 && v.motion===1 && v.presence===1;
    const interrupted=this.rawTick!=null&&(c?.boot!==this.rawBoot||ctx.now-this.rawTick>750);
    if(!bedsideEligible||interrupted||this.rawEvidenceStart!==ctx.bedsideSince){
      this.lastRaw={};this.rawSince=null;
    }
    this.rawEvidenceStart=ctx.bedsideSince;
    if(!bedsideEligible)this.rawBlockedAt=ctx.now;
    if(bedsideEligible&&this.rawSince==null){
      this.lastRaw={};
      const start=Number.isFinite(ctx.bedsideSince)?ctx.bedsideSince:ctx.now;
      this.rawSince=Math.max(start,this.rawBlockedAt??-Infinity,interrupted?ctx.now:-Infinity);
    }
    this.rawBoot=c?.boot;this.rawTick=ctx.now;
    for(const [name,k] of [['heart','hr'],['breath','br']]){
      let state=PilotVitals.assess(name,v,ctx.now-ctx.stations[2].t,ctx.bedside&&!ctx.empty&&!ctx.paused,s);
      if(s.vitals){
        const stamp=ctx.stations[2].t-(v?.[name+'RawAge']??v?.[name+'AgeMs']);
        if(['normal','abnormal'].includes(state.state)&&(this.rawSince==null||stamp<this.rawSince))
          state={state:'missing',reason:'Waiting for a new bedside reading'};
        const valid=['normal','abnormal'].includes(state.state);
        this.vitalStates[name]=state;
        if(valid){
          const prior=this.lastRaw[name];
          const repeated=prior&&v.sample!=null&&prior.sample===v.sample;
          this.lastRaw[name]={value:state.value,t:repeated?Math.min(prior.t,stamp):stamp,sample:v.sample};
        }
        if(state.state==='implausible'||state.reason==='Invalid resident range')delete this.lastRaw[name];
        const last=this.lastRaw[name],age=last?ctx.now-last.t:Infinity;
        const held=bedsideEligible&&!valid&&['Stale','No sensor estimate'].includes(state.reason)&&age>=0&&age<=10000;
        u[k].textContent=valid?String(state.value):held?String(last.value):'—';
        u[k+'Age'].textContent=(held?'Last reading · '+Math.ceil(age/1000)+' s ago':state.reason)+' · unvalidated';
      }
      u[k].style.color=s.vitals&&state.state==='abnormal'?'#b13519':'';
    }
    if(s.vitals&&s.heartMin>s.heartMax||s.vitals&&s.breathMin>s.breathMax){
      this.bedsideStatus.textContent+=' · check resident ranges';
    }
    const recordedLabel=u.activity.textContent;
    if(this.clip&&ctx.now-(this.recordAt??-Infinity)>=475){
      this.recordAt=ctx.now;this.clip.rows.push({...row,t:Math.round(performance.timeOrigin+ctx.now-this.clip.startedAt),
        beforeActivity:recordedLabel,vitals:v??null,gating:this.vitalStates,stationTimes:ctx.stations.map((st,i)=>frames[i]?Math.round(performance.timeOrigin+st.t):null)});
    }
    const partial=ctx.lab.partial;
    if(s.degraded&&!ctx.paused&&partial){
      u.activity.textContent=partial.confidence>=.52?(partial.label<5?RoomSafety.labels[partial.label]:'Uncertain'):'Uncertain';
      u.activityNote.textContent='Available sensors '+partial.mask.join(', ').replace('q','thermal')+' · '+(partial.mask.length<4?'degraded estimate':'extended model');
    }else if(s.degraded&&!ctx.paused&&!ctx.lab.quality){
      u.activity.textContent='Estimate unavailable';u.activityNote.textContent='Waiting for fresh sensor evidence';
    }
    let temporal=null;
    if(s.temporal&&partial&&!ctx.paused){
      if(this.sequenceAt!==ctx.lab.lastTime){
        this.sequence??=new TemporalModel.Sequence();this.sequenceAt=ctx.lab.lastTime;
        this.sequenceResult=this.sequence.update(this.sequenceAt,partial.probabilities,s.temporalCNN?'cnn':'hmm',this.weights);
        this.pendingEvents=this.sequenceResult.events.map(name=>({name,at:Date.now()}));
      }
      temporal=this.sequenceResult;
      u.activity.textContent=partial.confidence>=.52?(temporal.label<5?RoomSafety.labels[temporal.label]:'Uncertain'):'Uncertain';
      u.activityNote.textContent=(s.temporalCNN&&this.weights?'Temporal CNN':'Temporal HMM')+' · sensors '+partial.mask.join(', ');
    }else{this.sequence=null;this.sequenceAt=null;this.pendingEvents=[]}
    let calibrationUnknown=false;
    if(s.calibrated&&!ctx.paused){
      const data=this.calibrator;
      const fit=partial&&data?.signature===ctx.lab.partialSignature&&data.layout===ctx.lab.layout?data.byMask[partial.mask.join('+')]:null;
      const q=fit?Math.max(...Confidence.scale(partial.probabilities,fit.temperature)):0;
      calibrationUnknown=!fit||fit.threshold==null||q<fit.threshold;
      u.activity.textContent=calibrationUnknown?'Uncertain':(partial.label<5?RoomSafety.labels[partial.label]:'Uncertain');
      u.activityNote.textContent=fit?'Calibrated window · '+partial.mask.join('+')+' · '+Math.round(q*100)+'%':'Matching calibration unavailable';
    }
    this.trackingCheck.tick({...ctx,bed:{x:s.bedX,y:s.bedY,width:s.bedWidth,depth:s.bedDepth}},frames,row);
    if(!s.calibrated&&!s.corroboration&&!s.safety&&!s.alerts&&!this.alertEngine&&!localStorage.getItem('roomscope.alerts.'+RoomPlan.key(ctx.plan)))return;
    const obs=RoomSafety.observe(row,ctx.plan,{x:s.bedX,y:s.bedY,width:s.bedWidth,depth:s.bedDepth},ctx.background,ctx.turn);
    const gate=RoomSafety.corroborate(ctx.single,ctx.empty,obs.heat,row.a,row.b);
    if(s.corroboration&&!ctx.paused&&gate!=='occupied'){
      u.activity.textContent=gate==='empty'?'No one in the room':'Uncertain';
      u.activityNote.textContent=gate==='empty'?'Room sensors agree':'Occupancy, thermal and radar evidence do not agree';
      for(const k of ['hr','br']){u[k].textContent='—';u[k+'Age'].textContent='Individual attribution unavailable'}
    }
    if(this.clip?.rows.length&&ctx.now===this.recordAt){const r=this.clip.rows.at(-1);r.corroboration=gate;r.afterActivity=u.activity.textContent}
    if(s.corroboration&&gate!==this.lastGate){
      this.lastGate=gate;this.gateLog??=[];this.gateLog.push({at:Date.now(),gate,single:ctx.single,empty:ctx.empty,heat:obs.heat,ranges:obs.ranges});
    }
    const check=ctx.lab.activityCheck;
    const uncertain=s.degraded&&partial?partial.confidence<.52:!check||check.state!=='familiar'||check.guess||ctx.lab.ui.prediction.textContent==='Uncertain';
    const unresolved=!ctx.paused&&!ctx.empty&&((s.calibrated?calibrationUnknown:uncertain)||(s.corroboration&&gate==='uncertain'));
    if(!unresolved||this.lastSafetyTick==null||ctx.now-this.lastSafetyTick>900)this.unknownSince=null;
    this.lastSafetyTick=ctx.now;
    if(unresolved)this.unknownSince??=ctx.now;
    const result={prolonged:this.unknownSince!=null&&ctx.now-this.unknownSince>=s.uncertainSeconds*1000};
    if(s.safety&&unresolved){
      u.activity.textContent='Uncertain';u.activityNote.textContent=result.prolonged?'Prolonged uncertainty · check room':'Activity could not be established';
      for(const k of ['hr','br']){u[k].textContent='—';u[k+'Age'].textContent='Individual attribution unavailable'}
    }
    this.updateAlerts(ctx,obs,result,frames);
  }
  updateAlerts(ctx,obs,result,frames){
    const s=this.settings,key='roomscope.alerts.'+RoomPlan.key(ctx.plan);
    if(this.alertKey!==key){
      let saved={};try{saved=JSON.parse(localStorage.getItem(key))||{}}catch{}
      this.alertKey=key;this.alertEngine=new RoomAlerts.Engine(saved);this.alertView=null;
      if(this.alertEngine.retireDashboardAlerts(Date.now()))this.persistAlerts();
    }
    const now=Date.now(),engine=this.alertEngine;
    const online={A:!!frames[0]?.radar,B:!!frames[1]?.radar,Thermal:Array.isArray(frames[1]?.thermal?.qC),C:!!frames[2]?.vitals?.online};
    const changes=s.alerts?engine.update(now,{...result,paused:ctx.paused,empty:ctx.empty,
      occupied:obs.heat===true&&obs.radar,zone:obs.zone,moving:obs.moving,online,vitals:this.vitalStates,
      detail:['Thermal region',obs.shapes,'radar ranges (m)',obs.ranges,'bed zone',obs.zone]},s):[];
    if(s.alerts&&this.pendingEvents?.length){
      for(const event of this.pendingEvents)engine.events.push({type:'transition',...event});
      this.pendingEvents=[];this.persistAlerts();
    }
    if(changes.length){
      this.persistAlerts();
      for(const event of changes){
        if(s.notifications&&window.Notification?.permission==='granted')new Notification(event.key,{body:event.severity});
        if(s.webhook){try{const url=new URL(s.webhook);if(url.protocol!=='https:')throw Error();
          fetch(url,{method:'POST',credentials:'omit',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(event)}).then(r=>{if(!r.ok)throw Error()}).catch(()=>this.alertError('Webhook delivery failed'));
        }catch{this.alertError('Webhook requires HTTPS')}}
      }
      if(s.audio&&this.sound?.state==='running'){const tone=this.sound.createOscillator(),gain=this.sound.createGain();
        gain.gain.value=.08;tone.connect(gain).connect(this.sound.destination);tone.start();tone.stop(this.sound.currentTime+.4)}
      else if(s.audio)this.alertError('Enable sound again to allow audio in this tab.');
    }
    this.alertBox.hidden=!s.alerts&&!Object.keys(engine.open).length;
    const view=JSON.stringify(engine.open);
    if(view===this.alertView)return;this.alertView=view;
    const list=this.alertBox.querySelector('[data-alerts]');list.replaceChildren();
    if(!Object.keys(engine.open).length)list.textContent='No open alerts';
    for(const event of Object.values(engine.open)){
      const line=document.createElement('p');line.textContent=event.severity.toUpperCase()+' · '+event.key+' ';
      for(const action of ['acknowledged','dismissed']){
        const btn=document.createElement('button');btn.textContent=action==='acknowledged'?'Acknowledge':'Dismiss';line.append(btn);
        btn.onclick=()=>{if(engine.respond(event.key,action,this.alertBox.querySelector('input').value,Date.now()))this.persistAlerts();
          else this.alertError('Enter your responder name first.')};
      }
      list.append(line);
    }
  }
  alertError(message){this.alertBox.querySelector('[role=status]').textContent=message}
  persistAlerts(){try{localStorage.setItem(this.alertKey,JSON.stringify(this.alertEngine.serialize()))}
    catch{this.alertError('Alert log storage failed. Export the log now.')}
  }
}
