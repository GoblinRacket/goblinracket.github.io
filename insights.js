// Snapshot totals, rolling 24h flows and single-hour activity are separate series.
const marketInsights=(()=>{
 const hour=3600000,ranges={'1D':24,'3D':72,'7D':168,'1M':720}
 const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun']
 const label=h=>(h%12||12)+(h%24<12?' AM':' PM')
 const median=a=>{const v=[...a].sort((a,b)=>a-b);return (v[(v.length-1)>>1]+v[v.length>>1])/2}
 const fmt=new Intl.NumberFormat('en-US',{maximumFractionDigits:2})
 const colors=['#984f40','#9b653e','#967a45','#6b8046','#408055','#268863','#17a371','#51d99d']
 function aggregate(rows,column,zone,end){
  const clock=new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short',day:'numeric',hour:'numeric',hourCycle:'h23'})
  const groups=Array.from({length:168},()=>new Map())
  for(const row of rows){
   if(!Number.isFinite(row[column])||row[0]<=end-672||row[0]>end)continue
   const p=Object.fromEntries(clock.formatToParts(row[0]*hour).map(i=>[i.type,i.value]))
   groups[days.indexOf(p.weekday)*24+Number(p.hour)].set(p.day,row[column])
  }
  return groups.map((g,i)=>({i,n:g.size,value:g.size?median(g.values()):null}))
 }
 function heat(box,rows,index,zone,end,format){
  const cells=aggregate(rows,index,zone,end)
  const usable=cells.filter(c=>c.n)
  const sorted=usable.map(c=>c.value).sort((a,b)=>a-b)
  const ready=usable.filter(c=>c.n>=3).sort((a,b)=>b.value-a.value)
  const describe=c=>days[Math.floor(c.i/24)]+' '+label(c.i)+(c.n?' · '+format(c.value)+' · '+c.n+'/4 weeks':' · No observations')
  box.innerHTML='<h3>Hourly '+(index===1?'gold traded':'units sold')+'</h3><div class="insMeta">Last 28 days · Estimated per hour · '+usable.length+' / 168 hours observed</div>'+
   '<div class="insScroll"><div class="insHeat"><div class="halfDay">AM</div><div class="halfDay">PM</div><span></span>'+Array.from({length:24},(_,i)=>'<span>'+(i%12||12)+'</span>').join('')+
   cells.map(c=>{
    const rank=sorted.filter(x=>x<c.value).length+.5*sorted.filter(x=>x===c.value).length
    const color=c.n?colors[Math.floor(colors.length*rank/sorted.length)]:'#263631'
    return (c.i%24===0?'<b>'+days[c.i/24]+'</b>':'')+'<button style="background:'+color+'" aria-label="'+describe(c)+'" data-cell="'+c.i+'"></button>'
   }).join('')+'</div></div><div class="insScale">Quieter <i></i> Busier <span>Grey · No data</span></div><div class="insRead"></div>'
  const read=box.querySelector('.insRead')
  read.textContent=ready.length?'Peak median · '+describe(ready[0]):'Early data · Peak hours appear after three matching weeks.'
  for(const b of box.querySelectorAll('button'))b.onfocus=b.onclick=b.onmouseenter=()=>{read.textContent=describe(cells[b.dataset.cell])}
 }
 function open({index,title,description,value,trend,house,time,history,gmi,base}){
  const dialog=document.createElement('dialog')
  dialog.id='insights'
  const end=Math.floor(time/hour)
  const format=v=>Number.isFinite(v)?fmt.format(index<2?v/10000:v)+(index<2?'g':index===2?' units':''):'—'
  const zones=[['auto','Local'],['America/New_York','Eastern'],['America/Chicago','Central'],['America/Denver','Mountain'],['America/Los_Angeles','Pacific'],['UTC','UTC']]
  const notes=[
   'For each item we multiply listed quantity by its median listing price, then add the values across this auction house.',
   'The chart shows estimated gold spent over the previous 24 hours at each snapshot. The heatmap uses sales in each individual hour multiplied by the matching estimated price paid per item. Missing sale prices leave a gap.',
   'The chart shows estimated sales in the previous 24 hours at each snapshot. The heatmap sums units sold in each individual hour. Sales are inferred from listing changes and may include cancellations.',
   'Prices of 18 staples relative to raid launch on Dec 9, 2026 (base 100). Herbs 25%, metals 20%, consumables 20%, enchanting 15%, leather 10% and cloth 10%. Each group has three equally weighted items. A missing basket price leaves a gap.'
  ]
  dialog.innerHTML='<form method="dialog"><button aria-label="Close market details">×</button></form><h2>'+title+'</h2><div class="insMeta">'+house.label+' · <select aria-label="Display time zone">'+zones.map(([id,name])=>'<option value="'+id+'">'+name+'</option>').join('')+'</select></div>'+
   '<div class="insTop"><strong>'+format(value)+'</strong>'+trend+'<div class="insPeriods">'+Object.keys(ranges).map(r=>'<button data-span="'+r+'">'+r+'</button>').join('')+'</div></div>'+
   '<div class="insStats"></div><div class="insLayout"><div class="insPlot"></div><div class="insDaily"></div></div><div class="insActivity"></div>'+
   '<details><summary>How this is calculated</summary><p>'+notes[index]+'</p><p>The percentage compares with roughly 24 hours ago. For market value, gold traded and units sold, we use the closest snapshot within two hours of that target. Daily averages include available observations only.</p></details>'
  const get=s=>dialog.querySelector(s)
  const picker=get('select')
  try{picker.value=JSON.parse(localStorage.getItem('gr:timeZone'))||'auto'}catch{}
  if(!picker.value)picker.value='auto'
  let period='1D',activity=[],failed=false
  const points=new Map()
  for(const row of history)if(index<3&&Number.isFinite(row[index+1]))points.set(Math.floor(row[0]/hour),[row[0],row[index+1]])
  if(index===3)gmi.forEach((v,i)=>{if(Number.isFinite(v))points.set(end+i-gmi.length+1,[time+(i-gmi.length+1)*hour,v])})
  if(Number.isFinite(value))points.set(end,[time,value])
  function plot(){
   const zone=picker.value==='auto'?Intl.DateTimeFormat().resolvedOptions().timeZone:picker.value
   const formats=new Map()
   const date=(t,opts)=>{
    const key=JSON.stringify(opts)
    if(!formats.has(key))formats.set(key,new Intl.DateTimeFormat('en-US',{timeZone:zone,...opts}))
    return formats.get(key).format(t)
   }
   const size=ranges[period],first=end-size+1
   const data=[...points].filter(([h])=>h>=first&&h<=end).sort((a,b)=>a[0]-b[0])
   const values=data.map(([,r])=>r[1])
   const low=Math.min(...values),high=Math.max(...values),mean=a=>a.reduce((s,n)=>s+n,0)/a.length
   dialog.querySelectorAll('[data-span]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.span===period))
   get('.insStats').innerHTML=['Low','Average','High'].map((s,i)=>'<span>'+s+' <b>'+format([low,mean(values),high][i])+'</b></span>').join('')+'<span>'+values.length+' / '+size+' hourly snapshots</span>'
   const daysMap=new Map()
   for(const [, [t,v]] of data){
    const day=date(t,{month:'short',day:'numeric'})
    if(!daysMap.has(day))daysMap.set(day,[])
    daysMap.get(day).push(v)
   }
   get('.insDaily').innerHTML='<h3>Daily history</h3><div class="insTable"><table><thead><tr><th>Day</th><th>Low</th><th>Average</th><th>High</th></tr></thead><tbody>'+
    [...daysMap].reverse().map(([day,v])=>'<tr><td>'+day+'</td>'+[Math.min(...v),mean(v),Math.max(...v)].map(x=>'<td>'+format(x)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
   const chart=get('.insPlot')
   chart.innerHTML='<div class="insRead" aria-live="polite"></div><canvas tabindex="0" aria-label="Hourly chart. Use arrow keys to inspect snapshots."></canvas>'
   if(!data.length)chart.innerHTML='<p>No complete observations for this period.</p>'
   else{
    const canvas=get('canvas'),context=canvas.getContext('2d')
    let cursor=data.length-1
    const paint=()=>{
     const w=canvas.clientWidth,h=canvas.clientHeight
     if(!w)return
     const scale=window.devicePixelRatio||1
     canvas.width=w*scale;canvas.height=h*scale;context.scale(scale,scale)
     const ctx=context,left=w<500?54:70,right=w-10,top=16,bottom=h-31
     const x=n=>left+(n-first)/(size-1)*(right-left)
     const y=v=>high===low?(top+bottom)/2:bottom-(v-low)/(high-low)*(bottom-top)
     function line(x1,y1,x2,y2,color){
      ctx.strokeStyle=color;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()
     }
     ctx.font='12px Arial';ctx.fillStyle='#becfc6'
     const compact=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2})
     for(let i=0;i<=4;i++){
      const v=low+(high-low)*i/4
      if(low===high&&i)break
      line(left,y(v),right,y(v),'#304039')
      ctx.fillText(compact.format(index<2?v/10000:v)+(index<2?'g':''),0,y(v)+4,left-4)
     }
     const ticks=w<500?3:5
     for(let i=0;i<ticks;i++){
      const n=first+Math.round(i*(size-1)/(ticks-1))
      ctx.textAlign=i===ticks-1?'right':i?'center':'left'
      ctx.fillText(date(time+(n-end)*hour,size===24?{hour:'numeric'}:{month:'short',day:'numeric'}),x(n),h-6)
     }
     ctx.fillStyle='#f7cb70';ctx.lineWidth=1.7
     data.forEach(([n,[,v]],i)=>{
      const prev=data[i-1]
      if(prev&&prev[0]+1===n)line(x(prev[0]),y(prev[1][1]),x(n),y(v),'#efc569')
      ctx.beginPath();ctx.arc(x(n),y(v),size<=72?3:1.8,0,Math.PI*2);ctx.fill()
     })
     const [n,[t,v]]=data[cursor]
     line(x(n),top,x(n),bottom,'#94d9bc88')
     ctx.fillStyle='#78edbf';ctx.beginPath();ctx.arc(x(n),y(v),5,0,Math.PI*2);ctx.fill()
     get('.insPlot .insRead').textContent=date(t,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'})+' · '+format(v)
    }
    observer.disconnect();observer.observe(canvas);canvas.repaint=paint
    canvas.onpointermove=canvas.onpointerdown=e=>{
     const w=canvas.clientWidth,left=w<500?54:70
     const target=first+(e.clientX-canvas.getBoundingClientRect().left-left)/(w-10-left)*(size-1)
     cursor=data.reduce((best,[n],i)=>Math.abs(n-target)<Math.abs(data[best][0]-target)?i:best,0)
     paint()
    }
    canvas.onkeydown=e=>{
     if(!['ArrowLeft','ArrowRight'].includes(e.key))return
     e.preventDefault();cursor=Math.min(data.length-1,Math.max(0,cursor+(e.key==='ArrowLeft'?-1:1)));paint()
    }
    paint()
   }
   if(index===1||index===2){
    if(activity.length)heat(get('.insActivity'),activity,index,zone,end,format)
    else get('.insActivity').textContent=failed?'Hourly history is unavailable for this market.':'Collecting hourly activity…'
   }
  }
  const observer=new ResizeObserver(entries=>entries.forEach(e=>e.target.repaint?.()))
  dialog.onclose=()=>{observer.disconnect();dialog.remove()}
  dialog.querySelectorAll('[data-span]').forEach(b=>b.onclick=()=>{period=b.dataset.span;plot()})
  picker.onchange=()=>{try{localStorage.setItem('gr:timeZone',JSON.stringify(picker.value))}catch{}plot()}
  document.body.append(dialog);dialog.showModal();plot()
  if(index>0)marketArchive.activity(house.key).then(rows=>{
   if(!dialog.open)return
   activity=rows
   if(index===3)for(const [h,,,v] of rows)if(!points.has(h)&&Number.isFinite(v))points.set(h,[time+(h-end)*hour,v])
   plot()
  }).catch(()=>{failed=true;if(dialog.open)plot()})
 }
 return {open,aggregate}
})()
