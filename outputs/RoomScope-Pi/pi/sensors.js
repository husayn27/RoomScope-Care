// Shared by the USB and Raspberry Pi dashboards. Input values are quarter degrees Celsius.
const thermalPalette = [[21,29,55],[61,52,111],[147,63,107],[227,107,73],[255,184,103],[255,238,174]];

function thermalRegions(excess, threshold) {
  const seen = new Set(), groups = [];
  for (let i=0; i<64; i++) {
    if (seen.has(i) || excess[i]<threshold[i]) continue;
    const cells=[], stack=[i];
    seen.add(i);
    while (stack.length) {
      const k=stack.pop();
      cells.push(k);
      for (const n of [k-8,k+8,k%8?k-1:-1,k%8<7?k+1:-1]) {
        if (n<0 || n>=64 || seen.has(n) || excess[n]<threshold[n]) continue;
        seen.add(n);
        stack.push(n);
      }
    }
    if (cells.length>=2) groups.push(cells);
  }
  return groups;
}

// Interpolate temperatures at the native cell centers before applying the palette.
function thermalSample(grid,x,y) {
  x=Math.max(0,Math.min(7,x)); y=Math.max(0,Math.min(7,y));
  const left=Math.floor(x), top=Math.floor(y), right=Math.min(7,left+1), bottom=Math.min(7,top+1);
  const u=x-left, v=y-top;
  const a=grid[top*8+left]*(1-u)+grid[top*8+right]*u;
  const b=grid[bottom*8+left]*(1-u)+grid[bottom*8+right]*u;
  return a*(1-v)+b*v;
}

