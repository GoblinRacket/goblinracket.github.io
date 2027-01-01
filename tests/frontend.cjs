const assert=require('node:assert/strict')
const fs=require('node:fs')
const source=f=>fs.readFileSync(__dirname+'/../alchemy/'+f+'.js','utf8')
const page=source('page')
const cache=page.slice(page.indexOf('let tableInputs'),page.indexOf('function row('))
const state={time:1,key:'us',prices:new Map(),fee:5,historyRevision:0}
const r={id:1}
let budget=100,period=3
const model=new Function('state','goldBudget','computeRow','const actionSlot=0,tableSignal=()=>[];'+cache+';return p=>{period=p;return tableModel()}')(state,()=>budget,recipe=>({recipe}))
const get=()=>model(period)(r)
let previous=get()
assert.equal(previous,get())
for(const change of [
 ()=>state.historyRevision++,()=>state.prices=new Map(),()=>state.time++,
 ()=>state.key='eu',()=>state.fee=15,()=>state.check={},()=>period=24,()=>budget=200
]){
 change()
 const value=get()
 assert.notEqual(previous,value)
 assert.equal(value,get())
 previous=value
}
const market=source('market')
const queue=market.slice(market.indexOf('let historyTimer'),market.indexOf('function install'))
const tracker=new Function(`
 const histories=new Map(),loaded=new Map(),pending=new Map(),historyErrors=new Set()
 let expanded=1,timer,calls=0
 const setTimeout=(fn,delay)=>timer={fn,delay},clearTimeout=()=>timer=null
 const refresh=()=>calls++
 ${queue}
 return {historyChanged,clearHistory,pending,inspect:ids=>inspectedIds=ids,timer:()=>timer,calls:()=>calls}
`)()
tracker.inspect([1,2,3])
tracker.pending.set(3,true)
tracker.pending.set(4,true)
tracker.historyChanged()
const first=tracker.timer()
tracker.historyChanged()
assert.equal(first,tracker.timer())
assert.equal(first.delay,300)
first.fn()
assert.equal(tracker.calls(),1)
tracker.pending.delete(3)
tracker.historyChanged()
assert.equal(tracker.timer().delay,0)
tracker.clearHistory()
assert.equal(tracker.timer(),null)
