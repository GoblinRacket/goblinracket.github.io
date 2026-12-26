const windows={'1D':[24,1],'3D':[72,3],'7D':[168,3],'1M':[720,12]}
let range='7D'
function indexHours(series){
 const m=new Map()
 series.t.forEach((t,i)=>m.set(Math.floor(t/hour),{t,ask:series.ask[i]>0?series.ask[i]:null,sold:series.sold?.[i]??null}))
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
function activity(e,wide){
 return `<div class="chartHead"><h3>${wide?(e.r.alias||e.name):catalog.enchants?'Material Cost History':'Market Activity'}</h3><div class="periods">${Object.keys(windows).map(k=>`<button data-range="${k}" aria-pressed="${k===range}">${k}</button>`).join('')}</div>${wide?'':'<button id="expand" aria-label="Expand chart" title="Expand chart"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8V3H8 M12 3H17V8 M17 12V17H12 M8 17H3V12"/></svg></button>'}</div>
 ${catalog.enchants?'<div class="metrics">Current &nbsp;'+money(e.cost)+'</div>':`<div class="metrics"><span>Listed <b>${num(e.p.listed)}</b></span><span>Est. sold 3h <b>${num(e.p.recent)}</b></span><span>Est. sold 24h <b>${num(e.sold)}</b></span>${catalog.standalone?'':'<span>Racket Score '+scoreBadge(e)+'</span>'}</div>`}
 <div class="plot" tabindex="0" aria-label="Price history. Left and right select a snapshot.${catalog.enchants?'':' Down shows sales. Up shows prices.'}"></div>
 <div class="legend"><span>● ${catalog.enchants?'Material cost':'Lowest buyout'}</span>${catalog.gathering||catalog.enchants?'':'<span title="Estimated per unit from historical lowest asks and vendor prices">◆ Est. craft cost</span>'}${catalog.enchants?'':'<span>▥ Est. sales</span>'}<small>${zonePicker()} · <span>${windows[range][1]}h</span></small></div><div class="extremes"></div>`
}
const gold='#ffce58',mint='#68e5b0'
const zones=[['auto','Automatic (local)'],['America/New_York','Eastern'],['America/Chicago','Central'],['America/Denver','Mountain'],['America/Los_Angeles','Pacific'],['UTC','UTC']]
const currentZone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'
let zoneChoice=saved('timeZone','auto')
if(!zones.some(([id])=>id===zoneChoice))zoneChoice='auto'
const displayZone=()=>zoneChoice==='auto'?currentZone():zoneChoice
const dateLabel=(t,opts)=>new Date(t).toLocaleString('en-US',{timeZone:displayZone(),...opts})
const zoneLabel=t=>new Intl.DateTimeFormat('en-US',{timeZone:displayZone(),timeZoneName:'short'}).formatToParts(t).find(p=>p.type==='timeZoneName').value
function zonePicker(){
 return '<label class="zone"><span></span><select aria-label="Display time zone">'+zones.map(([id,title])=>'<option value="'+id+'"'+(zoneChoice===id?' selected':'')+'>'+title+'</option>').join('')+'</select></label>'
}
function updateZoneLabels(){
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
 stamp()
 document.querySelectorAll('.plot').forEach(draw)
})

