const assert=require('node:assert/strict'),fs=require('node:fs')
const src=['catalog','model'].map(k=>fs.readFileSync(__dirname+'/../alchemy/'+k+'.js','utf8')).join('\n')
const {catalog,parseMarket,compute,demandCheck}=new Function(src+';return {catalog,parseMarket,compute,demandCheck}')()
const r=catalog.recipes.find(r=>r.item===13444)
const f=['ask','depth5','listings','listed','vol24','flowHours','added24']
for(const hours of [0,5,6,11,12,21,23,24]){
 const items=[r.item,...r.r.map(a=>a[0])].map(id=>{
  const price=id===r.item?30000:100
  const s=Array(24).fill(price),v=Array(24).fill(100)
  if(hours<24){s[20]=null;v[22]=null}
  return {id,s,v,o:[price,100,15,100,hours*100,hours,100]}
 })
 const market=parseMarket({t:720*3600000,f,items})
 const e=compute(r,market,new Map(),5)
 assert.equal(e.sold,hours?hours*100:null)
 if(hours<6){
  for(const x of [e.score,e.speed,e.risk,e.p.sold])assert.equal(x,null)
  continue
 }
 assert.equal(e.p.sold,2400)
 assert.equal(e.p.recent,300)
 assert.equal(e.speed.rate,hours<12?75:100)
 assert.equal(e.score,Math.round(e.why.raw*(hours<12?.75:1)))
 assert(e.score>0&&e.why.plan.count>0)
 assert.equal(e.risk,hours<12?1:0)
 if(hours<24){
  assert.equal(e.trend,null)
  assert.equal(e.why.parts[4],0)
  assert.equal(e.why.parts[6],0)
  assert.equal(demandCheck(e.p).surge,false)
 }
}
