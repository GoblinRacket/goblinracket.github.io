function createMarketModel(catalog){
// Only confirmed farmed BoP inputs have zero AH expenditure. Do not infer
// binding from missing prices, or waive the cost of crafted BoP components.
// WoW Forever item IDs: Demonic Rune, Stitching, Skin, Blood, Holy Water,
// Ogre Tannin, then the five dungeon reagents for crafting stations.
const farmed=new Set([12662,12735,12753,12938,13180,18240,266139,266140,266141,266142,266143])
catalog.isFarmed=id=>farmed.has(id)
const cooldowns=new Set(catalog.cooldowns||[12216,6020,6021,9943,9944,9945,9946,9947,9948,9949,9950,13146,9840,59405])
if(catalog.useComponents){
const excluded=cooldowns
// Goblin engineers must make the soulbound helmet themselves.
const mustMake=id=>catalog.prof==='Engineering'&&id===10543
const intermediates=new Map(catalog.recipes.filter(r=>!excluded.has(r.id)&&!r.cd&&!r.review&&!r.extra&&r.r.length&&
 (mustMake(r.item)?r.id===6943:!r.bop&&(catalog.prof==='Leatherworking'||!r.spec))).map(r=>[r.item,r]))

// Never recursively price a conversion through itself.
function reaches(id,target,seen){
 if(id===target)return true
 if(seen.has(id))return false
 seen.add(id)
 return intermediates.get(id)?.r.some(([sub])=>reaches(sub,target,seen))
}
const cyclic=[...intermediates].filter(([id,r])=>r.r.some(([sub])=>reaches(sub,id,new Set())))
for(const [id] of cyclic)intermediates.delete(id)
catalog.pending??=new Set()
catalog.icon??='trade_'+(catalog.prof||'Alchemy').toLowerCase()+'.jpg'
function component(id){
 const recipe=intermediates.get(id)
 return recipe&&!catalog.pending.has(recipe.id)?recipe:null
}
// Compare complete purchases against whole crafts at every level.
// Surplus is kept and has no sale credit. Cooldown and specialized subcrafts are excluded.
function chooseMaterial(id,n,buy){
 const purchase=mustMake(id)?{id,n,total:null,method:'No price'}:buy(id,n),r=component(id)
 if(!r)return purchase
 const runs=Math.ceil(n/r.qty)
 const parts=r.r.map(([sub,q])=>chooseMaterial(sub,q*runs,buy))
 const make=parts.every(p=>p.total!=null)?parts.reduce((s,p)=>s+p.total,0):null
 const use=make!=null&&(purchase.total==null||make<purchase.total)
 const selected=use?{id,n,total:make,method:'Craft',estimate:parts.some(p=>p.estimate)}:purchase
 return {...selected,plan:{parts,use,runs,make,purchase,extra:runs*r.qty-n,station:r.station}}
}
// Reuse the same whole-craft decisions with historical asks and stock.
catalog.materialBasket=(parts,at)=>{
 const used=new Map()
 const buy=(id,n)=>{
  if(farmed.has(id))return {id,n,total:0,method:'Farm'}
  const q=at(id),vendor=catalog.vendor[id]??Infinity
  const ask=q?.ask>0&&(q.listed==null||q.listed>=n)?q.ask:Infinity
  const unit=Math.min(ask,vendor)
  return {id,n,total:Number.isFinite(unit)?n*unit:null,vendor:vendor<=ask}
 }
 const collect=a=>{
  if(a.plan?.use)return a.plan.parts.forEach(collect)
  if(!a.vendor&&a.method!=='Farm')used.set(a.id,(used.get(a.id)||0)+a.n)
 }
 let price=0,stock=Infinity
 for(const [id,n] of parts){
  const a=chooseMaterial(id,n,buy)
  if(a.total==null)return null
  price+=a.total
  collect(a)
 }
 for(const [id,n] of used){
  const q=at(id)
  if(q?.listed==null)stock=NaN
  else if(q.listed<n)return null
  else stock=Math.min(stock,Math.floor(q.listed/n))
 }
 return price>0?{price,stock:Number.isFinite(stock)?stock:null}:null
}
catalog.price=(id,n,market,books)=>chooseMaterial(id,n,(i,q)=>quote(i,q,market,books))
// Historical prices have no order books, so compare historic unit asks and
// vendor prices using the same recipe yields and full-batch rounding.
function historicalMaterial(id,n,price){
 if(farmed.has(id))return 0
 const ask=mustMake(id)?null:price(id)
 let best=mustMake(id)?Infinity:n*Math.min(ask>0?ask:Infinity,catalog.vendor[id]??Infinity)
 const r=component(id)
 if(r){
  const runs=Math.ceil(n/r.qty)
  let sum=0
  for(const [sub,count] of r.r){
   sum+=historicalMaterial(sub,runs*count,price)
   if(sum>=best)break
  }
  best=Math.min(best,sum)
 }
 return best
}
catalog.pastCost=(r,price)=>{
 let sum=0
 for(const [id,n] of r.r)sum+=historicalMaterial(id,n,price)
 return Number.isFinite(sum)?sum:null
}
catalog.dependencies=r=>{
 const ids=new Set(r.r.map(([id])=>id))
 for(const id of ids)for(const [sub] of component(id)?.r||[])ids.add(sub)
 return [...ids].filter(id=>!farmed.has(id)&&!mustMake(id))
}
}else if(catalog.enchants){
 catalog.dependencies=r=>r.r.map(([id])=>id).filter(id=>!farmed.has(id))
}
// Prices in copper. Compare complete, order-independent material lists and output.
const signature=r=>JSON.stringify([r.item,r.qty,r.r.map(x=>x.slice()).sort((a,b)=>a[0]-b[0])])
function audit(data){
 const feed=data.recipes.filter(r=>!catalog.ignored?.includes(r.id)&&r.prof===(catalog.prof||'Alchemy')&&(r.prof!=='Enchanting'||(r.item==null)===!!catalog.enchants)&&!r.cat.toUpperCase().includes('SEASON OF DISCOVERY'))
 if(!feed.length)throw Error('Empty catalog')
 const map=new Map(feed.map(r=>[r.id,signature(r)]))
 const pending=new Set()
 for(const r of catalog.recipes){
  if(r.review){pending.add(r.id);map.delete(r.id);continue}
  if(r.extra){
   const match=feed.find(x=>x.item===r.item)
   if(match){
    if(signature(match)!==signature(r))pending.add(r.id)
    map.delete(match.id)
   }
   continue
  }
  // Accept reviewed raw feed discrepancies, but hold any new change.
  const actual=map.get(r.id)
  if(actual!==signature(r)&&(!r.feed||actual!==signature({item:r.item,qty:r.feed[0],r:r.feed[1]})))pending.add(r.id)
  map.delete(r.id)
 }
 return {pending,added:map.size}
}
function parseMarket(data){
 if(!data.t||!data.items.length||!data.f.includes('ask'))throw Error('No snapshot')
 const prices=new Map()
 for(const i of data.items)if(catalog.names[i.id]){
  const o=Object.fromEntries(data.f.map((key,k)=>[key,i.o[k]]))
  o.snapshot=data.t
  o.levels=i.levels;o.partial=i.partial
  o.asks=i.s||[]
  o.volumes=i.v||[]
  o.previous={3:o.asks.at(-4),12:o.asks.at(-13),24:i.prior||o.asks.at(-25)||o.open24}
  o.windowStart=!i.prior&&!o.asks.at(-25)
  const last=i.v?.slice(-3)||[],old=i.s?.at(-4)
  o.trend=old>0&&o.ask>0?(o.ask/old-1)*100:null
  // Keep observed sales for display. Only the demand model scales partial days.
  const hours=Number.isInteger(o.flowHours)?Math.min(24,Math.max(0,o.flowHours)):0
  o.coverage=hours
  o.observedSold=hours&&Number.isFinite(o.vol24)?o.vol24:null
  o.observedRecent=last.length===3&&last.every(Number.isFinite)?last.reduce((s,v)=>s+v,0):null
  o.sold=hours>=6&&o.observedSold!=null?o.vol24*24/hours:null
  o.recent=o.sold==null?null:o.observedRecent??o.sold/8
  o.partialRecent=o.observedRecent==null
  o.confidence=hours<6?0:hours<12 ? .75 : 1
  prices.set(i.id,o)
 }
 return prices
}
function quote(id,n,market,books){
 if(farmed.has(id))return {id,n,total:0,method:'Farm'}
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
 if(vendor&&(!p?.ask||vendor<=p.ask||p.listed<n))return {...result,total:n*vendor,method:'Vendor'}
 if(!p?.ask)return result
 if(p.listed<n&&!vendor)return {...result,method:'Low supply'}
 return {...result,total:p.ask*n,method:n===1?'AH':'Lowest ask',estimate:n>1}
}
// Recipe IDs checked against wow-forever.gg/professions/alchemy/ (Dec 20).

const speedBands=[
 ['Fast','under 2h',15],['Medium','2 to under 8h',9],
 ['Slow','8 to under 24h',4],['Very Slow','24h or longer',0]
]
function turnover(p,qty){
 if(![p.sold,p.recent,p.depth5].every(n=>Number.isFinite(n)&&n>=0)||!(p.ask>0))return null
 const rate=(.65*p.sold/24+.35*p.recent/3)*(p.confidence??1)
 const hours=rate?(p.depth5+qty)/rate:Infinity
 // Clearance of all nearby supply remains the conservative scoring input.
 const clearance=hours<2?0:hours<8?1:hours<24?2:3
 // A small competitive listing can move fast in a liquid market even if
 // clearing every auction within 5% would take several hours.
 const liquid=p.coverage===24&&!p.partialRecent&&p.listed>0&&p.sold>=2*p.listed&&
  p.recent>=Math.max(100,qty*10,p.listed*.15)&&hours<12
 return {rate,hours,clearance,band:liquid?0:clearance,liquid}
}
// Use a single historical horizon for the output and all material routes.
// The bulk snapshot includes now and 23 previous hours.
function comparison(r,market,cut,h){
 const ids=h===24&&[r.item,...(catalog.dependencies?.(r)||r.r.map(([id])=>id))]
 const approximate=h===24&&ids.some(id=>market.get(id)?.windowStart)
 const price=id=>{
  const p=market.get(id)
  return approximate?p?.asks?.at(-24):p?.previous?.[h]
 }
 const sale=price(r.item)
 let cost=0
 if(catalog.pastCost)cost=catalog.pastCost(r,price)
 else for(const [id,n] of r.r){
  if(farmed.has(id))continue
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
  const latest=p.partialRecent?p.recent/3:p.volumes?.at(-1)??p.recent/3
  forecast=Math.round(.7*p.recent+.3*latest*3)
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
 return plan&&!plan.waiting?{...plan,estimated,forecast}:null
}
// Require both a jump and recent evidence that buyers were paying much less.
// A single clearance hour can look like a surge in the inferred sales feed.
function demandCheck(p){
 const age=p.snapshot-p.lastSoldT
 const paid=p.lastSoldP>0&&(!p.snapshot||(age>=0&&age<=10800000))?p.lastSoldP:null
 const ratio=paid?p.ask/paid:0
 const earlier=p.sold-p.recent
 const rising=p.recent>=10&&earlier>=7&&7*p.recent>=1.5*earlier
 const burst=p.volumes?.at(-1)>=10&&p.volumes.at(-1)>=2*Math.max(1,earlier/21)
 const busy=p.busyWindow&&p.recent>=10&&p.recent>=earlier/7
 const surge=!p.partialRecent&&(rising||burst||busy)
 const spike=p.trend>=50&&ratio>=1.5
 const isolated=p.recent>0&&p.volumes?.at(-1)>.9*p.recent
 const weak=spike&&(!surge||(isolated&&!busy&&ratio>=4))
 const penalty=weak?(ratio>=3 ? .50 : ratio>=2 ? .30 : .15):0
 return {paid,ratio,surge,weak,penalty}
}
function adjustScore(p,raw){
 const {penalty}=demandCheck(p)
 const value=Math.round((p.sold?raw*(1-penalty):Math.min(10,raw))*(p.confidence??1))
 return {value,raw,penalty:p.sold?penalty:0}
}
function scoreFor(profit,roi,p,speed,momentum,plan){
 if(profit==null||p.confidence===0)return {value:null}
 if(profit<=0)return {value:0}
 if(!speed||!Number.isFinite(roi)||!Number.isFinite(momentum))return {value:null}
 const cap=x=>Math.min(1,Math.max(0,x))
 // Compare non-overlapping windows and taper the bonus below 30 recent sales.
 const earlier=p.sold-p.recent
 const acceleration=!p.partialRecent&&earlier>=7&&p.recent>=10?
  cap((7*p.recent/earlier-1)/2)*cap(p.recent/30):0
 const logScale=(value,max)=>cap(Math.log1p(value)/Math.log1p(max))
 const parts=[
  10*logScale(profit/100,1000),
  10*cap(roi/100),speedBands[speed.clearance??speed.band][2],
  10*logScale(p.sold,10000),
  20*cap(momentum/100),
  30*logScale((plan?.profit||0)/100,5000),
  5*acceleration
 ].map(Math.round)
 const raw=parts.reduce((a,b)=>a+b,0)
 return {...adjustScore(p,raw),parts,plan}
}
const riskNames=['Low','Medium','High','Extreme']
function marketRisk(p,cost,prior,profit,gross){
 if(!p.ask||(!Number.isFinite(p.trend)&&!(p.coverage<24))||!p.listings||p.sold==null||(!catalog.gathering&&(cost==null||(!prior&&!(p.coverage<24)))))return null
 const {ratio,weak,surge}=demandCheck(p)
 let points=0
 const reasons=[]
 function flag(n,msg){points+=n;reasons.push(msg)}
 if(p.trend>50||p.trend< -12)flag(2,'AH price '+(p.trend>0?'up ':'down ')+Math.abs(p.trend).toFixed(1)+'% in 3h')
 if(p.avgListed24>0&&p.listed<p.avgListed24*.25)flag(2,'Supply '+Math.round(100*(1-p.listed/p.avgListed24))+'% below daily average')
 if(p.listings===1)flag(3,'Only one listing')
 else if(p.listings<5)flag(1,'Only '+p.listings+' listings')
 if(p.ask2>p.ask*1.5)flag(2,'Next ask over 50% higher')
 if(!p.sold)flag(4,'No estimated sales in available hours')
 else if(ratio>1.25)flag(2,'Current ask '+Math.round(100*(ratio-1))+'% above last inferred sale')
 else if(!p.recent)flag(1,'No estimated sales in 3h')
 if(!catalog.gathering&&prior>0&&cost>prior*1.2)flag(1,'Craft cost up '+Math.round(100*(cost/prior-1))+'% in 3h')
 const changes=(p.asks||[]).filter((v,i,a)=>i&&v>0&&a[i-1]>0&&Math.abs(v/a[i-1]-1)>.15)
 if(changes.length>=4)flag(1,'Repeated hourly price swings over 15%')
 let level=points>=9?3:points>=4?2:points>=2?1:0
 const thin=profit!=null&&profit>0&&profit<=gross*.05
 if(thin)reasons.push('Net profit is 5% or less of revenue')
 if(p.confidence<1){
  reasons.push('Reduced confidence · '+p.coverage+' hours of sales')
  level=Math.max(level,1)
 }
 if(p.recent===0||thin)level=Math.max(level,1)
 if(p.recent===0&&p.sold>0&&p.sold<=5)reasons.push('Only '+(p.observedSold??p.sold)+' estimated sold in available hours')
 if(p.listings===1||p.trend>100||(p.recent===0&&p.sold<=5))level=Math.max(level,2)
 if(weak)reasons.push('Price jump lacks matching demand at the new price')
 if(weak)level=Math.max(level,2)
 const unsupportedSpike=(weak&&ratio>=2)||(p.trend>100&&ratio>1.5&&p.listed<p.avgListed24*.25)
 if(surge&&ratio>=1.5&&p.trend>=50)reasons.push('Demand is rising, but the new price is unconfirmed')
 if(unsupportedSpike||(!p.sold&&p.listings===1))level=3
 return {level,reasons}
}
// Historical windows are aligned by elapsed hours, independent of display zone.
// A gap invalidates only that window. No future observations are used.
function forecastDemand(series,time,signals={}){
 const end=Math.floor(time/3600000),sales=new Map()
 series.t.forEach((t,i)=>{
  const h=Math.floor(t/3600000),n=series.sold?.[i]
  if(t<=time&&h>end-720&&Number.isFinite(n)&&n>=0)sales.set(h,n)
 })
 function windowAt(h){
  const v=[sales.get(h),sales.get(h+1),sales.get(h+2)]
  return v.every(Number.isFinite)?v[0]+v[1]+v[2]:null
 }
 const recent=windowAt(end-2),prior=windowAt(end-5)
 if(recent==null)return null
 const daily=[],weekly=[]
 for(let day=1;day<=30;day++){
  const n=windowAt(end+1-day*24)
  if(n==null)continue
  daily.push(n)
  if(day%7===0)weekly.push(n)
 }
 const mean=a=>a.reduce((s,v)=>s+v,0)/a.length
 // A recurring busy window needs at least two matching weekdays.
 signals.busyWindow=weekly.length>=2&&daily.length>=7&&mean(weekly)>=Math.max(10,1.5*mean(daily))
 // Project all signals into units per three hours. Bound the acceleration
 // projection to prevent one near-empty prior window dominating the forecast.
 let total=20*recent+15*sales.get(end)*3,weight=35
 if(prior!=null){total+=10*Math.max(0,Math.min(2*recent,2*recent-prior));weight+=10}
 if(daily.length){total+=30*mean(daily);weight+=30}
 if(weekly.length){total+=25*mean(weekly);weight+=25}
 return Math.round(total/weight)
}
function supplySignals(series,time){
 const end=Math.floor(time/3600000),hours=new Map()
 series.t.forEach((t,i)=>{
  const h=Math.floor(t/3600000)
  if(t<=time&&h>end-3)hours.set(h,i)
 })
 const sum=k=>{
  const v=[...hours.values()].map(i=>series[k]?.[i])
  return v.length===3&&v.every(n=>Number.isFinite(n)&&n>=0)?v.reduce((a,b)=>a+b,0):null
 }
 const value=sum('value'),sold=sum('sold')
 return {added:sum('added'),paid:sold>0&&value>0?value/sold:null}
}
function batchTarget(e,forecast){
 const p=e.p,base=Math.max(1,p.sold/8)
 const clamp=(x,min,max)=>Math.max(min,Math.min(max,x))
 // Near-ask stock and fresh listings reduce share, never consume the forecast.
 const cover=p.depth5/Math.max(1,forecast)
 const replenishment=(p.supply?.added??p.added24/8)/Math.max(1,p.recent,forecast)
 const pressure=clamp(cover/6,0,1)*.6+clamp(((replenishment||0)-1)/2,0,1)*.4
 const surge=clamp((.65*forecast+.35*p.recent)/base-1,-1,2)
 const check=demandCheck(p)
 const share=(p.confidence??1)*(check.weak ? .5 : 1)*clamp((.08+.045*surge)*(1-.36*pressure),.03,.15)
 const paid=p.supply?.paid||check.paid
 const premium=paid>0?clamp((e.sale/paid-1)*2,0,1):0
 const drop=check.weak?1-check.paid/p.ask:.05+.05*Math.max(pressure,premium)
 return {share,drop,limit:Math.min(9999,Math.floor(forecast*share/e.r.qty))}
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
  if(a.method==='Farm')return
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
const minBatchProfit=10000
function craftPlan(e,market,books,cut,budget=Infinity,forecast=e.p.forecast){
 if(!suggested(e))return null
 if(!Number.isFinite(forecast))return {waiting:true}
 const {share,drop,limit}=batchTarget(e,forecast)
 let count=0,cost=0,profit=0,stress=0
 let reason=limit?'Projected demand and competition':'Insufficient projected demand for one craft'
 const lower=Math.floor(e.sale*(1-drop)+1e-8)
 for(let n=1;n<=limit;n++){
  const order=materialOrder(e.r,n,market,books)
  if(!order.verified)return {waiting:true}
  if(order.cost==null){reason='Insufficient material supply';break}
  if(order.cost>budget){reason='Gold budget reached';break}
  const units=e.r.qty*n,gross=e.sale*units
  const net=gross-Math.floor(gross*cut/100)-order.cost
  const reduced=lower*units
  const downside=reduced-Math.floor(reduced*cut/100)-order.cost
  if(net<=profit){reason='The next craft adds no profit';break}
  if(downside<=stress){reason='The next craft loses its margin after a '+(drop*100).toFixed(1)+'% price drop';break}
  count=n;cost=order.cost;profit=net;stress=downside
 }
 // Keep economic value for scoring. Never inflate the quantity to clear 1g.
 return {count,cost,profit,reason,limit,share,drop,stress,worthwhile:profit>=minBatchProfit}
}
function compute(r,market,books,cut,blocked=false,batch=1,period=3,budget=Infinity){
 blocked=blocked||!!r.review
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
 const momentum=fixed?.rank??(p.coverage<24?0:null)
 const plan=momentum!=null&&scoreBatch({r,id:r.id,sold:p.sold,p,profit,speed,cost,sale},market,books,cut,budget)
 const score=scoreFor(profit,roi,p,speed,momentum,plan)
 return {before,change,trend:change?.rank??null,riskInfo,risk:riskInfo?.level??null,r,id:r.id,name:r.name,p,parts,cost,sale,gross,fee,profit,roi,speed,sell:speed?.hours??null,score:score.value,why:score,sold:p.observedSold??p.sold??null,estimate:parts.some(a=>a.estimate),blocked}
}

return {adjustScore,demandCheck,audit,parseMarket,quote,turnover,comparison,profitTrend,scoreBatch,scoreFor,marketRisk,forecastDemand,supplySignals,batchTarget,suggested,materialOrder,craftPlan,compute,cooldowns,speedBands,riskNames,minBatchProfit,signature}
}
const {adjustScore,demandCheck,audit,parseMarket,quote,turnover,comparison,profitTrend,scoreBatch,scoreFor,marketRisk,forecastDemand,supplySignals,batchTarget,suggested,materialOrder,craftPlan,compute,cooldowns,speedBands,riskNames,minBatchProfit,signature}=createMarketModel(catalog)
