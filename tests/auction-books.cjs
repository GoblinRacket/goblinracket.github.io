const assert=require('node:assert/strict'),fs=require('node:fs')
let calls=0
const d={house:{key:'us-2-113'},item:{id:13452},bookT:100,book:[[4999,919,42],[5029,28,3]],bookMore:true}
const cache=new Map(),storage={getItem:k=>cache.get(k),setItem:(k,v)=>cache.set(k,v)}
const {load,validate}=new Function('sessionStorage','fetch',fs.readFileSync(__dirname+'/../alchemy/depth.js','utf8')+';return auctionBooks')(storage,async()=>{calls++;return {ok:true,json:async()=>d}})
const args=['us-2-113',13452,100,{ask:4999,listed:1975}]
assert.deepEqual(validate(d,...args),{levels:[[4999,919],[5029,28]],partial:true})
for(const change of [{bookT:101},{house:{key:'us-2-110'}},{item:{id:1}},{book:[]},{book:[[5000,1]]},{book:[[4999,0]]},{book:[[4999,1],[4999,2]]},{book:[[4999,1976]]}])assert.equal(validate({...d,...change},...args),null)
;(async()=>{
 await Promise.all([load(...args),load(...args)])
 assert((await load(...args)).partial)
 assert.equal(calls,1)
 assert.equal(await load(args[0],args[1],101,args[3]),null)
 assert.equal(calls,2)
 console.log('Auction price levels, snapshot isolation and caching passed')
})().catch(e=>{console.error(e);process.exitCode=1})
