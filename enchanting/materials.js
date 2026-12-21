// Keep the material list and reverse links in sync with both Enchanting catalogs.
const enchantingMaterials = (() => {
 const books=[tradeBooks.enchanting,enchantBook]
 const names=Object.assign({},...books.map(b=>b.names))
 const icons=Object.assign({},...books.map(b=>b.icons))
 const categories={
  Dust:[10940,11083,11137,11176,16204],
  Essences:[10938,10939,10998,11082,11134,11135,11174,11175,16202,16203],
  Shards:[10978,11084,11138,11139,11177,11178,14343,14344],
  Crystals:[20725,248819]
 }
 return Object.entries(categories).flatMap(([cat,ids])=>ids.map(id=>({
  id,name:names[id],icon:icons[id],cat,source:cat,zones:[],skill:null
 })))
})()
