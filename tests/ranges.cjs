const assert=require('node:assert/strict')
const fs=require('node:fs')
const market=fs.readFileSync(__dirname+'/../alchemy/market.js','utf8')
const history=fs.readFileSync(__dirname+'/../alchemy/history.js','utf8')
const hour=3600000,time=720*hour,id=13454,key='us-2-113'
const state={time,key,prices:new Map(),books:new Map()}
const histories=new Map(),loaded=new Map()
const catalog={gathering:true,recipes:[]}
const test=new Function('state','hour','histories','loaded','catalog',[
 history.split('function activity')[0],
 market.slice(market.indexOf('function install'),market.indexOf('function prepare')),
 market.slice(market.indexOf('function chartSeries'),market.indexOf('async function fetchSeries')),
 'return {chartSeries,install,samples}'
].join('\n'))(state,hour,histories,loaded,catalog)
const t=Array.from({length:721},(_,i)=>(i+1)*hour)
const d={house:{key,snapshot:time+hour},item:{id},bookT:time+hour,series:{t,ask:t.map((_,i)=>i+1),sold:t.map(()=>1)}}
const series=test.chartSeries(d,id,key,time)
assert.equal(series.t.at(-1),time)
test.install({id,size:720,series})
const e={r:{item:id,qty:1,r:[]}}
for(const [view,length,first] of [['1D',24,697],['3D',24,651],['7D',56,555],['1M',60,12]]){
 const a=test.samples(e,view)
 assert.equal(a.length,length)
 assert.equal(a[0].ask,first)
 assert.equal(a.at(-1).ask,720)
}
assert.throws(()=>test.chartSeries(d,id,'eu-2-113',time))
assert.throws(()=>test.chartSeries(d,13444,key,time))
assert.throws(()=>test.chartSeries(d,id,key,time+5*hour))
state.prices.set(id,{asks:[801],volumes:[7],previous:{}})
test.install({id,size:720,series:test.chartSeries(d,id,key,time-hour)})
assert.equal(test.samples(e,'7D').at(-1).ask,801)
assert.equal(state.books.size,0)
