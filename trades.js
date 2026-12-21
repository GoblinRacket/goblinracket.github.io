// The feed uses recipe IDs. Materials and market data use item IDs.
const catalog=tradeBooks[document.body.className]
const intermediates=new Map(catalog.recipes.filter(r=>!r.cd&&!r.bop&&!r.extra&&!r.spec).map(r=>[r.item,r]))
catalog.cooldowns=catalog.recipes.filter(r=>r.cd).map(r=>r.id)
catalog.pending=new Set()
catalog.icon='trade_'+catalog.prof.toLowerCase()+'.jpg'
function component(id){
 const recipe=intermediates.get(id)
 return recipe&&!catalog.pending.has(recipe.id)?recipe:null
}
// Compare complete purchases against whole crafts at every level.
// Surplus is kept and has no sale credit. Cooldown and specialized subcrafts are excluded.
function chooseMaterial(id,n,buy){
 const purchase=buy(id,n),r=component(id)
 if(!r)return purchase
 const runs=Math.ceil(n/r.qty)
 const parts=r.r.map(([sub,q])=>chooseMaterial(sub,q*runs,buy))
 const make=parts.every(p=>p.total!=null)?parts.reduce((s,p)=>s+p.total,0):null
 const use=make!=null&&(purchase.total==null||make<purchase.total)
 const selected=use?{id,n,total:make,method:'Craft',estimate:parts.some(p=>p.estimate)}:purchase
 return {...selected,plan:{parts,use,runs,make,purchase,extra:runs*r.qty-n,station:r.station}}
}
catalog.price=(id,n,market,books)=>chooseMaterial(id,n,(i,q)=>quote(i,q,market,books))
// Historical prices have no order books, so compare historic unit asks and
// vendor prices using the same recipe yields and full-batch rounding.
function historicalMaterial(id,n,price){
 const ask=price(id)
 let best=n*Math.min(ask>0?ask:Infinity,catalog.vendor[id]??Infinity)
 const r=component(id)
 if(r){
  const runs=Math.ceil(n/r.qty)
  let sum=0
  for(const [sub,count] of r.r){
   sum+=historicalMaterial(sub,runs*count,price)
   if(sum>=best)break
  }
  best=Math.min(best,sum)
 }
 return best
}
catalog.pastCost=(r,price)=>{
 let sum=0
 for(const [id,n] of r.r)sum+=historicalMaterial(id,n,price)
 return Number.isFinite(sum)?sum:null
}
catalog.dependencies=r=>{
 const ids=new Set(r.r.map(([id])=>id))
 for(const id of ids)for(const [sub] of component(id)?.r||[])ids.add(sub)
 return [...ids]
}
function displayCost(a){
 return (a.estimate&&a.total!=null?'≈ ':'')+money(a.total)
}
function materialLine(a){
 const label=a.plan?.use?'Craft':a.method==='Vendor'?'Vendor':a.method==='AH + vendor'?'AH + vendor':a.total==null?'No price':'Buy'
 return `<div class="material"><span><img alt="" loading="lazy" src="${catalog.icons[a.id]?'https://render.worldofwarcraft.com/forever-us/icons/56/'+catalog.icons[a.id]:'../assets/'+catalog.icon}">${fmt(a.n)} × ${catalog.names[a.id]}</span><span class="method ${a.plan?.use?'up':''}">${label}</span><span>${displayCost(a)}</span></div>`
}
function materialTree(a){
 if(!a.plan)return materialLine(a)
 const {runs,purchase,make,parts,extra,station,use}=a.plan
 return `<details class="route" data-part="${a.id}"><summary>${materialLine(a)}</summary>
 <div class="subparts"><div class="compare"><span>Buy ${displayCost(purchase)}</span><span>Craft ${parts.some(p=>p.estimate)&&make!=null?'≈ ':''}${money(make)}</span></div>
 <small>${fmt(runs)} craft${runs===1?'':'s'}${extra?' · '+extra+' left over':''}${station?' · '+station:''}</small>
 ${parts.map(materialTree).join('')}
 ${use&&purchase.total!=null?'<p class="saving">Save '+money(purchase.total-make)+' by crafting</p>':''}</div></details>`
}
catalog.materials=x=>`<div class="material headingLW"><span>Material</span><span>Source</span><span>Total</span></div>${x.parts.map(materialTree).join('')}`
catalog.personal=x=>{
 const totals=new Map()
 function collect(a){
  if(a.plan?.use)return a.plan.parts.forEach(collect)
  totals.set(a.id,(totals.get(a.id)||0)+a.n)
 }
 x.parts.forEach(collect)
 return `<h3>Shopping list</h3><p>${x.r.reload?'Requires an empty Goblin Mortar · No new item to sell':'Binds on pickup · Cannot be auctioned'}</p>${[...totals].map(([id,n])=>materialLine(quote(id,n,state.prices,state.books))).join('')}`
}
const trade=catalog.prof.toLowerCase()
catalog.sources=`<h2>Recipe checks</h2>
<p>${catalog.recipes.length} ${catalog.prof} recipes. We compare <a href="https://auctionhouse.tk.gg/data/">Auction House</a> with <a href="https://sktools.gg/forever/professions/${trade}">SKTools</a> and <a href="https://wowhandbook.com/professions/${trade}/recipes/">WoW Handbook</a>. Changed ingredients and yields are held for review. Season of Discovery recipes are excluded.</p>
<p>Expand a material to compare buying and crafting. Costs assume access to listed recipes and stations. Variable outputs use the minimum yield. Unknown skill levels are excluded by the skill filter.</p>
<p>≈ uses current asks while stack prices load. Profit assumes all units sell after the AH fee. Deposits, tools and station setup are excluded. Estimated sales can include cancellations.</p>`
