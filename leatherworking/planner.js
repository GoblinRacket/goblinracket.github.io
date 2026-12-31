// The feed uses recipe IDs. Materials and market data use item IDs.
const catalog=leatherCatalog
catalog.useComponents=true
catalog.cooldowns=catalog.recipes.filter(r=>r.cd).map(r=>r.id)
function displayCost(a){
 return (a.estimate&&a.total!=null?'≈ ':'')+money(a.total)
}
function materialLine(a){
 const label=a.plan?.use?'Craft':a.method==='Vendor'?'Vendor':a.method==='AH + vendor'?'AH + vendor':a.total==null?'No price':'Buy'
 return `<div class="material"><span>${watchItems.material(a.id,a.n,catalog,state)}</span><span class="method ${a.plan?.use?'up':''}">${label}</span><span>${displayCost(a)}</span></div>`
}
function materialTree(a){
 if(!a.plan)return materialLine(a)
 const {runs,purchase,make,parts,extra,station,use}=a.plan
 return `<details class="route" data-part="${a.id}"><summary>${materialLine(a)}</summary>
 <div class="subparts"><div class="compare"><span>Buy ${displayCost(purchase)}</span><span>Craft ${parts.some(p=>p.estimate)&&make!=null?'≈ ':''}${money(make)}</span></div>
 <small>${fmt(runs)} craft${runs===1?'':'s'}${extra?' · '+extra+' left over':''}${station?' · '+station:''}</small>
 ${parts.map(materialTree).join('')}
 ${use&&purchase.total!=null?'<p class="saving">Save '+money(purchase.total-make)+' by crafting</p>':make!=null&&purchase.total<make?'<p class="saving">Save '+money(make-purchase.total)+' by buying</p>':''}</div></details>`
}
catalog.materials=x=>`<div class="material headingLW"><span>Material</span><span>Source</span><span>Total</span></div>${x.parts.map(materialTree).join('')}`
catalog.personal=x=>{
 const totals=new Map()
 function collect(a){
  if(a.plan?.use)return a.plan.parts.forEach(collect)
  totals.set(a.id,(totals.get(a.id)||0)+a.n)
 }
 x.parts.forEach(collect)
 return `<h3>Shopping list</h3><p>Binds on pickup · Cannot be auctioned</p>${[...totals].map(([id,n])=>materialLine(quote(id,n,state.prices,state.books))).join('')}`
}
catalog.sources=`<h2>Recipe checks</h2><p>513 Leatherworking recipes from <a href="https://auctionhouse.tk.gg/data/">Auction House</a> checked against <a href="https://sktools.gg/forever/professions/leatherworking">SKTools</a>. Season of Discovery excluded. Changed recipes are held for review.</p>
<p><a href="https://wowhandbook.com/professions/leatherworking/recipes/">WoW Handbook</a> supplies binding and material checks. <a href="https://www.azebott.com/recipe/1277783-drums-of-glory">Drums of Glory</a> and the <a href="https://www.wowhead.com/forever/item=15846">Salt Shaker</a> conversion were checked separately. Unknown skill levels are excluded by the skill filter.</p>
<p>Expand a material to compare buying the full quantity with crafting it. Costs assume access to the listed stations and recipes, standard vendor prices and no credit for leftovers. Refined Deeprock Salt is priced at auction because making it requires a cooldown.</p>
<p>≈ uses lowest asks until matching stacks load. Historical costs use hourly asks. Estimated sales may include cancellations. Profit assumes all output sells after the automatic AH cut. Deposits, tools and station setup are excluded. * RP markets are inferred.</p>`
