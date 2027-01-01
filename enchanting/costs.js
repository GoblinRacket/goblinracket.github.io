const catalog=enchantBook
catalog.sources=`<h2>Enchantment costs</h2><p>Each cost covers one cast at the lowest available material prices. Reusable rods, tips and service fees are excluded. A dash means a material price is missing or the recipe is under review.</p><p>Green means cheaper. Trends compare the same ingredients over the selected period. ≈ marks the earliest available price in the 24h window.</p><p>Recipes checked against <a href="https://sktools.gg/forever/professions/enchanting">SKTools</a> and <a href="https://auctionhouse.tk.gg/data/">Auction House</a>.</p>`
function enchantCost(r,price){
 let total=0
 for(const [id,n] of r.r){
  if(catalog.isFarmed(id))continue
  const ask=price(id)
  const unit=Math.min(ask>0?ask:Infinity,catalog.vendor[id]??Infinity)
  if(!Number.isFinite(unit))return null
  total+=unit*n
 }
 return total
}
function enchantRow(r){
 const blocked=state.check?.pending.includes(r.id)
 const cost=blocked?null:enchantCost(r,id=>state.prices.get(id)?.ask)
 const approx=period===24&&r.r.some(([id])=>state.prices.get(id)?.windowStart)
 const old=enchantCost(r,id=>{
  const p=state.prices.get(id)
  return approx?p?.asks.at(-24):p?.previous[period]
 })
 const trend=cost!=null&&old>0?100*(cost/old-1):null
 return {r,id:r.id,name:r.name,slot:r.cat,cost,old,trend,approx,blocked}
}
function enchantCells(e,first){
 const trend=e.trend==null?missing:`<b class="${tint(-e.trend)}" tabindex="0" data-heading="Material cost" data-hint="Previous cost ${money(e.old,false)}">${e.approx?'≈ ':''}${e.trend>0?'+':''}${e.trend.toFixed(1)}%</b>`
 return [first,e.slot,e.blocked?'Review':money(e.cost),trend]
}
function enchantDetails(e){
 const r=e.r
 const rows=r.r.map(([id,n])=>{
  if(catalog.isFarmed(id))return `<span>${watchItems.material(id,n,catalog,state)}</span><span>Farm</span><span>—</span>`
  const unit=enchantCost({r:[[id,1]]},i=>state.prices.get(i)?.ask)
  const src=catalog.icons[id]?'https://render.worldofwarcraft.com/forever-us/icons/56/'+catalog.icons[id]:fallbackIcon
  return `<span>${watchItems.material(id,n,catalog,state)}</span><span>${money(unit)}</span><span>${money(unit==null?null:n*unit)}</span>`
 }).join('')
 return `<div class="details"><section class="craft"><h3>${r.alias}</h3>
 <p>Skill ${r.skill} · ${r.source}</p>
 <p>${r.effect}</p>
 ${e.blocked?'<p>Recipe under review · pricing paused</p>':'<div class="ingredients"><span>Material</span><span>Each</span><span>Total</span>'+rows+'</div><h3 class="totalCost">Material cost &nbsp;'+money(e.cost)+'</h3>'+(e.cost==null?'<p>Missing material prices. Unpriced items are listed above.</p>':'')}
 <a class="wowhead" href="https://www.wowhead.com/forever/spell=${r.spell}" target="_blank" rel="noopener">View Enchant ↗ <img alt="on Wowhead" width="18" height="18" src="../assets/wowhead.png"></a></section>
 <section class="activity">${activity(e,false)}</section></div>`
}
// Only sum materials from the same hourly snapshot. Leave missing intervals empty.
function enchantSamples(e,view,end=Math.floor(state.time/hour)){
 const [hours,step]=windows[view]
 return Array.from({length:hours/step},(_,i)=>{
  const h=end-hours+(i+1)*step
  if(!e.blocked)for(let j=h;j>h-step;j--){
   let stamp
   const ask=enchantCost(e.r,id=>{
    const x=histories.get(id)?.get(j)
    if(!x)return null
    if(!x.preview){
     stamp??=x.t
     if(stamp!==x.t)return null
    }
    return x.ask
   })
   if(ask!=null)return {t:stamp??j*hour,ask}
  }
  return {t:h*hour,ask:null}
 })
}
