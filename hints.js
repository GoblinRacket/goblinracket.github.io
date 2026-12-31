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
 function show(el){
  hide()
  if(!el?.dataset.hint||!el.isConnected)return
  owner=el;previous=el.getAttribute('aria-describedby')
  const header=document.createElement('b')
  const heading=el.dataset.heading||el.querySelector('small')?.textContent||el.getAttribute('aria-label')||el.textContent.trim()
  header.textContent=heading&&heading.length<70?heading:'Market details'
  const list=document.createElement('ul')
  for(const text of el.dataset.hint.split('\n').filter(Boolean).slice(0,3)){
   const li=document.createElement('li')
   li.className=text.startsWith('+ ')?'positiveDot':text.startsWith('− ')?'negativeDot':''
   li.textContent=text.replace(/^[+−•] /,'')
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
  if(el.closest('button,a,select,label,input')&&el.id!=='signal'){
   hide();press=el
   timer=setTimeout(()=>{if(press){show(press);suppressUntil=Date.now()+1500}},420)
  }else show(el)
 })
 for(const event of ['pointerup','pointercancel'])document.addEventListener(event,cancel)
 document.addEventListener('contextmenu',e=>{if(press||Date.now()<suppressUntil)e.preventDefault()})
 document.addEventListener('click',e=>{
  if(Date.now()<suppressUntil&&e.detail){e.preventDefault();e.stopImmediatePropagation();suppressUntil=0;return}
  const el=target(e)
  if(el&&(el.id==='signal'||!el.closest('a,button,label,input,select')))show(el)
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
 return {show,hide,speed,risk,refresh:el=>{if(owner===el)show(el)}}
})()
