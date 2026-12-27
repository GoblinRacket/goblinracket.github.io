"""Report stale snapshots after publishing successful houses."""
import json, os, time
from pathlib import Path
from collect import HOUR, valid

def warnings(houses, versions, now):
    issues = []
    for house in filter(valid, houses):
        key = house['key']
        published = versions.get(key, 0)
        if published < house['snapshot']:
            issues.append(f'{key} is behind the provider')
        elif now - published > 2 * HOUR:
            issues.append(f'{key} provider snapshot is over two hours old')
    return issues

if __name__ == '__main__':
    tmp = Path(os.environ['RUNNER_TEMP'])
    houses = json.loads((tmp/'observed.json').read_text())['houses']
    path = Path('cache/versions.json')
    if not path.exists():
        path = tmp/'versions.json'
    issues = warnings(houses, json.loads(path.read_text()), time.time()*1000)
    for issue in issues:
        print('::error::'+issue)
    if issues:
        raise SystemExit(1)
    print('Active markets match the provider and are within two hours.')
