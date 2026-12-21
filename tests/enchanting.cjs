const fs=require('node:fs'),assert=require('node:assert/strict')
const read=k=>fs.readFileSync(__dirname+'/../'+k+'.js','utf8')
const input=['enchanting/spells','enchanting/costs','enchanting/baseline','alchemy/model'].map(read).join('\n')
const ctx=new Function(input+`
const state={prices:parseMarket(baseline),time:720*3600000}
const windows={'1D':[24,1],'3D':[72,3],'7D':[168,3],'1M':[720,12]},histories=new Map(),hour=3600000
let period=3
return {state,catalog,enchantCost,enchantRow,enchantSamples,audit,histories,windows}`)()
const {state,catalog,enchantCost,enchantRow,enchantSamples,audit,histories,windows}=ctx
assert.equal(catalog.recipes.length,170)
for(const r of catalog.recipes){
 assert.ok(!r.item&&r.r.every(([i,q])=>catalog.names[i]&&q>0))
 assert.equal(enchantCost(r,()=>1),r.r.reduce((s,[,q])=>s+q,0))
}
const r=catalog.recipes.find(r=>r.name==='Crusader')
assert.deepEqual(r.r,[[14344,4],[12811,2]])
const feed={recipes:structuredClone(catalog.recipes)}
assert.equal(audit(feed).pending.size,0)
feed.recipes[0].r[0][1]++
assert.equal(audit(feed).pending.size,1)
for(const [id] of r.r){
 state.prices.set(id,{ask:50,previous:{3:100}})
 histories.set(id,new Map(Array.from({length:720},(_,i)=>[i+1,{t:(i+1)*3600000,ask:50}])))
}
const row=enchantRow(r)
assert.equal(row.cost,300)
assert.equal(row.trend,-50)
for(const [view,[hours,step]] of Object.entries(windows)){
 const series=enchantSamples(row,view)
 assert.equal(series.length,hours/step)
 assert.ok(series.every(x=>x.ask===300))
}
state.prices.delete(14344)
assert.equal(enchantRow(r).cost,null)
assert.equal(enchantRow(r).trend,null)
histories.get(14344).get(720).t--
assert.equal(enchantSamples(row,'1D').at(-1).ask,null)
assert.equal(enchantSamples(row,'7D').at(-1).ask,300)
for(const key of ['first-aid','enchanting']){
 const src=[key+'/catalog',key+'/baseline','trades','alchemy/model'].map(read).join('\n')
 const {catalog:c,compute,market}=new Function('document',src+';return {catalog,compute,market:parseMarket(baseline)}')({body:{className:key}})
 assert.equal(c.recipes.length,key==='first-aid'?31:56)
 assert.ok(!c.recipes.some(x=>x.r.some(([id])=>id===23567)))
 for(const r of c.recipes){
  assert.ok(r.item&&r.qty>0)
  const e=compute(r,market,new Map(),5)
  if(r.bop)assert.equal(e.profit,null)
 }
}
console.log('Passed First Aid and Enchanting costs, recipes, history and tradeability checks')

const materials=new Function(['catalog','spells','materials','uses'].map(file=>read('enchanting/'+file)).join('\n')+
 '\nreturn {items:enchantingMaterials,uses:herbUses,books:[tradeBooks.enchanting,enchantBook]}')()
assert.equal(new Set(materials.items.map(m=>m.id)).size,25)
assert.deepEqual([...new Set(materials.items.map(m=>m.cat))],['Dust','Essences','Shards','Crystals'])
for(const m of materials.items){
 assert.ok(m.name && m.icon && materials.uses[m.id].length)
 for(const [,id,item,,,n] of materials.uses[m.id]){
  const recipe=materials.books[item==null?1:0].recipes.find(r=>r.id===id)
  assert.ok(recipe.r.some(([i,q])=>i===m.id && q===n))
 }
}
