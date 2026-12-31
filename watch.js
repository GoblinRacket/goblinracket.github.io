// One list of item IDs. Reference prices and price targets belong to a market.
const watchItems=(()=>{
 const key='gr:watchList'
 const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
 function read(){
  try{return JSON.parse(localStorage.getItem(key)||'[]').filter(x=>Number.isSafeInteger(x?.id)&&x.id>0)}catch{return []}
 }
 let items=read()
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
 function put(next){
  try{localStorage.setItem(key,JSON.stringify(next))}
  catch{alert('Unable to save your watchlist. Check browser storage.');return false}
  items=next;notify();return true
 }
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
 window.addEventListener('storage',e=>{if(e.key===key||!e.key){items=read();notify()}})
 window.addEventListener('pageshow',e=>{if(e.persisted){items=read();notify()}})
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
 return {has,read,put,entry,toggle,button,material,professions,escape}
})()
