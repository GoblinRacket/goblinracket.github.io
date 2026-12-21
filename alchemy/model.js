// Prices in copper. Compare complete, order-independent material lists and output.
const signature=r=>JSON.stringify([r.item,r.qty,r.r.map(x=>x.slice()).sort((a,b)=>a[0]-b[0])])
function audit(data){
 const feed=data.recipes.filter(r=>r.prof===(catalog.prof||'Alchemy')&&!r.cat.toUpperCase().includes('SEASON OF DISCOVERY'))
 if(!feed.length)throw Error('Empty catalog')
 const map=new Map(feed.map(r=>[r.id,signature(r)]))
 const pending=new Set()
 for(const r of catalog.recipes){
  if(r.extra){
   const match=feed.find(x=>x.item===r.item)
   if(match){
    if(signature(match)!==signature(r))pending.add(r.id)
    map.delete(match.id)
   }
   continue
  }
  if(map.get(r.id)!==signature(r))pending.add(r.id)
  map.delete(r.id)
 }
 return {pending,added:map.size}
}
function parseMarket(data){
 if(!data.t||!data.items.length||!data.f.includes('ask'))throw Error('No snapshot')
 const prices=new Map()
 for(const i of data.items)if(catalog.names[i.id]){
  const o=Object.fromEntries(data.f.map((key,k)=>[key,i.o[k]]))
  o.asks=i.s||[]
  o.volumes=i.v||[]
  o.previous={3:o.asks.at(-4),12:o.asks.at(-13),24:i.prior||o.asks.at(-25)||o.open24}
  o.windowStart=!i.prior&&!o.asks.at(-25)
  const last=i.v?.slice(-3)||[],old=i.s?.at(-4)
  o.trend=old>0&&o.ask>0?(o.ask/old-1)*100:null
  o.recent=last.length===3&&last.every(Number.isFinite)?last.reduce((s,v)=>s+v,0):null
  o.sold=o.flowHours===24?o.vol24:null
  prices.set(i.id,o)
 }
 return prices
}
function quote(id,n,market,books){
 const vendor=catalog.vendor[id],p=market.get(id),book=books.get(id)
 const result={id,n,total:null,method:'No price'}
 if(book){
  let left=n,sum=0
  for(const [price,q] of book){
   if(vendor&&price>=vendor)break
   const take=Math.min(left,q);left-=take;sum+=price*take
   if(!left)break
  }
  if(!left||vendor)return {...result,total:sum+left*(vendor||0),method:left===n?'Vendor':left?'AH + vendor':'AH depth'}
  return {...result,method:'Insufficient depth'}
 }
 if(vendor&&(!p?.ask||vendor<=p.ask))return {...result,total:n*vendor,method:'Vendor'}
 if(!p?.ask)return result
 if(p.listed<n&&!vendor)return {...result,method:'Low supply'}
 return {...result,total:p.ask*n,method:n===1?'AH':'Lowest ask',estimate:n>1}
}
// Recipe IDs checked against wow-forever.gg/professions/alchemy/ (Dec 20).
const cooldowns=new Set(catalog.cooldowns||[12216,6020,6021,9943,9944,9945,9946,9947,9948,9949,9950,13146,9840,59405])
const speedBands=[
 ['Fast','under 2h',15],['Medium','2 to under 8h',9],
 ['Slow','8 to under 24h',4],['Very Slow','24h or longer',0]
]
function turnover(p,qty){
 if(![p.sold,p.recent,p.depth5].every(n=>Number.isFinite(n)&&n>=0)||!(p.ask>0))return null
 const rate=.65*p.sold/24+.35*p.recent/3
 const hours=rate?(p.depth5+qty)/rate:Infinity
 return {rate,hours,band:hours<2?0:hours<8?1:hours<24?2:3}
}
// Use a single historical horizon for the output and all material routes.
// The bulk snapshot includes now and 23 previous hours.
function comparison(r,market,cut,h){
 const ids=[r.item,...(catalog.dependencies?.(r)||r.r.map(([id])=>id))]
 const approximate=h===24&&ids.some(id=>market.get(id)?.windowStart)
 const price=id=>{
  const p=market.get(id)
  return approximate?p?.asks?.at(-24):p?.previous?.[h]
 }
 const sale=price(r.item)
 let cost=0
 if(catalog.pastCost)cost=catalog.pastCost(r,price)
 else for(const [id,n] of r.r){
  const ask=price(id),unit=Math.min(ask>0?ask:Infinity,catalog.vendor[id]??Infinity)
  if(!Number.isFinite(unit)){cost=null;break}
  cost+=unit*n
 }
 const gross=sale*r.qty
 return {approximate,cost,sale:sale>0?sale:null,profit:sale>0&&cost!=null?gross-Math.floor(gross*cut/100)-cost:null}
}
// Use the larger prior amount to avoid tiny profit or cost denominators.
function profitTrend(now,old,cost,oldCost){
 if(now==null||old==null||!(cost>0)||!(oldCost>0))return null
 const current=now*100/cost,previous=old*100/oldCost
 const label=now>0&&old<=0?'Newly profitable':now<0&&old>=0?'Now unprofitable':null
 const base=Math.max(Math.abs(old),oldCost)
 return {delta:now-old,rank:100*(now-old)/base,base,current,previous,label}
}
// Use the same batch planner as the detail panel. Until history loads,
// approximate near-ask material supply without fetching every item book.
function scoreBatch(e,market,books,cut,budget){
 const p=e.p
 if(!(e.profit>0&&e.sold>0&&p.recent>0&&e.speed&&e.cost<=budget))return null
 if(cooldowns.has(e.id))return {count:1,profit:e.profit,cooldown:true}
 let forecast=p.forecast,estimated=forecast==null
 if(estimated){
  const latest=p.volumes?.at(-1)??p.recent/3
  forecast=Math.round(.7*p.recent/3+.3*latest)
  if(forecast>0&&forecast<=p.depth5){
   // Estimate a new listing's share until comparable hours are available.
   const nearby=(p.listings||1)*p.depth5/Math.max(p.listed||0,p.depth5)
   forecast=Math.round(forecast/(1+nearby))
   e={...e,p:{...p,depth5:0}}
  }
 }
 const levels=new Map()
 for(const id of catalog.dependencies?.(e.r)||e.r.r.map(([id])=>id)){
  if(books.has(id)){levels.set(id,books.get(id));continue}
  const m=market.get(id)
  if(!m?.ask||catalog.vendor[id]<=m.ask)continue
  estimated=true
  const qty=Math.min(m.listed??1,m.depth5??m.listed??1)
  levels.set(id,qty>0?[[m.ask,qty]]:[])
 }
 const plan=craftPlan(e,market,levels,cut,budget,forecast)
 return plan&&!plan.waiting?{...plan,estimated}:null
}
function scoreFor(profit,roi,p,speed,momentum,plan){
 if(profit==null)return {value:null}
 if(profit<=0)return {value:0}
 if(!speed||!Number.isFinite(roi)||!Number.isFinite(momentum))return {value:null}
 const cap=x=>Math.min(1,Math.max(0,x))
 // Compare non-overlapping windows and taper the bonus below 30 recent sales.
 const earlier=p.sold-p.recent
 const acceleration=earlier>=7&&p.recent>=10?
  cap((7*p.recent/earlier-1)/2)*cap(p.recent/30):0
 const logScale=(value,max)=>cap(Math.log1p(value)/Math.log1p(max))
 const parts=[
  10*logScale(profit/100,1000),
  10*cap(roi/100),speedBands[speed.band][2],
  10*logScale(p.sold,10000),
  20*cap(momentum/100),
  30*logScale((plan?.profit||0)/100,5000),
  5*acceleration
 ].map(Math.round)
 const raw=parts.reduce((a,b)=>a+b,0)
 return {value:Math.min(p.sold?100:10,raw),parts,raw,plan}
}
const riskNames=['Low','Medium','High','Extreme']
function marketRisk(p,cost,prior,profit,gross){
 if(!p.ask||!Number.isFinite(p.trend)||!p.listings||p.sold==null||cost==null||!prior)return null
 let points=0
 const reasons=[]
 function flag(n,msg){points+=n;reasons.push(msg)}
 if(p.trend>50||p.trend< -12)flag(2,'AH price '+(p.trend>0?'up ':'down ')+Math.abs(p.trend).toFixed(1)+'% in 3h')
 if(p.avgListed24>0&&p.listed<p.avgListed24*.25)flag(2,'Supply '+Math.round(100*(1-p.listed/p.avgListed24))+'% below daily average')
 if(p.listings===1)flag(3,'Only one listing')
 else if(p.listings<5)flag(1,'Only '+p.listings+' listings')
 if(p.ask2>p.ask*1.5)flag(2,'Next ask over 50% higher')
 if(!p.sold)flag(4,'No estimated sales in 24h')
 else if(p.lastSoldP>0&&p.ask>p.lastSoldP*1.25)flag(2,'Current ask '+Math.round(100*(p.ask/p.lastSoldP-1))+'% above last inferred sale')
 else if(!p.recent)flag(1,'No estimated sales in 3h')
 if(cost>prior*1.2)flag(1,'Craft cost up '+Math.round(100*(cost/prior-1))+'% in 3h')
 const changes=(p.asks||[]).filter((v,i,a)=>i&&v>0&&a[i-1]>0&&Math.abs(v/a[i-1]-1)>.15)
 if(changes.length>=4)flag(1,'Repeated hourly price swings over 15%')
 let level=points>=9?3:points>=4?2:points>=2?1:0
 const thin=profit!=null&&profit>0&&profit<=gross*.05
 if(thin)reasons.push('Net profit is 5% or less of revenue')
 if(p.recent===0||thin)level=Math.max(level,1)
 if(p.recent===0&&p.sold>0&&p.sold<=5)reasons.push('Only '+p.sold+' estimated sold in 24h')
 if(p.listings===1||p.trend>100||(p.recent===0&&p.sold<=5))level=Math.max(level,2)
 const unsupportedSpike=p.trend>100&&p.avgListed24>0&&p.listed<p.avgListed24*.25&&p.lastSoldP>0&&p.ask>p.lastSoldP*1.5
 if(unsupportedSpike||(!p.sold&&p.listings===1))level=3
 return {level,reasons}
}
// Use elapsed market hours, independent of the viewer's display time zone.
// The series is hourly and includes the current snapshot. A missing hour
// must not shift the other samples or count as a zero-sale observation.
function forecastDemand(series,time){
 const end=Math.floor(time/3600000),sales=new Map()
 series.t.forEach((t,i)=>{
  const h=Math.floor(t/3600000),n=series.sold?.[i]
  if(t<=time&&h>end-720&&Number.isFinite(n)&&n>=0)sales.set(h,n)
 })
 const latest=sales.get(end),prior=sales.get(end-1),third=sales.get(end-2)
 if([latest,prior,third].some(n=>n==null))return null
 const daily=[],weekly=[]
 for(let days=1;days<=30;days++){
  const n=sales.get(end+1-days*24)
  if(n==null)continue
  daily.push(n)
  if(days%7===0)weekly.push(n)
 }
 const mean=a=>a.reduce((sum,n)=>sum+n,0)/a.length
 let total=35*(latest+prior+third)/3+15*latest,weight=50
 if(daily.length){total+=30*mean(daily);weight+=30}
 if(weekly.length){total+=20*mean(weekly);weight+=20}
 return Math.round(total/weight)
}
// Keep the same seven-day lookback for every chart range. Group by hour
// so a missing observation never gets treated as zero demand.
function marketHours(series,time){
 const end=Math.floor(time/3600000),rows=Array(168).fill(null)
 series.t.forEach((t,i)=>{
  const j=167+Math.floor(t/3600000)-end
  if(j<0||j>167||t>time)return
  const row={}
  for(const k of ['ask','sold','value','listed','added','depth5','expired','cancelled','hi','listings'])row[k]=series[k]?.[i]
  if(row.ask>0&&row.listings>0&&['sold','listed','added','depth5','expired','cancelled'].every(k=>Number.isFinite(row[k])&&row[k]>=0)&&(!row.sold||row.value>0))rows[j]=row
 })
 return rows
}
function marketWindow(rows,i){
 const a=rows[i-3],b=rows[i-2],c=rows[i-1],d=rows[i]
 if(!a||!b||!c||!d)return null
 const sold=b.sold+c.sold+d.sold
 const paid=sold?(b.value+c.value+d.value)/sold:d.ask
 // Net drawdown excludes cancellations and expirations.
 const draw=a.listed-d.listed-b.expired-c.expired-d.expired-b.cancelled-c.cancelled-d.cancelled
 const log=Math.log1p
 return {sold,paid,features:[
  log(sold),log(d.sold),log(d.depth5),log(d.added),
  Math.asinh(draw/(sold+1)),Math.log(d.ask/a.ask),Math.log(d.ask/paid)
 ]}
}
// Compare similar hours for this item only. Each historical outcome is
// the following hour, available in full before the present snapshot.
function scenarios(rows){
 const i=rows.length-1,now=marketWindow(rows,i)
 if(!now||!now.sold)return []
 const matches=[]
 for(let j=3;j<i;j++){
  const next=rows[j+1],past=marketWindow(rows,j)
  if(!next||!past)continue
  const distance=past.features.reduce((s,v,k)=>s+(v-now.features[k])**2,0)
  matches.push({distance,next,past})
 }
 if(matches.length<8)return []
 matches.sort((a,b)=>a.distance-b.distance)
 const current=rows[i]
 return matches.slice(0,Math.ceil(Math.sqrt(matches.length))).map(({next,past})=>{
  // When buyers deplete stock faster than new units arrive, give
  // more weight to the upper end of recent inferred selling prices.
  const drained=Math.max(0,Math.min(current.sold,current.sold-current.added))
  const support=now.paid+(Math.max(now.paid,current.hi||0)-now.paid)*drained/now.sold
  const price=next.sold?Math.min(current.ask,next.value/next.sold*support/past.paid):0
  // One new listing competes with nearby stock and new arrivals.
  // Use average listing sizes, not a count of distinct sellers.
  const active=current.listings*current.depth5/Math.max(1,current.listed)
  const incoming=next.added*next.listings/Math.max(1,next.listed)
  const demand=next.sold/(1+active+incoming/2)
  return {price,demand,paid:now.paid}
 })
}
function suggested(e){
 return !cooldowns.has(e.id)&&e.profit>0&&e.sold>0&&e.p.recent>0&&!!e.speed
}
// Reprice repeated purchases together so two leatherworking subrecipes
// cannot both consume the same cheap units. Preserve the selected routes.
function materialOrder(r,n,market,books){
 const parts=r.r.map(([id,q])=>(catalog.price||quote)(id,n*q,market,books))
 let verified=true
 const used=new Map()
 function allocate(a){
  if(a.plan?.use){
   a.plan.parts.forEach(allocate)
   a.total=a.plan.parts.every(b=>b.total!=null)?a.plan.parts.reduce((s,b)=>s+b.total,0):null
   a.plan.make=a.total
   return
  }
  if(!books.has(a.id)&&a.method!=='Vendor')verified=false
  const prior=used.get(a.id)
  if(prior){
   const full=quote(a.id,prior.n+a.n,market,books)
   a.total=full.total==null||prior.total==null?null:full.total-prior.total
   used.set(a.id,full)
  }else used.set(a.id,a)
 }
 parts.forEach(allocate)
 const cost=parts.every(a=>a.total!=null)?parts.reduce((s,a)=>s+a.total,0):null
 return {parts,cost,verified}
}
function craftPlan(e,market,books,cut,budget=Infinity,forecast=e.p.forecast){
 if(!suggested(e))return null
 if(forecast==null)return {waiting:true}
 const target=Math.min(9999,Math.floor(forecast/e.r.qty))
 let limit=Math.min(9999,Math.max(0,Math.floor((forecast-e.p.depth5)/e.r.qty)))
 // Stock covering projected demand still leaves room for competing offers.
 const similar=!limit&&target&&e.p.comparable?.length?e.p.comparable:null
 if(similar){
  const volumes=similar.map(f=>f.demand).sort((a,b)=>a-b)
  limit=Math.min(target,Math.ceil(volumes[Math.floor(volumes.length/2)]/e.r.qty))
 }
 let count=0,cost=0,profit=0,best=0
 let reason=similar?'Comparable hours and competition':'One-hour demand after nearby listings'
 for(let n=1;n<=limit;n++){
  const order=materialOrder(e.r,n,market,books)
  if(!order.verified)return {waiting:true}
  if(order.cost==null){reason='Available material supply';break}
  if(order.cost>budget){reason='Gold budget';break}
  const units=e.r.qty*n,gross=e.sale*units
  const net=gross-Math.floor(gross*cut/100)-order.cost
  if(net<=profit){reason='Next craft adds no profit';break}
  if(similar){
   // Estimate the share a new batch can clear. Carry unsold inventory
   // at no more than cost or its recent after-fee value, whichever is less.
   let expected=0
   for(const f of similar){
    const sold=Math.min(units,f.demand)
    const carry=Math.min(order.cost/units,f.paid*(1-cut/100))
    expected+=sold*f.price*(1-cut/100)+(units-sold)*carry-order.cost
   }
   if(expected<=best+1e-7)break
   best=expected;
  }
  count=n;cost=order.cost;profit=net
 }
 return {count,cost,profit,reason,target,limit}
}
function compute(r,market,books,cut,blocked=false,batch=1,period=3,budget=Infinity){
 const p=r.bop?{}:market.get(r.item)||{}
 const {parts,cost:total}=materialOrder(r,batch,market,books)
 const cost=blocked?null:total
 const sale=p.ask>0?p.ask:null,gross=sale==null?null:sale*r.qty*batch
 const fee=gross==null?null:Math.floor(gross*cut/100)
 const profit=cost==null||gross==null?null:gross-fee-cost
 const roi=cost>0&&profit!=null?profit*100/cost:null
 const speed=turnover(p,r.qty)
 const three=blocked||r.bop||batch!==1?{}:comparison(r,market,cut,3)
 const before=period===3||blocked||r.bop||batch!==1?three:comparison(r,market,cut,period)
 const fixed=profitTrend(profit,three.profit,cost,three.cost)
 const change=before===three?fixed:profitTrend(profit,before.profit,cost,before.cost)
 const riskInfo=marketRisk(p,cost,three.cost,profit,gross)
 const plan=fixed&&scoreBatch({r,id:r.id,sold:p.sold,p,profit,speed,cost,sale},market,books,cut,budget)
 const score=scoreFor(profit,roi,p,speed,fixed?.rank,plan)
 return {before,change,trend:change?.rank??null,riskInfo,risk:riskInfo?.level??null,r,id:r.id,name:r.name,p,parts,cost,sale,gross,fee,profit,roi,speed,sell:speed?.hours??null,score:score.value,why:score,sold:p.sold??null,estimate:parts.some(a=>a.estimate),blocked}
}
