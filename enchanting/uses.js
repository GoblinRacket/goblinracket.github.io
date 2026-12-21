const herbUses=Object.fromEntries(enchantingMaterials.map(({id})=>[id,[]]))
for(const book of [tradeBooks.enchanting,enchantBook]){
 for(const r of book.recipes){
  for(const [id,n] of r.r){
   herbUses[id]?.push(['enchanting',r.id,r.item,r.alias||r.name,book.icons[r.item],n])
  }
 }
}
;(globalThis.gatherBooks??={}).enchanting={
 prof:'Enchanting',icon:enchantBook.icon,items:enchantingMaterials
}
