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
 ['Fast','under 2h',20],['Medium','2 to under 8h',12],
 ['Slow','8 to under 24h',5],['Very Slow','24h or longer',0]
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
// ROI is expressed as a percentage. Its difference is in percentage points.
function profitTrend(now,old,cost,oldCost){
 if(now==null||old==null||!(cost>0)||!(oldCost>0))return null
 const current=now*100/cost,previous=old*100/oldCost
 const label=now>0&&old<=0?'Newly profitable':now<0&&old>=0?'Now unprofitable':null
 return {delta:now-old,rank:current-previous,current,previous,label}
}
function scoreFor(profit,roi,p,speed,momentum){
 if(profit==null)return {value:null}
 if(profit<=0)return {value:0}
 if(!speed||!Number.isFinite(roi)||!Number.isFinite(momentum))return {value:null}
 const cap=x=>Math.min(1,Math.max(0,x))
 const parts=[
  30*cap(Math.log1p(profit/100)/Math.log(101)),
  25*cap(roi/100),speedBands[speed.band][2],
  15*cap(Math.log1p(speed.rate*24)/Math.log(1001)),
  10*cap(momentum/100)
 ].map(Math.round)
 const raw=parts.reduce((a,b)=>a+b,0)
 return {value:Math.min(p.sold?100:10,raw),parts,raw}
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
function suggested(e){
 if(cooldowns.has(e.id)||!(e.profit>0)||!e.sold||!e.p.recent||e.risk==null)return 0
 if(e.risk===3)return 1
 const qty=e.r.qty
 const n=Math.min(Math.ceil(e.sold*.02/qty),Math.ceil(e.p.recent*.1/qty))
 return e.risk===2?Math.min(5,Math.ceil(n*.1)):e.risk===1?Math.ceil(n/2):n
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
function craftPlan(e,market,books,cut,budget=Infinity){
 const target=suggested(e)
 if(!target)return null
 // Discount the demand target by supply near the current ask, relative
 // to three hours of blended demand. Never raise the risk-adjusted limit.
 const demand=e.speed.rate*3
 const limit=Math.min(9999,Math.ceil(target*demand/(demand+e.p.depth5)))
 let count=0,cost=0,profit=0,reason=e.risk===3?'Extreme risk · One trial craft':limit<target?'Nearby competition':'Demand and risk'
 for(let n=1;n<=limit;n++){
  const order=materialOrder(e.r,n,market,books)
  if(!order.verified)return {waiting:true}
  if(order.cost==null){reason='Available material supply';break}
  if(order.cost>budget){reason='Gold budget';break}
  const gross=e.sale*e.r.qty*n
  const net=gross-Math.floor(gross*cut/100)-order.cost
  if(net<=profit){reason='Next craft adds no profit';break}
  count=n;cost=order.cost;profit=net
 }
 return {count,cost,profit,reason,target,limit}
}
function compute(r,market,books,cut,blocked=false,batch=1,period=3){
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
 const score=scoreFor(profit,roi,p,speed,fixed?.rank)
 return {before,change,trend:change?.rank??null,riskInfo,risk:riskInfo?.level??null,r,id:r.id,name:r.name,p,parts,cost,sale,gross,fee,profit,roi,speed,sell:speed?.hours??null,score:score.value,why:score,sold:p.sold??null,estimate:parts.some(a=>a.estimate),blocked}
}
