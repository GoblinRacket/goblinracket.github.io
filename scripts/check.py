"""Check archive timestamps before fetching the generated branch."""
from pathlib import Path
import json,sys,os
from collect import API,get,valid

def changed(houses,versions):
    active=[h for h in houses if valid(h)]
    if not active:raise ValueError('No active houses')
    return [h['key'] for h in active if h['snapshot']>versions.get(h['key'],0)]

if __name__=='__main__':
    feed=get(API+'markets')
    prior=Path(sys.argv[1])
    versions=json.loads(prior.read_text()) if prior.exists() else {}
    updates=changed(feed['houses'],versions)
    encoded=json.dumps(feed,separators=(",",":"))
    prior.with_name("observed.json").write_text(encoded)
    if updates or os.getenv('GITHUB_EVENT_NAME')=='push':
        print('New data:',', '.join(updates))
        Path(sys.argv[2]).write_text(encoded)
    else:print('All markets current. Skipping cache checkout and snapshot downloads.')
