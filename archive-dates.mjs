const archiveDateFormatter = new Intl.DateTimeFormat("en-US-u-ca-persian",{
  timeZone:"UTC",year:"numeric",month:"2-digit",day:"2-digit"
});

export function archiveFileDate(name) {
  const plain=name.replace(/[۰-۹٠-٩]/g,d=>String(d.charCodeAt(0)%16));
  const match=plain.match(/(?:^|[^0-9])((?:13|14|19|20)[0-9]{2})([-_. ])?([01][0-9])(?:\2)?([0-3][0-9])(?=[^0-9]|$)/);
  if(!match)return null;
  const [,y,,m,d]=match;
  const year=Number(y),month=Number(m),day=Number(d);
  if(month<1||month>12||day<1||day>31)return null;
  if(year>=1900){
    const iso=`${y}-${m}-${d}`;
    const date=new Date(iso);
    if(isNaN(+date)||date.toISOString().slice(0,10)!==iso)return null;
    return iso;
  }
  const initial=Date.UTC(year+621,2,18);
  const offset=(month-1)*31-Math.max(month-7,0);
  for(let delta=-2;delta<=10;delta++){
    const trial=new Date(initial+(offset+day+delta)*86400000);
    const info=Object.fromEntries(archiveDateFormatter.formatToParts(trial).map(p=>[p.type,Number(p.value)]));
    if(info.year===year&&info.month===month&&info.day===day)return trial.toISOString().slice(0,10);
  }
  return null;
}

export function archiveItems(files) {
  const items=[];
  for(const file of files) {
    if(file.name.startsWith("~$")||!/\.xlsx$/i.test(file.name))continue;
    const date=archiveFileDate(file.name);
    if(date)items.push({name:file.name,date,file});
  }
  return items.sort((a,b)=>b.date.localeCompare(a.date)||b.name.localeCompare(a.name,"fa",{numeric:true}));
}
