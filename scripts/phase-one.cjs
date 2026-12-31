// BASELINE=/path/to/v1.17.0 node scripts/phase-one.cjs ARCHIVE dev|check
// QUICK=1 runs only release heatmaps. DETAIL=/tmp/rows.json retains paired rows.
// The top three windows win if their median beats the next week's median.
// Error is the median of item-level median absolute percentage errors at these
// windows. Release price comparisons cover shifted items and all materials.
// Inventory and sales are estimates. Past listing counts cannot verify spikes.
const fs=require('fs'),zip=require('zlib'),root=process.argv[2],part=process.argv[3]
if(!['dev','check'].includes(part))throw Error('Use dev or check')
const baseline=process.env.BASELINE||__dirname+'/..'
const file=n=>fs.readFileSync(baseline+'/'+n+'.js','utf8')
if(!file('release').includes("const releases=[\n  ['1.17.0'"))throw Error('Set BASELINE to the v1.17.0 checkout')
const read=n=>JSON.parse(zip.gunzipSync(fs.readFileSync(root+'/'+n+'.gz')))
const c=new Function(file('alchemy/catalog')+';return catalog')()
c.useComponents=true
const m=new Function('catalog',file('alchemy/model')+';return createMarketModel(catalog)')(c)
c.pending=m.audit(read('recipes')).pending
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
const live=new Function('stamp',fs.readFileSync(__dirname+'/../heatmap.js','utf8').replace(/const parts=Object.fromEntries\(formatter.*/, 'const parts=stamp(h)')+';return marketHeat')(stamp)
const samples=[],actions=[],db=new Map()
let end
const variants=process.env.QUICK?['release']:['normalize','weight','shift','both','anchor','release']
function evaluate(id,mode,point){
 const buy=mode!=='sell',cut=end-168
 const old=heat.summarize(cut,zone,point,buy)
 if(old.count<120||old.best.length<3)return
 const result=new Map(),vals=[]
 for(let h=cut+1;h<=end;h++){
  const x=point(h)
  if(x?.price>0&&(buy?x.stock>=1:Number.isFinite(x.sold))){result.set(slot(h),x);vals.push(x.price)}
 }
 if(vals.length<120)return
 const ref=med(vals)
 const groups=Array.from({length:168},()=>[]),weeks=[[],[],[],[]]
 for(let h=cut;h>cut-672;h--){
  const x=point(h),w=Math.floor((cut-h)/168)
  if(x?.price>0&&Number.isFinite(buy?x.stock:x.sold)){
   groups[slot(h)].push([x.price,w]);weeks[w].push(x.price)
  }
 }
 const bases=weeks.map(med),shift=Math.abs(Math.log(bases[0]/med(weeks.slice(1).flat())))>Math.log(1.25)
 function grade(best){
  const prices=best.map(x=>result.get(x.i)?.price)
  if(prices.length!==3||prices.some(x=>!x))return null
  const money=(buy?1:-.95)*(ref-med(prices))
  return [+(money>0),money,med(best.map((x,j)=>Math.abs(x.price/prices[j]-1))),avg(best.map(x=>+(result.get(x.i).sold>0)))]
 }
 const before=grade(old.best)
 for(const kind of variants){
  if(kind==='release'){
   const test=live.summarize(cut,zone,point,buy,mode==='materials')
   const after=grade(test.best.map(x=>({...x,price:x.estimate??x.price})))
   samples.push({id,mode,kind,shift:test.shifted,before,after})
   continue
  }
  if(kind==='anchor'){
   const after=grade(old.best.map(x=>({...x,price:shift?x.price*bases[0]/old.base:x.price})))
   samples.push({id,mode,kind,shift,before,after})
   continue
  }
  const norm=kind==='normalize'||kind==='both'||kind==='shift'&&shift
  const wt=kind==='weight'||kind==='both'
  const rows=old.cells.filter(x=>x.ok).map(x=>{
   const prices=groups[x.i].map(([p,w])=>[norm?p*bases[0]/bases[w]:p,[50,30,15,5][w]])
   const price=wt?Math.exp(prices.reduce((a,[p,k])=>a+Math.log(p)*k,0)/prices.reduce((a,[p,k])=>a+k,0)):med(prices.map(a=>a[0]))
   return {...x,price}
  })
  const ranks={}
  for(const k of ['price',buy?'stock':'sold']){
   const arr=rows.map(x=>x[k]).sort((a,b)=>a-b),map=ranks[k]=new Map()
   for(let j=0;j<arr.length;){
    let l=j+1
    while(l<arr.length&&arr[j]===arr[l])l++
    map.set(arr[j],(j+l)/2/arr.length)
    j=l
   }
  }
  const rank=(x,k)=>ranks[k].get(x[k])
  for(const x of rows)x.score=buy?.8*(1-rank(x,'price'))+.2*rank(x,'stock'):.6*rank(x,'price')+.4*rank(x,'sold')
  const best=rows.filter(x=>x.score>.5&&(buy?x.stock>=1:x.sold>0)).sort((a,b)=>b.score-a.score||(buy?a.price-b.price:b.price-a.price)||b.n-a.n).slice(0,3)
  const after=grade(best)
  samples.push({id,mode,kind,shift,before,after})
 }
}
const raw=file('item/signal')
let forecast
const models=[raw,raw.replace('recent*.80','recent*.90'),raw.replace('base*1.03','base*1.01').replace('recent*1.02','recent*1.01')].map(src=>new Function('forecastDemand',src+';return marketSignal')((s,t)=>forecast??=m.forecastDemand(s,t)))
function trades(id,point){
 const history=new Map()
 for(let h=end-719;h<=end;h++){
  const x=point(h)
  if(x)history.set(h,{ask:x.price,listed:x.stock,sold:x.sold})
 }
 for(let h=end-167;h<=end-3;h+=3){
  const x=history.get(h),next=history.get(h+3)
  if(!x?.ask||!next?.ask||!Number.isFinite(next.sold)||!(x.listed>0))continue
  const v=Array.from({length:24},(_,i)=>history.get(h-23+i)?.sold)
  if(!v.every(Number.isFinite))continue
  const p={...x,coverage:24,previous:{3:history.get(h-3)?.ask},sold:v.reduce((a,b)=>a+b),recent:v.slice(-3).reduce((a,b)=>a+b)}
  forecast=null
  const labels=models.map(fn=>fn(p,history,h*hr,5,h*hr).action)
  if(labels[0]==='Insufficient data')continue
  actions.push({id,labels,gain:[next.ask*.95-x.ask,(x.ask-next.ask)*.95,0],hit:[+(next.ask*.95>x.ask&&next.sold>0),+(x.ask>=next.ask),+(Math.abs(next.ask/x.ask-1)<=.05)]})
 }
}
const selected=id=>(Math.imul(id,2654435761)>>>31)===(part==='dev'?0:1)
for(let i=0;i<16;i++){
 const d=read('us-2-113/'+i)
 if(end&&end!==d.end)throw Error('unmatched snapshot')
 end=d.end
 for(const [key,[ask,sold,listed]] of Object.entries(d.items)){
  const id=+key
  const point=h=>{const j=h-end+ask.length-1;return ask[j]>0?{price:ask[j],sold:sold[j],stock:listed[j]}:null}
  if(c.names[id])db.set(id,point)
  if(!selected(id)||ask.filter(x=>x>0).length<480)continue
  evaluate(id,'buy',point);evaluate(id,'sell',point)
  if(!process.env.QUICK&&sold.filter(x=>x>0).length>=3)trades(id,point)
 }
 console.error('shard',i)
}
for(const r of c.recipes.filter(r=>selected(r.id)&&!c.pending.has(r.id)&&!r.bop&&!r.review&&!m.cooldowns.has(r.id))){
 evaluate(r.id,'materials',h=>{
  if(h<=end-720)return null
  return c.materialBasket(r.r,id=>{const x=db.get(id)?.(h);return x&&{ask:x.price,listed:x.stock}})
 })
}
console.log(new Date(end*hr),part,actions.length,'replayed signals')
if(process.env.DETAIL)fs.writeFileSync(process.env.DETAIL,JSON.stringify({end,samples,actions}))
// Score each eligible item once per mode. Paired uncertainty is across items,
// not across independent weeks or servers.
const summary=[]
for(const mode of ['buy','sell','materials']){
 for(const kind of variants){
  const pool=samples.filter(r=>r.kind===kind&&r.mode===mode&&(kind!=='anchor'||r.shift))
  const paired=pool.filter(r=>r.before&&r.after)
  if(!paired.length)continue
  const delta=paired.map(r=>r.after[0]-r.before[0]),n=paired.length,avgDelta=avg(delta)
  const margin=1.96*Math.sqrt(avg(delta.map(x=>(x-avgDelta)**2))/(n-1))
  const pct=x=>+(x*100).toFixed(2)
  const affected=paired.filter(r=>kind!=='release'||mode==='materials'||r.shift)
  const row={mode,kind,n,priceN:affected.length,deltaPP:pct(avgDelta),marginPP:pct(margin)}
  for(const key of ['before','after']){
   row[key+'Coverage']=pool.filter(r=>r[key]).length
   row[key+'Hit']=pct(avg(paired.map(r=>r[key][0])))
   row[key+'Error']=pct(med(affected.map(r=>r[key][2])))
   row[key+'Copper']=med(paired.map(r=>r[key][1]))
  }
  summary.push(row)
 }
}
console.table(summary)
const signals=[]
for(const [i,action] of ['Buy','Sell','Hold'].entries()){
 for(const [j,change] of ['baseline','relax buy','relax sell'].entries()){
  const rows=actions.filter(x=>x.labels[j]===action)
  signals.push({action,change,n:rows.length,hitPct:+(100*avg(rows.map(r=>r.hit[i]))).toFixed(2),medianCopper:med(rows.map(r=>r.gain[i]))})
 }
}
if(actions.length)console.table(signals)
