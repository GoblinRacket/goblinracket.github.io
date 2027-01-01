catalog.useComponents=true
function displayCost(a){
 if(a.method==='Farm')return '—'
 return (a.estimate&&a.total!=null?'≈ ':'')+money(a.total)
}
function materialLine(a){
 const label=a.method==='Farm'?'Farm':a.plan?.use?'Craft':a.method==='Vendor'?'Vendor':a.method==='AH + vendor'?'AH + vendor':a.total==null?'No price':'Buy'
 return `<div class="material"><span>${watchItems.material(a.id,a.n,catalog,state)}</span><span class="method ${a.plan?.use?'up':''}">${label}</span><span>${displayCost(a)}</span></div>`
}
function materialTree(a){
 if(!a.plan)return materialLine(a)
 const {purchase,make,parts,extra,use}=a.plan
 return `<details class="route" data-part="${a.id}"><summary>${materialLine(a)}</summary>
 <div class="subparts"><div class="compare"><span>Buy ${displayCost(purchase)}</span><span>Craft ${parts.some(p=>p.estimate)&&make!=null?'≈ ':''}${money(make)}</span></div>
 ${extra?'<small>'+fmt(extra)+' left over</small>':''}
 ${parts.map(materialTree).join('')}
 ${use&&purchase.total!=null?'<p class="saving">Save '+money(purchase.total-make)+' by crafting</p>':make!=null&&purchase.total<make?'<p class="saving">Save '+money(make-purchase.total)+' by buying</p>':''}</div></details>`
}
catalog.materials=x=>`<div class="material headingLW"><span>Material</span><span>Source</span><span>Total</span></div>${x.parts.map(materialTree).join('')}`
