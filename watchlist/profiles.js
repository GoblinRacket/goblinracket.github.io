// GR1: UTF-8 name, flags, count and unsigned variable-length item/target values.
// A checksum catches accidental edits. Never trust a shared name as markup.
const profileCode=(()=>{
 const prefix='GR1-',max=10000
 function checksum(bytes){
  let a=1,b=0
  for(const x of bytes){a=(a+x)%65521;b=(b+a)%65521}
  return a+b*65536
 }
 function encode(name,list,market){
  const bytes=[]
  function write(n){
   if(!Number.isSafeInteger(n)||n<0)throw Error('Invalid value')
   while(n>=128){bytes.push(n%128+128);n=Math.floor(n/128)}
   bytes.push(n)
  }
  const label=new TextEncoder().encode(name)
  if(list.length>max)throw Error('Profile too large')
  write(label.length);bytes.push(...label);write(market?1:0);write(list.length)
  for(const item of list){
   write(item.id)
   if(market){
    const t=item.markets?.[market]
    write(t?.buy||0);write(t?.sell||0)
   }
  }
  write(checksum(bytes))
  return prefix+btoa(bytes.map(n=>String.fromCharCode(n)).join('')).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
 }
 function decode(input){
  let value=input.trim()
  const fail=()=>{throw Error('Invalid profile')}
  if(value.length>400000)fail()
  if(!value.startsWith(prefix)){
   const url=new URL(value)
   if(url.origin!==location.origin||url.pathname.replace(/index\.html$/,'')!==location.pathname.replace(/index\.html$/,'')||!url.hash.startsWith('#profile='))fail()
   value=url.hash.slice(9)
  }
  if(!/^GR1-[A-Za-z0-9_-]+$/.test(value))fail()
  const payload=value.slice(4).replaceAll('-','+').replaceAll('_','/')
  const raw=atob(payload)
  if(btoa(raw).replace(/=+$/,'')!==payload)fail()
  const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0))
  let pos=0
  function read(){
   let n=0
   for(let factor=1;factor<=Number.MAX_SAFE_INTEGER;factor*=128){
    if(pos>=bytes.length)fail()
    const x=bytes[pos++]
    n+=(x%128)*factor
    if(!Number.isSafeInteger(n))fail()
    if(x<128)return n
   }
   fail()
  }
  const size=read()
  if(!size||size>192)fail()
  const name=new TextDecoder('utf-8',{fatal:true}).decode(bytes.slice(pos,pos+size))
  if(!name.trim()||name.length>48||/[\u0000-\u001f\u007f]/.test(name))fail()
  pos+=size
  const targets=read(),count=read(),items=[],seen=new Set()
  if(targets>1||count>max)fail()
  for(let i=0;i<count;i++){
   const id=read()
   if(!id||id>4294967295||seen.has(id))fail()
   seen.add(id)
   items.push({id,buy:targets?read():0,sell:targets?read():0})
  }
  const sum=checksum(bytes.subarray(0,pos))
  if(read()!==sum||pos!==bytes.length)fail()
  return {name,items,targets}
 }
 return {encode,decode}
})()

