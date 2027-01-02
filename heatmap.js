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
 function basket(parts,at,vendor,isFarmed){
  let price=0,stock=Infinity
  for(const [id,n] of parts){
   if(isFarmed?.(id))continue
   const q=at(id),cap=vendor[id]??Infinity
   const ask=q?.ask>0?q.ask:Infinity
   if(!Number.isFinite(Math.min(cap,ask)))return null
   price+=n*Math.min(cap,ask)
   if(ask<cap)stock=Math.min(stock,q.listed==null?NaN:Math.floor(q.listed/n))
  }
  return price>0?{price,stock:Number.isFinite(stock)?stock:null}:null
 }
 function summarize(end,zone,point,buy,materials=false,stampHour){
  const formatter=stampHour?null:new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short',day:'numeric',hour:'numeric',hourCycle:'h23'})
  const weeks=[[],[],[],[]]
  const groups=Array.from({length:168},()=>new Map())
  for(let h=end-671;h<=end;h++){
   const x=point(h)
   if(!(x?.price>0))continue
   const week=Math.floor((end-h)/168)
   if(Number.isFinite(buy?x.stock:x.sold))weeks[week].push(x.price)
   const parts=stampHour?stampHour(h):Object.fromEntries(formatter.formatToParts(h*3600000).map(p=>[p.type,p.value]))
   // A repeated local hour at the fall clock change counts only once.
   groups[days.indexOf(parts.weekday)*24+Number(parts.hour)].set(parts.day,{...x,week})
  }
  const levels=weeks.map(median),recent=levels[0],prior=median(weeks.slice(1).flat())
  const covered=weeks[0].length>=84&&weeks.slice(1).every(a=>!a.length||a.length>=24)
  const normalize=materials&&covered
  const shifted=!materials&&covered&&prior>0&&Math.abs(Math.log(recent/prior))>Math.log(1.25)
  const all=[]
  const cells=groups.map((group,i)=>{
   const rows=[...group.values()].filter(x=>Number.isFinite(buy?x.stock:x.sold))
   all.push(...rows)
   const mid=k=>median(rows.map(x=>x[k]))
   const historical=mid('price')
   const price=normalize?median(rows.map(x=>x.price*recent/levels[x.week])):historical
   return {i,n:rows.length,price,historical,stock:mid('stock'),sold:mid('sold'),ok:rows.length>=3}
  })
  const eligible=cells.filter(c=>c.ok)
  // Item Buy rewards enough stock for three typical hours of demand.
  // The offline materials calculation also calls summarize with buy=true,
  // but its ingredient baskets have no sales series. Keep their stock rank.
  const hourlySales=buy&&!materials?median(eligible.map(c=>c.sold)):null
  const stockCap=hourlySales==null?null:Math.max(1,Math.ceil(3*hourlySales))
  // Rank once per metric. Ties share the midpoint of their sorted run.
  const ranks=new Map()
  function percentile(c,k){
   if(!ranks.has(k)){
    const sorted=eligible.map(r=>r[k]).sort((a,b)=>a-b),rank=new Map()
    for(let i=0,j;i<sorted.length;i=j){
     j=i+1
     while(j<sorted.length&&sorted[j]===sorted[i])j++
     rank.set(sorted[i],(i+j)/(2*sorted.length))
    }
    ranks.set(k,rank)
   }
   return ranks.get(k).get(c[k])
  }
  for(const c of eligible){
   // Keep the independent live materials badge on its frozen timing inputs.
   if(normalize)c.originalScore=.8*(1-percentile(c,'historical'))+.2*percentile(c,'stock')
   const rank=percentile(c,'price')
   if(buy){
    const supply=stockCap==null?percentile(c,'stock'):Math.min(1,c.stock/stockCap)
    c.score=.8*(1-rank)+.2*supply
   }else c.score=.6*rank+.4*percentile(c,'sold')
  }
  eligible.sort((a,b)=>b.score-a.score||(buy?a.price-b.price:b.price-a.price)||b.n-a.n)
  const best=eligible.filter(c=>buy?c.stock>=1:c.sold>0).filter(c=>c.score>.5).slice(0,3)
  const base=normalize?recent:median(all.map(x=>x.price))
  if(shifted)for(const c of eligible)c.estimate=c.price*recent/base
  return {cells,best,count:eligible.length,base,normalize,shifted,recent}
 }
 const expandIcon='<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8V3H8 M12 3H17V8 M17 12V17H12 M8 17H3V12"/></svg>'
 let lastMark
 function markHour(){
  const now=new Date()
  const current=days.indexOf(dateLabel(now,{weekday:'short'}))*24+Number(dateLabel(now,{hour:'numeric',hourCycle:'h23'}))
  const mark=current+'|'+(Date.now()-state.time>=2*hour)+'|'+!!entry?.offline
  const changed=lastMark!==undefined&&lastMark!==mark
  lastMark=mark
  if(changed&&document.querySelector('.hmSignal'))return render()
  for(const grid of document.querySelectorAll('.hmGrid')){
   grid.querySelector('[aria-current]')?.removeAttribute('aria-current')
   grid.querySelector('[data-slot="'+current+'"]')?.setAttribute('aria-current','time')
   grid.closest('.hm').querySelector('.hmNow').textContent='Now · '+clock(current)+' '+zoneLabel(now)
  }
 }
 let selection,entry,showMap,mode,picked,previousZone
 function wrap(e,chart){
  entry=e
  const key=JSON.stringify([state.key,catalog.prof,e.r.id])
  if(selection!==key){
   selection=key
   showMap=!!catalog.standalone
   mode=catalog.enchants||e.r.bop?'Buy Materials':'Sell'
   picked=null
  }
  if(catalog.standalone)return chart+'<div class="hm standalone"></div>'
  return '<div class="hmTabs"><button data-chart="activity">Market Activity</button><button data-chart="heatmap">Market Heatmap</button><button data-expand aria-label="Expand market analysis">'+expandIcon+'</button></div>'+
   '<div class="hmStack"><div class="hmChart">'+chart+'</div><div class="hm"></div></div>'
 }
 function guide(){
  let box=document.getElementById('heatGuide')
  if(!box){
   box=document.createElement('dialog')
   box.id='heatGuide'
   box.setAttribute('aria-labelledby','heatGuideTitle')
   box.innerHTML=`<form method="dialog"><button aria-label="Close guide">×</button><h2 id="heatGuideTitle">How Heatmaps Work</h2></form>
    <p>Each square compares the same weekday and hour over the last <strong>28 days</strong> in your selected time zone.</p>
    <h3>How opportunities are ranked</h3>
    <table><thead><tr><th>Mode</th><th>Price</th><th>Supply or sales</th></tr></thead><tbody>
    <tr><th scope="row">Buy</th><td><strong>80%</strong> Lower asking prices</td><td><strong>20%</strong> Enough stock for three hours of typical sales</td></tr>
    <tr><th scope="row">Buy Materials</th><td><strong>80%</strong> Lower cost per craft</td><td><strong>20%</strong> More complete sets</td></tr>
    <tr><th scope="row">Sell</th><td><strong>60%</strong> Higher asking prices</td><td><strong>40%</strong> More estimated sales</td></tr>
    </tbody></table>
    <h3>Recommendation now</h3>
    <p>The badge uses current prices. Selecting a square only changes the historical detail. Hold means wait on the selected action.</p>
    <p>Buy Materials weighs cost against the 7-day median (40%) and 24-hour median (25%), this hour’s historical rank (20%) and available sets (15%). It ignores finished-item profit.</p>
    <h3>Reading the heatmap</h3>
    <ul class="hmLegend"><li><i style="background:${colors.at(-1)}"></i>Strong</li><li><i style="background:${colors[3]}"></i>Average</li><li><i style="background:${colors[0]}"></i>Weak</li><li><i style="background:#28342f"></i>Too little data</li><li><i style="border:2px solid #ffca59"></i>Current hour</li></ul>
    <h3>What the percentages mean</h3>
    <p>On Sell, <strong>+15%</strong> means the median asking price for that hour was 15% above the 28-day median. A smaller increase can rank higher if more units typically sell.</p>
    <p>After a large market shift, Est. ask applies that historical percentage to the latest 7-day median. Hover over the estimate for the original figures. This is a reference price, not a forecast of a sale.</p>
    <p>Adjusted costs compare each ingredient set with its own week’s median cost, then apply the typical difference to the latest 7-day median.</p>
    <h3>Data reliability</h3>
    <ul><li>Each square needs data from at least three matching weeks.</li>
    <li>One set includes all ingredients for one craft. For each hour we compare buying, vendor prices and eligible subcrafts. Whole crafts include any surplus.</li>
    <li>Cancelled auctions can inflate estimated sales.</li></ul>`
   document.body.append(box)
  }
  box.showModal()
 }
 function signalBadge(a,mode){
  const badge=document.createElement('button')
  badge.type='button';badge.className='hmSignal';badge.textContent=a.action
  badge.dataset.tone=a.action==='Buy Materials'?'materials':a.tone
  badge.dataset.heading=a.action+(a.confidence?' · '+a.confidence+' confidence':'')
  badge.dataset.hint=a.reason
  badge.setAttribute('aria-label',mode+' recommendation now: '+a.action)
  return badge
 }
 function currentSignal(){
  const fee=state.fee??houses.find(h=>h.key===state.key).fee
  return marketSignal(entry.p,histories.get(entry.r.item)||new Map(),state.time,fee,Date.now(),entry.offline||!!state.message)
 }
 function render(){
  const tabs=document.querySelector('.hmTabs')
  if(tabs){
   const stack=tabs.nextElementSibling
   stack.children[0].inert=showMap
   stack.children[1].inert=!showMap
   tabs.querySelectorAll('[data-chart]').forEach(b=>{
    b.onclick=()=>{
     showMap=b.dataset.chart==='heatmap'
     render()
    }
    b.setAttribute('aria-pressed',String((b.dataset.chart==='heatmap')===showMap))
   })
  }
  if(!entry)return
  // The dialog and the compact chart share the same selection and data.
  const pass={}
  const target=document.querySelector('.activitySignal')
  if(target){
   pass.current=currentSignal()
   target.replaceChildren(signalBadge(pass.current,'Market'))
  }
  for(const host of document.querySelectorAll('.hm'))paint(host,pass)
 }
 function paint(host,pass){
  const materials=mode==='Buy Materials',buy=mode!=='Sell'
  const craftable=catalog.standalone?entry.crafts?.length:!catalog.gathering
  if(materials&&catalog.standalone&&craftable)entry.prepareCraft(entry)
  const r=materials&&entry.craft?entry.craft:entry.r
  const modes=catalog.enchants||r.bop?[]:craftable?['Buy','Buy Materials','Sell']:['Buy','Sell']
  const heading=materials?'Best time to buy materials':buy?'Best time to buy':'Best time to sell'
  const zone=displayZone()
  host.innerHTML='<div class="hmHead"><div><h3>'+heading+'<button type="button" class="hmHelp" aria-label="How Heatmaps Work" data-heading="Market heatmap" data-hint="Last 28 days in your selected time zone&#10;Open the ranking guide" aria-haspopup="dialog"><svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="10" cy="10" r="8.5"/><path d="M10 9v5" stroke-linecap="round"/><circle cx="10" cy="6" r="1" fill="currentColor" stroke="none"/></svg></button></h3></div>'+
   (modes.length?'<div class="hmModes">'+modes.map(m=>'<button aria-pressed="'+(m===mode)+'">'+m+'</button>').join('')+'</div>':'')+
   '</div>'
  host.querySelector('.hmHelp').onclick=guide
  host.querySelectorAll('.hmModes button').forEach((b,i)=>b.onclick=()=>{
   if(mode===modes[i])return
   mode=modes[i];picked=null;render()
   host.querySelectorAll('.hmModes button')[i].focus({preventScroll:true})
  })
  const ids=materials?(catalog.dependencies?.(r)||r.r.map(x=>x[0])):[r.item]
  const message=s=>host.insertAdjacentHTML('beforeend','<div class="hmEmpty">'+s+'</div>')
  if(materials&&entry.crafts?.length>1){
   const label=document.createElement('label'),select=document.createElement('select')
   label.className='hmRecipe'
   label.append('Recipe ',select)
   entry.crafts.forEach(c=>select.add(new Option(c.prof+' · '+c.name,c.id,false,c===r)))
   select.onchange=()=>{
    picked=null
    entry.prepareCraft(entry,entry.crafts[select.selectedIndex])
    render()
   }
   host.append(label)
  }
  if(materials&&entry.checking)return message('Checking recipe…')
  if(materials&&(entry.blocked||!r.r.length))return message('Material pricing unavailable for this recipe.')
  if(ids.some(id=>pending.has(id)))return message('Loading hourly history…')
  const end=Math.floor(state.time/hour)
  if(!pass.result){
   const prior=[]
   const cost=at=>catalog.materialBasket?catalog.materialBasket(r.r,at):basket(r.r,at,catalog.vendor,catalog.isFarmed)
   pass.result=summarize(end,zone,h=>{
    const at=id=>histories.get(id)?.get(h)
    if(materials){
     const q=cost(at)
     if(h<end&&h>=end-168)prior.push(q)
     return q
    }
    const q=at(r.item)
    return q&&{price:q.ask,stock:q.listed,sold:q.sold}
   },buy,materials)
   const offline=entry.offline||!!state.message
   if(offline||!state.time||Date.now()-state.time>=2*hour){
    pass.signal={action:'Insufficient data',tone:'unknown',reason:'Waiting for a fresh market update'}
   }else if(materials){
    const when=new Date()
    const slot=days.indexOf(dateLabel(when,{weekday:'short'}))*24+Number(dateLabel(when,{hour:'numeric',hourCycle:'h23'}))
    const cell=pass.result.cells[slot]
    pass.signal=materialSignal(cost(id=>state.prices.get(id)),prior,{...cell,score:cell.originalScore??cell.score})
   }else{
    const signal=pass.current||currentSignal()
    pass.signal=signal
    if((signal.action==='Sell'&&buy)||(signal.action==='Buy'&&!buy)){
     pass.signal={action:'Hold',tone:'hold',confidence:signal.confidence,
      reason:(buy?'− Current price favors sellers':'− Current price favors buyers')+'\n'+signal.reason.split('\n')[0].replace(/^[+−] /,'')}
    }
   }
  }
  const {cells,best,count,base,normalize,shifted,recent}=pass.result
  const badge=signalBadge(pass.signal,mode)
  host.querySelector('.hmHead h3').append(badge)
  const help=host.querySelector('.hmHelp')
  help.dataset.hint='Last 28 days in your selected time zone\n'+count+' / 168 hours with enough data\nOpen the ranking guide'
  if(!count)return message(ids.some(id=>historyErrors.has(id))?'History unavailable. Reopen this item to retry.':'Not enough history yet. Each hour needs data from at least three matching weeks.')
  if(previousZone!==zone){picked=null;previousZone=zone}
  const delta=c=>{
   const n=Math.round(100*(c.price/base-1))
   return (n>0?'+':'')+n+'%'
  }
  const detail=c=>{
   const adjusted=c.ok&&(normalize||shifted)
   const hint=adjusted?' tabindex="0" data-heading="Price comparison" data-hint="Historical median '+money(c.historical,false)+'&#10;7-day median '+money(recent,false)+'&#10;'+(normalize?'Adjusted cost uses each week’s median':'Market shift. Estimate uses the recent median')+'"':''
   const entries=[['Selected hour',clock(c.i)],[adjusted?(normalize?'Est. cost':'Est. ask'):materials?'Median cost':'Median ask',money(c.estimate??c.price)],
    ...(materials?[]:[['Est. sold / hr',num(c.sold)]]),[materials?'Median sets':'Median listed',num(c.stock)],
    [normalize?'vs. 7d median':'vs. 28d median',c.ok?delta(c):'—']]
   const coverage=' tabindex="0" data-heading="'+clock(c.i)+'" data-hint="'+c.n+' / 4 matching weeks'+(c.ok?'':'&#10;! At least 3 weeks needed')+'"'+(c.ok?'':' class="hmLimited" aria-label="Insufficient history"')
   return entries.map(([label,v],j)=>'<div'+(j===0?coverage:j===1?hint:'')+'><small>'+label+'</small><b>'+v+'</b></div>').join('')
  }
  const cards=best.map((c,j)=>'<button data-best="'+c.i+'"><em>#'+(j+1)+'</em> '+clock(c.i)+' <span>'+delta(c)+'</span></button>').join('')
  const hours=Array.from({length:24},(_,i)=>'<span>'+(i%12||12)+'</span>').join('')
  const grid=cells.map(c=>{
   const rank=best.indexOf(c)
   const label=clock(c.i)+(c.ok?', '+(shifted||normalize?'estimated ':'')+money(c.estimate??c.price,false)+', '+delta(c)+', '+c.n+' weeks':', insufficient data')
   return (c.i%24?'':'<b>'+days[c.i/24]+'</b>')+'<button data-slot="'+c.i+'" aria-label="'+label+'" '+'style="background:'+(c.ok?colors[Math.floor(c.score*colors.length)]:'#28342f')+'">'+(rank<0?'':rank+1)+'</button>'
  }).join('')
  host.insertAdjacentHTML('beforeend','<div class="hmPicks">'+(cards||'No strong hours in this period.')+'</div>'+
   '<div class="hmScroll"><div class="hmGrid"><div class="halfDay">AM</div><div class="halfDay">PM</div><span></span>'+hours+grid+'</div></div>'+
   '<div class="hmKey">Weaker <i></i> Stronger <span>Too little data</span><span class="hmNow">Now</span></div>'+
   '<div class="hmDetail" aria-live="polite"></div>')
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
 return {showing:()=>showMap,wrap,render,markHour,summarize,basket}
})()