class RoomSensors extends HTMLElement {
  connectedCallback() {
    if (this.ui) return;
    this.innerHTML=`<style>
    room-sensors{display:block;min-width:0}
    room-sensors .heat-head,room-sensors .heat-tools,room-sensors .heat-key{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
    room-sensors .heat-head small{font:12px ui-monospace,monospace;color:#abccca}
    room-sensors .heat-modes{display:flex;flex-wrap:wrap;gap:4px;margin:12px 0}
    room-sensors button{font-size:13px;padding:7px 9px}
    room-sensors button[aria-pressed=true]{background:#aedfcf;color:#12251f;border-color:#aedfcf}
    room-sensors .heat-image{width:100%;max-width:340px;margin:auto;aspect-ratio:1;display:block;background:#14252e;border:1px solid #384950;border-radius:7px;cursor:crosshair}
    room-sensors .heat-image:focus-visible{outline:2px solid #aeefda}
    room-sensors .heat-key{font:12px ui-monospace,monospace;margin:8px 0;color:#cfdbdc}
    room-sensors .scale{flex:1;min-width:35px;height:6px;border-radius:3px;background:linear-gradient(90deg,#151d37,#3d346f,#933f6b,#e36b49,#ffb867,#ffeeae)}
    room-sensors .heat-readout{font-variant-numeric:tabular-nums;min-height:1.3em}
    room-sensors .heat-tools{justify-content:flex-start;margin:8px 0}
    room-sensors small[data-k=ref],room-sensors small[data-k=health]{display:block;line-height:1.45}
    room-sensors [data-k=vital]{border-top:1px solid #35454c;margin-top:18px;padding-top:14px}
    </style><section class="panel"><div class="heat-head"><h2>Thermal view</h2><small data-k="stream">Offline</small></div>
    <div class="heat-modes" role="group" aria-label="Thermal display mode">
    <button type="button" data-k="surface">Surface</button><button type="button" data-k="change" disabled>Heat change</button>
    <button type="button" data-k="native" aria-pressed="false">8×8 grid</button></div>
    <canvas class="heat-image" width="256" height="256" tabindex="0" aria-label="Thermal image. Tap a cell or use arrow keys to inspect its measured temperature."></canvas>
    <div class="heat-key"><span data-k="low">—</span><div class="scale"></div><span data-k="high">—</span></div>
    <div class="heat-readout" data-k="readout"></div><p data-k="region"></p><small data-k="health"></small>
    <div class="heat-tools"><button type="button" data-k="learn" disabled>Capture empty view</button><button type="button" data-k="turn">Rotate 90°</button></div>
    <small data-k="ref"></small>
    <div data-k="vital"><h2>Bedside estimates</h2><p>Heart <strong data-k="hr">—</strong> bpm <small data-k="heartAge"></small> · Breathing <strong data-k="br">—</strong> /min <small data-k="breathAge"></small></p><small data-k="vs"></small></div></section>`;
    this.ui=Object.fromEntries([...this.querySelectorAll('[data-k]')].map(e=>[e.dataset.k,e]));
    this.canvas=this.querySelector('canvas');
    this.ctx=this.canvas.getContext('2d');
    this.raster=document.createElement('canvas');
    this.raster.width=this.raster.height=64;
    this.rasterCtx=this.raster.getContext('2d');
    this.image=this.rasterCtx.createImageData(64,64);
    // Camera at station A is mounted 90° clockwise. Three clockwise turns undo that roll.
    this.turn=3;
    this.defaultMirror=this.hasAttribute('mirror-view');
    this.mirrorView=this.defaultMirror;
    this.mode='surface';
    this.native=false;
    this.pick=null;
    for(const mode of ['surface','change']) this.ui[mode].onclick=()=>{this.mode=mode;this.draw()};
    this.ui.native.onclick=()=>{this.native=!this.native;this.draw()};
    this.ui.turn.onclick=()=>this.rotate(1);
    this.ui.learn.onclick=()=>{this.capture=[];this.mode='surface';this.draw()};
    this.canvas.onpointerdown=e=>{
      const r=this.canvas.getBoundingClientRect();
      const cell=(pos,size)=>Math.min(7,Math.max(0,Math.floor(8*pos/size)));
      this.pick=[cell(e.clientX-r.left,r.width),cell(e.clientY-r.top,r.height)];
      this.draw();
    };
    this.canvas.onkeydown=e=>{
      const step={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(e.key==='Escape') this.pick=null;
      else if(step) this.pick=(this.pick||[3,3]).map((x,i)=>Math.min(7,Math.max(0,x+step[i])));
      else return;
      e.preventDefault();this.draw();
    };
    this.show({});
  }
  useRoomOrientation(key){
    const setting='roomscope.thermal.turn.v1:'+key;
    if(setting===this.orientationKey)return;
    this.orientationKey=setting;this.orientationWarning='';
    this.mirrorKey='roomscope.thermal.mirror.v1:'+key;
    let value=null, mirror=null;
    try{value=localStorage.getItem(setting);mirror=localStorage.getItem(this.mirrorKey)}catch{}
    this.mirrorView=mirror==='1'||(mirror!=='0'&&this.defaultMirror===true);
    this.turn=['0','1','2','3'].includes(value)?Number(value):3;
    this.pick=null;this.draw();
  }
  rotate(steps){
    this.turn=(this.turn+steps)%4;this.pick=null;this.orientationWarning='';
    if(this.orientationKey){
      try{localStorage.setItem(this.orientationKey,String(this.turn))}
      catch{this.orientationWarning=' · Applies only to this tab'}
    }
    this.draw();
  }
  toggleMirror(){
    this.mirrorView=!this.mirrorView;
    this.pick=null;this.orientationWarning='';
    if(this.mirrorKey){
      try{localStorage.setItem(this.mirrorKey,this.mirrorView?'1':'0')}
      catch{this.orientationWarning=' · Applies only to this tab'}
    }
    this.draw();
  }
  at(i){
    let x=i%8,y=Math.floor(i/8);
    for(let k=0;k<this.turn;k++) [x,y]=[7-y,x];
    return [this.mirrorView?7-x:x,y];
  }
  show(s){
    const ui=this.ui,v=s.vitals;
    const stable=v?.online && v.mode===2 && v.presence===1 && v.motion===1;
    const value=(n,lo,hi)=>stable && Number.isInteger(n) && n>=lo && n<=hi?n:'—';
    const now=performance.now();
    const currentHeart=value(v?.heart,60,100);
    const station=s.heartSource, boot=s.heartBoot;
    const changed=(station!=null && this.heartSource!=null && station!==this.heartSource) ||
      (boot!=null && this.heartBoot!=null && boot!==this.heartBoot);
    const present=v?.online && v.mode===2 && v.presence===1;
    if(changed || !present){
      this.rateWindows={heart:[],breath:[]};this.lastRates={};this.rateReport=null;
    }else if(!stable)this.rateWindows={heart:[],breath:[]};
    this.rateWindows??={heart:[],breath:[]};this.lastRates??={};
    if(station!=null)this.heartSource=station;
    if(boot!=null)this.heartBoot=boot;
    const report=v?.sample??s.heartReport??v;
    const at=s.heartReceivedAt??now;
    const reason=!v?'Waiting for station C':!v.online?(v.stage||'Sensor offline'):v.mode===1?'Bedside mode inactive':
      v.mode!==2?'Waiting for sleep mode':v.presence===0?'No bedside presence':v.motion===2?'Movement detected':
      !stable?'Acquiring a still target':'Waiting for sensor estimate';
    this.bedsideStable=Boolean(stable);
    this.bedsideReason=reason;
    const freshRates={};
    for(const [key,current,out,ageOut,unit] of [
      ['heart',currentHeart,ui.hr,ui.heartAge,'bpm'],['breath',value(v?.breath,10,25),ui.br,ui.breathAge,'/min']
    ]){
      const window=this.rateWindows[key];
      const ageField=v?.[key+'AgeMs'];
      const timed=Number.isInteger(ageField);
      const reliableAge=!timed || ageField>=0&&ageField<=2000;
      if(stable && current!=='—' && reliableAge && report!==this.rateReport){
        const time=at-(timed?ageField:0);
        window.push({t:time,value:current});
        while(window.length && time-window[0].t>2000)window.shift();
        const values=window.map(r=>r.value).sort((a,b)=>a-b);
        this.lastRates[key]={value:values[Math.floor(values.length/2)],t:time};
      }
      const last=this.lastRates[key],age=last?Math.max(0,now-last.t):Infinity;
      const fresh=stable && current!=='—' && reliableAge && age<=2000;
      freshRates[key]=fresh;
      out.textContent=fresh?last.value:'—';
      if(fresh)ageOut.textContent='Station estimate';
      else if(present && age<=30000){
        ageOut.textContent=reason+' · last '+last.value+' '+unit+' ('+Math.floor(age/1000)+' s ago)';
      }else ageOut.textContent=reason;
    }
    this.rateReport=report;
    // Count once per observed second. Repaints and repeated USB packets do not
    // create extra seconds. Browser suspension leaves a gap in coverage.
    if(changed)this.coverage=[];
    this.coverage??=[];
    const sec=Math.floor(now/1000),lastSlot=this.coverage.at(-1);
    const flags={heart:freshRates.heart,breath:freshRates.breath,online:!!v?.online,still:stable===true};
    if(lastSlot?.sec===sec){for(const k in flags)lastSlot[k]||=flags[k]}
    else this.coverage.push({sec,...flags});
    while(this.coverage.length && this.coverage[0].sec<=sec-60)this.coverage.shift();
    const count=k=>this.coverage.filter(r=>r[k]).length;
    this.coverageSummary='Last '+this.coverage.length+' observed seconds · station online '+count('online')+' · still target '+count('still')+' · heart '+count('heart')+' · breathing '+count('breath');
    let status='Waiting for bedside data';
    if(!v && s.bedside) status='Bedside ESP32 connected · firmware has no C1001 data. Check the dedicated bedside station C.';
    if(v){
      if(!v.online){
        if(!Number.isInteger(v.requests)) status='C1001 has sent no recent valid packets';
        else if(!v.requests) status='C1001 starting · waiting for sensor startup';
        else if(!v.rxBytes) status='Waiting for first byte from C1001';
        else status='Waiting for a valid C1001 frame';
      }
      else if(v.mode===1) status='Bedside mode inactive · vitals paused';
      else if(v.mode!==2) status='Waiting for C1001 sleep mode';
      else if(v.presence===0) status='C1001 sees no person · aim it at the chest';
      else if(v.motion===2) status='C1001 detects movement · hold still';
      else if(!stable) status='Waiting for a still person';
      else status=currentHeart==='—'?'Person still · waiting for a heart-rate estimate':'Stationary person · sensor estimates';
      if(Number.isInteger(v.requests)) status+=' · '+v.requests+' requests · '+v.rxBytes+' bytes received · '+v.rejected+' rejected frames';
      if(Number.isInteger(v.frames)) status+=' · '+v.frames+' valid C1001 packets';
      if(!v.online && typeof v.stage==='string') status=v.stage;
    }
    ui.vs.textContent=status;
    const t=s.thermal, raw=t?.qC;
    const valid=Array.isArray(raw)&&raw.length===64&&raw.every(x=>Number.isInteger(x)&&x>=-2048&&x<=2047);
    if(!valid){
      this.frame=null;this.capture=null;this.prevSeq=null;this.smoothed=null;this.range=null;
      this.offline=!s.corner?'Waiting for corner station':!t?'Corner firmware has no thermal frames':t.address?'Camera starting · waiting for pixels':'Camera offline · check 3V3, GND, SDA 21 and SCL 22';
      this.draw();return;
    }
    if(this.boot!==s.boot || this.address!==t.address){
      this.baseline=null;this.capture=null;this.prevSeq=null;this.smoothed=null;
      this.range=null;this.mode='surface';this.pick=null;
    }
    this.boot=s.boot;this.address=t.address;
    if(this.frame && (s.seq!=null ? this.prevSeq===s.seq : this.prevRaw===raw)) return;
    this.prevSeq=s.seq;this.prevRaw=raw;
    this.frame=raw.map(n=>n/4);
    const dt=this.smoothed?Math.min(2,Math.max(0,(now-this.frameTime)/1000)):2;
    this.frameTime=now;
    const alpha=1-Math.exp(-dt/0.22);
    this.smoothed=this.frame.map((v,i)=>this.smoothed?this.smoothed[i]+alpha*(v-this.smoothed[i]):v);
    const min=Math.min(...this.frame), max=Math.max(...this.frame);
    const low=Math.floor(Math.min(min,(min+max)/2-4)),high=Math.ceil(Math.max(max,(min+max)/2+4));
    this.range=this.range?[Math.min(low,this.range[0]+0.12*dt),Math.max(high,this.range[1]-0.12*dt)]:[low,high];
    if(this.capture){
      this.capture.push(this.frame);
      if(this.capture.length===15){
        this.baseline=[];this.threshold=[];
        for(let i=0;i<64;i++){
          const samples=this.capture.map(f=>f[i]).sort((a,b)=>a-b), median=samples[7];
          const deviations=samples.map(v=>Math.abs(v-median)).sort((a,b)=>a-b);
          this.baseline.push(median);
          this.threshold.push(Math.max(1.5,3*1.4826*deviations[7]));
        }
        this.capture=null;this.mode='change';
      }
    }
    this.draw();
  }
  draw(){
    const ui=this.ui, frame=this.frame, change=this.mode==='change' && !!this.baseline;
    ui.surface.setAttribute('aria-pressed',String(!change));ui.change.setAttribute('aria-pressed',String(change));
    ui.native.setAttribute('aria-pressed',String(this.native));
    ui.change.disabled=!frame||!this.baseline||!!this.capture;
    ui.learn.disabled=!frame||!!this.capture;
    this.ctx.clearRect(0,0,256,256);
    if(!frame){
      ui.stream.textContent='Offline';ui.low.textContent=ui.high.textContent='—';
      ui.region.textContent=ui.readout.textContent=ui.ref.textContent='';
      ui.health.textContent=this.offline;return;
    }
    ui.stream.textContent='AMG8833 · Live';
    const delta=this.baseline?this.smoothed.map((v,i)=>v-this.baseline[i]):null;
    const grid=[],idx=[];
    for(let i=0;i<64;i++){
      const [x,y]=this.at(i),k=8*y+x;
      const surface=this.native?frame[i]:this.smoothed[i];
      grid[k]=change?surface-this.baseline[i]:surface;idx[k]=i;
    }
    const [lo,hi]=change?[0,8]:this.range;
    const rgba=this.image.data;
    for(let y=0;y<64;y++) for(let x=0;x<64;x++){
      const val=this.native?grid[(y>>3)*8+(x>>3)]:thermalSample(grid,(x+.5)/8-.5,(y+.5)/8-.5);
      const level=Math.max(0,Math.min(5,(val-lo)*5/(hi-lo))), j=Math.min(4,Math.floor(level)), u=level-j, k=4*(y*64+x);
      for(let c=0;c<3;c++) rgba[k+c]=thermalPalette[j][c]*(1-u)+thermalPalette[j+1][c]*u;
      rgba[k+3]=255;
    }
    this.rasterCtx.putImageData(this.image,0,0);
    const ctx=this.ctx;
    ctx.imageSmoothingEnabled=!this.native;ctx.drawImage(this.raster,0,0,256,256);
    if(this.native){
      ctx.strokeStyle='rgba(0,0,0,.35)';ctx.lineWidth=1;ctx.beginPath();
      for(let i=1;i<8;i++){ctx.moveTo(32*i,0);ctx.lineTo(32*i,256);ctx.moveTo(0,32*i);ctx.lineTo(256,32*i)}
      ctx.stroke();
    }
    ui.low.textContent=change?'0 °C':lo.toFixed(1)+' °C';ui.high.textContent=change?'+8 °C or more':hi.toFixed(1)+' °C';
    ui.region.textContent='';
    if(delta && !this.capture){
      const groups=thermalRegions(delta,this.threshold);
      const positions=[];
      for(const group of groups){
        let x=0,y=0,sum=0;
        for(const i of group){
          const [col,row]=this.at(i);
          x+=(col+.5)*delta[i];y+=(row+.5)*delta[i];sum+=delta[i];
        }
        x/=sum;y/=sum;
        positions.push(x<3?'left':x>5?'right':'center');
        ctx.beginPath();ctx.arc(32*x,32*y,6,0,2*Math.PI);
        ctx.strokeStyle='#18232b';ctx.lineWidth=4;ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
      }
      ui.region.textContent=groups.length===1?'Warm region · '+positions[0]+' of view':groups.length?groups.length+' separate warm regions':'No distinct warm region';
    }
    const peak=Math.max(...frame);
    ui.readout.textContent='Peak '+peak.toFixed(2)+' °C';
    if(this.pick){
      const [x,y]=this.pick,i=idx[y*8+x],d=this.baseline?frame[i]-this.baseline[i]:null;
      ctx.strokeStyle='white';ctx.lineWidth=2;ctx.strokeRect(32*x+2,32*y+2,28,28);
      ui.readout.textContent='Row '+(y+1)+' · Col '+(x+1)+' · '+frame[i].toFixed(2)+' °C'+(d===null?'':' ('+(d>=0?'+':'')+d.toFixed(2)+' °C from empty)');
    }
    ui.health.textContent='I²C 0x'+this.address.toString(16)+' · '+(change?'Warming above empty view':this.native?'Measured surface temperatures':'Smoothed surface temperatures')+' · Tap a cell to inspect';
    ui.ref.textContent=this.capture?'Keep the view empty · '+this.capture.length+'/15 frames':this.baseline?'Empty reference ready · Recapture after moving the camera.':'Capture an empty view to locate newly warm regions.';
  }
}
customElements.define('room-sensors',RoomSensors);
