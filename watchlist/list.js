;(()=>{
const el=id=>document.getElementById(id),market=el('market'),safe=watchItems.escape
for(const h of houses)market.add(new Option(h.label,h.key))
market.value=selectedHouse().key
let data=null,period=24,generation=0,timer,editing
const money=(v,colored=false)=>v>0?[[10000,'g'],[100,'s'],[1,'c']].map(([n,u])=>{
 const x=Math.floor(v/n)%(n===10000?Infinity:100)
 if(!x)return ''
 return colored?`<span class="${u}">${x}${u}</span>`:x+u
}).filter(Boolean).join(' '):'—'
const hour=3600000
function saved(key){try{return JSON.parse(localStorage.getItem('gr:'+key))}catch{return null}}
const preferred=saved('timeZone')
const zone=['America/New_York','America/Chicago','America/Denver','America/Los_Angeles','UTC'].includes(preferred)?preferred:Intl.DateTimeFormat().resolvedOptions().timeZone

const formatter=new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short',day:'numeric',hour:'numeric',hourCycle:'h23'})
const clock=new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short',hour:'numeric',hour12:true})
const stamps=new Map()
function stampHour(h){
 if(!stamps.has(h))stamps.set(h,Object.fromEntries(formatter.formatToParts(h*hour).map(p=>[p.type,p.value])))
 return stamps.get(h)
}
let prices=new Map(),index=new Map(),results=new Map(),direction=-1,sort=6
const stale=()=>!data||data.offline||Date.now()-data.t>=2*hour
const hint=(title,body)=>' tabindex="0" data-heading="'+safe(title)+'" data-hint="'+safe(body)+'"'
function analyze(series,p,snapshot){
 const end=Math.floor(snapshot.t/hour),history=new Map(),week=[]
 series.t.forEach((t,i)=>{
  const h=Math.floor(t/hour),ask=series.ask[i]
  if(h>end)return
  history.set(h,{t,ask,sold:series.sold[i],listed:series.listed[i]})
  if(h>end-168&&ask>0)week.push(ask)
 })
 week.sort((a,b)=>a-b)
 const n=week.length,base=n>=84?(week[(n-1)>>1]+week[n>>1])/2:null
 const signal=marketSignal(p,history,snapshot.t,houses.find(h=>h.key===snapshot.house.key).fee,Date.now(),snapshot.offline)
 const point=h=>{
  const x=history.get(h)
  return x&&{price:x.ask,sold:x.sold,stock:x.listed}
 }
 const best=buy=>marketHeat.summarize(end,zone,point,buy,false,stampHour).best
 return {base,signal,buy:best(true),sell:best(false)}
}
let queue=[],running=0,paint
function pump(){
 while(running<4&&queue.length){
  const {id,snapshot,cache,p}=queue.shift()
  if(cache!==results)continue
  running++
  marketArchive.series(snapshot.house.key,id,snapshot.t,p).then(series=>{
   if(cache===results)cache.set(id,analyze(series,p,snapshot))
  }).catch(()=>cache.set(id,{failed:true})).finally(()=>{
   running--;pump()
   if(cache===results&&!paint)paint=setTimeout(()=>{paint=null;render()},120)
  })
 }
}
function request(id,p){
 if(!data||results.has(id))return
 results.set(id,null)
 queue.push({id,p,snapshot:data,cache:results})
}
const pct=(v,b)=>v>0&&b>0?100*(v/b-1):null
function change(d,inverse=false){
 if(d==null)return '—'
 const v=+d.toFixed(1),tone=inverse?-v:v
 return '<b class="'+(tone>0?'positive':tone<0?'negative':'')+'">'+(v>0?'+':'')+v.toFixed(1)+'%</b>'
}
function upcoming(){
 const slots=new Map(),start=Math.floor(Date.now()/hour)
 for(let h=start;h<=start+170;h++){
  const t=stampHour(h),slot=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].indexOf(t.weekday)*24+Number(t.hour)
  if(!slots.has(slot))slots.set(slot,h)
 }
 return slots
}
function next(best,slots,missing){
 let h=Infinity,rank=0
 best?.forEach((c,j)=>{const t=slots.get(c.i);if(t<h){h=t;rank=j+1}})
 if(!Number.isFinite(h))return [null,missing]
 const now=h===Math.floor(Date.now()/hour),label=clock.format(h*hour)
 return [h,'<span class="window'+(now?' current':'')+'"'+hint(label+' · '+zone.replaceAll('_',' '),'#'+rank+' on the 28-day heatmap\nBased on '+best[rank-1].n+' matching weeks')+'>'+(now?'Now':label)+'</span>']
}
const bell='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a6 6 0 0 1 12 0c0 6 3 6 3 8H3c0-2 3-2 3-8M10 21h4"/></svg>'
function target(i,ask){
 const m=i.markets?.[market.value]||{}
 const hit=!stale()&&ask>0&&(ask<=m.buy||m.sell>0&&ask>=m.sell)
 const lines=[m.buy&&'Buy at or below '+money(m.buy),m.sell&&'Sell at or above '+money(m.sell)].filter(Boolean)
 return '<button data-target="'+i.id+'" aria-label="Price targets for '+safe(i.name)+'" class="target '+(hit?'hitTarget':lines.length?'set':'')+'"'+hint(hit?'Target reached':'Price targets',lines.join('\n')||'Set buy and sell prices')+'>'+bell+'</button>'
}
const labels=['Item','AH Price','','vs. 7D Median','Sell Speed','Est. Sold (24H)','Recommendation','Next Buy','Next Sell']
const initial=k=>[0,4,7,8].includes(k)?1:-1
function controls(){
 labels[2]='Price Trend ('+period+'H)'
 for(const b of document.querySelectorAll('[data-hours]'))b.setAttribute('aria-pressed',+b.dataset.hours===period)
 el('columns').innerHTML=labels.map((label,k)=>'<th scope="col"'+(k===sort?' aria-sort="'+(direction===1?'ascending':'descending')+'"':'')+'><button data-sort="'+k+'">'+label+'</button></th>').join('')
 el('sort').innerHTML=labels.map((label,k)=>[initial(k),-initial(k)].map(d=>'<option value="'+k+','+d+'">'+label+(d===1?' ↑':' ↓')+'</option>').join('')).join('')
 el('sort').value=sort+','+direction
}
function render(){
 const list=watchItems.read()
 const slots=upcoming(),rows=[],old=stale()
 for(const i of list){

  const p=prices.get(i.id),ask=p?.ask,q=index.get(i.id)
  request(i.id,p)
  const result=results.get(i.id),base=result?.base,s=old?null:result?.signal
  const action=s?.confidence?s.action:null
  const status=old?'Waiting for a fresh market update':result?.failed?'History unavailable':!result?'Loading history':'No qualifying heatmap window'
  const missing=message=>'<span class="unavailable"'+hint('Market history',message)+'>'+(!result&&!old?'…':'—')+'</span>'
  const [bt,buy]=next(!old?result?.buy:null,slots,missing(status))
  const [st,sell]=next(!old?result?.sell:null,slots,missing(status))
  const speed=p&&turnover(p,1),band=speed?.band
  const icon=q?.icon?.startsWith('https://render.worldofwarcraft.com/')?safe(q.icon):'../assets/logo.webp'
  const trend=pct(ask,p?.previous?.[period]),delta=pct(ask,base)
  const badge=action?'<span class="tradeBadge" data-kind="'+action+'"'+hint(action+' · '+s.confidence+' confidence',s.reason)+'>'+action+'</span>':missing(s?.reason||status)
  const rank=action?(action==='Hold'?0:10)+({High:3,Medium:2,Low:1}[s.confidence]||0):null
  const cells=['<div class="watchRow">'+watchItems.button(i.id,i.name,market.value,ask)+'<a href="../item/?id='+i.id+'"><img alt="" src="'+icon+'">'+safe(i.name)+'</a>'+target(i,ask)+'</div>',
   ask?money(ask,true):data?'Unlisted':'—',change(trend),
   base?'<span'+hint('7-day median',money(Math.round(base))+' per item\nCurrent ask compared with hourly prices')+'>'+change(delta,true)+'</span>':missing(result&&!result.failed?'Too few hourly prices this week':status),
   '<span class="speed band'+(band??4)+'"'+hint('Sell speed',grHints.speed(speed))+'>'+(speed?speedBands[band][0]:'Unknown')+'</span>',
   p?.observedSold?.toLocaleString()??'—',badge,buy,sell]
  rows.push({cells,values:[i.name,ask,trend,delta,band,p?.observedSold,rank,bt,st]})
 }
 pump()
 rows.sort((a,b)=>{
  const x=a.values[sort],y=b.values[sort]
  if(x==null||y==null)return Number(x==null)-Number(y==null)
  return direction*(sort===0?x.localeCompare(y):x-y)||(sort===6?Math.abs(b.values[3])-Math.abs(a.values[3]):0)||a.values[0].localeCompare(b.values[0])
 })
 const html=rows.map(r=>'<tr>'+r.cells.map((v,k)=>'<td data-label="'+labels[k]+'">'+v+'</td>').join('')+'</tr>').join('')
 if(html!==lastHTML){
  const focus=document.activeElement
  const ref=focus.dataset?.target?'target':focus.dataset?.watch?'watch':null
  el('rows').innerHTML=html;lastHTML=html
  if(ref&&/^\d+$/.test(focus.dataset[ref]))el('rows').querySelector('[data-'+ref+'="'+focus.dataset[ref]+'"]')?.focus({preventScroll:true})
 }
 el('empty').hidden=!!rows.length
 el('empty').textContent='Search for an item above to add it to your Watchlist.'
}
let lastHTML=''
const savedPeriod=saved('watchHours')
if([3,12,24].includes(savedPeriod))period=savedPeriod
controls()

el('note').onclick=e=>{
 if(!e.target.dataset.hours)return
 period=+e.target.dataset.hours
 try{localStorage.setItem('gr:watchHours',JSON.stringify(period))}catch{}
 controls();render()
}
el('columns').onclick=e=>{
 const k=e.target.closest('button')?.dataset.sort
 if(k==null)return
 direction=sort===+k?-direction:initial(+k);sort=+k
 controls();render();el('columns').querySelector('[data-sort="'+sort+'"]').focus()
}
el('sort').onchange=e=>{[sort,direction]=e.target.value.split(',').map(Number);controls();render()}
el('rows').onclick=e=>{
 const b=e.target.closest('[data-target]')
 if(!b)return
 const i=watchItems.read().find(i=>i.id===+b.dataset.target)
 if(!i)return
 editing={id:i.id,key:market.value}
 el('title').textContent=i.name
 el('realmName').textContent=market.selectedOptions[0].text
 for(const k of ['buy','sell'])el(k).value=(i.markets?.[market.value]?.[k]||0)/10000||''
 el('targets').showModal();el('buy').focus()
}
el('cancel').onclick=()=>el('targets').close()
el('editor').onsubmit=e=>{
 e.preventDefault()
 const list=watchItems.read(),i=list.find(i=>i.id===editing.id)
 if(i){
  const info=(i.markets??={})[editing.key]??={}
  for(const k of ['buy','sell'])info[k]=Math.round(+el(k).value*10000)||null
  if(!watchItems.put(list))return
 }
 el('targets').close()
}
el('close').onclick=()=>el('about').close()
function stamp(){
 if(!data)return
 const mins=Math.max(0,Math.floor((Date.now()-data.t)/60000))
 el('stamp').textContent=(data.offline||mins>=120?'Stale · ':'')+'Market updated '+mins+'m ago'
}
const search=el('search'),menu=el('matches')
let directory=[],active=-1
const normalize=s=>s.toLowerCase().replace(/[’']/g,'').trim()
function buildDirectory(items){
 const byId=new Map(Object.values(items).map(i=>[i.id,i]))
 for(const [id,item] of index)byId.set(id,item)
 directory=[...byId.values()].filter(i=>i.name).map(i=>({id:i.id,name:i.name,term:normalize(i.name),icon:i.icon,sub:i.sub||i.cls,ask:index.get(i.id)?.o[data.f.indexOf('ask')]}))
 suggest()
}
function hide(){
 menu.hidden=true;active=-1
 search.setAttribute('aria-expanded','false')
 search.removeAttribute('aria-activedescendant')
}
function suggest(){
 const term=normalize(search.value)
 if(!term||document.activeElement!==search)return hide()
 const weight=i=>String(i.id)===term||i.term===term?0:i.term.startsWith(term)?1:2
 const found=directory.filter(i=>i.term.includes(term)||String(i.id)===term)
 found.sort((a,b)=>weight(a)-weight(b)||Number(!a.ask)-Number(!b.ask)||a.name.localeCompare(b.name))
 active=-1;search.removeAttribute('aria-activedescendant')
 menu.innerHTML=found.slice(0,30).map((i,n)=>{
  const on=watchItems.has(i.id),icon=i.icon?.startsWith('https://render.worldofwarcraft.com/')?safe(i.icon):'../assets/logo.webp'
  return '<button type="button" role="option" aria-selected="'+on+'" id="pick'+n+'" tabindex="-1" data-pick="'+i.id+'" aria-label="'+(on?'Remove ':'Favorite ')+safe(i.name)+'"><img alt="" src="'+icon+'"><span>'+safe(i.name)+'<small>'+safe(i.sub||'')+'</small></span><b>'+(i.ask?money(i.ask,true):'Unlisted')+'</b><i>'+(on?'★':'☆')+'</i></button>'
 }).join('')||'<small>'+(data?'No matching items.':'Loading items…')+'</small>'
 menu.hidden=false;search.setAttribute('aria-expanded','true')
}
function choose(button){
 const i=directory.find(x=>x.id===+button?.dataset.pick)
 if(!i)return
 search.value='';hide();watchItems.toggle(i.id,i.name,market.value,i.ask);search.focus()
}
search.oninput=search.onfocus=suggest
search.onblur=hide
menu.onmousedown=e=>e.preventDefault()
menu.onclick=e=>choose(e.target.closest('[data-pick]'))
search.onkeydown=e=>{
 if(e.key==='Escape'){hide();return}
 if(!['ArrowDown','ArrowUp','Enter'].includes(e.key))return
 if(menu.hidden)suggest()
 const choices=menu.querySelectorAll('button')
 if(menu.hidden||!choices.length)return
 e.preventDefault()
 if(e.key==='Enter'){
  const option=choices[active<0?0:active]
  if(active<0&&option.getAttribute('aria-selected')==='true')return
  choose(option);return
 }
 choices[active]?.classList.remove('active')
 active=active<0?(e.key==='ArrowDown'?0:choices.length-1):(active+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length
 choices[active].classList.add('active')
 choices[active].scrollIntoView({block:'nearest'})
 search.setAttribute('aria-activedescendant',choices[active].id)
}
document.querySelector('.clearSearch').onclick=()=>{search.value='';hide();search.focus()}
document.addEventListener('error',e=>{
 if(e.target.matches?.('#matches img,.watchRow img')&&!e.target.src.endsWith('logo.webp'))e.target.src='../assets/logo.webp'
},true)

async function load(){
 const token=++generation,key=market.value
 clearTimeout(timer)
 if(data?.house.key!==key){data=null;prices.clear();index.clear();directory=[];hide();results=new Map();queue=[];el('stamp').textContent='Loading market…';render()}
 try{
  const d=await marketArchive.market(key)
  if(token!==generation)return
  if(data?.t!==d.t||data.offline){results=new Map();queue=[];stamps.clear()}
  else for(const [id,r] of results)if(r?.failed)results.delete(id)
  data=d;index=new Map(d.items.map(i=>[i.id,i]));refreshPrices();stamp()
  buildDirectory({})
  marketArchive.catalog(key).then(items=>{if(token===generation)buildDirectory(items)}).catch(()=>{})
 }catch{
  if(token!==generation)return
  if(data)data={...data,offline:true}
  el('stamp').textContent='Market unavailable';render()
 }finally{if(token===generation)timer=setTimeout(load,marketArchive.delay())}
}
market.onchange=()=>{try{localStorage.setItem('gr:market',JSON.stringify(market.value))}catch{}load()}
function refreshPrices(){catalog.names=Object.fromEntries(watchItems.read().map(i=>[i.id,i.name]));if(data)prices=parseMarket(data);render()}
window.addEventListener('watchchange',()=>{refreshPrices();suggest()})
setInterval(()=>{stamp();render()},60000)
load()
})()
