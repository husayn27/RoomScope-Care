// Replay a seated-baseline trial or the sensor companion exported beside a live clip.
const fs=require('node:fs');
const {assessTransfer}=require('../outputs/RoomScope-WiFi/tracking-check.js');
try {
  if(!process.argv[2])throw Error('Pass a RoomScope tracking JSON from a seated-baseline trial.');
  const trace=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
  if(trace.schema!=='roomscope-tracking-check-v1'||!Array.isArray(trace.rows)||
    !['transfer','unlabeled-video'].includes(trace.action))throw Error('Expected a seated transfer or an unlabeled video sensor trace.');
  console.log(JSON.stringify({protocol:'First five seconds seated, then standing and a descent',...assessTransfer(trace.rows)},null,2));
} catch(error){console.error(error.message);process.exitCode=1}
