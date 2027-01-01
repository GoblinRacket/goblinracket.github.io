// BASELINE=/path/to/v1.18.0 node scripts/sell-replay.cjs ARCHIVE
// Uses the same 3h price comparison for both builds. Historical unit counts
// proxy for unavailable listing counts. This cannot establish fills.
const fs=require('fs'),z=require('zlib'),root=process.argv[2]
const src=(file,dir=__dirname+'/..')=>fs.readFileSync(dir+'/'+file+'.js','utf8')
if(!process.env.BASELINE)throw Error('Set BASELINE to v1.18.0')
const c=new Function(src('alchemy/catalog')+';return catalog')()
const m=new Function('catalog',src('alchemy/model')+';return createMarketModel(catalog)')(c)
let forecast
const [before,after]=[process.env.BASELINE,undefined].map(dir=>new Function('forecastDemand',src('item/signal',dir)+';return marketSignal')((s,t)=>forecast??=m.forecastDemand(s,t)))
const hr=3600000,rows=[[],[]]
let end
for(let i=0;i<16;i++){
 const d=JSON.parse(z.gunzipSync(fs.readFileSync(root+'/us-2-113/'+i+'.gz')))
 if(end&&end!==d.end)throw Error('Mixed endpoints')
 end=d.end
 for(const [key,[ask,sold,listed]] of Object.entries(d.items)){
  const id=+key
  if(ask.filter(x=>x>0).length<480||!sold.some(x=>x>0))continue
  const history=new Map()
  ask.forEach((p,j)=>{if(p>0)history.set(end-ask.length+1+j,{ask:p,listed:listed[j],sold:sold[j]})})
  for(let h=end-167;h<=end-3;h+=3){
   const x=history.get(h),n=history.get(h+3)
   if(!x?.listed||!n||!Number.isFinite(n.sold))continue
   const v=Array.from({length:24},(_,j)=>history.get(h-23+j)?.sold)
   if(!v.every(Number.isFinite))continue
   const p={...x,listings:x.listed,coverage:24,previous:{3:history.get(h-3)?.ask},sold:v.reduce((a,b)=>a+b),recent:v.slice(-3).reduce((a,b)=>a+b)}
   forecast=null
   const a=before(p,history,h*hr,5,h*hr)
   if(a.action==='Insufficient data')continue
   const b=after(p,history,h*hr,5,h*hr)
   if((a.action==='Buy')!==(b.action==='Buy'))throw Error('Buy changed')
   if(a.action==='Sell'&&b.action!=='Sell')throw Error('Lost Sell')
   if(b.action==='Sell')rows[Math.imul(id,2654435761)>>>31].push({id,h,old:a.action==='Sell',hit:x.ask>=n.ask,lower:x.ask>n.ask,gain:(x.ask-n.ask)*.95})
  }
 }
}
for(const [index,group] of rows.entries()){
 console.log(index?'Check':'Development',new Date(end*hr))
 for(const sample of [group.filter(r=>r.old),group,group.filter(r=>!r.old)]){
  const gains=sample.map(r=>r.gain).sort((a,b)=>a-b)
  console.log({n:sample.length,hits:sample.filter(r=>r.hit).length,strict:sample.filter(r=>r.lower).length,items:new Set(sample.map(r=>r.id)).size,medianCopper:(gains[gains.length>>1]+gains[(gains.length-1)>>1])/2})
 }
}
if(process.env.DETAIL)fs.writeFileSync(process.env.DETAIL,JSON.stringify(rows))
