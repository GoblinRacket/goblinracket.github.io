const windows={'1D':[24,1],'3D':[72,3],'7D':[168,3],'1M':[720,12]}
let range='7D'
function indexHours(series){
 const m=new Map()
 series.t.forEach((t,i)=>m.set(Math.floor(t/hour),{t,ask:series.ask[i]>0?series.ask[i]:null,sold:series.sold?.[i]??null,listed:series.listed?.[i]??null}))
 return m
}
// Intervals end at h. Use the closest valid ask inside that interval only.
// Material prices follow the selected snapshot. Sales keep the original bounds.
function samples(e,view=range){
 if(catalog.enchants)return enchantSamples(e,view)
 const [hours,step]=windows[view],end=Math.floor(state.time/hour)
 const out=histories.get(e.r.item)
 return Array.from({length:hours/step},(_,i)=>{
  const h=end-hours+(i+1)*step
  let selected=h
  while(selected>h-step+1 && !out?.get(selected)?.ask)selected--
  const p=out?.get(selected)?.ask?out.get(selected):null
  let cost=catalog.gathering||e.blocked||!p?null:0
  if(catalog.pastCost){
   if(cost!=null)cost=catalog.pastCost(e.r,id=>{
    const q=histories.get(id)?.get(selected)
    return q&&(q.preview||p.preview||q.t===p.t)?q.ask:null
   })
  }else for(const [id,n] of e.r.r){
   const q=histories.get(id)?.get(selected)
   if(!q||!p||(!q.preview&&!p.preview&&q.t!==p.t)){cost=null;break}
   const price=Math.min(q.ask??Infinity,catalog.vendor[id]??Infinity)
   if(!Number.isFinite(price)){cost=null;break}
   cost+=price*n
  }
  let sold=0
  for(let j=0;j<step;j++){
   const v=out?.get(h-j)?.sold
   if(!Number.isFinite(v)){sold=null;break}
   sold+=v
  }
  const ask=p?.ask??null,gross=ask*e.r.qty
  const profit=cost==null||ask==null?null:gross-Math.floor(gross*state.fee/100)-cost
  return {t:p?.t??h*hour,ask,cost:cost==null?null:cost/e.r.qty,profit:profit==null?null:profit/e.r.qty,sold}
 })
}
function auctionDepth(e){
 const p=e.p
 if(catalog.enchants||e.r.bop||!p?.ask)return ''
 const priceLevels=p.levels?.length?p.levels:p.listed===1?[[p.ask,1]]:null
 const title='<h3>Active Auctions</h3>'
 if(!priceLevels)return '<section class="auctionDepth">'+title+'<small>Price levels unavailable for this snapshot. '+num(p.listed)+' units listed.</small></section>'
 let total=0
 const peak=Math.max(...priceLevels.map(l=>l[1]))
 const rows=priceLevels.map(([price,qty],i)=>{
  total+=qty
  const jump=i&&price>=1.05*priceLevels[i-1][0]
  return '<div class="level"><span>'+money(price)+(i?'':'<em>Lowest</em>')+'</span><span>'+num(qty)+'<i style="width:'+Math.max(1,qty/peak*65)+'%"></i></span><span>'+num(total)+'</span><span'+(jump?' class="jump" title="At least 5% above the previous price level"':'')+'>'+(i?'+'+((price/p.ask-1)*100).toFixed(1)+'%':'—')+'</span></div>'
 }).join('')
 return '<section class="auctionDepth"><div class="bookTitle">'+title+'<small>'+num(total)+(p.partial?' of '+num(p.listed):'')+' units · '+priceLevels.length+' price level'+(priceLevels.length===1?'':'s')+'</small><small class="bookTime">'+snapshotLabel()+'</small></div><div class="bookGrid"><div class="level"><span>Price per unit ↑</span><span>Quantity</span><span>Cumulative qty</span><span>Above lowest</span></div>'+rows+'</div></section>'
}
function snapshotLabel(){
 return 'Snapshot · '+dateLabel(state.time,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
}

function activity(e,wide){
 const table=wide||catalog.standalone
 const chart=`<div class="chartHead"><h3>${wide?(e.r.alias||e.name):catalog.enchants?'Material Cost History':'Market Activity'}</h3>${catalog.standalone?zonePicker():''}<div class="periods">${Object.keys(windows).map(k=>`<button data-range="${k}" aria-pressed="${k===range}">${k}</button>`).join('')}</div>${wide||!catalog.standalone?'':'<button id="expand" aria-label="Expand chart" title="Expand chart"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8V3H8 M12 3H17V8 M17 12V17H12 M8 17H3V12"/></svg></button>'}</div>
 ${catalog.enchants?'<div class="metrics">Current &nbsp;'+money(e.cost)+'</div>':`<div class="metrics"><span>Currently listed <b>${num(e.p.listed)}</b></span><span>${catalog.standalone?'Est. sold (3h)':'Est. sold 3h'} <b>${num(e.p.partialRecent?null:e.p.recent)}</b></span><span>Est. sold (24h) <b>${num(e.sold)}</b></span>${catalog.standalone?'':'<span>Racket Score '+scoreBadge(e)+'</span>'}</div>`}
 ${table?'<div class="historyGrid"><div class="chartBody">':''}${catalog.standalone?'<div class="priceTitle">Lowest Buyout</div>':''}<div class="plot" tabindex="0" aria-label="Price history. Left and right select a snapshot.${catalog.enchants?'':' Down shows sales. Up shows prices.'}"></div>
 ${catalog.standalone?'':`<div class="legend"><span>● ${catalog.enchants?'Material cost':'Lowest buyout'}</span>${catalog.gathering||catalog.enchants?'':'<span title="Estimated per unit from historical lowest asks and vendor prices">◆ Est. craft cost</span>'}${catalog.enchants?'':'<span>▥ Est. sales</span>'}<small>${zonePicker()} · <span>${windows[range][1]}h</span></small></div>`}<div class="extremes"></div>${table?'</div><aside class="daily"></aside></div>':''}`
 return wide?chart+'<div class="hm standalone"></div>'+auctionDepth(e):marketHeat.wrap(e,chart)+(table?auctionDepth(e):'')
}
const gold='#ffce58',mint='#68e5b0'
const zones=[['auto','Automatic (local)'],['America/New_York','Eastern'],['America/Chicago','Central'],['America/Denver','Mountain'],['America/Los_Angeles','Pacific'],['UTC','UTC']]
const currentZone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'
let zoneChoice=saved('timeZone','auto')
if(!zones.some(([id])=>id===zoneChoice))zoneChoice='auto'
let localZone=currentZone()
const displayZone=()=>zoneChoice==='auto'?localZone:zoneChoice
const dateFormats=new Map()
function dateFormat(opts){
 const zone=displayZone(),key=zone+JSON.stringify(opts)
 if(!dateFormats.has(key))dateFormats.set(key,new Intl.DateTimeFormat('en-US',{timeZone:zone,...opts}))
 return dateFormats.get(key)
}
const dateLabel=(t,opts)=>dateFormat(opts).format(t)
const zoneLabel=t=>dateFormat({year:'numeric',timeZoneName:'short'}).formatToParts(t).find(p=>p.type==='timeZoneName').value
function zonePicker(){
 return '<label class="zone"><span></span><select aria-label="Display time zone">'+zones.map(([id,title])=>'<option value="'+id+'"'+(zoneChoice===id?' selected':'')+'>'+title+'</option>').join('')+'</select></label>'
}
function updateZoneLabels(){
 for(const el of document.querySelectorAll('.bookTime'))el.textContent=snapshotLabel()
 for(const label of document.querySelectorAll('.zone')){
  label.firstElementChild.textContent=zoneLabel(state.time||Date.now())+' ▾'
  label.title='Time zone · '+displayZone()
  label.querySelector('select').value=zoneChoice
 }
}
document.addEventListener('change',ev=>{
 if(!ev.target.matches('.zone select'))return
 zoneChoice=ev.target.value
 save('timeZone',zoneChoice)
 marketHeat.render()
 stamp()
 document.querySelectorAll('.plot').forEach(draw)
})

const shortPrice=v=>v>=10000?+(v/10000).toFixed(2)+'g':v>=100?+(v/100).toFixed(2)+'s':v+'c'
// Price and inventory are hourly observations. Sales are flows over those hours.
function demandTone(sold,listed){
 if(!Number.isFinite(sold)||!(listed>0))return ''
 return sold>listed?'strong':sold>=listed*.5?'moderate':'weak'
}
function historyGroups(points,view,dayKey){
 const per=view==='1D'?1:view==='3D'?3:0
 const groups=[]
 for(let i=points.length-1;i>=0;i--){
  const key=per?Math.floor((points.length-1-i)/per):dayKey(points[i].t)
  if(groups.at(-1)?.key!==key)groups.push({key,end:i,start:i})
  groups.at(-1).start=i
 }
 return groups.slice(0,per?24:view==='7D'?7:30)
}
function summaryOf(points){
 const values=key=>points.map(p=>p[key]).filter(Number.isFinite)
 const sum=a=>a.reduce((s,n)=>s+n,0)
 const prices=values('ask'),units=values('sold'),stock=values('listed')
 return {avg:prices.length?sum(prices)/prices.length:null,low:prices.length?Math.min(...prices):null,high:prices.length?Math.max(...prices):null,
  sold:units.length?sum(units):null,listed:stock.length?sum(stock)/stock.length:null,complete:units.length===points.length&&stock.length===points.length,
  coverage:[prices.length,units.length,stock.length]}
}
function historyTable(el,e,view,L,R,dx){
 const side=el.closest('.historyGrid')?.querySelector('.daily')
 if(!side)return
 const [hours,step]=windows[view],end=Math.floor(state.time/hour),daily=hours>72
 const source=histories.get(e.r.item)
 const costs=catalog.enchants?Array.from({length:Math.ceil(hours/24)},(_,n)=>{
  const offset=(Math.ceil(hours/24)-1-n)*24
  return enchantSamples(e,'1D',end-offset)
 }).flat():null
 const points=Array.from({length:hours+23},(_,i)=>{
  const h=end-hours-22+i
  return {...(costs?costs[i-23]:source?.get(h)),t:h===end?state.time:h*hour}
 })
 const data=points.slice(23)
 const day=t=>dateLabel(t,{month:'short',day:'numeric'})
 const clock=t=>dateLabel(t,{hour:'numeric',hour12:true})
 const groups=historyGroups(data,view,day)
 const old=side.querySelector('.periodRows')?.scrollTop||0
 const zone=zoneLabel(state.time)
 const now=day(state.time)
 const label=daily?'Day':view==='1D'?'Hour':'3h ending'
 const hint='Estimated units sold during the row period / average hourly units listed. Today and short intervals use the preceding 24 hours for color. Previous days use that day’s sales and average supply. Green above 100%, yellow 50–100%, red below 50%. Gray means insufficient data. ≈ indicates partial coverage.'
 const header='<div class="periodLine periodLabel"><span>'+label+'</span><span>Avg. '+(costs?'cost':'buyout')+'</span><span>Low</span><span>High</span>'+(costs?'':'<span tabindex="0" data-hint="'+hint+'">Est. Sold / Avg. Listed</span>')+'</div>'
 const rows=groups.map(({start,end:i},n)=>{
  const part=data.slice(start,i+1),t=data[i].t
  const current=daily&&day(t)===now
  const text=daily?(current?'Today':day(t)):(day(t)===now?'':day(t)+' · ')+clock(t)
  const a=summaryOf(part)
  const basis=current||!daily?summaryOf(points.slice(i,i+24)):a
  const tone=basis.complete?demandTone(basis.sold,basis.listed):''
  const note=day(t)+' · '+clock(t)+' '+zoneLabel(t)+' · '+a.coverage[0]+'/'+part.length+' hourly prices'+(costs?'':' · '+a.coverage[1]+' sales samples · '+a.coverage[2]+' supply samples'+(tone?' · '+tone+' demand'+(basis!==a?' (rolling 24h)':''):''))
  const value=v=>v==null?'—':v>0&&v<1?'&lt;1':fmt(Math.round(v))
  const partial=(v,n)=>v!=null&&n<part.length?'≈ '+value(v):value(v)
  const pair=costs?'':'<span><b class="'+tone+'">'+partial(a.sold,a.coverage[1])+'</b> / '+partial(a.listed,a.coverage[2])+'</span>'
  return '<div tabindex="0" class="periodLine periodRow '+(!n?'latest':'')+'" title="'+note+'"><span>'+text+'</span><span>'+money(a.avg)+'</span><span>'+money(a.low)+'</span><span>'+money(a.high)+'</span>'+pair+'</div>'
 }).join('')
 side.classList.toggle('costOnly',!!costs)
 side.innerHTML='<h3>'+(daily?'Daily ':'')+(costs?'Material Cost':'Market')+' History <small>'+zone+'</small></h3><div class="periodRows">'+header+rows+'</div>'
 side.querySelector('.periodRows').scrollTop=old
 const band=el.querySelector('.dayBand')
 side.querySelectorAll('.periodRow').forEach((row,n)=>{
  const {start,end}=groups[n]
  row.onmouseenter=row.onfocus=()=>{
   const left=Math.max(L,L+(Math.floor(start/step)-.5)*dx)
   const right=Math.min(R,L+(Math.floor(end/step)+.5)*dx)
   band.setAttribute('x',left);band.setAttribute('width',right-left)
  }
  row.onmouseleave=row.onblur=()=>band.setAttribute('width',0)
 })
}

function draw(el){
 const r=catalog.recipes.find(r=>r.id===expanded)
 if(!r||!el.clientWidth)return
 const e=computeRow(r)
 const failed=(catalog.enchants?r.r.map(([id])=>id):[r.item]).some(id=>historyErrors.has(id))
 const view=range
 const span=windows[view][1]
 const data=samples(e,view),asks=data.map(d=>d.ask).filter(Number.isFinite)
 const stats=el.parentNode.querySelector('.extremes')
 if(!asks.length){
  el.textContent=catalog.enchants?(e.blocked?'Recipe under review':r.r.some(([id])=>pending.has(id))?'Loading material prices…':'No complete material prices for this period'):histories.has(r.item)||!state.time?'No price history for this period':'Loading price history…'
  stats.textContent=''
  const side=el.closest('.historyGrid')?.querySelector('.daily')
  if(side)side.textContent='No hourly observations available.'
  return
 }
 const diff=(asks.at(-1)/asks[0]-1)*100
 const observed=data.filter(d=>Number.isFinite(d.ask))
 const pointDate=d=>dateLabel(d.t,view==='1D'?{hour:'numeric'}:{month:'short',day:'numeric'})
 const changeLabel=asks.length<2?'Change':asks.length<data.length?
  'Change ('+pointDate(observed[0])+' – '+pointDate(observed.at(-1))+')':(view==='1M'?'30D':view)+' change'
 const changeHint='First to last plotted price'+(asks.length>1?' · '+money(asks[0],false)+' → '+money(asks.at(-1),false):'')
 const dependencies=catalog.dependencies?.(r)||r.r.map(a=>a[0])
 const waiting=!e.blocked&&dependencies.some(id=>!loaded.has(id)||pending.has(id))
 const preview=!catalog.enchants&&!(loaded.get(r.item)>0)?'Hourly preview':null
 const incomplete=!catalog.gathering&&data.some(d=>d.ask!=null&&d.cost==null)&&!catalog.enchants
 const note=failed?'Showing available history · retry by reselecting range':asks.length<data.length?'Partial history · '+asks.length+'/'+data.length+' price points':preview||(!waiting&&incomplete?'Partial cost history':waiting?'Loading costs…':null)
 const costs=data.map(d=>d.cost).filter(Number.isFinite)
 stats.innerHTML=`<span>Low ${money(Math.min(...asks))}</span><span>High ${money(Math.max(...asks))}</span><span tabindex="0" data-hint="${changeHint}">${changeLabel} <b class="${tint(catalog.enchants?-diff:diff)}">${asks.length<2?'—':(diff>0?'+':'')+diff.toFixed(1)+'%'}</b></span>`+(note?'<small>'+note+'</small>':!catalog.enchants&&!catalog.gathering&&!costs.length?'<small>Cost unavailable</small>':'')
 if(catalog.standalone){
  const period=view==='1M'?'30D':view
  const field=(title,value)=>'<span>'+title+'<b>'+value+'</b></span>'
  stats.innerHTML=field(period+' Low',money(Math.min(...asks)))+field(period+' High',money(Math.max(...asks)))+
   '<span tabindex="0" data-hint="'+changeHint+'">'+(asks.length===data.length?period+' Change':'Observed change')+'<b class="'+tint(diff)+'">'+(asks.length<2?'—':(diff>0?'+':'')+diff.toFixed(1)+'%')+'</b></span>'+(note?'<small>'+note+'</small>':'')
 }else el.parentNode.querySelector('.legend small>span').textContent=span+'h'
 const W=el.clientWidth,H=el.clientHeight,L=W<420?48:65,R=W-9,T=12,B=H-(catalog.enchants?28:141),V=H-28
 const top=Math.max(...asks,...costs),bottom=Math.min(...asks,...costs)
 const raw=Math.max((top-bottom)/4,top*.01,1),unit=10**Math.floor(Math.log10(raw))
 const step=Math.ceil(raw/unit)*unit,lo=Math.floor(bottom/step)*step,hi=Math.max(lo+step*2,Math.ceil(top/step)*step)
 const dx=(R-L)/(data.length-1),x=i=>L+i*dx,y=v=>B-(v-lo)/(hi-lo)*(B-T)
 const max=Math.max(1,...data.map(d=>d.sold||0)),size=Math.min(3,dx*.29)
 const g=el.firstElementChild?.dataset.index
 let svg=''
 for(let v=lo;v<=hi;v+=step){
  svg+=`<path stroke="#293b34" d="M${L} ${y(v)}H${R}"/><text x="${L-7}" y="${y(v)+4}" text-anchor="end">${shortPrice(v)}</text>`
 }
 const ticks=catalog.standalone&&view==='3D'?(W<400?2:W<720?3:5):W<460?3:5
 for(let j=0;j<ticks;j++){
  const i=Math.round(j*(data.length-1)/(ticks-1))
  const label=dateLabel(data[i].t,view==='1D'?{hour:'numeric'}:{month:'short',day:'numeric',...(view==='3D'?{hour:'numeric'}:{})})
  svg+=`<path stroke="#22352e" d="M${x(i)} ${T}V${B}"/><text text-anchor="${j===0?'start':j===ticks-1?'end':'middle'}" x="${x(i)}" y="${H-7}">${label}</text>`
 }
 if(!catalog.enchants)svg+=`<path d="M0 ${B+14}H${W}" stroke="#36473f"/>
 <text x="0" y="${B+32}" class="sales-title">Estimated Sales Volume</text>
 <text x="${R}" text-anchor="end" y="${B+32}">${span===1?'Hourly':'Every '+span+' hours'}</text>
 <text x="${L-7}" y="${V-62}" text-anchor="end">${fmt(max)}</text><text x="${L-7}" y="${V}" text-anchor="end">0</text>`
 data.forEach((d,i)=>{
  const h=d.sold>0?Math.max(1.5,d.sold*68/max):0,w=Math.min(dx*.67,14)
  if(h)svg+=`<rect rx="1" class="volume" fill="#58A6FF" x="${x(i)-w/2}" width="${w}" height="${h}" y="${V-h}"/>`
 })
 if(data.at(-1).ask)svg+=`<path stroke="${gold}" opacity=".55" stroke-dasharray="4 4" d="M${L} ${y(data.at(-1).ask)}H${R}"/>`
 const dot=(k,i,s)=>k==='cost'?`<path fill="${mint}" d="M${x(i)} ${y(data[i][k])-s}l${s} ${s} -${s} ${s} -${s} -${s}Z"/>`:`<circle cx="${x(i)}" cy="${y(data[i][k])}" r="${s}" fill="${k==='ask'?gold:mint}"/>`
 for(const k of ['ask','cost']){
  let path='',dots=''
  data.forEach((d,i)=>{
   if(d[k]==null)return
   const X=x(i),Y=y(d[k])
   path+=data[i-1]?.[k]!=null?'H'+X+'V'+Y:'M'+X+' '+Y
   dots+=k==='ask'?dot(k,i,size):`<rect fill="${mint}" x="${X-size}" y="${Y-size}" width="${size*2}" height="${size*2}" transform="rotate(45 ${X} ${Y})"/>`
  })
  svg+=`<path fill="none" stroke="${k==='ask'?gold:mint}" stroke-width="1.65" d="${path}"/>`+dots
 }
 el.innerHTML=`<svg width="100%" height="100%"><rect class="dayBand" width="0" height="100%" fill="#6eeab51a"/>${svg}<g></g></svg><div class="tip" hidden></div>`
 historyTable(el,e,view,L,R,dx)
 const mark=el.querySelector('g'),tip=el.lastElementChild
 let index=data.length-1
 function show(i,sales=false){
  if(catalog.enchants)sales=false
  index=Math.min(data.length-1,Math.max(0,i))
  el.firstElementChild.dataset.index=index
  const d=data[index],X=x(index)
  tip.classList.toggle('sales',sales)
  if(sales){
   const end=Math.floor(state.time/hour)-(data.length-1-index)*span
   const time=h=>histories.get(r.item)?.get(h)?.t??h*hour
   const label=h=>dateLabel(time(h),{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
   mark.innerHTML=`<rect x="${X-dx*.44}" y="${V-69}" width="${dx*.88}" height="69" fill="#91ceff40"/>`
   tip.innerHTML=`<b>${label(end-span)} – ${label(end)}</b><span>Est. sold</span><strong>${d.sold==null?'Unavailable':fmt(d.sold)+(d.sold===1?' unit':' units')}</strong>`
  }else{
  mark.innerHTML=`<path stroke="#d9ddcf" stroke-dasharray="3 3" d="M${X} 0V${V}"/>`+['ask','cost'].map(k=>d[k]==null?'':dot(k,index,5)).join('')
  tip.innerHTML=`<b>${dateLabel(d.t,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})}</b>
   <span>${catalog.enchants?'Material cost':'Buyout'}</span><span>${money(d.ask)}</span>
   ${catalog.gathering||catalog.enchants?'':`<span>Est. cost${r.qty>1?' / unit':''}</span><span>${money(d.cost)}</span>
   <span>Net${r.qty>1?' / unit':' profit'}</span>${signed(d.profit)}`}`
  }
  tip.hidden=false
  tip.style.left=Math.max(0,Math.min(W-tip.offsetWidth,X>W/2?X-tip.offsetWidth-10:X+10))+'px'
 }
 el.onpointermove=el.onpointerdown=ev=>show(Math.round((ev.clientX-el.getBoundingClientRect().left-L)/dx),ev.clientY-el.getBoundingClientRect().top>B+36)
 el.onblur=el.onpointerleave=()=>{mark.innerHTML='';tip.hidden=true;delete el.firstElementChild.dataset.index}
 el.onkeydown=ev=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(ev.key))return
  ev.preventDefault()
  show(index+(ev.key==='ArrowLeft'?-1:ev.key==='ArrowRight'?1:0),ev.key==='ArrowDown'||ev.key!=='ArrowUp'&&tip.classList.contains('sales'))
 }
 if(g!=null)show(+g)
}
const observer=new ResizeObserver(entries=>entries.forEach(({target})=>draw(target)))
function syncCharts(){
 observer.disconnect()
 const r=catalog.recipes.find(r=>r.id===expanded)
 if(!r)return
 if($('large').open){
  const e=computeRow(r)
  $('wide').innerHTML=r.bop?catalog.personal(e)+'<div class="hm standalone"></div>':activity(e,true)
 }
 marketHeat.render()
 updateZoneLabels()
 document.querySelectorAll('.plot').forEach(el=>observer.observe(el))
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button')
 if(!b)return
 if(b.id==='expand'||b.hasAttribute('data-expand')){
  const heat=!!b.closest('.hm')||(!catalog.standalone&&marketHeat.showing())
  const dialog=$('large')
  dialog.showModal();syncCharts()
  dialog.scrollTop=0
  if(heat)requestAnimationFrame(()=>{
   const grid=dialog.querySelector('.hm')
   if(grid)dialog.scrollTop+=grid.getBoundingClientRect().top-dialog.getBoundingClientRect().top-36
  })
 }
 if(b.id==='shrink')$('large').close()
 if(b.hasAttribute('data-info'))explainScore(+b.dataset.info)
 if(b.dataset.range||b.hasAttribute("data-retry-history")){
  range=b.dataset.range||range
  inspect(catalog.recipes.find(r=>r.id===expanded))
  document.querySelectorAll('.chartHead [data-range]').forEach(btn=>btn.setAttribute('aria-pressed',btn.dataset.range===range))
  document.querySelectorAll('.legend small>span').forEach(s=>s.textContent=windows[range][1]+'h')
  document.querySelectorAll('.plot').forEach(draw)
 }
})
document.getElementById('large').onclose=()=>{$('wide').innerHTML='';syncCharts()}

