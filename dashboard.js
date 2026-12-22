;(()=>{
const select=$('#realm'),age=$('#age'),api='https://auctionhouse.tk.gg/api/',hour=3600000
const compact=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2})
const read=k=>{try{return JSON.parse(localStorage.getItem('gr:'+k))}catch{return null}}
function save(k,v){try{localStorage.setItem('gr:'+k,JSON.stringify(v))}catch{}}
const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const coin=c=>[[10000,'g'],[100,'s'],[1,'c']].map(([d,u])=>{
 const n=d===10000?Math.floor(c/d):Math.floor(c/d)%100
 return n?n+'<i class="'+u+'">'+u+'</i>':''
}).filter(Boolean).join(' ')||'0c'
const delta=n=>Number.isFinite(n)?'<span class="'+(n<0?'down':'up')+'">'+(n>0?'+':'')+n.toFixed(1)+'%</span>':''
const change=(v,b)=>v!=null&&b>0?(v/b-1)*100:null
const iconFor=(id,name='')=>'<img alt="" src="'+(/^\d+\.jpg$/.test(id)?'https://render.worldofwarcraft.com/forever-us/icons/56/'+id:'assets/logo.webp')+'">'
const ids=basket.flatMap(g=>g.slice(1)),weights=basket.flatMap(([w,...items])=>items.map(()=>w/items.length))
const models=[catalog,leatherCatalog,...Object.values(tradeBooks)].map(source=>{
 const prof=source.prof||'Alchemy',book={...source,prof,useComponents:prof!=='Alchemy'}
 if(book.useComponents)book.cooldowns=source.recipes.filter(r=>r.cd).map(r=>r.id)
 return {book,model:createMarketModel(book)}
})
const targets=moverTargets(models,herbItems,gatherBooks,enchantingMaterials)
let archive={}
let generation=0,time=0,span=24,timer,prices=[],socket,ping,history=[],gmi=[],base
for(const h of houses)select.add(new Option(h.label,h.key))
select.value=selectedHouse().key
function line(values){
 const a=values.filter(Number.isFinite)
 if(a.length<2)return ''
 const low=Math.min(...a),scale=Math.max(...a)-low||1
 const points=values.map((n,i)=>n==null?'':((!i||values[i-1]==null)?'M':'L')+(i*84/(values.length-1)).toFixed(1)+' '+(30-26*(n-low)/scale).toFixed(1)).join('')
 const end=values.at(-1)
 const dot=end==null?'':'<circle cx="84" cy="'+(30-26*(end-low)/scale).toFixed(1)+'" r="1.8"/>'
 return '<svg aria-hidden="true" viewBox="-1 -1 90 36" class="'+(a.at(-1)<a[0]?'down':'up')+'"><path d="'+points+'"/><path class="glint" pathLength="100" d="'+points+'"/>'+dot+'</svg>'
}
function calcIndex(values){return basketIndex(values,weights,base)}
const labels=['Market value','Gold traded (24h)','Est. sold (24h)','Goblin Market Index']
const comparisons=['Compared with 24 hours ago.','Compared with the preceding 24 hours.','Compared with the preceding 24 hours.','24-hour change. Raid launch = 100.']
const descriptions=['Value of current listings using the median price of each item.','Estimated gold spent on completed auctions over 24 hours.','Estimated units sold over 24 hours.','Weighted price index of 18 staples. Click for details.']
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const display=(n,i)=>n==null?'—':i===3?n.toFixed(2):compact.format(i<2?n/10000:n)+(i<2?' gold':' units')
let lastValues=[],frame
function transition(values){
 cancelAnimationFrame(frame)
 const previous=lastValues
 lastValues=values
 if(reduced.matches||document.hidden)return
 const changes=[]
 document.querySelectorAll('#stats .stat b').forEach((el,i)=>{
  const from=previous[i],to=values[i]
  if(!Number.isFinite(from)||!Number.isFinite(to)||display(from,i)===display(to,i))return
  el.classList.add(to>from?'rise':'fall')
  el.setAttribute('aria-label',display(to,i))
  changes.push(t=>{el.textContent=display(from+(to-from)*t,i)})
 })
 if(!changes.length)return
 const start=performance.now()
 function tick(now){
  const t=Math.min(1,Math.max(0,(now-start)/700))
  for(const change of changes)change(1-(1-t)**3)
  if(t<1)frame=requestAnimationFrame(tick)
 }
 tick(start)
}
function stats(h){
 let values=[null,null,null,null],old,lines=[[],[],[],[]]
 if(h){
  const byId=new Map(prices.map(i=>[i.id,i])),items=ids.map(id=>byId.get(id))
  const current=items.map(i=>i?.ask)
  base=anchors[h.key]
  gmi=Array.from({length:24},(_,i)=>calcIndex(items.map(v=>v?.s?.at(i-24))))
  values=[h.value,h.traded,h.sold,calcIndex(current)]
  const k='marketHistory:'+h.key
  const row=[time,h.value,h.hours===24?h.traded:null,h.hours===24?h.sold:null]
  history=marketRows(time,initialTotals[h.key],archive[h.key],read(k),[row])
  save(k,history)
  old=priorTotals(history,time)
  if(h.hours!==24)old[1]=old[2]=null
  old[3]=calcIndex(items.map(i=>i?.open))
  lines=values.map((_,i)=>i===3?gmi:history.filter(a=>a[0]>=time-24*hour).map(a=>a[i+1]))
 }
 $('#stats').innerHTML=labels.map((name,i)=>{
  const n=values[i],value=display(n,i)
  const tag=i===3?'button':'div',trend=change(n,old?.[i])
  return '<'+tag+' class="stat" title="'+descriptions[i]+ ' '+comparisons[i]+(trend==null?' No matching snapshot available.':'')+'"><div><small>'+name+'</small><b>'+value+'</b> '+(trend==null?'<span class="waiting">—</span>':delta(trend))+'</div>'+line(lines[i])+'</'+tag+'>'
 }).join('')
 transition(values)
 $('#stats button').onclick=()=>show('<h2>Goblin Market Index</h2><p>'+ (base?'Raid launch · Dec 9, 2026 · Base 100<br>'+selectedHouse().label+' · '+new Date(base[0]).toLocaleString()+(values[3]==null?'':'<br>Since launch '+delta(values[3]-100)):'No complete raid-launch basket for this market.')+' A rise means the basket costs more. The percentage compares roughly 24 hours of lowest buyouts.</p>'+line(gmi)+'<p>Herbs 25% · Metals 20% · Consumables 20% · Enchanting 15% · Leather 10% · Cloth 10%</p><small>Nearest complete snapshot within six hours of raid launch. Three equally weighted items per group. Missing prices leave gaps. A dash means a matching snapshot is unavailable.</small>')
}
function movers(){
 for(const b of $('#spans').children)b.setAttribute('aria-pressed',parseInt(b.textContent)===span)
 const rows=[]
 for(const x of prices){
  const prior=span===24?x.open:x.s?.at(-1-span)
  if(!(prior>0&&x.ask>0&&x.sold>=100&&x.listings>=5&&Math.abs(x.ask-prior)>=1000))continue
  if(!(x.paid>=.8*x.ask&&x.paid<=1.2*x.ask&&x.when<=time&&x.when>=time-3*hour))continue
  rows.push({...x,pct:change(x.ask,prior)})
 }
 rows.sort((a,b)=>b.pct-a.pct)
 $('#movers').title='Buyout changes of at least 10s · 100+ estimated sales in 24h · 5+ listings · Last estimated sale within 3h and within 20% of buyout'
 $('#movers').innerHTML=[1,-1].map(sign=>'<div><h3 class="'+(sign>0?'up':'down')+'">'+(sign>0?'Gainers':'Losers')+'</h3>'+
 ((sign===1?rows:rows.slice().reverse()).filter(x=>x.pct*sign>0).slice(0,5).map(x=>{
 const url=moverURL(targets,x.id,span)
 return '<a class="move" href="'+url+'">'+iconFor(x.icon)+'<span>'+safe(x.name)+'</span>'+delta(x.pct)+'</a>'
 }).join('')||'<small>No qualifying items</small>')+'</div>').join('')
}
$('#spans').onclick=e=>{if(e.target.tagName==='BUTTON'){span=parseInt(e.target.textContent);movers()}}
function rank(data,house,feed){
 const ranked=[],books=new Map()
 for(const {book,model} of models){
  const market=model.parseMarket(data),key=(book.prof==='Alchemy'?'':book.prof+':')+'check'
  const pending=feed?model.audit(feed).pending:new Set(read(key)?.pending||[])
  if(book.useComponents)book.pending=pending
  let n=0
  for(const r of book.recipes){
   if(r.bop||pending.has(r.id))continue
   const x=model.compute(r,market,books,house.fee)
   if(x.profit>0)n++
   if(x.score>0)ranked.push({x,book})
  }
  const gathered=gatherBooks[book.prof.toLowerCase()]
  summaries.set(book.prof,book.prof==='Enchanting'?enchantBook.recipes.length+' enchants · '+book.recipes.length+' craftable items':gathered?gathered.items.length+' '+(book.prof==='Fishing'?'catches & more':'materials')+' · '+book.recipes.length+' recipes':'<span class="up">'+n+' profitable</span> · '+book.recipes.length+' recipes')
 }
 render()
 ranked.sort((a,b)=>b.x.score-a.x.score||b.x.profit-a.x.profit)
 $('#topRows').innerHTML=ranked.slice(0,5).map(({x,book})=>'<a class="hit" href="'+book.prof.toLowerCase().replace(' ','-')+'/'+(book.prof==='Enchanting'||gatherBooks[book.prof.toLowerCase()]?'recipes.html':'')+'?recipe='+x.id+'">'+iconFor(book.icons[x.r.item])+'<span>'+safe(x.name)+'<small>'+book.prof+'</small></span><span>'+coin(Math.round(x.profit/x.r.qty))+'</span><b>'+x.score+'</b></a>').join('')||'No ranked opportunities'
}
function stamp(){
 if(!time)return
 const m=Math.max(0,Math.floor((Date.now()-time)/60000))
 age.textContent='Market updated '+(m<60?m+'m':Math.floor(m/60)+'h '+m%60+'m')+' ago'
 age.title=new Date(time).toLocaleString()
 age.className=m>=120?'down':'up'
 age.classList.toggle('live',m<120&&socket?.readyState===1)
 age.title+=age.classList.contains('live')?' · Live updates connected':' · Hourly refresh'
}
const get=url=>fetch(api+url,{signal:AbortSignal.timeout(20000)}).then(r=>{if(!r.ok)throw Error();return r.json()})
document.addEventListener('error',e=>{if(e.target.matches?.('.board img')&&!e.target.src.endsWith('logo.webp'))e.target.src='assets/logo.webp'},true)
let recipes
function switchHouse(){
 const house=houses.find(h=>h.key===select.value),gen=++generation
 save('market',house.key)
 clearTimeout(timer);clearInterval(ping);socket?.close();socket=null;age.className=''
 time=0;prices=[];base=null;gmi=[];summaries.clear();render();stats();age.textContent='Loading market…'
 $('#topRows').textContent=$('#movers').textContent='Loading market…'
 let loading=false
 async function update(version){
  if(loading||gen!==generation)return
  loading=true
  try{
   recipes??=get('recipes').catch(()=>{recipes=null;return null})
   const d=await get('m/'+house.key+(version?'?v='+version:''))
   if(gen!==generation)return
   if(d.house.key!==house.key||d.t<time)throw Error()
   if(!d.items.length)throw Error()
   time=d.t
   const at=k=>d.f.indexOf(k),a=at('ask'),o=at('open24'),v=at('vol24'),l=at('listings')
   prices=d.items.map(i=>({id:i.id,name:i.name,icon:i.icon?.split('/').pop(),s:i.s,ask:i.o[a],open:i.o[o],sold:i.o[v],listings:i.o[l],paid:i.o[at('lastSoldP')],when:i.o[at('lastSoldT')]}))
   stamp();stats(d.house);movers()
   if(!version)loadArchive(d.house,gen)
   const feed=await recipes
   if(gen===generation)rank(d,house,feed)
  }catch(err){
   if(gen!==generation)return
   age.className='down'
   age.textContent=time?'Refresh failed · '+new Date(time).toLocaleTimeString():'Market unavailable'
   if(!time)$('#topRows').textContent=$('#movers').textContent='No market data available.'
  }finally{
   loading=false
   if(gen===generation){clearTimeout(timer);timer=setTimeout(update,hour)}
  }
 }
 update()
 if(typeof WebSocket!=='undefined'){
  try{const ws=socket=new WebSocket('wss://auctionhouse.tk.gg/api/live')
   ws.onopen=()=>{if(gen===generation){stamp();ws.send(JSON.stringify({type:'sub',key:house.key}));ping=setInterval(()=>{if(ws.readyState===1)ws.send('ping')},30000)}}
   ws.onmessage=ev=>{try{const x=JSON.parse(ev.data);if(x.type==='snapshot'&&x.key===house.key&&x.t>time)update(x.t)}catch{}}
   ws.onclose=()=>{if(gen===generation){clearInterval(ping);stamp()}}
  }catch{}
 }
}
select.onchange=switchHouse
setInterval(stamp,60000)
switchHouse()

async function loadArchive(house,gen){
 try{
  const r=await fetch('https://raw.githubusercontent.com/GoblinRacket/goblinracket.github.io/market-history/totals.json')
  if(!r.ok)return
  archive=await r.json()
  if(gen===generation&&house.snapshot===time)stats(house)
 }catch{} // Keep local and bundled snapshots when the archive is unavailable.
}
})()
