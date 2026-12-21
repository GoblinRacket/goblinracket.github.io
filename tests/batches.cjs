const assert=require('node:assert/strict'),fs=require('node:fs')
const src=['catalog','model'].map(k=>fs.readFileSync(__dirname+'/../alchemy/'+k+'.js','utf8')).join('\n')
const {craftPlan,materialOrder,forecastDemand}=new Function(src+';return {craftPlan,materialOrder,forecastDemand}')()
const e={id:-1,r:{qty:1,r:[[100001,1]]},sale:100,profit:55,sold:1000,risk:0,p:{recent:150,depth5:0,forecast:15},speed:{rate:50}}
const plan=(levels,cut=5,budget=Infinity,item=e)=>craftPlan(item,new Map(),new Map([[100001,levels]]),cut,budget)
const rising=[[40,4],[90,2],[95,10]]
// A 7th craft still leaves the batch profitable but adds no profit.
assert.deepEqual(plan(rising),{count:6,cost:340,profit:230,reason:'Next craft adds no profit',target:15,limit:15})
assert.equal(plan(rising,15).count,4)
assert.equal(plan(rising,5,249).count,4)
assert.equal(plan(rising,5,250).count,5)
assert.equal(plan([[40,5]]).count,5)
assert.equal(plan([[40,50]]).count,15)
assert.equal(plan([[40,50]],5,Infinity,{...e,p:{...e.p,depth5:7}}).count,8)
assert.equal(plan([[40,50]],5,Infinity,{...e,risk:2}).count,15)
assert.equal(plan([[40,50]],5,Infinity,{...e,risk:3}).count,15)
assert.equal(plan([[110,50]],5,Infinity,{...e,r:{...e.r,qty:2}}).count,7)
assert.equal(craftPlan(e,new Map([[100001,{ask:40,listed:100}]]),new Map(),5).waiting,true)
assert.equal(materialOrder({r:[[100001,1],[100001,2]]},1,new Map(),new Map([[100001,[[40,2],[100,1]]]])).cost,180)
console.log('Passed batch cost, supply, competition, marginal profit, risk, budget and fee checks')
const time=720*3600000
const t=Array.from({length:720},(_,i)=>(i+1)*3600000)
const sold=t.map(()=>null)
sold.splice(-3,3,227,515,282)
const next=[22,256,23,280,46,0,233,0,80,25,399,0,11,0,0,2,139,25,26,60,28,80,0,142,281,0,262,36,0,3]
next.forEach((n,i)=>sold[720-(i+1)*24]=n)
const forecast=forecastDemand({t,sold},time)
assert.equal(forecast,201)
const troll={...e,p:{...e.p,forecast,depth5:158}}
assert.equal(plan([[40,100]],5,Infinity,troll).count,43)
assert.equal(plan([[40,100]],5,Infinity,{...troll,p:{...troll.p,depth5:201}}).count,0)
assert.equal(forecastDemand({t:t.slice(-3),sold:[0,0,0]},time),0)
assert.equal(forecastDemand({t:t.slice(-3),sold:[30,30,30]},time),30)
assert.equal(forecastDemand({t:t.slice(-3),sold:[30,null,30]},time),null)
console.log('Passed time-of-day, weekday, competition and missing-data checks')
const busy={...troll,p:{...troll.p,comparable:[{demand:7,price:100,paid:90}]}}
assert.equal(plan([[40,100]],5,Infinity,busy).count,43)
busy.p.depth5=205
assert.equal(plan([[40,100]],5,Infinity,busy).count,7)
assert.equal(plan([[40,100]],5,80,busy).count,2)
