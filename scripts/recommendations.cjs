// Derive profession badges from this house's existing hourly archive, without API calls.
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib')
const dir=process.argv[2],root=path.join(__dirname,'..')
const read=f=>JSON.parse(z.gunzipSync(fs.readFileSync(path.join(dir,f+'.gz'))))
const src=f=>fs.readFileSync(path.join(root,f),'utf8')
const data=read('market'),end=Math.floor(data.t/3600000)
const fee=new Function(src('houses.js')+';return houses')().find(x=>x.key===data.house.key)?.fee
if(!fee)throw Error('Missing house fee')
const heat=new Function(src('heatmap.js')+';return marketHeat')()
const books={}
for(const name of Object.keys(require('./professions.cjs')())){
 const files=fs.readdirSync(path.join(root,name)).filter(f=>f.endsWith('.html'))
 books[name]=files.map(f=>{
  const scripts=Array.from(src(name+'/'+f).matchAll(/<script[^>]+src="([^"?]+\.js)/g),m=>m[1])
    .filter(s=>/^(catalog|items|spells|uses|materials|costs|planner|components|\.\.\/trades|\.\.\/herbalism\/catalog)\.js$/.test(s))
  const code=scripts.map(file=>src(name+'/'+file)).join('\n;\n')
  return new Function('document',code+'\n;return catalog')({body:{className:name}})
 })
}
const all=new Set(Object.values(books).flat().flatMap(b=>Object.keys(b.names).map(Number)))
const catalog={names:Object.fromEntries([...all].map(id=>[id,true]))}
const {parseMarket,marketSignal,materialSignal,createMarketModel}=new Function('catalog',src('alchemy/model.js')+'\n'+src('item/signal.js')+';return {parseMarket,marketSignal,materialSignal,createMarketModel}')(catalog)
const prices=parseMarket(data),history=new Map()
for(let i=0;i<16;i++){
 if(!fs.existsSync(path.join(dir,i+'.gz')))continue
 const shard=read(String(i))
 for(const [key,[a,v,l]] of Object.entries(shard.items)){
  const id=Number(key)
  if(!all.has(id))continue
  const p=prices.get(id),rows=[]
  for(let j=0;j<720;j++){
   const k=shard.end-end+j
   const ask=p?.asks?.at(-1-j)??(k>=0?a.at(-1-k):null)
   const sold=p?.volumes?.at(-1-j)??(k>=0?v.at(-1-k):null)
   const listed=(j===0?p?.listed:null)??(k>=0?l.at(-1-k):null)
   if(ask>0||sold!=null||listed!=null)rows[j]={ask:ask>0?ask:null,sold,listed}
  }
  history.set(id,rows)
 }
}
const items=new Map()
function pack(a){return [a.action,a.confidence||'',a.reason]}
function item(id){
 if(!items.has(id)){
  const series=new Map()
  history.get(id)?.forEach((x,j)=>series.set(end-j,x))
  const s=marketSignal(prices.get(id),series,data.t,fee,data.t)
  items.set(id,s.action==='Insufficient data'?null:pack(s))
 }
 return items.get(id)
}
const feed=fs.existsSync(path.join(dir,'../recipes.gz'))?read('../recipes'):null
const result={}
const stamps=new Map()
const formatter=new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',weekday:'short',day:'numeric',hour:'numeric',hourCycle:'h23'})
function stamp(h){
 if(!stamps.has(h))stamps.set(h,Object.fromEntries(formatter.formatToParts(h*3600000).map(p=>[p.type,p.value])))
 return stamps.get(h)
}
function materials(c,r){
 const basket=at=>c.materialBasket?c.materialBasket(r.r,at):heat.basket(r.r,at,c.vendor,c.isFarmed)
 const current=basket(id=>prices.get(id))
 if(!(current?.price>0&&current.stock>=1))return
 const rows=[],at=j=>j in rows?rows[j]:(rows[j]=basket(id=>history.get(id)?.[j]))
 const prior=Array.from({length:168},(_,i)=>at(168-i))
 // Even a perfect timing score cannot make an overpriced basket a Buy.
 if(!c.enchants&&!r.bop&&materialSignal(current,prior,{ok:true,n:4,score:1}).action!=='Buy Materials')return
 const grid=heat.summarize(end,'America/Chicago',h=>at(end-h),true,false,stamp)
 const signals=[0,1,2].map(offset=>{
  const p=stamp(end+offset)
  const cell=grid.cells[['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(p.weekday)*24+Number(p.hour)]
  const a=materialSignal(current,prior,cell)
  return a.action==='Buy Materials'||((c.enchants||r.bop)&&a.action==='Hold')?pack(a):null
 })
 if(signals.some(Boolean))return signals
}
for(const [name,tabs] of Object.entries(books)){
 const view=result[name]={items:{},materials:{}}
 for(const c of tabs){
  const model=createMarketModel(c)
  if(!c.gathering&&feed){
   try{c.pending=model.audit(feed).pending}catch{c.pending=new Set(c.recipes.map(r=>r.id))}
  }
  for(const r of c.recipes){
   if(!r.bop&&!c.enchants&&r.item)view.items[r.item]=item(r.item)
   if(c.gathering||!r.r?.length||r.review||c.pending?.has(r.id))continue
   const a=materials(c,r)
   if(a)view.materials[(c.enchants?'e':'r')+r.id]=a
  }
 }
}
console.log(JSON.stringify(result))
