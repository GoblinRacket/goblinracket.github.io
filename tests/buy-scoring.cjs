const assert=require('node:assert/strict')
const source=require('node:fs').readFileSync(__dirname+'/../item/signal.js','utf8')
const signal=new Function('forecastDemand',source+';return marketSignal')(()=>30)
const time=168*3600000
function run(ask,regular,fee=5,recent=30){
 const history=new Map()
 for(let i=1;i<=168;i++)history.set(i,{ask:i%8===0?ask:100,listed:40,sold:regular||i>165?10:0})
 const p={ask,listed:40,coverage:24,recent,sold:regular?240:30,previous:{3:100}}
 return signal(p,history,time,fee,time).action
}
// A frequent rebound can justify a smaller discount than the old 20% cutoff.
assert.equal(run(85,true),'Buy')
assert.equal(run(85,true,15),'Hold')
// A deep discount without consistent sales or recoveries is insufficient.
assert.equal(run(78,false),'Hold')
assert.equal(run(78,true,5,0),'Hold')
assert.equal(run(50,true),'Hold')
