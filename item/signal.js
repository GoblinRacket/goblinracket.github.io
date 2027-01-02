// One item, one snapshot. Only observations at or before the decision enter the signal.
function marketSignal(p,series,time,fee,now=Date.now(),offline=false){
 const missing=reason=>({action:'Insufficient data',tone:'unknown',reason})
 if(offline||!time||now-time>=7200000)return missing('Waiting for a fresh market update.')
 if(!(p?.ask>0&&p.listed>0))return missing('No current buyout is available.')
 if(!(p.coverage>=12)||p.partialRecent||!Number.isFinite(p.recent))return missing('Recent sales data is incomplete.')
 const end=Math.floor(time/3600000),week=[],day=[],sample={t:[],sold:[]}
 let active=0,reported=0
 for(let h=end-719;h<=end;h++){
  const x=series.get(h)
  if(!x)continue
  if(h>end-168){
   if(x.ask>0){week.push(x.ask);if(h>end-24)day.push(x.ask)}
   if(Number.isFinite(x.sold)){reported++;if(x.sold>0)active++}
  }
  sample.t.push(h*3600000);sample.sold.push(x.sold)
 }
 if(week.length<84||day.length<12||reported<84||active<3)return missing('Too few recent prices or sales to recommend a trade.')
 const median=a=>{a.sort((a,b)=>a-b);return (a[a.length>>1]+a[(a.length-1)>>1])/2}
 const base=median(week),recent=median(day),delta=p.ask/base-1
 const forecast=forecastDemand(sample,time)
 if(forecast==null)return missing('Waiting for three consecutive hours of sales data.')
 const before=series.get(end-3)?.listed
 const supply=before>0?p.listed/before-1:null
 const trend=p.previous?.[3]>0?p.ask/p.previous[3]-1:null
 const expected=Math.max(1,p.sold/8)
 const liquid=forecast>=1&&p.recent>0&&forecast>=expected*.65
 const keep=1-fee/100
 // Require agreement between the weekly reference and the recent market.
 // A seller pays the fee once. Exclude sudden crashes and unconfirmed spikes.
 const clear=day.filter(v=>v*keep>p.ask).length
 const discounted=p.ask<=recent*.80&&clear>=day.length*.85
 const baselineBuy=liquid&&discounted&&Math.min(base,recent)*keep>=p.ask*1.03&&delta<=-.1&&
  trend!=null&&trend>=-.45&&supply!=null&&supply<=.35&&forecast>=p.listed*.04
 const sell=liquid&&p.ask*keep>=base*1.03&&p.ask>=recent*1.02&&
  p.recent>=expected*.5&&supply!=null&&supply<=.25&&trend!=null&&trend<.35
 // Separate the opportunity to list existing stock from confidence in a fill.
 const pct=Math.round(Math.abs(delta)*100)
 const clipSell=x=>Math.min(1,Math.max(0,x))
 const weekly=35*clipSell(p.ask*keep/base-1)
 const daily=25*clipSell((p.ask/recent-1)/.75)
 const volume=20*clipSell(p.recent/(expected*1.5))
 const consistency=15*active/reported
 const outlook=5*clipSell(forecast/expected)
 const score=weekly+daily+volume+consistency+outlook
 const spike=trend>=.35
 const crowded=supply>.25
 const extreme=spike&&p.ask*keep>=2*base&&p.ask>=2*recent
 const premium=p.ask*keep>=base*1.10&&p.ask>=recent*1.05
 const opportunity=premium&&score>=65&&trend!=null&&trend>=-.1
 if(!sell&&p.recent>0&&p.listings>=2&&(opportunity||extreme)){
  const raised=[end-2,end-1,end].map(h=>series.get(h))
  const confirmed=p.lastSoldT>=(end-2)*3600000&&p.lastSoldT<=time&&p.lastSoldP>=p.ask*.9&&p.lastSoldP<=p.ask*1.1
  const first=raised.findIndex(x=>x?.ask>=p.ask*.9)
  const quiet=first>=0&&raised.slice(first).every(x=>x?.sold===0)
  const strong=liquid&&p.recent>=expected&&active>=84&&p.coverage===24
  const medium=strong&&(!spike||confirmed)&&!quiet&&(!crowded||confirmed)
  const lines=['+ Price '+pct.toLocaleString('en-US')+'% above 7-day median',
   (strong?'+ Strong sales volume':'• '+p.recent.toLocaleString('en-US')+' est. sales in 3h'),
   ...(crowded?['! Rising competition']:[]),
   quiet?'− No estimated sales since the spike':spike&&!confirmed?'− New price remains untested':
   !strong?'− Recent demand is uneven':'• List existing stock']
  return {action:'Sell',tone:'sell',confidence:medium?'Medium':'Low',reason:lines.join('\n'),forecast,spike,
   sellPoints:{weekly,daily,volume,consistency,outlook,score}}
 }
 // Phase 2. Score the current snapshot only. The baseline tier is not
 // persistent state and no outcome after the snapshot enters this score.
 let buy=false
 const change=p.ask/series.get(end-3)?.ask-1
 if(!sell&&p.recent>0&&forecast>=1&&Math.min(base,recent)*keep>=p.ask*1.03&&
    Number.isFinite(change)&&change>=-.45&&supply!=null&&supply<=.35){
  let observations=0,recoveries=0
  for(let h=end-167;h<=end-3;h++){
   const x=series.get(h),y=series.get(h+3)
   if(!(x?.ask>0&&x.ask<=p.ask*1.1&&y?.ask>0&&Number.isFinite(y.sold)))continue
   observations++
   if(y.ask*keep>x.ask&&y.sold>0)recoveries++
  }
  const clip=x=>Math.min(1,Math.max(0,x))
  const bounce=(recoveries+1)/(observations+4)
  const score=25*(active/reported)+10*clip((forecast/p.listed)/.6)+25*clip(bounce/.6)+
   15*clip((1-p.ask/recent)/.25)+10*(clear/day.length)+5*clip((forecast/expected)/1.5)+
   5*clip((.35-supply)/.55)+5*clip((change+.35)/.3)
  buy=score>=(baselineBuy?45:75)
 }
 const action=buy?'Buy':sell?'Sell':'Hold'
 const confidence=!buy&&(sell||Math.abs(delta)<.05)&&week.length>=150&&reported>=150&&active>=84&&p.coverage===24&&supply!=null&&trend!=null&&Math.abs(trend)<.15?'High':
  active>=20&&p.coverage>=18?'Medium':'Low'
 const price=pct?'Price '+pct.toLocaleString('en-US')+'% '+(delta<0?'below':'above')+' the 7-day median.':'Price is near the 7-day median.'
 // Only upgrade a Hold. Discounts for use do not require a resale margin.
 // Count distinct hours with estimated sales, not just units in one burst.
 if(action==='Hold'&&p.ask<=base*.90&&p.ask<=recent*1.03&&
    series.get(end-3)?.ask>0&&p.ask>=series.get(end-3).ask*.85&&
    p.recent>0&&active>=24&&p.listed>=3){
  const daily=Math.round(100*(1-p.ask/recent))
  const comparison=daily>3?'Price '+daily+'% below the 24-hour median.':'Near the 24-hour median.'
  return {action:'Buy',tone:'buy',confidence:'Low',forecast,
   reason:'+ '+price+'\n• '+comparison+'\n• Favorable for personal use. Resale potential is uncertain.'}
 }
 const why=buy?'A rebound to the 24-hour median would cover the '+fee+'% fee.':
  sell?'Recent demand supports selling at a premium.':
  !liquid?'Recent demand is weak or uneven.':
  trend!=null&&trend<-.15?'Prices are still falling sharply.':
  supply>.35?'Supply is rising quickly.':
  Math.abs(p.ask/recent-1)<.03?'It’s close to the 24-hour median.':
  Math.abs(delta)<.08?'There’s little room after the '+fee+'% fee.':'Recent prices and demand give mixed signals.'
 return {action,tone:action.toLowerCase(),confidence,reason:(sell||buy?'+ ':'• ')+price+'\n'+(sell||buy?'+ ':!liquid||supply>.35||trend<-.15?'− ':'• ')+why,forecast}
}

