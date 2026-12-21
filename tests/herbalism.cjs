const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const read=k=>fs.readFileSync(__dirname+'/../'+k+'.js','utf8')
const ctx=vm.createContext({assert})
vm.runInContext(['herbalism/items','herbalism/uses','herbalism/catalog','herbalism/baseline','alchemy/model','basket'].map(read).join('\n')+`
assert.equal(new Set(herbItems.map(r=>r.id)).size,41)
assert.equal(basket.reduce((t,[v])=>t+v,0),100)
for(const [,values] of Object.values(anchors)){
 assert.equal(values.length,18)
 assert.ok(values.every(n=>n>0))
}
let period=3
const state={prices:parseMarket(baseline)}
for(const r of catalog.recipes){
 assert.ok(r.zones.length&&r.source&&r.skill)
 const e=herbRow(r)
 if(e.score!=null)assert.ok(e.score>=0&&e.score<=100)
 assert.ok(!e.riskInfo?.reasons.some(s=>s.includes('Craft cost')))
}
const r=catalog.recipes.find(r=>r.id===13463)
assert.ok(herbUses[r.id].some(x=>x[3]==='Major Mana Potion'&&x[5]===2))
state.prices.clear()
assert.equal(herbRow(r).score,null)
state.prices.set(r.id,{ask:150,previous:{3:100,12:300},trend:50,depth5:5,listings:2,recent:90,sold:180})
assert.equal(herbRow(r).trend,50)
const score=herbRow(r).score
period=12
assert.equal(herbRow(r).trend,-50)
assert.equal(herbRow(r).score,score)
Object.assign(state.prices.get(r.id),{recent:0,sold:0})
assert.ok(herbRow(r).score<=10)
`,ctx)
console.log('Passed Herbalism, related recipes, gathering scores and GMI basket checks')
