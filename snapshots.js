// Cache validated responses by house, including a last-good copy across reloads.
const marketArchive=(()=>{
 const root='https://raw.githubusercontent.com/GoblinRacket/goblinracket.github.io/market-cache-v1/'
 const requests=new Map(),hour=3600000
 async function decode(r,valid){
  if(!r?.ok)throw Error('Archive unavailable')
  const bytes=new Uint8Array(await r.arrayBuffer())
  const stream=new Blob([bytes]).stream()
  const data=await new Response(bytes[0]===31&&bytes[1]===139?stream.pipeThrough(new DecompressionStream('gzip')):stream).json()
  if(!valid(data))throw Error('Invalid archive')
  return data
 }
 async function load(path,valid,history,timeout,query=''){
  const url=root+path+'.gz'
  let cache
  try{cache=await caches.open('gr-snapshots-v1')}catch{}
  // Reuse small history files across pages for at most five minutes.
  // The validator also checks the market and hour before accepting a hit.
  if(history&&cache){
   try{
    const saved=await cache.match(url)
    const age=Date.now()-Number(saved?.headers.get('x-gr-saved'))
    if(age>=0&&age<300000)return await decode(saved,valid)
   }catch{}
  }
  try{
   const response=await fetch(url+query,{signal:AbortSignal.timeout(timeout??(history?4500:15000))})
   const copy=response.clone(),d=await decode(response,valid)
   if(cache){
    const entry=history?new Response(copy.body,{headers:{'x-gr-saved':String(Date.now())}}):copy
    cache.put(url,entry).catch(()=>{})
   }
   return d
  }catch(err){
   // Even offline, a small file must still match the requested market hour.
   const saved=await decode(await cache?.match(url),valid)
   Object.defineProperty(saved,'offline',{value:true})
   return saved
  }
 }
 function get(path,valid,end){
  const key=end===undefined?path:path+'@'+end
  const prior=requests.get(key)
  if(prior?.until>Date.now())return prior.task
  const task=load(path,valid,end!==undefined).catch(err=>{if(requests.get(key)?.task===task)requests.delete(key);throw err})
  if(requests.size>=36)requests.delete(requests.keys().next().value)
  requests.set(key,{task,until:Date.now()+300000})
  return task
 }
 async function historyFile(key,id,end){
  const part=id%128
  try{
   const small=await get(key+'/h128/'+part,d=>
    d.house===key&&d.part===part&&d.end===end&&!!d.items,end)
   const row=small.items[id]
   if(Array.isArray(row)&&row.length===3&&row.every(Array.isArray))return small
  }catch{} // A CDN edge may still have the previous hour during publication.
  return get(key+'/'+(id%16),d=>Number.isInteger(d.end)&&!!d.items)
 }
 async function series(key,id,time,p){
  const end=Math.floor(time/hour)
  const shard=await historyFile(key,id,end)
  const [prices=[],units=[],stock=[]]=shard.items[id]||[]
  const len=Math.min(720,Math.max(p?.asks?.length||0,prices.length+end-shard.end,0))
  const t=[],ask=[],sold=[],listed=[]
  for(let n=len-1;n>=0;n--){
   const at=shard.end-end+n
   t.push(n?(end-n)*hour:time)
   ask.push(p?.asks?.at(-1-n)??(at>=0?prices.at(-1-at):null)??null)
   listed.push((n===0?p?.listed:null)??(at>=0?stock.at(-1-at):null)??null)
   sold.push(p?.volumes?.at(-1-n)??(at>=0?units.at(-1-at):null)??null)
  }
  return {t,ask,sold,listed}
 }
 // Poll a small manifest before repeating any large download in an open page.
 const latest=new Map()
 async function market(key){
  const prior=latest.get(key)
  if(prior&&!prior.offline){
   try{
    const r=await fetch(root+'versions.json?check='+Math.floor(Date.now()/600000),{signal:AbortSignal.timeout(8000)})
    if(r.ok&&(await r.json())[key]===prior.t)return prior
   }catch{} // The snapshot can still be reachable without the manifest.
  }
  const d=await get(key+'/market',d=>d.house?.key===key&&d.t>0&&d.t===d.house.snapshot&&d.items?.length>0&&d.f.includes('ask'))
  if(prior&&prior.t>d.t)return prior
  if(latest.size>=2)latest.delete(latest.keys().next().value)
  latest.set(key,d)
  return d
 }
 // A gathering view also needs prices for crafts listed under Used in.
 // Unlisted IDs are explicit so a catalog update cannot silently omit an input.
 function complete(d,key,name,ids){
  if(d?.house?.key!==key||d.profession!==name||!(d.t>0)||d.house.snapshot!==d.t||
     !Array.isArray(d.f)||!['ask','listed','vol24','open24','flowHours'].every(k=>d.f.includes(k))||
     !Array.isArray(d.items)||!d.items.length||d.items.length!==d.count||!Array.isArray(d.missing))return false
  const covered=new Set(d.missing)
  for(const i of d.items){
   if(!Number.isInteger(i.id)||covered.has(i.id)||!Array.isArray(i.o)||i.o.length!==d.f.length||
      !Array.isArray(i.s)||!Array.isArray(i.v))return false
   covered.add(i.id)
  }
  return ids.every(id=>covered.has(Number(id)))
 }
 function hasSignals(d){
  return !!d?.signals?.items&&!!d.signals.materials
 }
 // Share concurrent manifest checks across watched professions only while in flight.
 let checking
 function versions(){
  return checking??=fetch(root+'versions.json?check='+Math.floor(Date.now()/600000),
   {signal:AbortSignal.timeout(1800)}).then(r=>r.json()).catch(()=>null).finally(()=>{checking=null})
 }
 async function profession(key,name,ids,minimum=0){
  const path=key+'/professions/'+name,prior=latest.get(path)
  const valid=d=>complete(d,key,name,ids)&&d.t>=minimum&&(!prior||d.t>=prior.t)
  const version=versions().then(v=>v?.[key])
  if(hasSignals(prior)&&!prior.offline&&prior.t===await version&&valid(prior))return prior
  let small
  try{
   small=await load(path,valid,false,8000)
   // A repaired profession file can have the same timestamp as the prices.
   // Bypass a cached price-only response once, without mixing snapshots.
   const expected=await version||0
   if(!small.offline&&(!hasSignals(small)||small.t<expected)){
    const floor=small.t
    try{
     small=await load(path,d=>valid(d)&&d.t>=floor&&hasSignals(d),false,4500,
      '?signals='+Math.max(floor,expected))
    }catch{} // Keep prices available when the retry fails.
   }
   if(!small.offline&&small.t>=expected){
    if(!hasSignals(small))return small
    if(latest.size>=6)latest.delete(latest.keys().next().value)
    latest.set(path,small)
    return small
   }
  }catch{} // The full market stays available during deployments and outages.
  try{
   const full=await market(key)
   return small&&(small.t>full.t||small.t===full.t&&!small.offline&&hasSignals(small))?small:full
  }catch(err){
   if(small)return small
   throw err
  }
 }
 return {series,delay:()=>600000,market,profession,
  catalog:key=>get(key+'/catalog',d=>Object.values(d).some(i=>i.id&&i.name)),
  activity:key=>get(key+'/activity',Array.isArray),
  totals:()=>get('totals',d=>Object.values(d).some(Array.isArray)),
  recipes:()=>get('recipes',d=>d.recipes?.length>100)}
})()
