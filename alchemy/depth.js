// Fetch a book only for the item being viewed. Never mix snapshot times.
const auctionBooks=(()=>{
 const pending=new Map()
 function validate(d,key,id,time,p){
  if(!d||d.house?.key!==key||d.item?.id!==id||d.bookT!==time||
   !Array.isArray(d.book)||!d.book.length||d.book[0]?.[0]!==p.ask)return null
  let total=0,last=0
  const levels=[]
  for(const row of d.book){
   if(!Array.isArray(row))return null
   const [price,qty]=row
   if(!Number.isSafeInteger(price)||!Number.isSafeInteger(qty)||price<=last||qty<=0)return null
   total+=qty;last=price
   levels.push([price,qty])
  }
  return total<=p.listed?{levels,partial:!!d.bookMore||total<p.listed}:null
 }
 function load(key,id,time,p){
  const token=['gr:book',key,id].join(':')
  const request=token+':'+time
  if(pending.has(request))return pending.get(request)
  try{
   const stored=validate(JSON.parse(sessionStorage.getItem(token)),key,id,time,p)
   if(stored)return Promise.resolve(stored)
  }catch{}
  const job=(async()=>{
   const res=await fetch('https://auctionhouse.tk.gg/api/m/'+encodeURIComponent(key)+'/item/'+id+'?hours=24',{signal:AbortSignal.timeout(12000),credentials:'omit'})
   if(!res.ok)return null
   const d=await res.json(),result=validate(d,key,id,time,p)
   if(result)try{
    sessionStorage.setItem(token,JSON.stringify({house:{key},item:{id},bookT:time,book:result.levels,bookMore:result.partial}))
   }catch{}
   return result
  })().catch(()=>null).finally(()=>pending.delete(request))
  pending.set(request,job)
  return job
 }
 async function show(node){
  if(node.dataset.busy)return
  const id=Number(node.dataset.book),{key,time,prices}=state,p=prices.get(id)
  if(!p?.ask||!time||!Number.isSafeInteger(id))return
  node.dataset.busy='1'
  node.querySelector('small').textContent='Loading price levels…'
  const result=await load(key,id,time,p)
  if(!node.isConnected||state.key!==key||state.time!==time||state.prices.get(id)!==p)return
  if(result){
   Object.assign(p,result)
   node.outerHTML=auctionDepth({p,r:{item:id}})
  }else{
   delete node.dataset.busy
   const note=node.querySelector('small')
   note.textContent=num(p.listed)+' units listed. No matching price levels for this snapshot. '
   const retry=document.createElement('button')
   retry.textContent='Retry'
   retry.onclick=()=>show(node)
   note.append(retry)
  }
 }
 return {validate,load,show}
})()
