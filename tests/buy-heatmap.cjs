const assert=require('node:assert/strict'),fs=require('node:fs')
const heat=new Function(fs.readFileSync(__dirname+'/../heatmap.js','utf8')+';return marketHeat')()
const end=168*4-1
const stamp=h=>({weekday:'Mon',hour:h%168,day:1+7*Math.floor(h/168)})
function grid({buy=true,materials=false,sold=10,stock=[3,30,3000],price=[100,100,100]}={}){
 return heat.summarize(end,'UTC',h=>{
  const i=h%168
  if(i>=3)return null
  return {price:price[i],stock:stock[i],sold}
 },buy,materials,stamp)
}
const [thin,full,extra]=grid().cells
assert(thin.score<full.score)
assert.equal(full.score,extra.score)
assert.equal(grid({price:[100,99,100]}).best[0].i,1)
assert.equal(grid({stock:[0,1,100],sold:0}).cells[1].score,extra.score)
assert(!grid({stock:[0,1,100],sold:0}).best.some(c=>c.i===0))
const baskets=grid({sold:null}).cells
assert(baskets[1].score<baskets[2].score)
assert.equal(grid({materials:true}).cells[1].score,baskets[1].score)
assert.equal(grid({buy:false}).cells[1].score,grid({buy:false}).cells[2].score)
