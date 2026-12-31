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
 const discounted=p.ask<=recent*.80&&day.filter(v=>v*keep>p.ask).length>=day.length*.85
 const buy=liquid&&discounted&&Math.min(base,recent)*keep>=p.ask*1.03&&delta<=-.1&&
  trend!=null&&trend>=-.45&&supply!=null&&supply<=.35&&forecast>=p.listed*.04
 const sell=liquid&&p.ask*keep>=base*1.03&&p.ask>=recent*1.02&&
  p.recent>=expected*.5&&supply!=null&&supply<=.25&&trend!=null&&trend<.35
 // An extreme reset can be a listing opportunity for stock already held.
 // Activity before the jump does not establish demand at the new price.
 const pct=Math.round(Math.abs(delta)*100)
 if(!sell&&trend>=.35&&p.ask*keep>=2*base&&p.ask>=2*recent&&p.recent>0&&p.listings>=2){
  const raised=[end-2,end-1,end].map(h=>series.get(h))
  const emptied=raised.some(x=>x?.listed===0)
  const confirmed=p.lastSoldT>=(end-2)*3600000&&p.lastSoldT<=time&&p.lastSoldP>=p.ask*.9&&p.lastSoldP<=p.ask*1.1
  const first=raised.findIndex(x=>x?.ask>=p.ask*.9)
  const quiet=first>=0&&raised.slice(first).every(x=>x?.sold===0)
  const lines=['+ Price '+pct.toLocaleString('en-US')+'% above 7-day median',
   emptied?'+ Supply recently fell to zero':'• Consider listing existing stock',
   confirmed?'• Recent estimated sale near this price':quiet?'− No estimated sales since the spike':'− Demand at this price is unconfirmed']
  return {action:'Sell',tone:'sell',confidence:'Low',reason:lines.join('\n'),forecast,spike:true}
 }
 const action=buy?'Buy':sell?'Sell':'Hold'
 const confidence=!buy&&(sell||Math.abs(delta)<.05)&&week.length>=150&&reported>=150&&active>=84&&p.coverage===24&&supply!=null&&trend!=null&&Math.abs(trend)<.15?'High':
  active>=20&&p.coverage>=18?'Medium':'Low'
 const price=pct?'Price '+pct.toLocaleString('en-US')+'% '+(delta<0?'below':'above')+' the 7-day median.':'Price is near the 7-day median.'
 const why=buy?'A rebound to the 24-hour median would cover the '+fee+'% fee.':
  sell?'Recent demand supports selling at a premium.':
  !liquid?'Recent demand is weak or uneven.':
  trend!=null&&trend<-.15?'Prices are still falling sharply.':
  supply>.35?'Supply is rising quickly.':
  Math.abs(p.ask/recent-1)<.03?'It’s close to the 24-hour median.':
  Math.abs(delta)<.08?'There’s little room after the '+fee+'% fee.':'Recent prices and demand give mixed signals.'
 return {action,tone:action.toLowerCase(),confidence,reason:(sell||buy?'+ ':'• ')+price+'\n'+(sell||buy?'+ ':!liquid||supply>.35||trend<-.15?'− ':'• ')+why,forecast}
}
