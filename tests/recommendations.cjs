const assert=require('node:assert/strict'),fs=require('fs')
const page=fs.readFileSync(__dirname+'/../alchemy/page.js','utf8')
const source=page.slice(page.indexOf('function actionHour'),page.indexOf('const fallbackIcon'))
const now=100*3600000
const state={time:now,signals:{items:{1:['Sell'],2:['Buy'],3:['Hold']},materials:{r11:[['Buy Materials'],null,null]}}}
const catalog={}
const get=new Function('state','catalog','Date',source+';return (item,block=false)=>{actionSlot=actionHour(); const a=tableSignal({id:11,item},block);return [actionRank(a),a.map(x=>x[0])]}')
let t=now
const row=get(state,catalog,{now:()=>t})
assert.deepEqual(row(1),[6,['Sell','Buy Materials']])
assert.deepEqual(row(1,true),[5,['Sell']])
assert.deepEqual(row(2),[4,['Buy','Buy Materials']])
assert.deepEqual(row(2,true),[3,['Buy']])
assert.deepEqual(row(3),[2,['Hold','Buy Materials']])
assert.deepEqual(row(4),[2,['Buy Materials']])
assert.deepEqual(row(3,true),[1,['Hold']])
catalog.gathering=true
assert.deepEqual(row(1),[5,['Sell']])
catalog.gathering=false
t+=3600000
assert.deepEqual(row(1),[5,['Sell']])
state.message='Offline'
assert.deepEqual(row(1),[null,[]])
state.message=''
t+=3600000
assert.deepEqual(row(2),[null,[]])

// The offline generator evaluates heatmap.js without a browser catalog.
const heat=new Function(fs.readFileSync(__dirname+'/../heatmap.js','utf8')+';return marketHeat')()
const parts=[[12753,2],[12360,3]]
const price=id=>id===12360?{ask:100,listed:12}:null
assert.deepEqual(heat.basket(parts,price,{},id=>id===12753),{price:300,stock:4})
assert.equal(heat.basket(parts,price,{}),null)
assert.equal(heat.basket(parts,price,{},()=>false),null)
