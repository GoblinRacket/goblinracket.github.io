// Item details and Watchlist use the same hourly signals as the recipe table.
// Keep only one market snapshot and share each profession request across rows.
const recipeRecommendations=(()=>{
 const hour=3600000
 let version='',books=new Map()
 function read(key,time,item,recipe,refresh){
  const age=Date.now()-time
  if(!recipe||!time||age>=2*hour)return {}
  const next=key+':'+time
  if(version!==next){version=next;books=new Map()}
  const name=recipe.prof.toLowerCase().replaceAll(' ','-')
  const record=books.get(name)
  if(!record||record.retry<=Date.now()){
   const cache=books,entry={retry:Infinity}
   books.set(name,entry)
   marketArchive.profession(key,name,[],time).then(d=>{
    if(cache!==books)return
    if(d.offline||d.t!==time||d.house.key!==key||d.profession!==name||!d.signals){
     entry.retry=Date.now()+60000
     return
    }
    entry.signals=d.signals
    refresh()
   }).catch(()=>{entry.retry=Date.now()+60000})
  }
  const slot=Math.max(0,Math.floor(Date.now()/hour)-Math.floor(time/hour))
  const unpack=row=>Array.isArray(row)&&['Buy','Sell','Hold','Buy Materials'].includes(row[0])?
   {action:row[0],tone:row[0].toLowerCase(),confidence:row[1],reason:row[2]||''}:null
  const signals=record?.signals
  const material=unpack(signals?.materials?.['r'+recipe.id]?.[slot])
  return {item:unpack(signals?.items?.[item]),materials:material?.action==='Buy Materials'?material:null}
 }
 return {read}
})()
