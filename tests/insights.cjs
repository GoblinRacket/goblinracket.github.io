const assert=require('node:assert/strict')
const {aggregate}=new Function(require('fs').readFileSync(require.resolve('../insights.js'),'utf8')+';return marketInsights')()
const end=Date.UTC(2026,11,28,17)/3600000
const rows=[[end-672,999,999],[end-504,20,15],[end-336,0,5],[end-168,null,20],[end,100,10],[end+1,200,15]]
const gold=aggregate(rows,1,'America/Chicago',end)
assert.equal(gold.length,168)
assert.deepEqual(gold[11],{i:11,n:3,value:20})
assert.equal(gold.filter(c=>c.n).length,1)
assert.deepEqual(aggregate(rows,2,'UTC',end)[17],{i:17,n:4,value:12.5})
assert.equal(aggregate([],2,'UTC',end)[17].value,null)
