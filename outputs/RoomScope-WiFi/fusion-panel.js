class ActivityLab extends HTMLElement {
  connectedCallback(){
    if(this.ui)return;
    this.engine=roomFusionModel();
    this.innerHTML=`<section class="lab-card"><header class="lab-header"><div><h2>Activity recognition</h2></div><span data-id="state">Connecting</span></header>
    <div class="lab-columns"><div class="lab-monitor"><small>Four-second estimate</small><h3 data-id="prediction">Learning your room</h3><p data-id="why">Record labeled trials to train the activity model.</p>
    <div class="lab-sources" aria-label="Live model inputs"><span data-id="thermal">Thermal</span><span data-id="a">Radar A</span><span data-id="b">Radar B</span><span data-id="c">Bedside</span><span data-id="wifi">Wi-Fi</span></div>
    <small data-id="evidence"></small></div>
    <div class="lab-record"><div class="lab-line"><h3>Guided trials</h3><small data-id="round"></small></div>
    <label>Activity <select data-id="label"></select></label><p data-id="instruction"></p>
    <progress data-id="bar" max="24" value="0"></progress><p data-id="status" role="status"></p>
    <div class="lab-actions"><button type="button" class="primary" data-id="record">Record trial</button><button type="button" data-id="cancel" hidden>Cancel</button><button type="button" data-id="save" hidden>Confirm label &amp; save</button></div></div></div>
    <details class="lab-results"><summary>Training &amp; sensor comparison <small data-id="count"></small></summary>
    <p>One round covers all five activities. Repeat in a new order with a different position, direction, or blanket. Three complete rounds unlock training. For stronger evidence, collect additional rounds on another day.</p>
    <div data-id="counts"></div><p data-id="latest"></p><div class="lab-actions"><button type="button" data-id="train">Train &amp; compare</button><button type="button" data-id="export">Export labeled data</button></div>
    <p data-id="forward"></p><p data-id="training" role="status"></p><div data-id="scores"></div></details></section>`;
    this.ui=Object.fromEntries([...this.querySelectorAll('[data-id]')].map(x=>[x.dataset.id,x]));
    this.trials=[];this.buffer=[];this.lastTime=-Infinity;this.activeRound=1;this.quality=false;
    for(const [i,name] of this.engine.labels.entries())this.ui.label.add(new Option(name,i));
    this.ui.label.value='1';
    this.ui.label.onchange=()=>this.refresh();
    this.ui.record.onclick=()=>{
      if(!this.db||!this.quality||this.capture||this.draft)return;
      this.capture={label:Number(this.ui.label.value),round:this.activeRound,rows:[],start:performance.now()+7000,prior:this.result,comparison:this.alternate};
      this.message='';this.refresh();
    };
    this.ui.cancel.onclick=async()=>{
      if(this.draft){try{await this.write('drafts','delete',this.layout)}catch{this.message='Could not discard the saved draft.';this.refresh();return}}
      this.draft=this.capture=null;this.message='Trial discarded.';this.refresh();
    };
    this.ui.save.onclick=()=>this.confirmTrial();
    this.ui.train.onclick=()=>this.train();
    this.ui.export.onclick=()=>{
      const file=new Blob([JSON.stringify({schema:'roomscope-fusion-1',labels:this.engine.labels,periodMs:500,trials:this.trials})],{type:'application/json'});
      const url=URL.createObjectURL(file),link=document.createElement('a');link.href=url;link.download='RoomScope-labeled-trials.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    };
    this.refresh();
    this.open().catch(()=>{this.message='Local storage unavailable. Allow browser storage to record trials.';this.refresh()});
  }
  async open(){
    const req=indexedDB.open('RoomScope-ActivityLab-v1',1);
    req.onupgradeneeded=()=>{for(const key of ['trials','drafts','models'])req.result.createObjectStore(key)};
    this.db=await new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
    if(this.layout)await this.loadProfile(this.layout);
  }
  async loadProfile(layout){
    this.ready=false;this.profile=layout;this.frozen=localStorage.getItem('care-freeze:'+layout)==='true';
    this.draft=this.capture=this.result=this.alternate=null;this.trials=[];
    this.ui.scores.replaceChildren();this.ui.training.textContent='';this.message='';
    const [all,draft,result,alternate]=await Promise.all([this.read('trials','getAll'),this.read('drafts','get',layout),this.read('models','get',layout),this.read('models','get',[layout,'alternate'])]);
    if(this.profile!==layout)return;
    this.trials=all.filter(t=>t.layout===layout);this.draft=draft;this.result=result;this.alternate=alternate;this.ready=true;
    if(this.draft){this.ui.label.value=this.draft.label;if(location.hash==='#review-trial')requestAnimationFrame(()=>this.ui.save.focus())}
    this.refresh();this.results();this.showLatest();
    this.trainIfDue();
  }
  read(store,cmd,key){
    const os=this.db.transaction(store).objectStore(store),r=key===undefined?os[cmd]():os[cmd](key);
    return new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
  }
  write(store,cmd,...args){
    const tx=this.db.transaction(store,'readwrite');tx.objectStore(store)[cmd](...args);
    return new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});
  }
  async confirmTrial(){
    if(!this.draft||this.saving)return;this.saving=true;this.refresh();
    const d=this.draft;
    try{
      const tx=this.db.transaction(['trials','drafts'],'readwrite');
      tx.objectStore('trials').add(d,[d.layout,d.round,d.label]);tx.objectStore('drafts').delete(d.layout);
      await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});
      this.draft=null;this.trials=(await this.read('trials','getAll')).filter(t=>t.layout===this.layout);this.message=this.engine.labels[d.label]+' saved.';
    }catch{this.message='Could not save this trial. Export your trials or check available storage.'}
    this.saving=false;this.refresh();this.showLatest();
    this.trainIfDue();
  }
  trainIfDue(){
    const rounds=this.activeRound-1;
    if(this.frozen || rounds<3 || this.draft || this.capture || this.worker)return;
    if(this.result?.version===7 && this.result.rounds.length===rounds)return;
    this.querySelector('.lab-results').open=true;
    this.train();
  }
  showLatest(){
    const tested=this.trials.filter(t=>t.pretraining && t.pretraining.trainedThrough<t.round);
    const latestRound=Math.max(...tested.map(t=>t.round));
    const next=tested.filter(t=>t.round===latestRound);
    const correct=key=>next.reduce((sum,t)=>sum+(key==='thermal'?(t.pretraining.controls?.['Matched thermal']||t.pretraining.thermal):t.pretraining[key]).filter(p=>p===t.label).length,0);
    const total=next.length*3;
    this.ui.forward.textContent=next.length?'Before retraining · round '+latestRound+' · '+next.length+'/5 trials · combined '+correct('predictions')+'/'+total+
      (next.every(t=>t.pretraining.thermal)?' · thermal alone '+correct('thermal')+'/'+total:''):
      'New recordings will compare the current model and thermal alone before training on your confirmed labels.';
    const paired=next.filter(t=>t.pretraining.previous);
    if(paired.length===next.length && paired.length) {
      const hits=paired.reduce((sum,t)=>sum+t.pretraining.previous.predictions.filter(p=>p===t.label).length,0);
      this.ui.forward.textContent+=' · archived fusion '+hits+'/'+total;
    }
    const latest=this.trials.slice().sort((a,b)=>b.startedAt-a.startedAt)[0];
    if(!latest){this.ui.latest.textContent='';return}
    const rows=latest.rows, moving=key=>rows.filter(r=>r[key][0]&1).length;
    this.ui.latest.textContent='Latest · '+this.engine.labels[latest.label]+' · moving returns in '+moving('a')+'/'+rows.length+' samples at A and '+moving('b')+'/'+rows.length+' at B. Thermal and bedside packets were present in every sample.';
  }
  instruction(label,round){
    const cases=[
      ['Leave the sensor area empty.','Leave the bed empty with warm bedding in view.','Leave the room empty with a chair in the usual sitting spot.'],
      ['Walk continuously across the room.','Walk toward and away from the bed.','Walk the same route in reverse at a different pace.'],
      ['Stand still near the bed.','Stand still near the chair where you sit.','Stand sideways in the thermal field of view.'],
      ['Sit upright on the bed edge and breathe normally.','Sit upright on a chair near the bed.','Sit on the bed edge facing the other way.'],
      ['Lie on the mattress, awake and still.','Lie on your side under your usual blanket.','Lie on the other side of the bed.']
    ];
    return cases[label][(round-1)%3];
  }
  refresh(){
    const u=this.ui;
    let round=1;
    while(this.trials.filter(t=>t.round===round).length===5)round++;
    this.activeRound=round;
    const saved=this.trials.filter(t=>t.round===round).map(t=>t.label);
    for(const opt of u.label.options)opt.disabled=saved.includes(Number(opt.value));
    if(!this.capture&&!this.draft&&saved.includes(Number(u.label.value)))u.label.value=[0,1,2,3,4].find(n=>!saved.includes(n));
    const active=this.capture||this.draft,label=active?.label??Number(u.label.value);
    u.round.textContent='Round '+(active?.round||round)+' · '+saved.length+'/5 saved';
    u.instruction.textContent=this.instruction(label,active?.round||round);
    u.count.textContent=this.trials.length+' trials';
    u.counts.textContent=this.engine.labels.map((l,i)=>l+' '+this.trials.filter(t=>t.label===i).length).join('   ·   ');
    u.record.hidden=!!active;u.cancel.hidden=!active;u.save.hidden=!this.draft;u.cancel.textContent=this.draft?'Discard':'Cancel';
    u.save.disabled=u.cancel.disabled=!!this.saving;
    u.record.disabled=this.saving||!this.ready||!this.quality||!!this.worker;
    u.label.disabled=!!active||!!this.worker;
    u.train.disabled=this.frozen||round<4||!!active||!!this.worker;u.export.disabled=!this.trials.length;
    u.bar.value=active?.rows.length||0;
    if(this.draft)u.status.textContent='Review · Were you doing “'+this.engine.labels[label]+'” for the full recording?';
    else if(!this.capture)u.status.textContent=this.message||(!this.ready?'Opening saved trials…':!this.quality?'Waiting for fresh thermal, radar A/B and bedside data.':'7 seconds to get in place, then 12 seconds of recording.');
  }
  scoreNewRecording(d){
    const prior=d.prior;
    if(!prior || prior.layout!==d.layout || prior.rounds.some(r=>r>=d.round))return null;
    const thermal=prior.thermalControl || prior.model.members?.find(m=>m.model.kind===1)?.model;
    const predict=model=>[0,8,16].map(start=>{
      const rows=d.rows.slice(start,start+8);
      if(model.wifi && [0,6,7,8,9].includes(model.kind) && rows.some(r=>r.w===null))return -1;
      return this.engine.decision(this.engine.predict(model,rows));
    });
    const other=d.comparison;
    const previous=other && other.layout===d.layout && other.rounds.length===prior.rounds.length &&
      other.rounds.every((r,i)=>r===prior.rounds[i] && r<d.round)?{version:other.version,predictions:predict(other.model)}:null;
    return {version:prior.version,previous,trainedThrough:Math.max(...prior.rounds),
      controls:Object.fromEntries(Object.entries(prior.controls||{}).map(([name,m])=>[name,predict(m)])),
      predictions:predict(prior.model),thermal:thermal?predict(thermal):null};
  }
  async finishCapture(){
    const d=this.capture;this.capture=null;
    this.draft={...(globalThis.roomPilot?.settings.study?globalThis.roomPilot.metadata():{}),label:d.label,round:d.round,rows:d.rows,startedAt:d.wallStart,layout:d.layout,bedsideMount:(typeof plan==='function' && plan().C.wall==='left' && plan().B.wall==='right' && plan().C.offset===plan().B.offset)?'left-opposite-B':'configured',pretraining:this.scoreNewRecording(d)};
    this.refresh();
    try{await this.write('drafts','put',this.draft,d.layout)}catch{this.ui.status.textContent='Draft held in memory. Confirm to save before closing.'}
  }
  update(now,A,B,C,w,layout,simulation,paused=false){
    if(!this.ui)return;
    if(paused){
      this.partialStream=null;this.partial=null;
      this.buffer=[];this.quality=false;this.activityCheck=null;this.burst=null;this.ui.record.disabled=true;
      this.ui.state.textContent='Individual tracking paused';this.ui.prediction.textContent='Multiple people may be present';
      this.ui.evidence.textContent='';this.ui.why.textContent='Individual activity estimates paused.';return;
    }
    if(now<(this.nextSample??0))return;
    this.nextSample=this.nextSample && now-this.nextSample<250?this.nextSample+500:now+500;
    if(this.db && layout!==this.profile && !this.worker && !this.saving){
      this.loadProfile(layout).catch(()=>{this.message='Could not load trials for this layout.';this.refresh()});
    }
    this.lastTime=now;this.activityCheck=null;this.burst=null;
    const recent=st=>!simulation&&st?.port&&now-st.t<=750?st.sensorFrame:null;
    const a=recent(A),b=recent(B),c=recent(C)?.vitals;
    const q=b?.thermal?.qC;
    const rA=Array.isArray(a?.radar),rB=Array.isArray(b?.radar);
    const vital=!!c?.online&&c.mode===2,thermal=Array.isArray(q)&&q.length===64;
    const wireless=!simulation&&w&&now-w.t<=700&&w.error===0&&w.pairs>=3&&Number.isFinite(w.change)?w.change:null;
    const status={a:rA,b:rB,c:vital,thermal,wifi:wireless!==null};
    for(const [key,on] of Object.entries(status))this.ui[key].dataset.on=on?'yes':'no';
    const hasBedsideObservation=vital && (c.presence===0 || c.presence===1 || [1,2].includes(c.motion));
    const input=hasBedsideObservation?{q,a:a?.radar,b:b?.radar,c:[c.presence,c.motion,c.heart,c.breath],w:wireless}:null;
    const times=[A.t,B.t,C.t],sync=Math.max(...times)-Math.min(...times)<=500;
    const fresh=!this.lastTicks||times.every((t,i)=>t!==this.lastTicks[i]);
    this.partial=null;
    const pilot=globalThis.roomPilot;
    if((pilot?.settings.degraded||pilot?.settings.temporal||pilot?.settings.calibrated)&&!simulation){
      const clips=(pilot.extra||[]).filter(t=>t.layout===layout);
      const train=this.trials.filter(t=>t.layout===layout&&this.result?.rounds.includes(t.round)&&t.split!=='prospective');
      if(this.partialSource!==this.trials||this.partialExtra!==pilot.extra||this.partialLayout!==layout||this.partialFrozen!==this.result){
        this.partialSignature=Confidence.signature([...train,...clips]);this.partialModel=PartialFusion.train([...train,...clips]);this.partialSource=this.trials;this.partialExtra=pilot.extra;
        this.partialLayout=layout;this.partialFrozen=this.result;this.partialStream=null;
      }
      this.partialStream??=new PartialFusion.Stream();
      const rows=this.partialStream.update(now,{a:a?.radar,b:b?.radar,q,c:c?.online?[c.presence,c.motion,-1,-1]:null},
        {a:A.t,b:B.t,q:B.t,c:C.t},layout);
      if(rows.length===8&&(pilot.settings.calibrated||pilot.settings.temporal||!sync||!fresh||!this.engine.valid(input)||this.buffer.length<7||clips.length||this.result?.model.wifi&&wireless===null))
        this.partial=PartialFusion.predict(this.partialModel,rows);
    }else this.partialStream=null;
    const quality=!!(sync&&fresh&&this.engine.valid(input));const changed=this.quality!==quality;
    this.quality=quality;if(quality)this.lastTicks=times;
    this.inputStatus=Object.entries(status).filter(([key,on])=>key!=='wifi'&&!on).map(([key])=>key.toUpperCase()).join('/')||(!sync?'timing':!fresh?'next frame':!this.engine.valid(input)?'sensor values':'');
    if(!this.lastGood||now-this.lastGood>1100||layout!==this.layout)this.buffer=[];
    if(quality)this.lastGood=now;
    this.layout=layout;
    if(quality){this.buffer.push(input);if(this.buffer.length>8)this.buffer.shift()}
    this.ui.state.textContent=simulation?'Simulation paused':quality?'Live inputs':'Waiting for inputs';
    this.ui.evidence.textContent=quality?'A '+this.radarText(a.radar)+' · B '+this.radarText(b.radar)+' · bedside '+(c.presence===0?'clear':c.motion===2?'moving':c.motion===1?'still':'unknown'):'';
    if(this.capture){
      const d=this.capture;
      if(now<d.start)this.ui.status.textContent='Get in place · '+Math.ceil((d.start-now)/1000)+' s';
      else if((d.rows.length && now-d.lastGood>1100) || (!d.rows.length && now-d.start>5000) || (d.layout&&d.layout!==layout)){
        this.capture=null;this.message='Trial interrupted by a sensor gap or layout change. Retry when all four inputs are live.';this.refresh();
      }else if(quality){
        d.lastGood=now;
        if(!d.rows.length){d.wallStart=Date.now();d.layout=layout}
        d.rows.push({...input,t:Math.round(now-d.start)});
        this.ui.bar.value=d.rows.length;this.ui.status.textContent='Recording '+this.engine.labels[d.label]+' · '+Math.ceil((24-d.rows.length)/2)+' s left';
        if(d.rows.length===24)this.finishCapture();
      }
    }
    if(changed)this.refresh();
    const u=this.ui;
    if(!this.result){u.prediction.textContent='Awaiting labeled training';u.why.textContent='The radar activity readout below is live. Posture estimates unlock after training.';return}
    if(!quality||this.buffer.length<8||this.result.layout!==layout){u.prediction.textContent='Estimate unavailable';u.why.textContent=this.result.layout!==layout?'Use the mounting layout used for training.':'Waiting for four continuous seconds of aligned data.';return}
    if(this.result.model.wifi && this.buffer.some(s=>s.w===null)){u.prediction.textContent="Estimate unavailable";u.why.textContent="This model used Wi-Fi during training. Waiting for a complete live link window.";return}
    const baseline=this.engine.predict(this.result.model,this.buffer);
    const prob=globalThis.staffGuide?.adjust(this.result,this.buffer,baseline)??baseline,pred=this.engine.decision(prob);
    if(this.referenceModel!==this.result){
      const training=this.trials.filter(t=>t.layout===layout&&this.result.rounds.includes(t.round));
      this.reference=ActivityCheck.fit(ActivityCheck.examples(training,this.engine));
      this.referenceModel=this.result;
    }
    if(this.reference){
      this.burst=B.burstLayout===layout&&now-B.t<=350?B.burst:null;
      this.activityCheck=ActivityCheck.assess(this.reference,this.engine.encode(this.buffer),pred,this.buffer,
        {probabilities:prob,turn:this.thermalTurn,burst:this.burst});

    }
    u.prediction.textContent=pred<0?'Uncertain':this.engine.labels[pred];
    u.why.textContent=pred<0?'The learned activities overlap in this window.':'Model estimate · '+Math.round(Math.max(...prob)*100)+'% model score';
  }
  radarText(r){return ['clear','moving','still','moving + still'][r[0]]}
  async saveVersions(layout,next,alternate){
    const tx=this.db.transaction('models','readwrite'),store=tx.objectStore('models');
    if(this.alternate && alternate?.version!==this.alternate.version)store.put(this.alternate,[layout,'archived',this.alternate.version]);
    store.put(next,layout);if(alternate)store.put(alternate,[layout,'alternate']);
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error)});
    this.result=next;this.alternate=alternate;this.results();
  }
  async swapVersions(){
    if(!this.alternate||!this.frozen||this.worker||this.capture||this.draft||this.saving)return;
    this.saving=true;this.refresh();
    try{await this.saveVersions(this.layout,this.alternate,this.result);this.message='Frozen model restored.'}
    catch{this.message='Could not switch the saved model.'}
    finally{this.saving=false;this.refresh()}
  }
  async train(upgrade=false){
    if((this.frozen&&!upgrade)||this.worker||this.capture||this.draft||this.saving)return;
    const eligible=this.trials.filter(t=>t.split!=='prospective');
    const complete=eligible.filter(t=>eligible.filter(o=>o.round===t.round).length===5 &&
      (!this.frozen || this.result?.rounds.includes(t.round)));
    if(complete.length<15)return;
    if(complete.some(t=>t.layout!==this.layout)){this.ui.training.textContent='Training requires trials from the same mounting layout.';return}
    const script='const engine=('+roomFusionModel.toString()+')();onmessage=e=>{try{postMessage({result:engine.train(e.data,msg=>postMessage({msg}))})}catch(err){postMessage({error:err.message})}}';
    const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
    try{this.worker=new Worker(url)}catch{URL.revokeObjectURL(url);this.ui.training.textContent='Unable to start the local trainer.';return}
    const layout=this.layout,done=()=>{this.worker.terminate();this.worker=null;URL.revokeObjectURL(url);this.refresh()};
    this.worker.onerror=e=>{this.ui.training.textContent='Training interrupted · '+e.message;done()};
    this.worker.onmessage=async e=>{
      if(e.data.msg){this.ui.training.textContent=e.data.msg;return}
      if(e.data.error)this.ui.training.textContent=e.data.error;
      else {
        const backup=this.result?.version<7?this.result:this.alternate;
        try{await this.saveVersions(layout,{...e.data.result,layout},backup)}
        catch{this.ui.training.textContent='Could not save the revised model. The existing model remains active.'}
      }
      done();
    };
    this.refresh();this.worker.postMessage(complete);
  }
  results(){
    if(!this.result)return;
    this.querySelector('.lab-results').open=true;
    const {results,n,rounds,folds=3,audit}=this.result,u=this.ui;
    u.training.textContent=n+' trials · '+rounds.length+' complete rounds · '+folds+' grouped validation folds. Scores count uncertain windows as misses.';
    const left=this.trials.filter(t=>rounds.includes(t.round)&&t.bedsideMount==='left-opposite-B').length;
    u.training.textContent+=' Left-wall C mount: '+left+'/'+n+' training trials. Earlier recordings used the previous setup.';
    const table=document.createElement('table');
    const row=(cells,head=false)=>{const tr=table.insertRow();for(const txt of cells){const cell=document.createElement(head?'th':'td');cell.textContent=txt;tr.append(cell)}};
    row(['Inputs','Balanced accuracy','Coverage'],true);
    for(const r of results)row([r.name,Math.round(100*r.accuracy)+'%',Math.round(100*r.coverage)+'%']);
    const best=results.slice(1).filter(r=>r.comparison==='baseline'||!r.comparison).reduce((a,b)=>a.accuracy>=b.accuracy?a:b);
    const diff=(results[0].accuracy-best.accuracy)*100;
    const text=document.createElement('p');text.textContent='Fusion '+(diff>0?'+':'')+diff.toFixed(1)+' percentage points versus '+best.name+' on these trials.';
    const details=document.createElement('details'),title=document.createElement('summary');title.textContent='Where the combined model makes mistakes';details.append(title);
    results[0].confusion.forEach((counts,i)=>{const p=document.createElement('p');p.textContent=this.engine.labels[i]+' → '+counts.map((n,j)=>n?n+' '+(this.engine.labels[j]||'uncertain'):'').filter(Boolean).join(', ');details.append(p)});
    details.open=true;
    const quality=document.createElement('p');
    if(audit)quality.textContent='Across '+audit.samples+' aligned samples, '+audit.heart+' included heart rate, '+audit.breath+' included breathing rate, and '+audit.wifi+' included usable Wi-Fi. '+((((this.result.model.base||this.result.model).posture?.parts?.[0]?.model||this.result.model).members??[]).some(e=>e.model.kind===0 && e.model.wifi)||this.result.model.wifi?'The combined model uses Wi-Fi.':'The combined model runs independently of Wi-Fi.');
    const weights=document.createElement('p');
    if(this.result.model.weights)weights.textContent='Live model weights · '+this.result.model.weights.map((w,i)=>['thermal','radars','bedside','joint CNN'][i]+' '+Math.round(100*w)+'%').join(' · ');
    const byRound=document.createElement('p');
    if(results[0].byRound)byRound.textContent='Held-out rounds · '+rounds.map(r=>'R'+r+' '+results[0].byRound[r]+'/15').join(' · ');
    u.scores.replaceChildren(text,table,details,byRound,weights,quality);
  }
}
customElements.define('activity-lab',ActivityLab);
