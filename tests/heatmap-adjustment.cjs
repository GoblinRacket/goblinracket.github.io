const assert=require('node:assert/strict')
const {summarize}=new Function(require('fs').readFileSync(__dirname+'/../heatmap.js','utf8')+';return marketHeat')()
const start=Date.UTC(2026,11,7)/3600000,end=start+671
const point=h=>{
 const i=(h-start)%168,scale=h>end-168?1:3
 return {price:scale*(i===0?80:i===1?120:100),sold:10,stock:20}
}
for(const buy of [true,false]){
 const map=summarize(end,'UTC',point,buy)
 assert.equal(map.shifted,true)
 assert.equal(map.cells[0].estimate,80)
 assert.equal(map.cells[1].estimate,120)
 assert.equal(map.cells[0].price,240)
 assert.equal(map.best[0].i,buy?0:1)
 assert.equal(summarize(end,'UTC',h=>h>end-168&&h<=end-50?null:point(h),buy).shifted,false)
}
const a=summarize(end,'UTC',point,true,true)
assert.equal(a.base,100)
assert.equal(a.best[0].price,80)
assert.equal(a.best[0].historical,240)
assert.equal(a.best[0].originalScore,summarize(end,'UTC',point,true).best[0].score)
assert.equal(summarize(end,'UTC',()=>({price:1,stock:5}),true).shifted,false)
