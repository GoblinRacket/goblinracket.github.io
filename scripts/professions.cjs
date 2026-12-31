// Match parseMarket's catalog.names filter, including related recipes on gathering pages.
// Use the union of all tabs to let them share one download per profession.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
function scopes(){
 const result={}
 for(const name of 'alchemy leatherworking blacksmithing tailoring engineering cooking first-aid enchanting herbalism mining skinning fishing'.split(' ')){
  const ids=new Set()
  const dir=path.join(__dirname,'..',name)
  for(const file of fs.readdirSync(dir).filter(f=>f.endsWith('.html'))){
   const html=fs.readFileSync(path.join(dir,file),'utf8')
   const scripts=Array.from(html.matchAll(/<script[^>]+src="([^"?]+\.js)/g),m=>m[1])
    .filter(src=>/^(catalog|items|spells|uses|materials|costs|planner|\.\.\/trades|\.\.\/herbalism\/catalog)\.js$/.test(src))
   const source=scripts.map(f=>fs.readFileSync(path.join(dir,f),'utf8')).join('\n;\n')
   const names=vm.runInNewContext(source+'\n;Object.keys(catalog.names)',{document:{body:{className:name}}},{timeout:2000})
   for(const id of names)if(/^\d+$/.test(id))ids.add(Number(id))
  }
  if(!ids.size)throw Error('Empty catalog '+name)
  result[name]=[...ids].sort((a,b)=>a-b)
 }
 return result
}
module.exports=scopes
if(require.main===module)console.log(JSON.stringify(scopes()))
