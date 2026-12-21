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
 ['Fast','under 2h',25],['Medium','2 to under 8h',15],
 ['Slow','8 to under 24h',5],['Very Slow','24h or longer',0]
]
function turnover(p,qty){
 if(![p.sold,p.recent,p.depth5].every(n=>Number.isFinite(n)&&n>=0)||!(p.ask>0))return null
 const rate=.65*p.sold/24+.35*p.recent/3
 const hours=rate?(p.depth5+qty)/rate:Infinity
 return {rate,hours,band:hours<2?0:hours<8?1:hours<24?2:3}
}
function consistency(r,market,cut){
 let gains=0
 for(let i=1;i<=24;i++){
  const price=market.get(r.item)?.asks?.at(-i)
  if(!(price>0))return null
  let cost=0
  if(catalog.pastCost){
   cost=catalog.pastCost(r,id=>market.get(id)?.asks?.at(-i))
   if(cost==null)return null
  }else for(const [id,n] of r.r){
   const ask=market.get(id)?.asks?.at(-i)
   const unit=Math.min(ask>0?ask:Infinity,catalog.vendor[id]??Infinity)
   if(!Number.isFinite(unit))return null
   cost+=unit*n
  }
  const gross=r.qty*price
  if(gross-Math.floor(gross*cut/100)>cost)gains++
 }
 return gains/24
}
function scoreFor(profit,roi,p,speed,frequency){
 if(profit==null)return {value:null}
 if(profit<=0)return {value:0}
 if(!speed||![roi,frequency,p.trend,p.listings].every(Number.isFinite))return {value:null}
 const cap=x=>Math.min(1,Math.max(0,x))
 const parts=[
  30*cap(Math.log1p(profit/1000)/Math.log(201)),
  speedBands[speed.band][2],20*cap(roi/100),
  10*cap(1-Math.abs(p.trend)/50),
  frequency>=.90?10:frequency>=.75?8:frequency>=.5?5:frequency>=.25?2:0,
  5*cap(Math.log1p(speed.rate*24)/Math.log(1001))
 ]
 let multiplier=1
 if(p.trend< -12)multiplier*=.85
 if(p.trend>50)multiplier*=.8
 if(p.listings===1)multiplier*=.75
 if(p.ask2>1.5*p.ask)multiplier*=.85
 multiplier=Math.max(.5,multiplier)
 const total=Math.round(parts.reduce((a,b)=>a+b,0)*multiplier)
 return {value:Math.min(p.sold?100:10,Math.max(1,total)),parts,multiplier}
}
function compute(r,market,books,cut,blocked=false,batch=1){
 const p=r.bop?{}:market.get(r.item)||{},parts=r.r.map(([id,n])=>(catalog.price||quote)(id,n*batch,market,books))
 const cost=!blocked&&parts.every(a=>a.total!=null)?parts.reduce((s,a)=>s+a.total,0):null
 const sale=p.ask>0?p.ask:null,gross=sale==null?null:sale*r.qty*batch
 const fee=gross==null?null:Math.floor(gross*cut/100)
 const profit=cost==null||gross==null?null:gross-fee-cost
 const roi=cost>0&&profit!=null?profit*100/cost:null
 const speed=turnover(p,r.qty)
 const score=scoreFor(profit,roi,p,speed,profit>0?consistency(r,market,cut):null)
 return {r,id:r.id,name:r.name,p,parts,cost,sale,gross,fee,profit,roi,speed,sell:speed?.hours??null,score:score.value,why:score,sold:p.sold??null,estimate:parts.some(a=>a.estimate),blocked}
}
