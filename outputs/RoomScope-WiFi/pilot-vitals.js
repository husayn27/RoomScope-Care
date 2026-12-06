const PilotVitals={
  assess(name,v,elapsed,confirmed,s){
    const missing=reason=>({state:'missing',reason});
    if(!v?.online)return missing('Sensor offline');
    if(v.mode!==2)return missing('Station outside bedside mode');
    if(v.motion!==1)return missing('Not still');
    if(v.presence!==1||!confirmed)return missing('Not corroborated');
    const value=v[name+'Raw']??v[name],age=v[name+'RawAge']??v[name+'AgeMs'];
    if(value==null||value===-1||value===255||value===0)return missing('No sensor estimate');
    if(!Number.isFinite(age)||age<0||age+elapsed>2000)return missing('Stale');
    const heart=name==='heart',min=heart?30:4,max=heart?200:60;
    if(!Number.isInteger(value)||value<min||value>max)return {state:'implausible',value,reason:'Outside plausibility limits'};
    if(s[name+'Min']>s[name+'Max'])return missing('Invalid resident range');
    const abnormal=value<s[name+'Min']||value>s[name+'Max'];
    return {state:abnormal?'abnormal':'normal',value,reason:abnormal?'Outside resident range':'Within resident range'};
  }
};
if(typeof module!=='undefined')module.exports=PilotVitals;
