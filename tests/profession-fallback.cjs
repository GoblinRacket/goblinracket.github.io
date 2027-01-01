// A fresh price file without signals must not pin the same broken snapshot in memory.
const assert=require('node:assert/strict'),fs=require('node:fs')
const src=fs.readFileSync(__dirname+'/../snapshots.js','utf8')
async function test(){
 const key='us-2-113',name='alchemy',t=Date.now()
 const plain={house:{key,snapshot:t},t,profession:name,missing:[],count:1,
  f:['ask','listed','vol24','open24','flowHours'],items:[{id:1,o:[1,1,1,1,1],s:[],v:[]}]}
 const fixed={...plain,signals:{items:{1:['Hold']},materials:{}}}
 let version=t,view=plain,repair=null,requests=0
 const fetch=async url=>{
  if(url.includes('versions.json'))return Response.json({[key]:version})
  if(url.includes('market.gz'))return Response.json({...plain,t:version,house:{key,snapshot:version}})
  requests++
  if(url.includes('?signals=')){
   if(!repair)throw Error('unavailable')
   return Response.json(repair)
  }
  return Response.json(view)
 }
 const archive=new Function('fetch','caches',src+';return marketArchive')(fetch,{})
 const get=()=>archive.profession(key,name,[1])
 assert.equal((await get()).signals,undefined)
 repair={...fixed,house:{key:'eu-2-113',snapshot:t}}
 assert.equal((await get()).signals,undefined)
 repair=fixed
 assert.deepEqual((await get()).signals,fixed.signals)
 const count=requests
 await get()
 assert.equal(requests,count)
 version=t+3600000
 const newer=await get()
 assert.equal(newer.t,version)
 assert.equal(newer.signals,undefined)
 console.log('Profession fallback checks passed')
}
test().catch(e=>{console.error(e);process.exitCode=1})
