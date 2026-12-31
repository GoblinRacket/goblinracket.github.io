const assert=require('node:assert/strict')
const src=require('node:fs').readFileSync(__dirname+'/../snapshots.js','utf8')
const key='us-2-113',time=42*3600000,store=new Map(),requests=[]
const cache={open:async()=>({
 put:async(url,response)=>store.set(url,response),
 match:async url=>store.get(url)?.clone()
})}
const small={house:key,part:103,end:42,items:{871:[[7,8],[0,2],[null,3]]}}
let result=small
const fetch=async url=>{
 requests.push(url)
 if(url.endsWith('/7.gz'))return Response.json({end:42,items:{871:[[1,2],[3,4],[5,6]]}})
 assert.ok(url.endsWith('/h128/103.gz'))
 if(!result)throw Error('unreachable')
 return Response.json(result)
}
const open=()=>new Function('fetch','caches',src+';return marketArchive')(fetch,cache)
;(async()=>{
 const page=open()
 const [a,b]=await Promise.all([page.series(key,871,time),page.series(key,871,time)])
 assert.deepEqual(a,b)
 assert.deepEqual(a.ask,[7,8])
 assert.deepEqual(a.sold,[0,2])
 assert.deepEqual(a.listed,[null,3])
 assert.deepEqual(await open().series(key,871,time),a)
 assert.equal(requests.length,1)
 const next=await page.series(key,871,time+3600000)
 assert.deepEqual(next.ask,[1,2,null])
 for(result of [null,{}, {...small,house:'eu-2-113'},{...small,end:41},{...small,part:7},{...small,items:{}},{...small,items:{871:[[]]}}]){
  store.clear()
  assert.deepEqual((await open().series(key,871,time)).ask,[1,2])
 }
})()
