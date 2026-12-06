function installationCoverage(form,draftPlan){
  const panel=document.createElement('details');
  panel.className='c-card c-setup';
  panel.innerHTML='<summary>Check installation coverage</summary><p>Preview the floor plan above before saving. The map assumes both radars and the thermal sensor face straight into the room, level and unobstructed.</p>'+
    '<canvas width="400" height="230" aria-label="Estimated radar and thermal coverage"></canvas><p data-summary role="status"></p>'+
    '<p>Dark green: both radars and thermal. Light green: both radars. Gray: outside dual radar coverage.</p>'+
    '<label>Measured C-to-chest distance at the bed or chair (m) <input data-chest type="number" min="0.01" step="any"></label> <small data-vital></small>';
  form.after(panel);
  const canvas=panel.querySelector('canvas'),summary=panel.querySelector('[data-summary]');
  function paint(){
    if(!panel.open)return;
    const plan=draftPlan(),ctx=canvas.getContext('2d'),issue=RoomPlan.error(plan);
    ctx.clearRect(0,0,canvas.width,canvas.height);
    if(issue){summary.textContent=issue;return}
    const m=RoomCoverage.room(plan,globalThis.roomPilot?.settings.radarCap);
    const scale=Math.min(400/plan.width,230/plan.depth),w=scale*plan.width,h=scale*plan.depth;
    m.cells.forEach((v,i)=>{
      ctx.fillStyle=['#dce1de','#9cccb7','#21685a'][v];
      ctx.fillRect((400-w)/2+(m.n-1-i%m.n)*w/m.n,(230-h)/2+Math.floor(i/m.n)*h/m.n,w/m.n+.2,h/m.n+.2);
    });
    ctx.font='bold 13px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
    for(const id of ['A','B','C']){
      const [x,y]=RoomPlan.point(plan,id),px=(400-w)/2+(plan.width-x)*scale,py=(230-h)/2+y*scale;
      const cx=Math.max(10,Math.min(390,px)),cy=Math.max(10,Math.min(220,py));
      ctx.fillStyle='#142e29';ctx.fillRect(cx-8,cy-8,16,16);ctx.fillStyle='white';ctx.fillText(id,cx,cy);
    }
    summary.textContent=(m.rangeFits?'All corners within nominal range.':'Whole-room dual range is impossible with these mounts.')+
      ' Farthest corner from A / B: '+m.farthest.map(v=>v.toFixed(2)+' m').join(' / ')+
      '. Estimated dual radar footprint '+Math.round(100*m.dual)+'%; with thermal '+Math.round(100*m.joint)+'%.';
  }
  panel.ontoggle=paint;form.addEventListener('input',paint);panel.addEventListener('room-coverage-change',paint);
  const input=panel.querySelector('[data-chest]');
  input.oninput=()=>{panel.querySelector('[data-vital]').textContent=RoomCoverage.vitalRange(input.valueAsNumber)};
}
