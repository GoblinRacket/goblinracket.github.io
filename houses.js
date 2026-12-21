const houses=[]
for(const region of ['us','eu']){
 for(const [group,start] of [['PvP',110],['Normal',111],['Hardcore',112],['RP*',119],['RP PvP*',123]]){
  for(const [f,delta] of [['Horde',start<119?3:1],['Alliance',0],['Blackwater',start<119?6:2]])
   houses.push({key:region+'-2-'+(start+delta),label:[region.toUpperCase(),group,f].join(' · '),fee:f==='Blackwater'?15:5})
 }
}
function selectedHouse(){
 let key
 try{key=JSON.parse(localStorage.getItem('gr:market'))}catch{}
 return houses.find(h=>h.key===key)||houses[0]
}
