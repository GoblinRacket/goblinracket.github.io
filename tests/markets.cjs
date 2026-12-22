const assert=require('node:assert/strict'),fs=require('node:fs')
const src=['basket','markets'].map(k=>fs.readFileSync(__dirname+'/../'+k+'.js','utf8')).join('\n')
const {basket,anchors,basketIndex,marketRows,priorTotals,moverTargets,moverURL}=new Function(src+';return {basket,anchors,basketIndex,marketRows,priorTotals,moverTargets,moverURL}')()
const weights=basket.flatMap(([w,...items])=>items.map(()=>w/items.length))
for(const anchor of Object.values(anchors)){
 assert.ok(Math.abs(anchor[0]-Date.parse('2026-12-09T23:00Z'))<=21600000)
 assert.equal(anchor[1].length,18)
 assert.equal(Math.round(basketIndex(anchor[1],weights,anchor)),100)
}
const us=anchors['us-2-113']
const prices=[69000,4295,1150,2039,82750,1074,177037,11390,11566,2494,20198,33269,1445,7500,511,479,390,205]
assert.equal(basketIndex(prices,weights,us).toFixed(2),'72.59')
assert.equal(basketIndex(prices,weights,null),null)
assert.equal(basketIndex([null,...prices.slice(1)],weights,us),null)
const now=1797899547000,then=now-86400000
const rows=marketRows(now,[[now,11,22,33],[then,1,2,3]],[[then,5,6,7]])
assert.deepEqual(priorTotals(rows,now),[5,6,7])
assert.deepEqual(priorTotals(rows,now+3600000),[])
const lookup=moverTargets([{book:{prof:'Alchemy',recipes:[{item:13444,id:9961}]}}],[{id:13468}],{mining:{items:[{id:2770}]}},[{id:14344}])
assert.equal(moverURL(lookup,13444,12),'alchemy/?recipe=9961&hours=12')
assert.equal(moverURL(lookup,13468,3),'herbalism/?recipe=13468&hours=3')
assert.equal(moverURL(lookup,14344,24),'enchanting/materials.html?recipe=14344&hours=24')
assert.equal(moverURL(lookup,12434,3),'item/?id=12434&hours=3')
