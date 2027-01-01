const columns=catalog.enchants?[['name','Enchantment'],['slot','Slot'],['cost','Material cost'],['trend','Cost Trend']]:catalog.gathering?[['name','Item'],['sale','AH price'],['trend','Price Trend'],['sell','Sell Speed'],['sold','Est. sold 24h'],['score','Racket Score'],['risk','Risk']]:[['name','Item'],['cost','Craft cost'],['sale','AH price'],['profit','Profit'],['trend','Profit Trend'],['sell','Sell Speed'],['sold','Est. sold 24h'],['score','Racket Score'],['risk','Risk']]
columns.push(['action','Recommendation'])
const actionChoices=catalog.enchants?['Buy Materials','Hold']:catalog.gathering?['Buy','Sell','Hold']:['Buy','Sell','Buy Materials','Hold']
const actionFilter=new Set()
const picker=document.createElement('details')
picker.className='actionPicker'
picker.innerHTML='<summary>Recommendation</summary><div>'+actionChoices.map(x=>'<label><input type="checkbox" value="'+x+'">'+x+'</label>').join('')+'<button type="button">Clear</button></div>'
$('advanced').before(picker)
function syncPicker(){
 picker.querySelector('summary').textContent=actionFilter.size?'Recommendation ('+actionFilter.size+')':'Recommendation'
 for(const box of picker.querySelectorAll('input'))box.checked=actionFilter.has(box.value)
}
picker.onchange=ev=>{
 const b=ev.target
 if(b.checked)actionFilter.add(b.value)
 else actionFilter.delete(b.value)
 syncPicker();filter()
}
picker.querySelector('button').onclick=()=>{actionFilter.clear();syncPicker();filter()}
document.addEventListener('click',e=>{if(!picker.contains(e.target))picker.open=false})
picker.onkeydown=e=>{if(e.key==='Escape'){picker.open=false;picker.querySelector('summary').focus()}}
function actionHour(){
 const age=Date.now()-state.time
 return !state.signals||state.message||age>=7200000?-1:Math.max(0,Math.floor(Date.now()/3600000)-Math.floor(state.time/3600000))
}
let actionSlot=-1
function tableSignal(r,blocked){
 if(actionSlot<0)return []
 const a=!catalog.enchants&&!r.bop&&state.signals.items[r.item]
 const mats=!catalog.gathering&&!blocked&&state.signals.materials[(catalog.enchants?'e':'r')+r.id]?.[actionSlot]
 return [a,mats].filter(Boolean)
}
function actionRank(signals){
 const key=signals[0]?.[0]
 return key==='Sell'?(signals.length>1?6:5):key==='Buy'?(signals.length>1?4:3):key==='Buy Materials'?2:key==='Hold'?(signals.length>1?2:1):null
}
const attrText=v=>String(v).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;')
function badges(e){
 if(!e.signals.length)return '<span class="noSignal" tabindex="0" data-heading="Recommendation" data-hint="Waiting for sufficient current market data">—</span>'
 return '<span class="tableSignals">'+e.signals.map(([name,confidence,reason])=>'<span tabindex="0" class="tradeBadge" data-kind="'+attrText(name)+'" data-heading="'+attrText(name+(confidence?' · '+confidence+' confidence':''))+'" data-hint="'+attrText(reason)+'">'+(name==='Buy Materials'?'Buy Mats':attrText(name))+'</span>').join('')+'</span>'
}
const fallbackIcon='../assets/'+(catalog.icon||'trade_alchemy.jpg')
const stars=new Set(saved(storagePrefix+'stars',[]))
const outputs=new Map(catalog.recipes.filter(r=>r.item&&!r.bop&&!catalog.enchants).map(r=>[r.id,r]))
// Preserve recipe-only stars for non-tradeable outputs and casts.
const oldStars=watchItems.read()
let migrated=false
for(const id of stars){
 const r=outputs.get(id)
 if(!r)continue
 if(!oldStars.some(i=>i.id===r.item))oldStars.push(watchItems.entry(r.item,r.name))
 migrated=true
}
if(migrated&&watchItems.put(oldStars))save(storagePrefix+'stars',[...stars].filter(id=>!outputs.has(id)))
function syncStars(){
 for(const [id,r] of outputs)watchItems.has(r.item)?stars.add(id):stars.delete(id)
}
syncStars()
window.addEventListener('watchchange',()=>{syncStars();refresh()})
let order=catalog.enchants?[['name',1]]:[['score',-1]],expanded=null,batch=1
function toggle(id){return $(id).getAttribute('aria-pressed')==='true'}
function star(id){return '<button class="star" data-star="'+id+'" aria-label="Favorite item" aria-pressed="'+stars.has(id)+'">'+(stars.has(id)?'★':'☆')+'</button>'}
function goldBudget(){
 return $('budget').value===''?Infinity:Math.round(+$('budget').value*10000)
}
function computeRow(r,n=1,budget=goldBudget()){
 if(catalog.enchants)return enchantRow(r)
 if(catalog.gathering)return herbRow(r)
 return compute(r,state.prices,state.books,state.fee,state.check?.pending.includes(r.id),n,period,budget)
}
function scoreBadge(e){
 const score=e.score
 const tone=score==null?'':score>=75?'good':score<40?'bad':''
 return `<button class="score ${tone}" data-info="${e.id}" aria-haspopup="dialog" aria-label="Racket Score ${num(score)}. View score breakdown" data-heading="Racket Score · ${num(score)}" data-points="${grHints.score(e)}" data-hint="${score==null?'Missing price, demand or trend history.':e.profit<=0?'No positive net profit.':'Score breakdown unavailable.'}">${num(score)}</button>`
}
const requestedHours=Number(new URLSearchParams(location.search).get("hours"))
let period=[3,12,24].includes(requestedHours)?requestedHours:[3,12,24].includes(saved('trendHours',3))?saved('trendHours',3):3
function deltaText(now,old){
 if(now==null||old==null||old<=0)return missing
 return (now>old?'+':'')+((now/old-1)*100).toFixed(1)+'%'
}
function trendLabel(e,expandedView=false){
 const a=e.before,d=e.change
 const cost=deltaText(e.cost,a.cost),sale=deltaText(e.sale,a.sale)
 const points=d?Number(d.rank.toFixed(1)):null
 const change=d?(points>0?'+':'')+points.toFixed(1)+'%':missing
 const interval=a.approximate?'≈24h (23h available)':period+'h'
 const windowLabel=a.approximate?'≈24H':period+'H'
 if(expandedView)return `<div class="changes" role="group" aria-label="Trends per unit · ${interval}" ${a.approximate?'tabindex="0" data-heading="24H estimate" data-hint="23 hours of history available"':''}><span>Craft Cost (${windowLabel}) <b class="${cost===missing?'':tint(a.cost-e.cost)}">${cost}</b></span><span>AH Price (${windowLabel}) <b class="${sale===missing?'':tint(e.sale-a.sale)}">${sale}</b></span></div>`
 if(!d)return missing
 const hint=['Previous profit '+money(a.profit/e.r.qty,false),'Current profit '+money(e.profit/e.r.qty,false),(d.delta>0?'+ ':d.delta<0?'− ':'')+(d.delta>0?'Up ':d.delta<0?'Down ':'Change ')+money(Math.abs(d.delta)/e.r.qty,false)].join('\n')
 return `<span class="profitTrend ${tint(points)}" tabindex="0" data-heading="Profit per unit · ${interval}" data-hint="${hint}">${a.approximate&&d.rank!=null?'≈ ':''}${change}</span>`
}
function riskLabel(e){
 if(e.risk==null)return missing
 const hint=grHints.risk(e)
 return `<span class="risk risk${e.risk}" tabindex="0" data-heading="${riskNames[e.risk]} risk" data-hint="${hint}">${riskNames[e.risk]}</span>`
}
function headerHint(k){
 if(k==='action')return catalog.enchants?'Sort by ingredient buying opportunity.':catalog.gathering?'Sort by opportunity, then Racket Score.':'Sort by opportunity, then Racket Score. Buy Mats refers to ingredients. Sell applies to existing stock.'
 if(catalog.enchants)return {name:'Select an enchantment for materials and cost history.',slot:'Equipment slot.',cost:'Lowest material prices for one enchant, excluding rods and tips.',trend:'Green means cheaper. ≈ uses the earliest price within 24 hours.'}[k]
 return {
  name:catalog.prof==='Enchanting materials'?'Select a material for related enchants, crafts and price history.':catalog.gathering?'Select an item for gathering zones, uses and price history.':'Select an item for ingredients and price history.',
  cost:'Material cost per unit, rounded to the nearest copper. ≈ uses the lowest ask for multiple units. Verify stack prices in game.',
  sale:'Lowest buyout per unit.',
  trend:catalog.gathering?'Buyout change over the selected period. ≈ uses the earliest available price within 24 hours.':'Profit change relative to prior cost or profit, whichever was larger in magnitude.\n≈ uses the nearest available hour.',
  risk:'Select a rating to see market risks.\nSeparate from Racket Score.',
  profit:'Net profit per unit after the '+state.fee+'% AH cut, assuming all units sell.',
  sell:'Estimated from recent demand and competing supply.',
  sold:'Units estimated sold in the last 24 hours. Cancellations can affect estimates.',
  score:'Up to 100 points. Click a score for the guide.'
 }[k]
}
// The table compares individual items. Budgets and scores still use whole crafts.
function tableValue(e,key){
 if(key==='action')return actionRank(e.signals)
 if(key==='sell'&&e.speed)return e.speed.band*100+Math.min(99,e.speed.hours)
 const v=e[key]
 return v!=null&&!catalog.enchants&&(key==='cost'||key==='profit')?v/e.r.qty:v
}
function yieldText(r,n=1){
 return r.max?(n*r.qty)+'–'+(n*r.max):String(n*r.qty)
}
// Only the one-craft table model is reusable. Expanded batch calculations
// always read the current quantity and history.
let tableInputs=[],tableModels=new Map()
function tableModel(){
 const budget=goldBudget()
 const inputs=[state.key,state.time,state.prices,state.historyRevision,state.check,state.fee,period,budget,state.signals,state.message,actionSlot]
 if(inputs.some((value,i)=>value!==tableInputs[i])){
  tableInputs=inputs
  tableModels.clear()
 }
 return r=>{
  if(!tableModels.has(r)){
   const e=computeRow(r,1,budget)
   e.signals=tableSignal(r,e.blocked)
   tableModels.set(r,e)
  }
  return tableModels.get(r)
 }
}
function row(e){
 const im=catalog.icons[e.r.item]
 const yieldBadge=!catalog.enchants&&(e.r.max||e.r.qty>1)?`<span class="yieldBadge" tabindex="0" data-heading="Recipe yield" data-hint="Makes ${yieldText(e.r)} per craft · Table prices per unit${e.r.max?' at minimum yield':''}">×${yieldText(e.r)}</span>`:''
 const icon=im?'https://render.worldofwarcraft.com/forever-us/icons/56/'+im:fallbackIcon
 const first='<div class="cell">'+star(e.id)+'<button class="item" aria-expanded="false"><img alt="" loading="lazy" src="'+icon+'">'+e.name+yieldBadge+'</button></div>'
 const values=catalog.enchants?enchantCells(e,first):catalog.gathering?[first,money(e.sale),herbTrend(e),speedLabel(e),num(e.sold),scoreBadge(e),riskLabel(e)]:[first,
 e.blocked?'Review':(e.estimate&&e.cost!=null?'≈ ':'')+money(tableValue(e,"cost")), 
 e.r.bop?`<span class="bound">${e.r.reload?'Reload':'Soulbound'}</span>`:money(e.sale),signed(tableValue(e,"profit")),trendLabel(e),e.r.bop?missing:speedLabel(e),num(e.sold),
 scoreBadge(e),riskLabel(e)]
 values.push(badges(e))
 return '<tr class="recipe" data-id="'+e.id+'">'+values.map((v,i)=>'<td data-col="'+columns[i][0]+'" data-label="'+columns[i][1]+'">'+v+'</td>').join('')+'</tr>'
}
// Reuse the actual rows (including their loaded icons) when filtering,
// sorting or updating history. Only the selected detail is always dynamic.
const tableRows=new Map()
function paintRows(list){
 const body=$('body')
 $('detail')?.parentNode.remove()
 const visible=new Set(list.map(e=>e.id))
 for(const [id,record] of tableRows){
  if(!visible.has(id))record.node.remove()
 }
 const updates=[]
 for(const e of list){
  const prior=tableRows.get(e.id)
  if(prior?.model===e&&prior.favorite===stars.has(e.id))continue
  const html=row(e)
  if(prior?.html===html)prior.model=e
  else updates.push({id:e.id,model:e,html,favorite:stars.has(e.id)})
 }
 if(updates.length){
  const fragment=document.createElement('tbody')
  fragment.innerHTML=updates.map(x=>x.html).join('')
  const nodes=Array.from(fragment.children)
  updates.forEach((record,i)=>{
   tableRows.get(record.id)?.node.remove()
   record.node=nodes[i]
   tableRows.set(record.id,record)
  })
 }
 let next=body.firstElementChild
 for(const e of list){
  const tr=tableRows.get(e.id).node
  if(tr!==next)body.insertBefore(tr,next)
  else next=next.nextElementSibling
  const selected=e.id===expanded
  if(tr.classList.contains('selected')!==selected){
   tr.classList.toggle('selected',selected)
   tr.querySelector('.item').setAttribute('aria-expanded',String(selected))
  }
  if(selected)showDetail(tr,e)
 }
}
function showDetail(tr,e){
 tr.insertAdjacentHTML('afterend','<tr><td colspan="'+columns.length+'" class="detail" id="detail">'+details(e)+'</td></tr>')
}
function recommendation(e){
 if(e.r.bop)return ''
 const status=(text,explanation,tone='neutral')=>`<div class="rec">Recommended crafts <span tabindex="0" class="verdict ${tone}" data-heading="Recommended crafts" data-hint="${text==='Not recommended'?'− ':''}${explanation}">${text}</span></div>`
 const no=(reason,tone='skip')=>status('Not recommended',reason,tone)
 const missing=reason=>status('Unavailable',reason)
 if(cooldowns.has(e.id))return status('Cooldown limited','Check the cooldown in game before crafting.','limited')
 if(e.blocked||!state.time||Date.now()-state.time>2*hour)return missing('A verified recipe and fresh market data are required.')
 const ids=[e.r.item,...(catalog.dependencies?.(e.r)||e.r.r.map(([id])=>id))]
 const checking=()=>ids.some(id=>!loaded.has(id)||pending.has(id))
 const incomplete=()=>checking()?status('Checking…','Loading sales history and material prices.'):missing('Incomplete sales history or material prices.')
 if(e.profit==null||!e.speed)return incomplete()
 if(e.profit<=0)return no('No net profit after materials and the AH fee.','loss')
 if(!e.sold||!e.p.recent)return no('No estimated sales in the last 3 hours.')
 if(e.cost>goldBudget())return no('Gold budget reached.')
 const plan=scoreBatch(e,state.prices,state.books,state.fee,goldBudget())
 if(!plan||plan.waiting)return incomplete()
 if(!plan.count)return no((demandCheck(e.p).weak?'Unconfirmed price jump · ':'')+plan.reason)
 if(!plan.worthwhile)return no(fmt(plan.count)+' crafts would earn '+money(plan.profit,false)+' at buyout, below the 1g minimum.\n'+plan.reason)
 const stockOnly=marketSignal(e.p,histories.get(e.r.item)||new Map(),state.time,state.fee,Date.now(),!!state.message).sellPoints
 const hint=['Estimated sales in 3h: '+fmt(plan.forecast)+' units',
  (plan.stress>0?'+ ':plan.stress<0?'− ':'')+'Net after a '+(plan.drop*100).toFixed(1)+'% price drop: '+money(plan.stress,false),
  stockOnly?'− Sell applies to existing stock. Check demand before crafting':demandCheck(e.p).weak?'− Price jump lacks sales support':plan.estimated?'Check stack prices before buying':'Assumes all units sell after fees'].join('\n')
 return `<div class="rec">${stockOnly?'Batch estimate':'Recommended crafts'} ${plan.estimated?'≈ ' : ''}<button data-count="${plan.count}" data-heading="${fmt(plan.count)} ${stockOnly?'potential':'recommended'} crafts" aria-label="Use ${plan.count} crafts" data-hint="${hint}">${fmt(plan.count)}</button>
 <div class="recTotals"><span>Investment ${money(plan.cost)}</span><span>Potential profit ${signed(plan.profit)}</span></div></div>`
}
function details(e){
 if(catalog.enchants)return enchantDetails(e)
 if(catalog.gathering)return herbDetails(e)
 const r=e.r,x=computeRow(r,batch),p=e.p
 return `<div class="details recipeDetail"><section class="craft"><div class="recipeTitle"><h3>${r.bop?r.name:`<a href="../item/?id=${r.item}&amp;recipe=${r.id}">${r.name}</a>`}<a class="wowhead" target="_blank" rel="noopener" aria-label="View on Wowhead" data-heading="View on Wowhead" data-hint="Opens in a new tab" href="https://www.wowhead.com/forever/item=${r.item}"><img src="../assets/wowhead.png" alt="" width="19" height="19"></a></h3></div>
 ${r.max?'<p>Priced at minimum yield</p>':''}
 ${e.blocked?'<p class="bad">Recipe under review · pricing paused</p>':''}
 <div class="batch">Crafts <div class="step"><button data-step="-1" aria-label="Decrease crafts">−</button><input aria-label="Crafts" type="number" id="batch" value="${batch}" min="1" max="9999"><button data-step="1" aria-label="Increase crafts">+</button></div><span class="craftMeta">Skill <b>${r.skill||'—'}</b> · ${r.review?'Yield under review':r.reload?'Reloads mortar':'Makes <b>'+yieldText(r,batch)+'</b>'}</span>${cooldowns.has(r.id)?'<span class="coolNote" tabindex="0" data-heading="Cooldown limited" data-hint="Check your cooldown before crafting">Cooldown limited</span>':''}</div>
 ${cooldowns.has(r.id)?'':recommendation(e)}
 <div class="recipeMaterials">${catalog.materials?catalog.materials(x):`<div class="ingredients"><span>Material</span><span>Each</span><span>Total</span>
 ${x.parts.map(a=>`<span tabindex="0" data-heading="Material source" data-hint="${a.method}"><img alt="" src="${catalog.icons[a.id]?'https://render.worldofwarcraft.com/forever-us/icons/56/'+catalog.icons[a.id]:fallbackIcon}">${fmt(a.n)} × ${catalog.names[a.id]}</span><span tabindex="0" data-heading="Material source" data-hint="${a.method}">${money(a.total==null?null:a.total/a.n)}</span><span tabindex="0" data-heading="Material source" data-hint="${a.method}">${a.estimate?'≈ ':''}${money(a.total)}</span>`).join('')}</div>`}
 </div><div class="ledger">
 ${r.bop||e.blocked?'':`<div>Revenue <b>${money(x.gross)}</b></div>`}
 <div>Materials <b>${!r.bop&&!e.blocked&&x.cost>0?'−':''}${money(x.cost)}</b></div>
 ${r.bop||e.blocked?'':`<div>AH fee (${state.fee}%) <b>${x.fee>0?'−':''}${money(x.fee)}</b></div>
 <div class="balance ${x.profit==null?'':x.profit<0?'loss':'positive'}">${batch>1?'Batch net profit':'Net profit'} ${signed(x.profit)}</div>`}
 </div>
 </section>
 <section class="activity">${r.bop?marketHeat.wrap(e,catalog.personal(x)):activity(e,false,!e.blocked)}</section>
 ${r.bop||e.blocked?'':chartStats(e,trendLabel(e,true))}</div>`
}
let lastTime=0
function refresh(){
 if(state.initializing)return
 if(!document.querySelector('dialog[open]'))hideHint()
 stamp()
 if(expanded&&lastTime!==state.time)inspect(catalog.recipes.find(r=>r.id===expanded))
 lastTime=state.time
 const text=$('find').value.trim().toLowerCase(),category=$('category').value
 if(catalog.enchants)columns[3][1]='Cost Trend ('+period+'h)'
 else if(catalog.gathering)columns[2][1]='Price Trend ('+period+'h)'
 else columns[4][1]='Profit Trend ('+period+'h)'
 actionSlot=actionHour()
 const maxRisk=$('riskFilter').value
 const tradeable=$('tradeable')?.checked,hideCooldowns=$('cooldowns').checked
 const favorites=toggle('stars'),profitable=toggle('profit'),skill=$('skill').value
 const budgetValue=$('budget').value,budgetLimit=Math.round(+budgetValue*10000)
 const spec=$('spec')?.value
 const list=catalog.recipes.filter(r=>(!tradeable||!r.bop)&&(!spec||(r.spec||'General')===spec)&&(!hideCooldowns||!cooldowns.has(r.id))&&(!category||category===r.cat)&&(!favorites||stars.has(r.id))&&
 (!skill||(r.skill&&r.skill<=+skill))&&
 (!text||(catalog.gathering&&[r.source,...r.zones].some(z=>z.toLowerCase().includes(text)))||r.alias?.toLowerCase().includes(text)||r.name.toLowerCase().includes(text)||r.r.some(([i])=>catalog.names[i].toLowerCase().includes(text))))
 .map(tableModel()).filter(e=>(!actionFilter.size||e.signals.some(a=>actionFilter.has(a[0])))&&(maxRisk===''||e.risk!=null&&e.risk<=+maxRisk)&&(!profitable||e.profit>0)&&(!budgetValue||(e.cost!=null&&e.cost<=budgetLimit)))
 list.sort((a,b)=>{
  for(const [key,dir] of order){
   const x=tableValue(a,key),y=tableValue(b,key)
   if(x===y){
    if(key==='action'&&a.score!==b.score)return (b.score??-1)-(a.score??-1)
    continue
   }
   if(x==null)return 1
   if(y==null)return -1
   return dir*(typeof x==='string'?x.localeCompare(y):x-y)
  }
  return a.name.localeCompare(b.name)
 })
 $('heads').innerHTML=columns.map(([k,name])=>{
  const idx=order.findIndex(o=>o[0]===k)
  return '<th data-col="'+k+'" class="'+(idx>=0?'active':'')+'"><button data-heading="'+name+'" data-hint="'+headerHint(k).replaceAll('. ','.\n')+'" data-key="'+k+'">'+name+(idx<0?'':(order[idx][1]===1?' ↑':' ↓')+(order.length>1?idx+1:''))+'</button></th>'
 }).join('')
 $('count').textContent=list.length+' of '+catalog.recipes.length+(catalog.enchants?' enchantments':catalog.gathering?' items':' recipes · '+list.filter(e=>e.profit>0).length+' profitable')
 document.querySelectorAll('[data-hours]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.hours===period))
 const h=state.hours
 const coverage=h==null||h>=24||catalog.enchants?'':h+'/24 hours reported · '+(h<6?'Insufficient sales history for scoring.':(h<12?'Reduced confidence. ':'')+'Sales show reported estimates. Demand is adjusted for missing hours.')
 const msg=[state.message,coverage,state.time&&Date.now()-state.time>2*hour?'Stale data · Market estimates are over 2 hours old. Verify in game.':'',state.auditError?'Using reviewed recipes. Feed check unavailable.':''].filter(Boolean)
 $('warn').hidden=!msg.length;$('warn').textContent=msg.join(' ')
 const focused=document.activeElement?.id==='batch'
 const old=document.querySelector('.selected')?.getBoundingClientRect().top
 const value=focused?$('batch').value:null
 const openParts=[...document.querySelectorAll('.route[open]')].map(el=>el.dataset.part)
 paintRows(list)
 for(const el of document.querySelectorAll('.route'))if(openParts.includes(el.dataset.part))el.open=true
 if(focused&&$('batch'))$('batch').value=value
 const pos=document.querySelector('.selected')?.getBoundingClientRect().top
 if(old!=null&&pos!=null&&expanded){
  if(matchMedia('(max-width:600px)').matches)window.scrollBy(0,pos-old)
  else document.querySelector('.tableBox').scrollTop+=pos-old
 }
 syncCharts()
 if(focused)$('batch')?.focus({preventScroll:true})
 $('empty').hidden=!!list.length
 if(linked){
  const id=linked
  linked=null
  document.querySelector('.recipe[data-id="'+id+'"] .item')?.click()
  if(resume){
   const view=resume;resume=null
   if(view.batch>1&&$('batch'))setBatch(view.batch)
   requestAnimationFrame(()=>{
    document.querySelector('.tableBox').scrollTo(view.left,view.top)
    window.scrollTo(0,view.y)
   })
  }
 }
}
$('body').addEventListener('error',e=>{if(e.target.tagName==='IMG'&&!e.target.src.endsWith(catalog.icon||'trade_alchemy.jpg'))e.target.src=fallbackIcon},true)
$('body').onclick=e=>{
 const b=e.target.closest('button')
 if(catalog.gathering&&b?.matches('.toggleUses'))return toggleUses(b)
 if(b?.hasAttribute('data-info')||(!b?.dataset.count&&e.target.closest('[data-hint]')))return
 if(b?.dataset.step||b?.dataset.count){
  setBatch(b.dataset.count||batch+Number(b.dataset.step));return
 }
 const tr=e.target.closest('.recipe')
 if(!tr)return
 const id=Number(tr.dataset.id)
 if(e.target.closest('.star')){
  const output=outputs.get(id)
  if(output)return watchItems.toggle(output.item,output.name,state.key,state.prices.get(output.item)?.ask)
  if(!stars.delete(id))stars.add(id)
  save(storagePrefix+'stars',[...stars].filter(id=>!outputs.has(id)))
  refresh()
  return
 }
 // Expanding a recipe should not rebuild 181 rows or reload their icons.
 const previous=$('body').querySelector('.selected')
 previous?.classList.remove('selected')
 previous?.querySelector('.item').setAttribute('aria-expanded','false')
 $('detail')?.parentNode.remove()
 if(catalog.gathering)openUses=null
 expanded=expanded===id?null:id;batch=1
 const r=catalog.recipes.find(r=>r.id===expanded)
 inspect(r)
 if(r){
  tr.classList.add('selected')
  tr.querySelector('.item').setAttribute('aria-expanded','true')
  showDetail(tr,computeRow(r))
  $('detail').scrollIntoView({block:'nearest'})
 }
 syncCharts()
}
function setBatch(n){
 batch=Math.max(1,Math.min(9999,Math.floor(+n||1)))
 hideHint()
 $('detail').innerHTML=details(computeRow(catalog.recipes.find(r=>r.id===expanded)))
 syncCharts()
}
$('body').onchange=e=>{if(e.target.id==='batch')setBatch(e.target.value)}
$('heads').onclick=e=>{
 const k=e.target.dataset.key
 if(!k)return
 const i=order.findIndex(x=>x[0]===k)
 if(i===0&&e.shiftKey)order.length=1
 else if(i===0||i===1&&e.shiftKey)order[i][1]*=-1
 else order=[...(e.shiftKey?[order[0]]:[]),[k,k==='name'||k==='slot'||k==='sell'||k==='risk'?1:-1]]
 filter()
}
function filter(){
 expanded=null;inspect();refresh();document.querySelector('.tableBox').scrollTop=0
}
for(const category of [...new Set(catalog.recipes.map(r=>r.cat))].sort())$('category').add(new Option(category,category))
for(const h of houses)$('market').add(new Option(h.label,h.key))
$('market').value=selectedHouse().key
function changeMarket(){
 expanded=null;inspect()
 const h=houses.find(h=>h.key===$('market').value)||houses[0]
 switchMarket(h)
}
$('market').onchange=changeMarket
$('riskFilter').onchange=filter
const hideKey=storagePrefix+'hideCooldowns'
const hasCooldowns=catalog.recipes.some(r=>cooldowns.has(r.id))
$('cooldowns').parentElement.hidden=!hasCooldowns
$('cooldowns').checked=hasCooldowns&&saved(hideKey,false)===true
$('cooldowns').onchange=()=>{save(hideKey,$('cooldowns').checked);filter()}
if($('spec'))$('spec').onchange=$('tradeable').onchange=filter
$('note').onclick=ev=>{
 const h=+ev.target.dataset.hours
 if(![3,12,24].includes(h))return
 period=h;save('trendHours',h);refresh()
}
document.querySelector('.clearSearch').onclick=()=>{
 $('find').value=''
 filter()
 $('find').focus()
}
$('find').value=new URLSearchParams(location.search).get('q')||''
for(const key of ['find','category','skill'])$(key).oninput=filter
$('budget').oninput=()=>{refresh();if(expanded&&!$('detail')){expanded=null;inspect()}}
for(const id of ['stars','profit'])$(id).onclick=()=>{$(id).setAttribute('aria-pressed',!toggle(id));filter()}
$('advanced').onclick=()=>{
 $('more').hidden=!$('more').hidden
 $('advanced').textContent=$('more').hidden?'Filters +':'Filters −'
 $('advanced').setAttribute('aria-expanded',!$('more').hidden)
}
$('reset').onclick=$('clear').onclick=()=>{
 actionFilter.clear();syncPicker()
 $('riskFilter').value=''
 $('cooldowns').checked=false
 save(hideKey,false)
 if($('spec')){$('spec').value='';$('tradeable').checked=false}
 for(const key of ['find','category','skill','budget'])$(key).value=''
 for(const id of ['stars','profit'])$(id).setAttribute('aria-pressed',false)
 filter()
}
const modal=document.querySelector('dialog')
$('close').onclick=()=>modal.close()
$('explain').onclick=()=>explainScore()
function explainScore(id){
 const recipe=catalog.recipes.find(r=>r.id===id)
 const e=recipe&&computeRow(recipe)
 const why=e?.why,plan=why?.plan
 const batchInfo=!e?'Estimated net over the next 3 hours\nCooldown crafts count once':
  plan?.count?(plan.cooldown?'One cooldown craft':(plan.estimated?'Snapshot estimate, ':'')+plan.count+' craft'+(plan.count===1?'':'s'))+' · '+money(plan.profit,false)+' net if all sell at current buyout.':
  'No profitable batch projected from available demand, supply and budget.'
 const rows=catalog.gathering?herbFactors:[
  [5,'Estimated batch profit',30,batchInfo+'\nFull points at 50g net'],
  [4,'Profit momentum (3h)',20,'Each 5% of positive 3h Profit Trend earns one point, rounded to the nearest point.'],
  [2,'Supply clearance',15,'Estimated time to clear nearby supply. Under 2h earns 15, under 8h 9, under 24h 4, otherwise 0.'],
  [0,'Net profit per craft',10,'After the AH cut. Full points at 10g per craft.'],
  [1,'Return on investment',10,'Net profit divided by material cost. Full points at 100% ROI.'],
  [3,'Sales volume',10,'Estimated sales in 24 hours. Full points at 10,000 units.'],
  [6,'Demand acceleration',5,'Last 3h vs. previous 21h\nNeeds 10 recent and 7 earlier sales\nFull bonus at 3× pace and 30+ recent sales']
 ]
 const levels=['Stable prices and steady demand.',catalog.gathering?'Uneven demand or limited supply.':'Thin margins or uneven demand.','Sharp price swings or limited sales.','Unsupported price spikes or very little trading.']
 const note=!e?'':e.score==null?'Missing price, demand or 3h history.':e.profit<=0?'No positive net profit.':e.p.confidence<1?'Reduced confidence · 25% discount after other adjustments.':why.penalty?'Price spike without enough demand support. '+why.raw+' points − '+Math.round(100*why.penalty)+'% = '+e.score+'.':why.raw>e.score?'No estimated sales in 24h. Score capped at 10.':''
 const risks=e?.riskInfo?.reasons||[]
 const trophy='M7 3h10v6a5 5 0 0 1-10 0z M7 5H2q0 7 6 7 M17 5h5q0 7-6 7 M12 14v6 M7 21h10'
 const caution='M12 3 1 21h22z M12 9v5 M12 17v.3'
 const title=e?'<div class="guideItem">'+e.name+'</div>':''
 $('help').innerHTML=`<div class="rGuide">
 <div class="guideHead"><img src="../assets/logo.webp" alt=""><h2 id="guideTitle">Racket Guide</h2></div>
 <div class="guideTabs" role="tablist" aria-label="Guide sections">
 ${['Racket Score','Risk'].map((name,i)=>`<button role="tab" id="gt${i}" aria-controls="gp${i}"><svg aria-hidden="true" viewBox="0 0 24 24"><path d="${i?caution:trophy}"/></svg>${name}</button>`).join('')}</div>
 <section id="gp0" role="tabpanel" aria-labelledby="gt0">${title}
 <h3>Score breakdown <span>${e?num(e.score)+' / 100':'100 pts'}</span></h3>
 ${!e||why.parts?rows.map(([i,name,max,info])=>{
  const pts=e?why.parts[i]:max
  return `<div class="factor" data-heading="${name}" tabindex="0" data-hint="${info.replaceAll('. ','.\n')}"><span>${name}</span><i aria-hidden="true"><i style="width:${100*pts/(e?max:30)}%"></i></i><b>${e?pts+' / ':''}${max}</b></div>`
 }).join(''):''}
 <div class="guideRule" aria-hidden="true">◇</div>
 ${note?'<div class="guideNote">'+note+'</div>':!e?'<ul>'+(catalog.gathering?'':'<li>Break-even or loss scores zero.</li>')+'<li>No reported sales caps the score at 10.</li><li>Missing hours are excluded. With 6–11 hours, scores, sell rates and target shares are reduced by 25% and risk starts at Medium. Below 6 hours, scoring pauses.</li><li>Unsupported spikes reduce points by 15%, 30% or 50% as the price gap grows.</li><li>Accelerating sales or recurring busy hours can preserve the score.</li><li>A dash means data is missing.</li></ul>':'<div class="guideNote">Hover or tap a factor to see how it’s scored.</div>'}
 </section>
 <section id="gp1" role="tabpanel" aria-labelledby="gt1">${title}<h3>Risk levels</h3>
 ${levels.map((desc,i)=>`<div class="riskCard rc${i} ${e?.risk===i?'isCurrent':''}"><i aria-hidden="true"></i><div><b>${riskNames[i]}${e?.risk===i?' · Current':''}</b>${desc}</div></div>`).join('')}
 <div class="guideRule" aria-hidden="true">◇</div>
 ${risks.length?'<ul>'+risks.map(t=>'<li>'+t+'</li>').join('')+'</ul>':''}
 <div class="guideNote">${e&&e.risk==null?'Insufficient risk data. ':''}A demand surge can still carry high risk. We compare price jumps with recent estimated sales and available supply.</div>
 </section></div>`
 const tabs=Array.from(modal.querySelectorAll('[role=tab]'))
 function selectTab(i){
  hideHint()
  tabs.forEach((tab,j)=>{
   tab.setAttribute('aria-selected',String(i===j))
   tab.tabIndex=i===j?0:-1
   $('gp'+j).hidden=i!==j
  })
 }
 tabs.forEach((tab,i)=>{
  tab.onclick=()=>selectTab(i)
  tab.onkeydown=event=>{
   const k=event.key
   if(!['ArrowLeft','ArrowRight','Home','End'].includes(k))return
   event.preventDefault()
   const j=k==='Home'?0:k==='End'?1:1-i
   selectTab(j);tabs[j].focus()
  }
 })
 selectTab(0)
 modal.setAttribute('aria-labelledby','guideTitle')
 modal.addEventListener('close',()=>{modal.removeAttribute('aria-labelledby');hideHint()},{once:true})
 modal.showModal()
 modal.scrollTop=0
}
$('sources').onclick=()=>{
 $('help').innerHTML=catalog.sources||'<h2>Recipe checks</h2><p>181 Alchemy recipes from the <a href="https://auctionhouse.tk.gg/data/">Battle.net-derived feed</a> reviewed December 20, 2026. Season of Discovery excluded. Changes require review before pricing.</p><p>26 material changes matched <a href="https://worldofwarcraft.blizzard.com/en-us/news/24315281/wow-forever-hotfixes-december-18-2026">Blizzard hotfixes</a> and <a href="https://www.method.gg/wow-forever/all-alchemy-recipes-and-best-alchemy-consumables-in-wow-forever">Method</a>. Remaining ingredients matched <a href="https://guildloot.de/en/beruf/forever/alchemy/">GuildLoot</a>. Profit assumes a sale at the current ask after the automatic AH fee (15% on Blackwater, 5% on Horde and Alliance). Deposits, cooldowns and extra procs are excluded. Estimated sales may include cancellations. Cooldown filter based on <a href="https://wow-forever.gg/professions/alchemy/">WoW Forever Alchemy</a>. Skill and source information is partial. Skill filters exclude unknown levels.</p><p>Unit vial prices assume packs of five. Costs use lowest asks until the expanded view can check stack depth. Estimated sales require complete periods. * RP market assignments are inferred by the provider.</p>'
 modal.showModal()
}
document.onkeydown=e=>{if(!modal.open&&!$('large').open&&e.key==='/'&&!e.target.matches('input')){e.preventDefault();$('find').focus()}}
$('stamp').insertAdjacentHTML('afterend',zonePicker())
// Restore a drill-down even when the browser evicts its back/forward cache.
let resume=performance.getEntriesByType('navigation')[0]?.type==='back_forward'?history.state?.recipeView:null
document.addEventListener('click',ev=>{
 if(!ev.target.closest('#detail a[href*="item/?id="]'))return
 const box=document.querySelector('.tableBox')
 const fields={}
 for(const id of ['find','category','skill','budget','riskFilter','spec','tradeable','cooldowns']){
  const el=$(id)
  if(el)fields[id]=el.type==='checkbox'?el.checked:el.value
 }
 history.replaceState({...history.state,recipeView:{expanded,batch,order,fields,actions:[...actionFilter],period,stars:toggle('stars'),profit:toggle('profit'),top:box.scrollTop,left:box.scrollLeft,y:scrollY}},'')
},true)
if(resume){
 for(const a of resume.actions||[])actionFilter.add(a)
 syncPicker()
 for(const [id,v] of Object.entries(resume.fields)){
  const el=$(id)
  if(el)el[el.type==='checkbox'?'checked':'value']=v
 }
 for(const id of ['stars','profit'])$(id).setAttribute('aria-pressed',resume[id])
 order=resume.order;period=resume.period
}
let linked=resume?.expanded||Number(new URLSearchParams(location.search).get('recipe'))
changeMarket()
if(!catalog.gathering)checkRecipes()
setInterval(()=>{if(actionHour()!==actionSlot||state.time&&Date.now()-state.time>2*hour&&$('stamp').dataset.age!=='old')refresh();else stamp()},60000)
