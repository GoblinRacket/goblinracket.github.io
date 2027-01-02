// Stars follow the selected profile. Targets and reference prices stay per market.
const watchItems=(()=>{
 const key='gr:watchProfiles:v1',legacy='gr:watchList'
 const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
 // Leave the original list intact. Until the first edit it is the Default profile.
 function restore(){
  const raw=localStorage.getItem(key)
  if(raw!==null){
   const state=JSON.parse(raw)
   if(!state.profiles?.some(p=>p.id===state.active)||!state.profiles.every(p=>Array.isArray(p.items)))throw Error('Invalid watchlist')
   return state
  }
  const items=JSON.parse(localStorage.getItem(legacy)||'[]').filter(x=>Number.isSafeInteger(x?.id)&&x.id>0)
  return {active:'default',profiles:[{id:'default',name:'Default',items}]}
 }
 function load(){
  try{return restore()}catch{return {active:'default',profiles:[{id:'default',name:'Default',items:[]}]}}
 }
 const current=s=>s.profiles.find(p=>p.id===s.active)
 let state=load(),items=current(state).items
 function read(){return structuredClone(items)}
 function profiles(){return {active:state.active,profiles:state.profiles.map(p=>({id:p.id,name:p.name,count:p.items.length}))}}
 function reload(){state=load();items=current(state).items;notify()}
 function update(change){
  try{
   const next=restore()
   if(JSON.stringify(next)!==JSON.stringify(state)){
    reload()
    alert('Your Watchlist changed in another tab. Please try again.')
    return false
   }
   if(change(next,current(next))===false)return false
   localStorage.setItem(key,JSON.stringify(next))
   state=next;items=current(state).items
  }catch{alert('Unable to save your Watchlist. Check browser storage.');return false}
  notify();return true
 }
 function manage(action,value,list){
  return update((s,p)=>{
   if(action==='switch'){
    if(!s.profiles.some(q=>q.id===value))return false
    s.active=value
   }else if(action==='delete'){
    if(s.profiles.length===1)return false
    s.profiles=s.profiles.filter(q=>q!==p)
    s.active=s.profiles[0].id
   }else{
    const name=value.trim()
    if(!name||name.length>48||s.profiles.some(q=>(action!=='rename'||q!==p)&&q.name.toLowerCase()===name.toLowerCase()))return false
    if(action==='rename')p.name=name
    else if(['create','duplicate','import'].includes(action)){
     s.active=crypto.randomUUID()
     s.profiles.push({id:s.active,name,items:action==='duplicate'?structuredClone(p.items):action==='import'?list:[]})
    }else return false
   }
  })
 }
 const has=id=>items.some(x=>x.id===id)
 function notify(){
  for(const b of document.querySelectorAll('[data-watch]')){
   const on=has(+b.dataset.watch)
   b.textContent=on?'★':'☆'
   b.setAttribute('aria-pressed',on)
   b.dataset.hint=on?'Remove from watchlist':'Add to watchlist'
  }
  window.dispatchEvent(new Event('watchchange'))
 }
 function put(next){return update((s,p)=>{p.items=next})}
 function entry(id,name,market,price){
  return {id,name,markets:market&&price>0?{[market]:{start:price,at:Date.now()}}:{}}
 }
 function toggle(id,name,market,price){
  const list=read()
  if(!Number.isSafeInteger(id)||id<1)return
  put(list.some(i=>i.id===id)?list.filter(i=>i.id!==id):[...list,entry(id,name,market,price)])
 }
 function button(id,name,market,price){
  return '<button type="button" class="watchStar" data-watch="'+id+'" data-title="'+escape(name)+'" data-house="'+market+'" data-price="'+(Number(price)||0)+'" aria-label="Watch '+escape(name)+'" aria-pressed="'+has(id)+'" data-heading="Watchlist" data-hint="'+(has(id)?'Remove from watchlist':'Add to watchlist')+'">'+(has(id)?'★':'☆')+'</button>'
 }
 function material(id,n,book,state){
  const name=book.names[id]||'Item '+id
  const icon=book.icons[id]?'https://render.worldofwarcraft.com/forever-us/icons/56/'+book.icons[id]:'../assets/'+book.icon
  return button(id,name,state.key,state.prices.get(id)?.ask)+'<a class="materialLink" href="../item/?id='+id+'"><img alt="" loading="lazy" src="'+icon+'">'+n+' × '+escape(name)+'</a>'
 }
 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-watch]')
  if(!b)return
  e.preventDefault();e.stopPropagation()
  toggle(+b.dataset.watch,b.dataset.title,b.dataset.house,+b.dataset.price)
 },true)
 window.addEventListener('storage',e=>{if(e.key===key||e.key===legacy||!e.key)reload()})
 window.addEventListener('pageshow',e=>{if(e.persisted)reload()})
 function professions(id,crafts,resources){
  const icons={enchanting:'trade_engraving',cooking:'inv_misc_food_15','first-aid':'spell_holy_sealofsacrifice',skinning:'inv_misc_pelt_wolf_01'}
  const links=[]
  function add(dir,page,recipe,label){
   const href='../'+dir+'/'+page+'?recipe='+recipe
   links.push('<a href="'+href+'"><img alt="" src="../assets/'+(icons[dir]||'trade_'+dir)+'.jpg">'+escape(label)+'</a>')
  }
  for(const c of crafts){
   const dir=c.prof.toLowerCase().replace(' ','-')
   add(dir,['fishing','mining','skinning'].includes(dir)?'recipes.html':'',c.id,c.prof+(crafts.filter(x=>x.prof===c.prof).length>1?' · '+c.name:''))
  }
  for(const dir of resources)add(dir,dir==='enchanting'?'materials.html':'',id,dir==='enchanting'?'Enchanting materials':dir[0].toUpperCase()+dir.slice(1))
  document.getElementById('profNav').innerHTML=links.length<2?links.join(''):'<details><summary>Professions ▾</summary><div>'+links.join('')+'</div></details>'
 }
 return {profiles,manage,has,read,put,entry,toggle,button,material,professions,escape}
})()
