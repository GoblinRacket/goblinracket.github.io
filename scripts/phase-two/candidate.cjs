// Frozen Phase 2 research candidate. No production imports or runtime writes.
function trade(old,x){
 if(!x)return false
 const [daily,,percent,active,turn,accel,trend,supply,bounce]=x
 const clip=x=>Math.min(1,Math.max(0,x))
 const score=25*active+10*clip(turn/.6)+25*clip(bounce/.6)+15*clip(daily/.25)+
  10*percent+5*clip(accel/1.5)+5*clip((.35-supply)/.55)+5*clip((trend+.35)/.3)
 return score>=(old?45:75)
}
function rank(mode,old,rows){
 const weights=mode==='buy'?[60,10,20,10,0]:[60,30,0,0,10]
 const scored=rows.map(row=>[weights.reduce((a,w,j)=>a+w*row[j+1],0),row])
 const top=scored.filter(x=>x[0]>50).sort(([s,x],[t,y])=>t-s||y[6]-x[6]||y[7]-x[7]||x[0]-y[0]).slice(0,3)
 return top.length===3?top.map(x=>x[1][0]):old
}
module.exports={trade,rank}
if(require.main===module){
 const stream=require('readline').createInterface({input:process.stdin})
 stream.on('line',line=>{
  const [k,id,old,x,...out]=JSON.parse(line)
  if(k==='count')return console.log(line)
  if(k==='trade')return console.log(JSON.stringify([k,id,old,trade(old,x),...out]))
  const actual=out[0],ref=median(Object.values(actual).map(x=>x[0]))
  function median(a){a.sort((a,b)=>a-b);return (a[a.length>>1]+a[(a.length-1)>>1])/2}
  function grade(picks){
   const q=picks.map(i=>actual[i])
   if(q.some(x=>!x))return null
   return [(ref-median(q.map(x=>x[0])))*(k==='buy'?1:-.95),q.filter(x=>x[1]>0).length/3]
  }
  const after=rank(k,old,x)
  console.log(JSON.stringify([k,id,grade(old),grade(after),old,after,ref]))
 })
}
