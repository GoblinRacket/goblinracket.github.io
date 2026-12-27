"""Manual read-only US Horde comparison. No data is published."""
import base64, gzip, json, os
from urllib.request import Request, urlopen
from email.utils import parsedate_to_datetime
from fractions import Fraction

def aggregate(rows):
    prices = {}
    for row in rows:
        qty = int(row['quantity'])
        if qty <= 0 or not (row.get('unit_price') or row.get('buyout')):
            continue
        item = int(row['item']['id'])
        price = row.get('unit_price') or Fraction(row['buyout'], qty)
        low, units = prices.get(item, (price, 0))
        prices[item] = (min(price, low), units + qty)
    if not prices:
        raise ValueError('No buyouts returned')
    return prices

def compare(market, prices):
    ask, listed = (market['f'].index(k) for k in ('ask', 'listed'))
    rows = {r['id']:r['o'] for r in market['items']}
    common = prices.keys() & rows.keys()
    if not common:
        raise ValueError('No shared items')
    matches = sum(rows[i][ask] is not None and abs(rows[i][ask]-prices[i][0]) < 1 for i in common)
    supply = sum(rows[i][listed] == prices[i][1] for i in common)
    print('Blizzard buyouts / archive items / shared:',len(prices),len(rows),len(common))
    print('Matching lowest buyouts within one copper:', matches, 'Matching quantities:', supply)
    return matches, supply

def main():
    creds = os.environ['BLIZZARD_CLIENT_ID'] + ':' + os.environ['BLIZZARD_CLIENT_SECRET']
    auth = 'Basic ' + base64.b64encode(creds.encode()).decode()
    with urlopen(Request('https://oauth.battle.net/token', b'grant_type=client_credentials',
                         {'Authorization':auth}),timeout=30) as response:
        token = json.load(response)['access_token']
    url = 'https://us.api.blizzard.com/data/wow/ruleset/2/auctions/113?namespace=dynamic-forever-us&locale=en_US'
    with urlopen(Request(url,headers={'Authorization':'Bearer '+token}),timeout=100) as response:
        modified = response.headers.get('Last-Modified')
        prices = aggregate(json.load(response)['auctions'])
    with urlopen('https://raw.githubusercontent.com/GoblinRacket/goblinracket.github.io/market-cache-v1/us-2-113/market.gz',timeout=60) as response:
        market = json.loads(gzip.decompress(response.read()))
    if not modified or abs(parsedate_to_datetime(modified).timestamp()-market['t']/1000)>60:
        print('::warning::Snapshot times differ or are unknown. Results are diagnostic only.')
    print('Blizzard Last-Modified:', modified, 'Archive epoch ms:', market['t'])
    compare(market, prices)

if __name__ == '__main__':
    main()
