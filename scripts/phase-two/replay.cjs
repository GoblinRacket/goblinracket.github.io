// node replay.cjs ARCHIVE dev|check > replay.ndjson
const fs=require('fs'),z=require('zlib'),{hourFeatures,buyFeatures}=require('./features.cjs')
const [root,group]=process.argv.slice(2)
if(!['dev','check'].includes(group))throw Error('Choose dev or check')
const file=n=>fs.readFileSync((process.env.BASELINE||__dirname+'/../..')+'/'+n+'.js','utf8')
if(!file('release').includes("const releases=[\n  ['1.17.1'"))throw Error('Set BASELINE to v1.17.1')
const c=new Function(file('alchemy/catalog')+';return catalog')()
const m=new Function('catalog',file('alchemy/model')+';return createMarketModel(catalog)')(c)
const signal=new Function('forecastDemand',file('item/signal')+';return marketSignal')(m.forecastDemand)
const hr=3600000,zone='America/Chicago',clock=new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short',day:'numeric',hour:'numeric',hourCycle:'h23'})
const memo=new Map()
function stamp(h){
 if(!memo.has(h))memo.set(h,Object.fromEntries(clock.formatToParts(h*hr).map(p=>[p.type,p.value])))
 return memo.get(h)
}
function slot(h){const p=stamp(h);return ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(p.weekday)*24+Number(p.hour)}
const med=a=>{a=a.filter(Number.isFinite).sort((x,y)=>x-y);return (a[a.length>>1]+a[(a.length-1)>>1])/2}
const avg=a=>a.reduce((s,v)=>s+v,0)/a.length
const heat=new Function('stamp',file('heatmap').replace(/const parts=Object.fromEntries\(formatter.*/, 'const parts=stamp(h)')+';return marketHeat')(stamp)
const emit=x=>console.log(JSON.stringify(x))
let end
for(let i=0;i<16;i++){
 const d=JSON.parse(z.gunzipSync(fs.readFileSync(root+'/us-2-113/'+i+'.gz')))
 if(end&&end!==d.end)throw Error('Mixed endpoints')
 end=d.end
 for(const [key,[ask,sold,listed]] of Object.entries(d.items)){
  const id=+key
  if((Math.imul(id,2654435761)>>>31)!==(group==='dev'?0:1)||ask.filter(x=>x>0).length<480)continue
  const history=new Map()
  ask.forEach((p,j)=>{if(p>0)history.set(end-ask.length+1+j,{ask:p,listed:listed[j],sold:sold[j]})})
  const cut=end-168
  const point=h=>{const x=history.get(h);return x&&{price:x.ask,stock:x.listed,sold:x.sold}}
  for(const buy of [true,false]){
   const old=heat.summarize(cut,zone,point,buy)
   if(old.count<120||old.best.length<3)continue
   const rows=[]
   for(let h=cut-671;h<=cut;h++){
    const x=point(h)
    if(x&&Number.isFinite(buy?x.stock:x.sold))rows.push({i:slot(h),day:stamp(h).day,price:x.price})
   }
   const features=hourFeatures(old,rows,buy)
   const outcomes={}
   for(let h=cut+1;h<=end;h++){
    const x=point(h)
    if(x&&(buy?x.stock>=1:Number.isFinite(x.sold)))outcomes[slot(h)]=[x.price,x.sold]
   }
   if(Object.keys(outcomes).length<120)continue
   emit([buy?'buy':'sell',id,old.best.map(x=>x.i),features.map(x=>[x.i,x.priceRank,x.activityRank,x.hourRank,x.localRank,x.consistentRank,x.price,x.n]),outcomes])
  }
  if(!sold.some(x=>x>0))continue
  let total=0,hits=0
  for(let h=cut+1;h<=end-3;h+=3){
   const x=history.get(h),n=history.get(h+3)
   if(!x?.listed||!n||!Number.isFinite(n.sold))continue
   const v=Array.from({length:24},(_,j)=>history.get(h-23+j)?.sold)
   if(!v.every(Number.isFinite))continue
   const p={...x,coverage:24,previous:{3:history.get(h-3)?.ask},sold:v.reduce((a,b)=>a+b),recent:v.slice(-3).reduce((a,b)=>a+b)}
   const a=signal(p,history,h*hr,5,h*hr)
   if(a.action==='Insufficient data')continue
   total++
   const hit=+(n.ask*.95>p.ask&&n.sold>0)
   hits+=hit
   const features=a.action!=='Sell'&&buyFeatures(p,history,h,a.forecast)
   if(features||a.action==='Buy')emit(['trade',id,a.action==='Buy',features,h,hit,n.ask*.95-p.ask,n.sold>0,x.ask])
  }
  emit(['count',id,total,hits])
 }
 console.error('shard',i,end)
}
