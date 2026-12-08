class RoomCare extends HTMLElement {
  init(initial,savePlan){
    this.research=new URLSearchParams(location.search).get('view')==='research';
    this.innerHTML=`<div class="c-head"><div class="c-brand"><i></i>RoomScope <span style="font-weight:400">Care</span></div><nav class="c-tabs" aria-label="Dashboard views">
      <button data-page="overview">Room overview</button><button data-page="setup">Room setup</button><button data-page="validation" ${this.research?'':'hidden'}>Validation</button><button data-page="tools" ${this.research?'':'hidden'}>Sensor tools</button></nav></div>
    <section data-view="overview"><div class="c-heading"><div><div class="c-status" data-k="live">Connecting</div><h1>Room overview</h1></div><div class="c-actions"><button data-k="connect" hidden>Connect stations</button><button data-k="record">Record 20 s clip</button><a class="c-link" data-k="clip" hidden>Save last clip</a><button data-k="saveTrace" hidden>Save sensor trace</button></div></div>
    <p class="c-record" data-k="recordInfo" role="status"></p>
    <section class="c-occupancy" data-k="watchBanner" hidden><span data-k="watchMessage" role="status"></span><button type="button" data-k="watchReviewed" hidden>I checked the room</button></section>
    <section class="c-occupancy" data-k="pauseBanner" role="status" hidden><div><strong>Multiple people may be present</strong><p>Individual tracking resumes automatically when the sensors see one person again.</p></div></section>
    <div class="c-grid"><section class="c-card c-map"><div class="c-line"><h2>Estimated location</h2><small data-k="size"></small></div><canvas width="640" height="640" data-k="map" aria-label="Floor plan with sensor locations, range arcs and estimated position"></canvas><div><h3 data-k="fix">Awaiting ranges</h3><small data-k="detail"></small></div></section>
    <div class="c-side"><section class="c-card"><h2>Activity estimate</h2><strong class="c-reading" data-k="activity">Waiting for sensors</strong><p data-k="activityNote"></p><small data-k="motion"></small></section>
    <div class="c-duo"><section class="c-card"><h3>Heart rate</h3><span class="c-reading"><b data-k="hr">—</b> <span class="c-unit">bpm</span></span><small data-k="hrAge"></small></section><section class="c-card"><h3>Breathing</h3><span class="c-reading"><b data-k="br">—</b> <span class="c-unit">/min</span></span><small data-k="brAge"></small></section></div>
    <section class="c-card c-thermal"><canvas width="90" height="90" data-k="heat" aria-label="Live thermal view"></canvas><div><h3>Thermal view</h3><p data-k="thermal"></p><small>64 measured surface temperatures</small></div></section>
    </div></div></section>
    <section data-view="setup" hidden><div class="c-heading"><h1>Room setup</h1></div><form class="c-card c-setup" data-k="form">
    <h2>Room dimensions</h2><p class="c-note">Look down on the room as shown on the map. In the standard installation, the top-wall station has the thermal camera and radar, and the right-wall station has radar only.</p>
    <div class="c-fields"><label>Width along the top wall (m)<input type="number" name="width" required step="any" min=".001" max="100"></label><label>Depth along the right wall (m)<input type="number" name="depth" required step="any" min=".001" max="100"></label></div>
    <section class="c-placement"><h2>Sensor placement</h2><p>Match each ESP32 to its attached sensors. Choose its wall and enter the measured distance along that wall to the centre of the sensor.</p>
    <div class="c-install"><div class="c-mounts">${RoomPlan.ids.map(id=>{
      const kit=RoomPlan.kits[id];
      return `<fieldset class="c-mount" data-mount="${id}"><legend><b>${id}</b> ${kit.name}</legend>
        <small>${kit.parts}</small><p>${kit.aim}</p><div class="c-fields">
        <label>Wall for ${id}<select name="${id}wall">${RoomPlan.walls.map(w=>'<option value="'+w+'">'+w[0].toUpperCase()+w.slice(1)+'</option>').join('')}</select></label>
        <label><span data-origin="${id}"></span><input type="number" name="${id}offset" step="any" min="0" required></label></div>
        <p class="c-mount-direction" data-direction="${id}"></p></fieldset>`;
    }).join('')}</div><div class="c-install-map"><h3>Placement preview</h3>
    <canvas data-k="preview" class="c-preview" width="680" height="400" aria-label="Top-down room plan with station A, B and C at their entered wall positions"></canvas>
    <p data-k="planIssue" role="status"></p></div></div></section>
    <div class="c-actions"><button class="c-primary" type="submit">Save room layout</button><button type="button" data-k="mark" ${this.research?'':'hidden'}>Verify at a floor mark</button></div><p data-k="saved" role="status"></p></form>
    <details class="c-card c-setup" data-k="orientation"><summary>Thermal orientation</summary><p>Face station A and lift a warm hand upward in its view. The warm spot should move toward the top of this image.</p>
    <canvas width="192" height="192" data-k="orientHeat" aria-label="Live thermal orientation preview"></canvas>
    <div class="c-actions"><button type="button" data-k="rotateHeat">Rotate 90° clockwise</button><button type="button" data-k="flipHeat">Flip 180°</button><button type="button" data-k="mirrorHeat" aria-pressed="false">Mirror left/right</button></div><p data-k="orientStatus" role="status"></p></details>
    <section class="c-card c-setup" ${this.research?'':'hidden'}><h2>Station connections</h2><div class="c-actions">${['A','B','C'].map(k=>'<button type="button" data-station="'+k+'">Connect '+k+'</button>').join('')}</div><p data-k="connectionStatus"></p><small data-k="bedsideCoverage"></small></section>
    <section class="c-card c-setup" ${this.research?'':'hidden'}><h2>Room occupancy</h2><p>Individual tracking pauses during a detected visit and resumes automatically after sustained readings consistent with one person or an empty room.</p><details><summary>Record an occupancy check</summary><p>Choose the actual number of people. Keep that count for 15 seconds, or choose Complete visit to check both transitions. For doorway timing choose Observed doorway trial. Start with one resident inside. An observer marks each actual crossing. These marks only label the recording.</p><label>People present <select data-k="people"><option value="1">One</option><option value="2">Two</option><option value="0">None</option><option value="entry">Visitor entering</option><option value="visit">Complete visit</option><option value="marked">Observed doorway trial</option></select></label>
    <label data-k="caseField" hidden>Test case <select data-k="visitCase"><option value="overlap">Visitor passes behind resident</option><option value="separated">Visitor stays in clear view</option><option value="still">Both people stay still</option><option value="bedChair">Resident in bed, visitor uses chair</option><option value="residentMoves">Resident moves during exit</option><option value="brief">Brief visit and re-entry</option><option value="outside">Door opens, visitor stays outside</option><option value="solo">Resident moves alone</option></select></label> <button data-k="checkCount">Record 15 seconds</button> <button data-k="markCrossing" hidden>Mark visitor entered</button> <button data-k="chairMark" hidden>Mark visitor seated</button> <button data-k="finishMarked" hidden>Finish trial</button> <a data-k="countFile" class="c-link" hidden>Save occupancy check</a><p data-k="countStatus" role="status"></p></details></section>
    <section class="c-card c-setup" ${this.research?'':'hidden'}><h2>Check an activity estimate</h2><label>Trial<select data-k="protocol"><option value="arms">Seated arm movement</option><option value="lean">Seated forward lean</option><option value="rest">Seated still</option></select></label><p class="c-note" data-k="instructions"></p><button data-k="probe">Start movement check</button> <button data-k="cancelProbe" hidden>Cancel</button><p data-k="probeStatus" role="status"></p></section></section>
    <section data-view="validation" hidden><div class="c-heading"><h1>Validation</h1></div><div class="c-eval">
    <section class="c-card"><h2>Activity benchmark</h2><p data-k="benchmark" class="c-note"></p><div data-k="scoreTable"></div><div class="c-actions"><button data-k="upgrade" hidden>Evaluate revised model</button><button data-k="restore" hidden>Switch frozen model</button></div><p data-k="context"></p></section>
    <section class="c-card"><h2>Repeatability across rounds</h2><p class="c-note">Freeze the trained model. Record all five activities in a new order on another day. Each confirmed 12-second trial contributes three four-second predictions. An uncertain prediction counts as a miss.</p><div data-k="nextScores"></div><div class="c-actions"><button data-k="freeze"></button><button data-k="trial">Open guided trials</button><button data-k="report">Export comparison</button><button data-k="replay">Record five-activity replay</button></div><small data-k="lockInfo"></small></section>
    <section class="c-card"><h2>Position and bedside coverage</h2><p class="c-note">Repeat the same measured floor marks and the same chair and bed checks after each installation. Compare position error together with the fraction of seconds that produced a fix. For bedside readings, compare reporting time at each location.</p><div data-k="history"></div><button data-k="checks">Open measurement tools</button></section></div></section>`;
    this.ui=Object.fromEntries([...this.querySelectorAll('[data-k]')].map(e=>[e.dataset.k,e]));
    for(const b of this.querySelectorAll('[data-page]'))b.onclick=()=>this.navigate(b.dataset.page);
    const u=this.ui,fields=u.form.elements;
    u.rotateHeat.onclick=()=>this.latest?.sensors.rotate(1);
    u.mirrorHeat.onclick=()=>this.latest?.sensors.toggleMirror();
    u.flipHeat.onclick=()=>this.latest?.sensors.rotate(2);
    for(const k of ['width','depth'])fields[k].value=initial[k];
    for(const id of RoomPlan.ids){fields[id+'wall'].value=initial[id].wall;fields[id+'offset'].value=initial[id].offset}
    const draftPlan=()=>{const p={width:fields.width.valueAsNumber,depth:fields.depth.valueAsNumber};
      for(const id of RoomPlan.ids)p[id]={wall:fields[id+'wall'].value,offset:fields[id+'offset'].valueAsNumber};
      return p;
    };
    this.draftPlan=draftPlan;
    if(this.research&&typeof installationCoverage==='function')installationCoverage(u.form,draftPlan);
    const preview=()=>{
      const p=draftPlan(),ctx=u.preview.getContext('2d'),w=340,h=200;
      ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,w,h);
      for(const id of RoomPlan.ids){
        const {wall,offset}=p[id],measure=RoomPlan.mountMeasurement(wall),limit=p[measure.axis];
        if(Number.isFinite(limit))fields[id+'offset'].max=limit;else fields[id+'offset'].removeAttribute('max');
        this.querySelector('[data-origin="'+id+'"]').textContent='Distance from '+measure.corner+' corner (m)';
        this.querySelector('[data-direction="'+id+'"]').textContent=Number.isFinite(offset)?
          'From the '+measure.corner+' corner, measure '+offset+' m '+measure.direction+' along the '+wall+' wall.':'Enter the measured distance for '+id+'.';
      }
      const problem=RoomPlan.error(p);u.planIssue.textContent=problem;
      if(problem)return;
      const scale=Math.min((w-72)/p.width,(h-58)/p.depth),dx=(w-p.width*scale)/2,dy=(h-p.depth*scale)/2;
      ctx.fillStyle='#173a37';ctx.fillRect(dx,dy,p.width*scale,p.depth*scale);
      ctx.font='600 13px system-ui';ctx.textAlign='center';
      ctx.fillStyle='#49635a';ctx.fillText('TOP',w/2,13);
      for(const id of RoomPlan.ids){const pt=RoomPlan.point(p,id),x=dx+(p.width-pt[0])*scale,y=dy+pt[1]*scale;
        ctx.fillStyle={A:'#f0ca80',B:'#75d9c9',C:'#b4c6f3'}[id];ctx.beginPath();ctx.arc(x,y,8,0,7);ctx.fill();
        const wall=p[id].wall;ctx.fillStyle='#25433b';ctx.fillText(id,x+(wall==='left'?-16:wall==='right'?17:0),y+(wall==='top'?-9:wall==='bottom'?18:4));
      }
    };
    u.people.onchange=()=>{u.caseField.hidden=u.people.value!=='marked';u.checkCount.textContent=u.people.value==='marked'?'Start observed trial':u.people.value==='visit'?'Start visit check':u.people.value==='entry'?'Start entry check':'Record 15 seconds'};
    u.checkCount.onclick=()=>{
      const marked=u.people.value==='marked',visit=u.people.value==='visit',entry=visit||u.people.value==='entry';
      this.countRun={count:marked||entry?null:Number(u.people.value),cueMs:visit?8000:entry?5000:null,exitCueMs:visit?26000:null,durationMs:marked?90000:visit?46000:entry?20000:15000,start:performance.now(),room:this.latest.plan,turn:this.latest.sensors.turn,pausedAtStart:this.latest.paused,rows:[]};
      if(marked){
        Object.assign(this.countRun,{scenario:u.visitCase.value,marks:[],initialCount:1,startedAt:new Date().toISOString()});
        if(this.countRun.scenario==='bedChair')this.countRun.chairMarks=[];
        u.visitCase.disabled=true;u.markCrossing.hidden=false;u.finishMarked.hidden=false;
        u.markCrossing.textContent='Mark visitor entered';
      }
      u.people.disabled=true;u.checkCount.disabled=true;u.countFile.hidden=true;u.countStatus.textContent='Recording occupancy check…';
    };
    u.markCrossing.onclick=()=>{
      const run=this.countRun;
      if(!run?.marks)return;
      const t=Math.round(performance.now()-run.start),last=run.marks.at(-1);
      if(t>=run.durationMs || (last && t-last.t<250))return;
      const count=(last?.count??run.initialCount)===1?2:1;
      run.marks.push({t,count});
      if(count===1)run.durationMs=Math.max(run.durationMs,t+15000);
      if(count===2)u.chairMark.textContent='Mark visitor seated';
      u.markCrossing.textContent=count===2?'Mark visitor exited':'Mark visitor entered';
    };
    u.chairMark.onclick=()=>{
      const run=this.countRun,entry=run?.marks?.at(-1);
      if(!run?.chairMarks||entry?.count!==2||run.finishing)return;
      const t=Math.round(performance.now()-run.start),last=run.chairMarks.at(-1);
      if(t>=run.durationMs||(last&&t-last.t<250))return;
      const seated=!(last && last.t>=entry.t && last.seated);
      run.chairMarks.push({t,seated});
      u.chairMark.textContent=seated?'Mark visitor stood up':'Mark visitor seated';
    };
    u.finishMarked.onclick=()=>{
      const run=this.countRun;
      if(!run?.marks)return;
      const last=run.marks.at(-1),now=Math.round(performance.now()-run.start);
      run.durationMs=last?.count===1?Math.max(now,last.t+15000):now;
      run.finishing=true;
    };
    u.form.oninput=()=>{u.saved.textContent='';preview()};preview();
    u.form.onsubmit=e=>{e.preventDefault();
      const issue=savePlan(draftPlan());u.saved.textContent=issue||'Room layout saved. Continue to guided calibration.';
    };
    u.mark.onclick=u.checks.onclick=()=>{this.navigate('tools');const dest=document.getElementById('markStart');dest.closest('details').open=true;dest.closest('.panel').scrollIntoView()};
    u.connect.onclick=()=>{this.navigate('setup');(this.research?u.connectionStatus.closest('section'):this.querySelector('.staff-guide'))?.scrollIntoView()};
    for(const b of this.querySelectorAll('[data-station]'))b.onclick=()=>document.getElementById(b.dataset.station).click();
    this.protocols={
      arms:['Seated arm movement','Slowly raise and lower both arms'],
      lean:['Seated forward lean','Lean forward comfortably and hold'],
      rest:['Seated still','Sit upright and still']
    };
    u.protocol.onchange=()=>{u.instructions.textContent='Sit facing the thermal sensor. '+this.protocols[u.protocol.value][1]+' for 12 seconds after the countdown.'};
    u.protocol.onchange();
    u.probe.onclick=()=>this.startProbe();u.cancelProbe.onclick=()=>this.endProbe('Check canceled.');

    u.trial.onclick=()=>{this.navigate('tools');document.getElementById('lab').scrollIntoView()};
    u.freeze.onclick=()=>{const lab=this.latest.lab;if(!lab.ready||!lab.result||lab.worker||lab.capture||lab.draft)return;
      const freeze=!lab.frozen;try{localStorage.setItem('care-freeze:'+lab.layout,String(freeze))}catch{u.lockInfo.textContent='Browser storage unavailable. Model setting could not be saved.';return}
      lab.frozen=freeze;lab.refresh();if(!freeze)lab.trainIfDue();this.audit(true);
    };
    u.upgrade.onclick=()=>this.latest.lab.train(true);u.restore.onclick=()=>this.latest.lab.swapVersions();
    u.report.onclick=()=>this.exportReport();u.replay.onclick=()=>this.startReplay();
    
    u.saveTrace.onclick=()=>{if(this.lastSensorClip)savePilotFile('RoomScope-video-sensors-'+this.lastSensorClip.at.replace(/[:.]/g,'-')+'.json',this.lastSensorClip)};
    u.record.onclick=()=>{if(this.recorder?.state==='recording')this.recorder.stop();else this.startVideo()};
    this.navigate('overview');
  }
  navigate(page){
    if(!this.research&&['validation','tools'].includes(page))page='overview';
    this.page=page;for(const v of this.querySelectorAll('[data-view]'))v.hidden=v.dataset.view!==page;
    for(const b of this.querySelectorAll('[data-page]')){if(b.dataset.page===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
    document.getElementById('engineering').hidden=page!=='tools';
    if(page==='validation'&&this.latest)this.audit(true);
  }
  showVitals(state,activity,live,show){
    const {sensors,now}=state;
    const stationary=['Standing still','Sitting upright','Lying on bed','Lying posture estimate','Remaining still'].includes(activity) ||
      (state.radarsStill===true && ['Uncertain','Estimate unavailable','Stationary presence'].includes(activity));
    const confirmed=live===3 && !state.demo && !state.empty && !state.paused && state.bedsideConfirmed && stationary && sensors.bedsideStable!==false;
    const interrupted=this.lastVitalsTick!=null && (now-this.lastVitalsTick>750 || this.vitalsBoot!==sensors.heartBoot);
    if(!confirmed || interrupted || this.evidenceStart!==state.bedsideSince){
      this.acceptedVitals={};this.vitalsSince=null;
    }
    this.evidenceStart=state.bedsideSince;
    if(!confirmed)this.vitalsBlockedAt=now;
    if(confirmed && this.vitalsSince==null){
      this.acceptedVitals={};
      const start=Number.isFinite(state.bedsideSince)?state.bedsideSince:now;
      this.vitalsSince=Math.max(start,this.vitalsBlockedAt??-Infinity,interrupted?now:-Infinity);
    }
    this.vitalsBoot=sensors.heartBoot;
    this.lastVitalsTick=now;
    for(const [id,key] of [['hr','heart'],['br','breath']]){
      const value=sensors.ui[id].textContent;
      const fresh=confirmed && value && value!=='—' && sensors.lastRates?.[key]?.t>=this.vitalsSince;
      if(fresh)this.acceptedVitals[key]={value,t:sensors.lastRates[key].t};
      const last=this.acceptedVitals[key],age=last?now-last.t:Infinity;
      const historical=confirmed&&!fresh&&age>=0&&age<=10000;
      show(id,fresh?value:historical?last.value:'—');
      const reason=sensors.bedsideStable===false?(sensors.bedsideReason==='No bedside presence'?'Station C sees no person. Sit still facing the bedside sensor.':sensors.bedsideReason):
        !confirmed?'Still person unconfirmed':'Waiting for a fresh estimate';
      show(id+'Age',fresh?'Station C estimate':historical?'Last reading · '+Math.ceil(age/1000)+' s ago':reason);
    }
  }
  update(state){
    this.latest=state;const {lab,sensors,stations,demo,plan,now}=state,u=this.ui;
    const live=stations.filter(Boolean).length,hasThermal=!demo&&!!sensors.frame;
    const show=(key,value)=>{if(u[key].textContent!==value)u[key].textContent=value};
    const read=id=>document.getElementById(id).textContent;
    show('live',demo?'SIMULATED WALK':live===3?'Live':live?'Partial room coverage':'Offline');
    u.connect.hidden=demo||live===3;u.live.dataset.live=String(!demo&&live>0);show('size',plan.width+' × '+plan.depth+' m');
    show('activity',demo?'Simulated walk':lab.ui.prediction.textContent);show('activityNote',demo?'Room map simulation':'');
    const check=!demo&&lab.activityCheck;
    if(check){
      show('activity',check.title);
      show('activityNote',(check.guess?'Best guess. ':'')+check.evidence);

    }else if(!demo && lab.ui.prediction.textContent==='Estimate unavailable')show('activityNote','Waiting for current readings from all stations.');
    for(const b of this.querySelectorAll('[data-station]')){
      const src=document.getElementById(b.dataset.station);b.disabled=src.disabled;
      if(b.textContent!==src.textContent)b.textContent=src.textContent;
    }
    show('connectionStatus',live+' of 3 stations reporting');show('bedsideCoverage',sensors.coverageSummary||'Waiting for bedside reports');
    this.tickProbe(state);
    const observed=read('observedActivity');
    const conflict=!check&&u.activity.textContent==='Empty room' && ['Movement detected','Stationary presence'].includes(observed);
    if(!demo&&conflict){show('activity',observed==='Movement detected'?'Movement detected':'Stationary presence');show('activityNote','Presence was just detected. Waiting for a posture estimate.')}
    show('motion',demo||check?'':observed);show('fix',read('state'));
    const detail=read('fixDetail');
    const position=detail.match(/[\d.]+ m left and [\d.]+ m down from the top-right corner\./);
    const extent=detail.match(/Range overlap spans ([\d.]+ × [\d.]+ m)/);
    show('detail',position?'About '+position[0]+(extent?' Estimated area '+extent[1]+'.':''):extent?'Estimated area '+extent[1]+'.':'');
    this.showVitals(state,u.activity.textContent,live,show);
    u.pauseBanner.hidden=!state.paused;
    if(state.empty && live===3 && !demo){
      show('activity','No one in the room');show('activityNote','');show('motion','');
      show('fix','No person detected');show('detail','');
      for(const k of ['hr','br']){show(k,'—');show(k+'Age','')}
    }else if(state.paused){
      show('activity','Individual tracking paused');show('activityNote','Multiple people may be present.');show('motion','');
      show('fix','Individual tracking paused');show('detail','');
      for(const k of ['hr','br']){show(k,'—');show(k+'Age','Paused during visit')}
    }
    if(this.countRun && (demo||JSON.stringify(plan)!==JSON.stringify(this.countRun.room)||sensors.turn!==this.countRun.turn)){
      this.countRun=null;u.people.disabled=false;show('countStatus','Check stopped because the room setup changed.');
    }
    const marked=this.countRun?.marks;
    u.finishMarked.hidden=u.markCrossing.hidden=!marked;
    u.chairMark.hidden=!(this.countRun?.chairMarks && marked?.at(-1)?.count===2 && !this.countRun.finishing);
    u.visitCase.disabled=!!this.countRun;
    if(marked){
      const run=this.countRun,last=marked.at(-1);
      const seconds=Math.max(0,Math.ceil((run.durationMs-now+run.start)/1000));
      u.finishMarked.disabled=u.markCrossing.disabled=!!run.finishing;
      show('countStatus',run.finishing?'Finishing · observing after exit for '+seconds+' s':'Recording · '+seconds+' s left · '+(last?.count??1)+' marked in room · '+marked.length+' crossings. Mark each crossing as it happens.');
    }
    if(this.countRun?.cueMs){
      const remaining=this.countRun.cueMs-(now-this.countRun.start);
      const exitRemaining=this.countRun.exitCueMs-(now-this.countRun.start);
      if(this.countRun.exitCueMs && remaining<=0)show('countStatus',exitRemaining>0?'Visitor enter and stay · exit in '+Math.ceil(exitRemaining/1000)+' s':'Visitor exit now · resident stays inside');
      else show('countStatus',remaining>0?'Resident alone · visitor enters in '+Math.ceil(remaining/1000)+' s':'Visitor enter now · recording');
    }
    if(this.countRun && now-this.countRun.start>=this.countRun.durationMs){
      const run=this.countRun;this.countRun=null;u.people.disabled=false;
      if(this.countURL)URL.revokeObjectURL(this.countURL);
      this.countURL=URL.createObjectURL(new Blob([JSON.stringify({schema:'roomscope-occupancy-1',...run})],{type:'application/json'}));
      u.countFile.href=this.countURL;u.countFile.download='RoomScope-occupancy-'+(run.marks?'marked-'+run.scenario:run.exitCueMs?'visit':run.cueMs?'entry':run.count)+'-'+Date.now()+'.json';u.countFile.hidden=false;
      const first=run.rows.find(row=>row.paused);
      const outcome=run.pausedAtStart?'Tracking was already paused at the start.':first?(run.cueMs?(first.t<run.cueMs?'Pause before entry cue.':'Pause '+((first.t-run.cueMs)/1000).toFixed(1)+' s after the entry cue.'):'First observed pause at '+(first.t/1000).toFixed(1)+' s.'):'No pause observed.';
      let result=outcome;
      if(run.marks){
        u.visitCase.disabled=false;u.chairMark.hidden=u.finishMarked.hidden=u.markCrossing.hidden=true;
        result=this.scoreCrossings(run);
      }else if(run.exitCueMs){
        const during=run.rows.filter(r=>r.t>=run.cueMs&&r.t<run.exitCueMs), latch=during.find(r=>r.paused);
        const early=latch&&during.some(r=>r.t>latch.t&&!r.paused);
        const released=run.rows.find(r=>r.t>=run.exitCueMs&&!r.paused);
        const times=[0,...run.rows.map(r=>r.t),run.durationMs];
        if(times.some((t,i)=>i>0 && t-times[i-1]>1500))result='Sensor reports have a gap. Visit timing is inconclusive.';
        else if(run.pausedAtStart||run.rows.some(r=>r.t<run.cueMs&&r.paused))result='Tracking was paused before the entry cue.';
        else if(!latch)result='Visitor missed during the visit.';
        else result='Pause '+((latch.t-run.cueMs)/1000).toFixed(1)+' s after entry cue. '+(early?'Tracking resumed during the visit.':released?'Resume '+((released.t-run.exitCueMs)/1000).toFixed(1)+' s after exit cue.':'Still paused after exit.');
      }
      show('countStatus',run.rows.length?'Finished · '+run.rows.length+' paired reports. '+result:'No paired radar reports were received.');
    }
    u.checkCount.disabled=!!this.countRun||demo||!stations[0]||!stations[1]||(u.people.value==='entry'&&state.paused);
    if(this.page==='setup'&&u.orientation.open){
      const dest=u.orientHeat.getContext('2d');
      dest.clearRect(0,0,192,192);
      const locked=this.recorder?.state==='recording'||this.countRun||this.probe||globalThis.staffGuide?.run||globalThis.roomPilot?.trackingCheck?.trial||lab.capture;
      u.mirrorHeat.setAttribute('aria-pressed',String(!!sensors.mirrorView));
      u.rotateHeat.disabled=u.flipHeat.disabled=u.mirrorHeat.disabled=!hasThermal||!!locked;
      if(hasThermal)dest.drawImage(sensors.canvas,0,0,192,192);
      show('orientStatus',!hasThermal?'Waiting for live thermal readings':locked?'Finish the current recording or calibration to rotate.':
        'Image rotation '+sensors.turn*90+'° · Horizontal mirror '+(sensors.mirrorView?'on':'off')+(sensors.orientationWarning||''));
    }
    show('thermal',hasThermal?'Peak '+Math.max(...sensors.frame).toFixed(1)+' °C':'Awaiting thermal data');
    if(this.page==='overview'||this.recorder?.state==='recording'){
      for(const [canvas,source] of [[u.map,document.getElementById('map')],[u.heat,hasThermal?sensors.canvas:null]]){
        const ctx=canvas.getContext('2d');ctx.clearRect(0,0,canvas.width,canvas.height);if(source)ctx.drawImage(source,0,0,canvas.width,canvas.height);
      }
    }
    const busy=this.recorder?.state==='recording';
    u.record.disabled=!busy&&(demo||!live||!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream);
    if(busy){this.drawVideo();show('recordInfo',(this.replay?'Recording labeled replay':'Recording room view')+' · '+Math.min(this.duration,Math.floor((now-this.startTime)/1000))+' / '+this.duration+' s')}
    if(this.page==='validation')this.audit();
    // Explicit demo URL starts one live clip after all three USB stations report.
    if(this.research&&location.hash==='#record-round'&&!busy&&lab.result?.results[0]?.heldPredictions){
      history.replaceState(null,'',location.pathname+location.search);this.startReplay();
    }
    if(location.hash==='#record-live'&&!demo&&live===3&&hasThermal&&now>6000&&!busy&&!u.record.disabled){
      history.replaceState(null,'',location.pathname+location.search);this.startVideo();
    }
  }
  scoreCrossings(run){
    const rows=run.rows,times=[0,...rows.map(r=>r.t),run.durationMs];
    if(!rows.length||times.some((t,i)=>i>0&&t-times[i-1]>1500))
      return 'Incomplete sensor coverage. Crossing times cannot be scored reliably.';
    const control=['solo','outside'].includes(run.scenario);
    if(!run.marks.length&&!control)return 'No doorway crossings marked. Timing is unscored.';
    if(run.pausedAtStart)return 'Already paused at start. Repeat from single occupancy to score entry.';
    let state=false;
    const changes=[];
    for(const r of rows)if(r.paused!==state){state=r.paused;changes.push(r)}
    const details=[];
    let matched=0;
    for(const [i,mark] of run.marks.entries()){
      const end=run.marks[i+1]?.t??(run.durationMs+1);
      const first=changes.find(r=>r.t>=mark.t && r.t<end && r.paused===(mark.count===2));
      const name=mark.count===2?'Entry':'Exit';
      if(first){matched++;details.push(name+' '+((first.t-mark.t)/1000).toFixed(1)+' s')}
      else if(mark.count===1 && !rows.filter(r=>r.t<mark.t).at(-1)?.paused)
        details.push('No pause in effect at exit');
      else details.push(name+' missed within observation window');
    }
    const extra=changes.length-matched;
    if(!details.length)return extra?'False tracking pause during control.':'Control complete without a false pause.';
    if(extra)details.push(extra+' unmatched tracking change'+(extra===1?'':'s'));
    if(run.chairMarks?.length){
      const intervals=run.chairMarks.filter(m=>m.seated).map(m=>{
        const stood=run.chairMarks.find(s=>s.t>m.t&&!s.seated);
        const left=run.marks.find(s=>s.t>m.t&&s.count===1);
        return [m.t,Math.min(stood?.t??Infinity,left?.t??Infinity,run.durationMs)];
      });
      const seated=rows.filter(r=>intervals.some(([start,end])=>r.t>=start&&r.t<end));
      if(seated.length)details.push('While visitor seated: tracking paused on '+seated.filter(r=>r.paused).length+' of '+seated.length+' reports');
    }
    if(run.marks.at(-1).count===2)details.push('No marked exit');
    return details.join(' · ')+'.';
  }
  occupancySample(now,row,evidence,paused){
    const run=this.countRun;
    if(run && now-run.start<=run.durationMs){
      // The 64 raw pixels are already stored on row.q.
      const {pixels,...features}=evidence;
      run.rows.push({t:Math.round(now-run.start),...row,evidence:features,paused});
    }
  }
  startProbe(){
    const {demo,lab,now}=this.latest;
    if(demo||!lab.activityCheck||this.probe)return;
    this.probe={protocol:this.protocols[this.ui.protocol.value],start:now+5000,layout:lab.layout,result:lab.result,bins:[[],[],[]],lastSample:null};
    this.ui.probeStatus.textContent='Get seated. Movement starts in 5 seconds.';
    this.ui.cancelProbe.hidden=false;this.ui.probe.disabled=true;this.ui.protocol.disabled=true;
  }
  endProbe(message){
    this.probe=null;this.ui.cancelProbe.hidden=true;this.ui.protocol.disabled=false;this.ui.probeStatus.textContent=message;
  }
  tickProbe({lab,now,demo}){
    const u=this.ui,p=this.probe;u.probe.disabled=!!p||demo||!lab.activityCheck;
    if(!p)return;
    if(demo||p.layout!==lab.layout||p.result!==lab.result){this.endProbe('Room setup or model changed. Start a new check.');return}
    const elapsed=now-p.start;
    if(elapsed<0){u.probeStatus.textContent='Get seated. Start in '+Math.ceil(-elapsed/1000)+' s.';return}
    const stamp=lab.lastTime-p.start;
    if(p.lastSample!==lab.lastTime&&stamp>=0&&stamp<12000&&lab.quality){
      const last=lab.buffer.at(-1);if(last)p.bins[Math.floor(stamp/4000)].push({row:last,t:stamp,burst:lab.burst?.slice()});
    }
    p.lastSample=lab.lastTime;
    if(elapsed<12000){u.probeStatus.textContent=p.protocol[1]+' · '+Math.ceil((12000-elapsed)/1000)+' s left';return}
    const observations=[];
    const results=p.bins.map((bin,index)=>{
      if(bin.length!==8||bin.some((v,i)=>i&&v.t-bin[i-1].t>800))return 'No aligned data';
      const rows=bin.map(v=>v.row);
      if(lab.result.model.wifi&&rows.some(r=>r.w===null))return 'No aligned data';
      const probabilities=lab.engine.predict(lab.result.model,rows),pred=lab.engine.decision(probabilities);
      const encoded=lab.engine.encode(rows),opts={probabilities,turn:lab.thermalTurn};
      let check=ActivityCheck.assess(lab.reference,encoded,pred,rows,opts);
      for(const item of bin){
        if(!item.burst?.length)continue;
        const burst=item.burst.filter(f=>f.t>=p.start+index*4000);
        const timed=ActivityCheck.assess(lab.reference,encoded,pred,rows,{...opts,burst});
        if(timed.jump){check=timed;break}
      }
      observations.push({window:index+1,estimate:check.title,evidence:check.evidence,
        simultaneousRadarFrames:Math.round(check.joint*8),upperThermalChange:check.upperChange});
      return (check.guess?'Best guess · ':'')+check.title;
    });
    const summary=results.join(' / ');
    this.logCheck({kind:p.protocol[0],result:summary,observations});
    this.endProbe('Done. You can relax. Three successive four-second windows: '+summary+'.');
  }
  audit(force=false){
    const l=this.latest.lab,u=this.ui,r=l.result;
    const sig=[r,l.trials.length,l.frozen,l.ready,!!l.worker,!!l.capture,!!l.draft,l.layout,l.alternate,!!l.saving];
    if(!force&&this.lastAudit&&sig.every((v,i)=>v===this.lastAudit[i]))return;this.lastAudit=sig;
    u.upgrade.hidden=!r||r.version>=7||l.alternate?.version===7;u.upgrade.disabled=!!l.worker||!!l.capture||!!l.draft||l.saving;
    u.restore.hidden=!l.alternate;u.restore.disabled=!l.frozen||!!l.worker||!!l.capture||!!l.draft||l.saving;
    if(l.alternate)u.restore.textContent=l.alternate.version>r.version?'Use revised frozen model':'Restore previous frozen model';
    u.freeze.disabled=!r||!!l.worker||!!l.capture||!!l.draft||!l.ready;u.freeze.textContent=l.frozen?'Resume model updates':'Freeze model for testing';
    u.lockInfo.textContent=l.frozen?'Model frozen. New confirmed trials are scored and saved.':'Model updates after each complete round.';
    u.replay.disabled=!r?.results?.[0]?.heldPredictions||!!this.recorder;u.report.disabled=!r;u.scoreTable.replaceChildren();u.nextScores.replaceChildren();
    u.context.textContent='';
    const checks=this.checks();u.history.textContent=checks.length?checks.slice(-5).reverse().map(c=>new Date(c.at).toLocaleString()+' · '+c.kind+' · '+c.result).join(' | '):'No saved measurement checks for this setup yet.';
    u.benchmark.textContent='Record three complete labeled rounds to compare sensor inputs.';if(!r)return;
    const controls=r.results.filter(m=>['Matched thermal','Thermal','Radar A','Radar B','Bedside','Wi-Fi'].includes(m.name));
    const best=controls.reduce((a,b)=>a.accuracy>=b.accuracy?a:b);const fusion=r.results[0];
    const pct=v=>(100*v).toFixed(1)+'%';
    u.benchmark.textContent=r.n+' labeled trials · '+r.rounds.length+' held-out rounds · '+pct(fusion.accuracy)+' combined versus '+pct(best.accuracy)+' for the strongest individual sensor ('+best.name+').';
    const table=(node,headers,rows)=>{const t=document.createElement('table');for(const [i,row] of [headers,...rows].entries()){const tr=t.insertRow();for(const v of row){const cell=document.createElement(i?'td':'th');cell.textContent=v;tr.append(cell)}}node.append(t)};
    table(u.scoreTable,['Inputs','Correct windows','Gave an estimate'],[fusion,...controls,...r.results.filter(m=>m.comparison==='previous')].map(s=>[s.name,Math.round(s.accuracy*r.n*3)+' / '+(r.n*3),pct(s.coverage)]));
    const left=l.trials.filter(t=>r.rounds.includes(t.round)&&t.bedsideMount==='left-opposite-B').length;
    const cells=fusion.confusion,missedOccupied=cells.slice(1).reduce((sum,row)=>sum+row[0],0);
    u.context.textContent=missedOccupied+' occupied window'+(missedOccupied===1?'':'s')+' classified as empty. '+left+'/'+r.n+' training trials tagged with the left-wall C mount opposite B. Scores describe recorded windows with aligned inputs.';
    const records=this.forwardRows(l);
    if(!records.length)u.nextScores.textContent='Awaiting a new labeled trial scored before training.';
    else table(u.nextScores,['Test round','Trials','Combined','Best individual on paired windows'],records.map(v=>[v.round+' (trained through '+v.train+')',v.count+' / 5',v.fusion+' / '+v.total,v.best?v.best[0]+' · '+v.best[1]+' / '+v.total:'Unavailable']));
  }
  forwardRows(l){
    const groups=new Map();
    for(const t of l.trials){const p=t.pretraining;if(!p||p.trainedThrough>=t.round)continue;
      const key=[t.round,p.trainedThrough,p.version].join(':');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(t)}
    const correct=(pred,label)=>pred.filter(i=>i===label).length;
    return [...groups.values()].map(ts=>{
      const p=ts[0].pretraining;const individual=t=>({...t.pretraining.controls,...(t.pretraining.thermal?{Thermal:t.pretraining.thermal}:{})});
      const names=Object.keys(individual(ts[0])).filter(name=>ts.every(t=>individual(t)[name]?.length===t.pretraining.predictions.length));
      const scores=names.map(name=>[name,ts.reduce((n,t)=>n+correct(individual(t)[name],t.label),0)]).sort((a,b)=>b[1]-a[1]);
      return {round:ts[0].round,train:p.trainedThrough,version:p.version,count:ts.length,total:ts.reduce((n,t)=>n+t.pretraining.predictions.length,0),fusion:ts.reduce((n,t)=>n+correct(t.pretraining.predictions,t.label),0),best:scores[0],controls:Object.fromEntries(scores)};
    }).sort((a,b)=>a.round-b.round);
  }
  checks(){try{return JSON.parse(localStorage.getItem('roomscope-checks:'+profileKey()))||[]}catch{return []}}
  logCheck(entry){
    try{localStorage.setItem('roomscope-checks:'+profileKey(),JSON.stringify([...this.checks(),{...entry,at:new Date().toISOString()}]));this.lastAudit=null}
    catch{this.ui.history.textContent='Check completed but browser storage is full.'}
  }
  exportReport(){
    const {lab,plan}=this.latest;if(!lab.result)return;
    const report={schema:'roomscope-evaluation-1',exported:new Date().toISOString(),room:plan,profile:lab.layout,
      frozen:!!lab.frozen,modelVersion:lab.result.version,labels:lab.engine.labels,trainingRounds:lab.result.rounds,groupedResults:lab.result.results,
      instrumentChecks:this.checks(),prospective:this.forwardRows(lab),trials:lab.trials.filter(t=>t.pretraining).map(t=>({round:t.round,label:t.label,startedAt:t.startedAt,score:t.pretraining}))};
    const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
    const link=document.createElement('a');link.href=url;link.download='RoomScope-comparison.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
  }
  drawVideo(){
    const u=this.ui,c=this.film.getContext('2d'),W=1280,H=720;
    c.fillStyle='#edf2ee';c.fillRect(0,0,W,H);
    function text(s,x,y,size,color='#163c36',bold=false,max=1200){c.fillStyle=color;c.font=(bold?'600 ':'400 ')+size+'px system-ui';c.fillText(s,x,y,max)}
    if(this.replay){this.drawReplay(c,text);return}
    text('RoomScope Care',36,50,32,undefined,true);text(u.live.textContent,730,47,19);
    c.fillStyle='#112b2c';c.fillRect(30,75,675,605);text('Estimated location',52,115,25,'#e4f2e4',true);
    c.drawImage(u.map,70,115,535,535);text(u.fix.textContent,52,650,22,'#d5f0db',false,625);
    text('Activity estimate',735,123,21);text(u.activity.textContent,735,178,35,undefined,true,505);text(u.activityNote.textContent||u.motion.textContent,735,216,17,undefined,false,505);
    text('Heart rate',735,280,20);text('Breathing',990,280,20);text(u.hr.textContent+' bpm',735,323,32);text(u.br.textContent+' /min',990,323,32);
    text(u.hrAge.textContent,735,351,17);text(u.brAge.textContent,990,351,17);
    if(this.latest.sensors.frame)c.drawImage(u.heat,735,390,153,153);
    text('Thermal view',910,430,22);text(u.thermal.textContent,910,468,24);text('8 × 8 surface readings',910,502,17);
    if(this.latest.paused)text('Multiple people may be present',735,597,24,undefined,true,500);
    text(new Date().toLocaleTimeString()+'   ·   '+u.size.textContent,36,705,16);
  }
  startReplay(){
    const lab=this.latest.lab,result=lab.result;if(!result||this.recorder||!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream)return;
    const round=Math.max(...result.rounds),clips=lab.trials.filter(t=>t.round===round).sort((a,b)=>a.label-b.label);
    if(clips.length!==5||!result.results[0].heldPredictions)return;
    this.navigate('overview');this.startVideo({round,clips,result,labels:lab.engine.labels});
  }
  drawReplay(c,text){
    const {round,clips,result,labels}=this.replay;
    const index=Math.min(119,Math.max(0,Math.floor((performance.now()-this.startTime)/250)));
    const clip=clips[Math.floor(index/24)],i=index%24,sample=clip.rows[i],part=Math.floor(i/8);
    const score=m=>{const pred=m?.heldPredictions?.[round+'/'+clip.label]?.[part];return pred===-1?'Uncertain':labels[pred]||'Unavailable'};
    text('RoomScope Care',36,50,32,undefined,true);text('RECORDED ROUND '+round+'    /    2× PLAYBACK',746,49,20);
    c.fillStyle='#112b2c';c.fillRect(30,76,560,595);
    text('Thermal surface',54,116,24,'#e4f2e4',true);
    for(const [idx,q] of sample.q.entries()){
      const [x,y]=this.latest.sensors.at(idx),t=Math.max(0,Math.min(4.999,5*(q/4-18)/14)),lo=Math.floor(t),color=thermalPalette[lo].map((v,k)=>Math.round(v+(t-lo)*(thermalPalette[lo+1][k]-v)));
      c.fillStyle='rgb('+color.join(',')+')';c.fillRect(95+x*52,150+y*52,51,51);
    }
    text('8 × 8 pixels   ·   fixed scale 18–32 °C',54,630,21,'#dcebe5');
    text('Confirmed activity',627,120,21);text(labels[clip.label],627,179,42,undefined,true);
    text('Held-out predictions for this 4-second window',627,242,21);
    text('Combined',627,300,23);text(score(result.results[0]),858,300,25,undefined,true,380);
    text('Thermal alone',627,349,23);text(score((result.results.find(m=>m.name==='Matched thermal')||result.results.find(m=>m.name==='Thermal'))),858,349,25,undefined,true,380);
    const radar=r=>['Clear','Moving','Still','Moving and still'][r[0]]||'Unavailable';
    text('Radar A   ·   '+radar(sample.a),627,435,22);text('Radar B   ·   '+radar(sample.b),627,478,22);
    text('Bedside   ·   '+(sample.c[0]===0?'Clear':sample.c[1]===2?'Movement':sample.c[1]===1?'Stationary presence':'Awaiting observation'),627,521,22);
    text('Trial '+(Math.floor(index/24)+1)+' of 5    ·    '+(i/2).toFixed(1)+' of 12 seconds',627,630,20);
    text('Labeled room recordings   ·   this round was held out from each displayed prediction',36,704,17);
  }
  startVideo(replay=null){
    const u=this.ui;if(!replay&&u.record.disabled||this.recorder&&this.recorder.state!=='inactive')return;
    this.replay=replay;this.duration=replay?30:20;this.startTime=performance.now();this.lastAudit=null;
    this.film=document.createElement('canvas');this.film.width=1280;this.film.height=720;
    let stream,recorder,failed=false;
    try{
      this.drawVideo();stream=this.film.captureStream(10);
      const type=['video/webm;codecs=vp8','video/webm;codecs=vp9','video/webm','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t));
      recorder=new MediaRecorder(stream,type?{mimeType:type}:{});const chunks=[];
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
      recorder.onerror=()=>{failed=true;u.recordInfo.textContent='Recording failed. Try another clip.';if(recorder.state!=='inactive')recorder.stop()};
      recorder.onstop=()=>{clearTimeout(this.stopTimer);stream.getTracks().forEach(t=>t.stop());u.record.textContent='Record 20 s clip';this.recorder=null;this.replay=null;this.lastAudit=null;
        if(this.sensorClip?.rows.length){this.lastSensorClip=this.sensorClip;u.saveTrace.hidden=false}
        this.sensorClip=null;
        if(failed||!chunks.length){u.recordInfo.textContent='No usable video was captured.';return}
        if(this.clipUrl)URL.revokeObjectURL(this.clipUrl);this.clipUrl=URL.createObjectURL(new Blob(chunks,{type:recorder.mimeType}));
        u.clip.href=this.clipUrl;u.clip.download=(replay?'RoomScope-Round-Replay-':'RoomScope-Care-')+(this.lastSensorClip?.at??new Date().toISOString()).replace(/[:.]/g,'-')+(recorder.mimeType.includes('mp4')?'.mp4':'.webm');
        u.clip.hidden=false;u.clip.click();u.recordInfo.textContent='Clip ready · '+Math.round((performance.now()-this.startTime)/1000)+' s. Use Save last clip to download it again.';
      };
      recorder.start(500);this.recorder=recorder;this.startTime=performance.now();u.record.textContent='Stop recording';this.drawVideo();
      this.lastSensorClip=null;u.saveTrace.hidden=true;
      this.sensorClip=replay?null:{schema:'roomscope-tracking-check-v1',at:new Date().toISOString(),action:'unlabeled-video',rows:[]};
      this.stopTimer=setTimeout(()=>{if(recorder.state==='recording')recorder.stop()},this.duration*1000);
    }catch(e){stream?.getTracks().forEach(t=>t.stop());u.recordInfo.textContent='Recording unavailable · '+e.message}
  }
}
customElements.define('room-care',RoomCare);
