// December 9, 2026, 23:00 UTC. Each house uses the nearest complete
// snapshot within six hours of unlock. Never substitute another house.
function basketIndex(prices,weights,anchor){
 if(!anchor||prices.length!==weights.length||!prices.every((n,i)=>n>0&&anchor[1][i]>0))return null
 return prices.reduce((sum,n,i)=>sum+weights[i]*n/anchor[1][i],0)
}
function marketRows(time,...sets){
 const rows=new Map()
 for(const set of sets)for(const row of set||[]){
  if(!Array.isArray(row)||row.length!==4||row[0]>time||row[0]<time-48*3600000)continue
  if(!row.every(n=>n===null||Number.isFinite(n)))continue
  rows.set(row[0],row)
 }
 return [...rows.values()].sort((a,b)=>a[0]-b[0])
}
function priorTotals(rows,time){
 const target=time-86400000
 const closest=rows.reduce((a,b)=>!a||Math.abs(b[0]-target)<Math.abs(a[0]-target)?b:a,null)
 return closest&&Math.abs(closest[0]-target)<1800000?closest.slice(1):[]
}
function moverTargets(models,herbs,gathered,materials){
 const paths=new Map()
 for(const {book} of models){
  const key=book.prof.toLowerCase().replace(' ','-')
  const path=key+'/'+(key==='enchanting'||gathered[key]?'recipes.html':'')
  for(const r of book.recipes)if(r.item&&!r.bop&&!paths.has(r.item))paths.set(r.item,path+'?recipe='+r.id)
 }
 for(const [key,book] of Object.entries(gathered))for(const i of book.items)paths.set(i.id,key+'/?recipe='+i.id)
 for(const i of herbs)paths.set(i.id,'herbalism/?recipe='+i.id)
 for(const i of materials)paths.set(i.id,'enchanting/materials.html?recipe='+i.id)
 return paths
}
function moverURL(targets,id,period){
 return (targets.get(id)||'item/?id='+id)+'&hours='+period
}
