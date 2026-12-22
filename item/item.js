const params=new URLSearchParams(location.search)
const expanded=Number(params.get('id'))
let period=Number(params.get('hours'))
if(![3,12,24].includes(period))period=24
let current,request=0,refreshTimer
function computeRow(){return current}
// All supported chart ranges come from a single item request.
function inspect(){syncCharts()}
function showPeriod(){
 const before=histories.get(expanded)?.get(Math.floor(state.time/hour)-period)?.ask
 const pct=before>0&&current.sale>0?(current.sale/before-1)*100:null
 $('trend').className=tint(pct)
 $('trend').textContent=pct==null?missing:(pct>0?'+':'')+pct.toFixed(1)+'%'
 document.querySelectorAll('[data-hours]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.hours===period))
}
$('note').onclick=e=>{
 const h=Number(e.target.dataset.hours)
 if(![3,12,24].includes(h))return
 period=h;showPeriod()
}
async function loadItem(){
 const token=++request,key=$('market').value
 clearTimeout(refreshTimer)
 save('market',key)
 if(state.key!==key){
  $('panel').hidden=true
  $('status').textContent='Loading auction data…'
  $('status').hidden=false
  state.time=0
  histories.clear()
 }
 state.key=key;state.loading=true;stamp()
 try{
  if(!Number.isSafeInteger(expanded)||expanded<1)throw Error()
  const d=await json('m/'+key+'/item/'+expanded+'?hours=720')
  if(token!==request)return
  if(d.house.key!==key||d.item.id!==expanded||!d.series?.t?.length)throw Error()
  const item=d.item,series=indexHours(d.series)
  const end=Math.floor(d.house.snapshot/hour)
  const sum=h=>{
   const values=Array.from({length:h},(_,i)=>series.get(end-i)?.sold)
   return values.every(Number.isFinite)?values.reduce((a,b)=>a+b,0):null
  }
  const pos=d.series.t.indexOf(d.house.snapshot)
  const ask=series.get(end)?.ask
  const p={ask,listed:d.series.listed[pos],depth5:d.series.depth5[pos],sold:sum(24),recent:sum(3)}
  const name=item.name.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const r={id:expanded,item:expanded,name,r:[],qty:1}
  current={name,r,p,sold:p.sold,sale:ask,speed:turnover(p,1)}
  catalog.recipes=[r]
  histories.set(expanded,series);loaded.set(expanded,720)
  state.time=d.house.snapshot
  $('pic').src=/^https:\/\/render\.worldofwarcraft\.com\//.test(item.icon)?item.icon:'../assets/logo.webp'
  $('name').textContent=item.name
  document.title=item.name+' · Goblin Racket'
  $('price').innerHTML=money(ask)
  $('speed').innerHTML=speedLabel(current)
  $('speed').title=$('speed').firstElementChild.dataset.hint
  $('reference').href='https://www.wowhead.com/forever/item='+expanded
  $('panel').hidden=false;$('status').hidden=true
  $('chart').innerHTML=activity(current,false)
  showPeriod();syncCharts()
 }catch{
  if(token!==request)return
  $('status').hidden=false
  $('status').textContent=state.time?'Refresh failed. Showing the last snapshot.':'Item data unavailable for this market. Try a different auction house.'
 }finally{
  if(token===request){
   state.loading=false;stamp()
   refreshTimer=setTimeout(loadItem,hour)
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
$('pic').onerror=()=>{$('pic').src='../assets/logo.webp'}
setInterval(stamp,60000)
loadItem()
