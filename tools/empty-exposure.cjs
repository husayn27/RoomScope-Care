// Count transitions into false activity per observed hour. Gaps reset the episode.
const fs=require('node:fs');
function count(clips,key){
  let episodes=0,ms=0,badMs=0;
  for(const clip of clips){
    if(clip.label!==0)throw Error('Only confirmed empty recordings are eligible');
    let prev=null,prevT=null;
    for(const r of clip.rows){
      const label=r[key];
      if(typeof label!=='string'){prev=prevT=null;continue}
      const active=/walk|stand|sit|lying|on floor|reach|jump|fall|moving/i.test(label);
      const dt=prevT===null?0:r.t-prevT;
      if(dt>0&&dt<=900){ms+=dt;if(prev)badMs+=dt}else prev=null;
      if(active&&!prev)episodes++;
      prev=active;prevT=r.t;
    }
  }
  return {episodes,observedSeconds:ms/1000,falseActivitySeconds:badMs/1000,episodesPerHour:ms?episodes*3600000/ms:null};
}
if(require.main===module){
  const clips=process.argv.slice(2).map(p=>JSON.parse(fs.readFileSync(p)));
  console.log({before:count(clips,'beforeActivity'),after:count(clips,'afterActivity')});
}
module.exports=count;
