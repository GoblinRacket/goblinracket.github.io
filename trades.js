// The feed uses recipe IDs. Materials and market data use item IDs.
const catalog=tradeBooks[document.body.className]
catalog.useComponents=true
catalog.cooldowns=catalog.recipes.filter(r=>r.cd).map(r=>r.id)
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
const trade=catalog.prof.toLowerCase().replace(' ','-')
catalog.sources=`<h2>Recipe checks</h2>
<p>${catalog.recipes.length} ${catalog.prof} recipes. We compare <a href="https://auctionhouse.tk.gg/data/">Auction House</a> with <a href="https://sktools.gg/forever/professions/${trade}">SKTools</a> and <a href="https://wowhandbook.com/professions/${trade}/recipes/">WoW Handbook</a>. Changed ingredients and yields are held for review. Season of Discovery recipes are excluded.</p>
<p>Expand a material to compare buying and crafting. Costs assume access to listed recipes and stations. Variable outputs use the minimum yield. Unknown skill levels are excluded by the skill filter.</p>
<p>≈ uses current asks while stack prices load. Profit assumes all units sell after the AH fee. Deposits, tools and station setup are excluded. Estimated sales can include cancellations.</p>`

if(['mining','skinning','fishing','cooking','enchanting','first-aid'].includes(trade)){
 catalog.sources=`<h2>Recipe checks</h2><p>${catalog.recipes.length} ${catalog.prof} recipes checked against the <a href="https://auctionhouse.tk.gg/data/">Auction House feed</a> and <a href="https://sktools.gg/forever/professions/${trade}">SKTools</a>. Recipes with unconfirmed outputs or changed materials are held for review.</p>
 <p>Costs compare vendor prices where known, current asks and whole intermediate crafts. Station setup and tools are excluded. Profit assumes all units sell after the AH fee. Sales estimates can include cancellations.</p>
 <p>Unverified skills display as unknown and are excluded by the skill filter.</p>`
}

if(trade==='first-aid')catalog.sources+='<p>Dense Runecloth Bandage checked against <a href="https://www.wowhead.com/forever/spell=470349">Wowhead</a>. Crystal Infused Bandage is excluded because its recipe requires a deprecated item.</p>'
if(trade==='enchanting')catalog.sources+='<p>Includes <a href="https://www.wowhead.com/forever/item=266134">Wisplight Lantern</a> in addition to auction feed recipes. Soulbound items have no auction estimates.</p>'
