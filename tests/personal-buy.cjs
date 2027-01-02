const assert=require('node:assert/strict'),fs=require('node:fs')
const src=p=>fs.readFileSync(__dirname+'/../'+p,'utf8')
function load(signal){
 return new Function('catalog',src('alchemy/model.js')+'\n'+signal+';return marketSignal')({})
}
const signal=load(src('item/signal.js'))
const hour=3600000,time=200*hour
function run({ask=900,day=900,prior=900,listed=3,recent=3,active=24,age=0,offline=false,partial=false}={}){
 const series=new Map()
 for(let h=33;h<=200;h++)series.set(h,{ask:h===200?ask:h===197?prior:h>176?day:1000,sold:h>200-active?1:0,listed})
 const p={ask,listed,coverage:24,sold:24,recent,partialRecent:partial,previous:{3:prior}}
 return signal(p,series,time,5,time+age,offline)
}
const buy=run()
assert.equal(buy.action,'Buy')
assert.equal(buy.confidence,'Low')
assert.match(buy.reason,/personal use/)
assert.match(buy.reason,/Near the 24-hour median/)
for(const opts of [{ask:901},{day:870},{prior:1060},{prior:null},{listed:2},{active:23},{recent:0}]){
 assert.equal(run(opts).action,'Hold',JSON.stringify(opts))
}
for(const opts of [{offline:true},{age:2*hour},{partial:true},{listed:0}]){
 assert.equal(run(opts).action,'Insufficient data')
}
assert.equal(run({ask:1300,prior:1200,active:150}).action,'Sell')
const resale=run({ask:700,day:1000,prior:1000,active:160})
assert.equal(resale.action,'Buy')
assert.doesNotMatch(resale.reason,/personal use/)
