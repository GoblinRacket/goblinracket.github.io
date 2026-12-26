const api='https://auctionhouse.tk.gg/api/'
const saved=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('gr:'+key))??fallback}catch{return fallback}}
function save(key,value){try{localStorage.setItem('gr:'+key,JSON.stringify(value))}catch{}}
const hour=3600000
const storagePrefix=catalog.enchants?'casts:':catalog.prof?catalog.prof+':':''
const checkKey=storagePrefix+'check',snapshotKey=storagePrefix+'snapshot'
const state={prices:new Map(),books:new Map(),time:0,key:'',message:'',check:saved(checkKey,null),loading:false}
function json(url){return fetch(api+url,{signal:AbortSignal.timeout(18000)}).then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()})}
if(catalog.pending)catalog.pending=new Set(state.check?.pending||[])
async function checkRecipes(){
 if(state.check?.time>Date.now()-7*24*hour)return
 try{
  const test=audit(await json('recipes'))
  if(catalog.pending)catalog.pending=test.pending
  state.check={time:Date.now(),pending:[...test.pending],added:test.added}
  save(checkKey,state.check)
 }catch{state.auditError=true}
 refresh()
}
let generation=0,socket,timer,ping,retry
function use(data){
 if(data.house.key!==state.key||state.time>data.t)return
 const prices=parseMarket(data)
 // The bulk feed provides 24 samples including now. Keep a true 24h
 // comparison from a previous snapshot when this browser has one.
 const age=Math.floor(data.t/hour)-Math.floor(state.time/hour)
 for(const [id,p] of prices){
  const before=age>0&&age<=24?state.prices.get(id)?.asks?.at(age-25):null
  if(before>0){p.previous[24]=before;p.windowStart=false}
 }
 if(data.t!==state.time){state.books.clear();clearHistory()}
 state.prices=prices;state.time=data.t
 for(const k of saved('recentBooks',[])){
  if(!k.startsWith('history4:'))continue
  const entry=saved(k,null)
  if(entry?.key===state.key&&entry.time===state.time&&entry.series?.t)install(entry)
 }
}
// Retain the direct feed for full history and current order books.
// The hourly archive contains chart samples only. No synthetic orders.
let archived=false
async function alchemyArchive(gen,key){
 const res=await fetch('https://raw.githubusercontent.com/GoblinRacket/goblinracket.github.io/market-history/alchemy.json',{signal:AbortSignal.timeout(15000)})
 if(!res.ok)throw Error('Archive unavailable')
 const d=await res.json()
 if(gen!==generation||d.house.key!==key||d.t<state.time)return
 use(d)
 archived=true
 const samples=Object.entries(d.history).sort(([a],[b])=>Number(a)-Number(b))
 for(const r of catalog.recipes){
  for(const id of [r.item,...r.r.map(a=>a[0])]){
   if(loaded.get(id)>0)continue
   prepare(id)
   const series=histories.get(id)||new Map()
   for(const [t,items] of samples){
    if(!items[id]||Number(t)>state.time)continue
    const [ask,sold]=items[id]
    series.set(Math.floor(t/hour),{t:Number(t),ask:ask>0?ask:null,sold})
   }
   if(series.size){
    histories.set(id,series)
    const age=Math.floor(state.time/hour)-Math.min(...series.keys())+1
    loaded.set(id,age>=166?168:age>=71?72:24)
   }
  }
 }
 state.message='Using saved hourly prices. Only recorded chart ranges are available.'
}
async function update(version){
 const key=state.key,gen=generation
 if(state.loading)return
 state.loading=true
 try{
  const data=await json('m/'+key+(version?'?v='+version:''))
  if(gen!==generation)return
  if(archived){archived=false;clearHistory();lastTime=0}
  use(data)
  data.items=data.items.filter(i=>catalog.names[i.id]).map(({id,s,v,o})=>({id,s,v,o,prior:state.prices.get(id)?.windowStart?null:state.prices.get(id)?.previous[24]}))
  save(snapshotKey,{data,at:Date.now()})
  state.message=''
 }catch{
  if(gen===generation&&key==='us-2-113'&&document.body.classList.contains('alchemy')){
   try{await alchemyArchive(gen,key);return}catch{}
  }
  if(gen===generation)state.message=state.time?'Market unavailable. Showing saved prices.':'No market snapshot available. Search is still available.'
 }finally{
  if(gen===generation){
   state.loading=false
   clearTimeout(timer);timer=setTimeout(()=>update(),hour)
   refresh()
  }
 }
}
function subscribe(){
 const gen=generation
 if(typeof WebSocket==='undefined')return
 try{socket=new WebSocket('wss://auctionhouse.tk.gg/api/live')}catch{return}
 const ws=socket
 ws.onopen=()=>{
  if(gen!==generation)return
  ws.send(JSON.stringify({type:'sub',key:state.key}))
  ping=setInterval(()=>{if(ws.readyState===1)ws.send('ping')},30000)
 }
 ws.onmessage=e=>{
  if(gen!==generation||e.data==='pong')return
  try{const msg=JSON.parse(e.data)
   if(msg.type==='snapshot'&&msg.key===state.key&&Number.isFinite(msg.t)&&msg.t>state.time)update(msg.t)
  }catch{}
 }
 ws.onclose=()=>{if(gen===generation){clearInterval(ping);retry=setTimeout(subscribe,60000)}}
}
function switchMarket(house){
 const {key,fee}=house
 generation++;archived=false;clearHistory();clearTimeout(timer);clearInterval(ping);clearTimeout(retry);socket?.close()
 Object.assign(state,{key,fee,prices:new Map(),books:new Map(),time:0,message:'',loading:false})
 save('market',key)
 const cache=saved(snapshotKey,null)
 if(key===baseline.house.key)use(baseline)
 if(cache?.data?.house?.key===key)use(cache.data)
 if(state.time&&cache?.data?.house?.key===key&&cache.at>Date.now()-hour&&state.time>Date.now()-hour){
  timer=setTimeout(()=>update(),Math.max(1000,state.time+hour-Date.now()))
 }else update()
 subscribe();refresh()
}
// Use only the selected market and snapshot. Keep a bounded disk cache of
// compact series and books. In-flight requests are shared between recipes.
const histories=new Map(),pending=new Map(),loaded=new Map(),historyErrors=new Set()
let requestAfter=0,hoverTimer,previewTarget
function clearHistory(){
 histories.clear();loaded.clear();pending.clear();historyErrors.clear();historyToken++
 clearTimeout(hoverTimer);previewTarget=null
}
function remember(entry){
 const key='history4:'+entry.id
 const keys=[key,...saved('recentBooks',[]).filter(k=>k!==key)]
 try{for(const old of keys.slice(24))localStorage.removeItem('gr:'+old)}catch{}
 save('recentBooks',keys.slice(0,24))
 save(key,entry)
}
function install(entry){
 const {id,size,series,book}=entry
 if((loaded.get(id)||0)>size)return
 const history=indexHours(series)
 // Bridge only the trailing hours covered by the current market snapshot.
 const end=Math.floor(state.time/hour),last=Math.floor(series.t.at(-1)/hour)
 const price=state.prices.get(id)
 for(let h=last+1;h<=end;h++){
  const offset=h-end-1
  if(price?.asks?.at(offset)>0)history.set(h,{t:h*hour,ask:price.asks.at(offset),sold:price.volumes?.at(offset)??null,preview:true})
 }
 histories.set(id,history);loaded.set(id,size)
 const previous=history.get(Math.floor(state.time/hour)-24)?.ask
 const p=state.prices.get(id)
 if(p&&previous>0){p.previous[24]=previous;p.windowStart=false}
 if(p&&entry.forecast!=null){p.busyWindow=entry.busyWindow;p.forecast=entry.forecast;p.supply=entry.supply}
 if(book?.length)state.books.set(id,book)
}
function prepare(id){
 if(!histories.has(id)){
  const entry=saved('history4:'+id,null)
  if(entry?.key===state.key&&entry.time===state.time&&entry.id===id&&entry.series?.t){
   install(entry)
  }else{
   const p=state.prices.get(id)
   if(p?.asks?.length){
    const end=Math.floor(state.time/hour)
    const preview=indexHours({t:p.asks.map((_,i)=>(end-p.asks.length+i+1)*hour),ask:p.asks,sold:p.volumes})
    for(const value of preview.values())value.preview=true
    histories.set(id,preview)
   }
  }
 }
}
function inspect(r){
 const token=++historyToken
 clearTimeout(hoverTimer);previewTarget=null
 if(!r||!state.time)return
 const materials=catalog.dependencies?.(r)||r.r.map(a=>a[0])
 const ids=[...new Set([...(r.bop||catalog.enchants?[]:[r.item]),...materials])]
 ids.forEach(prepare)
 queueHistory(ids,range==='1M'?720:168,()=>token===historyToken,r.item)
}
async function queueHistory(ids,chartSize,active,output){
 for(const id of ids){
  const size=id===output?720:chartSize
  if(!active()||archived)return
  if(loaded.get(id)>=size||pending.get(id)?.size>=size)continue
  while(requestAfter>Date.now()){
   await new Promise(resolve=>setTimeout(resolve,requestAfter-Date.now()))
   if(!active()||archived)return
  }
  if(loaded.get(id)>=size||pending.get(id)?.size>=size)continue
  requestAfter=Date.now()+1100
  const task={size}
  historyErrors.delete(id)
  pending.set(id,task)
  fetchSeries(id,task,state.key,state.time)
 }
}
// Chart observations have their own timestamps. A different order-book
// snapshot must never supply current stack prices or forecast inputs.
function chartSeries(d,id,key,time){
 if(d?.house?.key!==key||d.item?.id!==id)throw Error('Wrong item or house')
 const {t,ask,sold}=d.series
 if(!Array.isArray(t)||!Array.isArray(ask)||ask.length!==t.length)throw Error('Invalid history')
 let end=t.length
 while(end&&t[end-1]>time)end--
 if(!end||!Number.isFinite(t[end-1])||time-t[end-1]>2*hour)throw Error('No recent observations')
 return {t:t.slice(0,end),ask:ask.slice(0,end),sold:sold?.slice(0,end)}
}
async function fetchSeries(id,task,key,time){
 const size=task.size
 try{
  const url='m/'+key+'/item/'+id+'?hours='+size
  const active=()=>!archived&&pending.get(id)===task&&key===state.key&&time===state.time
  let d,series
  for(let attempt=0;attempt<2;attempt++){
   try{
    d=await json(url+(attempt?'&v='+time:''))
    if(!active()||archived)return
    series=chartSeries(d,id,key,time)
    break
   }catch(err){
    if(!active()||attempt||/HTTP (404|403|429)/.test(err.message))throw err
   }
  }
  const aligned=d.bookT===time&&d.house.snapshot===time&&series.t.at(-1)===time
  const entry={id,key,time,size,series}
  if(aligned){
   entry.book=d.book
   if(size===720){
    const signals={}
    const forecast=forecastDemand(d.series,time,signals)
    Object.assign(entry,signals,{forecast,supply:supplySignals(d.series,time)})
   }
  }
  install(entry)
  if(aligned)remember(entry)
 }catch{
  if(pending.get(id)===task){
   historyErrors.add(id)
   if(!(loaded.get(id)>0))loaded.set(id,-1)
  }
 }finally{
  if(pending.get(id)===task){
   pending.delete(id)
   const r=catalog.recipes.find(x=>x.id===expanded)
   if(r&&(r.item===id||r.r.some(a=>a[0]===id)||catalog.dependencies?.(r).includes(id))){
    refresh()
   }
  }
 }
}
// Preload only the finished item after deliberate mouse hover.
document.addEventListener('pointerover',ev=>{
 const el=ev.target.closest('.recipe .item')
 if(archived||!el||ev.pointerType!=='mouse'||!state.time||navigator.connection?.saveData||expanded)return
 if(previewTarget===el)return
 previewTarget=el
 clearTimeout(hoverTimer)
 hoverTimer=setTimeout(()=>{
  if(!el.isConnected||previewTarget!==el)return
  const r=catalog.recipes.find(r=>r.id===+el.closest('tr').dataset.id)
  if(r.bop||catalog.enchants)return
  prepare(r.item)
  queueHistory([r.item],720,()=>previewTarget===el)
 },350)
})
document.addEventListener('pointerout',ev=>{
 if(previewTarget&&!previewTarget.contains(ev.relatedTarget)){
  clearTimeout(hoverTimer);previewTarget=null
 }
})