// Price one complete craft. No output price, fee or profit enters this decision.
function materialSignal(current,prior,slot){
 const unknown=reason=>({action:'Insufficient data',tone:'unknown',reason})
 if(!(current?.price>0&&Number.isFinite(current.stock)&&current.stock>=1))
  return unknown('A complete set of ingredients could not be verified')
 const valid=q=>q?.price>0&&q.stock>=1
 const week=prior.slice(-168).filter(valid),day=prior.slice(-24).filter(valid)
 if(week.length<84||day.length<12||!slot?.ok||!Number.isFinite(slot.score))
  return unknown('Needs recent costs and three matching weeks')
 const mid=values=>{
  values.sort((a,b)=>a-b)
  return (values[values.length>>1]+values[(values.length-1)>>1])/2
 }
 const price=current.price
 const weekly=mid(week.map(q=>q.price)),daily=mid(day.map(q=>q.price))
 const w=1-price/weekly,d=1-price/daily
 const clamp=n=>Math.min(1,Math.max(0,n))
 // Neutral at the median, full price credit at 20% and 10% discounts.
 const typicalStock=mid(week.map(q=>q.stock))
 const supply=clamp(current.stock/(2*typicalStock))
 const score=40*clamp(.5+w/.4)+25*clamp(.5+d/.2)+20*slot.score+15*supply
 const abnormal=price<daily*.5||price>daily*2
 const thin=current.stock<Math.min(3,typicalStock)
 const buy=score>=65&&w>=.05-1e-9&&d>=.02-1e-9&&!thin&&!abnormal
 const line=(n,span)=>{
  const pct=Math.round(Math.abs(n)*100)
  return pct?(n>0?'+ ':'− ')+pct+'% '+(n>0?'below ':'above ')+span+' median cost':'Near '+span+' median cost'
 }
 const reason=[line(w,'7-day'),line(d,'24-hour'),abnormal?'− Unusual price shift. Check listings':thin?'− Very few sets available':
  (buy?'+ ':'• ')+current.stock.toLocaleString('en-US')+' complete '+(current.stock===1?'set':'sets')+' listed'].join('\n')
 const confidence=abnormal||thin?'Low':week.length>=150&&day.length>=22&&slot.n>=4&&Math.abs(score-65)>=8?'High':'Medium'
 return {action:buy?'Buy Materials':'Hold',tone:buy?'buy':'hold',score,confidence,reason}
}
