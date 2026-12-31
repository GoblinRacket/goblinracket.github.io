const assert=require('node:assert/strict')
const src=require('node:fs').readFileSync(__dirname+'/../snapshots.js','utf8')
const key='us-2-113',name='alchemy',ids=['1','2']
const f=['ask','listed','vol24','open24','flowHours']
function snapshot(t){
 return {t,house:{key,snapshot:t},f,items:[{id:1,o:[1,2,3,4,5],s:[],v:[]}],count:1,missing:[2],profession:name}
}
let data,time,requests
function open(){
 requests=[]
 return new Function('fetch',src+';return marketArchive')(async url=>{
  requests.push(url)
  if(url.includes('versions.json'))return Response.json({[key]:time})
  if(url.includes('/professions/')){
   if(!data)throw Error('Failed')
   return Response.json(data)
  }
  return Response.json({...snapshot(time),full:true})
 })
}
;(async()=>{
 time=100
 data=snapshot(time)
 const page=open()
 const first=await page.profession(key,name,ids)
 assert.deepEqual(first,data)
 assert.equal(await page.profession(key,name,ids),first)
 assert.equal(requests.filter(r=>r.endsWith('.gz')).length,1)
 time=200
 data=snapshot(time)
 assert.equal((await page.profession(key,name,ids)).t,200)
 for(const bad of [null,snapshot(100),{profession:'mining'},{count:2},{missing:[]},
    {house:{key:'eu-2-113',snapshot:time}},{items:[{id:1}]},{f:['ask']}]){
  data=bad&&{...snapshot(time),...bad}
  assert.ok((await open().profession(key,name,ids)).full)
 }
 assert.equal((await open().market(key)).full,true)
 assert.equal(requests.length,1)
})()
