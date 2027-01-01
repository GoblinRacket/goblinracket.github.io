// One delegated tooltip per page. Plain text only, with optional signal markers.
const grHints=(()=>{
 const box=document.createElement('div')
 box.id='hint';box.role='tooltip';box.hidden=true;box.className='marketHint'
 let owner,previous,press,timer,suppressUntil=0
 function hide(){
  if(owner){
   if(previous)owner.setAttribute('aria-describedby',previous)
   else owner.removeAttribute('aria-describedby')
  }
  owner=null;box.hidden=true
 }
 const crafting=[[5,'Estimated batch profit',30],[4,'Profit momentum',20],[2,'Supply clearance',15],[0,'Profit per craft',10],[1,'Return on investment',10],[3,'Sales volume',10],[6,'Demand acceleration',5]]
 const gathering=[[1,'Sales volume',25],[0,'Price per unit',20],[2,'Supply clearance',20],[3,'Price momentum',20],[4,'Demand acceleration',15]]
 function score(e){
  const w=e.why
  if(!w?.parts)return ''
  return [w.parts.join(','),w.raw,w.penalty||0,e.p.confidence??1,e.p.sold?1:0].join('|')
 }
 function breakdown(list,data){
  const [values,raw,penalty,confidence,sold]=data.split('|'),parts=values.split(',').map(Number)
  for(const [i,label,max] of parts.length===5?gathering:crafting){
   const row=document.createElement('li'),value=document.createElement('strong')
   row.className=parts[i]>=max*.75?'positiveDot':parts[i]>=max*.4?'amberDot':'negativeDot'
   value.textContent=parts[i]+' / '+max
   row.append(label,value);list.append(row)
  }
  const notes=[]
  if(+penalty)notes.push('Price spike −'+Math.round(penalty*100)+'%')
  if(!+sold&&+raw>10)notes.push('No estimated sales · capped at 10')
  if(+confidence<1)notes.push('Limited data −'+Math.round((1-confidence)*100)+'%')
  for(const note of notes){
   const li=document.createElement('li')
   li.className='deduction negativeDot';li.textContent=note;list.append(li)
  }
 }
 function show(el){
  hide()
  if(!el?.dataset.hint||!el.isConnected)return
  owner=el;previous=el.getAttribute('aria-describedby')
  const header=document.createElement('b')
  const heading=el.dataset.heading||el.querySelector('small')?.textContent||el.getAttribute('aria-label')||el.textContent.trim()
  header.textContent=heading&&heading.length<70?heading:'Market details'
  const list=document.createElement('ul')
  box.classList.toggle('scoreHint',!!el.dataset.points)
  if(el.dataset.points)breakdown(list,el.dataset.points)
  else for(const text of el.dataset.hint.split('\n').filter(Boolean).slice(0,4)){
   const li=document.createElement('li')
   li.className=text.startsWith('+ ')?'positiveDot':text.startsWith('− ')?'negativeDot':text.startsWith('! ')?'warningDot':''
   li.textContent=text.replace(/^[+−•!] /,'')
   list.append(li)
  }
  box.replaceChildren(header,list)
  ;(el.closest('dialog')||document.body).append(box)
  box.hidden=false
  el.setAttribute('aria-describedby',((previous||'')+' hint').trim())
  const r=el.getBoundingClientRect()
  box.style.left=Math.max(8,Math.min(innerWidth-box.offsetWidth-8,r.left+(r.width-box.offsetWidth)/2))+'px'
  const above=r.top-box.offsetHeight-9
  box.style.top=Math.max(8,above>=8?above:Math.min(innerHeight-box.offsetHeight-8,r.bottom+9))+'px'
 }
 const target=e=>e.target.closest?.('[data-hint]')
 document.addEventListener('pointerover',e=>{
  if(e.pointerType==='mouse'&&target(e)!==owner)show(target(e))
 })
 document.addEventListener('pointerout',e=>{
  if(e.pointerType==='mouse'&&owner?.contains(e.target)&&!owner.contains(e.relatedTarget))hide()
 })
 document.addEventListener('focusin',e=>{if(target(e)!==owner)show(target(e))})
 document.addEventListener('focusout',e=>{if(owner?.contains(e.target))hide()})
 function cancel(){clearTimeout(timer);press=null}
 document.addEventListener('pointerdown',e=>{
  cancel();suppressUntil=0
  const el=target(e)
  if(!el){hide();return}
  if(e.pointerType==='mouse')return
  // Tapping a value shows its explanation. Holding an action shows help
  // without sorting, navigating, starring or applying a craft count.
  if(el.closest('button,a,select,label,input')&&el.id!=='signal'&&!el.matches('.hmSignal')){
   hide();press=el
   timer=setTimeout(()=>{if(press){show(press);suppressUntil=Date.now()+1500}},420)
  }else show(el)
 })
 for(const event of ['pointerup','pointercancel'])document.addEventListener(event,cancel)
 document.addEventListener('contextmenu',e=>{if(press||Date.now()<suppressUntil)e.preventDefault()})
 document.addEventListener('click',e=>{
  if(Date.now()<suppressUntil&&e.detail){e.preventDefault();e.stopImmediatePropagation();suppressUntil=0;return}
  const el=target(e)
  if(el&&(el.id==='signal'||el.matches('.hmSignal')||!el.closest('a,button,label,input,select')))show(el)
  else if(e.target.closest('a,button'))hide()
 },true)
 document.addEventListener('scroll',()=>{cancel();hide()},true)
 document.addEventListener('close',hide,true)
 window.addEventListener('resize',hide)
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&owner){hide();e.preventDefault()}})
 function speed(s){
  if(!s)return 'Not enough recent sales or supply data'
  if(s.liquid)return '+ Estimated daily sales are at least twice current supply\n+ Strong sales over the last 3 hours'
  const bands=['Under 2 hours','2 to 8 hours','8 to 24 hours','24 hours or more']
  return (s.band===0?'+ ':s.band>=2?'− ':'')+bands[s.band]+' to clear nearby supply\nYour own sale time may vary'
 }
 function risk(e){
  if(e.risk==null)return 'Insufficient data to assess risk'
  const reasons=e.riskInfo?.reasons||[]
  return reasons.length?reasons.slice(0,3).map(t=>'− '+t).join('\n'):'No current warning signs'
 }
 return {show,hide,speed,risk,score,refresh:el=>{if(owner===el)show(el)}}
})()
