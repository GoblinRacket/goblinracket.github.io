const fs=require('node:fs'),assert=require('node:assert/strict')
const src=fs.readFileSync(__dirname+'/../alchemy/history.js','utf8')
const {demandTone,summaryOf,historyGroups}=new Function(src.slice(src.indexOf('function demandTone'),src.indexOf('function historyTable'))+';return {demandTone,summaryOf,historyGroups}')()
for(const [n,tone] of [[0,'weak'],[4,'weak'],[5,'moderate'],[10,'moderate'],[11,'strong'],[null,'']]){
 assert.equal(demandTone(n,10),tone)
}
assert.equal(demandTone(10,0),'')
const points=Array.from({length:720},(_,i)=>({t:i,ask:100+i,listed:i,sold:1}))
for(const [view,n,width] of [['1D',24,1],['3D',24,3],['7D',7,24],['1M',30,24]]){
 const groups=historyGroups(points,view,t=>Math.floor(t/24))
 assert.equal(groups.length,n)
 assert.equal(groups[0].start,720-width)
 assert.equal(groups[0].end,719)
}
assert.deepEqual(summaryOf(points.slice(0,3)),{avg:101,low:100,high:102,sold:3,listed:1,complete:true,coverage:[3,3,3]})
const missing=summaryOf([{ask:10,sold:0},{ask:null,listed:10}])
assert.equal(missing.complete,false)
assert.equal(missing.sold,0)
assert.equal(missing.listed,10)
assert.equal(missing.low,10)
assert.equal(summaryOf([{}]).sold,null)