// Shared price and time formatting for recipe and item views.
const $=id=>document.getElementById(id)
const fmt=n=>n.toLocaleString('en-US')
const missing='—'
function money(n,colored=true){
 if(n==null)return missing
 if(n!==0&&Math.abs(n)<1)return (n<0?'−':'')+(colored?'<span class="c">&lt;1c</span>':'<1c')
 const v=Math.round(Math.abs(n)),g=Math.floor(v/10000),s=Math.floor(v/100)%100,c=v%100
 const piece=(value,unit)=>!colored?fmt(value)+unit:'<span class="'+unit+'">'+fmt(value)+unit+'</span>'
 return (n<0?'−':'')+[g&&piece(g,'g'),s&&piece(s,'s'),(c||!v)?piece(c,'c'):''].filter(Boolean).join(' ')
}
function tint(v){return v==null?'':v>0?'up':v<0?'down':''}
function num(v){return v==null?missing:fmt(v)}
function stamp(){
 if(zoneChoice==='auto')localZone=currentZone()
 const el=$('stamp'),now=Date.now(),age=Math.max(0,now-state.time)
 const mins=Math.floor(age/60000)
 el.dataset.age=!state.time?'none':age>2*hour?'old':age>=hour?'late':'new'
 el.textContent=state.time?(age>2*hour?'Stale · ':'● ')+'Market updated '+(mins<60?mins+'m':Math.floor(mins/60)+'h '+mins%60+'m')+' ago':state.loading?'Loading market…':'No snapshot'
 const time=t=>dateLabel(t,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
 const next=state.time+hour
 el.dataset.hint=state.time?['Market snapshot · '+time(state.time),next>now?'Next expected around '+time(next)+' (~'+Math.ceil((next-now)/60000)+'m)':'Waiting for a newer snapshot','Market data usually refreshes hourly.'].join('\n'):'Waiting for market data'
 updateZoneLabels()
 marketHeat.markHour()
}
function speedLabel(e){
 const s=e.speed
 const [label,band]=s?speedBands[s.band]:['Unknown','']
 const info=s?.liquid?'High recent demand. Estimated daily sales are at least twice current supply. Individual sale times vary.':s?'Estimated turnover in '+band+' from recent demand and units listed within 5% of buyout. Your sale may take longer.':'Insufficient price, supply or sales data.'
 return `<span class="speed band${s?.band??4}" tabindex="0" data-hint="${info}">${label}</span>`
}

// Explanations work with a mouse, keyboard or touch, including inside dialogs.
const hint=document.createElement('div')
hint.className='hint';hint.id='hint';hint.role='tooltip';hint.hidden=true
let owner
function hideHint(){
 owner?.removeAttribute('aria-describedby')
 owner=null;hint.hidden=true
}
function showHint(el){
 if(!el)return
 hideHint()
 owner=el
 ;(el.closest('dialog')||document.body).append(hint)
 hint.textContent=el.dataset.hint
 hint.classList.toggle('decisionHint',el.id==='signal')
 if(el.id==='signal'){
  const header=document.createElement('b')
  header.textContent=el.textContent+(el.dataset.confidence?' · '+el.dataset.confidence+' confidence':'')
  hint.prepend(header)
 }
 hint.hidden=false
 el.setAttribute('aria-describedby',hint.id)
 const rect=el.getBoundingClientRect()
 hint.style.left=Math.max(8,Math.min(innerWidth-hint.offsetWidth-8,rect.left+(rect.width-hint.offsetWidth)/2))+'px'
 hint.style.top=(rect.top>hint.offsetHeight+12?rect.top-hint.offsetHeight-8:rect.bottom+8)+'px'
}
document.addEventListener('pointerover',e=>{if(e.pointerType==='mouse')showHint(e.target.closest('[data-hint]'))})
document.addEventListener('pointerout',e=>{if(owner&&!owner.contains(e.relatedTarget))hideHint()})
document.addEventListener('focusin',e=>showHint(e.target.closest('[data-hint]')))
document.addEventListener('focusout',hideHint)
document.addEventListener('pointerdown',e=>{hideHint();if(e.pointerType==='touch')showHint(e.target.closest('[data-hint]'))})
document.addEventListener('scroll',hideHint,true)
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideHint()})

