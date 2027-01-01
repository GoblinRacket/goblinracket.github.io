"""Publish compact auction snapshots and a rolling 30-day series by house."""
from pathlib import Path
from urllib.request import Request, urlopen
import gzip, json, time, re, os, tempfile
from concurrent.futures import ThreadPoolExecutor

HOUR=3600000
API='https://auctionhouse.tk.gg/api/'
ROOT=Path(os.environ.get('SNAPSHOTS','cache'))
OLD='https://raw.githubusercontent.com/GoblinRacket/goblinracket.github.io/market-history/'
def get(url):
    for delay in (0,3,9):
        if delay:time.sleep(delay)
        try:return fetch(url)
        except Exception as e:
            if delay==9 or getattr(e,'code',0) in (400,403,404,429):raise

def fetch(url):
    req=Request(url,headers={'User-Agent':'GoblinRacket/1.9 (+https://goblinracket.github.io/)','Accept':'application/json'})
    with urlopen(req,timeout=35) as r:
        return json.load(r)

def read(path,default):
    if not path.exists():return default
    with gzip.open(path,'rt') as f:return json.load(f)

def save(path,value):
    path.parent.mkdir(parents=True,exist_ok=True)
    raw=json.dumps(value,separators=(',',':'),allow_nan=False).encode()
    path.write_bytes(gzip.compress(raw,compresslevel=3,mtime=0))

def valid(h):
    return re.fullmatch(r'(us|eu)-2-(11[0-9]|12[0-5])',h.get('key','')) and h.get('items',0)>0 and h.get('snapshot',0)>0

def checked(d,k):
    if not (d['house']['key']==k and valid(d['house']) and d['t']==d['house']['snapshot'] and
            len(d['items'])==d['house']['items'] and
            {'ask','listed','listings','depth5','vol24','flowHours','open24'}<=set(d['f'])):
        raise ValueError('incomplete market')
    if not all(isinstance(r['id'],int) and len(r['o'])==len(d['f']) and
               isinstance(r.get('s'),list) and isinstance(r.get('v'),list) for r in d['items']):
        raise ValueError('invalid rows')

def collect(h):
    k=h['key']
    dest=ROOT/k
    try:
        current=dest.exists() and int((dest/'time').read_text())>=h['snapshot']
        if current and (dest/'catalog.gz').exists():return k
        d=read(dest/'market.gz',{}) if current else get(API+'m/'+k)
        checked(d,k)
        if d['t']<h['snapshot']:raise ValueError('older than advertised')
        end=d['t']//HOUR
        catalog=read(dest/'catalog.gz',{})
        listed=d['f'].index('listed')
        rows=[{} for _ in range(16)]
        for r in d['items']:
            catalog[str(r['id'])]={field:r.get(field) for field in ('id','name','icon','q','cls','sub')}
            rows[r['id']%16][str(r['id'])]=r
        with tempfile.TemporaryDirectory(dir=ROOT.parent) as tmp:
            tmp=Path(tmp)
            save(tmp/'market.gz',d)
            save(tmp/'catalog.gz',catalog)
            (tmp/'time').write_text(str(d['t']))
            for part,items in enumerate(rows):
                name=str(part)+'.gz'
                prior=read(dest/name,{'end':end,'items':{}})
                shift=end-prior['end']
                if shift<0:raise ValueError('time regression')
                out={}
                for i in sorted(items.keys()|prior['items'].keys(),key=int):
                    pair=prior['items'].get(i,[[],[]])
                    series=[]
                    for j,field in enumerate(('s','v')):
                        old=(pair[j]+[None]*min(shift,720))[-720:] if pair[j] else []
                        new=items.get(i,{}).get(field,[])[-24:]
                        if len(old)<len(new):old=[None]*(len(new)-len(old))+old
                        for off,x in enumerate(reversed(new),1):
                            if x is not None:old[-off]=x
                        series.append(old)
                    # Supply is a point-in-time observation. Never copy it into earlier hours.
                    stock=pair[2] if len(pair)>2 else []
                    stock=(stock+[None]*min(shift,720))[-720:] or [None]
                    stock[-1]=items[i]['o'][listed] if i in items else 0
                    series.append(stock)
                    if any(series[0]):out[i]=series
                save(tmp/name,{'end':end,'items':out})
            dest.mkdir(exist_ok=True)
            for f in tmp.iterdir():os.replace(f,dest/f.name)
        return k
    except Exception as e:
        print('::warning::Keeping last snapshot for',k,str(e),flush=True)
        return None

