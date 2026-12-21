const assert=require('node:assert/strict'),fs=require('node:fs')
for(const [prof,count] of [['tailoring',415],['blacksmithing',442],['engineering',243]]){
 const src=[prof+'/catalog',prof+'/baseline','trades','alchemy/model'].map(f=>fs.readFileSync(__dirname+'/../'+f+'.js','utf8')).join('\n')
 const {catalog:c,baseline,compute,audit,parseMarket}=new Function('document',src+';return {catalog,baseline,compute,audit,parseMarket}')({body:{className:prof}})
 const rows=c.recipes,find=name=>rows.find(r=>r.name===name)
 assert.equal(rows.length,count)
 assert.equal(new Set(rows.map(r=>r.id)).size,count)
 const market=parseMarket(baseline)
 for(const r of rows){
  assert(Number.isInteger(r.qty)&&r.qty>0&&r.r.length>0)
  assert(r.r.every(([id,n])=>n>0&&c.names[id]))
  const x=compute(r,market,new Map(),5)
  if(r.bop)assert.equal(x.profit,null)
  if(x.profit!=null)assert.equal(x.profit,x.sale*r.qty-x.fee-x.cost)
 }
 const recipes=rows.filter(r=>!r.extra).map(r=>({...r,prof:c.prof,qty:r.feed?.[0]??r.qty,r:r.feed?.[1]??r.r}))
 assert.equal(audit({recipes}).pending.size,0)
 const target=recipes.find(r=>r.feed)||recipes[0]
 target.r=[...target.r,[999999,1]]
 assert(audit({recipes}).pending.has(target.id))
 if(prof==='tailoring'){
  assert.equal(find('Black Silk Pack').r.find(([i])=>i===4305)[1],6)
  assert(find('Mooncloth').cd)
  assert(find('White Wedding Dress').r.some(([i,n])=>i===2324&&n===1))
  assert(c.dependencies(find('Runecloth Bag')).includes(14047))
 }else if(prof==='blacksmithing'){
  assert.equal(find('Arcanite Reaper').spec,'Master Axesmith')
  assert.equal(find('Arcanite Reaper').station,'Master Forge')
  assert.equal(c.vendor[18567],150000)
 }else{
  for(const name of ['SAF-T Tabs','SAF-T Copper Bomb'])assert(find(name).r.some(([i])=>i===2589))
  assert.equal(find('Swiftstrike Shot').qty,200)
  assert(!find('Swiftfeather Arrow').bop)
  assert.equal(find('Iron Grenade').qty,2)
  assert.equal(find('Iron Grenade').max,4)
  assert(find('The Mortar: Reloaded').reload)
  assert(!find('Goblin Mortar').reload)
 }
 console.log(prof,count,'recipes checked')
}
