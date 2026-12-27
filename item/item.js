const params=new URLSearchParams(location.search)
const expanded=Number(params.get('id'))
let current,request=0,refreshTimer
function computeRow(){return current}
// All supported chart ranges come from a single item request.
function inspect(){syncCharts()}
function showPeriod(){
 $('trends').innerHTML=[3,12,24].map(period=>{
  const before=histories.get(expanded)?.get(Math.floor(state.time/hour)-period)?.ask??current.p.previous?.[period]
  const pct=before>0&&current.sale>0?(current.sale/before-1)*100:null
  return '<span>'+period+'H <b class="'+tint(pct)+'">'+(pct==null?missing:(pct>0?'+':'')+pct.toFixed(1)+'%')+'</b></span>'
 }).join('')
}
function showWatch(){
 const on=saved('watchList',[]).some(i=>i.id===expanded)
 $('watch').setAttribute('aria-pressed',on)
 $('watch').textContent=on?'★ Watching':'☆ Watch'
}
$('watch').onclick=()=>{
 if(!current)return
 const list=saved('watchList',[])
 const others=list.filter(i=>i.id!==expanded)
 if(list.length===others.length)others.push({id:expanded,name:$('name').textContent})
 save('watchList',others);showWatch()
}
function updateOffer(){
 const cut=houses.find(h=>h.key===state.key).fee
 const sale=Math.round($('resale').valueAsNumber*10000),profit=Math.round($('target').valueAsNumber*10000)
 const max=sale-Math.floor(sale*cut/100)-profit
 $('maximum').innerHTML=!(sale>0&&profit>=0)?missing:max<0?'Unattainable':money(max)
 $('feeNote').textContent='Per unit after the '+cut+'% auction fee. Assumes a successful sale. Deposits excluded.'
}
$('resale').oninput=$('target').oninput=updateOffer
async function loadItem(){
 const token=++request,key=$('market').value
 clearTimeout(refreshTimer)
 save('market',key)
 if(state.key!==key){
  current=null;$('watch').hidden=true;$('resale').value=''
  $('panel').hidden=true
  $('status').textContent='Loading auction data…'
  $('status').hidden=false
  state.time=0
  histories.clear();loaded.clear();if($('large').open)$('large').close()
 }
 state.key=key;state.loading=true;stamp()
 try{
  if(!Number.isSafeInteger(expanded)||expanded<1)throw Error()
  const d=await marketArchive.market(key)
  if(token!==request)return
  if(current&&d.t===state.time&&!d.offline&&$('status').hidden)return
  const live=d.items.find(i=>i.id===expanded)
  const item=live||(await marketArchive.catalog(key))[expanded]
  if(token!==request)return
  if(!item||d.t<state.time)throw Error()
  catalog.names[expanded]=item.name
  const p=live?parseMarket({...d,items:[item]}).get(expanded):{listed:0,asks:[],volumes:[],ask:null}
  const ask=p.ask
  const series=indexHours(await marketArchive.series(key,expanded,d.t,p).catch(()=>({
   t:p.asks.map((_,i)=>d.t-(p.asks.length-1-i)*hour),ask:p.asks,sold:p.volumes
  })))
  if(token!==request)return
  const name=item.name.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const r={id:expanded,item:expanded,name,r:[],qty:1}
  current={name,r,p,sold:p.observedSold,sale:ask,speed:turnover(p,1)}
  catalog.recipes=[r]
  histories.set(expanded,series);loaded.set(expanded,720)
  state.time=d.house.snapshot
  $('pic').src=/^https:\/\/render\.worldofwarcraft\.com\//.test(item.icon)?item.icon:'../assets/logo.webp'
  $('name').textContent=item.name
  document.title=item.name+' · Goblin Racket'
  $('price').innerHTML=money(ask)
  $('watch').hidden=false;showWatch()
  if(!$('offer').open||!$('resale').value)$('resale').value=ask>0?ask/10000:''
  updateOffer()
  $('speed').innerHTML=speedLabel(current)
  $('speed').title=$('speed').firstElementChild.dataset.hint
  $('reference').href='https://www.wowhead.com/forever/item='+expanded
  $('panel').hidden=false
  $('status').hidden=!d.offline&&p.coverage===24
  $('status').textContent=(d.offline?'Refresh failed. Showing saved prices. ':'')+(p.coverage<24?p.coverage+'/24 hours reported.':'')
  if(!live||!(ask>0)){
   $('status').hidden=false
   $('status').textContent='No current buyout on this market. Showing recorded history where available.'
  }
  $('chart').innerHTML=activity(current,false)
  showPeriod();syncCharts()
 }catch{
  if(token!==request)return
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
 $('help').textContent='AH price is the lowest listed buyout. Price trend compares buyouts across the selected period. Estimated sales can include cancellations. Sell speed uses recent demand and supply near the current price.'
 $('close').parentElement.showModal()
}
$('close').onclick=()=>$('close').parentElement.close()
$('pic').onerror=()=>{if(!$('pic').src.endsWith('logo.webp'))$('pic').src='../assets/logo.webp'}
setInterval(stamp,60000)
loadItem()
