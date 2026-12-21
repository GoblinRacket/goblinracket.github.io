const assert=require('node:assert/strict'),fs=require('node:fs')
const src=fs.readFileSync(__dirname+'/../alchemy/model.js','utf8')
const {demandCheck,adjustScore,marketRisk,forecastDemand,craftPlan}=new Function('const catalog={vendor:{}};'+src+';return createMarketModel(catalog)')()
const hour=3600000,time=720*hour
const flask={snapshot:time,ask:400000,lastSoldP:200000,lastSoldT:time-hour,listings:30,listed:150,avgListed24:800,trend:100,sold:2750,recent:650,volumes:[100,100,450],depth5:50,forecast:900}
const risk=p=>marketRisk(p,160000,150000,220000,400000).level
const plan=p=>craftPlan({id:1,r:{qty:1,r:[[3,1]]},sale:p.ask,profit:220000,sold:p.sold,p,speed:{}},new Map(),new Map([[3,[[160000,900]]]]),5)
assert.equal(adjustScore(flask,98).value,98)
assert.ok(risk(flask)>=2)
assert.ok(plan(flask).count>=100)
const weak={...flask,recent:300,volumes:[100,100,100],sold:2400}
assert.equal(adjustScore(weak,98).value,69)
assert.equal(risk(weak),3)
assert.ok(plan(weak).count<plan(flask).count)
assert.equal(plan(weak).drop,.5)
assert.equal(demandCheck({...weak,lastSoldT:time-4*hour}).penalty,0)
assert.equal(demandCheck({...weak,lastSoldP:395000}).penalty,0)
const fish={...flask,ask:51188,lastSoldP:888,trend:5664,sold:5990,recent:1288,volumes:[5,8,1275]}
assert.equal(adjustScore(fish,90).value,45)
assert.equal(risk(fish),3)
const t=Array.from({length:720},(_,i)=>(i+1)*hour)
const signals={}
forecastDemand({t,sold:t.map((_,i)=>i%168===48?300:10)},time,signals)
assert.equal(signals.busyWindow,true)
assert.equal(demandCheck({...weak,...signals}).penalty,0)
console.log('Passed raid surges, unsupported resets, historical demand and stale sale checks')
