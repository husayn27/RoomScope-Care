// Range pairs are metres in station A/B order. Times are receiver monotonic milliseconds.
const ThermalLoss=(()=>{
  const validPair=p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&v>0);
  const distance=(a,b)=>Math.max(...a.map((r,i)=>Math.abs(r-b[i])));
  function doorway(samples){
    if(samples.length<8||samples.at(-1).t-samples[0].t<2000||samples.some((s,i)=>!validPair(s.r)||(i&&(s.t<=samples[i-1].t||s.t-samples[i-1].t>700))))return null;
    const center=[0,1].map(i=>samples.map(s=>s.r[i]).sort((a,b)=>a-b)[Math.floor(samples.length/2)]);
    return samples.every(s=>distance(s.r,center)<=.35)?center:null;
  }
  class Watch{
    constructor(){this.reset()}
    reset(){this.history=[];this.pending=null;this.last=null}
    update(t,o,door){
      if(this.last!=null&&t<=this.last)return null;
      if(!o||this.last==null||t-this.last>700)this.reset();
      if(!o)return null;
      this.last=t;
      if(o.heat===null||o.shapes.length>1||o.visitor){this.reset();return null}
      this.history=this.history.filter(s=>t-s.t<=2600);
      const shape=o.shapes[0];
      if(shape){if(this.pending||this.history.at(-1)?.shape===undefined)this.history=[];this.pending=null}
      else if(!this.pending){
        const last=this.history.at(-1);
        const visible=this.history.filter(s=>s.shape&&validPair(s.r));
        if(last?.shape&&validPair(last.r)&&visible.length>=3&&last.t-visible[0].t>=450){
          const drop=visible.some(s=>last.t-s.t<=1200&&last.shape.y-s.shape.y>=1.4&&
            last.shape.y>=4.5&&Math.abs(last.shape.x-s.shape.x)<=1.5);
          this.pending={t,drop,anchor:last.r,bed:last.zone==='bed',moving:visible.some(s=>s.moving),
            origin:visible.map(s=>s.r),toward:false,clear:null,still:null,done:null};
        }
      }
      this.history.push({t,shape,r:o.ranges,moving:o.moving,zone:o.zone});
      const p=this.pending;
      if(!p)return null;
      if(p.done&&p.done.kind!=='unknown')return p.done;
      if(validPair(door)){
        const path=p.origin.concat([o.ranges]);
        p.toward ||= path.some((r,i)=>validPair(r)&&distance(r,door)<=.45&&
          path.slice(0,i).some(q=>distance(q,door)-distance(r,door)>=.35));
      }
      p.clear=o.clear?(p.clear??t):null;
      const held=validPair(o.ranges)&&distance(o.ranges,p.anchor)<=.55&&!o.moving;
      p.still=held?(p.still??t):null;
      if(p.drop&&!p.bed&&p.moving&&p.still!=null&&t-p.still>=1600){
        p.done={kind:'fall',note:'Warm shape moved down and vanished. Both radars still detect a stationary return near its last position.'};
      }else if(p.toward&&!p.drop&&p.clear!=null&&t-p.clear>=1800&&!o.bedside){
        p.done={kind:'exit',note:'Ranges approached the calibrated doorway, the thermal view cleared and both radars cleared.'};
      }else if(t-p.t>=5500){
        p.done={kind:'unknown',note:'The thermal target disappeared. The sensors could not distinguish a fall, an obstruction or an exit.'};
      }
      // Only an independently resolved exit can be shown as such. Let the occupancy engine decide room count.
      return p.done||{kind:'pending',note:'Checking for continued radar presence or movement through the doorway.'};
    }
  }
  return {Watch,doorway,validPair};
})();
if(typeof module!=='undefined')module.exports=ThermalLoss;

