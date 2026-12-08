class StaffGuide{
  constructor(care,context){
    this.care=care;this.context=context;
    this.card=document.createElement('section');this.card.className='c-card staff-guide';
    care.ui.form.after(this.card);
    this.card.innerHTML='<header><h2>Guided calibration</h2><small data-tag>5–10 minutes</small></header>'+
      '<progress max="10" value="0" aria-label="Calibration progress" hidden></progress>'+
      '<div class="staff-cue"><div><small data-step></small><h3 data-title aria-live="polite"></h3><p data-hint></p></div><strong data-clock aria-label="Seconds remaining"></strong></div>'+
      '<p role="status" data-status></p><div class="c-actions"><button class="c-primary" data-main></button><button data-pause hidden>Pause</button><button data-cancel hidden>Cancel</button></div>'+
      '<label class="staff-audio"><input type="checkbox"> Read instructions aloud</label><div data-ports hidden><p>Connect the missing station below.</p></div>';
    this.get=s=>this.card.querySelector(s);
    for(const id of ['A','B','C']){
      const button=document.createElement('button');button.dataset.station=id;button.textContent='Connect '+id;
      button.onclick=()=>document.getElementById(id).click();this.get('[data-ports]').append(button);
    }
    this.get('[data-main]').onclick=()=>this.action();
    this.get('[data-pause]').onclick=()=>{this.run.interrupt('Paused. Resume when you are ready to repeat this step.');this.render()};
    this.get('[data-cancel]').onclick=()=>{this.run=null;this.message='Calibration canceled. Previous settings are active.';this.silence();this.render()};
    if(!window.speechSynthesis)this.get('.staff-audio').hidden=true;
    this.refreshKey();this.render();
  }
  refreshKey(){
    const c=this.context(),key='roomscope.staff.v1:'+JSON.stringify([c.key,c.turn]);
    if(this.key===key)return;
    this.key=key;this.profile=null;this.message='';
    if(this.run){this.run=null;this.message='Room settings changed. Start again for this layout.'}
    try{const p=JSON.parse(localStorage.getItem(key));if(p?.version===1&&p.key===key&&typeof p.modelKey==='string'&&Array.isArray(p.examples))this.profile=p}catch{}
  }
  modelKey(){this.refreshKey();return this.profile?.modelKey}
  agrees(result){
    if(!this.profile||!result)return false;
    if(this.hashSource!==result){this.hash=StaffCalibration.fingerprint(result.model);this.hashSource=result}
    return this.profile.fingerprint===this.hash&&this.profile.modelKey===result.layout;
  }
  adjust(result,rows,p){
    return this.agrees(result)&&this.profile.examples.length?StaffCalibration.adapt(p,rows,this.profile.examples):p;
  }
  reason(c){
    if(c.demo)return 'Exit the simulated walk to use live readings.';
    if(c.stations.some(st=>!st.port||c.now-st.t>1200))return 'Waiting for fresh readings from all three stations.';
    if(!c.stations[2].sensorFrame?.vitals?.online||c.stations[2].sensorFrame?.vitals?.mode!==2)return 'The bedside station must be online in sleep mode.';
    if(c.stations.some((s,i)=>i<2&&!Array.isArray(s.sensorFrame?.radar)))return 'Waiting for both room radars.';
    if(!Array.isArray(c.stations[0].sensorFrame?.thermal?.qC))return 'Waiting for the thermal sensor.';
    if(c.paused)return 'Wait for the visitor pause to clear, then retry this step with one staff member.';
    return '';
  }
  async action(){
    if(this.loading)return;
    if(this.run){this.run.retry(performance.now());this.lastCue=null;this.render();return}
    const c=this.context();const reason=this.reason(c);
    if(reason){this.message=reason;this.render();return}
    const draft=this.care.draftPlan();
    if(RoomPlan.error(draft)||RoomPlan.key(draft)!==RoomPlan.key(c.plan)){
      this.message='Save the room layout first.';this.render();return;
    }
    if(!RoomCoverage.room(c.plan,globalThis.roomPilot?.settings.radarCap).rangeFits){
      this.message='A room corner is beyond the configured radar range. Ask the installer to review coverage before calibration.';this.render();return;
    }
    this.loading=true;
    try{
      const lab=c.lab;
      // A measured dimensions edit changes the layout key. Reuse the last installed reference for this guide.
      let result=lab.result;
      if(!result?.model&&this.referenceKey&&lab.db)result=await lab.read('models','get',this.referenceKey);
      if(!result?.model)throw Error('The reference activity model is missing. Ask the installer to restore the saved room profile.');
      const otherLayout=result.layout!==c.lab.profile;
      const referenceTrials=otherLayout ? (await lab.read('trials','getAll')).filter(t=>t.layout===result.layout&&t.split!=='prospective') : null;
      this.originalBackground=otherLayout ? RoomOccupancy.fit(referenceTrials).background : c.background;
      this.base=result;
      this.referenceKey=result.layout;
      this.run=new StaffCalibration.Run(performance.now());this.message='';this.lastCue=null;
    }catch(e){this.message=e.message}finally{this.loading=false;this.render()}
  }
  tick(){
    this.refreshKey();const c=this.context(),lab=c.lab;
    if(lab.result?.model&&lab.result.layout===lab.layout){
      this.referenceKey=lab.result.layout;
      try{if(this.storedRef!==this.referenceKey){localStorage.setItem('roomscope.staff.reference',this.referenceKey);this.storedRef=this.referenceKey}}catch{}
    }else if(!this.referenceKey){try{this.referenceKey=localStorage.getItem('roomscope.staff.reference')}catch{}}
    if(this.run){
      if(this.care.page!=='setup'||document.hidden||(this.lastTick!=null&&c.now-this.lastTick>2500)){
        if(this.run.phase!=='retry')this.run.interrupt('Guide paused. Return here and resume this step.');
      }else{
        const row=lab.buffer.at(-1),sample=lab.quality&&row&&c.now-lab.lastGood<750?{row,t:lab.lastGood}:null;
        this.run.update(c.now,sample,this.reason(c));
      }
      if(this.run.phase==='complete')this.finish(c);
    }
    this.lastTick=c.now;
    if(this.care.page==='setup')this.render();
  }
  finish(c){
    try{
      if(c.lab.result?.model&&c.lab.result!==this.base&&StaffCalibration.fingerprint(c.lab.result.model)!==StaffCalibration.fingerprint(this.base.model))throw Error('The reference model changed. Run the guide again.');
      const clips=this.run.clips;
      const result=StaffCalibration.validate(clips.slice(0,5),clips.slice(5),c.lab.engine,this.base.model,
        this.agrees(this.base)?this.profile:null,this.originalBackground);

      if(!result.usable){
        const names=['empty room','walking','standing','sitting','lying on the bed'],scores=result.useModel?result.after:result.before;
        const weakest=names.filter((_,i)=>scores[i]===Math.min(...scores)).join(' and ');
        throw Error('Room check needs another try. The least reliable step was '+weakest+'. Check the sensor view at that spot, then repeat. Previous settings are active.');
      }
      const profile={version:1,key:this.key,modelKey:this.base.layout,fingerprint:StaffCalibration.fingerprint(this.base.model),
        date:new Date().toISOString(),examples:result.examples,background:result.background,
        check:{before:result.before,after:result.useModel?result.after:result.before},
        summary:'Room check passed. '+
          (result.useModel?'Room-specific activity adjustment enabled. ':'Existing activity settings retained. ')+
          (result.useBackground?'Empty-room thermal reference verified.':'Previous thermal reference retained.')};
      localStorage.setItem(this.key,JSON.stringify(profile));this.profile=profile;this.message=profile.summary;
    }catch(e){this.message=e.message}
    this.run=null;this.silence();
  }
  silence(){if(this.speaking){window.speechSynthesis?.cancel();this.speaking=false}}
  say(text){if(!this.get('input').checked||!window.speechSynthesis)return;this.silence();this.speaking=true;window.speechSynthesis.speak(new SpeechSynthesisUtterance(text))}
  render(){
    const r=this.run,c=this.context(),running=!!r,progress=this.get('progress');
    const write=(sel,text)=>{const n=this.get(sel);if(n.textContent!==text)n.textContent=text};
    this.care.ui.form.inert=running;
    progress.hidden=!running;this.get('[data-cancel]').hidden=!running;
    this.get('[data-pause]').hidden=!running||r.phase==='retry';
    this.get('[data-main]').hidden=running&&r.phase!=='retry';
    for(const b of this.card.querySelectorAll('[data-station]')){const st=c.stations.find(s=>s.id===b.dataset.station);b.hidden=!!st?.port&&c.now-st.t<=1200}
    this.get('[data-ports]').hidden=!c.stations.some(s=>!s.port||c.now-s.t>1200);
    if(!running){
      write('[data-title]',this.profile?'Room calibration saved':'Teach RoomScope this room');
      write('[data-hint]','One staff member and an empty room are needed. Follow the prompts for walking, standing, sitting in the chair and lying on the bed. Keep the screen in sight from the doorway or enable spoken instructions. Each activity is checked a second time.');
      write('[data-step]','');write('[data-clock]','');write('[data-main]',this.profile?'Run calibration again':'Start calibration');
      const status=this.message||this.profile?.summary||this.reason(c);
      write('[data-status]',status);return;
    }
    progress.value=r.step;const [title,hint]=StaffCalibration.prompts[StaffCalibration.order[r.step]];
    const stage=r.phase==='prepare'?'Get ready':r.phase==='retry'?'Step paused':'Recording';
    write('[data-step]',(r.step<5?'Learn this room':'Check the result')+' · Step '+(r.step+1)+' of 10');
    write('[data-title]',title);write('[data-hint]',hint);write('[data-main]','Retry this step');
    const seconds=r.phase==='prepare'?Math.max(0,Math.ceil((r.until-c.now)/1000)):Math.ceil((StaffCalibration.size-r.rows.length)/2);
    write('[data-clock]',r.phase==='retry'?'':seconds+' s');write('[data-status]',r.error||stage);
    const cue=r.step+':'+r.phase;if(cue!==this.lastCue){this.lastCue=cue;this.say(r.phase==='prepare'?title+'. '+hint+'. Recording starts in '+StaffCalibration.prep+' seconds.':r.error||'Recording now.')}
  }
}
