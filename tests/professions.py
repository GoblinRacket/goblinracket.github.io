"""Compare every derived snapshot against the original feed, including unlisted ids."""
import json
from pathlib import Path
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from professions import publish
from collect import read, save

groups = json.loads(subprocess.check_output(['node', 'scripts/professions.cjs']))
assert len(groups) == 12

def verify(root):
    count = 0
    for key, t in json.loads((root / 'versions.json').read_text()).items():
        folder = root / key
        original = read(folder / 'market.gz', {})
        assert original['t'] == t
        for name, ids in groups.items():
            view = read(folder / 'professions' / f'{name}.gz', {})
            assert view['profession'] == name and view['house'] == original['house']
            assert view['t'] == t and view['f'] == original['f']
            keep = set(ids)
            assert view['items'] == [i for i in original['items'] if i['id'] in keep]
            assert view['count'] == len(view['items'])
            assert set(view['missing']) == keep - {i['id'] for i in original['items']}
            count += 1
    print(count, 'profession views matched')

if __name__ == '__main__':
    if len(sys.argv) > 1:
        verify(Path(sys.argv[1]))
    else:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            key = 'us-2-113'
            fields = 'ask listed listings depth5 vol24 flowHours open24'.split()
            for t in (100, 200):
                item = dict(id=groups['alchemy'][0], o=[t]*7, s=[], v=[])
                house = dict(key=key, snapshot=t, items=1)
                save(root / key / 'market.gz', dict(house=house, t=t, f=fields, items=[item]))
                (root / 'versions.json').write_text(json.dumps({key:t}))
                publish(root)
                verify(root)
