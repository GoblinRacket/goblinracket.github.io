// Research only. Read archived inputs up to (and including) the decision hour.
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length
function median(a){
 a=[...a].sort((x,y)=>x-y)
 return (a[a.length>>1]+a[(a.length-1)>>1])/2
}
function buyFeatures(p,history,h,forecast,fee=5){
 const keep=1-fee/100,prior=[]
 if(!p.recent||!(forecast>=1)||!(p.listed>0))return
 for(let t=h-167;t<=h;t++)prior.push(history.get(t))
 const prices=a=>a.map(x=>x?.ask).filter(x=>x>0)
 const week=prices(prior),day=prices(prior.slice(-24))
 if(day.length<12||week.length<84)return
 const daily=median(day),weekly=median(week),ref=Math.min(daily,weekly)
 const last=prior.at(-4),trend=p.ask/last?.ask-1,supply=p.listed/last?.listed-1
 if(!Number.isFinite(trend+supply)||ref*keep<p.ask*1.03||trend<-.45||supply>.35)return
 const reported=prior.filter(x=>Number.isFinite(x?.sold))
 const active=reported.filter(x=>x.sold>0).length/reported.length
 const lows=prior.slice(0,-3).flatMap((x,i)=>{
  const y=prior[i+3]
  if(!(x?.ask>0&&x.ask<=p.ask*1.1&&y?.ask>0&&Number.isFinite(y.sold)))return []
  return [+(y.ask*keep>x.ask&&y.sold>0)]
 })
 const turnover=forecast/p.listed,accel=forecast/Math.max(1,p.sold/8)
 return [1-p.ask/daily,1-p.ask/weekly,day.filter(v=>v*keep>p.ask).length/day.length,
  active,turnover,accel,trend,supply,(lows.reduce((s,v)=>s+v,0)+1)/(lows.length+4),
  week.filter(v=>v*keep>p.ask).length/week.length,p.recent,p.listed]
}
function hourFeatures(grid,rows,buy){
 const days=new Map(),hours=Array.from({length:24},()=>[]),slots=Array.from({length:168},()=>[])
 for(const x of rows){
  if(!days.has(x.day))days.set(x.day,[])
  days.get(x.day).push(x.price)
 }
 for(const [k,v] of days)days.set(k,v.length>=12?median(v):null)
 for(const x of rows){
  const ref=days.get(x.day)
  if(!ref)continue
  const edge=(buy?-1:1)*Math.log(x.price/ref)
  hours[x.i%24].push(edge)
  slots[x.i].push(edge)
 }
 const clip=x=>Math.max(-.25,Math.min(.25,x))
 const cells=grid.cells.filter(x=>x.ok).map(x=>{
  const a=slots[x.i],b=hours[x.i%24]
  const near=[...slots[(x.i+167)%168],...a,...slots[(x.i+1)%168]]
  return {i:x.i,price:buy?-x.price:x.price,activity:buy?x.stock:x.sold,
   hour:b.length>=10?mean(b.map(clip)):0,local:near.length>=5?mean(near.map(clip)):0,
   consistent:a.length>=2?mean(a.map(v=>Math.sign(v))):0,score:x.score,n:x.n}
 })
 for(const k of ['price','activity','hour','local','consistent']){
  const a=cells.map(x=>x[k]).sort((a,b)=>a-b),rank=new Map()
  for(let i=0;i<a.length;){
   let j=i+1
   while(a[i]===a[j])j++
   rank.set(a[i],(i+j)/(2*a.length))
   i=j
  }
  for(const x of cells)x[k+'Rank']=rank.get(x[k])
 }
 return cells.filter(x=>buy?x.activity>=1:x.activity>0)
}
module.exports={hourFeatures,buyFeatures}
