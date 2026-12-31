"""Exercise first publish, hourly roll, repair and reconstruction."""
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from collect import read, save
from partitions import sync

with TemporaryDirectory() as folder:
    root = Path(folder)
    house = root / 'us-2-113'
    save(house / 'market.gz', {})
    for i in range(16):
        save(house / f'{i}.gz', dict(end=10, items={}))
    parent = house / '7.gz'
    a = house / 'h128/103.gz'
    b = house / 'h128/119.gz'
    for end, value in [(10, None), (10, 42), (11, 0)]:
        data = dict(end=end, items={'871': [[value], [0], [1]], '887': [[], [], []]})
        save(parent, data)
        sync(root)
        assert read(a, {}) == dict(house=house.name, part=103, end=end, items={'871': data['items']['871']})
        assert list(read(b, {})['items']) == ['887']
        assert read(parent, {}) == data
    timestamp = a.stat().st_mtime_ns
    sync(root)
    assert a.stat().st_mtime_ns == timestamp
    b.unlink()
    sync(root)
    assert b.exists()
