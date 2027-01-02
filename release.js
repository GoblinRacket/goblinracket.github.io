;(()=>{
 const releases=[
  ['1.23.0','Watchlist profiles','Organize favorites into profiles and switch between them on the Watchlist. Share a code or link, optionally with price targets. Imports open for review and always create a new profile.'],
  ['1.22.1','Buy heatmap rankings','Price still counts for 80%. Supply earns its full 20% once listings cover three hours of typical sales. Extra stock no longer pushes a more expensive hour ahead.'],
  ['1.22.0','Buying for personal use','Buy can now flag a discount of at least 10% against the seven-day median even when resale is uncertain. Look for Low confidence and the personal-use explanation in the tooltip.'],
  ['1.21.7','Engineering and performance','Goblin Rocket Helmet now includes the cost of crafting its soulbound component. Faster profession filters, shared Watchlist update checks and more efficient heatmaps.'],
  ['1.21.6','Profession recommendations restored','Fixed recommendation generation for farmed reagents. Profession pages retry missing badges even when market prices have not changed.'],
  ['1.21.5','Craft costs on item charts','Compare buyout and estimated craft cost per unit on craftable item pages. Hover over a price point to see net profit after the auction fee.'],

  ['1.21.4','Material recommendations','Item pages and Watchlist now show Buy Materials alongside the item recommendation. Purple identifies material opportunities across views. Recipe headers and sources are easier to read.'],
  ['1.21.3','Recipe costs and table readability','Farmed soulbound reagents no longer block craft estimates. Watchlist percentages follow the same color convention. Larger recipe text, aligned columns and shared navigation make comparisons easier.'],
  ['1.21.2','Simpler market views','The Watchlist now ends with Recommendation. Item pages show charts and heatmaps inline. The marketplace keeps profession filters and removes profession favorites.'],
  ['1.21.1','Price colors and Risk alignment','Watchlist prices use gold, silver and copper colors. Risk ratings are centered under their heading on profession tables.'],
  ['1.21.0','Watchlist trading signals','Compare watched items with their weekly median, sort live recommendations and see upcoming buy and sell hours. The bell opens your saved price targets.'],
  ['1.20.3','Recipe spacing','Net profit now sits flush against the divider, with less empty space around short material lists.'],
  ['1.20.2','Recipe and heatmap details','Open Wowhead beside the recipe name. Find profit at the bottom of the recipe and hover the heatmap info icon or selected hour for coverage.'],
  ['1.20.1','Expanded recipes','See Hold alongside Buy Mats, compare seven stats under each recipe and use the wider chart and heatmap.'],
  ['1.20.0','Profession recommendations','Sort and filter opportunities in profession tables. Compare finished items and ingredients, see batch output beside Crafts and review all six chart statistics together.'],
  ['1.19.0','Market activity and selling opportunities','See recommendations in profession charts and compare sales with price ranges below each chart. Strong price spikes can flag a chance to list existing stock even as supply rises.'],
  ['1.18.0','Buy recommendations','Buy signals now consider recent sales consistency, price recoveries after fees and available supply.'],
  ['1.17.1','Heatmap price adjustments','See estimates based on recent prices after a market shift. Buy Materials now compares costs within each week.'],
  ['1.17.0','Live heatmap recommendations','Check current buying and selling conditions, see score factors on hover and review crafting costs alongside net profit.'],
  ['1.16.1','Market details and auction prices','Clearer tooltips, on-demand auction prices and low-confidence sell signals for extreme price spikes.'],
  ['1.16.0','Item recommendations and clearer charts','See Buy, Sell or Hold on item pages. Hover or tap for confidence and reasons. Sell Speed now recognizes sustained high demand.'],
  ['1.15.0','Watchlist and crafting routes','Track prices and targets across professions. Open ingredients directly, jump back to recipes, and compare buying with crafting intermediate materials.'],
  ['1.14.0','Faster profession pages','Profession tables load smaller market snapshots and skip the duplicate preview on fast connections. Saved prices remain available on slow connections.'],
  ['1.13.0','Faster item history','Charts and heatmaps load smaller history files and reuse recent downloads across pages.'],
  ['1.12.0','Faster profession tables','Sorting and filtering reuse existing recipes. Ingredient updates arrive together to reduce interruptions while browsing charts and heatmaps.'],
  ['1.11.2','Item material heatmaps','Open Buy Materials on crafted item pages to compare ingredient costs by hour. Hover over a homepage statistic to see the comparison period.'],
  ['1.11.1','Clearer heatmaps','Hours are grouped under AM and PM. Select the info icon beside a buying or selling title for ranking weights, colors and examples.'],
  ['1.11.0','Market insights','Open market statistics for detailed trends. Compare item prices, material costs and selling hours in expanded heatmaps. Search for another item directly from Item Market.'],
  ['1.10.0','Market heatmaps','Compare buying and selling hours over four weeks. Buy Materials tracks ingredient costs for one craft. Select an hour for historical prices, supply and estimated sales.'],
  ['1.9.1','Clearer item pages','Market Movers opens item pages. Profession details link to Item Market. Chart changes show their period, and sell speed and demand have tooltips. Removed the offer calculator.'],
  ['1.9.0','Auction monitoring','Watch items on this browser, compare three price trends, and check auction supply. Active Auctions shows verified price levels where available. Market updates are checked on a ten-minute schedule.'],
  ['1.8.0','Item search and market history','Search observed auction items, including unlisted gear. Browse expanded rackets and movers above professions. Open an item or expand a chart for historical prices, sales and average supply.'], 
  ['1.7.0','Market reliability','Hourly snapshots preserve prices and charts during interruptions. Estimated sales show reported volume. Scoring adjusts demand for 12–23 hours of data, reduces confidence at 6–11 hours and pauses below 6 hours.'], 
  ['1.6.2','Alchemy chart backup','US PvP Horde Alchemy can use hourly saved prices if the browser cannot reach the auction feed. The chart labels unavailable ranges.'],
  ['1.6.1','Market chart history','Charts keep valid historical prices when the auction book refreshes at a different time. Each selected range now shows its loading status and offers a retry if history is unavailable.'],
  ['1.6.0','Market Movers and raid-launch GMI','Open any mover to see its market activity. The index starts at 100 at raid launch. Market totals show 24-hour changes when a matching snapshot is available.'],
  ['1.5.0','The goblin’s desk','The homepage now extends across the goblin’s desk. Enchanting opens on Craftable Items. Switch to Enchants to check costs or Raw Materials to compare prices, sales and historical trends.'],
  ['1.4.0','Enchanting and First Aid','Compare material costs for a single enchant or switch to Craftable Items for auction opportunities. First Aid now includes bandages, curatives, healing potions and camping recipes.'],
  ['1.2.0','Four more professions','Explore Mining, Skinning, Cooking and Fishing. Switch between gathered items and recipes, and use the updated filters on desktop and mobile.'],
  ['1.1.0','Market movement and demand','Market Movers checks recent sales. Scores and craft quantities now distinguish demand surges from unsupported price jumps. Herbalism shows five recipes with inline expansion.'],
  ['1.0.0','Market dashboard and Herbalism','Explore market totals, the Goblin Market Index, Top Rackets and Market Movers. Open Herbalism for gathering locations, related recipes and price history.'],
  ['0.9.0','Three new professions','Tailoring, Blacksmithing and Engineering now have live market tables, ingredient search and craft recommendations. Expand components to compare making and buying. Variable yields use the minimum output.'],
  ['0.8.0','Recommended crafts','Three-hour recommendations use up to 30 days of hourly demand, competition and material prices. Batches must stay profitable after a price drop and offer at least 1g potential net profit at buyout. Click the quantity to load the calculator.'],
  ['0.7.0','Racket Guide','Explore score breakdowns and risk levels in separate tabs. Scores emphasize batch profit and accelerating demand. Profit Trend now compares net profit changes with the larger of prior cost and absolute prior profit.'],
  ['0.6.0','Racket Score','Rankings give more weight to recent demand and 3-hour momentum. Estimated batch profit adds up to 20 points based on demand, material supply and budget. Cooldowns count once. Risk stays separate.'],
  ['0.5.0','The Goblin’s workshop','Alchemy and Leatherworking have new artwork on wide screens. Profit Trend uses a compact % label. Hover to see both returns and the difference in percentage points.'],
  ['0.4.1','Time-aware crafting','Recommended batches combine recent demand with sales during the upcoming hour and weekday, then subtract competing stock. Well-stocked markets use comparable hours.'], 
  ['0.4.0','One-hour crafting recommendations','Batch sizes now reflect demand, restocking and competition in similar hours. Risk ratings no longer impose fixed quantity limits.'], 
  ['0.3.2','Profit Trend','Profit Trend shows the change in return on investment in percentage points (pp). Hover to compare returns and gold per item. Score momentum uses the 3-hour change.'],
  ['0.3.1','Per-unit prices','Recipe tables show costs and profits per item. A ×2 or ×3 badge shows how many items each craft produces. Expand the recipe for batch totals.'],
  ['0.3.0','Market updates and risk','Local chart times, a saved time zone, clearer market refresh times and revised risk ratings. Extreme risk allows at most one trial craft.'],
  ['0.2.0','Leatherworking and market tools','Leatherworking, profit trends, individual Racket Scores, separate risk ratings and crafting estimates based on auction prices and available quantities.'],
  ['0.1.0','Alchemy','Profession search, Alchemy recipes, material costs, auction prices and market history.']
 ]
 const link=document.createElement('button')
 link.id='version'
 link.textContent='Goblin Racket v'+releases[0][0]
 link.setAttribute('aria-haspopup','dialog')
 link.dataset.heading='Goblin Racket';link.dataset.hint='View changelog'
 document.querySelector('footer').append(link)
 link.onclick=()=>{
  const dialog=document.querySelector('dialog')
  dialog.querySelector('#inside, #help').innerHTML='<h2>Changelog</h2>'+releases.map(([v,title,body])=>'<section class="release"><h3>v'+v+' · '+title+'</h3><p>'+body+'</p></section>').join('')
  dialog.showModal()
  dialog.scrollTop=0
 }
})()
