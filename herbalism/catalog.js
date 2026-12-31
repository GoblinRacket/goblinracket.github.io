const gatheringBook=typeof gatherBooks==='undefined'?null:gatherBooks[document.body.className]
const gathered=gatheringBook?.items||herbItems
const catalog={prof:'Herbalism',gathering:true,icon:'trade_herbalism.jpg',cooldowns:[],vendor:{},
 recipes:gathered.map(h=>({...h,item:h.id,qty:1,r:[]})),
 names:Object.fromEntries([...Object.values(herbUses).flat().map(x=>[x[2],x[3]]),...gathered.map(h=>[h.id,h.name])]),
 icons:Object.fromEntries(gathered.map(h=>[h.id,h.icon])),
 sources:'<h2>Gathering sources</h2><p>Node skills and example zones from <a href="https://sktools.gg/forever/professions/herbalism">SKTools</a> and <a href="https://www.wowhead.com/forever/guide/professions/herbalism/overview-leveling">Wowhead Forever</a>. Bonus drops and seeds show example sources and the skill for the first listed source. Drops are not guaranteed.</p><p>Related recipes cover the supported professions, ordered by estimated sales of the finished item in 24h. Cancellations can affect sales estimates.</p>'}
if(gatheringBook?.prof==='Enchanting'){
 catalog.prof='Enchanting materials'
 catalog.icon=gatheringBook.icon
 catalog.sources='<h2>Raw materials</h2><p>Dust, essences, shards and crystals used in Enchanting. Related crafts and enchants come from the Enchanting recipe feed. Sales are estimated from listings and can include cancellations.</p>'
}else if(gatheringBook){
 const {icon,prof}=gatheringBook,key=prof.toLowerCase()
 const guide=key==='fishing'?'https://www.icy-veins.com/wow-forever/fishing/':'https://www.wowhead.com/forever/guide/professions/'+key+'/overview-leveling'
 catalog.icon=icon
 catalog.prof=prof+' gathering'
 catalog.sources=`<h2>${prof} sources</h2><p><a href="${guide}">WoW Forever guide</a> · <a href="https://sktools.gg/forever/professions/${key}">SKTools</a></p><p>Zones are examples. ${key==='mining'?'Skill refers to an example node.':key==='skinning'?'Skill depends on the creature.':'Skill depends on where you fish. Trophy catches are listed separately.'} Drops and catch rates vary.</p><p>Recipes are ordered by estimated 24h sales of the finished item. Cancellations can affect estimates.</p>`
}
const herbFactors=[
 [1,'Sales volume',25,'24h estimated sales on a log scale up to 50,000 units.'],
 [0,'Price per unit',20,'Lowest buyout on a log scale up to 100g.'],
 [2,'Supply clearance',20,'Estimated time to clear nearby supply. Under 2h earns 20, under 8h 12, under 24h 5, otherwise 0.'],
 [3,'Price momentum (3h)',20,'Full points for a 50% rise over three hours.'],
 [4,'Demand acceleration',15,'Compares the last 3h to the preceding 21h. Triple the hourly pace with at least 30 recent and 7 earlier sales earns full points.']]
function herbRow(r){
 const p=state.prices.get(r.id)||{},sale=p.ask>0?p.ask:null,old=p.previous?.[period]
 const speed=turnover(p,1),riskInfo=marketRisk(p),trend=old>0&&sale?(sale/old-1)*100:null
 let score=null,parts=null,raw=null,penalty=0
 if(speed&&(Number.isFinite(p.trend)||p.coverage<24)){
  const earlier=p.sold-p.recent
  const acceleration=!p.partialRecent&&earlier>=7&&p.recent>=10?Math.min(1,Math.max(0,(7*p.recent/earlier-1)/2))*Math.min(1,p.recent/30):0
  const log=(n,max)=>Math.min(1,Math.log1p(n)/Math.log1p(max))
  parts=[20*log(sale/100,10000),25*log(p.sold,50000),[20,12,5,0][speed.clearance],Math.min(20,Math.max(0,p.trend*.4)),15*acceleration].map(Math.round)
  raw=parts.reduce((s,v)=>s+v,0)
  ;({value:score,penalty}=adjustScore(p,raw))
 }
 return {id:r.id,name:r.name,r,sale,trend,speed,sell:speed?.hours??null,p,sold:p.observedSold??p.sold??null,score,why:{parts,raw,penalty},riskInfo,risk:riskInfo?.level??null}
}
function herbTrend(e){
 if(e.trend==null)return missing
 const approx=period===24&&e.p.windowStart
 return '<b class="'+tint(e.trend)+'" tabindex="0" data-heading="Buyout trend" data-hint="'+(approx?'From the first available price in 24h':'Change over '+period+'h')+'">'+(approx?'≈ ':'')+(e.trend>0?'+':'')+e.trend.toFixed(1)+'%</b>'
}
let openUses=null
function toggleUses(button){
 const open=button.getAttribute('aria-expanded')!=='true'
 openUses=open?expanded:null
 document.getElementById('otherUses').hidden=!open
 button.setAttribute('aria-expanded',open)
 button.textContent=open?'Show less':button.dataset.more
 if(!open)button.scrollIntoView({block:'nearest'})
}
function herbDetails(e){
 const open=openUses===e.id
 const r=e.r,uses=herbUses[e.id],sold=x=>state.prices.get(x[2])?.sold??-1
 const links=[...uses].sort((a,b)=>sold(b)-sold(a)).map(([key,id,item,name,icon,n])=>
  `<a class="use" href="../${key}/${key==='enchanting'&&!item?'enchants.html':(key==='enchanting'&&item||['mining','skinning','fishing'].includes(key))?'recipes.html':''}?recipe=${id}"><img alt="" loading="lazy" src="${icon?'https://render.worldofwarcraft.com/forever-us/icons/56/'+icon:fallbackIcon}"><span>${name}</span><small>×${n}</small></a>`)
 return `<div class="details"><section class="gather"><h3><a href="../item/?id=${r.item}">${r.name}</a></h3>
 <p>${r.skill?'Skill '+r.skill+' · ':''}${r.source}</p>
 ${r.zones.length?'<h4>Gathering zones</h4>':''}<div class="regions">${r.zones.map(z=>'<span>'+z+'</span>').join('')}</div>
 ${links.length?'<h4>Used in ('+links.length+') <small>Per craft</small></h4>'+links.slice(0,5).join(''):''}
 ${links.length>5?moreUses(links,open):''}
 <a class="wowhead" target="_blank" rel="noopener" href="https://www.wowhead.com/forever/item=${r.item}">View Item <img src="../assets/wowhead.png" alt="on Wowhead" width="18" height="18"></a></section>
 <section class="activity">${activity(e,false)}</section></div>`
}

function moreUses(links,open){
 const count=links.length-5,label='Show '+count+' more recipe'+(count===1?'':'s')
 return `<div id="otherUses" ${open?'':'hidden'}>${links.slice(5).join('')}</div>
 <button class="toggleUses" type="button" aria-expanded="${open}" aria-controls="otherUses" data-more="${label}">${open?'Show less':label}</button>`
}
