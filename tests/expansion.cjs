const fs=require('node:fs'),assert=require('node:assert/strict')
const read=k=>fs.readFileSync(__dirname+'/../'+k+'.js','utf8')
for(const [key,count,total] of [['mining',17,41],['skinning',3,41],['cooking',125,0],['fishing',3,67]]){
 const code=[key+'/catalog',key+'/baseline','trades','alchemy/model'].map(read).join('\n')
 const doc={body:{className:key}}
 const {catalog,prices,compute,audit}=new Function('document',code+';return {catalog,prices:parseMarket(baseline),compute,audit}')(doc)
 assert.equal(catalog.recipes.length,count)
 const pending=audit({recipes:catalog.recipes}).pending
 assert.equal(pending.size,key==='cooking'?2:0)
 assert.equal(new Set(catalog.recipes.map(x=>x.id)).size,count)
 for(const r of catalog.recipes){
  assert.ok(r.r.every(([id,n])=>n>0&&catalog.names[id]))
  for(const cut of [5,15]){
   const row=compute(r,prices,new Map(),cut)
   if(r.review)assert.equal(row.profit,null)
   if(row.profit!=null)assert.equal(row.profit,row.sale*r.qty-Math.floor(row.sale*r.qty*cut/100)-row.cost)
  }
 }
 if(key==='mining')assert.equal(catalog.recipes.find(x=>x.item===2841).qty,2)
 if(total){
  const gather=[key+'/items',key+'/uses',key+'/gather-baseline','herbalism/catalog','alchemy/model'].map(read).join('\n')
  const {rows,uses}=new Function('document',gather+';return {rows:catalog.recipes,uses:herbUses}')(doc)
  assert.equal(new Set(rows.map(x=>x.id)).size,total)
  for(const x of rows){
   assert.ok(x.name&&x.source&&Array.isArray(uses[x.id]))
   for(const [prof,rid,item,,,qty] of uses[x.id]){
    const raw=read(prof+(item==null?'/spells':'/catalog')),recipes=JSON.parse(raw.slice(raw.indexOf('{"')).trim().replace(/;$/,'')).recipes
    assert.ok(recipes.some(r=>r.id===rid&&r.item===item&&r.r.some(([id,n])=>id===x.id&&n===qty)))
   }
  }
 }
 console.log(key,count,'recipes checked and',total,'gathering entries')
}
