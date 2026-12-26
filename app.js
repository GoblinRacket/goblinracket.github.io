function tradeRows(key){
 const book=tradeBooks[key]
 return book.recipes.map(r=>[r.name,Object.fromEntries(r.r.map(([i,n])=>[book.names[i],n]))])
}
const summaries=new Map()
function gatheringRows(key){
 return [...gatherBooks[key].items.map(i=>[i.name,Object.fromEntries([i.source,...i.zones].map(z=>[z,1]))]),...tradeRows(key).map((r,i)=>[...r,true,tradeBooks[key].recipes[i].alias])]
}
const jobs=[
 ['Alchemy','trade_alchemy','Potions, flasks & elixirs','Crafting',catalog.recipes.map(r=>[r.name,Object.fromEntries(r.r.map(([i,n])=>[catalog.names[i],n]))])],
 ['Blacksmithing','trade_blacksmithing','Weapons, armor & tools','Crafting',tradeRows('blacksmithing')],
 ['Enchanting','trade_engraving','Enchants, rods & wands','Crafting',[...enchantingMaterials.map(m=>[m.name,{},'materials']),...enchantBook.recipes.map(r=>[r.alias,Object.fromEntries(r.r.map(([id,n])=>[enchantBook.names[id],n]))]),...tradeRows('enchanting').map(r=>[...r,true])]],
 ['Engineering','trade_engineering','Gadgets, bombs & ammo','Crafting',tradeRows('engineering')],
 ['Leatherworking','trade_leatherworking','Leather, mail & kits','Crafting',leatherCatalog.recipes.map(r=>[r.name,Object.fromEntries(r.r.map(([i,n])=>[leatherCatalog.names[i],n]))])],
 ['Tailoring','trade_tailoring','Cloth armor, bags & bolts','Crafting',tradeRows('tailoring')],
 ['Herbalism','trade_herbalism',herbItems.length+' items · Herbs, seeds & drops','Gathering',herbItems.map(h=>[h.name,{}])],
 ['Mining','trade_mining','Ore, bars & stone','Gathering',gatheringRows('mining')],
 ['Skinning','inv_misc_pelt_wolf_01','Leather, hides & scales','Gathering',gatheringRows('skinning')],
 ['Cooking','inv_misc_food_15','Meals, buffs & campfires','Secondary',tradeRows('cooking')],
 ['Fishing','trade_fishing','Fish & aquatic catches','Secondary',gatheringRows('fishing')],
 ['First Aid','spell_holy_sealofsacrifice','Bandages & healing potions','Secondary',tradeRows('first-aid')]
]
const $=s=>document.querySelector(s), grid=$('#grid'),q=$('#search'),modal=$('dialog'),inside=$('#inside')
let favorites=new Set(),filter='All',favOnly=false
try{favorites=new Set(JSON.parse(localStorage.getItem('goblinStars')||'[]'))}catch{}
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>'
const pic=j=>'<img class="pic" alt="" src="assets/'+j[1]+'.jpg">'
const favorite=j=>'<button class="fav '+(favorites.has(j[0])?'on':'')+'" aria-label="Favorite '+j[0]+'" aria-pressed="'+favorites.has(j[0])+'">'+icon('star')+'</button>'
function toggle(j){
 if(!favorites.delete(j[0]))favorites.add(j[0])
 try{localStorage.setItem('goblinStars',JSON.stringify([...favorites]))}catch{}
 render()
}
const query=()=>q.value.toLowerCase().trim()
const matches=r=>[r[0],r[3]||'',...Object.keys(r[1])].some(v=>v.toLowerCase().includes(query()))
function render(){
 grid.replaceChildren()
 $('#saved').classList.toggle('on',favOnly)
 $('#saved').setAttribute('aria-pressed',favOnly)
 $('.heading h2').textContent=favOnly?'Favorites':'Professions'
 for(const b of $('#filters').children)b.setAttribute('aria-pressed',filter===b.textContent)
 for(const j of jobs){
  if((favOnly&&!favorites.has(j[0]))||(filter!=='All'&&filter!==j[3]))continue
  const hit=j[4].find(matches)
  if(!hit&&!(j[0]+' '+j[2]).toLowerCase().includes(query()))continue
  const card=document.createElement('article')
  card.className='card'
  card.innerHTML='<button class="open">'+pic(j)+'<span><strong>'+j[0]+'</strong><small>'+(query()&&hit?hit[0]:summaries.get(j[0])||j[2])+'</small></span>'+icon('arrow')+'</button>'+favorite(j)
  card.querySelector('.fav').onclick=()=>toggle(j)
  card.querySelector('.open').onclick=()=>{
   const path=j[0].toLowerCase().replace(' ','-')
   location.href=path+'/'+(query()&&hit?(hit[2]==='materials'?'materials.html':hit[2]?'recipes.html':path==='enchanting'?'enchants.html':''):'')+(query()&&hit?'?q='+encodeURIComponent(query()):'')
  }
  grid.append(card)
 }
 $('#empty').hidden=!!grid.children.length
 $('#empty p').textContent=favOnly&&!favorites.size?'Star a profession to save it here.':'No professions match these filters.'
}
for(const section of ['All','Crafting','Gathering','Secondary']){
 const b=document.createElement('button')
 b.textContent=section;b.onclick=()=>{filter=section;render()};$('#filters').append(b)
}
function reset(){q.value='';filter='All';favOnly=false;render()}
$('#empty button').onclick=reset
$('nav a').onclick=reset
$('#saved').onclick=()=>{favOnly=!favOnly;filter='All';q.value='';render();$('#professions').scrollIntoView({block:'nearest'})}
q.oninput=render
$('.clearSearch').onclick=()=>{q.value='';render();q.focus()}
document.onkeydown=e=>{
 if(document.querySelector("dialog[open]"))return
 if(e.key==='Escape'&&document.activeElement===q&&q.value){e.preventDefault();q.nextElementSibling.click();return}
 if(e.key==='/'&&document.activeElement!==q){e.preventDefault();q.focus()}
 else if(e.key==='Enter'&&document.activeElement===q) $('.open')?.click()
}
function show(content){inside.innerHTML=content;if(!modal.open)modal.showModal()}
$('#close').onclick=()=>modal.close()
modal.onclick=e=>{if(e.target===modal){
 const r=modal.getBoundingClientRect()
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()
}}
$('#about').onclick=()=>show('<h2>Data & credits</h2><p>Hourly market estimates cover all 12 professions. Enchantment costs exclude tips and reusable tools.</p><p>Profession references and camp recipes from <a href="https://foreverwow.app/en/professions/">Forever Campfire</a>. Market data from <a href="https://auctionhouse.tk.gg/data/">Auction House</a> and Blizzard hotfixes. Check quantities in game after patches.</p><p>World of Warcraft and profession icons belong to Blizzard Entertainment. Icons sourced via <a href="https://www.wowhead.com/">Wowhead</a>. Goblin Racket is an independent fan project.</p><a href="assets/OFL.txt">Cinzel font license</a>')
render()