function setupProfiles(resolve,market){
 const el=id=>document.getElementById(id),dialog=el('profileDialog'),form=el('profileForm')
 const select=el('profileSelect'),status=el('profileStatus'),safe=watchItems.escape
 const paths={
  create:'M12 4v16M4 12h16',rename:'m4 16 12-12 4 4-12 12H4zM14 6l4 4',
  duplicate:'M8 8h12v12H8zM4 16V4h12',delete:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  import:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',export:'M12 15V3M7 8l5-5 5 5M4 15v5h16v-5'
 }
 const labels={create:'Create',rename:'Rename',duplicate:'Duplicate',import:'Import',export:'Export',delete:'Delete'}
 const count=n=>n+' item'+(n===1?'':'s')
 let current,profiles,preview,mode,copyTimer
 function sync(){
  const state=watchItems.profiles()
  profiles=state.profiles
  current=profiles.find(p=>p.id===state.active)
  select.replaceChildren(...profiles.map(p=>new Option(p.name,p.id)))
  select.value=current.id
  select.title=current.name
  if(dialog.open)dialog.close()
 }
 sync()
 select.onchange=()=>{if(!watchItems.manage('switch',select.value))select.value=current.id}
 const conflict=(name,skip)=>profiles.some(p=>p.id!==skip&&p.name.toLowerCase()===name.toLowerCase())
 function unique(name){
  let next=name
  for(let i=2;conflict(next);i++){
   const suffix=' ('+i+')'
   next=name.slice(0,48-suffix.length).trimEnd()+suffix
  }
  return next
 }
 function view(title,body,submit,focus){
  clearTimeout(copyTimer)
  el('profileTitle').textContent=title
  status.textContent=''
  form.innerHTML=body
  form.onsubmit=e=>{e.preventDefault();submit?.()}
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
  form.querySelector(focus||'button')?.focus({preventScroll:true})
 }
 const buttons=(label,danger=false)=>'<div class="actions"><button type="button" data-action="home">Back</button><button class="'+(danger?'danger':'primary')+'">'+label+'</button></div>'
 function home(){
  mode='home';preview=null
  const action=k=>'<button type="button" data-action="'+k+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'+labels[k]+'</button>'
  view('Manage profiles','<div class="profileSummary"><strong>'+safe(current.name)+'</strong><span>'+count(current.count)+'</span></div>'+
   '<div class="profileGrid">'+['create','import','rename','duplicate','export','delete'].filter(k=>k!=='delete'||profiles.length>1).map(action).join('')+'</div>')
 }
 function previewRows(){
  if(mode!=='preview')return
  el('profileItems').innerHTML=preview.items.map(i=>'<li>'+safe(resolve(i.id)||'Item '+i.id)+'</li>').join('')
 }
 function named(action){
  mode=action
  const imported=action==='preview',rename=action==='rename'
  const name=imported?unique(preview.name):rename?current.name:action==='duplicate'?unique(current.name.slice(0,43)+' copy'):''
  const title=(imported?'Import':labels[action])+' profile'
  const targets=imported&&preview.targets
  const extra=imported?'<div class="profileSummary"><span>'+count(preview.items.length)+'</span></div><ul id="profileItems"></ul>'+
    (targets?'<label class="profileCheck"><input type="checkbox" id="acceptTargets" checked>Apply targets to '+safe(market.selectedOptions[0].text)+'</label>':''):''
  view(title,'<label for="profileName">Profile name</label><input id="profileName" required maxlength="48" autocomplete="off" placeholder="Raid consumables">'+extra+buttons(rename?'Save':imported?'Import':labels[action]),()=>{
   const value=el('profileName').value.trim()
   if(!value||conflict(value,rename?current.id:null)){
    status.textContent=value?'That profile name is already in use.':'Enter a profile name.'
    el('profileName').focus();return
   }
   const list=imported?preview.items.map(i=>{
    const keep=targets&&el('acceptTargets').checked&&(i.buy||i.sell)
    return {id:i.id,name:resolve(i.id)||'',markets:keep?{[market.value]:{buy:i.buy||null,sell:i.sell||null}}:{}}
   }):undefined
   watchItems.manage(imported?'import':action,value,list)
  },'#profileName')
  el('profileName').value=name
  if(!imported)el('profileName').select()
  previewRows()
 }
 function importView(input=''){
  mode='import'
  view('Import profile','<label for="profilePaste">Profile code or share link</label><textarea id="profilePaste" rows="4" required spellcheck="false" maxlength="400000"></textarea>'+buttons('Preview'),()=>{
   try{preview=profileCode.decode(el('profilePaste').value)}
   catch{status.textContent='Invalid profile. Paste the complete code or share link.';return}
   named('preview')
  },'#profilePaste')
  el('profilePaste').value=input
  if(input)form.requestSubmit()
 }
 function share(){
  mode='export'
  const list=watchItems.read()
  const hasTargets=list.some(i=>i.markets?.[market.value]?.buy||i.markets?.[market.value]?.sell)
  view('Export profile','<div class="profileSummary"><strong>'+safe(current.name)+'</strong><span>'+count(list.length)+'</span></div>'+
   '<label for="profileOutput">Profile code</label><textarea id="profileOutput" rows="3" readonly spellcheck="false"></textarea>'+
   (hasTargets?'<label class="profileCheck"><input type="checkbox" id="shareTargets">Include price targets · '+safe(market.selectedOptions[0].text)+'</label>':'')+
   '<div class="actions"><button type="button" data-action="home">Back</button><button type="button" data-copy="link">Copy link</button><button type="button" data-copy="code" class="primary">Copy code</button></div>')
  const field=el('profileOutput')
  const refresh=()=>{
   status.textContent=''
   try{field.value=profileCode.encode(current.name,list,el('shareTargets')?.checked?market.value:null)}
   catch{status.textContent='Unable to export this profile. Check its size and targets.';field.value=''}
   for(const b of form.querySelectorAll('[data-copy]'))b.disabled=!field.value
  }
  refresh()
  if(hasTargets)el('shareTargets').onchange=refresh
  field.onclick=()=>field.select()
  for(const b of form.querySelectorAll('[data-copy]'))b.onclick=async()=>{
   refresh()
   const value=b.dataset.copy==='link'?location.origin+location.pathname+'#profile='+field.value:field.value
   try{
    await navigator.clipboard.writeText(value)
    if(!b.isConnected)return
    clearTimeout(copyTimer);status.textContent='Copied!'
    copyTimer=setTimeout(()=>status.textContent='',1800)
   }catch{
    if(!b.isConnected)return
    field.value=value;field.focus();field.select()
    status.textContent='Select and copy the highlighted text.'
   }
  }
 }
 form.onclick=e=>{
  const action=e.target.closest('[data-action]')?.dataset.action
  if(!action)return
  if(action==='home'&&mode==='preview')importView()
  else if(action==='home')home()
  else if(action==='import')importView()
  else if(action==='export')share()
  else if(action==='delete'){
   mode=action
   view('Delete profile?','<p>Delete <strong>'+safe(current.name)+'</strong> and its '+count(current.count)+' from this browser? This cannot be undone.</p>'+buttons('Delete',true),()=>watchItems.manage('delete'))
  }else named(action)
 }
 el('profileManage').onclick=home
 el('profileClose').onclick=()=>dialog.close()
 function fromLink(){
  if(!location.hash.startsWith('#profile='))return
  const url=location.href
  history.replaceState(null,'',location.pathname+location.search)
  importView(url)
 }
 window.addEventListener('hashchange',fromLink)
 fromLink()
 return {sync,directoryReady(){
  if(dialog.open)previewRows()
 }}
}
