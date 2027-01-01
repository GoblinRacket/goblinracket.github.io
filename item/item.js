function createItemSearch(){
 const input=$('lookup'),list=$('suggestions')
 let rows=[],focus=-1
 const normalize=x=>x.toLowerCase().replace(/[^a-z0-9]/g,'')
 function hide(){
  list.hidden=true;focus=-1
  input.setAttribute('aria-expanded','false')
  input.removeAttribute('aria-activedescendant')
 }
 function suggest(){
  hide()
  const term=normalize(input.value)
  if(!term||document.activeElement!==input)return
  const weight=i=>String(i.id)===term||i.term===term?0:i.term.startsWith(term)?1:2
  const matches=rows.filter(i=>i.term.includes(term)||String(i.id)===term)
   .sort((a,b)=>weight(a)-weight(b)||Number(!a.ask)-Number(!b.ask)||a.name.localeCompare(b.name))
  list.replaceChildren()
  for(const i of matches.slice(0,25)){
   const a=document.createElement('a'),img=new Image(),name=document.createElement('span'),price=document.createElement('b')
   a.href='?id='+Number(i.id);a.id='suggestion'+i.id;a.role='option';a.tabIndex=-1
   img.alt='';img.loading='lazy'
   img.onerror=()=>{img.onerror=null;img.src='../assets/logo.webp'}
   img.src=i.icon?.startsWith('https://render.worldofwarcraft.com/')?i.icon:'../assets/logo.webp'
   name.textContent=i.name;price.innerHTML=i.ask>0?money(i.ask):'Unlisted'
   a.append(img,name,price);list.append(a)
  }
  if(!matches.length)list.textContent=rows.length?'No matching items':'Loading items…'
  list.scrollTop=0;list.hidden=false;input.setAttribute('aria-expanded','true')
 }
 input.oninput=input.onfocus=input.onclick=suggest
 input.onkeydown=ev=>{
  if(ev.key==='Escape'){hide();return}
  const a=list.children
  if(list.hidden||!a.length)return
  if(ev.key==='Enter'){ev.preventDefault();a[Math.max(0,focus)].click();return}
  if(!['ArrowUp','ArrowDown'].includes(ev.key))return
  ev.preventDefault()
  if(focus>=0)a[focus].setAttribute('aria-selected','false')
  focus=ev.key==='ArrowDown'?(focus+1)%a.length:focus<1?a.length-1:focus-1
  a[focus].setAttribute('aria-selected','true')
  input.setAttribute('aria-activedescendant',a[focus].id)
  a[focus].scrollIntoView({block:'nearest'})
 }
 for(const type of ['pointerdown','focusin'])document.addEventListener(type,e=>{if(!input.parentElement.contains(e.target))hide()})
 return (data,token)=>{
  if(!data){rows=[];hide();return}
  const ask=data.f.indexOf('ask')
  function index(saved){
   if(token!==request)return
   const items=new Map(Object.values(saved).map(i=>[i.id,i]))
   for(const i of data.items)items.set(i.id,{...i,ask:i.o[ask]})
   rows=[...items.values()].filter(i=>i.name).map(i=>({...i,term:normalize(i.name)}))
   suggest()
  }
  index({})
  marketArchive.catalog(data.house.key).then(index).catch(()=>{})
 }
}
const itemSearch=createItemSearch()
const params=new URLSearchParams(location.search)
const expanded=Number(params.get('id'))
let current,request=0,refreshTimer
function computeRow(){return current}
// Keep the chart and ingredient heatmap on the same audited recipe.
const crafts=itemCrafts.byItem[expanded]||[]
let selectedCraft=crafts.find(c=>c.id===Number(params.get('recipe')))||crafts[0]
function redrawItemChart(){
 if(current)document.querySelectorAll('#chart .plot').forEach(draw)
}
function refresh(){
 redrawItemChart()
 marketHeat.render()
}
function prepareCraft(entry,choice=selectedCraft){
 if(entry.craft===choice)return
 selectedCraft=entry.craft=choice
 entry.blocked=false
 // Preserve the item ID used for chart lookup, even when switching recipes.
 entry.r.r=choice.r
 entry.r.qty=choice.qty
 catalog.gathering=false
 const book=itemCrafts.books[choice.prof]
 catalog.vendor=book.vendor
 const recipe={...choice,item:expanded}
 const routes={...book,prof:choice.prof,useComponents:true,recipes:[...book.components.filter(r=>r.id!==choice.id),recipe]}
 const model=createMarketModel(routes)
 catalog.dependencies=routes.dependencies
 catalog.materialBasket=routes.materialBasket
 catalog.pastCost=routes.pastCost
 entry.checking=true
 if(entry.chartReady)redrawItemChart()
 showSignal()
 marketArchive.recipes().then(feed=>{
  if(entry!==current||entry.craft!==choice)return
  routes.pending=model.audit(feed).pending
  entry.blocked=routes.pending.has(choice.id)
 }).catch(()=>{
  if(entry!==current||entry.craft!==choice)return
  const check=saved((choice.prof==='Alchemy'?'':choice.prof+':')+'check',null)
  routes.pending=new Set(check?.pending||[])
  entry.blocked=routes.pending.has(choice.id)
 }).finally(()=>{
  if(entry!==current||entry.craft!==choice)return
  entry.checking=false
  showSignal()
  if(!entry.blocked)inspect(recipe)
  refresh()
 })
}
function showPeriod(){
 $('trends').innerHTML=[3,12,24].map(period=>{
  const before=histories.get(expanded)?.get(Math.floor(state.time/hour)-period)?.ask??current.p.previous?.[period]
  const pct=before>0&&current.sale>0?(current.sale/before-1)*100:null
  return '<span>'+period+'H <b class="'+tint(pct)+'">'+(pct==null?missing:(pct>0?'+':'')+pct.toFixed(1)+'%')+'</b></span>'
 }).join('')
}
function showWatch(){
 const on=watchItems.has(expanded)
 $('watch').setAttribute('aria-pressed',on)
 $('watch').textContent=on?'★ Watching':'☆ Watch'
}
$('watch').onclick=()=>{
 if(current)watchItems.toggle(expanded,current.name,state.key,current.sale)
}
window.addEventListener('watchchange',showWatch)
function showSignal(){
 if(!current)return
 const fee=houses.find(h=>h.key===state.key).fee
 const signals=current.offline?{}:recipeRecommendations.read(state.key,state.time,expanded,selectedCraft,showSignal)
 const item=signals.item||marketSignal(current.p,histories.get(expanded),state.time,fee,Date.now(),current.offline)
 const mats=!current.blocked&&signals.materials
 displaySignal($('signal'),item.confidence||!mats?item:null)
 displaySignal($('materialBadge'),mats)
}
function displaySignal(el,a){
 el.hidden=!a
 if(!a)return
 el.textContent=a.action
 el.dataset.tone=a.tone
 el.setAttribute('aria-label','Recommendation: '+a.action)
 el.dataset.hint=a.reason
 el.dataset.confidence=a.confidence||''
 el.dataset.heading=a.action+(a.confidence?' · '+a.confidence+' confidence':'')
 grHints.refresh(el)
}
async function loadItem(){
 const token=++request,key=$('market').value
 clearTimeout(refreshTimer)
 save('market',key)
 if(state.key!==key){
  itemSearch(null);current=null;$('watch').hidden=true
  $('panel').hidden=true
  $('status').textContent='Loading auction data…'
  $('status').hidden=false
  state.time=0
  clearHistory();if($('large').open)$('large').close()
 }
 state.key=key;state.loading=true;stamp()
 try{
  if(!Number.isSafeInteger(expanded)||expanded<1)throw Error()
  const d=await marketArchive.market(key)
  if(token!==request)return
  if(current&&d.t===state.time&&!current.offline&&!d.offline&&$('status').hidden)return
  itemSearch(d,token)
  const live=d.items.find(i=>i.id===expanded)
  const item=live||(await marketArchive.catalog(key))[expanded]
  if(token!==request)return
  if(!item||d.t<state.time)throw Error()
  catalog.names[expanded]=item.name
  for(const c of crafts)for(const sub of [c,...itemCrafts.books[c.prof].components]){
   for(const [id] of sub.r)catalog.names[id]=String(id)
  }
  const prices=parseMarket(d)
  const p=live?prices.get(expanded):{listed:0,asks:[],volumes:[],ask:null}
  const ask=p.ask
  const series=indexHours(await marketArchive.series(key,expanded,d.t,p).catch(()=>({
   t:p.asks.map((_,i)=>d.t-(p.asks.length-1-i)*hour),ask:p.asks,sold:p.volumes
  })))
  if(token!==request)return
  const name=item.name.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const r={id:expanded,item:expanded,name,r:[],qty:1}
  clearHistory()
  state.prices=prices
  current={offline:d.offline,name,r,p,crafts,prepareCraft,sold:p.observedSold,sale:ask,speed:turnover(p,1)}
  catalog.recipes=[r]
  histories.set(expanded,series);loaded.set(expanded,720)
  state.time=d.house.snapshot
  state.fetched=true
  state.fee=houses.find(h=>h.key===key).fee
  $('pic').src=/^https:\/\/render\.worldofwarcraft\.com\//.test(item.icon)?item.icon:'../assets/logo.webp'
  $('name').textContent=item.name
  document.title=item.name+' · Goblin Racket'
  $('price').innerHTML=money(ask)
  $('watch').hidden=false;showWatch();watchItems.professions(expanded,crafts,itemCrafts.gather[expanded]||[])
  $('speed').innerHTML=speedLabel(current);showSignal()
  $('reference').href='https://www.wowhead.com/forever/item='+expanded
  $('panel').hidden=false
  $('status').hidden=!d.offline&&p.coverage===24
  $('status').textContent=(d.offline?'Refresh failed. Showing saved prices. ':'')+(p.coverage<24?p.coverage+'/24 hours reported.':'')
  if(!live||!(ask>0)){
   $('status').hidden=false
   $('status').textContent='No current buyout on this market. Showing recorded history where available.'
  }
  if(selectedCraft)prepareCraft(current)
  $('chart').innerHTML=activity(current,false)
  current.chartReady=true
  showPeriod();syncCharts()
 }catch{
  if(token!==request)return
  if(current){current.offline=true;showSignal()}
  $('status').hidden=false
  $('status').textContent=state.time?'Refresh failed. Showing the last snapshot.':'Item data unavailable for this market. Try a different auction house.'
 }finally{
  if(token===request){
   state.loading=false;stamp()
   refreshTimer=setTimeout(loadItem,marketArchive.delay(state.time))
  }
 }
}
for(const h of houses)$('market').add(new Option(h.label,h.key))
$('market').value=selectedHouse().key
$('market').onchange=loadItem
$('stamp').insertAdjacentHTML('afterend',zonePicker())
$('sources').onclick=()=>{
 $('help').textContent='AH price is the lowest listed buyout. Header trends compare the current buyout with 3, 12 and 24 hours ago. Chart change compares the first and last plotted prices. Estimated sales can include cancellations. Sell speed uses recent demand and supply near the current price. Recommendations compare current prices with the last day and week, expected demand, available supply and the market fee. Confidence reflects data quality and stability. Actual sales may differ.'
 $('close').parentElement.showModal()
}
$('close').onclick=()=>$('close').parentElement.close()
$('pic').onerror=()=>{if(!$('pic').src.endsWith('logo.webp'))$('pic').src='../assets/logo.webp'}
setInterval(()=>{stamp();showSignal()},60000)
loadItem()