def seed(key,item,series):
    path=ROOT/key/(str(item%16)+'.gz')
    data=read(path,None)
    if not data:return
    pair=data['items'].setdefault(str(item),[[],[]])
    while len(pair)<3:pair.append([])
    for j,col in enumerate(('ask','sold','listed')):
        if col not in series:continue
        values=pair[j]
        by_age={data['end']-t//HOUR:n for t,n in zip(series['t'],series[col]) if n is not None and 0<=data['end']-t//HOUR<720}
        if not by_age:continue
        values[:]=[None]*max(0,1+max(by_age)-len(values))+values
        for age,x in by_age.items():
            if values[-1-age] is None:values[-1-age]=x
    save(path,data)

def capture(d,item,detail):
    """Store only orders from the exact same house, item and snapshot."""
    if (detail['house']['key']!=d['house']['key'] or detail['item']['id']!=item
        or detail['bookT']!=d['t']):return False
    row=next(r for r in d['items'] if r['id']==item)
    levels=detail['book']
    if not levels or not all(len(r)>=2 and all(isinstance(n,int) and n>0 for n in r[:2]) for r in levels):return False
    if levels[0][0]!=row['o'][d['f'].index('ask')] or any(a[0]>=b[0] for a,b in zip(levels,levels[1:])):return False
    count=sum(r[1] for r in levels)
    listed=row['o'][d['f'].index('listed')]
    if count>listed:return False
    row['levels']=[x[:2] for x in levels]
    row['partial']=bool(detail.get('bookMore')) or count<listed
    return True

def activity(d):
    """Capture hourly flows independently of the provider's rolling totals."""
    path=ROOT/d['house']['key']/'activity.gz'
    end=d['t']//HOUR
    rows={t:[t,v,u,g] for t,v,u,g in read(path,[]) if end-2160<t<=end}
    fields={name:i for i,name in enumerate(d['f'])}
    def field(row,name):
        return row['o'][fields[name]] if name in fields else None
    # Only the latest hour has a matching paid-price field for each seller group.
    units=gold=observed=0
    priced=True
    for row in d['items']:
        count=row['v'][-1] if row['v'] else None
        if count is None:continue
        observed+=1
        units+=count
        if not count:continue
        mean=field(row,'lastSoldP')
        if field(row,'lastSoldT')!=d['t'] or not mean:
            priced=False
        else:
            gold+=count*mean
    if observed and d['house'].get('hours')==24:
        rows[end]=[end,round(gold) if priced else None,units,None]
        # Bulk volume has 24 hourly observations. Only fill the preceding
        # hours when the per-item numbers reconcile to the entire market.
        if sum(sum(n or 0 for n in r['v']) for r in d['items'])==d['house'].get('sold'):
            for off in range(1,24):
                if rows.get(end-off,[None]*4)[2] is not None:continue
                counts=[r['v'][-1-off] for r in d['items'] if len(r['v'])>off and r['v'][-1-off] is not None]
                if counts:rows.setdefault(end-off,[end-off,None,None,None])[2]=sum(counts)
    # Use the same GMI weights and launch prices as the dashboard, without
    # evaluating JavaScript or making requests for individual items.
    config=(Path(__file__).resolve().parents[1]/'basket.js').read_text().splitlines()[0]
    groups,anchors=config.removeprefix('const basket=').split(',anchors=')
    base=json.loads(anchors).get(d['house']['key'])
    if base:
        weights=[(item,w/len(ids)) for w,*ids in json.loads(groups) for item in ids]
        by_id={r['id']:r['s'] for r in d['items']}
        for off in range(24):
            if rows.get(end-off,[None]*4)[3] is not None:continue
            values=[by_id[i][-off-1] if len(by_id.get(i,[]))>off else None for i,w in weights]
            if all(values):
                value=sum(w*p/b for (_,w),p,b in zip(weights,values,base[1]))
                rows.setdefault(end-off,[end-off,None,None,None])[3]=round(value,6)
    save(path,[rows[h] for h in sorted(rows)])


def main():
    ROOT.mkdir(exist_ok=True)
    source=os.getenv('MARKET_FEED')
    feed=(json.loads(Path(source).read_text()) if source else get(API+'markets'))['houses']
    active=[h for h in feed if valid(h)]
    if not active:raise ValueError('No active houses')
    manifest=ROOT/'versions.json'
    before=json.loads(manifest.read_text()) if manifest.exists() else {}
    if before and all(before.get(h['key'],0)>=h['snapshot'] and (ROOT/h['key']/'activity.gz').exists() for h in active):
        print('All markets current. No snapshot downloads.')
        return
    totals=read(ROOT/'totals.gz',{})
    if not totals:
        try:totals=get(OLD+'totals.json')
        except Exception as e:print('Previous totals unavailable',e)
    for h in active:
        rows=totals.setdefault(h['key'],[])
        t=h['snapshot']
        if rows and t<=rows[-1][0]:continue
        full=h.get('hours')==24
        rows.append([t,h.get('value'),h.get('traded') if full else None,h.get('sold') if full else None])
        totals[h['key']]=[r for r in rows if t-r[0]<=90*24*HOUR]
    save(ROOT/'totals.gz',totals)
    with ThreadPoolExecutor(3) as pool:
        ok=list(filter(None,pool.map(collect,active)))
    print('Current houses:',len(ok),'of',len(active),flush=True)
    if not ok:raise ValueError('No usable snapshots')
    versions={**before,**{k:int((ROOT/k/'time').read_text()) for k in ok}}
    (ROOT/'versions.gz').unlink(missing_ok=True)
    manifest.write_text(json.dumps(versions,sort_keys=True))
    fresh=[k for k in ok if versions[k]>before.get(k,0)]
    for k in ok:
        if k not in fresh and (ROOT/k/'activity.gz').exists():continue
        try:activity(read(ROOT/k/'market.gz',{}))
        except Exception as e:print('::warning::Activity archive unavailable',k,e)
    now=int(time.time())
    if not (ROOT/'recipes.gz').exists() or now-int((ROOT/'recipe-time').read_text())>86400:
        try:
            book=get(API+'recipes')
            if len(book['recipes'])<100:raise ValueError('incomplete recipes')
            save(ROOT/'recipes.gz',book)
            (ROOT/'recipe-time').write_text(str(now))
        except Exception as e:print('::warning::Recipe refresh failed',e)
    # Import the older chart archive once, then collect all items from bulk data.
    marker=ROOT/'imported'
    if not marker.exists() and 'us-2-113' in ok:
        try:
            history=get(OLD+'alchemy.json')['history']
            for item in (13454,13463,13465,8925):
                values=[(int(t),rows[str(item)]) for t,rows in history.items() if str(item) in rows]
                seed('us-2-113',item,dict(t=[t for t,v in values],ask=[v[0] for t,v in values],sold=[v[1] for t,v in values]))
            marker.write_text('1')
        except Exception as e:print('Import unavailable',e)
    # Live order books only. Older observations are recovered separately.
    for k in sorted(fresh,key=lambda k:k!='us-2-113'):
        path=ROOT/k/'market.gz'
        d=read(path,{})
        ids=[871,13454,13444,13468,13512] if k=='us-2-113' else [871]
        modified=False
        for item in ids:
            if not any(r['id']==item and r['o'][d['f'].index('ask')] for r in d['items']):continue
            try:
                time.sleep(1.2)
                detail=fetch(API+'m/'+k+'/item/'+str(item)+'?hours=24')
                modified|=capture(d,item,detail)
            except Exception as e:
                print('Depth unavailable',k,item,e)
                if getattr(e,'code',0)==429:
                    if modified:save(path,d)
                    return
        if modified:save(path,d)
if __name__=='__main__':
    main()
    from partitions import sync
    sync(ROOT)
    try:
        from professions import publish  # freshness.py verifies the published badges separately.
        publish(ROOT)
    except Exception as exc:
        # A derived file must never block the hourly market or history publication.
        print('::error::Profession snapshots unavailable, using full market:', exc)
