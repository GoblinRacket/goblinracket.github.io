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
 async function load(path,valid){
  const url=root+path+'.gz'
  let cache
  try{cache=await caches.open('gr-snapshots-v1')}catch{}
  try{
   const response=await fetch(url,{signal:AbortSignal.timeout(15000)})
   const copy=response.clone(),d=await decode(response,valid)
   if(cache)cache.put(url,copy).catch(()=>{})
   return d
  }catch(err){
   const saved=await decode(await cache?.match(url),valid)
   Object.defineProperty(saved,'offline',{value:true})
   return saved
  }
 }
 function get(path,valid){
  const prior=requests.get(path)
  if(prior?.until>Date.now())return prior.task
  const task=load(path,valid).catch(err=>{requests.delete(path);throw err})
  if(requests.size>=36)requests.delete(requests.keys().next().value)
  requests.set(path,{task,until:Date.now()+300000})
  return task
 }
 async function series(key,id,time,p){
  const end=Math.floor(time/hour)
  const shard=await get(key+'/'+(id%16),d=>Number.isInteger(d.end)&&!!d.items)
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
 return {series,delay:()=>600000,market,
  catalog:key=>get(key+'/catalog',d=>Object.values(d).some(i=>i.id&&i.name)),
  activity:key=>get(key+'/activity',Array.isArray),
  totals:()=>get('totals',d=>Object.values(d).some(Array.isArray)),
  recipes:()=>get('recipes',d=>d.recipes?.length>100)}
})()
