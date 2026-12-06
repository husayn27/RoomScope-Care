const RoomAlerts=(()=>{
  class Engine{
    constructor(saved={}){
      this.events=saved.events||[];this.open=saved.open||{};this.handled=new Set(saved.handled||[]);
      this.timers={};this.bed=null;this.leftAt=null;
    }
    retireDashboardAlerts(t){
      let changed=false;
      for(const key of ['Possible fall','Possible person on floor','Thermal contact lost · check room']){
        if(this.open[key]){
          this.events.push({...this.open[key],type:'monitor-retired',at:t});
          delete this.open[key];changed=true;
        }
        if(this.handled.delete(key))changed=true;
      }
      return changed;
    }
    serialize(){return {events:this.events,open:this.open,handled:[...this.handled]}}
    forSeconds(key,test,t,seconds){
      if(!test){delete this.timers[key];return false}
      this.timers[key]??=t;return t-this.timers[key]>=seconds*1000;
    }
    update(t,f,s,onlyLoss=false){
      if(this.last!=null&&(t<=this.last||t-this.last>2000)){this.timers={};this.bed=null;this.leftAt=null}
      this.last=t;
      const flags={};const add=(key,on,severity,evidence)=>{if(on)flags[key]={severity,evidence}};
      add('Thermal contact lost · check room',f.lossUnknown,'urgent',f.detail);
      add('Possible fall',f.fall,'critical',f.detail);
      add('Possible person on floor',f.floor,'urgent',f.detail);
      for(const [id,on] of Object.entries(f.online))
        add(id+' offline',this.forSeconds('offline'+id,!on,t,s.offlineSeconds),'urgent',['Missing fresh sensor reports']);
      add('Prolonged uncertainty',f.prolonged&&!f.paused,'urgent',['Occupied or unresolved room with uncertain activity']);
      const individual=!f.paused&&!f.empty&&f.occupied;
      add('No movement',this.forSeconds('still',individual&&!f.moving,t,s.stillSeconds),'warning',['Occupied with no radar movement']);
      if(!individual){this.bed=null;this.leftAt=null}
      else if(f.zone==='bed'){this.bed=true;this.leftAt=null}
      else if(f.zone==='outside'&&this.bed){this.leftAt=t;this.bed=false}
      const hour=new Date(t).getHours(), night=s.nightStart>s.nightEnd?hour>=s.nightStart||hour<s.nightEnd:hour>=s.nightStart&&hour<s.nightEnd;
      add('Out of bed at night',individual&&night&&this.leftAt!=null,'warning',['Bed to outside-bed transition']);
      add('Has not returned to bed',individual&&f.zone==='outside'&&this.leftAt!=null&&t-this.leftAt>=s.returnSeconds*1000,'urgent',['Continued outside-bed evidence']);
      for(const [name,v] of Object.entries(f.vitals||{}))add(name+' outside resident range',
        this.forSeconds(name,individual&&v.state==='abnormal',t,s.abnormalSeconds),'urgent',[v.value,v.reason]);
      if(onlyLoss)for(const key of Object.keys(flags))if(key!=='Thermal contact lost · check room'&&!(key==='Possible fall'&&f.lossFall))delete flags[key];
      for(const key of this.handled)if(!flags[key])this.handled.delete(key);
      const changes=[];
      for(const [key,flag] of Object.entries(flags)){
        if(this.handled.has(key)||this.open[key])continue;
        this.open[key]={key,...flag,raised:t,last:t};
        changes.push({type:'raised',at:t,...this.open[key]});
      }
      for(const alert of Object.values(this.open)){
        if(t-alert.last<s.repeatSeconds*1000)continue;
        alert.last=t;alert.severity=alert.severity==='warning'?'urgent':'critical';
        changes.push({type:'repeat',at:t,...alert});
      }
      this.events.push(...changes);return changes;
    }
    respond(key,type,actor,t){
      if(!actor.trim()||!['acknowledged','dismissed'].includes(type)||!this.open[key])return false;
      this.events.push({...this.open[key],type,actor:actor.trim(),at:t});delete this.open[key];this.handled.add(key);return true;
    }
  }
  return {Engine};
})();
if(typeof module!=='undefined')module.exports=RoomAlerts;
