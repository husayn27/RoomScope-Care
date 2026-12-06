// Usage: node work/replay-visits.cjs RoomScope-labeled-trials.json RoomScope-occupancy-*.json
const fs=require('node:fs');
const path=require('node:path');
const P=require('../outputs/RoomScope-WiFi/room-plan.js');
const occupancy=require('../outputs/RoomScope-WiFi/occupancy.js');
const [trainingFile,...files]=process.argv.slice(2);
if(!trainingFile || !files.length)throw Error('Supply a labeled room profile followed by one or more occupancy recordings.');
const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const trials=read(trainingFile).trials;
for(const file of files){
  const run=read(file),guard=new occupancy.Guard(run.pausedAtStart);
  // Match the dashboard calibration to this recording's layout.
  const p=run.room;
  const profile=occupancy.fit(p?trials.filter(t=>t.layout===P.key(p)):trials);
  const timedByCue=run.exitCueMs!=null;
  const marks=run.marks??(timedByCue?[{t:run.cueMs,count:2},{t:run.exitCueMs,count:1}]:[]);
  let expected=run.initialCount??(timedByCue?1:run.count), seated=false, last=0;
  const events=[...marks,...(run.chairMarks??[])].sort((a,b)=>a.t-b.t);
  const results=[{mode:'recorded'},{mode:'replay'}].map(item=>({...item,paused:!!run.pausedAtStart,transitions:[],soloPaused:0,solo:0,visitPaused:0,visit:0,seatedPaused:0,seated:0}));
  let i=0,maxGap=0;
  for(const row of run.rows){
    maxGap=Math.max(maxGap,row.t-last);last=row.t;
    while(i<events.length && events[i].t<=row.t){
      const event=events[i++];
      if(event.count!=null){expected=event.count;seated=false}
      else seated=event.seated;
    }
    const states=[row.paused,guard.observe(row.t,occupancy.evidence(row,profile,run.turn))];
    for(const [j,r] of results.entries()){
      const paused=states[j];
      if(paused!==r.paused)r.transitions.push([row.t,paused?'pause':'resume']);
      r.paused=paused;
      if(expected===1){r.solo++;if(paused)r.soloPaused++}
      if(expected===2){r.visit++;if(paused)r.visitPaused++}
      if(expected===2&&seated){r.seated++;if(paused)r.seatedPaused++}
    }
  }
  console.log(JSON.stringify({file:path.basename(file),timing:run.marks?'observer':timedByCue?'cue':'fixed count',marks,
    maxGapMs:Math.max(maxGap,(run.durationMs??last)-last),reports:run.rows.length,results}));
}