class ThermalLossPanel{
  constructor(care){
    this.watch=new ThermalLoss.Watch();
    this.box=document.createElement('details');this.box.className='c-card c-setup';
    this.box.innerHTML='<summary>Fall checks when the floor is out of view</summary><p>With one person in the room, teach the two radars where the doorway is. Keep the thermal camera in its installed orientation.</p><button data-learn>Mark doorway</button> <label><input type="checkbox" data-arm> Enable thermal-loss checks</label><p data-state role="status"></p><button data-test>Check an ordinary exit</button><p data-test-status role="status"></p><details><summary>Diagnose a missed detection</summary><label>Action to record <select data-action><option value="chair">Sit normally in a chair</option><option value="exit">Walk out normally</option></select></label><button data-record>Record 20-second sensor check</button> <button data-export hidden>Save sensor trace</button><p data-progress role="status"></p></details>';
    care.querySelector('[data-view=setup]').append(this.box);
    this.ui=k=>this.box.querySelector('[data-'+k+']');
    this.ui('learn').onclick=()=>{
      this.learning=performance.now();this.samples=[];this.testing=null;this.ui('test-status').textContent='';
      this.watch.reset();this.lastResult=null;
    };
    this.ui('arm').onchange=()=>{this.save({...this.config,on:this.ui('arm').checked});this.watch.reset();this.lastResult=null;this.testing=null;this.ui('test-status').textContent=''};
    this.ui('test').onclick=()=>{
      this.watch.reset();this.lastResult=null;this.testing=performance.now();this.testOutcome=null;
      this.ui('test-status').textContent='Stand in clear thermal view for 5 seconds, then walk out normally and stay outside for 10 seconds.';
    };
    this.ui('record').onclick=()=>{
      this.capture={schema:'roomscope-thermal-loss-check-1',action:this.ui('action').value,
        startedAt:new Date().toISOString(),layout:this.key,door:this.config?.door??null,
        enabled:!!this.config?.on,rows:[]};
      this.captureStart=performance.now();this.shadow=new ThermalLoss.Watch();this.exported=null;
      this.ui('export').hidden=true;this.ui('record').disabled=true;this.ui('action').disabled=true;
    };
    this.ui('export').onclick=()=>{
      if(this.exported)savePilotFile('RoomScope-sensor-check-'+this.exported.startedAt.replace(/:/g,'-')+'.json',this.exported);
    };
  }
  recordTick(ctx,frames,row,fresh,a,b,boots){
    const log=this.capture;
    if(!log)return;
    const elapsed=Math.round(ctx.now-this.captureStart);
    const sameLayout=log.layout===this.key;
    const usable=!!fresh&&!ctx.paused&&sameLayout;
    const ids=frames.slice(0,2).map((f,i)=>f?String(f.boot)+'/'+(f.seq??ctx.stations[i].t):null);
    const previous=log.rows.at(-1);
    if(!previous){log.background=ctx.background?.slice()??null;log.rotation=ctx.turn;log.bed=ctx.bed;log.plan=ctx.plan}
    if(!usable||previous&&boots!==previous.boots)this.shadow.reset();
    const sample={ms:elapsed,boots,ids,usable,paused:!!ctx.paused,sameLayout,
      ages:ctx.stations.slice(0,2).map(st=>Number.isFinite(st.t)?Math.round(ctx.now-st.t):null),
      syncMs:Number.isFinite(a-b)?Math.round(Math.abs(a-b)):null,
      q:row.q,a:row.a,b:row.b,bedsidePresence:frames[2]?.vitals?.online?frames[2].vitals.presence:null};
    if(usable&&(!this.captureIds||ids.every((id,i)=>id!==this.captureIds[i]))){
      this.captureIds=ids;
      const o=RoomSafety.observe(row,ctx.plan,ctx.bed,ctx.background,ctx.turn);
      const r=this.shadow.update(Math.max(a,b),{...o,clear:row.a[0]===0&&row.b[0]===0,bedside:sample.bedsidePresence===1},log.door);
      const pending=this.shadow.pending;
      sample.evidence={ranges:o.ranges,shapes:o.shapes,moving:o.moving,zone:o.zone,
        drop:pending?.drop??null,stationaryMs:pending?.still!=null?Math.round(Math.max(a,b)-pending.still):null,
        outcome:r?.kind??null};
    }
    log.rows.push(sample);
    const progress=this.ui('progress');
    progress.textContent=elapsed<5000?'Stay in view. Start in '+Math.ceil((5000-elapsed)/1000)+' s.':
      (log.action==='exit'?'Walk out normally and stay outside.':'Sit down normally and stay seated.')+' '+Math.max(0,Math.ceil((20000-elapsed)/1000))+' s left.';
    if(elapsed<20000)return;
    const observations=log.rows.flatMap(r=>r.evidence?[r.evidence]:[]);
    let note='No tracked disappearance in this clip.';
    if(!observations.length)note='No usable paired samples. Check both radars, thermal calibration and visitor status.';
    else if(observations.some(o=>o.outcome==='fall'))note='Possible fall rule fired on this control.';
    else if(observations.some(o=>o.outcome==='exit'))note='Doorway exit signature observed.';
    else if(observations.some(o=>o.drop===true))note='Downward loss observed. The full fall criteria were not met.';
    else if(observations.some(o=>o.drop===false))note='Thermal contact lost without a qualifying downward trace.';
    progress.textContent=note+' Select Save sensor trace.';
    this.exported=log;this.capture=null;this.captureIds=null;
    this.ui('export').hidden=false;this.ui('record').disabled=false;this.ui('action').disabled=false;
  }
  save(config){
    try{localStorage.setItem(this.key,JSON.stringify(config));this.config=config;this.note='';return true}
    catch{this.ui('arm').checked=!!this.config.on;this.note='Could not save the doorway settings on this device.';return false}
  }
  update(ctx,frames,row){
    const now=ctx.now,key='roomscope.door.v1:'+JSON.stringify([RoomPlan.key(ctx.plan),ctx.turn]);
    if(this.key!==key){
      this.key=key;this.config={};this.note='';this.learning=null;this.testing=null;this.lastResult=null;this.watch.reset();
      try{const c=JSON.parse(localStorage.getItem(key));if(ThermalLoss.validPair(c?.door))this.config=c}catch{}
      this.ui('arm').checked=!!this.config.on;this.ui('test-status').textContent='';
    }
    const fresh=frames[0]?.radar&&frames[1]?.radar&&Array.isArray(row.q)&&row.q.length===64&&
      Math.abs(ctx.stations[0].t-ctx.stations[1].t)<=500&&Array.isArray(ctx.background);
    const a=ctx.stations[0].t,b=ctx.stations[1].t;
    const token=(frame,t)=>Number.isInteger(frame?.seq)?String(frame.boot)+'/'+frame.seq:t;
    const idA=token(frames[0],a),idB=token(frames[1],b),unique=idA!==this.a&&idB!==this.b;
    const boots=JSON.stringify([frames[0]?.boot,frames[1]?.boot]);
    if(!fresh||this.boots!==boots||ctx.paused){this.watch.reset();this.lastResult=null;this.samples=[]}
    this.boots=boots;
    this.recordTick(ctx,frames,row,fresh,a,b,boots);
    this.ui('test').disabled=this.config.on||!fresh||ctx.paused||!this.config.door||this.learning!=null||this.testing!=null;
    this.ui('learn').disabled=this.config.on||!fresh||ctx.paused||this.learning!=null||this.testing!=null;
    this.ui('arm').disabled=!this.config.door||this.learning!=null||this.testing!=null;
    let message=this.note||(this.config.on?'Thermal-loss checks enabled. Switch them off before recalibrating or rehearsing.':this.config.door?'Doorway saved. You can test an exit or enable checks.':'Doorway has not been marked.');
    if(!fresh||ctx.paused)message=ctx.paused?'Individual thermal-loss checks paused during this visit.':'Waiting for both room radars, a calibrated thermal background and fresh thermal frames.';
    if(this.learning!=null){
      const elapsed=now-this.learning;
      message=elapsed<9000?'Stand in the doorway. Recording begins in '+Math.ceil((9000-elapsed)/1000)+' s.':'Stand still in the doorway while both radars measure.';
      if(elapsed>=9000&&fresh&&!ctx.paused&&unique){
        this.a=idA;this.b=idB;this.samples.push({r:[RoomSafety.range(row.a),RoomSafety.range(row.b)],t:b});
      }
      if(elapsed>=12500){
        const door=ThermalLoss.doorway(this.samples);
        this.learning=null;
        if(door&&this.save({door,on:!!this.config.on}))this.note='Doorway saved. Return into view to test an ordinary exit.';
        else if(!door)this.note='Doorway check incomplete. Both radars need a steady reading from the doorway. Retry with one person.';
        message=this.note;
      }
    }else if(fresh&&!ctx.paused&&unique&&(this.config.on||this.testing!=null)){
      this.a=idA;this.b=idB;
      const obs=RoomSafety.observe(row,ctx.plan,ctx.bed,ctx.background,ctx.turn),v=frames[2]?.vitals;
      this.lastResult=this.watch.update(Math.max(a,b),{...obs,clear:row.a[0]===0&&row.b[0]===0,
        bedside:!!v?.online&&v.presence===1},this.config.door);
      if(this.testing!=null&&this.lastResult&&this.lastResult.kind!=='pending'){
        if(!this.testOutcome||this.lastResult.kind==='fall'||this.testOutcome.kind==='unknown')this.testOutcome=this.lastResult;
      }
    }
    if(this.testing!=null){
      const elapsed=now-this.testing;
      this.ui('test-status').textContent=elapsed<5000?'Stay in clear view. Walk out in '+Math.ceil((5000-elapsed)/1000)+' s.':'Walk out through the usual doorway and stay outside. '+Math.max(0,Math.ceil((30000-elapsed)/1000))+' s left.';
      if(elapsed>=30000){
        this.ui('test-status').textContent=this.testOutcome?.kind==='exit'?'Exit signature observed on this trial.':
          this.testOutcome?.kind==='fall'?'This walk triggered a possible fall. Check doorway calibration before enabling.':'Exit inconclusive. Check visibility near the walking path and the doorway range readings.';
        this.testing=null;this.watch.reset();this.lastResult=null;
      }
      this.ui('state').textContent=message;return null;
    }
    this.ui('state').textContent=message;
    return this.config.on&&this.learning==null?this.lastResult:null;
  }
}
