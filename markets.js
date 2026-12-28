// December 9, 2026, 23:00 UTC. Each house uses the nearest complete
// snapshot within six hours of unlock. Never substitute another house.
function basketIndex(prices,weights,anchor){
 if(!anchor||prices.length!==weights.length||!prices.every((n,i)=>n>0&&anchor[1][i]>0))return null
 return prices.reduce((sum,n,i)=>sum+weights[i]*n/anchor[1][i],0)
}
function marketRows(time,...sets){
 const rows=new Map()
 for(const set of sets)for(const row of set||[]){
  if(!Array.isArray(row)||row.length!==4||row[0]>time||row[0]<time-90*24*3600000)continue
  if(!row.every(n=>n===null||Number.isFinite(n)))continue
  rows.set(row[0],row)
 }
 return [...rows.values()].sort((a,b)=>a[0]-b[0])
}
function priorSample(rows,time,column){
 const target=time-86400000
 return rows.filter(row=>row[column]>0&&Math.abs(row[0]-target)<=7200000)
  .sort((a,b)=>Math.abs(a[0]-target)-Math.abs(b[0]-target))[0]
}
function priorTotals(rows,time){
 return [1,2,3].map(i=>priorSample(rows,time,i)?.[i]??null)
}
function moverURL(id){
 return 'item/?id='+id
}
