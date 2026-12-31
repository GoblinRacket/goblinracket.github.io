;(()=>{
const select=$('#realm'),age=$('#age'),hour=3600000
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
 const prof=source.prof||'Alchemy',book={...source,prof,useComponents:true}
 if(prof!=='Alchemy')book.cooldowns=source.recipes.filter(r=>r.cd).map(r=>r.id)
 return {book,model:createMarketModel(book)}
})
let archive={}
let generation=0,time=0,span=24,timer,prices=[],offline=false,history=[],gmi=[],base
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
  save(k,history.slice(-52))
  old=priorTotals(history,time)
  if(h.hours!==24)old[1]=old[2]=null
  old[3]=calcIndex(items.map(i=>i?.open))
  lines=values.map((_,i)=>i===3?gmi:history.filter(a=>a[0]>=time-24*hour).map(a=>a[i+1]))
 }
 const captions=labels.map((name,i)=>(i===1||i===2)&&h?.hours<24?name.replace('24h',h.hours+'h of 24h'):name)
 const trends=values.map((n,i)=>{
  const pct=change(n,old?.[i])
  if(!Number.isFinite(pct))return '<span class="waiting">—</span>'
  return delta(pct)
 })
 $('#stats').innerHTML=captions.map((name,i)=>{
  const prior=i<3&&priorSample(history,time,i+1)
  const compare=prior&&old?.[i]?' Compared with '+Number(((time-prior[0])/hour).toFixed(1))+' hours ago.':old?.[i]?' '+comparisons[i]:' No matching snapshot available.'
  return '<button '+(h?'':'disabled')+' class="stat" aria-haspopup="dialog" title="'+descriptions[i]+compare+'"><div><small>'+name+'</small><b>'+display(values[i],i)+'</b> '+trends[i]+'</div>'+line(lines[i])+'</button>'
 }).join('')
 transition(values)
 document.querySelectorAll('#stats button').forEach((button,index)=>{
  button.onclick=()=>marketInsights.open({index,title:captions[index],value:values[index],trend:trends[index],house:selectedHouse(),time,history,gmi,base})
 })
}
let rankings=[],changes=[],directory=[],active=-1
const trade=$('#trade'),menu=$('#matches'),panel=$('#listView')
const imageURL=src=>/^https:\/\/render\.worldofwarcraft\.com\//.test(src)?safe(src):'assets/logo.webp'
const quality={EPIC:'#d590ff',RARE:'#74b6ff',UNCOMMON:'#83e581',LEGENDARY:'#ffa74e',POOR:'#a6aead'}
const normalized=v=>String(v).toLowerCase().replace(/[^a-z0-9]/g,'')
function hideMenu(){
 menu.hidden=true;active=-1;q.setAttribute('aria-expanded','false');q.removeAttribute('aria-activedescendant')
}
function suggest(){
 const term=normalized(q.value)
 hideMenu()
 if(!term||document.activeElement!==q)return
 const rows=directory.filter(i=>i.key.includes(term)||String(i.id)===term)
 const weight=i=>String(i.id)===term?0:i.key===term?1:i.key.startsWith(term)?2:3
 rows.sort((a,b)=>weight(a)-weight(b)||Number(!a.ask)-Number(!b.ask)||a.name.localeCompare(b.name))
 const options=rows.slice(0,30).map(i=>'<a href="item/?id='+i.id+'"><img alt="" src="'+imageURL(i.icon)+'"><span style="color:'+(quality[i.q]||'#eee')+'">'+safe(i.name)+'<small>'+safe([i.q,i.sub||i.cls].filter(Boolean).join(' · '))+'</small></span><b>'+(i.ask>0?coin(i.ask):'Unlisted')+'</b></a>')
 for(const j of jobs){
  const path=j[0].toLowerCase().replace(' ','-')+'/'
  if(normalized(j[0]).includes(term))options.unshift('<a href="'+path+'">'+pic(j)+'<span>'+j[0]+'</span><small>Profession ↗</small></a>')
  else{
   const hit=j[4].find(matches)
   if(hit)options.push('<a href="'+path+(hit[2]==='materials'?'materials.html':hit[2]?'recipes.html':j[0]==='Enchanting'?'enchants.html':'')+'?q='+encodeURIComponent(query())+'">'+pic(j)+'<span>'+j[0]+'<small>'+safe(hit[0])+'</small></span><small>Recipes ↗</small></a>')
  }
 }
 if(rows.length>30)options.push('<small>Showing 30 of '+rows.length+' items · Type more to narrow results</small>')
 menu.innerHTML=options.join('')||'<small>'+(directory.length?'No matches':'Item catalog unavailable or loading…')+'</small>'
 Array.from(menu.children).forEach((a,i)=>{a.id='result'+i;a.setAttribute('role','option');a.tabIndex=-1})
 menu.scrollTop=0;menu.hidden=false;q.setAttribute('aria-expanded','true')
}
q.addEventListener('input',suggest)
q.addEventListener('focus',suggest)
q.addEventListener('click',suggest)
$('.clearSearch').addEventListener('click',hideMenu)
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.search'))hideMenu()})
document.addEventListener('focusin',e=>{if(!e.target.closest('.search'))hideMenu()})
q.addEventListener('keydown',e=>{
 const choices=menu.querySelectorAll('a')
 if(e.key==='Escape')hideMenu()
 if(menu.hidden||!choices.length)return
 if(e.key==='Enter'){e.preventDefault();e.stopPropagation();choices[Math.max(0,active)].click();return}
 if(!['ArrowDown','ArrowUp'].includes(e.key))return
 e.preventDefault()
 active=(active<0?(e.key==='ArrowDown'?0:choices.length-1):(active+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length)
 choices.forEach((a,i)=>a.setAttribute('aria-selected',i===active))
 q.setAttribute('aria-activedescendant',choices[active].id);choices[active].scrollIntoView({block:'nearest'})
})
function showWatchList(){
 const box=$('#watchList'),items=read('watchList')||[]
 box.hidden=!items.length
 const byId=new Map(prices.map(i=>[i.id,i]))
 box.innerHTML='<h2><a href="watchlist/">Watchlist · '+items.length+' →</a></h2><div>'+items.slice(0,8).map(i=>{
  const x=byId.get(i.id)
  return '<a href="item/?id='+Number(i.id)+'">'+safe(i.name)+' <b>'+(x?.ask>0?coin(x.ask):prices.length?'Unlisted':'—')+'</b></a>'
 }).join('')+'</div>'
}
window.addEventListener('pageshow',showWatchList)
window.addEventListener('watchchange',showWatchList)
function indexItems(savedItems={}){
 showWatchList()
 const items=new Map(Object.values(savedItems).map(i=>[i.id,i]))
 for(const i of prices)items.set(i.id,i)
 directory=[...items.values()].filter(i=>i.name).map(i=>({...i,key:normalized(i.name)}))
 suggest()
}
for(const {book} of [...models].sort((a,b)=>a.book.prof.localeCompare(b.book.prof)))trade.add(new Option(book.prof,book.prof))
const riskLabels=['Low','Medium','High','Extreme']
const speedLabels=['Fast','Medium','Slow','Very Slow']
function racket({x,book}){
 const url=book.prof.toLowerCase().replace(' ','-')+'/'+(book.prof==='Enchanting'||gatherBooks[book.prof.toLowerCase()]?'recipes.html':'')+'?recipe='+x.id
 const band=x.speed?.band
 return '<div class="watchRow">'+watchItems.button(x.r.item,x.name,select.value,x.sale)+'<a class="hit" href="'+url+'" title="'+safe(x.name)+'">'+iconFor(book.icons[x.r.item])+'<span>'+safe(x.name)+'<small>'+book.prof+'</small></span><span>'+coin(Math.round(x.profit/x.r.qty))+'</span><em class="tone'+band+'">'+(speedLabels[band]||'—')+'</em><b>'+x.score+'</b><em class="tone'+x.risk+'">'+(riskLabels[x.risk]||'—')+'</em></a></div>'
}
function move(x){
 return '<div class="watchRow">'+watchItems.button(x.id,x.name,select.value,x.ask)+'<a class="move" href="'+moverURL(x.id)+'" title="'+safe(x.name)+'"><img alt="" src="'+imageURL(x.icon)+'"><span>'+safe(x.name)+'</span>'+delta(x.pct)+'</a></div>'
}
const filtered=()=>rankings.filter(r=>!trade.value||r.book.prof===trade.value)
function rankView(){
 $('#topRows').innerHTML=filtered().slice(0,15).map(racket).join('')||'No ranked opportunities'
 $('#topRows').scrollTop=0
 if(panel.open)fullView()
}
trade.onchange=rankView
function moverView(rows,limit){
 return [1,-1].map(sign=>'<div><h3 class="'+(sign>0?'up':'down')+'">'+(sign>0?'Gainers':'Losers')+'</h3><div class="moves">'+
 ((sign===1?rows:rows.slice().reverse()).filter(x=>x.pct*sign>0).slice(0,limit).map(move).join('')||'<small>No qualifying items</small>')+'</div></div>').join('')
}
function fullView(){
 const rack=panel.dataset.type==='rackets',match=name=>normalized(name).includes(normalized($('#fullSearch').value))
 $('#fullRows').innerHTML=rack?$('.hitHeading').outerHTML+(filtered().filter(r=>match(r.x.name)).map(racket).join('')||'No matching opportunities'):moverView(changes.filter(x=>match(x.name)),Infinity)
 $('#fullRows').scrollTop=0
}
for(const button of document.querySelectorAll('.seeAll'))button.onclick=()=>{
 panel.dataset.type=button.dataset.all
 const rack=panel.dataset.type==='rackets'
 panel.querySelector('h2').textContent=rack?'Top Rackets':'Market Movers'
 $('#fullTools').innerHTML='<input id="fullSearch" type="search" placeholder="Filter items…" aria-label="Filter items">'
 const filter=(rack?trade:$('#spans')).cloneNode(true)
 filter.removeAttribute('id')
 if(rack){filter.value=trade.value;filter.onchange=()=>{trade.value=filter.value;rankView()}}
 else filter.onclick=e=>{if(e.target.tagName==='BUTTON'){span=parseInt(e.target.textContent);movers();for(const b of filter.children)b.setAttribute('aria-pressed',b===e.target)}}
 $('#fullTools').append(filter)
 $('#fullSearch').oninput=fullView
 fullView();panel.showModal()
}
$('#dismiss').onclick=()=>panel.close()

function movers(){
 for(const b of $('#spans').children)b.setAttribute('aria-pressed',parseInt(b.textContent)===span)
 const rows=[]
 for(const x of prices){
  const prior=span===24?x.open:x.s?.at(-1-span)
  if(!(prior>0&&x.ask>0&&x.sold>=100&&x.listings>=5&&Math.abs(x.ask-prior)>=1000))continue
  const supported=x.paid>0&&x.when>0?
   x.paid>=.8*x.ask&&x.paid<=1.2*x.ask&&x.when<=time&&x.when>=time-3*hour:
   [1,2,3].some(n=>x.v?.at(-n)>0&&x.s?.at(-n-1)>=.8*x.ask&&x.s.at(-n-1)<=1.2*x.ask)
  if(!supported)continue
  rows.push({...x,pct:change(x.ask,prior)})
 }
 rows.sort((a,b)=>b.pct-a.pct)
 $('#movers').title='Buyout changes of at least 10s · 100+ estimated sales in 24h · 5+ listings · Recent estimated sales within 3h · Price check within 20% using the prior hourly ask when sale prices are unavailable'
 changes=rows
 $('#movers').innerHTML=moverView(rows,15)
 if(panel.open)fullView()
}
$('#spans').onclick=e=>{if(e.target.tagName==='BUTTON'){span=parseInt(e.target.textContent);movers()}}
// Give the browser a chance to paint and accept input while ranking.
async function rank(data,house,feed,gen){
 let slice=performance.now()
 const counts=new Map()
 const ranked=[],books=new Map()
 for(const {book,model} of models){
  const market=model.parseMarket(data),key=(book.prof==='Alchemy'?'':book.prof+':')+'check'
  const pending=feed?model.audit(feed).pending:new Set(read(key)?.pending||[])
  if(book.useComponents)book.pending=pending
  let n=0
  for(const r of book.recipes){
   if(r.bop||pending.has(r.id))continue
   if(performance.now()-slice>14){
    if(globalThis.scheduler?.yield)await globalThis.scheduler.yield()
    else await new Promise(resolve=>setTimeout(resolve,0))
    if(gen!==generation)return
    slice=performance.now()
   }
   const x=model.compute(r,market,books,house.fee)
   if(x.profit>0)n++
   if(x.score>0)ranked.push({x,book})
  }
  const gathered=gatherBooks[book.prof.toLowerCase()]
  counts.set(book.prof,book.prof==='Enchanting'?enchantBook.recipes.length+' enchants · '+book.recipes.length+' craftable items':gathered?gathered.items.length+' '+(book.prof==='Fishing'?'catches & more':'materials')+' · '+book.recipes.length+' recipes':'<span class="up">'+n+' profitable</span> · '+book.recipes.length+' recipes')
 }
 for(const [prof,count] of counts)summaries.set(prof,count)
 render()
 ranked.sort((a,b)=>b.x.score-a.x.score||b.x.profit-a.x.profit)
 rankings=ranked
 rankView()
}
function stamp(){
 if(!time)return
 const m=Math.max(0,Math.floor((Date.now()-time)/60000))
 age.textContent=(offline?'Saved · ':m>=120?'Stale · ':'')+'Market updated '+(m<60?m+'m':Math.floor(m/60)+'h '+m%60+'m')+' ago'
 age.title=new Date(time).toLocaleString()
 age.className=offline||m>=120?'down':'up'
 age.title+=' · Last successful market snapshot · Hourly updates'
}
document.addEventListener('error',e=>{if(e.target.matches?.('.board img,#matches img')&&!e.target.src.endsWith('logo.webp'))e.target.src='assets/logo.webp'},true)
let recipes
function switchHouse(){
 const house=houses.find(h=>h.key===select.value),gen=++generation
 save('market',house.key)
 clearTimeout(timer);offline=false;age.className=''
 time=0;prices=[];directory=[];rankings=[];changes=[];hideMenu();showWatchList();base=null;gmi=[];summaries.clear();render();stats();age.textContent='Loading market…'
 $('#topRows').textContent=$('#movers').textContent='Loading market…'
 let loading=false
 async function update(){
  if(loading||gen!==generation)return
  loading=true
  try{
   recipes??=marketArchive.recipes().catch(()=>{recipes=null;return null})
   const d=await marketArchive.market(house.key)
   if(gen!==generation)return
   if(time===d.t&&prices.length&&!offline&&!d.offline){stamp();return}
   const totals=marketArchive.totals().catch(()=>null)
   totals.then(rows=>{if(rows&&gen===generation)archive=rows})
   if(d.house.key!==house.key||(d.t<time&&prices.length))throw Error()
   if(!d.items.length)throw Error()
   time=d.t;offline=!!d.offline
   const at=k=>d.f.indexOf(k),a=at('ask'),o=at('open24'),v=at('vol24'),l=at('listings')
   prices=d.items.map(i=>({id:i.id,name:i.name,icon:i.icon,q:i.q,sub:i.sub,cls:i.cls,s:i.s,v:i.v,ask:i.o[a],open:i.o[o],sold:i.o[v],listings:i.o[l],paid:i.o[at('lastSoldP')],when:i.o[at('lastSoldT')]}))
   stamp();stats(d.house);movers()
   indexItems()
   marketArchive.catalog(house.key).then(items=>{if(gen===generation&&time===d.t)indexItems(items)}).catch(()=>{})
   totals.then(rows=>{if(rows&&gen===generation&&time===d.t)stats(d.house)})
   const feed=await recipes
   if(gen===generation)await rank(d,house,feed,gen)
  }catch(err){
   if(gen!==generation)return
   offline=true
   if(!time){
    const rows=await marketArchive.totals().catch(()=>null)
    if(gen!==generation)return
    const last=rows?.[house.key]?.at(-1)
    if(last){
     archive=rows;time=last[0]
     stats({key:house.key,value:last[1],traded:last[2],sold:last[3],hours:24})
    }
    $('#topRows').textContent=$('#movers').textContent='No item data available.'
   }
   age.className='down'
   if(time)stamp();else age.textContent='Market unavailable'
   if(!time)$('#topRows').textContent=$('#movers').textContent='No market data available.'
  }finally{
   loading=false
   if(gen===generation){clearTimeout(timer);timer=setTimeout(update,marketArchive.delay(time))}
  }
 }
 update()
}
select.onchange=switchHouse
setInterval(stamp,60000)
switchHouse()
})()
