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
  const test=audit(await marketArchive.recipes())
  if(catalog.pending)catalog.pending=test.pending
  state.check={time:Date.now(),pending:[...test.pending],added:test.added}
  save(checkKey,state.check)
 }catch{state.auditError=true}
 refresh()
}
let generation=0,timer,previewTimer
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
 state.signals=data.signals||null
 state.prices=prices;state.time=data.t;state.hours=data.house.hours??prices.values().next().value?.coverage
 for(const k of saved('recentBooks',[])){
  if(!k.startsWith('history4:'))continue
  const entry=saved(k,null)
  if(entry?.key===state.key&&entry.time===state.time&&entry.series?.t)install(entry)
 }
}
async function update(){
 const key=state.key,gen=generation
 if(state.loading)return
 state.loading=true
 try{
  const data=await marketArchive.profession(key,document.body.classList[0],Object.keys(catalog.names).filter(id=>/^\d+$/.test(id)),state.time)
  if(gen!==generation)return
  if(data.t<state.time)throw Error('Older snapshot')
  if(data.t!==state.time||!state.fetched||(!state.signals&&data.signals))use(data)
  state.fetched=true
  if(historyErrors.size)lastTime=0
  const items=data.items.filter(i=>catalog.names[i.id]).map(({id,s,v,o,levels,partial})=>({id,s,v,o,levels,partial,prior:state.prices.get(id)?.windowStart?null:state.prices.get(id)?.previous[24]}))
  save(snapshotKey,{data:{...data,items},at:Date.now()})
  state.message=data.offline?'Refresh failed. Showing saved prices.':''
 }catch{
  if(gen===generation)state.message=state.time?'Market unavailable. Showing saved prices.':'No market snapshot available. Search is still available.'
 }finally{
  if(gen===generation){
   if(state.waitingForSnapshot){lastTime=0;state.waitingForSnapshot=false}
   clearTimeout(previewTimer)
   state.initializing=false
   state.loading=false
   clearTimeout(timer);timer=setTimeout(update,marketArchive.delay(state.time))
   refresh()
  }
 }
}
function switchMarket(house){
 const {key,fee}=house
 generation++;clearHistory();clearTimeout(timer);lastTime=0
 Object.assign(state,{key,fee,signals:null,fetched:false,prices:new Map(),books:new Map(),time:0,hours:null,message:'',loading:false})
 save('market',key)
 const cache=saved(snapshotKey,null)
 if(key===baseline.house.key)use(baseline)
 if(cache?.data?.house?.key===key)use(cache.data)
 // Give the current market the first paint. Keep the saved preview for slow connections.
 clearTimeout(previewTimer)
 state.initializing=true
 state.waitingForSnapshot=false
 $('body').replaceChildren()
 $('heads').replaceChildren()
 $('count').textContent='Loading market…'
 $('stamp').textContent='Loading market…'
 $('warn').hidden=$('empty').hidden=true
 previewTimer=setTimeout(()=>{
  state.initializing=false
  if(state.time)refresh()
 },1500)
 update()
}
// Use only the selected market and snapshot. Keep a bounded disk cache of
// compact series and books. In-flight requests are shared between recipes.
const histories=new Map(),pending=new Map(),loaded=new Map(),historyErrors=new Set()
// Combine ingredient completions. A slow ingredient must not block the
// current selection, and a market switch cancels the previous redraw.
let historyTimer, inspectedIds=[]
function historyChanged(){
 if(!expanded)return
 if(historyTimer!=null){
  if(inspectedIds.some(id=>pending.has(id)))return
  clearTimeout(historyTimer)
 }
 historyTimer=setTimeout(()=>{
  historyTimer=null
  if(expanded)refresh()
 },inspectedIds.some(id=>pending.has(id))?300:0)
}
function clearHistory(){
 clearTimeout(historyTimer)
 historyTimer=null
 inspectedIds=[]
 histories.clear();loaded.clear();pending.clear();historyErrors.clear()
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
 state.historyRevision=(state.historyRevision||0)+1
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
 if(!r||!state.time)return
 const materials=catalog.dependencies?.(r)||r.r.map(a=>a[0])
 const ids=[...new Set([...(r.bop||catalog.enchants?[]:[r.item]),...materials])]
 inspectedIds=ids
 ids.forEach(prepare)
 // The bundled preview may be hours behind the archive. Wait for the
 // first market request to settle before choosing an hour for history.
 if(!state.fetched&&state.loading){state.waitingForSnapshot=true;return}
 for(const id of ids){
  if(loaded.get(id)>=720||pending.has(id))continue
  const task={size:720}
  pending.set(id,task)
  historyErrors.delete(id)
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
 const active=()=>pending.get(id)===task&&key===state.key&&time===state.time
 try{
  const p=state.prices.get(id)
  // Only try a direct request when this archive shard cannot be read.
  const series=await marketArchive.series(key,id,time,p).catch(async()=>{
   if(!active())throw Error('Market changed')
   const d=await json('m/'+key+'/item/'+id+'?hours=720')
   return chartSeries(d,id,key,time)
  })
  if(!active())return
  const signals={}
  const forecast=forecastDemand(series,time,signals)
  install({id,size:720,series,...signals,forecast})
 }catch{
  if(active()){
   historyErrors.add(id)
   loaded.set(id,-1)
  }
 }finally{
  if(active()){
   pending.delete(id)
   historyChanged()
  }
 }
}
