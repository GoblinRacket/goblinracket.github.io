// node scripts/replay.cjs <archive root containing recipes.gz and us-2-113/>
// Reconstruct observations at three-hour intervals. Historical order books
// are unavailable, so use listed inventory as a conservative depth proxy.
const fs=require('fs'),z=require('zlib'),root=process.argv[2],hr=3600000
const read=n=>JSON.parse(z.gunzipSync(fs.readFileSync(root+'/'+n+'.gz')))
const file=n=>fs.readFileSync(__dirname+'/../'+n+'.js','utf8')
const c=new Function(file('alchemy/catalog')+';return catalog')()
c.useComponents=true
const m=new Function('catalog',file('alchemy/model')+';return createMarketModel(catalog)')(c)
const signal=new Function('forecastDemand',file('item/signal')+';return marketSignal')(m.forecastDemand)
const heat=new Function('hour',file('heatmap')+';return marketHeat')(hr)
c.pending=m.audit(read('recipes')).pending
const recipes=c.recipes.filter(r=>!c.pending.has(r.id)&&!r.bop&&!r.review&&!m.cooldowns.has(r.id))
const db=new Map(),out={}
let end=Infinity
for(let i=0;i<16;i++){
 const d=read('us-2-113/'+i)
 end=Math.min(end,d.end)
 for(const [id,[ask,sold,listed]] of Object.entries(d.items)){
  if(c.names[id])db.set(+id,new Map(ask.map((a,j)=>[d.end-ask.length+1+j,{ask:a,sold:sold[j],listed:listed[j]}])))
 }
}
function track(label,hit){
 const r=out[label]??={n:0,hits:0}
 r.hits+=Number(hit);r.n++
}
const at=(id,h)=>db.get(id)?.get(h)
// Optional offset for earlier weekly checks. Heatmaps need 28 full days.
const offset=Number(process.argv[3]||0)
if(!Number.isInteger(offset)||offset<0||offset>336)throw Error('Use 0–336 hours of offset')
end-=offset
console.log('Ending',new Date(end*hr))
for(let h=end-167;h<=end-3;h+=3){
 const market=new Map(),ranks=[]
 for(const [id,history] of db){
  const x=history.get(h)
  if(!x?.ask||!Number.isFinite(x.listed))continue
  const volumes=Array.from({length:24},(_,j)=>history.get(h-23+j)?.sold)
  const prev=history.get(h-3)?.ask
  const sum=a=>a.reduce((s,v)=>s+v,0)
  const coverage=volumes.filter(Number.isFinite).length
  const p={...x,depth5:x.listed,volumes,coverage,previous:{3:prev},trend:prev?100*(x.ask/prev-1):null,sold:sum(volumes),recent:sum(volumes.slice(-3)),confidence:coverage===24?1:0}
  market.set(id,p)
  if(coverage!==24)continue
  const next=[1,2,3].map(j=>history.get(h+j))
  if(next.some(v=>!v?.ask||!Number.isFinite(v.sold)))continue
  const s=m.turnover(p,1)
  const active=next.slice(0,2).some(v=>v.sold>0&&v.ask>=p.ask*.95)
  if(s.clearance===0)track('old Fast',active)
  if(s.band===0)track('new Fast',active)
  if(s.clearance!==s.band)track('added Fast',active)
  const a=signal(p,history,h*hr,5,h*hr).action
  if(a!=='Insufficient data')track('All: clears fee at +3h',next[2].ask*.95>p.ask&&next[2].sold>0)
  if(a==='Buy')track('Buy: clears fee at +3h',next[2].ask*.95>p.ask&&next[2].sold>0)
  if(a==='Sell')track('Sell: at or above +3h',p.ask>=next[2].ask)
  if(a==='Hold')track('Hold: within 5% at +3h',Math.abs(next[2].ask/p.ask-1)<=.05)
 }
 for(const r of recipes){
  const e=m.compute(r,market,new Map(),5),p=market.get(r.item)
  if(!(e.score>0&&e.profit>0&&p?.confidence))continue
  const n=[1,2,3].map(j=>at(r.item,h+j))
  if(n.some(v=>!v?.ask||!Number.isFinite(v.sold)))continue
  const hit=n[2].ask*r.qty*.95>e.cost&&n.reduce((s,v)=>s+v.sold,0)>=r.qty
  ranks.push({old:e.score,alt:e.score+m.speedBands[e.speed.band][2]-m.speedBands[e.speed.clearance][2],hit})
 }
 for(const k of ['old','alt'])for(const x of [...ranks].sort((a,b)=>b[k]-a[k]).slice(0,10))track('Top 10 '+k,x.hit)
}
const median=a=>{a.sort((x,y)=>x-y);return (a[a.length>>1]+a[(a.length-1)>>1])/2}
if(offset<=48)for(const mode of ['buy','sell','materials'])for(const r of recipes){
 const buy=mode!=='sell'
 function point(h){
  if(h<=end-672)return null
  if(mode==='materials')return c.materialBasket(r.r,id=>at(id,h))
  const q=at(r.item,h);return q&&{price:q.ask,sold:q.sold,stock:q.listed}
 }
 const train=heat.summarize(end-168,'America/Chicago',point,buy)
 if(train.count<120||train.best.length!==3)continue
 const cells=train.cells.filter(x=>x.ok)
 const rank=(x,k)=>cells.reduce((s,r)=>s+(r[k]<x[k]?1:r[k]===x[k]?.5:0),0)/cells.length
 for(const x of cells)x.alt=buy?.7*(1-rank(x,'price'))+.3*rank(x,'stock'):.5*rank(x,'price')+.5*rank(x,'sold')
 const alt=cells.filter(x=>x.alt>.5&&(buy?x.stock>=1:x.sold>0)).sort((a,b)=>b.alt-a.alt||(buy?a.price-b.price:b.price-a.price)||b.n-a.n).slice(0,3)
 const values=[],old=[],test=[]
 for(let h=end-167;h<=end;h++){
  const x=point(h),i=new Date((h-6)*hr),slot=((i.getUTCDay()+6)%7)*24+i.getUTCHours()
  if(!x?.price||!(buy?x.stock>=1:x.sold!=null))continue
  values.push(x.price)
  if(train.best.some(v=>v.i===slot))old.push(x.price)
  if(alt.some(v=>v.i===slot))test.push(x.price)
 }
 if(old.length===3&&test.length===3&&values.length>=120){
  const base=median(values)
  for(const [k,v] of Object.entries({old,test}))track(mode+' '+k,buy?median(v)<base:median(v)>base)
 }
}
// Stagger decisions across recipes and hours. Include cooldown recipes.
// Measure the cost of waiting for one set, independent of output sales.
if(offset===0){
 const advise=new Function(file('item/signal')+';return materialSignal')()
 const zone='America/Chicago'
 const clock=new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short',hour:'numeric',hourCycle:'h23'})
 for(const r of c.recipes.filter(r=>!c.pending.has(r.id)&&!r.review&&r.r.length)){
  const points=Array.from({length:720},(_,i)=>c.materialBasket(r.r,id=>at(id,end-719+i)))
  for(let i=552+r.id%21;i<=716;i+=21){
   const now=points[i],later=points[i+3]
   if(!(now?.stock>=1&&later?.stock>=1&&later.price>0))continue
   const h=end-719+i
   const parts=Object.fromEntries(clock.formatToParts(h*hr).map(p=>[p.type,p.value]))
   const slot=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(parts.weekday)*24+Number(parts.hour)
   const grid=heat.summarize(h,zone,t=>points[t-end+719],true)
   const a=advise(now,points.slice(i-168,i),grid.cells[slot])
   if(a.action==='Insufficient data')continue
   track('All sets: cheaper now vs +3h',now.price<later.price)
   if(a.action==='Buy Materials')track('Buy Materials: cheaper now vs +3h',now.price<later.price)
  }
 }
}
console.table(out)
