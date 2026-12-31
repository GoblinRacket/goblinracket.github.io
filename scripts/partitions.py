"""Build disposable small browser downloads from authoritative history."""
import gzip
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory

COUNT = 128


def build(source, target, house, parent):
    data = json.loads(gzip.decompress(source))
    parts = {n: {} for n in range(parent, COUNT, 16)}
    for item, series in data['items'].items():
        parts[int(item) % COUNT][item] = series
    target.mkdir(exist_ok=True)
    sizes = []
    with TemporaryDirectory(dir=target) as folder:
        for n, items in parts.items():
            value = dict(house=house, part=n, end=data['end'], items=items)
            raw = json.dumps(value, separators=(',', ':'), allow_nan=False).encode()
            file = Path(folder) / f'{n}.gz'
            file.write_bytes(gzip.compress(raw, compresslevel=3, mtime=0))
            if gzip.decompress(file.read_bytes()) != raw:
                raise ValueError('History round trip failed')
            sizes.append(file.stat().st_size)
        for file in Path(folder).iterdir():
            file.replace(target / file.name)
    return sizes


def sync(root):
    index = root / f'h{COUNT}.json'
    try:
        previous = json.loads(index.read_bytes())
    except (OSError, ValueError):
        previous = {}
    current = {}
    changed = 0
    for market in sorted(root.glob('*-2-*/market.gz')):
        folder = market.parent
        target = folder / f'h{COUNT}'
        for parent in range(16):
            name = f'{folder.name}/{parent}'
            paths = [target / f'{n}.gz' for n in range(parent, COUNT, 16)]
            try:
                source = (folder / f'{parent}.gz').read_bytes()
                digest = hashlib.sha256(source).hexdigest()
                old = previous.get(name)
                if old and old[0] == digest and old[1] == [
                        p.stat().st_size if p.exists() else None for p in paths]:
                    current[name] = old
                    continue
                sizes = build(source, target, folder.name, parent)
                current[name] = [digest, sizes]
                changed += len(paths)
            except Exception as exc:
                print(f'::warning::Using original history for {name}: {exc}')
                for file in paths:
                    file.unlink(missing_ok=True)
    index.write_text(json.dumps(current, separators=(',', ':')))
    print(f'History downloads rebuilt: {changed} ({len(current)} source files ready)')
