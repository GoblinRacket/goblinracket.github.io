const assert=require('node:assert/strict'),fs=require('node:fs')
const src=fs.readFileSync(__dirname+'/../snapshots.js','utf8')
let checks=0
const t=Date.now()
const fetch=async url=>{
 if(url.includes('versions.json')){
  checks++
  return Response.json({a:t,b:t})
 }
 const [,key,profession]=url.match(/\/([^/]+)\/professions\/(\w+)\.gz/)
 return Response.json({house:{key,snapshot:t},t,profession,missing:[],count:1,
  f:['ask','listed','vol24','open24','flowHours'],items:[{id:1,o:[1,1,1,1,1],s:[],v:[]}],
  signals:{items:{},materials:{}}})
}
const archive=new Function('fetch','caches',src+';return marketArchive')(fetch,{})
async function test(){
 const items=await Promise.all(['a','b','a'].map((key,i)=>archive.profession(key,'test'+i,[1])))
 assert.deepEqual(items.map(x=>x.house.key),['a','b','a'])
 assert.equal(checks,1)
 await archive.profession('a','test0',[1])
 assert.equal(checks,2)
}
test().catch(e=>{console.error(e);process.exitCode=1})
