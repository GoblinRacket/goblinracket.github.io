"""Report stale snapshots after publishing successful houses."""
import json, os, time
from pathlib import Path
from collect import HOUR, valid, read
from professions import valid_signals
import subprocess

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

def verify_professions(root, versions, houses):
    # Run after publishing so a badge failure cannot block fresh AH prices.
    names = json.loads(subprocess.check_output(
        ['node', str(Path(__file__).with_name('professions.cjs'))], timeout=20))
    issues = []
    for house in filter(valid, houses):
        key = house['key']
        missing = []
        for name in names:
            view = read(root / key / 'professions' / (name + '.gz'), {})
            if (view.get('t') != versions.get(key) or view.get('profession') != name
                    or view.get('house', {}).get('key') != key
                    or not valid_signals(view.get('signals'))):
                missing.append(name)
        if missing:
            issues.append(f"{key} missing or mismatched recommendations: {', '.join(missing)}")
    return issues


if __name__ == '__main__':
    tmp = Path(os.environ['RUNNER_TEMP'])
    houses = json.loads((tmp/'observed.json').read_text())['houses']
    path = Path('cache/versions.json')
    if not path.exists():
        path = tmp/'versions.json'
    versions = json.loads(path.read_text())
    issues = warnings(houses, versions, time.time()*1000)
    if path.parent == Path('cache'):
        issues.extend(verify_professions(path.parent, versions, houses))
    for issue in issues:
        print('::error::'+issue)
    if issues:
        raise SystemExit(1)
    print('Active markets match the provider and are within two hours.')
