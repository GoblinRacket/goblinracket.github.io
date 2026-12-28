const assert=require('node:assert/strict')
const js=require('node:fs').readFileSync(__dirname+'/../heatmap.js','utf8')
const {basket,summarize}=new Function(js+';return marketHeat')()
const parts=[[1,2],[2,1],[3,1]]
const at=id=>({1:{ask:100,listed:13},2:{ask:200,listed:20},3:{ask:900,listed:1}})[id]
assert.deepEqual(basket(parts,at,{3:500}),{price:900,stock:6})
assert.deepEqual(basket(parts,id=>id===3?null:at(id),{3:500}),{price:900,stock:6})
assert.equal(basket(parts,id=>id===2?null:at(id),{3:500}),null)
assert.equal(basket(parts,id=>({...at(id),listed:null}),{3:500}).stock,null)
const start=Date.UTC(2026,11,7)/3600000
const end=start+671
const data=h=>{
 const i=(h-start)%168
 return {price:i===0?40:i===1?140:100,stock:i===0?90:40,sold:i===1?70:5}
}
const buy=summarize(end,'UTC',data,true)
assert.equal(buy.count,168)
assert.equal(buy.best[0].i,0)
assert.equal(buy.base,100)
assert.equal(summarize(end,'UTC',data,false).best[0].i,1)
assert.equal(summarize(end,'America/Chicago',data,false).best[0].i,163)
assert.equal(summarize(end,'UTC',h=>h>=start+336?data(h):null,true).count,0)
assert.equal(summarize(end,'UTC',h=>h>=start+168?data(h):null,true).count,168)
assert.equal(summarize(end,'UTC',h=>({...data(h),sold:null}),false).count,0)
assert.equal(summarize(end,'UTC',h=>({...data(h),sold:0}),false).best.length,0)
assert.equal(summarize(end,'UTC',h=>h===start?{price:99999,sold:99999}:data(h),false).cells[0].price,40)
console.log('Passed buy/sell, material costs, supply, time zone, sparse hours and outlier tests')
