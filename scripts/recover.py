"""One-time, paced 30-day history repair. Never changes the current market."""
import json
import sys
import time
from pathlib import Path
from collections import Counter

from collect import API, ROOT, HOUR, fetch, read, save, seed, valid

HOME = 'us-2-113'
FIELDS = ('ask', 'sold', 'listed')
EXTRA = ('listings', 'median', 'cancelled', 'expired')
PILOT = [13454, 13444, 13512, 13468, 871, 1198]
PILOT += list(range(19267, 19276))  # Elementals Deck and Ace through Eight
STATE = ROOT / 'recovery-v1.gz'
BATCH = Path('repair.json.gz')
LIMIT = 24
INTERVAL = 15
# Reserve time for the final request and artifact upload in the 8-minute job.
LAST_START = 390
WINDOW = 720


def state():
    versions = json.loads((ROOT/'versions.json').read_text())
    return versions, read(STATE, {'start': versions, 'houses': {}, 'pause': 0})


def candidates(key, progress):
    folder = ROOT/key
    market = read(folder/'market.gz', None)
    catalog = read(folder/'catalog.gz', None)
    sales = market['f'].index('vol24')
    ask = market['f'].index('ask')
    active = {i['id']: i['o'] for i in market['items']}
    recipes = read(ROOT/'recipes.gz', {})['recipes']
    crafted = {r.get('item') for r in recipes}
    reagents = {entry[0] for r in recipes for entry in r.get('r', [])}
    now = time.time()

    def rank(item):
        i = item['id']
        row = active.get(i)
        vol = (row[sales] or 0) if row else 0
        price = (row[ask] or 0) if row else 0
        if key == HOME and i in PILOT:
            return (-1, PILOT.index(i), i)
        if not price:
            group = 6
        elif item.get('sub') in ('Flasks','Potions','Elixirs') or item.get('name') in (
                'Thistle Tea', 'Juju Power', 'Winterfall Firewater', 'Dragonbreath Chili'):
            group = 0
        elif item.get('cls') == 'Trade Goods' or i in reagents:
            group = 1
        elif i in crafted:
            group = 2
        elif item.get('cls') in ('Armor','Weapon') and price >= 100000:
            group = 3
        else:
            group = 4 if vol else 5
        return (group, -vol, i)

    for item in sorted(catalog.values(), key=rank):
        i = str(item['id'])
        prior = progress.get(i, {})
        if prior and (prior['status'] != 'retry' or prior['after'] > now):
            continue
        yield int(i)


def normalize(d, key, item):
    if d['house']['key'] != key or d['item']['id'] != item:
        raise ValueError('Mismatched response')
    src = d['series']
    times = src['t']
    if not times or len(times) > WINDOW or not any(src['ask']):
        raise ValueError('Empty or invalid series')
    if any(type(t) != int or t <= 0 or t > d['house']['snapshot'] for t in times):
        raise ValueError('Unexpected timestamp')
    if any(a >= b for a,b in zip(times, times[1:])):
        raise ValueError('Unordered history')
    result = {'t': times}
    for field in FIELDS + EXTRA:
        if field in EXTRA and field not in src:
            continue
        values = src[field]
        if len(values) != len(times) or any(
                v is not None and (type(v) not in (int,float) or not 0 <= v < 2**53)
                for v in values):
            raise ValueError('Invalid column '+field)
        result[field] = values
    return result


def plan():
    deadline = time.monotonic() + LAST_START
    versions, tracker = state()
    now = time.time()
    if tracker['pause'] > now:
        return
    limit, interval = (12, 30) if tracker.get('slow') else (LIMIT, INTERVAL)
    # Once the original gap has aged out, old records cannot be recovered
    # through the hourly endpoint. Do not crawl mature houses indefinitely.
    for key in sorted(versions, key=lambda k: (k != HOME, k)):
        if key not in tracker['start'] or not valid(dict(key=key, items=1, snapshot=versions[key])):
            continue
        if now*1000 - tracker['start'][key] >= WINDOW*HOUR:
            continue
        progress = tracker['houses'].get(key, {})
        work = []
        for item in candidates(key, progress):
            work.append(item)
            if len(work) == limit:
                break
        if work:
            break
    else:
        print('No eligible histories due.')
        return
    batch = {'start': tracker['start'], 'key': key, 'records': {}, 'pause': 0}
    for index, item in enumerate(work):
        if index:
            if time.monotonic() + interval >= deadline:
                print('Saving partial batch before job timeout.')
                break
            time.sleep(interval)
        record = {}
        batch['records'][str(item)] = record
        try:
            data = fetch(f'{API}m/{key}/item/{item}?hours={WINDOW}')
            record['series'] = normalize(data, key, item)
            print(key, item, len(record['series']['t']), 'observations', flush=True)
        except Exception as exc:
            code = getattr(exc, 'code', 0)
            record['error'] = code or type(exc).__name__
            print('::warning::History unavailable', key, item, record['error'])
            if code in (403, 429):
                wait = exc.headers.get('Retry-After', '') if exc.headers else ''
                batch['pause'] = time.time() + max(3600, int(wait) if wait.isdigit() else 86400)
            if code != 404:
                break
    save(BATCH, batch)


def merge():
    versions, tracker = state()
    batch = read(BATCH, None)
    key = batch['key']
    end = versions[key] // HOUR
    tracker['start'] = batch['start']
    tracker['pause'] = batch['pause']
    if batch['pause']:
        # Keep the original pace after an HTTP 403 or 429 cooldown.
        tracker['slow'] = True
        print('::warning::Recovery will resume at 12 items per batch, 30 seconds apart.')
    progress = tracker['houses'].setdefault(key, {})
    for ident, record in batch['records'].items():
        item = int(ident)
        if 'error' in record:
            count = progress.get(ident, {}).get('attempts', 0)+1
            progress[ident] = dict(status='retry' if count < 4 else 'unavailable',
                attempts=count, after=time.time()+3600*2**(count-1), error=record['error'])
            continue
        src = record['series']
        path = ROOT/key/f'{item%16}.gz'
        shard = read(path, None)
        if shard['end'] != end:
            raise ValueError('Inconsistent archive time')
        before = shard['items'].get(ident, [[],[],[]])
        seed(key, item, src)
        after = read(path, None)['items'][ident]
        for old, new in zip(before, after):
            if any(v is not None and new[-n]!=v for n,v in enumerate(reversed(old),1)):
                raise ValueError('Existing observation changed')
        # Supplemental data stays outside chart payloads. Keep real timestamps.
        extra = ROOT/key/'supplement'/f'{item%16}.gz'
        details = read(extra, {})
        keep = [i for i,t in enumerate(src['t']) if 0 <= end-t//HOUR < WINDOW]
        if not keep:
            raise ValueError('No overlapping observations')
        details.setdefault(ident, {k:[src[k][i] for i in keep] for k in ('t',)+EXTRA if k in src})
        save(extra, details)
        counts = [sum(v is not None for v in col) for col in after]
        progress[ident] = dict(status='imported', points=counts, at=end)
        print(key, item, 'price / sold / listed:', counts)
    save(STATE, tracker)
    print(key, Counter(v['status'] for v in progress.values()))


if __name__ == '__main__':
    {'plan': plan, 'merge': merge}[sys.argv[1]]()
    if sys.argv[1] == 'merge':
        from partitions import sync
        sync(ROOT)
