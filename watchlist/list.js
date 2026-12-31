;(()=>{
const el=id=>document.getElementById(id),market=el('market'),safe=watchItems.escape
for(const h of houses)market.add(new Option(h.label,h.key))
market.value=selectedHouse().key
let data=null,period=24,generation=0,timer,editing
const money=v=>v>0?[[10000,'g'],[100,'s'],[1,'c']].map(([n,u])=>{
 const x=Math.floor(v/n)%(n===10000?Infinity:100)
 return x?x+u:''
}).filter(Boolean).join(' '):'—'
function change(v,base){
 if(!(v>0&&base>0))return '—'
 const d=100*(v/base-1)
 return '<b class="'+(d>0?'positive':d<0?'negative':'')+'">'+(d>0?'+':'')+d.toFixed(1)+'%</b>'
}
function render(){
 const key=market.value,list=watchItems.read(),text=el('search').value.toLowerCase().trim()
 catalog.names=Object.fromEntries(list.map(i=>[i.id,i.name]))
 const prices=data?parseMarket(data):new Map(),index=new Map(data?.items.map(i=>[i.id,i]))
 let updated=false,hits=0
 const rows=[]
 el('trend').textContent=period+'H trend'
 const labels=Array.from(document.querySelectorAll('th'),h=>h.textContent)
 for(const i of list){
  const p=prices.get(i.id),q=index.get(i.id),ask=p?.ask
  const info=(i.markets??={})[key]??={}
  if(!info.start&&ask>0&&!data.offline){info.start=ask;info.at=data.t;updated=true}
  const met=kind=>data&&!data.offline&&Date.now()-data.t<=7200000&&info[kind]>0&&ask>0&&(kind==='buy'?ask<=info.buy:ask>=info.sell)
  if(met('buy')||met('sell'))hits++
  if(!i.name.toLowerCase().includes(text))continue
  const target=kind=>'<button data-heading="Price target" data-hint="Highlights when the fresh market price reaches your target&#10;Saved for this market on this browser" data-target="'+i.id+'" data-kind="'+kind+'" aria-label="Edit '+kind+' target for '+safe(i.name)+'" class="'+(met(kind)?'hitTarget':'')+'">'+(met(kind)?'✓ ':'')+(info[kind]?money(info[kind]):'Set target')+'</button>'
  const icon=q?.icon?.startsWith('https://render.worldofwarcraft.com/')?safe(q.icon):'../assets/logo.webp'
  const speed=p&&turnover(p,1)
  const cells=[watchItems.button(i.id,i.name,key,ask)+'<a href="../item/?id='+i.id+'"><img alt="" src="'+icon+'">'+safe(i.name)+'</a>',ask?money(ask):data?'Unlisted':'—',change(ask,p?.previous?.[period]),'<span tabindex="0" data-heading="Since watching" data-hint="'+(info.start?'First observed at '+money(info.start):'Waiting for a listed price')+'">'+change(ask,info.start)+'</span>',p?.observedSold?.toLocaleString()??'—',p?.listed?.toLocaleString()??'—','<span tabindex="0" data-heading="Sell speed" data-hint="'+safe(grHints.speed(speed))+'">'+(speed?speedBands[speed.band][0]:'—')+'</span>',target('buy'),target('sell')]
  rows.push('<tr>'+cells.map((value,n)=>'<td data-label="'+labels[n]+'">'+value+'</td>').join('')+'</tr>')
 }
 el('summary').textContent=list.length+' watched · '+hits+' at target'
 el('rows').innerHTML=rows.join('')
 el('empty').hidden=!!rows.length
 el('empty').innerHTML=list.length?'No matching items.':'Star an item on the <a href="../">Marketplace</a> or a profession page to track it here.'
 if(updated)watchItems.put(list)
}
el('search').oninput=render
el('period').onclick=e=>{
 if(!e.target.dataset.h)return
 period=+e.target.dataset.h
 for(const b of el('period').children)b.setAttribute('aria-pressed',+b.dataset.h===period)
 render()
}
el('rows').onclick=e=>{
 const b=e.target.closest('[data-target]')
 if(!b)return
 const i=watchItems.read().find(i=>i.id===+b.dataset.target)
 if(!i)return
 editing={id:i.id,key:market.value}
 el('title').textContent=i.name
 el('realmName').textContent=market.selectedOptions[0].text
 for(const k of ['buy','sell'])el(k).value=(i.markets?.[market.value]?.[k]||0)/10000||''
 el('targets').showModal();el(b.dataset.kind).focus()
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
async function load(){
 const token=++generation,key=market.value
 clearTimeout(timer)
 if(data?.house.key!==key){data=null;el('stamp').textContent='Loading market…';render()}
 try{
  const d=await marketArchive.market(key)
  if(token!==generation)return
  data=d;render();stamp()
 }catch{
  if(token!==generation)return
  if(data)data={...data,offline:true}
  el('stamp').textContent='Market unavailable';render()
 }finally{if(token===generation)timer=setTimeout(load,marketArchive.delay())}
}
market.onchange=()=>{try{localStorage.setItem('gr:market',JSON.stringify(market.value))}catch{}load()}
window.addEventListener('watchchange',render)
setInterval(()=>{stamp();render()},60000)
load()
})()
