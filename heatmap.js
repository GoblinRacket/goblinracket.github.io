// Four weeks of hourly observations, independent of the line chart's range.
const marketHeat=(()=>{
 const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
 const colors=['#a04d43','#a05e40','#926c3e','#8f7c43','#787e43','#547b49','#387d56','#248461','#11976d','#1caf79','#55d99a']
 const clock=i=>days[Math.floor(i/24)]+' '+(i%12||12)+(i%24<12?' AM':' PM')
 const median=values=>{
  const a=values.filter(Number.isFinite).sort((x,y)=>x-y)
  return a.length?(a[a.length>>1]+a[(a.length-1)>>1])/2:null
 }
 // Price direct purchases only. Inventory is measured in complete ingredient sets.
 function basket(parts,at,vendor){
  let price=0,stock=Infinity
  for(const [id,n] of parts){
   const q=at(id),cap=vendor[id]??Infinity
   const ask=q?.ask>0?q.ask:Infinity
   if(!Number.isFinite(Math.min(cap,ask)))return null
   price+=n*Math.min(cap,ask)
   if(ask<cap)stock=Math.min(stock,q.listed==null?NaN:Math.floor(q.listed/n))
  }
  return price>0?{price,stock:Number.isFinite(stock)?stock:null}:null
 }
 function summarize(end,zone,point,buy){
  const formatter=new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short',day:'numeric',hour:'numeric',hourCycle:'h23'})
  const groups=Array.from({length:168},()=>new Map())
  for(let h=end-671;h<=end;h++){
   const x=point(h)
   if(!(x?.price>0))continue
   const parts=Object.fromEntries(formatter.formatToParts(h*3600000).map(p=>[p.type,p.value]))
   // A repeated local hour at the fall clock change counts only once.
   groups[days.indexOf(parts.weekday)*24+Number(parts.hour)].set(parts.day,x)
  }
  const all=[]
  const cells=groups.map((group,i)=>{
   const rows=[...group.values()].filter(x=>Number.isFinite(buy?x.stock:x.sold))
   all.push(...rows)
   const mid=k=>median(rows.map(x=>x[k]))
   return {i,n:rows.length,price:mid('price'),stock:mid('stock'),sold:mid('sold'),ok:rows.length>=3}
  })
  const eligible=cells.filter(c=>c.ok)
  function percentile(c,k){
   return eligible.reduce((s,r)=>s+(r[k]<c[k]?1:r[k]===c[k] ? 0.5 : 0),0)/eligible.length
  }
  for(const c of eligible){
   const rank=percentile(c,'price')
   c.score=buy ? 0.8*(1-rank)+.2*percentile(c,'stock'):.6*rank+.4*percentile(c,'sold')
  }
  eligible.sort((a,b)=>b.score-a.score||(buy?a.price-b.price:b.price-a.price)||b.n-a.n)
  const best=eligible.filter(c=>buy?c.stock>=1:c.sold>0).filter(c=>c.score>.5).slice(0,3)
  return {cells,best,count:eligible.length,base:median(all.map(x=>x.price))}
 }
 function markHour(){
  const grid=document.querySelector('.hmGrid')
  if(!grid)return
  const now=new Date()
  const current=days.indexOf(dateLabel(now,{weekday:'short'}))*24+Number(dateLabel(now,{hour:'numeric',hourCycle:'h23'}))
  grid.querySelector('[aria-current]')?.removeAttribute('aria-current')
  grid.querySelector('[data-slot="'+current+'"]')?.setAttribute('aria-current','time')
 }
 let selection,entry,showMap,buy,picked,previousZone
 function wrap(e,chart){
  entry=e
  const key=JSON.stringify([state.key,catalog.prof,e.r.id])
  if(selection!==key){
   selection=key
   showMap=!!catalog.standalone
   buy=!!(catalog.enchants||e.r.bop)
   picked=null
  }
  if(catalog.standalone)return chart+'<div class="hm standalone"></div>'
  return '<div class="hmTabs"><button data-chart="activity" aria-pressed="'+!showMap+'">Market Activity</button><button data-chart="heatmap" aria-pressed="'+showMap+'">Market Heatmap</button></div>'+
   '<div class="hmChart" '+(showMap?'hidden':'')+'>'+chart+'</div><div class="hm" '+(showMap?'':'hidden')+'></div>'
 }
 function render(){
  const host=document.querySelector('.hm')
  if(!host||!entry)return
  const tabs=host.parentElement.querySelector('.hmTabs')
  if(tabs){
   tabs.querySelectorAll('button').forEach(b=>{
    b.onclick=()=>{
     showMap=b.dataset.chart==='heatmap'
     host.hidden=!showMap
     host.previousElementSibling.hidden=showMap
     render()
    }
    b.setAttribute('aria-pressed',String((b.dataset.chart==='heatmap')===showMap))
   })
  }
  if(!showMap)return
  const r=entry.r,materials=buy&&!catalog.gathering&&!catalog.standalone
  const mode=materials?'Buy Materials':'Buy'
  const solo=catalog.enchants||r.bop
  const heading=materials?'Best time to buy materials':buy?'Best time to buy':'Best time to sell'
  const zone=displayZone()
  const note=materials?'Cost per craft · Supply in complete sets':buy?'Lower asking prices and more stock':'Higher asking prices and stronger estimated sales'
  host.innerHTML='<div class="hmHead"><div><h3>'+heading+'</h3><small>28 days · '+zoneLabel(state.time)+' · '+note+'</small></div>'+
   (solo?'':'<div class="hmModes"><button aria-pressed="'+buy+'">'+mode+'</button><button aria-pressed="'+!buy+'">Sell</button></div>')+'</div>'
  host.querySelectorAll('.hmModes button').forEach((b,i)=>b.onclick=()=>{
   if(buy===(i===0))return
   buy=i===0;picked=null;render()
   host.querySelectorAll('.hmModes button')[i].focus({preventScroll:true})
  })
  const ids=materials?r.r.map(x=>x[0]):[r.item]
  const message=s=>host.insertAdjacentHTML('beforeend','<div class="hmEmpty">'+s+'</div>')
  if(materials&&(entry.blocked||!r.r.length))return message('Material pricing unavailable for this recipe.')
  if(ids.some(id=>pending.has(id)))return message('Loading hourly history…')
  const end=Math.floor(state.time/hour)
  const {cells,best,count,base}=summarize(end,zone,h=>{
   const at=id=>histories.get(id)?.get(h)
   if(materials)return basket(r.r,at,catalog.vendor)
   const q=at(r.item)
   return q&&{price:q.ask,stock:q.listed,sold:q.sold}
  },buy)
  if(!count)return message(ids.some(id=>historyErrors.has(id))?'History unavailable. Reopen this item to retry.':'Not enough history yet. Each hour needs data from at least three matching weeks.')
  if(previousZone!==zone){picked=null;previousZone=zone}
  const delta=c=>{
   const n=Math.round(100*(c.price/base-1))
   return (n>0?'+':'')+n+'%'
  }
  const detail=c=>{
   const entries=[['Selected hour',clock(c.i)],[materials?'Median cost':'Median ask',money(c.price)],
    ...(materials?[]:[['Est. sold / hr',num(c.sold)]]),[materials?'Median sets':'Median listed',num(c.stock)],
    ['vs. 28d median',c.ok?delta(c):'—'],['Weeks',c.n+' / 4']]
   return entries.map(([label,v])=>'<div><small>'+label+'</small><b>'+v+'</b></div>').join('')
  }
  const cards=best.map((c,j)=>'<button data-best="'+c.i+'"><em>#'+(j+1)+'</em> '+clock(c.i)+' <span>'+delta(c)+'</span></button>').join('')
  const hours=Array.from({length:24},(_,i)=>'<span>'+String(i).padStart(2,'0')+'</span>').join('')
  const grid=cells.map(c=>{
   const rank=best.indexOf(c)
   const label=clock(c.i)+(c.ok?', '+money(c.price,false)+', '+delta(c)+', '+c.n+' weeks':', insufficient data')
   return (c.i%24?'':'<b>'+days[c.i/24]+'</b>')+'<button data-slot="'+c.i+'" aria-label="'+label+'" '+'style="background:'+(c.ok?colors[Math.floor(c.score*colors.length)]:'#28342f')+'">'+(rank<0?'':rank+1)+'</button>'
  }).join('')
  host.insertAdjacentHTML('beforeend','<div class="hmPicks">'+(cards||'No strong hours in this period.')+'</div>'+
   '<div class="hmScroll"><div class="hmGrid"><span></span>'+hours+grid+'</div></div>'+
   '<div class="hmKey">Weaker <i></i> Stronger <span>Too little data</span><span>Now</span><small>'+count+' / 168 hours</small></div>'+
   '<div class="hmDetail" aria-live="polite"></div><div class="hmNote">'+
   (buy?'80% lower '+(materials?'material costs':'asking prices')+' · 20% available supply':'60% higher asking prices · 40% estimated sales')+
   '. Percentages compare '+(materials?'costs':'prices')+' with the 28-day median. At least 3 weeks per hour.'+
   (materials?' Uses direct purchases and cheaper vendor prices.':'')+'</div>')
  const out=host.querySelector('.hmDetail'),slots=host.querySelectorAll('[data-slot]')
  const picks=host.querySelectorAll('[data-best]')
  function select(i,scroll=false){
   picked=i
   for(const b of picks)b.setAttribute('aria-pressed',String(+b.dataset.best===i))
   slots.forEach((b,j)=>{b.tabIndex=i===j?0:-1;b.setAttribute('aria-pressed',String(i===j))})
   out.innerHTML=detail(cells[i])
   if(scroll){
    const scroller=host.querySelector('.hmScroll')
    scroller.scrollLeft=slots[i].offsetLeft-scroller.clientWidth/2
   }
  }
  picks.forEach(b=>b.onclick=()=>select(+b.dataset.best,true))
  slots.forEach((b,i)=>{
   b.onmouseenter=()=>{out.innerHTML=detail(cells[i])}
   b.onmouseleave=()=>{out.innerHTML=detail(cells[picked])}
   b.onclick=()=>select(i)
   b.onkeydown=ev=>{
    const d={ArrowLeft:-1,ArrowRight:1,ArrowUp:-24,ArrowDown:24}[ev.key]
    if(!d)return
    ev.preventDefault()
    if(slots[i+d]){select(i+d);slots[i+d].focus()}
   }
  })
  markHour()
  select(picked??best[0]?.i??cells.find(c=>c.ok).i,true)
 }
 return {wrap,render,markHour,summarize,basket}
})()