const shortPrice=v=>v>=10000?+(v/10000).toFixed(2)+'g':v>=100?+(v/100).toFixed(2)+'s':v+'c'
function draw(el){
 const r=catalog.recipes.find(r=>r.id===expanded)
 if(!r||!el.clientWidth)return
 const e=computeRow(r)
 const available=catalog.enchants?Math.max(24,Math.min(...r.r.map(([id])=>loaded.get(id)||24))):Math.max(24,loaded.get(r.item)||24)
 const needed=catalog.enchants?r.r.map(([id])=>id):[r.item]
 if(windows[range][0]>available&&!e.blocked){
  const failed=needed.some(id=>historyErrors.has(id)&&!pending.has(id))
  el.onpointermove=el.onpointerdown=el.onkeydown=el.onpointerleave=el.onblur=null
  el.parentNode.querySelector('.extremes').textContent=''
  el.textContent='Loading '+range+' history…'
  if(archived)el.textContent=range+' history unavailable in this snapshot. Select a shorter range.'
  else if(failed)el.innerHTML='<button type="button" data-retry-history>'+range+' history unavailable · Retry</button>'
  return
 }
 const view=range
 const span=windows[view][1]
 const data=samples(e,view),asks=data.map(d=>d.ask).filter(Number.isFinite)
 const stats=el.parentNode.querySelector('.extremes')
 if(!asks.length){
  el.textContent=catalog.enchants?(e.blocked?'Recipe under review':r.r.some(([id])=>pending.has(id))?'Loading material prices…':'No complete material prices for this period'):histories.has(r.item)||!state.time?'No price history for this period':'Loading price history…'
  stats.textContent='';return
 }
 const diff=(asks.at(-1)/asks[0]-1)*100
 const dependencies=catalog.dependencies?.(r)||r.r.map(a=>a[0])
 const waiting=!archived&&!e.blocked&&dependencies.some(id=>!loaded.has(id)||pending.has(id))
 const preview=!catalog.enchants&&!(loaded.get(r.item)>0)?'Hourly preview':null
 const incomplete=dependencies.some(id=>!(loaded.get(id)>=windows[view][0]))
 const note=preview||(!waiting&&incomplete?'Partial cost history':waiting?'Loading costs…':null)
 const costs=data.map(d=>d.cost).filter(Number.isFinite)
 stats.innerHTML=`<span>Low ${money(Math.min(...asks))}</span><span>High ${money(Math.max(...asks))}</span><span>Change <b class="${tint(catalog.enchants?-diff:diff)}">${asks.length<2?'—':(diff>0?'+':'')+diff.toFixed(1)+'%'}</b></span>`+(note?'<small>'+note+'</small>':!catalog.enchants&&!catalog.gathering&&!costs.length?'<small>Cost unavailable</small>':'')
 el.parentNode.querySelector('.legend small>span').textContent=span+'h'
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
 const ticks=W<460?3:5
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
 el.innerHTML=`<svg width="100%" height="100%">${svg}<g></g></svg><div class="tip" hidden></div>`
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
 if($('large').open)$('wide').innerHTML=activity(computeRow(r),true)
 updateZoneLabels()
 document.querySelectorAll('.plot').forEach(el=>observer.observe(el))
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('button')
 if(!b)return
 if(b.id==='expand'){$('large').showModal();syncCharts()}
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
 const el=$('stamp'),now=Date.now(),age=Math.max(0,now-state.time)
 const mins=Math.floor(age/60000)
 el.dataset.age=!state.time?'none':age>2*hour?'old':age>=hour?'late':'new'
 el.textContent=state.time?'● Market updated '+(mins<60?mins+'m':Math.floor(mins/60)+'h '+mins%60+'m')+' ago':state.loading?'Loading market…':'No snapshot'
 const time=t=>dateLabel(t,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})
 const next=state.time+hour
 el.dataset.hint=state.time?['Market snapshot · '+time(state.time),next>now?'Next expected around '+time(next)+' (~'+Math.ceil((next-now)/60000)+'m)':'Waiting for a newer snapshot','Market data usually refreshes hourly.'].join('\n'):'Waiting for market data'
 updateZoneLabels()
}
function speedLabel(e){
 const s=e.speed
 const [label,band]=s?speedBands[s.band]:['Unknown','']
 const info=s?'Estimated turnover in '+band+' from recent demand and units listed within 5% of buyout. Your sale may take longer.':'Insufficient price, supply or sales data.'
 return `<span class="speed band${s?.band??4}" tabindex="0" data-hint="${info}">${label}</span>`
}
